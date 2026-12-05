import fs from "fs";
import path from "path";
import { fork, ChildProcess, execSync } from "child_process";
import { Bot } from "../types.js";
import {
  DATA_DIR,
  BOTS_DIR,
  getBots,
  mutateBot,
  mutateBots,
  nextMonotonicIso,
  addLog,
  addDeletedBotId,
  getDefaultBotCode,
  readCustomBotCode,
  deleteCustomBotCode,
  extractRoomId,
  isPermanentBotAuthOrConfigError
} from "./storage.js";
import { BOT_COMPATIBILITY_LAYER } from "./botCompatibilityLayer.js";
import {
  isBotMakerIdentity,
  isSpiritualAdminUsername,
  hasUserAlreadyCreatedBot,
  findBotsOwnedByDmUser,
  selectTargetBotFromOwned,
  createAndSeedBotRecord,
  removeBotMakerCreatorByBotId,
  loadBotMakerCreators
} from "./botCreator.js";
import {
  probeBotSessionMetadataOnce,
  fetchUsernameFromWebApi,
  refreshBotIdentityAndRoom
} from "./highriseInfo.js";
import { getBotMakerConfig } from "./botMakerConfig.js";
import {
  appendBotMakerDmMessage,
  isBotMakerBlocked,
  isBotMakerEmployee,
  loadBotMakerAccessStore,
  updateDmThreadUsername
} from "./botMakerAccess.js";
import {
  pickNewestBotSnapshot,
  applyEmoteDurationSub1sMigration,
  atomicWriteFileSync,
  readAuthoritativeBotData,
  writeAuthoritativeBotData
} from "./botDataPersistence.js";
import { flushPendingSupabaseSyncs, scheduleSupabaseSyncBotData, scheduleSupabaseSyncKv, syncSupabaseDeleteBot } from "./supabaseSync.js";
import {
  appendBotTjribLog,
  getAllAllowedSoulAdmins,
  getBotTjribConfig,
  getTjribRequesterRole,
  isBotTjribIdentity,
  TJRIB_UNAUTHORIZED_REPLY
} from "./botTjribStore.js";

const pendingBotMakerCreators = new Set<string>();
export const stoppingBots = new Set<string>();
export const changingRoomBots = new Set<string>();

export function isVerifiedBotOsPid(pid: number | undefined | null, expectedBotId?: string): boolean {
  if (!pid || typeof pid !== "number" || !Number.isInteger(pid) || pid <= 1) return false;
  if (pid === process.pid || pid === process.ppid) return false;
  try {
    const procCmdlinePath = `/proc/${pid}/cmdline`;
    if (fs.existsSync(procCmdlinePath)) {
      const cmdline = fs.readFileSync(procCmdlinePath, "utf8").replace(/\0+/g, " ").trim();
      if (!cmdline) return false;
      if (
        cmdline.includes("server.ts") ||
        cmdline.includes("dist/server.cjs") ||
        cmdline.includes("control-plane-api") ||
        cmdline.includes("nginx") ||
        cmdline.includes("npm run")
      ) {
        return false;
      }
      if (expectedBotId) {
        return cmdline.includes(`bots/${expectedBotId}.cjs`) || cmdline.includes(`bots\\${expectedBotId}.cjs`);
      }
      return (cmdline.includes("bots/") || cmdline.includes("bots\\")) && cmdline.includes(".cjs");
    }
  } catch {}
  try {
    const argsOut = execSync(`ps -p ${pid} -o args=`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    if (!argsOut) return false;
    if (
      argsOut.includes("server.ts") ||
      argsOut.includes("dist/server.cjs") ||
      argsOut.includes("control-plane-api") ||
      argsOut.includes("nginx")
    ) {
      return false;
    }
    if (expectedBotId) {
      return argsOut.includes(`bots/${expectedBotId}.cjs`) || argsOut.includes(`bots\\${expectedBotId}.cjs`);
    }
    return (argsOut.includes("bots/") || argsOut.includes("bots\\")) && argsOut.includes(".cjs");
  } catch {
    return false;
  }
}

export function killVerifiedBotOsPid(pid: number | undefined | null, expectedBotId?: string): boolean {
  if (!pid || !isVerifiedBotOsPid(pid, expectedBotId)) return false;
  try {
    process.kill(pid, "SIGKILL");
    return true;
  } catch {
    return false;
  }
}

let masterVaultCache: Record<string, any> | null = null;
let masterVaultFlushTimer: NodeJS.Timeout | null = null;
let masterVaultFlushDirty = false;
let masterVaultHooksRegistered = false;

function getMasterVaultCache(): Record<string, any> {
  if (masterVaultCache) return masterVaultCache;
  const masterVaultPath = path.join(DATA_DIR, "permanent_memory_master.json");
  let loaded: Record<string, any> = {};
  if (fs.existsSync(masterVaultPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(masterVaultPath, "utf8"));
      if (parsed && typeof parsed === "object") {
        loaded = parsed;
      }
    } catch (e) {}
  }
  masterVaultCache = loaded;
  return masterVaultCache;
}

export function flushMasterVaultSync(): void {
  if (!masterVaultCache || !masterVaultFlushDirty) return;
  try {
    const masterVaultPath = path.join(DATA_DIR, "permanent_memory_master.json");
    atomicWriteFileSync(masterVaultPath, JSON.stringify(masterVaultCache, null, 2));
    masterVaultFlushDirty = false;
  } catch (err) {}
}

function scheduleMasterVaultFlush(): void {
  if (!masterVaultHooksRegistered) {
    masterVaultHooksRegistered = true;
    process.on("beforeExit", () => flushMasterVaultSync());
  }
  masterVaultFlushDirty = true;
  if (masterVaultFlushTimer) return;
  masterVaultFlushTimer = setTimeout(() => {
    masterVaultFlushTimer = null;
    if (!masterVaultCache || !masterVaultFlushDirty) return;
    masterVaultFlushDirty = false;
    const masterVaultPath = path.join(DATA_DIR, "permanent_memory_master.json");
    const tmpMaster = `${masterVaultPath}.tmp.${process.pid}.${Date.now()}`;
    const payload = JSON.stringify(masterVaultCache, null, 2);
    fs.promises
      .writeFile(tmpMaster, payload, "utf8")
      .then(() => fs.promises.rename(tmpMaster, masterVaultPath))
      .catch(() => {});
  }, 4000);
}

export function syncBotVaultToMaster(botId: string, flushNow: boolean = false): void {
  try {
    const masterObj = getMasterVaultCache();
    const { data: newest } = pickNewestBotSnapshot(botId, masterObj);
    if (!newest || typeof newest !== "object") return;

    const existing = masterObj[botId];
    const inRev = Number(newest._rev) || 0;
    const exRev = Number(existing?._rev) || 0;
    const inTs = Number(newest._updatedAt) || 0;
    const exTs = Number(existing?._updatedAt) || 0;

    // Never overwrite a strictly newer revision in master cache with a lagging file
    if (existing && (exRev > inRev || (exRev === inRev && exTs > inTs))) {
      return;
    }

    const cleanSnapshot = JSON.parse(JSON.stringify(newest));
    applyEmoteDurationSub1sMigration(cleanSnapshot);
    masterObj[botId] = cleanSnapshot;
    scheduleSupabaseSyncBotData(botId, cleanSnapshot);

    if (flushNow) {
      masterVaultFlushDirty = true;
      flushMasterVaultSync();
    } else {
      scheduleMasterVaultFlush();
    }
  } catch (err) {}
}

// Process tracking & lifecycle state
export const activeProcesses = new Map<string, ChildProcess>();
export const botStartTimes = new Map<string, number>();
export const lastBotHeartbeat = new Map<string, {
  time: number;
  connected: boolean;
  disconnectedSince?: number;
  isBotReady?: boolean;
  isStandby?: boolean;
  reconnectAttempts?: number;
  reason?: string;
}>();
export const restartAttempts = new Map<string, number>();
export const pendingRestarts = new Map<string, NodeJS.Timeout>();
export const lastStderrMessages = new Map<string, string[]>();
export const botRoomChats = new Map<string, any[]>();
export const lastSupervisorAttempt = new Map<string, number>();

