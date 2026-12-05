import fs from "fs";
import path from "path";
import { DATA_DIR, VAULTS_DIR } from "./storage.js";
import { atomicWriteFileSync } from "./botDataPersistence.js";
import { normalizeUsername } from "./botCreator.js";
import { scheduleSupabaseSyncKv } from "./supabaseSync.js";

export const BOT_MAKER_ACCESS_FILE = path.join(DATA_DIR, "bot_maker_access.json");
export const BOT_MAKER_ACCESS_VAULT_FILE = path.join(VAULTS_DIR, "bot_maker_access.vault.json");
export const BOT_MAKER_DM_MESSAGES_FILE = path.join(DATA_DIR, "bot_maker_dm_messages.json");
export const BOT_MAKER_DM_MESSAGES_VAULT_FILE = path.join(VAULTS_DIR, "bot_maker_dm_messages.vault.json");

export const EMPLOYEE_GRANT_MESSAGE = [
  "<#FFD700>مبروك عليك، تم منحك رتبة موظف! 👑",
  "",
  "<#FFD700>يمكنك الآن إنشاء بوتات دون أي قيود من حيث العدد.",
  "",
  "<#FFD700>• ملاحظة:",
  "",
  "<#FFD700>1/ يُمنع إنشاء بوتات متعددة في الغرفة نفسها.",
  "",
  "<#FFD700>2/ يُرجى احترام الموظفين الآخرين.",
  "",
  "<#FFD700>3/ أي إساءة في استخدام البوتات ستؤدي إلى سحب رتبة الموظف منك.",
  "",
  "<#FFD700>4/ يمكنك التحكم بجميع البوتات التي تنشئها، حتى لو لم تكن مالك الغرفة.",
  "",
  "<#FFD700>بالتوفيق لكم! البوتات لا تزال في مرحلة التطوير، وقد تحدث بعض الأخطاء."
].join("\n");

export const BLOCKED_USER_REPLY_MESSAGE =
  "<#FF0000>خدمتك <#E60000>تمت <#CC0000>حظرتها، <#B30000>لأي <#990000>استفسار <#800000>تواصل <#660000>مع <#4D0000>المطورين!!";

export interface BotMakerEmployeeEntry {
  key: string;
  userId?: string;
  username: string;
  conversationId?: string;
  grantedAt: string;
  dmNotified?: boolean;
  lastNotifiedAt?: string;
}

export interface BotMakerBlockedEntry {
  key: string;
  userId?: string;
  username?: string;
  conversationId?: string;
  blockedAt: string;
}

export interface BotMakerAccessStore {
  updatedAt: string;
  employees: Record<string, BotMakerEmployeeEntry>;
  blocked: Record<string, BotMakerBlockedEntry>;
  revokedEmployees?: Record<string, string>;
  unblockedUsers?: Record<string, string>;
}

export interface BotMakerDmMessage {
  id: string;
  sender: "user" | "admin" | "bot";
  content: string;
  createdAt: string;
}

export interface BotMakerDmThread {
  conversationId: string;
  userId: string;
  username: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  unreadCount: number;
  messages: BotMakerDmMessage[];
}

export interface BotMakerDmMessagesStore {
  updatedAt: string;
  threads: Record<string, BotMakerDmThread>;
}

const MAX_THREADS = 250;
const MAX_MESSAGES_PER_THREAD = 100;

function defaultAccessStore(): BotMakerAccessStore {
  return {
    updatedAt: new Date(0).toISOString(),
    employees: {},
    blocked: {},
    revokedEmployees: {},
    unblockedUsers: {}
  };
}

function defaultDmMessagesStore(): BotMakerDmMessagesStore {
  return {
    updatedAt: new Date(0).toISOString(),
    threads: {}
  };
}

export function makeCanonicalAccessKey(userId?: string | null, username?: string | null, conversationId?: string | null): string {
  const uid = String(userId || "").trim();
  if (uid) return uid;
  const uname = normalizeUsername(username);
  if (uname) return `u:${uname}`;
  const cid = String(conversationId || "").trim();
  if (cid) return `c:${cid}`;
  return `k_${Date.now()}`;
}

