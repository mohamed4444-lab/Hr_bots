import fs from "fs";
import path from "path";
import { DATA_DIR } from "./storage.js";
import { ROM_SWALIF_DEFAULT_DURATIONS } from "./defaultEmotes.js";
import { scheduleSupabaseSyncBotData } from "./supabaseSync.js";

export interface BotDataPaths {
  primary: string;
  backup: string;
  vault: string;
  permanentVault: string;
  masterVault: string;
}

export function getBotDataPaths(botId: string): BotDataPaths {
  const primary = path.join(DATA_DIR, `bot_data_${botId}.json`);
  return {
    primary,
    backup: `${primary}.backup`,
    vault: path.join(DATA_DIR, `bot_data_${botId}.vault.json`),
    permanentVault: path.join(DATA_DIR, "vaults", `bot_vault_${botId}.json`),
    masterVault: path.join(DATA_DIR, "permanent_memory_master.json")
  };
}

export function atomicWriteFileSync(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (e) {}
    fs.writeFileSync(filePath, content, "utf8");
  }
}

export interface GlobalDanceConfig {
  dance_limit: number;
  dance_time_offset: number;
  updatedAt?: string;
}

export function readGlobalDanceConfig(): GlobalDanceConfig {
  const globalDanceConfigPath = path.join(DATA_DIR, "global_dance_config.json");
  const cfg: GlobalDanceConfig = {
    dance_limit: 280,
    dance_time_offset: 0
  };
  try {
    if (fs.existsSync(globalDanceConfigPath)) {
      const parsed = JSON.parse(fs.readFileSync(globalDanceConfigPath, "utf8"));
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.dance_limit === "number" && Number.isFinite(parsed.dance_limit) && parsed.dance_limit >= 1) {
          cfg.dance_limit = Math.round(parsed.dance_limit);
        }
        if (typeof parsed.dance_time_offset === "number" && Number.isFinite(parsed.dance_time_offset)) {
          cfg.dance_time_offset = Math.round(parsed.dance_time_offset * 100) / 100;
        }
        if (typeof parsed.updatedAt === "string" && parsed.updatedAt.trim()) {
          cfg.updatedAt = parsed.updatedAt.trim();
        }
      }
    }
  } catch (e) {}
  return cfg;
}

export function writeGlobalDanceConfig(updates: Partial<GlobalDanceConfig>): GlobalDanceConfig {
  const current = readGlobalDanceConfig();
  const next: GlobalDanceConfig = {
    dance_limit:
      typeof updates.dance_limit === "number" && Number.isFinite(updates.dance_limit) && updates.dance_limit >= 1
        ? Math.round(updates.dance_limit)
        : current.dance_limit,
    dance_time_offset:
      typeof updates.dance_time_offset === "number" && Number.isFinite(updates.dance_time_offset)
        ? Math.round(updates.dance_time_offset * 100) / 100
        : current.dance_time_offset,
    updatedAt: updates.updatedAt || new Date().toISOString()
  };
  const globalDanceConfigPath = path.join(DATA_DIR, "global_dance_config.json");
  atomicWriteFileSync(globalDanceConfigPath, JSON.stringify(next, null, 2));
  return next;
}

export const SYSTEM_GLOBAL_AUTO_KICK_ENTRIES: Record<string, { username: string; reason: string; systemGlobal: boolean }> = {};

export function ensureSystemGlobalAutoKickUsers(data: any): boolean {
  if (!data || typeof data !== "object") return false;
  let changed = false;
  if (!data.auto_kick_list || typeof data.auto_kick_list !== "object" || Array.isArray(data.auto_kick_list)) {
    data.auto_kick_list = {};
    changed = true;
  }
  if (!data._removed_mm130_autokick_v1) {
    for (const [k, v] of Object.entries(data.auto_kick_list)) {
      const cleanKey = String(k || "").toLowerCase().replace(/^@/, "").trim();
      const cleanUser = String((v as any)?.username || "").toLowerCase().replace(/^@/, "").trim();
      if (cleanKey === "mm_130" || cleanUser === "mm_130") {
        delete data.auto_kick_list[k];
        changed = true;
      }
    }
    data._removed_mm130_autokick_v1 = true;
    changed = true;
  }
  for (const [key, entry] of Object.entries(SYSTEM_GLOBAL_AUTO_KICK_ENTRIES)) {
    const existing = data.auto_kick_list[key];
    if (!existing || typeof existing !== "object") {
      data.auto_kick_list[key] = {
        username: entry.username,
        reason: entry.reason,
        addedAt: new Date().toISOString(),
        systemGlobal: true
      };
      changed = true;
    } else {
      if (!existing.username) {
        existing.username = entry.username;
        changed = true;
      }
      if (!existing.reason) {
        existing.reason = entry.reason;
        changed = true;
      }
      if (!existing.systemGlobal) {
        existing.systemGlobal = true;
        changed = true;
      }
    }
  }
  return changed;
}