export interface BotMakerBroadcastJob {
  jobId: string;
  running: boolean;
  phase: "idle" | "collecting" | "sending" | "done" | "error";
  total: number;
  processed: number;
  sent: number;
  failed: number;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  messagePreview?: string;
}

let latestBotMakerBroadcastJob: BotMakerBroadcastJob = {
  jobId: "",
  running: false,
  phase: "idle",
  total: 0,
  processed: 0,
  sent: 0,
  failed: 0
};

export function getKnownBotMakerDmConversationsCount(): number {
  try {
    const convPath = path.join(DATA_DIR, "bot_maker_conversations.json");
    if (!fs.existsSync(convPath)) return 0;
    const parsed = JSON.parse(fs.readFileSync(convPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return 0;
    return Object.values(parsed).filter((c: any) =>
      c && c.conversationId && !isBotMakerBlocked(c.userId, c.username, c.conversationId)
    ).length;
  } catch (e) {
    return 0;
  }
}

export function getBotMakerBroadcastStatus(): BotMakerBroadcastJob {
  return { ...latestBotMakerBroadcastJob };
}

export function pushLiveBotMakerAccessReload(): void {
  const access = loadBotMakerAccessStore();
  for (const [, child] of activeProcesses.entries()) {
    if (child && child.send) {
      try {
        child.send({ type: "reload_bot_maker_access", access });
      } catch (e) {}
    }
  }
}

export function pushLiveBotTjribConfigReload(): void {
  const config = getBotTjribConfig();
  const allowedSoulAdmins = getAllAllowedSoulAdmins();
  for (const [, child] of activeProcesses.entries()) {
    if (child && child.send) {
      try {
        child.send({ type: "reload_bot_tjrib_config", config, allowedSoulAdmins });
      } catch (e) {}
    }
  }
}

export function triggerBotMakerConversationsSync(includeHistory: boolean = false): boolean {
  const bots = getBots();
  const maker = bots.find(b => isBotMakerIdentity(b));
  if (!maker) return false;
  const child = activeProcesses.get(maker.id);
  if (!child || !child.send) return false;
  try {
    child.send({ type: "sync_bot_maker_conversations", includeHistory });
    return true;
  } catch (e) {
    return false;
  }
}

export async function sendDirectMessageViaBotMaker(
  target: { conversationId?: string; userId?: string; username?: string },
  message: string,
  timeoutMs: number = 14000
): Promise<{ ok: boolean; conversationId?: string; userId?: string; username?: string; error?: string }> {
  const cleanMsg = String(message || "").trim();
  if (!cleanMsg) {
    return { ok: false, error: "نص الرسالة فارغ." };
  }
  const bots = getBots();
  const maker = bots.find(b => isBotMakerIdentity(b));
  if (!maker) {
    return { ok: false, error: "لم يتم العثور على بوت @BOT_MAKER555." };
  }
  const child = activeProcesses.get(maker.id);
  if (!child || !child.send || maker.status !== "Running") {
    return { ok: false, error: "بوت @BOT_MAKER555 متوقف حالياً، يرجى تشغيله أولاً." };
  }

  try {
    const res = await queryBotIpc(
      maker.id,
      "send_bot_maker_direct_dm",
      {
        conversationId: target.conversationId ? String(target.conversationId).trim() : "",
        userId: target.userId ? String(target.userId).trim() : "",
        username: target.username ? String(target.username).replace(/^@/, "").trim() : "",
        message: cleanMsg
      },
      timeoutMs
    );
    return {
      ok: Boolean(res && res.ok),
      conversationId: res?.conversationId || target.conversationId,
      userId: res?.userId || target.userId,
      username: res?.username || target.username,
      error: res?.error
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || "تعذر إرسال الرسالة الخاصة عبر البوت."
    };
  }
}

export function triggerBotMakerBroadcastDm(message: string): BotMakerBroadcastJob {
  const cleanMsg = String(message || "").trim();
  if (!cleanMsg) {
    throw new Error("يرجى كتابة نص الرسالة أولاً.");
  }
  if (latestBotMakerBroadcastJob.running) {
    const startedMs = latestBotMakerBroadcastJob.startedAt ? new Date(latestBotMakerBroadcastJob.startedAt).getTime() : 0;
    if (startedMs && Date.now() - startedMs < 15 * 60 * 1000) {
      throw new Error("يوجد إرسال جماعي قيد التنفيذ حالياً، يرجى الانتظار حتى يكتمل.");
    }
  }

  const bots = getBots();
  const maker = bots.find(b => isBotMakerIdentity(b));
  if (!maker) {
    throw new Error("لم يتم العثور على بوت @BOT_MAKER555 في النظام.");
  }
  const child = activeProcesses.get(maker.id);
  if (!child || !child.send || maker.status !== "Running") {
    throw new Error("بوت @BOT_MAKER555 متوقف حالياً، يرجى تشغيله أولاً.");
  }

  const jobId = `bm_dm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  latestBotMakerBroadcastJob = {
    jobId,
    running: true,
    phase: "collecting",
    total: getKnownBotMakerDmConversationsCount(),
    processed: 0,
    sent: 0,
    failed: 0,
    startedAt: new Date().toISOString(),
    messagePreview: cleanMsg.slice(0, 140)
  };

  child.send({
    type: "bot_maker_broadcast_dm",
    jobId,
    message: cleanMsg
  });

  addLog(maker.id, `📣 [Bot Maker Broadcast] بدء إرسال رسالة جماعية في الخاص لكل مستخدمي @BOT_MAKER555...`);
  return { ...latestBotMakerBroadcastJob };
}

// IPC Pending Queries
export const pendingIpcQueries = new Map<string, {
  resolve: (data: any) => void;
  reject: (err: any) => void;
  timeout: NodeJS.Timeout;
  botId: string;
}>();

export function queryBotIpc(botId: string, queryType: string, payload: any = {}, timeoutMs: number = 8000): Promise<any> {
  return new Promise((resolve, reject) => {
    const child = activeProcesses.get(botId);
    if (!child || !child.send) {
      return reject(new Error("البوت غير متصل حالياً"));
    }
    const queryId = "q_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
    const timeout = setTimeout(() => {
      pendingIpcQueries.delete(queryId);
      reject(new Error("انتهت مهلة استجابة البوت (Timeout)"));
    }, timeoutMs);

    pendingIpcQueries.set(queryId, { resolve, reject, timeout, botId });
    try {
      child.send({ queryId, queryType, ...payload });
    } catch (e: any) {
      clearTimeout(timeout);
      pendingIpcQueries.delete(queryId);
      reject(e);
    }
  });
}

export function isPrimaryBotRunner(): boolean {
  if (process.env.DISABLE_BOT_RUNNER === "true" || process.env.IS_PREVIEW === "true") return false;
  const kService = (process.env.K_SERVICE || "").toLowerCase();
  const appUrl = (process.env.APP_URL || "").toLowerCase();
  if (kService.includes("ais-pre") || appUrl.includes("ais-pre")) return false;
  return true;
}

export function startBot(id: string): void {
  if (!isPrimaryBotRunner()) {
    console.log(`ℹ️ [Bot Runner] Skipping bot process start in preview / replica container for bot: ${id}`);
    return;
  }

  stoppingBots.delete(id);
  const startTime = Date.now();
  botStartTimes.set(id, startTime);
  lastSupervisorAttempt.set(id, startTime);
  lastBotHeartbeat.delete(id);

  const bots = getBots();
  const bot = bots.find(b => b.id === id);

  if (!bot) {
    throw new Error("Bot not found");
  }

  // Clear any scheduled auto-restart timeout
  const pending = pendingRestarts.get(id);
  if (pending) {
    clearTimeout(pending);
    pendingRestarts.delete(id);
  }

  // If already running, kill immediately to prevent dual-socket collisions (Point 0)
  const existing = activeProcesses.get(id);
  if (existing) {
    try {
      existing.send({ type: "save_and_exit" });
    } catch (e) {}
    try {
      existing.kill("SIGKILL");
    } catch (e) {}
    activeProcesses.delete(id);

    // Reject any pending IPC queries for this bot
    for (const [queryId, query] of pendingIpcQueries.entries()) {
      if (query.botId === id) {
        clearTimeout(query.timeout);
        query.reject(new Error("تم إعادة تشغيل البوت أثناء جلب البيانات."));
        pendingIpcQueries.delete(queryId);
      }
    }
  }

  // Check if ANOTHER bot process in this manager is currently active with the exact same bot token
  const tokenConflictIds: string[] = [];
  for (const otherBot of bots) {
    if (otherBot.id !== id && otherBot.token === bot.token && otherBot.status === 'Running') {
      console.warn(`⚠️ [Token Conflict] Bot "${otherBot.name}" (${otherBot.id}) is using the same token as "${bot.name}" (${id}). Stopping the older bot to prevent mutual Highrise disconnect loops...`);
      addLog(otherBot.id, `⚠️ تم إيقاف البوت تلقائياً لأن هناك بوتاً آخر ("${bot.name}") يستخدم نفس التوكن (لا يمكن لتوكن واحد أن يتصل من مكانين معاً).`);
      tokenConflictIds.push(otherBot.id);
      const otherProc = activeProcesses.get(otherBot.id);
      if (otherProc) {
        try { otherProc.kill("SIGKILL"); } catch (e) {}
        activeProcesses.delete(otherBot.id);
      }
    }
  }
  if (tokenConflictIds.length > 0) {
    const conflictSet = new Set(tokenConflictIds);
    mutateBots(allBots => {
      let changed = false;
      for (const ob of allBots) {
        if (conflictSet.has(ob.id)) {
          ob.status = 'Stopped';
          ob.stoppedByUser = true;
          ob.errorDetails = `تم الإيقاف بسبب تشغيل بوت آخر بنفس التوكن: ${bot.name}`;
          ob.updatedAt = nextMonotonicIso(ob.updatedAt);
          changed = true;
        }
      }
      return changed;
    });
  }

  // Kill via stored pid ONLY if verified to actually belong to this bot process (prevents stale PID collisions after container restart)
  if (bot.pid) {
    killVerifiedBotOsPid(bot.pid, id);
  }

  // Write bot file (.cjs to force CommonJS mode)
  const filePath = path.join(BOTS_DIR, `${id}.cjs`);
  const templateCode = getDefaultBotCode();
  const resolvedCustomCode = bot.isCustomCode ? (bot.code || readCustomBotCode(bot.id)) : "";
  let codeToRun = (bot.isCustomCode && resolvedCustomCode) ? resolvedCustomCode : templateCode;
  const isCustom = bot.isCustomCode;
  const quickProgEnabled = bot.features?.quickProgEnabled !== false;
  const quickProgAlongside = bot.features?.quickProgAlongside !== false;
  
  if (isCustom && quickProgEnabled && !quickProgAlongside) {
    codeToRun = templateCode;
  }

  const finalBotCode = `${BOT_COMPATIBILITY_LAYER}\n${codeToRun}`;
  fs.writeFileSync(filePath, finalBotCode);

  let featuresToSend = { ...(bot.features || {}) };
  if (!quickProgEnabled) {
    featuresToSend = {
      welcome: false,
      trivia: false,
      joke: false,
      wyr: false,
      time: false,
      fortune: false,
      emotes: false,
      warp: false,
      jail: false,
      quickProgEnabled: false,
      quickProgAlongside: quickProgAlongside
    };
  }

  let creatorUserId = bot.createdByUserId ? String(bot.createdByUserId).trim() : "";
  let creatorUsername = bot.createdByUsername ? String(bot.createdByUsername).replace(/^@/, "").trim() : "";
  if (!creatorUserId || !creatorUsername) {
    try {
      const creators = loadBotMakerCreators();
      for (const [uid, entry] of Object.entries(creators)) {
        if (!entry) continue;
        const matchesBot =
          entry.botId === bot.id ||
          (Array.isArray(entry.botIds) && entry.botIds.includes(bot.id));
        if (matchesBot) {
          if (!creatorUserId) creatorUserId = String(uid).trim();
          if (!creatorUsername && entry.username) {
            creatorUsername = String(entry.username).replace(/^@/, "").trim();
          }
          break;
        }
      }
    } catch (e) {}
  }

  const isHeavyAssistantBot = isBotMakerIdentity(bot) || isBotTjribIdentity(bot);
  const child = fork(filePath, [], {
    execArgv: [`--max-old-space-size=${isHeavyAssistantBot ? 192 : 128}`],
    env: {
      ...process.env,
      BOT_ID: bot.id,
      BOT_TOKEN: bot.token,
      ROOM_ID: bot.roomId,
      OWNER_USERNAME: bot.ownerUsername || "",
      BOT_CREATOR_USER_ID: creatorUserId,
      BOT_CREATOR_USERNAME: creatorUsername,
      BOT_FEATURES: JSON.stringify(featuresToSend),
      WEBHOOK_URL: bot.webhookUrl || "",
      BOT_REAL_NAME: bot.realName || bot.bot_name || "",
      IS_TJRIB_ARCHITECT_BOT: isBotTjribIdentity(bot) ? "1" : "0"
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"]
  });

  activeProcesses.set(id, child);

  mutateBot(id, botRef => {
    botRef.status = 'Running';
    botRef.stoppedByUser = false;
    botRef.errorDetails = '';
    botRef.privilegeWarning = '';
    botRef.visibilityWarning = '';
    botRef.pid = child.pid || undefined;
    botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
    return true;
  });

  // Capture child process stdout logs
  child.stdout?.on("data", (data) => {
    const text = data.toString().trim();
    if (text) {
      addLog(id, text);
    }
  });

  // Capture child process stderr logs
  child.stderr?.on("data", (data) => {
    const text = data.toString().trim();
    if (text) {
      addLog(id, `[stderr] ${text}`);
      
      let lines = lastStderrMessages.get(id) || [];
      lines.push(text);
      if (lines.length > 5) lines.shift();
      lastStderrMessages.set(id, lines);
    }
  });

  // Handle messages sent via process.send from child
  child.on("message", (msg: any) => {
    if (msg && msg.type === "heartbeat") {
      const prev = lastBotHeartbeat.get(id);
      const isConnected = !!msg.connected;
      let disconnectedSince = 0;
      if (!isConnected) {
        disconnectedSince = (prev && !prev.connected && prev.disconnectedSince) ? prev.disconnectedSince : Date.now();
      }
      lastBotHeartbeat.set(id, {
        time: Date.now(),
        connected: isConnected,
        disconnectedSince,
        isBotReady: !!msg.isBotReady,
        isStandby: !!msg.isStandby,
        reconnectAttempts: msg.reconnectAttempts || 0,
        reason: msg.reason
      });
      return;
    }

    if (msg && msg.type === "room_chat_event" && msg.chat) {
      const chats = botRoomChats.get(id) || [];
      chats.push(msg.chat);
      while (chats.length > 200) chats.shift();
      botRoomChats.set(id, chats);
      return;
    }

    if (msg && msg.type === "sync_master_vault") {
      syncBotVaultToMaster(id, !!msg.flushNow);
      return;
    }

    if (msg && msg.type === "sync_bot_maker_conversations_store") {
      try {
        const convPath = path.join(DATA_DIR, "bot_maker_conversations.json");
        if (fs.existsSync(convPath)) {
          const parsed = JSON.parse(fs.readFileSync(convPath, "utf8"));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            scheduleSupabaseSyncKv("bot_maker_conversations", parsed);
          }
        }
      } catch (e) {}
      return;
    }

    if (msg && msg.type === "bot_maker_broadcast_progress" && msg.job) {
      latestBotMakerBroadcastJob = {
        ...latestBotMakerBroadcastJob,
        ...msg.job
      };
      return;
    }

    if (msg && msg.type === "bot_maker_dm_received" && msg.conversationId && msg.content) {
      const convId = String(msg.conversationId).trim();
      const peerUid = String(msg.userId || "").trim();
      const peerUname = String(msg.username || "").replace(/^@/, "").trim();
      const senderRole = msg.sender === "bot" ? "bot" : "user";

      if (senderRole === "user" && isBotMakerBlocked(peerUid, peerUname, convId)) {
        return;
      }

      appendBotMakerDmMessage({
        conversationId: convId,
        userId: peerUid,
        username: peerUname,
        sender: senderRole,
        content: String(msg.content),
        messageId: msg.messageId ? String(msg.messageId) : undefined,
        createdAt: msg.createdAt ? String(msg.createdAt) : undefined,
        skipUnreadIncrement: Boolean(msg.skipUnreadIncrement)
      });

      if (!peerUname && peerUid && /^[a-f0-9]{24}$/i.test(peerUid)) {
        fetchUsernameFromWebApi(peerUid)
          .then(resolved => {
            if (resolved) {
              updateDmThreadUsername(convId, resolved);
            }
          })
          .catch(() => {});
      }
      return;
    }

    if (msg && msg.type === "room_chat_batch_event" && Array.isArray(msg.chats)) {
      const chats = botRoomChats.get(id) || [];
      for (const c of msg.chats) {
        if (c) chats.push(c);
      }
      while (chats.length > 200) chats.shift();
      botRoomChats.set(id, chats);
      return;
    }

    if (msg && msg.queryId) {
      const pending = pendingIpcQueries.get(msg.queryId);
      if (pending) {
        clearTimeout(pending.timeout);
        pendingIpcQueries.delete(msg.queryId);
        if (msg.error) {
          pending.reject(new Error(msg.error));
        } else {
          pending.resolve(msg.data);
        }
      }
      return;
    }

    if (msg && msg.serverAction === "create_bot_from_dm" && msg.reqId) {
      const reqId = String(msg.reqId);
      const replyToChild = (result: any) => {
        try {
          if (child && child.send) {
            child.send({ serverActionReplyId: reqId, result });
          }
        } catch (e) {}
      };

      (async () => {
        const callingBot = getBots().find(b => b.id === id);
        if (!isBotMakerIdentity(callingBot)) {
          addLog(id, "⛔ [Bot Maker Security] تم رفض محاولة إنشاء بوت من بوت غير مصرح له (مسموح فقط لـ BOT_MAKER555).");
          return replyToChild({ ok: false, unauthorized: true, reason: "unauthorized_bot" });
        }

        const creatorUserId = String(msg.creatorUserId || "").trim();
        const rawCreatorUsername = String(msg.creatorUsername || "").replace(/^@/, "").trim();
        const cleanToken = String(msg.token || "").trim();
        const rawRoomInput = String(msg.roomInput || "").trim();
        const extractedRoomId = extractRoomId(rawRoomInput);

        if (!creatorUserId || !cleanToken || !extractedRoomId || !/^[a-f0-9]{24}$/i.test(extractedRoomId)) {
          return replyToChild({ ok: false, reason: "invalid_credentials" });
        }

        const makerCfg = getBotMakerConfig();
        let creatorDisplayName = rawCreatorUsername;
        const apiUsername = await fetchUsernameFromWebApi(creatorUserId).catch(() => null);
        if (apiUsername && apiUsername.trim()) {
          creatorDisplayName = apiUsername.trim();
        }
        const isSoulAdmin = isSpiritualAdminUsername(creatorDisplayName);
        if (isBotMakerBlocked(creatorUserId, creatorDisplayName)) {
          addLog(id, `⛔ [Bot Maker] رفض إنشاء بوت من مستخدم محظور (@${creatorDisplayName || creatorUserId}).`);
          return replyToChild({ ok: false, blocked: true, reason: "blocked_user" });
        }
        const isEmployee = isBotMakerEmployee(creatorUserId, creatorDisplayName);

        const currentBotsBeforeCheck = getBots();
        const existingRoomBotBefore = currentBotsBeforeCheck.find(b => {
          const bRoomId = (b.roomId || extractRoomId(b.originalUrl || "") || "").trim().toLowerCase();
          return bRoomId && bRoomId === extractedRoomId.toLowerCase();
        });
        if (existingRoomBotBefore) {
          addLog(id, `⛔ [Bot Maker] رفض إنشاء بوت في الغرفة (${extractedRoomId}) لأنها تحتوي بالفعل على بوت (${existingRoomBotBefore.realName || existingRoomBotBefore.name || existingRoomBotBefore.id}).`);
          return replyToChild({
            ok: false,
            reason: "room_already_has_bot",
            roomName: existingRoomBotBefore.roomName || existingRoomBotBefore.room_name || ""
          });
        }

        if (!isSoulAdmin && !isEmployee && makerCfg.enforceOneBotPerUser !== false && hasUserAlreadyCreatedBot(creatorUserId)) {
          addLog(id, `ℹ️ [Bot Maker] المستخدم (${creatorUserId}) حاول إنشاء بوت ثانٍ وتم منعه (الحد: بوت واحد فقط لكل مستخدم).`);
          return replyToChild({ ok: false, alreadyCreated: true });
        }

        if (pendingBotMakerCreators.has(creatorUserId)) {
          return replyToChild({ ok: false, reason: "already_in_progress" });
        }
        pendingBotMakerCreators.add(creatorUserId);

        try {
          const currentBots = getBots();
          if (currentBots.some(b => (b.token || "").trim() === cleanToken)) {
            addLog(id, `⚠️ [Bot Maker] رفض إنشاء بوت للمستخدم (${creatorUserId}) لأن التوكن مستخدم بالفعل في الموقع.`);
            return replyToChild({ ok: false, reason: "duplicate_token" });
          }

          if (!creatorDisplayName) {
            creatorDisplayName = `User_${creatorUserId.slice(-6)}`;
          }
          if (isSoulAdmin && hasUserAlreadyCreatedBot(creatorUserId)) {
            addLog(id, `👑 [Bot Maker] الأدمن الروحي @${creatorDisplayName} مستثنى من قيد البوت الواحد — جاري إنشاء بوت إضافي.`);
          } else if (isEmployee && hasUserAlreadyCreatedBot(creatorUserId)) {
            addLog(id, `👑 [Bot Maker] الموظف @${creatorDisplayName} مستثنى من قيد البوت الواحد — جاري إنشاء بوت إضافي.`);
          }

          // اختبار الاتصال الفعلي مع سيرفر Highrise والتحقق من التوكن والغرفة قبل الحفظ
          const probe = await probeBotSessionMetadataOnce(cleanToken, extractedRoomId);
          if (!probe || !probe.userId) {
            addLog(id, `❌ [Bot Maker] فشل فحص الاتصال لبوت المستخدم @${creatorDisplayName}: ${probe?.error || "unknown_error"}`);
            return replyToChild({ ok: false, reason: probe?.error || "highrise_connection_failed" });
          }

          // انتظار قصير لضمان إغلاق مقبس الفحص قبل تشغيل البوت الفعلي ومنع Multilogin
          await new Promise(resolve => setTimeout(resolve, 1600));

          const existingRoomBotAfter = getBots().find(b => {
            const bRoomId = (b.roomId || extractRoomId(b.originalUrl || "") || "").trim().toLowerCase();
            return bRoomId && bRoomId === extractedRoomId.toLowerCase();
          });
          if (existingRoomBotAfter) {
            return replyToChild({
              ok: false,
              reason: "room_already_has_bot",
              roomName: probe.roomName || existingRoomBotAfter.roomName || existingRoomBotAfter.room_name || ""
            });
          }
          if (!isSoulAdmin && !isEmployee && makerCfg.enforceOneBotPerUser !== false && hasUserAlreadyCreatedBot(creatorUserId)) {
            return replyToChild({ ok: false, alreadyCreated: true });
          }
          if (getBots().some(b => (b.token || "").trim() === cleanToken)) {
            return replyToChild({ ok: false, reason: "duplicate_token" });
          }

          const botRealName = (await fetchUsernameFromWebApi(probe.userId).catch(() => null)) || "";
          const originalUrl = /^https?:\/\//i.test(rawRoomInput)
            ? rawRoomInput
            : `https://high.rs/room?id=${extractedRoomId}`;
          const shouldAutoStart = makerCfg.autoStartCreatedBot !== false;

          const createdBot = createAndSeedBotRecord({
            name: creatorDisplayName,
            realName: botRealName,
            botUserId: probe.userId,
            roomName: probe.roomName || "",
            token: cleanToken,
            originalUrl,
            ownerUsername: "",
            createdByUserId: creatorUserId,
            createdByUsername: creatorDisplayName,
            status: shouldAutoStart ? "Running" : "Stopped"
          });

          if (!shouldAutoStart) {
            addLog(id, `✅ [Bot Maker] تم إنشاء وحفظ بوت جديد للمستخدم @${creatorDisplayName} (${createdBot.id}) | الغرفة: ${probe.roomName || extractedRoomId} | التشغيل التلقائي معطل`);
            return replyToChild({
              ok: true,
              botId: createdBot.id,
              botName: creatorDisplayName,
              realName: botRealName || undefined,
              roomName: probe.roomName || undefined
            });
          }

          restartAttempts.set(createdBot.id, 0);
          startBot(createdBot.id);

          // الانتظار لحظات للتأكد من اتصال العملية الجديدة بنجاح بدون أخطاء مصادقة
          let settledConnected = false;
          let failedReason = "";
          const waitUntil = Date.now() + 7000;
          while (Date.now() < waitUntil) {
            await new Promise(resolve => setTimeout(resolve, 350));
            const hb = lastBotHeartbeat.get(createdBot.id);
            const latest = getBots().find(b => b.id === createdBot.id);
            if (hb && (hb.connected || hb.isBotReady)) {
              settledConnected = true;
              break;
            }
            if (latest && latest.status === "Error" && isPermanentBotAuthOrConfigError(latest.errorDetails)) {
              failedReason = latest.errorDetails || "auth_error";
              break;
            }
          }

          if (failedReason) {
            await deleteBotFromSystem(createdBot.id).catch(() => {});
            addLog(id, `❌ [Bot Maker] فشل تشغيل بوت @${creatorDisplayName}: ${failedReason}`);
            return replyToChild({ ok: false, reason: failedReason });
          }

          addLog(id, `✅ [Bot Maker] تم إنشاء وتشغيل بوت جديد تلقائياً للمستخدم @${creatorDisplayName} (${createdBot.id}) | الغرفة: ${probe.roomName || extractedRoomId} | متصل=${settledConnected}`);
          return replyToChild({
            ok: true,
            botId: createdBot.id,
            botName: creatorDisplayName,
            realName: botRealName || undefined,
            roomName: probe.roomName || undefined
          });
        } catch (err: any) {
          addLog(id, `❌ [Bot Maker] خطأ غير متوقع أثناء إنشاء البوت: ${err?.message || err}`);
          return replyToChild({ ok: false, reason: err?.message || "internal_error" });
        } finally {
          pendingBotMakerCreators.delete(creatorUserId);
        }
      })();
      return;
    }

    if (msg && msg.serverAction === "manage_own_bot_from_dm" && msg.reqId) {
      const reqId = String(msg.reqId);
      const replyToChild = (result: any) => {
        try {
          if (child && child.send) {
            child.send({ serverActionReplyId: reqId, result });
          }
        } catch (e) {}
      };

      (async () => {
        const callingBot = getBots().find(b => b.id === id);
        if (!isBotMakerIdentity(callingBot)) {
          addLog(id, "⛔ [Bot Maker Security] تم رفض أمر إدارة بوت عبر الخاص من بوت غير مصرح له.");
          return replyToChild({ ok: false, reason: "unauthorized_bot" });
        }

        const senderUserId = String(msg.senderUserId || "").trim();
        const fallbackUsername = String(msg.senderUsername || "").replace(/^@/, "").trim();
        const action = String(msg.action || "").trim().toLowerCase();
        const selector = typeof msg.selector === "string" ? msg.selector.trim() : "";
        const roomInput = typeof msg.roomInput === "string" ? msg.roomInput.trim() : "";

        if (!senderUserId) {
          return replyToChild({ ok: false, reason: "missing_sender" });
        }

        const verifiedApiUsername = await fetchUsernameFromWebApi(senderUserId).catch(() => null);
        const senderUsername = (verifiedApiUsername && verifiedApiUsername.trim()) || fallbackUsername;

        if (isBotMakerBlocked(senderUserId, senderUsername)) {
          return replyToChild({ ok: false, blocked: true, reason: "blocked_user" });
        }

        const ownedBots = findBotsOwnedByDmUser(senderUserId, senderUsername);
        const formatBotSummary = (b: Bot, idx?: number) => ({
          index: typeof idx === "number" ? idx + 1 : undefined,
          id: b.id,
          name: b.name,
          realName: b.realName || b.bot_name || b.name,
          roomId: b.roomId,
          roomName: b.roomName || b.room_name || "",
          status: b.status,
          stoppedByUser: !!b.stoppedByUser
        });

        const ownedSummaries = ownedBots.map((b, i) => formatBotSummary(b, i));

        if (action === "list") {
          return replyToChild({
            ok: true,
            action: "list",
            bots: ownedSummaries
          });
        }

        if (ownedBots.length === 0) {
          return replyToChild({
            ok: false,
            reason: "no_owned_bots",
            bots: []
          });
        }

        if (action === "change_room") {
          const extractedRoomId = extractRoomId(roomInput);
          if (!roomInput || !extractedRoomId || !/^[a-f0-9]{24}$/i.test(extractedRoomId)) {
            return replyToChild({
              ok: false,
              reason: "invalid_room",
              bots: ownedSummaries
            });
          }
        }

        const selection = selectTargetBotFromOwned(ownedBots, selector);
        if (selection.ambiguous) {
          return replyToChild({
            ok: false,
            reason: "ambiguous_bot",
            bots: ownedSummaries
          });
        }
        if (selection.notFound || !selection.target) {
          return replyToChild({
            ok: false,
            reason: "bot_not_found",
            bots: ownedSummaries
          });
        }

        const targetBot = selection.target;
        const targetDisplay = targetBot.realName || targetBot.bot_name || targetBot.name || targetBot.id;

        const ensureOwnershipLinked = () => {
          mutateBot(targetBot.id, b => {
            if (!b.createdByUserId) {
              b.createdByUserId = senderUserId;
              if (senderUsername && !b.createdByUsername) {
                b.createdByUsername = senderUsername;
              }
              b.updatedAt = nextMonotonicIso(b.updatedAt);
              return true;
            }
            return false;
          });
        };

        try {
          if (action === "start") {
            ensureOwnershipLinked();
            const currentBots = getBots();
            const latest = currentBots.find(b => b.id === targetBot.id);
            if (!latest) {
              return replyToChild({ ok: false, reason: "bot_not_found", bots: ownedSummaries });
            }
            if (latest.status === "Running" && !latest.stoppedByUser && activeProcesses.has(latest.id)) {
              return replyToChild({
                ok: true,
                action: "start",
                alreadyRunning: true,
                bot: formatBotSummary(latest)
              });
            }

            mutateBot(latest.id, b => {
              b.stoppedByUser = false;
              b.errorDetails = "";
              b.updatedAt = nextMonotonicIso(b.updatedAt);
              return true;
            });
            restartAttempts.set(latest.id, 0);
            startBot(latest.id);
            await flushPendingSupabaseSyncs().catch(() => {});

            let settledConnected = false;
            const waitUntil = Date.now() + 4500;
            while (Date.now() < waitUntil) {
              await new Promise(resolve => setTimeout(resolve, 300));
              const hb = lastBotHeartbeat.get(latest.id);
              if (hb && (hb.connected || hb.isBotReady)) {
                settledConnected = true;
                break;
              }
            }

            const refreshed = getBots().find(b => b.id === latest.id) || latest;
            addLog(id, `▶️ [Bot Maker DM] المستخدم @${senderUsername || senderUserId} شغّل البوت (${targetDisplay} / ${latest.id}) | متصل=${settledConnected}`);
            return replyToChild({
              ok: true,
              action: "start",
              started: true,
              connected: settledConnected,
              bot: formatBotSummary(refreshed)
            });
          }

          if (action === "stop") {
            ensureOwnershipLinked();
            const currentBots = getBots();
            const latest = currentBots.find(b => b.id === targetBot.id);
            if (!latest) {
              return replyToChild({ ok: false, reason: "bot_not_found", bots: ownedSummaries });
            }
            if (latest.status === "Stopped" && latest.stoppedByUser && !activeProcesses.has(latest.id)) {
              return replyToChild({
                ok: true,
                action: "stop",
                alreadyStopped: true,
                bot: formatBotSummary(latest)
              });
            }

            const stopped = await stopBot(latest.id);
            await flushPendingSupabaseSyncs().catch(() => {});
            addLog(id, `⏸️ [Bot Maker DM] المستخدم @${senderUsername || senderUserId} أوقف البوت (${targetDisplay} / ${latest.id}) عبر الخاص.`);
            return replyToChild({
              ok: true,
              action: "stop",
              stopped: true,
              bot: formatBotSummary(stopped || latest)
            });
          }

          if (action === "change_room") {
            const newRoomId = extractRoomId(roomInput);
            const cleanOriginalUrl = /^https?:\/\//i.test(roomInput)
              ? roomInput
              : `https://high.rs/room?id=${newRoomId}`;

            changingRoomBots.add(targetBot.id);
            try {
              const currentBotsPre = getBots();
              const preBot = currentBotsPre.find(b => b.id === targetBot.id);
              if (!preBot) {
                return replyToChild({ ok: false, reason: "bot_not_found", bots: ownedSummaries });
              }

              const wasRunning = preBot.status === "Running" || activeProcesses.has(preBot.id);
              if (wasRunning) {
                await stopBot(preBot.id);
                await new Promise(resolve => setTimeout(resolve, 1400));
              }

              let updatedRecord: Bot | null = null;
              const changeIso = nextMonotonicIso(preBot.roomUpdatedAt, preBot.updatedAt);
              updatedRecord = mutateBot(targetBot.id, botRecord => {
                botRecord.originalUrl = cleanOriginalUrl;
                botRecord.roomId = newRoomId;
                botRecord.roomName = "";
                botRecord.room_name = "";
                botRecord.errorDetails = "";
                botRecord.stoppedByUser = !wasRunning;
                // Keep Stopped until startBot() explicitly spawns after metadata resolution so supervisor never races
                botRecord.status = "Stopped";
                botRecord.updatedAt = changeIso;
                botRecord.roomUpdatedAt = changeIso;
                if (!botRecord.createdByUserId) {
                  botRecord.createdByUserId = senderUserId;
                  if (senderUsername && !botRecord.createdByUsername) {
                    botRecord.createdByUsername = senderUsername;
                  }
                }
                return true;
              });

              if (!updatedRecord) {
                return replyToChild({ ok: false, reason: "bot_not_found", bots: ownedSummaries });
              }

              // Preserve ALL authoritative bot data (VIPs, warps, roles, XP, custom emotes, settings) while binding room metadata
              try {
                const existingCfg = readAuthoritativeBotData(updatedRecord.id);
                if (existingCfg && typeof existingCfg === "object") {
                  const nextCfg: any = {
                    ...existingCfg,
                    room_id: newRoomId,
                    room_link: cleanOriginalUrl
                  };
                  delete nextCfg.room_name;
                  if (existingCfg.last_position_room_id && existingCfg.last_position_room_id !== newRoomId) {
                    nextCfg.botHome = null;
                    nextCfg.saved_position = null;
                    nextCfg.fixed_position = null;
                    nextCfg.last_position = null;
                  }
                  nextCfg.last_position_room_id = newRoomId;
                  writeAuthoritativeBotData(updatedRecord.id, nextCfg, { updateMaster: true });
                  syncBotVaultToMaster(updatedRecord.id, true);
                }
              } catch (e) {}

              await flushPendingSupabaseSyncs().catch(() => {});
              await refreshBotIdentityAndRoom(updatedRecord.id, { allowLiveProbe: !wasRunning, forceRefresh: true }).catch(() => {});

              let settledConnected = false;
              if (wasRunning) {
                restartAttempts.set(updatedRecord.id, 0);
                startBot(updatedRecord.id);
                const waitUntil = Date.now() + 4500;
                while (Date.now() < waitUntil) {
                  await new Promise(resolve => setTimeout(resolve, 300));
                  const hb = lastBotHeartbeat.get(updatedRecord.id);
                  if (hb && (hb.connected || hb.isBotReady)) {
                    settledConnected = true;
                    break;
                  }
                }
              }

              await flushPendingSupabaseSyncs().catch(() => {});

              const finalBot = getBots().find(b => b.id === updatedRecord!.id) || updatedRecord;
              addLog(id, `🚪 [Bot Maker DM] المستخدم @${senderUsername || senderUserId} غيّر غرفة البوت (${targetDisplay}) إلى ${finalBot.roomName || newRoomId} | كان شغال=${wasRunning}`);
              return replyToChild({
                ok: true,
                action: "change_room",
                roomChanged: true,
                restarted: wasRunning,
                connected: settledConnected,
                roomId: newRoomId,
                roomName: finalBot.roomName || finalBot.room_name || "",
                bot: formatBotSummary(finalBot)
              });
            } finally {
              changingRoomBots.delete(targetBot.id);
            }
          }

          if (action === "delete") {
            const summaryBefore = formatBotSummary(targetBot);
            await deleteBotFromSystem(targetBot.id);
            addLog(id, `🗑️ [Bot Maker DM] المستخدم @${senderUsername || senderUserId} حذف البوت (${targetDisplay} / ${targetBot.id}) نهائياً من الموقع عبر الخاص.`);
            return replyToChild({
              ok: true,
              action: "delete",
              deleted: true,
              bot: summaryBefore
            });
          }

          return replyToChild({ ok: false, reason: "unknown_action" });
        } catch (err: any) {
          addLog(id, `❌ [Bot Maker DM] خطأ أثناء تنفيذ (${action}) للبوت (${targetDisplay}): ${err?.message || err}`);
          return replyToChild({ ok: false, reason: err?.message || "internal_error" });
        }
      })();
      return;
    }

    if (msg && msg.serverAction === "tjrib_log_blocked") {
      try {
        const callingBot = getBots().find(b => b.id === id);
        if (isBotTjribIdentity(callingBot)) {
          appendBotTjribLog({
            channel: (msg.channel === "dm" || msg.channel === "whisper" || msg.channel === "chat") ? msg.channel : "chat",
            username: String(msg.senderUsername || "").replace(/^@/, "").trim() || String(msg.senderUserId || "unknown"),
            userId: msg.senderUserId ? String(msg.senderUserId) : undefined,
            authorized: false,
            status: "blocked",
            prompt: String(msg.prompt || "").slice(0, 400),
            replyPreview: "تم التجاهل بصمت تام (المرسل ليس أدمن روحي)"
          });
        }
      } catch {}
      return;
    }

    if (msg && msg.serverAction === "tjrib_ai_execute" && msg.reqId) {
      const reqId = String(msg.reqId);
      const replyToChild = (result: any) => {
        try {
          if (child && child.send) {
            child.send({ serverActionReplyId: reqId, result });
          }
        } catch (e) {}
      };

      (async () => {
        try {
          const callingBot = getBots().find(b => b.id === id);
          if (!isBotTjribIdentity(callingBot)) {
            return replyToChild({ ok: false, silentIgnore: true, reason: "unauthorized_bot" });
          }

          const senderUserId = String(msg.senderUserId || "").trim();
          let senderUsername = String(msg.senderUsername || "").replace(/^@/, "").trim();
          if (!senderUsername && senderUserId) {
            senderUsername = (await fetchUsernameFromWebApi(senderUserId).catch(() => null)) || "";
          }

          const requesterRole = getTjribRequesterRole(senderUserId, senderUsername);
          if (requesterRole === "unauthorized") {
            appendBotTjribLog({
              channel: (msg.channel === "dm" || msg.channel === "whisper" || msg.channel === "chat") ? msg.channel : "chat",
              username: senderUsername || senderUserId || "unknown",
              userId: senderUserId || undefined,
              authorized: false,
              status: "blocked",
              prompt: String(msg.prompt || "").slice(0, 400),
              replyPreview: "تم الرفض مع إرسال رسالة الاعتذار المخصصة (ليس موظفاً ولا أدمن روحي)"
            });
            return replyToChild({
              ok: false,
              unauthorized: true,
              reply: TJRIB_UNAUTHORIZED_REPLY
            });
          }

          const tjribCfg = getBotTjribConfig();
          const ch: "dm" | "whisper" | "chat" =
            msg.channel === "dm" ? "dm" : (msg.channel === "whisper" ? "whisper" : "chat");
          if (
            (ch === "dm" && !tjribCfg.respondInDm) ||
            (ch === "whisper" && !tjribCfg.respondInWhisper) ||
            (ch === "chat" && !tjribCfg.respondInRoomChat)
          ) {
            return replyToChild({ ok: false, silentIgnore: true, reason: "channel_disabled" });
          }

          const prompt = String(msg.prompt || "").trim();
          if (!prompt) {
            return replyToChild({ ok: false, silentIgnore: true, reason: "empty_prompt" });
          }

          const architectName = callingBot?.realName || callingBot?.bot_name || callingBot?.name || "Bot_tjrib55";
          const roleLabel = requesterRole === "employee" ? "الموظف" : "الأدمن الروحي";
          addLog(id, `🧠 [@${architectName} AI] تنفيذ طلب من ${roleLabel} @${senderUsername || senderUserId} (${ch}): ${prompt.slice(0, 140)}`);

          const { runTjribAiArchitect } = await import("./tjribArchitect.js");
          const result = await runTjribAiArchitect({
            prompt,
            channel: ch,
            requesterRole,
            requestedBy: senderUsername || senderUserId,
            requestedByUserId: senderUserId || undefined,
            mode: "apply",
            deferRestartIfTargetBotId: id
          });

          if (result.pendingSelfRestart) {
            setTimeout(() => {
              restartAttempts.set(id, 0);
              restartBot(id).catch(() => {});
            }, 1800);
          }

          return replyToChild(result);
        } catch (err: any) {
          addLog(id, `❌ [@Bot_tjrib55 AI Error]: ${err?.message || err}`);
          return replyToChild({
            ok: false,
            reply: `❌ تعذر تنفيذ الطلب: ${err?.message || "خطأ داخلي"}`
          });
        }
      })();
      return;
    }

    if (msg && (msg.type === "status" || msg.type === "status_update" || msg.type === "bot_info")) {
      const isActiveChild = activeProcesses.get(id) === child;
      if (!isActiveChild || stoppingBots.has(id) || changingRoomBots.has(id)) {
        return;
      }

      const payload = msg.payload || msg;
      const detailsStr = typeof payload.errorDetails === 'object'
        ? (payload.errorDetails.message || JSON.stringify(payload.errorDetails))
        : String(payload.errorDetails || payload.details || '');
      const isFatalAuth = !!(payload.authError || isPermanentBotAuthOrConfigError(detailsStr));

      let appliedStatusUpdate = false;
      let statusFieldChanged = false;
      mutateBot(id, current => {
        if (stoppingBots.has(id) || changingRoomBots.has(id) || current.stoppedByUser || current.status === 'Stopped') {
          return false;
        }
        let changed = false;
        if (payload.status) {
          if (current.status !== payload.status || (current.errorDetails || '') !== detailsStr) {
            current.status = payload.status;
            current.errorDetails = detailsStr;
            changed = true;
            statusFieldChanged = true;
          }
          if (isFatalAuth && !current.stoppedByUser) {
            current.stoppedByUser = true;
            changed = true;
          }
        }
        if (msg.realName || msg.username || msg.bot_name) {
          const detected = String(msg.realName || msg.username || msg.bot_name).trim();
          if (detected && !/^_+(\d+_)?bot$/i.test(detected) && detected !== `bot_${id}`) {
            if (current.realName !== detected || current.bot_name !== detected || !current.realNameAutoResolved) {
              current.realName = detected;
              current.bot_name = detected;
              current.realNameAutoResolved = true;
              changed = true;
            }
          }
        }
        if (msg.botUserId || msg.userId) {
          const nextUid = String(msg.botUserId || msg.userId).trim();
          if (nextUid && current.botUserId !== nextUid) {
            current.botUserId = nextUid;
            changed = true;
          }
        }
        if (msg.roomName || msg.room_name) {
          const rName = String(msg.roomName || msg.room_name).trim();
          if (rName && (current.roomName !== rName || current.room_name !== rName)) {
            current.roomName = rName;
            current.room_name = rName;
            changed = true;
          }
        }
        if (typeof msg.privilegeWarning === 'string' && (current.privilegeWarning || '') !== msg.privilegeWarning) {
          current.privilegeWarning = msg.privilegeWarning;
          changed = true;
        }
        if (typeof msg.visibilityWarning === 'string' && (current.visibilityWarning || '') !== msg.visibilityWarning) {
          current.visibilityWarning = msg.visibilityWarning;
          changed = true;
        }
        if (!changed) {
          return false;
        }
        current.updatedAt = nextMonotonicIso(current.updatedAt);
        appliedStatusUpdate = statusFieldChanged;
        return true;
      });

      if (appliedStatusUpdate && payload.status) {
        addLog(id, `[Status Update] ${payload.status}: ${detailsStr}`);
        if (payload.status === "Running") {
          restartAttempts.set(id, 0);
        } else if (isFatalAuth) {
          addLog(id, `🛑 تم إيقاف إعادة المحاولة التلقائية لهذا البوت بسبب خطأ مصادقة دائم (${detailsStr}) لمنع حظر الاتصال (HTTP 429) عن بقية البوتات.`);
          try {
            child.kill("SIGKILL");
          } catch (e) {}
          activeProcesses.delete(id);
        }
      }
    }
  });

  // Handle exit
  child.on("exit", (code, signal) => {
    const isCurrentActive = activeProcesses.get(id) === child;
    const lifetime = Date.now() - startTime;
    
    if (isCurrentActive) {
      activeProcesses.delete(id);
    }

    for (const [queryId, query] of pendingIpcQueries.entries()) {
      if (query.botId === id) {
        clearTimeout(query.timeout);
        query.reject(new Error("تم إيقاف البوت أو فصله بشكل مفاجئ أثناء جلب البيانات."));
        pendingIpcQueries.delete(queryId);
      }
    }
    
    const current = getBots().find(b => b.id === id);

    if (current && isBotMakerIdentity(current) && latestBotMakerBroadcastJob.running) {
      latestBotMakerBroadcastJob = {
        ...latestBotMakerBroadcastJob,
        running: false,
        phase: "error",
        finishedAt: new Date().toISOString(),
        error: "توقفت عملية بوت @BOT_MAKER555 أثناء الإرسال الجماعي."
      };
    }
    
    if (!isCurrentActive) {
      addLog(id, `Process PID ${child.pid} exited (replaced or stopped). Ignoring to prevent restart loop.`);
      return;
    }

    const isStartupCrash = code !== 0 && code !== null && lifetime < 4000;
    if (isStartupCrash && current && current.status !== 'Stopped') {
      const stderrLines = lastStderrMessages.get(id) || [];
      const errorMsg = stderrLines.length > 0 
        ? stderrLines.join("\n") 
        : `Process exited immediately with code ${code}`;
      
      const isExplicitAuthError = (
        errorMsg.includes("AuthenticationError") || 
        errorMsg.includes("API token not found") ||
        errorMsg.includes("Invalid API token") ||
        errorMsg.includes("Please supply a valid bot token") || 
        errorMsg.includes("Invalid bot token") ||
        errorMsg.includes("Bot authentication failed") ||
        /\b(401 Unauthorized|403 Forbidden|404 Not Found)\b/i.test(errorMsg)
      ) && !errorMsg.includes("CloseEvent") && !errorMsg.includes("WebSocket") && !errorMsg.includes("ECONNRESET") && !errorMsg.includes("ETIMEDOUT");

      if (isExplicitAuthError) {
        addLog(id, `❌ Bot token or room ID invalid: ${errorMsg}`);
        mutateBot(id, botRef => {
          if (botRef.status === 'Stopped' || botRef.stoppedByUser) return false;
          botRef.status = 'Error';
          botRef.stoppedByUser = true;
          botRef.errorDetails = "توكن البوت أو معرف الغرفة غير صحيح. يرجى التأكد من المفاتيح والمعرفات في إعدادات البوت.";
          botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
          return true;
        });
        return;
      } else {
        addLog(id, `⚠️ Temporary connection glitch on startup. Scheduling seamless auto-restart...`);
      }
    }

    const latestCurrent = getBots().find(b => b.id === id);
    const isExplicitlyStoppedByUser = latestCurrent
      ? (!!latestCurrent.stoppedByUser || latestCurrent.status === 'Stopped' || isPermanentBotAuthOrConfigError(latestCurrent.errorDetails) || stoppingBots.has(id) || changingRoomBots.has(id))
      : true;

    if (latestCurrent && !isExplicitlyStoppedByUser) {
      const attempts = restartAttempts.get(id) || 0;
      if (attempts < 50) {
        restartAttempts.set(id, attempts + 1);
        const delay = Math.min(1000 * Math.pow(1.2, attempts), 8000);
        addLog(id, `⚠️ Process exited unexpectedly (code ${code}, signal ${signal}). Auto-restarting in ${(delay / 1000).toFixed(1)} seconds... (Attempt ${attempts + 1})`);
        console.log(`⚠️ Bot process ${id} exited. Auto-restarting in ${(delay / 1000).toFixed(1)} seconds... (Attempt ${attempts + 1})`);

        const timer = setTimeout(() => {
          pendingRestarts.delete(id);
          if (stoppingBots.has(id) || changingRoomBots.has(id)) return;
          const checkAgain = getBots().find(b => b.id === id);
          if (checkAgain && !checkAgain.stoppedByUser && checkAgain.status !== 'Stopped') {
            try {
              startBot(id);
            } catch (err: any) {
              addLog(id, `❌ Failed to auto-restart bot: ${err.message}`);
            }
          }
        }, delay);
        pendingRestarts.set(id, timer);
      } else {
        addLog(id, `⚠️ Exceeded max initial restart attempts. Supervisor daemon will continue auto-recovering every 30s...`);
        restartAttempts.set(id, 0);
      }
    } else {
      addLog(id, `Process exited with code ${code} and signal ${signal}`);
      mutateBot(id, botRef => {
        if (botRef.status !== 'Stopped' || !botRef.stoppedByUser) {
          botRef.status = 'Stopped';
          botRef.stoppedByUser = true;
          botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
          return true;
        }
        return false;
      });
    }
  });
}

