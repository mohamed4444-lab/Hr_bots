import fs from "fs";
import path from "path";
import { Bot } from "../types.js";

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const BOTS_DIR = path.join(ROOT_DIR, "bots");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BOTS_DIR)) {
  fs.mkdirSync(BOTS_DIR, { recursive: true });
}

export const BOTS_FILE = path.join(DATA_DIR, "bots.json");
export const BOTS_BACKUP_FILE = path.join(DATA_DIR, "bots_backup.json");
export const BOTS_VAULT_FILE = path.join(DATA_DIR, "bots_vault.json");
export const DELETED_BOTS_FILE = path.join(DATA_DIR, "deleted_bots.json");

if (!fs.existsSync(DELETED_BOTS_FILE)) {
  fs.writeFileSync(DELETED_BOTS_FILE, JSON.stringify([], null, 2));
}

export const BOT_TEMPLATE_PATH = path.join(ROOT_DIR, "src", "bot_template.js");

export function getDefaultBotCode(): string {
  try {
    if (fs.existsSync(BOT_TEMPLATE_PATH)) {
      return fs.readFileSync(BOT_TEMPLATE_PATH, "utf8");
    }
  } catch (e) {}
  return "";
}

// In-memory logs cache (up to 500 lines per bot)
export const botLogs = new Map<string, string[]>();

export function addLog(botId: string, message: string) {
  const logs = botLogs.get(botId) || [];
  const timestamp = new Date().toISOString();
  logs.push(`[${timestamp}] ${message}`);
  if (logs.length > 500) {
    logs.shift();
  }
  botLogs.set(botId, logs);
}

export function getLogs(botId: string): string[] {
  return botLogs.get(botId) || [];
}

export function isPermanentBotAuthOrConfigError(details?: string): boolean {
  if (!details) return false;
  return (
    details.includes("API token not found") ||
    details.includes("Invalid API token") ||
    details.includes("Invalid token") ||
    details.includes("Invalid bot token") ||
    details.includes("Authentication failed") ||
    details.includes("Room not found") ||
    details.includes("Cannot find room") ||
    details.includes("Invalid room id") ||
    details.includes("not a valid ObjectId") ||
    details.includes("توكن البوت غير صحيح") ||
    details.includes("معرف الغرفة غير صحيح")
  );
}

export function extractRoomId(urlOrId: string): string {
  if (!urlOrId) return "";
  try {
    if (urlOrId.includes("high.rs") || urlOrId.startsWith("http")) {
      const url = new URL(urlOrId);
      const ownedRoomId = url.searchParams.get("ownedRoomId");
      if (ownedRoomId) return ownedRoomId;
      const id = url.searchParams.get("id");
      if (id) return id;
    }
  } catch (e) {
    // URL parsing failed, fallback to pattern matches
  }
  const ownedRoomMatch = urlOrId.match(/ownedRoomId=([a-f0-9]{24})/i);
  if (ownedRoomMatch) return ownedRoomMatch[1];

  const match = urlOrId.match(/[a-f0-9]{24}/i);
  if (match) return match[0];
  return urlOrId.trim();
}

export function getDeletedBotIds(): string[] {
  try {
    if (fs.existsSync(DELETED_BOTS_FILE)) {
      return JSON.parse(fs.readFileSync(DELETED_BOTS_FILE, "utf8"));
    }
  } catch (e) {}
  return [];
}

export function addDeletedBotId(id: string) {
  try {
    const deleted = getDeletedBotIds();
    if (!deleted.includes(id)) {
      deleted.push(id);
      fs.writeFileSync(DELETED_BOTS_FILE, JSON.stringify(deleted, null, 2));
    }
  } catch (e) {}
}

