import fs from "fs";
import path from "path";
import { Bot } from "../types.js";
import {
  scheduleSupabaseSyncBots,
  scheduleSupabaseSyncKv,
  syncSupabaseDeleteBot
} from "./supabaseSync.js";

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const BOTS_DIR = path.join(ROOT_DIR, "bots");
export const VAULTS_DIR = path.join(DATA_DIR, "vaults");
export const CUSTOM_CODES_DIR = path.join(DATA_DIR, "custom_codes");
export const VAULT_CUSTOM_CODES_DIR = path.join(VAULTS_DIR, "custom_codes");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BOTS_DIR)) {
  fs.mkdirSync(BOTS_DIR, { recursive: true });
}
if (!fs.existsSync(VAULTS_DIR)) {
  fs.mkdirSync(VAULTS_DIR, { recursive: true });
}
if (!fs.existsSync(CUSTOM_CODES_DIR)) {
  fs.mkdirSync(CUSTOM_CODES_DIR, { recursive: true });
}
if (!fs.existsSync(VAULT_CUSTOM_CODES_DIR)) {
  fs.mkdirSync(VAULT_CUSTOM_CODES_DIR, { recursive: true });
}

function sanitizeBotCodeId(botId: string): string {
  return String(botId || "").replace(/[^a-zA-Z0-9_-]/g, "");
}

export function readCustomBotCode(botId: string): string {
  const safeId = sanitizeBotCodeId(botId);
  if (!safeId) return "";
  const primaryPath = path.join(CUSTOM_CODES_DIR, `${safeId}.js`);
  const vaultPath = path.join(VAULT_CUSTOM_CODES_DIR, `${safeId}.js`);
  for (const p of [primaryPath, vaultPath]) {
    try {
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, "utf8");
        if (content && content.trim().length > 0) {
          return content;
        }
      }
    } catch {}
  }
  return "";
}

export function writeCustomBotCode(botId: string, code: string): void {
  const safeId = sanitizeBotCodeId(botId);
  if (!safeId || !code || !code.trim()) return;
  const primaryPath = path.join(CUSTOM_CODES_DIR, `${safeId}.js`);
  const vaultPath = path.join(VAULT_CUSTOM_CODES_DIR, `${safeId}.js`);
  try {
    writeAtomicJsonSync(primaryPath, code);
  } catch {}
  try {
    writeAtomicJsonSync(vaultPath, code);
  } catch {}
}

export function deleteCustomBotCode(botId: string): void {
  const safeId = sanitizeBotCodeId(botId);
  if (!safeId) return;
  for (const dir of [CUSTOM_CODES_DIR, VAULT_CUSTOM_CODES_DIR]) {
    try {
      const p = path.join(dir, `${safeId}.js`);
      if (fs.existsSync(p)) {
        fs.unlinkSync(p);
      }
    } catch {}
  }
}

export const BOTS_FILE = path.join(DATA_DIR, "bots.json");
export const BOTS_BACKUP_FILE = path.join(DATA_DIR, "bots_backup.json");
export const BOTS_VAULT_FILE = path.join(DATA_DIR, "bots_vault.json");
export const BOTS_REGISTRY_VAULT_FILE = path.join(VAULTS_DIR, "bots_registry_vault.json");
export const BOTS_SNAPSHOTS_DIR = path.join(VAULTS_DIR, "snapshots");
export const DELETED_BOTS_FILE = path.join(DATA_DIR, "deleted_bots.json");

if (!fs.existsSync(BOTS_SNAPSHOTS_DIR)) {
  try { fs.mkdirSync(BOTS_SNAPSHOTS_DIR, { recursive: true }); } catch {}
}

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

export const LOGS_DIR = path.join(DATA_DIR, "logs");
if (!fs.existsSync(LOGS_DIR)) {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
}

// In-memory logs cache (up to 1000 lines per bot) backed by disk
export const botLogs = new Map<string, string[]>();

// Initialize in-memory logs cache from disk on startup
try {
  if (fs.existsSync(LOGS_DIR)) {
    const logFiles = fs.readdirSync(LOGS_DIR);
    for (const file of logFiles) {
      if (file.endsWith(".log")) {
        const botId = file.replace(/\.log$/, "");
        const filePath = path.join(LOGS_DIR, file);
        try {
          const content = fs.readFileSync(filePath, "utf8");
          const lines = content.split(/\r?\n/).filter(line => line.trim().length > 0);
          botLogs.set(botId, lines.slice(-1000));
        } catch (e) {}
      }
    }
  }
} catch (e) {}