export async function stopBot(id: string): Promise<Bot | undefined> {
  stoppingBots.add(id);
  const pending = pendingRestarts.get(id);
  if (pending) {
    clearTimeout(pending);
    pendingRestarts.delete(id);
  }
  lastBotHeartbeat.delete(id);
  lastSupervisorAttempt.delete(id);
  restartAttempts.set(id, 0);

  // Detach active child immediately BEFORE waiting so no supervisor/IPC tick treats it as Running
  const child = activeProcesses.get(id);
  if (child) {
    activeProcesses.delete(id);
  }

  let savedPid: number | undefined;
  const bot = mutateBot(id, botRef => {
    savedPid = botRef.pid;
    botRef.status = 'Stopped';
    botRef.stoppedByUser = true;
    botRef.errorDetails = '';
    botRef.privilegeWarning = '';
    botRef.visibilityWarning = '';
    botRef.pid = undefined;
    botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
    return true;
  }) || undefined;

  if (child) {
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        resolve();
      };
      child.once("exit", done);
      child.once("close", done);
      const killTimer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch (e) {}
        done();
      }, 1200);
      try {
        child.send({ type: "save_and_exit" });
      } catch (e) {
        try { child.kill("SIGKILL"); } catch {}
        done();
      }
    });
    addLog(id, "Process terminated gracefully.");
  }

  // Reject any pending IPC queries for this bot
  for (const [queryId, query] of pendingIpcQueries.entries()) {
    if (query.botId === id) {
      clearTimeout(query.timeout);
      query.reject(new Error("تم إيقاف تشغيل البوت."));
      pendingIpcQueries.delete(queryId);
    }
  }

  if (savedPid) {
    killVerifiedBotOsPid(savedPid, id);
  }

  // Deep OS scan: ensure ANY lingering or orphan processes running this bot file are terminated
  try {
    const output = execSync("ps aux").toString();
    const lines = output.split("\n");
    for (const line of lines) {
      if (line.includes(`bots/${id}.cjs`) && !line.includes("grep")) {
        const parts = line.trim().split(/\s+/);
        const pid = parseInt(parts[1], 10);
        if (killVerifiedBotOsPid(pid, id)) {
          console.log(`🛑 [stopBot] Terminated orphan process PID ${pid} for bot ${id}`);
        }
      }
    }
  } catch (err) {}

  // Flush final snapshot to master vault & re-assert Stopped status on disk
  syncBotVaultToMaster(id, true);
  const afterBot = mutateBot(id, botRef => {
    if (botRef.status !== 'Stopped' || !botRef.stoppedByUser || botRef.pid !== undefined) {
      botRef.status = 'Stopped';
      botRef.stoppedByUser = true;
      botRef.pid = undefined;
      botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
      return true;
    }
    return false;
  }) || undefined;
  stoppingBots.delete(id);

  return afterBot || bot;
}

