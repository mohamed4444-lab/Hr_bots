import fs from "fs";
import path from "path";
import { fork, ChildProcess, execSync } from "child_process";
import { Bot } from "../types.js";
import {
  BOTS_DIR,
  getBots,
  saveBots,
  addLog,
  getDefaultBotCode,
  isPermanentBotAuthOrConfigError
} from "./storage.js";
import { BOT_COMPATIBILITY_LAYER } from "./botCompatibilityLayer.js";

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

// IPC Pending Queries
export const pendingIpcQueries = new Map<string, {
  resolve: (data: any) => void;
  reject: (err: any) => void;
  timeout: NodeJS.Timeout;
  botId: string;
}>();

export function queryBotIpc(botId: string, queryType: string, payload: any = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const child = activeProcesses.get(botId);
    if (!child || !child.send) {
      return reject(new Error("البوت غير متصل حالياً"));
    }
    const queryId = "q_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
    const timeout = setTimeout(() => {
      pendingIpcQueries.delete(queryId);
      reject(new Error("انتهت مهلة استجابة البوت (Timeout)"));
    }, 8000);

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

  // If already running, kill first
  const existing = activeProcesses.get(id);
  if (existing) {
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
  for (const otherBot of bots) {
    if (otherBot.id !== id && otherBot.token === bot.token && otherBot.status === 'Running') {
      console.warn(`⚠️ [Token Conflict] Bot "${otherBot.name}" (${otherBot.id}) is using the same token as "${bot.name}" (${id}). Stopping the older bot to prevent mutual Highrise disconnect loops...`);
      addLog(otherBot.id, `⚠️ تم إيقاف البوت تلقائياً لأن هناك بوتاً آخر ("${bot.name}") يستخدم نفس التوكن (لا يمكن لتوكن واحد أن يتصل من مكانين معاً).`);
      otherBot.status = 'Stopped';
      otherBot.stoppedByUser = true;
      otherBot.errorDetails = `تم الإيقاف بسبب تشغيل بوت آخر بنفس التوكن: ${bot.name}`;
      const otherProc = activeProcesses.get(otherBot.id);
      if (otherProc) {
        try { otherProc.kill("SIGKILL"); } catch (e) {}
        activeProcesses.delete(otherBot.id);
      }
    }
  }
  saveBots(bots);

  // Kill via stored pid if exists (to prevent orphans)
  if (bot.pid) {
    try {
      process.kill(bot.pid, "SIGKILL");
    } catch (e) {}
  }

  // Write bot file (.cjs to force CommonJS mode)
  const filePath = path.join(BOTS_DIR, `${id}.cjs`);
  const templateCode = getDefaultBotCode();
  let codeToRun = (bot.isCustomCode && bot.code) ? bot.code : templateCode;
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

  const child = fork(filePath, [], {
    execArgv: ['--max-old-space-size=512'],
    env: {
      ...process.env,
      BOT_ID: bot.id,
      BOT_TOKEN: bot.token,
      ROOM_ID: bot.roomId,
      OWNER_USERNAME: bot.ownerUsername || "",
      BOT_FEATURES: JSON.stringify(featuresToSend),
      WEBHOOK_URL: bot.webhookUrl || ""
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"]
  });

  activeProcesses.set(id, child);

  bot.status = 'Running';
  bot.stoppedByUser = false;
  bot.errorDetails = '';
  bot.pid = child.pid || undefined;
  saveBots(bots);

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

    if (msg && (msg.type === "status" || msg.type === "status_update" || msg.type === "bot_info")) {
      const updated = getBots();
      const current = updated.find(b => b.id === id);
      const payload = msg.payload || msg;
      const detailsStr = typeof payload.errorDetails === 'object'
        ? (payload.errorDetails.message || JSON.stringify(payload.errorDetails))
        : String(payload.errorDetails || payload.details || '');
      const isFatalAuth = !!(payload.authError || isPermanentBotAuthOrConfigError(detailsStr));

      if (current) {
        if (payload.status) {
          current.status = payload.status;
          current.errorDetails = detailsStr;
          if (isFatalAuth) {
            current.stoppedByUser = true;
          }
        }
        if (msg.realName || msg.username || msg.bot_name) {
          const detected = msg.realName || msg.username || msg.bot_name;
          current.realName = detected;
          current.bot_name = detected;
        }
        saveBots(updated);
      }
      if (payload.status) {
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
    
    const updated = getBots();
    const current = updated.find(b => b.id === id);
    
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
        current.status = 'Error';
        current.stoppedByUser = true;
        current.errorDetails = "توكن البوت أو معرف الغرفة غير صحيح. يرجى التأكد من المفاتيح والمعرفات في إعدادات البوت.";
        saveBots(updated);
        return;
      } else {
        addLog(id, `⚠️ Temporary connection glitch on startup. Scheduling seamless auto-restart...`);
      }
    }

    const isExplicitlyStoppedByUser = current ? (!!current.stoppedByUser || isPermanentBotAuthOrConfigError(current.errorDetails)) : false;

    if (current && !isExplicitlyStoppedByUser) {
      const attempts = restartAttempts.get(id) || 0;
      if (attempts < 50) {
        restartAttempts.set(id, attempts + 1);
        const delay = Math.min(1000 * Math.pow(1.2, attempts), 8000);
        addLog(id, `⚠️ Process exited unexpectedly (code ${code}, signal ${signal}). Auto-restarting in ${(delay / 1000).toFixed(1)} seconds... (Attempt ${attempts + 1})`);
        console.log(`⚠️ Bot process ${id} exited. Auto-restarting in ${(delay / 1000).toFixed(1)} seconds... (Attempt ${attempts + 1})`);
        
        const timer = setTimeout(() => {
          pendingRestarts.delete(id);
          const checkAgain = getBots().find(b => b.id === id);
          if (checkAgain && !checkAgain.stoppedByUser) {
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
      if (current && current.status !== 'Stopped' && current.status !== 'Error') {
        current.status = 'Stopped';
        saveBots(updated);
      }
    }
  });
}

export async function stopBot(id: string): Promise<Bot | undefined> {
  const pending = pendingRestarts.get(id);
  if (pending) {
    clearTimeout(pending);
    pendingRestarts.delete(id);
  }
  lastBotHeartbeat.delete(id);
  lastSupervisorAttempt.delete(id);
  restartAttempts.set(id, 0);

  const bots = getBots();
  const bot = bots.find(b => b.id === id);
  if (bot) {
    bot.status = 'Stopped';
    bot.stoppedByUser = true;
    bot.errorDetails = '';
    bot.pid = undefined;
    saveBots(bots);
  }

  const child = activeProcesses.get(id);
  if (child) {
    try {
      child.send({ type: "save_and_exit" });
    } catch (e) {}
    await new Promise(resolve => setTimeout(resolve, 80));
    try {
      child.kill("SIGKILL");
    } catch (e) {}
    activeProcesses.delete(id);
    addLog(id, "Process terminated gracefully by user request.");
  }

  // Reject any pending IPC queries for this bot
  for (const [queryId, query] of pendingIpcQueries.entries()) {
    if (query.botId === id) {
      clearTimeout(query.timeout);
      query.reject(new Error("تم إيقاف تشغيل البوت."));
      pendingIpcQueries.delete(queryId);
    }
  }

  if (bot && bot.pid) {
    try {
      process.kill(bot.pid, "SIGKILL");
    } catch (e) {}
  }

  // Deep OS scan: ensure ANY lingering or orphan processes running this bot file are terminated
  try {
    const output = execSync("ps aux").toString();
    const lines = output.split("\n");
    for (const line of lines) {
      if (line.includes(`bots/${id}.cjs`) || line.includes(`${id}.cjs`)) {
        const parts = line.trim().split(/\s+/);
        const pid = parseInt(parts[1], 10);
        if (pid && pid !== process.pid) {
          try {
            process.kill(pid, "SIGKILL");
            console.log(`🛑 [stopBot] Terminated orphan process PID ${pid} for bot ${id}`);
          } catch (e) {}
        }
      }
    }
  } catch (err) {}

  return getBots().find(b => b.id === id) || bot;
}

export async function restartBot(id: string): Promise<Bot | undefined> {
  await stopBot(id);

  const bots = getBots();
  const bot = bots.find(b => b.id === id);
  if (bot) {
    if (!bot.isCustomCode) {
      bot.code = getDefaultBotCode();
    }
    bot.status = 'Stopped';
    bot.stoppedByUser = false;
    bot.errorDetails = '';
    if (bot.pid) {
      try { process.kill(bot.pid, "SIGKILL"); } catch (e) {}
      bot.pid = undefined;
    }
    saveBots(bots);
  }

  restartAttempts.set(id, 0);
  startBot(id);

  return getBots().find(b => b.id === id);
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
