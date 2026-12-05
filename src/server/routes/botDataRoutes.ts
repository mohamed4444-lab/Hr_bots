import fs from "fs";
import path from "path";
import { Router, Request, Response } from "express";
import { DATA_DIR, getBots } from "../storage.js";
import {
  activeProcesses,
  botRoomChats,
  queryBotIpc,
  startBot
} from "../botProcessManager.js";
import { ROM_SWALIF_DEFAULT_EMOTES, ROM_SWALIF_DEFAULT_DURATIONS } from "../defaultEmotes.js";
import {
  readAuthoritativeBotData,
  writeAuthoritativeBotData,
  atomicWriteFileSync,
  readGlobalDanceConfig,
  writeGlobalDanceConfig
} from "../botDataPersistence.js";
import { buildBotCommandsExport } from "../../botCommandsCatalog.js";
import { flushPendingSupabaseSyncs, getSupabaseSyncStatus, scheduleSupabaseSyncKv } from "../supabaseSync.js";

const router = Router();

export function extractEmoteIdServer(val: any): string {
  if (!val) return "";
  let clean = String(val).trim();
  clean = clean.replace(/^[(\["'«]+|[)\]"'»]+$/g, '').trim();
  try {
    if (clean.includes("http://") || clean.includes("https://")) {
      const u = new URL(clean);
      const id = u.searchParams.get("id");
      if (id) return id.trim().toLowerCase();
    }
  } catch (e) {}
  if (clean.includes("id=")) {
    const parts = clean.split("id=");
    if (parts[1]) {
      return parts[1].split("&")[0].trim().toLowerCase();
    }
  }
  return clean.toLowerCase();
}

export function deduplicateNumericEmotes(emotesMap: Record<string, string>): Record<string, string> {
  if (!emotesMap || typeof emotesMap !== "object") return {};
  const cleaned: Record<string, string> = {};

  const keys = Object.keys(emotesMap);
  const numberKeys = keys
    .filter(k => /^\d+$/.test(k.trim()))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const wordKeys = keys.filter(k => !/^\d+$/.test(k.trim()));

  const seenNumericIds = new Set<string>();
  for (const k of numberKeys) {
    const val = emotesMap[k];
    if (!val || !String(val).trim()) continue;
    const emoteId = extractEmoteIdServer(val);
    if (emoteId && seenNumericIds.has(emoteId)) continue;
    if (emoteId) seenNumericIds.add(emoteId);
    cleaned[k.trim()] = String(val).trim();
  }

  for (const k of wordKeys) {
    const val = emotesMap[k];
    if (val && String(val).trim()) {
      cleaned[k] = String(val).trim();
    }
  }

  return cleaned;
}

// GET /api/bots/:id/dances
router.get("/bots/:id/dances", (req: Request, res: Response) => {
  const { id } = req.params;
  const bots = getBots();
  const currentBot = bots.find(b => b.id === id);
  const emotesPath = path.join(DATA_DIR, "emotes.json");

  const authData = readAuthoritativeBotData(id);
  const customEmotes: Record<string, string> = authData?.custom_emotes || {};

  let defaultEmotes: Array<{ id: string; name: string; nameAr?: string; nameEn?: string }> = [];
  if (fs.existsSync(emotesPath)) {
    try {
      defaultEmotes = JSON.parse(fs.readFileSync(emotesPath, "utf8"));
    } catch (e) {}
  }

  const toUrl = (val: string) => {
    if (!val) return "";
    val = String(val).trim();
    if (val.startsWith("http://") || val.startsWith("https://")) return val;
    return `https://high.rs/item?id=${val}&type=emote`;
  };

  const toId = (val: string) => {
    if (!val) return "";
    val = String(val).trim();
    if (val.includes("id=")) {
      try {
        const u = new URL(val);
        return u.searchParams.get("id") || val;
      } catch (e) {}
    }
    return val;
  };

  const numericKeys = Object.keys(customEmotes).filter(k => /^\d+$/.test(k)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const wordKeys = Object.keys(customEmotes).filter(k => !/^\d+$/.test(k));

  const textLines: string[] = [];
  const customList: any[] = [];

  numericKeys.forEach(k => {
    const url = toUrl(customEmotes[k]);
    const emoteId = toId(customEmotes[k]);
    const std = defaultEmotes.find(e => e.id === emoteId || e.name === emoteId);
    textLines.push(`رقصة ${k} : ${url}`);
    customList.push({ key: k, isNumeric: true, id: emoteId, url, nameAr: std?.nameAr || "", nameEn: std?.nameEn || "" });
  });

  wordKeys.forEach(k => {
    const url = toUrl(customEmotes[k]);
    const emoteId = toId(customEmotes[k]);
    const std = defaultEmotes.find(e => e.id === emoteId || e.name === emoteId);
    textLines.push(`رقصة ${k} : ${url}`);
    customList.push({ key: k, isNumeric: false, id: emoteId, url, nameAr: std?.nameAr || "", nameEn: std?.nameEn || "" });
  });

  const sequentialList: any[] = [];
  const sequentialTextLines: string[] = [];

  const maxSeq = Math.max(280, defaultEmotes.length);
  for (let i = 1; i <= maxSeq; i++) {
    const k = String(i);
    let url = "";
    let emoteId = "";
    let isCustom = false;
    if (customEmotes[k]) {
      url = toUrl(customEmotes[k]);
      emoteId = toId(customEmotes[k]);
      isCustom = true;
    } else if (i <= defaultEmotes.length) {
      emoteId = defaultEmotes[i - 1].id;
      url = `https://high.rs/item?id=${emoteId}&type=emote`;
    }
    const std = defaultEmotes.find(e => e.id === emoteId || e.name === emoteId);
    sequentialTextLines.push(`رقصة ${i} : ${url}`);
    sequentialList.push({
      danceNumber: i,
      id: emoteId,
      url,
      isCustom,
      nameAr: std?.nameAr || "",
      nameEn: std?.nameEn || ""
    });
  }

  res.json({
    bot_id: id,
    bot_name: currentBot?.name || "Bot",
    total_custom_emotes: Object.keys(customEmotes).length,
    formatted_text: textLines.join("\n\n"),
    sequential_formatted_text: sequentialTextLines.join("\n\n"),
    custom_dances: customList,
    sequential_dances_1_to_199: sequentialList
  });
});

// GET /api/bots/:id/data
router.get("/bots/:id/data", (req: Request, res: Response) => {
  const { id } = req.params;
  const bots = getBots();
  const currentBot = bots.find(b => b.id === id);
  const botDataPath = path.join(DATA_DIR, `bot_data_${id}.json`);
  let botData = {
    bot_name: currentBot?.name || "",
    welcomes: [
      "<#FFFFFF>𝑾<#F2F2F2>𝒆<#E5E5E5>𝒍<#D8D8D8>𝒄<#CCCCCC>𝒐<#BFBFBF>𝒎<#B3B3B3>𝒆 <#A6A6A6>𝒕<#999999>𝒐 <#8C8C8C>𝒕<#808080>𝒉<#737373>𝒆 <#666666>𝒓<#595959>𝒐<#4D4D4D>𝒐<#404040>𝒎 @username ✨"
    ],
    welcome_enabled: true,
    welcome_color: "#f59e0b",
    goodbyes: [
      "<#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @username"
    ],
    goodbyes_enabled: true,
    goodbye_color: "#ec4899",
    targeted_welcomes: [] as any[],
    periodic_messages: [
      "أهلاً بكم جميعاً في غرفتنا! استمتعوا بوقتكم 🌟",
      "هل تبحث عن متعة؟ اكتب 'لو خيروك' أو 'ابدا' لبدء المسابقة التفاعلية! 🎮"
    ],
    periodic_messages_enabled: false,
    periodic_interval_minutes: 4,
    periodic_interval: 240000,
    periodic_color: "#06b6d4",
    warp_points: {},
    fetch_shortcuts: {} as Record<string, string>,
    vips: {} as Record<string, boolean>,
    roles: {},
    custom_emotes: {
      ...ROM_SWALIF_DEFAULT_EMOTES
    },
    custom_emote_durations: {
      ...ROM_SWALIF_DEFAULT_DURATIONS
    },
    custom_emotes_count: 280,
    dance_limit: 280,
    targetRoom67: null,
    botHome: null,
    jails: { x: 9.5, y: 0, z: 2.5, facing: "FrontLeft" },
    commands: {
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
      help: "!help"
    },
    jokes: [
      "مرة واحد راح يشتري عيش، لقى طابور طويل، وقف في النص وقال: يا جماعة مين اللي مات؟ قالوا له: مفيش حد مات! قال: أمال مين اللي واقفين دول؟ قالوا له: ده طابور العيش! قال: طب الحمد لله افتكرت فيه مصيبة! 😂",
      "واحد غبي راح يشتري تلفزيون، سأل البائع: عندك تلفزيونات ملونة؟ قال له: آه طبعاً. قال له: طب عطيني واحد أخضر! 🟢😂",
      "مرة واحد بخيل بنى بيت، دهنه كله باللون الأبيض عشان الجيران يفكروا إنه لسه معجون! 🏠😂"
    ],
    wyr: [
      "لو خيروك تعيش لوحدك بجزيرة مهجورة 🏝️ أو تعيش بغرفة مليانة صراصير؟ 🪳",
      "لو خيروك تاكل وجبة من اختيارك كل يوم مدى الحياة 🍔 أو كل يوم تاكل أكلة جديدة بس ما تعجبك؟ 🤢",
      "لو خيروك تكون غير مرئي 🫥 أو تقدر تطير بسرعة؟ 🦅"
    ],
    triviaQuestions: {}
  };

  const authSnapshot = readAuthoritativeBotData(id);
  const isValidPos = (p: any) => p && typeof p === "object" && typeof p.x === "number" && !(p.x === 0 && p.y === 0 && p.z === 0);

  if (authSnapshot && typeof authSnapshot === "object") {
    botData = { ...botData, ...authSnapshot };
  }

  if (isValidPos(botData.botHome) && !isValidPos((botData as any).last_position)) {
    (botData as any).last_position = { ...botData.botHome };
  }

  botData.vips = botData.vips || {};
  botData.roles = botData.roles || {};
  if (Array.isArray(botData.vips)) {
    const vObj: Record<string, boolean> = {};
    for (const item of botData.vips) {
      const u = typeof item === "string" ? item : (item?.username || item?.id || "");
      const clean = u.toLowerCase().replace(/^@/, "").trim();
      if (clean) vObj[clean] = true;
    }
    botData.vips = vObj;
  }
  for (const [k, v] of Object.entries(botData.roles)) {
    if (String(v || "").toLowerCase() === "vip") {
      const clean = k.toLowerCase().replace(/^@/, "").trim();
      botData.vips[clean] = true;
    }
  }
  for (const k of Object.keys(botData.vips)) {
    const clean = k.toLowerCase().replace(/^@/, "").trim();
    if (!botData.roles[clean] || (botData.roles as any)[clean] !== "secondary_admin") {
      (botData.roles as any)[clean] = "vip";
    }
  }

  res.json(botData);
});

// PUT /api/bots/:id/data
router.put("/bots/:id/data", (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const existingOnDisk: any = readAuthoritativeBotData(id) || {};

    let finalEmotes = existingOnDisk.custom_emotes || {};
    if (req.body.reset_custom_emotes) {
      finalEmotes = {};
    } else if (req.body.replace_custom_emotes) {
      finalEmotes = { ...(req.body.custom_emotes || {}) };
      for (const k of Object.keys(finalEmotes)) {
        if (!finalEmotes[k] || !String(finalEmotes[k]).trim()) {
          delete finalEmotes[k];
        }
      }
    } else if (req.body.custom_emotes !== undefined) {
      finalEmotes = { ...finalEmotes, ...req.body.custom_emotes };
      for (const k of Object.keys(finalEmotes)) {
        if (!finalEmotes[k] || !String(finalEmotes[k]).trim()) {
          delete finalEmotes[k];
        }
      }
    }
    finalEmotes = deduplicateNumericEmotes(finalEmotes);

    let finalWarpPoints = { ...(existingOnDisk.warp_points || {}) };
    if (req.body.replace_warp_points) {
      finalWarpPoints = { ...(req.body.warp_points || {}) };
    } else if (req.body.warp_points !== undefined) {
      finalWarpPoints = { ...finalWarpPoints, ...req.body.warp_points };
    }

    let finalSecAdmins = { ...(existingOnDisk.secondary_admins || {}) };
    if (req.body.replace_secondary_admins) {
      finalSecAdmins = { ...(req.body.secondary_admins || {}) };
    } else if (req.body.secondary_admins !== undefined) {
      finalSecAdmins = { ...finalSecAdmins, ...req.body.secondary_admins };
    }

    let finalVips: Record<string, boolean> = { ...(existingOnDisk.vips || {}) };
    if (req.body.replace_vips) {
      finalVips = { ...(req.body.vips || {}) };
    } else if (req.body.vips !== undefined) {
      finalVips = { ...finalVips, ...req.body.vips };
    }

    let finalRoles: Record<string, string> = { ...(existingOnDisk.roles || {}) };
    if (req.body.replace_roles) {
      finalRoles = { ...(req.body.roles || {}) };
    } else if (req.body.roles !== undefined) {
      finalRoles = { ...finalRoles, ...req.body.roles };
    }

    const cleanFinalVips: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(finalVips)) {
      if (!v) continue;
      const clean = k.toLowerCase().replace(/^@/, "").trim();
      if (clean) cleanFinalVips[clean] = true;
    }
    for (const [k, v] of Object.entries(finalRoles)) {
      if (String(v || "").toLowerCase() === "vip") {
        const clean = k.toLowerCase().replace(/^@/, "").trim();
        cleanFinalVips[clean] = true;
      }
    }
    for (const k of Object.keys(cleanFinalVips)) {
      if (!finalRoles[k] || finalRoles[k] !== "secondary_admin") {
        finalRoles[k] = "vip";
      }
    }
    finalVips = cleanFinalVips;

    let finalMaxProtection = { ...(existingOnDisk.max_protection || {}) };
    if (req.body.replace_max_protection) {
      finalMaxProtection = { ...(req.body.max_protection || {}) };
    } else if (req.body.max_protection !== undefined) {
      finalMaxProtection = { ...finalMaxProtection, ...req.body.max_protection };
    }

    let finalUserXP = { ...(existingOnDisk.userXP || {}) };
    if (req.body.replace_userXP) {
      finalUserXP = { ...(req.body.userXP || {}) };
    } else if (req.body.userXP !== undefined) {
      finalUserXP = { ...finalUserXP, ...req.body.userXP };
    }

    let finalShortcuts = { ...(existingOnDisk.fetch_shortcuts || {}) };
    if (req.body.replace_fetch_shortcuts) {
      finalShortcuts = { ...(req.body.fetch_shortcuts || {}) };
    } else if (req.body.fetch_shortcuts !== undefined) {
      finalShortcuts = { ...finalShortcuts, ...req.body.fetch_shortcuts };
    }

    let finalCustomWelcomes = { ...(existingOnDisk.custom_user_welcomes || {}) };
    if (req.body.replace_custom_user_welcomes) {
      finalCustomWelcomes = { ...(req.body.custom_user_welcomes || {}) };
    } else if (req.body.custom_user_welcomes !== undefined) {
      finalCustomWelcomes = { ...finalCustomWelcomes, ...req.body.custom_user_welcomes };
    }

    let finalDanceZones = Array.isArray(existingOnDisk.custom_dance_zones) ? existingOnDisk.custom_dance_zones : [];
    if (req.body.clear_custom_dance_zones) {
      finalDanceZones = [];
    } else if (req.body.replace_custom_dance_zones && Array.isArray(req.body.custom_dance_zones)) {
      finalDanceZones = req.body.custom_dance_zones;
    } else if (Array.isArray(req.body.custom_dance_zones) && req.body.custom_dance_zones.length > 0) {
      finalDanceZones = req.body.custom_dance_zones;
    }

    let finalElevators = Array.isArray(existingOnDisk.elevators) ? existingOnDisk.elevators : [];
    if (req.body.clear_elevators) {
      finalElevators = [];
    } else if (req.body.replace_elevators && Array.isArray(req.body.elevators)) {
      finalElevators = req.body.elevators;
    } else if (Array.isArray(req.body.elevators) && req.body.elevators.length > 0) {
      finalElevators = req.body.elevators;
    }

    let finalJails = existingOnDisk.jails || { x: 9.5, y: 0, z: 2.5, facing: "FrontLeft" };
    if (req.body.jails && typeof req.body.jails === "object" && typeof req.body.jails.x === "number") {
      const isCustomReq = Math.abs(req.body.jails.x - 9.5) > 0.01 || Math.abs(req.body.jails.y - 0) > 0.01 || Math.abs(req.body.jails.z - 2.5) > 0.01;
      const isCustomDisk = existingOnDisk.jails && (Math.abs(existingOnDisk.jails.x - 9.5) > 0.01 || Math.abs(existingOnDisk.jails.y - 0) > 0.01 || Math.abs(existingOnDisk.jails.z - 2.5) > 0.01);
      if (isCustomReq || !isCustomDisk) {
        finalJails = req.body.jails;
      }
    }

    let finalDanceFurniture = Array.isArray(existingOnDisk.dance_furniture) ? existingOnDisk.dance_furniture : [];
    if (req.body.replace_dance_furniture && Array.isArray(req.body.dance_furniture)) {
      finalDanceFurniture = req.body.dance_furniture;
    } else if (Array.isArray(req.body.dance_furniture) && req.body.dance_furniture.length > 0) {
      finalDanceFurniture = req.body.dance_furniture;
    }

    let finalStopDanceSpots = Array.isArray(existingOnDisk.stop_dance_spots) ? existingOnDisk.stop_dance_spots : [];
    if (req.body.replace_stop_dance_spots && Array.isArray(req.body.stop_dance_spots)) {
      finalStopDanceSpots = req.body.stop_dance_spots;
    } else if (Array.isArray(req.body.stop_dance_spots) && req.body.stop_dance_spots.length > 0) {
      finalStopDanceSpots = req.body.stop_dance_spots;
    }

    const isValidPos = (p: any) => p && typeof p === "object" && typeof p.x === "number" && !(p.x === 0 && p.y === 0 && p.z === 0);
    const finalBotHome = isValidPos(req.body.botHome) ? req.body.botHome : (isValidPos(existingOnDisk.botHome) ? existingOnDisk.botHome : (req.body.botHome || existingOnDisk.botHome));
    const finalSavedPos = isValidPos(req.body.saved_position) ? req.body.saved_position : (isValidPos(existingOnDisk.saved_position) ? existingOnDisk.saved_position : (req.body.saved_position || existingOnDisk.saved_position));
    const finalLastPos = isValidPos(req.body.last_position) ? req.body.last_position : (isValidPos(existingOnDisk.last_position) ? existingOnDisk.last_position : (isValidPos(finalBotHome) ? finalBotHome : (req.body.last_position || existingOnDisk.last_position)));
    const finalVipZone = req.body.vip_zone !== undefined ? req.body.vip_zone : existingOnDisk.vip_zone;
    const finalVipZones = req.body.replace_vip_zones
      ? { ...(req.body.vip_zones || {}) }
      : { ...(existingOnDisk.vip_zones || {}), ...(req.body.vip_zones || {}) };

    let finalRevokedAdmins = { ...(existingOnDisk.revoked_admins || {}) };
    if (req.body.replace_revoked_admins) {
      finalRevokedAdmins = { ...(req.body.revoked_admins || {}) };
    } else if (req.body.revoked_admins !== undefined) {
      finalRevokedAdmins = { ...finalRevokedAdmins, ...req.body.revoked_admins };
    }

    let finalVipFloorOnly = { ...(existingOnDisk.vip_floor_only || {}) };
    if (req.body.replace_vip_floor_only) {
      finalVipFloorOnly = { ...(req.body.vip_floor_only || {}) };
    } else if (req.body.vip_floor_only !== undefined) {
      finalVipFloorOnly = { ...finalVipFloorOnly, ...req.body.vip_floor_only };
    }

    let finalAdmins = { ...(existingOnDisk.admins || {}) };
    if (req.body.replace_admins) {
      finalAdmins = { ...(req.body.admins || {}) };
    } else if (req.body.admins !== undefined) {
      finalAdmins = { ...finalAdmins, ...req.body.admins };
    }

    let finalRoomMods = { ...(existingOnDisk.room_moderators || {}) };
    if (req.body.replace_room_moderators) {
      finalRoomMods = { ...(req.body.room_moderators || {}) };
    } else if (req.body.room_moderators !== undefined) {
      finalRoomMods = { ...finalRoomMods, ...req.body.room_moderators };
    }

    let finalJail3Users = { ...(existingOnDisk.jail3_users || {}) };
    if (req.body.replace_jail3_users) {
      finalJail3Users = { ...(req.body.jail3_users || {}) };
    } else if (req.body.jail3_users !== undefined) {
      finalJail3Users = { ...finalJail3Users, ...req.body.jail3_users };
    }

    const payload: any = {
      ...existingOnDisk,
      ...req.body,
      custom_emotes: finalEmotes,
      warp_points: finalWarpPoints,
      secondary_admins: finalSecAdmins,
      vips: finalVips,
      vip_floor_only: finalVipFloorOnly,
      revoked_admins: finalRevokedAdmins,
      admins: finalAdmins,
      room_moderators: finalRoomMods,
      jail3_users: finalJail3Users,
      roles: finalRoles,
      max_protection: finalMaxProtection,
      userXP: finalUserXP,
      fetch_shortcuts: finalShortcuts,
      custom_user_welcomes: finalCustomWelcomes,
      custom_dance_zones: finalDanceZones,
      elevators: finalElevators,
      jails: finalJails,
      dance_furniture: finalDanceFurniture,
      stop_dance_spots: finalStopDanceSpots,
      botHome: finalBotHome,
      saved_position: finalSavedPos,
      last_position: finalLastPos,
      vip_zone: finalVipZone,
      vip_zones: finalVipZones,
      _emotes_explicitly_replaced: !!(req.body.replace_custom_emotes || req.body.reset_custom_emotes || existingOnDisk._emotes_explicitly_replaced)
    };
    delete payload.reset_custom_emotes;
    delete payload.replace_custom_emotes;
    delete payload.replace_warp_points;
    delete payload.replace_secondary_admins;
    delete payload.replace_vips;
    delete payload.replace_vip_floor_only;
    delete payload.replace_revoked_admins;
    delete payload.replace_admins;
    delete payload.replace_room_moderators;
    delete payload.replace_jail3_users;
    delete payload.replace_roles;
    delete payload.replace_max_protection;
    delete payload.replace_userXP;
    delete payload.replace_fetch_shortcuts;
    delete payload.replace_custom_user_welcomes;
    delete payload.clear_custom_dance_zones;
    delete payload.replace_custom_dance_zones;
    delete payload.clear_elevators;
    delete payload.replace_elevators;
    delete payload.replace_dance_furniture;
    delete payload.replace_stop_dance_spots;
    delete payload.replace_vip_zones;

    const savedPayload = writeAuthoritativeBotData(id, payload);

    const child = activeProcesses.get(id);
    if (child) {
      try {
        child.send({ type: "reload_config", disabled_features: savedPayload.disabled_features });
      } catch (e) {
        const bots = getBots();
        const bot = bots.find(b => b.id === id);
        if (bot && bot.status === 'Running' && !bot.stoppedByUser) {
          try {
            startBot(id);
          } catch (restartErr) {}
        }
      }
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/bots/bulk-custom-emotes
router.post("/bots/bulk-custom-emotes", (req: Request, res: Response) => {
  const { custom_emotes, custom_emotes_count, targetBotIds, replace_custom_emotes } = req.body;
  const bots = getBots();
  const targets = (Array.isArray(targetBotIds) && targetBotIds.length > 0)
    ? bots.filter(b => targetBotIds.includes(b.id))
    : bots;

  let successCount = 0;
  for (const bot of targets) {
    const currentConfig: any = readAuthoritativeBotData(bot.id) || {};

    const existingEmotes = currentConfig.custom_emotes || {};
    let finalEmotes = {};

    if (replace_custom_emotes) {
      finalEmotes = custom_emotes || {};
    } else {
      finalEmotes = { ...existingEmotes, ...(custom_emotes || {}) };
    }
    finalEmotes = deduplicateNumericEmotes(finalEmotes);

    const updated = {
      ...currentConfig,
      custom_emotes: finalEmotes,
      custom_emote_durations: {
        ...ROM_SWALIF_DEFAULT_DURATIONS,
        ...(currentConfig.custom_emote_durations || {}),
        ...(req.body.custom_emote_durations || {})
      },
      custom_emotes_count: typeof custom_emotes_count === "number" ? custom_emotes_count : (currentConfig.custom_emotes_count || 280),
      _emotes_explicitly_replaced: !!(replace_custom_emotes || currentConfig._emotes_explicitly_replaced)
    };
    try {
      writeAuthoritativeBotData(bot.id, updated);

      const child = activeProcesses.get(bot.id);
      if (child) {
        try {
          child.send({ type: "reload_config" });
        } catch (e) {}
      }
      successCount++;
    } catch (e) {}
  }
  res.json({ success: true, count: successCount, total: targets.length });
});

// GET /api/dance-limit
router.get("/dance-limit", (req: Request, res: Response) => {
  const cfg = readGlobalDanceConfig();
  res.json({ dance_limit: cfg.dance_limit, dance_time_offset: cfg.dance_time_offset });
});

// POST /api/dance-limit
router.post("/dance-limit", async (req: Request, res: Response) => {
  const rawLimit = req.body.dance_limit;
  const danceLimit = parseInt(rawLimit, 10);
  if (isNaN(danceLimit) || danceLimit < 1) {
    return res.status(400).json({ error: "dance_limit must be a valid positive integer" });
  }

  try {
    const nextCfg = writeGlobalDanceConfig({ dance_limit: danceLimit });
    scheduleSupabaseSyncKv("global_dance_config", nextCfg);
  } catch (e) {}

  const bots = getBots();
  const targets = (Array.isArray(req.body.targetBotIds) && req.body.targetBotIds.length > 0)
    ? bots.filter(b => req.body.targetBotIds.includes(b.id))
    : bots;

  let successCount = 0;
  for (const bot of targets) {
    const currentConfig: any = readAuthoritativeBotData(bot.id) || {};
    const updated = {
      ...currentConfig,
      dance_limit: danceLimit,
      custom_emotes_count: Math.max(danceLimit, currentConfig.custom_emotes_count || 10)
    };
    try {
      writeAuthoritativeBotData(bot.id, updated);
      const child = activeProcesses.get(bot.id);
      if (child) {
        try {
          child.send({ type: "update_dance_limit", dance_limit: danceLimit });
          child.send({ type: "reload_config" });
        } catch (e) {}
      }
      successCount++;
    } catch (e) {}
  }

  await flushPendingSupabaseSyncs().catch(() => {});
  res.json({ success: true, dance_limit: danceLimit, count: successCount, total: targets.length });
});

// GET /api/dance-time
router.get("/dance-time", (req: Request, res: Response) => {
  const cfg = readGlobalDanceConfig();
  res.json({
    dance_time_offset: cfg.dance_time_offset,
    dance_limit: cfg.dance_limit,
    updatedAt: cfg.updatedAt || null
  });
});

// POST /api/dance-time
router.post("/dance-time", async (req: Request, res: Response) => {
  const rawOffset = Number(req.body?.dance_time_offset);
  if (!Number.isFinite(rawOffset) || rawOffset < -5 || rawOffset > 15) {
    return res.status(400).json({ error: "يجب أن يكون وقت التعديل بين -5 و +15 ثانية" });
  }
  const cleanOffset = Math.round(rawOffset * 100) / 100;

  let savedCfg = { dance_limit: 280, dance_time_offset: cleanOffset, updatedAt: new Date().toISOString() };
  try {
    savedCfg = writeGlobalDanceConfig({ dance_time_offset: cleanOffset }) as any;
    scheduleSupabaseSyncKv("global_dance_config", savedCfg);
  } catch (e) {}

  const bots = getBots();
  const targets = (Array.isArray(req.body?.targetBotIds) && req.body.targetBotIds.length > 0)
    ? bots.filter(b => req.body.targetBotIds.includes(b.id))
    : bots;

  let successCount = 0;
  for (const bot of targets) {
    const currentConfig: any = readAuthoritativeBotData(bot.id) || {};
    const updated = {
      ...currentConfig,
      dance_time_offset: cleanOffset
    };
    try {
      writeAuthoritativeBotData(bot.id, updated);
      const child = activeProcesses.get(bot.id);
      if (child) {
        try {
          child.send({ type: "update_dance_time", dance_time_offset: cleanOffset });
          child.send({ type: "reload_config" });
        } catch (e) {}
      }
      successCount++;
    } catch (e) {}
  }

  await flushPendingSupabaseSyncs().catch(() => {});
  res.json({
    success: true,
    dance_time_offset: cleanOffset,
    updatedAt: savedCfg.updatedAt,
    count: successCount,
    total: targets.length
  });
});

// POST /api/bots/merge-from-bot
router.post("/bots/merge-from-bot", (req: Request, res: Response) => {
  const { sourceBotId, targetBotIds, options } = req.body;
  if (!sourceBotId) {
    return res.status(400).json({ error: "sourceBotId is required" });
  }

  const sourceData: any = readAuthoritativeBotData(sourceBotId);
  if (!sourceData) {
    return res.status(404).json({ error: "Source bot data not found" });
  }

  const cleanedSourceEmotes: Record<string, string> = {};
  for (const [k, v] of Object.entries(sourceData.custom_emotes || {})) {
    if (k !== "_رقم" && v && String(v).trim()) {
      cleanedSourceEmotes[k.trim()] = String(v).trim();
    }
  }

  const syncOptions = options ? {
    emotes: !!options.emotes,
    warps: !!options.warps,
    vips: !!options.vips,
    secAdmins: !!options.secAdmins,
    welcomes: !!options.welcomes,
    goodbyes: !!options.goodbyes,
    targetedWelcomes: !!options.targetedWelcomes,
    shortcuts: !!options.shortcuts,
    roles: !!options.roles,
    protection: !!options.protection,
    commands: !!options.commands,
    danceLimit: !!options.danceLimit,
    autoKick: !!options.autoKick
  } : {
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
  };

  const bots = getBots();
  const targets = (Array.isArray(targetBotIds) && targetBotIds.length > 0)
    ? bots.filter(b => targetBotIds.includes(b.id))
    : bots;

  let successCount = 0;
  for (const bot of targets) {
    const currentConfig: any = readAuthoritativeBotData(bot.id) || {};
    const updated: any = { ...currentConfig };

    if (syncOptions.emotes) {
      const mergedEmotes = { ...(currentConfig.custom_emotes || {}), ...cleanedSourceEmotes };
      const maxCount = Math.max(currentConfig.custom_emotes_count || 10, Object.keys(mergedEmotes).length);
      updated.custom_emotes = mergedEmotes;
      updated.custom_emotes_count = maxCount;
    }

    if (syncOptions.warps && sourceData.warp_points) {
      updated.warp_points = { ...(currentConfig.warp_points || {}), ...(sourceData.warp_points || {}) };
    }

    if (syncOptions.vips && sourceData.vips) {
      updated.vips = { ...(currentConfig.vips || {}), ...(sourceData.vips || {}) };
    }

    if (syncOptions.secAdmins && sourceData.secondary_admins) {
      updated.secondary_admins = { ...(currentConfig.secondary_admins || {}), ...(sourceData.secondary_admins || {}) };
    }

    if (syncOptions.welcomes && Array.isArray(sourceData.welcomes)) {
      const existingWelcomes = Array.isArray(currentConfig.welcomes) ? currentConfig.welcomes : [];
      updated.welcomes = Array.from(new Set([...existingWelcomes, ...sourceData.welcomes]));
    }

    if (syncOptions.goodbyes && Array.isArray(sourceData.goodbyes)) {
      const existingGoodbyes = Array.isArray(currentConfig.goodbyes) ? currentConfig.goodbyes : [];
      updated.goodbyes = Array.from(new Set([...existingGoodbyes, ...sourceData.goodbyes]));
    }

    if (syncOptions.targetedWelcomes && Array.isArray(sourceData.targeted_welcomes)) {
      const existingTw = Array.isArray(currentConfig.targeted_welcomes) ? currentConfig.targeted_welcomes : [];
      const twMap = new Map();
      existingTw.forEach((item: any) => { if (item && item.username) twMap.set(item.username.toLowerCase(), item); });
      sourceData.targeted_welcomes.forEach((item: any) => { if (item && item.username) twMap.set(item.username.toLowerCase(), item); });
      updated.targeted_welcomes = Array.from(twMap.values());
    }

    if (syncOptions.shortcuts && sourceData.fetch_shortcuts) {
      updated.fetch_shortcuts = { ...(currentConfig.fetch_shortcuts || {}), ...(sourceData.fetch_shortcuts || {}) };
    }

    if (syncOptions.roles && sourceData.roles) {
      updated.roles = { ...(currentConfig.roles || {}), ...(sourceData.roles || {}) };
    }

    if (syncOptions.protection && sourceData.max_protection) {
      updated.max_protection = { ...(currentConfig.max_protection || {}), ...(sourceData.max_protection || {}) };
    }

    if (syncOptions.commands && sourceData.commands) {
      updated.commands = { ...(currentConfig.commands || {}), ...(sourceData.commands || {}) };
    }

    if (syncOptions.danceLimit && typeof sourceData.dance_limit === "number" && sourceData.dance_limit > 0) {
      updated.dance_limit = sourceData.dance_limit;
    }

    if (syncOptions.autoKick && sourceData.auto_kick_list) {
      updated.auto_kick_list = { ...(currentConfig.auto_kick_list || {}), ...(sourceData.auto_kick_list || {}) };
      if (typeof sourceData.auto_kick_enabled === "boolean") {
        updated.auto_kick_enabled = sourceData.auto_kick_enabled;
      }
    }

    try {
      writeAuthoritativeBotData(bot.id, updated);

      const child = activeProcesses.get(bot.id);
      if (child) {
        try {
          child.send({ type: "reload_config" });
        } catch (e) {}
      }
      successCount++;
    } catch (e) {}
  }

  res.json({
    success: true,
    count: successCount,
    total: targets.length,
    importedEmotes: cleanedSourceEmotes,
    importedEmotesCount: Object.keys(cleanedSourceEmotes).length,
    importedWarpsCount: Object.keys(sourceData.warp_points || {}).length,
    importedVipsCount: Object.keys(sourceData.vips || {}).length,
    importedSecAdminsCount: Object.keys(sourceData.secondary_admins || {}).length,
    importedShortcutsCount: Object.keys(sourceData.fetch_shortcuts || {}).length
  });
});

// POST /api/bots/sync-all-data
router.post("/bots/sync-all-data", (req: Request, res: Response) => {
  const { sourceBotId, targetBotIds, overwriteAll } = req.body;
  if (!sourceBotId) {
    return res.status(400).json({ error: "sourceBotId is required" });
  }

  const sourceData: any = readAuthoritativeBotData(sourceBotId);
  if (!sourceData) {
    return res.status(404).json({ error: "Source bot data not found" });
  }

  const bots = getBots();
  const targets = (Array.isArray(targetBotIds) && targetBotIds.length > 0)
    ? bots.filter(b => targetBotIds.includes(b.id))
    : bots;

  let successCount = 0;
  for (const bot of targets) {
    const currentConfig: any = readAuthoritativeBotData(bot.id) || {};

    let updated: any;
    if (overwriteAll) {
      updated = {
        ...sourceData,
        bot_id: bot.id,
        bot_name: bot.name || currentConfig.bot_name || "Bot",
        room_id: bot.roomId || currentConfig.room_id || "",
        created_at: currentConfig.created_at || Date.now(),
        secondary_admins: { ...(currentConfig.secondary_admins || {}), ...(sourceData.secondary_admins || {}) },
        vips: { ...(currentConfig.vips || {}), ...(sourceData.vips || {}) },
        roles: { ...(currentConfig.roles || {}), ...(sourceData.roles || {}) },
        max_protection: { ...(currentConfig.max_protection || {}), ...(sourceData.max_protection || {}) },
      };
    } else {
      updated = {
        ...currentConfig,
        custom_emotes: { ...(currentConfig.custom_emotes || {}), ...(sourceData.custom_emotes || {}) },
        custom_emotes_count: Math.max(currentConfig.custom_emotes_count || 10, Object.keys({ ...(currentConfig.custom_emotes || {}), ...(sourceData.custom_emotes || {}) }).length),
        warp_points: { ...(currentConfig.warp_points || {}), ...(sourceData.warp_points || {}) },
        secondary_admins: { ...(currentConfig.secondary_admins || {}), ...(sourceData.secondary_admins || {}) },
        vips: { ...(currentConfig.vips || {}), ...(sourceData.vips || {}) },
        roles: { ...(currentConfig.roles || {}), ...(sourceData.roles || {}) },
        max_protection: { ...(currentConfig.max_protection || {}), ...(sourceData.max_protection || {}) },
        welcomes: Array.from(new Set([...(Array.isArray(currentConfig.welcomes) ? currentConfig.welcomes : []), ...(Array.isArray(sourceData.welcomes) ? sourceData.welcomes : [])])),
        goodbyes: Array.from(new Set([...(Array.isArray(currentConfig.goodbyes) ? currentConfig.goodbyes : []), ...(Array.isArray(sourceData.goodbyes) ? sourceData.goodbyes : [])])),
        targeted_welcomes: sourceData.targeted_welcomes || currentConfig.targeted_welcomes || [],
        fetch_shortcuts: { ...(currentConfig.fetch_shortcuts || {}), ...(sourceData.fetch_shortcuts || {}) },
        commands: { ...(currentConfig.commands || {}), ...(sourceData.commands || {}) },
        dance_limit: typeof sourceData.dance_limit === "number" && sourceData.dance_limit > 0 ? sourceData.dance_limit : (currentConfig.dance_limit || 280),
        auto_kick_list: { ...(currentConfig.auto_kick_list || {}), ...(sourceData.auto_kick_list || {}) },
        auto_kick_enabled: typeof sourceData.auto_kick_enabled === "boolean" ? sourceData.auto_kick_enabled : (currentConfig.auto_kick_enabled !== false)
      };
    }

    try {
      writeAuthoritativeBotData(bot.id, updated);

      const child = activeProcesses.get(bot.id);
      if (child) {
        try {
          child.send({ type: "reload_config" });
        } catch (e) {}
      }
      successCount++;
    } catch (e) {}
  }

  res.json({
    success: true,
    count: successCount,
    total: targets.length,
    sourceBotName: sourceData.bot_name || "البوت المصدري"
  });
});

// GET /api/bots/vault/summary
router.get("/bots/vault/summary", (req: Request, res: Response) => {
  const bots = getBots();
  const summary: any[] = [];

  for (const bot of bots) {
    const botDataPath = path.join(DATA_DIR, `bot_data_${bot.id}.json`);
    const data = readAuthoritativeBotData(bot.id);
    const hasBackup = fs.existsSync(`${botDataPath}.backup`);

    summary.push({
      id: bot.id,
      name: bot.name,
      roomId: bot.roomId,
      warpsCount: Object.keys(data?.warp_points || {}).length,
      vipsCount: Object.keys(data?.vips || {}).length,
      secAdminsCount: Object.keys(data?.secondary_admins || {}).length,
      rolesCount: Object.keys(data?.roles || {}).length,
      welcomesCount: (data?.welcomes || []).length,
      targetedWelcomesCount: (data?.targeted_welcomes || []).length,
      shortcutsCount: Object.keys(data?.fetch_shortcuts || {}).length,
      emotesCount: Object.keys(data?.custom_emotes || {}).length,
      danceLimit: data?.dance_limit || 280,
      hasBackup
    });
  }

  res.json({ summary });
});

// POST /api/bots/:id/control
router.post("/bots/:id/control", (req: Request, res: Response) => {
  const { id } = req.params;
  const { action, payload } = req.body;
  
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ error: "البوت غير متصل بالغرفة حالياً! يجب تشغيل البوت لتنفيذ الأوامر المباشرة." });
  }
  
  try {
    child.send({ type: "control", action, payload });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: "خطأ في إرسال الأمر للبوت: " + err.message });
  }
});

// POST /api/bots/:id/buy-item
router.post("/bots/:id/buy-item", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { itemId } = req.body;
  if (!itemId) {
    return res.status(400).json({ error: "يرجى تحديد معرف القطعة (itemId)" });
  }
  try {
    const result = await queryBotIpc(id, "buy_item", { itemId }, 18000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "فشل تنفيذ أمر الشراء" });
  }
});