export function addLog(botId: string, message: string) {
  if (!botId || !message) return;
  const lines = message.split(/\r?\n/).filter(l => l.trim().length > 0);
  const curLogs = botLogs.get(botId) || [];
  const timestamp = new Date().toISOString();
  const formattedLines: string[] = [];

  for (const l of lines) {
    const formatted = l.startsWith("[") && l.includes("Z]") ? l : `[${timestamp}] ${l}`;
    curLogs.push(formatted);
    formattedLines.push(formatted);
    if (curLogs.length > 1000) {
      curLogs.shift();
    }
  }
  botLogs.set(botId, curLogs);

  // Append formatted lines to disk log file asynchronously
  try {
    const logFile = path.join(LOGS_DIR, `${botId}.log`);
    fs.appendFile(logFile, formattedLines.join("\n") + "\n", () => {});
  } catch (e) {}
}

export function getLogs(botId: string): string[] {
  const mem = botLogs.get(botId);
  if (mem && mem.length > 0) return mem;

  // Fallback to disk if memory is empty
  try {
    const logFile = path.join(LOGS_DIR, `${botId}.log`);
    if (fs.existsSync(logFile)) {
      const content = fs.readFileSync(logFile, "utf8");
      const lines = content.split(/\r?\n/).filter(line => line.trim().length > 0);
      const sliced = lines.slice(-1000);
      botLogs.set(botId, sliced);
      return sliced;
    }
  } catch (e) {}

  return [];
}

export function clearBotLogs(botId: string): void {
  botLogs.delete(botId);
  try {
    const logFile = path.join(LOGS_DIR, `${botId}.log`);
    if (fs.existsSync(logFile)) {
      fs.writeFileSync(logFile, "", "utf8");
    }
  } catch (e) {}
}

