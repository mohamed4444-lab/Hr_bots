import fs from "fs";
import path from "path";
import { Bot } from "../types.js";

export interface SupabaseSyncStatus {
  provider: "supabase";
  configured: boolean;
  connected: boolean;
  schemaReady: boolean;
  lastSyncAt: string | null;
  syncedBotsCount: number | null;
  pendingSchemaSetup: boolean;
}

export interface SupabaseHydrationDeps {
  dataDir: string;
  getBots: () => Bot[];
  saveBots: (bots: Bot[], options?: { skipCloudSync?: boolean; allowDeletion?: boolean }) => void;
  getDeletedBotIds: () => string[];
  saveDeletedBotIds: (ids: string[], options?: { skipCloudSync?: boolean }) => void;
  readAuthoritativeBotData: (botId: string, masterCache?: Record<string, any> | null) => any | null;
  writeAuthoritativeBotData: (
    botId: string,
    payload: any,
    options?: { updateMaster?: boolean; skipCloudSync?: boolean; preserveRevision?: boolean }
  ) => any;
  healBotDataVaults?: (
    botId: string,
    preferredData?: any,
    masterCache?: Record<string, any> | null
  ) => { data: any | null; healedDisk: boolean; healedMaster: boolean };
  loadMasterVaultMap?: () => Record<string, any>;
  saveMasterVaultMap?: (masterObj: Record<string, any>) => void;
  onBotDataUpdatedFromCloud?: (botId: string) => void;
  mergeBotRecords?: (existing: Bot, incoming: Bot) => Bot;
  mergeBotMakerAccessStores?: (a: any, b: any) => any;
  mergeBotMakerCreatorsMaps?: (a: any, b: any) => any;
}

const syncStatus: SupabaseSyncStatus = {
  provider: "supabase",
  configured: false,
  connected: false,
  schemaReady: false,
  lastSyncAt: null,
  syncedBotsCount: null,
  pendingSchemaSetup: false
};

let hydrationDeps: SupabaseHydrationDeps | null = null;
let hasCompletedInitialHydration = false;
let isFullSyncRunning = false;
let schemaMissingLogged = false;
let retryTimer: NodeJS.Timeout | null = null;
let periodicSyncTimer: NodeJS.Timeout | null = null;

let botsSyncTimer: NodeJS.Timeout | null = null;
let pendingBotsPayload: Bot[] | null = null;

const botDataSyncTimers = new Map<string, NodeJS.Timeout>();
const pendingBotDataPayloads = new Map<string, any>();

const kvSyncTimers = new Map<string, NodeJS.Timeout>();
const pendingKvPayloads = new Map<string, any>();

export function isPrimaryCloudWriter(): boolean {
  if (process.env.DISABLE_BOT_RUNNER === "true" || process.env.IS_PREVIEW === "true") return false;
  const kService = (process.env.K_SERVICE || "").toLowerCase();
  const appUrl = (process.env.APP_URL || "").toLowerCase();
  if (kService.includes("ais-pre") || appUrl.includes("ais-pre")) return false;
  return true;
}

function getCredentials(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  if (!url || !key || !/^https?:\/\//i.test(url)) {
    return null;
  }
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  const configured = getCredentials() !== null;
  syncStatus.configured = configured;
  return configured;
}

export function getSupabaseSyncStatus(): SupabaseSyncStatus {
  syncStatus.configured = isSupabaseConfigured();
  return { ...syncStatus };
}

async function supabaseRequest(
  endpointPath: string,
  options: {
    method?: string;
    body?: any;
    prefer?: string;
    timeoutMs?: number;
  } = {}
): Promise<{ ok: boolean; status: number; data: any; isMissingTable: boolean }> {
  const creds = getCredentials();
  if (!creds) {
    return { ok: false, status: 0, data: null, isMissingTable: false };
  }

  const headers: Record<string, string> = {
    apikey: creds.key,
    Authorization: `Bearer ${creds.key}`,
    "Content-Type": "application/json"
  };
  if (options.prefer) {
    headers["Prefer"] = options.prefer;
  }

  try {
    const res = await fetch(`${creds.url}/rest/v1/${endpointPath}`, {
      method: options.method || "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(options.timeoutMs || 10000)
    });

    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }

    const isMissingTable =
      res.status === 404 ||
      (parsed && typeof parsed === "object" && parsed.code === "PGRST205");

    if (isMissingTable) {
      syncStatus.connected = true;
      syncStatus.schemaReady = false;
      syncStatus.pendingSchemaSetup = true;
      if (!schemaMissingLogged) {
        schemaMissingLogged = true;
        console.warn("⚠️ [Supabase] Connected, waiting for tables (public.bots, public.bot_data, public.app_kv) to be created via SQL Editor.");
      }
      return { ok: false, status: res.status, data: parsed, isMissingTable: true };
    }

    if (res.ok) {
      syncStatus.connected = true;
      syncStatus.schemaReady = true;
      syncStatus.pendingSchemaSetup = false;
      schemaMissingLogged = false;
    }

    return { ok: res.ok, status: res.status, data: parsed, isMissingTable: false };
  } catch (err) {
    syncStatus.connected = false;
    return { ok: false, status: 0, data: null, isMissingTable: false };
  }
}

function parseIsoTimeMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  const parsed = new Date(String(val)).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function fallbackMergeBots(existing: Bot, incoming: Bot): Bot {
  const eUpdated = parseIsoTimeMs(existing.updatedAt || existing.createdAt);
  const iUpdated = parseIsoTimeMs(incoming.updatedAt || incoming.createdAt);
  const incomingIsNewer = iUpdated >= eUpdated;
  const base: Bot = incomingIsNewer ? { ...existing, ...incoming } : { ...incoming, ...existing };

  const eRoomTs = parseIsoTimeMs(existing.roomUpdatedAt);
  const iRoomTs = parseIsoTimeMs(incoming.roomUpdatedAt);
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
  }

  const eTokTs = parseIsoTimeMs(existing.tokenUpdatedAt);
  const iTokTs = parseIsoTimeMs(incoming.tokenUpdatedAt);
  if (eTokTs > iTokTs && existing.token) {
    base.token = existing.token;
    base.tokenUpdatedAt = existing.tokenUpdatedAt;
  } else if (iTokTs > eTokTs && incoming.token) {
    base.token = incoming.token;
    base.tokenUpdatedAt = incoming.tokenUpdatedAt;
  }

  base.isCustomCode = Boolean(incomingIsNewer ? incoming.isCustomCode : existing.isCustomCode);
  if (base.isCustomCode) {
    base.code = (incomingIsNewer ? incoming.code : existing.code) || existing.code || incoming.code || "";
  } else {
    base.code = "";
  }
  return base;
}

function fallbackMergeAccess(a: any, b: any): any {
  const emp = { ...(a?.employees || {}), ...(b?.employees || {}) };
  const blk = { ...(a?.blocked || {}), ...(b?.blocked || {}) };
  const maxTs = Math.max(parseIsoTimeMs(a?.updatedAt), parseIsoTimeMs(b?.updatedAt));
  return {
    updatedAt: maxTs > 0 ? new Date(maxTs).toISOString() : new Date().toISOString(),
    employees: emp,
    blocked: blk,
    revokedEmployees: { ...(a?.revokedEmployees || {}), ...(b?.revokedEmployees || {}) },
    unblockedUsers: { ...(a?.unblockedUsers || {}), ...(b?.unblockedUsers || {}) }
  };
}

async function pushBotsNow(bots: Bot[], options: { bypassHydrationGuard?: boolean } = {}): Promise<void> {
  if (!isPrimaryCloudWriter() || !isSupabaseConfigured() || !syncStatus.schemaReady) return;
  if (hydrationDeps && !hasCompletedInitialHydration && !options.bypassHydrationGuard) return;

  const nowIso = new Date().toISOString();
  const rows = bots.map(bot => {
    const cleanBot = { ...bot };
    delete cleanBot.pid;
    if (!cleanBot.isCustomCode) cleanBot.code = "";
    if (cleanBot.stoppedByUser === true) cleanBot.status = "Stopped";
    return {
      id: cleanBot.id,
      payload: cleanBot,
      status: cleanBot.status,
      stopped_by_user: !!cleanBot.stoppedByUser,
      updated_at: cleanBot.updatedAt || nowIso
    };
  });

  if (rows.length > 0) {
    const res = await supabaseRequest("bots?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: rows
    });
    if (res.ok) {
      syncStatus.lastSyncAt = new Date().toISOString();
      syncStatus.syncedBotsCount = rows.length;
    }
  }
}

async function pushBotDataNow(botId: string, payload: any, options: { bypassHydrationGuard?: boolean } = {}): Promise<void> {
  if (!isPrimaryCloudWriter() || !botId || !payload || !isSupabaseConfigured() || !syncStatus.schemaReady) return;
  if (hydrationDeps && !hasCompletedInitialHydration && !options.bypassHydrationGuard) return;

  const rev = Number(payload._rev) || 1;
  const row = {
    bot_id: botId,
    payload,
    rev,
    updated_at: new Date().toISOString()
  };

  const res = await supabaseRequest("bot_data?on_conflict=bot_id", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: row
  });
  if (res.ok) {
    syncStatus.lastSyncAt = new Date().toISOString();
  }
}

async function pushKvNow(key: string, payload: any, options: { bypassHydrationGuard?: boolean } = {}): Promise<boolean> {
  if (!isPrimaryCloudWriter() || !key || payload === undefined || !isSupabaseConfigured()) return false;
  if (hydrationDeps && !hasCompletedInitialHydration && !options.bypassHydrationGuard) {
    pendingKvPayloads.set(key, payload);
    return false;
  }

  if (!syncStatus.schemaReady) {
    const probe = await supabaseRequest("bots?select=id&limit=1");
    if (probe.isMissingTable || !probe.ok) {
      pendingKvPayloads.set(key, payload);
      return false;
    }
  }
  const res = await supabaseRequest("app_kv?on_conflict=key", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: {
      key,
      payload,
      updated_at: new Date().toISOString()
    }
  });
  if (res.ok) {
    syncStatus.lastSyncAt = new Date().toISOString();
    return true;
  }
  pendingKvPayloads.set(key, payload);
  return false;
}