// GET /api/bots/:id/inventory
router.get("/bots/:id/inventory", async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const result = await queryBotIpc(id, "get_inventory", {}, 12000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "فشل جلب جرد البوت" });
  }
});

// GET /api/bots/:id/wallet
router.get("/bots/:id/wallet", async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const result = await queryBotIpc(id, "get_wallet", {}, 10000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "فشل فحص محفظة البوت" });
  }
});

// GET /api/bots/:id/outfit
router.get("/bots/:id/outfit", async (req: Request, res: Response) => {
  const { id } = req.params;
  const child = activeProcesses.get(id);
  if (!child) {
    let savedOutfit: any[] = [];
    try {
      const d = readAuthoritativeBotData(id);
      if (Array.isArray(d?.saved_outfit)) savedOutfit = d.saved_outfit;
    } catch (e) {}
    return res.json({
      success: true,
      online: false,
      outfit: savedOutfit,
      inventory: [],
      backpack: {},
      gold: 0
    });
  }

  try {
    const result = await queryBotIpc(id, "get_outfit_and_backpack", {}, 12000);
    res.json({ ...result, online: true });
  } catch (err: any) {
    res.status(500).json({ success: false, online: true, error: err.message || "فشل جلب لباس البوت" });
  }
});

// POST /api/bots/:id/outfit/equip
router.post("/bots/:id/outfit/equip", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { itemUrlOrId, itemId, activePalette, silent } = req.body || {};
  const targetInput = itemUrlOrId || itemId;
  if (!targetInput || !String(targetInput).trim()) {
    return res.status(400).json({ success: false, error: "يرجى إدخال رابط أو معرّف القطعة" });
  }
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ success: false, error: "البوت غير متصل بالغرفة حالياً! شغّل البوت أولاً لتغيير لبسه." });
  }
  try {
    const result = await queryBotIpc(id, "equip_item", {
      itemUrlOrId: String(targetInput).trim(),
      activePalette,
      silent: silent !== false
    }, 18000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "فشل تلبيس القطعة" });
  }
});

