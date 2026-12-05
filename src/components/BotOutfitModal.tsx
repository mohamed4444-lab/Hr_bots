import React, { useState, useEffect, useMemo } from "react";
import { X, Shirt, RefreshCw, Trash2, Search, Check, Sparkles, Lock, Link2, Shield, Palette, Layers } from "lucide-react";
import { Bot } from "../types";
import { CATALOG } from "../data/highrise-catalog";
import { OUTFIT_PRESETS, OUTFIT_STYLE_CATEGORIES, OutfitPreset } from "../data/highrise-outfits";
import { PART_COLOR_CONFIGS, ColorPartTarget } from "../data/highrise-colors";

interface OutfitItem {
  id: string;
  type?: string;
  amount?: number;
  active_palette?: number;
}

interface BotOutfitModalProps {
  bot: Bot;
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

function extractItemInfoClient(input: string): { id: string; type: string } {
  const cleaned = String(input || "").trim();
  if (!cleaned) return { id: "", type: "clothing" };

  let type = "clothing";
  const typeMatch = cleaned.match(/[?&]type=([a-zA-Z0-9_-]+)/i);
  if (typeMatch?.[1]) type = typeMatch[1].toLowerCase();

  if (type === "emote" || type === "dance") return { id: "", type };

  const urlMatch = cleaned.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) {
    try {
      const u = new URL(urlMatch[0].replace(/[)\]"'».,!؟؛]+$/g, ""));
      const idParam = u.searchParams.get("id");
      if (idParam) return { id: idParam.trim(), type };
    } catch {}
  }

  const paramMatch = cleaned.match(/[?&]id=([a-zA-Z0-9_.-]+)/i);
  if (paramMatch?.[1]) return { id: paramMatch[1].trim(), type };

  const pathMatch = cleaned.match(/item\/([a-zA-Z0-9_.-]+)/i);
  if (pathMatch?.[1]) return { id: pathMatch[1].trim(), type };

  if (/^[a-zA-Z0-9_.-]+$/.test(cleaned) && !cleaned.startsWith("http")) {
    return { id: cleaned, type };
  }
  return { id: "", type };
}

function isProtectedCoreItem(id: string): boolean {
  const lower = String(id || "").toLowerCase();
  return lower.startsWith("body-") || lower.startsWith("eye-") || lower.startsWith("eyes-") || lower.startsWith("mouth-") || lower.startsWith("mouths-");
}

function getCategoryLabelAr(id: string): string {
  const lower = String(id || "").toLowerCase();
  if (lower.startsWith("body-")) return "البشرة/الجسم";
  if (lower.startsWith("hair_front-") || lower.startsWith("hair_back-") || lower.startsWith("hair-")) return "الشعر";
  if (lower.startsWith("face_hair-") || lower.startsWith("facial_hair-") || lower.startsWith("beard-")) return "شعر الوجه/اللحية";
  if (lower.startsWith("eye-") || lower.startsWith("eyes-")) return "العيون";
  if (lower.startsWith("eyebrow-")) return "الحواجب";
  if (lower.startsWith("nose-")) return "الأنف";
  if (lower.startsWith("mouth-")) return "الفم";
  if (lower.startsWith("shirt-") || lower.startsWith("top-") || lower.startsWith("jacket-") || lower.startsWith("hoodie-")) return "قميص/علوي";
  if (lower.startsWith("pants-") || lower.startsWith("bottom-") || lower.startsWith("shorts-") || lower.startsWith("skirt-")) return "بنطال/سفلي";
  if (lower.startsWith("dress-")) return "فستان";
  if (lower.startsWith("fullsuit-")) return "بدلة كاملة";
  if (lower.startsWith("shoes-") || lower.startsWith("shoe-") || lower.startsWith("boots-") || lower.startsWith("sneakers-")) return "حذاء";
  if (lower.startsWith("hat-") || lower.startsWith("cap-") || lower.startsWith("beanie-")) return "قبعة";
  if (lower.startsWith("glasses-")) return "نظارات";
  if (lower.startsWith("handbag-") || lower.startsWith("bag-")) return "حقيبة";
  if (lower.startsWith("watch-")) return "ساعة";
  if (lower.startsWith("sock-") || lower.startsWith("socks-")) return "جوارب";
  if (lower.startsWith("necklace-") || lower.startsWith("earrings-") || lower.startsWith("gloves-")) return "إكسسوار";
  if (lower.startsWith("blush-") || lower.startsWith("freckle-") || lower.startsWith("tattoo-")) return "تجميل/وشم";
  if (lower.startsWith("aura-") || lower.startsWith("wings-") || lower.startsWith("tail-")) return "زينة/تأثير";
  return "قطعة ملابس";
}

function normalizeSearchAr(str: string): string {
  return String(str || "")
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

export const BotOutfitModal: React.FC<BotOutfitModalProps> = ({
  bot,
  isOpen,
  onClose,
  showToast
}) => {
  const [outfit, setOutfit] = useState<OutfitItem[]>([]);
  const [inventory, setInventory] = useState<OutfitItem[]>([]);
  const [gold, setGold] = useState<number>(0);
  const [isOnline, setIsOnline] = useState<boolean>(bot.status === "Running");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmStripAll, setConfirmStripAll] = useState<boolean>(false);

  const [itemInput, setItemInput] = useState<string>("");
  const [paletteInput, setPaletteInput] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"worn" | "presets" | "colors" | "inventory" | "catalog">("worn");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedPresetStyle, setSelectedPresetStyle] = useState<string>("الكل");
  const [selectedColorPart, setSelectedColorPart] = useState<ColorPartTarget>("hair");
  const [customColorValue, setCustomColorValue] = useState<string>("");
  const [selectedCatalogCat, setSelectedCatalogCat] = useState<number>(0);

