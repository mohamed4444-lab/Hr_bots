import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Briefcase,
  Check,
  Copy,
  Crown,
  Inbox,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Square,
  Terminal,
  Unlock,
  UserCheck,
  UserMinus,
  UserPlus,
  MessageSquare,
  Sliders,
  Users
} from "lucide-react";
import {
  BotMakerConfigData,
  parseBotMakerCredentialsClient
} from "../utils/botMakerParser";

interface MakerBotSummary {
  id: string;
  name: string;
  realName: string;
  botUserId?: string;
  roomId: string;
  roomName?: string;
  originalUrl: string;
  status: "Stopped" | "Running" | "Error";
  errorDetails?: string;
  heartbeat?: {
    lastBeat: number;
    connected: boolean;
    isBotReady?: boolean;
    ageSeconds?: number;
  } | null;
}

interface CreatedBotRow {
  id: string;
  name: string;
  realName?: string;
  roomName?: string;
  roomId: string;
  originalUrl: string;
  status: "Stopped" | "Running" | "Error";
  createdAt: string;
  createdByUserId: string;
  createdByUsername: string;
  heartbeat?: {
    connected: boolean;
    isBotReady?: boolean;
  } | null;
}

interface BroadcastJobStatus {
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

interface DmMessageItem {
  id: string;
  sender: "user" | "admin" | "bot";
  content: string;
  createdAt: string;
}

interface DmThreadItem {
  conversationId: string;
  userId: string;
  username: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  unreadCount: number;
  isEmployee?: boolean;
  isBlocked?: boolean;
  botCount?: number;
  messages: DmMessageItem[];
}

interface KnownDmUserItem {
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

interface EmployeeEntryItem {
  key: string;
  userId?: string;
  username: string;
  conversationId?: string;
  grantedAt: string;
  dmNotified?: boolean;
  lastNotifiedAt?: string;
}

interface BlockedEntryItem {
  key: string;
  userId?: string;
  username?: string;
  conversationId?: string;
  blockedAt: string;
}

interface BotMakerSectionProps {
  onShowToast: (message: string, type?: "success" | "error") => void;
  onStartBot: (botId: string) => Promise<void>;
  onStopBot: (botId: string) => Promise<void>;
  onOpenLogs: (botId: string) => void;
  onNavigateManage: () => void;
}

type ReplyFieldKey =
  | "welcomeMessage"
  | "successMessage"
  | "failMessage"
  | "alreadyCreatedMessage"
  | "duplicateTokenMessage"
  | "roomAlreadyHasBotMessage"
  | "processingMessage";

interface ReplyFieldMeta {
  key: ReplyFieldKey;
  title: string;
  triggerHint: string;
  rows: number;
  supportsVars: string[];
  isToggleable?: boolean;
}

const REPLY_FIELDS: ReplyFieldMeta[] = [
  {
    key: "welcomeMessage",
    title: "رسالة الترحيب والتعليمات التلقائية",
    triggerHint: "تُرسل تلقائياً لأي رسالة خاصة لا تحتوي على توكن ورابط غرفة أو أمر اوامر.",
    rows: 13,
    supportsVars: ["{username}"]
  },
  {
    key: "successMessage",
    title: "رد نجاح الاتصال وإنشاء البوت",
    triggerHint: "يُرسل بعد فحص التوكن والغرفة وحفظ البوت وتشغيله بنجاح في الموقع.",
    rows: 4,
    supportsVars: ["{username}", "{botName}", "{roomName}"]
  },
  {
    key: "failMessage",
    title: "رد فشل الاتصال بالبوت",
    triggerHint: "يُرسل عند تعذر الاتصال بـ Highrise أو وجود خطأ في التوكن أو رابط الغرفة.",
    rows: 4,
    supportsVars: ["{username}"]
  },
  {
    key: "alreadyCreatedMessage",
    title: "رد منع التكرار (لديك بوت بالفعل)",
    triggerHint: "يُرسل إذا حاول مستخدم إنشاء بوت ثانٍ وكان حد البوت الواحد مفعّلاً.",
    rows: 4,
    supportsVars: ["{username}"]
  },
  {
    key: "duplicateTokenMessage",
    title: "رد التوكن مستخدم مسبقاً",
    triggerHint: "يُرسل إذا أرسل المستخدم توكناً مضافاً مسبقاً لآخر في الموقع.",
    rows: 4,
    supportsVars: ["{username}"]
  },
  {
    key: "roomAlreadyHasBotMessage",
    title: "رد الغرفة تحتوي على بوت بالفعل",
    triggerHint: "يُرسل عند محاولة إضافة بوت جديد إلى غرفة يوجد فيها بوت مسجل بالفعل في نظامنا.",
    rows: 4,
    supportsVars: ["{username}", "{roomName}"]
  },
  {
    key: "processingMessage",
    title: "رسالة الانتظار أثناء فحص الاتصال (اختياري)",
    triggerHint: "رسالة سريعة تُرسل قبل فحص التوكن والغرفة إن قمت بتفعيلها.",
    rows: 3,
    supportsVars: ["{username}"],
    isToggleable: true
  }
];

export const BotMakerSection: React.FC<BotMakerSectionProps> = ({
  onShowToast,
  onStartBot,
  onStopBot,
  onOpenLogs,
  onNavigateManage
}) => {
  const [activeTab, setActiveTab] = useState<"inbox" | "staff" | "broadcast" | "replies" | "formats" | "creators">("inbox");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [restartingMaker, setRestartingMaker] = useState<boolean>(false);
  const [unlockingUserId, setUnlockingUserId] = useState<string | null>(null);

  const [config, setConfig] = useState<BotMakerConfigData | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [defaults, setDefaults] = useState<BotMakerConfigData | null>(null);
  const [configHistory, setConfigHistory] = useState<Array<{
    id: string;
    savedAt: string;
    reason: string;
    changedKeys: string[];
    config: BotMakerConfigData;
  }>>([]);
  const [confirmResetTarget, setConfirmResetTarget] = useState<"all" | keyof BotMakerConfigData | null>(null);
  const [restoringHistoryId, setRestoringHistoryId] = useState<string | null>(null);
  const [makerBot, setMakerBot] = useState<MakerBotSummary | null>(null);
  const [createdBots, setCreatedBots] = useState<CreatedBotRow[]>([]);

  const latestConfigRef = useRef<BotMakerConfigData | null>(null);
  const latestSnapshotRef = useRef<string>("");
  latestConfigRef.current = config;
  latestSnapshotRef.current = savedSnapshot;

  const [knownDmCount, setKnownDmCount] = useState<number>(0);
  const [syncingConversations, setSyncingConversations] = useState<boolean>(false);
  const [broadcastMessage, setBroadcastMessage] = useState<string>("");
  const [sendingBroadcast, setSendingBroadcast] = useState<boolean>(false);
  const [broadcastJob, setBroadcastJob] = useState<BroadcastJobStatus>({
    jobId: "",
    running: false,
    phase: "idle",
    total: 0,
    processed: 0,
    sent: 0,
    failed: 0
  });

  // Inbox & Individual Reply State
  const [dmThreads, setDmThreads] = useState<DmThreadItem[]>([]);
  const [knownUsers, setKnownUsers] = useState<KnownDmUserItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeEntryItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedEntryItem[]>([]);
  const [unreadDmCount, setUnreadDmCount] = useState<number>(0);
  const [employeeGrantTemplate, setEmployeeGrantTemplate] = useState<string>("");
  const [blockedReplyTemplate, setBlockedReplyTemplate] = useState<string>("");

  const [inboxSearch, setInboxSearch] = useState<string>("");
  const [selectedConvId, setSelectedConvId] = useState<string>("");
  const [replyText, setReplyText] = useState<string>("");
  const [sendingReply, setSendingReply] = useState<boolean>(false);
  const [syncingInbox, setSyncingInbox] = useState<boolean>(false);

  // Staff / Employees & Blocking State
  const [staffSearch, setStaffSearch] = useState<string>("");
  const [selectedStaffKeys, setSelectedStaffKeys] = useState<string[]>([]);
  const [manualEmployeeInput, setManualEmployeeInput] = useState<string>("");
  const [grantingEmployees, setGrantingEmployees] = useState<boolean>(false);
  const [removingEmployeeKey, setRemovingEmployeeKey] = useState<string | null>(null);
  const [manualBlockInput, setManualBlockInput] = useState<string>("");
  const [blockingUserKey, setBlockingUserKey] = useState<string | null>(null);
  const [unblockingKey, setUnblockingKey] = useState<string | null>(null);

  const [creatorSearch, setCreatorSearch] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [testerInput, setTesterInput] = useState<string>(
    "https://high.rs/room?id=6894bd39e3e4a405517cb530\na1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2"
  );

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const broadcastTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const applyPayload = (data: any, resetDraft: boolean = true) => {
    if (data.defaults) setDefaults(data.defaults);
    if (data.makerBot !== undefined) setMakerBot(data.makerBot);
    if (Array.isArray(data.createdBots)) setCreatedBots(data.createdBots);
    if (typeof data.knownDmConversationsCount === "number") {
      setKnownDmCount(data.knownDmConversationsCount);
    }
    if (data.broadcastJob) {
      setBroadcastJob(data.broadcastJob);
    }
    if (Array.isArray(data.employees)) setEmployees(data.employees);
    if (Array.isArray(data.blockedUsers)) setBlockedUsers(data.blockedUsers);
    if (Array.isArray(data.knownUsers)) setKnownUsers(data.knownUsers);
    if (Array.isArray(data.threads)) setDmThreads(data.threads);
    if (typeof data.unreadDmCount === "number") setUnreadDmCount(data.unreadDmCount);
    if (typeof data.employeeGrantMessageTemplate === "string") {
      setEmployeeGrantTemplate(data.employeeGrantMessageTemplate);
    }
    if (typeof data.blockedReplyMessageTemplate === "string") {
      setBlockedReplyTemplate(data.blockedReplyMessageTemplate);
    }
    if (Array.isArray(data.configHistory)) {
      setConfigHistory(data.configHistory);
    }
    if (data.config) {
      const jsonStr = JSON.stringify(data.config);
      const prevConfig = latestConfigRef.current;
      const prevSnap = latestSnapshotRef.current;
      const isCleanDraft = !prevConfig || !prevSnap || JSON.stringify(prevConfig) === prevSnap;
      setSavedSnapshot(jsonStr);
      if (resetDraft || isCleanDraft) {
        setConfig(data.config);
      }
    }
  };

  const fetchInbox = async (resolve: boolean = true) => {
    try {
      const res = await fetch(`/api/bot-maker/inbox?resolve=${resolve ? "true" : "false"}`);
      if (!res.ok) return;
      const data = await res.json();
      applyPayload(data, false);
    } catch {}
  };

  const fetchOverview = async (resetDraft: boolean = true) => {
    try {
      const res = await fetch("/api/bot-maker/config");
      if (!res.ok) throw new Error("Failed to load config");
      const data = await res.json();
      applyPayload(data, resetDraft);
    } catch (e) {
      if (resetDraft) {
        onShowToast("تعذر تحميل بيانات قسم BOT_MAKER555 من السيرفر.", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview(true);
    fetchInbox(true);
    const interval = setInterval(() => {
      fetchOverview(false);
      fetchInbox(false);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // Poll live broadcast progress every 1s while a broadcast job is active
  useEffect(() => {
    if (!broadcastJob.running) return;
    const poll = setInterval(async () => {
      try {
        const res = await fetch("/api/bot-maker/broadcast-status");
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data.knownDmConversationsCount === "number") {
          setKnownDmCount(data.knownDmConversationsCount);
        }
        if (data.job) {
          setBroadcastJob(data.job);
          if (!data.job.running) {
            if (data.job.phase === "done") {
              onShowToast(`اكتمل الإرسال الجماعي: تم الوصول إلى ${data.job.sent} من أصل ${data.job.total} مستخدم.`);
            } else if (data.job.phase === "error" && data.job.error) {
              onShowToast(data.job.error, "error");
            }
          }
        }
      } catch (e) {}
    }, 1000);
    return () => clearInterval(poll);
  }, [broadcastJob.running]);

  const hasUnsavedChanges = useMemo(() => {
    if (!config || !savedSnapshot) return false;
    return JSON.stringify(config) !== savedSnapshot;
  }, [config, savedSnapshot]);

  const handleSaveConfig = async (overridePartial?: Partial<BotMakerConfigData>) => {
    if (!config) return;
    setSaving(true);
    try {
      let nextPayload: Partial<BotMakerConfigData> = {};
      if (overridePartial) {
        nextPayload = { ...overridePartial, welcomeMessageEnabled: true };
      } else {
        let base: Record<string, any> = {};
        try {
          base = savedSnapshot ? JSON.parse(savedSnapshot) : {};
        } catch {
          base = {};
        }
        for (const [k, v] of Object.entries(config)) {
          if (k === "updatedAt") continue;
          if (base[k] !== v) {
            (nextPayload as any)[k] = v;
          }
        }
        (nextPayload as any).welcomeMessageEnabled = true;
      }

      const res = await fetch("/api/bot-maker/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPayload)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Save failed");
      }
      const data = await res.json();
      applyPayload(data, true);
      onShowToast("تم حفظ ردود وإعدادات BOT_MAKER555 وتحديث البوت مباشرة.");
    } catch (e: any) {
      onShowToast(e?.message || "فشل حفظ التعديلات.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleResetField = async (key?: keyof BotMakerConfigData) => {
    const targetKey: "all" | keyof BotMakerConfigData = key || "all";
    if (confirmResetTarget !== targetKey) {
      setConfirmResetTarget(targetKey);
      setTimeout(() => {
        setConfirmResetTarget(prev => (prev === targetKey ? null : prev));
      }, 4500);
      return;
    }
    setConfirmResetTarget(null);
    setSaving(true);
    try {
      const res = await fetch("/api/bot-maker/config/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(key ? { key } : {})
      });
      if (!res.ok) throw new Error("Reset failed");
      const data = await res.json();
      applyPayload(data, true);
      onShowToast(key ? "تمت استعادة النص الافتراضي لهذا الرد." : "تمت استعادة كافة الردود والإعدادات الافتراضية.");
    } catch (e) {
      onShowToast("تعذر استعادة الإعدادات الافتراضية.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreHistoryVersion = async (historyId: string) => {
    setRestoringHistoryId(historyId);
    try {
      const res = await fetch("/api/bot-maker/config/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ historyId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Restore failed");
      applyPayload(data, true);
      onShowToast("تمت استعادة النسخة المحفوظة وتطبيقها على @BOT_MAKER555 فوراً.");
    } catch (e: any) {
      onShowToast(e?.message || "تعذر استعادة النسخة المحفوظة.", "error");
    } finally {
      setRestoringHistoryId(null);
    }
  };

  const handleRestartMaker = async () => {
    if (!makerBot) return;
    setRestartingMaker(true);
    try {
      const res = await fetch(`/api/bots/${makerBot.id}/restart`, { method: "POST" });
      if (res.ok) {
        onShowToast("جاري إعادة تشغيل @BOT_MAKER555...");
        setTimeout(() => fetchOverview(false), 1800);
      } else {
        onShowToast("فشل إعادة تشغيل البوت.", "error");
      }
    } catch (e) {
      onShowToast("حدث خطأ أثناء إعادة التشغيل.", "error");
    } finally {
      setRestartingMaker(false);
    }
  };

  const handleSyncConversations = async () => {
    setSyncingConversations(true);
    try {
      const res = await fetch("/api/bot-maker/sync-conversations", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      if (typeof data.knownDmConversationsCount === "number") {
        setKnownDmCount(data.knownDmConversationsCount);
      }
      onShowToast(`تم فحص ومزامنة المحادثات: ${data.knownDmConversationsCount ?? knownDmCount} مستخدم في الخاص.`);
    } catch (e: any) {
      onShowToast(e?.message || "تعذر مزامنة المحادثات.", "error");
    } finally {
      setSyncingConversations(false);
    }
  };

  const handleSendBroadcastDm = async () => {
    const clean = broadcastMessage.trim();
    if (!clean) {
      onShowToast("اكتب الرسالة التي تريد إرسالها لجميع المستخدمين أولاً.", "error");
      return;
    }
    setSendingBroadcast(true);
    try {
      const res = await fetch("/api/bot-maker/broadcast-dm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "فشل بدء الإرسال الجماعي");
      }
      if (data.job) setBroadcastJob(data.job);
      if (typeof data.knownDmConversationsCount === "number") {
        setKnownDmCount(data.knownDmConversationsCount);
      }
      onShowToast("بدأ الإرسال الجماعي في الخاص لجميع المستخدمين...");
    } catch (e: any) {
      onShowToast(e?.message || "تعذر إرسال الرسالة الجماعية.", "error");
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleUnlockCreator = async (userId: string, username: string) => {
    setUnlockingUserId(userId);
    try {
      const res = await fetch(`/api/bot-maker/creators/${encodeURIComponent(userId)}`, {
        method: "DELETE"
      });
      if (!res.ok) throw new Error("Unlock failed");
      const data = await res.json();
      applyPayload(data, false);
      onShowToast(`تم فك قفل @${username || userId} ويمكنه الآن إنشاء بوت جديد عبر الخاص.`);
    } catch (e) {
      onShowToast("فشل فك قفل المستخدم.", "error");
    } finally {
      setUnlockingUserId(null);
    }
  };

  const handleSyncInboxMessages = async () => {
    setSyncingInbox(true);
    try {
      const res = await fetch("/api/bot-maker/inbox/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      applyPayload(data, false);
      onShowToast("تمت مزامنة رسائل ومحادثات @BOT_MAKER555.");
    } catch (e: any) {
      onShowToast(e?.message || "تعذر مزامنة الرسائل.", "error");
    } finally {
      setSyncingInbox(false);
    }
  };

  const handleSelectThread = async (thread: DmThreadItem) => {
    setSelectedConvId(thread.conversationId);
    if (thread.unreadCount > 0) {
      setDmThreads(prev =>
        prev.map(t => (t.conversationId === thread.conversationId ? { ...t, unreadCount: 0 } : t))
      );
      try {
        await fetch("/api/bot-maker/inbox/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId: thread.conversationId })
        });
      } catch {}
    }
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });
  };

  const handleSendIndividualReply = async () => {
    const cleanMsg = replyText.trim();
    if (!cleanMsg || !selectedThread) return;
    setSendingReply(true);
    try {
      const res = await fetch("/api/bot-maker/inbox/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedThread.conversationId,
          userId: selectedThread.userId,
          username: selectedThread.username,
          message: cleanMsg
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل إرسال الرد الفردي");
      applyPayload(data, false);
      if (data.thread?.conversationId) {
        setSelectedConvId(data.thread.conversationId);
      }
      setReplyText("");
      onShowToast(`تم إرسال ردك الفردي إلى @${selectedThread.username || selectedThread.userId}.`);
      requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      });
    } catch (e: any) {
      onShowToast(e?.message || "تعذر إرسال الرد الفردي.", "error");
    } finally {
      setSendingReply(false);
    }
  };

  const handleGrantEmployees = async (explicitUsers?: Array<{ userId?: string; username?: string; conversationId?: string }>) => {
    const targets: Array<{ userId?: string; username?: string; conversationId?: string }> = explicitUsers
      ? explicitUsers
      : [
          ...selectedStaffKeys
            .map(k => knownUsers.find(u => u.key === k))
            .filter(Boolean)
            .map(u => ({ userId: u!.userId, username: u!.username, conversationId: u!.conversationId })),
          ...(manualEmployeeInput.trim()
            ? manualEmployeeInput
                .split(/[\n,،]+/)
                .map(s => s.replace(/^@/, "").trim())
                .filter(Boolean)
                .map(val => (/^[a-f0-9]{24}$/i.test(val) ? { userId: val } : { username: val }))
            : [])
        ];

    if (targets.length === 0) {
      onShowToast("اختر مستخدماً واحداً على الأقل أو اكتب اسمه لمنحه رتبة موظف.", "error");
      return;
    }

    setGrantingEmployees(true);
    try {
      const res = await fetch("/api/bot-maker/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ users: targets })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل منح رتبة الموظف");
      applyPayload(data, false);
      if (!explicitUsers) {
        setSelectedStaffKeys([]);
        setManualEmployeeInput("");
      }
      const granted = Number(data.grantedCount || 0);
      const sent = Number(data.dmSentCount || 0);
      if (granted > 0 && sent === granted) {
        onShowToast(`تم تعيين ${granted} موظف وإرسال رسالة التهنئة في الخاص بنجاح.`);
      } else if (granted > 0) {
        onShowToast(`تم منح رتبة الموظف لـ ${granted} (وصلت الرسالة لـ ${sent}). تحقق من اتصال @BOT_MAKER555 للبقية.`);
      } else {
        const firstErr = Array.isArray(data.results) && data.results[0]?.error;
        onShowToast(firstErr || "تعذر منح رتبة الموظف.", "error");
      }
    } catch (e: any) {
      onShowToast(e?.message || "حدث خطأ أثناء تعيين الموظف.", "error");
    } finally {
      setGrantingEmployees(false);
    }
  };

  const handleRemoveEmployee = async (identifier: string, label: string) => {
    setRemovingEmployeeKey(identifier);
    try {
      const res = await fetch("/api/bot-maker/employees/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: identifier })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل الإزالة من التوظيف");
      applyPayload(data, false);
      onShowToast(`تمت إزالة @${label || identifier} من قائمة الموظفين.`);
    } catch (e: any) {
      onShowToast(e?.message || "تعذر الإزالة من التوظيف.", "error");
    } finally {
      setRemovingEmployeeKey(null);
    }
  };

  const handleBlockUser = async (target: { userId?: string; username?: string; conversationId?: string }, label?: string) => {
    const blockKey = target.userId || target.username || target.conversationId || "";
    if (!blockKey) return;
    setBlockingUserKey(blockKey);
    try {
      const res = await fetch("/api/bot-maker/blocked", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حظر المستخدم");
      applyPayload(data, false);
      if (!target.userId && !target.conversationId) {
        setManualBlockInput("");
      }
      onShowToast(`تم حظر @${label || target.username || target.userId} من @BOT_MAKER555 نهائياً.`);
    } catch (e: any) {
      onShowToast(e?.message || "تعذر حظر المستخدم.", "error");
    } finally {
      setBlockingUserKey(null);
    }
  };

  const handleUnblockUser = async (identifier: string, label?: string) => {
    setUnblockingKey(identifier);
    try {
      const res = await fetch("/api/bot-maker/blocked/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: identifier })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل إلغاء الحظر");
      applyPayload(data, false);
      onShowToast(`تم إلغاء حظر @${label || identifier}.`);
    } catch (e: any) {
      onShowToast(e?.message || "تعذر إلغاء الحظر.", "error");
    } finally {
      setUnblockingKey(null);
    }
  };

  const insertSnippetAtCursor = (key: ReplyFieldKey, snippet: string) => {
    if (!config) return;
    const el = textareaRefs.current[key];
    const currentVal = String(config[key] || "");
    if (el && typeof el.selectionStart === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const nextVal = currentVal.slice(0, start) + snippet + currentVal.slice(end);
      setConfig({ ...config, [key]: nextVal });
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + snippet.length, start + snippet.length);
      });
    } else {
      setConfig({ ...config, [key]: currentVal + snippet });
    }
  };

  const insertBroadcastSnippet = (snippet: string) => {
    const el = broadcastTextareaRef.current;
    if (el && typeof el.selectionStart === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const nextVal = broadcastMessage.slice(0, start) + snippet + broadcastMessage.slice(end);
      setBroadcastMessage(nextVal);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + snippet.length, start + snippet.length);
      });
    } else {
      setBroadcastMessage(prev => prev + snippet);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(label);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const stripHrColorTags = (text: string) =>
    String(text || "").replace(/<#([0-9a-fA-F]{6})>/g, "");

  const isKnownEmployee = (userId?: string, username?: string) => {
    const uid = String(userId || "").trim().toLowerCase();
    const uname = String(username || "").toLowerCase().replace(/^@/, "").trim();
    return employees.some(e =>
      (uid && e.userId && e.userId.toLowerCase() === uid) ||
      (uname && e.username && e.username.toLowerCase().replace(/^@/, "").trim() === uname)
    );
  };

  const isKnownBlocked = (userId?: string, username?: string, convId?: string) => {
    const uid = String(userId || "").trim().toLowerCase();
    const uname = String(username || "").toLowerCase().replace(/^@/, "").trim();
    const cid = String(convId || "").trim().toLowerCase();
    return blockedUsers.some(b =>
      (uid && b.userId && b.userId.toLowerCase() === uid) ||
      (uname && b.username && b.username.toLowerCase().replace(/^@/, "").trim() === uname) ||
      (cid && b.conversationId && b.conversationId.toLowerCase() === cid)
    );
  };

  const liveParseResult = useMemo(() => {
    return parseBotMakerCredentialsClient(testerInput, {
      allowDirectUnlabeledFormat: config?.allowDirectUnlabeledFormat !== false,
      allowLabeledFlexibleFormat: config?.allowLabeledFlexibleFormat !== false,
      allowFusedTokenUrlFormat: config?.allowFusedTokenUrlFormat !== false
    });
  }, [testerInput, config?.allowDirectUnlabeledFormat, config?.allowLabeledFlexibleFormat, config?.allowFusedTokenUrlFormat]);

  const filteredThreads = useMemo(() => {
    const q = inboxSearch.trim().toLowerCase().replace(/^@/, "");
    if (!q) return dmThreads;
    return dmThreads.filter(t =>
      (t.username || "").toLowerCase().includes(q) ||
      (t.userId || "").toLowerCase().includes(q) ||
      (t.lastMessagePreview || "").toLowerCase().includes(q) ||
      t.messages.some(m => m.content.toLowerCase().includes(q))
    );
  }, [dmThreads, inboxSearch]);

  const selectedThread = useMemo(() => {
    if (selectedConvId) {
      const found = dmThreads.find(t => t.conversationId === selectedConvId);
      if (found) return found;
    }
    return filteredThreads[0] || dmThreads[0] || null;
  }, [dmThreads, filteredThreads, selectedConvId]);

  const filteredKnownUsersForStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase().replace(/^@/, "");
    if (!q) return knownUsers;
    return knownUsers.filter(u =>
      (u.username || "").toLowerCase().includes(q) ||
      (u.userId || "").toLowerCase().includes(q)
    );
  }, [knownUsers, staffSearch]);

  const filteredCreators = useMemo(() => {
    const q = creatorSearch.trim().toLowerCase();
    if (!q) return createdBots;
    return createdBots.filter(b =>
      (b.createdByUsername || "").toLowerCase().includes(q) ||
      (b.createdByUserId || "").toLowerCase().includes(q) ||
      (b.name || "").toLowerCase().includes(q) ||
      (b.realName || "").toLowerCase().includes(q) ||
      (b.roomName || "").toLowerCase().includes(q) ||
      (b.roomId || "").toLowerCase().includes(q)
    );
  }, [createdBots, creatorSearch]);

  const runningCreatedCount = useMemo(
    () => createdBots.filter(b => b.status === "Running").length,
    [createdBots]
  );

  if (loading || !config) {
    return (
      <div className="space-y-5 w-full max-w-full overflow-x-hidden">
        <div className="h-28 rounded-xl border border-zinc-800 bg-[#121218] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-64 rounded-xl border border-zinc-800 bg-[#121218] animate-pulse" />
          <div className="h-64 rounded-xl border border-zinc-800 bg-[#121218] animate-pulse" />
        </div>
      </div>
    );
  }

  const makerOnline = makerBot?.status === "Running" && Boolean(makerBot?.heartbeat?.connected || makerBot?.heartbeat?.isBotReady);
  const makerStatusText = !makerBot
    ? "غير مضاف في اللوحة"
    : makerOnline
    ? "متصل ونشط في الغرفة"
    : makerBot.status === "Running"
    ? "قيد الاتصال..."
    : makerBot.status === "Error"
    ? "خطأ اتصال"
    : "متوقف";

  const makerStatusColor = !makerBot
    ? "text-zinc-400"
    : makerOnline
    ? "text-emerald-400"
    : makerBot.status === "Running"
    ? "text-amber-400"
    : makerBot.status === "Error"
    ? "text-rose-400"
    : "text-zinc-400";

  const broadcastProgressPct =
    broadcastJob.total > 0
      ? Math.min(100, Math.round((broadcastJob.processed / broadcastJob.total) * 100))
      : 0;

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0 overflow-x-hidden" dir="rtl">
      {/* Top Section Header & BOT_MAKER555 Live Controls */}
      <div className="rounded-2xl border border-zinc-800 bg-[#121218] p-4 sm:p-6 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5 min-w-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-semibold text-amber-300">@BOT_MAKER555</span>
              <span aria-hidden="true">·</span>
              <span className={makerStatusColor}>{makerStatusText}</span>
              {makerBot?.roomName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[200px] sm:max-w-none">الغرفة: {makerBot.roomName}</span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              لوحة تحكم صانع البوتات الحصري
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl leading-relaxed">
              إرسال رسائل جماعية لجميع من تحدث مع @BOT_MAKER555، تعديل ردود الإنشاء التلقائية، وإدارة صيغ قراءة التوكن والغرفة.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto">
            {makerBot && (
              <>
                {makerBot.status === "Running" ? (
                  <button
                    onClick={async () => {
                      await onStopBot(makerBot.id);
                      setTimeout(() => fetchOverview(false), 600);
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-rose-300 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 shrink-0" />
                    <span>إيقاف البوت</span>
                  </button>
                ) : (
                  <button
                    onClick={async () => {
                      await onStartBot(makerBot.id);
                      setTimeout(() => fetchOverview(false), 800);
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span>تشغيل البوت</span>
                  </button>
                )}

                <button
                  onClick={handleRestartMaker}
                  disabled={restartingMaker}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${restartingMaker ? "animate-spin" : ""}`} />
                  <span>إعادة تشغيل</span>
                </button>

                <button
                  onClick={() => onOpenLogs(makerBot.id)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Terminal className="w-3.5 h-3.5 shrink-0" />
                  <span>السجلات</span>
                </button>
              </>
            )}

            <button
              onClick={() => handleResetField()}
              disabled={saving}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 border ${
                confirmResetTarget === "all"
                  ? "bg-rose-600/25 hover:bg-rose-600/35 border-rose-500/60 text-rose-200"
                  : "bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-300"
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{confirmResetTarget === "all" ? "تأكيد الاستعادة؟" : "استعادة الافتراضي"}</span>
            </button>

            <button
              onClick={() => handleSaveConfig()}
              disabled={saving}
              className={`col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                hasUnsavedChanges
                  ? "bg-amber-500 hover:bg-amber-400 text-zinc-950"
                  : "bg-indigo-600 hover:bg-indigo-500 text-white"
              }`}
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Save className="w-3.5 h-3.5 shrink-0" />}
              <span>{hasUnsavedChanges ? "حفظ التغييرات *" : "حفظ التغييرات"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-zinc-800 bg-[#121218] overflow-hidden">
        <div className="p-3.5 sm:p-5 border-b lg:border-b-0 border-l border-zinc-800 min-w-0">
          <div className="text-[11px] sm:text-xs text-zinc-400 truncate">مستخدمو الخاص المفهرسون</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold text-indigo-300 tabular-nums">{knownDmCount}</div>
        </div>
        <div className="p-3.5 sm:p-5 border-b lg:border-b-0 lg:border-l border-zinc-800 min-w-0">
          <div className="text-[11px] sm:text-xs text-zinc-400 truncate">البوتات المنشأة عبر الصانع</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold text-white tabular-nums">{createdBots.length}</div>
        </div>
        <div className="p-3.5 sm:p-5 border-l border-zinc-800 min-w-0">
          <div className="text-[11px] sm:text-xs text-zinc-400 truncate">المنشأة المتصلة حالياً</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums">{runningCreatedCount}</div>
        </div>
        <div className="p-3.5 sm:p-5 min-w-0">
          <div className="text-[11px] sm:text-xs text-zinc-400 truncate">القراءة المباشرة (بدون token / id)</div>
          <div className={`mt-1 text-sm sm:text-base font-semibold ${config.allowDirectUnlabeledFormat ? "text-emerald-400" : "text-zinc-400"}`}>
            {config.allowDirectUnlabeledFormat ? "مفعّلة بالترتيبين" : "معطلة"}
          </div>
        </div>
      </div>

      {/* Responsive Workspace Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-3 min-w-0">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 p-1 rounded-lg bg-[#121218] border border-zinc-800 w-full sm:w-auto">
          <button
            onClick={() => setActiveTab("inbox")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2.5 sm:py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "inbox"
                ? "bg-indigo-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Inbox className="w-3.5 h-3.5 shrink-0" />
            <span>الرسائل الفردية ({dmThreads.length})</span>
            {unreadDmCount > 0 && (
              <span className="text-[10px] font-bold text-amber-300 tabular-nums">· {unreadDmCount}</span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("staff")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2.5 sm:py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "staff"
                ? "bg-indigo-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Briefcase className="w-3.5 h-3.5 shrink-0" />
            <span>الموظفين والحظر ({employees.length}/{blockedUsers.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("broadcast")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2.5 sm:py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "broadcast"
                ? "bg-indigo-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>رسالة للجميع</span>
          </button>

          <button
            onClick={() => setActiveTab("replies")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2.5 sm:py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "replies"
                ? "bg-indigo-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>الردود ({REPLY_FIELDS.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("formats")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2.5 sm:py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "formats"
                ? "bg-indigo-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>صيغ القراءة</span>
          </button>

          <button
            onClick={() => setActiveTab("creators")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2.5 sm:py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "creators"
                ? "bg-indigo-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>المنشؤون ({createdBots.length})</span>
          </button>
        </div>

        {config.updatedAt && (
          <div className="text-[11px] sm:text-xs text-zinc-500 tabular-nums">
            آخر تحديث: {new Date(config.updatedAt).toLocaleString("ar-EG")}
          </div>
        )}
      </div>

      {/* TAB: INCOMING DM INBOX & INDIVIDUAL REPLY */}
      {activeTab === "inbox" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
          {/* Threads Sidebar */}
          <div className="lg:col-span-4 rounded-xl border border-zinc-800 bg-[#121218] flex flex-col min-w-0 overflow-hidden h-[540px]">
            <div className="p-3.5 border-b border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">رسائل المستخدمين الواردة</h3>
                <button
                  type="button"
                  onClick={handleSyncInboxMessages}
                  disabled={syncingInbox || !makerOnline}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingInbox ? "animate-spin" : ""}`} />
                  <span>مزامنة</span>
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inboxSearch}
                  onChange={e => setInboxSearch(e.target.value)}
                  placeholder="بحث باسم المستخدم أو نص الرسالة..."
                  className="w-full pr-8 pl-3 py-2 rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-indigo-500 focus:outline-none text-xs text-white placeholder-zinc-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/80">
              {filteredThreads.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500 leading-relaxed">
                  لا توجد رسائل خاصة واردة مسجلة بعد. عند مراسلة أي مستخدم لبوت @BOT_MAKER555 ستظهر رسالته هنا فوراً.
                </div>
              ) : (
                filteredThreads.map(thread => {
                  const active = selectedThread?.conversationId === thread.conversationId;
                  const emp = thread.isEmployee || isKnownEmployee(thread.userId, thread.username);
                  const blk = thread.isBlocked || isKnownBlocked(thread.userId, thread.username, thread.conversationId);
                  return (
                    <button
                      key={thread.conversationId}
                      type="button"
                      onClick={() => handleSelectThread(thread)}
                      className={`w-full text-right p-3.5 transition-colors cursor-pointer flex flex-col gap-1 ${
                        active ? "bg-indigo-600/15 border-r-2 border-indigo-500" : "hover:bg-zinc-900/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-white truncate">
                            {thread.username ? `@${thread.username}` : `User_${(thread.userId || thread.conversationId).slice(-6)}`}
                          </span>
                          {emp && <span className="text-[10px] font-semibold text-amber-400">· موظف</span>}
                          {blk && <span className="text-[10px] font-semibold text-rose-400">· محظور</span>}
                        </div>
                        <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">
                          {thread.lastMessageAt
                            ? new Date(thread.lastMessageAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })
                            : ""}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-400 truncate">
                          {thread.lastMessagePreview || "محادثة محفوظة (اضغط مزامنة لجلب السجل)"}
                        </span>
                        {thread.unreadCount > 0 && (
                          <span className="text-[10px] font-bold text-indigo-300 tabular-nums shrink-0">
                            {thread.unreadCount} جديد
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Conversation & Reply Box */}
          <div className="lg:col-span-8 rounded-xl border border-zinc-800 bg-[#121218] flex flex-col min-w-0 overflow-hidden h-[540px]">
            {!selectedThread ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                <Inbox className="w-8 h-8 text-zinc-600" />
                <div className="text-sm font-semibold text-zinc-300">اختر محادثة لعرض الرسائل والرد الفردي</div>
                <p className="text-xs text-zinc-500 max-w-md">
                  تظهر هنا كل الرسائل المرسلة من المستخدمين إلى @BOT_MAKER555 ويمكنك الرد على أي شخص بشكل فردي أو منحه رتبة موظف أو حظره مباشرة.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="p-3.5 sm:p-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2.5 bg-[#0E0E14]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">
                        {selectedThread.username ? `@${selectedThread.username}` : `User_${selectedThread.userId.slice(-6)}`}
                      </span>
                      {(selectedThread.isEmployee || isKnownEmployee(selectedThread.userId, selectedThread.username)) && (
                        <span className="text-[11px] font-semibold text-amber-400">موظف</span>
                      )}
                      {(selectedThread.isBlocked || isKnownBlocked(selectedThread.userId, selectedThread.username, selectedThread.conversationId)) && (
                        <span className="text-[11px] font-semibold text-rose-400">محظور</span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                      ID: {selectedThread.userId || "غير متوفر"} · Conv: {selectedThread.conversationId}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isKnownEmployee(selectedThread.userId, selectedThread.username) ? (
                      <button
                        type="button"
                        disabled={removingEmployeeKey === (selectedThread.userId || selectedThread.username)}
                        onClick={() =>
                          handleRemoveEmployee(
                            selectedThread.userId || selectedThread.username,
                            selectedThread.username || selectedThread.userId
                          )
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>إزالة من التوظيف</span>
                      </button>
                    ) : (
                      !isKnownBlocked(selectedThread.userId, selectedThread.username, selectedThread.conversationId) && (
                        <button
                          type="button"
                          disabled={grantingEmployees}
                          onClick={() =>
                            handleGrantEmployees([
                              {
                                userId: selectedThread.userId,
                                username: selectedThread.username,
                                conversationId: selectedThread.conversationId
                              }
                            ])
                          }
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>توظيف وإرسال تهنئة</span>
                        </button>
                      )
                    )}

                    {isKnownBlocked(selectedThread.userId, selectedThread.username, selectedThread.conversationId) ? (
                      <button
                        type="button"
                        disabled={Boolean(unblockingKey)}
                        onClick={() =>
                          handleUnblockUser(
                            selectedThread.userId || selectedThread.username || selectedThread.conversationId,
                            selectedThread.username || selectedThread.userId
                          )
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>إلغاء الحظر</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(blockingUserKey)}
                        onClick={() =>
                          handleBlockUser(
                            {
                              userId: selectedThread.userId,
                              username: selectedThread.username,
                              conversationId: selectedThread.conversationId
                            },
                            selectedThread.username || selectedThread.userId
                          )
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/40 text-rose-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>حظر</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0B0B10]">
                  {selectedThread.messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-zinc-500 text-center">
                      لا توجد رسائل محفوظة في هذه المحادثة بعد. اضغط على زر "مزامنة" لسحب آخر رسائل Highrise أو انتظر رسائل المستخدم الجديدة.
                    </div>
                  ) : (
                    selectedThread.messages.map(m => {
                      const isOutgoing = m.sender === "admin" || m.sender === "bot";
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isOutgoing ? "items-start" : "items-end"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed ${
                              m.sender === "admin"
                                ? "bg-indigo-600/25 border border-indigo-500/40 text-indigo-50"
                                : m.sender === "bot"
                                ? "bg-zinc-800/80 border border-zinc-700 text-zinc-200"
                                : "bg-[#171722] border border-zinc-800 text-white"
                            }`}
                          >
                            <div className="text-[10px] font-semibold text-zinc-400 mb-1">
                              {m.sender === "admin"
                                ? "رد فردي (الإدارة)"
                                : m.sender === "bot"
                                ? "@BOT_MAKER555"
                                : `@${selectedThread.username || "المستخدم"}`}
                            </div>
                            <div dir="auto">{stripHrColorTags(m.content)}</div>
                          </div>
                          <span className="text-[10px] text-zinc-600 mt-1 tabular-nums">
                            {m.createdAt ? new Date(m.createdAt).toLocaleString("ar-EG") : ""}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Individual Reply Composer */}
                <div className="p-3.5 border-t border-zinc-800 bg-[#121218] space-y-2">
                  {isKnownBlocked(selectedThread.userId, selectedThread.username, selectedThread.conversationId) ? (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                      هذا المستخدم محظور حالياً؛ لن يستقبل أي رسائل جديدة من @BOT_MAKER555 حتى يتم إلغاء حظره.
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <textarea
                        rows={2}
                        value={replyText}
                        onChange={e => setReplyText(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleSendIndividualReply();
                          }
                        }}
                        dir="auto"
                        placeholder={`اكتب ردك الفردي إلى @${selectedThread.username || selectedThread.userId}...`}
                        className="flex-1 rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-indigo-500 focus:outline-none p-2.5 text-xs sm:text-sm text-white resize-none"
                      />
                      <button
                        type="button"
                        onClick={handleSendIndividualReply}
                        disabled={sendingReply || !makerOnline || !replyText.trim()}
                        className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45"
                      >
                        {sendingReply ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>إرسال رد فردي</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB: EMPLOYEES & BLOCKED USERS SYSTEM */}
      {activeTab === "staff" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
          {/* Employee Appointment & Active Employees */}
          <div className="xl:col-span-7 space-y-5 min-w-0">
            <div className="rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-400" />
                    <span>تعيين موظفين جدد وإرسال رسالة التهنئة في الخاص</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    اختر مستخدماً واحداً أو عدة مستخدمين (أو اكتب اسم المستخدم/ID يدوياً) ليحصلوا على رتبة موظف (إنشاء بوتات بلا حدود ما عدا تكرار الغرفة) وتُرسل لهم رسالة التهنئة في الخاص فردياً.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-zinc-300">إضافة يدوية بالاسم أو المعرف (اختياري)</label>
                  <textarea
                    rows={3}
                    value={manualEmployeeInput}
                    onChange={e => setManualEmployeeInput(e.target.value)}
                    dir="auto"
                    placeholder="اكتب @username أو UserID (كل اسم في سطر أو مفصولاً بفاصلة)..."
                    className="w-full rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-amber-500 focus:outline-none p-2.5 text-xs text-white resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-300">اختيار من مستخدمي @BOT_MAKER555</label>
                    {selectedStaffKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedStaffKeys([])}
                        className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                      >
                        إلغاء التحديد ({selectedStaffKeys.length})
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute right-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={staffSearch}
                      onChange={e => setStaffSearch(e.target.value)}
                      placeholder="بحث عن مستخدم..."
                      className="w-full pr-8 pl-2.5 py-1.5 rounded-lg bg-[#0B0B10] border border-zinc-800 text-xs text-white"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-800 bg-[#0B0B10] divide-y divide-zinc-800/70">
                    {filteredKnownUsersForStaff.length === 0 ? (
                      <div className="p-3 text-[11px] text-zinc-500 text-center">لا يوجد مستخدمون مسجلون مطابقون.</div>
                    ) : (
                      filteredKnownUsersForStaff.map(u => {
                        const checked = selectedStaffKeys.includes(u.key);
                        return (
                          <label
                            key={u.key}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-zinc-900/60 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={u.isBlocked}
                                onChange={() =>
                                  setSelectedStaffKeys(prev =>
                                    prev.includes(u.key) ? prev.filter(k => k !== u.key) : [...prev, u.key]
                                  )
                                }
                                className="accent-amber-500"
                              />
                              <span className="text-zinc-100 truncate">
                                {u.username ? `@${u.username}` : `User_${u.userId.slice(-6)}`}
                              </span>
                            </div>
                            <span className="text-[10px] shrink-0">
                              {u.isBlocked ? (
                                <span className="text-rose-400">محظور</span>
                              ) : u.isEmployee ? (
                                <span className="text-amber-400">موظف حالي</span>
                              ) : (
                                <span className="text-zinc-500 tabular-nums">{u.botCount} بوت</span>
                              )}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-100/90 whitespace-pre-wrap leading-relaxed">
                <div className="text-[11px] font-bold text-amber-300 mb-1">الرسالة التي تُرسل تلقائياً لكل موظف مختار في الخاص:</div>
                {stripHrColorTags(
                  employeeGrantTemplate ||
                    "مبروك عليك، تم منحك رتبة موظف! 👑\nيمكنك الآن إنشاء بوتات دون أي قيود من حيث العدد..."
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleGrantEmployees()}
                  disabled={grantingEmployees || (selectedStaffKeys.length === 0 && !manualEmployeeInput.trim())}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  {grantingEmployees ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                  <span>
                    منح رتبة موظف وإرسال التهنئة
                    {selectedStaffKeys.length > 0 ? ` (${selectedStaffKeys.length})` : ""}
                  </span>
                </button>
              </div>
            </div>

            {/* Active Employees List */}
            <div className="rounded-xl border border-zinc-800 bg-[#121218] overflow-hidden">
              <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">قائمة الموظفين الحاليين ({employees.length})</h4>
                  <p className="text-[11px] text-zinc-400 mt-0.5">يحق للموظف إنشاء بوتات بلا قيود عددية والتحكم بجميع بوتاته من الخاص.</p>
                </div>
              </div>

              {employees.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">لا يوجد موظفون مضافون حالياً.</div>
              ) : (
                <div className="divide-y divide-zinc-800">
                  {employees.map(emp => (
                    <div key={emp.key} className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-amber-300 truncate">
                          @{emp.username || emp.userId || emp.key}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono tabular-nums mt-0.5">
                          {emp.userId ? `ID: ${emp.userId}` : emp.key} · {emp.dmNotified ? "تم إرسال التهنئة ✓" : "لم يُرسل إشعار الخاص بعد"}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={removingEmployeeKey === emp.key}
                          onClick={() => handleRemoveEmployee(emp.key, emp.username || emp.key)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-200 text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          <span>إزالة من التوظيف</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(blockingUserKey)}
                          onClick={() =>
                            handleBlockUser(
                              { userId: emp.userId, username: emp.username, conversationId: emp.conversationId },
                              emp.username || emp.key
                            )
                          }
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/40 text-rose-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>حظر</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Blocked Users Panel */}
          <div className="xl:col-span-5 space-y-5 min-w-0">
            <div className="rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-5 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                  <span>حظر مستخدم من @BOT_MAKER555</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  المستخدم المحظور يُمنع البوت من استقبال أي أوامر أو رسائل منه أو إرسال أي إشعار مستقبلي له، ويرد عليه فقط برسالة الحظر.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={manualBlockInput}
                  onChange={e => setManualBlockInput(e.target.value)}
                  dir="auto"
                  placeholder="أدخل @username أو UserID للحظر..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-rose-500 focus:outline-none text-xs text-white"
                />
                <button
                  type="button"
                  disabled={!manualBlockInput.trim() || Boolean(blockingUserKey)}
                  onClick={() => {
                    const raw = manualBlockInput.replace(/^@/, "").trim();
                    if (!raw) return;
                    const payload = /^[a-f0-9]{24}$/i.test(raw) ? { userId: raw } : { username: raw };
                    handleBlockUser(payload, raw);
                  }}
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>حظر</span>
                </button>
              </div>

              <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed">
                <div className="text-[11px] font-bold text-rose-300 mb-1">الرد الوحيد للمحظور عند مراسلة البوت:</div>
                {stripHrColorTags(
                  blockedReplyTemplate || "خدمتك تمت حظرتها، لأي استفسار تواصل مع المطورين!!"
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#121218] overflow-hidden">
              <div className="p-4 border-b border-zinc-800">
                <h4 className="text-sm font-bold text-white">قائمة المحظورين ({blockedUsers.length})</h4>
              </div>

              {blockedUsers.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">لا يوجد مستخدمون محظورون حالياً.</div>
              ) : (
                <div className="divide-y divide-zinc-800">
                  {blockedUsers.map(blk => (
                    <div key={blk.key} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-rose-300 truncate">
                          {blk.username ? `@${blk.username}` : blk.userId || blk.key}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                          {blk.userId ? `ID: ${blk.userId}` : blk.key}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={unblockingKey === blk.key}
                        onClick={() => handleUnblockUser(blk.key, blk.username || blk.userId || blk.key)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-emerald-300 text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>إلغاء الحظر</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: MASS DM BROADCAST TO ALL USERS WHO CHATTED WITH BOT_MAKER555 */}
      {activeTab === "broadcast" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
          <div className="lg:col-span-8 rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-6 space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  إرسال رسالة جماعية لكل مستخدمي @BOT_MAKER555 في الخاص
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  يجمع البوت جميع المحادثات الخاصة (المقبولة وغير المنضمة عبر كل الصفحات بالإضافة للسجل المحفوظ) لضمان وصول رسالتك إلى كل من تحدث مع البوت سابقاً.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSyncConversations}
                disabled={syncingConversations || !makerOnline}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingConversations ? "animate-spin" : ""}`} />
                <span>تحديث القائمة ({knownDmCount})</span>
              </button>
            </div>

            {!makerOnline && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                بوت @BOT_MAKER555 غير متصل حالياً. شغّل البوت من الأعلى قبل إرسال الرسالة الجماعية.
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-zinc-300">نص الرسالة المراد إرسالها للجميع</label>
                <button
                  type="button"
                  onClick={() => insertBroadcastSnippet("{username}")}
                  className="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-mono text-sky-300 transition-colors cursor-pointer"
                >
                  إدراج {"{username}"}
                </button>
              </div>

              <textarea
                ref={broadcastTextareaRef}
                rows={7}
                value={broadcastMessage}
                onChange={e => setBroadcastMessage(e.target.value)}
                dir="auto"
                placeholder="اكتب رسالتك هنا (يمكنك كتابة أكواد الألوان مثل <#FFD700> يدوياً إذا أردت)..."
                className="w-full rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-indigo-500 focus:outline-none p-3.5 text-sm text-zinc-100 leading-relaxed resize-y"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs text-zinc-400">
                سيتم الإرسال تدريجياً بتأخير آمن حتى تصل الرسالة للجميع دون حظر من Highrise.
              </div>

              <button
                type="button"
                onClick={handleSendBroadcastDm}
                disabled={sendingBroadcast || broadcastJob.running || !makerOnline || !broadcastMessage.trim()}
                className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
              >
                {broadcastJob.running || sendingBroadcast ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>
                  {broadcastJob.running ? "جاري الإرسال للجميع..." : "إرسال للجميع في الخاص"}
                </span>
              </button>
            </div>
          </div>

          {/* Broadcast Status Card */}
          <div className="lg:col-span-4 rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0 h-fit">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-white">حالة الإرسال الجماعي</h4>
                <span
                  className={`text-xs font-semibold ${
                    broadcastJob.phase === "done"
                      ? "text-emerald-400"
                      : broadcastJob.phase === "error"
                      ? "text-rose-400"
                      : broadcastJob.running
                      ? "text-amber-300"
                      : "text-zinc-400"
                  }`}
                >
                  {broadcastJob.phase === "collecting"
                    ? "جاري جمع المحادثات..."
                    : broadcastJob.phase === "sending"
                    ? "جاري الإرسال..."
                    : broadcastJob.phase === "done"
                    ? "اكتمل الإرسال"
                    : broadcastJob.phase === "error"
                    ? "حدث خطأ"
                    : "جاهز للإرسال"}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-[#0B0B10] overflow-hidden border border-zinc-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    broadcastJob.phase === "error" ? "bg-rose-500" : "bg-indigo-500"
                  }`}
                  style={{ width: `${broadcastProgressPct}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-lg bg-[#0B0B10] border border-zinc-800/80 p-2.5">
                  <div className="text-[11px] text-zinc-500">تم الإرسال</div>
                  <div className="text-base font-bold text-emerald-400 tabular-nums mt-0.5">{broadcastJob.sent}</div>
                </div>
                <div className="rounded-lg bg-[#0B0B10] border border-zinc-800/80 p-2.5">
                  <div className="text-[11px] text-zinc-500">فشل</div>
                  <div className="text-base font-bold text-rose-400 tabular-nums mt-0.5">{broadcastJob.failed}</div>
                </div>
                <div className="rounded-lg bg-[#0B0B10] border border-zinc-800/80 p-2.5">
                  <div className="text-[11px] text-zinc-500">الإجمالي</div>
                  <div className="text-base font-bold text-white tabular-nums mt-0.5">{broadcastJob.total}</div>
                </div>
              </div>

              {broadcastJob.error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                  {broadcastJob.error}
                </div>
              )}

              {broadcastJob.finishedAt && !broadcastJob.running && (
                <div className="text-[11px] text-zinc-500 tabular-nums">
                  آخر إرسال مكتمل: {new Date(broadcastJob.finishedAt).toLocaleString("ar-EG")}
                </div>
              )}
            </div>

            <div className="border-t border-zinc-800 pt-3 text-xs text-zinc-400 leading-relaxed">
              يتم حفظ كل محادثة خاصة جديدة تلقائياً مع دمج السجل التاريخي من Highrise حتى لو لم ينضم المستخدم لقائمة الدردشة الرئيسية.
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EDIT ACTION REPLIES (NO COLOR PALETTE, NO FIRST WELCOME MESSAGE) */}
      {activeTab === "replies" && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 min-w-0">
          {REPLY_FIELDS.map(field => {
            const value = String(config[field.key] || "");
            const defaultVal = defaults ? String(defaults[field.key] || "") : "";
            const isModifiedFromDefault = defaults ? value !== defaultVal : false;

            return (
              <div
                key={field.key}
                className={`rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-5 flex flex-col gap-3.5 min-w-0 ${
                  field.key === "welcomeMessage" ? "xl:col-span-2" : ""
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-white">{field.title}</h3>
                      {isModifiedFromDefault && (
                        <span className="text-[11px] text-amber-400 font-medium">· معدّل</span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">{field.triggerHint}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {field.isToggleable && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            processingMessageEnabled: !config.processingMessageEnabled
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          config.processingMessageEnabled
                            ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-300"
                            : "bg-zinc-900 border-zinc-700 text-zinc-400"
                        }`}
                      >
                        {config.processingMessageEnabled ? "مفعّلة" : "معطلة"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleResetField(field.key)}
                      disabled={saving || !isModifiedFromDefault}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                        confirmResetTarget === field.key
                          ? "bg-rose-600/25 hover:bg-rose-600/35 border-rose-500/60 text-rose-200"
                          : "bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-300"
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{confirmResetTarget === field.key ? "تأكيد؟" : "افتراضي"}</span>
                    </button>
                  </div>
                </div>

                {field.supportsVars.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-800/80 pt-2.5">
                    <span className="text-[11px] text-zinc-500 ml-1">متغيرات جاهزة:</span>
                    {field.supportsVars.map(v => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => insertSnippetAtCursor(field.key, v)}
                        className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-mono text-sky-300 transition-colors cursor-pointer"
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  ref={el => {
                    textareaRefs.current[field.key] = el;
                  }}
                  rows={field.rows}
                  value={value}
                  onChange={e => setConfig({ ...config, [field.key]: e.target.value })}
                  dir="auto"
                  className="w-full rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-indigo-500 focus:outline-none p-3 text-xs sm:text-sm text-zinc-100 leading-relaxed resize-y"
                />
              </div>
            );
          })}

          {configHistory.length > 0 && (
            <div className="xl:col-span-2 rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-white">سجل النسخ السابقة المحفوظة تلقائياً ({configHistory.length})</h3>
                <p className="text-xs text-zinc-400 mt-0.5">يُحفظ كل تعديل سابق تلقائياً هنا لضمان عدم ضياع أي رد أضفته يدوياً.</p>
              </div>
              <div className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-[#0B0B10]">
                {configHistory.slice(0, 8).map(item => (
                  <div key={item.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-zinc-200 font-medium tabular-nums">
                        {new Date(item.savedAt).toLocaleString("ar-EG")}
                        {item.changedKeys.length > 0 && (
                          <span className="text-zinc-400 mr-2">({item.changedKeys.join(", ")})</span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate max-w-xl">
                        {stripHrColorTags(item.config.welcomeMessage || "").slice(0, 110)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={restoringHistoryId === item.id}
                      onClick={() => handleRestoreHistoryVersion(item.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-300 text-xs font-medium cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <RotateCcw className={`w-3 h-3 ${restoringHistoryId === item.id ? "animate-spin" : ""}`} />
                      <span>استعادة هذه النسخة</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: READING FORMATS & LIVE TESTER */}
      {activeTab === "formats" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
          <div className="lg:col-span-5 space-y-5 min-w-0">
            <div className="rounded-xl border border-zinc-800 bg-[#121218] divide-y divide-zinc-800">
              <div className="p-4 sm:p-5">
                <h3 className="text-sm font-bold text-white">خيارات قراءة وإنشاء البوتات</h3>
                <p className="text-xs text-zinc-400 mt-1">تُطبّق التعديلات فوراً على @BOT_MAKER555 عند الضغط على حفظ.</p>
              </div>

              {[
                {
                  key: "allowDirectUnlabeledFormat" as const,
                  title: "القراءة المباشرة بدون كلمات (token / id)",
                  desc: "قبول إرسال رابط أو ID الغرفة مع التوكن مباشرة في سطرين أو سطر واحد بأي ترتيب."
                },
                {
                  key: "allowFusedTokenUrlFormat" as const,
                  title: "قراءة التوكن المدموج مع رابط الغرفة أو العكس",
                  desc: "قبول التوكن ورابط الغرفة ملتصقين بدون مسافة (توكن+رابط أو رابط+توكن) أو بمسافات أو رجوع للسطر."
                },
                {
                  key: "allowLabeledFlexibleFormat" as const,
                  title: "القراءة المرنة بالكلمات والفواصل",
                  desc: "قبول token / Id / Url / توكن / رابط مع أو بدون نقطتين أو علامة = أو -."
                },
                {
                  key: "enforceOneBotPerUser" as const,
                  title: "تقييد كل مستخدم ببوت واحد فقط",
                  desc: "منع المستخدم العادي من إنشاء بوت ثانٍ وإرسال رسالة منع التكرار (الأدمن الروحي مستثنى ويمكنه إنشاء أكثر من بوت)."
                },
                {
                  key: "autoStartCreatedBot" as const,
                  title: "تشغيل البوت تلقائياً فور إنشائه",
                  desc: "الاتصال الفوري بالغرفة بعد التحقق من صحة التوكن وحفظ البوت في الموقع."
                },
                {
                  key: "commandsDmEnabled" as const,
                  title: "تفعيل أمر (اوامر) في الخاص",
                  desc: "إرسال قائمة أوامر البوت في الخاص عند إرسال كلمة اوامر لـ BOT_MAKER555."
                }
              ].map(item => {
                const enabled = Boolean(config[item.key]);
                return (
                  <div key={item.key} className="p-4 flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-zinc-100">{item.title}</div>
                      <div className="text-[11px] text-zinc-400 leading-relaxed">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfig({ ...config, [item.key]: !enabled })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        enabled
                          ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-300"
                          : "bg-zinc-900 border-zinc-700 text-zinc-400"
                      }`}
                    >
                      {enabled ? "مفعّل" : "معطل"}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-5 space-y-3 min-w-0">
              <div>
                <h3 className="text-sm font-bold text-white">أمثلة الصيغ المدعومة في الخاص</h3>
                <p className="text-xs text-zinc-400 mt-1">كل الصيغ التالية يقرأها البوت تلقائياً ويعرف منها التوكن والغرفة:</p>
              </div>

              <div className="space-y-3 text-xs font-mono min-w-0" dir="ltr">
                <div className="rounded-lg bg-[#0B0B10] border border-zinc-800 p-3 space-y-1 overflow-hidden">
                  <div className="text-[11px] text-amber-300 font-sans" dir="rtl">1. قراءة مباشرة (رابط الغرفة أولاً ثم التوكن):</div>
                  <div className="text-sky-300 break-all">https://high.rs/room?id=6894bd39e3e4a405517cb530</div>
                  <div className="text-emerald-300 break-all">8f3c...bot_token...</div>
                </div>

                <div className="rounded-lg bg-[#0B0B10] border border-zinc-800 p-3 space-y-1 overflow-hidden">
                  <div className="text-[11px] text-amber-300 font-sans" dir="rtl">2. قراءة مباشرة (التوكن أولاً ثم رابط الغرفة أو ID):</div>
                  <div className="text-emerald-300 break-all">8f3c...bot_token...</div>
                  <div className="text-sky-300 break-all">https://high.rs/room?id=6894bd39e3e4a405517cb530</div>
                </div>

                <div className="rounded-lg bg-[#0B0B10] border border-zinc-800 p-3 space-y-1 overflow-hidden">
                  <div className="text-[11px] text-amber-300 font-sans" dir="rtl">3. قراءة مرنة بدون نقطتين:</div>
                  <div className="text-zinc-200 break-all">TOKEN 8f3c...bot_token...</div>
                  <div className="text-zinc-200 break-all">Url https://high.rs/room?id=6894bd39e3e4a405517cb530</div>
                </div>

                <div className="rounded-lg bg-[#0B0B10] border border-zinc-800 p-3 space-y-1 overflow-hidden">
                  <div className="text-[11px] text-amber-300 font-sans" dir="rtl">4. توكن مدموج مع رابط الغرفة بدون مسافات (أو العكس):</div>
                  <div className="text-emerald-300 break-all">6db02e...cc5<span className="text-sky-300">https://high.rs/world?id=6894bd39e3e4a405517cb530&amp;ownedRoomId=6add84cebc16a508fb221416&amp;invite_id=6b0cafa86bb3df7e348f82ea</span></div>
                  <div className="text-sky-300 break-all">https://high.rs/world?id=6894bd39e3e4a405517cb530&amp;ownedRoomId=6add84cebc16a508fb221416&amp;invite_id=6b0cafa86bb3df7e348f82ea<span className="text-emerald-300">6db02e...cc5</span></div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#121218] p-4 sm:p-5 space-y-4 h-fit min-w-0">
            <div>
              <h3 className="text-sm font-bold text-white">مختبر فحص قراءة الصيغ المباشر</h3>
              <p className="text-xs text-zinc-400 mt-1">
                جرّب كتابة أي صيغة رسالة خاصة هنا للتحقق فوراً من قدرة @BOT_MAKER555 على استخراج التوكن والغرفة منها.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                {
                  label: "رابط غرفة ثم توكن",
                  val: "https://high.rs/room?id=6894bd39e3e4a405517cb530\na1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2"
                },
                {
                  label: "توكن ثم رابط غرفة",
                  val: "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2\nhttps://high.rs/room?id=6894bd39e3e4a405517cb530"
                },
                {
                  label: "توكن مدموج+رابط",
                  val: "6db02ebec1fede4b029119f80a2bdbdc5cb3881a1f029573fe90c5d9355f6cc5https://high.rs/world?id=6894bd39e3e4a405517cb530&ownedRoomId=6add84cebc16a508fb221416&invite_id=6b0cafa86bb3df7e348f82ea"
                },
                {
                  label: "رابط مدموج+توكن",
                  val: "https://high.rs/world?id=6894bd39e3e4a405517cb530&ownedRoomId=6add84cebc16a508fb221416&invite_id=6b0cafa86bb3df7e348f82ea6db02ebec1fede4b029119f80a2bdbdc5cb3881a1f029573fe90c5d9355f6cc5"
                },
                {
                  label: "ايدي 24 حرف ثم توكن",
                  val: "6894bd39e3e4a405517cb530\na1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2"
                },
                {
                  label: "TOKEN و Url",
                  val: "TOKEN a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2\nUrl https://high.rs/room?id=6894bd39e3e4a405517cb530"
                },
                {
                  label: "رسالة عادية",
                  val: "مرحبا كيف حالك؟"
                }
              ].map(preset => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setTesterInput(preset.val)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <textarea
              rows={5}
              value={testerInput}
              onChange={e => setTesterInput(e.target.value)}
              dir="auto"
              placeholder="ألصق هنا رسالة التجربة..."
              className="w-full rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-indigo-500 focus:outline-none p-3.5 text-xs sm:text-sm font-mono text-zinc-100"
            />

            <div className="rounded-lg bg-[#0B0B10] border border-zinc-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
                <span className="text-xs font-semibold text-zinc-300">نتيجة التحليل الفوري:</span>
                {liveParseResult ? (
                  <span className="text-xs font-semibold text-emerald-400">
                    تم التعرف ({liveParseResult.matchedBy === "fused_token_url" ? "توكن ورابط مدموجين أو معكوسين" : liveParseResult.matchedBy === "direct_unlabeled" ? "قراءة مباشرة بدون token/id" : "صيغة مرنة بالكلمات"})
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-amber-400">
                    لم يُكتشف طلب إنشاء — سيرد برسالة الترحيب والتعليمات
                  </span>
                )}
              </div>

              {liveParseResult && (
                <div className="grid grid-cols-1 gap-2.5 text-xs">
                  <div className="flex flex-col gap-1">
                    <span className="text-zinc-500">التوكن المستخرج (Token):</span>
                    <code className="p-2 rounded bg-zinc-900/90 border border-zinc-800 text-emerald-300 break-all" dir="ltr">
                      {liveParseResult.token || "(فارغ)"}
                    </code>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-zinc-500">معرف أو رابط الغرفة المستخرج (Room ID / URL):</span>
                    <code className="p-2 rounded bg-zinc-900/90 border border-zinc-800 text-sky-300 break-all" dir="ltr">
                      {liveParseResult.roomInput || "(فارغ)"}
                    </code>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CREATED BOTS & USER LOCKS */}
      {activeTab === "creators" && (
        <div className="rounded-xl border border-zinc-800 bg-[#121218] overflow-hidden min-w-0">
          <div className="p-4 sm:p-5 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">سجل البوتات المنشأة عبر @BOT_MAKER555</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                عرض كل مستخدم قام بإنشاء بوت عبر الخاص، مع خيار السماح له بإنشاء بوت آخر عبر فك القفل.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={creatorSearch}
                  onChange={e => setCreatorSearch(e.target.value)}
                  placeholder="بحث بالمستخدم أو الغرفة..."
                  className="pr-8 pl-3 py-2 rounded-lg bg-[#0B0B10] border border-zinc-800 focus:border-indigo-500 focus:outline-none text-xs text-white placeholder-zinc-500 w-full sm:w-60"
                />
              </div>
              <button
                type="button"
                onClick={onNavigateManage}
                className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 whitespace-nowrap cursor-pointer text-center"
              >
                لوحة البوتات
              </button>
            </div>
          </div>

          {filteredCreators.length === 0 ? (
            <div className="p-8 sm:p-10 text-center space-y-2">
              <div className="text-sm font-semibold text-zinc-300">
                {createdBots.length === 0 ? "لا توجد بوتات منشأة عبر صانع البوتات بعد" : "لا توجد نتائج مطابقة للبحث"}
              </div>
              <p className="text-xs text-zinc-500">
                عند قيام أي مستخدم بمراسلة @BOT_MAKER555 في الخاص وإنشاء بوت، سيظهر سجله هنا تلقائياً.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile stacked cards (no horizontal table scroll) */}
              <div className="md:hidden divide-y divide-zinc-800">
                {filteredCreators.map(row => {
                  const isLive = row.status === "Running" && Boolean(row.heartbeat?.connected || row.heartbeat?.isBotReady);
                  return (
                    <div key={row.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-white text-sm truncate">@{row.createdByUsername || row.name}</div>
                          <div className="text-[11px] text-zinc-500 font-mono tabular-nums flex items-center gap-1.5 mt-0.5 break-all">
                            <span>{row.createdByUserId}</span>
                            <button
                              type="button"
                              onClick={() => copyText(row.createdByUserId, row.id)}
                              className="text-zinc-500 hover:text-zinc-300 cursor-pointer shrink-0"
                            >
                              {copiedId === row.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-medium shrink-0 ${
                            isLive
                              ? "text-emerald-400"
                              : row.status === "Running"
                              ? "text-amber-400"
                              : row.status === "Error"
                              ? "text-rose-400"
                              : "text-zinc-400"
                          }`}
                        >
                          {isLive ? "متصل" : row.status === "Running" ? "يتصل..." : row.status === "Error" ? "خطأ" : "متوقف"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-[11px] text-zinc-500">البوت</div>
                          <div className="text-zinc-200 font-medium truncate">{row.realName ? `@${row.realName}` : row.name}</div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] text-zinc-500">الغرفة</div>
                          <div className="text-zinc-200 truncate">{row.roomName || "غرفة Highrise"}</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-zinc-500 tabular-nums">
                          {row.createdAt ? new Date(row.createdAt).toLocaleDateString("ar-EG") : "-"}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenLogs(row.id)}
                            className="px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs whitespace-nowrap cursor-pointer"
                          >
                            السجلات
                          </button>
                          <button
                            type="button"
                            disabled={unlockingUserId === row.createdByUserId}
                            onClick={() => handleUnlockCreator(row.createdByUserId, row.createdByUsername || row.name)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-300 text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>فك القفل</span>
                          </button>
                          {isKnownEmployee(row.createdByUserId, row.createdByUsername || row.name) ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveEmployee(row.createdByUserId, row.createdByUsername || row.name)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 text-xs whitespace-nowrap cursor-pointer"
                            >
                              <UserMinus className="w-3 h-3" />
                              <span>إزالة توظيف</span>
                            </button>
                          ) : (
                            !isKnownBlocked(row.createdByUserId, row.createdByUsername || row.name) && (
                              <button
                                type="button"
                                disabled={grantingEmployees}
                                onClick={() =>
                                  handleGrantEmployees([
                                    { userId: row.createdByUserId, username: row.createdByUsername || row.name }
                                  ])
                                }
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs whitespace-nowrap cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>توظيف</span>
                              </button>
                            )
                          )}
                          {isKnownBlocked(row.createdByUserId, row.createdByUsername || row.name) ? (
                            <button
                              type="button"
                              onClick={() => handleUnblockUser(row.createdByUserId, row.createdByUsername || row.name)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs whitespace-nowrap cursor-pointer"
                            >
                              <Unlock className="w-3 h-3" />
                              <span>فك الحظر</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleBlockUser(
                                  { userId: row.createdByUserId, username: row.createdByUsername || row.name },
                                  row.createdByUsername || row.name
                                )
                              }
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/40 text-rose-300 text-xs whitespace-nowrap cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                              <span>حظر</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0E0E14] text-zinc-400 border-b border-zinc-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">المنشئ (اسم المستخدم)</th>
                      <th className="py-3 px-4 font-semibold">البوت</th>
                      <th className="py-3 px-4 font-semibold">الغرفة</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                      <th className="py-3 px-4 font-semibold">تاريخ الإنشاء</th>
                      <th className="py-3 px-4 font-semibold">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {filteredCreators.map(row => {
                      const isLive = row.status === "Running" && Boolean(row.heartbeat?.connected || row.heartbeat?.isBotReady);
                      const isEmp = isKnownEmployee(row.createdByUserId, row.createdByUsername || row.name);
                      const isBlk = isKnownBlocked(row.createdByUserId, row.createdByUsername || row.name);
                      return (
                        <tr key={row.id} className="hover:bg-zinc-900/40 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 font-semibold text-white">
                              <span>@{row.createdByUsername || row.name}</span>
                              {isEmp && <span className="text-[10px] text-amber-400">· موظف</span>}
                              {isBlk && <span className="text-[10px] text-rose-400">· محظور</span>}
                            </div>
                            <div className="text-[11px] text-zinc-500 font-mono tabular-nums flex items-center gap-1 mt-0.5">
                              <span>{row.createdByUserId}</span>
                              <button
                                type="button"
                                onClick={() => copyText(row.createdByUserId, row.id)}
                                className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
                                title="نسخ المعرف"
                              >
                                {copiedId === row.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-zinc-200 font-medium">{row.realName ? `@${row.realName}` : row.name}</div>
                            <div className="text-[11px] text-zinc-500 font-mono">{row.id}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-zinc-200">{row.roomName || "غرفة Highrise"}</div>
                            <div className="text-[11px] text-zinc-500 font-mono tabular-nums">{row.roomId}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-medium ${
                                isLive
                                  ? "text-emerald-400"
                                  : row.status === "Running"
                                  ? "text-amber-400"
                                  : row.status === "Error"
                                  ? "text-rose-400"
                                  : "text-zinc-400"
                              }`}
                            >
                              {isLive ? "متصل" : row.status === "Running" ? "يتصل..." : row.status === "Error" ? "خطأ" : "متوقف"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-zinc-400 tabular-nums">
                            {row.createdAt ? new Date(row.createdAt).toLocaleDateString("ar-EG") : "-"}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenLogs(row.id)}
                                className="px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 whitespace-nowrap cursor-pointer"
                              >
                                السجلات
                              </button>
                              <button
                                type="button"
                                disabled={unlockingUserId === row.createdByUserId}
                                onClick={() => handleUnlockCreator(row.createdByUserId, row.createdByUsername || row.name)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-300 whitespace-nowrap cursor-pointer disabled:opacity-50"
                                title="السماح لهذا المستخدم بإنشاء بوت آخر عبر الخاص دون حذف بوته الحالي"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>فك القفل</span>
                              </button>
                              {isEmp ? (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveEmployee(row.createdByUserId, row.createdByUsername || row.name)}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 whitespace-nowrap cursor-pointer"
                                >
                                  <UserMinus className="w-3 h-3" />
                                  <span>إزالة توظيف</span>
                                </button>
                              ) : (
                                !isBlk && (
                                  <button
                                    type="button"
                                    disabled={grantingEmployees}
                                    onClick={() =>
                                      handleGrantEmployees([
                                        { userId: row.createdByUserId, username: row.createdByUsername || row.name }
                                      ])
                                    }
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 whitespace-nowrap cursor-pointer"
                                  >
                                    <UserPlus className="w-3 h-3" />
                                    <span>توظيف</span>
                                  </button>
                                )
                              )}
                              {isBlk ? (
                                <button
                                  type="button"
                                  onClick={() => handleUnblockUser(row.createdByUserId, row.createdByUsername || row.name)}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 whitespace-nowrap cursor-pointer"
                                >
                                  <Unlock className="w-3 h-3" />
                                  <span>إلغاء الحظر</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleBlockUser(
                                      { userId: row.createdByUserId, username: row.createdByUsername || row.name },
                                      row.createdByUsername || row.name
                                    )
                                  }
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/40 text-rose-300 whitespace-nowrap cursor-pointer"
                                >
                                  <Ban className="w-3 h-3" />
                                  <span>حظر</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