function parseIsoSafe(val?: string | null): number {
  if (!val) return 0;
  const ms = new Date(val).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function sanitizeAccessStoreObject(raw: any): BotMakerAccessStore | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return {
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date(0).toISOString(),
    employees: (raw.employees && typeof raw.employees === "object" && !Array.isArray(raw.employees))
      ? { ...raw.employees }
      : {},
    blocked: (raw.blocked && typeof raw.blocked === "object" && !Array.isArray(raw.blocked))
      ? { ...raw.blocked }
      : {},
    revokedEmployees: (raw.revokedEmployees && typeof raw.revokedEmployees === "object" && !Array.isArray(raw.revokedEmployees))
      ? { ...raw.revokedEmployees }
      : {},
    unblockedUsers: (raw.unblockedUsers && typeof raw.unblockedUsers === "object" && !Array.isArray(raw.unblockedUsers))
      ? { ...raw.unblockedUsers }
      : {}
  };
}

function getIdentityTokens(entry: { key?: string; userId?: string; username?: string; conversationId?: string }): string[] {
  const tokens: string[] = [];
  if (entry.key) tokens.push(String(entry.key).trim().toLowerCase());
  if (entry.userId) tokens.push(String(entry.userId).trim().toLowerCase());
  if (entry.username) {
    const uname = normalizeUsername(entry.username);
    if (uname) {
      tokens.push(uname);
      tokens.push(`u:${uname}`);
    }
  }
  if (entry.conversationId) {
    const cid = String(entry.conversationId).trim().toLowerCase();
    tokens.push(cid);
    tokens.push(`c:${cid}`);
  }
  return Array.from(new Set(tokens.filter(Boolean)));
}

function getMaxRevocationMsForEntry(
  entry: { key?: string; userId?: string; username?: string; conversationId?: string },
  tombstones?: Record<string, string>
): number {
  if (!tombstones) return 0;
  let maxMs = 0;
  for (const tok of getIdentityTokens(entry)) {
    const ts = tombstones[tok];
    if (ts) {
      const ms = parseIsoSafe(ts);
      if (ms > maxMs) maxMs = ms;
    }
  }
  return maxMs;
}