// POST /api/bots/:id/outfit/unequip
router.post("/bots/:id/outfit/unequip", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { itemUrlOrId, itemId, silent } = req.body || {};
  const targetInput = itemUrlOrId || itemId;
  if (!targetInput || !String(targetInput).trim()) {
    return res.status(400).json({ success: false, error: "يرجى إدخال رابط أو معرّف القطعة المراد حذفها" });
  }
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ success: false, error: "البوت غير متصل بالغرفة حالياً! شغّل البوت أولاً لتعديل لبسه." });
  }
  try {
    const result = await queryBotIpc(id, "unequip_item", {
      itemUrlOrId: String(targetInput).trim(),
      silent: silent !== false
    }, 15000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "فشل حذف القطعة من لبس البوت" });
  }
});

// POST /api/bots/:id/outfit/set
router.post("/bots/:id/outfit/set", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { outfit } = req.body || {};
  if (!Array.isArray(outfit) || outfit.length === 0) {
    return res.status(400).json({ success: false, error: "مصفوفة الملابس فارغة أو غير صالحة" });
  }
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ success: false, error: "البوت غير متصل بالغرفة حالياً!" });
  }
  try {
    const result = await queryBotIpc(id, "set_outfit", { outfit }, 15000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "فشل تطبيق المظهر" });
  }
});

