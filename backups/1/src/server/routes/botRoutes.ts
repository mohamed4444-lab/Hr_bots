import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { Bot } from "../../types.js";
import {
  DATA_DIR,
  getBots,
  saveBots,
  getLogs,
  extractRoomId,
  addDeletedBotId,
  getDeletedBotIds,
  getDefaultBotCode
} from "../storage.js";
import {
  activeProcesses,
  lastBotHeartbeat,
  startBot,
  stopBot,
  restartBot,
  restartAttempts,
  forceClaimBotSession
} from "../botProcessManager.js";

const router = Router();
const deletedBotIds = new Set<string>(getDeletedBotIds());

// GET /api/bots
router.get("/bots", (req: Request, res: Response) => {
  const bots = getBots();
  const now = Date.now();
  const defaultCode = getDefaultBotCode();

  if (req.query.includeCode === "true") {
    const fullBots = bots.map(b => {
      const hb = lastBotHeartbeat.get(b.id);
      return {
        ...b,
        code: (b.isCustomCode && b.code) ? b.code : defaultCode,
        heartbeat: hb ? {
          lastBeat: hb.time,
          connected: hb.connected,
          isBotReady: hb.isBotReady,
          isStandby: !!hb.isStandby,
          reconnectAttempts: hb.reconnectAttempts || 0,
          reason: hb.reason,
          ageSeconds: Math.round((now - hb.time) / 1000)
        } : null
      };
    });
    return res.json(fullBots);
  }

  const lightBots = bots.map(b => {
    const hb = lastBotHeartbeat.get(b.id);
    return {
      ...b,
      code: b.isCustomCode ? b.code : "",
      heartbeat: hb ? {
        lastBeat: hb.time,
        connected: hb.connected,
        isBotReady: hb.isBotReady,
        isStandby: !!hb.isStandby,
        reconnectAttempts: hb.reconnectAttempts || 0,
        reason: hb.reason,
        ageSeconds: Math.round((now - hb.time) / 1000)
      } : null
    };
  });
  res.json(lightBots);
});

// GET /api/bots/:id
router.get("/bots/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  const bots = getBots();
  const bot = bots.find(b => b.id === id);
  if (!bot) {
    return res.status(404).json({ error: "Bot not found" });
  }
  const hb = lastBotHeartbeat.get(bot.id);
  const fullBot = {
    ...bot,
    code: (bot.isCustomCode && bot.code) ? bot.code : getDefaultBotCode(),
    heartbeat: hb ? {
      lastBeat: hb.time,
      connected: hb.connected,
      isBotReady: hb.isBotReady,
      isStandby: !!hb.isStandby,
      reconnectAttempts: hb.reconnectAttempts || 0,
      reason: hb.reason,
      ageSeconds: Math.round((Date.now() - hb.time) / 1000)
    } : null
  };
  res.json(fullBot);
});

// POST /api/bots/:id/claim - استعادة السيطرة المباشرة على جلسة البوت وطرد التداخل الخارجي
router.post("/bots/:id/claim", async (req: Request, res: Response) => {
  const { id } = req.params;
  const bot = await forceClaimBotSession(id);
  if (!bot) {
    return res.status(404).json({ error: "Bot not found" });
  }
  res.json({ success: true, message: "تم إرسال أمر استعادة السيطرة بنجاح", bot });
});

// POST /api/bots
router.post("/bots", (req: Request, res: Response) => {
  const { name, realName, bot_name, token, originalUrl, ownerUsername, webhookUrl } = req.body;
  if (!token || !originalUrl) {
    return res.status(400).json({ error: "Token and Room ID/URL are required" });
  }

  const roomId = extractRoomId(originalUrl);
  if (!roomId) {
    return res.status(400).json({ error: "Invalid Room ID or Highrise URL format" });
  }

  const detectedRealName = realName || bot_name || "";

  const bots = getBots();
  const newBot: Bot = {
    id: Math.random().toString(36).substring(2, 11),
    name: name || "My Awesome Bot",
    realName: detectedRealName,
    bot_name: detectedRealName,
    token: token.trim(),
    roomId,
    originalUrl,
    code: "",
    status: 'Stopped',
    createdAt: new Date().toISOString(),
    ownerUsername: ownerUsername || "",
    webhookUrl: webhookUrl || "",
    features: {
      welcome: true,
      trivia: true,
      joke: true,
      wyr: true,
      time: true,
      fortune: true,
      emotes: true,
      warp: true,
      jail: true
    }
  };

  bots.push(newBot);
  saveBots(bots);
  res.status(201).json(newBot);
});

