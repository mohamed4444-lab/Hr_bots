import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Gamepad2, MessageSquare, Users, Send, Navigation, Sparkles, 
  Radio, RefreshCw, Trash2, Heart, Music, Award, ShieldAlert,
  Search, Eye, Smile, Flame, Volume2, UserCheck, CheckCircle2,
  AlertCircle, Zap, FastForward, Sliders, ChevronRight, Activity,
  Crown, Play, Square, ArrowDownCircle
} from 'lucide-react';
import { Bot } from '../types';

interface BotControlModalProps {
  bot: Bot;
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  customData?: any;
}

interface ChatItem {
  id?: string;
  username?: string;
  userId?: string;
  message: string;
  timestamp?: number;
  isBot?: boolean;
}

interface RoomPlayer {
  id: string;
  username: string;
  position?: {
    x: number;
    y: number;
    z: number;
    facing?: string;
  } | null;
  isBot?: boolean;
}

// Color presets for Highrise chat styling
const COLOR_PRESETS = [
  { name: 'أبيض ناصع', hex: 'FFFFFF', bg: '#ffffff', text: '#000000' },
  { name: 'ذهبي ملكي', hex: 'FFD700', bg: '#ffd700', text: '#000000' },
  { name: 'سماوي فاقع', hex: '00FFFF', bg: '#00ffff', text: '#000000' },
  { name: 'وردي نيون', hex: 'FF69B4', bg: '#ff69b4', text: '#ffffff' },
  { name: 'بنفسجي ملكي', hex: 'A855F7', bg: '#a855f7', text: '#ffffff' },
  { name: 'أخضر فسفوري', hex: '22C55E', bg: '#22c55e', text: '#ffffff' },
  { name: 'أحمر ملتهب', hex: 'EF4444', bg: '#ef4444', text: '#ffffff' },
  { name: 'برتقالي شمسي', hex: 'FB923C', bg: '#fb923c', text: '#ffffff' },
];

// Quick phrases macro
const QUICK_PHRASES = [
  "أهلاً وسهلاً بالجميع في غرفتنا! نورتوا المكان 🌟✨",
  "منورين جميعاً يا شباب! نتمنى لكم وقتاً ممتعاً 🤍👑",
  "مسابقات وألعاب وجوائز تبدأ الآن! شاركوا معنا 🎮🔥",
  "الرجاء من جميع المتواجدين الالتزام بقوانين الغرفة 📜🛡️",
  "شكراً لتواجدكم وتفاعلكم الرائع معنا اليوم! 💐🌹",
  "اكتبوا 'رقص' أو 'قلوب' لتتفاعلوا مع البوت فوراً! 💃❤️",
];

// Available Emotes for single bot action
const BOT_EMOTES = [
  { name: 'رقص تيك توك 💃', action: 'emote_dance_tiktok', icon: '💃' },
  { name: 'قلوب رومانسية ❤️', action: 'emote_heart', icon: '❤️' },
  { name: 'تصفيق حار 👏', action: 'emote_clap', icon: '👏' },
  { name: 'تحية عسكرية 🫡', action: 'emote_salute', icon: '🫡' },
  { name: 'ضحك متواصل 😂', action: 'emote_laugh', icon: '😂' },
  { name: 'تلويح باليد 👋', action: 'emote_wave', icon: '👋' },
  { name: 'تفاخر واستعراض 😎', action: 'emote_flex', icon: '😎' },
  { name: 'حزن وبكاء 🥺', action: 'emote_cry', icon: '🥺' },
  { name: 'غناء وحماس 🎤', action: 'emote_sing', icon: '🎤' },
  { name: 'تأمل واسترخاء 🧘', action: 'emote_meditate', icon: '🧘' },
  { name: 'حركة الزومبي 🧟', action: 'emote_zombie', icon: '🧟' },
  { name: 'رقصة السامبا 🕺', action: 'emote_samba', icon: '🕺' },
];