export async function pushKvImmediate(key: string, payload: any): Promise<boolean> {
  if (!isPrimaryCloudWriter() || !key || payload === undefined || !isSupabaseConfigured()) return false;
  const existingTimer = kvSyncTimers.get(key);
  if (existingTimer) {
    clearTimeout(existingTimer);
    kvSyncTimers.delete(key);
  }
  pendingKvPayloads.delete(key);
  return pushKvNow(key, payload);
}

export function scheduleSupabaseSyncBots(bots: Bot[]): void {
  if (!isPrimaryCloudWriter() || !isSupabaseConfigured()) return;
  pendingBotsPayload = bots.map(b => ({ ...b }));
  if (hydrationDeps && !hasCompletedInitialHydration) return;
  if (botsSyncTimer) clearTimeout(botsSyncTimer);
  botsSyncTimer = setTimeout(() => {
    botsSyncTimer = null;
    const toPush = pendingBotsPayload;
    pendingBotsPayload = null;
    if (toPush) {
      void pushBotsNow(toPush);
    }
  }, 600);
}

export function scheduleSupabaseSyncBotData(botId: string, payload: any): void {
  if (!isPrimaryCloudWriter() || !botId || !payload || !isSupabaseConfigured()) return;
  pendingBotDataPayloads.set(botId, payload);
  if (hydrationDeps && !hasCompletedInitialHydration) return;
  const existingTimer = botDataSyncTimers.get(botId);
  if (existingTimer) clearTimeout(existingTimer);
  const timer = setTimeout(() => {
    botDataSyncTimers.delete(botId);
    const toPush = pendingBotDataPayloads.get(botId);
    pendingBotDataPayloads.delete(botId);
    if (toPush) {
      void pushBotDataNow(botId, toPush);
    }
  }, 900);
  botDataSyncTimers.set(botId, timer);
}

export function scheduleSupabaseSyncKv(key: string, payload: any): void {
  if (!isPrimaryCloudWriter() || !key || payload === undefined || !isSupabaseConfigured()) return;
  pendingKvPayloads.set(key, payload);
  if (hydrationDeps && !hasCompletedInitialHydration) return;
  const existingTimer = kvSyncTimers.get(key);
  if (existingTimer) clearTimeout(existingTimer);
  const timer = setTimeout(() => {
    kvSyncTimers.delete(key);
    const toPush = pendingKvPayloads.get(key);
    pendingKvPayloads.delete(key);
    if (toPush !== undefined) {
      void pushKvNow(key, toPush);
    }
  }, 700);
  kvSyncTimers.set(key, timer);
}

export async function syncSupabaseDeleteBot(botId: string): Promise<void> {
  if (!isPrimaryCloudWriter() || !botId || !isSupabaseConfigured() || !syncStatus.schemaReady) return;
  const encodedId = encodeURIComponent(botId);
  await Promise.allSettled([
    supabaseRequest(`bots?id=eq.${encodedId}`, { method: "DELETE" }),
    supabaseRequest(`bot_data?bot_id=eq.${encodedId}`, { method: "DELETE" })
  ]);
  syncStatus.lastSyncAt = new Date().toISOString();
}

function writeJsonSafe(filePath: string, data: any): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    try {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
    } catch {}
  }
}

function readJsonSafe(filePath: string): any | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function kvValuesEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

