import React, { useState, useEffect, useRef, useMemo } from "react";
import { 
  Bot as BotIcon, 
  Plus, 
  Terminal, 
  Play, 
  Square, 
  Trash2, 
  Code, 
  ArrowLeft, 
  Sparkles, 
  Layers, 
  Settings, 
  RefreshCw, 
  ExternalLink, 
  X, 
  Check, 
  AlertTriangle,
  BookOpen,
  Info,
  Search,
  Music,
  Copy,
  MapPin,
  Shirt,
  Save,
  Activity,
  Database,
  Wifi,
  ChevronUp,
  Edit3,
  ChevronDown,
  Shield,
  ShieldCheck,
  Zap,
  Download,
  Upload,
  UserX,
  Power,
  Gamepad2,
  Sliders,
  Key,
  Eye,
  EyeOff,
  Home,
  Crown,
  Clock,
  Cpu
} from "lucide-react";
import { Bot } from "./types";
import { emotes, getDefaultCustomEmotesMap } from "./emotes";
import { CATALOG } from "./data/highrise-catalog";
import { BotControlModal } from "./components/BotControlModal";
import { DisableFeaturesModal } from "./components/DisableFeaturesModal";
import { BotLogsModal } from "./components/BotLogsModal";
import { BotOutfitModal } from "./components/BotOutfitModal";
import { BotMakerSection } from "./components/BotMakerSection";
import { BotTjribSection } from "./components/BotTjribSection";
import { buildBotCommandsExport } from "./botCommandsCatalog";

interface BotFeatureCatalogItem {
  id: string;
  title: string;
  category: 'general' | 'games' | 'admin' | 'automation' | 'owner';
  categoryName: string;
  categoryBadgeBg: string;
  commands: string[];
  description: string;
}

// قائمة ألوان خط الشات المتاحة للرسائل في Highrise
const CHAT_COLOR_PRESETS = [
  { name: "أبيض (افتراضي)", hex: "#ffffff", border: "border-zinc-500", bg: "bg-white text-black" },
  { name: "ذهبي فاخر", hex: "#f59e0b", border: "border-amber-500", bg: "bg-amber-500 text-black" },
  { name: "زمردي أخضر", hex: "#10b981", border: "border-emerald-500", bg: "bg-emerald-500 text-white" },
  { name: "بنفسجي ملفت", hex: "#a855f7", border: "border-purple-500", bg: "bg-purple-500 text-white" },
  { name: "سماوي براق", hex: "#06b6d4", border: "border-cyan-500", bg: "bg-cyan-500 text-black" },
  { name: "وردي جذاب", hex: "#ec4899", border: "border-pink-500", bg: "bg-pink-500 text-white" },
  { name: "أحمر ناري", hex: "#ef4444", border: "border-red-500", bg: "bg-red-500 text-white" },
  { name: "برتقالي دافئ", hex: "#f97316", border: "border-orange-500", bg: "bg-orange-500 text-white" },
  { name: "فسفوري مضيء", hex: "#22c55e", border: "border-green-500", bg: "bg-green-500 text-black" },
  { name: "أصفر لامع", hex: "#eab308", border: "border-yellow-500", bg: "bg-yellow-500 text-black" },
];

const BOT_FEATURES_CATALOG: BotFeatureCatalogItem[] = [
  // 💃 GENERAL (الأوامر العامة والرقص)
  { id: "dance", title: "أوامر الرقص الفردي والتكرار", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["1-100", "loop", "توقف", "0"], description: "تشغيل أوامر الرقص بالأرقام والتكرار الحركي المستمر وإيقاف الرقص بالصفر." },
  { id: "duet_dance", title: "الرقص الثنائي والعناق", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["[رقم] @شخص", "دويتو", "عناق", "حضن"], description: "الرقص التفاعلي المزدوج بين لاعبين ومؤثرات العناق والاحتضان." },
  { id: "elevator", title: "المصعد واستعراض الطوابق", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["مصعد", "المصعد", "طوابق"], description: "استعراض دليل وشاشة الطوابق المحفوظة والنقاط الهامة بالغرفة." },
  { id: "warp_teleport", title: "السفر والانتقال الفوري للطوابق", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["[اسم النقطة]", "سفر", "انتقال"], description: "القفز والانتقال المباشر للنقاط الجغرافية والطوابق المحددة." },
  { id: "bot_walk", title: "الحركة والتجول العشوائي للبوت", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["تمشى", "توقف مشي"], description: "تفعيل حركة وتجول البوت التلقائي داخل مساحة الغرفة." },
  { id: "visual_fx", title: "تأثيرات وأضواء الشات البصرية", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["تأثيرات", "تأثيرات_البصرية"], description: "إطلاق المفرقعات الملونة والأضواء الاستعراضية بالغرفة." },
  { id: "my_location", title: "استعراض إحداثيات الموقع", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["!موقع", "موقعي"], description: "إظهار الإحداثيات الدقيقة لموقع وقوف الشخص X, Y, Z." },
  { id: "ping_test", title: "اختبار سرعة السيرفر والبوت", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["!اختبار", "اختبار"], description: "فحص قياس سرعة استجابة البوت ومستويات البنج والذاكرة." },
  { id: "time_makkah", title: "عرض التوقيت المكّي والوقت", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["توقيت", "الوقت", "ساعة"], description: "عرض الساعة والتوقيت المحلي الحقيقي بمدينة مكة المكرمة." },
  { id: "player_count", title: "عرض عدد وقائمة اللاعبين", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["العدد", "اللاعبين"], description: "استعراض عدد الحاضرين وقائمة أسماء المتواجدين حالياً." },
  { id: "help_menu", title: "دليل الأوامر والشرح (!help)", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["الاوامر", "!help", "أوامر"], description: "عرض قائمة وقواعد أوامر البوت المنظمة بالشات." },

  // 🎮 GAMES & ENTERTAINMENT (ألعاب وتسلية)
  { id: "trivia_game", title: "مسابقة الأسئلة والثقافة العامة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["اسئلة", "ابدأ", "ستوب"], description: "طرح أسئلة الثقافة العامة وتتبع الإجابات واختيار المستوى (سهل/متوسط/صعب)." },
  { id: "xo_game", title: "لعبة اكس او (Tic-Tac-Toe)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["اكس او بوت", "اكس او @شخص", "توقف xo"], description: "لعبة إكس أو التفاعلية ضد البوت أو ضد لاعب آخر عبر إحداثيات 1-9." },
  { id: "rock_paper", title: "لعبة حجر ورقة مقص (RPS)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حجر ورقة مقص بوت", "حجر ورقة مقص @شخص", "توقف حجر"], description: "منافسة البوت أو الحضور في لعبة حجر ورقة مقص بالشات والهمس." },
  { id: "wyr_game", title: "لعبة لو خيروك", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["لو خيروك"], description: "المفاضلة والاختيار بين موقفين كوميديين." },
  { id: "jokes", title: "النكات والألغاز الضاحكة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["نكتة", "نكت"], description: "إلقاء نكات طريفة وألغاز كوميدية بالشات العامة." },
  { id: "dice", title: "رمي زهر النرد", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["نرد"], description: "رمي النرد العشوائي والحصول على النتيجة 1-6." },
  { id: "story", title: "أداة سرد القصص المضحكة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["قصة"], description: "حكاية وتأليف قصص مضحكة مخصصة بالمنشن." },
  { id: "poetry", title: "أبيات الشعر والقصائد", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["شعر"], description: "إلقاء واستعراض أبيات شعرية وفصيحة معبرة." },
  { id: "wisdom", title: "الحكم والأمثال العربية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حكمة"], description: "عرض أقوال وحكم ومواعظ عربية قديمة." },
  { id: "fortune_luck", title: "نسب الحظ والجمال والطول", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حظي", "جمالي", "طولي"], description: "حساب نسبة الحظ والجمال والطول التخيلية بالأرقام." },
  { id: "love_calculator", title: "مقياس الحب والقلب الكوميدي", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حب @شخص", "قلب @شخص"], description: "قياس نسبة المحبة والتوافق بين شخصين بالشات." },
  { id: "slap_slay", title: "مؤثرات الأفعال (كف/كفوف/ضرب/صاعقة/قتل)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["كف", "كفوف", "اضرب", "صاعقة", "اقتل"], description: "تنفيذ أفعال كوميدية ومؤثرات ضاحكة أو رقصات كفوف متتالية على اللاعب المستهدف." },
  { id: "diaries", title: "نظام المذكرات الشخصية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["مذكراتي", "أضف مذكرة"], description: "تخزين واستعراض الملاحظات الشخصية بحساب اللاعب." },

  // 🛡️ ADMIN & PROTECTION (إشراف وحماية)
  { id: "pull_teleport", title: "سحب وجلب واستدعاء اللاعبين وتوجه البوت", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["سحب", "اجلب", "انتقل", "هات", "تبديل", "توجه"], description: "سحب وجلب أي لاعب لموقعك أو الانتقال إليه أو توجه البوت لموقعه فوراً." },
  { id: "kick_ban_mute", title: "أوامر الطرد والحظر والكتم والسجن", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["طرد", "حظر", "كتم", "سجن"], description: "تطبيق عقوبات الطرد والحظر والكتم على المخالفين." },
  { id: "jail_punish", title: "أمر عاقب وسجن الرقص الإجباري", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["عاقب", "تحرير", "حرر"], description: "نقل اللاعب لزنزانة العقاب وإجباره على الرقص المستمر." },
  { id: "sky_jail_2", title: "سجن الفضاء وتثبيت الكاميرا", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["سجن 2"], description: "رفع الشخص لأعلى نقطة بالسماء وقفل زاوية رؤيته." },
  { id: "vip_floor", title: "منطقة وطابق الـ VIP المحمي", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["تعيين نقطة vip", "ذهاب vip"], description: "تحديد وطرد الدخلاء غير المصرح لهم من طابق الـ VIP." },
  { id: "super_protection", title: "الحماية القصوى وإتاحة الأوامر للأدمن", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["حماية_قصوى", "لا_حماية", "اتاحة اوامر", "لا اتاحة"], description: "منع السحب أو الطرد أو التحكم بالنظام، مع صلاحية الأدمن الروحي لفتح أو قفل الأوامر ضده." },
  { id: "save_warp_point", title: "حفظ وتعيين طوابق المصعد", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["هنا", "مسح"], description: "إضافة أو تعديل نقاط انتقال المصعد بالطوابق." },
  { id: "room_announcement", title: "الإعلان الإداري الملفت", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["اعلان [النص]"], description: "بث إعلان إداري ممتد وملفت لجميع المتواجدين." },
  { id: "whisper_repeat", title: "تكرار الكلام والهمس", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["كرر", "توقف كرر", "تحدث"], description: "جعل البوت يكرر الهمس الصادر من المشرف بالشات." },
  { id: "group_actions", title: "المؤثرات الجماعية (حب/كف/انفجار)", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["حب جماعي", "كف جماعي", "انفجار"], description: "تطبيق الأفعال والمؤثرات الضخمة على كافة الموجودين." },
  { id: "follow_player", title: "تتبع وملاحقة اللاعبين", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["اتبعني", "لا تتبعني"], description: "جعل البوت يرافق ويمشي خلف الشخص المنسق." },
  { id: "mass_dance_stop", title: "ترقيص وإيقاف الجميع", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["رقصوا", "كفوا", "تسسوا"], description: "إجبار كافة الحضور على الرقص أو إيقاف حركتهم فوراً." },
  { id: "silent_mode", title: "الوضع الصامت للبوت", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["وضع صامت", "لا وضع صامت"], description: "كتم ردود البوت في الشات العامة لتجنب الإزعاج." },
  { id: "room_code_lock", title: "قفل الغرفة بكود مرور", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["كود_الغرفة"], description: "تجميد حركة القادمين حتى إدخال رمز المرور بالخاص." },
  { id: "dimension_movement", title: "تحريكات الارتفاع والأبعاد", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["صعود", "تحت", "يمين", "يسار"], description: "رفع وتعديل موقع وقوف المشرف في أبعاد الهواء." },

  // ⚙️ AUTOMATION (تلقائية وأنظمة)
  { id: "welcome_service", title: "نظام الترحيب التلقائي بالأعضاء", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["ترحيب تلقائي"], description: "إرسال عبارات الترحيب الملونة فور دخول أي شخص القاعة." },
  { id: "goodbye_service", title: "نظام التوديع التلقائي عند الخروج", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["توديع تلقائي"], description: "إرسال رسائل توديع لطيفة عند مغادرة اللاعب للغرفة." },
  { id: "auto_kick_service", title: "أداة الطرد التلقائي للمزعجين", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["طرد تلقائي"], description: "طرد الأشخاص المحظورين تلقائياً عند دخولهم دون تدخل." },
  { id: "fetch_shortcuts_service", title: "أداة اختصارات أمر (اجلب/سحب)", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["اختصارات اجلب"], description: "جلب الأشخاص بمجرد كتابة اسمهم المختصر بالشات." },
  { id: "radio_music_service", title: "تشغيل أداة الراديو والصوتيات", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["تشغيل راديو", "توقف راديو"], description: "بث قنوات الأثير والموسيقى الهادئة بالغرفة." },

  // 👑 OWNER (المالك والمطور)
  { id: "enable_disable_bot", title: "تفعيل وتعطيل البوت بالكامل", category: "owner", categoryName: "المالك والمطور 👑", categoryBadgeBg: "bg-rose-500/20 text-rose-300 border-rose-500/30", commands: ["تفعيل البوت", "تعطيل البوت"], description: "إيقاف أو تفعيل استجابة البوت بالكامل مؤقتاً." },
  { id: "freeze_bot", title: "تثبيت موقع البوت وحركته", category: "owner", categoryName: "المالك والمطور 👑", categoryBadgeBg: "bg-rose-500/20 text-rose-300 border-rose-500/30", commands: ["تثبيت البوت", "إلغاء التثبيت"], description: "تثبيت موقع البوت ومنع حركته أو سحبه من قِبل الآخرين." }
];

export default function App() {
  const [view, setView] = useState<'lobby' | 'create' | 'manage' | 'editor' | 'emotes' | 'bot_maker' | 'bot_tjrib'>('lobby');
  const [bots, setBots] = useState<Bot[]>([]);
  const [selectedBot, setSelectedBot] = useState<Bot | null>(null);
  const [editorCode, setEditorCode] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [editorRightTab, setEditorRightTab] = useState<'logs' | 'docs'>('logs');
  
  // Form States
  const [formName, setFormName] = useState<string>("");
  const [formRealName, setFormRealName] = useState<string>("");
  const [formToken, setFormToken] = useState<string>("");
  const [formUrl, setFormUrl] = useState<string>("");
  const [formError, setFormError] = useState<string>("");

  // Edit Bot Names States
  const [showEditNameModal, setShowEditNameModal] = useState<boolean>(false);
  const [editNameBot, setEditNameBot] = useState<Bot | null>(null);
  const [editFakeName, setEditFakeName] = useState<string>("");
  const [editRealName, setEditRealName] = useState<string>("");
  const [refreshingBotInfoId, setRefreshingBotInfoId] = useState<string | null>(null);
  const [isRefreshingAllInfo, setIsRefreshingAllInfo] = useState<boolean>(false);

  // Change Room States
  const [showRoomChangeModal, setShowRoomChangeModal] = useState<boolean>(false);
  const [roomChangeBotId, setRoomChangeBotId] = useState<string | null>(null);
  const [roomChangeUrl, setRoomChangeUrl] = useState<string>("");
  const [roomChangeError, setRoomChangeError] = useState<string>("");

  // Token Change States
  const [showTokenChangeModal, setShowTokenChangeModal] = useState<boolean>(false);
  const [tokenChangeBot, setTokenChangeBot] = useState<Bot | null>(null);
  const [tokenChangeValue, setTokenChangeValue] = useState<string>("");
  const [showTokenSecret, setShowTokenSecret] = useState<boolean>(false);
  const [tokenChangeError, setTokenChangeError] = useState<string>("");
  const [isSavingToken, setIsSavingToken] = useState<boolean>(false);

  // Multi-Bot 100+ Harmony & Guide Modal State
  const [showMultiBotModal, setShowMultiBotModal] = useState<boolean>(false);

  // Quick Programming & Owner Configuration States
  const [showQuickProgModal, setShowQuickProgModal] = useState<boolean>(false);
  const [showVipModal, setShowVipModal] = useState<boolean>(false);
  const [vipModalBot, setVipModalBot] = useState<Bot | null>(null);
  const [quickProgBot, setQuickProgBot] = useState<Bot | null>(null);
  const [quickProgOwner, setQuickProgOwner] = useState<string>("");
  const [quickProgWebhookUrl, setQuickProgWebhookUrl] = useState<string>("");
  const [quickProgFeatures, setQuickProgFeatures] = useState<Record<string, boolean>>({
    welcome: true,
    goodbye: true,
    periodic: true,
    trivia: true,
    joke: true,
    wyr: true,
    time: true,
    fortune: true,
    emotes: true,
    warp: true,
    jail: true,
    bot_dance_loop: true,
    slap_feature: true,
    quickProgEnabled: true,
    quickProgAlongside: true
  });

  // Bot Customizer & Control states
  const [customData, setCustomData] = useState<any>(null);
  const [customDataLoading, setCustomDataLoading] = useState<boolean>(false);
  const [activeConfigTab, setActiveConfigTab] = useState<string>("control");

  // Fetch Shortcuts Manager States
  const [showFetchShortcutsModal, setShowFetchShortcutsModal] = useState<boolean>(false);
  const [fetchShortcutsBot, setFetchShortcutsBot] = useState<Bot | null>(null);
  const [fsAliasInput, setFsAliasInput] = useState<string>("");
  const [fsUsernameInput, setFsUsernameInput] = useState<string>("");
  const [fsEditingAlias, setFsEditingAlias] = useState<string | null>(null);
  const [fsSaving, setFsSaving] = useState<boolean>(false);

  // Targeted & General Welcome & Goodbye & Periodic Announcements States
  const [showWelcomesModal, setShowWelcomesModal] = useState<boolean>(false);
  const [welcomesBot, setWelcomesBot] = useState<Bot | null>(null);
  const [welcomesModalTab, setWelcomesModalTab] = useState<'welcomes' | 'goodbyes' | 'targeted' | 'periodic' | 'settings'>('welcomes');
  const [generalWelcomesList, setGeneralWelcomesList] = useState<string[]>([]);
  const [generalGoodbyesList, setGeneralGoodbyesList] = useState<string[]>([]);
  const [generalPeriodicList, setGeneralPeriodicList] = useState<string[]>([]);
  const [newGeneralWelcomeText, setNewGeneralWelcomeText] = useState<string>('');
  const [newGeneralGoodbyeText, setNewGeneralGoodbyeText] = useState<string>('');
  const [newGeneralPeriodicText, setNewGeneralPeriodicText] = useState<string>('');
  const [editingGeneralWelcomeIndex, setEditingGeneralWelcomeIndex] = useState<number | null>(null);
  const [editingGeneralWelcomeText, setEditingGeneralWelcomeText] = useState<string>('');
  const [editingGeneralGoodbyeIndex, setEditingGeneralGoodbyeIndex] = useState<number | null>(null);
  const [editingGeneralGoodbyeText, setEditingGeneralGoodbyeText] = useState<string>('');
  const [editingGeneralPeriodicIndex, setEditingGeneralPeriodicIndex] = useState<number | null>(null);
  const [editingGeneralPeriodicText, setEditingGeneralPeriodicText] = useState<string>('');
  const [isBroadcastingTest, setIsBroadcastingTest] = useState<boolean>(false);
  const [targetedWelcomesList, setTargetedWelcomesList] = useState<Array<{
    id: string;
    type: 'welcome' | 'goodbye';
    target: 'everyone' | 'admin' | 'owner' | 'user';
    username?: string;
    text: string;
  }>>([]);
  const [newTwType, setNewTwType] = useState<'welcome' | 'goodbye'>('welcome');
  const [newTwTarget, setNewTwTarget] = useState<'everyone' | 'admin' | 'owner' | 'user'>('everyone');
  const [newTwUsername, setNewTwUsername] = useState<string>('');
  const [newTwText, setNewTwText] = useState<string>('');
  const [twSaving, setTwSaving] = useState<boolean>(false);

  // Secondary Admin & Protections Modal States
  const [showSecAdminModal, setShowSecAdminModal] = useState<boolean>(false);
  const [secAdminBot, setSecAdminBot] = useState<Bot | null>(null);
  const [secAdminInputId, setSecAdminInputId] = useState<string>("");
  const [secAdminInputNote, setSecAdminInputNote] = useState<string>("");
  const [vipInputId, setVipInputId] = useState<string>("");
  const [protectionInputId, setProtectionInputId] = useState<string>("");
  const [secAdminTab, setSecAdminTab] = useState<"admins" | "vips" | "protection">("admins");

  // Auto-Kick & Blacklist Modal States
  const [showAutoKickModal, setShowAutoKickModal] = useState<boolean>(false);
  const [autoKickBot, setAutoKickBot] = useState<Bot | null>(null);
  const [autoKickInputUser, setAutoKickInputUser] = useState<string>("");
  const [autoKickInputReason, setAutoKickInputReason] = useState<string>("");

  // Disable Features & Commands Manager States
  const [showDisableFeaturesModal, setShowDisableFeaturesModal] = useState<boolean>(false);
  const [disableFeaturesBot, setDisableFeaturesBot] = useState<Bot | null>(null);

  // Live Bot Control Tool Modal States
  const [showBotControlModal, setShowBotControlModal] = useState<boolean>(false);
  const [showLogsModal, setShowLogsModal] = useState<boolean>(false);
  const [logsModalBot, setLogsModalBot] = useState<Bot | null>(null);
  const [showOutfitModal, setShowOutfitModal] = useState<boolean>(false);
  const [outfitModalBot, setOutfitModalBot] = useState<Bot | null>(null);
  const [botToDelete, setBotToDelete] = useState<Bot | null>(null);
  const [isDeletingBot, setIsDeletingBot] = useState<boolean>(false);
  const [controlBot, setControlBot] = useState<Bot | null>(null);
  const [disabledFeaturesMap, setDisabledFeaturesMap] = useState<Record<string, boolean>>({});
  const [featureSearchQuery, setFeatureSearchQuery] = useState<string>("");
  const [featureCategoryTab, setFeatureCategoryTab] = useState<string>("all");
  const [featureStatusFilter, setFeatureStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [featureSaving, setFeatureSaving] = useState<boolean>(false);
  const [featureEditMode, setFeatureEditMode] = useState<boolean>(false);

  // Data Sync & Cloning states
  const [showDataSyncModal, setShowDataSyncModal] = useState<boolean>(false);
  const [syncSourceBotId, setSyncSourceBotId] = useState<string>("");
  const [syncTargetType, setSyncTargetType] = useState<"all" | "selected">("all");
  const [syncSelectedTargetIds, setSyncSelectedTargetIds] = useState<string[]>([]);
  const [syncOptions, setSyncOptions] = useState<{
    emotes: boolean;
    warps: boolean;
    vips: boolean;
    secAdmins: boolean;
    welcomes: boolean;
    goodbyes: boolean;
    targetedWelcomes: boolean;
    shortcuts: boolean;
    roles: boolean;
    protection: boolean;
    commands: boolean;
    danceLimit: boolean;
    autoKick: boolean;
  }>({
    emotes: true,
    warps: true,
    vips: true,
    secAdmins: true,
    welcomes: true,
    goodbyes: true,
    targetedWelcomes: true,
    shortcuts: true,
    roles: true,
    protection: true,
    commands: true,
    danceLimit: true,
    autoKick: true
  });
  const [isSyncingData, setIsSyncingData] = useState<boolean>(false);
  const [vaultSummary, setVaultSummary] = useState<any[]>([]);
  const [sourceBotDataPreview, setSourceBotDataPreview] = useState<any>(null);
  
  // Form states for individual tabs
  const [newWelcomeMsg, setNewWelcomeMsg] = useState<string>("");
  const [newGoodbyeMsg, setNewGoodbyeMsg] = useState<string>("");
  const [newPeriodicMsg, setNewPeriodicMsg] = useState<string>("");
  const [activeMessageSubTab, setActiveMessageSubTab] = useState<"welcome" | "goodbye" | "periodic">("welcome");
  const [editingMsgIndex, setEditingMsgIndex] = useState<number | null>(null);
  const [editingMsgText, setEditingMsgText] = useState<string>("");

  const [botHomeX, setBotHomeX] = useState<string>("0");
  const [botHomeY, setBotHomeY] = useState<string>("0");
  const [botHomeZ, setBotHomeZ] = useState<string>("0");
  const [botHomeFacing, setBotHomeFacing] = useState<string>("FrontRight");

  const [newAdminUsername, setNewAdminUsername] = useState<string>("");
  const [newAdminRole, setNewAdminRole] = useState<string>("mod");
  
  const [newWarpName, setNewWarpName] = useState<string>("");
  const [newWarpX, setNewWarpX] = useState<string>("0");
  const [newWarpY, setNewWarpY] = useState<string>("0");
  const [newWarpZ, setNewWarpZ] = useState<string>("0");
  const [newWarpFacing, setNewWarpFacing] = useState<string>("FrontRight");
  const [newWarpPerm, setNewWarpPerm] = useState<string>("a");
  
  const [broadcastText, setBroadcastText] = useState<string>("");
  const [vipAnnouncementText, setVipAnnouncementText] = useState<string>("");
  const [vipAnnouncementType, setVipAnnouncementType] = useState<"chat" | "whisper">("chat");
  const [liveTriviaLevel, setLiveTriviaLevel] = useState<string>("سهل");

  const fetchVaultSummary = async () => {
    try {
      const res = await fetch("/api/bots/vault/summary");
      if (res.ok) {
        const data = await res.json();
        setVaultSummary(data.summary || []);
      }
    } catch (e) {}
  };

  const handleSelectSyncSource = async (botId: string) => {
    setSyncSourceBotId(botId);
    if (!botId) {
      setSourceBotDataPreview(null);
      return;
    }
    try {
      const res = await fetch(`/api/bots/${botId}/data`);
      if (res.ok) {
        const d = await res.json();
        setSourceBotDataPreview(d);
      }
    } catch (e) {}
  };

  const handleExecuteSync = async () => {
    if (!syncSourceBotId) {
      showToast("يرجى اختيار البوت المصدري لنسخ الإعدادات منه!", "error");
      return;
    }
    setIsSyncingData(true);
    try {
      const targetIds = syncTargetType === "all" ? [] : syncSelectedTargetIds;
      const res = await fetch("/api/bots/merge-from-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceBotId: syncSourceBotId,
          targetBotIds: targetIds,
          options: syncOptions
        })
      });
      if (res.ok) {
        const resData = await res.json();
        showToast(`✨ تم استنساخ ونقل كافة الإعدادات والبيانات بنجاح إلى (${resData.count}) بوت! تم تحديث البوتات فورياً.`, "success");
        setShowDataSyncModal(false);
        fetchBots();
      } else {
        showToast("فشل استنساخ البيانات.", "error");
      }
    } catch (e) {
      showToast("خطأ أثناء استنساخ البيانات من السيرفر.", "error");
    } finally {
      setIsSyncingData(false);
    }
  };

  const openWelcomesModal = async (bot: Bot) => {
    setWelcomesBot(bot);
    setQuickProgBot(bot);
    setWelcomesModalTab('welcomes');
    setGeneralWelcomesList([]);
    setGeneralGoodbyesList([]);
    setGeneralPeriodicList([]);
    setTargetedWelcomesList([]);
    setNewGeneralWelcomeText('');
    setNewGeneralGoodbyeText('');
    setNewGeneralPeriodicText('');
    setEditingGeneralWelcomeIndex(null);
    setEditingGeneralGoodbyeIndex(null);
    setEditingGeneralPeriodicIndex(null);
    setNewTwText('');
    setNewTwUsername('');
    setShowWelcomesModal(true);
    setCustomDataLoading(true);
    try {
      const res = await fetch(`/api/bots/${bot.id}/data`);
      if (res.ok) {
        const data = await res.json();
        setCustomData(data);
        if (Array.isArray(data.welcomes)) {
          setGeneralWelcomesList(data.welcomes);
        } else {
          setGeneralWelcomesList(["<#FFFFFF>𝑾<#F2F2F2>𝒆<#E5E5E5>𝒍<#D8D8D8>𝒄<#CCCCCC>𝒐<#BFBFBF>𝒎<#B3B3B3>𝒆 <#A6A6A6>𝒕<#999999>𝒐 <#8C8C8C>𝒕<#808080>𝒉<#737373>𝒆 <#666666>𝒓<#595959>𝒐<#4D4D4D>𝒐<#404040>𝒎 @username ✨"]);
        }
        if (Array.isArray(data.goodbyes)) {
          setGeneralGoodbyesList(data.goodbyes);
        } else {
          setGeneralGoodbyesList(["<#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @username"]);
        }
        if (Array.isArray(data.periodic_messages)) {
          setGeneralPeriodicList(data.periodic_messages);
        } else {
          setGeneralPeriodicList([
            "أهلاً بكم جميعاً في غرفتنا! استمتعوا بوقتكم 🌟",
            "هل تبحث عن متعة؟ اكتب 'لو خيروك' أو 'ابدا' لبدء المسابقة التفاعلية! 🎮"
          ]);
        }
        if (Array.isArray(data.targeted_welcomes)) {
          setTargetedWelcomesList(data.targeted_welcomes);
        } else {
          setTargetedWelcomesList([]);
        }
      }
    } catch (e) {
      showToast("تعذر جلب بيانات الترحيبات من السيرفر", "error");
    } finally {
      setCustomDataLoading(false);
    }
  };

  const handleSaveWelcomesModal = async () => {
    if (!welcomesBot) return;
    setTwSaving(true);
    try {
      let currentServerData: any = {};
      try {
        const fetchRes = await fetch(`/api/bots/${welcomesBot.id}/data`);
        if (fetchRes.ok) {
          currentServerData = await fetchRes.json();
        }
      } catch (e) {}

      const updatedData = {
        ...currentServerData,
        ...(customData || {}),
        welcomes: generalWelcomesList,
        goodbyes: generalGoodbyesList,
        targeted_welcomes: targetedWelcomesList,
        periodic_messages: generalPeriodicList,
        periodic_messages_enabled: customData?.periodic_messages_enabled === true,
        periodic_interval_minutes: typeof customData?.periodic_interval_minutes === 'number' ? customData.periodic_interval_minutes : 4,
        periodic_interval: (typeof customData?.periodic_interval_minutes === 'number' ? customData.periodic_interval_minutes : 4) * 60000,
        periodic_color: customData?.periodic_color || "#06b6d4",
        welcome_enabled: customData?.welcome_enabled !== false,
        goodbyes_enabled: customData?.goodbyes_enabled !== false,
        welcome_mention: customData?.welcome_mention !== false,
        welcome_delay: typeof customData?.welcome_delay === 'number' ? customData?.welcome_delay : 3.5,
        welcome_color: customData?.welcome_color || "#f59e0b",
        goodbye_color: customData?.goodbye_color || "#ec4899"
      };

      const res = await fetch(`/api/bots/${welcomesBot.id}/data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedData)
      });

      if (res.ok) {
        setCustomData(updatedData);
        showToast(`✨ تم حفظ وتطبيق ترحيبات وإعلانات (${welcomesBot.name}) بنجاح!`, "success");
        setShowWelcomesModal(false);
        setWelcomesBot(null);
      } else {
        showToast("فشل حفظ التغييرات للسيرفر", "error");
      }
    } catch (e) {
      showToast("حدث خطأ أثناء الاتصال بالسيرفر", "error");
    } finally {
      setTwSaving(false);
    }
  };

  const handleSendTestPeriodicMessage = async (msg: string) => {
    const targetBot = welcomesBot || selectedBot || quickProgBot;
    if (!targetBot) {
      showToast("يرجى اختيار بوت أولاً", "error");
      return;
    }
    if (!msg || !msg.trim()) {
      showToast("يرجى كتابة نص الرسالة أولاً", "error");
      return;
    }
    setIsBroadcastingTest(true);
    try {
      const color = customData?.periodic_color || "#06b6d4";
      let coloredMsg = msg.trim();
      if (color && !coloredMsg.startsWith("<#")) {
        coloredMsg = `<${color}>${coloredMsg}`;
      }
      const res = await fetch(`/api/bots/${targetBot.id}/send-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: coloredMsg })
      });
      if (res.ok) {
        showToast("📣 تم بث الرسالة الإعلانية بنجاح في شات الغرفة الآن!", "success");
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "تعذر إرسال الرسالة، تأكد من تشغيل البوت في الغرفة", "error");
      }
    } catch (e) {
      showToast("حدث خطأ أثناء إرسال الرسالة للشات", "error");
    } finally {
      setIsBroadcastingTest(false);
    }
  };

  const handleResetBotWelcomesToCleanDefault = () => {
    if (!welcomesBot) return;
    const cleanWelcomes = ["<#FFFFFF>𝑾<#F2F2F2>𝒆<#E5E5E5>𝒍<#D8D8D8>𝒄<#CCCCCC>𝒐<#BFBFBF>𝒎<#B3B3B3>𝒆 <#A6A6A6>𝒕<#999999>𝒐 <#8C8C8C>𝒕<#808080>𝒉<#737373>𝒆 <#666666>𝒓<#595959>𝒐<#4D4D4D>𝒐<#404040>𝒎 @username ✨"];
    const cleanGoodbyes = ["<#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @username"];
    const cleanPeriodic = [
      "أهلاً بكم جميعاً في غرفتنا! استمتعوا بوقتكم 🌟",
      "هل تبحث عن متعة؟ اكتب 'لو خيروك' أو 'ابدا' لبدء المسابقة التفاعلية! 🎮"
    ];
    const cleanTargeted: any[] = [];
    setGeneralWelcomesList(cleanWelcomes);
    setGeneralGoodbyesList(cleanGoodbyes);
    setGeneralPeriodicList(cleanPeriodic);
    setTargetedWelcomesList(cleanTargeted);
    if (customData) {
      setCustomData({
        ...customData,
        welcomes: cleanWelcomes,
        goodbyes: cleanGoodbyes,
        periodic_messages: cleanPeriodic,
        targeted_welcomes: cleanTargeted,
        welcome_enabled: true,
        goodbyes_enabled: true,
        periodic_messages_enabled: true,
        periodic_interval_minutes: 4,
        periodic_color: "#06b6d4",
        welcome_mention: true,
        welcome_delay: 3.5
      });
    }
    showToast("🧹 تم تنظيف الرسائل وإعادتها للوضع النظيف! اضغط 'حفظ وتطبيق الترحيبات' بالأسفل لتأكيد الحفظ على السيرفر.", "success");
  };

  const fetchBotConfigData = async (botId: string) => {
    setCustomDataLoading(true);
    setCustomData(null);
    try {
      const res = await fetch(`/api/bots/${botId}/data`);
      if (res.ok) {
        const data = await res.json();
        setCustomData(data);
        if (data.disabled_features) {
          let map: Record<string, boolean> = {};
          if (Array.isArray(data.disabled_features)) {
            data.disabled_features.forEach((k: string) => { map[k] = true; });
          } else if (typeof data.disabled_features === 'object') {
            map = { ...data.disabled_features };
          }
          setDisabledFeaturesMap(map);
        } else {
          setDisabledFeaturesMap({});
        }
        if (Array.isArray(data.welcomes)) {
          setGeneralWelcomesList(data.welcomes);
        } else {
          setGeneralWelcomesList(["<#FFFFFF>𝑾<#F2F2F2>𝒆<#E5E5E5>𝒍<#D8D8D8>𝒄<#CCCCCC>𝒐<#BFBFBF>𝒎<#B3B3B3>𝒆 <#A6A6A6>𝒕<#999999>𝒐 <#8C8C8C>𝒕<#808080>𝒉<#737373>𝒆 <#666666>𝒓<#595959>𝒐<#4D4D4D>𝒐<#404040>𝒎 @username ✨"]);
        }
        if (Array.isArray(data.goodbyes)) {
          setGeneralGoodbyesList(data.goodbyes);
        } else {
          setGeneralGoodbyesList(["<#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @username"]);
        }
        if (Array.isArray(data.targeted_welcomes)) {
          setTargetedWelcomesList(data.targeted_welcomes);
        } else {
          setTargetedWelcomesList([]);
        }
        if (data.vip_join_announcement) {
          if (data.vip_join_announcement.message) {
            setVipAnnouncementText(data.vip_join_announcement.message);
          }
          if (data.vip_join_announcement.type) {
            setVipAnnouncementType(data.vip_join_announcement.type as "chat" | "whisper");
          }
        }
        const savedPos = data.last_position || data.botHome || data.saved_position || data.fixed_position;
        if (savedPos) {
          setBotHomeX(String(savedPos.x !== undefined ? savedPos.x : 0));
          setBotHomeY(String(savedPos.y !== undefined ? savedPos.y : 0));
          setBotHomeZ(String(savedPos.z !== undefined ? savedPos.z : 0));
          setBotHomeFacing(savedPos.facing || "FrontRight");
        } else {
          setBotHomeX("0");
          setBotHomeY("0");
          setBotHomeZ("0");
          setBotHomeFacing("FrontRight");
        }
        return data;
      } else {
        showToast("خطأ في جلب بيانات البوت المخصصة", "error");
      }
    } catch (e) {
      showToast("تعذر جلب بيانات الميزات من السيرفر", "error");
    } finally {
      setCustomDataLoading(false);
    }
  };

  const saveBotConfigData = async (updated: any) => {
    if (!quickProgBot) return;
    setIsLoading(true);
    try {
      let currentServerData = {};
      try {
        const fetchRes = await fetch(`/api/bots/${quickProgBot.id}/data`);
        if (fetchRes.ok) {
          currentServerData = await fetchRes.json();
        }
      } catch (e) {}

      const mergedData = {
        ...currentServerData,
        ...updated
      };

      const res = await fetch(`/api/bots/${quickProgBot.id}/data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mergedData)
      });
      if (res.ok) {
        setCustomData(mergedData);
        showToast("✨ تم حفظ وتطبيق الإعدادات المخصصة على البوت بنجاح! تم تشغيل البوت بالخيارات الجديدة تلقائياً.");
      } else {
        showToast("فشل حفظ إعدادات البوت المخصصة", "error");
      }
    } catch (e) {
      showToast("خطأ في الاتصال بالخادم لحفظ الإعدادات", "error");
    } finally {
      setIsLoading(false);
    }
  };

  // State variables for Comprehensive Health Check
  const [healthLogs, setHealthLogs] = useState<{name: string, status: 'pass' | 'fail' | 'warn' | 'info', desc: string}[]>([]);
  const [isCheckingHealth, setIsCheckingHealth] = useState<boolean>(false);
  const [healthScore, setHealthScore] = useState<number>(100);

  // Comprehensive Commands & Bot Health Check Function
  const runCommandsHealthCheck = async () => {
    if (!quickProgBot) return;
    setIsCheckingHealth(true);
    setHealthLogs([]);
    
    // Stagger slightly for a professional diagnostics diagnostic feeling
    await new Promise(resolve => setTimeout(resolve, 800));

    const logs: {name: string, status: 'pass' | 'fail' | 'warn' | 'info', desc: string}[] = [];
    let score = 100;

    // 1. Bot Uptime / Connection status check
    if (quickProgBot.status !== 'Running') {
      logs.push({
        name: "حالة تشغيل البوت (Bot Process Uptime)",
        status: "fail",
        desc: "🔴 البوت متوقف أو يعاني من خطأ اتصال بالخادم. لن تتمكن من تشغيل الأوامر بالكامل في الغرفة إلا بعد بدء البوت من لوحة التحكم."
      });
      score -= 30;
    } else {
      logs.push({
        name: "حالة تشغيل البوت (Bot Process Uptime)",
        status: "pass",
        desc: "🟢 عملية البوت البرمجية نشطة وتعمل على خوادم الاستضافة بأمان واستقرار."
      });
    }

    // 2. Token & Room Credentials
    if (!quickProgBot.token || quickProgBot.token.trim() === "") {
      logs.push({
        name: "رمز الاتصال الفني (Bot Token)",
        status: "fail",
        desc: "🔴 رمز البوت (Token) مفقود أو فارغ! من المستحيل ربط البوت بحساب اللعبة دون التوكن."
      });
      score -= 50;
    } else if (quickProgBot.token.length < 20) {
      logs.push({
        name: "رمز الاتصال الفني (Bot Token)",
        status: "warn",
        desc: "🟡 رمز البوت يبدو قصيراً جداً بشكل غير مألوف. يرجى التأكد من نسخه بالكامل من موقع المطورين الرسمي للعبة."
      });
      score -= 10;
    } else {
      logs.push({
        name: "رمز الاتصال الفني (Bot Token)",
        status: "pass",
        desc: "🟢 تم توفير رمز اتصال فني آمن ومشفر متوافق مع معايير Highrise."
      });
    }

    if (!quickProgBot.roomId || quickProgBot.roomId.trim() === "") {
      logs.push({
        name: "معرف الغرفة (Room ID / Link)",
        status: "fail",
        desc: "🔴 لم يتم تحديد معرف الغرفة بشكل صحيح. لن يتمكن البوت من معرفة أي غرفة يتوجب عليه الدخول إليها."
      });
      score -= 50;
    } else {
      logs.push({
        name: "معرف الغرفة (Room ID / Link)",
        status: "pass",
        desc: `🟢 الغرفة المستهدفة مبرمجة وجاهزة للاتصال. معرف الغرفة: ${quickProgBot.roomId}`
      });
    }

    // 3. IPC Connection & Responsiveness Test
    if (quickProgBot.status === 'Running') {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        
        const ipcRes = await fetch(`/api/bots/${quickProgBot.id}/room-players`, { signal: controller.signal });
        clearTimeout(timeoutId);
        
        if (ipcRes.ok) {
          logs.push({
            name: "قناة التواصل الداخلي (IPC Responsiveness)",
            status: "pass",
            desc: "🟢 استجابة اتصال IPC بين خادم الويب وعملية البوت سريعة وممتازة."
          });
        } else {
          logs.push({
            name: "قناة التواصل الداخلي (IPC Responsiveness)",
            status: "warn",
            desc: "🟡 قناة اتصال IPC استجابت ببطء أو أرجعت خطأً مؤقتاً. قد يكون البوت مشغولاً بمعالجة رقصة أو تحميل بيانات من اللعبة."
          });
          score -= 15;
        }
      } catch (err) {
        logs.push({
          name: "قناة التواصل الداخلي (IPC Responsiveness)",
          status: "fail",
          desc: "🔴 فشل اختبار اتصال الـ IPC! البوت نشط كعملية لكنه لا يستجيب لطلبات التحكم المباشرة. يرجى التحقق من لوحة المطورين الخاصة باللعبة."
        });
        score -= 25;
      }
    } else {
      logs.push({
        name: "قناة التواصل الداخلي (IPC Responsiveness)",
        status: "info",
        desc: "⚪ تم تخطي فحص اتصال الـ IPC الفعلي لعدم تشغيل البوت حالياً."
      });
    }

    // 4. Commands Keyword Analysis (Duplicates, Empty values, Formatting, Feature linkages)
    const defaultCommandsMap: Record<string, string> = {
      kick: "طرد",
      ban: "حظر",
      mute: "كتم",
      jail: "سجن",
      warp: "انتقل",
      get: "اجلب",
      swap: "تبديل",
      allHere: "الجميع_هنا",
      room67: "67",
      danceGroup: "رقصوا",
      danceZone: "تعيين منطقة رقص",
      deleteDanceZone: "حذف منطقة رقص",
      stop: "كفوا",
      silent: "تسسوا",
      saveHome: "احفظ",
      myPosition: "!موقع",
      test: "!اختبار",
      startTrivia: "ابدا",
      heartAll: "قلب",
      joke: "نكتة",
      wyr: "لو خيروك",
      fortune: "حظي",
      help: "!help",
      followMe: "اتبعني",
      stopFollow: "لا تتبعني"
    };

    const activeCmds = customData?.commands || defaultCommandsMap;
    const seenKeywords: Record<string, string[]> = {};
    
    // Feature dependency mapping
    const commandFeatureMap: Record<string, string> = {
      jail: "jail",
      warp: "warp",
      myPosition: "warp",
      allHere: "warp",
      swap: "warp",
      get: "warp",
      danceGroup: "emotes",
      danceZone: "emotes",
      deleteDanceZone: "emotes",
      stop: "emotes",
      silent: "emotes",
      heartAll: "emotes",
      startTrivia: "trivia",
      joke: "joke",
      wyr: "wyr",
      fortune: "fortune"
    };

    const featureNamesArabic: Record<string, string> = {
      welcome: "رسائل الترحيب والزوار 👋",
      trivia: "مسابقة الأسئلة والألعاب 🏆",
      joke: "إلقاء النكات والضحك 😂",
      wyr: "لعبة لو خيروك التفاعلية ❓",
      time: "الوقت والساعة ⏰",
      fortune: "حظي السعيد والتوقعات 🔮",
      emotes: "الرقصات والتحكم الجماعي 💃",
      warp: "نقاط الانتقال والمنشن 📍",
      jail: "نظام السجن والعقوبات 🛡️"
    };

    const currentFeatures = quickProgBot.features || customData?.features || quickProgFeatures;

    for (const [cmdKey, rawWord] of Object.entries(activeCmds)) {
      const word = typeof rawWord === 'string' ? rawWord.trim() : '';
      
      // Check if command word is empty
      if (!word) {
        logs.push({
          name: `كلمة تشغيل أمر: [${cmdKey}]`,
          status: "fail",
          desc: `🔴 تم حذف كلمة تشغيل أمر [${cmdKey}] أو تركها فارغة. هذا يعني أن هذا الأمر معطل كلياً باللعبة ولن يستجيب لأي زائر.`
        });
        score -= 10;
        continue;
      }

      // Check for duplicates (conflict)
      const cleanWord = word.toLowerCase();
      if (!seenKeywords[cleanWord]) {
        seenKeywords[cleanWord] = [];
      }
      seenKeywords[cleanWord].push(cmdKey);

      // Check formatting / spaces
      if (word.includes(" ")) {
        logs.push({
          name: `تنسيق أمر [${cmdKey}] -> (${word})`,
          status: "warn",
          desc: `🟡 الكلمة المفتاحية "[${word}]" تحتوي على مسافات فارغة بالمنتصف. هذا قد يعيق استخراج منشن اللاعبين أو المعاملات اللاحقة باللعبة.`
        });
        score -= 3;
      }

      // Check feature linkage
      const associatedFeature = commandFeatureMap[cmdKey];
      if (associatedFeature) {
        const isEnabled = currentFeatures[associatedFeature] !== false;
        if (!isEnabled) {
          logs.push({
            name: `ميزة أمر [${cmdKey}] -> (${word})`,
            status: "fail",
            desc: `🔴 الأمر مفعل بكلمة "[${word}]" ولكنه لن يستجيب لأن ميزة "${featureNamesArabic[associatedFeature] || associatedFeature}" معطلة بالكامل في لوحة التحكم الإدارية.`
          });
          score -= 10;
        }
      }
    }

    // Process duplicates logs
    for (const [cleanWord, keys] of Object.entries(seenKeywords)) {
      if (keys.length > 1) {
        logs.push({
          name: `تعارض كلمة التفعيل: [${cleanWord}]`,
          status: "fail",
          desc: `🔴 تداخل مسميات الأوامر! الكلمة المكررة "[${cleanWord}]" تم برمجتها لتشغيل أكثر من أمر في نفس الوقت (${keys.join(" و ")}). سيستجيب البوت لتنفيذ أحدهما فقط وتجاهل البقية.`
        });
        score -= 15;
      }
    }

    const finalScore = Math.max(0, score);
    setHealthScore(finalScore);
    setHealthLogs(logs);
    setIsCheckingHealth(false);
  };

  // Run health check automatically when switching to health tab
  useEffect(() => {
    if (activeConfigTab === "health" && quickProgBot) {
      runCommandsHealthCheck();
    }
  }, [activeConfigTab, quickProgBot]);

  const triggerLiveControl = async (action: string, payload: any = {}, targetBot?: Bot | null) => {
    const botToUse = targetBot || quickProgBot;
    if (!botToUse) return;
    const timestamp = new Date().toISOString();
    try {
      const res = await fetch(`/api/bots/${botToUse.id}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload })
      });
      if (res.ok) {
        if (action === "set_vip_announcement") {
          setCustomData((prev: any) => ({
            ...prev,
            vip_join_announcement: {
              enabled: true,
              message: payload.message,
              type: payload.type || "chat",
              created_at: timestamp,
              seen_users: {}
            }
          }));
        } else if (action === "clear_vip_announcement") {
          setCustomData((prev: any) => ({
            ...prev,
            vip_join_announcement: {
              enabled: false,
              message: "",
              seen_users: {}
            }
          }));
        }
        showToast(`⚡ تم تنفيذ الأمر المباشر [${action}] على البوت (${botToUse.name}) في الغرفة بنجاح!`);
      } else {
        const err = await res.json();
        const errorText = err.error || "البوت غير متصل بالغرفة حالياً! يجب تشغيل البوت لتنفيذ الأوامر.";
        showToast(errorText, "error");
        
        // إرسال رد نصي للـ Terminal بملخص الفشل للتوضيح والمتابعة الفورية للعميل
        setLogs(prev => [
          ...prev,
          `[${timestamp}] ❌ [فشل التحكم المباشر] تعذر تنفيذ الأمر [${action}]: ${errorText}`
        ]);
      }
    } catch (e: any) {
      const errorMsg = e.message || String(e);
      showToast("خطأ في الاتصال بالخادم لتنفيذ الأمر المباشر", "error");
      
      // إرسال رد نصي للـ Terminal بملخص الفشل للتوضيح والمتابعة الفورية للعميل
      setLogs(prev => [
        ...prev,
        `[${timestamp}] ❌ [خطأ في الاتصال بالشبكة] تعذر إرسال الأمر المباشر [${action}] للبوت: ${errorMsg}`
      ]);
    }
  };

  // UI States
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLogPolling, setIsLogPolling] = useState<boolean>(true);
  const [hasSyncedWithServer, setHasSyncedWithServer] = useState<boolean>(false);

  // Emotes Explorer States
  const [emoteSearch, setEmoteSearch] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("الكل");
  const [copiedNumber, setCopiedNumber] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // Custom programmed Emotes States
  const [selectedBotForEmotes, setSelectedBotForEmotes] = useState<string>("");
  const [customEmotesCount, setCustomEmotesCount] = useState<number>(10);
  const [customEmotesMap, setCustomEmotesMap] = useState<Record<string, string>>({});
  const [customEmotesLoading, setCustomEmotesLoading] = useState<boolean>(false);

  // Dance Limit feature state
  const [danceLimit, setDanceLimit] = useState<number>(280);
  const [isSavingDanceLimit, setIsSavingDanceLimit] = useState<boolean>(false);

  // Global Dance Repeat Time Offset (seconds) state
  const [danceTimeOffset, setDanceTimeOffset] = useState<number>(0);
  const [isSavingDanceTime, setIsSavingDanceTime] = useState<boolean>(false);

  // New Dance Shortcut / Number Tool States
  const [newEmoteType, setNewEmoteType] = useState<"shortcut" | "number">("shortcut");
  const [newEmoteKey, setNewEmoteKey] = useState<string>("");
  const [newEmoteUrl, setNewEmoteUrl] = useState<string>("");

  const handleAddCustomEmoteShortcut = () => {
    let cleanKey = newEmoteKey.trim();
    const cleanUrl = newEmoteUrl.trim();

    if (!cleanKey) {
      showToast(newEmoteType === "shortcut" ? "يرجى كتابة كلمة الاختصار المطلوبة (مثال: سلام، مرحبا، دانس)" : "يرجى كتابة رقم الرقصة (مثال: 5، 15)", "error");
      return;
    }
    if (!cleanUrl) {
      showToast("يرجى إدخال رابط الرقصة من الموقع أو معرف ID الرقصة", "error");
      return;
    }

    // تنظيف الأرقام العربية
    cleanKey = cleanKey
      .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/^(?:رقم|الرقم|رقصة|رقصه)\s*/i, '')
      .trim();

    const isNumeric = /^\d+$/.test(cleanKey) || newEmoteType === "number";
    const targetEmoteId = (getEmoteIdFromUrl(cleanUrl) || cleanUrl).toLowerCase().trim();

    // فحص منع تكرار رقصات الأرقام فقط (وليس الاختصارات)
    if (isNumeric) {
      for (const [existingKey, existingVal] of Object.entries(customEmotesMap)) {
        if (!existingVal) continue;
        const cleanExistingKey = existingKey.trim()
          .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
          .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
          .replace(/^(?:رقم|الرقم|رقصة|رقصه)\s*/i, '')
          .trim();

        // فقط أرقام وليس اختصارات الكلمات
        if (!/^\d+$/.test(cleanExistingKey)) continue;
        if (cleanExistingKey === cleanKey) continue; // تحديث نفس الرقم مسموح
        
        const existingValStr = String(existingVal);
        const existingEmoteId = (getEmoteIdFromUrl(existingValStr) || existingValStr).toLowerCase().trim();
        if (existingEmoteId && targetEmoteId && existingEmoteId === targetEmoteId) {
          showToast(`❌ فشل التعيين: هذه الرقصة مضافة مسبقاً للرقم [${cleanExistingKey}]! تم الإبقاء على الرقم الأول فقط ورفض الرقم [${cleanKey}] لتجنب تكرار رقصات الأرقام.`, "error");
          return;
        }
      }
    }

    setCustomEmotesMap(prev => ({
      ...prev,
      [cleanKey]: cleanUrl
    }));

    showToast(`✨ تم إضافة وتعيين ${isNumeric ? "الرقم" : "الكلمة (اختصار)"} [${cleanKey}] بالرقصة بنجاح! لا تنسَ حفظ التغييرات.`);
    setNewEmoteKey("");
    setNewEmoteUrl("");
  };

  const handleDeleteCustomEmoteKey = (keyToDelete: string) => {
    setCustomEmotesMap(prev => {
      const next = { ...prev };
      delete next[keyToDelete];
      return next;
    });
    showToast(`🗑️ تم إزالة التعيين الخاص بالـ [${keyToDelete}] من القائمة`);
  };

  const getDisplayedEmoteKeys = (): string[] => {
    const mapKeys = Object.keys(customEmotesMap);
    // إتاحة كافة الأرقام حتى الحد الأقصى الفعّال للرقصات (280) تلقائياً لتظهر كل الخانات وتعمل بالكامل
    const effectiveCount = Math.max(danceLimit || 280, customEmotesCount || 280, 280);
    const defaultNumKeys = Array.from({ length: effectiveCount }, (_, i) => (i + 1).toString());
    
    const allKeysSet = new Set([...mapKeys, ...defaultNumKeys]);
    const allKeys = Array.from(allKeysSet);

    // فرز الكلمات النصية (غير الأرقام) أولاً، ثم الأرقام مرتبة تصاعدياً
    const isNumKey = (k: string) => !isNaN(Number(k)) && /^\d+$/.test(k.trim());
    const wordKeys = allKeys.filter(k => !isNumKey(k));
    const numberKeys = allKeys.filter(k => isNumKey(k)).sort((a, b) => Number(a) - Number(b));

    return [...wordKeys, ...numberKeys];
  };

  const getEmoteIdFromUrl = (urlOrId: string): string => {
    if (!urlOrId) return "";
    try {
      if (urlOrId.includes("http://") || urlOrId.includes("https://")) {
        const url = new URL(urlOrId);
        const id = url.searchParams.get("id");
        if (id) return id;
      }
    } catch (e) {}
    if (urlOrId.includes("id=")) {
      const parts = urlOrId.split("id=");
      if (parts[1]) {
        return parts[1].split("&")[0];
      }
    }
    return urlOrId.trim();
  };

  // حساب الروابط المكررة المخصصة للرقصات (لتنبيه الدائرة الصفراء دون منع)
  const duplicateEmoteLinkCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(customEmotesMap).forEach(val => {
      const trimmed = String(val || "").trim();
      if (!trimmed) return;
      const normalizedKey = (getEmoteIdFromUrl(trimmed) || trimmed).toLowerCase();
      counts[normalizedKey] = (counts[normalizedKey] || 0) + 1;
    });
    return counts;
  }, [customEmotesMap]);

  const handleSelectBotForEmotes = async (botId: string) => {
    setSelectedBotForEmotes(botId);
    if (!botId) {
      setCustomEmotesMap({});
      return;
    }

    setCustomEmotesLoading(true);
    try {
      if (botId === "all") {
        // إذا اختار تطبيق جماعي، جلب التكوين وتراكم الرقصات المبرمجة من جميع البوتات
        let mergedMap: Record<string, string> = {};
        let maxCount = Math.max(danceLimit || 280, 280);
        for (const b of bots) {
          const res = await fetch(`/api/bots/${b.id}/data`);
          if (res.ok) {
            const data = await res.json();
            if (data.custom_emotes) {
              mergedMap = { ...mergedMap, ...data.custom_emotes };
            }
            const bLimit = typeof data.dance_limit === "number" ? data.dance_limit : 280;
            const bCount = typeof data.custom_emotes_count === "number" ? data.custom_emotes_count : bLimit;
            if (bLimit > maxCount) maxCount = bLimit;
            if (bCount > maxCount) maxCount = bCount;
          }
        }
        setCustomEmotesMap(mergedMap);
        setCustomEmotesCount(maxCount);
      } else {
        const res = await fetch(`/api/bots/${botId}/data`);
        if (res.ok) {
          const data = await res.json();
          setCustomEmotesMap(data.custom_emotes || {});
          const bLimit = typeof data.dance_limit === "number" ? data.dance_limit : (danceLimit || 280);
          const bCount = typeof data.custom_emotes_count === "number" ? data.custom_emotes_count : bLimit;
          setCustomEmotesCount(Math.max(bLimit, bCount, danceLimit || 280, 280));
        } else {
          showToast("خطأ في جلب بيانات برمجة رقصات البوت المخصصة", "error");
        }
      }
    } catch (e) {
      showToast("خطأ في الاتصال بالخادم لجلب بيانات الرقصات", "error");
    } finally {
      setCustomEmotesLoading(false);
    }
  };

  const handleMergeFromBot = async (sourceBotId: string) => {
    if (!sourceBotId) return;
    const sourceBot = bots.find(b => b.id === sourceBotId);
    const sourceName = sourceBot ? sourceBot.name : sourceBotId;

    setIsLoading(true);
    try {
      const res = await fetch(`/api/bots/merge-from-bot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceBotId,
          targetBotIds: selectedBotForEmotes === "all" ? [] : [selectedBotForEmotes],
          options: {
            emotes: true,
            warps: false,
            vips: false,
            secAdmins: false,
            welcomes: false,
            goodbyes: false,
            targetedWelcomes: false,
            shortcuts: false,
            roles: false,
            protection: false,
            commands: false,
            danceLimit: false,
            autoKick: false
          }
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.importedEmotes) {
          const newMap = { ...customEmotesMap, ...data.importedEmotes };
          setCustomEmotesMap(newMap);
          setCustomEmotesCount(Math.max(customEmotesCount, Object.keys(newMap).length));
        }
        showToast(`✨ تم بنجاح نسخ ونقل (${data.importedEmotesCount || 0}) رقصة فقط من البوت [${sourceName}] إلى ${selectedBotForEmotes === "all" ? "جميع البوتات" : "البوت المحدد"} دون المساس بأي إعدادات أخرى!`);
      } else {
        showToast("فشل نقل رقصات البوت", "error");
      }
    } catch (e) {
      showToast("حدث خطأ أثناء نقل الرقصات المبرمجة", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveCustomEmotes = async () => {
    if (!selectedBotForEmotes) return;
    setIsLoading(true);
    try {
      // إذا كان المستخدم قد كتب كلمة ورابط في أداة الإضافة ولم ينقر زر "إضافة التعيين"، ندرجها تلقائياً
      let mapToSave: Record<string, string> = { ...customEmotesMap };
      const pendingKey = newEmoteKey.trim();
      const pendingUrl = newEmoteUrl.trim();
      if (pendingKey && pendingUrl) {
        mapToSave[pendingKey] = pendingUrl;
        setCustomEmotesMap(mapToSave);
        setNewEmoteKey("");
        setNewEmoteUrl("");
      }

      // تنظيف الخريطة وفحص تكرار رقصات الأرقام فقط (الإبقاء على الرقم الأول فقط)
      const cleanedMap: Record<string, string> = {};
      const seenNumberEmotes = new Map<string, string>(); // emoteId -> first num key
      let duplicateNumsSkipped = 0;

      // فرز مفاتيح الأرقام تصاعدياً لضمان بقاء الرقم الأول دائماً
      const allRawKeys = Object.keys(mapToSave);
      const numberKeys = allRawKeys
        .filter(k => /^\d+$/.test(k.trim()))
        .sort((a, b) => Number(a) - Number(b));
      const wordKeys = allRawKeys.filter(k => !/^\d+$/.test(k.trim()));

      for (const k of numberKeys) {
        const valStr = String(mapToSave[k] || "").trim();
        if (!valStr) continue;
        const emoteId = (getEmoteIdFromUrl(valStr) || valStr).toLowerCase().trim();
        if (!emoteId) {
          cleanedMap[k.trim()] = valStr;
          continue;
        }
        if (seenNumberEmotes.has(emoteId)) {
          duplicateNumsSkipped++;
          // تم الإبقاء على الرقم الأول فقط وإلغاء الرقم الثاني لتجنب التكرار
          continue;
        }
        seenNumberEmotes.set(emoteId, k);
        cleanedMap[k.trim()] = valStr;
      }

      for (const k of wordKeys) {
        const valStr = String(mapToSave[k] || "").trim();
        if (valStr) {
          cleanedMap[k.trim()] = valStr;
        }
      }

      if (duplicateNumsSkipped > 0) {
        showToast(`ℹ️ تم الإبقاء على الرقم الأول للرقصات وإلغاء (${duplicateNumsSkipped}) تكرار على أرقام لاحقة لتجنب التكرار.`);
      }

      if (selectedBotForEmotes === "all") {
        // تطبيق جماعي على جميع البوتات
        const resSave = await fetch(`/api/bots/bulk-custom-emotes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            custom_emotes: cleanedMap,
            custom_emotes_count: customEmotesCount
          })
        });
        
        if (resSave.ok) {
          const resData = await resSave.json();
          setCustomEmotesMap(cleanedMap);
          if (customData) {
            setCustomData({
              ...customData,
              custom_emotes: cleanedMap,
              custom_emotes_count: customEmotesCount
            });
          }
          showToast(`✨ تم حفظ وتطبيق برمجة الرقصات المخصصة جماعياً على جميع البوتات (${resData.count} بوت) بنجاح!`);
        } else {
          showToast("فشل حفظ البرمجة الجماعية للرقصات المخصصة", "error");
        }
      } else {
        // تطبيق على بوت محدد
        const resData = await fetch(`/api/bots/${selectedBotForEmotes}/data`);
        if (!resData.ok) {
          showToast("فشل الاتصال بالخادم لجلب التكوين الحالي للبوت", "error");
          setIsLoading(false);
          return;
        }
        const currentConfig = await resData.json();
        
        const updatedConfig = {
          ...currentConfig,
          custom_emotes: cleanedMap,
          replace_custom_emotes: true,
          custom_emotes_count: customEmotesCount
        };
        
        const resSave = await fetch(`/api/bots/${selectedBotForEmotes}/data`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatedConfig)
        });
        
        if (resSave.ok) {
          setCustomEmotesMap(cleanedMap);
          if (quickProgBot?.id === selectedBotForEmotes && customData) {
            setCustomData({
              ...customData,
              custom_emotes: cleanedMap,
              custom_emotes_count: customEmotesCount
            });
          }
          showToast("✨ تم حفظ وتطبيق برمجة الرقصات المخصصة للبوت بنجاح! سيتم تطبيق التغييرات فوراً.");
        } else {
          showToast("فشل حفظ إعدادات برمجة الرقصات المخصصة", "error");
        }
      }
    } catch (e) {
      showToast("حدث خطأ أثناء حفظ إعدادات الرقصات", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetCustomEmotes = async () => {
    if (!selectedBotForEmotes) return;
    const isAll = selectedBotForEmotes === "all";
    const msg = isAll
      ? "هل أنت متأكد من رغبتك في إلغاء برمجة الرقصات المخصصة كلياً والعودة لرقصات البوت الافتراضية لكل البوتات؟"
      : "هل أنت متأكد من رغبتك في إلغاء برمجة الرقصات المخصصة لهذا البوت والعودة لرقصات البوت الافتراضية؟";

    // Safe confirm for browser & iframe environments
    try {
      if (typeof window !== 'undefined' && window.confirm && !window.confirm(msg)) {
        return;
      }
    } catch (_) {}
    setIsLoading(true);
    try {
      if (isAll) {
        const resSave = await fetch(`/api/bots/bulk-custom-emotes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            custom_emotes: {},
            custom_emotes_count: 10
          })
        });
        
        if (resSave.ok) {
          setCustomEmotesMap({});
          setCustomEmotesCount(10);
          showToast("✨ تم مسح الرقصات المخصصة وإعادتها إلى الوضع الافتراضي النظيف لجميع البوتات بنجاح!");
        } else {
          showToast("فشل مسح الرقصات المخصصة جماعياً", "error");
        }
      } else {
        const resData = await fetch(`/api/bots/${selectedBotForEmotes}/data`);
        if (!resData.ok) {
          showToast("فشل الاتصال بالخادم لجلب التكوين الحالي للبوت", "error");
          setIsLoading(false);
          return;
        }
        const currentConfig = await resData.json();
        
        const updatedConfig = {
          ...currentConfig,
          custom_emotes: {},
          reset_custom_emotes: true,
          custom_emotes_count: 10
        };
        
        const resSave = await fetch(`/api/bots/${selectedBotForEmotes}/data`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatedConfig)
        });
        
        if (resSave.ok) {
          setCustomEmotesMap({});
          setCustomEmotesCount(10);
          showToast("✨ تم مسح الرقصات المخصصة وإعادتها إلى الوضع الافتراضي النظيف بنجاح!");
        } else {
          showToast("فشل مسح الرقصات المخصصة", "error");
        }
      }
    } catch (e) {
      showToast("حدث خطأ أثناء مسح الرقصات المخصصة", "error");
    } finally {
      setIsLoading(false);
    }
  };

  // جلب حد الرقصات العام الحالي
  const fetchDanceLimit = async () => {
    try {
      const res = await fetch("/api/dance-limit");
      if (res.ok) {
        const data = await res.json();
        if (typeof data.dance_limit === "number" && data.dance_limit > 0) {
          setDanceLimit(data.dance_limit);
        }
      }
    } catch (e: any) {
      // Graceful fallback without alarming error output during dev server boot
      console.warn("Notice: Dance limit endpoint temporarily unreachable:", e?.message || e);
    }
  };

  // جلب وقت تكرار الرقصات العام الحالي
  const fetchDanceTime = async () => {
    try {
      const res = await fetch("/api/dance-time");
      if (res.ok) {
        const data = await res.json();
        if (typeof data.dance_time_offset === "number" && Number.isFinite(data.dance_time_offset)) {
          setDanceTimeOffset(Math.round(data.dance_time_offset * 100) / 100);
        }
      }
    } catch (e: any) {
      console.warn("Notice: Dance time endpoint temporarily unreachable:", e?.message || e);
    }
  };

  // حفظ وتطبيق وقت تكرار الرقصات على كافة البوتات يدوياً
  const handleSaveDanceTime = async (offsetToSave?: number) => {
    const rawVal = typeof offsetToSave === "number" ? offsetToSave : danceTimeOffset;
    if (!Number.isFinite(rawVal) || rawVal < -5 || rawVal > 15) {
      showToast("يرجى إدخال قيمة صالحة بين -5 و +15 ثانية", "error");
      return;
    }
    const cleanVal = Math.round(rawVal * 100) / 100;

    setIsSavingDanceTime(true);
    try {
      const res = await fetch("/api/dance-time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dance_time_offset: cleanVal })
      });

      if (res.ok) {
        const data = await res.json();
        const finalOffset = typeof data.dance_time_offset === "number" ? data.dance_time_offset : cleanVal;
        setDanceTimeOffset(finalOffset);
        const signText = finalOffset > 0 ? `+${finalOffset}` : `${finalOffset}`;
        showToast(`⏱️ تم حفظ وتطبيق وقت الرقصات (${signText} ثانية) على كافة البوتات بنجاح!`);
      } else {
        const err = await res.json();
        showToast(err.error || "فشل حفظ وتطبيق وقت الرقصات", "error");
      }
    } catch (e) {
      showToast("خطأ في الاتصال بالخادم أثناء حفظ وقت الرقصات", "error");
    } finally {
      setIsSavingDanceTime(false);
    }
  };

  // حفظ وتطبيق حد الرقصات على كافة البوتات فورياً
  const handleSaveDanceLimit = async (limitToSave?: number) => {
    const targetLimit = typeof limitToSave === "number" ? limitToSave : danceLimit;
    if (isNaN(targetLimit) || targetLimit <= 0) {
      showToast("يرجى إدخال رقم حد رقصات صالح أكبر من 0 (مثال: 280)", "error");
      return;
    }

    setIsSavingDanceLimit(true);
    try {
      const res = await fetch("/api/dance-limit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dance_limit: targetLimit })
      });

      if (res.ok) {
        const data = await res.json();
        const finalLimit = data.dance_limit || targetLimit;
        setDanceLimit(finalLimit);
        showToast(`✨ تم حفظ وتطبيق حد الرقصات (${finalLimit} رقصة) على كافة البوتات بنجاح!`);
      } else {
        const err = await res.json();
        showToast(err.error || "فشل حفظ وتطبيق حد الرقصات", "error");
      }
    } catch (e) {
      showToast("خطأ في الاتصال بالخادم أثناء حفظ حد الرقصات", "error");
    } finally {
      setIsSavingDanceLimit(false);
    }
  };

  const terminalContainerRef = useRef<HTMLDivElement>(null);

  // Auto-extract Room ID from URL in real-time
  const getExtractedIdLive = (url: string) => {
    if (!url) return "";
    try {
      if (url.includes("high.rs") || url.startsWith("http")) {
        const u = new URL(url);
        const ownedRoomId = u.searchParams.get("ownedRoomId");
        if (ownedRoomId) return ownedRoomId;
        const id = u.searchParams.get("id");
        if (id) return id;
      }
    } catch (e) {}
    const ownedRoomMatch = url.match(/ownedRoomId=([a-f0-9]{24})/i);
    if (ownedRoomMatch) return ownedRoomMatch[1];

    const match = url.match(/[a-f0-9]{24}/i);
    if (match) return match[0];
    return url.trim();
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const VAULT_KEY = "saved_highrise_bots_vault_v3";

  // Helper to update both primary storage and permanent vault safely without exceeding quota
  const updateLocalStorageAndVault = (botsList: any[]) => {
    if (Array.isArray(botsList) && botsList.length > 0) {
      // Lighten bots for local storage cache: don't store 550KB default template code per bot if not custom
      const lightBots = botsList.map(b => {
        if (!b) return b;
        if (!b.isCustomCode) {
          const { code, ...rest } = b;
          return rest;
        }
        return b;
      });
      
      const jsonStr = JSON.stringify(lightBots);
      try {
        localStorage.setItem("saved_highrise_bots", jsonStr);
        localStorage.setItem(VAULT_KEY, jsonStr);
      } catch (e) {
        console.warn("localStorage quota hit, attempting stripped save:", e);
        try {
          // Fallback: Strip code property from all bots to ensure key metadata is always saved safely
          const minimalBots = botsList.map(({ code, ...rest }) => rest);
          const minJson = JSON.stringify(minimalBots);
          localStorage.setItem("saved_highrise_bots", minJson);
          localStorage.setItem(VAULT_KEY, minJson);
        } catch (err) {
          console.error("Failed to write to localStorage:", err);
        }
      }
    }
  };

  // Helper to get all combined local bots (primary + vault)
  const getCombinedLocalBots = (deletedIds: string[] = []) => {
    let localBots: any[] = [];
    let vaultBots: any[] = [];
    try {
      const localStr = localStorage.getItem("saved_highrise_bots");
      if (localStr) localBots = JSON.parse(localStr);
    } catch (e) {}
    try {
      const vaultStr = localStorage.getItem(VAULT_KEY);
      if (vaultStr) vaultBots = JSON.parse(vaultStr);
    } catch (e) {}
    
    // Merge both lists by ID
    const map = new Map<string, any>();
    for (const b of [...localBots, ...vaultBots]) {
      if (b && b.id && !deletedIds.includes(b.id)) {
        map.set(b.id, b);
      }
    }
    return Array.from(map.values());
  };

  // Fetch all bots and sync with local storage for 100% persistent bot saving!
  const fetchBots = async (forceSync: boolean = false) => {
    try {
      const publicOrigin = typeof window !== "undefined" ? window.location.origin : "";
      const res = await fetch("/api/bots", {
        headers: publicOrigin ? { "x-public-origin": publicOrigin } : {}
      });
      if (res.ok) {
        const serverBots = await res.json();
        
        // Filter out any deleted bot IDs from local storage to prevent resurrection
        const deletedIdsStr = localStorage.getItem("deleted_highrise_bots") || "[]";
        let deletedIds = JSON.parse(deletedIdsStr);
        
        // Auto-clean: If a bot exists on the server, it is NOT deleted. Remove it from deletedIds.
        const originalDeletedLength = deletedIds.length;
        deletedIds = deletedIds.filter((id: string) => !serverBots.some((sb: any) => sb.id === id));
        if (deletedIds.length !== originalDeletedLength) {
          localStorage.setItem("deleted_highrise_bots", JSON.stringify(deletedIds));
        }

        // Retrieve local storage & vault backup
        const combinedLocal = getCombinedLocalBots(deletedIds);

        // Check if server is missing any local/vault bots
        const missingOnServer = combinedLocal.filter((lb: any) => !serverBots.some((sb: any) => sb.id === lb.id));

        if (missingOnServer.length > 0) {
          console.log(`🔄 Auto-restoring ${missingOnServer.length} bot(s) from local vault to server...`);
          try {
            const syncRes = await fetch("/api/bots/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(missingOnServer)
            });
            if (syncRes.ok) {
              const updatedServerBots = await syncRes.json();
              const filteredUpdated = updatedServerBots.filter((b: any) => !deletedIds.includes(b.id));
              setBots(filteredUpdated);
              updateLocalStorageAndVault(filteredUpdated);
              setHasSyncedWithServer(true);
              return;
            }
          } catch (syncErr) {
            console.error("Failed to auto-restore bots to server:", syncErr);
          }
        }

        // If server returned non-empty list or local is empty, update state and local storage safely
        const filteredServerBots = serverBots.filter((b: any) => !deletedIds.includes(b.id));
        
        if (filteredServerBots.length > 0) {
          setBots(filteredServerBots);
          updateLocalStorageAndVault(filteredServerBots);
        } else if (combinedLocal.length > 0) {
          // Do NOT erase local bots if server temporarily returns empty! Keep local bots in state.
          setBots(combinedLocal);
        } else {
          setBots([]);
        }
        setHasSyncedWithServer(true);
      }
    } catch (err: any) {
      // Graceful fallback to local storage & vault if server is booting up or temporarily offline
      console.warn("Notice: Server temporarily unreachable during bots sync:", err?.message || err);
      let deletedIds: string[] = [];
      try {
        const deletedIdsStr = localStorage.getItem("deleted_highrise_bots") || "[]";
        deletedIds = JSON.parse(deletedIdsStr);
      } catch (e) {
        deletedIds = [];
      }
      const combinedLocal = getCombinedLocalBots(deletedIds);
      if (combinedLocal.length > 0) {
        setBots(combinedLocal);
      }
    }
  };

  // Poll statuses & Continuous Keep-Alive URL registration
  useEffect(() => {
    const syncKeepAliveUrl = () => {
      if (typeof window !== "undefined" && window.location.origin) {
        fetch("/api/register-url", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: window.location.origin,
            href: window.location.href
          })
        }).catch(() => {});
      }
    };

    // Initial sync
    syncKeepAliveUrl();
    fetchBots(true);
    fetchDanceLimit();
    fetchDanceTime();

    // Regular keep-alive sync every 15s to maintain active Cloud container and session cookies
    const keepAliveInterval = setInterval(syncKeepAliveUrl, 15000);
    
    // Regular polling with forceSync = false
    const interval = setInterval(() => {
      fetchBots(false);
    }, 3000);

    // Refresh immediately when user returns to tab
    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        syncKeepAliveUrl();
        fetchBots(true);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      clearInterval(interval);
      clearInterval(keepAliveInterval);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, []);

  // Fetch logs for active editor bot
  useEffect(() => {
    if (view !== 'editor' || !selectedBot || !isLogPolling) return;

    const fetchLogs = async () => {
      try {
        const res = await fetch(`/api/bots/${selectedBot.id}/logs`);
        if (res.ok) {
          const data = await res.json();
          setLogs(data.logs);
        }
      } catch (err: any) {
        console.warn("Notice: Logs endpoint temporarily unreachable:", err?.message || err);
      }
    };

    fetchLogs();
    const interval = setInterval(fetchLogs, 1500);
    return () => clearInterval(interval);
  }, [view, selectedBot, isLogPolling]);

  // Auto scroll terminal inside its container (prevents whole window scrolling)
  useEffect(() => {
    if (terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop = terminalContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Export Backup JSON File
  const handleExportBackup = () => {
    const combined = getCombinedLocalBots([]);
    const botsToExport = bots.length > 0 ? bots : combined;
    if (botsToExport.length === 0) {
      showToast("لا يوجد أي بوتات محفوظة لتصديرها.", "error");
      return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(botsToExport, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `highrise_bots_backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast(`📥 تم تصدير نسخة احتياطية لـ (${botsToExport.length}) بوت بنجاح! احتفظ بالملف بأمان.`);
  };

  // Export All Bot Commands JSON File
  const handleDownloadCommandsJson = () => {
    const payload = buildBotCommandsExport();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    downloadAnchor.download = "bot_commands.json";
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`📥 تم تحميل ملف أوامر البوت (${payload.totalCommands} أمر) بصيغة JSON بنجاح!`);
  };

  // Import Backup JSON File
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], "UTF-8");
      fileReader.onload = async (event) => {
        try {
          const imported = JSON.parse(event.target?.result as string);
          if (!Array.isArray(imported) || imported.length === 0) {
            showToast("ملف النسخة الاحتياطية غير صالحة أو فارغ.", "error");
            return;
          }
          
          // Clear deleted list for imported IDs
          const deletedIdsStr = localStorage.getItem("deleted_highrise_bots") || "[]";
          let deletedIds = JSON.parse(deletedIdsStr);
          const importedIds = imported.map((b: any) => b.id);
          deletedIds = deletedIds.filter((id: string) => !importedIds.includes(id));
          localStorage.setItem("deleted_highrise_bots", JSON.stringify(deletedIds));

          // Save to LocalStorage & Vault
          updateLocalStorageAndVault(imported);

          // Sync with Server
          const syncRes = await fetch("/api/bots/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(imported)
          });

          if (syncRes.ok) {
            const updatedServerBots = await syncRes.json();
            setBots(updatedServerBots);
            showToast(`📤 تم استيراد واسترجاع (${imported.length}) بوت بنجاح!`);
          } else {
            setBots(imported);
            showToast(`تم حفظ (${imported.length}) بوت محلياً.`);
          }
        } catch (err) {
          showToast("خطأ أثناء قراءة ملف النسخة الاحتياطية.", "error");
        }
      };
    }
  };

  // Manual Force Restore Vault
  const handleRestoreFromVault = async () => {
    const combined = getCombinedLocalBots([]); // Ignore deleted list to recover all
    
    if (combined.length === 0) {
      showToast("لم يتم العثور على أي بوتات مسجلة في خزنة المتصفح.", "error");
      return;
    }

    // Clear deleted list so user can restore everything
    localStorage.setItem("deleted_highrise_bots", JSON.stringify([]));

    try {
      const syncRes = await fetch("/api/bots/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(combined)
      });

      if (syncRes.ok) {
        const updatedServerBots = await syncRes.json();
        setBots(updatedServerBots);
        updateLocalStorageAndVault(updatedServerBots);
        showToast(`🛡️ تم استرجاع (${updatedServerBots.length}) بوت بالكامل من الخزنة الاحتياطية!`);
      } else {
        setBots(combined);
        updateLocalStorageAndVault(combined);
        showToast(`🛡️ تم استرجاع (${combined.length}) بوت إلى الشاشة!`);
      }
    } catch (err) {
      showToast("خطأ أثناء الاتصال بالسيرفر لاسترجاع الخزنة.", "error");
    }
  };

  // Helper to save custom bot data to server & hot-reload process
  const saveCustomDataToServer = async (botId: string, updatedData: any) => {
    setCustomData(updatedData);
    try {
      const res = await fetch(`/api/bots/${botId}/data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedData)
      });
      if (!res.ok) {
        showToast("خطأ أثناء حفظ التحديثات على السيرفر.", "error");
      }
    } catch (e) {
      showToast("خطأ بالاتصال بالسيرفر أثناء الحفظ.", "error");
    }
  };

  // Add Secondary Admin (نائب الأدمن)
  const handleAddSecondaryAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secAdminBot || !secAdminInputId.trim()) return;
    const rawKey = secAdminInputId.trim().replace(/^@/, "");
    const cleanKey = rawKey.toLowerCase();
    
    const currentAdmins = customData?.secondary_admins || {};
    const updatedAdmins = {
      ...currentAdmins,
      [cleanKey]: {
        idOrName: rawKey,
        note: secAdminInputNote.trim() || "نائب أدمن",
        addedAt: new Date().toISOString()
      }
    };

    const currentRoles = customData?.roles || {};
    const updatedRoles = {
      ...currentRoles,
      [cleanKey]: "secondary_admin"
    };

    const currentProtection = customData?.max_protection || {};
    const updatedProtection = {
      ...currentProtection,
      [cleanKey]: {
        grantedBy: "مالك البوت (من اللوحة)",
        time: Date.now()
      }
    };

    const updatedData = {
      ...customData,
      secondary_admins: updatedAdmins,
      roles: updatedRoles,
      max_protection: updatedProtection
    };

    await saveCustomDataToServer(secAdminBot.id, updatedData);
    setSecAdminInputId("");
    setSecAdminInputNote("");
    showToast(`👑 تم إضافة (${rawKey}) كـ نائب أدمن ثانوي ومنحه الصلاحيات الكاملة والحماية القصوى! ✨`);
  };

  // Remove Secondary Admin
  const handleRemoveSecondaryAdmin = async (key: string) => {
    if (!secAdminBot) return;
    const currentAdmins = { ...(customData?.secondary_admins || {}) };
    delete currentAdmins[key];

    const currentRoles = { ...(customData?.roles || {}) };
    if (currentRoles[key] === "secondary_admin") {
      delete currentRoles[key];
    }

    const updatedData = {
      ...customData,
      secondary_admins: currentAdmins,
      roles: currentRoles,
      replace_secondary_admins: true,
      replace_roles: true
    };

    await saveCustomDataToServer(secAdminBot.id, updatedData);
    showToast(`🗑️ تم إزالة صلاحيات الأدمن الثانوي عن (${key}) بنجاح.`);
  };

  // Add VIP User
  const handleAddVipUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secAdminBot || !vipInputId.trim()) return;
    const rawKey = vipInputId.trim().replace(/^@/, "");
    const cleanKey = rawKey.toLowerCase();

    const currentVips = customData?.vips || {};
    const updatedVips = {
      ...currentVips,
      [cleanKey]: true
    };
    const currentRoles = customData?.roles || {};
    const updatedRoles = {
      ...currentRoles,
      [cleanKey]: "vip"
    };

    const updatedData = {
      ...customData,
      vips: updatedVips,
      roles: updatedRoles
    };

    await saveCustomDataToServer(secAdminBot.id, updatedData);
    setVipInputId("");
    showToast(`👑 تم منح عضوية VIP لـ (${rawKey}) بنجاح!`);
  };

  // Remove VIP User
  const handleRemoveVipUser = async (key: string) => {
    if (!secAdminBot) return;
    const clean = key.toLowerCase().replace(/^@/, "").trim();
    const currentVips = { ...(customData?.vips || {}) };
    delete currentVips[key];
    delete currentVips[clean];

    const currentRoles = { ...(customData?.roles || {}) };
    if (currentRoles[key] === "vip") delete currentRoles[key];
    if (currentRoles[clean] === "vip") delete currentRoles[clean];

    const updatedData = {
      ...customData,
      vips: currentVips,
      roles: currentRoles,
      replace_vips: true,
      replace_roles: true
    };

    await saveCustomDataToServer(secAdminBot.id, updatedData);
    showToast(`🗑️ تم إزالة VIP عن (${key}).`);
  };

  // Add Max Protection User
  const handleAddProtectionUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secAdminBot || !protectionInputId.trim()) return;
    const rawKey = protectionInputId.trim().replace(/^@/, "");
    const cleanKey = rawKey.toLowerCase();

    const currentProtection = customData?.max_protection || {};
    const updatedProtection = {
      ...currentProtection,
      [cleanKey]: {
        grantedBy: "مالك البوت (من اللوحة)",
        time: Date.now()
      }
    };

    const updatedData = {
      ...customData,
      max_protection: updatedProtection
    };

    await saveCustomDataToServer(secAdminBot.id, updatedData);
    setProtectionInputId("");
    showToast(`🛡️ تم تفعيل الحماية القصوى لـ (${rawKey}) بنجاح!`);
  };

  // Remove Max Protection User
  const handleRemoveProtectionUser = async (key: string) => {
    if (!secAdminBot) return;
    const currentProtection = { ...(customData?.max_protection || {}) };
    delete currentProtection[key];

    const updatedData = {
      ...customData,
      max_protection: currentProtection,
      replace_max_protection: true
    };

    await saveCustomDataToServer(secAdminBot.id, updatedData);
    showToast(`🔓 تم إزالة الحماية عن (${key}).`);
  };

  // Add user to Auto-Kick List
  const handleAddAutoKickUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!autoKickBot || !autoKickInputUser.trim()) return;
    const rawUser = autoKickInputUser.trim().replace(/^@/, "");
    const cleanKey = rawUser.toLowerCase();
    const reason = autoKickInputReason.trim() || "طرد تلقائي من لوحة التحكم";

    const currentList = customData?.auto_kick_list || {};
    const updatedList = {
      ...currentList,
      [cleanKey]: {
        username: rawUser,
        reason: reason,
        addedAt: new Date().toISOString()
      }
    };

    const updatedData = {
      ...customData,
      auto_kick_enabled: customData?.auto_kick_enabled !== false,
      auto_kick_list: updatedList
    };

    await saveCustomDataToServer(autoKickBot.id, updatedData);
    setAutoKickInputUser("");
    setAutoKickInputReason("");
    showToast(`🚫 تم إضافة (@${rawUser}) لقائمة الطرد التلقائي وسيطرده البوت فور دخوله الروم! ✨`, "success");
  };

  // Remove user from Auto-Kick List (Cancel auto-kick from website)
  const handleRemoveAutoKickUser = async (key: string) => {
    if (!autoKickBot) return;
    const currentList = { ...(customData?.auto_kick_list || {}) };
    delete currentList[key];

    const updatedData = {
      ...customData,
      auto_kick_list: currentList
    };

    await saveCustomDataToServer(autoKickBot.id, updatedData);
    showToast(`✅ تم إلغاء الطرد التلقائي عن (@${key}) بنجاح ويمكنه دخول الروم الآن.`, "success");
  };

  // Toggle Global Auto-Kick Feature
  const handleToggleAutoKickEnabled = async (enabled: boolean) => {
    if (!autoKickBot) return;
    const updatedData = {
      ...customData,
      auto_kick_enabled: enabled
    };

    await saveCustomDataToServer(autoKickBot.id, updatedData);
    showToast(enabled ? "⚡ تم تفعيل أداة الطرد التلقائي للبوت بنجاح!" : "⏸️ تم إيقاف أداة الطرد التلقائي للبوت مؤقتاً.", "success");
  };

  // Create Bot
  const handleCreateBot = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!formToken.trim()) {
      setFormError("توكن البوت مطلوب لضمان تفعيل الاتصال!");
      return;
    }
    if (!formUrl.trim()) {
      setFormError("رابط الغرفة أو معرف الغرفة مطلوب!");
      return;
    }

    const roomId = getExtractedIdLive(formUrl);
    if (!roomId) {
      setFormError("صيغة رابط الغرفة غير صالحة. يرجى إدخال رابط Highrise صحيح يحتوي على معرف الغرفة.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formName || undefined,
          realName: formRealName || undefined,
          bot_name: formRealName || undefined,
          token: formToken.trim(),
          originalUrl: formUrl.trim()
        })
      });

      if (res.ok) {
        showToast("تم إنشاء البوت بنجاح واختيار السلوك الافتراضي!");
        setFormName("");
        setFormRealName("");
        setFormToken("");
        setFormUrl("");
        setView('manage');
        fetchBots();
      } else {
        const data = await res.json();
        setFormError(data.error || "فشل إنشاء البوت.");
      }
    } catch (err) {
      setFormError("خطأ في الاتصال بالسيرفر أثناء إنشاء البوت.");
    } finally {
      setIsLoading(false);
    }
  };

  const openEditNameModal = (bot: Bot) => {
    setEditNameBot(bot);
    setEditFakeName(bot.name || "");
    setEditRealName(bot.realName || bot.bot_name || "");
    setShowEditNameModal(true);
  };

  const handleSaveNames = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNameBot) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/bots/${editNameBot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editFakeName.trim() || editNameBot.name,
          realName: editRealName.trim(),
          bot_name: editRealName.trim()
        })
      });
      if (res.ok) {
        showToast("تم تحديث اسم البوت الوهمي والحقيقي بنجاح!");
        setShowEditNameModal(false);
        fetchBots();
      } else {
        const data = await res.json();
        showToast(data.error || "فشل تحديث أسماء البوت.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر أثناء حفظ الأسماء.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefreshBotInfo = async (botId: string) => {
    if (refreshingBotInfoId) return;
    setRefreshingBotInfoId(botId);
    try {
      const res = await fetch(`/api/bots/${botId}/refresh-info`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data.bot) {
        setBots(prev => prev.map(b => (b.id === botId ? { ...b, ...data.bot } : b)));
        const rName = data.bot.realName || data.bot.bot_name;
        const rmName = data.bot.roomName || data.bot.room_name;
        if (rName || rmName) {
          showToast(
            `✅ تم التحديث${rName ? ` | البوت: @${rName.replace(/^@/, '')}` : ''}${rmName ? ` | الغرفة: ${rmName}` : ''}`
          );
        } else {
          showToast(data.warning ? `تعذر جلب البيانات: ${data.warning}` : "لم تتوفر بيانات جديدة من Highrise حالياً", "error");
        }
      } else {
        showToast(data.error || "فشل تحديث معلومات البوت والغرفة.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر أثناء تحديث المعلومات.", "error");
    } finally {
      setRefreshingBotInfoId(null);
    }
  };

  const handleRefreshAllBotsInfo = async () => {
    if (isRefreshingAllInfo) return;
    setIsRefreshingAllInfo(true);
    try {
      const res = await fetch("/api/bots/refresh-all-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ probeStopped: true })
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.bots)) {
        setBots(data.bots);
        showToast("✨ تم تحديث الأسماء الحقيقية وأسماء الغرف لجميع البوتات بنجاح!");
      } else {
        showToast(data.error || "فشل تحديث معلومات البوتات.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر أثناء التحديث الجماعي.", "error");
    } finally {
      setIsRefreshingAllInfo(false);
    }
  };

  // Start Bot
  const handleStartBot = async (botId: string) => {
    try {
      const res = await fetch(`/api/bots/${botId}/start`, { method: "POST" });
      if (res.ok) {
        showToast("جاري إطلاق البوت والاتصال بـ Highrise...");
        fetchBots();
      } else {
        const data = await res.json();
        showToast(data.error || "فشل بدء تشغيل البوت.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر لبدء البوت.", "error");
    }
  };

  // Stop Bot
  const handleStopBot = async (botId: string) => {
    try {
      const res = await fetch(`/api/bots/${botId}/stop`, { method: "POST" });
      if (res.ok) {
        showToast("تم إيقاف تشغيل البوت بنجاح.");
        setBots(prev => prev.map(b => b.id === botId ? { ...b, status: 'Stopped', stoppedByUser: true, pid: undefined, heartbeat: null } : b));
        if (selectedBot?.id === botId) {
          setSelectedBot(prev => prev ? { ...prev, status: 'Stopped', stoppedByUser: true, pid: undefined, heartbeat: null } : null);
        }
        try {
          const localBotsStr = localStorage.getItem("saved_highrise_bots");
          if (localBotsStr) {
            const localBots = JSON.parse(localBotsStr);
            const updated = localBots.map((b: any) => b.id === botId ? { ...b, status: 'Stopped', stoppedByUser: true } : b);
            updateLocalStorageAndVault(updated);
          }
        } catch (e) {}
        await fetchBots();
      } else {
        showToast("فشل إيقاف البوت.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر لإيقاف البوت.", "error");
    }
  };

  // Claim Bot session (force take over from external conflicting tool)
  const handleClaimBot = async (botId: string) => {
    try {
      const res = await fetch(`/api/bots/${botId}/claim`, { method: "POST" });
      if (res.ok) {
        showToast("⚡ تم استعادة السيطرة بنجاح! البوت يعمل الآن بأعلى أولوية في الغرفة.");
        await fetchBots();
      } else {
        showToast("فشل استعادة السيطرة.", "error");
      }
    } catch (e) {
      showToast("خطأ في الاتصال بالخادم لاستعادة السيطرة.", "error");
    }
  };

  // Delete Bot prompt & execution
  const handleDeleteBot = (bot: Bot) => {
    setBotToDelete(bot);
  };

  const confirmDeleteBot = async (botId: string) => {
    setIsDeletingBot(true);
    
    // Add to deleted IDs list in localStorage immediately to prevent sync resurrection
    const deletedIdsStr = localStorage.getItem("deleted_highrise_bots") || "[]";
    const deletedIds = JSON.parse(deletedIdsStr);
    if (!deletedIds.includes(botId)) {
      deletedIds.push(botId);
      localStorage.setItem("deleted_highrise_bots", JSON.stringify(deletedIds));
    }

    try {
      const res = await fetch(`/api/bots/${botId}`, { method: "DELETE" });
      if (res.ok) {
        showToast("تم حذف البوت ومسح كافة الملفات المرتبطة به بنجاح.");
        
        // Remove from local storage immediately so it won't be resurrected
        const localBotsStr = localStorage.getItem("saved_highrise_bots");
        if (localBotsStr) {
          const localBots = JSON.parse(localBotsStr);
          const filtered = localBots.filter((b: any) => b.id !== botId);
          localStorage.setItem("saved_highrise_bots", JSON.stringify(filtered));
          setBots(filtered);
        }

        if (selectedBot?.id === botId) {
          setSelectedBot(null);
          setView('manage');
        }
        setBotToDelete(null);
        await fetchBots();
      } else {
        showToast("فشل حذف البوت من السيرفر.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر لحذف البوت.", "error");
    } finally {
      setIsDeletingBot(false);
    }
  };

  // Save Code
  const handleSaveCode = async () => {
    if (!selectedBot) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/bots/${selectedBot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: editorCode })
      });

      if (res.ok) {
        showToast("تم حفظ كود البوت الجديد بنجاح! يرجى إعادة تشغيل البوت لتفعيل التغييرات.");
        const updated = await res.json();
        setSelectedBot(updated);
        fetchBots();
      } else {
        showToast("فشل حفظ الكود المعدل.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر أثناء الحفظ.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  // Change Bot Room
  const handleChangeRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomChangeError("");

    if (!roomChangeUrl.trim()) {
      setRoomChangeError("رابط الغرفة الجديد مطلوب!");
      return;
    }

    const roomId = getExtractedIdLive(roomChangeUrl);
    if (!roomId) {
      setRoomChangeError("صيغة رابط الغرفة غير صالحة. يرجى التأكد من أنه رابط صحيح يحتوي على معرف.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`/api/bots/${roomChangeBotId}/change-room`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ originalUrl: roomChangeUrl.trim() })
      });

      if (res.ok) {
        const data = await res.json();
        showToast(data.restarted ? "🚀 تم نقل البوت بنجاح وإعادة تشغيله في الغرفة الجديدة!" : "✨ تم تغيير غرفة البوت بنجاح!");
        setShowRoomChangeModal(false);
        setRoomChangeBotId(null);
        setRoomChangeUrl("");

        if (data.bot) {
          setBots(prev => prev.map(b => b.id === roomChangeBotId ? data.bot : b));
          if (selectedBot?.id === roomChangeBotId) {
            setSelectedBot(data.bot);
          }
          try {
            const localBotsStr = localStorage.getItem("saved_highrise_bots");
            if (localBotsStr) {
              const localBots = JSON.parse(localBotsStr);
              const updated = localBots.map((b: any) => b.id === roomChangeBotId ? { ...b, ...data.bot } : b);
              updateLocalStorageAndVault(updated);
            }
          } catch (e) {}
        }
        await fetchBots();
      } else {
        const data = await res.json();
        setRoomChangeError(data.error || "فشل نقل البوت للغرفة الجديدة.");
      }
    } catch (err) {
      setRoomChangeError("خطأ في الاتصال بالسيرفر أثناء تعديل الغرفة.");
    } finally {
      setIsLoading(false);
    }
  };

  const openRoomChangeModal = (bot: Bot) => {
    setRoomChangeBotId(bot.id);
    setRoomChangeUrl(bot.originalUrl || "");
    setRoomChangeError("");
    setShowRoomChangeModal(true);
  };

  // Open & Handle Token Change
  const openTokenChangeModal = (bot: Bot) => {
    setTokenChangeBot(bot);
    setTokenChangeValue(bot.token || "");
    setTokenChangeError("");
    setShowTokenSecret(false);
    setShowTokenChangeModal(true);
  };

  const handleTokenChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenChangeBot) return;
    setTokenChangeError("");
    const clean = tokenChangeValue.trim();
    if (!clean) {
      setTokenChangeError("توكن البوت الجديد مطلوب ولا يمكن تركه فارغاً!");
      return;
    }

    setIsSavingToken(true);
    try {
      const res = await fetch(`/api/bots/${tokenChangeBot.id}/change-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: clean })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.restarted ? "🔑 تم تحديث توكن البوت وإعادة تشغيله بنجاح!" : "🔑 تم تحديث توكن البوت بنجاح!");
        setShowTokenChangeModal(false);
        setTokenChangeBot(null);
        setTokenChangeValue("");

        if (data.bot) {
          setBots(prev => prev.map(b => b.id === data.bot.id ? data.bot : b));
          if (selectedBot?.id === data.bot.id) {
            setSelectedBot(data.bot);
          }
          try {
            const localBotsStr = localStorage.getItem("saved_highrise_bots");
            if (localBotsStr) {
              const localBots = JSON.parse(localBotsStr);
              const updated = localBots.map((b: any) => b.id === data.bot.id ? { ...b, ...data.bot } : b);
              updateLocalStorageAndVault(updated);
            }
          } catch (e) {}
        }
        await fetchBots();
      } else {
        setTokenChangeError(data.error || "فشل تحديث توكن البوت.");
      }
    } catch (err) {
      setTokenChangeError("خطأ في الاتصال بالسيرفر أثناء حفظ التوكن.");
    } finally {
      setIsSavingToken(false);
    }
  };

  const openEditor = async (bot: Bot) => {
    setSelectedBot(bot);
    setLogs([]);
    setView('editor');
    if (bot.code && bot.isCustomCode) {
      setEditorCode(bot.code);
    } else {
      try {
        const res = await fetch(`/api/bots/${bot.id}`);
        if (res.ok) {
          const fullBot = await res.json();
          setEditorCode(fullBot.code || "");
          setSelectedBot(fullBot);
        } else {
          setEditorCode(bot.code || "");
        }
      } catch (e) {
        setEditorCode(bot.code || "");
      }
    }
  };

  const openQuickProgModal = (bot: Bot, initialTab: string = "general") => {
    setQuickProgBot(bot);
    setQuickProgOwner(bot.ownerUsername || "");
    setQuickProgWebhookUrl(bot.webhookUrl || "");
    setQuickProgFeatures({
      welcome: bot.features?.welcome !== false,
      goodbye: bot.features?.goodbye !== false,
      periodic: typeof bot.features?.periodic === 'boolean' ? bot.features?.periodic : false,
      trivia: bot.features?.trivia !== false,
      joke: bot.features?.joke !== false,
      wyr: bot.features?.wyr !== false,
      time: bot.features?.time !== false,
      fortune: bot.features?.fortune !== false,
      emotes: bot.features?.emotes !== false,
      warp: bot.features?.warp !== false,
      jail: bot.features?.jail !== false,
      bot_dance_loop: bot.features?.bot_dance_loop !== false,
      slap_feature: bot.features?.slap_feature !== false,
      quickProgEnabled: bot.features?.quickProgEnabled !== false,
      quickProgAlongside: bot.features?.quickProgAlongside !== false,
    });
    setActiveConfigTab(initialTab);
    fetchBotConfigData(bot.id);
    setShowQuickProgModal(true);
  };

  const handleSaveQuickProg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickProgBot) return;

    setIsLoading(true);
    try {
      const res = await fetch(`/api/bots/${quickProgBot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerUsername: quickProgOwner.trim(),
          features: quickProgFeatures,
          webhookUrl: quickProgWebhookUrl.trim()
        })
      });

      if (res.ok) {
        showToast("✨ تم حفظ وتطبيق برمجة البوت السريعة بنجاح! تم تشغيل البوت بالخيارات الجديدة.");
        setShowQuickProgModal(false);
        setQuickProgBot(null);
        fetchBots();
      } else {
        const data = await res.json();
        showToast(data.error || "فشل حفظ وتطبيق برمجة البوت السريعة.", "error");
      }
    } catch (err) {
      showToast("خطأ في الاتصال بالسيرفر لتعديل برمجة البوت.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  // Live status helper with continuous heartbeat indicator
  const getStatusBadge = (status: 'Stopped' | 'Running' | 'Error', details?: string, heartbeat?: any) => {
    switch (status) {
      case "Running":
        if (heartbeat && heartbeat.isStandby) {
          return (
            <div className="flex flex-col gap-1 items-end">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40" title="تم رصد أداة أخرى تعمل بنفس التوكن. البوت في وضع الاستعداد السلمي لمنع انقطاع البوتات، وسيتولى العمل تلقائياً كبديل عند توقفها.">
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                <span>وضع الاستعداد (Standby)</span>
              </span>
            </div>
          );
        }
        if (heartbeat && heartbeat.connected === false) {
          const attempts = heartbeat.reconnectAttempts || 1;
          return (
            <div className="flex flex-col gap-1 items-end">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse" title={`جاري إعادة المحاولة الذكية عبر التراجع الأسي (المحاولة ${attempts})`}>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                <span>إعادة محاولة (محاولة {attempts})</span>
              </span>
            </div>
          );
        }
        return (
          <div className="flex flex-col gap-1 items-end">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" title="البوت متصل داخل الغرفة ومراقب بنبض اتصال مستمر (Heartbeat Active)">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
              <span>متصل (Running)</span>
            </span>
          </div>
        );
      case "Error":
        return (
          <div className="flex flex-col gap-1 items-start">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30" title={details}>
              <AlertTriangle className="w-3.5 h-3.5" />
              Error
            </span>
          </div>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-zinc-500/15 text-zinc-400 border border-zinc-500/30">
            <span className="w-2 h-2 rounded-full bg-zinc-500" />
            Stopped
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0d11] text-[#e4e4e7] flex flex-col font-sans selection:bg-indigo-500/30 selection:text-white overflow-x-hidden">
      {/* Dynamic Toast System */}
      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] flex items-center gap-3 px-4 sm:px-5 py-3 sm:py-3.5 rounded-xl border shadow-xl animate-fade-in backdrop-blur-md transition-all bg-[#181820]/95 border-zinc-800 text-xs sm:text-sm">
          {toast.type === 'success' ? (
            <div className="flex items-center justify-center w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 shrink-0">
              <Check className="w-4 h-4" />
            </div>
          ) : (
            <div className="flex items-center justify-center w-6 h-6 rounded-full bg-rose-500/20 text-rose-400 shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          )}
          <span className="font-medium text-zinc-100">{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-zinc-800/80 bg-[#101016]/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-0 min-h-16 sm:h-18 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 cursor-pointer shrink-0" onClick={() => setView('lobby')}>
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 flex-shrink-0">
              <BotIcon className="w-4.5 h-4.5 sm:w-5.5 sm:h-5.5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-bold tracking-tight text-white flex items-center gap-1 sm:gap-1.5 truncate">
                Highrise Bot <span className="hidden sm:inline">Engine</span>
                <span className="text-[9px] sm:text-[10px] bg-indigo-500/20 text-indigo-300 px-1 py-0.5 rounded border border-indigo-500/30 font-mono">v2.2</span>
              </h1>
              <p className="text-[10px] sm:text-xs text-zinc-400 truncate hidden sm:block">لوحة التحكم وإدارة البوتات الحقيقية</p>
            </div>
          </div>

          <nav className="flex items-center gap-1 sm:gap-2 min-w-0 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <button 
              onClick={() => setView('lobby')}
              className={`px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 ${view === 'lobby' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'}`}
            >
              الرئيسية
            </button>
            <button 
              onClick={() => setView('manage')}
              className={`px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 ${view === 'manage' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'}`}
            >
              إدارة البوتات
            </button>
            <button 
              onClick={() => setView('bot_maker')}
              className={`flex items-center gap-1.5 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 ${view === 'bot_maker' ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'text-zinc-400 hover:text-amber-300 hover:bg-zinc-900/60'}`}
            >
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span>BOT_MAKER555</span>
            </button>
            <button 
              onClick={() => setView('bot_tjrib')}
              className={`flex items-center gap-1.5 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 ${view === 'bot_tjrib' ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30' : 'text-zinc-400 hover:text-cyan-300 hover:bg-zinc-900/60'}`}
            >
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Bot_tjrib55</span>
            </button>
            <button 
              onClick={() => setView('emotes')}
              className={`px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 ${view === 'emotes' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'}`}
            >
              دليل الرقصات ({emotes.length})
            </button>
            <button 
              onClick={() => setView('create')}
              className="flex items-center gap-1 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-lg shadow-md shadow-indigo-600/15 transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>جديد</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8">
        
        {/* VIEW 1: LOBBY (HOME) */}
        {view === 'lobby' && (
          <div className="space-y-10 animate-fade-in">
            {/* Hero Section */}
            <div className="relative rounded-3xl overflow-hidden border border-zinc-800/80 bg-gradient-to-r from-[#121218] to-[#181826] p-8 sm:p-12 shadow-2xl">
              <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
              <div className="relative max-w-2xl space-y-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Sparkles className="w-3.5 h-3.5" />
                  أهلاً بك مجدداً في لوحة التحكم
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                  Welcome back! Build and manage your real Highrise bots 🚀
                </h2>
                <p className="text-zinc-400 leading-relaxed text-sm sm:text-base">
                  نظام حقيقي ومتكامل للتحكم ببوتات Highrise مباشرة عبر خوادم اللعبة الرسمية. قم ببرمجة سلوك البوت، ومراقبة سجله اللحظي، والتفاعل مع اللاعبين داخل غرفتك بأمان وثبات 100%.
                </p>
                <div className="pt-4 flex flex-wrap items-center gap-4">
                  <button 
                    onClick={() => setView('create')}
                    className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl shadow-lg shadow-indigo-600/20 transition-all hover:-translate-y-0.5"
                  >
                    <Plus className="w-5 h-5" />
                    إنشاء بوت جديد
                  </button>
                  <button 
                    onClick={() => setView('manage')}
                    className="flex items-center gap-2 px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold rounded-xl border border-zinc-700/80 transition-all hover:-translate-y-0.5"
                  >
                    <Layers className="w-5 h-5" />
                    لوحة البوتات الحالية
                  </button>
                  <button
                    onClick={() => setView('bot_maker')}
                    className="flex items-center gap-2 px-6 py-3 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-semibold rounded-xl border border-amber-500/30 transition-all hover:-translate-y-0.5"
                  >
                    <Crown className="w-5 h-5 text-amber-400" />
                    قسم BOT_MAKER555
                  </button>
                  <button
                    onClick={() => setView('bot_tjrib')}
                    className="flex items-center gap-2 px-6 py-3 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 font-semibold rounded-xl border border-cyan-500/30 transition-all hover:-translate-y-0.5"
                  >
                    <Cpu className="w-5 h-5 text-cyan-400" />
                    قسم Bot_tjrib55 الذكي
                  </button>
                  <button
                    onClick={handleDownloadCommandsJson}
                    className="flex items-center gap-2 px-6 py-3 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-300 font-semibold rounded-xl border border-emerald-500/30 transition-all hover:-translate-y-0.5"
                  >
                    <Download className="w-5 h-5 text-emerald-400" />
                    تحميل أوامر البوت (JSON)
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Stats & Info */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#121218]/90 border border-zinc-800/80 rounded-2xl p-6 relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400 text-sm font-semibold">إجمالي البوتات</span>
                  <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center text-zinc-300">
                    <BotIcon className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4">
                  <span className="text-3xl font-extrabold text-white">{bots.length}</span>
                  <span className="text-zinc-500 text-xs block mt-1">مسجلة بالخادم حالياً</span>
                </div>
              </div>

              <div className="bg-[#121218]/90 border border-zinc-800/80 rounded-2xl p-6 relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400 text-sm font-semibold">البوتات النشطة</span>
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                    <Play className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4">
                  <span className="text-3xl font-extrabold text-emerald-400">
                    {bots.filter(b => b.status === 'Running').length}
                  </span>
                  <span className="text-zinc-500 text-xs block mt-1">متصلة بغرف اللعبة الآن</span>
                </div>
              </div>

              <div className="bg-[#121218]/90 border border-zinc-800/80 rounded-2xl p-6 relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400 text-sm font-semibold">تنبيهات الأخطاء</span>
                  <div className="w-10 h-10 rounded-lg bg-rose-500/10 flex items-center justify-center text-rose-400">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4">
                  <span className="text-3xl font-extrabold text-rose-400">
                    {bots.filter(b => b.status === 'Error').length}
                  </span>
                  <span className="text-zinc-500 text-xs block mt-1">تتطلب فحص مفتاح الاتصال</span>
                </div>
              </div>
            </div>

            {/* Quick Tutorial */}
            <div className="bg-[#101015] border border-zinc-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-400" />
                كيفية البدء والربط الفعلي 100%:
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-zinc-400">
                <div className="space-y-2 p-4 rounded-xl bg-zinc-900/40 border border-zinc-800/50">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-400 text-xs">1</span>
                    احصل على توكن البوت
                  </div>
                  <p className="text-xs leading-relaxed">
                    توجه إلى موقع مطوري Highrise الرسمي (Highrise Create Portal) وقم بإنشاء بوت جديد لنسخ توكن الاتصال الفريد الخاص به.
                  </p>
                </div>
                <div className="space-y-2 p-4 rounded-xl bg-zinc-900/40 border border-zinc-800/50">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-400 text-xs">2</span>
                    انسخ رابط الغرفة
                  </div>
                  <p className="text-xs leading-relaxed">
                    من داخل اللعبة، انسخ رابط الغرفة المباشر أو الـ URL الخاص بها. وسيقوم محركنا باستخراج معرّف الغرفة (24 حرف) تلقائياً ودون عناء.
                  </p>
                </div>
                <div className="space-y-2 p-4 rounded-xl bg-zinc-900/40 border border-zinc-800/50">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-400 text-xs">3</span>
                    شغل وراقب اللوق
                  </div>
                  <p className="text-xs leading-relaxed">
                    اضغط "Start" وافتح محرر الأكواد لمراقبة شاشة الـ Terminal اللحظية. ستشاهد اتصالات البوت واستجاباته للاعبين مباشرة وفي ثوانٍ!
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: CREATE BOT */}
        {view === 'create' && (
          <div className="max-w-2xl mx-auto bg-[#121218] border border-zinc-800 rounded-3xl p-8 shadow-2xl space-y-6 animate-fade-in">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-xl font-bold text-white">إنشاء بوت Highrise جديد</h2>
                <p className="text-xs text-zinc-400 mt-1">املأ البيانات بالأسفل لربط البوت الفعلي بخوادم اللعبة</p>
              </div>
              <button 
                onClick={() => setView('lobby')}
                className="w-10 h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-3 text-rose-400 text-sm">
                <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <p>{formError}</p>
              </div>
            )}

            <form onSubmit={handleCreateBot} className="space-y-6">
              {/* Bot Names (Fake Name + Real Name) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-zinc-200 block">
                    1. الاسم الوهمي / المستعار (اختياري)
                  </label>
                  <input 
                    type="text" 
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="مثال: بوت الخزينة، بوت الخدمة"
                    className="w-full px-4 py-3 bg-[#181822] border border-zinc-800 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-zinc-500 outline-none transition-all text-sm"
                  />
                  <p className="text-[11px] text-zinc-500">اسم مستعار توضيحي تراه في اللوحة فقط.</p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-zinc-200 block">
                    2. الاسم الحقيقي للبوت (@username)
                  </label>
                  <input 
                    type="text" 
                    value={formRealName}
                    onChange={(e) => setFormRealName(e.target.value)}
                    placeholder="مثال: ola_80 أو Heidi_Bot"
                    className="w-full px-4 py-3 bg-[#181822] border border-zinc-800 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-zinc-500 outline-none transition-all text-sm font-mono dir-ltr"
                  />
                  <p className="text-[11px] text-zinc-500">اليوزر الحقيقي للبوت داخل لعبة Highrise.</p>
                </div>
              </div>

              {/* Bot Token */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-200 block">
                  رمز اتصال البوت (Bot Token) <span className="text-rose-400">*</span>
                </label>
                <input 
                  type="text" 
                  required
                  value={formToken}
                  onChange={(e) => setFormToken(e.target.value)}
                  placeholder="Paste your bot token here"
                  className="w-full px-4 py-3 bg-[#181822] border border-zinc-800 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-zinc-500 outline-none transition-all text-sm font-mono"
                />
                <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-indigo-400" />
                  احصل على توكن البوت من بوابة المطورين: 
                  <a href="https://create.highrise.game" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline inline-flex items-center gap-0.5 ml-1">
                    Highrise Create Portal <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </p>
              </div>

              {/* Room ID or URL */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-zinc-200 block">
                  معرف الغرفة أو رابطها المباشر (Room ID / URL) <span className="text-rose-400">*</span>
                </label>
                <input 
                  type="text" 
                  required
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://high.rs/world?id=6894bd39e3e4a405517cb530..."
                  className="w-full px-4 py-3 bg-[#181822] border border-zinc-800 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-zinc-500 outline-none transition-all text-sm"
                />
                
                {formUrl.trim() && (
                  <div className="p-3 bg-indigo-500/5 border border-indigo-500/20 rounded-lg flex items-center justify-between text-xs">
                    <span className="text-zinc-400">المعرف المستخرج تلقائياً:</span>
                    <span className="font-mono text-indigo-300 font-semibold">{getExtractedIdLive(formUrl) || "صيغة غير مدعومة"}</span>
                  </div>
                )}
                
                <p className="text-[11px] text-zinc-500">انسخ رابط الغرفة الكامل من داخل اللعبة، وسنقوم بالفلترة واستخراج قيمة الـ ID تلقائياً.</p>
              </div>

              {/* Submit Buttons */}
              <div className="pt-4 flex items-center gap-3">
                <button 
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 text-sm"
                >
                  {isLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      جاري إنشاء البوت...
                    </>
                  ) : (
                    <>
                      <Plus className="w-5 h-5" />
                      إتمام وإنشاء البوت
                    </>
                  )}
                </button>
                <button 
                  type="button"
                  onClick={() => setView('manage')}
                  className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold rounded-xl border border-zinc-700/60 transition-all text-sm"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        )}

        {/* VIEW 3: MANAGE BOTS (DASHBOARD) */}
        {view === 'manage' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  Bot Dashboard
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-normal">
                    🛡️ حماية الخزنة الفائقة مفعّلة
                  </span>
                </h2>
                <p className="text-sm text-zinc-400">إدارة وتشغيل بوتات Highrise وتعديل سلوكها البرمجي بأمان كامل</p>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setView('bot_maker')}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold rounded-xl border border-amber-500/35 transition-all text-xs sm:text-sm cursor-pointer"
                  title="فتح قسم صانع البوتات BOT_MAKER555 وتعديل جميع ردود الخاص وصيغ القراءة"
                >
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span>قسم BOT_MAKER555</span>
                </button>
                <button
                  onClick={() => setView('bot_tjrib')}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-bold rounded-xl border border-cyan-500/35 transition-all text-xs sm:text-sm cursor-pointer"
                  title="فتح قسم المبرمج الذكي @Bot_tjrib55 الحصري للأدمن الروحي"
                >
                  <Cpu className="w-4 h-4 text-cyan-400" />
                  <span>قسم Bot_tjrib55</span>
                </button>
                <button
                  onClick={() => {
                    fetchVaultSummary();
                    if (bots.length > 0) {
                      const bestBot = bots.find(b => b.name?.includes("اطوووويل") || b.name?.includes("مغرب")) || bots[0];
                      handleSelectSyncSource(bestBot.id);
                    }
                    setShowDataSyncModal(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-cyan-600/30 to-indigo-600/30 hover:from-cyan-600/50 hover:to-indigo-600/50 text-cyan-300 font-bold rounded-xl border border-cyan-500/40 transition-all text-xs sm:text-sm shadow-md cursor-pointer"
                  title="استنساخ ونقل كافة الإعدادات (نواب أدمن، VIP، ترحيبات، نقاط انتقال، رقصات، حماية) بين البوتات"
                >
                  <RefreshCw className="w-4 h-4 text-cyan-400" />
                  <span>🔄 استنساخ ومزامنة بيانات البوتات</span>
                </button>

                <button
                  onClick={handleRefreshAllBotsInfo}
                  disabled={isRefreshingAllInfo}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-indigo-600/30 to-sky-600/30 hover:from-indigo-600/50 hover:to-sky-600/50 disabled:opacity-60 text-sky-300 font-bold rounded-xl border border-sky-500/40 transition-all text-xs sm:text-sm shadow-md cursor-pointer"
                  title="جلب وتحديث الاسم الحقيقي لكل بوت واسم الغرفة المتواجد فيها مباشرة من Highrise"
                >
                  <RefreshCw className={`w-4 h-4 text-sky-400 ${isRefreshingAllInfo ? 'animate-spin' : ''}`} />
                  <span>{isRefreshingAllInfo ? 'جاري التحديث...' : '🔍 تحديث الأسماء والغرف'}</span>
                </button>

                <button
                  onClick={() => setShowMultiBotModal(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-purple-600/30 to-pink-600/30 hover:from-purple-600/50 hover:to-pink-600/50 text-purple-300 font-bold rounded-xl border border-purple-500/40 transition-all text-xs sm:text-sm shadow-md cursor-pointer"
                  title="نظام تشغيل حتى 100 بوت في نفس الغرفة معاً وحماية التعايش مع الأدوات الخارجية"
                >
                  <BotIcon className="w-4 h-4 text-purple-400" />
                  <span>🤖 تشغيل 100 بوت وحماية الأدوات</span>
                </button>

                <button
                  onClick={handleRestoreFromVault}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 font-medium rounded-xl border border-emerald-500/30 transition-all text-xs sm:text-sm"
                  title="استرجاع كافة البوتات من الخزنة الاحتياطية"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>استرجاع البوتات من الخزنة</span>
                </button>

                <button
                  onClick={handleDownloadCommandsJson}
                  className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-300 font-medium rounded-xl border border-emerald-500/30 transition-all text-xs sm:text-sm"
                  title="تحميل ملف بصيغة JSON يحتوي على جميع أوامر البوت"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>تحميل أوامر البوت JSON</span>
                </button>

                <button
                  onClick={handleExportBackup}
                  className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium rounded-xl border border-zinc-700/60 transition-all text-xs sm:text-sm"
                  title="تصدير ملف نسخة احتياطية لجميع البوتات"
                >
                  <Download className="w-4 h-4 text-indigo-400" />
                  <span>تصدير نسخة JSON</span>
                </button>

                <label className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium rounded-xl border border-zinc-700/60 transition-all text-xs sm:text-sm cursor-pointer">
                  <Upload className="w-4 h-4 text-amber-400" />
                  <span>استيراد نسخة</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </label>

                <button 
                  onClick={() => setView('create')}
                  className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-all shadow-md shadow-indigo-600/10 text-xs sm:text-sm"
                >
                  <Plus className="w-4 h-4" />
                  + New Bot
                </button>
              </div>
            </div>

            {bots.length === 0 ? (
              <div className="border border-zinc-800 border-dashed rounded-3xl p-10 text-center max-w-xl mx-auto space-y-6 bg-[#121218]/40">
                <div className="w-16 h-16 rounded-2xl bg-zinc-800/60 flex items-center justify-center text-zinc-500 mx-auto">
                  <BotIcon className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-white">لا يوجد أي بوتات معروضة حالياً</h3>
                  <p className="text-sm text-zinc-400 max-w-md mx-auto">
                    إذا كان لديك بوتات سابقة تم حفظها، اضغط على زر <strong className="text-emerald-400">استرجاع البوتات من الخزنة</strong> أدناه لاستعادتها فوراً!
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button 
                    onClick={handleRestoreFromVault}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-emerald-600/10"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    استرجاع البوتات من الخزنة
                  </button>
                  <label className="flex items-center gap-2 px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold rounded-xl text-sm transition-all cursor-pointer border border-zinc-700/60">
                    <Upload className="w-4 h-4 text-amber-400" />
                    استيراد ملف JSON
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </label>
                  <button 
                    onClick={() => setView('create')}
                    className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-indigo-600/10"
                  >
                    <Plus className="w-4 h-4" />
                    إنشاء بوت جديد
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {bots.map((bot) => (
                  <div key={bot.id} className="bg-[#121218] border border-zinc-800/95 hover:border-zinc-700/80 rounded-2xl p-6 shadow-xl transition-all duration-300 relative group flex flex-col justify-between space-y-5">
                    
                    {/* Top segment */}
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          {/* Fake / Custom Name assigned by user */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-lg font-bold text-white group-hover:text-indigo-400 transition-colors truncate">
                              {bot.name}
                            </h3>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800/80 text-zinc-400 border border-zinc-700/50 font-medium">
                              الاسم الوهمي
                            </span>
                          </div>

                          {/* Real Bot Username */}
                          <div className="flex items-center gap-2 text-xs flex-wrap pt-0.5">
                            <span className="text-zinc-400 font-semibold flex items-center gap-1">
                              <BotIcon className="w-3.5 h-3.5 text-indigo-400" />
                              الاسم الحقيقي للبوت:
                            </span>
                            <span className={`font-bold px-2.5 py-0.5 rounded-md font-mono dir-ltr border ${
                              (bot.realName || bot.bot_name)
                                ? 'text-indigo-200 bg-indigo-950/60 border-indigo-500/40'
                                : 'text-zinc-400 bg-zinc-900/80 border-zinc-700/60'
                            }`}>
                              {bot.realName
                                ? `@${bot.realName.replace(/^@/, '')}`
                                : (bot.bot_name ? `@${bot.bot_name.replace(/^@/, '')}` : 'غير معروف بعد')}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRefreshBotInfo(bot.id)}
                              disabled={refreshingBotInfoId === bot.id}
                              className="text-sky-300 hover:text-white bg-sky-950/60 hover:bg-sky-800/70 border border-sky-500/30 text-[11px] px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="جلب الاسم الحقيقي للبوت واسم الغرفة مباشرة من Highrise"
                            >
                              <RefreshCw className={`w-3 h-3 ${refreshingBotInfoId === bot.id ? 'animate-spin' : ''}`} />
                              <span>تحديث</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditNameModal(bot)}
                              className="text-zinc-400 hover:text-indigo-300 bg-zinc-800/70 hover:bg-zinc-800 border border-zinc-700/60 text-[11px] px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer"
                              title="تعديل اسم البوت الوهمي والحقيقي"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>تعديل</span>
                            </button>
                          </div>

                          <span className="text-[10px] font-mono text-zinc-500 block pt-0.5">ID: {bot.id}</span>
                        </div>
                        {getStatusBadge(bot.status, bot.errorDetails, bot.heartbeat)}
                      </div>

                      <div className="space-y-2 text-xs text-zinc-400 pt-1">
                        {/* Room Name Box */}
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-900/75 border border-zinc-800/90">
                          <div className="flex items-center gap-2 min-w-0">
                            <Home className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                            <span className="font-semibold text-zinc-300 flex-shrink-0">اسم الغرفة:</span>
                            <span
                              className={`font-bold truncate ${
                                (bot.roomName || bot.room_name) ? 'text-emerald-300' : 'text-zinc-500'
                              }`}
                              title={bot.roomName || bot.room_name || 'غير معروف بعد'}
                            >
                              {bot.roomName || bot.room_name || 'جاري التحقق...'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-zinc-300">Room ID:</span>
                          <span className="font-mono text-zinc-400 bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800/40">
                            {bot.roomId}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0 w-full overflow-hidden">
                          <span className="font-semibold text-zinc-300 flex-shrink-0">Room Link:</span>
                          <a 
                            href={bot.originalUrl} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-indigo-400 hover:underline flex items-center gap-1 min-w-0 truncate text-xs"
                            title={bot.originalUrl}
                          >
                            <span className="truncate">{bot.originalUrl}</span>
                            <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* Room privilege / multi-bot visibility notice inside card */}
                    {bot.status === 'Running' && (bot.privilegeWarning || bot.visibilityWarning) && (
                      <div className="p-3 bg-amber-500/10 border border-amber-500/25 rounded-xl text-xs text-amber-300 space-y-1">
                        <span className="font-bold block">تنبيه الظهور وصلاحيات الغرفة:</span>
                        {bot.privilegeWarning && <p className="leading-relaxed">{bot.privilegeWarning}</p>}
                        {bot.visibilityWarning && <p className="leading-relaxed">{bot.visibilityWarning}</p>}
                      </div>
                    )}

                    {/* Error display inside card */}
                    {bot.status === 'Error' && bot.errorDetails && (
                      <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 space-y-1">
                        <span className="font-bold block">تفاصيل الخطأ اللحظي:</span>
                        <p className="font-mono whitespace-pre-wrap max-h-20 overflow-y-auto pr-1">
                          {typeof bot.errorDetails === 'object' 
                            ? (bot.errorDetails.message || JSON.stringify(bot.errorDetails)) 
                            : String(bot.errorDetails)}
                        </p>
                      </div>
                    )}

                    {/* Bottom buttons segment */}
                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-800/80">
                      {bot.status === 'Running' ? (
                        <>
                          <button 
                            onClick={() => handleStopBot(bot.id)}
                            className="flex-1 min-w-[100px] py-2.5 bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-600/30 font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5" />
                            Stop Bot
                          </button>
                          {bot.heartbeat?.isStandby && (
                            <button
                              onClick={() => handleClaimBot(bot.id)}
                              className="py-2.5 px-3 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 text-xs shadow-md shadow-amber-600/30 animate-pulse border border-amber-400/40 cursor-pointer"
                              title="هناك أداة أخرى تعمل بنفس التوكن. انقر هنا لاستعادة السيطرة فوراً وإعطاء الأولوية لموقعك!"
                            >
                              <Zap className="w-3.5 h-3.5 fill-current" />
                              <span>⚡ استعادة السيطرة</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <button 
                          onClick={() => handleStartBot(bot.id)}
                          className="flex-1 min-w-[100px] py-2.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-600/30 font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 text-xs"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Start Bot
                        </button>
                      )}

                      <button
                        onClick={() => {
                          setLogsModalBot(bot);
                          setShowLogsModal(true);
                        }}
                        className="px-3.5 py-2.5 bg-gradient-to-r from-emerald-600/30 to-cyan-600/30 hover:from-emerald-600 hover:to-cyan-600 text-emerald-300 hover:text-white border border-emerald-500/40 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs shadow-md shadow-emerald-600/10 cursor-pointer"
                        title="عرض السجلات اللحظية المباشرة للبوت في الغرفة"
                      >
                        <Terminal className="w-4 h-4 text-emerald-400" />
                        <span>📜 سجلات البوت (Logs)</span>
                      </button>

                      <button
                        onClick={() => {
                          setControlBot(bot);
                          setShowBotControlModal(true);
                          fetchBotConfigData(bot.id);
                        }}
                        className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-extrabold rounded-xl transition-all flex items-center gap-2 text-xs shadow-md shadow-indigo-600/20 cursor-pointer border border-indigo-400/30"
                        title="أداة التحكم بالموقع إلى جانب الغرفة (شات مباشر، توجه للاعبين، إرسال رسائل)"
                      >
                        <Gamepad2 className="w-4 h-4 text-indigo-200" />
                        <span>🎮 أداة التحكم بالبوت</span>
                      </button>

                      <button
                        onClick={() => {
                          setOutfitModalBot(bot);
                          setShowOutfitModal(true);
                        }}
                        className="px-3.5 py-2.5 bg-gradient-to-r from-pink-600/25 to-fuchsia-600/25 hover:from-pink-600 hover:to-fuchsia-600 text-pink-300 hover:text-white border border-pink-500/40 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer shadow-sm"
                        title="أداة تلبيس وحذف قطع ملابس البوت عبر الرابط أو الحقيبة"
                      >
                        <Shirt className="w-4 h-4 text-pink-400" />
                        <span>👗 أداة اللبس</span>
                      </button>

                      <button 
                        onClick={() => openWelcomesModal(bot)}
                        className="px-3.5 py-2.5 bg-gradient-to-r from-emerald-600/25 to-teal-600/25 hover:from-emerald-600 hover:to-teal-600 text-emerald-300 hover:text-white border border-emerald-500/40 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer shadow-sm"
                        title="إدارة رسائل الترحيب، التوديع، والإعلانات الدورية في شات الغرفة"
                      >
                        👋 الترحيب والإعلانات الدورية 📣
                      </button>

                      <button 
                        onClick={() => {
                          setFetchShortcutsBot(bot);
                          setQuickProgBot(bot);
                          fetchBotConfigData(bot.id);
                          setShowFetchShortcutsModal(true);
                        }}
                        className="px-3.5 py-2.5 bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/30 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer"
                        title="أداة اختصارات أمر 'اجلب / هات' للمستخدمين"
                      >
                        🧲 اختصارات اجلب/هات
                      </button>

                      <button 
                        onClick={() => {
                          setVipModalBot(bot);
                          setQuickProgBot(bot);
                          fetchBotConfigData(bot.id);
                          setShowVipModal(true);
                        }}
                        className="px-3.5 py-2.5 bg-purple-600/20 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/30 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer"
                        title="أداة الإعلان الجماعي الخاصة بأعضاء VIP والإدارة"
                      >
                        👑 أداة إعلان VIP
                      </button>

                      <button 
                        onClick={() => {
                          setSecAdminBot(bot);
                          setQuickProgBot(bot);
                          fetchBotConfigData(bot.id);
                          setShowSecAdminModal(true);
                        }}
                        className="px-3.5 py-2.5 bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/30 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer"
                        title="إضافة نائب أدمن (أدمن ثانوي) عبر ID أو اسم المستخدم مع تعيين VIP والحماية القصوى"
                      >
                        <ShieldCheck className="w-4 h-4 text-cyan-400" />
                        👥 نائب أدمن وحماية
                      </button>

                      <button 
                        onClick={() => {
                          setAutoKickBot(bot);
                          setQuickProgBot(bot);
                          fetchBotConfigData(bot.id);
                          setShowAutoKickModal(true);
                        }}
                        className="px-3.5 py-2.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer"
                        title="أداة الطرد التلقائي لطرد الأشخاص فور دخولهم الغرفة تلقائياً"
                      >
                        <UserX className="w-4 h-4 text-rose-400" />
                        🚫 أداة الطرد التلقائي
                      </button>

                      <button 
                        onClick={() => {
                          setDisableFeaturesBot(bot);
                          setQuickProgBot(bot);
                          fetchBotConfigData(bot.id);
                          setShowDisableFeaturesModal(true);
                        }}
                        className="px-3.5 py-2.5 bg-rose-500/25 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer shadow-sm"
                        title="أداة توقيف وتعطيل أي ميزة أو أمر موجود في البوت بشكل فردي ومفصل"
                      >
                        <Power className="w-4 h-4 text-rose-400" />
                        🛑 توقيف ميزات البوت
                      </button>

                      <button 
                        onClick={() => openTokenChangeModal(bot)}
                        className="px-3.5 py-2.5 bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-600 hover:to-yellow-600 text-amber-300 hover:text-white border border-amber-500/40 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer shadow-sm"
                        title="أداة تغيير وتحديث توكن البوت (API Token)"
                      >
                        <Key className="w-4 h-4 text-amber-400" />
                        <span>🔑 أداة تغيير التوكن</span>
                      </button>

                      <button 
                        onClick={() => openQuickProgModal(bot)}
                        className="px-3 py-2.5 bg-[#1a1a26] hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800/80 font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs"
                        title="البرمجة السريعة وميزات البوت"
                      >
                        <Settings className="w-4 h-4" />
                        البرمجة السريعة
                      </button>

                      <button 
                        onClick={() => openEditor(bot)}
                        className="px-3 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800/60 font-bold rounded-xl transition-all flex items-center gap-1 text-xs"
                        title="تعديل السلوك البرمجي"
                      >
                        <Code className="w-4 h-4" />
                        Code Editor
                      </button>

                      <button 
                        onClick={() => openTokenChangeModal(bot)}
                        className="px-3 py-2.5 bg-amber-600/15 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-600/30 font-bold rounded-xl transition-all flex items-center justify-center"
                        title="تغيير توكن البوت"
                      >
                        <Key className="w-4 h-4" />
                      </button>

                      <button 
                        onClick={() => openRoomChangeModal(bot)}
                        className="px-3 py-2.5 bg-purple-600/15 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-600/30 font-bold rounded-xl transition-all flex items-center justify-center"
                        title="تغيير الغرفة"
                      >
                        <MapPin className="w-4 h-4" />
                      </button>

                      <button 
                        onClick={() => handleDeleteBot(bot)}
                        className="px-3 py-2.5 bg-rose-600/10 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-600/20 rounded-xl transition-all flex items-center justify-center"
                        title="حذف البوت"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 4: CODE EDITOR & LIVE TERMINAL LOGS */}
        {view === 'editor' && selectedBot && (
          <div className="space-y-6 animate-fade-in">
            {/* Editor Top Navigation Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#121218] border border-zinc-800 p-5 rounded-2xl shadow-lg">
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setView('manage')}
                  className="w-10 h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all border border-zinc-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    {selectedBot.name} 
                    <span className="text-xs bg-zinc-800 text-zinc-400 font-mono px-2 py-0.5 rounded">Editor</span>
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">برمجة منطق البوت وتحرير استجابات الأحداث بلغة JavaScript</p>
                </div>
              </div>

              {/* Real-time status */}
              <div className="flex items-center gap-3 self-start md:self-auto">
                {getStatusBadge(selectedBot.status, selectedBot.errorDetails, selectedBot.heartbeat)}
                <div className="h-6 w-px bg-zinc-800" />
                <div className="flex items-center gap-2">
                  {selectedBot.status === 'Running' ? (
                    <button 
                      onClick={() => handleStopBot(selectedBot.id)}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-amber-600/15"
                    >
                      <Square className="w-3.5 h-3.5" />
                      إيقاف البوت
                    </button>
                  ) : (
                    <button 
                      onClick={() => handleStartBot(selectedBot.id)}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-emerald-600/15"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      تشغيل البوت
                    </button>
                  )}
                  <button 
                    onClick={handleSaveCode}
                    disabled={isLoading}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-indigo-600/15"
                  >
                    {isLoading ? "جاري الحفظ..." : "حفظ الكود"}
                  </button>
                </div>
              </div>
            </div>

            {/* Note banner */}
            <div className="flex flex-col gap-3">
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center gap-2.5 text-xs text-amber-400">
                <Info className="w-4 h-4 flex-shrink-0" />
                <p className="font-medium">Changes take effect after you restart the bot. (تسري التعديلات فقط بعد إعادة تشغيل البوت)</p>
              </div>
              <div className="p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex flex-col gap-1.5 text-xs text-indigo-300">
                <div className="flex items-center gap-2 font-bold">
                  <span className="flex h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
                  <span>تحديث هام لـ Highrise SDK (إصدار 1.1.7+):</span>
                </div>
                <p className="leading-relaxed text-right" dir="rtl">
                  تم توحيد مسميات الأحداث في التحديث الجديد للمكتبة. إذا كنت تقوم ببرمجة البوت مخصصاً أو تكتب أكواد استجابة، يرجى تعديل كودك لاستخدام الأسماء الجديدة الموحدة لكي يتلقى البوت الأوامر بنجاح:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1 font-mono text-[11px]">
                  <div className="bg-zinc-950/60 p-2 rounded border border-zinc-850">
                    <span className="text-emerald-400 block mb-0.5">💬 استقبال الدردشة (الأوامر):</span>
                    استخدم <code className="bg-indigo-950/80 text-white px-1 py-0.5 rounded">'chatCreate'</code> بدلاً من <code className="text-zinc-500 line-through">'chatMessageCreate'</code>
                  </div>
                  <div className="bg-zinc-950/60 p-2 rounded border border-zinc-850">
                    <span className="text-emerald-400 block mb-0.5">🚶 تتبع حركة اللاعبين:</span>
                    استخدم <code className="bg-indigo-950/80 text-white px-1 py-0.5 rounded">'playerMove'</code> بدلاً من <code className="text-zinc-500 line-through">'trackPlayerMovement'</code>
                  </div>
                </div>
              </div>
            </div>

            {/* Editor & Logs Workspace Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* Code Editor Container */}
              <div className="lg:col-span-7 bg-[#121218] border border-zinc-800 rounded-2xl flex flex-col overflow-hidden shadow-xl min-h-[500px]">
                <div className="h-11 bg-zinc-950 px-4 flex items-center justify-between border-b border-zinc-850">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-rose-500/80" />
                    <span className="w-3 h-3 rounded-full bg-amber-500/80" />
                    <span className="w-3 h-3 rounded-full bg-emerald-500/80" />
                    <span className="text-xs font-mono text-zinc-400 ml-2">bot_logic.cjs</span>
                  </div>
                  <span className="text-[10px] bg-zinc-900 px-2 py-0.5 rounded text-zinc-500 font-mono">JavaScript SDK</span>
                </div>

                <div className="flex-1 flex bg-[#16161f] font-mono text-sm relative">
                  {/* Fake Line Numbers */}
                  <div className="w-12 bg-[#121218] text-zinc-600 text-right pr-3 pl-1 select-none py-4 border-r border-zinc-900 text-xs">
                    {Array.from({ length: editorCode.split("\n").length || 1 }).map((_, i) => (
                      <div key={i} className="h-5">{i + 1}</div>
                    ))}
                  </div>

                  {/* Real Code Textarea */}
                  <textarea
                    value={editorCode}
                    onChange={(e) => setEditorCode(e.target.value)}
                    spellCheck={false}
                    className="flex-1 p-4 bg-[#14141a]/95 text-indigo-100 placeholder-zinc-600 font-mono text-xs focus:outline-none resize-none leading-5 h-full min-h-[480px] overflow-y-auto"
                  />
                </div>
              </div>

              {/* Console Logs & Documentation Container */}
              <div className="lg:col-span-5 bg-[#0e0e13] border border-zinc-800 rounded-2xl flex flex-col overflow-hidden shadow-xl min-h-[500px]">
                {/* Custom Tab Selector Header */}
                <div className="bg-zinc-950 border-b border-zinc-850 flex items-stretch justify-between select-none">
                  <div className="flex">
                    <button
                      onClick={() => setEditorRightTab('logs')}
                      className={`h-11 px-4 flex items-center gap-2 border-r border-zinc-900 text-xs font-bold transition-all ${
                        editorRightTab === 'logs'
                          ? "bg-[#0e0e13] text-indigo-400 border-b-2 border-b-indigo-500"
                          : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                      }`}
                    >
                      <Terminal className={`w-3.5 h-3.5 ${editorRightTab === 'logs' ? 'animate-pulse' : ''}`} />
                      <span>السجلات (Logs)</span>
                    </button>
                    <button
                      onClick={() => setEditorRightTab('docs')}
                      className={`h-11 px-4 flex items-center gap-2 border-r border-zinc-900 text-xs font-bold transition-all ${
                        editorRightTab === 'docs'
                          ? "bg-[#0e0e13] text-indigo-400 border-b-2 border-b-indigo-500"
                          : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                      <span>التعليمات (Docs)</span>
                      <span className="bg-indigo-500/10 text-indigo-300 text-[9px] px-1.5 py-0.5 rounded border border-indigo-500/20">دليل المطور</span>
                    </button>
                  </div>

                  {editorRightTab === 'logs' && (
                    <div className="flex items-center gap-2 px-3">
                      <button 
                        onClick={() => setIsLogPolling(!isLogPolling)}
                        className={`text-[9px] font-semibold px-2 py-0.5 rounded border transition-all ${isLogPolling ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}
                      >
                        {isLogPolling ? "Polling On" : "Polling Paused"}
                      </button>
                      <button 
                        onClick={() => setLogs([])}
                        className="text-[9px] bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white px-2 py-0.5 rounded font-mono"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                {/* Tab Content 1: Live Terminal Logs */}
                {editorRightTab === 'logs' ? (
                  <div 
                    ref={terminalContainerRef}
                    className="flex-1 p-4 bg-black/95 font-mono text-[11px] text-zinc-300 space-y-1.5 overflow-y-auto max-h-[420px] select-text animate-fade-in"
                  >
                    {logs.length === 0 ? (
                      <div className="text-zinc-600 italic h-full flex items-center justify-center pt-20 select-none text-center">
                        Waiting for log data streams... <br />
                        <span className="text-xs text-zinc-700">(بانتظار تدفق السجلات اللحظية بعد تشغيل البوت)</span>
                      </div>
                    ) : (
                      logs.map((log, i) => {
                        let colorClass = "text-zinc-300";
                        if (log.includes("[ERROR]") || log.toLowerCase().includes("error") || log.toLowerCase().includes("fail")) {
                          colorClass = "text-rose-400 bg-rose-950/20 px-1 py-0.5 rounded border border-rose-900/10";
                        } else if (log.includes("[Join]")) {
                          colorClass = "text-emerald-400 font-semibold";
                        } else if (log.includes("[Leave]")) {
                          colorClass = "text-amber-400";
                        } else if (log.includes("[Chat]")) {
                          colorClass = "text-sky-300";
                        } else if (log.includes("[Status Update]")) {
                          colorClass = "text-indigo-400 font-semibold";
                        } else if (log.includes("Connected") || log.includes("✨")) {
                          colorClass = "text-emerald-400 font-bold";
                        }

                        return (
                          <div key={i} className={`whitespace-pre-wrap leading-relaxed ${colorClass}`}>
                            {log}
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  /* Tab Content 2: Comprehensive Arabic Documentation for Bot Developers */
                  <div className="flex-1 p-5 bg-[#0e0e14] text-zinc-300 overflow-y-auto max-h-[420px] space-y-5 text-right select-text animate-fade-in" dir="rtl">
                    <div className="p-3.5 bg-indigo-950/20 border border-indigo-500/20 rounded-xl space-y-1">
                      <h4 className="text-xs font-bold text-indigo-300 flex items-center gap-1">⚡ بيئة تشغيل الكود المخصص:</h4>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        يعمل كودك على السيرفر في بيئة <b>Node.js (CommonJS)</b> ومحملة مسبقاً بمكتبة <b>highrise.sdk (الإصدار الحديث 1.1.7+)</b>.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5 border-b border-zinc-800 pb-1.5">
                        <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                        ١. استيراد المكتبات وتعريف البوت الأساسي
                      </h4>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        استخدم دائماً التدوين التقليدي لـ <code>require</code> لجلب المكتبات، لأن البيئة <b>لا تدعم</b> كلمة <code>import</code> بشكل مباشر خارج الموديل:
                      </p>
                      <div className="relative font-mono text-[10px] bg-black/60 p-3 rounded-lg border border-zinc-850 text-left" dir="ltr">
                        <pre className="text-indigo-200 leading-relaxed">
{`const { Highrise, GatewayIntentBits } = require("highrise.sdk");

const bot = new Highrise({
  intents: [
    GatewayIntentBits.Ready,
    GatewayIntentBits.Messages,
    GatewayIntentBits.Joins,
    GatewayIntentBits.Leaves,
    GatewayIntentBits.Reactions,
    GatewayIntentBits.Emotes,
    GatewayIntentBits.Movements
  ],
  reconnect: 5
});`}
                        </pre>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5 border-b border-zinc-800 pb-1.5">
                        <Activity className="w-3.5 h-3.5 text-emerald-400" />
                        ٢. أهم أحداث البوت الموحدة (Events)
                      </h4>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        قم بالاستماع للأحداث لمعالجة حركات ورسائل اللاعبين وتلقي الأوامر:
                      </p>
                      
                      <div className="space-y-2.5 font-mono text-[10px]" dir="ltr">
                        <div className="bg-black/50 p-3 rounded-lg border border-zinc-850 text-left">
                          <span className="text-emerald-400 font-bold block mb-1">// استقبال رسالة أو أمر في الغرفة</span>
                          <span className="text-indigo-300">{"bot.on('chatCreate', (user, message) => {"}</span>
                          <span className="text-zinc-500 block pl-3">{"console.log(`الرسالة: ${message} من اللاعب: ${user.username}`);"}</span>
                          <span className="text-indigo-300">{"});"}</span>
                        </div>

                        <div className="bg-black/50 p-3 rounded-lg border border-zinc-850 text-left">
                          <span className="text-emerald-400 font-bold block mb-1">// تتبع حركة وموقع اللاعبين في الغرفة</span>
                          <span className="text-indigo-300">{"bot.on('playerMove', (user, position) => {"}</span>
                          <span className="text-zinc-500 block pl-3">{"// الإحداثيات: position.x , position.y , position.z , position.facing"}</span>
                          <span className="text-indigo-300">{"});"}</span>
                        </div>

                        <div className="bg-black/50 p-3 rounded-lg border border-zinc-850 text-left">
                          <span className="text-emerald-400 font-bold block mb-1">// دخول لاعب جديد للغرفة</span>
                          <span className="text-indigo-300">{"bot.on('playerJoin', (user, position) => {"}</span>
                          <span className="text-zinc-500 block pl-3">{"bot.message.send(`مرحباً بك يا @${user.username} 🌟`);"}</span>
                          <span className="text-indigo-300">{"});"}</span>
                        </div>

                        <div className="bg-black/50 p-3 rounded-lg border border-zinc-850 text-left">
                          <span className="text-emerald-400 font-bold block mb-1">// مغادرة لاعب للغرفة</span>
                          <span className="text-indigo-300">{"bot.on('playerLeave', (user) => {"}</span>
                          <span className="text-zinc-500 block pl-3">{"console.log(`غادر اللاعب: ${user.username}`);"}</span>
                          <span className="text-indigo-300">{"});"}</span>
                        </div>
                      </div>

                      <div className="p-3 bg-indigo-950/30 border border-indigo-500/25 rounded-lg text-[10px] text-indigo-300 leading-normal">
                        💡 <b>تنبيه توافق SDK 1.1.7+:</b> تم دمج ميزة التوافق التلقائي في النظام لترقية الأحداث القديمة (مثل <code>chatMessageCreate</code> و <code>trackPlayerMovement</code>) تلقائياً لمنع أي مشاكل اتصال أو استلام أوامر قد تحدث في كودك المخصص.
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5 border-b border-zinc-800 pb-1.5">
                        <Shirt className="w-3.5 h-3.5 text-purple-400" />
                        ٣. أهم أوامر التحكم بالبوت واللاعبين
                      </h4>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        تسمح لك هذه الطرق (Methods) بالتفاعل مع مجتمع غرفتك وتوجيه البوت:
                      </p>
                      
                      <div className="space-y-2 font-mono text-[10px]" dir="ltr">
                        <div className="bg-black/40 p-2 rounded border border-zinc-850 text-left">
                          <span className="text-emerald-400 block mb-0.5">// إرسال رسالة نصية للغرفة العامة</span>
                          <code className="text-indigo-300">await bot.message.send("النص هنا");</code>
                        </div>
                        <div className="bg-black/40 p-2 rounded border border-zinc-850 text-left">
                          <span className="text-emerald-400 block mb-0.5">// تشغيل رقصة للبوت أو للاعب محدد</span>
                          <code className="text-indigo-300">await bot.player.emote(userId, "emote-dance");</code>
                        </div>
                        <div className="bg-black/40 p-2 rounded border border-zinc-850 text-left">
                          <span className="text-emerald-400 block mb-0.5">// انتقال لاعب محدد لإحداثيات معينة</span>
                          <code className="text-indigo-300">await bot.player.teleport(userId, x, y, z, facing);</code>
                        </div>
                        <div className="bg-black/40 p-2 rounded border border-zinc-850 text-left">
                          <span className="text-emerald-400 block mb-0.5">// طرد لاعب من الغرفة</span>
                          <code className="text-indigo-300">await bot.player.kick(userId);</code>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5 border-b border-zinc-800 pb-1.5">
                        <Database className="w-3.5 h-3.5 text-sky-400" />
                        ٤. نظام حفظ وقراءة البيانات للبوت (Data Storage)
                      </h4>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        يحتوي كل بوت على ملف حفظ بيانات مستقل بصيغة JSON لضمان عدم ضياع المستويات والإعدادات:
                      </p>
                      <div className="relative font-mono text-[10px] bg-black/60 p-3 rounded-lg border border-zinc-850 text-left" dir="ltr">
                        <pre className="text-indigo-200 leading-relaxed">
{`const fs = require('fs');
const path = require('path');

// مسار الحفظ المخصص لكل بوت تلقائياً
const dataPath = path.join(__dirname, '../data', \`bot_data_\${process.env.BOT_ID}.json\`);

// دالة لحفظ وتحديث البيانات بأمان
function saveBotData(data) {
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));
}`}
                        </pre>
                      </div>
                    </div>
                  </div>
                )}

                {/* Console Bottom Bar */}
                <div className="h-10 bg-zinc-950 border-t border-zinc-900 px-4 flex items-center justify-between text-[10px] text-zinc-500 font-mono select-none">
                  <span>Connection: wss://highrise.game/web/webapi</span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping" />
                    System Active
                  </span>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* VIEW 5: EMOTE EXPLORER */}
        {view === 'emotes' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <Music className="w-6 h-6 text-indigo-400" />
                  دليل الرقصات الشامل ({emotes.length} رقصة وحركة)
                </h2>
                <p className="text-sm text-zinc-400">تصفح وابحث عن كافة رقصات وحركات لعبة Highrise المدعومة في البوت</p>
              </div>
              <div className="text-xs bg-zinc-900 border border-zinc-800 px-4.5 py-2.5 rounded-xl flex items-center gap-2 text-zinc-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>جميع الـ {emotes.length} رقصة متوفرة وتعمل تلقائياً بالأرقام</span>
              </div>
            </div>

            {/* Instruction block with universal bot dance sync tool */}
            <div className="p-4 sm:p-5 bg-indigo-500/5 border border-indigo-500/15 rounded-2xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 text-sm text-indigo-300">
              <div className="flex items-start sm:items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 flex-shrink-0">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-white mb-0.5">طريقة تشغيل الرقصات داخل اللعبة:</p>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    بمجرد تشغيل البوت في غرفتك، يمكن لأي لاعب كتابة <strong className="text-indigo-400 font-mono">رقم الرقصة فقط</strong> (مثلاً: <strong className="text-white bg-zinc-800 px-1.5 py-0.5 rounded text-xs font-mono">1</strong> إلى <strong className="text-white bg-zinc-800 px-1.5 py-0.5 rounded text-xs font-mono">{emotes.length}</strong>) في الشات العام، وسيقوم البوت بالبدء برقصها معه في حلقة تكرارية مستمرة. لإيقاف الرقص، يكتب اللاعب كلمة <strong className="text-amber-400">"توقف"</strong>.
                  </p>
                </div>
              </div>

              {/* Universal Bot Sync Tool inside Emotes Guide */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-zinc-950/80 border border-indigo-500/30 p-2.5 rounded-xl self-stretch lg:self-auto">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 animate-spin-slow flex-shrink-0" />
                  <span className="text-xs font-bold text-amber-300 whitespace-nowrap">سحب رقصات بوت:</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    id="syncSourceBotSelect"
                    defaultValue=""
                    className="bg-[#161620] border border-zinc-700 hover:border-indigo-400 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer"
                  >
                    <option value="">-- اختر البوت المصدر --</option>
                    {bots.map((b) => (
                      <option key={b.id} value={b.id}>
                        🤖 {b.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const selectEl = document.getElementById("syncSourceBotSelect") as HTMLSelectElement | null;
                      const sourceId = selectEl?.value;
                      if (!sourceId) {
                        showToast("الرجاء اختيار البوت المراد سحب رقصاته أولاً", "error");
                        return;
                      }
                      if (!selectedBotForEmotes) {
                        setSelectedBotForEmotes("all");
                      }
                      handleMergeFromBot(sourceId);
                    }}
                    className="whitespace-nowrap px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1"
                  >
                    <span>نقل وتطبيق 🔄</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 🎯 Dance Limit Controller Panel */}
            <div className="bg-gradient-to-br from-[#13121f] via-[#121218] to-[#171328] border border-indigo-500/30 p-5 sm:p-6 rounded-2xl shadow-xl space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <Sliders className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-white">ميزة حد الرقصات (Dance Limit Controller)</h3>
                      <span className="bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-mono text-[11px] px-2.5 py-0.5 rounded-full font-bold">
                        الحد الفعّال: {danceLimit} رقصة
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      حدد سقف أرقام الرقصات المتاحة لكافة البوتات (مثال: 280). أي رقم يتجاوز هذا الحد سيرفضه البوت ويرسل رسالة التنبيه الملونة.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start md:self-auto">
                  <button
                    type="button"
                    onClick={() => handleSaveDanceLimit(danceLimit)}
                    disabled={isSavingDanceLimit}
                    className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/20 flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingDanceLimit ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري الحفظ والتطبيق...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>حفظ وتطبيق الحد على كافة البوتات ⚡</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Limit input and presets */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-6 flex flex-col sm:flex-row sm:items-center gap-3 bg-[#0e0e14] border border-zinc-800 p-3.5 rounded-xl">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-zinc-300 whitespace-nowrap">الحد الأقصى للرقصات:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const newV = Math.max(1, danceLimit - 1);
                        setDanceLimit(newV);
                      }}
                      className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center justify-center text-sm transition-all"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={danceLimit}
                      onChange={(e) => setDanceLimit(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-20 h-8 text-center bg-[#161620] border border-indigo-500/40 rounded-lg text-sm text-white outline-none font-bold font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const newV = Math.min(500, danceLimit + 1);
                        setDanceLimit(newV);
                      }}
                      className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center justify-center text-sm transition-all"
                    >
                      +
                    </button>
                  </div>
                  
                  {/* Preset Buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-zinc-500 mr-1">خيارات سريعة:</span>
                    {[
                      { label: "63 (أساسية)", val: 63 },
                      { label: "100", val: 100 },
                      { label: "199", val: 199 },
                      { label: "280 (الكل)", val: 280 }
                    ].map(preset => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => {
                          setDanceLimit(preset.val);
                          handleSaveDanceLimit(preset.val);
                        }}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border font-mono font-medium transition-all ${
                          danceLimit === preset.val
                            ? "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                            : "bg-zinc-900/80 text-zinc-400 hover:text-white border-zinc-800 hover:border-zinc-700"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Range summary status */}
                <div className="lg:col-span-6 bg-indigo-950/20 border border-indigo-500/20 p-3.5 rounded-xl flex items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="font-bold text-white">نطاق الاستجابة النشط للبوتات:</span>
                    </div>
                    <p className="text-zinc-300 text-[11px]">
                      يستجيب البوت للأرقام من <strong className="text-emerald-400 font-mono">1</strong> إلى <strong className="text-emerald-400 font-mono">{danceLimit}</strong>. أي رقم <strong className="text-rose-400 font-mono">≥ {danceLimit + 1}</strong> يرسل تنبيه المنع الملون.
                    </p>
                  </div>
                  <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono font-bold text-xs rounded-lg whitespace-nowrap">
                    1 - {danceLimit}
                  </span>
                </div>
              </div>

              {/* Bot Rejection Message Live Colored Preview */}
              <div className="p-4 bg-[#0a0a0f] border border-zinc-800/90 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                    <span>💬 معاينة رسالة البوت التلقائية عند طلب رقصة فوق الحد ({danceLimit + 1}):</span>
                  </span>
                  <span className="text-[10px] text-zinc-500 font-mono">رسالة ملونة مبرمجة تلقائياً</span>
                </div>

                {/* Simulated Highrise in-game chat box */}
                <div className="p-3 bg-black/60 border border-zinc-800 rounded-lg text-xs leading-relaxed font-semibold">
                  <span className="text-[#FF0000]">عـــــذرا </span>
                  <span className="text-[#EE0000]">لــــم </span>
                  <span className="text-[#DD0000]">يتم </span>
                  <span className="text-[#CC0000]">إضــــافة </span>
                  <span className="text-[#BB0000]">الرقصــــة </span>
                  <span className="text-[#AA0000]">رقم </span>
                  <span className="text-[#990000] font-mono font-bold">{danceLimit + 1} </span>
                  <span className="text-[#990000]">، </span>
                  <span className="text-[#880000]">يمڪــنڪ </span>
                  <span className="text-[#770000]">استخــــدام </span>
                  <span className="text-[#660000]">رقم </span>
                  <span className="text-[#550000]">من </span>
                  <span className="text-[#440000] font-mono font-bold">1 الى {danceLimit}</span>
                </div>

                {/* Raw code preview */}
                <div className="text-[10px] font-mono text-zinc-500 bg-zinc-950 p-2 rounded border border-zinc-900 select-all overflow-x-auto">
                  {`<#FF0000>عـــــذرا <#EE0000>لــــم <#DD0000>يتم <#CC0000>إضــــافة <#BB0000>الرقصــــة <#AA0000>رقم <#990000>${danceLimit + 1} ، <#880000>يمڪــنڪ <#770000>استخــــدام <#660000>رقم <#550000>من <#440000>1 الى ${danceLimit}`}
                </div>
              </div>
            </div>

            {/* ⏱️ Global Dance Repeat Time Controller Panel */}
            <div className="bg-gradient-to-br from-[#12161f] via-[#121218] to-[#131d28] border border-emerald-500/30 p-5 sm:p-6 rounded-2xl shadow-xl space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">وقت الرقصات (الفاصل بين كل تكرار وتكرار)</h3>
                      <span className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-mono text-[11px] px-2.5 py-0.5 rounded-full font-bold">
                        التعديل الحالي: {danceTimeOffset > 0 ? `+${danceTimeOffset}` : danceTimeOffset} ثانية
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      تحكم في زيادة أو إنقاص وقت التكرار بين كل رقصة والأخرى بالثواني لجميع البوتات (تمت زيادة +0.5 ثانية تلقائياً كأساس). يبقى هذا الإعداد محفوظاً ولا يتغير إلا عند تعديله وحفظه يدوياً من هنا.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start md:self-auto">
                  <button
                    type="button"
                    onClick={() => handleSaveDanceTime(danceTimeOffset)}
                    disabled={isSavingDanceTime}
                    className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/20 flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingDanceTime ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري الحفظ والتطبيق...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>حفظ وتطبيق وقت الرقصات على كافة البوتات ⏱️</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-3 bg-[#0e0e14] border border-zinc-800 p-3.5 rounded-xl">
                  <span className="text-xs font-bold text-zinc-300 whitespace-nowrap">تعديل الوقت (ثانية):</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.max(-5, Math.round((danceTimeOffset - 0.1) * 100) / 100);
                        setDanceTimeOffset(next);
                      }}
                      className="px-2.5 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center justify-center text-xs font-mono transition-all"
                      title="إنقاص 0.1 ثانية"
                    >
                      -0.1
                    </button>
                    <input
                      type="number"
                      step={0.1}
                      min={-5}
                      max={15}
                      value={danceTimeOffset}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        if (!Number.isNaN(parsed)) {
                          setDanceTimeOffset(Math.min(15, Math.max(-5, Math.round(parsed * 100) / 100)));
                        } else if (e.target.value === "" || e.target.value === "-") {
                          setDanceTimeOffset(0);
                        }
                      }}
                      className="w-24 h-8 text-center bg-[#161620] border border-emerald-500/40 rounded-lg text-sm text-white outline-none font-bold font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.min(15, Math.round((danceTimeOffset + 0.1) * 100) / 100);
                        setDanceTimeOffset(next);
                      }}
                      className="px-2.5 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center justify-center text-xs font-mono transition-all"
                      title="زيادة 0.1 ثانية"
                    >
                      +0.1
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-zinc-500 mr-1">خيارات سريعة:</span>
                    {[
                      { label: "-0.5ث", val: -0.5 },
                      { label: "الافتراضي (0ث)", val: 0 },
                      { label: "+0.5ث", val: 0.5 },
                      { label: "+1.0ث", val: 1 },
                      { label: "+1.5ث", val: 1.5 }
                    ].map(preset => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => {
                          setDanceTimeOffset(preset.val);
                          handleSaveDanceTime(preset.val);
                        }}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border font-mono font-medium transition-all ${
                          danceTimeOffset === preset.val
                            ? "bg-emerald-600 text-white border-emerald-500 shadow-sm"
                            : "bg-zinc-900/80 text-zinc-400 hover:text-white border-zinc-800 hover:border-zinc-700"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-emerald-950/20 border border-emerald-500/20 p-3.5 rounded-xl flex items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="font-bold text-white">حفظ دائم في كافة البوتات:</span>
                    </div>
                    <p className="text-zinc-300 text-[11px]">
                      يُطبق فوراً على جميع البوتات الحالية والجديدة ويُحفظ سحابياً ولا يتغير تلقائياً أبداً.
                    </p>
                  </div>
                  <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono font-bold text-xs rounded-lg whitespace-nowrap">
                    {danceTimeOffset > 0 ? `+${danceTimeOffset}s` : `${danceTimeOffset}s`}
                  </span>
                </div>
              </div>
            </div>

            {/* 🎨 Custom Emotes Programming Panel */}
            <div className="bg-[#121218] border border-zinc-800 p-6 rounded-2xl shadow-xl space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                    <Settings className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-md font-bold text-white">لوحة برمجة وتخصيص رقصات البوت (Custom Emotes)</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">برمج أي رقم رقصة ليعمل على رقصة نادرة معينة تختارها أنت عبر رابطها</p>
                  </div>
                </div>
                
                {/* Select Bot or All Bots Selector */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                  <span className="text-xs text-zinc-400 whitespace-nowrap font-medium">نطاق تطبيق البرمجة:</span>
                  <select
                    value={selectedBotForEmotes}
                    onChange={(e) => handleSelectBotForEmotes(e.target.value)}
                    className="bg-[#161620] border border-indigo-500/40 hover:border-indigo-500 rounded-xl px-4 py-2 text-xs text-white outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer transition-all"
                  >
                    <option value="">-- اختر النطاق (جماعي أو بوت محدد) --</option>
                    <option value="all" className="font-bold text-indigo-300">
                      🌐 جميع البوتات (تطبيق جماعي كلي على كافة الـ {bots.length} بوت)
                    </option>
                    <optgroup label="🤖 اختر بوت محدد فقط:">
                      {bots.map((b) => (
                        <option key={b.id} value={b.id}>
                          🤖 {b.name} ({b.status === "Running" ? "متصل 🟢" : "متوقف 🔴"})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>

              {!selectedBotForEmotes ? (
                <div className="p-8 text-center bg-zinc-950/20 rounded-xl border border-dashed border-zinc-850 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mx-auto">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-white">اختر نطاق البرمجة من القائمة أعلاه (جميع البوتات أو بوت محدد)</p>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                    تتيح لك هذه الميزة وضع روابط للرقصات النادرة والمخصصة لتطبيقها فورياً إما على كافة بوتاتك دفعة واحدة أو على بوت محدد يدوياً.
                  </p>
                </div>
              ) : customEmotesLoading ? (
                <div className="p-12 text-center space-y-3">
                  <RefreshCw className="w-6 h-6 text-indigo-500 animate-spin mx-auto" />
                  <p className="text-xs text-zinc-400">جاري تحميل إعدادات الرقصات...</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Scope Mode Indicator Banner */}
                  {selectedBotForEmotes === "all" ? (
                    <div className="p-3.5 bg-gradient-to-r from-indigo-900/30 via-indigo-800/20 to-purple-900/30 border border-indigo-500/30 rounded-xl flex items-center justify-between gap-3 text-xs text-indigo-200 shadow-md">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse" />
                        <span className="font-bold">وضع التطبيق الجماعي (كافة البوتات):</span>
                        <span className="text-zinc-300">سيتم برمجة وحفظ هذه الرقصات على <strong>جميع البوتات المسجلة ({bots.length} بوت)</strong> دفعة واحدة!</span>
                      </div>
                      <span className="bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-mono text-[11px] px-2.5 py-1 rounded-lg">
                        {bots.length} بوت
                      </span>
                    </div>
                  ) : (
                    <div className="p-3.5 bg-zinc-900/60 border border-zinc-800 rounded-xl flex items-center justify-between gap-3 text-xs text-zinc-300">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                        <span className="font-bold">وضع التطبيق الفردي:</span>
                        <span>جاري برمجة الرقصات للبوت المخصص: <strong className="text-white font-mono">{bots.find(b => b.id === selectedBotForEmotes)?.name || selectedBotForEmotes}</strong></span>
                      </div>
                      <span className="bg-zinc-800 text-zinc-400 font-mono text-[11px] px-2.5 py-1 rounded-lg">
                        بوت محدد
                      </span>
                    </div>
                  )}
                  {/* Tool: أداة إضافة اختصار (كلمة) أو رقم للرقصة */}
                  <div className="p-4 bg-gradient-to-br from-indigo-950/40 via-zinc-900/90 to-zinc-950 border border-indigo-500/30 rounded-2xl shadow-xl space-y-3.5">
                    <div className="flex items-center justify-between gap-3 border-b border-zinc-800/80 pb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-white">أداة إضافة اختصار (كلمة) أو رقم للرقصة</h3>
                          <p className="text-[11px] text-zinc-400">اختر نوع التعيين (كلمة أو رقم)، أدخل المعرف، ثم الصق رابط الرقصة</p>
                        </div>
                      </div>
                      <span className="text-[10px] bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 px-2.5 py-0.5 rounded-full font-medium">
                        أداة إضافة جديدة ✨
                      </span>
                    </div>

                    {/* In-Game Command Guide Banner */}
                    <div className="p-3 bg-[#0d0d14] border border-indigo-500/20 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-indigo-300">
                      <div className="flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                        <span className="text-[11px] text-zinc-300">
                          <strong>الربط المباشر مع شات اللعبة:</strong> يمكنك أيضاً تعيين أي اختصار رقصة مباشرة من داخل الشات عبر الأمر:
                        </span>
                      </div>
                      <code className="text-[11px] font-mono text-emerald-400 bg-zinc-950 px-2.5 py-1 rounded-lg border border-zinc-800 select-all whitespace-nowrap">
                        تعيين اختصار رقصة البطريق 88 https://high.rs/item?id=idle_layingdown2&type=emote
                      </code>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      {/* Type Selection (اختر اختصار أو رقم) */}
                      <div className="md:col-span-3 space-y-1">
                        <label className="text-[11px] font-bold text-zinc-300 block">
                          نوع التعيين المطلوبة:
                        </label>
                        <div className="grid grid-cols-2 gap-1 p-1 bg-[#0e0e14] border border-zinc-800 rounded-xl">
                          <button
                            type="button"
                            onClick={() => setNewEmoteType("shortcut")}
                            className={`py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                              newEmoteType === "shortcut"
                                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                                : "text-zinc-400 hover:text-white"
                            }`}
                          >
                            <span>🔤 اختصار (كلمة)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewEmoteType("number")}
                            className={`py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                              newEmoteType === "number"
                                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                                : "text-zinc-400 hover:text-white"
                            }`}
                          >
                            <span>🔢 رقم</span>
                          </button>
                        </div>
                      </div>

                      {/* Key Input (الكلمة أو الرقم) */}
                      <div className="md:col-span-3 space-y-1">
                        <label className="text-[11px] font-bold text-zinc-300 block">
                          {newEmoteType === "shortcut" ? "كلمة الاختصار (مثال: سلام، مرحبا):" : "رقم الرقصة (مثال: 5، 15):"}
                        </label>
                        <input
                          type={newEmoteType === "number" ? "number" : "text"}
                          value={newEmoteKey}
                          onChange={(e) => setNewEmoteKey(e.target.value)}
                          placeholder={newEmoteType === "shortcut" ? "مثال: سلام أو مرحبا" : "مثال: 15"}
                          className="w-full px-3 py-2 bg-[#0e0e14] border border-zinc-800 focus:border-indigo-500 rounded-xl outline-none text-xs text-white transition-all font-mono"
                        />
                      </div>

                      {/* Dance Link Input (رابط الرقصة) */}
                      <div className="md:col-span-4 space-y-1">
                        <label className="text-[11px] font-bold text-zinc-300 block">
                          رابط الرقصة من الموقع (https://high.rs/...):
                        </label>
                        <input
                          type="text"
                          value={newEmoteUrl}
                          onChange={(e) => setNewEmoteUrl(e.target.value)}
                          placeholder="الصق رابط الرقصة هنا (https://high.rs/item?id=...)"
                          className="w-full px-3 py-2 bg-[#0e0e14] border border-zinc-800 focus:border-indigo-500 rounded-xl outline-none text-xs text-white transition-all font-mono placeholder-zinc-600"
                        />
                      </div>

                      {/* Submit Button */}
                      <div className="md:col-span-2">
                        <button
                          type="button"
                          onClick={handleAddCustomEmoteShortcut}
                          className="w-full py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-1.5 transition-all"
                        >
                          <Plus className="w-4 h-4" />
                          <span>إضافة التعيين</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Count selector, merge shortcuts, and reset */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4.5 bg-zinc-950/40 rounded-xl border border-zinc-850">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs sm:text-sm font-semibold text-zinc-300">كم رقم افتراضي مخصص للرقصات (العدد)؟</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCustomEmotesCount(Math.max(1, customEmotesCount - 1))}
                          className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center text-sm font-bold transition-all"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          value={customEmotesCount}
                          onChange={(e) => setCustomEmotesCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                          className="w-14 h-7 text-center bg-[#161620] border border-zinc-800 rounded text-xs text-white outline-none font-bold font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setCustomEmotesCount(Math.min(500, customEmotesCount + 1))}
                          className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center text-sm font-bold transition-all"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {bots.find(b => b.name.includes("اطوووويل") || b.id === "82ipg6311") && (
                        <button
                          type="button"
                          onClick={() => {
                            const b = bots.find(bot => bot.name.includes("اطوووويل") || bot.id === "82ipg6311");
                            if (b) handleMergeFromBot(b.id);
                          }}
                          className="text-xs font-bold text-amber-300 hover:text-white bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 shadow-sm"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          <span>سحب وتطبيق برمجة "بوت اطوووويل" تلقائياً ✨</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleResetCustomEmotes}
                        className="text-xs text-rose-400 hover:text-rose-300 bg-rose-500/5 hover:bg-rose-500/10 border border-rose-500/20 px-3.5 py-1.5 rounded-xl transition-all"
                      >
                        إعادة لرقصات البوت الافتراضية
                      </button>
                    </div>
                  </div>

                  {/* Duplicate warning summary banner */}
                  {Object.values(duplicateEmoteLinkCounts).some((c: number) => c > 1) && (
                    <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-2.5 text-amber-300 text-xs shadow-sm">
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-400 mt-1 flex-shrink-0 animate-pulse shadow-sm shadow-amber-400/50" />
                      <div>
                        <span className="font-bold text-amber-300 block mb-0.5">🟡 تنبيه: توجد روابط مكررة بين اختصارين أو رقمين</span>
                        <span className="text-zinc-300">
                          تم وضع نفس الرابط في أكثر من خانة. الموقع يتيح لك حفظ واستخدام الرابط المكرر دون أي منع، ويعرض دائرة صفراء 🟡 للتنبيه فقط.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Dynamic list of custom word shortcuts & numbers */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[420px] overflow-y-auto pr-1 scrollbar-thin">
                    {getDisplayedEmoteKeys().map((key) => {
                      const isNumberKey = /^\d+$/.test(key);
                      const currentValue = customEmotesMap[key] || "";
                      const trimmedVal = currentValue.trim();
                      const resolvedId = getEmoteIdFromUrl(currentValue);
                      const standardItem = resolvedId ? emotes.find(e => e.id === resolvedId || e.number === resolvedId) : null;

                      const normalizedKey = trimmedVal ? (resolvedId || trimmedVal).toLowerCase() : "";
                      const isDuplicateLink = normalizedKey ? (duplicateEmoteLinkCounts[normalizedKey] || 0) > 1 : false;

                      return (
                        <div key={key} className={`p-3.5 border rounded-xl space-y-2.5 transition-all ${
                          isDuplicateLink
                            ? "bg-amber-950/15 border-amber-500/40 hover:border-amber-500/60 shadow-sm shadow-amber-500/5"
                            : !isNumberKey 
                              ? "bg-gradient-to-r from-[#181528] to-[#12121c] border-purple-500/30 hover:border-purple-500/50 shadow-sm" 
                              : "bg-[#161620] border-zinc-850/80 hover:border-zinc-800"
                        }`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
                              !isNumberKey
                                ? "text-purple-300 bg-purple-500/10 border-purple-500/20"
                                : "text-indigo-400 bg-indigo-500/5 border-indigo-500/10"
                            }`}>
                              {!isNumberKey ? (
                                <>
                                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                                  <span>كلمة (اختصار): <strong className="text-white font-mono">"{key}"</strong></span>
                                </>
                              ) : (
                                <>
                                  <span>🔢 رقم الرقصة: <strong className="text-white font-mono">{key}</strong></span>
                                </>
                              )}
                            </span>
                            
                            {/* Status and Action Buttons */}
                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              {/* Yellow Circle Duplicate Link Warning Badge */}
                              {isDuplicateLink && (
                                <span 
                                  title="تنبيه: هذا الرابط أو الرقصة مستخدمة في أكثر من تعيين. بالنسبة لرقصات الأرقام، يتم الحفاظ على الرقم الأول فقط وإلغاء تكرار الأرقام اللاحقة تلقائياً."
                                  className="text-[10px] bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 shadow-sm"
                                >
                                  <span className="w-2 h-2 rounded-full bg-amber-400 inline-block animate-pulse shadow-sm shadow-amber-400/50" />
                                  <span>تنبيه: رابط مكرر 🟡</span>
                                </span>
                              )}

                              {resolvedId ? (
                                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-0.5 rounded-full font-medium flex items-center gap-1">
                                  <Check className="w-3 h-3" />
                                  <span>{standardItem ? standardItem.nameAr : `معرف: ${resolvedId}`}</span>
                                </span>
                              ) : (
                                <span className="text-[10px] bg-zinc-800 text-zinc-500 px-2 py-0.5 rounded-full font-medium">
                                  {isNumberKey ? `الافتراضية ${key}` : "غير مبرمج"}
                                </span>
                              )}

                              {(currentValue || !isNumberKey) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCustomEmoteKey(key)}
                                  title="حذف هذا التعيين"
                                  className="w-6 h-6 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 flex items-center justify-center transition-all"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <input
                            type="text"
                            value={currentValue}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCustomEmotesMap(prev => ({
                                ...prev,
                                [key]: val
                              }));
                            }}
                            placeholder="الصق رابط الرقصة من الموقع (https://high.rs/...)"
                            className={`w-full px-3 py-2 bg-[#0e0e14] border rounded-lg outline-none text-xs text-white transition-all font-mono placeholder-zinc-600 ${
                              isDuplicateLink ? "border-amber-500/40 focus:border-amber-400" : "border-zinc-800 focus:border-indigo-500"
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-850">
                    <button
                      type="button"
                      onClick={handleSaveCustomEmotes}
                      className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/15 flex items-center gap-2 transition-all"
                    >
                      <Check className="w-4 h-4" />
                      <span>حفظ وتطبيق البرمجة المخصصة</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-[#121218] border border-zinc-800 p-5 rounded-2xl shadow-xl space-y-4">
              <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center">
                {/* Search input */}
                <div className="flex-1 relative">
                  <Search className="absolute right-4.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-zinc-500" />
                  <input 
                    type="text"
                    value={emoteSearch}
                    onChange={(e) => setEmoteSearch(e.target.value)}
                    placeholder="ابحث برقم الرقصة، الاسم العربي، الإنجليزي، أو الـ ID..."
                    className="w-full pl-4 pr-12 py-3 bg-[#161620] border border-zinc-800 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none text-sm text-white placeholder-zinc-500 transition-all"
                  />
                  {emoteSearch && (
                    <button 
                      onClick={() => setEmoteSearch("")}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white text-xs bg-zinc-800 hover:bg-zinc-700 px-1.5 py-0.5 rounded"
                    >
                      مسح
                    </button>
                  )}
                </div>

                {/* Quick stats in filters */}
                <div className="text-xs text-zinc-500 px-1 self-center">
                  تم العثور على <strong className="text-indigo-400 font-mono text-sm">{emotes.filter(emote => {
                    const matchesSearch = 
                      emote.number.includes(emoteSearch) ||
                      emote.id.toLowerCase().includes(emoteSearch.toLowerCase()) ||
                      emote.nameAr.includes(emoteSearch) ||
                      emote.nameEn.toLowerCase().includes(emoteSearch.toLowerCase());
                    const matchesCategory = selectedCategory === "الكل" || emote.category === selectedCategory;
                    return matchesSearch && matchesCategory;
                  }).length}</strong> رقصة من أصل {emotes.length}
                </div>
              </div>

              {/* Category pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                {["الكل", "الرقصات النادرة", "رقصات تيك توك", "رقصات كيبوب", "حركات تعبيرية", "رقصات كلاسيكية", "رقصات عصرية", "وضعيات ووقفات"].map((category) => (
                  <button
                    key={category}
                    onClick={() => setSelectedCategory(category)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                      selectedCategory === category
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/10'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-850'
                    }`}
                  >
                    {category}
                    {category === "الكل" ? ` (${emotes.length})` : ` (${emotes.filter(e => e.category === category).length})`}
                  </button>
                ))}
              </div>
            </div>

            {/* Emotes Grid */}
            {emotes.filter(emote => {
              const matchesSearch = 
                emote.number.includes(emoteSearch) ||
                emote.id.toLowerCase().includes(emoteSearch.toLowerCase()) ||
                emote.nameAr.includes(emoteSearch) ||
                emote.nameEn.toLowerCase().includes(emoteSearch.toLowerCase());
              const matchesCategory = selectedCategory === "الكل" || emote.category === selectedCategory;
              return matchesSearch && matchesCategory;
            }).length === 0 ? (
              <div className="border border-zinc-800 border-dashed rounded-3xl p-12 text-center max-w-xl mx-auto space-y-4 bg-[#121218]/40">
                <div className="w-12 h-12 rounded-xl bg-zinc-800 flex items-center justify-center text-zinc-500 mx-auto">
                  <Search className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-md font-bold text-white">لم يتم العثور على نتائج</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    جرب البحث بكلمة أخرى أو تعديل خيار التصفية المختار.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {emotes.filter(emote => {
                  const matchesSearch = 
                    emote.number.includes(emoteSearch) ||
                    emote.id.toLowerCase().includes(emoteSearch.toLowerCase()) ||
                    emote.nameAr.includes(emoteSearch) ||
                    emote.nameEn.toLowerCase().includes(emoteSearch.toLowerCase());
                  const matchesCategory = selectedCategory === "الكل" || emote.category === selectedCategory;
                  return matchesSearch && matchesCategory;
                }).map((emote) => (
                  <div 
                    key={emote.number}
                    className="bg-[#121218] border border-zinc-800 hover:border-zinc-700/80 p-4.5 rounded-2xl shadow-md hover:shadow-lg transition-all duration-300 flex flex-col justify-between group space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        {/* Number Badge */}
                        <div className="flex items-center gap-1.5">
                          <span className="w-9 h-9 rounded-xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs font-mono">
                            {emote.number}
                          </span>
                          {parseInt(emote.number, 10) <= danceLimit ? (
                            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono font-medium" title={`ضمن حد الرقصات الفعال (1-${danceLimit})`}>
                              متاح 🟢
                            </span>
                          ) : (
                            <span className="text-[10px] bg-rose-500/10 text-rose-400 border border-rose-500/20 px-1.5 py-0.5 rounded font-mono font-medium" title={`فوق حد الرقصات الفعال (${danceLimit})`}>
                              🔒 فوق الحد
                            </span>
                          )}
                        </div>
                        {/* Category Tag */}
                        <span className="text-[10px] bg-zinc-900 border border-zinc-800 text-zinc-500 px-2 py-0.5 rounded font-medium">
                          {emote.category}
                        </span>
                      </div>

                      {/* Names */}
                      <div className="space-y-0.5 pt-1">
                        <h4 className="font-bold text-white text-sm group-hover:text-indigo-400 transition-colors truncate">
                          {emote.nameAr}
                        </h4>
                        <p className="text-xs text-zinc-400 font-medium truncate">
                          {emote.nameEn}
                        </p>
                      </div>

                      {/* Game ID */}
                      <div className="pt-1.5">
                        <span className="text-[10px] font-mono text-zinc-500 bg-black/40 px-2 py-1 rounded border border-zinc-900/60 block truncate">
                          ID: {emote.id}
                        </span>
                      </div>
                    </div>

                    {/* Copy actions */}
                    <div className="pt-2 border-t border-zinc-850 flex gap-2">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(emote.number);
                          setCopiedNumber(emote.number);
                          setTimeout(() => setCopiedNumber(null), 2000);
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                          copiedNumber === emote.number 
                            ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30' 
                            : 'bg-zinc-900 hover:bg-zinc-850 text-zinc-300 border border-zinc-800'
                        }`}
                      >
                        {copiedNumber === emote.number ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            تم النسخ!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ الرقم
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => {
                          const danceLink = `https://high.rs/item?id=${emote.id}`;
                          navigator.clipboard.writeText(danceLink);
                          setCopiedUrl(emote.id);
                          setNewEmoteUrl(danceLink);
                          showToast(`✨ تم نسخ رابط [${emote.nameAr}] وتعبئته بأداة التعيين!`);
                          setTimeout(() => setCopiedUrl(null), 2000);
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                          copiedUrl === emote.id 
                            ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30' 
                            : 'bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-300 border border-indigo-500/20'
                        }`}
                      >
                        {copiedUrl === emote.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            تم نسخ الرابط!
                          </>
                        ) : (
                          <>
                            <ExternalLink className="w-3.5 h-3.5" />
                            نسخ الرابط
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 6: DEDICATED BOT_MAKER555 SECTION */}
        {view === 'bot_maker' && (
          <BotMakerSection
            onShowToast={showToast}
            onStartBot={handleStartBot}
            onStopBot={handleStopBot}
            onOpenLogs={(botId) => {
              const target = bots.find(b => b.id === botId);
              if (target) {
                setLogsModalBot(target);
                setShowLogsModal(true);
              } else {
                showToast("لم يتم العثور على البوت في القائمة الحالية.", "error");
              }
            }}
            onNavigateManage={() => setView('manage')}
          />
        )}

        {/* VIEW 7: DEDICATED @Bot_tjrib55 AI ARCHITECT SECTION */}
        {view === 'bot_tjrib' && (
          <BotTjribSection
            onShowToast={showToast}
            onStartBot={handleStartBot}
            onStopBot={handleStopBot}
            onOpenLogs={(botId) => {
              const target = bots.find(b => b.id === botId);
              if (target) {
                setLogsModalBot(target);
                setShowLogsModal(true);
              } else {
                showToast("لم يتم العثور على البوت في القائمة الحالية.", "error");
              }
            }}
            onNavigateManage={() => setView('manage')}
            onRefreshBots={() => fetchBots(true)}
          />
        )}

      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900/60 bg-[#0a0a0d]/90 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© 2026 Highrise Bot Engine. All Rights Reserved. (نظام إدارة البوتات الحقيقي)</p>
          <div className="flex items-center gap-4">
            <span>Server Time: {new Date().toLocaleTimeString()}</span>
            <span>Local Node Engine</span>
          </div>
        </div>
      </footer>

      {/* Change Room Modal */}
      {showRoomChangeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-[#121218] border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-850 pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-purple-400" />
                <h3 className="text-lg font-bold text-white">نقل البوت إلى غرفة جديدة</h3>
              </div>
              <button 
                onClick={() => {
                  setShowRoomChangeModal(false);
                  setRoomChangeBotId(null);
                  setRoomChangeUrl("");
                  setRoomChangeError("");
                }}
                className="w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {roomChangeError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{roomChangeError}</span>
              </div>
            )}

            <form onSubmit={handleChangeRoom} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300 block">رابط الغرفة الجديد (أو معرّف الغرفة)</label>
                <input 
                  type="text" 
                  required
                  value={roomChangeUrl}
                  onChange={(e) => setRoomChangeUrl(e.target.value)}
                  placeholder="https://high.rs/world?id=..."
                  className="w-full px-3 py-2.5 bg-[#181822] border border-zinc-850 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder-zinc-500 outline-none transition-all text-xs"
                />
                
                {roomChangeUrl.trim() && (
                  <div className="p-2.5 bg-indigo-500/5 border border-indigo-500/10 rounded-lg flex items-center justify-between text-[10px]">
                    <span className="text-zinc-500">المعرف الجديد المستخرج:</span>
                    <span className="font-mono text-indigo-400 font-semibold">{getExtractedIdLive(roomChangeUrl) || "صيغة غير مدعومة"}</span>
                  </div>
                )}
                
                <p className="text-[10px] text-zinc-500 leading-relaxed">
                  إذا كان البوت قيد التشغيل، سيقوم السيرفر بإيقافه فوراً، وتحديث معرّف الغرفة، ثم إعادة تشغيله تلقائياً في الغرفة الجديدة!
                </p>
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button 
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-indigo-600/15 flex items-center justify-center gap-1"
                >
                  {isLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      جاري نقل البوت...
                    </>
                  ) : (
                    "حفظ ونقل البوت الآن"
                  )}
                </button>
                <button 
                  type="button"
                  onClick={() => {
                    setShowRoomChangeModal(false);
                    setRoomChangeBotId(null);
                    setRoomChangeUrl("");
                    setRoomChangeError("");
                  }}
                  className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-semibold rounded-xl transition-all"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Token Modal */}
      {showTokenChangeModal && tokenChangeBot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in" dir="rtl">
          <div className="w-full max-w-md bg-[#121218] border border-amber-500/30 rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                  <Key className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                    تغيير توكن البوت
                    <span className="text-[10px] bg-amber-500/20 text-amber-300 font-mono px-1.5 py-0.5 rounded">API Token</span>
                  </h3>
                  <span className="text-[11px] text-zinc-400 block font-mono">{tokenChangeBot.name}</span>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowTokenChangeModal(false);
                  setTokenChangeBot(null);
                  setTokenChangeValue("");
                  setTokenChangeError("");
                }}
                className="w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {tokenChangeError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{tokenChangeError}</span>
              </div>
            )}

            <form onSubmit={handleTokenChange} className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-300 block">توكن البوت الجديد (Highrise Bot Token)</label>
                  <button
                    type="button"
                    onClick={() => setShowTokenSecret(!showTokenSecret)}
                    className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    {showTokenSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showTokenSecret ? "إخفاء التوكن" : "إظهار التوكن"}</span>
                  </button>
                </div>
                
                <div className="relative">
                  <input 
                    type={showTokenSecret ? "text" : "password"} 
                    required
                    value={tokenChangeValue}
                    onChange={(e) => setTokenChangeValue(e.target.value)}
                    placeholder="e.g. 9f4e2c8a1b7d5e3f..."
                    className="w-full px-3 py-2.5 bg-[#181822] border border-zinc-850 rounded-xl focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-white placeholder-zinc-500 outline-none transition-all text-xs font-mono"
                    dir="ltr"
                  />
                  {tokenChangeValue && (
                    <button
                      type="button"
                      onClick={() => setTokenChangeValue("")}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 text-[10px] bg-zinc-800/80 px-2 py-0.5 rounded cursor-pointer transition-colors"
                    >
                      مسح
                    </button>
                  )}
                </div>

                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1.5 text-[11px] text-amber-300/90 leading-relaxed">
                  <div className="flex items-center gap-1.5 font-bold text-amber-400">
                    <Key className="w-3.5 h-3.5" />
                    <span>ملاحظة الأمان والتحديث الفوري:</span>
                  </div>
                  <p>
                    التوكن هو المفتاح السري للبوت من بوابة مطوري Highrise (Developer Portal). عند حفظ التوكن الجديد، سيتم تحديثه فوراً في قاعدة بيانات البوت والخزنة وإعادة تشغيله تلقائياً ليتصل بالتوكن الجديد بسلاسة دون فقدان إعداداتك.
                  </p>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button 
                  type="submit"
                  disabled={isSavingToken}
                  className="flex-1 py-2.5 bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-amber-600/15 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isSavingToken ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      جاري حفظ وتفعيل التوكن...
                    </>
                  ) : (
                    <>
                      <Key className="w-3.5 h-3.5" />
                      حفظ وتحديث التوكن الآن
                    </>
                  )}
                </button>
                <button 
                  type="button"
                  onClick={() => {
                    setShowTokenChangeModal(false);
                    setTokenChangeBot(null);
                    setTokenChangeValue("");
                    setTokenChangeError("");
                  }}
                  className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIP Announcement Modal */}
      {showVipModal && vipModalBot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in text-right" dir="rtl">
          <div className="w-full max-w-xl bg-[#0c0c12] border border-purple-500/40 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[94vh] overflow-y-auto">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3 sm:pb-4 gap-2">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 text-lg sm:text-xl flex-shrink-0">
                  👑
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-lg font-bold text-white leading-tight">
                      أداة الإعلان الجماعي (VIP / الأدمن)
                    </h3>
                    <span className="text-[10px] sm:text-xs bg-purple-500/20 text-purple-300 font-mono px-2 py-0.5 rounded-full truncate max-w-[120px]">
                      {vipModalBot.name}
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-zinc-400 mt-0.5 hidden sm:block">تظهر رسالة الإعلان لأعضاء VIP والمشرفين فور دخولهم الغرفة مرة واحدة فقط بدون تكرار</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowVipModal(false);
                  setVipModalBot(null);
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all border border-zinc-800 flex-shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="space-y-3.5 sm:space-y-4 text-xs">
              {customData?.vip_join_announcement?.enabled && (
                <div className="p-2.5 sm:p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-between text-xs text-emerald-300 gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-[11px] sm:text-xs">
                    <span className="w-2 h-2 bg-emerald-400 rounded-full animate-ping" />
                    يوجد إعلان VIP مفعّل ومخزّن حالياً للبوت!
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    {customData.vip_join_announcement.created_at ? new Date(customData.vip_join_announcement.created_at).toLocaleTimeString('ar-SA') : ''}
                  </span>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-[11px] sm:text-xs font-bold text-zinc-300 block">نص الإعلان الجماعي:</label>
                  <div className="flex items-center gap-1 bg-[#161622] p-1 border border-zinc-800 rounded-lg self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setVipAnnouncementType("chat")}
                      className={`px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                        vipAnnouncementType === "chat"
                          ? "bg-purple-600 text-white shadow-sm"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      💬 دردشة الغرفة
                    </button>
                    <button
                      type="button"
                      onClick={() => setVipAnnouncementType("whisper")}
                      className={`px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                        vipAnnouncementType === "whisper"
                          ? "bg-purple-600 text-white shadow-sm"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      🤫 إعلان خاص (همس)
                    </button>
                  </div>
                </div>
                <textarea 
                  rows={3}
                  value={vipAnnouncementText}
                  onChange={(e) => setVipAnnouncementText(e.target.value)}
                  placeholder="اكتب رسالة الإعلان هنا (مثال: أهلاً بك في الغرفة، نرحب بك مجدداً وتمنياتنا لك بوقتاً ممتعاً)..."
                  className="w-full px-3.5 py-2.5 bg-[#161622] border border-purple-500/30 focus:border-purple-400 rounded-xl outline-none text-white text-xs sm:text-sm resize-none"
                />
                <p className="text-[10px] sm:text-[11px] text-zinc-400">
                  💡 يمكنك استخدام <code className="text-purple-300 font-bold">@username</code> ليعوض البوت باسم اللاعب تلقائياً عند دخوله.
                </p>
              </div>

              {customData?.vip_join_announcement?.enabled && customData?.vip_join_announcement?.message && (
                <div className="p-3 bg-purple-950/40 border border-purple-800/40 rounded-xl text-xs text-purple-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-purple-400 text-[11px]">💬 الإعلان المخزّن حالياً:</span>
                    <span className="text-[10px] px-2 py-0.5 bg-purple-900/60 rounded text-purple-300 font-medium">
                      {customData.vip_join_announcement.type === "whisper" ? "🤫 إعلان خاص (همس)" : "💬 دردشة الغرفة"}
                    </span>
                  </div>
                  <p className="font-medium text-white bg-black/30 p-2.5 rounded-lg border border-purple-900/40 text-xs">
                    "{customData.vip_join_announcement.message}"
                  </p>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-zinc-800">
              {customData?.vip_join_announcement?.enabled && (
                <button
                  onClick={() => {
                    triggerLiveControl("clear_vip_announcement", {}, vipModalBot);
                    setVipAnnouncementText("");
                  }}
                  className="px-4 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-bold rounded-xl transition-all text-xs cursor-pointer text-center"
                >
                  إلغاء وتفريغ الإعلان
                </button>
              )}
              <button
                onClick={() => {
                  if (vipAnnouncementText.trim()) {
                    triggerLiveControl("set_vip_announcement", { message: vipAnnouncementText, type: vipAnnouncementType }, vipModalBot);
                  }
                }}
                disabled={!vipAnnouncementText.trim()}
                className="px-6 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold rounded-xl transition-all text-xs flex items-center justify-center gap-1.5 cursor-pointer text-center shadow-lg"
              >
                📢 حفظ وإرسال الإعلان للـ VIP
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 🚫 MODAL: AUTO-KICK & BLACKLIST MANAGEMENT TOOL */}
      {showAutoKickModal && autoKickBot && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#12121a] border border-rose-500/30 rounded-2xl sm:rounded-3xl p-4 sm:p-6 max-w-2xl w-full max-h-[94vh] sm:max-h-[90vh] overflow-y-auto space-y-4 sm:space-y-5 shadow-2xl relative">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3 sm:pb-4 gap-2">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 text-lg sm:text-xl flex-shrink-0">
                  <UserX className="w-5 h-5 sm:w-6 sm:h-6 text-rose-400" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-lg font-bold text-white leading-tight">
                      أداة الطرد التلقائي للمحظرين
                    </h3>
                    <span className="text-[10px] sm:text-xs bg-rose-500/20 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded-full font-mono truncate max-w-[120px]">
                      {autoKickBot.name}
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-zinc-400 mt-0.5 hidden sm:block">طردهم فوراً عند دخولهم الغرفة تلقائياً حتى يتم إلغاء الحظر من هذه اللوحة</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowAutoKickModal(false);
                  setAutoKickBot(null);
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all border border-zinc-800 flex-shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Feature Toggle & Status */}
            <div className="p-3 sm:p-4 bg-[#181824] border border-zinc-800 rounded-2xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-3 h-3 rounded-full flex-shrink-0 ${customData?.auto_kick_enabled !== false ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-600'}`} />
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-white">حالة تفعيل الطرد التلقائي</h4>
                  <p className="text-[10px] sm:text-[11px] text-zinc-400 line-clamp-1 sm:line-clamp-none">مراقبة دخول الغرفة وطرد أي شخص في القائمة فوراً وبشكل صامت</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleAutoKickEnabled(customData?.auto_kick_enabled === false)}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer shrink-0 ${
                  customData?.auto_kick_enabled !== false
                    ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-600 hover:text-white'
                    : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:bg-zinc-700 hover:text-white'
                }`}
              >
                {customData?.auto_kick_enabled !== false ? 'مفعلة ⚡' : 'معطلة ⏸️'}
              </button>
            </div>

            {/* Information / Instruction Banner */}
            <div className="p-3 sm:p-3.5 bg-rose-950/30 border border-rose-800/40 rounded-2xl text-xs text-rose-200 space-y-1">
              <span className="font-bold block text-rose-400 flex items-center gap-1.5 text-[11px] sm:text-xs">
                <UserX className="w-3.5 h-3.5 text-rose-400" />
                كيف تعمل هذه الأداة؟
              </span>
              <p className="text-zinc-300 leading-relaxed text-[10px] sm:text-[11px]">
                أدخل اسم المستخدم (مثال: <code className="bg-black/40 px-1 py-0.5 rounded text-rose-300 font-mono">@username</code>) أو معرف الشخص ID. بمجرد إضافته (أو كتابة <code className="bg-black/40 px-1 py-0.5 rounded text-rose-300 font-mono">طرد تلقائي @username</code> في الشات)، سيتم طرده فوراً وبشكل صامت بدون أي رد في الشات فور دخوله الغرفة حتى تقوم بالنقر على <b>[إلغاء الطرد 🗑️]</b>.
              </p>
            </div>

            {/* Add Form */}
            <form onSubmit={handleAddAutoKickUser} className="space-y-3 bg-[#181824] p-3.5 sm:p-4 rounded-2xl border border-zinc-800">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-rose-400" />
                إضافة شخص جديد لقائمة الطرد التلقائي:
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={autoKickInputUser}
                  onChange={(e) => setAutoKickInputUser(e.target.value)}
                  placeholder="اسم المستخدم @username أو User ID"
                  className="px-3.5 py-2.5 bg-[#101018] border border-zinc-700/60 focus:border-rose-500 rounded-xl outline-none text-white text-xs font-mono"
                  required
                />
                <input
                  type="text"
                  value={autoKickInputReason}
                  onChange={(e) => setAutoKickInputReason(e.target.value)}
                  placeholder="سبب الحظر / ملاحظة (اختياري)"
                  className="px-3.5 py-2.5 bg-[#101018] border border-zinc-700/60 focus:border-rose-500 rounded-xl outline-none text-white text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={!autoKickInputUser.trim()}
                className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 disabled:bg-zinc-800 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-rose-600/20"
              >
                <UserX className="w-4 h-4" />
                <span>إضافة إلى قائمة الطرد التلقائي الحالية 🚫</span>
              </button>
            </form>

            {/* Current Auto-Kick List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] sm:text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                  <span>قائمة المحظورين من الدخول حالياً:</span>
                  <span className="px-2 py-0.5 bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-full font-mono text-[10px]">
                    {Object.keys(customData?.auto_kick_list || {}).length}
                  </span>
                </h4>
              </div>

              {Object.keys(customData?.auto_kick_list || {}).length === 0 ? (
                <div className="p-6 sm:p-8 text-center bg-[#181824]/50 border border-zinc-800/80 rounded-2xl space-y-1">
                  <p className="text-xs text-zinc-400">لا يوجد أي مستخدمين في قائمة الطرد التلقائي حالياً ✨</p>
                  <p className="text-[10px] sm:text-[11px] text-zinc-500">أدخل اسم المستخدم أعلاه لحظره وطرده فور دخوله.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {Object.entries(customData?.auto_kick_list || {}).map(([key, val]: [string, any]) => {
                    const username = typeof val === 'object' && val?.username ? val.username : key;
                    const reason = typeof val === 'object' && val?.reason ? val.reason : (typeof val === 'string' ? val : 'طرد تلقائي من اللوحة');
                    const addedAt = typeof val === 'object' && val?.addedAt ? new Date(val.addedAt).toLocaleString('ar-EG') : '';

                    return (
                      <div key={key} className="p-2.5 sm:p-3 bg-[#181824] border border-rose-500/20 hover:border-rose-500/40 rounded-xl flex items-center justify-between gap-2.5 transition-all">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs text-rose-300 font-mono dir-ltr">
                              @{username.replace(/^@/, '')}
                            </span>
                            {addedAt && (
                              <span className="text-[10px] text-zinc-500 font-mono">
                                ({addedAt})
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAutoKickUser(key)}
                          className="px-2.5 sm:px-3 py-1.5 bg-rose-500/10 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0"
                          title="إلغاء الطرد والتسمية بالدخول مجدداً"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">إلغاء الطرد 🗑️</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* 🛑 MODAL: DISABLE / PAUSE BOT FEATURES & SILENT MODE TOOL */}
      {showDisableFeaturesModal && disableFeaturesBot && (
        <DisableFeaturesModal
          bot={disableFeaturesBot}
          isOpen={showDisableFeaturesModal}
          onClose={() => setShowDisableFeaturesModal(false)}
          showToast={showToast}
          initialDisabledMap={disabledFeaturesMap}
          onSaveSuccess={(updatedMap) => {
            setDisabledFeaturesMap(updatedMap);
            if (customData) {
              setCustomData({ ...customData, disabled_features: updatedMap });
            }
          }}
        />
      )}

      {/* MODAL: SECONDARY ADMIN & PROTECTIONS MANAGER */}
      {showSecAdminModal && secAdminBot && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#12121a] border border-cyan-500/30 rounded-2xl sm:rounded-3xl p-4 sm:p-6 max-w-2xl w-full max-h-[94vh] sm:max-h-[90vh] overflow-y-auto space-y-4 sm:space-y-5 shadow-2xl relative">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3 sm:pb-4 gap-2">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 text-lg sm:text-xl flex-shrink-0">
                  <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6 text-cyan-400" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-lg font-bold text-white leading-tight">
                      إدارة نائب الأدمن والحماية الفائقة
                    </h3>
                    <span className="text-[10px] sm:text-xs bg-cyan-500/20 text-cyan-300 font-mono px-2 py-0.5 rounded-full truncate max-w-[120px]">{secAdminBot.name}</span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-zinc-400 mt-0.5 hidden sm:block">إضافة وتعيين نواب الأدمن عبر المعرف/ID وتعيين VIP والحماية القصوى</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowSecAdminModal(false);
                  setSecAdminBot(null);
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all border border-zinc-800 flex-shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 bg-[#181824] rounded-2xl border border-zinc-800 overflow-x-auto">
              <button
                type="button"
                onClick={() => setSecAdminTab("admins")}
                className={`flex-1 py-2 sm:py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  secAdminTab === "admins"
                    ? "bg-cyan-600 text-white shadow-md shadow-cyan-600/20"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800/50"
                }`}
              >
                <span>👑 نائب الأدمن</span>
                <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded-full font-mono">
                  {Object.keys(customData?.secondary_admins || {}).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSecAdminTab("vips")}
                className={`flex-1 py-2 sm:py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  secAdminTab === "vips"
                    ? "bg-purple-600 text-white shadow-md shadow-purple-600/20"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800/50"
                }`}
              >
                <span>👑 أعضاء VIP</span>
                <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded-full font-mono">
                  {Object.keys(customData?.vips || {}).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSecAdminTab("protection")}
                className={`flex-1 py-2 sm:py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  secAdminTab === "protection"
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800/50"
                }`}
              >
                <span>🛡️ الحماية</span>
                <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded-full font-mono">
                  {Object.keys(customData?.max_protection || {}).length}
                </span>
              </button>
            </div>

            {/* TAB 1: SECONDARY ADMINS */}
            {secAdminTab === "admins" && (
              <div className="space-y-4">
                {/* Alert box */}
                <div className="p-3.5 bg-cyan-950/40 border border-cyan-800/50 rounded-2xl text-xs text-cyan-200 space-y-1">
                  <span className="font-bold block text-cyan-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-cyan-400" />
                    صلاحيات نائب الأدمن (الأدمن الثانوي):
                  </span>
                  <p className="text-zinc-300 leading-relaxed text-[11px]">
                    نائب الأدمن يمتلك نفس صلاحيات المالك الحقيقي كاملة: يمكنه تعيين أعضاء VIP، تفعيل وإلغاء الحماية القصوى، سجن/كتم/طرد/حظر التخريبيين، استدعاء وتغيير رقصات البوت، وإرسال الإعلانات والتوجيهات.
                  </p>
                </div>

                {/* Add form */}
                <form onSubmit={handleAddSecondaryAdmin} className="space-y-3 bg-[#181824] p-3.5 sm:p-4 rounded-2xl border border-zinc-800">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-cyan-400" />
                    إضافة نائب أدمن جديد عبر الـ ID أو اسم المستخدم:
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={secAdminInputId}
                      onChange={(e) => setSecAdminInputId(e.target.value)}
                      placeholder="معرف Highrise User ID أو @username"
                      className="px-3.5 py-2.5 bg-[#101018] border border-zinc-700/60 focus:border-cyan-500 rounded-xl outline-none text-white text-xs font-mono"
                      required
                    />
                    <input
                      type="text"
                      value={secAdminInputNote}
                      onChange={(e) => setSecAdminInputNote(e.target.value)}
                      placeholder="ملاحظة أو اسم النائب (مثال: النائب علي)"
                      className="px-3.5 py-2.5 bg-[#101018] border border-zinc-700/60 focus:border-cyan-500 rounded-xl outline-none text-white text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!secAdminInputId.trim()}
                    className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:bg-zinc-800 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    تعيين وتفعيل صلاحيات نائب الأدمن
                  </button>
                </form>

                {/* List of current secondary admins */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-zinc-400">قائمة نواب الأدمن المسجلين حالياً:</h4>
                  {Object.keys(customData?.secondary_admins || {}).length === 0 ? (
                    <div className="p-6 text-center bg-[#161622] border border-zinc-800/80 rounded-2xl text-xs text-zinc-500">
                      لا يوجد أي نائب أدمن مضاف حالياً لهذا البوت.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {Object.entries(customData?.secondary_admins || {}).map(([key, info]: [string, any]) => (
                        <div key={key} className="p-2.5 sm:p-3 bg-[#181824] border border-zinc-800 rounded-xl flex items-center justify-between gap-2.5">
                          <div className="space-y-0.5 min-w-0">
                            <span className="font-mono text-xs font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded truncate inline-block max-w-[180px] sm:max-w-none">
                              @{typeof info === 'object' ? (info.idOrName || key) : key}
                            </span>
                            <span className="text-[10px] sm:text-[11px] text-zinc-400 block pt-0.5 truncate">
                              {typeof info === 'object' && info.note ? info.note : "نائب أدمن"}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSecondaryAdmin(key)}
                            className="px-2.5 sm:px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-lg text-xs transition-all font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">إلغاء النائب</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: VIP MEMBERS */}
            {secAdminTab === "vips" && (
              <div className="space-y-4">
                <form onSubmit={handleAddVipUser} className="space-y-3 bg-[#181824] p-3.5 sm:p-4 rounded-2xl border border-zinc-800">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-purple-400" />
                    منح عضوية VIP لعضو جديد عبر المعرف/ID أو اسم المستخدم:
                  </h4>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={vipInputId}
                      onChange={(e) => setVipInputId(e.target.value)}
                      placeholder="معرف ID أو @username"
                      className="flex-1 px-3.5 py-2.5 bg-[#101018] border border-zinc-700/60 focus:border-purple-500 rounded-xl outline-none text-white text-xs font-mono"
                      required
                    />
                    <button
                      type="submit"
                      disabled={!vipInputId.trim()}
                      className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      منح VIP
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-zinc-400">قائمة الأعضاء حاملي عضوية VIP:</h4>
                  {Object.keys(customData?.vips || {}).length === 0 ? (
                    <div className="p-6 text-center bg-[#161622] border border-zinc-800/80 rounded-2xl text-xs text-zinc-500">
                      لا يوجد أي أعضاء VIP مضافين لهذا البوت.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {Object.keys(customData?.vips || {}).map((vipKey) => (
                        <div key={vipKey} className="p-2.5 sm:p-3 bg-[#181824] border border-zinc-800 rounded-xl flex items-center justify-between gap-2.5">
                          <span className="font-mono text-xs font-bold text-purple-300 bg-purple-950/60 border border-purple-500/30 px-2.5 py-1 rounded-lg truncate max-w-[180px] sm:max-w-none">
                            @{vipKey}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveVipUser(vipKey)}
                            className="px-2.5 sm:px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-lg text-xs transition-all font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">إلغاء VIP</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: MAX PROTECTION */}
            {secAdminTab === "protection" && (
              <div className="space-y-4">
                <div className="p-3 sm:p-3.5 bg-emerald-950/40 border border-emerald-800/50 rounded-2xl text-xs text-emerald-200 space-y-1">
                  <span className="font-bold block text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    ميزة الحماية القصوى حصينة 100%:
                  </span>
                  <p className="text-zinc-300 leading-relaxed text-[10px] sm:text-[11px]">
                    المستخدمون في هذه القائمة يتمتعون بحصانة فائقة المطلقة، يمنع على أي شخص طردهم أو حظرهم أو سجنهم أو كتمهم بأي شكل من الأشكال!
                  </p>
                </div>

                <form onSubmit={handleAddProtectionUser} className="space-y-3 bg-[#181824] p-3.5 sm:p-4 rounded-2xl border border-zinc-800">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-emerald-400" />
                    منح حماية قصوى لشخص عبر المعرف/ID أو اسم المستخدم:
                  </h4>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={protectionInputId}
                      onChange={(e) => setProtectionInputId(e.target.value)}
                      placeholder="معرف ID أو @username"
                      className="flex-1 px-3.5 py-2.5 bg-[#101018] border border-zinc-700/60 focus:border-emerald-500 rounded-xl outline-none text-white text-xs font-mono"
                      required
                    />
                    <button
                      type="submit"
                      disabled={!protectionInputId.trim()}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      تفعيل الحماية
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-zinc-400">قائمة الأشخاص المتمتعين بالحماية القصوى:</h4>
                  {Object.keys(customData?.max_protection || {}).length === 0 ? (
                    <div className="p-6 text-center bg-[#161622] border border-zinc-800/80 rounded-2xl text-xs text-zinc-500">
                      لا يوجد أي أشخاص مضافين لقائمة الحماية القصوى حالياً.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {Object.entries(customData?.max_protection || {}).map(([protKey, protData]: [string, any]) => (
                        <div key={protKey} className="p-2.5 sm:p-3 bg-[#181824] border border-zinc-800 rounded-xl flex items-center justify-between gap-2.5">
                          <span className="font-mono text-xs font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-1 rounded-lg truncate max-w-[180px] sm:max-w-none">
                            @{protKey}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveProtectionUser(protKey)}
                            className="px-2.5 sm:px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-lg text-xs transition-all font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">إزالة الحماية</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* Quick Programming Modal */}
      {showQuickProgModal && quickProgBot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in text-right" dir="rtl">
          <div className="w-full max-w-5xl bg-[#0c0c12] border border-zinc-800/80 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[90vh]">
            
            {/* Header Segment */}
            <div className="flex items-center justify-between border-b border-zinc-800/80 bg-[#12121a] p-3.5 sm:p-5 sm:px-8 gap-2">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 flex-shrink-0">
                  <Settings className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-xl font-bold text-white leading-tight">
                      أداة البرمجة السريعة وميزات البوت
                    </h3>
                    <span className="text-[10px] sm:text-xs bg-indigo-500/20 text-indigo-300 font-mono px-2 py-0.5 rounded-full truncate max-w-[120px]">{quickProgBot.name}</span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-zinc-400 mt-0.5 hidden sm:block">برمج سلوك بوتك، فعل وعطل الميزات التلقائية، وغير مسميات الأوامر ونقاط الانتقال بكل سهولة.</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowQuickProgModal(false);
                  setQuickProgBot(null);
                }}
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all border border-zinc-800 flex-shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Tabs Layout */}
            <div className="flex flex-col md:flex-row flex-1 overflow-hidden min-h-0">
              
              {/* Left Sidebar for Tabs (Right side since dir="rtl") */}
              <div className="w-full md:w-64 bg-[#0e0e16] border-b md:border-b-0 md:border-l border-zinc-800/60 p-2.5 sm:p-4 space-y-2.5 sm:space-y-4 flex-shrink-0 max-h-[30vh] md:max-h-none overflow-y-auto">
                {/* مفاتيح التحكم السريعة الرئيسية */}
                <div className="p-2.5 sm:p-3.5 bg-gradient-to-br from-indigo-950/40 to-zinc-950/40 border border-indigo-500/15 rounded-xl sm:rounded-2xl space-y-2 sm:space-y-3">
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
                    <span className="text-[10px] sm:text-[11px] font-bold text-indigo-300">🎮 التحكم والمزاوجة الرئيسية</span>
                  </div>

                  {/* Quick toggle switches grid */}
                  <div className="grid grid-cols-2 gap-2">
                    {/* Switch 1: ON / OFF */}
                    <div className="space-y-1">
                      <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 block text-right">نظام البرمجة:</span>
                      <div className="grid grid-cols-2 gap-0.5 bg-zinc-950 p-0.5 rounded-lg border border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgEnabled: true }))}
                          className={`py-1 text-[9px] sm:text-[10px] font-bold rounded transition-all cursor-pointer ${
                            quickProgFeatures.quickProgEnabled !== false
                              ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/10"
                              : "text-zinc-500 hover:text-zinc-300"
                          }`}
                        >
                          تشغيل
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgEnabled: false }))}
                          className={`py-1 text-[9px] sm:text-[10px] font-bold rounded transition-all cursor-pointer ${
                            quickProgFeatures.quickProgEnabled === false
                              ? "bg-rose-600 text-white shadow-sm shadow-rose-600/10"
                              : "text-zinc-500 hover:text-zinc-300"
                          }`}
                        >
                          إيقاف
                        </button>
                      </div>
                    </div>

                    {/* Switch 2: Co-exist vs Override */}
                    <div className="space-y-1">
                      <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 block text-right">مع كود المحرر:</span>
                      <div className="grid grid-cols-2 gap-0.5 bg-zinc-950 p-0.5 rounded-lg border border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgAlongside: true }))}
                          className={`py-1 text-[8px] sm:text-[9px] font-bold rounded transition-all cursor-pointer ${
                            quickProgFeatures.quickProgAlongside !== false
                              ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/10"
                              : "text-zinc-500 hover:text-zinc-300"
                          }`}
                          title="تشغيل ميزات البرمجة السريعة بالتوازي مع كودك الخاص في المحرر"
                        >
                          بجانبه
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgAlongside: false }))}
                          className={`py-1 text-[8px] sm:text-[9px] font-bold rounded transition-all cursor-pointer ${
                            quickProgFeatures.quickProgAlongside === false
                              ? "bg-zinc-800 text-white shadow-sm"
                              : "text-zinc-500 hover:text-zinc-300"
                          }`}
                          title="تعطيل كود المحرر وتشغيل ميزات البرمجة السريعة فقط بشكل منفرد ومستقر"
                        >
                          منفرد
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="h-px bg-zinc-800 hidden md:block" />

                {/* Tabs on Mobile (horizontal scroll) & Desktop (vertical stack) */}
                <div className="flex md:flex-col gap-1.5 overflow-x-auto md:overflow-x-visible pb-1 md:pb-0">
                  {[
                    { id: "general", label: "⚙️ الميزات والمالك", desc: "تفعيل الميزات وتحديد المالك" },
                    { id: "commands", label: "📜 مسميات الأوامر", desc: "تخصيص كلمات تشغيل الأوامر" },
                    { id: "welcomes", label: "👋 رسائل الترحيب", desc: "إدارة الترحيب التلقائي باللاعبين" },
                    { id: "warp", label: "📍 نقاط الانتقال", desc: "بوابة السفر الفوري بالمنشن" },
                    { id: "fetch_shortcuts", label: "🧲 اختصارات اجلب/هات", desc: "ربط أختصارات الكلمات بيوزرات الجلب" },
                    { id: "elevator", label: "🛗 مصعد الغرفة", desc: "استعراض نقاط السفر ومنطقة VIP" },
                    { id: "roles", label: "🛡️ الرتب والصلاحيات", desc: "المشرفين وتراخيص التحكم" },
                    { id: "health", label: "🩺 فحص واستكشاف الأخطاء", desc: "فحص شامل لعمل واستجابة الأوامر" }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveConfigTab(tab.id)}
                      className={`text-right p-2 sm:p-3 rounded-xl transition-all flex flex-col gap-0.5 select-none shrink-0 md:shrink md:w-full cursor-pointer whitespace-nowrap md:whitespace-normal ${
                        activeConfigTab === tab.id
                          ? 'bg-indigo-600/20 border-b-2 md:border-b-0 md:border-r-4 border-indigo-500 text-indigo-300 font-bold'
                          : 'hover:bg-zinc-900/60 bg-zinc-900/30 md:bg-transparent text-zinc-400'
                      }`}
                    >
                      <span className="text-xs sm:text-sm">{tab.label}</span>
                      <span className="text-[10px] text-zinc-500 font-normal leading-normal hidden md:block">{tab.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Tab Contents Area */}
              <div className="flex-1 p-3.5 sm:p-6 md:p-8 overflow-y-auto bg-[#0a0a0f]">
                {customDataLoading ? (
                  <div className="flex flex-col items-center justify-center h-64 space-y-3">
                    <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin" />
                    <p className="text-xs sm:text-sm text-zinc-400 font-medium">جاري جلب بيانات البوت المخصصة وتطبيقات التفاعل...</p>
                  </div>
                ) : !customData ? (
                  <div className="flex flex-col items-center justify-center h-64 space-y-3 text-center">
                    <AlertTriangle className="w-10 h-10 text-amber-500" />
                    <p className="text-sm text-zinc-300 font-medium">تعذر تحميل ملف التكوين المخصص لهذا البوت.</p>
                    <button 
                      onClick={() => fetchBotConfigData(quickProgBot.id)}
                      className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-xs"
                    >
                      إعادة المحاولة
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    
                    {/* TAB 1: LIVE REMOTE CONTROL */}
                    {activeConfigTab === "control" && (
                      <div className="space-y-6 animate-fade-in">
                        <div className="bg-indigo-500/5 border border-indigo-500/10 p-4 rounded-2xl flex items-start gap-3">
                          <Sparkles className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5" />
                          <div>
                            <h4 className="text-sm font-bold text-white">التحكم اللحظي المباشر بالبث والتفاعلات</h4>
                            <p className="text-xs text-zinc-400 mt-1">تتيح لك هذه اللوحة التفاعل المباشر مع غرفتك من خلال البوت في الوقت الفعلي. يمكنك إرسال رسائل أو قيادة رقصات جماعية للجميع!</p>
                          </div>
                        </div>

                        {/* Segment A1: Live Radio Broadcast Control */}
                        <div className="bg-[#12121c] border border-amber-500/30 p-5 rounded-2xl space-y-4 relative overflow-hidden">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <span className="p-2 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20 text-lg flex-shrink-0">📻</span>
                              <div>
                                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                                  نظام الإذاعة والراديو البث المباشر
                                  {customData?.radio?.playing && (
                                    <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[10px] font-bold flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                                      قيد البث المباشر
                                    </span>
                                  )}
                                </h4>
                                <p className="text-xs text-zinc-400 mt-0.5">تشغيل إذاعة الغرفة الحية لبث الموسيقى والأدعية والبرامج الترفيهية تلقائياً في شات الغرفة!</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                triggerLiveControl("radio_control", { toggle: true });
                              }}
                              className={`px-5 py-2.5 font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 border ${
                                customData?.radio?.playing
                                  ? "bg-rose-500/20 hover:bg-rose-500 hover:text-white text-rose-400 border-rose-500/30"
                                  : "bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500/40 shadow-lg shadow-emerald-600/20"
                              }`}
                            >
                              {customData?.radio?.playing ? (
                                <><span>🛑</span> إيقاف الإذاعة</>
                              ) : (
                                <><span>📻</span> تشغيل الإذاعة الآن</>
                              )}
                            </button>
                          </div>

                          {/* Stations selector */}
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800/60">
                            <span className="text-xs font-bold text-zinc-400">اختيار المحطة الإذاعية:</span>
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
                                onClick={() => {
                                  triggerLiveControl("radio_control", { playing: true, station: st });
                                }}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all border cursor-pointer ${
                                  customData?.radio?.station === st
                                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm"
                                    : "bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200"
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Segment A2: Broadcast Chat */}
                        <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-3">
                          <label className="text-sm font-bold text-white flex items-center gap-2">
                            📣 بث رسالة وإعلان فوري في شات الغرفة (Broadcast)
                          </label>
                          <div className="flex gap-2">
                            <input 
                              type="text"
                              value={broadcastText}
                              onChange={(e) => setBroadcastText(e.target.value)}
                              placeholder="اكتب هنا أي رسالة تود بثها عن طريق البوت في شات الغرفة..."
                              className="flex-1 px-4 py-3 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-xl outline-none text-white text-sm"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && broadcastText.trim()) {
                                  triggerLiveControl("broadcast", { message: broadcastText });
                                  setBroadcastText("");
                                }
                              }}
                            />
                            <button
                              onClick={() => {
                                if (broadcastText.trim()) {
                                  triggerLiveControl("broadcast", { message: broadcastText });
                                  setBroadcastText("");
                                }
                              }}
                              disabled={!broadcastText.trim()}
                              className="px-6 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold rounded-xl transition-all text-sm cursor-pointer"
                            >
                              إرسال الآن
                            </button>
                          </div>
                        </div>

                        {/* Segment A2: VIP & Admin Broadcast Tool */}
                        <div className="bg-[#12121c] border border-purple-500/30 p-5 rounded-2xl space-y-3 relative overflow-hidden">
                          <div className="flex items-center justify-between">
                            <label className="text-sm font-bold text-white flex items-center gap-2">
                              <span className="p-1.5 bg-purple-500/10 text-purple-400 rounded-lg border border-purple-500/20">👑</span>
                              أداة الإعلان الجماعي (تظهر للـ VIP والأدمن مرة واحدة عند دخول الغرفة)
                            </label>
                            {customData?.vip_join_announcement?.enabled && (
                              <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[11px] font-medium flex items-center gap-1">
                                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                                إعلان مفعّل ومخزّن
                              </span>
                            )}
                          </div>
                          
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-xs text-zinc-400">
                              عند كتابة أي رسالة هنا والضغط على "إرسال الإعلان للـ VIP"، يستقبل البوت الإعلان وفور دخول أي عضو VIP أو أدمن إلى الغرفة يقوم البوت بإظهار الإعلان له <b>مرة واحدة فقط بدون تكرار</b>.
                            </p>
                            <div className="flex items-center gap-1.5 bg-[#181824] p-1 border border-zinc-800 rounded-lg shrink-0">
                              <button
                                type="button"
                                onClick={() => setVipAnnouncementType("chat")}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all flex items-center gap-1 ${
                                  vipAnnouncementType === "chat"
                                    ? "bg-purple-600 text-white shadow-sm"
                                    : "text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                💬 دردشة الغرفة
                              </button>
                              <button
                                type="button"
                                onClick={() => setVipAnnouncementType("whisper")}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all flex items-center gap-1 ${
                                  vipAnnouncementType === "whisper"
                                    ? "bg-purple-600 text-white shadow-sm"
                                    : "text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                🤫 إعلان خاص (همس)
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <input 
                              type="text"
                              value={vipAnnouncementText}
                              onChange={(e) => setVipAnnouncementText(e.target.value)}
                              placeholder="اكتب رسالة الإعلان هنا (مثال: أهلاً بك في الغرفة، يسعدنا وجودك معنا!)..."
                              className="flex-1 px-4 py-3 bg-[#181824] border border-purple-500/30 focus:border-purple-400 rounded-xl outline-none text-white text-sm"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && vipAnnouncementText.trim()) {
                                  triggerLiveControl("set_vip_announcement", { message: vipAnnouncementText, type: vipAnnouncementType });
                                }
                              }}
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={() => {
                                  if (vipAnnouncementText.trim()) {
                                    triggerLiveControl("set_vip_announcement", { message: vipAnnouncementText, type: vipAnnouncementType });
                                  }
                                }}
                                disabled={!vipAnnouncementText.trim()}
                                className="px-5 py-3 bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold rounded-xl transition-all text-xs flex items-center justify-center gap-1.5 shrink-0"
                              >
                                📢 إرسال الإعلان للـ VIP
                              </button>

                              {customData?.vip_join_announcement?.enabled && (
                                <button
                                  onClick={() => {
                                    triggerLiveControl("clear_vip_announcement", {});
                                    setVipAnnouncementText("");
                                  }}
                                  className="px-3 py-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-medium rounded-xl transition-all text-xs shrink-0"
                                  title="إلغاء وتفريغ الإعلان الحسابي"
                                >
                                  إلغاء الإعلان
                                </button>
                              )}
                            </div>
                          </div>
                          {customData?.vip_join_announcement?.enabled && (
                            <div className="text-[11px] text-purple-300/80 bg-purple-950/40 p-2.5 rounded-lg border border-purple-800/30 flex items-center justify-between">
                              <span>💬 <b>الإعلان الحالي المخزّن:</b> "{customData.vip_join_announcement.message}"</span>
                              <span className="text-[10px] font-bold text-purple-300 bg-purple-900/50 px-2 py-0.5 rounded">
                                {customData.vip_join_announcement.type === "whisper" ? "🤫 إعلان خاص (همس)" : "💬 دردشة الغرفة"}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Segment B: Live Actions Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* B1: Emotes loops */}
                          <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                            <h4 className="text-sm font-bold text-white">💃 رقصات وأنشطة جماعية موحدة</h4>
                            <p className="text-[11px] text-zinc-500">انقر على أي رقصة لإجبار جميع اللاعبين المتواجدين في الغرفة على رقصها معاً بتكرار مستمر:</p>
                            
                            <div className="grid grid-cols-2 gap-2">
                              {[
                                { id: "emote-shaker", name: "رقصة Shaker 🕺" },
                                { id: "dance-samba", name: "رقصة السامبا 💃" },
                                { id: "dance-silly", name: "الرقص السخيف 💫" },
                                { id: "emote-astronaut", name: "المشي الفضائي 🚀" },
                                { id: "emote-superpose", name: "رقصة النجوم ⭐" },
                                { id: "emote-gravity", name: "رقصة الجاذبية 🌌" }
                              ].map((em) => (
                                <button
                                  key={em.id}
                                  onClick={() => triggerLiveControl("dance_group", { emoteId: em.id, emoteName: em.name })}
                                  className="p-2.5 bg-zinc-900/60 hover:bg-indigo-600 hover:text-white text-zinc-300 text-xs rounded-xl border border-zinc-800/40 transition-all text-right"
                                >
                                  {em.name}
                                </button>
                              ))}
                            </div>

                            <div className="flex gap-2 pt-2">
                              <button
                                onClick={() => triggerLiveControl("heart_group")}
                                className="flex-1 py-2.5 bg-rose-600/10 hover:bg-rose-600 hover:text-white text-rose-400 border border-rose-600/20 rounded-xl text-xs font-bold transition-all"
                              >
                                ❤️ حب وقلوب للجميع
                              </button>
                              <button
                                onClick={() => triggerLiveControl("stop_group")}
                                className="flex-1 py-2.5 bg-rose-900/20 hover:bg-rose-700 text-rose-200 border border-rose-800 rounded-xl text-xs font-bold transition-all"
                              >
                                🛑 إيقاف رقص الجميع
                              </button>
                            </div>

                            <div className="flex gap-2 pt-1">
                              <button
                                onClick={() => triggerLiveControl("set_dance_zone", {})}
                                className="flex-1 py-2.5 bg-indigo-600/20 hover:bg-indigo-600 hover:text-white text-indigo-300 border border-indigo-600/30 rounded-xl text-xs font-bold transition-all"
                              >
                                📍 تعيين منطقة رقص
                              </button>
                              <button
                                onClick={() => triggerLiveControl("delete_dance_zone", {})}
                                className="flex-1 py-2.5 bg-amber-600/20 hover:bg-amber-600 hover:text-white text-amber-300 border border-amber-600/30 rounded-xl text-xs font-bold transition-all"
                              >
                                🗑️ حذف مناطق الرقص
                              </button>
                            </div>
                            <div className="pt-2 border-t border-zinc-800/60">
                              <button
                                onClick={() => triggerLiveControl("toggle_zero_gravity", {})}
                                className="w-full py-3 bg-gradient-to-r from-indigo-900/30 to-purple-900/30 hover:from-indigo-600 hover:to-purple-600 hover:text-white text-indigo-200 border border-indigo-500/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2"
                              >
                                <span>🌌⚡ تبديل ميزة جاذبية (صعود ونزول فوري بين الطوابق فقط) [ON / OFF]</span>
                              </button>
                            </div>
                          </div>

                          {/* B2: Live Game Trigger */}
                          <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                            <h4 className="text-sm font-bold text-white">🎮 تشغيل الألعاب والتسلية المباشرة</h4>
                            <p className="text-[11px] text-zinc-500">قم بتشغيل المسابقات والتفاعل الثقافي بالكامل بنقرة زر واحدة لتنشيط تفاعل الغرفة:</p>

                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2 p-2.5 bg-zinc-900/40 border border-zinc-800/40 rounded-xl">
                                <span className="text-xs text-zinc-300">مستوى مسابقة الأسئلة:</span>
                                <select
                                  value={liveTriviaLevel}
                                  onChange={(e) => setLiveTriviaLevel(e.target.value)}
                                  className="bg-[#181824] text-xs text-white px-3 py-1.5 rounded-lg border border-zinc-800 outline-none"
                                >
                                  <option value="سهل">سهل جداً (ألعاب ومسابقات)</option>
                                  <option value="متوسط">متوسط (ثقافة ومعلومات)</option>
                                  <option value="صعب">صعب (تحدي وذكاء)</option>
                                </select>
                              </div>
                              
                              <button
                                onClick={() => triggerLiveControl("start_trivia", { level: liveTriviaLevel })}
                                className="w-full py-3 bg-emerald-600/20 hover:bg-emerald-600 hover:text-white text-emerald-300 font-bold border border-emerald-600/30 rounded-xl text-xs transition-all"
                              >
                                🏆 إطلاق مسابقة أسئلة الغرفة فوراً
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <button
                                onClick={() => triggerLiveControl("joke")}
                                className="p-2.5 bg-amber-500/10 hover:bg-amber-600 hover:text-white text-amber-300 text-xs rounded-xl border border-amber-500/20 transition-all text-center"
                              >
                                😂 اطلب من البوت إلقاء نكتة
                              </button>
                              <button
                                onClick={() => triggerLiveControl("wyr")}
                                className="p-2.5 bg-purple-500/10 hover:bg-purple-600 hover:text-white text-purple-300 text-xs rounded-xl border border-purple-500/20 transition-all text-center"
                              >
                                ❓ أطلق لعبة لو خيروك
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: GENERAL & FEATURES */}
                    {activeConfigTab === "general" && (
                      <div className="space-y-6 animate-fade-in">
                        {/* Part 0: Quick Programming ON/OFF and Co-existence Mode */}
                        <div className="p-5 bg-gradient-to-br from-indigo-950/20 to-purple-950/20 border border-indigo-500/20 rounded-2xl space-y-4">
                          <div className="flex items-center gap-2">
                            <span className="flex h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
                            <h4 className="text-sm font-bold text-white">⚙️ نظام البرمجة السريعة والتحكم في التداخل</h4>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Toggle 1: ON / OFF */}
                            <div className="p-4 bg-[#14141d]/80 border border-zinc-850 rounded-xl flex flex-col justify-between gap-3">
                              <div>
                                <span className="text-xs font-bold text-zinc-300 block">تشغيل أو إيقاف الأداة</span>
                                <span className="text-[10px] text-zinc-500 block mt-0.5">تفعيل أو تعطيل البرمجة السريعة والميزات التلقائية بالكامل</span>
                              </div>
                              <div className="flex items-center gap-1.5 bg-zinc-950/80 p-1 rounded-xl border border-zinc-800/50">
                                <button
                                  type="button"
                                  onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgEnabled: true }))}
                                  className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                                    quickProgFeatures.quickProgEnabled !== false
                                      ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/10"
                                      : "text-zinc-500 hover:text-zinc-300"
                                  }`}
                                >
                                  تشغيل (ON)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgEnabled: false }))}
                                  className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                                    quickProgFeatures.quickProgEnabled === false
                                      ? "bg-rose-600 text-white shadow-sm shadow-rose-600/10"
                                      : "text-zinc-500 hover:text-zinc-300"
                                  }`}
                                >
                                  إيقاف (OFF)
                                </button>
                              </div>
                            </div>

                            {/* Toggle 2: Alongside custom code or run alone */}
                            <div className="p-4 bg-[#14141d]/80 border border-zinc-850 rounded-xl flex flex-col justify-between gap-3">
                              <div>
                                <span className="text-xs font-bold text-zinc-300 block">وضع التوافق مع محرر الأكواد</span>
                                <span className="text-[10px] text-zinc-500 block mt-0.5">التشغيل بالتوازي مع كودك المكتوب يدوياً في الموقع</span>
                              </div>
                              <div className="flex items-center gap-1.5 bg-zinc-950/80 p-1 rounded-xl border border-zinc-800/50">
                                <button
                                  type="button"
                                  onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgAlongside: true }))}
                                  className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                                    quickProgFeatures.quickProgAlongside !== false
                                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/10"
                                      : "text-zinc-500 hover:text-zinc-300"
                                  }`}
                                >
                                  بجانب المحرر (Co-exist)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickProgFeatures(prev => ({ ...prev, quickProgAlongside: false }))}
                                  className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                                    quickProgFeatures.quickProgAlongside === false
                                      ? "bg-zinc-800 text-white shadow-sm"
                                      : "text-zinc-500 hover:text-zinc-300"
                                  }`}
                                >
                                  منفرد فقط (Override)
                                </button>
                              </div>
                            </div>
                          </div>

                          <p className="text-[10px] text-zinc-400 leading-relaxed">
                            💡 <b>بجانب المحرر:</b> سيتم تفعيل كود المحرر المخصص لك مع توفير ميزات البرمجة السريعة المحددة بالأسفل للبوت تلقائياً.
                            <br />
                            💡 <b>منفرد فقط (عدم التشغيل بجانب المحرر):</b> سيقوم البوت بإهمال كود المحرر المخصص وتشغيل كود النظام الأساسي والبرمجة السريعة بمفردها لضمان الاستقرار.
                          </p>
                        </div>

                        {/* Part 1: Owner Username Identification */}
                        <div className="p-5 bg-[#12121c] border border-zinc-800/80 rounded-2xl space-y-3">
                          <label className="text-sm font-bold text-white flex items-center gap-1.5">
                            👑 تحديد يوزر مالك البوت (Owner Username)
                          </label>
                          <div className="relative">
                            <span className="absolute right-4.5 top-1/2 -translate-y-1/2 font-bold text-indigo-400 text-sm">@</span>
                            <input 
                              type="text"
                              value={quickProgOwner}
                              onChange={(e) => setQuickProgOwner(e.target.value.replace("@", ""))}
                              placeholder="اكتب اسم المستخدم لمالك البوت هنا (مثال: highrise_owner)"
                              className="w-full pl-4 pr-9 py-3 bg-[#181824] border border-zinc-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl outline-none text-white text-sm placeholder-zinc-500 transition-all font-mono"
                            />
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            هذا الخيار يحدد المالك الرئيسي للبوت في الغرفة. عند تحديد اسم المستخدم، سيمتلك هذا الشخص تلقائياً الرتبة رقم 3 (المالك) وسيتعامل معه البوت كصاحب الصلاحية الكلية لتثبيت البوت وإلغاء تثبيته وتعطيل وتفعيل الميزات!
                          </p>
                        </div>

                        {/* Part 1.5: Webhook URL Link */}
                        <div className="p-5 bg-[#12121c] border border-zinc-800/80 rounded-2xl space-y-3">
                          <label className="text-sm font-bold text-white flex items-center gap-1.5">
                            🔗 ربط البوت بـ Webhook (Discord / Slack)
                          </label>
                          <input 
                            type="text"
                            value={quickProgWebhookUrl}
                            onChange={(e) => setQuickProgWebhookUrl(e.target.value)}
                            placeholder="ضع رابط الـ Webhook الخاص بك هنا لتلقي الإشعارات"
                            className="w-full px-4 py-3 bg-[#181824] border border-zinc-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl outline-none text-white text-sm placeholder-zinc-500 transition-all font-mono"
                          />
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            عند ربط البوت برابط Webhook نشط، سيقوم البوت تلقائياً بإرسال إشعارات وتنبيهات منسقة واحترافية للغاية عند تشغيله بنجاح، عند دخول أو خروج لاعبين، وعند حدوث خطأ اتصال!
                          </p>
                        </div>

                        {/* Part 2: Quick Features Toggle Grid */}
                        <div className="space-y-4">
                          <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                            ⚙️ تفعيل وتعطيل ميزات البوت الذكية
                          </h4>
                          
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {[
                              { key: "welcome", label: "الترحيب التلقائي", desc: "الترحيب التلقائي باللاعبين الجدد عند دخول الغرفة 👋" },
                              { key: "goodbye", label: "رسائل المغادرة والتوديع", desc: "تفعيل توديع ومغادرة اللاعبين من الغرفة برسائل مخصصة 🏃" },
                              { key: "periodic", label: "الرسائل الدورية التلقائية", desc: "بث رسائل وإعلانات مخصصة في شات الغرفة تلقائياً كل دقيقة 📣" },
                              { key: "trivia", label: "لعبة الأسئلة والمسابقات", desc: "مسابقات ذكاء وأسئلة ثقافية ممتعة (سهل/متوسط/صعب) 🎮" },
                              { key: "emotes", label: "الرقصات الجماعية والرقص", desc: "أوامر الرقص الفردي الجماعي وتكرار الرقص الموحد 🕺" },
                              { key: "bot_dance_loop", label: "أمر رقص البوت التلقائي المستمر", desc: "أمر 'رقص بوت' و 'ستوب رقص' لتكرار الرقص للبوت 🕺🤖" },
                              { key: "slap_feature", label: "ميزة الكف والضرب التفاعلية", desc: "ميزة الكف والضرب التفاعلية المضحكة بين اللاعبين (كف @لاعب) 👋💥" },
                              { key: "warp", label: "نقاط الانتقال وسحب اللاعبين", desc: "نقاط انتقال داخل الغرفة، جلب، تبديل، والجميع هنا 🗺️" },
                              { key: "jail", label: "إجراءات السجن والمخالفات", desc: "صلاحيات سجن، كتم، طرد وحظر اللاعبين المخالفين ⛓️" },
                              { key: "joke", label: "إلقاء النكات والمزاح", desc: "ميزة إلقاء نكات طريفة ومسلية للاعبي الغرفة 😂" },
                              { key: "wyr", label: "لعبة لو خيروك", desc: "لعبة التفضيلات لو خيروك التنافسية الكوميدية 🆚" },
                              { key: "time", label: "توقيت مكة والوقت", desc: "عرض الوقت والتواريخ وتوقيت مكة المكرمة ⏱️" },
                              { key: "fortune", label: "قراءة الحظ اليومي", desc: "ميزة ترفيهية لقراءة حظ اللاعب وتوقعاته اليومية 🔮" }
                            ].map((feat) => (
                              <div 
                                key={feat.key}
                                onClick={() => setQuickProgFeatures(prev => ({ ...prev, [feat.key]: !prev[feat.key] }))}
                                className={`p-3.5 border rounded-2xl cursor-pointer transition-all flex items-start gap-3 select-none ${
                                  quickProgFeatures[feat.key]
                                    ? 'bg-[#10b981]/5 border-[#10b981]/30 text-emerald-400'
                                    : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:border-zinc-700/60'
                                }`}
                              >
                                <input 
                                  type="checkbox"
                                  checked={quickProgFeatures[feat.key]}
                                  onChange={() => {}} // handled by parent div onClick
                                  className="w-4 h-4 rounded mt-1 accent-emerald-500 cursor-pointer pointer-events-none"
                                />
                                <div className="space-y-0.5">
                                  <span className={`text-xs font-bold block ${quickProgFeatures[feat.key] ? 'text-emerald-300' : 'text-zinc-300'}`}>
                                    {feat.label}
                                  </span>
                                  <p className="text-[10px] text-zinc-500 leading-relaxed">
                                    {feat.desc}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-zinc-800/80 flex justify-end">
                          <button
                            onClick={async () => {
                              setIsLoading(true);
                              try {
                                const res = await fetch(`/api/bots/${quickProgBot.id}`, {
                                  method: "PUT",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    ownerUsername: quickProgOwner.trim(),
                                    features: quickProgFeatures,
                                    webhookUrl: quickProgWebhookUrl.trim()
                                  })
                                });
                                if (res.ok) {
                                  showToast("✨ تم حفظ وتطبيق الميزات المحدثة بنجاح!");
                                  fetchBots();
                                } else {
                                  showToast("حدث خطأ أثناء الحفظ", "error");
                                }
                              } catch (e) {
                                showToast("خطأ في الاتصال بالخادم", "error");
                              } finally {
                                setIsLoading(false);
                              }
                            }}
                            disabled={isLoading}
                            className="px-6 py-2.5 bg-[#10b981] hover:bg-emerald-500 disabled:bg-[#10b981]/70 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                          >
                            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "حفظ الميزات والمالك"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 3: CUSTOM COMMANDS */}
                    {activeConfigTab === "commands" && (
                      <div className="space-y-6 animate-fade-in">
                        <div className="bg-amber-500/5 border border-amber-500/10 p-4 rounded-2xl flex items-start gap-3">
                          <Info className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                          <div>
                            <h4 className="text-sm font-bold text-white">برمجة وتغيير كلمات الأوامر (Custom Command Triggers)</h4>
                            <p className="text-xs text-zinc-400 mt-1">يمكنك الآن استبدال كلمات الأوامر الافتراضية بأي كلمات تفضلها. البوت سيتعرف تلقائياً وبشكل مباشر على الكلمة الجديدة في اللعبة وينفذ السلوك المطلوب منها!</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[50vh] overflow-y-auto pr-1">
                          {[
                            { key: "kick", label: "أمر طرد اللاعب (Kick)", placeholder: "طرد" },
                            { key: "ban", label: "أمر حظر اللاعب (Ban)", placeholder: "حظر" },
                            { key: "mute", label: "أمر كتم اللاعب (Mute)", placeholder: "كتم" },
                            { key: "jail", label: "أمر سجن اللاعب (Jail)", placeholder: "سجن" },
                            { key: "warp", label: "أمر الانتقال لنقطة (Warp)", placeholder: "انتقل" },
                            { key: "get", label: "أمر جلب وسحب لاعب (Get)", placeholder: "اجلب" },
                            { key: "swap", label: "أمر تبديل لاعبين (Swap)", placeholder: "تبديل" },
                            { key: "allHere", label: "أمر استدعاء الجميع (All Here)", placeholder: "الجميع_هنا" },
                            { key: "room67", label: "أمر النقل التلقائي للغرفة المستهدفة", placeholder: "67" },
                            { key: "danceGroup", label: "رقصة جماعية للغرفة", placeholder: "رقصوا" },
                            { key: "danceZone", label: "أمر تعيين منطقة رقص (Dance Zone)", placeholder: "تعيين منطقة رقص" },
                            { key: "deleteDanceZone", label: "أمر حذف منطقة رقص (Delete Zone)", placeholder: "حذف منطقة رقص" },
                            { key: "stop", label: "أمر إيقاف الرقص", placeholder: "كفوا" },
                            { key: "silent", label: "أمر إسكات الغرفة التلقائي", placeholder: "تسسوا" },
                            { key: "saveHome", label: "تثبيت البوت بموقعك", placeholder: "احفظ" },
                            { key: "myPosition", label: "معرفة إحداثيات موقعي", placeholder: "!موقع" },
                            { key: "test", label: "اختبار البوت وتأكيد الاتصال", placeholder: "!اختبار" },
                            { key: "startTrivia", label: "بدء مسابقة الأسئلة", placeholder: "ابدا" },
                            { key: "heartAll", label: "قلوب وحب للجميع", placeholder: "قلب" },
                            { key: "joke", label: "أمر إلقاء نكتة عشوائية", placeholder: "نكتة" },
                            { key: "wyr", label: "أمر لو خيروك", placeholder: "لو خيروك" },
                            { key: "fortune", label: "أمر قراءة الحظ اليومي", placeholder: "حظي" },
                            { key: "help", label: "أمر المساعدة وعرض القائمة", placeholder: "!help" },
                            { key: "followMe", label: "أمر اتبعني وتتبع اللاعبين", placeholder: "اتبعني" },
                            { key: "stopFollow", label: "أمر إيقاف وإلغاء الاتباع", placeholder: "لا تتبعني" }
                          ].map((cmd) => (
                            <div key={cmd.key} className="bg-zinc-900/40 border border-zinc-800/60 p-3.5 rounded-xl space-y-2">
                              <span className="text-xs text-zinc-300 font-bold block">{cmd.label}</span>
                              <input
                                type="text"
                                value={customData.commands?.[cmd.key] || ""}
                                onChange={(e) => {
                                  const updated = {
                                    ...customData,
                                    commands: {
                                      ...customData.commands,
                                      [cmd.key]: e.target.value
                                    }
                                  };
                                  setCustomData(updated);
                                }}
                                placeholder={`الافتراضي: ${cmd.placeholder}`}
                                className="w-full px-3 py-2 bg-[#121218] border border-zinc-800/80 rounded-lg text-xs text-white focus:border-indigo-500 outline-none"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="pt-4 border-t border-zinc-800/80 flex justify-between items-center">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = {
                                ...customData,
                                commands: {}
                              };
                              setCustomData(updated);
                              showToast("تمت إعادة مسميات الأوامر إلى الافتراضي. انقر حفظ للتطبيق.");
                            }}
                            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded-lg text-xs"
                          >
                            إعادة للافتراضي
                          </button>
                          <button
                            type="button"
                            onClick={() => saveBotConfigData(customData)}
                            disabled={isLoading}
                            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                          >
                            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "حفظ مسميات الأوامر 💾"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 4: AUTO-MESSAGES */}
                    {activeConfigTab === "welcomes" && (
                      <div className="space-y-6 animate-fade-in">
                        {/* Sub-tab Selection Header */}
                        <div className="grid grid-cols-3 bg-[#11111a] border border-zinc-800 p-1.5 rounded-2xl gap-1">
                          <button
                            type="button"
                            onClick={() => { setActiveMessageSubTab("welcome"); setEditingMsgIndex(null); }}
                            className={`py-2 px-2 text-xs font-bold rounded-xl transition-all ${
                              activeMessageSubTab === "welcome"
                                ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/10"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            👋 رسائل الترحيب (الدخول)
                          </button>
                          <button
                            type="button"
                            onClick={() => { setActiveMessageSubTab("goodbye"); setEditingMsgIndex(null); }}
                            className={`py-2 px-2 text-xs font-bold rounded-xl transition-all ${
                              activeMessageSubTab === "goodbye"
                                ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/10"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            🏃‍♂️ رسائل المغادرة (الخروج)
                          </button>
                          <button
                            type="button"
                            onClick={() => { setActiveMessageSubTab("periodic"); setEditingMsgIndex(null); }}
                            className={`py-2 px-2 text-xs font-bold rounded-xl transition-all ${
                              activeMessageSubTab === "periodic"
                                ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/10"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            📣 الرسائل الدورية (كل دقيقة)
                          </button>
                        </div>

                        {/* Welcome Messages Config */}
                        {activeMessageSubTab === "welcome" && (
                          <div className="space-y-4">
                            {/* VIP Broadcast Sub-card */}
                            <div className="bg-[#12121c] border border-purple-500/30 p-5 rounded-2xl space-y-3">
                              <div className="flex items-center justify-between">
                                <label className="text-sm font-bold text-white flex items-center gap-2">
                                  <span>👑</span>
                                  أداة الإعلان الجماعي (VIP / الأدمن عند الدخول)
                                </label>
                                {customData?.vip_join_announcement?.enabled && (
                                  <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[11px] font-medium flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                                    إعلان مفعّل
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <p className="text-xs text-zinc-400">
                                  تظهر هذه الرسالة لأعضاء VIP والمشرفين فور دخولهم الغرفة <b>مرة واحدة فقط بدون تكرار</b>.
                                </p>
                                <div className="flex items-center gap-1 bg-[#181824] p-1 border border-zinc-800 rounded-lg shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setVipAnnouncementType("chat")}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all flex items-center gap-1 ${
                                      vipAnnouncementType === "chat"
                                        ? "bg-purple-600 text-white shadow-sm"
                                        : "text-zinc-400 hover:text-zinc-200"
                                    }`}
                                  >
                                    💬 دردشة الغرفة
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setVipAnnouncementType("whisper")}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all flex items-center gap-1 ${
                                      vipAnnouncementType === "whisper"
                                        ? "bg-purple-600 text-white shadow-sm"
                                        : "text-zinc-400 hover:text-zinc-200"
                                    }`}
                                  >
                                    🤫 إعلان خاص (همس)
                                  </button>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <input 
                                  type="text"
                                  value={vipAnnouncementText}
                                  onChange={(e) => setVipAnnouncementText(e.target.value)}
                                  placeholder="اكتب رسالة الإعلان الخاص بـ VIP هنا..."
                                  className="flex-1 px-3.5 py-2.5 bg-[#181824] border border-purple-500/30 focus:border-purple-400 rounded-xl outline-none text-white text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (vipAnnouncementText.trim()) {
                                      triggerLiveControl("set_vip_announcement", { message: vipAnnouncementText, type: vipAnnouncementType });
                                    }
                                  }}
                                  disabled={!vipAnnouncementText.trim()}
                                  className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold rounded-xl text-xs whitespace-nowrap"
                                >
                                  📢 حفظ وإرسال
                                </button>
                                {customData?.vip_join_announcement?.enabled && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      triggerLiveControl("clear_vip_announcement", {});
                                      setVipAnnouncementText("");
                                    }}
                                    className="px-3 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-bold rounded-xl text-xs shrink-0"
                                  >
                                    إلغاء الإعلان
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {/* Toggle Welcome */}
                              <div className="flex items-center justify-between p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl">
                                <div>
                                  <span className="text-xs font-bold text-zinc-200 block">تفعيل الترحيب التلقائي 👋</span>
                                  <span className="text-[10px] text-zinc-500 block">عند دخول لاعب جديد للغرفة، يرحب به البوت</span>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={customData.welcome_enabled !== false}
                                  onChange={(e) => setCustomData({ ...customData, welcome_enabled: e.target.checked })}
                                  className="w-5 h-5 rounded accent-indigo-500 cursor-pointer"
                                />
                              </div>

                              {/* Toggle Welcome Mention */}
                              <div className="flex items-center justify-between p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl">
                                <div>
                                  <span className="text-xs font-bold text-zinc-200 block">تفعيل منشن اللاعب (@اسم_اللاعب) 🔔</span>
                                  <span className="text-[10px] text-zinc-500 block">إظهار منشن @اسم_المستخدم في الترحيب أو إلغائه</span>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={customData.welcome_mention !== false}
                                  onChange={(e) => setCustomData({ ...customData, welcome_mention: e.target.checked })}
                                  className="w-5 h-5 rounded accent-indigo-500 cursor-pointer"
                                />
                              </div>
                            </div>

                            {/* Welcome Delay Setting */}
                            <div className="flex items-center justify-between p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl">
                              <div>
                                <span className="text-xs font-bold text-zinc-200 block">تأخير إرسال الترحيب (بالثواني) ⏱️</span>
                                <span className="text-[10px] text-zinc-500 block">يظهر الترحيب بعد دخول اللاعب بضع ثوانٍ حتى يكتمل تحميل الغرفة لديه ويرى الرسالة بالشات</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  max="15"
                                  step="0.5"
                                  value={customData.welcome_delay ?? 3.5}
                                  onChange={(e) => setCustomData({ ...customData, welcome_delay: parseFloat(e.target.value) || 0 })}
                                  className="w-20 px-3 py-1.5 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg outline-none text-xs text-white font-mono text-center"
                                />
                                <span className="text-xs text-zinc-400 font-semibold">ثواني</span>
                              </div>
                            </div>

                            {/* Welcome Chat Text Color Picker */}
                            <div className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl space-y-3">
                              <div>
                                <span className="text-xs font-bold text-zinc-200 block">🎨 تلوين كتابة الترحيب داخل الشات (Welcome Color)</span>
                                <span className="text-[10px] text-zinc-500 block">اختر اللون الذي يظهر به نص الترحيب في شات الغرفة باللعبة</span>
                              </div>
                              
                              <div className="flex flex-wrap gap-2 items-center">
                                {CHAT_COLOR_PRESETS.map((c) => (
                                  <button
                                    key={c.hex}
                                    type="button"
                                    onClick={() => setCustomData({ ...customData, welcome_color: c.hex })}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                                      (customData.welcome_color || "#f59e0b").toLowerCase() === c.hex.toLowerCase()
                                        ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-[#12121c] scale-105"
                                        : "opacity-80 hover:opacity-100"
                                    } ${c.bg} ${c.border}`}
                                  >
                                    <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: c.hex }} />
                                    {c.name}
                                  </button>
                                ))}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <div className="flex items-center gap-2 bg-[#181824] border border-zinc-800 p-2 rounded-xl">
                                  <span className="text-[11px] text-zinc-400 font-bold whitespace-nowrap">كود اللون (Hex):</span>
                                  <input
                                    type="color"
                                    value={customData.welcome_color || "#f59e0b"}
                                    onChange={(e) => setCustomData({ ...customData, welcome_color: e.target.value })}
                                    className="w-7 h-7 bg-transparent border-0 cursor-pointer rounded"
                                  />
                                  <input
                                    type="text"
                                    value={customData.welcome_color || "#f59e0b"}
                                    onChange={(e) => setCustomData({ ...customData, welcome_color: e.target.value })}
                                    placeholder="#f59e0b"
                                    className="w-full bg-[#121218] border border-zinc-800 text-white font-mono text-xs px-2 py-1 rounded-lg outline-none text-center"
                                  />
                                </div>

                                <div className="bg-[#0f0f17] border border-zinc-800 p-2.5 rounded-xl flex items-center justify-between">
                                  <span className="text-[10px] text-zinc-400 font-bold">معاينة الشات:</span>
                                  <span className="font-mono text-xs font-bold truncate max-w-[200px]" style={{ color: customData.welcome_color || "#f59e0b" }}>
                                    {customData.welcomes?.[0] ? customData.welcomes[0].replace(/@username/g, "@اللاعب") : "مرحباً بك يا @اللاعب! 🌟"}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <h4 className="text-sm font-bold text-white">إعداد رسائل الترحيب التلقائية (Welcome Messages)</h4>
                            <p className="text-[11px] text-zinc-400">عند دخول أي لاعب للغرفة، سيقوم البوت باختيار إحدى هذه الرسائل بشكل عشوائي للترحيب به. استخدم <code className="text-indigo-400 font-bold">@username</code> للإشارة للاعب تلقائياً!</p>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newWelcomeMsg}
                                onChange={(e) => setNewWelcomeMsg(e.target.value)}
                                placeholder="مثال: أهلاً بك يا @username منور غرفتنا الراقية! 🌟"
                                className="flex-1 px-3 py-2.5 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-xl outline-none text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (newWelcomeMsg.trim()) {
                                    const updated = {
                                      ...customData,
                                      welcomes: [...(customData.welcomes || []), newWelcomeMsg.trim()]
                                    };
                                    setCustomData(updated);
                                    setNewWelcomeMsg("");
                                    showToast("تمت إضافة رسالة ترحيب جديدة للقائمة مؤقتاً! يرجى النقر على حفظ في الأسفل لتطبيق التغيير.");
                                  }
                                }}
                                className="px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs whitespace-nowrap"
                              >
                                إضافة
                              </button>
                            </div>

                            <div className="space-y-2 max-h-[30vh] overflow-y-auto pr-1">
                              {(!customData.welcomes || customData.welcomes.length === 0) ? (
                                <p className="text-xs text-zinc-500 text-center py-4">لا توجد رسائل ترحيب مخصصة حالياً. سيتم استخدام الرسائل الافتراضية.</p>
                              ) : (
                                customData.welcomes.map((w: string, i: number) => (
                                  <div key={i} className="bg-zinc-900/40 border border-zinc-800/40 p-3 rounded-xl">
                                    {editingMsgIndex === i ? (
                                      <div className="flex gap-2 w-full">
                                        <input
                                          type="text"
                                          value={editingMsgText}
                                          onChange={(e) => setEditingMsgText(e.target.value)}
                                          className="flex-1 px-3 py-1.5 bg-[#121218] border border-indigo-500 rounded-lg outline-none text-xs text-white"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (editingMsgText.trim()) {
                                              const list = [...customData.welcomes];
                                              list[i] = editingMsgText.trim();
                                              setCustomData({ ...customData, welcomes: list });
                                              setEditingMsgIndex(null);
                                              showToast("تم تعديل الرسالة بنجاح مؤقتاً! انقر حفظ بالأسفل.");
                                            }
                                          }}
                                          className="px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs"
                                        >
                                          تأكيد
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingMsgIndex(null)}
                                          className="px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs"
                                        >
                                          إلغاء
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-between w-full">
                                        <span className="text-xs text-zinc-300">{w}</span>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingMsgIndex(i);
                                              setEditingMsgText(w);
                                            }}
                                            className="text-zinc-400 hover:text-indigo-400 text-xs px-2 py-1 bg-zinc-800/50 hover:bg-zinc-800 rounded-lg transition-colors"
                                          >
                                            تعديل ✏️
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const list = [...customData.welcomes];
                                              list.splice(i, 1);
                                              setCustomData({ ...customData, welcomes: list });
                                              showToast("تم حذف رسالة الترحيب من القائمة!");
                                            }}
                                            className="text-zinc-500 hover:text-rose-400 p-1 transition-colors"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </div>
                        )}

                        {/* Goodbye Messages Config */}
                        {activeMessageSubTab === "goodbye" && (
                          <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                            <div className="flex items-center justify-between p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl">
                              <div>
                                <span className="text-xs font-bold text-zinc-200 block">تفعيل رسائل التوديع والمغادرة 🏃‍♂️</span>
                                <span className="text-[10px] text-zinc-500 block">عند خروج لاعب من الغرفة، يودعه البوت برسالة عشوائية في الشات</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={customData.goodbyes_enabled !== false}
                                onChange={(e) => setCustomData({ ...customData, goodbyes_enabled: e.target.checked })}
                                className="w-5 h-5 rounded accent-indigo-500 cursor-pointer"
                              />
                            </div>

                            {/* Goodbye Chat Text Color Picker */}
                            <div className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl space-y-3">
                              <div>
                                <span className="text-xs font-bold text-zinc-200 block">🎨 تلوين كتابة التوديع داخل الشات (Goodbye Color)</span>
                                <span className="text-[10px] text-zinc-500 block">اختر اللون الذي يظهر به نص التوديع عند خروج أي لاعب من الغرفة</span>
                              </div>
                              
                              <div className="flex flex-wrap gap-2 items-center">
                                {CHAT_COLOR_PRESETS.map((c) => (
                                  <button
                                    key={c.hex}
                                    type="button"
                                    onClick={() => setCustomData({ ...customData, goodbye_color: c.hex })}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                                      (customData.goodbye_color || "#ec4899").toLowerCase() === c.hex.toLowerCase()
                                        ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-[#12121c] scale-105"
                                        : "opacity-80 hover:opacity-100"
                                    } ${c.bg} ${c.border}`}
                                  >
                                    <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: c.hex }} />
                                    {c.name}
                                  </button>
                                ))}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <div className="flex items-center gap-2 bg-[#181824] border border-zinc-800 p-2 rounded-xl">
                                  <span className="text-[11px] text-zinc-400 font-bold whitespace-nowrap">كود اللون (Hex):</span>
                                  <input
                                    type="color"
                                    value={customData.goodbye_color || "#ec4899"}
                                    onChange={(e) => setCustomData({ ...customData, goodbye_color: e.target.value })}
                                    className="w-7 h-7 bg-transparent border-0 cursor-pointer rounded"
                                  />
                                  <input
                                    type="text"
                                    value={customData.goodbye_color || "#ec4899"}
                                    onChange={(e) => setCustomData({ ...customData, goodbye_color: e.target.value })}
                                    placeholder="#ec4899"
                                    className="w-full bg-[#121218] border border-zinc-800 text-white font-mono text-xs px-2 py-1 rounded-lg outline-none text-center"
                                  />
                                </div>

                                <div className="bg-[#0f0f17] border border-zinc-800 p-2.5 rounded-xl flex items-center justify-between">
                                  <span className="text-[10px] text-zinc-400 font-bold">معاينة الشات:</span>
                                  <span className="font-mono text-xs font-bold truncate max-w-[200px]" style={{ color: customData.goodbye_color || "#ec4899" }}>
                                    {customData.goodbyes?.[0] ? customData.goodbyes[0].replace(/@username/g, "@اللاعب") : "وداعاً يا @اللاعب 👋❤️"}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <h4 className="text-sm font-bold text-white">إعداد رسائل المغادرة (Goodbye Messages)</h4>
                            <p className="text-[11px] text-zinc-400">عند خروج أي لاعب من الغرفة، سيقوم البوت باختيار إحدى هذه الرسائل عشوائياً لتوديعه. استخدم <code className="text-indigo-400 font-bold">@username</code> للإشارة لاسم اللاعب!</p>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newGoodbyeMsg}
                                onChange={(e) => setNewGoodbyeMsg(e.target.value)}
                                placeholder="مثال: <#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @username"
                                className="flex-1 px-3 py-2.5 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-xl outline-none text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (newGoodbyeMsg.trim()) {
                                    const updated = {
                                      ...customData,
                                      goodbyes: [...(customData.goodbyes || []), newGoodbyeMsg.trim()]
                                    };
                                    setCustomData(updated);
                                    setNewGoodbyeMsg("");
                                    showToast("تمت إضافة رسالة مغادرة جديدة للقائمة مؤقتاً! يرجى النقر على حفظ بالأسفل للتطبيق.");
                                  }
                                }}
                                className="px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs whitespace-nowrap"
                              >
                                إضافة
                              </button>
                            </div>

                            <div className="space-y-2 max-h-[30vh] overflow-y-auto pr-1">
                              {(!customData.goodbyes || customData.goodbyes.length === 0) ? (
                                <p className="text-xs text-zinc-500 text-center py-4">لا توجد رسائل مغادرة مخصصة حالياً. سيتم استخدام الرسالة الافتراضية.</p>
                              ) : (
                                customData.goodbyes.map((g: string, i: number) => (
                                  <div key={i} className="bg-zinc-900/40 border border-zinc-800/40 p-3 rounded-xl">
                                    {editingMsgIndex === i ? (
                                      <div className="flex gap-2 w-full">
                                        <input
                                          type="text"
                                          value={editingMsgText}
                                          onChange={(e) => setEditingMsgText(e.target.value)}
                                          className="flex-1 px-3 py-1.5 bg-[#121218] border border-indigo-500 rounded-lg outline-none text-xs text-white"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (editingMsgText.trim()) {
                                              const list = [...customData.goodbyes];
                                              list[i] = editingMsgText.trim();
                                              setCustomData({ ...customData, goodbyes: list });
                                              setEditingMsgIndex(null);
                                              showToast("تم تعديل الرسالة بنجاح مؤقتاً! انقر حفظ بالأسفل.");
                                            }
                                          }}
                                          className="px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs"
                                        >
                                          تأكيد
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingMsgIndex(null)}
                                          className="px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs"
                                        >
                                          إلغاء
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-between w-full">
                                        <span className="text-xs text-zinc-300">{g}</span>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingMsgIndex(i);
                                              setEditingMsgText(g);
                                            }}
                                            className="text-zinc-400 hover:text-indigo-400 text-xs px-2 py-1 bg-zinc-800/50 hover:bg-zinc-800 rounded-lg transition-colors"
                                          >
                                            تعديل ✏️
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const list = [...customData.goodbyes];
                                              list.splice(i, 1);
                                              setCustomData({ ...customData, goodbyes: list });
                                              showToast("تم حذف رسالة المغادرة من القائمة!");
                                            }}
                                            className="text-zinc-500 hover:text-rose-400 p-1 transition-colors"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        )}

                        {/* Periodic Messages Config */}
                        {activeMessageSubTab === "periodic" && (
                          <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                            <div className="flex items-center justify-between p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl">
                              <div>
                                <span className="text-xs font-bold text-zinc-200 block">تفعيل بث الرسائل الدورية تلقائياً 📣</span>
                                <span className="text-[10px] text-zinc-500 block">يقوم البوت بإرسال إحدى هذه الرسائل الترحيبية والإعلانية في شات الغرفة بالمدة الزوجية المحددة</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={customData.periodic_messages_enabled === true}
                                onChange={(e) => setCustomData({ ...customData, periodic_messages_enabled: e.target.checked })}
                                className="w-5 h-5 rounded accent-indigo-500 cursor-pointer"
                              />
                            </div>

                            {/* Interval Selection: 4 minutes or custom */}
                            <div className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl space-y-3">
                              <div>
                                <span className="text-xs font-bold text-zinc-200 block">⏱️ الفارق الزمني للبث الدوري (كل 4 دقائق أو تحديد مدة مطلوبة)</span>
                                <span className="text-[10px] text-zinc-500 block">اختر المدة بالدقائق بين كل رسالة دورية ترسل في شات الغرفة (الافتراضي 4 دقائق)</span>
                              </div>

                              <div className="flex flex-wrap gap-2 items-center">
                                {[
                                  { label: "4 دقائق (الافتراضي ✨)", value: 4 },
                                  { label: "1 دقيقة", value: 1 },
                                  { label: "2 دقيقة", value: 2 },
                                  { label: "3 دقائق", value: 3 },
                                  { label: "5 دقائق", value: 5 },
                                  { label: "10 دقائق", value: 10 },
                                  { label: "15 دقيقة", value: 15 },
                                  { label: "30 دقيقة", value: 30 },
                                ].map((item) => (
                                  <button
                                    key={item.value}
                                    type="button"
                                    onClick={() => setCustomData({ 
                                      ...customData, 
                                      periodic_interval_minutes: item.value, 
                                      periodic_interval: item.value * 60000 
                                    })}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                      (customData.periodic_interval_minutes ?? 4) === item.value
                                        ? "bg-indigo-600 text-white border-indigo-400 shadow-md scale-105"
                                        : "bg-[#181824] text-zinc-300 border-zinc-800 hover:border-zinc-700"
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center gap-3 pt-1 bg-[#181824] border border-zinc-800 p-2.5 rounded-xl">
                                <span className="text-xs text-zinc-300 font-bold whitespace-nowrap">مدة مخصصة بالدقائق:</span>
                                <input
                                  type="number"
                                  min="0.2"
                                  max="180"
                                  step="0.5"
                                  value={customData.periodic_interval_minutes ?? 4}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 4;
                                    setCustomData({
                                      ...customData,
                                      periodic_interval_minutes: val,
                                      periodic_interval: val * 60000
                                    });
                                  }}
                                  className="w-20 px-2 py-1 bg-[#121218] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white font-mono text-center outline-none"
                                />
                                <span className="text-xs text-zinc-400 font-semibold">دقيقة</span>
                                <span className="text-[10px] text-indigo-400 mr-auto font-mono">
                                  (سيتم البث كل {Math.round((customData.periodic_interval_minutes ?? 4) * 60)} ثانية)
                                </span>
                              </div>
                            </div>

                            {/* Periodic Chat Text Color Picker */}
                            <div className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl space-y-3">
                              <div>
                                <span className="text-xs font-bold text-zinc-200 block">🎨 تلوين كتابة الرسائل الدورية في الشات (Periodic Color)</span>
                                <span className="text-[10px] text-zinc-500 block">اختر اللون الذي تظهر به الرسائل الإعلانية الدورية في شات الغرفة</span>
                              </div>
                              
                              <div className="flex flex-wrap gap-2 items-center">
                                {CHAT_COLOR_PRESETS.map((c) => (
                                  <button
                                    key={c.hex}
                                    type="button"
                                    onClick={() => setCustomData({ ...customData, periodic_color: c.hex })}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                                      (customData.periodic_color || "#06b6d4").toLowerCase() === c.hex.toLowerCase()
                                        ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-[#12121c] scale-105"
                                        : "opacity-80 hover:opacity-100"
                                    } ${c.bg} ${c.border}`}
                                  >
                                    <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: c.hex }} />
                                    {c.name}
                                  </button>
                                ))}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <div className="flex items-center gap-2 bg-[#181824] border border-zinc-800 p-2 rounded-xl">
                                  <span className="text-[11px] text-zinc-400 font-bold whitespace-nowrap">كود اللون (Hex):</span>
                                  <input
                                    type="color"
                                    value={customData.periodic_color || "#06b6d4"}
                                    onChange={(e) => setCustomData({ ...customData, periodic_color: e.target.value })}
                                    className="w-7 h-7 bg-transparent border-0 cursor-pointer rounded"
                                  />
                                  <input
                                    type="text"
                                    value={customData.periodic_color || "#06b6d4"}
                                    onChange={(e) => setCustomData({ ...customData, periodic_color: e.target.value })}
                                    placeholder="#06b6d4"
                                    className="w-full bg-[#121218] border border-zinc-800 text-white font-mono text-xs px-2 py-1 rounded-lg outline-none text-center"
                                  />
                                </div>

                                <div className="bg-[#0f0f17] border border-zinc-800 p-2.5 rounded-xl flex items-center justify-between">
                                  <span className="text-[10px] text-zinc-400 font-bold">معاينة الشات:</span>
                                  <span className="font-mono text-xs font-bold truncate max-w-[200px]" style={{ color: customData.periodic_color || "#06b6d4" }}>
                                    {customData.periodic_messages?.[0] || "أهلاً بكم في غرفتنا! 🌟"}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <h4 className="text-sm font-bold text-white">إعداد قائمة الرسائل الدورية (Periodic Messages)</h4>
                            <p className="text-[11px] text-zinc-400">مثالي لعرض إعلانات غرفتك، توجيهات للاعبين، الترحيب المستمر، أو روابط حساباتك! يرسل البوت رسالة واحدة كل {customData.periodic_interval_minutes ?? 4} دقائق تلقائياً.</p>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newPeriodicMsg}
                                onChange={(e) => setNewPeriodicMsg(e.target.value)}
                                placeholder="مثال: لا تنسوا متابعتنا وإضافة الغرفة للمفضلة! 🌟❤️"
                                className="flex-1 px-3 py-2.5 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-xl outline-none text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (newPeriodicMsg.trim()) {
                                    const updated = {
                                      ...customData,
                                      periodic_messages: [...(customData.periodic_messages || []), newPeriodicMsg.trim()]
                                    };
                                    setCustomData(updated);
                                    setNewPeriodicMsg("");
                                    showToast("تمت إضافة رسالة دورية جديدة للقائمة مؤقتاً! يرجى النقر على حفظ بالأسفل للتطبيق.");
                                  }
                                }}
                                className="px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs whitespace-nowrap"
                              >
                                إضافة
                              </button>
                            </div>

                            <div className="space-y-2 max-h-[30vh] overflow-y-auto pr-1">
                              {(!customData.periodic_messages || customData.periodic_messages.length === 0) ? (
                                <p className="text-xs text-zinc-500 text-center py-4">لا توجد رسائل دورية مخصصة حالياً.</p>
                              ) : (
                                customData.periodic_messages.map((pm: string, i: number) => (
                                  <div key={i} className="bg-zinc-900/40 border border-zinc-800/40 p-3 rounded-xl">
                                    {editingMsgIndex === i ? (
                                      <div className="flex gap-2 w-full">
                                        <input
                                          type="text"
                                          value={editingMsgText}
                                          onChange={(e) => setEditingMsgText(e.target.value)}
                                          className="flex-1 px-3 py-1.5 bg-[#121218] border border-indigo-500 rounded-lg outline-none text-xs text-white"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (editingMsgText.trim()) {
                                              const list = [...customData.periodic_messages];
                                              list[i] = editingMsgText.trim();
                                              setCustomData({ ...customData, periodic_messages: list });
                                              setEditingMsgIndex(null);
                                              showToast("تم تعديل الرسالة بنجاح مؤقتاً! انقر حفظ بالأسفل.");
                                            }
                                          }}
                                          className="px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs"
                                        >
                                          تأكيد
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingMsgIndex(null)}
                                          className="px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs"
                                        >
                                          إلغاء
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-between w-full">
                                        <span className="text-xs text-zinc-300">{pm}</span>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingMsgIndex(i);
                                              setEditingMsgText(pm);
                                            }}
                                            className="text-zinc-400 hover:text-indigo-400 text-xs px-2 py-1 bg-zinc-800/50 hover:bg-zinc-800 rounded-lg transition-colors"
                                          >
                                            تعديل ✏️
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const list = [...customData.periodic_messages];
                                              list.splice(i, 1);
                                              setCustomData({ ...customData, periodic_messages: list });
                                              showToast("تم حذف الرسالة الدورية من القائمة!");
                                            }}
                                            className="text-zinc-500 hover:text-rose-400 p-1 transition-colors"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        )}

                        <div className="pt-4 border-t border-zinc-800/80 flex justify-end">
                          <button
                            type="button"
                            onClick={() => saveBotConfigData(customData)}
                            disabled={isLoading}
                            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                          >
                            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "حفظ الرسائل التلقائية بالكامل 💾"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 5: WARP POINTS */}
                    {activeConfigTab === "warp" && (
                      <div className="space-y-6 animate-fade-in">
                        <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                          <h4 className="text-sm font-bold text-white">إدارة نقاط انتقال الغرفة (Warp Points)</h4>
                          <p className="text-[11px] text-zinc-400">يمكنك إنشاء وتعديل نقاط الانتقال اللحظي داخل الغرفة ليتمكن اللاعبون من استخدامها بالكتابة (مثال: انتقل لـ [اسم النقطة]).</p>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">اسم النقطة (عربي/إنجليزي):</label>
                              <input
                                type="text"
                                value={newWarpName}
                                onChange={(e) => setNewWarpName(e.target.value)}
                                placeholder="مثال: vip"
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الإحداثي X (رقم):</label>
                              <input
                                type="text"
                                value={newWarpX}
                                onChange={(e) => setNewWarpX(e.target.value)}
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الإحداثي Y (رقم):</label>
                              <input
                                type="text"
                                value={newWarpY}
                                onChange={(e) => setNewWarpY(e.target.value)}
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الإحداثي Z (رقم):</label>
                              <input
                                type="text"
                                value={newWarpZ}
                                onChange={(e) => setNewWarpZ(e.target.value)}
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الاتجاه (Facing):</label>
                              <select
                                value={newWarpFacing}
                                onChange={(e) => setNewWarpFacing(e.target.value)}
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 rounded-lg text-xs text-white"
                              >
                                <option value="FrontRight">يمين للأمام (FrontRight)</option>
                                <option value="FrontLeft">يسار للأمام (FrontLeft)</option>
                                <option value="BackRight">يمين للخلف (BackRight)</option>
                                <option value="BackLeft">يسار للخلف (BackLeft)</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الرتبة المطلوبة للاستخدام:</label>
                              <select
                                value={newWarpPerm}
                                onChange={(e) => setNewWarpPerm(e.target.value)}
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 rounded-lg text-xs text-white"
                              >
                                <option value="a">الجميع (All players)</option>
                                <option value="m">المشرفين فقط (Mods only)</option>
                                <option value="o">المالك فقط (Owner only)</option>
                              </select>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (!newWarpName.trim()) {
                                showToast("يرجى كتابة اسم النقطة أولاً", "error");
                                return;
                              }
                              const nameKey = newWarpName.trim().toLowerCase();
                              const updated = {
                                ...customData,
                                warp_points: {
                                  ...(customData.warp_points || {}),
                                  [nameKey]: {
                                    x: parseFloat(newWarpX) || 0,
                                    y: parseFloat(newWarpY) || 0,
                                    z: parseFloat(newWarpZ) || 0,
                                    facing: newWarpFacing,
                                    perm: newWarpPerm
                                  }
                                }
                              };
                              setCustomData(updated);
                              setNewWarpName("");
                              showToast(`تم إعداد النقطة [${nameKey}]! انقر حفظ للتطبيق.`);
                            }}
                            className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs"
                          >
                            + إضافة وتحديث النقطة المقترحة
                          </button>

                          <div className="space-y-2 max-h-[25vh] overflow-y-auto pr-1">
                            {(!customData.warp_points || Object.keys(customData.warp_points).length === 0) ? (
                              <p className="text-xs text-zinc-500 text-center py-4">لم يتم تسجيل أي نقاط انتقال مخصصة حتى الآن.</p>
                            ) : (
                              Object.entries(customData.warp_points).map(([key, value]: [string, any]) => (
                                <div key={key} className="flex items-center justify-between bg-zinc-900/40 border border-zinc-800/40 p-3 rounded-xl text-xs">
                                  <div className="space-y-1">
                                    <span className="font-bold text-indigo-400">📍 {key}</span>
                                    <div className="text-[10px] text-zinc-500 font-mono">
                                      [X: {value.x.toFixed(1)}, Y: {value.y.toFixed(1)}, Z: {value.z.toFixed(1)}] | {value.facing} | الرتبة: {value.perm === 'a' ? 'الجميع' : value.perm === 'm' ? 'المشرفين' : 'المالك'}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const points = { ...customData.warp_points };
                                      delete points[key];
                                      setCustomData({ ...customData, warp_points: points });
                                      showToast(`تم إزالة النقطة [${key}]!`);
                                    }}
                                    className="text-zinc-500 hover:text-rose-400 p-1 transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-zinc-800/80 flex justify-end">
                          <button
                            type="button"
                            onClick={() => saveBotConfigData(customData)}
                            disabled={isLoading}
                            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                          >
                            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "حفظ نقاط الانتقال 💾"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB: FETCH SHORTCUTS */}
                    {activeConfigTab === "fetch_shortcuts" && (
                      <div className="space-y-6 animate-fade-in text-right" dir="rtl">
                        <div className="bg-[#12121c] border border-amber-500/20 p-5 rounded-2xl space-y-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 text-lg font-bold">
                              🧲
                            </div>
                            <div>
                              <h4 className="text-sm font-bold text-white">إدارة اختصارات أمر "اجلب / هات"</h4>
                              <p className="text-[11px] text-zinc-400">
                                يمكنك هنا ربط أي كلمة أو اسم مختصر بالحساب المطلوب. عند كتابة "اجلب [الاختصار]" أو "هات [الاختصار]" في الشات، سيقوم البوت بجلب هذا المستخدم فوراً بدون الحاجة لكتابة يوزره كاملاً أو عمل منشن.
                              </p>
                            </div>
                          </div>

                          {/* Form: Add / Edit Shortcut */}
                          <div className="bg-[#181826] border border-zinc-800 p-4 rounded-xl space-y-3">
                            <h5 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                              {fsEditingAlias ? "✏️ تعديل اختصار قائم" : "➕ إضافة اختصار جديد"}
                            </h5>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[11px] text-zinc-400 font-medium block mb-1">اسم الاختصار / الكلمة المختصرة:</label>
                                <input
                                  type="text"
                                  value={fsAliasInput}
                                  onChange={(e) => setFsAliasInput(e.target.value)}
                                  placeholder="مثال: حمودي أو ميدو"
                                  className="w-full px-3 py-2 bg-[#12121a] border border-zinc-800 focus:border-amber-500/60 rounded-xl text-xs text-white outline-none"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] text-zinc-400 font-medium block mb-1">اسم حساب المستخدم (اليوزر بدون @):</label>
                                <div className="relative">
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-amber-400 text-xs">@</span>
                                  <input
                                    type="text"
                                    value={fsUsernameInput}
                                    onChange={(e) => setFsUsernameInput(e.target.value.replace(/^@/, ''))}
                                    placeholder="مثال: M.h_a.me.d_O_O"
                                    className="w-full pl-3 pr-8 py-2 bg-[#12121a] border border-zinc-800 focus:border-amber-500/60 rounded-xl text-xs text-white outline-none font-mono"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              {fsEditingAlias && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFsEditingAlias(null);
                                    setFsAliasInput("");
                                    setFsUsernameInput("");
                                  }}
                                  className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-lg transition-all"
                                >
                                  إلغاء التعديل
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const alias = fsAliasInput.trim().toLowerCase();
                                  const username = fsUsernameInput.trim().replace(/^@/, '');
                                  if (!alias || !username) {
                                    showToast("يرجى ملء اسم الاختصار واسم المستخدم!", "error");
                                    return;
                                  }
                                  const currentShortcuts = { ...(customData?.fetch_shortcuts || {}) };
                                  if (fsEditingAlias && fsEditingAlias !== alias) {
                                    delete currentShortcuts[fsEditingAlias];
                                  }
                                  currentShortcuts[alias] = username;
                                  setCustomData({ ...customData, fetch_shortcuts: currentShortcuts });
                                  setFsAliasInput("");
                                  setFsUsernameInput("");
                                  setFsEditingAlias(null);
                                  showToast(fsEditingAlias ? "تم تعديل الاختصار بنجاح! انقر حفظ للتطبيق." : "تمت إضافة الاختصار بنجاح! انقر حفظ للتطبيق.");
                                }}
                                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                              >
                                {fsEditingAlias ? "تحديث الاختصار ✏️" : "حفظ إضافة الاختصار ➕"}
                              </button>
                            </div>
                          </div>

                          {/* List of saved shortcuts */}
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <h5 className="text-xs font-bold text-zinc-300">📋 قائمة الاختصارات المحفوظة للبوت:</h5>
                              <span className="text-[10px] text-amber-400/80 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full font-mono font-bold">
                                {Object.keys(customData?.fetch_shortcuts || {}).length} اختصار
                              </span>
                            </div>

                            {(!customData?.fetch_shortcuts || Object.keys(customData.fetch_shortcuts).length === 0) ? (
                              <div className="p-6 text-center bg-[#151522] rounded-xl border border-zinc-800/50 space-y-2">
                                <p className="text-xs text-zinc-400 font-medium">لا توجد أية اختصارات محفوظة لأمر "اجلب/هات" حتى الآن.</p>
                                <p className="text-[10px] text-zinc-500">يمكنك إضافة اختصارات من هذا الجدول أو مباشرة عبر الشات بأمر: <code className="text-amber-400 font-mono">اختصار اجلب (الاسم):@مستخدم</code></p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[35vh] overflow-y-auto pr-1">
                                {Object.entries(customData.fetch_shortcuts).map(([alias, targetUser]: [string, any]) => (
                                  <div key={alias} className="bg-[#181826] border border-zinc-800/80 hover:border-amber-500/40 p-3.5 rounded-xl flex items-center justify-between transition-all">
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-md">
                                          [{alias}]
                                        </span>
                                        <span className="text-zinc-500 text-xs">➔</span>
                                        <span className="text-xs font-bold text-white font-mono">
                                          @{targetUser}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-zinc-500">
                                        عند قول: <span className="text-zinc-400">اجلب {alias}</span> أو <span className="text-zinc-400">هات {alias}</span>
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFsEditingAlias(alias);
                                          setFsAliasInput(alias);
                                          setFsUsernameInput(targetUser);
                                        }}
                                        className="p-1.5 text-zinc-400 hover:text-amber-300 hover:bg-amber-500/10 rounded-lg transition-all"
                                        title="تعديل الاختصار"
                                      >
                                        ✏️
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updatedShortcuts = { ...customData.fetch_shortcuts };
                                          delete updatedShortcuts[alias];
                                          setCustomData({ ...customData, fetch_shortcuts: updatedShortcuts });
                                          if (fsEditingAlias === alias) {
                                            setFsEditingAlias(null);
                                            setFsAliasInput("");
                                            setFsUsernameInput("");
                                          }
                                          showToast(`تم حذف اختصار [${alias}]! انقر حفظ للتطبيق.`);
                                        }}
                                        className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-all"
                                        title="حذف الاختصار"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-zinc-800/80 flex justify-end">
                          <button
                            type="button"
                            onClick={() => saveBotConfigData(customData)}
                            disabled={isLoading}
                            className="px-6 py-2.5 bg-amber-600 hover:bg-amber-500 disabled:bg-amber-800 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-lg"
                          >
                            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "حفظ جميع اختصارات اجلب/هات 💾"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB: ELEVATOR */}
                    {activeConfigTab === "elevator" && (
                      <div className="space-y-6 animate-fade-in">
                        {/* Bot Home Position Card */}
                        <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold text-white flex items-center gap-2">
                              <span>🏡 الموقع الرئيسي والافتراضي للبوت (Bot Home Position)</span>
                            </h4>
                            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full font-bold">قابل للتعديل</span>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            يحدد هذا القسم الإحداثيات والاتجاه الرئيسي والافتراضي للبوت (الموقع الجغرافي). يمكنك إدخال إحداثيات موقعك في اللعبة مباشرة ليقف البوت فيه كمنزل دائم أو نقطة بداية له عند التشغيل.
                          </p>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#181824]/50 p-4 rounded-xl border border-zinc-800/60">
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الإحداثي X (رقم):</label>
                              <input
                                type="text"
                                value={botHomeX}
                                onChange={(e) => setBotHomeX(e.target.value)}
                                placeholder="0"
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الإحداثي Y (رقم):</label>
                              <input
                                type="text"
                                value={botHomeY}
                                onChange={(e) => setBotHomeY(e.target.value)}
                                placeholder="0"
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الإحداثي Z (رقم):</label>
                              <input
                                type="text"
                                value={botHomeZ}
                                onChange={(e) => setBotHomeZ(e.target.value)}
                                placeholder="0"
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-1">الاتجاه (Facing):</label>
                              <select
                                value={botHomeFacing}
                                onChange={(e) => setBotHomeFacing(e.target.value)}
                                className="w-full px-3 py-2 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-lg text-xs text-white"
                              >
                                <option value="FrontRight">يمين للأمام (FrontRight)</option>
                                <option value="FrontLeft">يسار للأمام (FrontLeft)</option>
                                <option value="BackRight">يمين للخلف (BackRight)</option>
                                <option value="BackLeft">يسار للخلف (BackLeft)</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const coordObj = {
                                  x: parseFloat(botHomeX) || 0,
                                  y: parseFloat(botHomeY) || 0,
                                  z: parseFloat(botHomeZ) || 0,
                                  facing: botHomeFacing
                                };
                                const updated = {
                                  ...customData,
                                  botHome: coordObj,
                                  last_position: coordObj,
                                  saved_position: coordObj,
                                  fixed_position: coordObj
                                };
                                saveBotConfigData(updated);
                              }}
                              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                            >
                              💾 حفظ وتحديث موقع البوت الرئيسي
                            </button>
                            {(customData.botHome || customData.last_position) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!selectedBot) return;
                                  try {
                                    const res = await fetch(`/api/bots/${selectedBot.id}/control`, {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ action: "return_home" })
                                    });
                                    const data = await res.json();
                                    if (data.success) {
                                      showToast("تم إرسال أمر إعادة البوت إلى مقره وموقعه المحفوظ بنجاح! 🏡✨");
                                    } else {
                                      showToast(data.error || "تعذر إرسال الأمر للبوت", "error");
                                    }
                                  } catch (e: any) {
                                    showToast("خطأ في الاتصال بالبوت: " + e.message, "error");
                                  }
                                }}
                                className="px-4 py-2.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 border border-emerald-500/30"
                              >
                                🏡 إعادة البوت لمقره الآن
                              </button>
                            )}
                            {(customData.botHome || customData.last_position) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = {
                                    ...customData,
                                    botHome: null,
                                    last_position: null,
                                    saved_position: null,
                                    fixed_position: null
                                  };
                                  saveBotConfigData(updated);
                                  setBotHomeX("0");
                                  setBotHomeY("0");
                                  setBotHomeZ("0");
                                  setBotHomeFacing("FrontRight");
                                  showToast("تم إلغاء تعيين الموقع الافتراضي الثابت للبوت.");
                                }}
                                className="px-4 py-2.5 bg-rose-600/10 hover:bg-rose-600 text-rose-400 hover:text-white rounded-xl text-xs transition-all"
                              >
                                إلغاء الموقع الثابت 🔓
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold text-white flex items-center gap-2">
                              <span>🛗 مصعد الغرفة والتحكم بالطوابق</span>
                            </h4>
                            <span className="text-[10px] bg-indigo-500/10 text-indigo-400 px-2.5 py-1 rounded-full font-bold">نشط</span>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            يستعرض هذا القسم النقاط المحفوظة لغرفة الصعود والانتقال التلقائي، بالإضافة إلى طابق الـ VIP المخصص والمحمي إذا تم إنشاؤه مسبقاً من قبل الإدارة.
                          </p>

                          {/* VIP Zone Status Card */}
                          <div className="p-4 rounded-xl border border-dashed border-zinc-800 bg-[#151522] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                                👑 طابق الـ VIP (منطقة VIP المحمية):
                              </span>
                              {customData.vip_zone ? (
                                <span className="px-2 py-0.5 text-[9px] bg-emerald-500/10 text-emerald-400 font-bold rounded-md">مُفعّل ومحمي 🔒</span>
                              ) : (
                                <span className="px-2 py-0.5 text-[9px] bg-zinc-800 text-zinc-500 font-bold rounded-md">غير معين 🔓</span>
                              )}
                            </div>
                            {customData.vip_zone ? (
                              <div className="flex items-center justify-between bg-[#1b1b2a] p-3 rounded-lg border border-zinc-800">
                                <div className="space-y-1">
                                  <p className="text-[11px] text-zinc-200 font-medium">موقع طابق الـ VIP المحمي</p>
                                  <p className="text-[10px] text-zinc-400 font-mono">
                                    X: {customData.vip_zone.x?.toFixed(1) || 0} | Y: {customData.vip_zone.y?.toFixed(1) || 0} | Z: {customData.vip_zone.z?.toFixed(1) || 0}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText("vip");
                                    showToast("تم نسخ أمر الذهاب لمنطقة VIP: vip");
                                  }}
                                  className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white font-bold rounded-lg text-[10px] transition-all cursor-pointer"
                                >
                                  نسخ أمر الذهاب 📋
                                </button>
                              </div>
                            ) : (
                              <p className="text-[10px] text-zinc-500">
                                لا توجد منطقة VIP معينة حالياً. يمكن للأدمن تعيينها في اللعبة عبر كتابة الأمر: <code className="bg-zinc-800 px-1 py-0.5 rounded text-zinc-300 font-mono text-[10px]">تعيين ذهاب vip</code>
                              </p>
                            )}
                          </div>

                          {/* Saved Points List */}
                          <div className="space-y-3">
                            <h5 className="text-xs font-bold text-zinc-300">📍 قائمة النقاط المحفوظة (طوابق المصعد):</h5>
                            {(!customData.warp_points || Object.keys(customData.warp_points).length === 0) ? (
                              <div className="p-6 text-center bg-[#151522] rounded-xl border border-zinc-800/50">
                                <p className="text-[11px] text-zinc-500">لم يتم حفظ أي نقاط انتقال أو طوابق بعد.</p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {Object.entries(customData.warp_points).map(([key, value]: [string, any]) => (
                                  <div key={key} className="bg-[#151522] border border-zinc-800/60 p-3 rounded-xl flex items-center justify-between hover:border-zinc-700/60 transition-all">
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-bold text-zinc-200 capitalize">{key}</span>
                                        <span className="text-[9px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded-md font-mono">
                                          {value.perm === 'o' ? 'مالك' : value.perm === 'm' ? 'مشرفين' : 'الجميع'}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-zinc-500 font-mono">
                                        X: {value.x?.toFixed(1)} | Y: {value.y?.toFixed(1)} | Z: {value.z?.toFixed(1)}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(key);
                                        showToast(`تم نسخ أمر الانتقال: ${key}`);
                                      }}
                                      className="px-2.5 py-1.5 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 font-bold rounded-lg text-[10px] transition-all cursor-pointer"
                                    >
                                      نسخ الكود 📋
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 6: ROLES & ADMINS */}
                    {activeConfigTab === "roles" && (
                      <div className="space-y-6 animate-fade-in">
                        <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-2xl space-y-4">
                          <h4 className="text-sm font-bold text-white">إدارة الرتب وصلاحيات الإشراف (Moderators)</h4>
                          <p className="text-[11px] text-zinc-400">يمكنك هنا منح يوزرات معينة رتب إشرافية في البوت للتحكم به وسجن أو طرد اللاعبين داخل الغرفة مباشرة.</p>

                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-bold text-indigo-400 text-xs">@</span>
                              <input
                                type="text"
                                value={newAdminUsername}
                                onChange={(e) => setNewAdminUsername(e.target.value.replace("@", ""))}
                                placeholder="مثال: custom_mod_username"
                                className="w-full pl-3 pr-8 py-2.5 bg-[#181824] border border-zinc-800 focus:border-indigo-500 rounded-xl outline-none text-xs text-white"
                              />
                            </div>
                            <select
                              value={newAdminRole}
                              onChange={(e) => setNewAdminRole(e.target.value)}
                              className="bg-[#181824] text-xs text-white px-3 py-2.5 rounded-xl border border-zinc-800 outline-none"
                            >
                              <option value="mod">مشرف (Mod - رتبة 2)</option>
                              <option value="owner">مالك (Owner - رتبة 3)</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                if (newAdminUsername.trim()) {
                                  const nameLower = newAdminUsername.trim().toLowerCase();
                                  const updated = {
                                    ...customData,
                                    roles: {
                                      ...(customData.roles || {}),
                                      [nameLower]: newAdminRole
                                    }
                                  };
                                  setCustomData(updated);
                                  setNewAdminUsername("");
                                  showToast(`تم تعيين @${nameLower} بصفة [${newAdminRole}]! انقر حفظ للتطبيق.`);
                                }
                              }}
                              className="px-4 bg-indigo-600 hover:bg-indigo-50 text-white font-bold rounded-xl text-xs"
                            >
                              إعطاء الصلاحية
                            </button>
                          </div>

                          <div className="space-y-2 max-h-[30vh] overflow-y-auto pr-1">
                            {(!customData.roles || Object.keys(customData.roles).length === 0) ? (
                              <p className="text-xs text-zinc-500 text-center py-4">لا توجد أي رتب أو صلاحيات مسجلة للبوت حتى الآن.</p>
                            ) : (
                              Object.entries(customData.roles).map(([username, role]) => (
                                <div key={username} className="flex items-center justify-between bg-zinc-900/40 border border-zinc-800/40 p-3 rounded-xl text-xs">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-white">@{username}</span>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${role === 'owner' ? 'bg-amber-500/15 text-amber-400' : 'bg-blue-500/15 text-blue-400'}`}>
                                      {role === 'owner' ? '👑 مالك البوت' : '🛡️ مشرف البوت'}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const roles = { ...customData.roles };
                                      delete roles[username];
                                      setCustomData({ ...customData, roles });
                                      showToast(`تم سحب صلاحيات @${username}!`);
                                    }}
                                    className="text-zinc-500 hover:text-rose-400 p-1 transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-zinc-800/80 flex justify-end">
                          <button
                            type="button"
                            onClick={() => saveBotConfigData(customData)}
                            disabled={isLoading}
                            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                          >
                            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "حفظ الرتب والصلاحيات 💾"}
                          </button>
                        </div>
                      </div>
                    )}

                    {activeConfigTab === "health" && (
                      <div className="space-y-6 animate-fade-in text-right" dir="rtl">
                        {/* Summary Card with Score */}
                        <div className="bg-[#12121c] border border-zinc-800/80 p-6 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-6">
                          <div className="space-y-2 text-center md:text-right">
                            <h4 className="text-base font-bold text-white flex items-center gap-2 justify-center md:justify-start">
                              🩺 تقرير فحص الأوامر والاتصال الشامل
                            </h4>
                            <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
                              تقوم هذه الأداة بفحص معايير تشغيل البوت بالكامل، حالة الاتصال بالخادم، قناة الـ IPC المباشرة، فحص تداخل كلمات تشغيل الأوامر، والتحقق من الميزات المفعلة لإعطائك دليلاً تشخيصياً فورياً.
                            </p>
                          </div>

                          <div className="flex flex-col items-center gap-2 bg-zinc-900/40 border border-zinc-850 p-4 rounded-2xl min-w-[180px]">
                            <span className="text-[11px] font-bold text-zinc-400">مؤشر جودة الاتصال</span>
                            <div className="relative flex items-center justify-center">
                              <span className={`text-4xl font-extrabold font-mono ${
                                healthScore >= 90 ? 'text-emerald-400' : healthScore >= 70 ? 'text-amber-400' : 'text-rose-400'
                              }`}>
                                {healthScore}%
                              </span>
                            </div>
                            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                              healthScore >= 90 ? 'bg-emerald-500/10 text-emerald-400' : healthScore >= 70 ? 'bg-amber-500/10 text-amber-400' : 'bg-rose-500/10 text-rose-400'
                            }`}>
                              {healthScore >= 90 ? 'ممتاز ومستقر' : healthScore >= 70 ? 'مستقر مع تحذيرات' : 'حرج - يتطلب إصلاح'}
                            </span>
                          </div>
                        </div>

                        {/* Diagnostics List */}
                        <div className="bg-[#12121c] border border-zinc-800/80 p-5 rounded-3xl space-y-4">
                          <div className="flex items-center justify-between border-b border-zinc-850 pb-4">
                            <h5 className="text-sm font-bold text-white">تفاصيل ومخرجات عملية الفحص التشخيصي ({healthLogs.length})</h5>
                            <button
                              type="button"
                              onClick={runCommandsHealthCheck}
                              disabled={isCheckingHealth}
                              className="px-4 py-2 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 hover:text-indigo-300 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingHealth ? 'animate-spin' : ''}`} />
                              {isCheckingHealth ? 'جاري الفحص المباشر...' : 'إعادة الفحص الآن'}
                            </button>
                          </div>

                          <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                            {isCheckingHealth ? (
                              <div className="flex flex-col items-center justify-center py-12 gap-3 text-zinc-500">
                                <Activity className="w-8 h-8 animate-pulse text-indigo-500" />
                                <span className="text-xs">جاري فحص اتصال الـ IPC وتراخيص الميزات...</span>
                              </div>
                            ) : healthLogs.length === 0 ? (
                              <p className="text-xs text-zinc-500 text-center py-6">انقر على زر إعادة الفحص لبدء اختبار الأوامر.</p>
                            ) : (
                              healthLogs.map((log, idx) => (
                                <div
                                  key={idx}
                                  className={`p-4 rounded-2xl border flex items-start gap-3.5 transition-all ${
                                    log.status === 'pass'
                                      ? 'bg-emerald-950/10 border-emerald-900/30 text-emerald-300'
                                      : log.status === 'fail'
                                      ? 'bg-rose-950/10 border-rose-900/30 text-rose-300'
                                      : log.status === 'warn'
                                      ? 'bg-amber-950/10 border-amber-900/30 text-amber-300'
                                      : 'bg-zinc-900/40 border-zinc-850 text-zinc-300'
                                  }`}
                                >
                                  <div className={`p-2 rounded-xl shrink-0 ${
                                    log.status === 'pass'
                                      ? 'bg-emerald-500/10 text-emerald-400'
                                      : log.status === 'fail'
                                      ? 'bg-rose-500/10 text-rose-400'
                                      : log.status === 'warn'
                                      ? 'bg-amber-500/10 text-amber-400'
                                      : 'bg-zinc-800 text-zinc-400'
                                  }`}>
                                    {log.status === 'pass' && <Check className="w-4 h-4" />}
                                    {log.status === 'fail' && <X className="w-4 h-4" />}
                                    {log.status === 'warn' && <AlertTriangle className="w-4 h-4" />}
                                    {log.status === 'info' && <Info className="w-4 h-4" />}
                                  </div>
                                  <div className="space-y-1">
                                    <h6 className="text-xs font-bold text-white">{log.name}</h6>
                                    <p className="text-[11px] leading-relaxed opacity-90">{log.desc}</p>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Troubleshooting Guide */}
                        <div className="bg-zinc-950/40 border border-zinc-850 p-5 rounded-3xl space-y-3">
                          <h5 className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                            <Info className="w-4 h-4 text-indigo-400" />
                            دليل استكشاف وإصلاح أخطاء الأوامر البرمجية الشائعة:
                          </h5>
                          <ul className="text-[11px] text-zinc-400 space-y-2 leading-relaxed list-disc pr-4">
                            <li>
                              <strong className="text-zinc-200">عدم استجابة أمر الرقصات أو النكات:</strong> تأكد من تفعيل الميزة المقترنة (مثلاً ميزة الرقصات أو مسابقة الأسئلة) من علامة تبويب "الميزات والمالك".
                            </li>
                            <li>
                              <strong className="text-zinc-200">مشاكل في سجن (jail) أو طرد اللاعبين:</strong> تتطلب هذه الأوامر أن يكون حساب البوت حاصلاً على رتبة <span className="text-indigo-400">مشرف (Moderator)</span> أو <span className="text-indigo-400">مصمم الغرفة (Room Designer)</span> داخل الغرفة نفسها باللعبة.
                            </li>
                            <li>
                              <strong className="text-zinc-200">تعليق أو تعذر تبديل الملابس:</strong> قد يحدث هذا نتيجة محاولة ارتداء ملابس أو رقصات لا يمتلكها البوت بشنطته أو غير مدعومة من اللعبة. استخدم ميزة "مغير ملابس البوت اللحظية" لاستكشاف شنطته المباشرة.
                            </li>
                          </ul>
                        </div>
                      </div>
                    )}

                  </div>
                )}
              </div>

            </div>

          </div>
        </div>
      )}

      {/* MODAL: Comprehensive Welcomes & Goodbyes Manager (General, Targeted, Settings) */}
      {showWelcomesModal && welcomesBot && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#121218] border border-zinc-800/90 rounded-2xl sm:rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[92vh]">
            
            {/* Modal Header */}
            <div className="p-3.5 sm:p-5 border-b border-zinc-800/80 bg-[#161622]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 font-bold text-base sm:text-xl flex-shrink-0 shadow-inner">
                    👋
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-lg font-bold text-white leading-tight">
                        إدارة ترحيبات وتوديعات البوت
                      </h3>
                      <span className="text-[10px] sm:text-xs bg-emerald-500/20 text-emerald-300 font-mono px-2 py-0.5 rounded-full border border-emerald-500/30 truncate max-w-[120px] sm:max-w-[200px]">
                        {welcomesBot.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5 hidden sm:block">
                      التحكم المستقل بكافة رسائل الترحيب العامة، رسائل التوديع، الترحيب المخصص، إعدادات المنشن وألوان الشات.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={handleResetBotWelcomesToCleanDefault}
                    className="px-2.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-xl text-[10px] sm:text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                    title="إعادة ضبط وتنظيف رسائل هذا البوت فقط"
                  >
                    <RefreshCw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    <span className="hidden sm:inline">تنظيف وضبط افتراضي 🧹</span>
                    <span className="sm:hidden">تنظيف 🧹</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowWelcomesModal(false);
                      setWelcomesBot(null);
                    }}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-all border border-zinc-800 cursor-pointer"
                  >
                    <X className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Sub-Navigation Tabs */}
            <div className="px-3 sm:px-6 pt-2 sm:pt-3 pb-0 bg-[#161622] border-b border-zinc-800/80 flex items-center gap-1 sm:gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setWelcomesModalTab('welcomes')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 flex-shrink-0 whitespace-nowrap cursor-pointer ${
                  welcomesModalTab === 'welcomes'
                    ? "bg-[#181824] text-emerald-400 border-emerald-500 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-zinc-800/40"
                }`}
              >
                <span>👋 الترحيب العام</span>
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
                  {generalWelcomesList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setWelcomesModalTab('goodbyes')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 flex-shrink-0 whitespace-nowrap cursor-pointer ${
                  welcomesModalTab === 'goodbyes'
                    ? "bg-[#181824] text-pink-400 border-pink-500 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-zinc-800/40"
                }`}
              >
                <span>🏃‍♂️ التوديع العام</span>
                <span className="px-1.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 text-[10px] font-mono">
                  {generalGoodbyesList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setWelcomesModalTab('targeted')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 flex-shrink-0 whitespace-nowrap cursor-pointer ${
                  welcomesModalTab === 'targeted'
                    ? "bg-[#181824] text-indigo-400 border-indigo-500 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-zinc-800/40"
                }`}
              >
                <span>🎯 ترحيب مخصص</span>
                <span className="px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-mono">
                  {targetedWelcomesList.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setWelcomesModalTab('periodic')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 flex-shrink-0 whitespace-nowrap cursor-pointer ${
                  welcomesModalTab === 'periodic'
                    ? "bg-[#181824] text-cyan-400 border-cyan-500 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-zinc-800/40"
                }`}
              >
                <span>📣 الرسائل والإعلانات الدورية</span>
                <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-mono">
                  {generalPeriodicList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setWelcomesModalTab('settings')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 flex-shrink-0 whitespace-nowrap cursor-pointer ${
                  welcomesModalTab === 'settings'
                    ? "bg-[#181824] text-amber-400 border-amber-500 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-zinc-800/40"
                }`}
              >
                <span>⚙️ الإعدادات والألوان</span>
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto flex-1 text-xs">
              
              {/* TAB 1: General Welcomes */}
              {welcomesModalTab === 'welcomes' && (
                <div className="space-y-4 sm:space-y-5 animate-fade-in">
                  
                  {/* Status banner */}
                  <div className="p-3 sm:p-4 bg-[#181824] border border-emerald-500/20 rounded-2xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm sm:text-base flex-shrink-0">
                        👋
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white block">ترحيب البوت باللاعبين</span>
                        <span className="text-[10px] sm:text-[11px] text-zinc-400 block line-clamp-1 sm:line-clamp-none">
                          عند دخول أي لاعب الغرفة، يختار البوت رسالة عشوائية للترحيب به.
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-[11px] sm:text-xs font-bold ${customData?.welcome_enabled !== false ? 'text-emerald-400' : 'text-zinc-500'}`}>
                        {customData?.welcome_enabled !== false ? "مفعل" : "معطل"}
                      </span>
                      <input
                        type="checkbox"
                        checked={customData?.welcome_enabled !== false}
                        onChange={(e) => setCustomData({ ...customData, welcome_enabled: e.target.checked })}
                        className="w-4 h-4 sm:w-5 sm:h-5 rounded accent-emerald-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Add New Welcome */}
                  <div className="bg-[#181824] border border-zinc-800/90 rounded-2xl p-3.5 sm:p-5 space-y-3 shadow-inner">
                    <h4 className="text-xs font-bold text-white flex items-center gap-2">
                      <Plus className="w-4 h-4 text-emerald-400" />
                      {editingGeneralWelcomeIndex !== null ? "تعديل رسالة الترحيب المحددة" : "إضافة رسالة ترحيب عامة جديدة"}
                    </h4>
                    
                    <div className="space-y-2">
                      <label className="block text-zinc-400 text-[10px] sm:text-[11px]">
                        نص الترحيب <span className="text-emerald-400">(استخدم @username ليتم استبداله باسم اللاعب):</span>
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          placeholder="مثال: نورت الروم يا @username هلا وغلا! 🌟"
                          value={editingGeneralWelcomeIndex !== null ? editingGeneralWelcomeText : newGeneralWelcomeText}
                          onChange={(e) => {
                            if (editingGeneralWelcomeIndex !== null) {
                              setEditingGeneralWelcomeText(e.target.value);
                            } else {
                              setNewGeneralWelcomeText(e.target.value);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editingGeneralWelcomeIndex !== null) {
                                if (!editingGeneralWelcomeText.trim()) return;
                                const updated = [...generalWelcomesList];
                                updated[editingGeneralWelcomeIndex] = editingGeneralWelcomeText.trim();
                                setGeneralWelcomesList(updated);
                                setEditingGeneralWelcomeIndex(null);
                                setEditingGeneralWelcomeText('');
                                showToast("تم تعديل رسالة الترحيب بنجاح", "success");
                              } else {
                                if (!newGeneralWelcomeText.trim()) return;
                                setGeneralWelcomesList([...generalWelcomesList, newGeneralWelcomeText.trim()]);
                                setNewGeneralWelcomeText('');
                                showToast("تمت إضافة رسالة الترحيب", "success");
                              }
                            }
                          }}
                          className="flex-1 bg-[#121218] border border-zinc-800 text-white rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-emerald-500 font-medium text-xs sm:text-sm"
                        />
                        {editingGeneralWelcomeIndex !== null ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!editingGeneralWelcomeText.trim()) return;
                                const updated = [...generalWelcomesList];
                                updated[editingGeneralWelcomeIndex] = editingGeneralWelcomeText.trim();
                                setGeneralWelcomesList(updated);
                                setEditingGeneralWelcomeIndex(null);
                                setEditingGeneralWelcomeText('');
                                showToast("تم حفظ التعديل", "success");
                              }}
                              className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Save className="w-3.5 h-3.5" /> حفظ
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGeneralWelcomeIndex(null);
                                setEditingGeneralWelcomeText('');
                              }}
                              className="px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition-all cursor-pointer text-center"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!newGeneralWelcomeText.trim()) {
                                showToast("يرجى كتابة نص الترحيب أولاً", "error");
                                return;
                              }
                              setGeneralWelcomesList([...generalWelcomesList, newGeneralWelcomeText.trim()]);
                              setNewGeneralWelcomeText('');
                              showToast("تمت إضافة رسالة الترحيب للقائمة", "success");
                            }}
                            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-4 h-4" /> إضافة الرسالة
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* List of General Welcomes */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] sm:text-xs font-bold text-zinc-300">
                        رسائل الترحيب المخزنة ({generalWelcomesList.length}):
                      </h4>
                      {generalWelcomesList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setGeneralWelcomesList([]);
                            showToast("تم مسح كافة رسائل الترحيب العامة بنجاح");
                          }}
                          className="text-[10px] sm:text-[11px] text-rose-400 hover:underline cursor-pointer"
                        >
                          مسح الكل 🗑️
                        </button>
                      )}
                    </div>

                    {generalWelcomesList.length === 0 ? (
                      <div className="p-6 sm:p-8 text-center bg-[#15151f] border border-zinc-800/80 rounded-2xl text-zinc-500 space-y-1">
                        <p className="font-semibold text-zinc-400 text-xs">لا توجد رسائل ترحيب عامة لهذا البوت حالياً</p>
                        <p className="text-[10px] sm:text-[11px]">أضف رسالة ترحيب أعلاه ليرحب البوت بالزوار عند دخولهم!</p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 sm:max-h-72 overflow-y-auto pr-1">
                        {generalWelcomesList.map((msg, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 sm:p-3 bg-[#161622] border border-zinc-800/90 rounded-xl flex items-center justify-between gap-2 group hover:border-emerald-500/40 transition-all"
                          >
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] sm:text-[11px] font-mono font-bold flex items-center justify-center flex-shrink-0">
                                {idx + 1}
                              </span>
                              <p className="text-zinc-200 text-xs font-medium truncate flex-1 text-right">
                                {msg}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGeneralWelcomeIndex(idx);
                                  setEditingGeneralWelcomeText(msg);
                                }}
                                className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500 hover:text-white transition-all border border-indigo-500/20 cursor-pointer"
                                title="تعديل الرسالة"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setGeneralWelcomesList(generalWelcomesList.filter((_, i) => i !== idx));
                                }}
                                className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white transition-all border border-rose-500/20 cursor-pointer"
                                title="حذف الرسالة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* TAB 2: General Goodbyes */}
              {welcomesModalTab === 'goodbyes' && (
                <div className="space-y-4 sm:space-y-5 animate-fade-in">
                  
                  {/* Status banner */}
                  <div className="p-3 sm:p-4 bg-[#181824] border border-pink-500/20 rounded-2xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-pink-500/20 text-pink-400 flex items-center justify-center font-bold text-sm sm:text-base flex-shrink-0">
                        🏃‍♂️
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white block">توديع البوت عند خروج اللاعبين</span>
                        <span className="text-[10px] sm:text-[11px] text-zinc-400 block line-clamp-1 sm:line-clamp-none">
                          عند خروج أي لاعب، يرسل البوت رسالة توديع في الشات.
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-[11px] sm:text-xs font-bold ${customData?.goodbyes_enabled !== false ? 'text-pink-400' : 'text-zinc-500'}`}>
                        {customData?.goodbyes_enabled !== false ? "مفعل" : "معطل"}
                      </span>
                      <input
                        type="checkbox"
                        checked={customData?.goodbyes_enabled !== false}
                        onChange={(e) => setCustomData({ ...customData, goodbyes_enabled: e.target.checked })}
                        className="w-4 h-4 sm:w-5 sm:h-5 rounded accent-pink-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Add New Goodbye */}
                  <div className="bg-[#181824] border border-zinc-800/90 rounded-2xl p-3.5 sm:p-5 space-y-3 shadow-inner">
                    <h4 className="text-xs font-bold text-white flex items-center gap-2">
                      <Plus className="w-4 h-4 text-pink-400" />
                      {editingGeneralGoodbyeIndex !== null ? "تعديل رسالة التوديع المحددة" : "إضافة رسالة توديع عامة جديدة"}
                    </h4>
                    
                    <div className="space-y-2">
                      <label className="block text-zinc-400 text-[10px] sm:text-[11px]">
                        نص التوديع <span className="text-pink-400">(استخدم @username ليتم استبداله باسم اللاعب):</span>
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          placeholder="مثال: مع السلامة يا @username نراك قريباً! 👋❤️"
                          value={editingGeneralGoodbyeIndex !== null ? editingGeneralGoodbyeText : newGeneralGoodbyeText}
                          onChange={(e) => {
                            if (editingGeneralGoodbyeIndex !== null) {
                              setEditingGeneralGoodbyeText(e.target.value);
                            } else {
                              setNewGeneralGoodbyeText(e.target.value);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editingGeneralGoodbyeIndex !== null) {
                                if (!editingGeneralGoodbyeText.trim()) return;
                                const updated = [...generalGoodbyesList];
                                updated[editingGeneralGoodbyeIndex] = editingGeneralGoodbyeText.trim();
                                setGeneralGoodbyesList(updated);
                                setEditingGeneralGoodbyeIndex(null);
                                setEditingGeneralGoodbyeText('');
                                showToast("تم تعديل رسالة التوديع بنجاح", "success");
                              } else {
                                if (!newGeneralGoodbyeText.trim()) return;
                                setGeneralGoodbyesList([...generalGoodbyesList, newGeneralGoodbyeText.trim()]);
                                setNewGeneralGoodbyeText('');
                                showToast("تمت إضافة رسالة التوديع", "success");
                              }
                            }
                          }}
                          className="flex-1 bg-[#121218] border border-zinc-800 text-white rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-pink-500 font-medium text-xs sm:text-sm"
                        />
                        {editingGeneralGoodbyeIndex !== null ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!editingGeneralGoodbyeText.trim()) return;
                                const updated = [...generalGoodbyesList];
                                updated[editingGeneralGoodbyeIndex] = editingGeneralGoodbyeText.trim();
                                setGeneralGoodbyesList(updated);
                                setEditingGeneralGoodbyeIndex(null);
                                setEditingGeneralGoodbyeText('');
                                showToast("تم حفظ التعديل", "success");
                              }}
                              className="flex-1 sm:flex-none px-4 py-2.5 bg-pink-600 hover:bg-pink-500 text-white font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Save className="w-3.5 h-3.5" /> حفظ
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGeneralGoodbyeIndex(null);
                                setEditingGeneralGoodbyeText('');
                              }}
                              className="px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition-all cursor-pointer text-center"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!newGeneralGoodbyeText.trim()) {
                                showToast("يرجى كتابة نص التوديع أولاً", "error");
                                return;
                              }
                              setGeneralGoodbyesList([...generalGoodbyesList, newGeneralGoodbyeText.trim()]);
                              setNewGeneralGoodbyeText('');
                              showToast("تمت إضافة رسالة التوديع للقائمة", "success");
                            }}
                            className="px-5 py-2.5 bg-pink-600 hover:bg-pink-500 text-white font-bold rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-4 h-4" /> إضافة الرسالة
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* List of General Goodbyes */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] sm:text-xs font-bold text-zinc-300">
                        رسائل التوديع المخزنة ({generalGoodbyesList.length}):
                      </h4>
                      {generalGoodbyesList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setGeneralGoodbyesList([]);
                            showToast("تم مسح كافة رسائل التوديع العامة بنجاح");
                          }}
                          className="text-[10px] sm:text-[11px] text-rose-400 hover:underline cursor-pointer"
                        >
                          مسح الكل 🗑️
                        </button>
                      )}
                    </div>

                    {generalGoodbyesList.length === 0 ? (
                      <div className="p-6 sm:p-8 text-center bg-[#15151f] border border-zinc-800/80 rounded-2xl text-zinc-500 space-y-1">
                        <p className="font-semibold text-zinc-400 text-xs">لا توجد رسائل توديع عامة لهذا البوت حالياً</p>
                        <p className="text-[10px] sm:text-[11px]">أضف رسالة توديع أعلاه ليودع البوت اللاعبين عند خروجهم!</p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 sm:max-h-72 overflow-y-auto pr-1">
                        {generalGoodbyesList.map((msg, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 sm:p-3 bg-[#161622] border border-zinc-800/90 rounded-xl flex items-center justify-between gap-2 group hover:border-pink-500/40 transition-all"
                          >
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-pink-500/10 text-pink-400 border border-pink-500/20 text-[10px] sm:text-[11px] font-mono font-bold flex items-center justify-center flex-shrink-0">
                                {idx + 1}
                              </span>
                              <p className="text-zinc-200 text-xs font-medium truncate flex-1 text-right">
                                {msg}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGeneralGoodbyeIndex(idx);
                                  setEditingGeneralGoodbyeText(msg);
                                }}
                                className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500 hover:text-white transition-all border border-indigo-500/20 cursor-pointer"
                                title="تعديل الرسالة"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setGeneralGoodbyesList(generalGoodbyesList.filter((_, i) => i !== idx));
                                }}
                                className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white transition-all border border-rose-500/20 cursor-pointer"
                                title="حذف الرسالة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* TAB 3: Targeted Welcomes / Goodbyes */}
              {welcomesModalTab === 'targeted' && (
                <div className="space-y-4 sm:space-y-5 animate-fade-in">
                  
                  {/* Add Targeted Form */}
                  <div className="bg-[#181824] border border-zinc-800/90 rounded-2xl p-3.5 sm:p-5 space-y-3.5 shadow-inner">
                    <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                      <Plus className="w-4 h-4 text-indigo-400" />
                      إضافة رسالة ترحيب أو توديع مخصصة
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Type */}
                      <div>
                        <label className="block text-zinc-400 mb-1 font-semibold text-[11px]">نوع الرسالة:</label>
                        <select
                          value={newTwType}
                          onChange={(e) => setNewTwType(e.target.value as 'welcome' | 'goodbye')}
                          className="w-full bg-[#121218] border border-zinc-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-medium"
                        >
                          <option value="welcome">👋 ترحيب (دخول الغرفة)</option>
                          <option value="goodbye">🏃‍♂️ توديع (مغادرة الغرفة)</option>
                        </select>
                      </div>

                      {/* Target */}
                      <div>
                        <label className="block text-zinc-400 mb-1 font-semibold text-[11px]">الفئة المستهدفة:</label>
                        <select
                          value={newTwTarget}
                          onChange={(e) => setNewTwTarget(e.target.value as 'everyone' | 'admin' | 'owner' | 'user')}
                          className="w-full bg-[#121218] border border-zinc-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-medium"
                        >
                          <option value="everyone">🌐 للجميع (عام للناس)</option>
                          <option value="admin">🛡️ للأدمن والمشرفين</option>
                          <option value="owner">👑 لمالك الغرفة فقط</option>
                          <option value="user">👤 لشخص معين برامزه/اسمه</option>
                        </select>
                      </div>
                    </div>

                    {/* Username Input if Target is 'user' */}
                    {newTwTarget === 'user' && (
                      <div>
                        <label className="block text-zinc-400 mb-1 font-semibold text-[11px]">
                          اسم المستخدم المستهدف: <span className="text-emerald-400 text-[10px]">(بدون @ أو معها)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="مثال: mo_20"
                          value={newTwUsername}
                          onChange={(e) => setNewTwUsername(e.target.value)}
                          className="w-full bg-[#121218] border border-zinc-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>
                    )}

                    {/* Text Input */}
                    <div>
                      <label className="block text-zinc-400 mb-1 font-semibold text-[11px]">
                        نص الرسالة: <span className="text-zinc-500 text-[10px]">(استخدم @username للاسم)</span>
                      </label>
                      <input
                        type="text"
                        placeholder="مثال: أهلاً بك يا @username في غرفتنا المميزة! ✨"
                        value={newTwText}
                        onChange={(e) => setNewTwText(e.target.value)}
                        className="w-full bg-[#121218] border border-zinc-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    {/* Add Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (!newTwText.trim()) {
                          showToast("يرجى كتابة نص الرسالة", "error");
                          return;
                        }
                        if (newTwTarget === 'user' && !newTwUsername.trim()) {
                          showToast("يرجى إدخال اسم المستخدم المستهدف", "error");
                          return;
                        }

                        const newItem = {
                          id: Date.now().toString(),
                          type: newTwType,
                          target: newTwTarget,
                          username: newTwTarget === 'user' ? newTwUsername.trim().replace('@', '') : undefined,
                          text: newTwText.trim()
                        };

                        setTargetedWelcomesList([...targetedWelcomesList, newItem]);
                        setNewTwText('');
                        setNewTwUsername('');
                        showToast("تمت إضافة الرسالة المخصصة للقائمة", "success");
                      }}
                      className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer text-xs"
                    >
                      <Plus className="w-4 h-4" />
                      إضافة الرسالة المخصصة
                    </button>
                  </div>

                  {/* Existing Messages List */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] sm:text-xs font-bold text-zinc-300">
                        الرسائل المخصصة الحالية ({targetedWelcomesList.length}):
                      </h4>
                      {targetedWelcomesList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetedWelcomesList([]);
                            showToast("تم مسح كافة الرسائل المخصصة بنجاح");
                          }}
                          className="text-[10px] sm:text-[11px] text-rose-400 hover:underline cursor-pointer"
                        >
                          مسح الكل 🗑️
                        </button>
                      )}
                    </div>

                    {targetedWelcomesList.length === 0 ? (
                      <div className="p-6 sm:p-8 text-center bg-[#15151f] border border-zinc-800/80 rounded-2xl text-zinc-500 space-y-1">
                        <p className="font-semibold text-zinc-400 text-xs">لا توجد رسائل ترحيب أو توديع مخصصة حالياً</p>
                        <p className="text-[10px] sm:text-[11px]">أضف أول رسالة مخصصة أعلاه لتجربة تفاعلية رائعة في الغرفة!</p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 sm:max-h-72 overflow-y-auto pr-1">
                        {targetedWelcomesList.map((item, idx) => (
                          <div key={item.id || idx} className="p-2.5 sm:p-3 bg-[#161622] border border-zinc-800/90 rounded-xl flex items-center justify-between gap-2 group hover:border-zinc-700 transition-all">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className={`px-2 py-0.5 rounded-lg text-[9px] sm:text-[10px] font-bold border flex-shrink-0 ${
                                item.type === 'welcome' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                              }`}>
                                {item.type === 'welcome' ? '👋 ترحيب' : '🏃‍♂️ توديع'}
                              </span>

                              <span className="px-1.5 py-0.5 rounded-lg text-[9px] sm:text-[10px] font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 flex-shrink-0 truncate max-w-[90px] sm:max-w-[140px]">
                                {item.target === 'everyone' && '🌐 للجميع'}
                                {item.target === 'admin' && '🛡️ مشرفين'}
                                {item.target === 'owner' && '👑 المالك'}
                                {item.target === 'user' && `@${item.username}`}
                              </span>

                              <p className="text-zinc-200 truncate text-xs font-medium min-w-0 flex-1 text-right">
                                {item.text}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setTargetedWelcomesList(targetedWelcomesList.filter((_, i) => i !== idx));
                              }}
                              className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white transition-all border border-rose-500/20 flex-shrink-0 cursor-pointer"
                              title="حذف هذه الرسالة"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              )}

                            {/* TAB 4: Periodic / Broadcast Announcements */}
              {welcomesModalTab === 'periodic' && (
                <div className="space-y-4 sm:space-y-5 animate-fade-in">
                  
                  {/* Status banner */}
                  <div className="p-3.5 sm:p-4 bg-[#181824] border border-cyan-500/30 rounded-2xl flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-base sm:text-lg flex-shrink-0">
                        📣
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-white block">بث الرسائل والإعلانات الدورية التلقائية</span>
                        <span className="text-[10px] sm:text-[11px] text-zinc-400 block">
                          يقوم البوت بإرسال إعلانات ورسائل توجيهية أو ترحيبية في شات الغرفة تلقائياً كل مدة زمنية محددة.
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-[11px] sm:text-xs font-bold ${customData?.periodic_messages_enabled ? 'text-cyan-400' : 'text-zinc-500'}`}>
                        {customData?.periodic_messages_enabled ? "مفعل 🟢" : "معطل ⚪"}
                      </span>
                      <input
                        type="checkbox"
                        checked={customData?.periodic_messages_enabled || false}
                        onChange={(e) => setCustomData({ ...customData, periodic_messages_enabled: e.target.checked })}
                        className="w-5 h-5 rounded accent-cyan-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Timing & Frequency Control */}
                  <div className="p-3.5 sm:p-4 bg-[#181824] border border-zinc-800 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                        <span>⏱️</span> الفارق الزمني بين كل رسالة دورية ترسل في الشات:
                      </span>
                      <span className="text-[10px] sm:text-xs font-mono font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-lg border border-cyan-500/20">
                        كل {customData?.periodic_interval_minutes ?? 4} دقيقة ({Math.round((customData?.periodic_interval_minutes ?? 4) * 60)} ثانية)
                      </span>
                    </div>

                    {/* Preset intervals */}
                    <div className="flex flex-wrap gap-1.5 sm:gap-2 items-center">
                      {[
                        { label: "1 دقيقة ⚡", value: 1 },
                        { label: "2 دقيقة", value: 2 },
                        { label: "3 دقائق", value: 3 },
                        { label: "4 دقائق (الافتراضي ✨)", value: 4 },
                        { label: "5 دقائق", value: 5 },
                        { label: "10 دقائق", value: 10 },
                        { label: "15 دقيقة", value: 15 },
                        { label: "30 دقيقة", value: 30 },
                      ].map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => setCustomData({
                            ...customData,
                            periodic_interval_minutes: item.value,
                            periodic_interval: item.value * 60000
                          })}
                          className={`px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold transition-all cursor-pointer border ${
                            (customData?.periodic_interval_minutes ?? 4) === item.value
                              ? "bg-cyan-600 text-white border-cyan-400 shadow-md scale-105"
                              : "bg-[#121218] text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    {/* Custom Duration Input */}
                    <div className="flex items-center gap-2.5 pt-1 bg-[#121218] border border-zinc-800/80 p-2.5 rounded-xl">
                      <span className="text-[11px] text-zinc-300 font-bold whitespace-nowrap">تحديد مدة مخصصة بالدقائق:</span>
                      <input
                        type="number"
                        min="0.2"
                        max="180"
                        step="0.5"
                        value={customData?.periodic_interval_minutes ?? 4}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 4;
                          setCustomData({
                            ...customData,
                            periodic_interval_minutes: val,
                            periodic_interval: val * 60000
                          });
                        }}
                        className="w-20 px-2.5 py-1 bg-[#181824] border border-zinc-700 focus:border-cyan-500 rounded-lg text-xs text-white font-mono text-center outline-none"
                      />
                      <span className="text-xs text-zinc-400 font-semibold">دقيقة</span>
                      <span className="text-[10px] text-cyan-400 mr-auto font-mono">
                        (سيتم إرسال رسالة في الشات كل {Math.round((customData?.periodic_interval_minutes ?? 4) * 60)} ثانية)
                      </span>
                    </div>
                  </div>

                  {/* Color Selection */}
                  <div className="p-3.5 sm:p-4 bg-[#181824] border border-zinc-800 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                        <span>🎨</span> لون كتابة الرسالة الدورية في شات الغرفة:
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full border border-white/20" style={{ backgroundColor: customData?.periodic_color || "#06b6d4" }} />
                        <span className="text-[10px] font-mono text-zinc-400">{customData?.periodic_color || "#06b6d4"}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 sm:gap-2 items-center">
                      {CHAT_COLOR_PRESETS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setCustomData({ ...customData, periodic_color: c.hex })}
                          className={`px-2.5 py-1 rounded-xl text-[10px] sm:text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                            (customData?.periodic_color || "#06b6d4").toLowerCase() === c.hex.toLowerCase()
                              ? "ring-2 ring-cyan-500 ring-offset-2 ring-offset-[#121218] scale-105"
                              : "opacity-80 hover:opacity-100"
                          } ${c.bg} ${c.border}`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: c.hex }} />
                          {c.name}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2.5 bg-[#121218] border border-zinc-800/80 p-2 rounded-xl">
                      <span className="text-[11px] text-zinc-400 font-bold whitespace-nowrap">لون مخصص (Hex):</span>
                      <input
                        type="color"
                        value={customData?.periodic_color || "#06b6d4"}
                        onChange={(e) => setCustomData({ ...customData, periodic_color: e.target.value })}
                        className="w-7 h-7 bg-transparent border-0 cursor-pointer rounded"
                      />
                      <input
                        type="text"
                        value={customData?.periodic_color || "#06b6d4"}
                        onChange={(e) => setCustomData({ ...customData, periodic_color: e.target.value })}
                        className="w-28 bg-[#181824] border border-zinc-700 text-white font-mono text-xs px-2 py-1 rounded-lg outline-none text-center"
                      />
                    </div>
                  </div>

                  {/* Message Input & Creation Form (مكان وضع الرسالة الدورية) */}
                  <div className="bg-[#181824] border border-cyan-500/40 rounded-2xl p-3.5 sm:p-5 space-y-3.5 shadow-inner">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                        <Plus className="w-4 h-4 text-cyan-400" />
                        {editingGeneralPeriodicIndex !== null ? "تعديل نص الرسالة الإعلانية المحددة" : "إضافة رسالة إعلانية / دورية جديدة في الشات"}
                      </h4>
                      {editingGeneralPeriodicIndex !== null && (
                        <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded font-mono">
                          تعديل الرسالة #{editingGeneralPeriodicIndex + 1}
                        </span>
                      )}
                    </div>

                    {/* Templates / Quick Ideas */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] text-zinc-400 font-bold block">💡 قوالب وأفكار إعلانية جاهزة سريعة (اضغط للتعبئة الفورية):</span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: "🌟 ترحيب دائم بالأعضاء", text: "أهلاً وسهلاً بجميع زوار وأعضاء غرفتنا الرائعين! نتمنى لكم أوقاتاً ممتعة 🌟" },
                          { label: "🎮 دعوة للمسابقات والألعاب", text: "هل تبحث عن متعة وتحدي؟ اكتب 'ابدا' أو 'لو خيروك' لبدء المسابقات التفاعلية! 🎮✨" },
                          { label: "📜 تذكير بقوانين الروم", text: "تذكير: يرجى التحلي بالأخلاق العالية والاحترام المتبادل لضمان قضاء أجمل الأوقات 🤍" },
                          { label: "👑 رتب المشرفين والـ VIP", text: "لطلب رتبة المشرف أو الانضمام لمنطقة الـ VIP الخاصة، يرجى التواصل مع مالك الغرفة 👑" },
                          { label: "❤️ إضافة للمفضلة", text: "لا تنسوا إضافة الغرفة للمفضلة ومشاركتها مع أصدقائكم لدعمنا دائماً! ❤️✨" },
                        ].map((tpl, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              if (editingGeneralPeriodicIndex !== null) {
                                setEditingGeneralPeriodicText(tpl.text);
                              } else {
                                setNewGeneralPeriodicText(tpl.text);
                              }
                            }}
                            className="text-[10px] bg-[#121218] hover:bg-cyan-950/40 text-cyan-300 hover:text-cyan-200 border border-zinc-800 hover:border-cyan-500/40 px-2.5 py-1 rounded-lg transition-all cursor-pointer"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-zinc-300 text-[10px] sm:text-[11px] font-bold">
                        نص الرسالة الإعلانية أو التوجيهية (المكان المخصص لكتابة الرسالة):
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          placeholder="اكتب هنا الرسالة الإعلانية أو التوجيهية التي تريد أن يكررها البوت دورياً في شات الغرفة..."
                          value={editingGeneralPeriodicIndex !== null ? editingGeneralPeriodicText : newGeneralPeriodicText}
                          onChange={(e) => {
                            if (editingGeneralPeriodicIndex !== null) {
                              setEditingGeneralPeriodicText(e.target.value);
                            } else {
                              setNewGeneralPeriodicText(e.target.value);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editingGeneralPeriodicIndex !== null) {
                                if (!editingGeneralPeriodicText.trim()) return;
                                const updated = [...generalPeriodicList];
                                updated[editingGeneralPeriodicIndex] = editingGeneralPeriodicText.trim();
                                setGeneralPeriodicList(updated);
                                setEditingGeneralPeriodicIndex(null);
                                setEditingGeneralPeriodicText('');
                                showToast("تم حفظ تعديل الرسالة الدورية", "success");
                              } else {
                                if (!newGeneralPeriodicText.trim()) return;
                                setGeneralPeriodicList([...generalPeriodicList, newGeneralPeriodicText.trim()]);
                                setNewGeneralPeriodicText('');
                                showToast("تمت إضافة الرسالة الدورية للقائمة", "success");
                              }
                            }
                          }}
                          className="flex-1 bg-[#121218] border border-zinc-700 focus:border-cyan-500 text-white rounded-xl px-3.5 py-2.5 focus:outline-none font-medium text-xs sm:text-sm"
                        />

                        {editingGeneralPeriodicIndex !== null ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!editingGeneralPeriodicText.trim()) return;
                                const updated = [...generalPeriodicList];
                                updated[editingGeneralPeriodicIndex] = editingGeneralPeriodicText.trim();
                                setGeneralPeriodicList(updated);
                                setEditingGeneralPeriodicIndex(null);
                                setEditingGeneralPeriodicText('');
                                showToast("تم حفظ التعديل", "success");
                              }}
                              className="flex-1 sm:flex-none px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Save className="w-3.5 h-3.5" /> حفظ التعديل
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGeneralPeriodicIndex(null);
                                setEditingGeneralPeriodicText('');
                              }}
                              className="px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition-all cursor-pointer text-center"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!newGeneralPeriodicText.trim()) {
                                showToast("يرجى كتابة نص الرسالة الدورية أولاً في الحقل", "error");
                                return;
                              }
                              setGeneralPeriodicList([...generalPeriodicList, newGeneralPeriodicText.trim()]);
                              setNewGeneralPeriodicText('');
                              showToast("تمت إضافة الرسالة الإعلانية للقائمة بنجاح 📣", "success");
                            }}
                            className="px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <Plus className="w-4 h-4" /> إضافة الرسالة الدورية 📣
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Messages List */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] sm:text-xs font-bold text-zinc-300">
                        قائمة الرسائل والإعلانات الدورية المخزنة ({generalPeriodicList.length}):
                      </h4>
                      {generalPeriodicList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setGeneralPeriodicList([]);
                            showToast("تم مسح كافة الرسائل الدورية بنجاح");
                          }}
                          className="text-[10px] sm:text-[11px] text-rose-400 hover:underline cursor-pointer"
                        >
                          مسح الكل 🗑️
                        </button>
                      )}
                    </div>

                    {generalPeriodicList.length === 0 ? (
                      <div className="p-6 sm:p-8 text-center bg-[#15151f] border border-zinc-800/80 rounded-2xl text-zinc-500 space-y-2">
                        <div className="text-3xl">📣</div>
                        <p className="font-semibold text-zinc-300 text-xs">لا توجد رسائل دورية مضافة حالياً</p>
                        <p className="text-[10px] sm:text-[11px] text-zinc-500">
                          أضف رسائل أو إعلانات أعلاه ليرسلها البوت في شات الغرفة بالمدة المحددة تلقائياً!
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setGeneralPeriodicList([
                              "أهلاً بكم جميعاً في غرفتنا! استمتعوا بوقتكم 🌟",
                              "هل تبحث عن متعة؟ اكتب 'لو خيروك' أو 'ابدا' لبدء المسابقة التفاعلية! 🎮"
                            ]);
                            showToast("تمت استعادة الرسائل الافتراضية", "success");
                          }}
                          className="mt-2 text-xs bg-cyan-600/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-600 hover:text-white px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer"
                        >
                          استعادة رسائل إعلانية مقترحة 🌟
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 sm:max-h-72 overflow-y-auto pr-1">
                        {generalPeriodicList.map((msg, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 sm:p-3 bg-[#161622] border border-zinc-800/90 rounded-xl flex items-center justify-between gap-2 group hover:border-cyan-500/40 transition-all"
                          >
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[10px] sm:text-[11px] font-mono font-bold flex items-center justify-center flex-shrink-0">
                                {idx + 1}
                              </span>
                              <p className="text-xs font-medium truncate flex-1 text-right" style={{ color: customData?.periodic_color || "#06b6d4" }}>
                                {msg}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              {/* Instant Send Test Button */}
                              <button
                                type="button"
                                disabled={isBroadcastingTest}
                                onClick={() => handleSendTestPeriodicMessage(msg)}
                                className="px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500 hover:text-white transition-all border border-cyan-500/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                title="إرسال هذه الرسالة في شات الغرفة الآن فورياً لتجربتها"
                              >
                                <span>🚀 بث فوري</span>
                              </button>
                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGeneralPeriodicIndex(idx);
                                  setEditingGeneralPeriodicText(msg);
                                }}
                                className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500 hover:text-white transition-all border border-indigo-500/20 cursor-pointer"
                                title="تعديل الرسالة"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setGeneralPeriodicList(generalPeriodicList.filter((_, i) => i !== idx));
                                }}
                                className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white transition-all border border-rose-500/20 cursor-pointer"
                                title="حذف الرسالة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: Settings & Colors */}
              {welcomesModalTab === 'settings' && (
                <div className="space-y-4 sm:space-y-6 animate-fade-in">
                  
                  {/* Mention & Delay */}
                  <div className="bg-[#181824] border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-inner">
                    <h4 className="text-xs font-bold text-white flex items-center gap-2">
                      <span className="text-emerald-400">⚙️</span> إعدادات المنشن والتأخير
                    </h4>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                      {/* Mention Toggle */}
                      <div className="flex items-center justify-between p-2.5 sm:p-3 bg-[#121218] border border-zinc-800/80 rounded-xl">
                        <div>
                          <span className="text-xs font-bold text-zinc-200 block">منشن اللاعب (@الاسم) 🔔</span>
                          <span className="text-[10px] text-zinc-500 block">إظهار منشن @اسم_المستخدم في الترحيب</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={customData?.welcome_mention !== false}
                          onChange={(e) => setCustomData({ ...customData, welcome_mention: e.target.checked })}
                          className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
                        />
                      </div>

                      {/* Delay Input */}
                      <div className="flex items-center justify-between p-2.5 sm:p-3 bg-[#121218] border border-zinc-800/80 rounded-xl">
                        <div>
                          <span className="text-xs font-bold text-zinc-200 block">تأخير الترحيب (ثواني) ⏱️</span>
                          <span className="text-[10px] text-zinc-500 block">ليظهر بعد اكتمال تحميل الغرفة</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max="15"
                            step="0.5"
                            value={customData?.welcome_delay ?? 3.5}
                            onChange={(e) => setCustomData({ ...customData, welcome_delay: parseFloat(e.target.value) || 0 })}
                            className="w-14 sm:w-16 px-2 py-1 bg-[#181824] border border-zinc-800 focus:border-emerald-500 rounded-lg outline-none text-xs text-white font-mono text-center"
                          />
                          <span className="text-[10px] text-zinc-400 font-medium">ث</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Chat Colors */}
                  <div className="bg-[#181824] border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-inner">
                    <h4 className="text-xs font-bold text-white flex items-center gap-2">
                      <span className="text-amber-400">🎨</span> تلوين خط شات اللعبة (Chat Colors)
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {/* Bot General Chat Color */}
                      <div className="p-3 bg-[#121218] border border-zinc-800/80 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-cyan-300">💬 لون ردود البوت</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20" style={{ color: customData?.chat_color || "#FFFFFF" }}>
                            {customData?.chat_color || "#FFFFFF"}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 items-center">
                          {CHAT_COLOR_PRESETS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setCustomData({ ...customData, chat_color: c.hex })}
                              className={`px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                (customData?.chat_color || "#FFFFFF").toLowerCase() === c.hex.toLowerCase()
                                  ? "ring-2 ring-cyan-500 ring-offset-1 ring-offset-[#121218] scale-105"
                                  : "opacity-80 hover:opacity-100"
                              } ${c.bg} ${c.border}`}
                            >
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.hex }} />
                              {c.name.split(" ")[0]}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Welcome Chat Color */}
                      <div className="p-3 bg-[#121218] border border-zinc-800/80 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-amber-300">👋 لون ترحيب الشات</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20" style={{ color: customData?.welcome_color || "#f59e0b" }}>
                            {customData?.welcome_color || "#f59e0b"}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 items-center">
                          {CHAT_COLOR_PRESETS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setCustomData({ ...customData, welcome_color: c.hex })}
                              className={`px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                (customData?.welcome_color || "#f59e0b").toLowerCase() === c.hex.toLowerCase()
                                  ? "ring-2 ring-emerald-500 ring-offset-1 ring-offset-[#121218] scale-105"
                                  : "opacity-80 hover:opacity-100"
                              } ${c.bg} ${c.border}`}
                            >
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.hex }} />
                              {c.name.split(" ")[0]}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Goodbye Chat Color */}
                      <div className="p-3 bg-[#121218] border border-zinc-800/80 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-pink-300">🏃‍♂️ لون توديع الشات</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-pink-500/10 text-pink-300 border border-pink-500/20" style={{ color: customData?.goodbye_color || "#ec4899" }}>
                            {customData?.goodbye_color || "#ec4899"}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 items-center">
                          {CHAT_COLOR_PRESETS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setCustomData({ ...customData, goodbye_color: c.hex })}
                              className={`px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                (customData?.goodbye_color || "#ec4899").toLowerCase() === c.hex.toLowerCase()
                                  ? "ring-2 ring-pink-500 ring-offset-1 ring-offset-[#121218] scale-105"
                                  : "opacity-80 hover:opacity-100"
                              } ${c.bg} ${c.border}`}
                            >
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.hex }} />
                              {c.name.split(" ")[0]}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Periodic Messages Broadcaster */}
                  <div className="bg-[#181824] border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-inner">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white flex items-center gap-2">
                        <span className="text-cyan-400">📣</span> الرسائل الإعلانية الدورية في الشات
                      </h4>
                      <input
                        type="checkbox"
                        checked={customData?.periodic_messages_enabled || false}
                        onChange={(e) => setCustomData({ ...customData, periodic_messages_enabled: e.target.checked })}
                        className="w-4 h-4 rounded accent-cyan-500 cursor-pointer"
                      />
                    </div>

                    {customData?.periodic_messages_enabled && (
                      <div className="space-y-3 pt-2">
                        {/* Interval choice */}
                        <div className="flex flex-wrap gap-1.5 items-center bg-[#121218] p-2.5 border border-zinc-800 rounded-xl">
                          <span className="text-[10px] sm:text-[11px] font-bold text-zinc-300 ml-1">⏱️ التكرار:</span>
                          {[
                            { label: "4 دقائق ✨", value: 4 },
                            { label: "1 دقيقة", value: 1 },
                            { label: "2 دقيقة", value: 2 },
                            { label: "5 دقائق", value: 5 },
                            { label: "10 دقائق", value: 10 },
                          ].map((item) => (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => setCustomData({ 
                                ...customData, 
                                periodic_interval_minutes: item.value, 
                                periodic_interval: item.value * 60000 
                              })}
                              className={`px-2 py-0.5 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-bold transition-all cursor-pointer border ${
                                (customData?.periodic_interval_minutes ?? 4) === item.value
                                  ? "bg-cyan-600 text-white border-cyan-400 shadow scale-105"
                                  : "bg-[#181824] text-zinc-400 border-zinc-800 hover:border-zinc-700"
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>

                        {/* Color for periodic message */}
                        <div className="flex flex-wrap gap-1 items-center bg-[#121218] p-2.5 border border-zinc-800 rounded-xl">
                          <span className="text-[10px] sm:text-[11px] font-bold text-cyan-300 ml-1">🎨 اللون:</span>
                          {CHAT_COLOR_PRESETS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setCustomData({ ...customData, periodic_color: c.hex })}
                              className={`px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                (customData?.periodic_color || "#06b6d4").toLowerCase() === c.hex.toLowerCase()
                                  ? "ring-2 ring-cyan-500 ring-offset-1 ring-offset-[#121218] scale-105"
                                  : "opacity-80 hover:opacity-100"
                              } ${c.bg} ${c.border}`}
                            >
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.hex }} />
                              {c.name.split(" ")[0]}
                            </button>
                          ))}
                        </div>

                        {/* Direct input for periodic message in settings */}
                        <div className="bg-[#121218] p-3 border border-zinc-800 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                              <span>📝</span> نص الرسالة الإعلانية الدورية في شات الغرفة:
                            </span>
                            <button
                              type="button"
                              onClick={() => setWelcomesModalTab('periodic')}
                              className="text-[10px] text-cyan-400 hover:text-cyan-300 font-bold underline cursor-pointer"
                            >
                              إدارة وتخصيص كل الإعلانات ↗
                            </button>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              placeholder="اكتب هنا الرسالة الإعلانية أو التوجيهية التي يكررها البوت دورياً في شات الغرفة..."
                              value={generalPeriodicList[0] || ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                const list = [...generalPeriodicList];
                                list[0] = val;
                                setGeneralPeriodicList(list);
                              }}
                              className="flex-1 bg-[#181824] border border-zinc-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                          {generalPeriodicList.length > 0 && generalPeriodicList[0] && (
                            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 bg-[#181824] px-2.5 py-1.5 rounded-lg border border-zinc-800/80">
                              <span>معاينة في الشات:</span>
                              <span className="font-bold truncate" style={{ color: customData?.periodic_color || "#06b6d4" }}>
                                {generalPeriodicList[0]}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-4 border-t border-zinc-800/80 bg-[#161622] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="text-center sm:text-right">
                <span className="text-[10px] sm:text-[11px] text-zinc-400 block">
                  يتم حفظ التغييرات فورياً على البوت <span className="text-emerald-400 font-bold font-mono">({welcomesBot.name})</span>
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setShowWelcomesModal(false);
                    setWelcomesBot(null);
                  }}
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold transition-all cursor-pointer text-center"
                >
                  إلغاء
                </button>

                <button
                  type="button"
                  disabled={twSaving}
                  onClick={handleSaveWelcomesModal}
                  className="flex-2 sm:flex-none px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg flex items-center justify-center gap-1.5 cursor-pointer border border-emerald-400/30 text-center"
                >
                  {twSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>حفظ وتطبيق الترحيبات ✨</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Standalone Fetch Shortcuts Modal */}
      {showFetchShortcutsModal && fetchShortcutsBot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in text-right" dir="rtl">
          <div className="w-full max-w-2xl bg-[#0c0c12] border border-amber-500/40 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[94vh] sm:max-h-[90vh]">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3 sm:pb-4 gap-2">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 text-lg sm:text-xl font-bold flex-shrink-0">
                  🧲
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-lg font-bold text-white leading-tight">
                      أداة اختصارات أوامر "اجلب / هات"
                    </h3>
                    <span className="text-[10px] sm:text-xs bg-amber-500/20 text-amber-300 font-mono px-2 py-0.5 rounded-full border border-amber-500/30 truncate max-w-[120px]">{fetchShortcutsBot.name}</span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-zinc-400 mt-0.5 hidden sm:block">ربط أسماء واختصارات سريعة لجلبه بدلاً من كتابة اليوزرات المعقدة</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowFetchShortcutsModal(false);
                  setFetchShortcutsBot(null);
                  setFsAliasInput("");
                  setFsUsernameInput("");
                  setFsEditingAlias(null);
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all flex items-center justify-center cursor-pointer flex-shrink-0"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1 text-xs">
              
              {/* Info banner */}
              <div className="bg-amber-500/10 border border-amber-500/20 p-3 sm:p-3.5 rounded-2xl flex items-start gap-2.5 sm:gap-3 text-xs text-amber-200">
                <Info className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-[11px] sm:text-xs">كيف تعمل هذه الأداة؟</p>
                  <p className="text-[10px] sm:text-[11px] text-amber-200/80 leading-relaxed">
                    عند تعيين اختصار مثل <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">حمودي</code> لـ <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">@M.h_a.me.d_O_O</code>، يمكن لأي شخص في الغرفة كتابة <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">اجلب حمودي</code> وسيقوم البوت بجلب ذلك الحساب فوراً!
                  </p>
                </div>
              </div>

              {/* Form to add/edit */}
              <div className="bg-[#151522] border border-zinc-800 p-3.5 sm:p-4 rounded-2xl space-y-3">
                <h4 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  {fsEditingAlias ? "✏️ تعديل اختصار قائم" : "➕ إضافة اختصار جديد"}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="text-[10px] sm:text-[11px] text-zinc-400 font-medium block mb-1">اسم الاختصار (الكلمة):</label>
                    <input
                      type="text"
                      value={fsAliasInput}
                      onChange={(e) => setFsAliasInput(e.target.value)}
                      placeholder="مثال: حمودي أو ميدو"
                      className="w-full px-3 py-2 bg-[#101018] border border-zinc-800 focus:border-amber-500/60 rounded-xl text-xs text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] sm:text-[11px] text-zinc-400 font-medium block mb-1">اسم حساب المستخدم (اليوزر بدون @):</label>
                    <div className="relative">
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-amber-400 text-xs">@</span>
                      <input
                        type="text"
                        value={fsUsernameInput}
                        onChange={(e) => setFsUsernameInput(e.target.value.replace(/^@/, ''))}
                        placeholder="مثال: M.h_a.me.d_O_O"
                        className="w-full pl-3 pr-8 py-2 bg-[#101018] border border-zinc-800 focus:border-amber-500/60 rounded-xl text-xs text-white outline-none font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1 flex-wrap">
                  {fsEditingAlias && (
                    <button
                      type="button"
                      onClick={() => {
                        setFsEditingAlias(null);
                        setFsAliasInput("");
                        setFsUsernameInput("");
                      }}
                      className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-lg transition-all cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const alias = fsAliasInput.trim().toLowerCase();
                      const username = fsUsernameInput.trim().replace(/^@/, '');
                      if (!alias || !username) {
                        showToast("يرجى إدخال اسم الاختصار واسم المستخدم!", "error");
                        return;
                      }
                      const currentShortcuts = { ...(customData?.fetch_shortcuts || {}) };
                      if (fsEditingAlias && fsEditingAlias !== alias) {
                        delete currentShortcuts[fsEditingAlias];
                      }
                      currentShortcuts[alias] = username;
                      setCustomData({ ...customData, fetch_shortcuts: currentShortcuts });
                      setFsAliasInput("");
                      setFsUsernameInput("");
                      setFsEditingAlias(null);
                      showToast(fsEditingAlias ? "تم تعديل الاختصار بالقائمة!" : "تمت إضافة الاختصار للقائمة!");
                    }}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    {fsEditingAlias ? "تحديث الاختصار ✏️" : "إضافة الاختصار للقائمة ➕"}
                  </button>
                </div>
              </div>

              {/* Saved shortcuts list */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-zinc-200">📋 الاختصارات المحفوظة حالياً:</h4>
                  <span className="text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full font-mono font-bold">
                    {Object.keys(customData?.fetch_shortcuts || {}).length} اختصارات
                  </span>
                </div>

                {(!customData?.fetch_shortcuts || Object.keys(customData.fetch_shortcuts).length === 0) ? (
                  <div className="p-6 sm:p-8 text-center bg-[#141420] rounded-2xl border border-zinc-800/60 space-y-1.5">
                    <div className="w-9 h-9 rounded-full bg-zinc-800/80 mx-auto flex items-center justify-center text-zinc-400 text-base font-bold">
                      🧲
                    </div>
                    <p className="text-xs text-zinc-300 font-medium">لا توجد أي اختصارات مسجلة لهذا البوت حتى الآن.</p>
                    <p className="text-[10px] sm:text-[11px] text-zinc-500 max-w-md mx-auto">
                      أضف أول اختصار باستخدام النموذج أعلاه.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {Object.entries(customData.fetch_shortcuts).map(([alias, targetUser]: [string, any]) => (
                      <div key={alias} className="bg-[#141420] border border-zinc-800 hover:border-amber-500/40 p-3 rounded-xl sm:rounded-2xl flex items-center justify-between transition-all group">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-amber-300 bg-amber-500/15 border border-amber-500/20 px-1.5 py-0.5 rounded-lg">
                              [{alias}]
                            </span>
                            <span className="text-zinc-500 text-xs">➔</span>
                            <span className="text-xs font-bold text-white font-mono truncate">
                              @{targetUser}
                            </span>
                          </div>
                          <p className="text-[10px] text-zinc-500">
                            استدعاء: <span className="text-zinc-400 font-mono">اجلب {alias}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setFsEditingAlias(alias);
                              setFsAliasInput(alias);
                              setFsUsernameInput(targetUser);
                            }}
                            className="p-1.5 text-zinc-400 hover:text-amber-300 hover:bg-amber-500/10 rounded-lg transition-all cursor-pointer"
                            title="تعديل الاختصار"
                          >
                            ✏️
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updatedShortcuts = { ...(customData?.fetch_shortcuts || {}) };
                              delete updatedShortcuts[alias];
                              setCustomData({ ...customData, fetch_shortcuts: updatedShortcuts });
                              if (fsEditingAlias === alias) {
                                setFsEditingAlias(null);
                                setFsAliasInput("");
                                setFsUsernameInput("");
                              }
                              showToast(`تم حذف الاختصار [${alias}] من القائمة`);
                            }}
                            className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all cursor-pointer"
                            title="حذف الاختصار"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-4 border-t border-zinc-800/80 bg-[#161622] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="text-center sm:text-right">
                <span className="text-[10px] sm:text-[11px] text-zinc-400 block">
                  يتم حفظ الاختصارات وتطبيقها مباشرة على <span className="text-amber-400 font-bold font-mono">({fetchShortcutsBot.name})</span>
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setShowFetchShortcutsModal(false);
                    setFetchShortcutsBot(null);
                    setFsAliasInput("");
                    setFsUsernameInput("");
                    setFsEditingAlias(null);
                  }}
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold transition-all cursor-pointer text-center"
                >
                  إلغاء
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!fetchShortcutsBot) return;
                    try {
                      const res = await fetch(`/api/bots/${fetchShortcutsBot.id}/data`, {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(customData)
                      });
                      if (res.ok) {
                        showToast("تم حفظ اختصارات الجلب بنجاح! ✨");
                        setShowFetchShortcutsModal(false);
                        setFetchShortcutsBot(null);
                      } else {
                        showToast("فشل حفظ الاختصارات!", "error");
                      }
                    } catch (e) {
                      showToast("حدث خطأ أثناء حفظ الاختصارات", "error");
                    }
                  }}
                  className="flex-2 sm:flex-none px-5 py-2.5 bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg flex items-center justify-center gap-1.5 cursor-pointer border border-amber-400/30 text-center font-bold"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ وتطبيق الاختصارات 🧲</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Bot Deletion Confirmation Modal */}
      {botToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in text-right" dir="rtl">
          <div className="w-full max-w-md bg-[#12121a] border border-rose-500/40 rounded-2xl sm:rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">تأكيد حذف البوت نهائياً</h3>
                <p className="text-xs text-zinc-400">لا يمكن التراجع عن هذه العملية بعد إتمامها</p>
              </div>
            </div>

            <div className="bg-rose-500/10 border border-rose-500/20 p-3.5 rounded-xl text-xs space-y-1.5 text-rose-200">
              <p className="font-bold text-rose-300">هل أنت متأكد من رغبتك في حذف هذا البوت؟</p>
              <div className="flex items-center gap-2 pt-1 font-mono text-white text-xs">
                <span className="bg-zinc-900/80 px-2 py-0.5 rounded border border-zinc-700">اسم البوت: {botToDelete.name}</span>
                <span className="bg-zinc-900/80 px-2 py-0.5 rounded border border-zinc-700">ID: {botToDelete.id}</span>
              </div>
              <p className="text-[11px] text-zinc-400 pt-1">
                سيتم إيقاف تشغيل البوت فوراً، ومسح كافة ملفاته وسجلاته من السيرفر، وحذفه نهائياً من القائمة ولن يعود للظهور مجدداً.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeletingBot}
                onClick={() => setBotToDelete(null)}
                className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingBot}
                onClick={() => confirmDeleteBot(botToDelete.id)}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-lg flex items-center gap-1.5 cursor-pointer border border-rose-400/30"
              >
                {isDeletingBot ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري الحذف...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>نعم، احذف البوت نهائياً</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Dedicated Live Bot Control Modal */}
      {showBotControlModal && controlBot && (
        <BotControlModal
          bot={controlBot}
          isOpen={showBotControlModal}
          onClose={() => {
            setShowBotControlModal(false);
            setControlBot(null);
          }}
          showToast={showToast}
          customData={customData}
        />
      )}

      {/* Dedicated Live Bot Logs Terminal Modal */}
      {showLogsModal && logsModalBot && (
        <BotLogsModal
          bot={logsModalBot}
          isOpen={showLogsModal}
          onClose={() => {
            setShowLogsModal(false);
            setLogsModalBot(null);
          }}
          showToast={showToast}
        />
      )}

      {/* Dedicated Bot Outfit Tool Modal */}
      {showOutfitModal && outfitModalBot && (
        <BotOutfitModal
          bot={outfitModalBot}
          isOpen={showOutfitModal}
          onClose={() => {
            setShowOutfitModal(false);
            setOutfitModalBot(null);
          }}
          showToast={showToast}
        />
      )}

    </div>
  );
}

