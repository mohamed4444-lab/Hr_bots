import fs from "fs";
import path from "path";
import { DATA_DIR } from "./storage.js";
import { scheduleSupabaseSyncKv } from "./supabaseSync.js";

export interface BotMakerConfig {
  welcomeMessageEnabled: boolean;
  welcomeMessage: string;
  successMessage: string;
  failMessage: string;
  alreadyCreatedMessage: string;
  duplicateTokenMessage: string;
  roomAlreadyHasBotMessage: string;
  processingMessage: string;
  processingMessageEnabled: boolean;
  commandsDmEnabled: boolean;
  allowDirectUnlabeledFormat: boolean;
  allowLabeledFlexibleFormat: boolean;
  allowFusedTokenUrlFormat: boolean;
  enforceOneBotPerUser: boolean;
  autoStartCreatedBot: boolean;
  updatedAt?: string;
}

export const BOT_MAKER_CONFIG_FILE = path.join(DATA_DIR, "bot_maker_config.json");
export const BOT_MAKER_CONFIG_BACKUP_FILE = path.join(DATA_DIR, "bot_maker_config.json.backup");
export const BOT_MAKER_CONFIG_HISTORY_FILE = path.join(DATA_DIR, "bot_maker_config_history.json");

export interface BotMakerConfigHistoryEntry {
  id: string;
  savedAt: string;
  reason: string;
  changedKeys: string[];
  config: BotMakerConfig;
}

export const DEFAULT_BOT_MAKER_CONFIG: BotMakerConfig = {
  welcomeMessageEnabled: true,
  welcomeMessage:
    "<#FFD700>أهْلًا بِڪ في صَانِع البُوتَات 👑\n\n" +
    "<#FFFFFF>• الخُطوة الأولى: أنشئ بوتًا من هنا:\n" +
    "<#87CEFA>https://create.highrise.game/dashboard/credentials/api-keys\n\n" +
    "<#FFFFFF>• الخُطوة الثانية: انسخ Token البوت.\n" +
    "• الخُطوة الثالثة: انسخ رابط الغُرفة أو ID الخاص بها.\n\n" +
    "<#FFD700>✦ أرسل الأمر التالي في رسالة واحدة:\n\n" +
    "<#87CEFA>Token:\n" +
    "<#FFFFFF>(توڪن البوت)\n\n" +
    "<#87CEFA>id:\n" +
    "<#FFFFFF>(رابط الغُرفة أو ID)\n\n" +
    "<#FFD700>👑 ملاحظات مهمة:\n" +
    "<#FFFFFF>• سيخبرك البوت هل تم الاتصال بنجاح أم لا.\n" +
    "• البوت قيد التطوير وقد تحدث بعض الأخطاء.\n" +
    "• يُسمح بإنشاء بوت واحد فقط لكل مستخدم.\n" +
    "• للدعم: أرسل Gold إلى @BOT_MAKER555",
  successMessage: "<#00FF00>✓ تم الاتصال بالبوت بنجاح!",
  failMessage:
    "<#FF6B6B>✖ فشل الاتصال بالبوت!\n" +
    "<#FFFFFF>يرجى التواصل مع @XZRZo_oBANX للحصول على المساعدة.",
  alreadyCreatedMessage:
    "<#D3D3D3>✖ لا يمكنك الحصول على بوت آخر، لقد حصلت بالفعل على بوت.",
  duplicateTokenMessage:
    "<#FF6B6B>✖ فشل الاتصال بالبوت!\n" +
    "<#FFFFFF>يرجى التواصل مع @XZRZo_oBANX للحصول على المساعدة .",
  roomAlreadyHasBotMessage:
    "<#FFFFFF>عذرًا <#E6F7FF>لكن <#CCF0FF>الغرفة <#B3E8FF>بالفعل <#99E0FF>فيها <#80D8FF>بوت <#66D0FF>من <#4DC8FF>نظامنا، <#33C0FF>لا <#1AB8FF>يمكن <#FFFFFF>إنشاء <#E6F7FF>بوتك <#CCF0FF>فيها! ⚙️",
  processingMessage: "<#87CEFA>⏳ جاري التحقق من التوكن والغرفة والاتصال بالبوت...",
  processingMessageEnabled: false,
  commandsDmEnabled: true,
  allowDirectUnlabeledFormat: true,
  allowLabeledFlexibleFormat: true,
  allowFusedTokenUrlFormat: true,
  enforceOneBotPerUser: true,
  autoStartCreatedBot: true,
};