  const parsedInput = useMemo(() => extractItemInfoClient(itemInput), [itemInput]);

  const fetchOutfitState = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/bots/${bot.id}/outfit`);
      if (res.ok) {
        const data = await res.json();
        setOutfit(Array.isArray(data.outfit) ? data.outfit : []);
        setInventory(Array.isArray(data.inventory) ? data.inventory : []);
        setGold(typeof data.gold === "number" ? data.gold : 0);
        setIsOnline(!!data.online);
      }
    } catch {
      showToast("تعذر جلب بيانات لبس البوت", "error");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !bot) return;
    setConfirmStripAll(false);
    fetchOutfitState();
  }, [isOpen, bot.id]);

  if (!isOpen) return null;

  const wornSet = new Set(outfit.map((it) => String(it.id).toLowerCase()));

  const getCurrentPaletteForPart = (part: ColorPartTarget): number | undefined => {
    const found = outfit.find((it) => {
      const id = String(it.id || "").toLowerCase();
      if (part === "skin") return id === "body-flesh" || id.startsWith("body-");
      if (part === "hair") return id.startsWith("hair_front-") || id.startsWith("hair_back-") || id.startsWith("hair-");
      if (part === "eyebrow") return id.startsWith("eyebrow-") || id.startsWith("face_hair-") || id.startsWith("beard-");
      if (part === "eye") return id.startsWith("eye-") || id.startsWith("eyes-");
      if (part === "mouth") return id.startsWith("mouth-") || id.startsWith("mouths-");
      return false;
    });
    return typeof found?.active_palette === "number" ? found.active_palette : undefined;
  };

  const handleEquip = async (targetInput: string, palette?: number) => {
    const cleanInput = String(targetInput || "").trim();
    if (!cleanInput) {
      showToast("يرجى إدخال رابط أو معرّف القطعة أولاً", "error");
      return;
    }
    const info = extractItemInfoClient(cleanInput);
    if (!info.id) {
      showToast("الرابط أو المعرف غير صالح! تأكد أنه رابط قطعة ملابس من Highrise", "error");
      return;
    }

    setBusyAction(`equip:${info.id}`);
    try {
      const res = await fetch(`/api/bots/${bot.id}/outfit/equip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemUrlOrId: cleanInput,
          activePalette: palette !== undefined && !isNaN(palette) ? palette : undefined,
          silent: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.outfit)) {
          setOutfit(data.outfit);
        } else {
          await fetchOutfitState();
        }
        if (Array.isArray(data.inventory)) {
          setInventory(data.inventory);
        }
        showToast(data.message || `تم لبس القطعة (${info.id}) بنجاح!`);
        if (targetInput === itemInput) setItemInput("");
      } else {
        showToast(data.error || "تعذر لبس القطعة", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء إرسال طلب التلبيس", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnequip = async (targetInput: string) => {
    const cleanInput = String(targetInput || "").trim();
    if (!cleanInput) {
      showToast("يرجى إدخال رابط أو معرّف القطعة المراد حذفها", "error");
      return;
    }
    const info = extractItemInfoClient(cleanInput);
    if (!info.id) {
      showToast("الرابط أو المعرف غير صالح", "error");
      return;
    }

    setBusyAction(`unequip:${info.id}`);
    try {
      const res = await fetch(`/api/bots/${bot.id}/outfit/unequip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemUrlOrId: cleanInput,
          silent: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.outfit)) {
          setOutfit(data.outfit);
        } else {
          await fetchOutfitState();
        }
        showToast(data.message || `تم حذف القطعة (${info.id}) بنجاح!`);
        if (targetInput === itemInput) setItemInput("");
      } else {
        showToast(data.error || "تعذر حذف القطعة", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء إرسال طلب حذف القطعة", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnequipAll = async () => {
    setBusyAction("unequip-all");
    try {
      const res = await fetch(`/api/bots/${bot.id}/outfit/unequip-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ silent: true })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.outfit)) {
          setOutfit(data.outfit);
        } else {
          await fetchOutfitState();
        }
        setConfirmStripAll(false);
        showToast(data.message || "تم جرد ونزع جميع القطع الإضافية بنجاح!");
      } else {
        showToast(data.error || "تعذر جرد ونزع جميع القطع", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء إرسال طلب حذف الكل", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleApplyPreset = async (preset: OutfitPreset) => {
    setBusyAction(`preset:${preset.id}`);
    try {
      const res = await fetch(`/api/bots/${bot.id}/outfit/preset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ presetId: preset.id, silent: true })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.outfit)) {
          setOutfit(data.outfit);
        } else {
          await fetchOutfitState();
        }
        showToast(`تم ارتداء طقم ${preset.id}: ${preset.name}`);
      } else {
        showToast(data.error || `تعذر ارتداء طقم ${preset.id}`, "error");
      }
    } catch {
      showToast("حدث خطأ أثناء ارتداء الطقم", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleApplyPartColor = async (part: ColorPartTarget, colorValue: string) => {
    const cleanColor = String(colorValue || "").trim();
    if (!cleanColor) {
      showToast("يرجى اختيار لون أو إدخال رقمه", "error");
      return;
    }
    setBusyAction(`color:${part}:${cleanColor}`);
    try {
      const res = await fetch(`/api/bots/${bot.id}/outfit/color`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ part, color: cleanColor, silent: true })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.outfit)) {
          setOutfit(data.outfit);
        } else {
          await fetchOutfitState();
        }
        showToast(data.message || "تم تغيير اللون بنجاح!");
      } else {
        showToast(data.error || "تعذر تغيير اللون", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء تغيير اللون", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const filteredPresets = useMemo(() => {
    const q = normalizeSearchAr(searchQuery);
    return OUTFIT_PRESETS.filter((preset) => {
      if (selectedPresetStyle !== "الكل" && preset.style !== selectedPresetStyle) return false;
      if (!q) return true;
      return (
        String(preset.id) === q ||
        `طقم ${preset.id}` === q ||
        normalizeSearchAr(preset.name).includes(q) ||
        normalizeSearchAr(preset.summary).includes(q) ||
        normalizeSearchAr(preset.style).includes(q) ||
        preset.items.some((it) => it.id.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedPresetStyle]);

  const filteredInventory = inventory.filter((it) => {
    if (!searchQuery.trim()) return true;
    return String(it.id || "").toLowerCase().includes(searchQuery.trim().toLowerCase());
  });

  const currentCatalogCategory = CATALOG[selectedCatalogCat] || CATALOG[0];
  const filteredCatalogItems = (currentCatalogCategory?.items || []).filter((it) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return it.id.toLowerCase().includes(q) || it.name.toLowerCase().includes(q);
  });

  const activeColorCfg = PART_COLOR_CONFIGS[selectedColorPart];
  const currentActivePalette = getCurrentPaletteForPart(selectedColorPart);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in text-right" dir="rtl">
      <div className="w-full max-w-4xl bg-[#0c0c12] border border-pink-500/40 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-zinc-800/80 bg-[#12121a] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-pink-500/15 border border-pink-500/30 flex items-center justify-center text-pink-400 shrink-0">
              <Shirt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-lg font-bold text-white truncate">أداة لبس ومظهر البوت</h3>
                <span className="text-xs text-pink-300 font-mono truncate max-w-[160px]">
                  {bot.name}
                </span>
                <span className={`text-[11px] font-bold ${isOnline ? "text-emerald-400" : "text-zinc-500"}`}>
                  · {isOnline ? "متصل" : "غير متصل"}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                100 طقم متكامل · ألوان الشعر والبشرة والملامح · جرد الكل · التلبيس بالرابط
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="px-2.5 py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-bold text-amber-300">
              {gold} ذهب
            </div>
            <button
              type="button"
              onClick={fetchOutfitState}
              disabled={isLoading}
              className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-all flex items-center justify-center cursor-pointer"
              title="تحديث ملابس ومخزون البوت"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {!isOnline && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
              البوت غير متصل حالياً بالغرفة. قم بتشغيل البوت لتطبيق الأطقم والألوان مباشرة على الشخصية.
            </div>
          )}

          {/* Direct Link / ID Input */}
          <div className="bg-[#141420] border border-zinc-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-bold text-pink-300 flex items-center gap-1.5">
                <Link2 className="w-4 h-4" />
                <span>رابط أو معرّف القطعة (Highrise Item URL / ID):</span>
              </label>
              {parsedInput.id && (
                <span className="text-[11px] font-mono text-emerald-300">
                  ID: {parsedInput.id}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={itemInput}
                onChange={(e) => setItemInput(e.target.value)}
                placeholder="https://high.rs/item?id=shirt-n_starteritems2019raglanblack&type=clothing"
                className="sm:col-span-3 px-3 py-2.5 bg-[#0e0e16] border border-zinc-700/80 focus:border-pink-500 rounded-xl text-xs text-white font-mono outline-none"
                dir="ltr"
              />
              <input
                type="number"
                value={paletteInput}
                onChange={(e) => setPaletteInput(e.target.value)}
                placeholder="رقم اللون (اختياري)"
                min={0}
                className="px-3 py-2.5 bg-[#0e0e16] border border-zinc-700/80 focus:border-pink-500 rounded-xl text-xs text-white outline-none text-center"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!isOnline || !!busyAction || !itemInput.trim()}
                onClick={() => handleEquip(itemInput, paletteInput.trim() !== "" ? Number(paletteInput) : undefined)}
                className="px-4 py-2 bg-gradient-to-r from-pink-600 to-fuchsia-600 hover:from-pink-500 hover:to-fuchsia-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {busyAction === `equip:${parsedInput.id}` ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>البس القطعة</span>
              </button>
              <button
                type="button"
                disabled={!isOnline || !!busyAction || !itemInput.trim()}
                onClick={() => handleUnequip(itemInput)}
                className="px-4 py-2 bg-rose-600/20 hover:bg-rose-600 disabled:opacity-50 text-rose-300 hover:text-white border border-rose-500/40 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف القطعة</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-zinc-800 pb-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab("presets")}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === "presets" ? "bg-pink-600 text-white" : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"}`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>الأطقم الـ 100</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("colors")}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === "colors" ? "bg-pink-600 text-white" : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"}`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>ألوان الملامح</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("worn")}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTab === "worn" ? "bg-pink-600 text-white" : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"}`}
            >
              الملابس الحالية ({outfit.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("inventory")}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTab === "inventory" ? "bg-pink-600 text-white" : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"}`}
            >
              حقيبة البوت ({inventory.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("catalog")}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTab === "catalog" ? "bg-pink-600 text-white" : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"}`}
            >
              القطع الأساسية
            </button>

            {(activeTab === "presets" || activeTab === "inventory" || activeTab === "catalog") && (
              <div className="relative mr-auto w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={activeTab === "presets" ? "ابحث برقم الطقم أو اسمه..." : "بحث عن قطعة..."}
                  className="w-full pr-8 pl-3 py-1.5 bg-zinc-900 border border-zinc-800 focus:border-pink-500/60 rounded-xl text-xs text-white outline-none"
                />
              </div>
            )}
          </div>

          {/* Tab: 100 Outfits */}
          {activeTab === "presets" && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {OUTFIT_STYLE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedPresetStyle(cat)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer border ${selectedPresetStyle === cat ? "bg-pink-600/25 text-pink-200 border-pink-500/50" : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white"}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {filteredPresets.length === 0 ? (
                <div className="p-8 text-center bg-[#13131d] border border-zinc-800/70 rounded-2xl text-xs text-zinc-400">
                  لا توجد أطقم مطابقة لبحثك.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredPresets.map((preset) => {
                    const isBusy = busyAction === `preset:${preset.id}`;
                    return (
                      <div
                        key={preset.id}
                        className="bg-[#13131d] border border-zinc-800 hover:border-pink-500/40 rounded-xl p-3.5 flex items-start justify-between gap-3 transition-all"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full border border-white/20 shrink-0"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span className="text-[11px] font-mono text-pink-300 font-bold">
                              طقم #{preset.id}
                            </span>
                            <h4 className="text-xs font-bold text-white truncate">
                              {preset.name}
                            </h4>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed line-clamp-2">
                            {preset.summary}
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {preset.style} · {preset.gender} · {preset.items.length} قطعة
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!isOnline || !!busyAction}
                          onClick={() => handleApplyPreset(preset)}
                          className="px-3 py-1.5 bg-pink-600/20 hover:bg-pink-600 disabled:opacity-50 text-pink-300 hover:text-white border border-pink-500/40 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 mt-0.5"
                        >
                          {isBusy ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                          <span>ارتداء</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab: Part Colors */}
          {activeTab === "colors" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(Object.keys(PART_COLOR_CONFIGS) as ColorPartTarget[]).map((partKey) => {
                  const cfg = PART_COLOR_CONFIGS[partKey];
                  const active = selectedColorPart === partKey;
                  const palNum = getCurrentPaletteForPart(partKey);
                  return (
                    <button
                      key={partKey}
                      type="button"
                      onClick={() => setSelectedColorPart(partKey)}
                      className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${active ? "bg-pink-600/20 border-pink-500 text-white" : "bg-[#13131d] border-zinc-800 text-zinc-400 hover:text-white"}`}
                    >
                      <div className="text-xs font-bold truncate">{cfg.labelAr}</div>
                      <div className="text-[10px] text-zinc-500 font-mono mt-0.5">
                        {typeof palNum === "number" ? `الحالي #${palNum}` : `0–${cfg.maxPalette}`}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="bg-[#13131d] border border-zinc-800 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      لوحة ألوان {activeColorCfg.labelAr}
                    </h4>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      اختر لوناً مباشرة أو أدخل رقم اللون ({0} – {activeColorCfg.maxPalette}) · مثال شات:{" "}
                      <span dir="ltr" className="font-mono text-pink-300">{activeColorCfg.commandExample}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customColorValue}
                      onChange={(e) => setCustomColorValue(e.target.value)}
                      placeholder={`رقم (0-${activeColorCfg.maxPalette}) أو اسم لون`}
                      className="w-40 px-2.5 py-1.5 bg-[#0e0e16] border border-zinc-700 focus:border-pink-500 rounded-lg text-xs text-white outline-none text-center"
                    />
                    <button
                      type="button"
                      disabled={!isOnline || !!busyAction || !customColorValue.trim()}
                      onClick={() => handleApplyPartColor(selectedColorPart, customColorValue)}
                      className="px-3 py-1.5 bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-all cursor-pointer"
                    >
                      تطبيق
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {activeColorCfg.swatches.map((sw) => {
                    const isCurrent = currentActivePalette === sw.index;
                    const isBusy = busyAction === `color:${selectedColorPart}:${sw.index}`;
                    return (
                      <button
                        key={`${selectedColorPart}-${sw.index}`}
                        type="button"
                        disabled={!isOnline || !!busyAction}
                        onClick={() => handleApplyPartColor(selectedColorPart, String(sw.index))}
                        className={`p-2 rounded-xl border flex items-center gap-2.5 text-right transition-all cursor-pointer disabled:opacity-50 ${isCurrent ? "bg-pink-600/20 border-pink-500" : "bg-[#0e0e16] border-zinc-800 hover:border-zinc-600"}`}
                      >
                        <span
                          className="w-6 h-6 rounded-full border border-white/25 shrink-0 flex items-center justify-center"
                          style={{ backgroundColor: sw.hex }}
                        >
                          {isBusy && <RefreshCw className="w-3 h-3 animate-spin text-white drop-shadow" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-white truncate">{sw.labelAr}</div>
                          <div className="text-[10px] font-mono text-zinc-400">#{sw.index}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tab: Worn */}
          {activeTab === "worn" && (
            <div className="space-y-3">
              {/* Unequip All Bar */}
              {outfit.length > 3 && (
                <div className="flex items-center justify-between gap-2 bg-[#13131d] border border-zinc-800 rounded-xl px-3.5 py-2.5 flex-wrap">
                  <div className="text-xs text-zinc-300">
                    جرد ونزع جميع القطع الإضافية (مع الإبقاء على الجسم والعيون والفم الأساسيين)
                  </div>
                  {confirmStripAll ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!isOnline || !!busyAction}
                        onClick={handleUnequipAll}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        {busyAction === "unequip-all" ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        <span>تأكيد حذف الكل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmStripAll(false)}
                        className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-lg transition-all cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!isOnline || !!busyAction}
                      onClick={() => setConfirmStripAll(true)}
                      className="px-3 py-1.5 bg-rose-600/15 hover:bg-rose-600 disabled:opacity-50 text-rose-300 hover:text-white border border-rose-500/35 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف الكل ({outfit.length - 3})</span>
                    </button>
                  )}
                </div>
              )}

              {isLoading ? (
                <div className="p-8 text-center text-zinc-400 text-xs flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-pink-400" />
                  <span>جاري جلب ملابس البوت الحالية...</span>
                </div>
              ) : outfit.length === 0 ? (
                <div className="p-8 text-center bg-[#13131d] border border-zinc-800/70 rounded-2xl text-xs text-zinc-400">
                  لم يتم جلب قائمة الملابس بعد. اضغط على زر التحديث أو اختر طقماً من قائمة الأطقم الـ 100.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {outfit.map((item, idx) => {
                    const protectedLayer = isProtectedCoreItem(item.id);
                    const isBusy = busyAction === `unequip:${item.id}`;
                    return (
                      <div key={`${item.id}-${idx}`} className="bg-[#13131d] border border-zinc-800 hover:border-pink-500/40 rounded-xl p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="text-[11px] font-bold text-pink-300">
                            {getCategoryLabelAr(item.id)}
                            {typeof item.active_palette === "number" && (
                              <span className="text-zinc-400 font-mono font-normal"> · لون #{item.active_palette}</span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-white truncate" dir="ltr" title={item.id}>
                            {item.id}
                          </p>
                        </div>

                        {protectedLayer ? (
                          <span className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-500 text-[10px] flex items-center gap-1 shrink-0" title="طبقة أساسية مطلوبة للشخصية">
                            <Lock className="w-3 h-3" />
                            <span>أساسي</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!isOnline || !!busyAction}
                            onClick={() => handleUnequip(item.id)}
                            className="px-2.5 py-1.5 bg-rose-600/15 hover:bg-rose-600 disabled:opacity-50 text-rose-300 hover:text-white border border-rose-500/30 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {isBusy ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab: Inventory */}
          {activeTab === "inventory" && (
            <div className="space-y-2">
              {isLoading ? (
                <div className="p-8 text-center text-zinc-400 text-xs flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-pink-400" />
                  <span>جاري جلب مخزون البوت...</span>
                </div>
              ) : filteredInventory.length === 0 ? (
                <div className="p-8 text-center bg-[#13131d] border border-zinc-800/70 rounded-2xl text-xs text-zinc-400">
                  لا توجد قطع مطابقة في مخزون البوت حالياً. يمكنك إلصاق رابط أي قطعة في الحقل أعلاه لتلبيسها مباشرة.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredInventory.map((item, idx) => {
                    const isWorn = wornSet.has(String(item.id).toLowerCase());
                    const isBusy = busyAction === `equip:${item.id}` || busyAction === `unequip:${item.id}`;
                    return (
                      <div key={`${item.id}-${idx}`} className="bg-[#13131d] border border-zinc-800 hover:border-pink-500/40 rounded-xl p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <span className="text-[11px] text-zinc-400 font-bold block">
                            {getCategoryLabelAr(item.id)}
                          </span>
                          <p className="text-xs font-mono text-white truncate" dir="ltr" title={item.id}>
                            {item.id}
                          </p>
                        </div>

                        {isWorn ? (
                          <button
                            type="button"
                            disabled={!isOnline || !!busyAction || isProtectedCoreItem(item.id)}
                            onClick={() => handleUnequip(item.id)}
                            className="px-2.5 py-1.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-rose-600/20 hover:text-rose-300 hover:border-rose-500/40 rounded-lg text-[11px] font-bold transition-all shrink-0 cursor-pointer"
                          >
                            {isProtectedCoreItem(item.id) ? "يرتديه" : "يرتديه (حذف)"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!isOnline || !!busyAction}
                            onClick={() => handleEquip(item.id)}
                            className="px-3 py-1.5 bg-pink-600/20 hover:bg-pink-600 disabled:opacity-50 text-pink-300 hover:text-white border border-pink-500/40 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {isBusy ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                            <span>البس</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab: Catalog */}
          {activeTab === "catalog" && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CATALOG.map((cat, idx) => (
                  <button
                    key={cat.label}
                    type="button"
                    onClick={() => setSelectedCatalogCat(idx)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer border ${selectedCatalogCat === idx ? "bg-pink-600/25 text-pink-200 border-pink-500/50" : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white"}`}
                  >
                    {cat.emoji} {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredCatalogItems.map((item, idx) => {
                  const isBusy = busyAction === `equip:${item.id}`;
                  return (
                    <div key={`${item.id}-${idx}`} className="bg-[#13131d] border border-zinc-800 hover:border-pink-500/40 rounded-xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-bold text-white truncate">{item.name}</p>
                        <p className="text-[10px] font-mono text-zinc-400 truncate" dir="ltr">
                          {item.id}{item.activePalette !== undefined ? ` (palette: ${item.activePalette})` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!isOnline || !!busyAction}
                        onClick={() => handleEquip(item.id, item.activePalette)}
                        className="px-3 py-1.5 bg-pink-600/20 hover:bg-pink-600 disabled:opacity-50 text-pink-300 hover:text-white border border-pink-500/40 rounded-lg text-[11px] font-bold transition-all cursor-pointer shrink-0"
                      >
                        {isBusy ? "..." : "البس"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Staff-Only Chat Commands Reference */}
          <div className="bg-[#12121a] border border-zinc-800/80 rounded-2xl p-3.5 text-[11px] text-zinc-400 space-y-2">
            <div className="flex items-center gap-1.5 text-zinc-200 font-bold">
              <Shield className="w-3.5 h-3.5 text-pink-400" />
              <span>أوامر الشات (مخصصة للمشرفين ومالك الغرفة والأدمن الروحي فقط):</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[10px]">
              <div className="bg-black/40 px-2.5 py-1.5 rounded-lg text-pink-300">
                طقم 1  ..  طقم 100
              </div>
              <div className="bg-black/40 px-2.5 py-1.5 rounded-lg text-rose-300">
                حذف الكل
              </div>
              <div className="bg-black/40 px-2.5 py-1.5 rounded-lg text-amber-300">
                شعر احمر  /  شعر 1  ·  حاجب اسود  /  حاجب 1
              </div>
              <div className="bg-black/40 px-2.5 py-1.5 rounded-lg text-emerald-300">
                فم احمر / عيون احمر / بشرة سوداء / بشرة 1
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[10px]" dir="ltr">
              <p className="text-pink-300 bg-black/40 px-2.5 py-1.5 rounded-lg truncate">
                البس https://high.rs/item?id=shirt-n_starteritems2019raglanblack&type=clothing
              </p>
              <p className="text-rose-300 bg-black/40 px-2.5 py-1.5 rounded-lg truncate">
                حذف https://high.rs/item?id=shirt-n_starteritems2019raglanblack&type=clothing
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