export function applyEmoteDurationSub1sMigration(data: any): boolean {
  if (!data || typeof data !== "object") return false;
  let changed = false;

  if (ensureSystemGlobalAutoKickUsers(data)) {
    changed = true;
  }

  if (!data._emote_dur_sub_1s_v6) {
    const nextDurations: Record<string, number> = {};
    if (data.custom_emote_durations && typeof data.custom_emote_durations === "object") {
      for (const [k, rawVal] of Object.entries(data.custom_emote_durations)) {
        const parsed = parseFloat(String(rawVal));
        if (!isNaN(parsed) && parsed > 0) {
          nextDurations[k] = Math.max(0.5, Number((parsed - 1).toFixed(2)));
        }
      }
    }
    data.custom_emote_durations = nextDurations;
    data._emote_dur_sub_025_v1 = true;
    data._emote_dur_sub_v2 = true;
    data._emote_dur_fix_v4 = true;
    data._emote_dur_sub_1s_v5 = true;
    data._emote_dur_sub_1s_v6 = true;
    changed = true;
  }

  if (!data._emote_dur_add_05s_v7) {
    const nextDurations: Record<string, number> = {};
    if (data.custom_emote_durations && typeof data.custom_emote_durations === "object") {
      for (const [k, rawVal] of Object.entries(data.custom_emote_durations)) {
        const parsed = parseFloat(String(rawVal));
        if (!isNaN(parsed) && parsed > 0) {
          nextDurations[k] = Math.max(0.5, Number((parsed + 0.5).toFixed(2)));
        }
      }
    }
    Object.assign(nextDurations, ROM_SWALIF_DEFAULT_DURATIONS);
    nextDurations["سولو"] = 7.5;
    data.custom_emote_durations = nextDurations;
    data._emote_dur_add_05s_v7 = true;
    changed = true;
  } else if (data.custom_emote_durations && (data.custom_emote_durations["سولو"] === undefined || data.custom_emote_durations["سولو"] === 7)) {
    data.custom_emote_durations["سولو"] = 7.5;
    changed = true;
  }

  if (typeof data.dance_time_offset !== "number" || !Number.isFinite(data.dance_time_offset)) {
    const globalCfg = readGlobalDanceConfig();
    data.dance_time_offset = globalCfg.dance_time_offset;
    changed = true;
  }

  return changed;
}

interface CandidateSnapshot {
  key: "primary" | "backup" | "vault" | "permanentVault" | "master" | "preferred";
  priority: number;
  mtimeMs: number;
  rev: number;
  updatedAt: number;
  data: any;
}