export function getBots(): Bot[] {
  try {
    let bots: Bot[] = [];
    let loadedFromBackup = false;

    if (fs.existsSync(BOTS_FILE)) {
      try {
        const content = fs.readFileSync(BOTS_FILE, "utf8");
        bots = JSON.parse(content);
      } catch (e) {}
    }

    // Fallback to backup file if bots.json is empty or invalid
    if ((!bots || bots.length === 0) && fs.existsSync(BOTS_BACKUP_FILE)) {
      try {
        const backupContent = fs.readFileSync(BOTS_BACKUP_FILE, "utf8");
        const backupBots = JSON.parse(backupContent);
        if (Array.isArray(backupBots) && backupBots.length > 0) {
          bots = backupBots;
          loadedFromBackup = true;
          console.log(`✨ [Auto Recovery] Restored ${bots.length} bot(s) from bots_backup.json!`);
        }
      } catch (e) {}
    }

    if ((!bots || bots.length === 0) && fs.existsSync(BOTS_VAULT_FILE)) {
      try {
        const vaultContent = fs.readFileSync(BOTS_VAULT_FILE, "utf8");
        const vaultBots = JSON.parse(vaultContent);
        if (Array.isArray(vaultBots) && vaultBots.length > 0) {
          bots = vaultBots;
          loadedFromBackup = true;
          console.log(`🔒 [Auto Recovery] Restored ${bots.length} bot(s) from bots_vault.json!`);
        }
      } catch (e) {}
    }

    // Auto-discover orphan bot data files in data/ directory if bots is empty
    if (!bots || bots.length === 0) {
      try {
        const files = fs.readdirSync(DATA_DIR);
        const deletedSet = new Set<string>(getDeletedBotIds());
        for (const file of files) {
          if (file.startsWith("bot_data_") && file.endsWith(".json")) {
            const botId = file.replace("bot_data_", "").replace(".json", "");
            if (botId && !deletedSet.has(botId) && !bots.some(b => b.id === botId)) {
              console.log(`🔍 [Auto Recovery] Found orphaned bot config data for ID: ${botId}. Restoring bot entry...`);
              bots.push({
                id: botId,
                name: `البوت المسترجع (${botId})`,
                realName: `bot_${botId}`,
                bot_name: `bot_${botId}`,
                token: "",
                roomId: "",
                originalUrl: "",
                code: getDefaultBotCode(),
                status: 'Stopped',
                createdAt: new Date().toISOString(),
                features: {
                  welcome: true,
                  trivia: true,
                  joke: true,
                  wyr: true,
                  time: true,
                  fortune: true,
                  emotes: true,
                  warp: true,
                  jail: true
                }
              });
              loadedFromBackup = true;
            }
          }
        }
      } catch (e) {}
    }

    let migrated = false;
    for (const b of bots) {
      if (!b.realName && !b.bot_name) {
        const cleanName = b.name ? b.name.replace(/[^\w]/g, "_").toLowerCase() : "";
        const derived = (cleanName && cleanName.length > 2 && !cleanName.includes("bot")) 
          ? `${cleanName}_bot` 
          : (cleanName || `bot_${b.id}`);
        b.realName = derived;
        b.bot_name = derived;
        migrated = true;
      } else if (!b.realName && b.bot_name) {
        b.realName = b.bot_name;
        migrated = true;
      } else if (b.realName && !b.bot_name) {
        b.bot_name = b.realName;
        migrated = true;
      }

      if (b.isCustomCode) continue;
      if (b.code) {
        b.code = "";
        migrated = true;
      }
    }
    if (migrated || loadedFromBackup) {
      saveBots(bots);
    }
    return bots;
  } catch (e) {
    return [];
  }
}

export function saveBots(bots: Bot[]) {
  const cleanedBots = bots.map(b => {
    if (!b.isCustomCode) {
      return { ...b, code: "" };
    }
    return b;
  });
  fs.writeFileSync(BOTS_FILE, JSON.stringify(cleanedBots, null, 2));
  if (Array.isArray(cleanedBots) && cleanedBots.length > 0) {
    fs.writeFileSync(BOTS_BACKUP_FILE, JSON.stringify(cleanedBots, null, 2));
    fs.writeFileSync(BOTS_VAULT_FILE, JSON.stringify(cleanedBots, null, 2));
  }
}
