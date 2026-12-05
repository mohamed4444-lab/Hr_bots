import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { Bot } from "../../types.js";
import {
  DATA_DIR,
  getBots,
  mutateBot,
  mutateBots,
  nextMonotonicIso,
  getLogs,
  clearBotLogs,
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
  forceClaimBotSession,
  deleteBotFromSystem,
  changingRoomBots,
  isPrimaryBotRunner
} from "../botProcessManager.js";
import { ROM_SWALIF_DEFAULT_EMOTES, ROM_SWALIF_DEFAULT_DURATIONS } from "../defaultEmotes.js";
import {
  refreshBotIdentityAndRoom,
  scheduleBackgroundBotsMetadataSync
} from "../highriseInfo.js";
import { createAndSeedBotRecord, removeBotMakerCreatorByBotId } from "../botCreator.js";
import { readAuthoritativeBotData, writeAuthoritativeBotData } from "../botDataPersistence.js";
import { flushPendingSupabaseSyncs, syncSupabaseDeleteBot } from "../supabaseSync.js";

const router = Router();
const deletedBotIds = new Set<string>(getDeletedBotIds());

// GET /api/bots
router.get("/bots", (req: Request, res: Response) => {
  if (isPrimaryBotRunner()) {
    scheduleBackgroundBotsMetadataSync();
  }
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

// POST /api/bots/:id/refresh-info - جلب وتحديث الاسم الحقيقي للبوت واسم الغرفة مباشرة من Highrise
router.post("/bots/:id/refresh-info", async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const result = await refreshBotIdentityAndRoom(id, { allowLiveProbe: true, forceRefresh: true });
    if (!result.bot) {
      return res.status(404).json({ error: "لم يتم العثور على البوت!" });
    }
    res.json({
      success: true,
      bot: result.bot,
      warning: result.error || undefined
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث معلومات البوت والغرفة" });
  }
});

// POST /api/bots/refresh-all-info - تحديث الاسم الحقيقي واسم الغرفة لجميع البوتات
router.post("/bots/refresh-all-info", async (req: Request, res: Response) => {
  try {
    const allowProbe = req.body?.probeStopped === true;
    const bots = getBots();
    for (const b of bots) {
      await refreshBotIdentityAndRoom(b.id, { allowLiveProbe: allowProbe, forceRefresh: true }).catch(() => {});
    }
    res.json({ success: true, bots: getBots() });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث معلومات البوتات" });
  }
});

// POST /api/bots
router.post("/bots", async (req: Request, res: Response) => {
  const { name, realName, bot_name, token, originalUrl, ownerUsername, webhookUrl } = req.body;
  if (!token || !originalUrl) {
    return res.status(400).json({ error: "Token and Room ID/URL are required" });
  }

  let newBot: Bot;
  try {
    newBot = createAndSeedBotRecord({
      name: name || "My Awesome Bot",
      realName: realName || bot_name || "",
      token,
      originalUrl,
      ownerUsername: ownerUsername || "",
      webhookUrl: webhookUrl || "",
      status: "Stopped"
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Invalid Room ID or Highrise URL format" });
  }

  // جلب اسم الغرفة واسم البوت الحقيقي تلقائياً فور الإنشاء
  try {
    const resolved = await refreshBotIdentityAndRoom(newBot.id, { allowLiveProbe: true, forceRefresh: true });
    if (resolved.bot) {
      return res.status(201).json(resolved.bot);
    }
  } catch (e) {}

  res.status(201).json(newBot);
});

// POST /api/bots/sync
router.post("/bots/sync", (req: Request, res: Response) => {
  const localBots = req.body;
  if (!Array.isArray(localBots)) {
    return res.status(400).json({ error: "Invalid body format" });
  }

  const persistentDeletedIds = new Set<string>(getDeletedBotIds());
  let updated = false;
  const newlyRecoveredRunningIds: string[] = [];

  const finalBots = mutateBots(bots => {
    for (const lb of localBots) {
      if (!lb || !lb.id || deletedBotIds.has(lb.id) || persistentDeletedIds.has(lb.id)) {
        continue;
      }
      const existing = bots.find(b => b.id === lb.id);
      if (existing) {
        if ((!existing.token && lb.token) || (!existing.roomId && lb.roomId) || (existing.name.includes("المسترجع") && lb.name && !lb.name.includes("المسترجع"))) {
          if (!existing.token && lb.token) {
            existing.token = lb.token;
            existing.tokenUpdatedAt = lb.tokenUpdatedAt || nextMonotonicIso(existing.tokenUpdatedAt, existing.updatedAt);
          }
          if (!existing.roomId && lb.roomId) {
            existing.roomId = lb.roomId;
            if (lb.originalUrl) existing.originalUrl = lb.originalUrl;
            existing.roomUpdatedAt = lb.roomUpdatedAt || nextMonotonicIso(existing.roomUpdatedAt, existing.updatedAt);
          }
          if (existing.name.includes("المسترجع") && lb.name && !lb.name.includes("المسترجع")) existing.name = lb.name;
          if (!existing.realName && lb.realName) existing.realName = lb.realName;
          if (!existing.bot_name && lb.bot_name) existing.bot_name = lb.bot_name;
          existing.updatedAt = nextMonotonicIso(existing.updatedAt);
          updated = true;
        }
      } else {
        const recoveredStopped = lb.status === 'Stopped' || !!lb.stoppedByUser;
        const nowIso = nextMonotonicIso(lb.updatedAt, lb.createdAt);
        bots.push({
          id: lb.id,
          name: lb.name || "Sync Bot",
          token: lb.token || "",
          tokenUpdatedAt: lb.tokenUpdatedAt || lb.createdAt || nowIso,
          roomId: lb.roomId || "",
          originalUrl: lb.originalUrl || "",
          roomUpdatedAt: lb.roomUpdatedAt || lb.createdAt || nowIso,
          code: lb.isCustomCode ? (lb.code || getDefaultBotCode()) : "",
          status: recoveredStopped ? 'Stopped' : 'Running',
          stoppedByUser: recoveredStopped,
          createdAt: lb.createdAt || nowIso,
          updatedAt: nowIso,
          ownerUsername: lb.ownerUsername || "",
          webhookUrl: lb.webhookUrl || "",
          isCustomCode: Boolean(lb.isCustomCode),
          createdByUserId: lb.createdByUserId,
          createdByUsername: lb.createdByUsername,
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
        if (!recoveredStopped) {
          newlyRecoveredRunningIds.push(lb.id);
        }
        updated = true;
      }
    }
    return updated;
  });

  if (updated && newlyRecoveredRunningIds.length > 0 && isPrimaryBotRunner()) {
    for (const botId of newlyRecoveredRunningIds) {
      const bot = finalBots.find(b => b.id === botId);
      if (bot && bot.status === 'Running' && !bot.stoppedByUser && !activeProcesses.has(bot.id)) {
        try {
          startBot(bot.id);
        } catch (e: any) {
          console.error(`Failed to auto-restart synced bot ${bot.id}: ${e.message}`);
        }
      }
    }
  }

  res.json(finalBots);
});

// PUT /api/bots/:id
router.put("/bots/:id", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, token, originalUrl, code, ownerUsername, features, webhookUrl } = req.body;

  const existingPre = getBots().find(b => b.id === id);
  if (!existingPre) {
    return res.status(404).json({ error: "Bot not found" });
  }

  const wasRunning = existingPre.status === 'Running' || activeProcesses.has(id);
  const newRoomIdCandidate = originalUrl !== undefined ? extractRoomId(originalUrl) : existingPre.roomId;
  const isRoomChanging = Boolean(originalUrl !== undefined && newRoomIdCandidate && newRoomIdCandidate !== existingPre.roomId);

  if (isRoomChanging) {
    changingRoomBots.add(id);
  }
  try {
    if (wasRunning) {
      await stopBot(id);
    }

    let updatedBot: Bot | null = null;
    updatedBot = mutateBot(id, bot => {
      const nowIso = nextMonotonicIso(bot.updatedAt, bot.roomUpdatedAt, bot.tokenUpdatedAt);
      if (name !== undefined) bot.name = name;
      if (req.body.realName !== undefined) {
        bot.realName = String(req.body.realName).trim();
        bot.bot_name = bot.realName;
        bot.realNameAutoResolved = !!bot.realName;
      } else if (req.body.bot_name !== undefined) {
        bot.realName = String(req.body.bot_name).trim();
        bot.bot_name = bot.realName;
        bot.realNameAutoResolved = !!bot.realName;
      }
      if (token !== undefined) {
        const cleanTok = token.trim();
        if (cleanTok !== (bot.token || "").trim()) {
          bot.tokenUpdatedAt = nowIso;
        }
        bot.token = cleanTok;
        bot.errorDetails = '';
      }
      if (originalUrl !== undefined) {
        const newRoomId = extractRoomId(originalUrl);
        if (newRoomId && newRoomId !== bot.roomId) {
          bot.roomName = "";
          bot.room_name = "";
          bot.roomUpdatedAt = nowIso;
        }
        bot.originalUrl = originalUrl;
        bot.roomId = newRoomId;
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

      bot.stoppedByUser = !wasRunning;
      bot.status = "Stopped";
      bot.updatedAt = nowIso;
      return true;
    });

    if (!updatedBot) {
      return res.status(404).json({ error: "Bot not found" });
    }

    if (isRoomChanging && newRoomIdCandidate) {
      try {
        const cfg = readAuthoritativeBotData(id);
        if (cfg && typeof cfg === "object") {
          const nextCfg: any = {
            ...cfg,
            room_id: newRoomIdCandidate,
            room_link: originalUrl
          };
          delete nextCfg.room_name;
          if (cfg.last_position_room_id && cfg.last_position_room_id !== newRoomIdCandidate) {
            nextCfg.botHome = null;
            nextCfg.saved_position = null;
            nextCfg.fixed_position = null;
            nextCfg.last_position = null;
          }
          nextCfg.last_position_room_id = newRoomIdCandidate;
          writeAuthoritativeBotData(id, nextCfg, { updateMaster: true });
        }
      } catch (e) {}
    }

    await flushPendingSupabaseSyncs().catch(() => {});

    if (wasRunning) {
      try {
        restartAttempts.set(id, 0);
        startBot(id);
      } catch (err: any) {
        console.error(`Failed to auto-restart bot ${id} after configuration update:`, err.message);
      }
    } else {
      await refreshBotIdentityAndRoom(id, { allowLiveProbe: false, forceRefresh: true }).catch(() => {});
    }

    const latestBot = getBots().find(b => b.id === id);
    res.json(latestBot || updatedBot);
  } finally {
    if (isRoomChanging) {
      changingRoomBots.delete(id);
    }
  }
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

  const preBot = getBots().find(b => b.id === id);
  if (!preBot) {
    return res.status(404).json({ error: "لم يتم العثور على البوت!" });
  }

  changingRoomBots.add(id);
  try {
    const wasRunning = preBot.status === 'Running' || activeProcesses.has(id);

    if (wasRunning) {
      await stopBot(id);
      await new Promise(resolve => setTimeout(resolve, 1200));
    }

    const changeIso = nextMonotonicIso(preBot.roomUpdatedAt, preBot.updatedAt);
    const savedBot = mutateBot(id, bot => {
      bot.originalUrl = originalUrl;
      bot.roomId = roomId;
      bot.roomName = "";
      bot.room_name = "";
      bot.errorDetails = '';
      bot.stoppedByUser = !wasRunning;
      bot.status = "Stopped";
      bot.updatedAt = changeIso;
      bot.roomUpdatedAt = changeIso;
      return true;
    });

    if (!savedBot) {
      return res.status(404).json({ error: "لم يتم العثور على البوت!" });
    }

    // Synchronize room_id in authoritative bot data & all vaults if present without wiping any data
    try {
      const cfg = readAuthoritativeBotData(id);
      if (cfg && typeof cfg === "object") {
        const nextCfg: any = {
          ...cfg,
          room_id: roomId,
          room_link: originalUrl
        };
        delete nextCfg.room_name;
        if (cfg.last_position_room_id && cfg.last_position_room_id !== roomId) {
          nextCfg.botHome = null;
          nextCfg.saved_position = null;
          nextCfg.fixed_position = null;
          nextCfg.last_position = null;
        }
        nextCfg.last_position_room_id = roomId;
        writeAuthoritativeBotData(id, nextCfg, { updateMaster: true });
      }
    } catch (e) {}

    await flushPendingSupabaseSyncs().catch(() => {});

    // تحديث اسم الغرفة الجديدة فورياً من Highrise
    await refreshBotIdentityAndRoom(id, { allowLiveProbe: !wasRunning, forceRefresh: true }).catch(() => {});
    await flushPendingSupabaseSyncs().catch(() => {});

    if (wasRunning) {
      try {
        restartAttempts.set(id, 0);
        startBot(id);
        const updatedBot = getBots().find(b => b.id === id);
        return res.json({ success: true, bot: updatedBot || savedBot, restarted: true });
      } catch (error: any) {
        const errBot = mutateBot(id, botRef => {
          botRef.status = 'Error';
          botRef.errorDetails = error.message;
          botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
          return true;
        });
        return res.json({ success: true, bot: errBot || savedBot, restarted: false, error: error.message });
      }
    }

    const finalBots = getBots();
    res.json({ success: true, bot: finalBots.find(b => b.id === id) || savedBot, restarted: false });
  } finally {
    changingRoomBots.delete(id);
  }
});

// POST /api/bots/:id/change-token
router.post("/bots/:id/change-token", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { token } = req.body;

  if (!token || typeof token !== "string" || !token.trim()) {
    return res.status(400).json({ error: "توكن البوت الجديد مطلوب ولا يمكن تركه فارغاً!" });
  }

  const cleanToken = token.trim();
  const preBot = getBots().find(b => b.id === id);
  if (!preBot) {
    return res.status(404).json({ error: "لم يتم العثور على البوت!" });
  }

  const wasRunning = preBot.status === 'Running' || activeProcesses.has(id);

  if (wasRunning) {
    await stopBot(id);
  }

  const tokIso = nextMonotonicIso(preBot.tokenUpdatedAt, preBot.updatedAt);
  const bot = mutateBot(id, botRef => {
    botRef.token = cleanToken;
    botRef.tokenUpdatedAt = tokIso;
    botRef.errorDetails = '';
    botRef.stoppedByUser = !wasRunning;
    botRef.status = "Stopped";
    botRef.updatedAt = tokIso;
    return true;
  });

  if (!bot) {
    return res.status(404).json({ error: "لم يتم العثور على البوت!" });
  }

  await flushPendingSupabaseSyncs().catch(() => {});

  if (wasRunning) {
    try {
      restartAttempts.set(id, 0);
      startBot(id);
      const updatedBot = getBots().find(b => b.id === id);
      return res.json({ success: true, bot: updatedBot || bot, restarted: true });
    } catch (error: any) {
      const errBot = mutateBot(id, botRef => {
        botRef.status = 'Error';
        botRef.errorDetails = error.message;
        botRef.updatedAt = nextMonotonicIso(botRef.updatedAt);
        return true;
      });
      return res.json({ success: true, bot: errBot || bot, restarted: false, error: error.message });
    }
  }

  res.json({ success: true, bot, restarted: false });
});

// DELETE /api/bots/:id
router.delete("/bots/:id", async (req: Request, res: Response) => {
  const { id } = req.params;
  deletedBotIds.add(id);
  await deleteBotFromSystem(id);
  res.json({ success: true });
});

// GET /api/bots/:id/logs
router.get("/bots/:id/logs", (req: Request, res: Response) => {
  const { id } = req.params;
  const logs = getLogs(id);
  res.json({ logs });
});

// DELETE /api/bots/:id/logs
router.delete("/bots/:id/logs", (req: Request, res: Response) => {
  const { id } = req.params;
  clearBotLogs(id);
  res.json({ success: true, logs: [] });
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
