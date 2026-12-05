import React, { useState, useEffect, useRef } from "react";
import { Terminal, X, RefreshCw, Copy, Trash2, Download, Search, Check, Pause, Play, Shield } from "lucide-react";
import { Bot } from "../types";

interface BotLogsModalProps {
  bot: Bot;
  isOpen: boolean;
  onClose: () => void;
  showToast?: (message: string, type?: "success" | "error" | "info") => void;
}

export const BotLogsModal: React.FC<BotLogsModalProps> = ({
  bot,
  isOpen,
  onClose,
  showToast
}) => {
  const [logs, setLogs] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isPolling, setIsPolling] = useState<boolean>(true);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [filterType, setFilterType] = useState<"all" | "chat" | "join_leave" | "status" | "errors">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [isClearing, setIsClearing] = useState<boolean>(false);

  const terminalEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchLogs = async () => {
    try {
      const res = await fetch(`/api/bots/${bot.id}/logs`);
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? data.logs : []);
      }
    } catch (err: any) {
      console.warn("Failed to fetch logs:", err?.message || err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setIsLoading(true);
    fetchLogs();

    if (!isPolling) return;
    const interval = setInterval(fetchLogs, 1500);
    return () => clearInterval(interval);
  }, [isOpen, bot.id, isPolling]);

  useEffect(() => {
    if (autoScroll && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleCopy = () => {
    if (logs.length === 0) return;
    navigator.clipboard.writeText(logs.join("\n"));
    setCopied(true);
    if (showToast) showToast("تم نسخ سجلات البوت بنجاح!", "success");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (logs.length === 0) return;
    const blob = new Blob([logs.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bot_logs_${bot.name || bot.id}_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (showToast) showToast("تم تحميل ملف السجلات!", "success");
  };

  const handleClear = async () => {
    if (!window.confirm("هل أنت متأكد من مسح سجلات هذا البوت بالكامل؟")) return;
    setIsClearing(true);
    try {
      const res = await fetch(`/api/bots/${bot.id}/logs`, { method: "DELETE" });
      if (res.ok) {
        setLogs([]);
        if (showToast) showToast("تم مسح السجلات بنجاح", "success");
      }
    } catch (err: any) {
      if (showToast) showToast("تعذر مسح السجلات: " + err.message, "error");
    } finally {
      setIsClearing(false);
    }
  };

  const filteredLogs = logs.filter((log) => {
    if (searchQuery.trim()) {
      if (!log.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    }
    if (filterType === "chat") {
      return log.includes("[Chat]") || log.includes("[Bot Message]") || log.includes("[Bot Whisper");
    }
    if (filterType === "join_leave") {
      return log.includes("[Join]") || log.includes("[Leave]");
    }
    if (filterType === "status") {
      return log.includes("[Status Update]") || log.includes("Connected") || log.includes("Heartbeat") || log.includes("✨");
    }
    if (filterType === "errors") {
      return log.toLowerCase().includes("error") || log.toLowerCase().includes("fail") || log.includes("[stderr]") || log.includes("❌");
    }
    return true;
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in text-right" dir="rtl">
      <div className="bg-[#12121a] border border-emerald-500/30 rounded-2xl sm:rounded-3xl p-4 sm:p-6 max-w-4xl w-full max-h-[94vh] sm:max-h-[90vh] flex flex-col shadow-2xl relative">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3 sm:pb-4 gap-2 flex-shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-lg sm:text-xl flex-shrink-0">
              <Terminal className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-lg font-bold text-white leading-tight">
                  سجلات البوت المباشرة (Live Logs)
                </h3>
                <span className="text-[10px] sm:text-xs bg-emerald-500/20 text-emerald-300 font-mono px-2 py-0.5 rounded-full truncate max-w-[140px]">
                  {bot.name}
                </span>
                {bot.status === "Running" ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1 font-mono">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    متصل ونشط
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700 font-mono">
                    {bot.status}
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-xs text-zinc-400 mt-0.5 hidden sm:block">
                متابعة لحظية ومستمرة لكافة أوامر الشات، الدخول والخروج، وحالة الاتصال المحفوظة بالخزنة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsPolling(!isPolling)}
              className={`p-2 rounded-xl border text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                isPolling 
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20" 
                  : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white"
              }`}
              title={isPolling ? "إيقاف التحديث اللحظي مؤقتاً" : "استئناف التحديث اللحظي"}
            >
              {isPolling ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button 
              onClick={onClose}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all border border-zinc-800 flex-shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-zinc-800/80 flex-shrink-0">
          {/* Quick Filters */}
          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto text-xs">
            <button
              onClick={() => setFilterType("all")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterType === "all" ? "bg-emerald-600 text-white font-bold" : "bg-zinc-800/60 text-zinc-400 hover:text-white"
              }`}
            >
              الكل ({logs.length})
            </button>
            <button
              onClick={() => setFilterType("chat")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterType === "chat" ? "bg-sky-600 text-white font-bold" : "bg-zinc-800/60 text-zinc-400 hover:text-white"
              }`}
            >
              💬 الشات والأوامر
            </button>
            <button
              onClick={() => setFilterType("join_leave")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterType === "join_leave" ? "bg-indigo-600 text-white font-bold" : "bg-zinc-800/60 text-zinc-400 hover:text-white"
              }`}
            >
              🚶 دخول وخروج
            </button>
            <button
              onClick={() => setFilterType("status")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterType === "status" ? "bg-teal-600 text-white font-bold" : "bg-zinc-800/60 text-zinc-400 hover:text-white"
              }`}
            >
              🟢 حالة الاتصال
            </button>
            <button
              onClick={() => setFilterType("errors")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterType === "errors" ? "bg-rose-600 text-white font-bold" : "bg-zinc-800/60 text-zinc-400 hover:text-white"
              }`}
            >
              ⚠️ أخطاء
            </button>
          </div>

          {/* Search Box & Action Buttons */}
          <div className="flex items-center gap-2 text-xs flex-wrap">
            <div className="relative">
              <input
                type="text"
                placeholder="بحث في السجلات..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-black/60 border border-zinc-800 rounded-lg pr-7 pl-2 py-1 text-xs text-zinc-300 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 w-32 sm:w-44"
              />
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute right-2 top-2 pointer-events-none" />
            </div>

            <button
              onClick={handleCopy}
              disabled={logs.length === 0}
              className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg border border-zinc-700/60 disabled:opacity-40 transition-all flex items-center gap-1 cursor-pointer"
              title="نسخ كافة السجلات"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">نسخ</span>
            </button>

            <button
              onClick={handleDownload}
              disabled={logs.length === 0}
              className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg border border-zinc-700/60 disabled:opacity-40 transition-all flex items-center gap-1 cursor-pointer"
              title="تنزيل كملف نصي"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">تنزيل</span>
            </button>

            <button
              onClick={handleClear}
              disabled={logs.length === 0 || isClearing}
              className="p-1.5 bg-rose-950/30 hover:bg-rose-900/50 text-rose-300 rounded-lg border border-rose-800/40 disabled:opacity-40 transition-all flex items-center gap-1 cursor-pointer"
              title="مسح السجلات"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">مسح</span>
            </button>
          </div>
        </div>

        {/* Terminal Screen */}
        <div 
          ref={containerRef}
          className="flex-1 min-h-[350px] sm:min-h-[440px] max-h-[580px] p-4 bg-black/95 rounded-2xl border border-zinc-900 font-mono text-[11px] sm:text-xs text-zinc-300 space-y-1.5 overflow-y-auto select-text mt-3 shadow-inner dir-ltr text-left"
        >
          {isLoading && logs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-zinc-600 gap-2 select-none">
              <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Loading persistent bot logs...</span>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-zinc-600 select-none text-center space-y-2 py-16">
              <Terminal className="w-8 h-8 text-zinc-700" />
              <div className="text-sm font-semibold text-zinc-500">لا توجد سجلات مطابقة حالياً</div>
              <p className="text-xs text-zinc-700 max-w-sm">
                السجلات اللحظية ستظهر هنا فور تفاعل البوت مع الغرفة أو إرسال الأوامر. السجلات محفوظة بالخزنة الدائمة ولا تُفقد.
              </p>
            </div>
          ) : (
            filteredLogs.map((log, i) => {
              let colorClass = "text-zinc-300";
              if (log.includes("[ERROR]") || log.toLowerCase().includes("error") || log.toLowerCase().includes("fail") || log.includes("[stderr]") || log.includes("❌")) {
                colorClass = "text-rose-400 bg-rose-950/20 px-1 py-0.5 rounded border border-rose-900/10";
              } else if (log.includes("[Join]")) {
                colorClass = "text-emerald-400 font-semibold";
              } else if (log.includes("[Leave]")) {
                colorClass = "text-amber-400";
              } else if (log.includes("[Chat]")) {
                colorClass = "text-sky-300";
              } else if (log.includes("[Bot Message]") || log.includes("💬")) {
                colorClass = "text-cyan-300 font-semibold";
              } else if (log.includes("[Status Update]") || log.includes("Connected") || log.includes("✨") || log.includes("🟢")) {
                colorClass = "text-indigo-400 font-bold";
              } else if (log.includes("[VIP") || log.includes("👑")) {
                colorClass = "text-purple-300 font-bold";
              }

              return (
                <div key={i} className={`whitespace-pre-wrap leading-relaxed ${colorClass}`}>
                  {log}
                </div>
              );
            })
          )}
          <div ref={terminalEndRef} />
        </div>

        {/* Footer info bar */}
        <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-3 border-t border-zinc-800/80 mt-2 flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-emerald-400/80">
              <Shield className="w-3.5 h-3.5" />
              سجلات محفوظة دائماً في الخزنة الفولاذية (data/logs/)
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono">
            <span>عدد السطور: {filteredLogs.length} / {logs.length}</span>
            <label className="flex items-center gap-1.5 cursor-pointer text-zinc-400 hover:text-white">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-emerald-500 focus:ring-0"
              />
              <span>تمرير تلقائي</span>
            </label>
          </div>
        </div>

      </div>
    </div>
  );
};
