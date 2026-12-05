import fs from "fs";
import path from "path";
import { Bot } from "../types.js";
import { DATA_DIR, VAULTS_DIR, extractRoomId, getBots, mutateBots, nextMonotonicIso, saveBots } from "./storage.js";
import { ROM_SWALIF_DEFAULT_EMOTES, ROM_SWALIF_DEFAULT_DURATIONS } from "./defaultEmotes.js";
import { atomicWriteFileSync, readAuthoritativeBotData, readGlobalDanceConfig, writeAuthoritativeBotData } from "./botDataPersistence.js";
import { scheduleSupabaseSyncKv } from "./supabaseSync.js";

export const BOT_MAKER_CREATORS_FILE = path.join(DATA_DIR, "bot_maker_creators.json");
export const BOT_MAKER_CREATORS_BACKUP_FILE = `${BOT_MAKER_CREATORS_FILE}.backup`;
export const BOT_MAKER_CREATORS_VAULT_FILE = path.join(VAULTS_DIR, "bot_maker_creators.vault.json");
export const BOT_MAKER_USERNAME = "bot_maker555";
export const TRUE_SOUL_ADMIN_USERNAMES = [
  "m.h_a.me.d_o_o",
  "xzrzo_obanx",
  "l3azwa_o_o"
] as const;

export interface BotMakerCreatorRecord {
  botId: string;
  botIds?: string[];
  username: string;
  createdAt: string;
}

export function normalizeUsername(val?: string | null): string {
  if (!val || typeof val !== "string") return "";
  return val.toLowerCase().replace(/^@/, "").trim();
}

export function isSpiritualAdminUsername(username?: string | null): boolean {
  const clean = normalizeUsername(username);
  if (!clean) return false;
  return (TRUE_SOUL_ADMIN_USERNAMES as readonly string[]).includes(clean);
}

export function isBotMakerIdentity(bot?: Partial<Bot> | null): boolean {
  if (!bot) return false;
  const candidates = [bot.realName, bot.bot_name];
  return candidates.some(c =>
    typeof c === "string" &&
    c.toLowerCase().replace(/^@/, "").trim() === BOT_MAKER_USERNAME
  );
}

export function mergeBotMakerCreatorsMaps(
  mapA: Record<string, BotMakerCreatorRecord>,
  mapB: Record<string, BotMakerCreatorRecord>
): Record<string, BotMakerCreatorRecord> {
  const merged: Record<string, BotMakerCreatorRecord> = {};
  for (const src of [mapA || {}, mapB || {}]) {
    for (const [uid, rec] of Object.entries(src)) {
      if (!rec || typeof rec !== "object") continue;
      const cleanUid = String(uid || "").trim();
      if (!cleanUid) continue;
      const prev = merged[cleanUid];
      const recIds = [
        ...(Array.isArray(rec.botIds) ? rec.botIds : []),
        ...(rec.botId ? [rec.botId] : [])
      ].filter(Boolean);
      const prevIds = prev
        ? [
            ...(Array.isArray(prev.botIds) ? prev.botIds : []),
            ...(prev.botId ? [prev.botId] : [])
          ].filter(Boolean)
        : [];
      const unionIds = Array.from(new Set([...prevIds, ...recIds]));
      merged[cleanUid] = {
        botId: rec.botId || prev?.botId || unionIds[unionIds.length - 1] || "",
        botIds: unionIds,
        username: rec.username || prev?.username || "",
        createdAt: prev?.createdAt && rec.createdAt
          ? (new Date(prev.createdAt).getTime() <= new Date(rec.createdAt).getTime() ? prev.createdAt : rec.createdAt)
          : (prev?.createdAt || rec.createdAt || new Date().toISOString())
      };
    }
  }
  return merged;
}