// POST /api/bots/:id/outfit/preset
router.post("/bots/:id/outfit/preset", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { presetId, silent } = req.body || {};
  const numId = Number(presetId);
  if (!Number.isInteger(numId) || numId < 1 || numId > 100) {
    return res.status(400).json({ success: false, error: "رقم الطقم يجب أن يكون بين 1 و 100" });
  }
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ success: false, error: "البوت غير متصل بالغرفة حالياً! شغّل البوت أولاً." });
  }
  try {
    const result = await queryBotIpc(id, "apply_outfit_preset", {
      presetId: numId,
      silent: silent !== false
    }, 30000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "فشل تطبيق الطقم" });
  }
});

// POST /api/bots/:id/outfit/color
router.post("/bots/:id/outfit/color", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { part, color, silent } = req.body || {};
  if (!part || color === undefined || color === null || String(color).trim() === "") {
    return res.status(400).json({ success: false, error: "يرجى تحديد العضو واللون أو رقمه" });
  }
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ success: false, error: "البوت غير متصل بالغرفة حالياً!" });
  }
  try {
    const result = await queryBotIpc(id, "set_part_color", {
      part: String(part).trim().toLowerCase(),
      color: String(color).trim(),
      silent: silent !== false
    }, 15000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "فشل تغيير اللون" });
  }
});