export function loadMasterVaultMap(): Record<string, any> {
  const masterVaultPath = path.join(DATA_DIR, "permanent_memory_master.json");
  try {
    if (fs.existsSync(masterVaultPath)) {
      const parsed = JSON.parse(fs.readFileSync(masterVaultPath, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {}
  return {};
}

export function saveMasterVaultMap(masterObj: Record<string, any>): void {
  const masterVaultPath = path.join(DATA_DIR, "permanent_memory_master.json");
  atomicWriteFileSync(masterVaultPath, JSON.stringify(masterObj, null, 2));
}

export function cleanupStaleTmpFiles(maxAgeMs: number = 5 * 60 * 1000): number {
  let removed = 0;
  const now = Date.now();
  const dirs = [DATA_DIR, path.join(DATA_DIR, "vaults")];
  for (const dir of dirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir)) {
        if (!file.includes(".tmp.")) continue;
        const fullPath = path.join(dir, file);
        try {
          const st = fs.statSync(fullPath);
          if (st.isFile() && now - (st.mtimeMs || 0) >= maxAgeMs) {
            fs.unlinkSync(fullPath);
            removed++;
          }
        } catch (e) {}
      }
    } catch (e) {}
  }
  return removed;
}

export function pickNewestBotSnapshot(
  botId: string,
  masterCache?: Record<string, any> | null
): { data: any | null; sourceCount: number; candidates: CandidateSnapshot[] } {
  const paths = getBotDataPaths(botId);
  const candidates: CandidateSnapshot[] = [];

  const tryLoadFile = (
    filePath: string,
    key: "primary" | "backup" | "vault" | "permanentVault",
    priority: number
  ) => {
    try {
      if (!fs.existsSync(filePath)) return;
      const raw = fs.readFileSync(filePath, "utf8");
      if (!raw || raw.trim().length <= 2) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const st = fs.statSync(filePath);
        candidates.push({
          key,
          priority,
          mtimeMs: st.mtimeMs || 0,
          rev: Number(parsed._rev) || 0,
          updatedAt: Number(parsed._updatedAt) || 0,
          data: parsed
        });
      }
    } catch (e) {}
  };

  // Higher priority = lower number when tie-breaking equal _rev/_updatedAt
  tryLoadFile(paths.primary, "primary", 1);
  tryLoadFile(paths.backup, "backup", 2);
  tryLoadFile(paths.vault, "vault", 3);
  tryLoadFile(paths.permanentVault, "permanentVault", 4);

  let masterEntry: any = null;
  let masterMtime = 0;
  if (masterCache && masterCache[botId] && typeof masterCache[botId] === "object") {
    masterEntry = masterCache[botId];
  } else if (masterCache === undefined && fs.existsSync(paths.masterVault)) {
    try {
      const rawMaster = JSON.parse(fs.readFileSync(paths.masterVault, "utf8"));
      if (rawMaster && rawMaster[botId] && typeof rawMaster[botId] === "object") {
        masterEntry = rawMaster[botId];
        masterMtime = fs.statSync(paths.masterVault).mtimeMs || 0;
      }
    } catch (e) {}
  }
  if (masterEntry) {
    candidates.push({
      key: "master",
      priority: 5,
      mtimeMs: masterMtime,
      rev: Number(masterEntry._rev) || 0,
      updatedAt: Number(masterEntry._updatedAt) || 0,
      data: masterEntry
    });
  }

  if (candidates.length === 0) {
    return { data: null, sourceCount: 0, candidates: [] };
  }

  candidates.sort((a, b) => {
    if (a.rev !== b.rev) return b.rev - a.rev;
    if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;

    // For legacy snapshots without _rev/_updatedAt: prefer primary if intact, else newest mtime
    if (a.priority === 1 && b.priority !== 1) return -1;
    if (b.priority === 1 && a.priority !== 1) return 1;
    if (Math.abs(a.mtimeMs - b.mtimeMs) > 1000) return b.mtimeMs - a.mtimeMs;
    return a.priority - b.priority;
  });

  return { data: candidates[0].data, sourceCount: candidates.length, candidates };
}