export function mergeBotMakerAccessStores(
  storeA?: Partial<BotMakerAccessStore> | null,
  storeB?: Partial<BotMakerAccessStore> | null
): BotMakerAccessStore {
  const a = sanitizeAccessStoreObject(storeA) || defaultAccessStore();
  const b = sanitizeAccessStoreObject(storeB) || defaultAccessStore();

  const mergeTombstones = (t1?: Record<string, string>, t2?: Record<string, string>): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const src of [t1 || {}, t2 || {}]) {
      for (const [k, v] of Object.entries(src)) {
        const cleanK = String(k || "").trim().toLowerCase();
        if (!cleanK || !v) continue;
        if (!out[cleanK] || parseIsoSafe(v) > parseIsoSafe(out[cleanK])) {
          out[cleanK] = v;
        }
      }
    }
    return out;
  };

  const revokedEmployees = mergeTombstones(a.revokedEmployees, b.revokedEmployees);
  const unblockedUsers = mergeTombstones(a.unblockedUsers, b.unblockedUsers);

  const mergedEmployees: Record<string, BotMakerEmployeeEntry> = {};
  const allEmployees = [...Object.entries(a.employees), ...Object.entries(b.employees)];
  for (const [rawKey, entry] of allEmployees) {
    if (!entry || typeof entry !== "object") continue;
    const revMs = getMaxRevocationMsForEntry({ ...entry, key: entry.key || rawKey }, revokedEmployees);
    const grantMs = parseIsoSafe(entry.grantedAt);
    if (revMs > grantMs) continue;

    let matchKey: string | null = null;
    for (const [mk, mEntry] of Object.entries(mergedEmployees)) {
      if (matchesIdentity(mEntry, entry.userId, entry.username, entry.conversationId) || mk === rawKey) {
        matchKey = mk;
        break;
      }
    }
    if (!matchKey) {
      const k = entry.key || makeCanonicalAccessKey(entry.userId, entry.username, entry.conversationId) || rawKey;
      mergedEmployees[k] = { ...entry, key: k };
    } else {
      const prev = mergedEmployees[matchKey];
      const finalUid = entry.userId || prev.userId;
      const finalUname = entry.username || prev.username;
      const finalCid = entry.conversationId || prev.conversationId;
      const k = makeCanonicalAccessKey(finalUid, finalUname, finalCid);
      delete mergedEmployees[matchKey];
      const latestGrant = parseIsoSafe(entry.grantedAt) >= parseIsoSafe(prev.grantedAt) ? entry.grantedAt : prev.grantedAt;
      mergedEmployees[k] = {
        key: k,
        userId: finalUid,
        username: finalUname,
        conversationId: finalCid,
        grantedAt: latestGrant || new Date().toISOString(),
        dmNotified: Boolean(prev.dmNotified || entry.dmNotified),
        lastNotifiedAt:
          parseIsoSafe(entry.lastNotifiedAt) >= parseIsoSafe(prev.lastNotifiedAt)
            ? (entry.lastNotifiedAt || prev.lastNotifiedAt)
            : prev.lastNotifiedAt
      };
    }
  }

  const mergedBlocked: Record<string, BotMakerBlockedEntry> = {};
  const allBlocked = [...Object.entries(a.blocked), ...Object.entries(b.blocked)];
  for (const [rawKey, entry] of allBlocked) {
    if (!entry || typeof entry !== "object") continue;
    const unblkMs = getMaxRevocationMsForEntry({ ...entry, key: entry.key || rawKey }, unblockedUsers);
    const blkMs = parseIsoSafe(entry.blockedAt);
    if (unblkMs > blkMs) continue;

    let matchKey: string | null = null;
    for (const [mk, mEntry] of Object.entries(mergedBlocked)) {
      if (matchesIdentity(mEntry, entry.userId, entry.username, entry.conversationId) || mk === rawKey) {
        matchKey = mk;
        break;
      }
    }
    if (!matchKey) {
      const k = entry.key || makeCanonicalAccessKey(entry.userId, entry.username, entry.conversationId) || rawKey;
      mergedBlocked[k] = { ...entry, key: k };
    } else {
      const prev = mergedBlocked[matchKey];
      const finalUid = entry.userId || prev.userId;
      const finalUname = entry.username || prev.username;
      const finalCid = entry.conversationId || prev.conversationId;
      const k = makeCanonicalAccessKey(finalUid, finalUname, finalCid);
      delete mergedBlocked[matchKey];
      mergedBlocked[k] = {
        key: k,
        userId: finalUid,
        username: finalUname,
        conversationId: finalCid,
        blockedAt: parseIsoSafe(entry.blockedAt) >= parseIsoSafe(prev.blockedAt)
          ? (entry.blockedAt || prev.blockedAt)
          : prev.blockedAt
      };
    }
  }

  const maxUpdated = Math.max(parseIsoSafe(a.updatedAt), parseIsoSafe(b.updatedAt));
  return {
    updatedAt: maxUpdated > 0 ? new Date(maxUpdated).toISOString() : new Date(0).toISOString(),
    employees: mergedEmployees,
    blocked: mergedBlocked,
    revokedEmployees,
    unblockedUsers
  };
}