// POST /api/bots/:id/outfit/unequip-all
router.post("/bots/:id/outfit/unequip-all", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { silent } = req.body || {};
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ success: false, error: "البوت غير متصل بالغرفة حالياً!" });
  }
  try {
    const result = await queryBotIpc(id, "unequip_all", {
      silent: silent !== false
    }, 15000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "فشل جرد وحذف جميع القطع" });
  }
});

// GET /api/bots/:id/room-chat
router.get("/bots/:id/room-chat", async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    let chats: any[] = [];
    try {
      const ipcRes = await queryBotIpc(id, "get_room_chats");
      if (ipcRes && Array.isArray(ipcRes.chats)) {
        chats = ipcRes.chats;
        botRoomChats.set(id, chats);
      }
    } catch (e) {
      chats = botRoomChats.get(id) || [];
    }
    if (chats.length === 0) {
      chats = botRoomChats.get(id) || [];
    }
    res.json({ success: true, chats });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "فشل جلب رسائل الغرفة" });
  }
});

// GET /api/bots/:id/room-players
router.get("/bots/:id/room-players", async (req: Request, res: Response) => {
  const { id } = req.params;
  const child = activeProcesses.get(id);
  if (!child) {
    return res.json({ success: true, players: [] });
  }
  try {
    const result = await queryBotIpc(id, "get_room_players");
    res.json(result);
  } catch (err: any) {
    res.json({ success: true, players: [], warning: "لم يستجب البوت الفوري للقائمة" });
  }
});

