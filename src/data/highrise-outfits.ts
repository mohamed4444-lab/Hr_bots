import outfitsJson from "../../data/outfits_100.json";

export interface OutfitPresetItem {
  id: string;
  active_palette: number;
}

export interface OutfitPreset {
  id: number;
  name: string;
  style: string;
  gender: string;
  hex: string;
  summary: string;
  items: OutfitPresetItem[];
}

export const OUTFIT_STYLE_CATEGORIES: string[] = [
  "الكل",
  "فخم ورسمي",
  "قوث ودارك",
  "شارع وكاجوال",
  "كيوت وباستيل",
  "نيون وسايبر",
  "تراثي وخليجي",
  "صيفي ورياضي",
  "فانتازيا وأنمي"
];

export const OUTFIT_PRESETS: OutfitPreset[] = outfitsJson as OutfitPreset[];