async function runFullSyncCycle(deps: SupabaseHydrationDeps): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  if (isFullSyncRunning) return hasCompletedInitialHydration;
  isFullSyncRunning = true;

  try {
    const canWriteCloud = isPrimaryCloudWriter();
    const vaultsDir = path.join(deps.dataDir, "vaults");
    const mergeBot = deps.mergeBotRecords || fallbackMergeBots;
    const mergeAccess = deps.mergeBotMakerAccessStores || fallbackMergeAccess;

    // Probe schema readiness first
    const probe = await supabaseRequest("bots?select=id&limit=1");
    if (probe.isMissingTable || !probe.ok) {
      return false;
    }

    // 1. Sync app_kv
    const kvRes = await supabaseRequest("app_kv?select=key,payload,updated_at");
    const cloudKvMap = new Map<string, any>();
    if (kvRes.ok && Array.isArray(kvRes.data)) {
      for (const row of kvRes.data) {
        if (row && row.key) cloudKvMap.set(row.key, row.payload);
      }
    }

    const kvPushTasks: Array<Promise<any>> = [];
    const queueKvPush = (key: string, payload: any) => {
      if (!canWriteCloud) return;
      if (kvValuesEqual(cloudKvMap.get(key), payload)) return;
      kvPushTasks.push(pushKvNow(key, payload, { bypassHydrationGuard: true }));
    };

    // 1a. deleted_bots union
    const localDeleted = deps.getDeletedBotIds();
    const cloudDeleted = Array.isArray(cloudKvMap.get("deleted_bots")) ? cloudKvMap.get("deleted_bots") : [];
    const deletedSet = new Set<string>([...localDeleted, ...cloudDeleted]);
    const mergedDeleted = Array.from(deletedSet);
    if (mergedDeleted.length !== localDeleted.length) {
      deps.saveDeletedBotIds(mergedDeleted, { skipCloudSync: true });
    }
    queueKvPush("deleted_bots", mergedDeleted);

    // 1b. bot_maker_config (preserve pending local saves; newest updatedAt wins)
    const makerCfgPath = path.join(deps.dataDir, "bot_maker_config.json");
    const localMakerCfg = pendingKvPayloads.get("bot_maker_config") || readJsonSafe(makerCfgPath) || readJsonSafe(`${makerCfgPath}.backup`);
    const cloudMakerCfg = cloudKvMap.get("bot_maker_config");
    if (canWriteCloud && pendingKvPayloads.has("bot_maker_config") && localMakerCfg) {
      pendingKvPayloads.delete("bot_maker_config");
      queueKvPush("bot_maker_config", localMakerCfg);
    } else if (localMakerCfg && cloudMakerCfg) {
      const lTs = localMakerCfg.updatedAt ? new Date(localMakerCfg.updatedAt).getTime() : 0;
      const cTs = cloudMakerCfg.updatedAt ? new Date(cloudMakerCfg.updatedAt).getTime() : 0;
      if (cTs > lTs) {
        writeJsonSafe(makerCfgPath, cloudMakerCfg);
        writeJsonSafe(`${makerCfgPath}.backup`, cloudMakerCfg);
      } else {
        queueKvPush("bot_maker_config", localMakerCfg);
      }
    } else if (cloudMakerCfg && !localMakerCfg) {
      writeJsonSafe(makerCfgPath, cloudMakerCfg);
      writeJsonSafe(`${makerCfgPath}.backup`, cloudMakerCfg);
    } else if (localMakerCfg && !cloudMakerCfg) {
      queueKvPush("bot_maker_config", localMakerCfg);
    }

    // 1b-hist. bot_maker_config_history
    const makerHistPath = path.join(deps.dataDir, "bot_maker_config_history.json");
    const localHistRaw = readJsonSafe(makerHistPath);
    const cloudHistRaw = cloudKvMap.get("bot_maker_config_history");
    const localHistList: any[] = Array.isArray(localHistRaw) ? localHistRaw : [];
    const cloudHistList: any[] = Array.isArray(cloudHistRaw) ? cloudHistRaw : [];
    if (localHistList.length > 0 || cloudHistList.length > 0) {
      const histMap = new Map<string, any>();
      for (const item of [...cloudHistList, ...localHistList]) {
        if (item && item.id && item.config) histMap.set(String(item.id), item);
      }
      const mergedHist = Array.from(histMap.values())
        .sort((a, b) => parseIsoTimeMs(b.savedAt) - parseIsoTimeMs(a.savedAt))
        .slice(0, 30);
      writeJsonSafe(makerHistPath, mergedHist);
      queueKvPush("bot_maker_config_history", mergedHist);
    }

  // 1c. bot_maker_creators (union all primary/backup/vault + cloud)
    const creatorsPath = path.join(deps.dataDir, "bot_maker_creators.json");
    const creatorsBackupPath = `${creatorsPath}.backup`;
    const creatorsVaultPath = path.join(vaultsDir, "bot_maker_creators.vault.json");
    const localCreators =
      pendingKvPayloads.get("bot_maker_creators") ||
      readJsonSafe(creatorsPath) ||
      readJsonSafe(creatorsBackupPath) ||
      readJsonSafe(creatorsVaultPath) ||
      {};
    pendingKvPayloads.delete("bot_maker_creators");
    const cloudCreators = cloudKvMap.get("bot_maker_creators") || {};
    const mergedCreators: Record<string, any> = deps.mergeBotMakerCreatorsMaps
      ? deps.mergeBotMakerCreatorsMaps(cloudCreators, localCreators)
      : { ...cloudCreators, ...localCreators };
    for (const [uid, rec] of Object.entries(mergedCreators)) {
      if (!rec) continue;
      const allIds = Array.from(
        new Set([
          ...(Array.isArray(rec.botIds) ? rec.botIds : []),
          ...(rec.botId ? [rec.botId] : [])
        ].filter(Boolean))
      ).filter(id => !deletedSet.has(id));
      if (allIds.length === 0) {
        delete mergedCreators[uid];
      } else {
        mergedCreators[uid] = {
          ...rec,
          botId: allIds.includes(rec.botId) ? rec.botId : allIds[allIds.length - 1],
          botIds: allIds
        };
      }
    }
    if (Object.keys(mergedCreators).length > 0) {
      writeJsonSafe(creatorsPath, mergedCreators);
      writeJsonSafe(creatorsBackupPath, mergedCreators);
      writeJsonSafe(creatorsVaultPath, mergedCreators);
      queueKvPush("bot_maker_creators", mergedCreators);
    }

    // 1d. bot_maker_conversations
    const convPath = path.join(deps.dataDir, "bot_maker_conversations.json");
    const localConvs = readJsonSafe(convPath) || {};
    const cloudConvs = cloudKvMap.get("bot_maker_conversations") || {};
    const mergedConvs: Record<string, any> = { ...cloudConvs, ...localConvs };
    if (Object.keys(mergedConvs).length > 0) {
      writeJsonSafe(convPath, mergedConvs);
      queueKvPush("bot_maker_conversations", mergedConvs);
    }

    // 1e. global_dance_config
    const globalDancePath = path.join(deps.dataDir, "global_dance_config.json");
    const localGlobalDance = readJsonSafe(globalDancePath);
    const cloudGlobalDance = cloudKvMap.get("global_dance_config");
    if (!localGlobalDance && cloudGlobalDance) {
      writeJsonSafe(globalDancePath, cloudGlobalDance);
    } else if (localGlobalDance && cloudGlobalDance) {
      const lDanceTs = parseIsoTimeMs(localGlobalDance.updatedAt);
      const cDanceTs = parseIsoTimeMs(cloudGlobalDance.updatedAt);
      if (cDanceTs > lDanceTs) {
        writeJsonSafe(globalDancePath, cloudGlobalDance);
      } else {
        queueKvPush("global_dance_config", localGlobalDance);
      }
    } else if (localGlobalDance) {
      queueKvPush("global_dance_config", localGlobalDance);
    }

    // 1f. bot_maker_access (union-merge employees & blocked users with revocation tombstones; never let empty wipe employees!)
    const accessPath = path.join(deps.dataDir, "bot_maker_access.json");
    const accessBackupPath = `${accessPath}.backup`;
    const accessVaultPath = path.join(vaultsDir, "bot_maker_access.vault.json");
    let localAccess = pendingKvPayloads.get("bot_maker_access") || readJsonSafe(accessPath);
    pendingKvPayloads.delete("bot_maker_access");
    for (const alt of [readJsonSafe(accessBackupPath), readJsonSafe(accessVaultPath)]) {
      if (alt) {
        localAccess = localAccess ? mergeAccess(localAccess, alt) : alt;
      }
    }
    const cloudAccess = cloudKvMap.get("bot_maker_access");
    if (localAccess || cloudAccess) {
      const mergedAccess = (localAccess && cloudAccess)
        ? mergeAccess(localAccess, cloudAccess)
        : (localAccess || cloudAccess);
      writeJsonSafe(accessPath, mergedAccess);
      writeJsonSafe(accessBackupPath, mergedAccess);
      writeJsonSafe(accessVaultPath, mergedAccess);
      queueKvPush("bot_maker_access", mergedAccess);
    }

    // 1f-tjrib. bot_tjrib_config (newest updatedAt wins)
    const tjribCfgPath = path.join(deps.dataDir, "bot_tjrib_config.json");
    const localTjribCfg = pendingKvPayloads.get("bot_tjrib_config") || readJsonSafe(tjribCfgPath) || readJsonSafe(`${tjribCfgPath}.backup`);
    const cloudTjribCfg = cloudKvMap.get("bot_tjrib_config");
    if (canWriteCloud && pendingKvPayloads.has("bot_tjrib_config") && localTjribCfg) {
      pendingKvPayloads.delete("bot_tjrib_config");
      queueKvPush("bot_tjrib_config", localTjribCfg);
    } else if (localTjribCfg && cloudTjribCfg) {
      const lTs = parseIsoTimeMs(localTjribCfg.updatedAt);
      const cTs = parseIsoTimeMs(cloudTjribCfg.updatedAt);
      if (cTs > lTs) {
        writeJsonSafe(tjribCfgPath, cloudTjribCfg);
        writeJsonSafe(`${tjribCfgPath}.backup`, cloudTjribCfg);
      } else {
        queueKvPush("bot_tjrib_config", localTjribCfg);
      }
    } else if (cloudTjribCfg && !localTjribCfg) {
      writeJsonSafe(tjribCfgPath, cloudTjribCfg);
      writeJsonSafe(`${tjribCfgPath}.backup`, cloudTjribCfg);
    } else if (localTjribCfg && !cloudTjribCfg) {
      queueKvPush("bot_tjrib_config", localTjribCfg);
    }

    // 1f-tjrib-rev. bot_tjrib_revisions
    const tjribRevPath = path.join(deps.dataDir, "bot_tjrib_revisions.json");
    const localRevRaw = readJsonSafe(tjribRevPath);
    const localRevList: any[] = Array.isArray(localRevRaw) ? localRevRaw : [];
    const cloudRevList: any[] = Array.isArray(cloudKvMap.get("bot_tjrib_revisions")) ? cloudKvMap.get("bot_tjrib_revisions") : [];
    if (localRevList.length > 0 || cloudRevList.length > 0) {
      const revMap = new Map<string, any>();
      for (const r of [...cloudRevList, ...localRevList]) {
        if (r && r.id) revMap.set(String(r.id), r);
      }
      const mergedRevs = Array.from(revMap.values())
        .sort((a, b) => parseIsoTimeMs(b.createdAt) - parseIsoTimeMs(a.createdAt))
        .slice(0, 40);
      writeJsonSafe(tjribRevPath, mergedRevs);
      const cloudRevChanged = mergedRevs.length !== cloudRevList.length ||
        mergedRevs.some((r, idx) => !cloudRevList[idx] || cloudRevList[idx].id !== r.id);
      if (canWriteCloud && cloudRevChanged) {
        kvPushTasks.push(pushKvNow("bot_tjrib_revisions", mergedRevs, { bypassHydrationGuard: true }));
      }
    }

    // 1f-tjrib-logs. bot_tjrib_logs
    const tjribLogsPath = path.join(deps.dataDir, "bot_tjrib_logs.json");
    const localLogRaw = readJsonSafe(tjribLogsPath);
    const localLogList: any[] = Array.isArray(localLogRaw) ? localLogRaw : [];
    const cloudLogList: any[] = Array.isArray(cloudKvMap.get("bot_tjrib_logs")) ? cloudKvMap.get("bot_tjrib_logs") : [];
    if (localLogList.length > 0 || cloudLogList.length > 0) {
      const logMap = new Map<string, any>();
      for (const l of [...cloudLogList, ...localLogList]) {
        if (l && l.id) logMap.set(String(l.id), l);
      }
      const mergedLogs = Array.from(logMap.values())
        .sort((a, b) => parseIsoTimeMs(b.createdAt) - parseIsoTimeMs(a.createdAt))
        .slice(0, 120);
      writeJsonSafe(tjribLogsPath, mergedLogs);
      queueKvPush("bot_tjrib_logs", mergedLogs);
    }

    // 1g. bot_maker_dm_messages
    const dmMessagesPath = path.join(deps.dataDir, "bot_maker_dm_messages.json");
    const dmVaultPath = path.join(vaultsDir, "bot_maker_dm_messages.vault.json");
    const localDmMsgs = readJsonSafe(dmMessagesPath) || readJsonSafe(`${dmMessagesPath}.backup`) || readJsonSafe(dmVaultPath);
    const cloudDmMsgs = cloudKvMap.get("bot_maker_dm_messages");
    if (!localDmMsgs && cloudDmMsgs) {
      writeJsonSafe(dmMessagesPath, cloudDmMsgs);
      writeJsonSafe(`${dmMessagesPath}.backup`, cloudDmMsgs);
      writeJsonSafe(dmVaultPath, cloudDmMsgs);
    } else if (localDmMsgs && cloudDmMsgs) {
      const localThreads = (localDmMsgs.threads && typeof localDmMsgs.threads === "object") ? localDmMsgs.threads : {};
      const cloudThreads = (cloudDmMsgs.threads && typeof cloudDmMsgs.threads === "object") ? cloudDmMsgs.threads : {};
      const mergedThreads: Record<string, any> = { ...cloudThreads };
      for (const [cid, lThread] of Object.entries(localThreads) as [string, any][]) {
        const cThread = mergedThreads[cid];
        if (!cThread) {
          mergedThreads[cid] = lThread;
        } else {
          const msgMap = new Map<string, any>();
          for (const m of (Array.isArray(cThread.messages) ? cThread.messages : [])) {
            if (m && m.id) msgMap.set(m.id, m);
          }
          for (const m of (Array.isArray(lThread.messages) ? lThread.messages : [])) {
            if (m && m.id) msgMap.set(m.id, m);
          }
          const mergedMsgs = Array.from(msgMap.values())
            .sort((a, b) => parseIsoTimeMs(a.createdAt) - parseIsoTimeMs(b.createdAt))
            .slice(-100);
          const latest = mergedMsgs[mergedMsgs.length - 1];
          mergedThreads[cid] = {
            ...cThread,
            ...lThread,
            username: lThread.username || cThread.username || "",
            userId: lThread.userId || cThread.userId || "",
            messages: mergedMsgs,
            lastMessageAt: latest?.createdAt || lThread.lastMessageAt || cThread.lastMessageAt,
            lastMessagePreview: latest?.content
              ? String(latest.content).replace(/<#([0-9a-fA-F]{6})>/g, "").trim().slice(0, 140)
              : (lThread.lastMessagePreview || cThread.lastMessagePreview || "")
          };
        }
      }
      const mergedStore = {
        updatedAt: new Date().toISOString(),
        threads: mergedThreads
      };
      writeJsonSafe(dmMessagesPath, mergedStore);
      writeJsonSafe(`${dmMessagesPath}.backup`, mergedStore);
      writeJsonSafe(dmVaultPath, mergedStore);
      const cloudThreadKeys = Object.keys(cloudThreads).length;
      const mergedThreadKeys = Object.keys(mergedThreads).length;
      const dmChanged = mergedThreadKeys !== cloudThreadKeys || JSON.stringify(mergedThreads) !== JSON.stringify(cloudThreads);
      if (canWriteCloud && dmChanged) {
        kvPushTasks.push(pushKvNow("bot_maker_dm_messages", mergedStore, { bypassHydrationGuard: true }));
      }
    } else if (localDmMsgs && !cloudDmMsgs) {
      queueKvPush("bot_maker_dm_messages", localDmMsgs);
    }

    if (kvPushTasks.length > 0) {
      await Promise.allSettled(kvPushTasks);
    }

    // 2. Sync bots table (field-level monotonic merge so newer roomUpdatedAt & tokenUpdatedAt NEVER revert!)
    const localBots = deps.getBots().filter(b => !deletedSet.has(b.id));
    const cloudBotsRes = await supabaseRequest("bots?select=id,payload,status,stopped_by_user,updated_at");
    const cloudBotsMap = new Map<string, any>();
    const deleteTasks: Array<Promise<any>> = [];
    if (cloudBotsRes.ok && Array.isArray(cloudBotsRes.data)) {
      for (const row of cloudBotsRes.data) {
        if (!row || !row.id) continue;
        if (deletedSet.has(row.id)) {
          if (canWriteCloud) {
            deleteTasks.push(syncSupabaseDeleteBot(row.id));
          }
          continue;
        }
        cloudBotsMap.set(row.id, row);
      }
    }
    if (deleteTasks.length > 0) {
      await Promise.allSettled(deleteTasks);
    }

    const mergedBotsById = new Map<string, Bot>();
    for (const b of localBots) {
      mergedBotsById.set(b.id, b);
    }
    let localBotsChanged = false;
    let cloudBotsDiffers = false;
    for (const [id, row] of cloudBotsMap.entries()) {
      if (!row.payload || typeof row.payload !== "object") continue;
      const cloudBot: Bot = { ...row.payload };
      delete cloudBot.pid;
      if (row.stopped_by_user === true || cloudBot.stoppedByUser === true || cloudBot.status === "Stopped") {
        cloudBot.status = "Stopped";
        cloudBot.stoppedByUser = true;
      }

      const existingLocal = mergedBotsById.get(id);
      if (!existingLocal) {
        mergedBotsById.set(id, cloudBot);
        localBotsChanged = true;
        continue;
      }

      const mergedBot = mergeBot(existingLocal, cloudBot);
      mergedBotsById.set(id, mergedBot);
      if (JSON.stringify(mergedBot) !== JSON.stringify(existingLocal)) {
        localBotsChanged = true;
      }
      const cleanMerged = { ...mergedBot };
      delete cleanMerged.pid;
      if (!cleanMerged.isCustomCode) cleanMerged.code = "";
      if (cleanMerged.stoppedByUser === true) cleanMerged.status = "Stopped";
      if (JSON.stringify(cleanMerged) !== JSON.stringify(cloudBot)) {
        cloudBotsDiffers = true;
      }
    }

    const finalBots = Array.from(mergedBotsById.values());
    if (localBotsChanged) {
      deps.saveBots(finalBots, { skipCloudSync: true });
    }
    const missingInCloud = finalBots.some(b => !cloudBotsMap.has(b.id));
    if (canWriteCloud && (localBotsChanged || cloudBotsDiffers || missingInCloud)) {
      await pushBotsNow(finalBots, { bypassHydrationGuard: true });
    }

    // 3. Sync bot_data table (highest _rev / _updatedAt wins, zero loss) + heal all 5 disk vaults cleanly
    const cloudBotDataRes = await supabaseRequest("bot_data?select=bot_id,payload,rev");
    const cloudDataMap = new Map<string, { payload: any; rev: number }>();
    if (cloudBotDataRes.ok && Array.isArray(cloudBotDataRes.data)) {
      for (const row of cloudBotDataRes.data) {
        if (!row || !row.bot_id) continue;
        if (deletedSet.has(row.bot_id)) continue;
        cloudDataMap.set(row.bot_id, {
          payload: row.payload,
          rev: Number(row.rev) || Number(row.payload?._rev) || 0
        });
      }
    }

    // Load 4.8MB permanent_memory_master.json ONCE instead of 74 times inside the loop
    const masterMap = deps.loadMasterVaultMap ? deps.loadMasterVaultMap() : null;
    let masterDirty = false;
    let healedVaultsCount = 0;
    const botDataToPush: Array<{ botId: string; payload: any }> = [];

    for (const bot of finalBots) {
      const pendingLocal = pendingBotDataPayloads.get(bot.id);
      const localData = pendingLocal || deps.readAuthoritativeBotData(bot.id, masterMap);
      const cloudEntry = cloudDataMap.get(bot.id);

      const lRev = Number(localData?._rev) || 0;
      const cRev = Number(cloudEntry?.payload?._rev) || cloudEntry?.rev || 0;
      const lTs = Number(localData?._updatedAt) || 0;
      const cTs = Number(cloudEntry?.payload?._updatedAt) || 0;

      const cloudIsNewer = Boolean(
        cloudEntry?.payload &&
        (!localData || cRev > lRev || (cRev === lRev && cTs > lTs + 1000))
      );

      if (cloudIsNewer && cloudEntry?.payload) {
        pendingBotDataPayloads.delete(bot.id);
        if (deps.healBotDataVaults && masterMap) {
          const res = deps.healBotDataVaults(bot.id, cloudEntry.payload, masterMap);
          if (res.healedDisk) healedVaultsCount++;
          if (res.healedMaster) masterDirty = true;
        } else {
          deps.writeAuthoritativeBotData(bot.id, cloudEntry.payload, {
            updateMaster: !masterMap,
            skipCloudSync: true,
            preserveRevision: true
          });
          if (masterMap) {
            masterMap[bot.id] = cloudEntry.payload;
            masterDirty = true;
          }
        }
        try {
          deps.onBotDataUpdatedFromCloud?.(bot.id);
        } catch {}
        continue;
      }

      if (localData) {
        let authoritative = localData;
        if (deps.healBotDataVaults) {
          const res = deps.healBotDataVaults(bot.id, localData, masterMap);
          if (res.data) authoritative = res.data;
          if (res.healedDisk) healedVaultsCount++;
          if (res.healedMaster) masterDirty = true;
        }

        const aRev = Number(authoritative._rev) || 0;
        const aTs = Number(authoritative._updatedAt) || 0;
        const localIsNewerThanCloud =
          !cloudEntry ||
          aRev > cRev ||
          (aRev === cRev && aTs > cTs + 1000);

        if (canWriteCloud && localIsNewerThanCloud) {
          pendingBotDataPayloads.delete(bot.id);
          botDataToPush.push({ botId: bot.id, payload: authoritative });
        }
      }
    }

    if (masterDirty && masterMap && deps.saveMasterVaultMap) {
      deps.saveMasterVaultMap(masterMap);
    }

    if (canWriteCloud && botDataToPush.length > 0) {
      const BATCH_SIZE = 8;
      for (let i = 0; i < botDataToPush.length; i += BATCH_SIZE) {
        const chunk = botDataToPush.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
          chunk.map(item => pushBotDataNow(item.botId, item.payload, { bypassHydrationGuard: true }))
        );
      }
    }

    hasCompletedInitialHydration = true;
    syncStatus.lastSyncAt = new Date().toISOString();
    syncStatus.syncedBotsCount = finalBots.length;
    console.log(
      `☁️ [Supabase Sync] Synchronized ${finalBots.length} bots & authoritative memories cleanly (writer=${canWriteCloud}, healedVaults=${healedVaultsCount}, pushedData=${botDataToPush.length}).`
    );

    if (canWriteCloud) {
      void flushPendingSupabaseSyncs();
    }
    return true;
  } finally {
    isFullSyncRunning = false;
  }
}

