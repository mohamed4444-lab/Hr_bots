import { Router, Request, Response } from "express";
import { getBots, getDefaultBotCode } from "../storage.js";
import {
  lastBotHeartbeat,
  pushLiveBotTjribConfigReload
} from "../botProcessManager.js";
import { TRUE_SOUL_ADMIN_USERNAMES } from "../botCreator.js";
import {
  clearBotTjribLogs,
  getAllAllowedSoulAdmins,
  getBotTjribConfig,
  getBotTjribLogs,
  getBotTjribRevisions,
  isBotTjribIdentity,
  saveBotTjribConfig
} from "../botTjribStore.js";
import {
  buildCodeOutline,
  readTargetBotCodeStats,
  resetBotToMasterTemplate,
  restoreRevisionById,
  runTjribAiArchitect,
  TjribConversationTurn
} from "../tjribArchitect.js";

const router = Router();

router.get("/bot-tjrib/overview", (_req: Request, res: Response) => {
  try {
    const bots = getBots();
    const tjribBotRaw = bots.find(b => isBotTjribIdentity(b)) || null;
    const hb = tjribBotRaw ? lastBotHeartbeat.get(tjribBotRaw.id) : undefined;

    const tjribBot = tjribBotRaw
      ? {
          id: tjribBotRaw.id,
          name: tjribBotRaw.name,
          realName: tjribBotRaw.realName || tjribBotRaw.bot_name || tjribBotRaw.name,
          botUserId: tjribBotRaw.botUserId,
          roomId: tjribBotRaw.roomId,
          roomName: tjribBotRaw.roomName || tjribBotRaw.room_name || "",
          status: tjribBotRaw.status,
          errorDetails: tjribBotRaw.errorDetails,
          isCustomCode: Boolean(tjribBotRaw.isCustomCode),
          heartbeat: hb
            ? {
                lastBeat: hb.time,
                connected: hb.connected,
                isBotReady: hb.isBotReady,
                ageSeconds: Math.round((Date.now() - hb.time) / 1000)
              }
            : null
        }
      : null;

    const allBots = bots.map(b => ({
      id: b.id,
      name: b.name,
      realName: b.realName || b.bot_name || b.name,
      bot_name: b.bot_name || b.realName || b.name,
      roomId: b.roomId,
      roomName: b.roomName || b.room_name || "",
      status: b.status,
      isCustomCode: Boolean(b.isCustomCode),
      ownerUsername: b.ownerUsername || "",
      updatedAt: b.updatedAt || b.createdAt
    }));

    const config = getBotTjribConfig();
    const revisions = getBotTjribRevisions().map(rev => ({
      id: rev.id,
      createdAt: rev.createdAt,
      botId: rev.botId,
      botName: rev.botName,
      requestedBy: rev.requestedBy,
      channel: rev.channel,
      prompt: rev.prompt,
      summary: rev.summary,
      codeChanged: rev.codeChanged,
      dataChanged: rev.dataChanged,
      previousIsCustomCode: rev.previousIsCustomCode,
      newCodeLines: rev.newCodeLines,
      toolsUsed: rev.toolsUsed,
      reverted: Boolean(rev.reverted),
      revertedAt: rev.revertedAt
    }));

    const logs = getBotTjribLogs();
    const architectureIndex = buildCodeOutline(getDefaultBotCode());

    res.json({
      bot: tjribBot,
      bots: allBots,
      config,
      immutableSoulAdmins: [...TRUE_SOUL_ADMIN_USERNAMES],
      allowedSoulAdmins: getAllAllowedSoulAdmins(),
      revisions,
      logs,
      architectureIndex
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load @Bot_tjrib55 overview" });
  }
});

router.put("/bot-tjrib/config", async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const patch: Record<string, any> = {};
    if (typeof body.architectBotId === "string" && body.architectBotId.trim()) {
      const target = getBots().find(b => b.id === body.architectBotId.trim());
      if (target) {
        patch.architectBotId = target.id;
        if (target.botUserId) patch.architectBotUserId = target.botUserId;
      }
    }
    if (Array.isArray(body.extraSoulAdmins)) {
      patch.extraSoulAdmins = body.extraSoulAdmins;
    }
    if (typeof body.respondInRoomChat === "boolean") {
      patch.respondInRoomChat = body.respondInRoomChat;
    }
    if (typeof body.respondInWhisper === "boolean") {
      patch.respondInWhisper = body.respondInWhisper;
    }
    if (typeof body.respondInDm === "boolean") {
      patch.respondInDm = body.respondInDm;
    }
    if (typeof body.autoRestartModifiedBot === "boolean") {
      patch.autoRestartModifiedBot = body.autoRestartModifiedBot;
    }
    if (typeof body.customTrainingNotes === "string") {
      patch.customTrainingNotes = body.customTrainingNotes;
    }

    const saved = await saveBotTjribConfig(patch);
    pushLiveBotTjribConfigReload();

    res.json({
      success: true,
      config: saved,
      allowedSoulAdmins: getAllAllowedSoulAdmins()
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to save @Bot_tjrib55 config" });
  }
});

router.post("/bot-tjrib/execute", async (req: Request, res: Response) => {
  try {
    const {
      prompt,
      targetBotId,
      mode = "apply",
      history
    } = req.body || {};

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ error: "يرجى إدخال نص الطلب البرمجي أولاً." });
    }

    const sanitizedHistory: TjribConversationTurn[] = Array.isArray(history)
      ? history
          .filter(
            (h: any) =>
              h &&
              (h.role === "user" || h.role === "model") &&
              typeof h.text === "string" &&
              h.text.trim()
          )
          .slice(-10)
          .map((h: any) => ({ role: h.role, text: String(h.text).trim() }))
      : [];

    const result = await runTjribAiArchitect({
      prompt: prompt.trim(),
      targetBotId: typeof targetBotId === "string" && targetBotId.trim() ? targetBotId.trim() : undefined,
      channel: "web",
      requestedBy: TRUE_SOUL_ADMIN_USERNAMES[0] || "m.h_a.me.d_o_o",
      mode: mode === "preview" ? "preview" : "apply",
      history: sanitizedHistory
    });

    res.status(result.ok ? 200 : 400).json(result);
  } catch (err: any) {
    res.status(500).json({
      ok: false,
      reply: `❌ خطأ في تنفيذ الطلب: ${err?.message || "Unknown server error"}`,
      codeChanged: false,
      dataChanged: false,
      applied: false,
      restarted: false,
      toolsUsed: [],
      error: err?.message || "SERVER_ERROR"
    });
  }
});

router.post("/bot-tjrib/revisions/:id/restore", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await restoreRevisionById(id);
    if (!result.ok) {
      return res.status(404).json({ error: result.error || "تعذر استعادة النسخة." });
    }
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to restore revision" });
  }
});

router.post("/bot-tjrib/bots/:botId/reset-template", async (req: Request, res: Response) => {
  try {
    const { botId } = req.params;
    const result = await resetBotToMasterTemplate(
      botId,
      TRUE_SOUL_ADMIN_USERNAMES[0] || "m.h_a.me.d_o_o",
      "web"
    );
    if (!result.ok) {
      return res.status(404).json({ error: result.error || "تعذر إعادة ضبط البوت." });
    }
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to reset bot to master template" });
  }
});

router.get("/bot-tjrib/bots/:botId/code-preview", (req: Request, res: Response) => {
  try {
    const stats = readTargetBotCodeStats(req.params.botId);
    if (!stats.found) {
      return res.status(404).json({ error: "البوت غير موجود." });
    }
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to read bot code preview" });
  }
});

router.delete("/bot-tjrib/logs", async (_req: Request, res: Response) => {
  try {
    await clearBotTjribLogs();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to clear logs" });
  }
});

export default router;
