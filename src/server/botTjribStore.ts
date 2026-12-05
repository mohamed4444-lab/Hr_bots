import fs from "fs";
import path from "path";
import { DATA_DIR } from "./storage.js";
import { isBotMakerEmployee } from "./botMakerAccess.js";
import { normalizeUsername, TRUE_SOUL_ADMIN_USERNAMES } from "./botCreator.js";
import { pushKvImmediate, scheduleSupabaseSyncKv } from "./supabaseSync.js";

export const BOT_TJRIB_USERNAME = "bot_tjrib55";
export const BOT_ADMIN_USERNAME = "bot_admin0000";
export const BOT_TJRIB_HANDLES = [BOT_TJRIB_USERNAME, BOT_ADMIN_USERNAME];
export const BOT_TJRIB_DEFAULT_ID = "s54x3h5xb";
export const BOT_TJRIB_DEFAULT_USER_ID = "6b07e7d89adba63472988038";
export const TJRIB_UNAUTHORIZED_REPLY =
  "<#FFFFFF>عذرًا <#F2E6D5>هذا <#E6D2B8>بوت <#D9C3A5>الموظفين <#BFA58A>والإدارة <#A68B72>فقط، <#BFA58A>الخاص <#D9C3A5>بنظام <#E6D2B8>@BOT_MAKER555، <#F2E6D5>لا <#FFFFFF>يمكننا <#F2E6D5>مساعدتك <#E6D2B8>أيها <#D9C3A5>المستخدم 👑";
export const BOT_TJRIB_CONFIG_FILE = path.join(DATA_DIR, "bot_tjrib_config.json");
export const BOT_TJRIB_CONFIG_BACKUP_FILE = path.join(DATA_DIR, "bot_tjrib_config.json.backup");
export const BOT_TJRIB_REVISIONS_FILE = path.join(DATA_DIR, "bot_tjrib_revisions.json");
export const BOT_TJRIB_LOGS_FILE = path.join(DATA_DIR, "bot_tjrib_logs.json");

export interface BotTjribConfig {
  architectBotId: string;
  architectBotUserId: string;
  extraSoulAdmins: string[];
  respondInRoomChat: boolean;
  respondInWhisper: boolean;
  respondInDm: boolean;
  autoRestartModifiedBot: boolean;
  customTrainingNotes: string;
  updatedAt?: string;
}

export interface BotTjribRevision {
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
  previousCode: string; // "__TEMPLATE__" when !previousIsCustomCode
  previousBotData?: any;
  previousFeatures?: any;
  previousOwnerUsername?: string;
  previousToken?: string;
  previousRoomId?: string;
  previousOriginalUrl?: string;
  newCodeLines?: number;
  toolsUsed: string[];
  reverted?: boolean;
  revertedAt?: string;
}

export interface BotTjribActivityLog {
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

export const DEFAULT_BOT_TJRIB_CONFIG: BotTjribConfig = {
  architectBotId: BOT_TJRIB_DEFAULT_ID,
  architectBotUserId: BOT_TJRIB_DEFAULT_USER_ID,
  extraSoulAdmins: [],
  respondInRoomChat: true,
  respondInWhisper: true,
  respondInDm: true,
  autoRestartModifiedBot: true,
  customTrainingNotes: ""
};

function sanitizeConfig(raw: any): BotTjribConfig {
  const src = raw && typeof raw === "object" ? raw : {};
  const rawExtras: any[] = Array.isArray(src.extraSoulAdmins) ? src.extraSoulAdmins : [];
  const cleanedExtras = Array.from(
    new Set(
      rawExtras
        .map(v => normalizeUsername(String(v || "")))
        .filter(v => v && !(TRUE_SOUL_ADMIN_USERNAMES as readonly string[]).includes(v))
    )
  );
  const architectBotId =
    typeof src.architectBotId === "string" && src.architectBotId.trim()
      ? src.architectBotId.trim()
      : BOT_TJRIB_DEFAULT_ID;
  const architectBotUserId =
    typeof src.architectBotUserId === "string" && src.architectBotUserId.trim()
      ? src.architectBotUserId.trim()
      : BOT_TJRIB_DEFAULT_USER_ID;
  return {
    architectBotId,
    architectBotUserId,
    extraSoulAdmins: cleanedExtras,
    respondInRoomChat: typeof src.respondInRoomChat === "boolean" ? src.respondInRoomChat : true,
    respondInWhisper: typeof src.respondInWhisper === "boolean" ? src.respondInWhisper : true,
    respondInDm: typeof src.respondInDm === "boolean" ? src.respondInDm : true,
    autoRestartModifiedBot: typeof src.autoRestartModifiedBot === "boolean" ? src.autoRestartModifiedBot : true,
    customTrainingNotes: typeof src.customTrainingNotes === "string" ? src.customTrainingNotes : "",
    updatedAt: typeof src.updatedAt === "string" ? src.updatedAt : undefined
  };
}

function writeJsonAtomic(filePath: string, data: any, backupPath?: string): void {
  const serialized = JSON.stringify(data, null, 2);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmp, serialized, "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    try {
      fs.writeFileSync(filePath, serialized, "utf8");
    } catch {}
  }
  if (backupPath) {
    try {
      fs.writeFileSync(backupPath, serialized, "utf8");
    } catch {}
  }
}

