export type ColorPartTarget = "hair" | "eyebrow" | "eye" | "mouth" | "skin";

export interface PaletteSwatch {
  index: number;
  labelAr: string;
  hex: string;
  aliases: string[];
}

export interface PartColorConfig {
  part: ColorPartTarget;
  labelAr: string;
  maxPalette: number;
  defaultPalette: number;
  commandExample: string;
  swatches: PaletteSwatch[];
}

export const HAIR_EYEBROW_SWATCHES: PaletteSwatch[] = [
  { index: 0, labelAr: "افتراضي (فحمي)", hex: "#1E1E1E", aliases: ["افتراضي", "عادي", "فحمي", "default"] },
  { index: 1, labelAr: "أسود", hex: "#0C0D0D", aliases: ["اسود", "سوداء", "black"] },
  { index: 2, labelAr: "بني غامق", hex: "#462C20", aliases: ["بني", "بني غامق", "بني داكن", "brown", "darkbrown"] },
  { index: 14, labelAr: "بني فاتح", hex: "#81503D", aliases: ["بني فاتح", "موكا", "lightbrown"] },
  { index: 3, labelAr: "كستنائي", hex: "#B1472B", aliases: ["كستنائي", "بني محمر", "auburn", "chestnut"] },
  { index: 4, labelAr: "أشقر عسلي", hex: "#C1873F", aliases: ["اشقر", "شقراء", "عسلي", "ذهبي", "blonde"] },
  { index: 5, labelAr: "أشقر فاتح", hex: "#F5BD6E", aliases: ["اشقر فاتح", "lightblonde"] },
  { index: 6, labelAr: "بلاتيني", hex: "#E6D8C3", aliases: ["بلاتيني", "اشقر ثلجي", "platinum"] },
  { index: 12, labelAr: "أحمر", hex: "#A82328", aliases: ["احمر", "حمراء", "قرمزي", "red", "crimson"] },
  { index: 66, labelAr: "أحمر ناري", hex: "#FF2702", aliases: ["احمر ناري", "احمر فاتح", "ناري"] },
  { index: 28, labelAr: "عنابي", hex: "#7F2129", aliases: ["عنابي", "خمري", "نبيتي", "burgundy", "wine"] },
  { index: 18, labelAr: "وردي", hex: "#F5A9CA", aliases: ["وردي", "وردية", "زهري", "بمبي", "pink"] },
  { index: 8, labelAr: "فوشيا", hex: "#E04189", aliases: ["فوشيا", "وردي غامق", "magenta", "hotpink"] },
  { index: 17, labelAr: "خوخي", hex: "#F5B2A9", aliases: ["خوخي", "peach"] },
  { index: 10, labelAr: "بنفسجي", hex: "#6A306B", aliases: ["بنفسجي", "موف", "ارجواني", "purple"] },
  { index: 16, labelAr: "لافندر", hex: "#A184AB", aliases: ["بنفسجي فاتح", "لافندر", "lavender"] },
  { index: 33, labelAr: "بنفسجي ساطع", hex: "#9093FE", aliases: ["بنفسجي ساطع", "بنفسجي نيون", "violet"] },
  { index: 13, labelAr: "أزرق", hex: "#2A4E91", aliases: ["ازرق", "زرقاء", "blue"] },
  { index: 35, labelAr: "أزرق ملكي", hex: "#0082FF", aliases: ["ازرق ملكي", "ازرق ساطع", "نيلي"] },
  { index: 34, labelAr: "سماوي", hex: "#5CAFE6", aliases: ["سماوي", "ازرق فاتح", "ثيلجي", "sky", "cyan"] },
  { index: 21, labelAr: "كحلي", hex: "#0E0E3D", aliases: ["كحلي", "ازرق غامق", "ازرق داكن", "navy"] },
  { index: 7, labelAr: "تركواز", hex: "#20929B", aliases: ["تركواز", "فيروزي", "teal", "turquoise"] },
  { index: 9, labelAr: "أخضر", hex: "#0D8647", aliases: ["اخضر", "خضراء", "green"] },
  { index: 19, labelAr: "نعناعي", hex: "#94E3A4", aliases: ["اخضر فاتح", "نعناعي", "mint"] },
  { index: 36, labelAr: "أخضر زمردي", hex: "#0BD987", aliases: ["زمردي", "اخضر نيون", "emerald"] },
  { index: 15, labelAr: "أخضر غامق", hex: "#1E3A2B", aliases: ["اخضر غامق", "زيتي", "darkgreen"] },
  { index: 11, labelAr: "رمادي", hex: "#9AA9B5", aliases: ["رمادي", "فضي", "رصاصي", "gray", "grey", "silver"] },
  { index: 22, labelAr: "أبيض", hex: "#F3F6FA", aliases: ["ابيض", "بيضاء", "ثلجي", "white"] },
  { index: 69, labelAr: "أبيض ناصع", hex: "#E6E6E6", aliases: ["ابيض ناصع", "فضي فاتح"] },
  { index: 26, labelAr: "برتقالي", hex: "#E88956", aliases: ["برتقالي", "برتقالية", "orange"] },
  { index: 24, labelAr: "نحاسي", hex: "#E0A786", aliases: ["نحاسي", "copper"] },
  { index: 25, labelAr: "أصفر ذهبي", hex: "#FFC652", aliases: ["اصفر", "صفراء", "yellow", "gold"] }
];