export async function restartBot(id: string): Promise<Bot | undefined> {
  await stopBot(id);

  mutateBot(id, bot => {
    if (!bot.isCustomCode) {
      bot.code = getDefaultBotCode();
    }
    bot.status = 'Stopped';
    bot.stoppedByUser = false;
    bot.errorDetails = '';
    if (bot.pid) {
      killVerifiedBotOsPid(bot.pid, id);
      bot.pid = undefined;
    }
    bot.updatedAt = nextMonotonicIso(bot.updatedAt);
    return true;
  });

  restartAttempts.set(id, 0);
  startBot(id);

  return getBots().find(b => b.id === id);
}

export async function deleteBotFromSystem(id: string): Promise<boolean> {
  if (!id) return false;
  addDeletedBotId(id);

  await stopBot(id).catch(() => {});

  let existed = false;
  mutateBots(bots => {
    existed = bots.some(b => b.id === id);
    return bots.filter(b => b.id !== id);
  }, { allowDeletion: true });
  deleteCustomBotCode(id);
  removeBotMakerCreatorByBotId(id);

  try {
    const botFilePath = path.join(BOTS_DIR, `${id}.cjs`);
    if (fs.existsSync(botFilePath)) {
      fs.unlinkSync(botFilePath);
    }
  } catch (e) {}

  void syncSupabaseDeleteBot(id);
  return existed;
}

export async function forceClaimBotSession(id: string): Promise<Bot | undefined> {
  const child = activeProcesses.get(id);
  if (child && child.send) {
    try {
      child.send({ type: "force_reconnect" });
      const hb = lastBotHeartbeat.get(id);
      if (hb) {
        hb.isStandby = false;
        lastBotHeartbeat.set(id, hb);
      }
      addLog(id, "⚡ تم إرسال أمر استعادة السيطرة المباشرة على جلسة البوت ليعمل بأعلى أولوية في الغرفة.");
    } catch (e) {}
  } else {
    await startBot(id);
  }
  return getBots().find(b => b.id === id);
}