export function loadBotMakerAccessStore(): BotMakerAccessStore {
  const paths = [BOT_MAKER_ACCESS_FILE, `${BOT_MAKER_ACCESS_FILE}.backup`, BOT_MAKER_ACCESS_VAULT_FILE];
  const loaded: Array<{ path: string; store: BotMakerAccessStore }> = [];

  for (const filePath of paths) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
        const sanitized = sanitizeAccessStoreObject(parsed);
        if (sanitized) {
          loaded.push({ path: filePath, store: sanitized });
        }
      }
    } catch {}
  }

  if (loaded.length === 0) {
    return defaultAccessStore();
  }

  let merged = loaded[0].store;
  for (let i = 1; i < loaded.length; i++) {
    merged = mergeBotMakerAccessStores(merged, loaded[i].store);
  }

  // Self-heal primary, backup, and vault files silently if any file is missing or lost entries
  const primary = loaded.find(l => l.path === BOT_MAKER_ACCESS_FILE)?.store;
  const primaryCount = primary ? (Object.keys(primary.employees).length + Object.keys(primary.blocked).length) : -1;
  const mergedCount = Object.keys(merged.employees).length + Object.keys(merged.blocked).length;
  const needsHeal =
    !primary ||
    primaryCount < mergedCount ||
    !fs.existsSync(`${BOT_MAKER_ACCESS_FILE}.backup`) ||
    !fs.existsSync(BOT_MAKER_ACCESS_VAULT_FILE) ||
    loaded.some(l => (Object.keys(l.store.employees).length + Object.keys(l.store.blocked).length) < mergedCount);

  if (needsHeal) {
    try {
      const jsonStr = JSON.stringify(merged, null, 2);
      atomicWriteFileSync(BOT_MAKER_ACCESS_FILE, jsonStr);
      atomicWriteFileSync(`${BOT_MAKER_ACCESS_FILE}.backup`, jsonStr);
      atomicWriteFileSync(BOT_MAKER_ACCESS_VAULT_FILE, jsonStr);
    } catch {}
  }

  return merged;
}

export function saveBotMakerAccessStore(
  store: BotMakerAccessStore,
  options?: { skipCloudSync?: boolean; skipMergeExisting?: boolean }
): BotMakerAccessStore {
  let mergedInput = sanitizeAccessStoreObject(store) || defaultAccessStore();
  if (!options?.skipMergeExisting) {
    const onDisk = loadBotMakerAccessStore();
    mergedInput = mergeBotMakerAccessStores(onDisk, mergedInput);
  }
  const next: BotMakerAccessStore = {
    updatedAt: new Date().toISOString(),
    employees: mergedInput.employees || {},
    blocked: mergedInput.blocked || {},
    revokedEmployees: mergedInput.revokedEmployees || {},
    unblockedUsers: mergedInput.unblockedUsers || {}
  };
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(VAULTS_DIR)) fs.mkdirSync(VAULTS_DIR, { recursive: true });
    const serialized = JSON.stringify(next, null, 2);
    atomicWriteFileSync(BOT_MAKER_ACCESS_FILE, serialized);
    atomicWriteFileSync(`${BOT_MAKER_ACCESS_FILE}.backup`, serialized);
    atomicWriteFileSync(BOT_MAKER_ACCESS_VAULT_FILE, serialized);
  } catch (err) {
    console.error("Failed to save bot_maker_access.json:", err);
  }
  if (!options?.skipCloudSync) {
    scheduleSupabaseSyncKv("bot_maker_access", next);
  }
  return next;
}

function matchesIdentity(
  entry: { userId?: string; username?: string; conversationId?: string; key?: string },
  userId?: string | null,
  username?: string | null,
  conversationId?: string | null
): boolean {
  const uid = String(userId || "").trim().toLowerCase();
  const uname = normalizeUsername(username);
  const cid = String(conversationId || "").trim().toLowerCase();

  if (uid && entry.userId && String(entry.userId).trim().toLowerCase() === uid) return true;
  if (uid && entry.key && String(entry.key).trim().toLowerCase() === uid) return true;
  if (uname && entry.username && normalizeUsername(entry.username) === uname) return true;
  if (cid && entry.conversationId && String(entry.conversationId).trim().toLowerCase() === cid) return true;
  return false;
}

export function isBotMakerBlocked(
  userId?: string | null,
  username?: string | null,
  conversationId?: string | null
): boolean {
  if (!userId && !username && !conversationId) return false;
  const store = loadBotMakerAccessStore();
  for (const entry of Object.values(store.blocked)) {
    if (entry && matchesIdentity(entry, userId, username, conversationId)) {
      return true;
    }
  }
  return false;
}

export function isBotMakerEmployee(
  userId?: string | null,
  username?: string | null,
  conversationId?: string | null
): boolean {
  if (!userId && !username && !conversationId) return false;
  if (isBotMakerBlocked(userId, username, conversationId)) return false;
  const store = loadBotMakerAccessStore();
  for (const entry of Object.values(store.employees)) {
    if (entry && matchesIdentity(entry, userId, username, conversationId)) {
      return true;
    }
  }
  return false;
}

