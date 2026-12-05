import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bot as BotIcon,
  CheckCircle2,
  Code2,
  Cpu,
  History,
  Lock,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  UserPlus,
  Wrench,
  X
} from "lucide-react";

interface TjribBotSummary {
  id: string;
  name: string;
  realName: string;
  botUserId?: string;
  roomId: string;
  roomName?: string;
  status: "Stopped" | "Running" | "Error";
  errorDetails?: string;
  isCustomCode?: boolean;
  heartbeat?: {
    lastBeat: number;
    connected: boolean;
    isBotReady?: boolean;
    ageSeconds?: number;
  } | null;
}

interface AllBotItem {
  id: string;
  name: string;
  realName: string;
  bot_name: string;
  roomId: string;
  roomName?: string;
  status: "Stopped" | "Running" | "Error";
  isCustomCode: boolean;
  ownerUsername?: string;
  updatedAt?: string;
}

interface BotTjribConfig {
  extraSoulAdmins: string[];
  respondInRoomChat: boolean;
  respondInWhisper: boolean;
  respondInDm: boolean;
  autoRestartModifiedBot: boolean;
  customTrainingNotes: string;
  updatedAt?: string;
}

interface RevisionItem {
  id: string;
  createdAt: string;
  botId: string;
  botName: string;
  requestedBy: string;
  channel: "web" | "dm" | "whisper" | "chat";
  prompt: string;
  summary: string;
  codeChanged: boolean;
  dataChanged: boolean;
  previousIsCustomCode: boolean;
  newCodeLines?: number;
  toolsUsed: string[];
  reverted: boolean;
  revertedAt?: string;
}

interface ActivityLogItem {
  id: string;
  createdAt: string;
  channel: "web" | "dm" | "whisper" | "chat";
  username: string;
  userId?: string;
  authorized: boolean;
  status: "executed" | "preview" | "blocked" | "error";
  targetBotId?: string;
  targetBotName?: string;
  prompt: string;
  replyPreview: string;
  revisionId?: string;
}

interface ArchitectureIndexSummary {
  totalLines: number;
  totalBytes: number;
  functionsCount: number;
  eventsCount: number;
  commandsCount: number;
  customCodedBotsCount: number;
  sections: Array<{ title: string; kind: "function" | "event" | "command" | "config"; line: number }>;
  commandSymbols: Array<{ name: string; line: number; preview: string }>;
}

interface OverviewPayload {
  bot: TjribBotSummary | null;
  bots: AllBotItem[];
  config: BotTjribConfig;
  immutableSoulAdmins: string[];
  allowedSoulAdmins: string[];
  revisions: RevisionItem[];
  logs: ActivityLogItem[];
  architectureIndex: ArchitectureIndexSummary;
}

interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: string;
  targetBotId?: string;
  targetBotName?: string;
  codeChanged?: boolean;
  dataChanged?: boolean;
  applied?: boolean;
  restarted?: boolean;
  revisionId?: string;
  toolsUsed?: string[];
  error?: string;
  retryPrompt?: string;
  isPreview?: boolean;
}

interface CodePreviewState {
  found: boolean;
  isCustomCode: boolean;
  totalLines: number;
  previewTail: string;
}

interface BotTjribSectionProps {
  onShowToast: (message: string, type?: "success" | "error") => void;
  onStartBot: (botId: string) => void;
  onStopBot: (botId: string) => void;
  onOpenLogs: (botId: string) => void;
  onNavigateManage: () => void;
  onRefreshBots?: () => void;
}

const PROMPT_TEMPLATES = [
  {
    label: "إضافة أمر جديد",
    prompt: "أضف للبوت @[اسم البوت] أمر \"قوانين\" في الشات العام يرد بـ: <#00FFFF>يرجى احترام الجميع ومنع السب أو الإزعاج."
  },
  {
    label: "تعديل ميزة أو رد",
    prompt: "عدل في البوت @[اسم البوت] رسالة الترحيب التلقائي لتكون باللون الذهبي وتتضمن اسم العضو."
  },
  {
    label: "حذف أمر أو ميزة",
    prompt: "احذف ميزة أو أمر [اكتب اسم الأمر] من البوت @[اسم البوت] نهائياً."
  },
  {
    label: "تعديل إعدادات الذاكرة",
    prompt: "غيّر حد الرقصات في البوت @[اسم البوت] إلى 5 وفعّل الوضع الصامت."
  }
];

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("ar-EG", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return iso;
  }
}