export const BotControlModal: React.FC<BotControlModalProps> = ({
  bot,
  isOpen,
  onClose,
  showToast,
  customData
}) => {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'overview' | 'chat' | 'players' | 'talk' | 'actions' | 'games' | 'radio'>('overview');

  // Real-time Chat states
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [isLoadingChat, setIsLoadingChat] = useState<boolean>(false);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Live Players states
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [isLoadingPlayers, setIsLoadingPlayers] = useState<boolean>(false);
  const [playerSearch, setPlayerSearch] = useState<string>('');
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  // Live Talk states
  const [talkMessage, setTalkMessage] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedPrefix, setSelectedPrefix] = useState<string>('');
  const [isSendingTalk, setIsSendingTalk] = useState<boolean>(false);

  // Radio states
  const [isRadioPlaying, setIsRadioPlaying] = useState<boolean>(!!customData?.radio?.playing);
  const [activeStation, setActiveStation] = useState<string>(customData?.radio?.station || "إذاعة روتانا FM 🎵");

  // Fetch Room Chats
  const fetchRoomChats = async () => {
    try {
      const res = await fetch(`/api/bots/${bot.id}/room-chat`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.chats)) {
          setChats(data.chats);
        }
      }
    } catch (e) {
      // ignore transient poll error
    }
  };

  // Fetch Room Players
  const fetchRoomPlayers = async () => {
    try {
      const res = await fetch(`/api/bots/${bot.id}/room-players`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.players)) {
          setPlayers(data.players);
        }
      }
    } catch (e) {
      // ignore transient poll error
    }
  };

  // Auto-refresh interval while modal is open
  useEffect(() => {
    if (!isOpen || !bot) return;

    fetchRoomChats();
    fetchRoomPlayers();

    const interval = setInterval(() => {
      fetchRoomChats();
      fetchRoomPlayers();
    }, 2000);

    return () => clearInterval(interval);
  }, [isOpen, bot.id]);

  // Auto-scroll chat
  useEffect(() => {
    if (autoScroll && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chats, autoScroll]);

  if (!isOpen) return null;

  // Handler: Send Live Talk Message
  const handleSendTalk = async (customMsg?: string) => {
    const raw = (customMsg || talkMessage).trim();
    if (!raw) return;

    setIsSendingTalk(true);
    try {
      let finalMessage = raw;
      if (selectedPrefix) {
        finalMessage = `${selectedPrefix} ${finalMessage}`;
      }
      if (selectedColor && !finalMessage.startsWith('<#')) {
        finalMessage = `<#${selectedColor}>${finalMessage}`;
      }

      const res = await fetch(`/api/bots/${bot.id}/send-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: finalMessage })
      });

      if (res.ok) {
        showToast('📣 تم إرسال وتحدث البوت في شات الغرفة بنجاح! ✨', 'success');
        if (!customMsg) {
          setTalkMessage('');
        }
        // Immediately fetch chats
        fetchRoomChats();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'تعذر إرسال الرسالة، تأكد من اتصال البوت بالغرفة', 'error');
      }
    } catch (e) {
      showToast('خطأ أثناء إرسال الرسالة للشات', 'error');
    } finally {
      setIsSendingTalk(false);
    }
  };

  // Handler: Goto Player (توجه للمستخدم)
  const handleGotoPlayer = async (player: RoomPlayer) => {
    setActionInProgress(`goto_${player.id || player.username}`);
    try {
      const res = await fetch(`/api/bots/${bot.id}/goto-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: player.id,
          targetUsername: player.username
        })
      });

      if (res.ok) {
        showToast(`🚀 يتوجه البوت الآن مباشرة إلى @${player.username} في الغرفة! ✨`, 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'فشل التوجه للاعب', 'error');
      }
    } catch (e) {
      showToast('خطأ في الاتصال بالبوت أثناء التوجه', 'error');
    } finally {
      setActionInProgress(null);
    }
  };

  // Handler: Teleport player to bot (سحب/اجلب اللاعب)
  const handleTeleportPlayerToBot = async (player: RoomPlayer) => {
    setActionInProgress(`pull_${player.id || player.username}`);
    try {
      const res = await fetch(`/api/bots/${bot.id}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'teleport_player',
          payload: { username: player.username }
        })
      });

      if (res.ok) {
        showToast(`🧲 تم إرسال أمر سحب @${player.username} لموقع البوت!`, 'success');
      } else {
        showToast('تعذر سحب اللاعب', 'error');
      }
    } catch (e) {
      showToast('خطأ في الاتصال أثناء سحب اللاعب', 'error');
    } finally {
      setActionInProgress(null);
    }
  };

  // Handler: Kick player
  const handleKickPlayer = async (player: RoomPlayer) => {
    if (!confirm(`هل أنت متأكد من طرد @${player.username} من الغرفة؟`)) return;
    setActionInProgress(`kick_${player.id || player.username}`);
    try {
      const res = await fetch(`/api/bots/${bot.id}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'kick_player',
          payload: { username: player.username, userId: player.id }
        })
      });

      if (res.ok) {
        showToast(`👢 تم طرد @${player.username} من الغرفة بنجاح!`, 'success');
        fetchRoomPlayers();
      } else {
        showToast('تعذر طرد اللاعب، تأكد من صلاحيات البوت بالغرفة', 'error');
      }
    } catch (e) {
      showToast('خطأ أثناء إرسال أمر الطرد', 'error');
    } finally {
      setActionInProgress(null);
    }
  };

  // Handler: Trigger General Bot Action
  const handleTriggerAction = async (action: string, payload: any = {}) => {
    try {
      const res = await fetch(`/api/bots/${bot.id}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload })
      });

      if (res.ok) {
        showToast('⚡ تم تنفيذ الأمر بنجاح في الغرفة! ✨', 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'تعذر تنفيذ الأمر', 'error');
      }
    } catch (e) {
      showToast('خطأ في الاتصال بالبوت', 'error');
    }
  };

  // Handler: Radio Toggle
  const handleToggleRadio = (station?: string) => {
    const targetStation = station || activeStation;
    const nextPlaying = station ? true : !isRadioPlaying;
    setIsRadioPlaying(nextPlaying);
    if (station) setActiveStation(station);

    handleTriggerAction('radio_control', {
      playing: nextPlaying,
      station: targetStation
    });
  };

  // Filtered players
  const filteredPlayers = players.filter(p => 
    p.username?.toLowerCase().includes(playerSearch.toLowerCase()) ||
    p.id?.toLowerCase().includes(playerSearch.toLowerCase())
  );

  // Helper: Format message text with highrise color tags
  const renderMessageContent = (msg: string) => {
    if (!msg) return null;
    const hexPattern = /<#([0-9a-fA-F]{6})>([^<]*)/g;
    const matches = [...msg.matchAll(hexPattern)];
    if (matches.length > 0) {
      return (
        <span>
          {matches.map((m, idx) => (
            <span key={idx} style={{ color: `#${m[1]}` }}>
              {m[2]}
            </span>
          ))}
        </span>
      );
    }
    const cleanText = msg.replace(/<[^>]+>/g, '');
    return <span>{cleanText || msg}</span>;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in text-right" dir="rtl">
      <div className="w-full max-w-6xl max-h-[92vh] bg-[#0e0e15] border border-indigo-500/30 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        
        {/* TOP HEADER */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#141422] via-[#1a1a2e] to-[#141422] border-b border-indigo-500/20 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30 border border-indigo-400/40">
              <Gamepad2 className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <span>🎮 أداة التحكم المباشر بالبوت</span>
                  <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold">
                    {bot.name}
                  </span>
                </h3>
              </div>
              <div className="flex items-center gap-3 text-xs text-zinc-400 mt-0.5">
                <span className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${bot.status === 'Running' ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
                  {bot.status === 'Running' ? 'متصل بالغرفة وحي 🟢' : 'متوقف 🔴'}
                </span>
                <span className="text-zinc-600">•</span>
                <span>الغرفة: <span className="font-mono text-zinc-300">{bot.roomId || "غير محدد"}</span></span>
                <span className="text-zinc-600">•</span>
                <span className="text-emerald-400 font-bold">👥 المتواجدون: {players.length} لاعب</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                fetchRoomChats();
                fetchRoomPlayers();
                showToast("🔄 تم تحديث الشات وقائمة المتواجدين فورياً");
              }}
              className="p-2 sm:px-3 sm:py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-zinc-700"
              title="تحديث البيانات فوراً"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">تحديث فوري</span>
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-zinc-800/80 hover:bg-rose-500/20 hover:text-rose-400 text-zinc-400 flex items-center justify-center transition-all cursor-pointer border border-zinc-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* SUB-WINDOW TAB SELECTOR */}
        <div className="px-3 sm:px-5 py-2 bg-[#12121e] border-b border-zinc-800/80 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0 text-xs font-bold">
          {[
            { id: 'overview', label: '🎛️ اللوحة الشاملة (جميع النوافذ)', desc: 'عرض موحد لكافة الأدوات معزولة' },
            { id: 'chat', label: '💬 شات الغرفة الحي', count: chats.length },
            { id: 'talk', label: '🗣️ التحدث والإرسال المباشر' },
            { id: 'players', label: '👥 قائمة اللاعبين والتوجه', count: players.length },
            { id: 'actions', label: '🕺 الرقصات والتفاعلات' },
            { id: 'games', label: '🎲 الفعاليات والمسابقات' },
            { id: 'radio', label: '📻 راديو وإذاعة الغرفة' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 sm:px-4 py-2 rounded-xl transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer border ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-indigo-400/40 shadow-md shadow-indigo-600/20'
                  : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-zinc-800 text-zinc-400'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* MODAL BODY CONTAINER (SCROLLABLE) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-5 bg-[#0a0a10]">
          
          {/* ============================================================ */}
          {/* ISOLATED WINDOW 1: LIVE ROOM CHAT (نافذة شات الغرفة المباشر) */}
          {/* ============================================================ */}
          {(activeTab === 'overview' || activeTab === 'chat') && (
            <div className="bg-[#12121c] border border-indigo-500/30 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
              {/* Window Header */}
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-xl border border-indigo-500/20">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>شات الغرفة الحي والمباشر (Live Room Chat)</span>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    </h4>
                    <p className="text-[11px] text-zinc-400">تحديث فوري لجميع الرسائل الواردة داخل الغرفة في الوقت الفعلي</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAutoScroll(!autoScroll)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 border cursor-pointer ${
                      autoScroll 
                        ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' 
                        : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                    }`}
                    title="تفعيل/تعطيل التمرير التلقائي لآخر رسالة"
                  >
                    <ArrowDownCircle className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">تمرير تلقائي</span>
                  </button>
                  <button
                    onClick={() => setChats([])}
                    className="p-1.5 bg-zinc-800 hover:bg-rose-500/20 hover:text-rose-400 text-zinc-400 rounded-lg text-xs transition-all border border-zinc-700 cursor-pointer"
                    title="مسح شاشة الشات مؤقتاً"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Chat Message Box */}
              <div className="h-64 sm:h-72 bg-[#0a0a12] border border-zinc-800/90 rounded-xl p-3 overflow-y-auto space-y-2.5 font-sans">
                {chats.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-zinc-500 space-y-2 text-xs">
                    <MessageSquare className="w-8 h-8 text-zinc-700" />
                    <p>بانتظار الرسائل من شات الغرفة...</p>
                    <p className="text-[11px] text-zinc-600">اكتب أي رسالة في خانة التحدث بالأسفل للظهور هنا</p>
                  </div>
                ) : (
                  chats.map((c, index) => {
                    const isBotMsg = c.isBot || c.username === bot.name || c.username === bot.bot_name;
                    return (
                      <div 
                        key={c.id || index}
                        className={`p-2.5 rounded-xl text-xs transition-all border flex flex-col gap-1 ${
                          isBotMsg 
                            ? 'bg-indigo-950/40 border-indigo-500/30 text-indigo-100 mr-2 sm:mr-6' 
                            : 'bg-[#151522] border-zinc-800/90 text-zinc-200 ml-2 sm:ml-6'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                              isBotMsg ? 'bg-indigo-500 text-white' : 'bg-zinc-700 text-zinc-300'
                            }`}>
                              {isBotMsg ? '🤖' : (c.username ? c.username.charAt(0).toUpperCase() : '👤')}
                            </span>
                            <span className="font-bold text-white hover:text-indigo-300 cursor-pointer" onClick={() => setTalkMessage(`@${c.username} `)}>
                              @{c.username || 'لاعب'}
                            </span>
                            {isBotMsg && (
                              <span className="px-1.5 py-0.2 bg-indigo-500/30 text-indigo-300 text-[9px] rounded font-mono font-bold">
                                BOT
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                            {c.timestamp && (
                              <span>{new Date(c.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                            )}
                            {c.username && !isBotMsg && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleGotoPlayer({ id: c.userId || '', username: c.username || '' })}
                                  className="px-1.5 py-0.5 bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded transition-all text-[9px] font-bold"
                                  title="توجه لهذا المستخدم فوراً"
                                >
                                  📍 توجه إليه
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTalkMessage(`@${c.username} `)}
                                  className="px-1.5 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded transition-all text-[9px]"
                                  title="رد على المستخدم"
                                >
                                  💬 رد
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-xs leading-relaxed break-words font-medium pr-6">
                          {renderMessageContent(c.message)}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Talk Footer inside Chat Window */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2">
                <input
                  type="text"
                  value={talkMessage}
                  onChange={(e) => setTalkMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSendTalk();
                    }
                  }}
                  placeholder="اكتب رسالة للرد المباشر في شات الغرفة..."
                  className="flex-1 px-4 py-2.5 bg-[#181826] border border-zinc-700 focus:border-indigo-500 rounded-xl outline-none text-white text-xs"
                />
                <button
                  type="button"
                  disabled={isSendingTalk || !talkMessage.trim()}
                  onClick={() => handleSendTalk()}
                  className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white font-bold rounded-xl transition-all text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>إرسال وتحدث 🚀</span>
                </button>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* ISOLATED WINDOW 2: LIVE TALK & BROADCAST (نافذة التحدث والبث) */}
          {/* ============================================================ */}
          {(activeTab === 'overview' || activeTab === 'talk') && (
            <div className="bg-[#12121c] border border-purple-500/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
              {/* Window Header */}
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-purple-500/10 text-purple-400 rounded-xl border border-purple-500/20">
                    <Send className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">نافذة التحدث المباشر والإرسال بالألوان (Live Talk Studio)</h4>
                    <p className="text-[11px] text-zinc-400">تحدث بصوت البوت في الغرفة مع تخصيص الألوان والبادئات والإعلانات السريعة</p>
                  </div>
                </div>
              </div>

              {/* Color Presets Picker */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-300">🎨 اختر لون النص المميز للشات:</label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedColor('')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      !selectedColor 
                        ? 'bg-zinc-700 text-white border-zinc-500 shadow-sm' 
                        : 'bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                    }`}
                  >
                    افتراضي (بدون لون)
                  </button>
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setSelectedColor(c.hex)}
                      style={{ backgroundColor: c.bg, color: c.text }}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer border shadow-sm ${
                        selectedColor === c.hex 
                          ? 'scale-105 ring-2 ring-white border-white' 
                          : 'opacity-85 hover:opacity-100 border-transparent'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prefix Tag Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-300">🏷️ بادئة الرسالة (Prefix):</label>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: 'بدون بادئة', val: '' },
                    { label: '👑 المالك:', val: '👑 [المالك]:' },
                    { label: '📢 إعلان:', val: '📢 [إعلان هام]:' },
                    { label: '🤖 البوت:', val: '🤖 [بوت الغرفة]:' },
                    { label: '✨ تنبيه:', val: '✨ [تنبيه]:' },
                    { label: '⚡ مسابقة:', val: '⚡ [مسابقة]:' },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setSelectedPrefix(p.val)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border cursor-pointer ${
                        selectedPrefix === p.val
                          ? 'bg-purple-600 text-white border-purple-400 shadow-sm'
                          : 'bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Text Input with Preview */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={talkMessage}
                    onChange={(e) => setTalkMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendTalk();
                      }
                    }}
                    placeholder="اكتب هنا ما ترغب في أن يتحدث به البوت في شات الغرفة..."
                    className="flex-1 px-4 py-3 bg-[#181826] border border-zinc-700 focus:border-purple-500 rounded-xl outline-none text-white text-sm"
                  />
                  <button
                    type="button"
                    disabled={isSendingTalk || !talkMessage.trim()}
                    onClick={() => handleSendTalk()}
                    className="px-6 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 text-white font-bold rounded-xl transition-all text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg border border-purple-400/30"
                  >
                    <Send className="w-4 h-4" />
                    <span>تحدث الآن 🗣️</span>
                  </button>
                </div>

                {/* Live Preview of formatted chat */}
                {(talkMessage || selectedPrefix) && (
                  <div className="p-2.5 bg-[#0e0e18] border border-zinc-800 rounded-xl text-xs flex items-center gap-2">
                    <span className="text-zinc-500 font-bold">معاينة الرسالة:</span>
                    <span style={{ color: selectedColor ? `#${selectedColor}` : '#ffffff' }} className="font-semibold">
                      {selectedPrefix && `${selectedPrefix} `}{talkMessage || '...'}
                    </span>
                  </div>
                )}
              </div>

              {/* Quick Macro Phrases */}
              <div className="space-y-1.5 pt-2 border-t border-zinc-800/60">
                <label className="text-xs font-bold text-zinc-400">⚡ عبارات ورسائل جاهزة للبث بنقرة واحدة:</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QUICK_PHRASES.map((phrase, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSendTalk(phrase)}
                      className="p-2.5 text-right bg-[#161624] hover:bg-purple-900/30 text-zinc-300 hover:text-white rounded-xl text-xs font-medium transition-all border border-zinc-800 hover:border-purple-500/40 cursor-pointer flex items-center justify-between gap-2 group"
                    >
                      <span className="truncate">{phrase}</span>
                      <Send className="w-3.5 h-3.5 text-zinc-500 group-hover:text-purple-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* ISOLATED WINDOW 3: ROOM PLAYERS & GOTO (المتواجدون والتوجه) */}
          {/* ============================================================ */}
          {(activeTab === 'overview' || activeTab === 'players') && (
            <div className="bg-[#12121c] border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
              {/* Window Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>قائمة لاعبي الغرفة والتوجه السريع (Room Players & Teleport)</span>
                      <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 rounded-full text-xs font-mono font-bold">
                        {players.length} لاعب
                      </span>
                    </h4>
                    <p className="text-[11px] text-zinc-400">توجه لأي مستخدم فوراً، اسحبه لموقع البوت، تحدث معه أو تحكم به</p>
                  </div>
                </div>

                {/* Search player */}
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="بحث عن لاعب بالاسم..."
                    className="w-full pl-3 pr-9 py-2 bg-[#181826] border border-zinc-700 focus:border-emerald-500 rounded-xl outline-none text-white text-xs"
                  />
                </div>
              </div>

              {/* Players Grid / List */}
              {filteredPlayers.length === 0 ? (
                <div className="p-8 text-center bg-[#0a0a12] border border-zinc-800/80 rounded-2xl space-y-2">
                  <Users className="w-8 h-8 text-zinc-700 mx-auto" />
                  <p className="text-xs text-zinc-400">
                    {playerSearch ? "لم يتم العثور على لاعب مطابق للبحث" : "لا يوجد لاعبون متصلون بالغرفة حالياً"}
                  </p>
                  <p className="text-[11px] text-zinc-600">تأكد من تشغيل البوت ودخوله الغرفة بشكل صحيح</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredPlayers.map((player) => {
                    const isBotPlayer = player.isBot || player.username === bot.name;
                    const pos = player.position;
                    const isLoading = actionInProgress?.includes(player.id || player.username);

                    return (
                      <div 
                        key={player.id || player.username}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                          isBotPlayer 
                            ? 'bg-indigo-950/20 border-indigo-500/30' 
                            : 'bg-[#161624] border-zinc-800/80 hover:border-emerald-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                              isBotPlayer ? 'bg-indigo-500 text-white' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}>
                              {isBotPlayer ? '🤖' : player.username.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <h5 className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                                <span>@{player.username}</span>
                                {isBotPlayer && (
                                  <span className="px-1.5 py-0.2 bg-indigo-500/30 text-indigo-300 text-[9px] rounded font-mono">البوت</span>
                                )}
                              </h5>
                              <p className="text-[10px] text-zinc-500 font-mono truncate">
                                {pos ? `X:${pos.x?.toFixed(1)} Y:${pos.y?.toFixed(1)} Z:${pos.z?.toFixed(1)}` : 'الموقع غير محدد'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Player Action Buttons */}
                        {!isBotPlayer && (
                          <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-zinc-800/60">
                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() => handleGotoPlayer(player)}
                              className="px-2 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm"
                              title="توجه لهذا المستخدم مباشرة في الغرفة"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>📍 توجه</span>
                            </button>

                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() => handleTeleportPlayerToBot(player)}
                              className="px-2 py-1.5 bg-amber-600/30 hover:bg-amber-600 text-amber-300 hover:text-white rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border border-amber-500/30"
                              title="اسحب هذا المستخدم إلى موقع البوت"
                            >
                              <Zap className="w-3 h-3" />
                              <span>🧲 اجلب</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setTalkMessage(`@${player.username} `);
                                setActiveTab('talk');
                              }}
                              className="px-2 py-1.5 bg-purple-600/30 hover:bg-purple-600 text-purple-300 hover:text-white rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border border-purple-500/30"
                              title="تحدث مع المستخدم"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>💬 تحدث</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================ */}
          {/* ISOLATED WINDOW 4: DANCE & EMOTES (الرقصات والتفاعلات) */}
          {/* ============================================================ */}
          {(activeTab === 'overview' || activeTab === 'actions') && (
            <div className="bg-[#12121c] border border-pink-500/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
              {/* Window Header */}
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-pink-500/10 text-pink-400 rounded-xl border border-pink-500/20">
                    <Music className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">الرقصات الجماعية وحركات البوت التفاعلية</h4>
                    <p className="text-[11px] text-zinc-400">إطلاق رقصات جماعية لجميع لاعبي الغرفة أو أداء رقصات فردية للبوت</p>
                  </div>
                </div>
              </div>

              {/* Group Dances Actions */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-300">👥 تحكم الرقصات والتفاعلات الجماعية للغرفة كاملة:</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTriggerAction('dance_group')}
                    className="p-3 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 text-white rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span className="text-lg">💃</span>
                    <span>رقص جماعي للكل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTriggerAction('heart_group')}
                    className="p-3 bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-500 hover:to-pink-500 text-white rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span className="text-lg">❤️</span>
                    <span>قلوب جماعية</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTriggerAction('applause_group')}
                    className="p-3 bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-white rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span className="text-lg">👏</span>
                    <span>تصفيق جماعي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTriggerAction('welcome_wave')}
                    className="p-3 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span className="text-lg">👋</span>
                    <span>تحية وترحيب</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTriggerAction('stop_group')}
                    className="p-3 bg-zinc-800 hover:bg-rose-600 text-zinc-300 hover:text-white rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer border border-zinc-700"
                  >
                    <span className="text-lg">🛑</span>
                    <span>إيقاف الرقص للجميع</span>
                  </button>
                </div>
              </div>

              {/* Bot Individual Emotes */}
              <div className="space-y-2 pt-2 border-t border-zinc-800/60">
                <label className="text-xs font-bold text-zinc-400">🤖 رقصات وحركات البوت الفردية:</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {BOT_EMOTES.map((em, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleTriggerAction('dance_group', { emote: em.action })}
                      className="p-2.5 bg-[#161624] hover:bg-pink-900/30 text-zinc-300 hover:text-white rounded-xl text-xs font-semibold transition-all border border-zinc-800 hover:border-pink-500/40 flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="text-base">{em.icon}</span>
                      <span className="text-[11px] truncate w-full text-center">{em.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* ISOLATED WINDOW 5: LIVE GAMES & TRIVIA (الفعاليات والألعاب) */}
          {/* ============================================================ */}
          {(activeTab === 'overview' || activeTab === 'games') && (
            <div className="bg-[#12121c] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
              {/* Window Header */}
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">الفعاليات والمسابقات التفاعلية الحية</h4>
                    <p className="text-[11px] text-zinc-400">تشغيل ألعاب الذكاء، لو خيروك، صراحة، والمسابقات الثقافية في شات الغرفة</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { name: 'مسابقة الأسئلة العامة 🧠', action: 'start_trivia', desc: 'أسئلة ونقاط للشات' },
                  { name: 'لعبة لو خيروك 🤔', action: 'wyr', desc: 'خيارات ممتعة' },
                  { name: 'صندوق صراحة 💌', action: 'start_sarahah', desc: 'رسائل مجهولة' },
                  { name: 'خمن الكلمة 💡', action: 'start_guess', desc: 'حروف مبعثرة' },
                  { name: 'كرسي الاعتراف 🎯', action: 'start_hotseat', desc: 'أسئلة محرجة' },
                  { name: 'الكراسي الموسيقية 🪑', action: 'start_musical_chairs', desc: 'تحدي وسرعة' },
                  { name: 'لعبة القنبلة 💣', action: 'start_bomb', desc: 'تحدي الحساب' },
                  { name: 'نكتة عشوائية 😂', action: 'joke', desc: 'ضحك وفرفشة' },
                ].map((g) => (
                  <button
                    key={g.action}
                    type="button"
                    onClick={() => handleTriggerAction(g.action)}
                    className="p-3 bg-[#161624] hover:bg-amber-900/30 text-zinc-200 hover:text-white rounded-xl text-xs font-bold transition-all border border-zinc-800 hover:border-amber-500/40 flex flex-col items-center text-center gap-1 cursor-pointer shadow-sm"
                  >
                    <span>{g.name}</span>
                    <span className="text-[10px] text-zinc-500">{g.desc}</span>
                  </button>
                ))}
              </div>

              <div className="flex justify-end pt-2 border-t border-zinc-800/60">
                <button
                  type="button"
                  onClick={() => handleTriggerAction('stop_all_games')}
                  className="px-4 py-2 bg-rose-500/20 hover:bg-rose-500 text-rose-400 hover:text-white rounded-xl text-xs font-bold transition-all border border-rose-500/30 flex items-center gap-1.5 cursor-pointer"
                >
                  <span>🛑</span>
                  <span>إيقاف كافة الألعاب والمسابقات فوراً</span>
                </button>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* ISOLATED WINDOW 6: RADIO BROADCAST (راديو وإذاعة الغرفة) */}
          {/* ============================================================ */}
          {(activeTab === 'overview' || activeTab === 'radio') && (
            <div className="bg-[#12121c] border border-cyan-500/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg">
              {/* Window Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-xl border border-cyan-500/20">
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>إذاعة وراديو الغرفة الحية (Live Radio Broadcast)</span>
                      {isRadioPlaying && (
                        <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 rounded-full text-[10px] font-bold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                          قيد البث المباشر
                        </span>
                      )}
                    </h4>
                    <p className="text-[11px] text-zinc-400">بث الموسيقى والأدعية والبرامج الإذاعية في شات الغرفة بصورة دورية وممتعة</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleRadio()}
                  className={`px-5 py-2.5 font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                    isRadioPlaying
                      ? 'bg-rose-500/20 hover:bg-rose-500 hover:text-white text-rose-400 border-rose-500/30'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500/40 shadow-lg'
                  }`}
                >
                  {isRadioPlaying ? (
                    <><span>🛑</span> إيقاف الإذاعة</>
                  ) : (
                    <><span>📻</span> تشغيل الإذاعة الآن</>
                  )}
                </button>
              </div>

              {/* Station Selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-300">اختيار المحطة الإذاعية للبث:</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    "إذاعة روتانا FM 🎵",
                    "إذاعة القرآن الكريم 🕋",
                    "إذاعة MBC FM 📻",
                    "إذاعة بانوراما FM 🌟",
                    "إذاعة ميكس FM 🎸",
                    "شيلات حماسية ⚡",
                    "إذاعة الأغاني الكلاسيكية 🎻",
                    "موسيقى هادئة وراقية 🎹",
                    "لوفي هيب هوب للاسترخاء 🎧"
                  ].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleToggleRadio(st)}
                      className={`p-3 rounded-xl text-xs font-bold transition-all border cursor-pointer text-right flex items-center justify-between ${
                        activeStation === st && isRadioPlaying
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-sm'
                          : 'bg-[#161624] text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
                      }`}
                    >
                      <span>{st}</span>
                      {activeStation === st && isRadioPlaying && (
                        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>

        {/* MODAL FOOTER */}
        <div className="p-4 bg-[#141422] border-t border-zinc-800 flex items-center justify-between shrink-0 text-xs">
          <span className="text-zinc-500 text-[11px]">
            تطبيق التغييرات والأوامر مباشر وفوري على الغرفة عبر البوت <span className="text-indigo-400 font-bold font-mono">({bot.name})</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};