function sanitizeConfig(raw: any): BotMakerConfig {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    welcomeMessageEnabled: typeof src.welcomeMessageEnabled === "boolean"
      ? src.welcomeMessageEnabled
      : DEFAULT_BOT_MAKER_CONFIG.welcomeMessageEnabled,
    welcomeMessage: typeof src.welcomeMessage === "string" && src.welcomeMessage.trim().length > 0
      ? src.welcomeMessage
      : DEFAULT_BOT_MAKER_CONFIG.welcomeMessage,
    successMessage: typeof src.successMessage === "string" && src.successMessage.trim().length > 0
      ? src.successMessage
      : DEFAULT_BOT_MAKER_CONFIG.successMessage,
    failMessage: typeof src.failMessage === "string" && src.failMessage.trim().length > 0
      ? src.failMessage
      : DEFAULT_BOT_MAKER_CONFIG.failMessage,
    alreadyCreatedMessage: typeof src.alreadyCreatedMessage === "string" && src.alreadyCreatedMessage.trim().length > 0
      ? src.alreadyCreatedMessage
      : DEFAULT_BOT_MAKER_CONFIG.alreadyCreatedMessage,
    duplicateTokenMessage: typeof src.duplicateTokenMessage === "string" && src.duplicateTokenMessage.trim().length > 0
      ? src.duplicateTokenMessage
      : DEFAULT_BOT_MAKER_CONFIG.duplicateTokenMessage,
    roomAlreadyHasBotMessage: typeof src.roomAlreadyHasBotMessage === "string" && src.roomAlreadyHasBotMessage.trim().length > 0
      ? src.roomAlreadyHasBotMessage
      : DEFAULT_BOT_MAKER_CONFIG.roomAlreadyHasBotMessage,
    processingMessage: typeof src.processingMessage === "string"
      ? src.processingMessage
      : DEFAULT_BOT_MAKER_CONFIG.processingMessage,
    processingMessageEnabled: typeof src.processingMessageEnabled === "boolean"
      ? src.processingMessageEnabled
      : DEFAULT_BOT_MAKER_CONFIG.processingMessageEnabled,
    commandsDmEnabled: typeof src.commandsDmEnabled === "boolean"
      ? src.commandsDmEnabled
      : DEFAULT_BOT_MAKER_CONFIG.commandsDmEnabled,
    allowDirectUnlabeledFormat: typeof src.allowDirectUnlabeledFormat === "boolean"
      ? src.allowDirectUnlabeledFormat
      : DEFAULT_BOT_MAKER_CONFIG.allowDirectUnlabeledFormat,
    allowLabeledFlexibleFormat: typeof src.allowLabeledFlexibleFormat === "boolean"
      ? src.allowLabeledFlexibleFormat
      : DEFAULT_BOT_MAKER_CONFIG.allowLabeledFlexibleFormat,
    allowFusedTokenUrlFormat: typeof src.allowFusedTokenUrlFormat === "boolean"
      ? src.allowFusedTokenUrlFormat
      : DEFAULT_BOT_MAKER_CONFIG.allowFusedTokenUrlFormat,
    enforceOneBotPerUser: typeof src.enforceOneBotPerUser === "boolean"
      ? src.enforceOneBotPerUser
      : DEFAULT_BOT_MAKER_CONFIG.enforceOneBotPerUser,
    autoStartCreatedBot: typeof src.autoStartCreatedBot === "boolean"
      ? src.autoStartCreatedBot
      : DEFAULT_BOT_MAKER_CONFIG.autoStartCreatedBot,
    updatedAt: typeof src.updatedAt === "string" ? src.updatedAt : undefined,
  };
}

function writeConfigFiles(config: BotMakerConfig): void {
  const serialized = JSON.stringify(config, null, 2);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${BOT_MAKER_CONFIG_FILE}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpFile, serialized, "utf8");
    fs.renameSync(tmpFile, BOT_MAKER_CONFIG_FILE);
  } catch (e) {
    try {
      fs.writeFileSync(BOT_MAKER_CONFIG_FILE, serialized, "utf8");
    } catch (err) {}
  }
  try {
    fs.writeFileSync(BOT_MAKER_CONFIG_BACKUP_FILE, serialized, "utf8");
  } catch (e) {}
}

export function getBotMakerConfigHistory(): BotMakerConfigHistoryEntry[] {
  try {
    if (fs.existsSync(BOT_MAKER_CONFIG_HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BOT_MAKER_CONFIG_HISTORY_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        return parsed
          .filter(item => item && typeof item === "object" && item.config)
          .map(item => ({
            id: String(item.id || `h_${Date.now()}`),
            savedAt: String(item.savedAt || new Date().toISOString()),
            reason: String(item.reason || "manual_save"),
            changedKeys: Array.isArray(item.changedKeys) ? item.changedKeys.map(String) : [],
            config: sanitizeConfig(item.config)
          }));
      }
    }
  } catch {}
  return [];
}