export const EYE_SWATCHES: PaletteSwatch[] = [
  { index: 0, labelAr: "أزرق سماوي (افتراضي)", hex: "#3FA2FF", aliases: ["افتراضي", "سماوي", "ازرق فاتح", "عادي", "default"] },
  { index: 11, labelAr: "أزرق ملكي", hex: "#2200CC", aliases: ["ازرق", "زرقاء", "كحلي", "ازرق غامق", "blue"] },
  { index: 31, labelAr: "أزرق ساطع", hex: "#0080FF", aliases: ["ازرق ساطع", "نيلي"] },
  { index: 10, labelAr: "أزرق ثلجي", hex: "#87AECC", aliases: ["ثلجي", "رمادي مزرق"] },
  { index: 1, labelAr: "أخضر", hex: "#7BC230", aliases: ["اخضر", "خضراء", "green"] },
  { index: 16, labelAr: "أخضر نعناعي", hex: "#A8EDB3", aliases: ["اخضر فاتح", "نعناعي", "mint"] },
  { index: 30, labelAr: "أخضر نيون", hex: "#00FF2A", aliases: ["اخضر نيون", "اخضر ساطع"] },
  { index: 2, labelAr: "عسلي", hex: "#A19971", aliases: ["عسلي", "زيتي", "hazel"] },
  { index: 6, labelAr: "بني", hex: "#784B18", aliases: ["بني", "بنية", "بني فاتح", "brown"] },
  { index: 43, labelAr: "بني غامق", hex: "#4D2A20", aliases: ["بني غامق", "بني داكن", "كستنائي"] },
  { index: 7, labelAr: "أسود", hex: "#07050F", aliases: ["اسود", "سوداء", "black"] },
  { index: 15, labelAr: "أحمر", hex: "#E30000", aliases: ["احمر", "حمراء", "red"] },
  { index: 34, labelAr: "أحمر دموي", hex: "#590000", aliases: ["احمر غامق", "دموي", "عنابي"] },
  { index: 3, labelAr: "برتقالي عنبري", hex: "#F2724D", aliases: ["برتقالي", "عنبري", "orange"] },
  { index: 4, labelAr: "ذهبي / أصفر", hex: "#FFC93F", aliases: ["اصفر", "صفراء", "ذهبي", "عسلية", "yellow", "gold"] },
  { index: 5, labelAr: "رمادي", hex: "#BDBDBD", aliases: ["رمادي", "فضي", "رصاصي", "gray", "grey", "silver"] },
  { index: 36, labelAr: "رمادي غامق", hex: "#666666", aliases: ["رمادي غامق", "فحمي"] },
  { index: 9, labelAr: "أبيض", hex: "#FFFFFF", aliases: ["ابيض", "بيضاء", "white"] },
  { index: 12, labelAr: "بنفسجي", hex: "#9142F2", aliases: ["بنفسجي", "موف", "ارجواني", "purple"] },
  { index: 8, labelAr: "بنفسجي فاتح", hex: "#AF9AE6", aliases: ["بنفسجي فاتح", "لافندر", "lavender"] },
  { index: 14, labelAr: "وردي", hex: "#FF94C7", aliases: ["وردي", "وردية", "زهري", "pink"] },
  { index: 13, labelAr: "فوشيا", hex: "#FF31DE", aliases: ["فوشيا", "وردي نيون", "magenta"] },
  { index: 29, labelAr: "تركواز", hex: "#00FFEA", aliases: ["تركواز", "فيروزي", "cyan", "turquoise"] }
];