export function isPermanentBotAuthOrConfigError(details?: string): boolean {
  if (!details) return false;
  return (
    details.includes("API token not found") ||
    details.includes("Invalid API token") ||
    details.includes("Please supply a valid bot token") ||
    details.includes("توكن البوت غير صحيح")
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

let deletedIdsCache: string[] | null = null;
let deletedIdsCacheMtimeMs = -1;

export function getDeletedBotIds(): string[] {
  try {
    if (fs.existsSync(DELETED_BOTS_FILE)) {
      const mtime = fs.statSync(DELETED_BOTS_FILE).mtimeMs || 0;
      if (deletedIdsCache !== null && mtime === deletedIdsCacheMtimeMs) {
        return [...deletedIdsCache];
      }
      const parsed = JSON.parse(fs.readFileSync(DELETED_BOTS_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        deletedIdsCache = parsed;
        deletedIdsCacheMtimeMs = mtime;
        return [...deletedIdsCache];
      }
    }
  } catch (e) {}
  return deletedIdsCache ? [...deletedIdsCache] : [];
}

export function saveDeletedBotIds(ids: string[], options: { skipCloudSync?: boolean } = {}): void {
  try {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    writeAtomicJsonSync(DELETED_BOTS_FILE, JSON.stringify(unique, null, 2));
    deletedIdsCache = [...unique];
    try {
      deletedIdsCacheMtimeMs = fs.statSync(DELETED_BOTS_FILE).mtimeMs || 0;
    } catch {
      deletedIdsCacheMtimeMs = Date.now();
    }
    if (!options.skipCloudSync) {
      scheduleSupabaseSyncKv("deleted_bots", unique);
    }
  } catch (e) {}
}

export function addDeletedBotId(id: string) {
  try {
    const deleted = getDeletedBotIds();
    if (!deleted.includes(id)) {
      deleted.push(id);
      saveDeletedBotIds(deleted);
    }
    void syncSupabaseDeleteBot(id);
  } catch (e) {}
}

export function removeDeletedBotId(id: string) {
  try {
    const deleted = getDeletedBotIds();
    if (deleted.includes(id)) {
      saveDeletedBotIds(deleted.filter(d => d !== id));
    }
  } catch (e) {}
}

export function isSyntheticBotName(val?: string | null, botId?: string): boolean {
  if (!val || typeof val !== "string") return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (/^_+(\d+_)?bot$/i.test(trimmed)) return true;
  if (botId && trimmed === `bot_${botId}`) return true;
  return false;
}

function parseIsoMsSafe(val?: string | number | null): number {
  if (!val) return 0;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  const ms = new Date(String(val)).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export function nextMonotonicIso(...previousIsos: Array<string | undefined | null>): string {
  let maxMs = 0;
  for (const iso of previousIsos) {
    const ms = parseIsoMsSafe(iso);
    if (ms > maxMs) maxMs = ms;
  }
  const nextMs = Math.max(Date.now(), maxMs + 1);
  return new Date(nextMs).toISOString();
}

export function mergeBotRecords(existing: Bot, incoming: Bot): Bot {
  const eUpdated = parseIsoMsSafe(existing.updatedAt || existing.createdAt);
  const iUpdated = parseIsoMsSafe(incoming.updatedAt || incoming.createdAt);
  const incomingIsNewer = iUpdated >= eUpdated;

  const base: Bot = incomingIsNewer
    ? { ...existing, ...incoming }
    : { ...incoming, ...existing };

  // 1. Protect Room Assignment with dedicated roomUpdatedAt (never let routine updatedAt clobber a newer room change)
  const eRoomTs = parseIsoMsSafe(existing.roomUpdatedAt);
  const iRoomTs = parseIsoMsSafe(incoming.roomUpdatedAt);
  if (eRoomTs > iRoomTs && existing.roomId) {
    base.roomId = existing.roomId;
    base.originalUrl = existing.originalUrl || incoming.originalUrl || "";
    base.roomUpdatedAt = existing.roomUpdatedAt;
    base.roomName = existing.roomName;
    base.room_name = existing.room_name;
  } else if (iRoomTs > eRoomTs && incoming.roomId) {
    base.roomId = incoming.roomId;
    base.originalUrl = incoming.originalUrl || existing.originalUrl || "";
    base.roomUpdatedAt = incoming.roomUpdatedAt;
    base.roomName = incoming.roomName;
    base.room_name = incoming.room_name;
  } else {
    // Equal or missing roomUpdatedAt: never wipe a non-empty room with an empty one
    const preferredRoomSource = (incomingIsNewer && incoming.roomId) ? incoming : (existing.roomId ? existing : incoming);
    base.roomId = preferredRoomSource.roomId || existing.roomId || incoming.roomId || "";
    base.originalUrl = preferredRoomSource.originalUrl || existing.originalUrl || incoming.originalUrl || "";
    base.roomUpdatedAt = incoming.roomUpdatedAt || existing.roomUpdatedAt;
    if (base.roomId === existing.roomId && base.roomId === incoming.roomId) {
      base.roomName = (incomingIsNewer ? incoming.roomName : existing.roomName) || existing.roomName || incoming.roomName;
      base.room_name = (incomingIsNewer ? incoming.room_name : existing.room_name) || existing.room_name || incoming.room_name || base.roomName;
    }
  }

  // 2. Protect Token Assignment with dedicated tokenUpdatedAt (never wipe token with empty string)
  const eTokTs = parseIsoMsSafe(existing.tokenUpdatedAt);
  const iTokTs = parseIsoMsSafe(incoming.tokenUpdatedAt);
  const eTok = String(existing.token || "").trim();
  const iTok = String(incoming.token || "").trim();
  if (eTokTs > iTokTs && eTok) {
    base.token = eTok;
    base.tokenUpdatedAt = existing.tokenUpdatedAt;
  } else if (iTokTs > eTokTs && iTok) {
    base.token = iTok;
    base.tokenUpdatedAt = incoming.tokenUpdatedAt;
  } else {
    base.token = (incomingIsNewer ? iTok : eTok) || eTok || iTok;
    base.tokenUpdatedAt = incoming.tokenUpdatedAt || existing.tokenUpdatedAt;
  }

  // 3. Preserve creator identity (never wipe createdByUserId / createdByUsername accidentally)
  if (existing.createdByUserId && !incoming.createdByUserId && iUpdated === eUpdated) {
    base.createdByUserId = existing.createdByUserId;
  }
  base.createdByUserId = base.createdByUserId || existing.createdByUserId || incoming.createdByUserId;
  base.createdByUsername = base.createdByUsername || existing.createdByUsername || incoming.createdByUsername;

  // 4. Preserve real identity (never overwrite valid resolved identity with synthetic/empty name)
  const eReal = String(existing.realName || existing.bot_name || "").trim();
  const iReal = String(incoming.realName || incoming.bot_name || "").trim();
  const pickReal =
    incomingIsNewer && !isSyntheticBotName(iReal, base.id)
      ? iReal
      : !isSyntheticBotName(eReal, base.id)
        ? eReal
        : !isSyntheticBotName(iReal, base.id)
          ? iReal
          : "";
  base.realName = pickReal;
  base.bot_name = pickReal;
  base.realNameAutoResolved = Boolean(pickReal && (existing.realNameAutoResolved || incoming.realNameAutoResolved));
  base.botUserId = (incomingIsNewer ? incoming.botUserId : existing.botUserId) || existing.botUserId || incoming.botUserId;

  // 5. Preserve name (don't downgrade meaningful name to recovery placeholder)
  if (base.name && base.name.includes("المسترجع")) {
    const altName = (existing.name && !existing.name.includes("المسترجع") ? existing.name : "") ||
      (incoming.name && !incoming.name.includes("المسترجع") ? incoming.name : "");
    if (altName) base.name = altName;
  }

  // 6. Merge features cleanly
  base.features = incomingIsNewer
    ? { ...(existing.features || {}), ...(incoming.features || {}) }
    : { ...(incoming.features || {}), ...(existing.features || {}) };

  // 7. Protect custom code from being accidentally lost by lightweight sync payloads
  const customWinner = incomingIsNewer ? incoming : existing;
  base.isCustomCode = Boolean(customWinner.isCustomCode);
  if (base.isCustomCode) {
    const candidateCode =
      (customWinner.code && customWinner.code.trim().length > 0 ? customWinner.code : "") ||
      (existing.code && existing.code.trim().length > 0 ? existing.code : "") ||
      (incoming.code && incoming.code.trim().length > 0 ? incoming.code : "") ||
      readCustomBotCode(base.id);
    if (candidateCode) {
      base.code = candidateCode;
    } else {
      base.isCustomCode = false;
      base.code = "";
    }
  } else {
    base.code = "";
  }

  // 8. Normalize Stopped state
  if (base.stoppedByUser === true || base.status === "Stopped") {
    base.status = "Stopped";
    base.stoppedByUser = true;
  }

  const maxUpdated = Math.max(
    eUpdated,
    iUpdated,
    parseIsoMsSafe(base.roomUpdatedAt),
    parseIsoMsSafe(base.tokenUpdatedAt)
  );
  if (maxUpdated > 0) {
    base.updatedAt = new Date(maxUpdated).toISOString();
  }
  base.createdAt = existing.createdAt || incoming.createdAt || base.updatedAt || new Date().toISOString();

  return base;
}

function readBotsFileArraySafe(filePath: string): Bot[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const content = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) {
      return parsed.filter(b => b && typeof b === "object" && typeof b.id === "string" && b.id.trim().length > 0);
    }
  } catch {}
  return [];
}

function normalizeAndMigrateBotList(bots: Bot[]): { bots: Bot[]; migrated: boolean } {
  let migrated = false;
  for (const b of bots) {
    const candidateReal = (b.realName || b.bot_name || "").trim();
    if (isSyntheticBotName(candidateReal, b.id)) {
      if (b.realName !== "" || b.bot_name !== "") {
        b.realName = "";
        b.bot_name = "";
        migrated = true;
      }
    } else {
      if (b.realName !== candidateReal || b.bot_name !== candidateReal) {
        b.realName = candidateReal;
        b.bot_name = candidateReal;
        migrated = true;
      }
    }

    if (b.roomName && !b.room_name) {
      b.room_name = b.roomName;
      migrated = true;
    } else if (!b.roomName && b.room_name) {
      b.roomName = b.room_name;
      migrated = true;
    }

    if (b.stoppedByUser === true && b.status !== 'Stopped') {
      b.status = 'Stopped';
      migrated = true;
    } else if (b.status === 'Stopped' && b.stoppedByUser !== true) {
      b.stoppedByUser = true;
      migrated = true;
    }

    if (b.isCustomCode) {
      if (b.code && b.code.trim().length > 0) {
        if (!fs.existsSync(path.join(CUSTOM_CODES_DIR, `${sanitizeBotCodeId(b.id)}.js`))) {
          writeCustomBotCode(b.id, b.code);
        }
      } else {
        const recoveredCode = readCustomBotCode(b.id);
        if (recoveredCode) {
          b.code = recoveredCode;
          migrated = true;
        } else {
          b.isCustomCode = false;
          b.code = "";
          migrated = true;
        }
      }
      continue;
    }
    if (b.code) {
      b.code = "";
      migrated = true;
    }
  }
  return { bots, migrated };
}

function readAllNonDeletedDiskBots(deletedSet: Set<string>): {
  merged: Bot[];
  primaryCount: number;
  recoveredFromOtherVaults: boolean;
} {
  const primaryList = readBotsFileArraySafe(BOTS_FILE).filter(b => !deletedSet.has(b.id));
  const backupList = readBotsFileArraySafe(BOTS_BACKUP_FILE).filter(b => !deletedSet.has(b.id));
  const vaultList = readBotsFileArraySafe(BOTS_VAULT_FILE).filter(b => !deletedSet.has(b.id));
  const immutableVaultList = readBotsFileArraySafe(BOTS_REGISTRY_VAULT_FILE).filter(b => !deletedSet.has(b.id));

  const byId = new Map<string, Bot>();
  for (const list of [primaryList, backupList, vaultList, immutableVaultList]) {
    for (const item of list) {
      const prev = byId.get(item.id);
      if (!prev) {
        byId.set(item.id, item);
      } else {
        byId.set(item.id, mergeBotRecords(prev, item));
      }
    }
  }

  const primaryIds = new Set(primaryList.map(b => b.id));
  const recoveredFromOtherVaults = Array.from(byId.keys()).some(id => !primaryIds.has(id));

  return {
    merged: Array.from(byId.values()),
    primaryCount: primaryList.length,
    recoveredFromOtherVaults
  };
}

let lastBotsSnapshotAt = 0;
let lastBotsSnapshotCount = -1;

function maybeWriteRollingBotsSnapshot(jsonStr: string, count: number): void {
  const now = Date.now();
  if (count <= 0) return;
  if (now - lastBotsSnapshotAt < 10 * 60 * 1000 && count === lastBotsSnapshotCount) {
    return;
  }
  lastBotsSnapshotAt = now;
  lastBotsSnapshotCount = count;
  try {
    if (!fs.existsSync(BOTS_SNAPSHOTS_DIR)) {
      fs.mkdirSync(BOTS_SNAPSHOTS_DIR, { recursive: true });
    }
    const stamp = new Date(now).toISOString().replace(/[:.]/g, "-");
    const snapPath = path.join(BOTS_SNAPSHOTS_DIR, `bots_${stamp}.json`);
    writeAtomicJsonSync(snapPath, jsonStr);
    const files = fs.readdirSync(BOTS_SNAPSHOTS_DIR)
      .filter(f => f.startsWith("bots_") && f.endsWith(".json"))
      .sort();
    while (files.length > 12) {
      const oldest = files.shift();
      if (oldest) {
        try { fs.unlinkSync(path.join(BOTS_SNAPSHOTS_DIR, oldest)); } catch {}
      }
    }
  } catch {}
}

let botsCache: Bot[] | null = null;
let botsFileMtimeMs = -1;
let lastSavedBotsJson = "";
let pendingVaultJson: string | null = null;
let vaultMirrorTimer: NodeJS.Timeout | null = null;
let vaultExitHookBound = false;

function cloneBotList(list: Bot[]): Bot[] {
  return list.map(b => ({
    ...b,
    features: b.features ? { ...b.features } : undefined
  }));
}

function flushVaultMirrorsNow(jsonStr: string): void {
  try {
    writeAtomicJsonSync(BOTS_VAULT_FILE, jsonStr);
    writeAtomicJsonSync(BOTS_REGISTRY_VAULT_FILE, jsonStr);
  } catch {}
}

function scheduleVaultMirrors(jsonStr: string, immediate: boolean): void {
  if (!vaultExitHookBound) {
    vaultExitHookBound = true;
    process.on("beforeExit", () => {
      if (pendingVaultJson) {
        const j = pendingVaultJson;
        pendingVaultJson = null;
        flushVaultMirrorsNow(j);
      }
    });
  }
  if (immediate) {
    if (vaultMirrorTimer) {
      clearTimeout(vaultMirrorTimer);
      vaultMirrorTimer = null;
    }
    pendingVaultJson = null;
    flushVaultMirrorsNow(jsonStr);
    return;
  }
  pendingVaultJson = jsonStr;
  if (vaultMirrorTimer) return;
  vaultMirrorTimer = setTimeout(() => {
    vaultMirrorTimer = null;
    const j = pendingVaultJson;
    pendingVaultJson = null;
    if (j) {
      flushVaultMirrorsNow(j);
    }
  }, 1500);
}

export function getBots(): Bot[] {
  try {
    if (botsCache !== null) {
      let currentMtime = -1;
      try {
        if (fs.existsSync(BOTS_FILE)) {
          currentMtime = fs.statSync(BOTS_FILE).mtimeMs || 0;
        }
      } catch {}
      if (currentMtime === botsFileMtimeMs) {
        return cloneBotList(botsCache);
      }
    }

    const deletedSet = new Set<string>(getDeletedBotIds());
    const { merged, recoveredFromOtherVaults } = readAllNonDeletedDiskBots(deletedSet);
    let bots = merged;
    let loadedFromBackup = recoveredFromOtherVaults;

    // Auto-discover orphan bot data files in data/ or data/vaults/ if not present in bots list
    const orphanScanSources: string[] = [];
    try {
      for (const file of fs.readdirSync(DATA_DIR)) {
        if (file.startsWith("bot_data_") && file.endsWith(".json")) {
          orphanScanSources.push(file.replace("bot_data_", "").replace(".json", ""));
        }
      }
    } catch {}
    if (bots.length === 0) {
      try {
        for (const file of fs.readdirSync(VAULTS_DIR)) {
          if (file.startsWith("bot_vault_") && file.endsWith(".json")) {
            orphanScanSources.push(file.replace("bot_vault_", "").replace(".json", ""));
          }
        }
      } catch {}
    }

    if (bots.length === 0 && orphanScanSources.length > 0) {
      for (const botId of orphanScanSources) {
        if (botId && !deletedSet.has(botId) && !bots.some(b => b.id === botId)) {
          console.log(`🔍 [Auto Recovery] Found orphaned bot config data for ID: ${botId}. Restoring bot entry...`);
          bots.push({
            id: botId,
            name: `البوت المسترجع (${botId})`,
            realName: "",
            bot_name: "",
            token: "",
            roomId: "",
            originalUrl: "",
            code: getDefaultBotCode(),
            status: 'Stopped',
            stoppedByUser: true,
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

    const { migrated } = normalizeAndMigrateBotList(bots);
    if (migrated || loadedFromBackup) {
      if (loadedFromBackup) {
        console.log(`✨ [Auto Recovery] Union-healed ${bots.length} bot(s) across primary/backup/vault files!`);
      }
      return cloneBotList(saveBots(bots, { skipCloudSync: true }));
    }

    botsCache = cloneBotList(bots);
    try {
      botsFileMtimeMs = fs.existsSync(BOTS_FILE) ? (fs.statSync(BOTS_FILE).mtimeMs || 0) : -1;
    } catch {
      botsFileMtimeMs = -1;
    }
    return cloneBotList(botsCache);
  } catch (e) {
    return botsCache ? cloneBotList(botsCache) : [];
  }
}

function writeAtomicJsonSync(targetPath: string, payload: string) {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
  try {
    fs.writeFileSync(tmpPath, payload, "utf8");
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (e) {}
    fs.writeFileSync(targetPath, payload, "utf8");
  }
}

export interface SaveBotsOptions {
  skipCloudSync?: boolean;
  allowDeletion?: boolean;
}

export function saveBots(bots: Bot[], options: SaveBotsOptions = {}): Bot[] {
  const deletedSet = new Set<string>(getDeletedBotIds());
  const existingDiskMap = new Map<string, Bot>();

  if (!options.allowDeletion) {
    const existingList = botsCache !== null
      ? botsCache.filter(b => !deletedSet.has(b.id))
      : readAllNonDeletedDiskBots(deletedSet).merged;
    for (const eb of existingList) {
      existingDiskMap.set(eb.id, eb);
    }
  }

  const finalMap = new Map<string, Bot>();

  // First merge incoming bots safely against existing records
  for (const rawBot of bots) {
    if (!rawBot || !rawBot.id || deletedSet.has(rawBot.id)) continue;
    const diskPrev = existingDiskMap.get(rawBot.id);
    const mergedBot = diskPrev ? mergeBotRecords(diskPrev, rawBot) : { ...rawBot };
    finalMap.set(mergedBot.id, mergedBot);
  }

  // Anti-shrink invariant: unless allowDeletion === true, NEVER silently drop existing non-deleted bots!
  if (!options.allowDeletion) {
    for (const [id, diskBot] of existingDiskMap.entries()) {
      if (!finalMap.has(id) && !deletedSet.has(id)) {
        finalMap.set(id, diskBot);
      }
    }
  }

  let structuralChange = !!options.allowDeletion || existingDiskMap.size !== finalMap.size;
  const cleanedBots = Array.from(finalMap.values()).map(b => {
    const normalized = { ...b };
    if (normalized.stoppedByUser === true) {
      normalized.status = 'Stopped';
    } else if (normalized.status === 'Stopped') {
      normalized.stoppedByUser = true;
    }
    if (!normalized.isCustomCode) {
      normalized.code = "";
    } else {
      if (normalized.code && normalized.code.trim().length > 0) {
        const prev = existingDiskMap.get(normalized.id);
        if (!prev || prev.code !== normalized.code || !fs.existsSync(path.join(CUSTOM_CODES_DIR, `${sanitizeBotCodeId(normalized.id)}.js`))) {
          writeCustomBotCode(normalized.id, normalized.code);
          structuralChange = true;
        }
      } else {
        const recovered = readCustomBotCode(normalized.id);
        if (recovered) {
          normalized.code = recovered;
        } else {
          normalized.isCustomCode = false;
          normalized.code = "";
        }
      }
    }
    if (!structuralChange) {
      const prev = existingDiskMap.get(normalized.id);
      if (
        !prev ||
        prev.roomId !== normalized.roomId ||
        prev.token !== normalized.token ||
        prev.createdByUserId !== normalized.createdByUserId ||
        prev.isCustomCode !== normalized.isCustomCode
      ) {
        structuralChange = true;
      }
    }
    return normalized;
  });

  const jsonStr = JSON.stringify(cleanedBots, null, 2);
  const unchanged = lastSavedBotsJson === jsonStr && fs.existsSync(BOTS_FILE);

  botsCache = cloneBotList(cleanedBots);

  if (!unchanged) {
    lastSavedBotsJson = jsonStr;
    writeAtomicJsonSync(BOTS_FILE, jsonStr);
    try {
      botsFileMtimeMs = fs.statSync(BOTS_FILE).mtimeMs || Date.now();
    } catch {
      botsFileMtimeMs = Date.now();
    }
    if (cleanedBots.length > 0) {
      writeAtomicJsonSync(BOTS_BACKUP_FILE, jsonStr);
      scheduleVaultMirrors(jsonStr, structuralChange);
      maybeWriteRollingBotsSnapshot(jsonStr, cleanedBots.length);
    } else if (options.allowDeletion) {
      writeAtomicJsonSync(BOTS_BACKUP_FILE, jsonStr);
      scheduleVaultMirrors(jsonStr, true);
    }
    if (!options.skipCloudSync) {
      scheduleSupabaseSyncBots(cleanedBots);
    }
  }
  return cloneBotList(botsCache);
}

export function mutateBots(
  mutator: (bots: Bot[]) => Bot[] | boolean | void,
  options: SaveBotsOptions = {}
): Bot[] {
  const bots = getBots();
  const result = mutator(bots);
  if (result === false) return bots;
  const targetList = Array.isArray(result) ? result : bots;
  return saveBots(targetList, options);
}

export function mutateBot(
  botId: string,
  mutator: (bot: Bot, allBots: Bot[]) => boolean | void,
  options: SaveBotsOptions = {}
): Bot | null {
  const bots = getBots();
  const target = bots.find(b => b.id === botId);
  if (!target) return null;
  const shouldSave = mutator(target, bots);
  if (shouldSave === false) return target;
  const saved = saveBots(bots, options);
  return saved.find(b => b.id === botId) || target;
}