export interface TargetUserInput {
  userId?: string;
  username?: string;
  conversationId?: string;
}

export function upsertBotMakerEmployee(input: TargetUserInput & { dmNotified?: boolean }): {
  store: BotMakerAccessStore;
  entry: BotMakerEmployeeEntry;
  isNew: boolean;
} {
  const store = loadBotMakerAccessStore();
  const cleanUid = String(input.userId || "").trim();
  const cleanUname = String(input.username || "").replace(/^@/, "").trim();
  const cleanCid = String(input.conversationId || "").trim();

  // Remove any duplicate matching keys first
  let existingEntry: BotMakerEmployeeEntry | null = null;
  for (const [k, entry] of Object.entries(store.employees)) {
    if (entry && matchesIdentity(entry, cleanUid, cleanUname, cleanCid)) {
      existingEntry = entry;
      delete store.employees[k];
    }
  }

  const finalUid = cleanUid || existingEntry?.userId || "";
  const finalUname = cleanUname || existingEntry?.username || (finalUid ? `User_${finalUid.slice(-6)}` : "");
  const finalCid = cleanCid || existingEntry?.conversationId || "";
  const canonicalKey = makeCanonicalAccessKey(finalUid, finalUname, finalCid);
  const nowIso = new Date().toISOString();

  // Clear any prior revocation tombstone so grant is authoritative
  if (store.revokedEmployees) {
    for (const tok of getIdentityTokens({ key: canonicalKey, userId: finalUid, username: finalUname, conversationId: finalCid })) {
      delete store.revokedEmployees[tok];
    }
  }

  const entry: BotMakerEmployeeEntry = {
    key: canonicalKey,
    userId: finalUid || undefined,
    username: finalUname,
    conversationId: finalCid || undefined,
    grantedAt: existingEntry?.grantedAt || nowIso,
    dmNotified: typeof input.dmNotified === "boolean" ? input.dmNotified : existingEntry?.dmNotified,
    lastNotifiedAt: input.dmNotified ? nowIso : existingEntry?.lastNotifiedAt
  };

  store.employees[canonicalKey] = entry;
  const saved = saveBotMakerAccessStore(store);
  return {
    store: saved,
    entry,
    isNew: !existingEntry
  };
}

export function markEmployeeDmNotified(keyOrUser: TargetUserInput & { key?: string }): BotMakerAccessStore {
  const store = loadBotMakerAccessStore();
  const nowIso = new Date().toISOString();
  let changed = false;
  for (const [k, entry] of Object.entries(store.employees)) {
    if (
      (keyOrUser.key && k === keyOrUser.key) ||
      matchesIdentity(entry, keyOrUser.userId, keyOrUser.username, keyOrUser.conversationId)
    ) {
      store.employees[k] = {
        ...entry,
        dmNotified: true,
        lastNotifiedAt: nowIso
      };
      changed = true;
    }
  }
  return changed ? saveBotMakerAccessStore(store) : store;
}

export function removeBotMakerEmployee(identifier: string): {
  removed: boolean;
  store: BotMakerAccessStore;
} {
  const clean = String(identifier || "").trim();
  const cleanUname = normalizeUsername(clean);
  const store = loadBotMakerAccessStore();
  store.revokedEmployees = store.revokedEmployees || {};
  const nowIso = new Date().toISOString();
  let removed = false;

  for (const [k, entry] of Object.entries(store.employees)) {
    if (
      k === clean ||
      k.toLowerCase() === clean.toLowerCase() ||
      (entry && matchesIdentity(entry, clean, cleanUname, clean))
    ) {
      for (const tok of getIdentityTokens({ ...entry, key: k })) {
        store.revokedEmployees[tok] = nowIso;
      }
      delete store.employees[k];
      removed = true;
    }
  }

  return {
    removed,
    store: removed ? saveBotMakerAccessStore(store, { skipMergeExisting: true }) : store
  };
}