export function getBotTjribConfig(): BotTjribConfig {
  for (const file of [BOT_TJRIB_CONFIG_FILE, BOT_TJRIB_CONFIG_BACKUP_FILE]) {
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
        const cfg = sanitizeConfig(parsed);
        if (file === BOT_TJRIB_CONFIG_BACKUP_FILE && !fs.existsSync(BOT_TJRIB_CONFIG_FILE)) {
          writeJsonAtomic(BOT_TJRIB_CONFIG_FILE, cfg, BOT_TJRIB_CONFIG_BACKUP_FILE);
        }
        return cfg;
      } catch {}
    }
  }
  const initial = { ...DEFAULT_BOT_TJRIB_CONFIG };
  writeJsonAtomic(BOT_TJRIB_CONFIG_FILE, initial, BOT_TJRIB_CONFIG_BACKUP_FILE);
  return initial;
}

export async function saveBotTjribConfig(partial: Partial<BotTjribConfig>): Promise<BotTjribConfig> {
  const current = getBotTjribConfig();
  const next = sanitizeConfig({
    ...current,
    ...partial,
    updatedAt: new Date().toISOString()
  });
  writeJsonAtomic(BOT_TJRIB_CONFIG_FILE, next, BOT_TJRIB_CONFIG_BACKUP_FILE);
  await pushKvImmediate("bot_tjrib_config", next).catch(() => {
    scheduleSupabaseSyncKv("bot_tjrib_config", next);
  });
  return next;
}

export function getAllAllowedSoulAdmins(): string[] {
  const cfg = getBotTjribConfig();
  return Array.from(new Set([...TRUE_SOUL_ADMIN_USERNAMES, ...cfg.extraSoulAdmins]));
}

export function isStrictlySoulAdminForTjrib(username?: string | null): boolean {
  const clean = normalizeUsername(username);
  if (!clean) return false;
  return getAllAllowedSoulAdmins().includes(clean);
}

export function getTjribRequesterRole(
  userId?: string | null,
  username?: string | null
): "soul_admin" | "employee" | "unauthorized" {
  if (isStrictlySoulAdminForTjrib(username)) return "soul_admin";
  if (isBotMakerEmployee(userId, username)) return "employee";
  return "unauthorized";
}

export function isBotTjribIdentity(
  bot?: { id?: string; botUserId?: string; realName?: string; bot_name?: string; name?: string } | null
): boolean {
  if (!bot) return false;
  const cfg = getBotTjribConfig();
  if (bot.id && (bot.id === cfg.architectBotId || bot.id === BOT_TJRIB_DEFAULT_ID)) {
    return true;
  }
  if (bot.botUserId && (bot.botUserId === cfg.architectBotUserId || bot.botUserId === BOT_TJRIB_DEFAULT_USER_ID)) {
    return true;
  }
  const candidates = [bot.realName, bot.bot_name, bot.name];
  return candidates.some(c => typeof c === "string" && BOT_TJRIB_HANDLES.includes(normalizeUsername(c)));
}

export function getBotTjribRevisions(): BotTjribRevision[] {
  try {
    if (fs.existsSync(BOT_TJRIB_REVISIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BOT_TJRIB_REVISIONS_FILE, "utf8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export async function saveBotTjribRevision(entry: BotTjribRevision): Promise<BotTjribRevision[]> {
  const list = getBotTjribRevisions();
  const next = [entry, ...list].slice(0, 40);
  writeJsonAtomic(BOT_TJRIB_REVISIONS_FILE, next);
  await pushKvImmediate("bot_tjrib_revisions", next).catch(() => {
    scheduleSupabaseSyncKv("bot_tjrib_revisions", next);
  });
  return next;
}

export async function markBotTjribRevisionReverted(revisionId: string): Promise<void> {
  const list = getBotTjribRevisions();
  const idx = list.findIndex(r => r.id === revisionId);
  if (idx === -1) return;
  list[idx] = {
    ...list[idx],
    reverted: true,
    revertedAt: new Date().toISOString()
  };
  writeJsonAtomic(BOT_TJRIB_REVISIONS_FILE, list);
  await pushKvImmediate("bot_tjrib_revisions", list).catch(() => {
    scheduleSupabaseSyncKv("bot_tjrib_revisions", list);
  });
}

export function getBotTjribLogs(): BotTjribActivityLog[] {
  try {
    if (fs.existsSync(BOT_TJRIB_LOGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BOT_TJRIB_LOGS_FILE, "utf8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function appendBotTjribLog(entry: Omit<BotTjribActivityLog, "id" | "createdAt">): BotTjribActivityLog {
  const item: BotTjribActivityLog = {
    ...entry,
    id: `tjlog_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString()
  };
  const next = [item, ...getBotTjribLogs()].slice(0, 120);
  writeJsonAtomic(BOT_TJRIB_LOGS_FILE, next);
  scheduleSupabaseSyncKv("bot_tjrib_logs", next);
  return item;
}

export async function clearBotTjribLogs(): Promise<void> {
  writeJsonAtomic(BOT_TJRIB_LOGS_FILE, []);
  await pushKvImmediate("bot_tjrib_logs", []).catch(() => {
    scheduleSupabaseSyncKv("bot_tjrib_logs", []);
  });
}
