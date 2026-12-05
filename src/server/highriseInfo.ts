import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { Bot } from "../types.js";
import { DATA_DIR, LOGS_DIR, getBots, mutateBot, nextMonotonicIso, isSyntheticBotName } from "./storage.js";
import { activeProcesses, queryBotIpc, isPrimaryBotRunner } from "./botProcessManager.js";
import { readAuthoritativeBotData, writeAuthoritativeBotData } from "./botDataPersistence.js";

const safeRequire =
  typeof require === "function"
    ? require
    : createRequire(path.join(process.cwd(), "package.json"));

const roomNameCache = new Map<string, { value: string; fetchedAt: number }>();
const usernameCache = new Map<string, { value: string; fetchedAt: number }>();
const passiveSyncAttemptAt = new Map<string, number>();

const ROOM_CACHE_TTL_MS = 15 * 60 * 1000;
const USER_CACHE_TTL_MS = 15 * 60 * 1000;
const PASSIVE_BOT_RETRY_COOLDOWN_MS = 5 * 60 * 1000;

let isBackgroundSyncRunning = false;

export function decodeHtmlEntities(input: string): string {
  if (!input) return "";
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'");
}

export function cleanHighriseRoomName(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const decoded = decodeHtmlEntities(raw);
  const stripped = decoded
    .replace(/<#[0-9a-fA-F]{3,8}>/g, "")
    .replace(/<\/?color(?:=[^>]*)?>/gi, "")
    .replace(/<\/?(?:b|i|u|size(?:=[^>]*)?)>/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!stripped || stripped.toLowerCase() === "highrise" || stripped.toLowerCase() === "page not found • highrise") {
    return "";
  }
  return stripped;
}

export function extractBotUserIdFromLocalFiles(botId: string): string | null {
  try {
    const dataPath = path.join(DATA_DIR, `bot_data_${botId}.json`);
    if (fs.existsSync(dataPath)) {
      const raw = fs.readFileSync(dataPath, "utf8");
      const parsed = JSON.parse(raw);
      const uid = parsed?.bot_user_id || parsed?.botUserId;
      if (typeof uid === "string" && /^[a-f0-9]{24}$/i.test(uid.trim())) {
        return uid.trim();
      }
    }
  } catch (e) {}

  try {
    const logPath = path.join(LOGS_DIR, `${botId}.log`);
    if (fs.existsSync(logPath)) {
      const stat = fs.statSync(logPath);
      const readSize = Math.min(stat.size, 64 * 1024);
      const fd = fs.openSync(logPath, "r");
      const buf = Buffer.alloc(readSize);
      fs.readSync(fd, buf, 0, readSize, Math.max(0, stat.size - readSize));
      fs.closeSync(fd);
      const tail = buf.toString("utf8");
      const matches = tail.match(/User ID:\s*([a-f0-9]{24})/gi);
      if (matches && matches.length > 0) {
        const lastMatch = matches[matches.length - 1].match(/([a-f0-9]{24})/i);
        if (lastMatch) return lastMatch[1];
      }
    }
  } catch (e) {}

  return null;
}

export async function fetchUsernameFromWebApi(userId: string): Promise<string | null> {
  if (!userId || !/^[a-f0-9]{24}$/i.test(userId.trim())) return null;
  const cleanId = userId.trim();

  const cached = usernameCache.get(cleanId);
  if (cached && Date.now() - cached.fetchedAt < USER_CACHE_TTL_MS) {
    return cached.value || null;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://webapi.highrise.game/users/${encodeURIComponent(cleanId)}`, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    clearTimeout(timer);

    if (res.ok) {
      const data: any = await res.json();
      const username = data?.user?.username ? String(data.user.username).trim() : "";
      if (username) {
        usernameCache.set(cleanId, { value: username, fetchedAt: Date.now() });
        return username;
      }
    }
  } catch (e) {}

  return null;
}

const userIdByUsernameCache = new Map<string, { userId: string; username: string; fetchedAt: number }>();

export async function fetchUserIdByUsernameFromWebApi(
  username: string
): Promise<{ userId: string; username: string } | null> {
  const cleanName = String(username || "").replace(/^@/, "").trim();
  if (!cleanName) return null;
  const key = cleanName.toLowerCase();

  const cached = userIdByUsernameCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < USER_CACHE_TTL_MS) {
    return { userId: cached.userId, username: cached.username };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://webapi.highrise.game/users?username=${encodeURIComponent(cleanName)}`, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    clearTimeout(timer);

    if (res.ok) {
      const data: any = await res.json();
      const users = Array.isArray(data?.users) ? data.users : data?.user ? [data.user] : [];
      const exact = users.find((u: any) => String(u?.username || "").toLowerCase() === key) || users[0];
      const uid = exact?.user_id || exact?.id;
      const uname = exact?.username || cleanName;
      if (uid && /^[a-f0-9]{24}$/i.test(String(uid).trim())) {
        const result = { userId: String(uid).trim(), username: String(uname).trim() };
        userIdByUsernameCache.set(key, { ...result, fetchedAt: Date.now() });
        usernameCache.set(result.userId, { value: result.username, fetchedAt: Date.now() });
        return result;
      }
    }
  } catch (e) {}

  return null;
}

