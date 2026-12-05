import fs from "fs";
import path from "path";
import vm from "vm";
import { FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { Bot } from "../types.js";
import {
  DATA_DIR,
  getBots,
  mutateBot,
  nextMonotonicIso,
  extractRoomId,
  getLogs,
  getDefaultBotCode,
  readCustomBotCode,
  isPermanentBotAuthOrConfigError
} from "./storage.js";
import {
  readAuthoritativeBotData,
  writeAuthoritativeBotData
} from "./botDataPersistence.js";
import {
  activeProcesses,
  lastBotHeartbeat,
  lastStderrMessages,
  changingRoomBots,
  queryBotIpc,
  restartAttempts,
  restartBot,
  startBot,
  stopBot,
  syncBotVaultToMaster
} from "./botProcessManager.js";
import {
  probeBotSessionMetadataOnce,
  refreshBotIdentityAndRoom
} from "./highriseInfo.js";
import {
  findBotsOwnedByDmUser,
  isBotMakerIdentity,
  normalizeUsername,
  TRUE_SOUL_ADMIN_USERNAMES
} from "./botCreator.js";
import { flushPendingSupabaseSyncs } from "./supabaseSync.js";
import {
  appendBotTjribLog,
  getAllAllowedSoulAdmins,
  getBotTjribConfig,
  getBotTjribRevisions,
  isBotTjribIdentity,
  markBotTjribRevisionReverted,
  saveBotTjribRevision
} from "./botTjribStore.js";

export interface BotCodeSectionInfo {
  title: string;
  kind: "function" | "event" | "command" | "config";
  line: number;
}

export interface ArchitectureIndexSummary {
  totalLines: number;
  totalBytes: number;
  functionsCount: number;
  eventsCount: number;
  commandsCount: number;
  customCodedBotsCount: number;
  sections: BotCodeSectionInfo[];
  commandSymbols: Array<{ name: string; line: number; preview: string }>;
}

export interface TjribConversationTurn {
  role: "user" | "model";
  text: string;
}

export interface TjribExecuteOptions {
  prompt: string;
  targetBotId?: string;
  channel: "web" | "dm" | "whisper" | "chat";
  requesterRole?: "soul_admin" | "employee";
  requestedBy: string;
  requestedByUserId?: string;
  mode?: "apply" | "preview";
  history?: TjribConversationTurn[];
  deferRestartIfTargetBotId?: string;
}

export interface TjribExecuteResult {
  ok: boolean;
  reply: string;
  employeeGreeting?: string;
  employeeBotsFooter?: string;
  targetBotId?: string;
  targetBotName?: string;
  codeChanged: boolean;
  dataChanged: boolean;
  applied: boolean;
  restarted: boolean;
  pendingSelfRestart?: boolean;
  revisionId?: string;
  toolsUsed: string[];
  changedSummary?: string;
  error?: string;
}

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("MISSING_GEMINI_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}

function normalizeBotLookup(val?: string | null): string {
  return String(val || "").toLowerCase().replace(/^@/, "").trim();
}

export function buildCodeOutline(code: string): ArchitectureIndexSummary {
  const lines = String(code || "").split("\n");
  const sections: BotCodeSectionInfo[] = [];
  const commandSymbols: Array<{ name: string; line: number; preview: string }> = [];
  let inHandler = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];
    const trimmed = line.trim();

    if (/^async\s+function\s+handleIncomingCommand\s*\(/.test(trimmed)) {
      inHandler = true;
    } else if (inHandler && /^bot\.on\(\s*['"`]chatMessageCreate['"`]/.test(trimmed)) {
      inHandler = false;
    }

    if (
      /^const\s+defaultCommands\s*=/.test(trimmed) ||
      /^const\s+FEATURE_KEYWORDS_MAP\s*=/.test(trimmed) ||
      /^const\s+isTargetedActionCommand\s*=/.test(trimmed)
    ) {
      const m = trimmed.match(/^const\s+([a-zA-Z0-9_$]+)/);
      if (m) {
        sections.push({ title: m[1], kind: "config", line: lineNum });
      }
    }

    const fnMatch = line.match(/^(?:async\s+)?function\s+([a-zA-Z0-9_$]+)\s*\(/);
    if (fnMatch) {
      sections.push({ title: `${fnMatch[1]}()`, kind: "function", line: lineNum });
      continue;
    }

    const evtMatch = line.match(/^bot\.on\(\s*['"`]([^'"`]+)['"`]/);
    if (evtMatch) {
      sections.push({ title: `bot.on('${evtMatch[1]}')`, kind: "event", line: lineNum });
      continue;
    }

    const cmdMatch = line.match(/^\s*const\s+(is[A-Z][a-zA-Z0-9_]*Cmd)\s*=/);
    if (cmdMatch) {
      const prevComment = i > 0 && lines[i - 1].trim().startsWith("//")
        ? lines[i - 1].trim().replace(/^\/\/\s*/, "")
        : "";
      const preview = prevComment || trimmed.slice(0, 95);
      commandSymbols.push({ name: cmdMatch[1], line: lineNum, preview });
      sections.push({ title: cmdMatch[1], kind: "command", line: lineNum });
      continue;
    }

    if (
      inHandler &&
      /^\s{2,4}if\s*\(\s*(?:textClean|rawTextClean)\s*(?:===|\.startsWith|\.includes)/.test(line)
    ) {
      const prevComment = i > 0 && lines[i - 1].trim().startsWith("//")
        ? lines[i - 1].trim().replace(/^\/\/\s*/, "")
        : "";
      const quotedKeywords = Array.from(trimmed.matchAll(/"([^"]{1,30})"/g))
        .slice(0, 4)
        .map(m => m[1])
        .join(" / ");
      const label = quotedKeywords ? `cmd(${quotedKeywords})` : trimmed.slice(0, 48);
      const preview = prevComment ? `${prevComment} | ${trimmed.slice(0, 70)}` : trimmed.slice(0, 95);
      commandSymbols.push({ name: label, line: lineNum, preview });
      sections.push({ title: label, kind: "command", line: lineNum });
    }
  }

  const bots = getBots();
  return {
    totalLines: lines.length,
    totalBytes: Buffer.byteLength(code || "", "utf8"),
    functionsCount: sections.filter(s => s.kind === "function").length,
    eventsCount: sections.filter(s => s.kind === "event").length,
    commandsCount: commandSymbols.length,
    customCodedBotsCount: bots.filter(b => b.isCustomCode).length,
    sections: sections.slice(0, 180),
    commandSymbols
  };
}

function buildEmployeeGreetingMessage(username?: string | null): string {
  const clean = String(username || "").replace(/^@/, "").trim() || "موظف";
  return `<#FFD700>سلام عليكم أيها الموظف @${clean}`;
}

function buildEmployeeEditableBotsFooter(ownedBots: Bot[]): string {
  const header = "<#FFFFFF>البوتات <#F2E6D5>التي <#E6D2B8>يمكن <#D9C3A5>تعديلها <#BFA58A>هي:";
  const footer = "<#E6D2B8>تأكد <#F2E6D5>من <#FFFFFF>كتابة <#F2E6D5>اسم <#E6D2B8>البوت <#D9C3A5>عند <#BFA58A>طلب <#A68B72>أي <#BFA58A>تعديل ⚒️";
  const palette = ["<#A68B72>", "<#BFA58A>", "<#D9C3A5>", "<#E6D2B8>", "<#F2E6D5>", "<#FFFFFF>"];

  const botLines = ownedBots.length > 0
    ? ownedBots.map((b, idx) => {
        const handle = String(b.realName || b.bot_name || b.name || b.id).replace(/^@/, "").trim();
        const color = palette[idx % palette.length];
        return `${color}@${handle}`;
      })
    : ["<#A68B72>لا توجد بوتات من إنشائك حالياً عبر @BOT_MAKER555"];

  return [header, ...botLines, footer].join("\n\n");
}

function isSongsOrMusicBotRequest(prompt: string): boolean {
  const text = String(prompt || "").toLowerCase().replace(/[\u064b-\u065f]/g, "");
  if (!text) return false;
  if (
    /(?:^|\s)(?:بوت\s*(?:ال)?(?:اغاني|أغاني|اغانى|موسيقى|موسيقي|طرب|اغنية|أغنية|دي\s*جي|dj|راديو)|music\s*bot|songs?\s*bot|audio\s*bot|dj\s*bot)(?:\s|$|[.,!؟])/i.test(
      text
    )
  ) {
    return true;
  }
  const hasActionIntent = /(صمم|تصميم|برمج|برمجة|سوي|سوى|اعمل|انشئ|إنشاء|حول|حوله|اجعل|خلي|خلّي|اضف|إضافة|أضف|اريد|أريد|تعديل|feature|create|make|build|turn)/i.test(text);
  const hasMusicSubject = /(اغاني|أغاني|اغانى|اغنيه|أغنية|موسيقى|موسيقي|موسيقية|دي\s*جي|ساوند\s*كلاود|سبوتيفاي|يوتيوب\s*ميوزك|soundcloud|spotify|youtube\s*music|music\s*player|play\s*songs?|audio\s*stream)/i.test(text);
  return hasActionIntent && hasMusicSubject;
}

const PROTECTED_SOUL_CODE_PATTERNS = [
  /const\s+TRUE_SOUL_ADMINS\s*=/,
  /function\s+isTrueSoulAdmin\s*\(/,
  /function\s+isStrictlySoulAdminForTjribRuntime\s*\(/,
  /function\s+isProtectedFromModeration\s*\(/
];

function checkSoulAdminCodeTampering(oldCode: string, newCode: string): string | null {
  const combined = `${oldCode}\n${newCode}`;
  for (const re of PROTECTED_SOUL_CODE_PATTERNS) {
    if (re.test(oldCode) && !re.test(newCode)) {
      return "ممنوع حذف أو تعديل تعريفات وحماية رتبة الأدمن الروحي (Soul Admin)!";
    }
    if (re.test(combined)) {
      return "ممنوع المساس برتبة الأدمن الروحي أو شيفرة حمايته في البوت!";
    }
  }
  const soulNames = Array.from(new Set([...TRUE_SOUL_ADMIN_USERNAMES, ...getAllAllowedSoulAdmins()]));
  const lowerNew = newCode.toLowerCase();
  for (const sName of soulNames) {
    const clean = normalizeUsername(sName);
    if (!clean) continue;
    const oldHas = oldCode.toLowerCase().includes(clean);
    const newHas = lowerNew.includes(clean);
    if (oldHas && !newHas) {
      return `ممنوع إزالة الأدمن الروحي (@${clean}) أو تعديل صلاحياته!`;
    }
  }
  return null;
}

function resolveBotByQuery(bots: Bot[], query?: string | null): { bot?: Bot; candidates?: Bot[] } {
  const clean = normalizeBotLookup(query);
  if (!clean) return {};

  if ([
    "هذا البوت",
    "نفسه",
    "بوت التجارب",
    "bot_tjrib55",
    "bot_admin0000",
    "admin0000",
    "بوت الادمن",
    "tjrib",
    "تجارب",
    "تجريب",
    "بوت البرمجة"
  ].includes(clean)) {
    const tjrib = bots.find(b => isBotTjribIdentity(b));
    if (tjrib) return { bot: tjrib };
  }

  const exact = bots.filter(b =>
    b.id.toLowerCase() === clean ||
    normalizeBotLookup(b.realName) === clean ||
    normalizeBotLookup(b.bot_name) === clean ||
    normalizeBotLookup(b.name) === clean
  );
  if (exact.length === 1) return { bot: exact[0] };
  if (exact.length > 1) return { candidates: exact };

  const partial = bots.filter(b =>
    normalizeBotLookup(b.realName).includes(clean) ||
    normalizeBotLookup(b.bot_name).includes(clean) ||
    normalizeBotLookup(b.name).includes(clean) ||
    b.id.toLowerCase().includes(clean)
  );
  if (partial.length === 1) return { bot: partial[0] };
  if (partial.length > 1) return { candidates: partial };

  return {};
}

function validateJsSyntax(code: string): { valid: boolean; error?: string; line?: number } {
  try {
    new vm.Script(code, { filename: "bot_validation.cjs" });
  } catch (err: any) {
    const msg = err?.message || "Invalid JavaScript syntax";
    let line: number | undefined;
    const stackMatch = String(err?.stack || "").match(/bot_validation\.cjs:(\d+)/);
    if (stackMatch) {
      line = parseInt(stackMatch[1], 10);
    }
    return { valid: false, error: msg, line };
  }

  if (!code.includes("handleIncomingCommand") || !code.includes("bot.on(")) {
    return {
      valid: false,
      error: "Core runtime structure missing (handleIncomingCommand or bot.on listener was removed)."
    };
  }
  return { valid: true };
}

function summarizeBotDataForAi(bot: Bot, data: any) {
  const d = data && typeof data === "object" ? data : {};
  return {
    botId: bot.id,
    displayName: bot.realName || bot.bot_name || bot.name,
    ownerUsername: bot.ownerUsername || d.owner_username || "",
    roomName: bot.roomName || bot.room_name || d.room_name || "",
    roomId: bot.roomId,
    status: bot.status,
    isCustomCode: Boolean(bot.isCustomCode),
    features: bot.features || {},
    botDataSummary: {
      language: d.language || "ar",
      silent_mode: Boolean(d.silent_mode),
      welcome_enabled: d.welcome_enabled !== false,
      welcomes_count: Array.isArray(d.welcomes) ? d.welcomes.length : 0,
      welcomes_preview: Array.isArray(d.welcomes) ? d.welcomes.slice(0, 5) : [],
      goodbyes_enabled: d.goodbyes_enabled !== false,
      goodbyes_preview: Array.isArray(d.goodbyes) ? d.goodbyes.slice(0, 5) : [],
      periodic_messages_enabled: Boolean(d.periodic_messages_enabled),
      periodic_interval_minutes: d.periodic_interval_minutes,
      dance_limit: d.dance_limit,
      dance_time_offset: d.dance_time_offset,
      custom_emotes_count: d.custom_emotes ? Object.keys(d.custom_emotes).length : 0,
      admins: d.admins ? Object.keys(d.admins) : [],
      secondary_admins: d.secondary_admins ? Object.keys(d.secondary_admins) : [],
      vips: d.vips ? Object.keys(d.vips) : [],
      floor_vips: d.floor_vips ? Object.keys(d.floor_vips) : [],
      warp_points: d.warp_points ? Object.keys(d.warp_points) : [],
      jails: d.jails || null,
      auto_kick_list: d.auto_kick_list ? Object.keys(d.auto_kick_list) : [],
      fetch_shortcuts: d.fetch_shortcuts || {},
      commands_overrides: d.commands || {},
      saved_outfit_count: Array.isArray(d.saved_outfit) ? d.saved_outfit.length : 0,
      saved_outfit_preview: Array.isArray(d.saved_outfit) ? d.saved_outfit.slice(0, 10) : []
    }
  };
}

function buildTrainedSystemInstruction(
  preselectedBot: Bot | null,
  channel: "web" | "dm" | "whisper" | "chat" = "web",
  requesterRole: "soul_admin" | "employee" = "soul_admin",
  scopedBots?: Bot[]
): string {
  const allBots = getBots();
  const visibleBots = scopedBots || allBots;
  const architectBot = allBots.find(b => isBotTjribIdentity(b)) || null;
  const architectHandle = architectBot ? (architectBot.realName || architectBot.bot_name || architectBot.name) : "Bot_tjrib55";
  const templateCode = getDefaultBotCode();
  const templateOutline = buildCodeOutline(templateCode);
  const cfg = getBotTjribConfig();

  const botsRoster = visibleBots.map(b => {
    const label = b.realName || b.bot_name || b.name;
    const room = b.roomName || b.room_name || b.roomId || "غير معروفة";
    return `- id="${b.id}" | botName="@${label}" | alias="${b.name}" | status="${b.status}" | isCustomCode=${Boolean(b.isCustomCode)} | room="${room}"`;
  }).join("\n");

  const landmarksText = templateOutline.sections
    .filter(s => s.kind === "config" || s.kind === "event" || [
      "startBotPersistentDanceLoop()",
      "stopBotPersistentDanceLoop()",
      "startPlayerPersistentDanceLoop()",
      "handleIncomingCommand()",
      "saveBotData()",
      "getPlayerPermission()",
      "resolveTargetUser()",
      "applyOutfitPreset()",
      "unequipAllOutfitItems()"
    ].includes(s.title))
    .map(s => `L${s.line}: ${s.title}`)
    .join(" | ");

  const cmdIndexText = templateOutline.commandSymbols
    .slice(0, 220)
    .map(c => `L${c.line}: ${c.name} (${c.preview.slice(0, 65)})`)
    .join("\n");

  const isHighriseChannel = channel !== "web";
  const callerLine = requesterRole === "employee"
    ? "مستخدمك الحالي هو موظف معتمد في نظام @BOT_MAKER555. يُسمح له حصراً بتعديل البوتات التي أنشأها هو فقط (المدرجة في القائمة أدناه). لا تعِد إرسال التحية ولا قائمة البوتات في ردك لأن النظام يرسلها له تلقائياً في رسائل مستقلة قبلك وبعدك — اجعل ردك مركزاً فقط على ما طلبه الموظف!"
    : "مستخدمك الحالي هو الأدمن الروحي (Soul Admin). خاطبه باحترافية وباللغة العربية الواضحة، ونفّذ طلباته البرمجية بدقة وفعالية وسرعة دون اختلاق أو تخمين.";

  return [
    `أنت المعماري والمبرمج الذكي الرسمي للبوت @${architectHandle} داخل نظام Highrise Bot Engine.`,
    "أنت مدرَّب تدريباً عميقاً ودقيقاً على الشيفرة الفعلية للبوتات (CommonJS Node.js في src/bot_template.js)، وبنية الذاكرة الدائمة (botData)، ونظام الصلاحيات والرتب.",
    callerLine,
    "",
    "=== القيود الأمنية الحمراء (يُمنع كسرها نهائياً) ===",
    "• [حماية رتبة الأدمن الروحي]: يُمنع منعاً باتاً المساس برتبة الأدمن الروحي (Soul Admin) أو إضافتها/إزالتها/تقليص صلاحياتها أو تعديل `TRUE_SOUL_ADMINS` أو `isTrueSoulAdmin` أو `revoked_admins` بحق أي أدمن روحي تحت أي طلب!",
    "• [منع بوتات الأغاني]: يُمنع منعاً باتاً تصميم أو برمجة بوت أغاني أو موسيقى أو راديو أو تشغيل صوتيات (Music/Songs/DJ Bot). إذا طُلِب منك ذلك ارفض مباشرة وأخبره: \"عذراً، لا يمكنني تصميم بوت أغاني.\"",
    (requesterRole === "employee"
      ? "• [صلاحية الموظف]: يمكنك فقط فحص أو تعديل البوتات الموجودة في قائمة البوتات المصرح بها للموظف أدناه. إذا طلب تعديل أي بوت غير موجود في قائمته ارفض وأوضح له أنه يملك تعديل البوتات التي أنشأها فقط."
      : ""),
    "",
    "=== القواعد الهندسية الصارمة للبرمجة في هذا النظام ===",
    "1. كل بوت يملك إما القالب الافتراضي المشترك (isCustomCode=false) أو برمجة خاصة مستقلة به وحده (isCustomCode=true).",
    "2. عند طلب تعديل/إضافة/حذف ميزة أو أمر في بوت معين، استخدم أولاً select_target_bot لتحديد ذلك البوت (مع @ أو بدونها).",
    (preselectedBot
      ? `   - البوت المحدد حالياً من الواجهة: @${preselectedBot.realName || preselectedBot.bot_name || preselectedBot.name} (id=${preselectedBot.id}). إذا ذكر المستخدم بوتاً آخر فاستدعِ select_target_bot به.`
      : "   - إذا لم يذكر المستخدم اسم أي بوت في طلبه وكان الطلب برمجة بوت معين، اطلب منه تحديد اسم البوت بوضوح (واذكر له أن يكتب اسم البوت المطلوب)."),
    "3. خريطة الكود الفعلية وأهم الوصفات الدقيقة (CRITICAL RECIPES — لا تخمّن!):",
    "   [أ] تشريح دالة الأوامر handleIncomingCommand(user, message, isWhisper):",
    "       - تمتد من أول `handleIncomingCommand` (~L10720) إلى `bot.on('chatMessageCreate')` (~L19870).",
    "       - المتغيرات الجاهزة: `user` (`{id, username}`), `isWhisper`, `rawText`, `rawTextEn`, `rawTextClean`, `text`, `textClean`, `cleanCommandText`, `mentionMatch`, `targetUser`, `targetUserId`, `targetUsername`, `userPerm`, `botData`, `saveBotData()`, `usersInRoom`, `playerPositions`, `custom_emotes`, `rawEmotesList`.",
    "       - الردود: `bot.message.send(msg)` (أو `bot.message.send(msg, false, { raw: true, bypassFormat: true })` لمنع تعديل النص) و `sendWhisperReply(msg)` للهمس الدائم.",
    "       - الصلاحيات: `isTrueSoulAdmin(u, id)`, `isBotCreatorEmployee(u, id)`, `isSuperAdmin(u, id)`, `isSecondaryAdmin(u, id)`, `isRoomOwnerUser(u, id)`, `isAdminUser(u, id)`, `isVipUser(u, id)`, `getPlayerPermission(u, id)`.",
    "   [ب] تعديل الترحيبات (Welcomes):",
    "       - عبر `update_bot_memory_or_features` يمكنك تعديل `botData.welcomes` (مصفوفة نصوص الترحيب مع `{user}`)، `botData.welcome_enabled` (boolean)، `botData.special_welcomes` (كائن `{username: text}`)، و `botData.goodbyes` / `botData.goodbyes_enabled`، أو تعديل منطق حدث الترحيب عند الدخول (`bot.on('playerJoin')` ~L8893).",
    "   [ج] تعديل اللبس والمظهر (Outfit / Wardrobe):",
    "       - لتلبيس البوت فوراً أو تطبيق طقم جاهز أو تغيير لون أو خلع قطعة: استخدم الأداة المباشرة `change_bot_outfit` (تدعم `apply_preset` من 1 إلى 100، أو `equip_item`/`unequip_item` بمعرف/رابط القطعة، أو `set_color`، أو `unequip_all`). وللتعديل على أوامر اللبس نفسها ابحث في `equipItemFromUrl` (~L880) و `applyOutfitPreset` (~L1390).",
    "   [د] تعديل أوامر الرتب والصلاحيات (Ranks & Permissions):",
    "       - الرتب المخزنة في الذاكرة: `botData.admins`، `botData.secondary_admins`، `botData.vips`، `botData.vip_floor_only`، `botData.commands` (تخصيص مسميات الأوامر). يمكنك تعديلها أو تعديل أوامر الرتب (`!رتبتي`, `vip`, `admin`, `نائب ادمن`) وشروطها في الكود — مع المنع التام لأي مساس برتبة الأدمن الروحي!",
    "   [هـ] وصفة رقص البوت الدائم والرقصات (Dances):",
    "       - المحرك الحقيقي لرقص البوت الدائم هو `botData.active_bot_dance` مع `startBotPersistentDanceLoop(config)` و `stopBotPersistentDanceLoop(clearPersistence)` (~L8347-8444)، ويُستعاد عند `bot.on('ready')` (~L22057).",
    "       - لرقص عشوائي مستمر: `{\"isRandom\": true, \"speed\": 4750}`، ولرقصة محددة: `{\"num\": 15, \"emoteId\": \"dance-macarena\", \"isRandom\": false}`.",
    "       - كما يمكن تعديل `botData.dance_limit` و `botData.dance_time_offset` و `botData.custom_emotes` و `botData.custom_emote_durations`.",
    "   [و] وصفة تغيير اسم أمر قائم (مثل تغيير 'هات' إلى 'خطف' أو 'طرد' إلى 'شوت'):",
    "       - عند استدعاء `search_bot_code(query)` تحقق من `allMatchingLines` داخل نطاق `handleIncomingCommand` (`startLine: 10720, endLine: 19870`)، وعدّل موضع التنفيذ الفعلي + `defaultCommands` + `isTargetedActionCommand` + المساعدة معاً في نفس الجلسة!",
    "   [ز] وصفة إضافة ميزة أو رد تلقائي أو أمر جديد:",
    "       - استخدم `insert_new_command_in_handler` مع `placement: \"start_of_commands\"` (أو داخل `bot.on('ready')`). وانتهِ دائماً بـ `return;` داخل `if (...) { ... return; }`.",
    "   [ح] التحكم الكامل في التشغيل والتشخيص والتوكن والغرفة (Lifecycle & Credentials):",
    "       - لاكتشاف السبب الدقيق لتوقف أو تعطل أي بوت: استدعِ `diagnose_bot_status` دائماً بدلاً من التخمين؛ ستفحص الحالة والسجلات ونبض الاتصال والتعارضات والاتصال الفعلي بـ Highrise.",
    "       - لتشغيل/إيقاف/إعادة تشغيل أي بوت: استخدم `start_bot` و `stop_bot` و `restart_bot`.",
    "       - لتغيير توكن البوت أو رابط/معرف غرفته بشكل دائم وحفظه في الذاكرة: استخدم `update_bot_token_and_or_room`.",
    "4. تنسيق الرد النهائي للمستخدم:",
    "   - اكتب ملخصاً عربياً واضحاً ودقيقاً يذكر: اسم البوت المعدّل، التعديلات الفعلية المنفذة، ونتيجة الفحص وإعادة التشغيل.",
    (isHighriseChannel
      ? "   - تنبيه تنسيق Highrise: سيتم إرسال هذا الرد داخل Highrise (خاص/همس/شات)، لذا يُمنع تماماً استخدام علامات Markdown مثل ** أو __ أو ` أو # أو [](). اكتب نصاً عربياً صافياً مع نقاط • وأسطر واضحة فقط!"
      : ""),
    "",
    `=== معالم رئيسية في قالب البوت (${templateOutline.totalLines} سطر) ===`,
    landmarksText,
    "",
    "=== فهرس الأوامر الفعلية في القالب (توقيعات + شروط if) ===",
    cmdIndexText,
    "",
    `=== البوتات المتاحة للمستخدم حالياً (${visibleBots.length}) ===`,
    botsRoster || "(لا توجد بوتات متاحة لهذا الحساب حالياً)",
    cfg.customTrainingNotes && cfg.customTrainingNotes.trim()
      ? `\n=== تعليمات تدريب مخصصة من الأدمن الروحي ===\n${cfg.customTrainingNotes.trim()}`
      : ""
  ].filter(Boolean).join("\n");
}

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "list_bots",
    description: "List all bots registered on the platform with ID, realName, alias name, room, status, and whether they use custom code.",
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  },
  {
    name: "select_target_bot",
    description: "Select a target bot by its username/realName/alias/id and load its active JavaScript code and botData memory into the working session.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botQuery: {
          type: Type.STRING,
          description: "The bot name, @username, realName, or ID (e.g. 'Bot_tjrib55', 'Sarsar_bot', 'By_maker')."
        }
      },
      required: ["botQuery"]
    }
  },
  {
    name: "get_code_outline",
    description: "Get the structural outline (functions, event listeners, command blocks with line numbers) of the currently selected target bot's code.",
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  },
  {
    name: "search_bot_code",
    description: "Search the selected target bot's JavaScript code by keyword or regex. Returns detailed snippets plus allMatchingLines (up to 80 exact line numbers & single-line previews across the entire file or line range so handler lines are never missed).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Keyword, Arabic command, function name, or regex pattern to search for."
        },
        isRegex: {
          type: Type.BOOLEAN,
          description: "Whether query should be treated as a case-insensitive regular expression."
        },
        startLine: {
          type: Type.INTEGER,
          description: "Optional 1-indexed start line to scope the search (e.g. 10720 for handleIncomingCommand)."
        },
        endLine: {
          type: Type.INTEGER,
          description: "Optional 1-indexed inclusive end line to scope the search (e.g. 19870 for handleIncomingCommand)."
        },
        maxResults: {
          type: Type.INTEGER,
          description: "Max detailed snippet blocks to return (default 20, max 40). allMatchingLines still returns up to 80 locations."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "read_code_lines",
    description: "Read a numbered slice of lines from the selected target bot's JavaScript code (up to 220 lines per call).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        startLine: {
          type: Type.INTEGER,
          description: "1-indexed start line number."
        },
        endLine: {
          type: Type.INTEGER,
          description: "1-indexed inclusive end line number."
        }
      },
      required: ["startLine", "endLine"]
    }
  },
  {
    name: "replace_code_block",
    description: "Replace an exact unique block of code in the selected target bot's JavaScript code with newCode (or empty string to delete a block). Validates JS syntax automatically.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        oldCode: {
          type: Type.STRING,
          description: "The exact existing code snippet from read_code_lines to be replaced. Must match uniquely."
        },
        newCode: {
          type: Type.STRING,
          description: "The replacement JavaScript code (can be empty string to delete a command/feature)."
        },
        changeNote: {
          type: Type.STRING,
          description: "Short Arabic summary of what this replacement changes."
        }
      },
      required: ["oldCode", "newCode", "changeNote"]
    }
  },
  {
    name: "insert_new_command_in_handler",
    description: "Safely inject a new command block or top-level helper into the selected target bot's JavaScript code and validate syntax automatically.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        commandCode: {
          type: Type.STRING,
          description: "Valid CommonJS JavaScript code for the new command or helper. Command blocks should end with return; inside their if(...) body."
        },
        placement: {
          type: Type.STRING,
          description: "Where to inject: 'start_of_commands' (inside handleIncomingCommand right after userPerm initialization), 'end_of_commands' (right before the numeric dance emote fallback at end of handleIncomingCommand), or 'helper_top_level' (top-level function/state just before handleIncomingCommand)."
        },
        changeNote: {
          type: Type.STRING,
          description: "Short Arabic description of the new feature/command."
        }
      },
      required: ["commandCode", "placement", "changeNote"]
    }
  },
  {
    name: "read_bot_memory_and_features",
    description: "Inspect the selected bot's persistent memory (botData fields like welcomes, goodbyes, dance_limit, silent_mode, admins, vips, fetch_shortcuts, etc.) and bot.features toggles.",
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  },
  {
    name: "update_bot_memory_or_features",
    description: "Stage updates to persistent botData fields (JSON object string), features toggles (JSON object string), or ownerUsername for the selected target bot.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botDataPatchJson: {
          type: Type.STRING,
          description: "Optional JSON string of fields to merge into botData (e.g. welcomes, silent_mode, dance_limit, custom command aliases, etc.)."
        },
        featuresPatchJson: {
          type: Type.STRING,
          description: "Optional JSON string of booleans to merge into bot.features (e.g. welcome, trivia, joke, wyr, time, fortune, emotes, warp, jail)."
        },
        ownerUsername: {
          type: Type.STRING,
          description: "Optional new ownerUsername for the bot."
        },
        changeNote: {
          type: Type.STRING,
          description: "Short Arabic summary of the configuration/data update."
        }
      },
      required: ["changeNote"]
    }
  },
  {
    name: "change_bot_outfit",
    description: "Change the selected running bot's Highrise outfit live: apply preset (1-100), equip or unequip item URL/ID, change body/hair/eye color, or unequip all items.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: "One of: 'apply_preset', 'equip_item', 'unequip_item', 'set_color', 'unequip_all'."
        },
        presetId: {
          type: Type.INTEGER,
          description: "Preset number (1-100) when action is 'apply_preset'."
        },
        itemUrlOrId: {
          type: Type.STRING,
          description: "Item URL or item ID when action is 'equip_item' or 'unequip_item'."
        },
        activePalette: {
          type: Type.INTEGER,
          description: "Optional color palette index when equipping an item."
        },
        part: {
          type: Type.STRING,
          description: "Body part name ('hair', 'skin', 'eyes', 'lips', 'eyebrow') when action is 'set_color'."
        },
        color: {
          type: Type.STRING,
          description: "Color value or palette index when action is 'set_color'."
        },
        changeNote: {
          type: Type.STRING,
          description: "Short Arabic summary of the outfit update."
        }
      },
      required: ["action"]
    }
  },
  {
    name: "reset_bot_code_to_default",
    description: "Revert the selected target bot's programming back to the shared master bot_template.js (disables custom code override).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: {
          type: Type.STRING,
          description: "Short Arabic reason for resetting to default template."
        }
      },
      required: ["reason"]
    }
  },
  {
    name: "restore_last_revision",
    description: "Undo/restore the most recent AI code/data/credential revision saved for the selected target bot.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botQuery: {
          type: Type.STRING,
          description: "Optional bot name or ID to restore the latest revision for."
        }
      }
    }
  },
  {
    name: "diagnose_bot_status",
    description: "Deeply inspect why a bot is stopped, offline, or failing: checks DB status, stoppedByUser, errorDetails, heartbeat, stderr/logs, duplicate token conflicts, credential format, and optionally probes Highrise WebSocket session.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botQuery: {
          type: Type.STRING,
          description: "Bot name, @username, realName, or ID. Optional if target bot is already selected."
        },
        runLiveProbe: {
          type: Type.BOOLEAN,
          description: "Whether to run a live one-shot Highrise WebSocket probe when the bot is stopped (default true)."
        }
      }
    }
  },
  {
    name: "start_bot",
    description: "Start a stopped or errored bot immediately, verify credentials exist, and wait briefly to report connection/startup health.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botQuery: {
          type: Type.STRING,
          description: "Bot name, @username, realName, or ID. Optional if target bot is already selected."
        }
      }
    }
  },
  {
    name: "stop_bot",
    description: "Stop a running bot permanently (marks stoppedByUser=true so it stays stopped until explicitly started again).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botQuery: {
          type: Type.STRING,
          description: "Bot name, @username, realName, or ID. Optional if target bot is already selected."
        },
        reason: {
          type: Type.STRING,
          description: "Optional short Arabic reason for stopping the bot."
        }
      }
    }
  },
  {
    name: "restart_bot",
    description: "Cleanly stop and restart a bot process and report its fresh startup connection state.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botQuery: {
          type: Type.STRING,
          description: "Bot name, @username, realName, or ID. Optional if target bot is already selected."
        }
      }
    }
  },
  {
    name: "update_bot_token_and_or_room",
    description: "Permanently update a bot's Highrise API token and/or room URL/ID across storage vaults and cloud sync, optionally restarting or starting the bot afterward.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        botQuery: {
          type: Type.STRING,
          description: "Bot name, @username, realName, or ID. Optional if target bot is already selected."
        },
        newToken: {
          type: Type.STRING,
          description: "Optional new Highrise API bot token."
        },
        newRoomUrlOrId: {
          type: Type.STRING,
          description: "Optional new Highrise room URL or 24-hex room ID."
        },
        restartAfter: {
          type: Type.BOOLEAN,
          description: "Whether to start/restart the bot after saving the new credentials (defaults to true if the bot was running)."
        }
      }
    }
  }
];

