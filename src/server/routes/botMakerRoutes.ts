import fs from "fs";
import path from "path";
import { Router, Request, Response } from "express";
import { DATA_DIR, getBots, mutateBots, nextMonotonicIso } from "../storage.js";
import {
  activeProcesses,
  lastBotHeartbeat,
  getKnownBotMakerDmConversationsCount,
  getBotMakerBroadcastStatus,
  triggerBotMakerBroadcastDm,
  triggerBotMakerConversationsSync,
  pushLiveBotMakerAccessReload,
  sendDirectMessageViaBotMaker
} from "../botProcessManager.js";
import {
  isBotMakerIdentity,
  loadBotMakerCreators,
  normalizeUsername,
  saveBotMakerCreators
} from "../botCreator.js";
import {
  BotMakerConfig,
  DEFAULT_BOT_MAKER_CONFIG,
  getBotMakerConfig,
  getBotMakerConfigHistory,
  resetBotMakerConfig,
  restoreBotMakerConfigVersion,
  saveBotMakerConfig
} from "../botMakerConfig.js";
import { pushKvImmediate } from "../supabaseSync.js";
import {
  BLOCKED_USER_REPLY_MESSAGE,
  EMPLOYEE_GRANT_MESSAGE,
  appendBotMakerDmMessage,
  blockBotMakerUser,
  isBotMakerBlocked,
  isBotMakerEmployee,
  loadBotMakerAccessStore,
  loadBotMakerDmMessagesStore,
  markDmThreadRead,
  markEmployeeDmNotified,
  removeBotMakerEmployee,
  unblockBotMakerUser,
  updateDmThreadUsername,
  upsertBotMakerEmployee
} from "../botMakerAccess.js";
import { fetchUserIdByUsernameFromWebApi, fetchUsernameFromWebApi } from "../highriseInfo.js";

const router = Router();