export async function fetchRoomNameFromHighriseWeb(roomId: string, originalUrl?: string): Promise<string | null> {
  const cleanRoomId = (roomId || "").trim();
  const cacheKey = cleanRoomId || (originalUrl || "").trim();
  if (!cacheKey) return null;

  const cached = roomNameCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < ROOM_CACHE_TTL_MS) {
    return cached.value || null;
  }

  const candidateUrls: string[] = [];
  if (originalUrl && /^https?:\/\//i.test(originalUrl.trim())) {
    candidateUrls.push(originalUrl.trim());
  }
  if (/^[a-f0-9]{24}$/i.test(cleanRoomId)) {
    const worldUrl = `https://high.rs/world?id=6894bd39e3e4a405517cb530&ownedRoomId=${cleanRoomId}`;
    if (!candidateUrls.includes(worldUrl)) {
      candidateUrls.push(worldUrl);
    }
  }

  for (const url of candidateUrls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(url, {
        redirect: "follow",
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      clearTimeout(timer);

      if (!res.ok) continue;
      const html = await res.text();
      const ogMatch =
        html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const rawTitle = (ogMatch?.[1] || titleMatch?.[1] || "").trim();

      if (rawTitle) {
        const extracted = rawTitle
          .replace(/^Enter\s+/i, "")
          .replace(/\s+now on Highrise!?$/i, "")
          .trim();
        const cleaned = cleanHighriseRoomName(extracted);
        if (cleaned) {
          roomNameCache.set(cacheKey, { value: cleaned, fetchedAt: Date.now() });
          return cleaned;
        }
      }
    } catch (e) {}
  }

  roomNameCache.set(cacheKey, { value: "", fetchedAt: Date.now() });
  return null;
}

export function probeBotSessionMetadataOnce(
  token: string,
  roomId: string
): Promise<{ userId?: string; roomName?: string; ownerId?: string; error?: string }> {
  return new Promise((resolve) => {
    if (!token || !roomId) {
      return resolve({ error: "missing_credentials" });
    }
    let settled = false;
    let ws: any = null;

    const finish = (result: { userId?: string; roomName?: string; ownerId?: string; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        if (ws && typeof ws.terminate === "function") {
          ws.terminate();
        } else if (ws && typeof ws.close === "function") {
          ws.close();
        }
      } catch (e) {}
      resolve(result);
    };

    const timer = setTimeout(() => finish({ error: "probe_timeout" }), 5500);

    try {
      const WebSocketClient = safeRequire("ws");
      ws = new WebSocketClient("wss://highrise.game/web/webapi", {
        headers: {
          "room-id": roomId.trim(),
          "api-token": token.trim()
        }
      });

      ws.on("message", (rawData: any) => {
        try {
          const str = typeof rawData === "string" ? rawData : rawData.toString("utf8");
          const parsed = JSON.parse(str);
          if (parsed && parsed._type === "SessionMetadata") {
            const cleanedRoom = cleanHighriseRoomName(parsed?.room_info?.room_name || "");
            finish({
              userId: parsed.user_id ? String(parsed.user_id) : undefined,
              roomName: cleanedRoom || undefined,
              ownerId: parsed?.room_info?.owner_id ? String(parsed.room_info.owner_id) : undefined
            });
          } else if (parsed && parsed._type === "Error") {
            finish({ error: parsed.message || "highrise_error" });
          }
        } catch (e) {}
      });

      ws.on("error", (err: any) => {
        finish({ error: err?.message || "ws_error" });
      });

      ws.on("close", (code: number) => {
        finish({ error: `ws_closed_${code}` });
      });
    } catch (err: any) {
      finish({ error: err?.message || "probe_exception" });
    }
  });
}