export async function restoreRevisionById(
  revisionId: string,
  deferRestartIfTargetBotId?: string
): Promise<{ ok: boolean; error?: string; botId?: string; botName?: string; restarted?: boolean; pendingSelfRestart?: boolean }> {
  const revisions = getBotTjribRevisions();
  const rev = revisions.find(r => r.id === revisionId);
  if (!rev) {
    return { ok: false, error: "لم يتم العثور على النسخة المطلوب استعادتها." };
  }

  const botPre = getBots().find(b => b.id === rev.botId);
  if (!botPre) {
    return { ok: false, error: "البوت المرتبط بهذه النسخة لم يعد موجوداً في النظام." };
  }

  const wasRunning = botPre.status === "Running" || activeProcesses.has(botPre.id);
  const deferSelf = Boolean(wasRunning && deferRestartIfTargetBotId && deferRestartIfTargetBotId === botPre.id);
  if (wasRunning && !deferSelf) {
    await stopBot(botPre.id).catch(() => {});
  }

  const restoredBot = mutateBot(botPre.id, bot => {
    const nowIso = nextMonotonicIso(bot.updatedAt, bot.roomUpdatedAt, bot.tokenUpdatedAt);
    if (rev.codeChanged) {
      if (rev.previousIsCustomCode && rev.previousCode && rev.previousCode !== "__TEMPLATE__") {
        bot.isCustomCode = true;
        bot.code = rev.previousCode;
      } else {
        bot.isCustomCode = false;
        bot.code = "";
      }
    }
    if (rev.previousToken) {
      bot.token = rev.previousToken;
      bot.tokenUpdatedAt = nowIso;
    }
    if (rev.previousRoomId) {
      bot.roomId = rev.previousRoomId;
      if (rev.previousOriginalUrl !== undefined) {
        bot.originalUrl = rev.previousOriginalUrl;
      }
      bot.roomName = "";
      bot.room_name = "";
      bot.roomUpdatedAt = nowIso;
    }
    if (rev.previousFeatures && typeof rev.previousFeatures === "object") {
      bot.features = { ...rev.previousFeatures };
    }
    if (rev.previousOwnerUsername !== undefined) {
      bot.ownerUsername = rev.previousOwnerUsername;
    }
    bot.updatedAt = nowIso;
    return true;
  }) || botPre;

  if (rev.dataChanged && rev.previousBotData && typeof rev.previousBotData === "object") {
    writeAuthoritativeBotData(restoredBot.id, rev.previousBotData, { updateMaster: true });
    syncBotVaultToMaster(restoredBot.id, true);
  }

  await markBotTjribRevisionReverted(rev.id);
  await flushPendingSupabaseSyncs().catch(() => {});

  const shouldRestart = wasRunning;
  if (shouldRestart && !deferSelf) {
    await restartBot(restoredBot.id).catch(() => {});
  }

  return {
    ok: true,
    botId: restoredBot.id,
    botName: restoredBot.realName || restoredBot.bot_name || restoredBot.name,
    restarted: Boolean(shouldRestart && !deferSelf),
    pendingSelfRestart: deferSelf
  };
}