function writeHistoryFiles(entries: BotMakerConfigHistoryEntry[]): void {
  const trimmed = entries.slice(0, 30);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${BOT_MAKER_CONFIG_HISTORY_FILE}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpFile, JSON.stringify(trimmed, null, 2), "utf8");
    fs.renameSync(tmpFile, BOT_MAKER_CONFIG_HISTORY_FILE);
  } catch {
    try {
      fs.writeFileSync(BOT_MAKER_CONFIG_HISTORY_FILE, JSON.stringify(trimmed, null, 2), "utf8");
    } catch {}
  }
  scheduleSupabaseSyncKv("bot_maker_config_history", trimmed);
}

function recordConfigSnapshot(prevConfig: BotMakerConfig, nextConfig: BotMakerConfig, reason: string): void {
  const keys = Object.keys(DEFAULT_BOT_MAKER_CONFIG) as (keyof BotMakerConfig)[];
  const changedKeys = keys.filter(k => prevConfig[k] !== nextConfig[k]);
  if (changedKeys.length === 0 && reason !== "reset_all") return;

  const history = getBotMakerConfigHistory();
  const entry: BotMakerConfigHistoryEntry = {
    id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    savedAt: new Date().toISOString(),
    reason,
    changedKeys: changedKeys.map(String),
    config: sanitizeConfig(prevConfig)
  };

  // Avoid duplicate identical back-to-back snapshots
  const top = history[0];
  if (top) {
    const identical = keys.every(k => top.config[k] === entry.config[k]);
    if (identical) return;
  }

  writeHistoryFiles([entry, ...history]);
}

export function getBotMakerConfig(): BotMakerConfig {
  for (const candidate of [BOT_MAKER_CONFIG_FILE, BOT_MAKER_CONFIG_BACKUP_FILE]) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
        const cfg = sanitizeConfig(parsed);
        if (candidate === BOT_MAKER_CONFIG_BACKUP_FILE && !fs.existsSync(BOT_MAKER_CONFIG_FILE)) {
          writeConfigFiles(cfg);
        }
        return cfg;
      } catch (e) {}
    }
  }
  const history = getBotMakerConfigHistory();
  if (history.length > 0 && history[0]?.config) {
    const recovered = sanitizeConfig(history[0].config);
    writeConfigFiles(recovered);
    return recovered;
  }
  const initial = { ...DEFAULT_BOT_MAKER_CONFIG };
  writeConfigFiles(initial);
  return initial;
}

export function saveBotMakerConfig(partial: Partial<BotMakerConfig>): BotMakerConfig {
  const current = getBotMakerConfig();
  const merged = sanitizeConfig({
    ...current,
    ...partial,
    updatedAt: new Date().toISOString()
  });
  recordConfigSnapshot(current, merged, "manual_save");
  writeConfigFiles(merged);
  scheduleSupabaseSyncKv("bot_maker_config", merged);
  return merged;
}

export function resetBotMakerConfig(fieldKey?: keyof BotMakerConfig): BotMakerConfig {
  if (fieldKey && fieldKey in DEFAULT_BOT_MAKER_CONFIG) {
    return saveBotMakerConfig({
      [fieldKey]: DEFAULT_BOT_MAKER_CONFIG[fieldKey]
    } as Partial<BotMakerConfig>);
  }
  const current = getBotMakerConfig();
  const reset = sanitizeConfig({
    ...DEFAULT_BOT_MAKER_CONFIG,
    updatedAt: new Date().toISOString()
  });
  recordConfigSnapshot(current, reset, "reset_all");
  writeConfigFiles(reset);
  scheduleSupabaseSyncKv("bot_maker_config", reset);
  return reset;
}

export function restoreBotMakerConfigVersion(historyId: string): BotMakerConfig | null {
  const cleanId = String(historyId || "").trim();
  if (!cleanId) return null;
  const history = getBotMakerConfigHistory();
  const match = history.find(h => h.id === cleanId);
  if (!match) return null;

  const current = getBotMakerConfig();
  const restored = sanitizeConfig({
    ...match.config,
    updatedAt: new Date().toISOString()
  });
  recordConfigSnapshot(current, restored, "restore_history");
  writeConfigFiles(restored);
  scheduleSupabaseSyncKv("bot_maker_config", restored);
  return restored;
}