function loadRawConversationsStore(): Record<string, { conversationId: string; userId?: string; username?: string; lastSeenAt?: string }> {
  try {
    const convPath = path.join(DATA_DIR, "bot_maker_conversations.json");
    if (fs.existsSync(convPath)) {
      const parsed = JSON.parse(fs.readFileSync(convPath, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {}
  return {};
}

function pushLiveBotMakerReload(config: BotMakerConfig) {
  const bots = getBots();
  for (const b of bots) {
    if (isBotMakerIdentity(b)) {
      const child = activeProcesses.get(b.id);
      if (child) {
        try {
          child.send({ type: "reload_bot_maker_config", config });
        } catch (e) {}
      }
    }
  }
}

export interface KnownDmUserSummary {
  key: string;
  userId: string;
  username: string;
  conversationId: string;
  lastSeenAt: string;
  botCount: number;
  isEmployee: boolean;
  isBlocked: boolean;
  messageCount: number;
  unreadCount: number;
}

function buildKnownUsersAndThreads() {
  const dmStore = loadBotMakerDmMessagesStore();
  const convStore = loadRawConversationsStore();
  const creatorsMap = loadBotMakerCreators();
  const bots = getBots();
  const access = loadBotMakerAccessStore();

  const botCountsByUid = new Map<string, number>();
  const usernameByUid = new Map<string, string>();
  const uidByUsername = new Map<string, string>();

  for (const b of bots) {
    if (b.createdByUserId) {
      const uid = String(b.createdByUserId).trim();
      botCountsByUid.set(uid, (botCountsByUid.get(uid) || 0) + 1);
      if (b.createdByUsername) {
        usernameByUid.set(uid, String(b.createdByUsername).replace(/^@/, "").trim());
        uidByUsername.set(normalizeUsername(b.createdByUsername), uid);
      }
    }
  }

  for (const [uid, rec] of Object.entries(creatorsMap)) {
    if (!rec) continue;
    const cleanUid = String(uid).trim();
    const recIds = new Set([
      ...(Array.isArray(rec.botIds) ? rec.botIds : []),
      ...(rec.botId ? [rec.botId] : [])
    ].filter(Boolean));
    if (recIds.size > (botCountsByUid.get(cleanUid) || 0)) {
      botCountsByUid.set(cleanUid, recIds.size);
    }
    if (rec.username && !usernameByUid.has(cleanUid)) {
      usernameByUid.set(cleanUid, String(rec.username).replace(/^@/, "").trim());
      uidByUsername.set(normalizeUsername(rec.username), cleanUid);
    }
  }

  for (const emp of Object.values(access.employees)) {
    if (emp?.userId && emp?.username) {
      usernameByUid.set(emp.userId, emp.username);
      uidByUsername.set(normalizeUsername(emp.username), emp.userId);
    }
  }
  for (const blk of Object.values(access.blocked)) {
    if (blk?.userId && blk?.username) {
      usernameByUid.set(blk.userId, blk.username);
      uidByUsername.set(normalizeUsername(blk.username), blk.userId);
    }
  }

  // Merge threads from dmStore + convStore so every DM user is visible
  const threadMap = new Map<string, any>();

  for (const conv of Object.values(convStore)) {
    if (!conv || !conv.conversationId) continue;
    const cid = String(conv.conversationId).trim();
    const uid = String(conv.userId || "").trim();
    const uname = String(conv.username || (uid ? usernameByUid.get(uid) : "") || "").replace(/^@/, "").trim();
    threadMap.set(cid, {
      conversationId: cid,
      userId: uid,
      username: uname,
      lastMessageAt: conv.lastSeenAt || "",
      lastMessagePreview: "",
      unreadCount: 0,
      messages: []
    });
  }

  for (const t of Object.values(dmStore.threads)) {
    if (!t || !t.conversationId) continue;
    const cid = String(t.conversationId).trim();
    const prev = threadMap.get(cid);
    const uid = String(t.userId || prev?.userId || "").trim();
    const uname = String(t.username || prev?.username || (uid ? usernameByUid.get(uid) : "") || "").replace(/^@/, "").trim();
    if (uid && uname) {
      usernameByUid.set(uid, uname);
      uidByUsername.set(normalizeUsername(uname), uid);
    }
    threadMap.set(cid, {
      ...prev,
      ...t,
      conversationId: cid,
      userId: uid,
      username: uname
    });
  }

  const threads = Array.from(threadMap.values())
    .map(t => ({
      ...t,
      isEmployee: isBotMakerEmployee(t.userId, t.username, t.conversationId),
      isBlocked: isBotMakerBlocked(t.userId, t.username, t.conversationId),
      botCount: t.userId ? (botCountsByUid.get(t.userId) || 0) : 0
    }))
    .sort((a, b) => {
      const am = Array.isArray(a.messages) ? a.messages.length : 0;
      const bm = Array.isArray(b.messages) ? b.messages.length : 0;
      if ((am > 0) !== (bm > 0)) return am > 0 ? -1 : 1;
      return new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime();
    });

  // Build unified directory of known users
  const knownByKey = new Map<string, KnownDmUserSummary>();
  const upsertKnown = (item: Partial<KnownDmUserSummary> & { userId?: string; username?: string; conversationId?: string }) => {
    const uid = String(item.userId || (item.username ? uidByUsername.get(normalizeUsername(item.username)) : "") || "").trim();
    const uname = String(item.username || (uid ? usernameByUid.get(uid) : "") || "").replace(/^@/, "").trim();
    const cid = String(item.conversationId || "").trim();
    const key = uid || (uname ? `u:${normalizeUsername(uname)}` : cid ? `c:${cid}` : "");
    if (!key) return;

    const existing = knownByKey.get(key);
    const mergedUid = uid || existing?.userId || "";
    const mergedUname = uname || existing?.username || "";
    const mergedCid = cid || existing?.conversationId || "";
    const seenA = new Date(existing?.lastSeenAt || 0).getTime();
    const seenB = new Date(item.lastSeenAt || 0).getTime();

    knownByKey.set(key, {
      key,
      userId: mergedUid,
      username: mergedUname,
      conversationId: mergedCid,
      lastSeenAt: seenB > seenA ? (item.lastSeenAt || "") : (existing?.lastSeenAt || ""),
      botCount: Math.max(existing?.botCount || 0, item.botCount || (mergedUid ? botCountsByUid.get(mergedUid) || 0 : 0)),
      isEmployee: isBotMakerEmployee(mergedUid, mergedUname, mergedCid),
      isBlocked: isBotMakerBlocked(mergedUid, mergedUname, mergedCid),
      messageCount: Math.max(existing?.messageCount || 0, item.messageCount || 0),
      unreadCount: Math.max(existing?.unreadCount || 0, item.unreadCount || 0)
    });
  };

  for (const t of threads) {
    upsertKnown({
      userId: t.userId,
      username: t.username,
      conversationId: t.conversationId,
      lastSeenAt: t.lastMessageAt,
      botCount: t.botCount,
      messageCount: Array.isArray(t.messages) ? t.messages.length : 0,
      unreadCount: t.unreadCount || 0
    });
  }

  for (const [uid, rec] of Object.entries(creatorsMap)) {
    if (!rec) continue;
    upsertKnown({
      userId: uid,
      username: rec.username,
      lastSeenAt: rec.createdAt,
      botCount: botCountsByUid.get(uid) || 1
    });
  }

  const knownUsers = Array.from(knownByKey.values()).sort((a, b) => {
    if (a.messageCount !== b.messageCount) return b.messageCount - a.messageCount;
    return new Date(b.lastSeenAt || 0).getTime() - new Date(a.lastSeenAt || 0).getTime();
  });

  const employees = Object.values(access.employees).sort(
    (a, b) => new Date(b.grantedAt || 0).getTime() - new Date(a.grantedAt || 0).getTime()
  );
  const blockedUsers = Object.values(access.blocked).sort(
    (a, b) => new Date(b.blockedAt || 0).getTime() - new Date(a.blockedAt || 0).getTime()
  );

  const unreadDmCount = threads.reduce((acc, t) => acc + (Number(t.unreadCount) || 0), 0);

  return {
    threads,
    knownUsers,
    employees,
    blockedUsers,
    unreadDmCount
  };
}

function buildBotMakerOverviewPayload() {
  const config = getBotMakerConfig();
  const bots = getBots();
  const now = Date.now();
  const creatorsMap = loadBotMakerCreators();

  const makerRaw = bots.find(b => isBotMakerIdentity(b)) || null;
  let makerBot: any = null;
  if (makerRaw) {
    const hb = lastBotHeartbeat.get(makerRaw.id);
    makerBot = {
      id: makerRaw.id,
      name: makerRaw.name,
      realName: makerRaw.realName || makerRaw.bot_name || "BOT_MAKER555",
      botUserId: makerRaw.botUserId || "",
      roomId: makerRaw.roomId,
      roomName: makerRaw.roomName || makerRaw.room_name || "",
      originalUrl: makerRaw.originalUrl,
      status: makerRaw.status,
      errorDetails: makerRaw.errorDetails || "",
      heartbeat: hb ? {
        lastBeat: hb.time,
        connected: hb.connected,
        isBotReady: hb.isBotReady,
        ageSeconds: Math.round((now - hb.time) / 1000)
      } : null
    };
  }

  const createdBotsMap = new Map<string, any>();

  for (const b of bots) {
    if (b.createdByUserId) {
      const hb = lastBotHeartbeat.get(b.id);
      createdBotsMap.set(b.id, {
        id: b.id,
        name: b.name,
        realName: b.realName || b.bot_name || "",
        roomName: b.roomName || b.room_name || "",
        roomId: b.roomId,
        originalUrl: b.originalUrl,
        status: b.status,
        createdAt: b.createdAt,
        createdByUserId: String(b.createdByUserId).trim(),
        createdByUsername: b.createdByUsername || b.name || "",
        isEmployee: isBotMakerEmployee(b.createdByUserId, b.createdByUsername || b.name),
        isBlocked: isBotMakerBlocked(b.createdByUserId, b.createdByUsername || b.name),
        heartbeat: hb ? {
          lastBeat: hb.time,
          connected: hb.connected,
          isBotReady: hb.isBotReady,
          ageSeconds: Math.round((now - hb.time) / 1000)
        } : null
      });
    }
  }

  for (const [creatorUid, rec] of Object.entries(creatorsMap)) {
    if (!rec) continue;
    const recBotIds = Array.from(
      new Set([
        ...(Array.isArray(rec.botIds) ? rec.botIds : []),
        ...(rec.botId ? [rec.botId] : [])
      ].filter(Boolean))
    );
    for (const bid of recBotIds) {
      if (!createdBotsMap.has(bid)) {
        const matched = bots.find(b => b.id === bid);
        if (matched) {
          const hb = lastBotHeartbeat.get(matched.id);
          createdBotsMap.set(matched.id, {
            id: matched.id,
            name: matched.name,
            realName: matched.realName || matched.bot_name || "",
            roomName: matched.roomName || matched.room_name || "",
            roomId: matched.roomId,
            originalUrl: matched.originalUrl,
            status: matched.status,
            createdAt: matched.createdAt || rec.createdAt,
            createdByUserId: String(creatorUid).trim(),
            createdByUsername: rec.username || matched.createdByUsername || matched.name || "",
            isEmployee: isBotMakerEmployee(creatorUid, rec.username || matched.createdByUsername || matched.name),
            isBlocked: isBotMakerBlocked(creatorUid, rec.username || matched.createdByUsername || matched.name),
            heartbeat: hb ? {
              lastBeat: hb.time,
              connected: hb.connected,
              isBotReady: hb.isBotReady,
              ageSeconds: Math.round((now - hb.time) / 1000)
            } : null
          });
        }
      }
    }
  }

  const createdBots = Array.from(createdBotsMap.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  const { employees, blockedUsers, unreadDmCount, threads, knownUsers } = buildKnownUsersAndThreads();

  return {
    config,
    defaults: DEFAULT_BOT_MAKER_CONFIG,
    makerBot,
    createdBots,
    creators: creatorsMap,
    knownDmConversationsCount: getKnownBotMakerDmConversationsCount(),
    broadcastJob: getBotMakerBroadcastStatus(),
    employees,
    blockedUsers,
    unreadDmCount,
    dmThreadsCount: threads.length,
    knownUsers,
    employeeGrantMessageTemplate: EMPLOYEE_GRANT_MESSAGE,
    blockedReplyMessageTemplate: BLOCKED_USER_REPLY_MESSAGE,
    configHistory: getBotMakerConfigHistory()
  };
}

async function resolveTargetIdentity(raw: {
  userId?: string;
  username?: string;
  conversationId?: string;
}): Promise<{ userId: string; username: string; conversationId: string }> {
  let uid = String(raw.userId || "").trim();
  let uname = String(raw.username || "").replace(/^@/, "").trim();
  let cid = String(raw.conversationId || "").trim();

  // Check if someone passed username inside userId field or vice-versa
  if (uid && !/^[a-f0-9]{24}$/i.test(uid)) {
    if (!uname) uname = uid.replace(/^@/, "").trim();
    uid = "";
  }

  const { knownUsers } = buildKnownUsersAndThreads();
  if (uid) {
    const match = knownUsers.find(k => k.userId === uid);
    if (match) {
      if (!uname && match.username) uname = match.username;
      if (!cid && match.conversationId) cid = match.conversationId;
    }
  } else if (uname) {
    const norm = normalizeUsername(uname);
    const match = knownUsers.find(k => normalizeUsername(k.username) === norm);
    if (match) {
      if (match.userId) uid = match.userId;
      if (!cid && match.conversationId) cid = match.conversationId;
      if (match.username) uname = match.username;
    }
  } else if (cid) {
    const match = knownUsers.find(k => k.conversationId === cid);
    if (match) {
      if (match.userId) uid = match.userId;
      if (match.username) uname = match.username;
    }
  }

  if (!uid && uname) {
    const resolved = await fetchUserIdByUsernameFromWebApi(uname).catch(() => null);
    if (resolved) {
      uid = resolved.userId;
      uname = resolved.username || uname;
    }
  }
  if (uid && !uname) {
    const resolvedName = await fetchUsernameFromWebApi(uid).catch(() => null);
    if (resolvedName) uname = resolvedName;
  }

  return { userId: uid, username: uname, conversationId: cid };
}

// GET /api/bot-maker/config
router.get("/bot-maker/config", (_req: Request, res: Response) => {
  try {
    res.json(buildBotMakerOverviewPayload());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load BOT_MAKER555 config" });
  }
});

// PUT /api/bot-maker/config
router.put("/bot-maker/config", async (req: Request, res: Response) => {
  try {
    const updated = saveBotMakerConfig(req.body || {});
    pushLiveBotMakerReload(updated);
    await Promise.allSettled([
      pushKvImmediate("bot_maker_config", updated),
      pushKvImmediate("bot_maker_config_history", getBotMakerConfigHistory())
    ]);
    res.json({
      success: true,
      ...buildBotMakerOverviewPayload()
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to save BOT_MAKER555 config" });
  }
});

// POST /api/bot-maker/config/reset
router.post("/bot-maker/config/reset", async (req: Request, res: Response) => {
  try {
    const key = typeof req.body?.key === "string" ? (req.body.key as keyof BotMakerConfig) : undefined;
    const updated = resetBotMakerConfig(key);
    pushLiveBotMakerReload(updated);
    await Promise.allSettled([
      pushKvImmediate("bot_maker_config", updated),
      pushKvImmediate("bot_maker_config_history", getBotMakerConfigHistory())
    ]);
    res.json({
      success: true,
      ...buildBotMakerOverviewPayload()
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to reset BOT_MAKER555 config" });
  }
});

// POST /api/bot-maker/config/restore
router.post("/bot-maker/config/restore", async (req: Request, res: Response) => {
  try {
    const historyId = typeof req.body?.historyId === "string" ? req.body.historyId.trim() : "";
    if (!historyId) {
      return res.status(400).json({ error: "معرف النسخة مطلوب." });
    }
    const restored = restoreBotMakerConfigVersion(historyId);
    if (!restored) {
      return res.status(404).json({ error: "لم يتم العثور على النسخة المطلوبة." });
    }
    pushLiveBotMakerReload(restored);
    await Promise.allSettled([
      pushKvImmediate("bot_maker_config", restored),
      pushKvImmediate("bot_maker_config_history", getBotMakerConfigHistory())
    ]);
    res.json({
      success: true,
      ...buildBotMakerOverviewPayload()
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to restore BOT_MAKER555 config version" });
  }
});

// DELETE /api/bot-maker/creators/:userId - فك قفل مستخدم للسماح له بإنشاء بوت جديد عبر الخاص
router.delete("/bot-maker/creators/:userId", (req: Request, res: Response) => {
  try {
    const cleanUid = String(req.params.userId || "").trim();
    if (!cleanUid) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const creators = loadBotMakerCreators();
    let changed = false;
    if (creators[cleanUid]) {
      delete creators[cleanUid];
      saveBotMakerCreators(creators, { allowRemoval: true });
      changed = true;
    }

    let botsChanged = false;
    mutateBots(currentBots => {
      for (const b of currentBots) {
        if (b.createdByUserId && String(b.createdByUserId).trim() === cleanUid) {
          delete b.createdByUserId;
          b.updatedAt = nextMonotonicIso(b.updatedAt);
          botsChanged = true;
        }
      }
      return botsChanged;
    });

    res.json({
      success: true,
      unlocked: changed || botsChanged,
      ...buildBotMakerOverviewPayload()
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to unlock creator" });
  }
});

// POST /api/bot-maker/sync-conversations - مزامنة جميع المحادثات الخاصة لـ BOT_MAKER555
router.post("/bot-maker/sync-conversations", async (_req: Request, res: Response) => {
  try {
    const triggered = triggerBotMakerConversationsSync(false);
    if (triggered) {
      await new Promise(resolve => setTimeout(resolve, 1400));
    }
    res.json({
      success: true,
      triggered,
      knownDmConversationsCount: getKnownBotMakerDmConversationsCount()
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to sync DM conversations" });
  }
});

// GET /api/bot-maker/inbox - عرض جميع رسائل الخاص الواردة والمحادثات الفردية
router.get("/bot-maker/inbox", async (req: Request, res: Response) => {
  try {
    const resolveMissing = req.query.resolve !== "false";
    let snapshot = buildKnownUsersAndThreads();

    if (resolveMissing) {
      const missingThreads = snapshot.threads
        .filter(t => !t.username && t.userId && /^[a-f0-9]{24}$/i.test(t.userId))
        .slice(0, 10);
      if (missingThreads.length > 0) {
        await Promise.all(
          missingThreads.map(async t => {
            const uname = await fetchUsernameFromWebApi(t.userId).catch(() => null);
            if (uname) {
              updateDmThreadUsername(t.conversationId, uname);
            }
          })
        );
        snapshot = buildKnownUsersAndThreads();
      }
    }

    res.json({
      success: true,
      ...snapshot
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load DM inbox" });
  }
});

// POST /api/bot-maker/inbox/sync - مزامنة المحادثات وسجل الرسائل من Highrise
router.post("/bot-maker/inbox/sync", async (_req: Request, res: Response) => {
  try {
    const triggered = triggerBotMakerConversationsSync(true);
    if (triggered) {
      await new Promise(resolve => setTimeout(resolve, 2200));
    }
    const snapshot = buildKnownUsersAndThreads();
    res.json({
      success: true,
      triggered,
      ...snapshot
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to sync DM inbox" });
  }
});

// POST /api/bot-maker/inbox/read - تعليم محادثة كمقروءة
router.post("/bot-maker/inbox/read", (req: Request, res: Response) => {
  try {
    const conversationId = String(req.body?.conversationId || "").trim();
    if (conversationId) {
      markDmThreadRead(conversationId);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to mark read" });
  }
});

// POST /api/bot-maker/inbox/reply - إرسال رد فردي لمستخدم في الخاص
router.post("/bot-maker/inbox/reply", async (req: Request, res: Response) => {
  try {
    const rawConvId = typeof req.body?.conversationId === "string" ? req.body.conversationId.trim() : "";
    const rawUserId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
    const rawUsername = typeof req.body?.username === "string" ? req.body.username.replace(/^@/, "").trim() : "";
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";

    if (!message) {
      return res.status(400).json({ error: "يرجى كتابة نص الرد أولاً." });
    }
    if (!rawConvId && !rawUserId && !rawUsername) {
      return res.status(400).json({ error: "يرجى تحديد المستخدم أو المحادثة لإرسال الرد." });
    }

    const resolved = await resolveTargetIdentity({
      conversationId: rawConvId,
      userId: rawUserId,
      username: rawUsername
    });

    if (isBotMakerBlocked(resolved.userId, resolved.username, resolved.conversationId)) {
      return res.status(400).json({
        error: "هذا المستخدم محظور حالياً. قم بإلغاء الحظر أولاً قبل إرسال أي رسالة له."
      });
    }

    const sendRes = await sendDirectMessageViaBotMaker(
      {
        conversationId: resolved.conversationId,
        userId: resolved.userId,
        username: resolved.username
      },
      message
    );

    if (!sendRes.ok) {
      return res.status(400).json({ error: sendRes.error || "تعذر إرسال الرد في الخاص." });
    }

    const finalConvId = sendRes.conversationId || resolved.conversationId || `u_${resolved.userId || resolved.username}`;
    const thread = appendBotMakerDmMessage({
      conversationId: finalConvId,
      userId: sendRes.userId || resolved.userId,
      username: sendRes.username || resolved.username,
      sender: "admin",
      content: message
    });

    const inbox = buildKnownUsersAndThreads();
    res.json({
      success: true,
      thread,
      ...inbox
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to send individual DM reply" });
  }
});

// POST /api/bot-maker/employees - تعيين موظف أو مجموعة موظفين وإرسال رسالة التهنئة في الخاص لكل واحد فردياً
router.post("/bot-maker/employees", async (req: Request, res: Response) => {
  try {
    const rawList: Array<{ userId?: string; username?: string; conversationId?: string }> = Array.isArray(req.body?.users)
      ? req.body.users
      : [{ userId: req.body?.userId, username: req.body?.username, conversationId: req.body?.conversationId }];

    const cleanedTargets = rawList
      .map(item => ({
        userId: typeof item?.userId === "string" ? item.userId.trim() : "",
        username: typeof item?.username === "string" ? item.username.replace(/^@/, "").trim() : "",
        conversationId: typeof item?.conversationId === "string" ? item.conversationId.trim() : ""
      }))
      .filter(t => t.userId || t.username || t.conversationId);

    if (cleanedTargets.length === 0) {
      return res.status(400).json({ error: "يرجى اختيار مستخدم واحد على الأقل أو كتابة اسمه لمنحه رتبة موظف." });
    }

    const results: Array<{
      username: string;
      userId?: string;
      granted: boolean;
      dmSent: boolean;
      error?: string;
    }> = [];

    for (const rawTarget of cleanedTargets) {
      const target = await resolveTargetIdentity(rawTarget);
      if (!target.userId && !target.username && !target.conversationId) {
        results.push({
          username: rawTarget.username || rawTarget.userId || "unknown",
          granted: false,
          dmSent: false,
          error: "تعذر تحديد هوية المستخدم."
        });
        continue;
      }

      if (isBotMakerBlocked(target.userId, target.username, target.conversationId)) {
        results.push({
          username: target.username || target.userId,
          userId: target.userId,
          granted: false,
          dmSent: false,
          error: "المستخدم محظور حالياً."
        });
        continue;
      }

      const { entry } = upsertBotMakerEmployee({
        userId: target.userId,
        username: target.username,
        conversationId: target.conversationId
      });
      pushLiveBotMakerAccessReload();

      const dmRes = await sendDirectMessageViaBotMaker(
        {
          conversationId: entry.conversationId || target.conversationId,
          userId: entry.userId || target.userId,
          username: entry.username || target.username
        },
        EMPLOYEE_GRANT_MESSAGE,
        16000
      );

      if (dmRes.ok) {
        markEmployeeDmNotified({
          key: entry.key,
          userId: dmRes.userId || entry.userId,
          username: dmRes.username || entry.username,
          conversationId: dmRes.conversationId || entry.conversationId
        });
        const convIdForLog = dmRes.conversationId || entry.conversationId || target.conversationId;
        if (convIdForLog) {
          appendBotMakerDmMessage({
            conversationId: convIdForLog,
            userId: dmRes.userId || entry.userId || target.userId,
            username: dmRes.username || entry.username || target.username,
            sender: "bot",
            content: EMPLOYEE_GRANT_MESSAGE,
            skipUnreadIncrement: true
          });
        }
        results.push({
          username: entry.username,
          userId: entry.userId,
          granted: true,
          dmSent: true
        });
      } else {
        results.push({
          username: entry.username,
          userId: entry.userId,
          granted: true,
          dmSent: false,
          error: dmRes.error || "تم منح الرتبة لكن تعذر إرسال رسالة الخاص (تأكد من تشغيل @BOT_MAKER555)."
        });
      }

      if (cleanedTargets.length > 1) {
        await new Promise(resolve => setTimeout(resolve, 260));
      }
    }

    const grantedCount = results.filter(r => r.granted).length;
    const dmSentCount = results.filter(r => r.dmSent).length;
    const overview = buildBotMakerOverviewPayload();
    const inbox = buildKnownUsersAndThreads();

    res.json({
      success: grantedCount > 0,
      grantedCount,
      dmSentCount,
      results,
      ...overview,
      threads: inbox.threads
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to grant employee role" });
  }
});

// POST /api/bot-maker/employees/remove & DELETE /api/bot-maker/employees/:identifier - إزالة من التوظيف
router.post("/bot-maker/employees/remove", (req: Request, res: Response) => {
  try {
    const identifier = String(req.body?.key || req.body?.userId || req.body?.username || "").trim();
    if (!identifier) {
      return res.status(400).json({ error: "يرجى تحديد الموظف المراد إزالته." });
    }
    const { removed } = removeBotMakerEmployee(identifier);
    pushLiveBotMakerAccessReload();
    const overview = buildBotMakerOverviewPayload();
    const inbox = buildKnownUsersAndThreads();
    res.json({
      success: true,
      removed,
      ...overview,
      threads: inbox.threads
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to remove employee" });
  }
});

router.delete("/bot-maker/employees/:identifier", (req: Request, res: Response) => {
  try {
    const identifier = String(req.params.identifier || "").trim();
    if (!identifier) {
      return res.status(400).json({ error: "Identifier is required" });
    }
    const { removed } = removeBotMakerEmployee(identifier);
    pushLiveBotMakerAccessReload();
    const overview = buildBotMakerOverviewPayload();
    const inbox = buildKnownUsersAndThreads();
    res.json({
      success: true,
      removed,
      ...overview,
      threads: inbox.threads
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to remove employee" });
  }
});

// POST /api/bot-maker/blocked - حظر مستخدم من @BOT_MAKER555
router.post("/bot-maker/blocked", async (req: Request, res: Response) => {
  try {
    const rawTarget = {
      userId: typeof req.body?.userId === "string" ? req.body.userId.trim() : "",
      username: typeof req.body?.username === "string" ? req.body.username.replace(/^@/, "").trim() : "",
      conversationId: typeof req.body?.conversationId === "string" ? req.body.conversationId.trim() : ""
    };
    if (!rawTarget.userId && !rawTarget.username && !rawTarget.conversationId) {
      return res.status(400).json({ error: "يرجى تحديد المستخدم المراد حظره." });
    }

    const target = await resolveTargetIdentity(rawTarget);
    const { entry } = blockBotMakerUser(target);
    pushLiveBotMakerAccessReload();

    const overview = buildBotMakerOverviewPayload();
    const inbox = buildKnownUsersAndThreads();
    res.json({
      success: true,
      blockedEntry: entry,
      ...overview,
      threads: inbox.threads
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to block user" });
  }
});

// POST /api/bot-maker/blocked/remove & DELETE /api/bot-maker/blocked/:identifier - إلغاء الحظر
router.post("/bot-maker/blocked/remove", (req: Request, res: Response) => {
  try {
    const identifier = String(req.body?.key || req.body?.userId || req.body?.username || req.body?.conversationId || "").trim();
    if (!identifier) {
      return res.status(400).json({ error: "يرجى تحديد المستخدم المراد إلغاء حظره." });
    }
    const { removed } = unblockBotMakerUser(identifier);
    pushLiveBotMakerAccessReload();
    const overview = buildBotMakerOverviewPayload();
    const inbox = buildKnownUsersAndThreads();
    res.json({
      success: true,
      removed,
      ...overview,
      threads: inbox.threads
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to unblock user" });
  }
});

router.delete("/bot-maker/blocked/:identifier", (req: Request, res: Response) => {
  try {
    const identifier = String(req.params.identifier || "").trim();
    if (!identifier) {
      return res.status(400).json({ error: "Identifier is required" });
    }
    const { removed } = unblockBotMakerUser(identifier);
    pushLiveBotMakerAccessReload();
    const overview = buildBotMakerOverviewPayload();
    const inbox = buildKnownUsersAndThreads();
    res.json({
      success: true,
      removed,
      ...overview,
      threads: inbox.threads
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to unblock user" });
  }
});

// GET /api/bot-maker/broadcast-status - متابعة حالة الإرسال الجماعي في الخاص
router.get("/bot-maker/broadcast-status", (_req: Request, res: Response) => {
  try {
    res.json({
      job: getBotMakerBroadcastStatus(),
      knownDmConversationsCount: getKnownBotMakerDmConversationsCount()
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to fetch broadcast status" });
  }
});

// POST /api/bot-maker/broadcast-dm - إرسال رسالة واحدة لجميع من تحدث مع BOT_MAKER555 (باستثناء المحظورين)
router.post("/bot-maker/broadcast-dm", (req: Request, res: Response) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message) {
      return res.status(400).json({ error: "يرجى كتابة نص الرسالة قبل الإرسال." });
    }
    const job = triggerBotMakerBroadcastDm(message);
    res.json({
      success: true,
      job,
      knownDmConversationsCount: getKnownBotMakerDmConversationsCount()
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "تعذر بدء الإرسال الجماعي" });
  }
});

export default router;