export function blockBotMakerUser(input: TargetUserInput): {
  store: BotMakerAccessStore;
  entry: BotMakerBlockedEntry;
} {
  const store = loadBotMakerAccessStore();
  const cleanUid = String(input.userId || "").trim();
  const cleanUname = String(input.username || "").replace(/^@/, "").trim();
  const cleanCid = String(input.conversationId || "").trim();
  const nowIso = new Date().toISOString();

  let existing: BotMakerBlockedEntry | null = null;
  for (const [k, entry] of Object.entries(store.blocked)) {
    if (entry && matchesIdentity(entry, cleanUid, cleanUname, cleanCid)) {
      existing = entry;
      delete store.blocked[k];
    }
  }

  // Also revoke employee status if this user is being blocked (with tombstone so it stays revoked across sync)
  store.revokedEmployees = store.revokedEmployees || {};
  for (const [k, emp] of Object.entries(store.employees)) {
    if (emp && matchesIdentity(emp, cleanUid, cleanUname, cleanCid)) {
      for (const tok of getIdentityTokens({ ...emp, key: k })) {
        store.revokedEmployees[tok] = nowIso;
      }
      delete store.employees[k];
    }
  }

  const finalUid = cleanUid || existing?.userId || "";
  const finalUname = cleanUname || existing?.username || "";
  const finalCid = cleanCid || existing?.conversationId || "";
  const canonicalKey = makeCanonicalAccessKey(finalUid, finalUname, finalCid);

  if (store.unblockedUsers) {
    for (const tok of getIdentityTokens({ key: canonicalKey, userId: finalUid, username: finalUname, conversationId: finalCid })) {
      delete store.unblockedUsers[tok];
    }
  }

  const entry: BotMakerBlockedEntry = {
    key: canonicalKey,
    userId: finalUid || undefined,
    username: finalUname || undefined,
    conversationId: finalCid || undefined,
    blockedAt: existing?.blockedAt || nowIso
  };

  store.blocked[canonicalKey] = entry;
  const saved = saveBotMakerAccessStore(store, { skipMergeExisting: true });
  return { store: saved, entry };
}

export function unblockBotMakerUser(identifier: string): {
  removed: boolean;
  store: BotMakerAccessStore;
} {
  const clean = String(identifier || "").trim();
  const cleanUname = normalizeUsername(clean);
  const store = loadBotMakerAccessStore();
  store.unblockedUsers = store.unblockedUsers || {};
  const nowIso = new Date().toISOString();
  let removed = false;

  for (const [k, entry] of Object.entries(store.blocked)) {
    if (
      k === clean ||
      k.toLowerCase() === clean.toLowerCase() ||
      (entry && matchesIdentity(entry, clean, cleanUname, clean))
    ) {
      for (const tok of getIdentityTokens({ ...entry, key: k })) {
        store.unblockedUsers[tok] = nowIso;
      }
      delete store.blocked[k];
      removed = true;
    }
  }

  return {
    removed,
    store: removed ? saveBotMakerAccessStore(store, { skipMergeExisting: true }) : store
  };
}

export function loadBotMakerDmMessagesStore(): BotMakerDmMessagesStore {
  for (const filePath of [
    BOT_MAKER_DM_MESSAGES_FILE,
    `${BOT_MAKER_DM_MESSAGES_FILE}.backup`,
    BOT_MAKER_DM_MESSAGES_VAULT_FILE
  ]) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return {
            updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
            threads: (parsed.threads && typeof parsed.threads === "object" && !Array.isArray(parsed.threads))
              ? parsed.threads
              : {}
          };
        }
      }
    } catch {}
  }
  return defaultDmMessagesStore();
}

export function saveBotMakerDmMessagesStore(
  store: BotMakerDmMessagesStore,
  options?: { skipCloudSync?: boolean }
): BotMakerDmMessagesStore {
  // Prune old threads if exceeding MAX_THREADS
  const entries = Object.entries(store.threads || {});
  if (entries.length > MAX_THREADS) {
    entries.sort((a, b) => new Date(b[1]?.lastMessageAt || 0).getTime() - new Date(a[1]?.lastMessageAt || 0).getTime());
    const trimmed: Record<string, BotMakerDmThread> = {};
    for (const [k, v] of entries.slice(0, MAX_THREADS)) {
      trimmed[k] = v;
    }
    store.threads = trimmed;
  }

  const next: BotMakerDmMessagesStore = {
    updatedAt: new Date().toISOString(),
    threads: store.threads || {}
  };

  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(VAULTS_DIR)) fs.mkdirSync(VAULTS_DIR, { recursive: true });
    const serialized = JSON.stringify(next, null, 2);
    atomicWriteFileSync(BOT_MAKER_DM_MESSAGES_FILE, serialized);
    atomicWriteFileSync(`${BOT_MAKER_DM_MESSAGES_FILE}.backup`, serialized);
    atomicWriteFileSync(BOT_MAKER_DM_MESSAGES_VAULT_FILE, serialized);
  } catch (err) {
    console.error("Failed to save bot_maker_dm_messages.json:", err);
  }
  if (!options?.skipCloudSync) {
    scheduleSupabaseSyncKv("bot_maker_dm_messages", next);
  }
  return next;
}