export const BotTjribSection: React.FC<BotTjribSectionProps> = ({
  onShowToast,
  onStartBot,
  onStopBot,
  onOpenLogs,
  onNavigateManage,
  onRefreshBots
}) => {
  const [activeTab, setActiveTab] = useState<"architect" | "training" | "revisions" | "access_logs">("architect");
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");

  // Architect workspace states
  const [selectedBotId, setSelectedBotId] = useState<string>("");
  const [execMode, setExecMode] = useState<"apply" | "preview">("apply");
  const [promptInput, setPromptInput] = useState<string>("");
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Training / symbol browser states
  const [symbolQuery, setSymbolQuery] = useState<string>("");
  const [trainingNotesDraft, setTrainingNotesDraft] = useState<string>("");
  const [previewBotId, setPreviewBotId] = useState<string>("");
  const [codePreview, setCodePreview] = useState<CodePreviewState | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);

  // Config & Access states
  const [newSoulAdminInput, setNewSoulAdminInput] = useState<string>("");
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [restoringRevisionId, setRestoringRevisionId] = useState<string | null>(null);
  const [resettingBotId, setResettingBotId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<"all" | "executed" | "blocked">("all");

  const fetchOverview = async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/bot-tjrib/overview");
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const data: OverviewPayload = await res.json();
      setOverview(data);
      setTrainingNotesDraft(data.config?.customTrainingNotes || "");
      if (!previewBotId && data.bot?.id) {
        setPreviewBotId(data.bot.id);
      }
    } catch (err: any) {
      const msg = err?.message || "تعذر تحميل بيانات @Bot_tjrib55";
      setLoadError(msg);
      if (!silent) onShowToast(msg, "error");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview(false);
    const timer = setInterval(() => {
      fetchOverview(true);
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatHistory, isExecuting]);

  const loadCodePreview = async (botId: string) => {
    if (!botId) {
      setCodePreview(null);
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await fetch(`/api/bot-tjrib/bots/${encodeURIComponent(botId)}/code-preview`);
      if (!res.ok) throw new Error("فشل قراءة بنية كود البوت");
      const data: CodePreviewState = await res.json();
      setCodePreview(data);
    } catch (err: any) {
      onShowToast(err?.message || "تعذر جلب معاينة الكود", "error");
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (activeTab === "training" && previewBotId) {
      loadCodePreview(previewBotId);
    }
  }, [activeTab, previewBotId]);

  const saveConfigPatch = async (patch: Partial<BotTjribConfig>, successMsg = "تم حفظ الإعدادات وتحديث البوت مباشرة.") => {
    setSavingConfig(true);
    try {
      const res = await fetch("/api/bot-tjrib/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "فشل حفظ الإعدادات");
      onShowToast(successMsg);
      await fetchOverview(true);
    } catch (err: any) {
      onShowToast(err?.message || "تعذر حفظ الإعدادات", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleExecutePrompt = async (e?: React.FormEvent, explicitPrompt?: string) => {
    if (e) e.preventDefault();
    const prompt = (explicitPrompt !== undefined ? explicitPrompt : promptInput).trim();
    if (!prompt || isExecuting) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: prompt,
      createdAt: new Date().toISOString()
    };

    const conversationTurns = chatHistory.slice(-8).map(m => ({
      role: m.role,
      text: m.text
    }));

    setChatHistory(prev => [...prev, userMsg]);
    if (explicitPrompt === undefined) {
      setPromptInput("");
    }
    setIsExecuting(true);

    try {
      const res = await fetch("/api/bot-tjrib/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          targetBotId: selectedBotId || undefined,
          mode: execMode,
          history: conversationTurns
        })
      });
      const data = await res.json().catch(() => ({}));
      const hasErr = !res.ok || !data.ok;
      const modelMsg: ChatMessage = {
        id: `m_${Date.now()}`,
        role: "model",
        text: data.reply || data.error || "لم يصل رد من محرك الذكاء الاصطناعي.",
        createdAt: new Date().toISOString(),
        targetBotId: data.targetBotId,
        targetBotName: data.targetBotName,
        codeChanged: Boolean(data.codeChanged),
        dataChanged: Boolean(data.dataChanged),
        applied: Boolean(data.applied),
        restarted: Boolean(data.restarted),
        revisionId: data.revisionId,
        toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed : [],
        error: hasErr ? (data.error || "ERROR") : undefined,
        retryPrompt: hasErr ? prompt : undefined,
        isPreview: execMode === "preview"
      };
      setChatHistory(prev => [...prev, modelMsg]);

      if (data.applied) {
        onShowToast(`تم تعديل البوت @${data.targetBotName || ""} وتطبيق التغييرات بنجاح.`);
        onRefreshBots?.();
      } else if (hasErr) {
        onShowToast(data.error || "تعذر تنفيذ الطلب بالكامل.", "error");
      }
      await fetchOverview(true);
    } catch (err: any) {
      const msg = err?.message || "فشل الاتصال بالخادم أثناء تنفيذ الطلب.";
      setChatHistory(prev => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: "model",
          text: `❌ ${msg}`,
          createdAt: new Date().toISOString(),
          error: msg,
          retryPrompt: prompt
        }
      ]);
      onShowToast(msg, "error");
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRestoreRevision = async (revisionId: string) => {
    setRestoringRevisionId(revisionId);
    try {
      const res = await fetch(`/api/bot-tjrib/revisions/${encodeURIComponent(revisionId)}/restore`, {
        method: "POST"
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "فشل استعادة النسخة");
      onShowToast(`تمت استعادة النسخة السابقة للبوت @${data.botName || ""} بنجاح.`);
      onRefreshBots?.();
      await fetchOverview(true);
    } catch (err: any) {
      onShowToast(err?.message || "تعذر استعادة النسخة", "error");
    } finally {
      setRestoringRevisionId(null);
    }
  };

  const handleResetToTemplate = async (botId: string, botName: string) => {
    setResettingBotId(botId);
    try {
      const res = await fetch(`/api/bot-tjrib/bots/${encodeURIComponent(botId)}/reset-template`, {
        method: "POST"
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "فشل إرجاع البوت للقالب الافتراضي");
      onShowToast(`تم إرجاع البوت @${botName} إلى البرمجة الافتراضية الأساسية.`);
      onRefreshBots?.();
      await fetchOverview(true);
      if (previewBotId === botId) {
        loadCodePreview(botId);
      }
    } catch (err: any) {
      onShowToast(err?.message || "تعذر إرجاع البوت للقالب الافتراضي", "error");
    } finally {
      setResettingBotId(null);
    }
  };

  const handleAddSoulAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSoulAdminInput.trim().toLowerCase().replace(/^@/, "");
    if (!cleaned || !overview) return;
    if (overview.allowedSoulAdmins.includes(cleaned)) {
      onShowToast("هذا الحساب موجود مسبقاً ضمن قائمة الأدمن الروحي المصرح لهم.", "error");
      return;
    }
    const nextExtras = [...overview.config.extraSoulAdmins, cleaned];
    setNewSoulAdminInput("");
    await saveConfigPatch({ extraSoulAdmins: nextExtras }, `تمت إضافة @${cleaned} إلى صلاحيات @Bot_tjrib55.`);
  };

  const handleRemoveExtraSoulAdmin = async (username: string) => {
    if (!overview) return;
    const nextExtras = overview.config.extraSoulAdmins.filter(u => u !== username);
    await saveConfigPatch({ extraSoulAdmins: nextExtras }, `تمت إزالة @${username} من قائمة @Bot_tjrib55.`);
  };

  const handleClearLogs = async () => {
    try {
      const res = await fetch("/api/bot-tjrib/logs", { method: "DELETE" });
      if (!res.ok) throw new Error("فشل مسح السجل");
      onShowToast("تم مسح سجل @Bot_tjrib55.");
      await fetchOverview(true);
    } catch (err: any) {
      onShowToast(err?.message || "تعذر مسح السجل", "error");
    }
  };

  const filteredSymbols = useMemo(() => {
    const symbols = overview?.architectureIndex?.commandSymbols || [];
    const q = symbolQuery.trim().toLowerCase();
    if (!q) return symbols.slice(0, 60);
    return symbols
      .filter(s => s.name.toLowerCase().includes(q) || s.preview.toLowerCase().includes(q))
      .slice(0, 60);
  }, [overview?.architectureIndex?.commandSymbols, symbolQuery]);

  const customCodedBots = useMemo(() => {
    return (overview?.bots || []).filter(b => b.isCustomCode);
  }, [overview?.bots]);

  const filteredLogs = useMemo(() => {
    const logs = overview?.logs || [];
    if (logFilter === "executed") return logs.filter(l => l.status === "executed" || l.status === "preview");
    if (logFilter === "blocked") return logs.filter(l => l.status === "blocked");
    return logs;
  }, [overview?.logs, logFilter]);

  if (loading && !overview) {
    return (
      <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-10 text-center space-y-3" dir="rtl">
        <RefreshCw className="w-7 h-7 text-cyan-400 animate-spin mx-auto" />
        <p className="text-sm text-zinc-300 font-medium">جاري تحميل مركز @Bot_tjrib55 وفهرسة كود البوتات...</p>
      </div>
    );
  }

  if (loadError && !overview) {
    return (
      <div className="bg-[#121218] border border-red-500/30 rounded-2xl p-8 text-center space-y-4" dir="rtl">
        <p className="text-sm text-red-300 font-semibold">{loadError}</p>
        <button
          onClick={() => fetchOverview(false)}
          className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold rounded-lg border border-zinc-700"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  const tjribBot = overview?.bot || null;
  const architectLabel = tjribBot ? (tjribBot.realName || tjribBot.bot_name || tjribBot.name) : "Bot_tjrib55";
  const isRunning = tjribBot?.status === "Running";

  return (
    <div className="space-y-6 animate-fade-in" dir="rtl">
      {/* Top Status Header */}
      <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Cpu className="w-6 h-6 text-cyan-400" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-white" dir="auto">@{architectLabel} — المبرمج الذكي الشامل</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                  <Lock className="w-3 h-3" />
                  للأدمن الروحي والموظفين (لبوتاتهم فقط)
                </span>
                {tjribBot && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                      isRunning
                        ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                        : "bg-zinc-800 text-zinc-400 border-zinc-700"
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? "bg-emerald-400" : "bg-zinc-500"}`} />
                    {isRunning ? "متصل ويعمل" : "متوقف"}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                مدرَّب بالكامل على بنية برمجة البوتات ({overview?.architectureIndex.totalLines.toLocaleString("en-US")} سطر برمجي). مرتبط بهوية البوت الدائمة فيبقى بنفس الوظائف حتى عند تغيير اسمه مستقبلاً، ويدعم الترحيبات والرقصات واللبس وأوامر الرتب دون المساس برتبة الأدمن الروحي أو تصميم بوتات أغاني.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tjribBot ? (
              <>
                {isRunning ? (
                  <button
                    onClick={() => {
                      onStopBot(tjribBot.id);
                      setTimeout(() => fetchOverview(true), 1200);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs font-semibold rounded-lg border border-red-500/30 transition-colors cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    إيقاف
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      onStartBot(tjribBot.id);
                      setTimeout(() => fetchOverview(true), 1200);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    تشغيل
                  </button>
                )}
                <button
                  onClick={() => onOpenLogs(tjribBot.id)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-lg border border-zinc-700 transition-colors cursor-pointer"
                >
                  <Terminal className="w-3.5 h-3.5 text-zinc-400" />
                  السجل
                </button>
              </>
            ) : (
              <span className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 px-3 py-1.5 rounded-lg">
                لم يتم ربط حساب @Bot_tjrib55 في قائمة البوتات بعد
              </span>
            )}
            <button
              onClick={() => fetchOverview(false)}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-lg border border-zinc-700 transition-colors cursor-pointer"
              title="تحديث البيانات"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              تحديث
            </button>
            <button
              onClick={onNavigateManage}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold rounded-lg border border-zinc-800 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              إدارة البوتات
            </button>
          </div>
        </div>

        {/* Clean Summary Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-zinc-800/80">
          <div className="bg-[#0e0e14] border border-zinc-800/80 rounded-xl px-4 py-3">
            <div className="text-[11px] text-zinc-500">البوتات المسجلة بالنظام</div>
            <div className="text-lg font-bold text-white tabular-nums mt-0.5">
              {overview?.bots.length || 0}
            </div>
          </div>
          <div className="bg-[#0e0e14] border border-zinc-800/80 rounded-xl px-4 py-3">
            <div className="text-[11px] text-zinc-500">بوتات ببرمجة مخصصة</div>
            <div className="text-lg font-bold text-cyan-300 tabular-nums mt-0.5">
              {customCodedBots.length}
            </div>
          </div>
          <div className="bg-[#0e0e14] border border-zinc-800/80 rounded-xl px-4 py-3">
            <div className="text-[11px] text-zinc-500">الأوامر المفهرسة للتدريب</div>
            <div className="text-lg font-bold text-white tabular-nums mt-0.5">
              {overview?.architectureIndex.commandsCount || 0}
            </div>
          </div>
          <div className="bg-[#0e0e14] border border-zinc-800/80 rounded-xl px-4 py-3">
            <div className="text-[11px] text-zinc-500">نسخ التعديلات المحفوظة</div>
            <div className="text-lg font-bold text-amber-300 tabular-nums mt-0.5">
              {overview?.revisions.length || 0}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-3">
        <button
          onClick={() => setActiveTab("architect")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === "architect"
              ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
              : "bg-[#121218] text-zinc-400 border-zinc-800 hover:text-white hover:bg-zinc-900"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          المبرمج الذكي
        </button>
        <button
          onClick={() => setActiveTab("training")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === "training"
              ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
              : "bg-[#121218] text-zinc-400 border-zinc-800 hover:text-white hover:bg-zinc-900"
          }`}
        >
          <Code2 className="w-4 h-4" />
          التدريب وفهرس الكود
        </button>
        <button
          onClick={() => setActiveTab("revisions")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === "revisions"
              ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
              : "bg-[#121218] text-zinc-400 border-zinc-800 hover:text-white hover:bg-zinc-900"
          }`}
        >
          <History className="w-4 h-4" />
          التعديلات والنسخ ({overview?.revisions.length || 0})
        </button>
        <button
          onClick={() => setActiveTab("access_logs")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === "access_logs"
              ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
              : "bg-[#121218] text-zinc-400 border-zinc-800 hover:text-white hover:bg-zinc-900"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          الصلاحيات والسجل ({overview?.logs.length || 0})
        </button>
      </div>

      {/* TAB 1: AI ARCHITECT WORKBENCH */}
      {activeTab === "architect" && (
        <div className="bg-[#121218] border border-zinc-800 rounded-2xl overflow-hidden flex flex-col">
          {/* Controls Strip */}
          <div className="p-4 sm:p-5 border-b border-zinc-800 bg-[#0e0e14] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
              <label className="text-xs font-semibold text-zinc-300 shrink-0">البوت المستهدف للبرمجة:</label>
              <select
                value={selectedBotId}
                onChange={(e) => setSelectedBotId(e.target.value)}
                className="bg-[#121218] border border-zinc-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500 min-w-[240px]"
              >
                <option value="">تحديد تلقائي من طلبك (تكتب اسم البوت في رسالتك)</option>
                {(overview?.bots || []).map(b => {
                  const handle = b.realName || b.bot_name || b.name;
                  return (
                    <option key={b.id} value={b.id}>
                      @{handle} {b.roomName ? `— ${b.roomName}` : ""} {b.isCustomCode ? "★ مبرمج مخصص" : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setExecMode("apply")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  execMode === "apply"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                    : "bg-[#121218] text-zinc-400 border-zinc-800 hover:text-white"
                }`}
              >
                تعديل وتطبيق مباشر
              </button>
              <button
                type="button"
                onClick={() => setExecMode("preview")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  execMode === "preview"
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                    : "bg-[#121218] text-zinc-400 border-zinc-800 hover:text-white"
                }`}
              >
                تحليل ومعاينة فقط
              </button>
              {chatHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setChatHistory([])}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-800 cursor-pointer"
                >
                  مسح المحادثة
                </button>
              )}
            </div>
          </div>

          {/* Chat Feed */}
          <div className="p-4 sm:p-6 min-h-[340px] max-h-[540px] overflow-y-auto space-y-4">
            {chatHistory.length === 0 ? (
              <div className="py-10 text-center max-w-2xl mx-auto space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center mx-auto">
                  <Wrench className="w-6 h-6 text-cyan-400" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-white">اطلب أي تغيير برمجي لأي بوت بلغتك الطبيعية</h3>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                    اختر البوت من القائمة أعلاه أو اذكر اسمه في رسالتك، ثم اطلب إضافة أمر جديد، تعديل شرط أو صلاحية، حذف ميزة، أو تغيير إعدادات الذاكرة. كما يمكنك مراسلة <span className="text-cyan-300 font-semibold" dir="ltr">@Bot_tjrib55</span> مباشرة داخل Highrise بحساب الأدمن الروحي.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {PROMPT_TEMPLATES.map(tpl => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setPromptInput(tpl.prompt)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e0e14] hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition-colors cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatHistory.map(msg => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === "user" ? "items-start" : "items-stretch"}`}
                >
                  <div
                    className={`rounded-2xl p-4 border text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-cyan-500/10 border-cyan-500/25 text-white max-w-3xl"
                        : msg.error
                          ? "bg-red-500/5 border-red-500/30 text-red-200"
                          : "bg-[#0e0e14] border-zinc-800 text-zinc-100"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-zinc-400">
                      <span className="font-semibold text-zinc-300">
                        {msg.role === "user" ? "الأدمن الروحي" : "@Bot_tjrib55 (المبرمج الذكي)"}
                      </span>
                      <span className="tabular-nums">{formatDateTime(msg.createdAt)}</span>
                    </div>

                    <div className="whitespace-pre-wrap break-words">{msg.text}</div>

                    {msg.role === "model" && (msg.error || msg.targetBotName || msg.applied || msg.revisionId || (msg.toolsUsed && msg.toolsUsed.length > 0)) && (
                      <div className="mt-3 pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {msg.targetBotName && (
                            <span className="px-2 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-zinc-700 font-mono">
                              @{msg.targetBotName}
                            </span>
                          )}
                          {msg.applied && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              تم التطبيق {msg.restarted ? "وإعادة التشغيل" : ""}
                            </span>
                          )}
                          {msg.isPreview && !msg.applied && !msg.error && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              وضع المعاينة
                            </span>
                          )}
                          {msg.toolsUsed && msg.toolsUsed.slice(0, 5).map((tool, idx) => (
                            <span key={`${tool}-${idx}`} className="px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800 font-mono">
                              {tool}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          {msg.error && msg.retryPrompt && (
                            <button
                              type="button"
                              disabled={isExecuting}
                              onClick={() => handleExecutePrompt(undefined, msg.retryPrompt)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className="w-3 h-3" />
                              إعادة المحاولة
                            </button>
                          )}

                          {msg.revisionId && (
                            <button
                              type="button"
                              disabled={restoringRevisionId === msg.revisionId}
                              onClick={() => handleRestoreRevision(msg.revisionId!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              {restoringRevisionId === msg.revisionId ? "جاري التراجع..." : "تراجع واستعادة السابق"}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {isExecuting && (
              <div className="rounded-2xl p-4 border border-cyan-500/25 bg-[#0e0e14] flex items-center gap-3 text-xs sm:text-sm text-cyan-300">
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                <span>جاري تحليل كود البوت المستهدف وتنفيذ البرمجة والتحقق من سلامة الصياغة...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Prompt Composer */}
          <form onSubmit={handleExecutePrompt} className="p-4 border-t border-zinc-800 bg-[#0e0e14] space-y-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                rows={2}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleExecutePrompt();
                  }
                }}
                placeholder="مثال: أضف للبوت @Bot_ROM_SWALIF أمر 'تقييم' يظهر رسالة ترحيبية ملونة بالهمس، أو عدّل أمر الطرد..."
                className="flex-1 bg-[#121218] border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-500 resize-y"
              />
              <button
                type="submit"
                disabled={isExecuting || !promptInput.trim()}
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                {execMode === "preview" ? "معاينة" : "تنفيذ وبرمجة"}
              </button>
            </div>
            <div className="text-[11px] text-zinc-500">
              يتم فحص أي تعديل كودي عبر <span className="font-mono text-zinc-400">vm.Script</span> وحفظ نقطة استعادة تلقائية قبل تطبيق التعديل.
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: TRAINING & CODE INDEX */}
      {activeTab === "training" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column: Persistent Custom Training Instructions + Bot Preview */}
          <div className="space-y-6">
            <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-white">توجيهات التدريب الدائمة للذكاء الاصطناعي</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  أي قواعد أو أسلوب ردود أو شروط عامة تكتبها هنا يلتزم بها <span dir="ltr">@Bot_tjrib55</span> في كل عملية برمجة عبر الموقع أو Highrise.
                </p>
              </div>
              <textarea
                rows={6}
                value={trainingNotesDraft}
                onChange={(e) => setTrainingNotesDraft(e.target.value)}
                placeholder="مثال: استخدم دائماً ألوان Highrise المتدرجة في الردود الجديدة، اجعل أوامر الإدارة تطلب رتبة مشرف أو أعلى، ولا تعدّل قائمة الأدمن الروحي..."
                className="w-full bg-[#0e0e14] border border-zinc-700 rounded-xl p-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => saveConfigPatch({ customTrainingNotes: trainingNotesDraft }, "تم حفظ توجيهات التدريب الدائمة بنجاح.")}
                  className="flex items-center gap-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingConfig ? "جاري الحفظ..." : "حفظ التوجيهات"}
                </button>
              </div>
            </div>

            <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-white">معاينة كود بوت محدد</h3>
                  <p className="text-xs text-zinc-400">تحقق من حالة كود أي بوت وعدد أسطره الفعلية</p>
                </div>
                <select
                  value={previewBotId}
                  onChange={(e) => setPreviewBotId(e.target.value)}
                  className="bg-[#0e0e14] border border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  {(overview?.bots || []).map(b => (
                    <option key={b.id} value={b.id}>
                      @{b.realName || b.bot_name || b.name} {b.isCustomCode ? "(مخصص)" : "(افتراضي)"}
                    </option>
                  ))}
                </select>
              </div>

              {loadingPreview ? (
                <div className="py-6 text-center text-xs text-zinc-400">جاري قراءة كود البوت...</div>
              ) : codePreview ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`px-2.5 py-1 rounded-lg border font-semibold ${codePreview.isCustomCode ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30" : "bg-zinc-800 text-zinc-300 border-zinc-700"}`}>
                      {codePreview.isCustomCode ? "برمجة مخصصة لهذا البوت" : "يستخدم القالب الأساسي bot_template.js"}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#0e0e14] border border-zinc-800 text-zinc-300 tabular-nums">
                      {codePreview.totalLines.toLocaleString("en-US")} سطر
                    </span>
                  </div>
                  <pre dir="ltr" className="bg-[#0a0a0f] border border-zinc-800 rounded-xl p-3 text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-64 overflow-y-auto">
                    {codePreview.previewTail}
                  </pre>
                </div>
              ) : (
                <div className="py-4 text-xs text-zinc-500">اختر بوتاً لمعاينة آخر أسطر من برمجته.</div>
              )}
            </div>
          </div>

          {/* Right Column: Indexed Commands & Functions */}
          <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">فهرس الأوامر والدوال المدرَّب عليها</h3>
                <p className="text-xs text-zinc-400">
                  {overview?.architectureIndex.functionsCount || 0} دالة • {overview?.architectureIndex.eventsCount || 0} حدث Highrise • {overview?.architectureIndex.commandsCount || 0} أمر مفهرس
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={symbolQuery}
                  onChange={(e) => setSymbolQuery(e.target.value)}
                  placeholder="بحث باسم الأمر..."
                  className="bg-[#0e0e14] border border-zinc-700 rounded-xl pr-8 pl-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="max-h-[470px] overflow-y-auto divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-[#0e0e14]">
              {filteredSymbols.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">لا توجد أوامر مطابقة للبحث.</div>
              ) : (
                filteredSymbols.map(sym => (
                  <div key={`${sym.name}-${sym.line}`} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-cyan-300 truncate" dir="ltr">{sym.name}</div>
                      <div className="text-zinc-400 truncate mt-0.5">{sym.preview}</div>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500 shrink-0 tabular-nums" dir="ltr">
                      L{sym.line}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REVISIONS & CUSTOM BOTS */}
      {activeTab === "revisions" && (
        <div className="space-y-6">
          {/* Custom Coded Bots Strip */}
          <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">البوتات التي تملك برمجة مخصصة حالياً ({customCodedBots.length})</h3>
            {customCodedBots.length === 0 ? (
              <p className="text-xs text-zinc-400">جميع البوتات تعمل حالياً على القالب الموحد الأساسي بدون تعديل كودي منفرد.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {customCodedBots.map(b => {
                  const handle = b.realName || b.bot_name || b.name;
                  return (
                    <div key={b.id} className="bg-[#0e0e14] border border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-white truncate">
                          <BotIcon className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span className="truncate" dir="ltr">@{handle}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5">{b.roomName || b.roomId}</div>
                      </div>
                      <button
                        type="button"
                        disabled={resettingBotId === b.id}
                        onClick={() => handleResetToTemplate(b.id, handle)}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-zinc-700 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {resettingBotId === b.id ? "جاري الإرجاع..." : "إرجاع للافتراضي"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Revision Snapshots List */}
          <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">سجل النسخ والتعديلات البرمجية ({overview?.revisions.length || 0})</h3>
            {!overview?.revisions.length ? (
              <div className="py-10 text-center text-xs text-zinc-400">
                لم يتم تسجيل أي تعديلات بعد. كل تعديل ينفذه <span dir="ltr">@Bot_tjrib55</span> يحفظ هنا نقطة استعادة تلقائية.
              </div>
            ) : (
              <div className="space-y-3">
                {overview.revisions.map(rev => (
                  <div key={rev.id} className="bg-[#0e0e14] border border-zinc-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-cyan-300" dir="ltr">@{rev.botName}</span>
                        <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                          {rev.channel === "web" ? "اللوحة" : rev.channel === "dm" ? "الخاص" : rev.channel === "whisper" ? "همس" : "الشات"}
                        </span>
                        {rev.codeChanged && (
                          <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">تعديل كود</span>
                        )}
                        {rev.dataChanged && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">تعديل ذاكرة</span>
                        )}
                        {rev.reverted && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">تمت استعادتها</span>
                        )}
                        <span className="text-zinc-500 tabular-nums">{formatDateTime(rev.createdAt)}</span>
                      </div>
                      <p className="text-sm font-medium text-white">{rev.summary}</p>
                      <p className="text-xs text-zinc-400 truncate">الطلب: {rev.prompt}</p>
                    </div>

                    <button
                      type="button"
                      disabled={restoringRevisionId === rev.id}
                      onClick={() => handleRestoreRevision(rev.id)}
                      className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {restoringRevisionId === rev.id ? "جاري الاستعادة..." : "استعادة هذه النسخة"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ACCESS CONTROL & ACTIVITY LOGS */}
      {activeTab === "access_logs" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Access & Channels Config */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-white">الصلاحيات والوصول (أدمن روحي + موظفين)</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  ينفذ <span dir="ltr">@{architectLabel}</span> أوامر الأدمن الروحي على كل البوتات، وأوامر الموظفين على البوتات التي أنشؤوها فقط (مع تحية وقائمة بوتاتهم)، ويرد برسالة اعتذار رسمية لأي مستخدم آخر.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-400">الحسابات الأساسية المحصنة:</div>
                <div className="flex flex-wrap gap-2">
                  {(overview?.immutableSoulAdmins || []).map(admin => (
                    <span key={admin} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 text-xs font-mono" dir="ltr">
                      <Lock className="w-3 h-3" />
                      @{admin}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-zinc-800">
                <div className="text-xs font-semibold text-zinc-400">حسابات أدمن روحي إضافية:</div>
                {overview?.config.extraSoulAdmins.length ? (
                  <div className="flex flex-wrap gap-2">
                    {overview.config.extraSoulAdmins.map(extra => (
                      <span key={extra} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0e0e14] text-cyan-300 border border-zinc-700 text-xs font-mono" dir="ltr">
                        @{extra}
                        <button
                          type="button"
                          onClick={() => handleRemoveExtraSoulAdmin(extra)}
                          className="text-zinc-400 hover:text-red-400 cursor-pointer"
                          title="إزالة"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">لا توجد حسابات إضافية مضافة حالياً.</p>
                )}

                <form onSubmit={handleAddSoulAdmin} className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={newSoulAdminInput}
                    onChange={(e) => setNewSoulAdminInput(e.target.value)}
                    placeholder="اكتب اسم المستخدم في Highrise..."
                    className="flex-1 bg-[#0e0e14] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-500"
                    dir="ltr"
                  />
                  <button
                    type="submit"
                    disabled={savingConfig || !newSoulAdminInput.trim()}
                    className="flex items-center gap-1 px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    إضافة
                  </button>
                </form>
              </div>
            </div>

            <div className="bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-white">قنوات الاستقبال وإعادة التشغيل</h3>
              {[
                { key: "respondInRoomChat", label: "استقبال طلبات الأدمن الروحي في شات الغرفة" },
                { key: "respondInWhisper", label: "استقبال طلبات الأدمن الروحي في الهمس (Whisper)" },
                { key: "respondInDm", label: "استقبال طلبات الأدمن الروحي في الرسائل الخاصة (DM)" },
                { key: "autoRestartModifiedBot", label: "إعادة تشغيل البوت المعدَّل تلقائياً لتفعيل البرمجة فوراً" }
              ].map(item => {
                const checked = Boolean((overview?.config as any)?.[item.key]);
                return (
                  <label key={item.key} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0e0e14] border border-zinc-800 cursor-pointer">
                    <span className="text-xs sm:text-sm text-zinc-200">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={savingConfig}
                      onChange={(e) => saveConfigPatch({ [item.key]: e.target.checked } as any)}
                      className="w-4 h-4 accent-cyan-500 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Incoming Activity & Blocked Log */}
          <div className="lg:col-span-7 bg-[#121218] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-white">سجل الطلبات ومحاولات التفاعل الواردة</h3>
              <div className="flex items-center gap-2">
                <select
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value as any)}
                  className="bg-[#0e0e14] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="all">الكل ({overview?.logs.length || 0})</option>
                  <option value="executed">الطلبات المنفذة فقط</option>
                  <option value="blocked">المحاولات المرفوضة بصمت</option>
                </select>
                {(overview?.logs.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleClearLogs}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/25 text-xs cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    مسح السجل
                  </button>
                )}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500">لا توجد سجلات مطابقة في القائمة الحالية.</div>
            ) : (
              <div className="max-h-[520px] overflow-y-auto space-y-2.5">
                {filteredLogs.map(log => (
                  <div key={log.id} className="bg-[#0e0e14] border border-zinc-800 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-white" dir="ltr">@{log.username}</span>
                        <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                          {log.channel === "web" ? "اللوحة" : log.channel === "dm" ? "DM" : log.channel === "whisper" ? "همس" : "شات"}
                        </span>
                        {log.targetBotName && (
                          <span className="font-mono text-cyan-300" dir="ltr">→ @{log.targetBotName}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            log.status === "blocked"
                              ? "bg-red-500/10 text-red-300 border-red-500/30"
                              : log.status === "error"
                                ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                                : "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                          }`}
                        >
                          {log.status === "blocked" ? "تم التجاهل بصمت" : log.status === "error" ? "خطأ" : log.status === "preview" ? "معاينة" : "منفذ"}
                        </span>
                        <span className="text-[11px] text-zinc-500 tabular-nums">{formatDateTime(log.createdAt)}</span>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-200">{log.prompt}</p>
                    {log.replyPreview && (
                      <p className="text-[11px] text-zinc-400 border-t border-zinc-800/80 pt-1.5">{log.replyPreview}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