// GET /api/bots/:id/diagnostics
router.get("/bots/:id/diagnostics", async (req: Request, res: Response) => {
  const { id } = req.params;
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ success: false, error: "البوت غير متصل حالياً" });
  }
  try {
    const checkUserId = typeof req.query.checkUserId === "string" ? req.query.checkUserId : undefined;
    const result = await queryBotIpc(id, "get_room_diagnostics", { checkUserId }, 8000);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "فشل تشخيص البوت" });
  }
});

// POST /api/bots/:id/goto-user
router.post("/bots/:id/goto-user", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { targetUserId, targetUsername } = req.body;
  if (!targetUserId && !targetUsername) {
    return res.status(400).json({ error: "معرّف أو اسم المستخدم مطلوب للتوجه إليه" });
  }
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ error: "البوت غير متصل بالغرفة حالياً!" });
  }
  try {
    const result = await queryBotIpc(id, "goto_user", { targetUserId, targetUsername });
    res.json(result);
  } catch (err: any) {
    try {
      child.send({ type: "control", action: "broadcast", payload: { message: `/teleport @${targetUsername}` } });
      res.json({ success: true, warning: "تم إرسال أمر التوجه المباشر للبوت" });
    } catch (fallbackErr: any) {
      res.status(500).json({ error: err.message || "فشل التوجه للمستخدم" });
    }
  }
});