export function appendBotMakerDmMessage(params: {
  conversationId: string;
  userId?: string;
  username?: string;
  sender: "user" | "admin" | "bot";
  content: string;
  messageId?: string;
  createdAt?: string;
  skipUnreadIncrement?: boolean;
}): BotMakerDmThread | null {
  const convId = String(params.conversationId || "").trim();
  const content = String(params.content || "").trim();
  if (!convId || !content) return null;

  const store = loadBotMakerDmMessagesStore();
  const existing: BotMakerDmThread = store.threads[convId] || {
    conversationId: convId,
    userId: String(params.userId || "").trim(),
    username: String(params.username || "").replace(/^@/, "").trim(),
    lastMessageAt: new Date(0).toISOString(),
    lastMessagePreview: "",
    unreadCount: 0,
    messages: []
  };

  const cleanUid = String(params.userId || existing.userId || "").trim();
  const cleanUname = String(params.username || "").replace(/^@/, "").trim() || existing.username || "";
  const createdAt = params.createdAt || new Date().toISOString();
  const msgId = String(params.messageId || `m_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`).trim();

  // Deduplicate by message id or near-identical timestamp+sender+content
  const isDuplicate = existing.messages.some(m => {
    if (m.id === msgId) return true;
    if (m.sender === params.sender && m.content === content) {
      const diff = Math.abs(new Date(m.createdAt).getTime() - new Date(createdAt).getTime());
      if (!isNaN(diff) && diff < 15000) return true;
    }
    return false;
  });

  if (!isDuplicate) {
    existing.messages.push({
      id: msgId,
      sender: params.sender,
      content,
      createdAt
    });
    existing.messages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    if (existing.messages.length > MAX_MESSAGES_PER_THREAD) {
      existing.messages = existing.messages.slice(-MAX_MESSAGES_PER_THREAD);
    }
  }

  existing.userId = cleanUid;
  existing.username = cleanUname;

  const latestMsg = existing.messages[existing.messages.length - 1];
  if (latestMsg) {
    existing.lastMessageAt = latestMsg.createdAt;
    existing.lastMessagePreview = latestMsg.content.replace(/<#([0-9a-fA-F]{6})>/g, "").trim().slice(0, 140);
  }

  if (params.sender === "user" && !isDuplicate && !params.skipUnreadIncrement) {
    existing.unreadCount = (existing.unreadCount || 0) + 1;
  } else if (params.sender === "admin") {
    existing.unreadCount = 0;
  }

  store.threads[convId] = existing;
  saveBotMakerDmMessagesStore(store);
  return existing;
}

export function markDmThreadRead(conversationId: string): void {
  const convId = String(conversationId || "").trim();
  if (!convId) return;
  const store = loadBotMakerDmMessagesStore();
  if (store.threads[convId] && store.threads[convId].unreadCount > 0) {
    store.threads[convId].unreadCount = 0;
    saveBotMakerDmMessagesStore(store);
  }
}

export function updateDmThreadUsername(conversationId: string, username: string): void {
  const convId = String(conversationId || "").trim();
  const uname = String(username || "").replace(/^@/, "").trim();
  if (!convId || !uname) return;
  const store = loadBotMakerDmMessagesStore();
  if (store.threads[convId] && store.threads[convId].username !== uname) {
    store.threads[convId].username = uname;
    saveBotMakerDmMessagesStore(store);
  }
}