export function healBotDataVaults(
  botId: string,
  preferredData?: any,
  masterCache?: Record<string, any> | null
): { data: any | null; healedDisk: boolean; healedMaster: boolean } {
  const paths = getBotDataPaths(botId);
  const { candidates } = pickNewestBotSnapshot(botId, masterCache);

  if (preferredData && typeof preferredData === "object" && !Array.isArray(preferredData)) {
    candidates.push({
      key: "preferred",
      priority: 0,
      mtimeMs: Date.now(),
      rev: Number(preferredData._rev) || 0,
      updatedAt: Number(preferredData._updatedAt) || 0,
      data: preferredData
    });
    candidates.sort((a, b) => {
      if (a.rev !== b.rev) return b.rev - a.rev;
      if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;
      return a.priority - b.priority;
    });
  }

  if (candidates.length === 0) {
    return { data: null, healedDisk: false, healedMaster: false };
  }

  const winning = JSON.parse(JSON.stringify(candidates[0].data));
  const winRev = Number(winning._rev) || 0;
  const winTs = Number(winning._updatedAt) || 0;
  if (winRev <= 0) {
    winning._rev = 1;
    if (!winning._updatedAt) winning._updatedAt = Date.now();
  }
  applyEmoteDurationSub1sMigration(winning);

  const finalRev = Number(winning._rev) || 1;
  const finalTs = Number(winning._updatedAt) || 0;
  const candidateByKey = new Map<string, CandidateSnapshot>();
  for (const c of candidates) {
    if (!candidateByKey.has(c.key)) {
      candidateByKey.set(c.key, c);
    }
  }

  const fileTargets: Array<{ key: "primary" | "backup" | "vault" | "permanentVault"; filePath: string }> = [
    { key: "primary", filePath: paths.primary },
    { key: "backup", filePath: paths.backup },
    { key: "vault", filePath: paths.vault },
    { key: "permanentVault", filePath: paths.permanentVault }
  ];

  let jsonStr: string | null = null;
  let healedDisk = false;
  for (const target of fileTargets) {
    const existing = candidateByKey.get(target.key);
    const needsWrite =
      !existing ||
      existing.rev < finalRev ||
      (existing.rev === finalRev && existing.updatedAt + 1000 < finalTs) ||
      !fs.existsSync(target.filePath);
    if (needsWrite) {
      if (!jsonStr) jsonStr = JSON.stringify(winning, null, 2);
      atomicWriteFileSync(target.filePath, jsonStr);
      healedDisk = true;
    }
  }

  let healedMaster = false;
  const masterCand = candidateByKey.get("master");
  const masterLagging =
    !masterCand ||
    masterCand.rev < finalRev ||
    (masterCand.rev === finalRev && masterCand.updatedAt + 1000 < finalTs);

  if (masterLagging) {
    healedMaster = true;
    if (masterCache) {
      masterCache[botId] = winning;
    } else {
      const loadedMaster = loadMasterVaultMap();
      loadedMaster[botId] = winning;
      saveMasterVaultMap(loadedMaster);
    }
  }

  return { data: winning, healedDisk, healedMaster };
}

export function readAuthoritativeBotData(
  botId: string,
  masterCache?: Record<string, any> | null
): any | null {
  const { data } = pickNewestBotSnapshot(botId, masterCache);
  if (!data) return null;
  const copy = JSON.parse(JSON.stringify(data));
  applyEmoteDurationSub1sMigration(copy);
  return copy;
}

export function writeAuthoritativeBotData(
  botId: string,
  payload: any,
  options: { updateMaster?: boolean; skipCloudSync?: boolean; preserveRevision?: boolean } = {}
): any {
  const paths = getBotDataPaths(botId);
  const existing = pickNewestBotSnapshot(botId, options.updateMaster === false ? null : undefined).data;
  const prevRev = Math.max(Number(existing?._rev) || 0, Number(payload?._rev) || 0);

  const nextRev = options.preserveRevision
    ? (Number(payload?._rev) || Math.max(prevRev, 1))
    : prevRev + 1;
  const nextUpdatedAt = options.preserveRevision
    ? (Number(payload?._updatedAt) || Date.now())
    : Date.now();

  const nextPayload = {
    ...payload,
    _rev: nextRev,
    _updatedAt: nextUpdatedAt
  };
  applyEmoteDurationSub1sMigration(nextPayload);

  const jsonStr = JSON.stringify(nextPayload, null, 2);

  atomicWriteFileSync(paths.primary, jsonStr);
  atomicWriteFileSync(paths.backup, jsonStr);
  atomicWriteFileSync(paths.vault, jsonStr);
  atomicWriteFileSync(paths.permanentVault, jsonStr);

  if (options.updateMaster !== false) {
    try {
      const masterObj = loadMasterVaultMap();
      masterObj[botId] = nextPayload;
      saveMasterVaultMap(masterObj);
    } catch (e) {}
  }

  if (!options.skipCloudSync) {
    scheduleSupabaseSyncBotData(botId, nextPayload);
  }

  return nextPayload;
}