export async function initAndHydrateSupabaseSync(deps: SupabaseHydrationDeps): Promise<void> {
  hydrationDeps = deps;
  if (!isSupabaseConfigured()) {
    return;
  }

  try {
    const synced = await Promise.race([
      runFullSyncCycle(deps),
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 30000))
    ]);

    if (synced) {
      hasCompletedInitialHydration = true;
    } else if (!retryTimer) {
      // Background retry every 25s until schema/network becomes ready
      retryTimer = setInterval(async () => {
        if (!hydrationDeps) return;
        if (hasCompletedInitialHydration && syncStatus.schemaReady) {
          if (retryTimer) {
            clearInterval(retryTimer);
            retryTimer = null;
          }
          return;
        }
        try {
          const ok = await runFullSyncCycle(hydrationDeps);
          if (ok) {
            hasCompletedInitialHydration = true;
            if (retryTimer) {
              clearInterval(retryTimer);
              retryTimer = null;
            }
          }
        } catch {}
      }, 25000);
    }
  } catch (err) {
    console.warn("⚠️ [Supabase Sync] Non-fatal boot sync warning, continuing with local atomic storage.");
  }

  if (!periodicSyncTimer) {
    periodicSyncTimer = setInterval(async () => {
      if (!hydrationDeps || !hasCompletedInitialHydration || !syncStatus.schemaReady) return;
      try {
        await runFullSyncCycle(hydrationDeps);
      } catch {}
    }, 3 * 60 * 1000);
  }
}

export async function flushPendingSupabaseSyncs(): Promise<void> {
  if (!isPrimaryCloudWriter() || !isSupabaseConfigured() || !syncStatus.schemaReady) return;
  const tasks: Promise<any>[] = [];
  if (pendingBotsPayload) {
    if (botsSyncTimer) {
      clearTimeout(botsSyncTimer);
      botsSyncTimer = null;
    }
    const p = pendingBotsPayload;
    pendingBotsPayload = null;
    tasks.push(pushBotsNow(p));
  }
  for (const [botId, p] of Array.from(pendingBotDataPayloads.entries())) {
    const t = botDataSyncTimers.get(botId);
    if (t) {
      clearTimeout(t);
      botDataSyncTimers.delete(botId);
    }
    pendingBotDataPayloads.delete(botId);
    if (p) tasks.push(pushBotDataNow(botId, p));
  }
  for (const [key, p] of Array.from(pendingKvPayloads.entries())) {
    const t = kvSyncTimers.get(key);
    if (t) {
      clearTimeout(t);
      kvSyncTimers.delete(key);
    }
    pendingKvPayloads.delete(key);
    if (p !== undefined) tasks.push(pushKvNow(key, p));
  }
  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}