// POST /api/bots/sync
router.post("/bots/sync", (req: Request, res: Response) => {
  const localBots = req.body;
  if (!Array.isArray(localBots)) {
    return res.status(400).json({ error: "Invalid body format" });
  }

  const bots = getBots();
  let updated = false;

  for (const lb of localBots) {
    if (deletedBotIds.has(lb.id)) {
      continue;
    }
    const existing = bots.find(b => b.id === lb.id);
    if (existing) {
      if ((!existing.token && lb.token) || (!existing.roomId && lb.roomId) || (existing.name.includes("المسترجع") && lb.name && !lb.name.includes("المسترجع"))) {
        if (lb.token) existing.token = lb.token;
        if (lb.roomId) existing.roomId = lb.roomId;
        if (lb.originalUrl) existing.originalUrl = lb.originalUrl;
        if (lb.name && !lb.name.includes("المسترجع")) existing.name = lb.name;
        if (lb.realName) existing.realName = lb.realName;
        if (lb.bot_name) existing.bot_name = lb.bot_name;
        updated = true;
      }
    } else {
      bots.push({
        id: lb.id,
        name: lb.name || "Sync Bot",
        token: lb.token,
        roomId: lb.roomId,
        originalUrl: lb.originalUrl,
        code: lb.code || getDefaultBotCode(),
        status: (lb.status === 'Running' && !lb.stoppedByUser) ? 'Running' : 'Stopped',
        stoppedByUser: lb.status === 'Stopped' || !!lb.stoppedByUser,
        createdAt: lb.createdAt || new Date().toISOString(),
        ownerUsername: lb.ownerUsername || "",
        webhookUrl: lb.webhookUrl || "",
        isCustomCode: lb.isCustomCode || false,
        features: lb.features || {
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
      });
      updated = true;
    }
  }

  if (updated) {
    saveBots(bots);
    for (const bot of bots) {
      if (bot.status === 'Running' && !bot.stoppedByUser && !activeProcesses.has(bot.id)) {
        try {
          startBot(bot.id);
        } catch (e: any) {
          console.error(`Failed to auto-restart synced bot ${bot.id}: ${e.message}`);
        }
      }
    }
  }

  res.json(bots);
});

// PUT /api/bots/:id
router.put("/bots/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, token, originalUrl, code, ownerUsername, features, webhookUrl } = req.body;

  const bots = getBots();
  const botIndex = bots.findIndex(b => b.id === id);
  if (botIndex === -1) {
    return res.status(404).json({ error: "Bot not found" });
  }

  const bot = bots[botIndex];
  const wasRunning = bot.status === 'Running' || activeProcesses.has(id);

  if (wasRunning) {
    if (bot.pid) {
      try { process.kill(bot.pid, "SIGKILL"); } catch (e) {}
      bot.pid = undefined;
    }
    const child = activeProcesses.get(id);
    if (child) {
      try { child.kill("SIGKILL"); } catch (e) {}
      activeProcesses.delete(id);
    }
  }

  if (name !== undefined) bot.name = name;
  if (req.body.realName !== undefined) {
    bot.realName = req.body.realName;
    bot.bot_name = req.body.realName;
  } else if (req.body.bot_name !== undefined) {
    bot.realName = req.body.bot_name;
    bot.bot_name = req.body.bot_name;
  }
  if (token !== undefined) {
    bot.token = token.trim();
    bot.errorDetails = '';
  }
  if (originalUrl !== undefined) {
    bot.originalUrl = originalUrl;
    bot.roomId = extractRoomId(originalUrl);
    bot.errorDetails = '';
  }
  if (code !== undefined) {
    bot.code = code;
    bot.isCustomCode = true;
  }
  if (req.body.isCustomCode !== undefined) {
    bot.isCustomCode = req.body.isCustomCode;
  }
  if (ownerUsername !== undefined) bot.ownerUsername = ownerUsername;
  if (features !== undefined) bot.features = features;
  if (webhookUrl !== undefined) bot.webhookUrl = webhookUrl;

  if (wasRunning) {
    bot.status = 'Running';
    bot.stoppedByUser = false;
    bot.errorDetails = '';
  }

  saveBots(bots);

  if (wasRunning) {
    try {
      restartAttempts.set(id, 0);
      startBot(id);
    } catch (err: any) {
      console.error(`Failed to auto-restart bot ${id} after configuration update:`, err.message);
    }
  }

  const updatedBots = getBots();
  const updatedBot = updatedBots.find(b => b.id === id);
  res.json(updatedBot || bot);
});