export function loadBotMakerCreators(): Record<string, BotMakerCreatorRecord> {
  const files = [BOT_MAKER_CREATORS_FILE, BOT_MAKER_CREATORS_BACKUP_FILE, BOT_MAKER_CREATORS_VAULT_FILE];
  const maps: Record<string, BotMakerCreatorRecord>[] = [];
  for (const f of files) {
    try {
      if (fs.existsSync(f)) {
        const parsed = JSON.parse(fs.readFileSync(f, "utf8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          maps.push(parsed);
        }
      }
    } catch {}
  }
  if (maps.length === 0) return {};
  let merged = maps[0];
  for (let i = 1; i < maps.length; i++) {
    merged = mergeBotMakerCreatorsMaps(merged, maps[i]);
  }
  const mergedLen = Object.keys(merged).length;
  const needsHeal =
    !fs.existsSync(BOT_MAKER_CREATORS_FILE) ||
    !fs.existsSync(BOT_MAKER_CREATORS_BACKUP_FILE) ||
    !fs.existsSync(BOT_MAKER_CREATORS_VAULT_FILE) ||
    maps.some(m => Object.keys(m).length < mergedLen);
  if (needsHeal && mergedLen > 0) {
    try {
      const jsonStr = JSON.stringify(merged, null, 2);
      atomicWriteFileSync(BOT_MAKER_CREATORS_FILE, jsonStr);
      atomicWriteFileSync(BOT_MAKER_CREATORS_BACKUP_FILE, jsonStr);
      atomicWriteFileSync(BOT_MAKER_CREATORS_VAULT_FILE, jsonStr);
    } catch {}
  }
  return merged;
}

export function saveBotMakerCreators(
  map: Record<string, BotMakerCreatorRecord>,
  options?: { skipCloudSync?: boolean; allowRemoval?: boolean }
): void {
  const finalMap = options?.allowRemoval
    ? (map || {})
    : mergeBotMakerCreatorsMaps(loadBotMakerCreators(), map || {});
  try {
    const jsonStr = JSON.stringify(finalMap, null, 2);
    atomicWriteFileSync(BOT_MAKER_CREATORS_FILE, jsonStr);
    atomicWriteFileSync(BOT_MAKER_CREATORS_BACKUP_FILE, jsonStr);
    atomicWriteFileSync(BOT_MAKER_CREATORS_VAULT_FILE, jsonStr);
  } catch (e) {}
  if (!options?.skipCloudSync) {
    scheduleSupabaseSyncKv("bot_maker_creators", finalMap);
  }
}

export function removeBotMakerCreatorByBotId(botId: string): void {
  if (!botId) return;
  const creators = loadBotMakerCreators();
  let changed = false;
  for (const [uid, rec] of Object.entries(creators)) {
    if (!rec) continue;
    const allIds = Array.from(
      new Set([
        ...(Array.isArray(rec.botIds) ? rec.botIds : []),
        ...(rec.botId ? [rec.botId] : [])
      ].filter(Boolean))
    );
    if (allIds.includes(botId)) {
      const remaining = allIds.filter(id => id !== botId);
      if (remaining.length === 0) {
        delete creators[uid];
      } else {
        creators[uid] = {
          ...rec,
          botId: remaining[remaining.length - 1],
          botIds: remaining
        };
      }
      changed = true;
    }
  }
  if (changed) {
    saveBotMakerCreators(creators, { allowRemoval: true });
  }
}

export function hasUserAlreadyCreatedBot(creatorUserId: string): boolean {
  const cleanUid = String(creatorUserId || "").trim();
  if (!cleanUid) return false;

  const bots = getBots();
  if (bots.some(b => b.createdByUserId && String(b.createdByUserId).trim() === cleanUid)) {
    return true;
  }

  const creators = loadBotMakerCreators();
  const record = creators[cleanUid];
  if (record) {
    const linkedIds = Array.from(
      new Set([
        ...(Array.isArray(record.botIds) ? record.botIds : []),
        ...(record.botId ? [record.botId] : [])
      ].filter(Boolean))
    );
    if (linkedIds.some(bid => bots.some(b => b.id === bid))) {
      return true;
    }
  }
  return false;
}

export function findBotsOwnedByDmUser(userId: string, username?: string | null): Bot[] {
  const cleanUid = String(userId || "").trim();
  const cleanUname = normalizeUsername(username);
  if (!cleanUid && !cleanUname) return [];

  const bots = getBots();
  const creators = loadBotMakerCreators();
  const rec = cleanUid ? creators[cleanUid] : undefined;
  const linkedIds = new Set<string>(
    rec
      ? [
          ...(Array.isArray(rec.botIds) ? rec.botIds : []),
          ...(rec.botId ? [rec.botId] : [])
        ].filter(Boolean)
      : []
  );

  // Also include any creator record matching verified username if uid wasn't linked directly
  if (cleanUname) {
    for (const entry of Object.values(creators)) {
      if (entry && normalizeUsername(entry.username) === cleanUname) {
        if (entry.botId) linkedIds.add(entry.botId);
        if (Array.isArray(entry.botIds)) {
          for (const bid of entry.botIds) {
            if (bid) linkedIds.add(bid);
          }
        }
      }
    }
  }

  const owned = bots.filter(b => {
    if (isBotMakerIdentity(b)) return false;
    const botCreatorUid = b.createdByUserId ? String(b.createdByUserId).trim() : "";
    if (cleanUid && botCreatorUid === cleanUid) return true;
    if (linkedIds.has(b.id)) return true;

    if (cleanUname) {
      if (b.createdByUsername && normalizeUsername(b.createdByUsername) === cleanUname) {
        if (!botCreatorUid || !cleanUid || botCreatorUid === cleanUid) return true;
      }
      if (b.ownerUsername && normalizeUsername(b.ownerUsername) === cleanUname) {
        return true;
      }
      // Legacy Bot Maker bots stored creator Highrise username inside bot.name without createdByUserId
      if (!botCreatorUid && normalizeUsername(b.name) === cleanUname) {
        return true;
      }
    }
    return false;
  });

  return owned.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
}

export function selectTargetBotFromOwned(
  ownedBots: Bot[],
  selector?: string | null
): { target?: Bot; ambiguous?: boolean; notFound?: boolean } {
  if (!ownedBots || ownedBots.length === 0) {
    return { notFound: true };
  }

  const rawSel = String(selector || "").trim();
  const cleanSel = normalizeUsername(rawSel);
  if (!cleanSel) {
    if (ownedBots.length === 1) {
      return { target: ownedBots[0] };
    }
    return { ambiguous: true };
  }

  // Convert Arabic-Indic digits (٠-٩) to ASCII digits before checking 1-based index
  const asciiDigits = rawSel.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (/^\d+$/.test(asciiDigits)) {
    const idx = parseInt(asciiDigits, 10);
    if (idx >= 1 && idx <= ownedBots.length) {
      return { target: ownedBots[idx - 1] };
    }
    return { notFound: true };
  }

  const exactMatches = ownedBots.filter(b =>
    b.id.toLowerCase() === cleanSel ||
    normalizeUsername(b.realName) === cleanSel ||
    normalizeUsername(b.bot_name) === cleanSel ||
    normalizeUsername(b.name) === cleanSel
  );
  if (exactMatches.length === 1) return { target: exactMatches[0] };
  if (exactMatches.length > 1) return { ambiguous: true };

  const partialMatches = ownedBots.filter(b =>
    normalizeUsername(b.realName).includes(cleanSel) ||
    normalizeUsername(b.bot_name).includes(cleanSel) ||
    normalizeUsername(b.name).includes(cleanSel) ||
    b.id.toLowerCase().includes(cleanSel)
  );
  if (partialMatches.length === 1) return { target: partialMatches[0] };
  if (partialMatches.length > 1) return { ambiguous: true };

  return { notFound: true };
}

export interface CreateBotParams {
  name: string;
  realName?: string;
  bot_name?: string;
  botUserId?: string;
  roomName?: string;
  token: string;
  originalUrl: string;
  ownerUsername?: string;
  webhookUrl?: string;
  createdByUserId?: string;
  createdByUsername?: string;
  status?: 'Stopped' | 'Running' | 'Error';
}

export function createAndSeedBotRecord(params: CreateBotParams): Bot {
  const roomId = extractRoomId(params.originalUrl);
  if (!roomId) {
    throw new Error("Invalid Room ID or Highrise URL format");
  }

  const detectedRealName = (params.realName || params.bot_name || "").trim();
  const cleanRoomName = (params.roomName || "").trim();
  const bots = getBots();

  const nowIso = new Date().toISOString();
  const newBot: Bot = {
    id: Math.random().toString(36).substring(2, 11),
    name: params.name || "My Awesome Bot",
    realName: detectedRealName,
    bot_name: detectedRealName,
    botUserId: params.botUserId ? String(params.botUserId).trim() : undefined,
    realNameAutoResolved: !!detectedRealName,
    roomName: cleanRoomName || undefined,
    room_name: cleanRoomName || undefined,
    token: params.token.trim(),
    roomId,
    originalUrl: params.originalUrl,
    code: "",
    status: params.status || 'Stopped',
    stoppedByUser: (params.status || 'Stopped') === 'Stopped',
    createdAt: nowIso,
    updatedAt: nowIso,
    roomUpdatedAt: nowIso,
    tokenUpdatedAt: nowIso,
    ownerUsername: params.ownerUsername || "",
    createdByUserId: params.createdByUserId || undefined,
    createdByUsername: params.createdByUsername || undefined,
    webhookUrl: params.webhookUrl || "",
    features: {
      welcome: true,
      trivia: true,
      joke: true,
      wyr: true,
      time: true,
      fortune: true,
      emotes: true,
      warp: true,
      jail: true,
      quickProgEnabled: true,
      quickProgAlongside: true
    }
  };

  // تأمين وتأسيس الذاكرة الفولاذية للبوت الجديد فوراً في كافة الملفات (الأساسي، الاحتياطي، والخزائن)
  try {
    const existingData = readAuthoritativeBotData(newBot.id);

    const initialBotData = {
      bot_name: detectedRealName || newBot.name || "Bot",
      realName: detectedRealName || newBot.name || "Bot",
      name: newBot.name || "My Awesome Bot",
      bot_user_id: newBot.botUserId || undefined,
      last_position_room_id: roomId,
      room_name: cleanRoomName || undefined,
      welcome_enabled: true,
      welcome_color: "#f59e0b",
      welcomes: [
        "<#FFFFFF>𝑾<#F2F2F2>𝒆<#E5E5E5>𝒍<#D8D8D8>𝒄<#CCCCCC>𝒐<#BFBFBF>𝒎<#B3B3B3>𝒆 <#A6A6A6>𝒕<#999999>𝒐 <#8C8C8C>𝒕<#808080>𝒉<#737373>𝒆 <#666666>𝒓<#595959>𝒐<#4D4D4D>𝒐<#404040>𝒎 @username ✨"
      ],
      goodbyes_enabled: true,
      goodbye_color: "#ec4899",
      goodbyes: [
        "<#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @username"
      ],
      periodic_messages_enabled: false,
      periodic_interval_minutes: 4,
      periodic_interval: 240000,
      periodic_color: "#06b6d4",
      warp_points: {},
      vip_zones: {},
      vip_zone: null,
      vips: {},
      roles: {},
      secondary_admins: {},
      admins: {},
      room_moderators: {},
      room_owner_id: null,
      room_owner_username: null,
      custom_dance_zones: [],
      stop_dance_spots: [],
      dance_furniture: [],
      elevators: [],
      jails: { x: 9.5, y: 0, z: 2.5, facing: "FrontLeft" },
      userXP: {},
      notes: {},
      custom_emotes: {
        ...ROM_SWALIF_DEFAULT_EMOTES
      },
      custom_emote_durations: {
        ...ROM_SWALIF_DEFAULT_DURATIONS
      },
      _emote_dur_sub_025_v1: true,
      _emote_dur_sub_v2: true,
      _emote_dur_fix_v4: true,
      _emote_dur_sub_1s_v5: true,
      _emote_dur_sub_1s_v6: true,
      _emote_dur_add_05s_v7: true,
      custom_emotes_count: 280,
      dance_limit: readGlobalDanceConfig().dance_limit || 280,
      dance_time_offset: readGlobalDanceConfig().dance_time_offset || 0,
      suspended: false,
      botHome: null,
      saved_position: null,
      last_position: null,
      silent_mode: false,
      language: "ar",
      auto_kick_enabled: true,
      _removed_mm130_autokick_v1: true,
      auto_kick_list: {},
      ...(existingData || {}),
      room_id: roomId,
      room_link: params.originalUrl,
      ...(params.createdByUserId && !(existingData && existingData.created_by_user_id)
        ? { created_by_user_id: String(params.createdByUserId).trim() }
        : {}),
      ...(params.createdByUsername && !(existingData && existingData.created_by_username)
        ? { created_by_username: String(params.createdByUsername).replace(/^@/, "").trim() }
        : {})
    };

    writeAuthoritativeBotData(newBot.id, initialBotData);
  } catch (e) {
    console.error("Error pre-seeding initial bot memory:", e);
  }

  mutateBots(allBots => {
    if (!allBots.some(b => b.id === newBot.id)) {
      allBots.push(newBot);
    }
  });

  if (params.createdByUserId) {
    const uid = String(params.createdByUserId).trim();
    const creators = loadBotMakerCreators();
    const prev = creators[uid];
    const mergedIds = Array.from(
      new Set([
        ...(prev && Array.isArray(prev.botIds) ? prev.botIds : []),
        ...(prev && prev.botId ? [prev.botId] : []),
        newBot.id
      ].filter(Boolean))
    );
    creators[uid] = {
      botId: newBot.id,
      botIds: mergedIds,
      username: params.createdByUsername || prev?.username || newBot.name,
      createdAt: prev?.createdAt || newBot.createdAt
    };
    saveBotMakerCreators(creators);
  }

  return newBot;
}