export const MOUTH_SWATCHES: PaletteSwatch[] = [
  { index: 0, labelAr: "وردي طبيعي (افتراضي)", hex: "#F2ADA5", aliases: ["افتراضي", "طبيعي", "عادي", "default"] },
  { index: 18, labelAr: "أحمر", hex: "#FF2626", aliases: ["احمر", "حمراء", "قرمزي", "red"] },
  { index: 42, labelAr: "أحمر داكن", hex: "#962F2F", aliases: ["احمر غامق", "احمر داكن"] },
  { index: 43, labelAr: "عنابي / خمري", hex: "#AB1C13", aliases: ["عنابي", "خمري", "نبيتي", "burgundy", "wine"] },
  { index: 10, labelAr: "وردي", hex: "#FFB3CB", aliases: ["وردي", "وردية", "زهري", "بمبي", "pink"] },
  { index: 29, labelAr: "وردي فاتح", hex: "#FFCFE8", aliases: ["وردي فاتح", "باستيل"] },
  { index: 11, labelAr: "وردي غامق", hex: "#FF9CC2", aliases: ["وردي غامق"] },
  { index: 53, labelAr: "فوشيا", hex: "#FF31DE", aliases: ["فوشيا", "وردي نيون", "magenta"] },
  { index: 14, labelAr: "بنفسجي", hex: "#B059D9", aliases: ["بنفسجي", "موف", "purple"] },
  { index: 33, labelAr: "بنفسجي فاتح", hex: "#DCAEF2", aliases: ["بنفسجي فاتح", "لافندر"] },
  { index: 40, labelAr: "أسود", hex: "#050505", aliases: ["اسود", "سوداء", "black"] },
  { index: 21, labelAr: "نود / بيج", hex: "#FFEBEB", aliases: ["نود", "بيج", "لحمي", "فاتح", "nude"] },
  { index: 5, labelAr: "بني", hex: "#DB8470", aliases: ["بني", "بنية", "brown"] },
  { index: 25, labelAr: "كراميل / برونزي", hex: "#D19970", aliases: ["كراميل", "برونزي", "عسلي"] },
  { index: 17, labelAr: "برتقالي", hex: "#FF9F45", aliases: ["برتقالي", "مرجاني", "خوخي", "orange", "coral"] },
  { index: 19, labelAr: "سماوي", hex: "#C9D7FF", aliases: ["سماوي", "ازرق فاتح", "sky"] },
  { index: 50, labelAr: "أزرق", hex: "#4AA4FF", aliases: ["ازرق", "زرقاء", "blue"] },
  { index: 20, labelAr: "كحلي", hex: "#584A99", aliases: ["كحلي", "ازرق غامق", "navy"] },
  { index: 37, labelAr: "أخضر", hex: "#89C483", aliases: ["اخضر", "خضراء", "green"] },
  { index: 49, labelAr: "أخضر زمردي", hex: "#4AD6B2", aliases: ["زمردي", "تركواز", "نعناعي"] },
  { index: 38, labelAr: "أصفر ذهبي", hex: "#FFE68C", aliases: ["اصفر", "صفراء", "ذهبي", "yellow", "gold"] },
  { index: 30, labelAr: "رمادي", hex: "#D1C3C3", aliases: ["رمادي", "فضي", "رصاصي", "gray", "grey"] },
  { index: 52, labelAr: "أبيض", hex: "#FFFFFF", aliases: ["ابيض", "بيضاء", "white"] }
];