// POST /api/bots/:id/send-chat
router.post("/bots/:id/send-chat", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { message } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: "محتوى الرسالة مطلوب" });
  }
  const child = activeProcesses.get(id);
  if (!child) {
    return res.status(400).json({ error: "البوت غير متصل بالغرفة حالياً!" });
  }
  try {
    const result = await queryBotIpc(id, "send_chat", { message: message.trim() });
    res.json(result);
  } catch (err: any) {
    try {
      child.send({ type: "control", action: "broadcast", payload: { message: message.trim() } });
      res.json({ success: true, warning: "تم إرسال الرسالة عبر القناة المباشرة" });
    } catch (fallbackErr: any) {
      res.status(500).json({ error: err.message || "فشل إرسال الرسالة إلى شات الغرفة" });
    }
  }
});

// GET /api/commands (عرض جميع أوامر البوت بصيغة JSON)
router.get("/commands", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.send(JSON.stringify(buildBotCommandsExport(), null, 2));
});

// GET /api/commands/export (تحميل ملف أوامر البوت بصيغة JSON)
router.get("/commands/export", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="bot_commands.json"');
  res.send(JSON.stringify(buildBotCommandsExport(), null, 2));
});

// GET /api/cloud/status (فحص حالة المزامنة السحابية بدون كشف أي مفاتيح)
router.get("/cloud/status", (_req: Request, res: Response) => {
  res.json(getSupabaseSyncStatus());
});

export default router;