// POST /api/bots/:id/change-room
router.post("/bots/:id/change-room", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { originalUrl } = req.body;

  if (!originalUrl) {
    return res.status(400).json({ error: "رابط الغرفة الجديد مطلوب!" });
  }

  const roomId = extractRoomId(originalUrl);
  if (!roomId) {
    return res.status(400).json({ error: "رابط الغرفة غير صالح أو لم نتمكن من استخراج الـ ID!" });
  }

  const bots = getBots();
  const botIndex = bots.findIndex(b => b.id === id);
  if (botIndex === -1) {
    return res.status(404).json({ error: "لم يتم العثور على البوت!" });
  }

  const bot = bots[botIndex];
  const wasRunning = bot.status === 'Running' || activeProcesses.has(id);

  if (wasRunning) {
    await stopBot(id);
  }

  bot.originalUrl = originalUrl;
  bot.roomId = roomId;
  bot.errorDetails = '';

  // Synchronize room_id in bot_data_<id>.json if present
  try {
    const botDataPath = path.join(DATA_DIR, `bot_data_${id}.json`);
    if (fs.existsSync(botDataPath)) {
      const cfg = JSON.parse(fs.readFileSync(botDataPath, "utf8"));
      cfg.room_id = roomId;
      cfg.room_link = originalUrl;
      fs.writeFileSync(botDataPath, JSON.stringify(cfg, null, 2));
    }
  } catch (e) {}

  saveBots(bots);

  if (wasRunning) {
    try {
      restartAttempts.set(id, 0);
      startBot(id);
      const updatedBots = getBots();
      const updatedBot = updatedBots.find(b => b.id === id);
      return res.json({ success: true, bot: updatedBot || bot, restarted: true });
    } catch (error: any) {
      const updatedBots = getBots();
      const updatedBot = updatedBots.find(b => b.id === id);
      if (updatedBot) {
        updatedBot.status = 'Error';
        updatedBot.errorDetails = error.message;
        saveBots(updatedBots);
      }
      return res.json({ success: true, bot: updatedBot || bot, restarted: false, error: error.message });
    }
  }

  res.json({ success: true, bot, restarted: false });
});

// POST /api/bots/:id/change-token
router.post("/bots/:id/change-token", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { token } = req.body;

  if (!token || typeof token !== "string" || !token.trim()) {
    return res.status(400).json({ error: "توكن البوت الجديد مطلوب ولا يمكن تركه فارغاً!" });
  }

  const cleanToken = token.trim();
  const bots = getBots();
  const botIndex = bots.findIndex(b => b.id === id);
  if (botIndex === -1) {
    return res.status(404).json({ error: "لم يتم العثور على البوت!" });
  }

  const bot = bots[botIndex];
  const wasRunning = bot.status === 'Running' || activeProcesses.has(id);

  if (wasRunning) {
    await stopBot(id);
  }

  bot.token = cleanToken;
  bot.errorDetails = '';
  saveBots(bots);

  if (wasRunning) {
    try {
      restartAttempts.set(id, 0);
      startBot(id);
      const updatedBots = getBots();
      const updatedBot = updatedBots.find(b => b.id === id);
      return res.json({ success: true, bot: updatedBot || bot, restarted: true });
    } catch (error: any) {
      const updatedBots = getBots();
      const updatedBot = updatedBots.find(b => b.id === id);
      if (updatedBot) {
        updatedBot.status = 'Error';
        updatedBot.errorDetails = error.message;
        saveBots(updatedBots);
      }
      return res.json({ success: true, bot: updatedBot || bot, restarted: false, error: error.message });
    }
  }

  res.json({ success: true, bot, restarted: false });
});

// DELETE /api/bots/:id
router.delete("/bots/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  deletedBotIds.add(id);
  addDeletedBotId(id);
  
  const child = activeProcesses.get(id);
  if (child) {
    try { child.kill("SIGKILL"); } catch (e) {}
    activeProcesses.delete(id);
  }

  const bots = getBots();
  const bot = bots.find(b => b.id === id);
  if (bot && bot.pid) {
    try { process.kill(bot.pid, "SIGKILL"); } catch (e) {}
  }

  try {
    const output = execSync("ps aux").toString();
    const lines = output.split("\n");
    for (const line of lines) {
      if (line.includes(`${id}.cjs`)) {
        const parts = line.trim().split(/\s+/);
        const pid = parseInt(parts[1], 10);
        if (pid && pid !== process.pid) {
          try {
            process.kill(pid, "SIGKILL");
          } catch (e) {}
        }
      }
    }
  } catch (err) {}

  const filtered = bots.filter(b => b.id !== id);
  saveBots(filtered);
  res.json({ success: true });
});

// GET /api/bots/:id/logs
router.get("/bots/:id/logs", (req: Request, res: Response) => {
  const { id } = req.params;
  const logs = getLogs(id);
  res.json({ logs });
});

// POST /api/bots/:id/start
router.post("/bots/:id/start", (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    restartAttempts.set(id, 0);
    startBot(id);
    const bots = getBots();
    const bot = bots.find(b => b.id === id);
    res.json({ success: true, bot });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/bots/:id/stop
router.post("/bots/:id/stop", async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const bot = await stopBot(id);
    res.json({ success: true, bot });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/bots/:id/restart
router.post("/bots/:id/restart", async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const bot = await restartBot(id);
    res.json({ success: true, bot });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