export const SKIN_SWATCHES: PaletteSwatch[] = [
  { index: 0, labelAr: "طبيعية (افتراضي)", hex: "#F4D5BF", aliases: ["افتراضي", "طبيعي", "طبيعية", "عادي", "عادية", "default"] },
  { index: 1, labelAr: "بيضاء ناعمة", hex: "#FFE3DB", aliases: ["ابيض", "بيضاء", "فاتح", "فاتحة", "white", "pale", "fair"] },
  { index: 22, labelAr: "بيضاء ثلجية", hex: "#FFFFFF", aliases: ["ابيض ثلجي", "بيضاء ثلجية", "شاحبة", "شاحب", "مصاص دماء"] },
  { index: 4, labelAr: "قمحية / حنطية", hex: "#E1A588", aliases: ["قمحي", "قمحية", "حنطي", "حنطية", "معتدلة", "wheat"] },
  { index: 27, labelAr: "برونزية / تان", hex: "#EAAD87", aliases: ["برونزي", "برونزية", "تان", "tan", "bronze"] },
  { index: 12, labelAr: "سمراء فاتحة", hex: "#B88663", aliases: ["اسمر", "سمراء", "سمرا", "اسمر فاتح", "سمراء فاتحة"] },
  { index: 33, labelAr: "سمراء داكنة / بنية", hex: "#84543D", aliases: ["بني", "بنية", "اسمر غامق", "سمراء غامقة", "brown"] },
  { index: 35, labelAr: "شوكولاتة داكنة", hex: "#4F2B1D", aliases: ["بني غامق", "شوكولاتة", "داكن", "داكنة"] },
  { index: 69, labelAr: "سوداء داكنة", hex: "#563829", aliases: ["اسود", "سوداء", "سودا", "سوداء داكنة", "black", "dark"] },
  { index: 36, labelAr: "فحمية (فانتازيا)", hex: "#515151", aliases: ["فحمي", "فحمية", "رمادي غامق", "اسود فحمي"] },
  { index: 18, labelAr: "رمادية فضية", hex: "#C9D0D4", aliases: ["رمادي", "رمادية", "فضي", "فضية", "gray", "grey"] },
  { index: 40, labelAr: "زرقاء", hex: "#4D7AB5", aliases: ["ازرق", "زرقاء", "blue"] },
  { index: 39, labelAr: "زرقاء ثلجية", hex: "#C4E4FF", aliases: ["سماوي", "سماوية", "ازرق فاتح"] },
  { index: 50, labelAr: "خضراء", hex: "#6AC46E", aliases: ["اخضر", "خضراء", "زومبي", "green"] },
  { index: 43, labelAr: "وردية", hex: "#FF9CC2", aliases: ["وردي", "وردية", "زهري", "زهرية", "pink"] },
  { index: 41, labelAr: "بنفسجية", hex: "#B88CFF", aliases: ["بنفسجي", "بنفسجية", "موف", "purple"] },
  { index: 45, labelAr: "حمراء", hex: "#EB4A4A", aliases: ["احمر", "حمراء", "شيطاني", "red"] },
  { index: 47, labelAr: "برتقالية", hex: "#F68B45", aliases: ["برتقالي", "برتقالية", "orange"] },
  { index: 48, labelAr: "صفراء", hex: "#FCE883", aliases: ["اصفر", "صفراء", "ذهبي", "ذهبية", "yellow"] }
];

export const PART_COLOR_CONFIGS: Record<ColorPartTarget, PartColorConfig> = {
  hair: {
    part: "hair",
    labelAr: "شعر الرأس",
    maxPalette: 86,
    defaultPalette: 0,
    commandExample: "شعر احمر / شعر 12",
    swatches: HAIR_EYEBROW_SWATCHES
  },
  eyebrow: {
    part: "eyebrow",
    labelAr: "الحواجب وشعر الوجه",
    maxPalette: 86,
    defaultPalette: 0,
    commandExample: "حاجب اسود / حاجب 1",
    swatches: HAIR_EYEBROW_SWATCHES
  },
  eye: {
    part: "eye",
    labelAr: "العيون",
    maxPalette: 54,
    defaultPalette: 0,
    commandExample: "عيون احمر / عيون 15",
    swatches: EYE_SWATCHES
  },
  mouth: {
    part: "mouth",
    labelAr: "الفم والشفاه",
    maxPalette: 57,
    defaultPalette: 0,
    commandExample: "فم احمر / فم 18",
    swatches: MOUTH_SWATCHES
  },
  skin: {
    part: "skin",
    labelAr: "لون البشرة",
    maxPalette: 80,
    defaultPalette: 0,
    commandExample: "بشرة سوداء / بشرة 27",
    swatches: SKIN_SWATCHES
  }
};