function persistBotIdentityToBotDataFile(botId: string, updates: { realName?: string; botUserId?: string; roomName?: string }) {
  try {
    const data = readAuthoritativeBotData(botId);
    if (!data || typeof data !== "object") return;
    let changed = false;
    if (updates.realName && data.realName !== updates.realName) {
      data.realName = updates.realName;
      data.bot_name = updates.realName;
      changed = true;
    }
    if (updates.botUserId && data.bot_user_id !== updates.botUserId) {
      data.bot_user_id = updates.botUserId;
      changed = true;
    }
    if (updates.roomName && data.room_name !== updates.roomName) {
      data.room_name = updates.roomName;
      changed = true;
    }
    if (changed) {
      writeAuthoritativeBotData(botId, data, { updateMaster: true });
    }
  } catch (e) {}
}

export async function refreshBotIdentityAndRoom(
  botId: string,
  options: { allowLiveProbe?: boolean; forceRefresh?: boolean } = {}
): Promise<{ bot: Bot | null; error?: string }> {
  const bots = getBots();
  const target = bots.find(b => b.id === botId);
  if (!target) return { bot: null, error: "Bot not found" };

  const initialRoomId = target.roomId || "";
  const initialToken = (target.token || "").trim();

  if (options.forceRefresh) {
    if (target.roomId) roomNameCache.delete(target.roomId);
    if (target.originalUrl) roomNameCache.delete(target.originalUrl);
    if (target.botUserId) usernameCache.delete(target.botUserId);
  }

  let detectedUserId = target.botUserId || extractBotUserIdFromLocalFiles(botId) || "";
  let detectedRealName = "";
  let detectedRoomName = "";

  const isRunning = activeProcesses.has(botId);

  // 1. If bot is currently running, ask the live process over IPC first (zero extra socket!)
  if (isRunning) {
    try {
      const liveInfo = await queryBotIpc(botId, "get_bot_and_room_info", {}, 3500);
      if (liveInfo && liveInfo.success) {
        if (liveInfo.botUserId) detectedUserId = String(liveInfo.botUserId).trim();
        if (liveInfo.realName && !isSyntheticBotName(liveInfo.realName, botId)) {
          detectedRealName = String(liveInfo.realName).trim();
        }
        if (liveInfo.roomName) {
          detectedRoomName = cleanHighriseRoomName(liveInfo.roomName);
        }
      }
    } catch (e) {}
  }

  // 2. If another bot shares the exact same token and already has userId/realName, reuse it safely (0 sockets!)
  if ((!detectedRealName || !detectedUserId) && initialToken) {
    const tokenSibling = bots.find(
      ob => ob.id !== botId && ob.token && ob.token.trim() === initialToken && (ob.botUserId || (ob.realName && !isSyntheticBotName(ob.realName, ob.id)))
    );
    if (tokenSibling) {
      if (!detectedUserId && tokenSibling.botUserId) detectedUserId = tokenSibling.botUserId;
      if (!detectedRealName && tokenSibling.realName && !isSyntheticBotName(tokenSibling.realName, tokenSibling.id)) {
        detectedRealName = tokenSibling.realName;
      }
    }
  }

  // 3. Passive user_id -> Highrise WebAPI lookup
  if (!detectedRealName && detectedUserId) {
    const webUsername = await fetchUsernameFromWebApi(detectedUserId);
    if (webUsername) detectedRealName = webUsername;
  }

  // 4. Passive room page lookup
  if (!detectedRoomName && (initialRoomId || target.originalUrl)) {
    const webRoom = await fetchRoomNameFromHighriseWeb(initialRoomId, target.originalUrl);
    if (webRoom) detectedRoomName = webRoom;
  }

  // 5. Optional active one-shot probe ONLY when stopped/error, requested explicitly, and safe from token conflict
  let probeError = "";
  if (
    options.allowLiveProbe &&
    !isRunning &&
    target.status !== "Running" &&
    initialToken &&
    initialRoomId &&
    (!detectedRealName || !detectedRoomName)
  ) {
    const hasRunningSibling = bots.some(
      ob => ob.id !== botId && ob.token === initialToken && (ob.status === "Running" || activeProcesses.has(ob.id))
    );
    if (!hasRunningSibling) {
      const probed = await probeBotSessionMetadataOnce(initialToken, initialRoomId);
      if (probed.userId) {
        detectedUserId = probed.userId;
        const uname = await fetchUsernameFromWebApi(probed.userId);
        if (uname) detectedRealName = uname;
      }
      if (probed.roomName && !detectedRoomName) {
        detectedRoomName = probed.roomName;
      }
      if (probed.error && !probed.userId && !probed.roomName) {
        probeError = probed.error;
      }
    }
  }

  // Save updates atomically on latest bot record ONLY if room/token did not change concurrently
  let persistedAny = false;
  const savedBot = mutateBot(botId, botRef => {
    const tokenMatches = (botRef.token || "").trim() === initialToken;
    const roomMatches = (botRef.roomId || "") === initialRoomId;
    let changed = false;

    if (tokenMatches) {
      if (detectedUserId && botRef.botUserId !== detectedUserId) {
        botRef.botUserId = detectedUserId;
        changed = true;
      }
      if (detectedRealName && !isSyntheticBotName(detectedRealName, botId)) {
        if (botRef.realName !== detectedRealName || botRef.bot_name !== detectedRealName || !botRef.realNameAutoResolved) {
          botRef.realName = detectedRealName;
          botRef.bot_name = detectedRealName;
          botRef.realNameAutoResolved = true;
          changed = true;
        }
      }
    }

    if (roomMatches && detectedRoomName && (botRef.roomName !== detectedRoomName || botRef.room_name !== detectedRoomName)) {
      botRef.roomName = detectedRoomName;
      botRef.room_name = detectedRoomName;
      changed = true;
    }

    if (!changed) return false;
    botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
    persistedAny = true;
    return true;
  });

  if (persistedAny && savedBot) {
    const tokenMatches = (savedBot.token || "").trim() === initialToken;
    const roomMatches = (savedBot.roomId || "") === initialRoomId;
    persistBotIdentityToBotDataFile(botId, {
      realName: tokenMatches && detectedRealName ? detectedRealName : undefined,
      botUserId: tokenMatches && detectedUserId ? detectedUserId : undefined,
      roomName: roomMatches && detectedRoomName ? detectedRoomName : undefined
    });
  }

  return { bot: savedBot, error: probeError || undefined };
}

export function scheduleBackgroundBotsMetadataSync(): void {
  if (!isPrimaryBotRunner()) return;
  if (isBackgroundSyncRunning) return;

  const bots = getBots();
  const now = Date.now();

  const candidates = bots.filter(b => {
    const lastAttempt = passiveSyncAttemptAt.get(b.id) || 0;
    if (now - lastAttempt < PASSIVE_BOT_RETRY_COOLDOWN_MS) return false;

    const missingRoom = !b.roomName || !b.roomName.trim();
    const missingRealName = !b.realName || isSyntheticBotName(b.realName, b.id) || !b.realNameAutoResolved;
    const missingUserId = !b.botUserId;
    return missingRoom || missingRealName || missingUserId;
  });

  if (candidates.length === 0) return;

  isBackgroundSyncRunning = true;
  (async () => {
    try {
      for (const candidate of candidates) {
        passiveSyncAttemptAt.set(candidate.id, Date.now());
        try {
          await refreshBotIdentityAndRoom(candidate.id, { allowLiveProbe: false });
        } catch (e) {}
      }
    } finally {
      isBackgroundSyncRunning = false;
    }
  })();
}