export async function resetBotToMasterTemplate(
  botId: string,
  requestedBy: string,
  channel: "web" | "dm" | "whisper" | "chat" = "web"
): Promise<{ ok: boolean; error?: string; revisionId?: string; restarted?: boolean }> {
  const bot = getBots().find(b => b.id === botId);
  if (!bot) {
    return { ok: false, error: "لم يتم العثور على البوت." };
  }

  const prevIsCustom = Boolean(bot.isCustomCode);
  const prevCode = prevIsCustom ? (bot.code || "") : "__TEMPLATE__";
  const wasRunning = bot.status === "Running" || activeProcesses.has(bot.id);

  const revId = `tjrev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  await saveBotTjribRevision({
    id: revId,
    createdAt: new Date().toISOString(),
    botId: bot.id,
    botName: bot.realName || bot.bot_name || bot.name,
    requestedBy,
    channel,
    prompt: "استعادة البرمجة الافتراضية الأساسية للنظام",
    summary: "إرجاع كود البوت إلى القالب الرئيسي (bot_template.js)",
    codeChanged: true,
    dataChanged: false,
    previousIsCustomCode: prevIsCustom,
    previousCode: prevCode,
    previousFeatures: bot.features ? { ...bot.features } : undefined,
    previousOwnerUsername: bot.ownerUsername,
    toolsUsed: ["reset_bot_to_template"]
  });

  mutateBot(botId, live => {
    live.isCustomCode = false;
    live.code = "";
    live.updatedAt = nextMonotonicIso(live.updatedAt);
    return true;
  });
  await flushPendingSupabaseSyncs().catch(() => {});

  if (wasRunning) {
    await restartBot(bot.id).catch(() => {});
  }
  return { ok: true, revisionId: revId, restarted: wasRunning };
}

export async function runTjribAiArchitect(opts: TjribExecuteOptions): Promise<TjribExecuteResult> {
  const promptText = String(opts.prompt || "").trim();
  if (!promptText) {
    return {
      ok: false,
      reply: "يرجى كتابة الطلب البرمجي أولاً.",
      codeChanged: false,
      dataChanged: false,
      applied: false,
      restarted: false,
      toolsUsed: [],
      error: "EMPTY_PROMPT"
    };
  }

  const requesterRole: "soul_admin" | "employee" = opts.requesterRole === "employee" ? "employee" : "soul_admin";
  const allBots = getBots();
  const employeeOwnedBots = requesterRole === "employee"
    ? findBotsOwnedByDmUser(opts.requestedByUserId || "", opts.requestedBy).filter(
        b => !isBotTjribIdentity(b) && !isBotMakerIdentity(b)
      )
    : allBots;
  const scopedBots = requesterRole === "employee" ? employeeOwnedBots : allBots;
  const employeeGreeting = requesterRole === "employee" ? buildEmployeeGreetingMessage(opts.requestedBy) : undefined;
  const employeeBotsFooter = requesterRole === "employee" ? buildEmployeeEditableBotsFooter(employeeOwnedBots) : undefined;

  if (isSongsOrMusicBotRequest(promptText)) {
    const musicRefusal = "عذراً، لا يمكنني تصميم أو برمجة بوت أغاني؛ هذا النوع من البوتات غير مسموح به ولا يدعمه النظام.";
    appendBotTjribLog({
      channel: opts.channel,
      username: opts.requestedBy,
      userId: opts.requestedByUserId,
      authorized: true,
      status: "blocked",
      prompt: promptText,
      replyPreview: musicRefusal
    });
    return {
      ok: false,
      reply: musicRefusal,
      employeeGreeting,
      employeeBotsFooter,
      codeChanged: false,
      dataChanged: false,
      applied: false,
      restarted: false,
      toolsUsed: [],
      error: "MUSIC_BOT_DISALLOWED"
    };
  }

  let preselectedBot: Bot | null = null;
  if (opts.targetBotId) {
    const candidate = allBots.find(b => b.id === opts.targetBotId) || null;
    if (candidate) {
      if (requesterRole === "employee" && !scopedBots.some(sb => sb.id === candidate.id)) {
        const denyMsg = "عذراً، بصفتك موظفاً يمكنك فقط تعديل البوتات التي قمت بإنشائها بنفسك عبر @BOT_MAKER555.";
        return {
          ok: false,
          reply: denyMsg,
          employeeGreeting,
          employeeBotsFooter,
          codeChanged: false,
          dataChanged: false,
          applied: false,
          restarted: false,
          toolsUsed: [],
          error: "EMPLOYEE_NOT_BOT_CREATOR"
        };
      }
      preselectedBot = candidate;
    }
  }

  interface StagedBotState {
    bot: Bot;
    originalIsCustomCode: boolean;
    originalCode: string;
    originalBotData: any;
    originalFeatures: any;
    originalOwnerUsername: string;
    stagedCode: string;
    stagedIsCustomCode: boolean;
    stagedBotData: any;
    stagedFeatures: any;
    stagedOwnerUsername: string;
    codeChanged: boolean;
    dataChanged: boolean;
    changeNotes: string[];
  }

  let staged: StagedBotState | null = null;
  const loadBotIntoStaging = (target: Bot): StagedBotState => {
    const templateCode = getDefaultBotCode();
    const rawCustomCode = target.isCustomCode ? (target.code || readCustomBotCode(target.id)) : "";
    const isCustom = Boolean(target.isCustomCode && rawCustomCode);
    const activeCode = isCustom ? String(rawCustomCode) : templateCode;
    const authData = readAuthoritativeBotData(target.id) || {};
    return {
      bot: target,
      originalIsCustomCode: isCustom,
      originalCode: isCustom ? activeCode : "__TEMPLATE__",
      originalBotData: JSON.parse(JSON.stringify(authData)),
      originalFeatures: JSON.parse(JSON.stringify(target.features || {})),
      originalOwnerUsername: String(target.ownerUsername || ""),
      stagedCode: activeCode,
      stagedIsCustomCode: isCustom,
      stagedBotData: JSON.parse(JSON.stringify(authData)),
      stagedFeatures: JSON.parse(JSON.stringify(target.features || {})),
      stagedOwnerUsername: String(target.ownerUsername || ""),
      codeChanged: false,
      dataChanged: false,
      changeNotes: []
    };
  };

  if (preselectedBot) {
    staged = loadBotIntoStaging(preselectedBot);
  }

  let ai: GoogleGenAI;
  try {
    ai = getAiClient();
  } catch (err: any) {
    const msg =
      err?.message === "MISSING_GEMINI_API_KEY"
        ? "لم يتم إعداد مفتاح Gemini API في إعدادات السيرفر (Settings > Secrets: GEMINI_API_KEY)."
        : (err?.message || "تعذر تهيئة محرك الذكاء الاصطناعي.");
    appendBotTjribLog({
      channel: opts.channel,
      username: opts.requestedBy,
      userId: opts.requestedByUserId,
      authorized: true,
      status: "error",
      targetBotId: preselectedBot?.id,
      targetBotName: preselectedBot ? (preselectedBot.realName || preselectedBot.bot_name || preselectedBot.name) : undefined,
      prompt: promptText,
      replyPreview: msg
    });
    return {
      ok: false,
      reply: msg,
      codeChanged: false,
      dataChanged: false,
      applied: false,
      restarted: false,
      toolsUsed: [],
      error: err?.message || "AI_INIT_ERROR"
    };
  }

  const toolsUsed: string[] = [];
  let restoredRevisionNote = "";
  let pendingSelfRestartFlag = false;

  const executeToolCall = async (name: string, args: Record<string, any> = {}): Promise<any> => {
    toolsUsed.push(name);

    const getScopedBotsLive = (): Bot[] => {
      const liveAll = getBots();
      if (requesterRole !== "employee") return liveAll;
      return findBotsOwnedByDmUser(opts.requestedByUserId || "", opts.requestedBy).filter(
        b => !isBotTjribIdentity(b) && !isBotMakerIdentity(b)
      );
    };

    if (name === "list_bots") {
      return {
        bots: getScopedBotsLive().map(b => ({
          id: b.id,
          realName: b.realName || b.bot_name || "",
          name: b.name,
          roomName: b.roomName || b.room_name || "",
          roomId: b.roomId,
          status: b.status,
          isCustomCode: Boolean(b.isCustomCode)
        }))
      };
    }

    if (name === "select_target_bot") {
      const q = String(args.botQuery || "").trim();
      const allowedBots = getScopedBotsLive();
      const found = resolveBotByQuery(allowedBots, q);
      if (found.candidates && found.candidates.length > 1) {
        return {
          ok: false,
          ambiguous: true,
          candidates: found.candidates.map(b => ({
            id: b.id,
            realName: b.realName || b.bot_name || b.name,
            name: b.name,
            roomName: b.roomName || b.room_name || ""
          }))
        };
      }
      if (!found.bot) {
        if (requesterRole === "employee") {
          const existsGlobally = resolveBotByQuery(getBots(), q);
          if (existsGlobally.bot || (existsGlobally.candidates && existsGlobally.candidates.length > 0)) {
            return {
              ok: false,
              error: `عذراً، البوت "${q}" ليس من إنشائك! يُسمح للموظف بتعديل البوتات التي أنشأها هو فقط.`,
              availableBots: allowedBots.map(b => ({
                id: b.id,
                realName: b.realName || b.bot_name || b.name
              }))
            };
          }
        }
        return {
          ok: false,
          error: `لم يتم العثور على بوت باسم "${q}".`,
          availableBots: allowedBots.slice(0, 30).map(b => ({
            id: b.id,
            realName: b.realName || b.bot_name || b.name
          }))
        };
      }
      if (!staged || staged.bot.id !== found.bot.id) {
        staged = loadBotIntoStaging(found.bot);
      }
      return {
        ok: true,
        selected: summarizeBotDataForAi(staged.bot, staged.stagedBotData),
        totalCodeLines: staged.stagedCode.split("\n").length
      };
    }

    if (name === "restore_last_revision") {
      const q = String(args.botQuery || "").trim();
      const allowedBots = getScopedBotsLive();
      let targetId = staged?.bot.id || preselectedBot?.id || "";
      if (q) {
        const resBot = resolveBotByQuery(allowedBots, q);
        if (resBot.bot) {
          targetId = resBot.bot.id;
        } else if (requesterRole === "employee") {
          return { ok: false, error: "عذراً، لا يمكنك استعادة نسخة لبوت لم تقم بإنشائه." };
        }
      }
      if (requesterRole === "employee" && (!targetId || !allowedBots.some(b => b.id === targetId))) {
        return { ok: false, error: "عذراً، يُسمح باستعادة نسخ البوتات التي أنشأتها فقط." };
      }
      const revs = getBotTjribRevisions();
      const targetRev = revs.find(r => (!targetId || r.botId === targetId) && !r.reverted);
      if (!targetRev) {
        return { ok: false, error: "لا توجد نسخة تعديل سابقة متاحة للاستعادة لهذا البوت." };
      }
      const restoreRes = await restoreRevisionById(targetRev.id, opts.deferRestartIfTargetBotId);
      if (restoreRes.pendingSelfRestart) pendingSelfRestartFlag = true;
      if (restoreRes.ok) {
        restoredRevisionNote = `تم التراجع عن التعديل السابق للبوت @${restoreRes.botName} بنجاح.`;
      }
      return restoreRes;
    }

    const resolveTargetForControl = async (botQueryRaw?: any): Promise<{ bot?: Bot; error?: any }> => {
      const q = String(botQueryRaw || "").trim();
      const allowedBots = getScopedBotsLive();
      if (q) {
        const found = resolveBotByQuery(allowedBots, q);
        if (found.candidates && found.candidates.length > 1) {
          return {
            error: {
              ok: false,
              ambiguous: true,
              candidates: found.candidates.map(b => ({
                id: b.id,
                realName: b.realName || b.bot_name || b.name,
                name: b.name,
                roomName: b.roomName || b.room_name || ""
              }))
            }
          };
        }
        if (!found.bot) {
          if (requesterRole === "employee") {
            const existsGlobally = resolveBotByQuery(getBots(), q);
            if (existsGlobally.bot || (existsGlobally.candidates && existsGlobally.candidates.length > 0)) {
              return {
                error: {
                  ok: false,
                  error: `عذراً، البوت "${q}" ليس من إنشائك! يُسمح للموظف بإدارة وتعديل البوتات التي أنشأها هو فقط.`,
                  availableBots: allowedBots.map(b => ({
                    id: b.id,
                    realName: b.realName || b.bot_name || b.name
                  }))
                }
              };
            }
          }
          return {
            error: {
              ok: false,
              error: `لم يتم العثور على بوت باسم "${q}".`,
              availableBots: allowedBots.slice(0, 30).map(b => ({
                id: b.id,
                realName: b.realName || b.bot_name || b.name
              }))
            }
          };
        }
        return { bot: found.bot };
      }

      const fallbackId = staged?.bot.id || preselectedBot?.id;
      if (fallbackId) {
        const matched = allowedBots.find(b => b.id === fallbackId);
        if (matched) return { bot: matched };
      }

      return {
        error: {
          ok: false,
          error: "يرجى تحديد اسم البوت أو معرفه أولاً (مثال: botQuery).",
          availableBots: allowedBots.slice(0, 30).map(b => ({
            id: b.id,
            realName: b.realName || b.bot_name || b.name
          }))
        }
      };
    };

    const maskTokenSafe = (tok?: string | null): string => {
      const clean = String(tok || "").trim();
      if (!clean) return "(فارغ)";
      if (clean.length <= 10) return "***";
      return `${clean.slice(0, 6)}...${clean.slice(-4)} (len=${clean.length})`;
    };

    if (name === "diagnose_bot_status") {
      const resolved = await resolveTargetForControl(args.botQuery);
      if (resolved.error || !resolved.bot) return resolved.error;
      const targetBot = resolved.bot;
      const allBotsLive = getBots();
      const hasProcess = activeProcesses.has(targetBot.id);
      const hb = lastBotHeartbeat.get(targetBot.id);
      const stderrTail = (lastStderrMessages.get(targetBot.id) || []).slice(-5);
      const recentLogs = getLogs(targetBot.id).slice(-35);
      const cleanToken = String(targetBot.token || "").trim();
      const cleanRoomId = String(targetBot.roomId || "").trim();
      const roomIdValid = /^[a-f0-9]{24}$/i.test(cleanRoomId);

      const sameTokenBots = cleanToken
        ? allBotsLive
            .filter(ob => ob.id !== targetBot.id && String(ob.token || "").trim() === cleanToken)
            .map(ob => ({
              id: ob.id,
              name: ob.realName || ob.bot_name || ob.name,
              status: ob.status,
              isRunning: activeProcesses.has(ob.id)
            }))
        : [];

      let probeResult: { userId?: string; roomName?: string; ownerId?: string; error?: string; skippedReason?: string } | null = null;
      const runLiveProbe = args.runLiveProbe !== false;
      if (runLiveProbe && !hasProcess && cleanToken && roomIdValid) {
        if (sameTokenBots.some(sb => sb.isRunning || sb.status === "Running")) {
          probeResult = { skippedReason: "يوجد بوت آخر يعمل حالياً بنفس التوكن؛ تم تخطي الفحص لتجنب فصل جلسته." };
        } else {
          probeResult = await probeBotSessionMetadataOnce(cleanToken, cleanRoomId);
        }
      }

      const detectedIssues: string[] = [];
      if (!cleanToken) detectedIssues.push("توكن البوت مفقود أو فارغ.");
      else if (cleanToken.length < 24 || /\s/.test(cleanToken)) detectedIssues.push("صيغة توكن البوت تبدو غير صالحة أو تحتوي على مسافات.");
      if (!cleanRoomId) detectedIssues.push("معرف الغرفة مفقود.");
      else if (!roomIdValid) detectedIssues.push(`معرف الغرفة (${cleanRoomId}) لا يطابق صيغة Highrise الصحيحة (24 خانة Hex).`);
      if (targetBot.stoppedByUser || targetBot.status === "Stopped") {
        detectedIssues.push("البوت في حالة إيقاف يدوي (Stopped / stoppedByUser=true) ولن يعمل تلقائياً حتى يتم تشغيله.");
      }
      if (targetBot.errorDetails) detectedIssues.push(`رسالة الخطأ المسجلة: ${targetBot.errorDetails}`);
      if (targetBot.privilegeWarning) detectedIssues.push(`تحذير الصلاحيات: ${targetBot.privilegeWarning}`);
      if (targetBot.visibilityWarning) detectedIssues.push(`تحذير الظهور: ${targetBot.visibilityWarning}`);
      if (sameTokenBots.length > 0) {
        detectedIssues.push(
          `تعارض توكن: نفس التوكن مسجل في بوت آخر (${sameTokenBots.map(b => `${b.name} [${b.status}]`).join("، ")}) مما يسبب طرد Multilogin المتبادل.`
        );
      }
      if (hb?.isStandby) {
        detectedIssues.push(`البوت في وضع الانتظار (Multilogin Standby): ${hb.reason || "يوجد اتصال آخر بنفس التوكن"}`);
      } else if (hasProcess && hb && !hb.connected) {
        detectedIssues.push(`العملية تعمل لكن الاتصال بـ Highrise مفصول حالياً (محاولات إعادة الاتصال: ${hb.reconnectAttempts || 0}${hb.reason ? ` - ${hb.reason}` : ""}).`);
      } else if (targetBot.status === "Running" && !hasProcess) {
        detectedIssues.push("الحالة مسجلة Running لكن عملية النظام غير نشطة حالياً.");
      }
      if (probeResult?.error) {
        detectedIssues.push(`نتيجة اختبار الاتصال الحي مع Highrise: ${probeResult.error}`);
      } else if (probeResult?.userId) {
        detectedIssues.push(`اختبار الاتصال الحي نجح! الحساب: ${probeResult.userId}${probeResult.roomName ? ` | الغرفة: ${probeResult.roomName}` : ""}`);
      }

      return {
        ok: true,
        botId: targetBot.id,
        displayName: targetBot.realName || targetBot.bot_name || targetBot.name,
        status: targetBot.status,
        stoppedByUser: Boolean(targetBot.stoppedByUser),
        hasLiveProcess: hasProcess,
        tokenMasked: maskTokenSafe(cleanToken),
        tokenValidFormat: Boolean(cleanToken && cleanToken.length >= 24 && !/\s/.test(cleanToken)),
        roomId: cleanRoomId,
        roomIdValid,
        roomName: targetBot.roomName || targetBot.room_name || "",
        originalUrl: targetBot.originalUrl || "",
        errorDetails: targetBot.errorDetails || "",
        privilegeWarning: targetBot.privilegeWarning || "",
        visibilityWarning: targetBot.visibilityWarning || "",
        isCustomCode: Boolean(targetBot.isCustomCode),
        heartbeat: hb
          ? {
              connected: hb.connected,
              isBotReady: Boolean(hb.isBotReady),
              isStandby: Boolean(hb.isStandby),
              reconnectAttempts: hb.reconnectAttempts || 0,
              reason: hb.reason || "",
              ageSeconds: Math.round((Date.now() - hb.time) / 1000)
            }
          : null,
        sameTokenConflicts: sameTokenBots,
        liveProbeResult: probeResult,
        stderrTail,
        recentLogsTail: recentLogs,
        diagnosisSummary: detectedIssues
      };
    }

    if (name === "start_bot") {
      const resolved = await resolveTargetForControl(args.botQuery);
      if (resolved.error || !resolved.bot) return resolved.error;
      const targetBot = resolved.bot;
      const cleanToken = String(targetBot.token || "").trim();
      const cleanRoomId = String(targetBot.roomId || "").trim();
      if (!cleanToken) {
        return { ok: false, error: "تعذر تشغيل البوت لأن التوكن فارغ! استخدم update_bot_token_and_or_room لإضافة التوكن أولاً." };
      }
      if (!/^[a-f0-9]{24}$/i.test(cleanRoomId)) {
        return { ok: false, error: `تعذر تشغيل البوت لأن معرف الغرفة (${cleanRoomId || "فارغ"}) غير صالح! حدّث رابط الغرفة أولاً.` };
      }
      if (targetBot.status === "Running" && !targetBot.stoppedByUser && activeProcesses.has(targetBot.id)) {
        const hb = lastBotHeartbeat.get(targetBot.id);
        return {
          ok: true,
          alreadyRunning: true,
          botId: targetBot.id,
          botName: targetBot.realName || targetBot.bot_name || targetBot.name,
          status: targetBot.status,
          connected: Boolean(hb?.connected || hb?.isBotReady)
        };
      }

      mutateBot(targetBot.id, b => {
        b.stoppedByUser = false;
        b.errorDetails = "";
        b.updatedAt = nextMonotonicIso(b.updatedAt);
        return true;
      });
      await flushPendingSupabaseSyncs().catch(() => {});

      restartAttempts.set(targetBot.id, 0);
      startBot(targetBot.id);

      let connected = false;
      let standby = false;
      const waitUntil = Date.now() + 4200;
      while (Date.now() < waitUntil) {
        await new Promise(resolve => setTimeout(resolve, 300));
        const hb = lastBotHeartbeat.get(targetBot.id);
        const cur = getBots().find(b => b.id === targetBot.id);
        if (hb && (hb.connected || hb.isBotReady)) {
          connected = true;
          break;
        }
        if (hb?.isStandby) {
          standby = true;
          break;
        }
        if (cur && cur.status === "Error" && isPermanentBotAuthOrConfigError(cur.errorDetails)) {
          break;
        }
        if (!activeProcesses.has(targetBot.id)) {
          break;
        }
      }

      const fresh = getBots().find(b => b.id === targetBot.id) || targetBot;
      if (staged && staged.bot.id === targetBot.id) staged.bot = fresh;
      await flushPendingSupabaseSyncs().catch(() => {});

      return {
        ok: fresh.status !== "Error",
        started: true,
        botId: fresh.id,
        botName: fresh.realName || fresh.bot_name || fresh.name,
        status: fresh.status,
        connected,
        isStandby: standby,
        errorDetails: fresh.errorDetails || "",
        stderrTail: (lastStderrMessages.get(fresh.id) || []).slice(-3)
      };
    }

    if (name === "stop_bot") {
      const resolved = await resolveTargetForControl(args.botQuery);
      if (resolved.error || !resolved.bot) return resolved.error;
      const targetBot = resolved.bot;

      if (opts.channel !== "web" && opts.deferRestartIfTargetBotId && opts.deferRestartIfTargetBotId === targetBot.id) {
        return {
          ok: false,
          error: "لا يمكن إيقاف هذا البوت نفسه أثناء التحدث معه داخل الغرفة/الخاص؛ يمكنك إيقافه من لوحة التحكم أو طلب إعادة تشغيله."
        };
      }

      const stopped = await stopBot(targetBot.id);
      await flushPendingSupabaseSyncs().catch(() => {});
      const fresh = stopped || getBots().find(b => b.id === targetBot.id) || targetBot;
      if (staged && staged.bot.id === targetBot.id) staged.bot = fresh;

      return {
        ok: true,
        stopped: true,
        botId: fresh.id,
        botName: fresh.realName || fresh.bot_name || fresh.name,
        status: fresh.status,
        stoppedByUser: Boolean(fresh.stoppedByUser),
        reason: args.reason ? String(args.reason).trim() : undefined
      };
    }

    if (name === "restart_bot") {
      const resolved = await resolveTargetForControl(args.botQuery);
      if (resolved.error || !resolved.bot) return resolved.error;
      const targetBot = resolved.bot;

      if (opts.deferRestartIfTargetBotId && opts.deferRestartIfTargetBotId === targetBot.id) {
        pendingSelfRestartFlag = true;
        return {
          ok: true,
          pendingSelfRestart: true,
          botId: targetBot.id,
          botName: targetBot.realName || targetBot.bot_name || targetBot.name,
          message: "سيُعاد تشغيل هذا البوت تلقائياً فور إرسال الرد لك."
        };
      }

      restartAttempts.set(targetBot.id, 0);
      await restartBot(targetBot.id);

      let connected = false;
      const waitUntil = Date.now() + 4200;
      while (Date.now() < waitUntil) {
        await new Promise(resolve => setTimeout(resolve, 300));
        const hb = lastBotHeartbeat.get(targetBot.id);
        if (hb && (hb.connected || hb.isBotReady)) {
          connected = true;
          break;
        }
        const cur = getBots().find(b => b.id === targetBot.id);
        if (cur && cur.status === "Error" && isPermanentBotAuthOrConfigError(cur.errorDetails)) {
          break;
        }
      }

      const fresh = getBots().find(b => b.id === targetBot.id) || targetBot;
      if (staged && staged.bot.id === targetBot.id) staged.bot = fresh;
      await flushPendingSupabaseSyncs().catch(() => {});

      return {
        ok: fresh.status !== "Error",
        restarted: true,
        botId: fresh.id,
        botName: fresh.realName || fresh.bot_name || fresh.name,
        status: fresh.status,
        connected,
        errorDetails: fresh.errorDetails || ""
      };
    }

    if (name === "update_bot_token_and_or_room") {
      const resolved = await resolveTargetForControl(args.botQuery);
      if (resolved.error || !resolved.bot) return resolved.error;
      const targetBot = resolved.bot;

      const rawNewToken = typeof args.newToken === "string" ? args.newToken.trim() : "";
      const rawNewRoom = typeof args.newRoomUrlOrId === "string" ? args.newRoomUrlOrId.trim() : "";
      if (!rawNewToken && !rawNewRoom) {
        return { ok: false, error: "يجب تحديد التوكن الجديد (newToken) أو رابط/معرف الغرفة الجديد (newRoomUrlOrId)." };
      }

      if (rawNewToken) {
        if (rawNewToken.length < 16 || /\s/.test(rawNewToken)) {
          return { ok: false, error: "صيغة التوكن الجديد غير صالحة (تأكد من نسخه كاملاً بدون مسافات)." };
        }
        const liveConflict = getBots().find(
          ob => ob.id !== targetBot.id && String(ob.token || "").trim() === rawNewToken && (ob.status === "Running" || activeProcesses.has(ob.id))
        );
        if (liveConflict) {
          return {
            ok: false,
            error: `هذا التوكن مستخدم حالياً من قِبل بوت نشط آخر (@${liveConflict.realName || liveConflict.bot_name || liveConflict.name}). أوقف ذلك البوت أو استخدم توكناً آخر.`
          };
        }
      }

      let extractedNewRoomId = "";
      let cleanOriginalUrl = "";
      if (rawNewRoom) {
        extractedNewRoomId = extractRoomId(rawNewRoom);
        if (!extractedNewRoomId || !/^[a-f0-9]{24}$/i.test(extractedNewRoomId)) {
          return { ok: false, error: `رابط الغرفة أو المعرف (${rawNewRoom}) غير صالح. يجب أن يحتوي على Room ID صحيح.` };
        }
        cleanOriginalUrl = /^https?:\/\//i.test(rawNewRoom)
          ? rawNewRoom
          : `https://high.rs/room?id=${extractedNewRoomId}`;
      }

      const preBot = getBots().find(b => b.id === targetBot.id) || targetBot;
      const wasRunning = preBot.status === "Running" || activeProcesses.has(preBot.id);
      const shouldRestartAfter = args.restartAfter === true || (args.restartAfter !== false && wasRunning);
      const isSelfTarget = Boolean(opts.deferRestartIfTargetBotId && opts.deferRestartIfTargetBotId === preBot.id);

      await saveBotTjribRevision({
        id: `tjrev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        createdAt: new Date().toISOString(),
        botId: preBot.id,
        botName: preBot.realName || preBot.bot_name || preBot.name,
        requestedBy: opts.requestedBy,
        channel: opts.channel,
        prompt: promptText.slice(0, 300),
        summary: [
          rawNewToken ? "تحديث توكن البوت" : "",
          extractedNewRoomId ? `تغيير الغرفة إلى ${extractedNewRoomId}` : ""
        ].filter(Boolean).join(" • "),
        codeChanged: false,
        dataChanged: false,
        previousIsCustomCode: Boolean(preBot.isCustomCode),
        previousCode: preBot.isCustomCode ? (preBot.code || "") : "__TEMPLATE__",
        previousToken: rawNewToken ? preBot.token : undefined,
        previousRoomId: extractedNewRoomId ? preBot.roomId : undefined,
        previousOriginalUrl: extractedNewRoomId ? preBot.originalUrl : undefined,
        toolsUsed: ["update_bot_token_and_or_room"]
      });

      if (extractedNewRoomId) {
        changingRoomBots.add(preBot.id);
      }
      try {
        if (wasRunning && !isSelfTarget) {
          await stopBot(preBot.id).catch(() => {});
          await new Promise(resolve => setTimeout(resolve, 900));
        }

        const changeIso = nextMonotonicIso(preBot.updatedAt, preBot.roomUpdatedAt, preBot.tokenUpdatedAt);
        mutateBot(preBot.id, botRef => {
          if (rawNewToken) {
            botRef.token = rawNewToken;
            botRef.tokenUpdatedAt = changeIso;
          }
          if (extractedNewRoomId) {
            botRef.roomId = extractedNewRoomId;
            botRef.originalUrl = cleanOriginalUrl;
            botRef.roomName = "";
            botRef.room_name = "";
            botRef.roomUpdatedAt = changeIso;
          }
          botRef.errorDetails = "";
          botRef.stoppedByUser = isSelfTarget ? false : !shouldRestartAfter;
          if (!isSelfTarget) {
            botRef.status = "Stopped";
          }
          botRef.updatedAt = changeIso;
          return true;
        });

        if (extractedNewRoomId) {
          try {
            const cfg = readAuthoritativeBotData(preBot.id);
            if (cfg && typeof cfg === "object") {
              const nextCfg: any = {
                ...cfg,
                room_id: extractedNewRoomId,
                room_link: cleanOriginalUrl
              };
              delete nextCfg.room_name;
              if (cfg.last_position_room_id && cfg.last_position_room_id !== extractedNewRoomId) {
                nextCfg.botHome = null;
                nextCfg.saved_position = null;
                nextCfg.fixed_position = null;
                nextCfg.last_position = null;
              }
              nextCfg.last_position_room_id = extractedNewRoomId;
              writeAuthoritativeBotData(preBot.id, nextCfg, { updateMaster: true });
              syncBotVaultToMaster(preBot.id, true);
            }
          } catch {}
        }

        await flushPendingSupabaseSyncs().catch(() => {});

        if (extractedNewRoomId) {
          await refreshBotIdentityAndRoom(preBot.id, {
            allowLiveProbe: !wasRunning && !isSelfTarget,
            forceRefresh: true
          }).catch(() => {});
          await flushPendingSupabaseSyncs().catch(() => {});
        }

        let connected = false;
        if (isSelfTarget && shouldRestartAfter) {
          pendingSelfRestartFlag = true;
        } else if (shouldRestartAfter) {
          restartAttempts.set(preBot.id, 0);
          startBot(preBot.id);
          const waitUntil = Date.now() + 4500;
          while (Date.now() < waitUntil) {
            await new Promise(resolve => setTimeout(resolve, 300));
            const hb = lastBotHeartbeat.get(preBot.id);
            if (hb && (hb.connected || hb.isBotReady)) {
              connected = true;
              break;
            }
            const cur = getBots().find(b => b.id === preBot.id);
            if (cur && cur.status === "Error" && isPermanentBotAuthOrConfigError(cur.errorDetails)) {
              break;
            }
          }
          await flushPendingSupabaseSyncs().catch(() => {});
        }

        const finalBot = getBots().find(b => b.id === preBot.id) || preBot;
        if (staged && staged.bot.id === finalBot.id) staged.bot = finalBot;

        return {
          ok: finalBot.status !== "Error",
          botId: finalBot.id,
          botName: finalBot.realName || finalBot.bot_name || finalBot.name,
          tokenUpdated: Boolean(rawNewToken),
          tokenMasked: maskTokenSafe(finalBot.token),
          roomUpdated: Boolean(extractedNewRoomId),
          roomId: finalBot.roomId,
          roomName: finalBot.roomName || finalBot.room_name || "",
          originalUrl: finalBot.originalUrl || "",
          status: finalBot.status,
          restarted: Boolean(shouldRestartAfter && !isSelfTarget),
          pendingSelfRestart: Boolean(isSelfTarget && shouldRestartAfter),
          connected,
          errorDetails: finalBot.errorDetails || ""
        };
      } finally {
        if (extractedNewRoomId) {
          changingRoomBots.delete(preBot.id);
        }
      }
    }

    if (!staged) {
      return {
        ok: false,
        error: "لم يتم اختيار بوت بعد! استدعِ select_target_bot أولاً مع اسم البوت المطلوب برمجته."
      };
    }

    if (name === "get_code_outline") {
      const outline = buildCodeOutline(staged.stagedCode);
      return {
        botId: staged.bot.id,
        botName: staged.bot.realName || staged.bot.bot_name || staged.bot.name,
        totalLines: outline.totalLines,
        totalBytes: outline.totalBytes,
        sections: outline.sections,
        commands: outline.commandSymbols
      };
    }

    if (name === "search_bot_code") {
      const query = String(args.query || "").trim();
      const isRegex = Boolean(args.isRegex);
      const maxResults = Math.min(Math.max(Number(args.maxResults) || 20, 1), 40);
      if (!query) return { totalMatchesFound: 0, allMatchingLines: [], matches: [] };

      const lines = staged.stagedCode.split("\n");
      const scanStart = Math.max(1, Number(args.startLine) || 1);
      const scanEnd = Math.min(lines.length, Math.max(scanStart, Number(args.endLine) || lines.length));

      let regex: RegExp | null = null;
      if (isRegex) {
        try {
          regex = new RegExp(query, "i");
        } catch (reErr: any) {
          return { ok: false, error: `Invalid regex: ${reErr?.message}` };
        }
      }
      const queryLower = query.toLowerCase();
      const allHits: Array<{ idx: number; line: number; text: string; inHandler: boolean }> = [];
      for (let i = scanStart - 1; i < scanEnd; i++) {
        const hit = regex ? regex.test(lines[i]) : lines[i].toLowerCase().includes(queryLower);
        if (hit) {
          const lineNum = i + 1;
          allHits.push({
            idx: i,
            line: lineNum,
            text: lines[i].trim().slice(0, 140),
            inHandler: lineNum >= 10720 && lineNum <= 19880
          });
        }
      }

      // Prioritize command handler matches first for detailed snippets so handler lines are never truncated
      const orderedForSnippets = [
        ...allHits.filter(h => h.inHandler),
        ...allHits.filter(h => !h.inHandler)
      ].slice(0, maxResults);

      const matches = orderedForSnippets.map(h => {
        const from = Math.max(0, h.idx - 2);
        const to = Math.min(lines.length - 1, h.idx + 3);
        const snippet: string[] = [];
        for (let j = from; j <= to; j++) {
          snippet.push(`${j + 1}: ${lines[j]}`);
        }
        return { line: h.line, inHandler: h.inHandler, context: snippet.join("\n") };
      });

      return {
        totalMatchesFound: allHits.length,
        totalMatchesReturned: matches.length,
        allMatchingLines: allHits.slice(0, 80).map(h => `L${h.line}${h.inHandler ? " [CMD]" : ""}: ${h.text}`),
        matches
      };
    }

    if (name === "read_code_lines") {
      const lines = staged.stagedCode.split("\n");
      const start = Math.max(1, Number(args.startLine) || 1);
      const requestedEnd = Number(args.endLine) || start + 120;
      const end = Math.min(lines.length, Math.max(start, Math.min(requestedEnd, start + 219)));
      const chunk: string[] = [];
      for (let i = start - 1; i < end; i++) {
        chunk.push(`${i + 1}: ${lines[i]}`);
      }
      return {
        startLine: start,
        endLine: end,
        totalLines: lines.length,
        code: chunk.join("\n")
      };
    }

    if (name === "replace_code_block") {
      const oldCode = String(args.oldCode || "");
      const newCode = String(args.newCode ?? "");
      const note = String(args.changeNote || "تعديل الكود");
      if (!oldCode) {
        return { ok: false, error: "oldCode cannot be empty." };
      }
      const firstIdx = staged.stagedCode.indexOf(oldCode);
      if (firstIdx === -1) {
        return {
          ok: false,
          error: "oldCode was NOT found verbatim in staged code. Read exact lines via read_code_lines and copy exact indentation/whitespace."
        };
      }
      const secondIdx = staged.stagedCode.indexOf(oldCode, firstIdx + oldCode.length);
      if (secondIdx !== -1) {
        return {
          ok: false,
          error: "oldCode matched multiple places. Include more surrounding lines so it matches uniquely."
        };
      }

      const soulTamperMsg = checkSoulAdminCodeTampering(oldCode, newCode);
      if (soulTamperMsg) {
        return { ok: false, error: soulTamperMsg };
      }

      const candidateCode =
        staged.stagedCode.slice(0, firstIdx) +
        newCode +
        staged.stagedCode.slice(firstIdx + oldCode.length);

      const syntax = validateJsSyntax(candidateCode);
      if (!syntax.valid) {
        return {
          ok: false,
          error: `Syntax error at line ${syntax.line || "?"}: ${syntax.error}. Fix your replacement and try again.`
        };
      }

      staged.stagedCode = candidateCode;
      staged.stagedIsCustomCode = true;
      staged.codeChanged = true;
      staged.changeNotes.push(note);
      return {
        ok: true,
        syntaxValid: true,
        totalLines: candidateCode.split("\n").length,
        changeNote: note
      };
    }

    if (name === "insert_new_command_in_handler") {
      const commandCode = String(args.commandCode || "").trim();
      const placement = String(args.placement || "start_of_commands");
      const note = String(args.changeNote || "إضافة أمر/ميزة جديدة");
      if (!commandCode) {
        return { ok: false, error: "commandCode cannot be empty." };
      }
      const soulTamperMsg = checkSoulAdminCodeTampering("", commandCode);
      if (soulTamperMsg) {
        return { ok: false, error: soulTamperMsg };
      }

      let anchor = "";
      let mode: "after" | "before" = "after";

      if (placement === "helper_top_level") {
        anchor = "async function handleIncomingCommand(user, message, isWhisper = false) {";
        mode = "before";
      } else if (placement === "end_of_commands") {
        anchor = "// استكشاف وتشغيل أوامر الرقص المتكررة";
        if (!staged.stagedCode.includes(anchor)) {
          anchor = "const isNumericEmoteReq =";
        }
        mode = "before";
      } else {
        anchor = "const userPerm = getPlayerPermission(user.username, user.id);";
        mode = "after";
      }

      const anchorIdx = staged.stagedCode.indexOf(anchor);
      if (anchorIdx === -1) {
        return {
          ok: false,
          error: `Could not locate placement anchor (${anchor}). Use search_bot_code + replace_code_block directly.`
        };
      }

      const insertAt = mode === "before" ? anchorIdx : anchorIdx + anchor.length;
      const wrappedSnippet = mode === "before"
        ? `\n${commandCode}\n\n`
        : `\n\n  // ✨ [تخصيص ذكاء اصطناعي: ${note.replace(/\*\//g, "")}]\n${commandCode
            .split("\n")
            .map(l => (l.startsWith("  ") || l.trim() === "" ? l : `  ${l}`))
            .join("\n")}\n`;

      const candidateCode =
        staged.stagedCode.slice(0, insertAt) +
        wrappedSnippet +
        staged.stagedCode.slice(insertAt);

      const syntax = validateJsSyntax(candidateCode);
      if (!syntax.valid) {
        return {
          ok: false,
          error: `Syntax error after insertion at line ${syntax.line || "?"}: ${syntax.error}`
        };
      }

      staged.stagedCode = candidateCode;
      staged.stagedIsCustomCode = true;
      staged.codeChanged = true;
      staged.changeNotes.push(note);
      return {
        ok: true,
        syntaxValid: true,
        placement,
        totalLines: candidateCode.split("\n").length,
        changeNote: note
      };
    }

    if (name === "read_bot_memory_and_features") {
      return summarizeBotDataForAi(staged.bot, staged.stagedBotData);
    }

    if (name === "update_bot_memory_or_features") {
      const note = String(args.changeNote || "تحديث إعدادات البوت");
      if (args.botDataPatchJson) {
        try {
          const patch = JSON.parse(String(args.botDataPatchJson));
          if (patch && typeof patch === "object" && !Array.isArray(patch)) {
            const protectedSoulSet = new Set(getAllAllowedSoulAdmins().map(normalizeUsername));
            for (const blockListKey of ["revoked_admins", "auto_kick_list", "jailed_users", "banned_users"]) {
              const candidateObj = patch[blockListKey];
              if (candidateObj && typeof candidateObj === "object") {
                for (const k of Object.keys(candidateObj)) {
                  const ck = normalizeUsername(k);
                  const cu = normalizeUsername((candidateObj[k] && candidateObj[k].username) || "");
                  if (protectedSoulSet.has(ck) || protectedSoulSet.has(cu)) {
                    return {
                      ok: false,
                      error: "ممنوع تماماً المساس برتبة الأدمن الروحي أو إضافته لقوائم الحظر/الطرد/السحب!"
                    };
                  }
                }
              }
            }
            staged.stagedBotData = {
              ...staged.stagedBotData,
              ...patch
            };
            staged.dataChanged = true;
          }
        } catch (err: any) {
          return { ok: false, error: `Invalid botDataPatchJson: ${err?.message}` };
        }
      }
      if (args.featuresPatchJson) {
        try {
          const fPatch = JSON.parse(String(args.featuresPatchJson));
          if (fPatch && typeof fPatch === "object" && !Array.isArray(fPatch)) {
            staged.stagedFeatures = {
              ...staged.stagedFeatures,
              ...fPatch
            };
            staged.dataChanged = true;
          }
        } catch (err: any) {
          return { ok: false, error: `Invalid featuresPatchJson: ${err?.message}` };
        }
      }
      if (typeof args.ownerUsername === "string") {
        staged.stagedOwnerUsername = args.ownerUsername.replace(/^@/, "").trim();
        staged.dataChanged = true;
      }
      staged.changeNotes.push(note);
      return {
        ok: true,
        changeNote: note,
        updatedSummary: summarizeBotDataForAi(
          { ...staged.bot, features: staged.stagedFeatures, ownerUsername: staged.stagedOwnerUsername },
          staged.stagedBotData
        )
      };
    }

    if (name === "change_bot_outfit") {
      const action = String(args.action || "").trim();
      const targetId = staged.bot.id;
      const child = activeProcesses.get(targetId);
      if (!child) {
        return {
          ok: false,
          error: `البوت @${staged.bot.realName || staged.bot.bot_name || staged.bot.name} متوقف حالياً؛ يرجى تشغيله أولاً لتغيير لبسه مباشرة داخل الغرفة.`
        };
      }
      try {
        let ipcRes: any;
        if (action === "apply_preset") {
          const presetId = Number(args.presetId);
          ipcRes = await queryBotIpc(targetId, "apply_outfit_preset", { presetId, silent: true }, 30000);
        } else if (action === "equip_item") {
          ipcRes = await queryBotIpc(targetId, "equip_item", {
            itemUrlOrId: String(args.itemUrlOrId || "").trim(),
            activePalette: args.activePalette !== undefined ? Number(args.activePalette) : undefined,
            silent: true
          }, 18000);
        } else if (action === "unequip_item") {
          ipcRes = await queryBotIpc(targetId, "unequip_item", {
            itemUrlOrId: String(args.itemUrlOrId || "").trim(),
            silent: true
          }, 15000);
        } else if (action === "set_color") {
          ipcRes = await queryBotIpc(targetId, "set_part_color", {
            part: String(args.part || "").trim().toLowerCase(),
            color: String(args.color || "").trim(),
            silent: true
          }, 15000);
        } else if (action === "unequip_all") {
          ipcRes = await queryBotIpc(targetId, "unequip_all", { silent: true }, 15000);
        } else {
          return { ok: false, error: `Unknown change_bot_outfit action: ${action}` };
        }
        if (ipcRes && ipcRes.success && Array.isArray(ipcRes.outfit)) {
          staged.stagedBotData = {
            ...staged.stagedBotData,
            saved_outfit: ipcRes.outfit
          };
          staged.changeNotes.push(String(args.changeNote || `تعديل لبس البوت (${action})`));
        }
        return ipcRes || { success: false, error: "لم يستجب البوت لتحديث اللبس." };
      } catch (err: any) {
        return { ok: false, error: err?.message || "تعذر تنفيذ أمر اللبس." };
      }
    }

    if (name === "reset_bot_code_to_default") {
      staged.stagedCode = getDefaultBotCode();
      staged.stagedIsCustomCode = false;
      staged.codeChanged = true;
      staged.changeNotes.push(String(args.reason || "استعادة القالب الرئيسي للبوت"));
      return {
        ok: true,
        resetToTemplate: true,
        totalLines: staged.stagedCode.split("\n").length
      };
    }

    return { ok: false, error: `Unknown tool: ${name}` };
  };

  try {
    const historyTurns: any[] = Array.isArray(opts.history)
      ? opts.history.slice(-10).map(h => ({
          role: h.role === "model" ? "model" : "user",
          parts: [{ text: String(h.text || "") }]
        }))
      : [];

    const modeInstruction = opts.mode === "preview"
      ? "\n[ملاحظة الوضع الحالي: المستخدم فعّل وضع المعاينة والتحليل فقط. افحص الكود واشرح الخطة دون إجراء تعديلات فعلية ما لم يطلب الفحص فقط.]"
      : "";

    const contents: any[] = [
      ...historyTurns,
      {
        role: "user",
        parts: [{ text: `${promptText}${modeInstruction}` }]
      }
    ];

    const systemInstruction = buildTrainedSystemInstruction(
      preselectedBot,
      opts.channel,
      requesterRole,
      scopedBots
    );
    let finalReplyText = "";

    const sanitizeReplyForChannel = (raw: string): string => {
      const trimmed = String(raw || "").trim();
      if (!trimmed) return "";
      if (opts.channel === "web") return trimmed;
      return trimmed
        .replace(/```[\s\S]*?```/g, m => m.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, ""))
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/^\s*[-*]\s+/gm, "• ")
        .trim();
    };

    const isTransientCapacityError = (err: any): boolean => {
      const msg = String(err?.message || err || "").toLowerCase();
      return (
        msg.includes("503") ||
        msg.includes("unavailable") ||
        msg.includes("high demand") ||
        msg.includes("overloaded") ||
        msg.includes("temporarily") ||
        msg.includes("resource_exhausted") ||
        msg.includes("429") ||
        msg.includes("500") ||
        msg.includes("502") ||
        msg.includes("504") ||
        msg.includes("internal") ||
        msg.includes("econnreset") ||
        msg.includes("etimedout") ||
        msg.includes("fetch failed")
      );
    };

    const generateContentResilient = async (
      reqContents: any[],
      options: { disableTools?: boolean; thinking?: ThinkingLevel } = {}
    ) => {
      const primaryThinking = options.thinking ?? ThinkingLevel.MEDIUM;
      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
        { model: "gemini-4-hydrogen", thinkingLevel: primaryThinking, delayMs: 0 },
        { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW, delayMs: 1100 },
        { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MEDIUM, delayMs: 1400 }
      ];
      let lastErr: any;
      for (let i = 0; i < attempts.length; i++) {
        const attempt = attempts[i];
        if (attempt.delayMs > 0) {
          await new Promise(resolve => setTimeout(resolve, attempt.delayMs));
        }
        try {
          const config: any = {
            systemInstruction,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel }
          };
          if (!options.disableTools) {
            config.tools = [{ functionDeclarations: TOOL_DECLARATIONS }];
          }
          return await ai.models.generateContent({
            model: attempt.model,
            contents: reqContents,
            config
          });
        } catch (err: any) {
          lastErr = err;
          if (!isTransientCapacityError(err)) {
            throw err;
          }
          console.warn(
            `⚠️ [TjribArchitect] Transient AI error on ${attempt.model} (attempt ${i + 1}/${attempts.length}):`,
            String(err?.message || err).slice(0, 180)
          );
        }
      }
      throw lastErr;
    };

    let lastStepHadToolCalls = false;
    const MAX_STEPS = 14;
    for (let step = 0; step < MAX_STEPS; step++) {
      const response = await generateContentResilient(contents);

      const modelContent = response.candidates?.[0]?.content;
      const calls = response.functionCalls;

      if (calls && calls.length > 0 && modelContent) {
        lastStepHadToolCalls = true;
        contents.push(modelContent);
        const fnResponseParts: any[] = [];

        for (const call of calls) {
          const toolName = String(call.name || "");
          // If in preview mode, block mutating code/data writes cleanly so preview never modifies live bots
          let toolResult: any;
          if (
            opts.mode === "preview" &&
            [
              "replace_code_block",
              "insert_new_command_in_handler",
              "update_bot_memory_or_features",
              "reset_bot_code_to_default",
              "restore_last_revision",
              "start_bot",
              "stop_bot",
              "restart_bot",
              "update_bot_token_and_or_room"
            ].includes(toolName)
          ) {
            toolResult = {
              ok: false,
              previewModeOnly: true,
              message: "النظام في وضع المعاينة فقط الآن؛ تم إيقاف التعديل الفعلي واشرح للمستخدم ما سيتم تطبيقه عند التفعيل المباشر."
            };
          } else {
            toolResult = await executeToolCall(toolName, (call.args as Record<string, any>) || {});
          }

          fnResponseParts.push({
            functionResponse: {
              id: call.id,
              name: toolName,
              response: toolResult
            }
          });
        }

        contents.push({
          role: "user",
          parts: fnResponseParts
        });
        continue;
      }

      lastStepHadToolCalls = false;
      finalReplyText = (response.text || "").trim();
      break;
    }

    if (!finalReplyText && (lastStepHadToolCalls || (staged && (staged.codeChanged || staged.dataChanged)))) {
      try {
        const summaryPrompt =
          staged && (staged.codeChanged || staged.dataChanged)
            ? `لخّص للمستخدم بالعربية بشكل واضح ومباشر (دون Markdown) التعديلات التي نفذتها على البوت @${staged.bot.realName || staged.bot.bot_name || staged.bot.name}: ${staged.changeNotes.join(" • ")}.`
            : "قدّم رداً عربياً نهائياً واضحاً ومباشراً للمستخدم بناءً على ما قمت بفحصه وتنفيذه للتو (دون استدعاء أدوات ودون Markdown).";
        contents.push({ role: "user", parts: [{ text: summaryPrompt }] });
        const summaryRes = await generateContentResilient(contents, {
          disableTools: true,
          thinking: ThinkingLevel.LOW
        });
        finalReplyText = (summaryRes.text || "").trim();
      } catch {}
    }

    if (!finalReplyText) {
      if (staged && (staged.codeChanged || staged.dataChanged)) {
        const targetLabel = staged.bot.realName || staged.bot.bot_name || staged.bot.name;
        const notesList = staged.changeNotes.length > 0
          ? staged.changeNotes.map(n => `• ${n}`).join("\n")
          : "• تم تطبيق التعديلات البرمجية المطلوبة بنجاح.";
        finalReplyText = `تم تحديث البوت @${targetLabel} (${staged.bot.id}) بنجاح:\n${notesList}`;
      } else if (restoredRevisionNote) {
        finalReplyText = restoredRevisionNote;
      } else {
        finalReplyText = "تم فحص طلبك، يرجى توضيح التعديل المطلوب واسم البوت ليتم تطبيقه فوراً.";
      }
    }

    finalReplyText = sanitizeReplyForChannel(finalReplyText);

    // Commit staged edits if in apply mode and something changed
    let applied = false;
    let restarted = false;
    let revisionId: string | undefined;

    if (opts.mode !== "preview" && staged && (staged.codeChanged || staged.dataChanged)) {
      if (staged.codeChanged && staged.stagedIsCustomCode) {
        const finalSyntax = validateJsSyntax(staged.stagedCode);
        if (!finalSyntax.valid) {
          throw new Error(`فشل التحقق النهائي من صحة الكود: ${finalSyntax.error}`);
        }
      }

      const targetId = staged.bot.id;
      const targetDisplay = staged.bot.realName || staged.bot.bot_name || staged.bot.name;
      const revSummary = staged.changeNotes.join(" • ") || promptText.slice(0, 120);

      revisionId = `tjrev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      await saveBotTjribRevision({
        id: revisionId,
        createdAt: new Date().toISOString(),
        botId: targetId,
        botName: targetDisplay,
        requestedBy: opts.requestedBy,
        channel: opts.channel,
        prompt: promptText,
        summary: revSummary,
        codeChanged: staged.codeChanged,
        dataChanged: staged.dataChanged,
        previousIsCustomCode: staged.originalIsCustomCode,
        previousCode: staged.originalCode,
        previousBotData: staged.dataChanged ? staged.originalBotData : undefined,
        previousFeatures: staged.originalFeatures,
        previousOwnerUsername: staged.originalOwnerUsername,
        newCodeLines: staged.stagedCode.split("\n").length,
        toolsUsed: Array.from(new Set(toolsUsed))
      });

      const preLiveBot = getBots().find(b => b.id === targetId);
      if (preLiveBot) {
        const wasRunning = preLiveBot.status === "Running" || activeProcesses.has(targetId);

        if (staged.dataChanged) {
          writeAuthoritativeBotData(targetId, staged.stagedBotData, { updateMaster: true });
          syncBotVaultToMaster(targetId, true);
        }

        mutateBot(targetId, liveBot => {
          if (staged.codeChanged) {
            liveBot.isCustomCode = staged.stagedIsCustomCode;
            liveBot.code = staged.stagedIsCustomCode ? staged.stagedCode : "";
            liveBot.features = {
              ...(liveBot.features || staged.stagedFeatures || {}),
              quickProgAlongside: true
            };
          }
          if (staged.dataChanged) {
            liveBot.features = {
              ...(staged.stagedFeatures || liveBot.features || {}),
              quickProgAlongside: true
            };
            liveBot.ownerUsername = staged.stagedOwnerUsername;
          }
          liveBot.updatedAt = nextMonotonicIso(liveBot.updatedAt);
          return true;
        });

        await flushPendingSupabaseSyncs().catch(() => {});
        applied = true;

        const cfg = getBotTjribConfig();
        const shouldAutoRestart = cfg.autoRestartModifiedBot !== false && wasRunning;
        const deferSelf = Boolean(
          shouldAutoRestart &&
          opts.deferRestartIfTargetBotId &&
          opts.deferRestartIfTargetBotId === targetId
        );

        if (shouldAutoRestart && !deferSelf) {
          restartAttempts.set(targetId, 0);
          await restartBot(targetId).catch(() => {
            startBot(targetId);
          });
          restarted = true;
        } else if (deferSelf) {
          pendingSelfRestartFlag = true;
        }
      }
    }

    const finalTargetName = staged
      ? (staged.bot.realName || staged.bot.bot_name || staged.bot.name)
      : undefined;

    appendBotTjribLog({
      channel: opts.channel,
      username: opts.requestedBy,
      userId: opts.requestedByUserId,
      authorized: true,
      status: opts.mode === "preview" ? "preview" : "executed",
      targetBotId: staged?.bot.id,
      targetBotName: finalTargetName,
      prompt: promptText,
      replyPreview: finalReplyText.slice(0, 320),
      revisionId
    });

    return {
      ok: true,
      reply: finalReplyText,
      employeeGreeting,
      employeeBotsFooter,
      targetBotId: staged?.bot.id,
      targetBotName: finalTargetName,
      codeChanged: Boolean(staged?.codeChanged),
      dataChanged: Boolean(staged?.dataChanged),
      applied,
      restarted,
      pendingSelfRestart: pendingSelfRestartFlag,
      revisionId,
      toolsUsed: Array.from(new Set(toolsUsed)),
      changedSummary: staged?.changeNotes.join(" • ") || undefined
    };
  } catch (err: any) {
    const rawMsg = String(err?.message || err || "Unknown AI error");
    let friendlyError = rawMsg;
    if (rawMsg.includes("PERMISSION_DENIED") || rawMsg.includes("API_KEY_INVALID") || rawMsg.includes("403") || rawMsg.includes("400")) {
      friendlyError = "مفتاح Gemini API غير صالح أو يفتقد الصلاحيات. يرجى التحقق من GEMINI_API_KEY في لوحة Secrets.";
    } else if (rawMsg.includes("503") || rawMsg.includes("UNAVAILABLE") || rawMsg.toLowerCase().includes("high demand") || rawMsg.toLowerCase().includes("overloaded")) {
      friendlyError = "خوادم الذكاء الاصطناعي تواجه ضغطاً مؤقتاً حالياً (503). يرجى إعادة المحاولة بعد ثوانٍ قليلة.";
    } else if (rawMsg.includes("RESOURCE_EXHAUSTED") || rawMsg.includes("429")) {
      friendlyError = "تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي، يرجى المحاولة بعد لحظات.";
    } else if (rawMsg.includes("NOT_FOUND") || rawMsg.includes("404")) {
      friendlyError = "النموذج المحدد غير متاح حالياً في الواجهة البرمجية.";
    } else if (rawMsg.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(rawMsg);
        if (parsed?.error?.message) {
          friendlyError = String(parsed.error.message);
        }
      } catch {}
    }

    appendBotTjribLog({
      channel: opts.channel,
      username: opts.requestedBy,
      userId: opts.requestedByUserId,
      authorized: true,
      status: "error",
      targetBotId: staged?.bot.id || preselectedBot?.id,
      targetBotName: staged
        ? (staged.bot.realName || staged.bot.bot_name || staged.bot.name)
        : (preselectedBot ? (preselectedBot.realName || preselectedBot.bot_name || preselectedBot.name) : undefined),
      prompt: promptText,
      replyPreview: friendlyError
    });

    return {
      ok: false,
      reply: `❌ تعذر تنفيذ الطلب: ${friendlyError}`,
      employeeGreeting,
      employeeBotsFooter,
      codeChanged: false,
      dataChanged: false,
      applied: false,
      restarted: false,
      toolsUsed: Array.from(new Set(toolsUsed)),
      error: friendlyError
    };
  }
}

export function readTargetBotCodeStats(botId: string): {
  found: boolean;
  isCustomCode: boolean;
  totalLines: number;
  previewTail: string;
  outline?: ArchitectureIndexSummary;
} {
  const bot = getBots().find(b => b.id === botId);
  if (!bot) {
    return { found: false, isCustomCode: false, totalLines: 0, previewTail: "" };
  }
  const resolvedCode = bot.isCustomCode ? (bot.code || readCustomBotCode(bot.id)) : "";
  const isCustom = Boolean(bot.isCustomCode && resolvedCode);
  const code = isCustom ? resolvedCode : getDefaultBotCode();
  const lines = code.split("\n");
  return {
    found: true,
    isCustomCode: isCustom,
    totalLines: lines.length,
    previewTail: lines.slice(-60).join("\n"),
    outline: buildCodeOutline(code)
  };
}
