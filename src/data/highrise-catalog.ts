export interface CatalogItem {
  id: string;        // معرّف القطعة في Highrise
  name: string;      // اسم عربي أو إنجليزي للعرض
  activePalette?: number; // رقم لوحة الألوان (اختياري)
}

export interface CatalogCategory {
  label: string;   // اسم الفئة بالعربي
  emoji: string;   // إيموجي الفئة
  items: CatalogItem[];
}

export const CATALOG: CatalogCategory[] = [
  {
    label: "الجسم (درجات البشرة)",
    emoji: "👤",
    items: [
      { id: "body-flesh", name: "بشرة - درجة 1 (فاتح جداً)", activePalette: 0 },
      { id: "body-flesh", name: "بشرة - درجة 2", activePalette: 3 },
      { id: "body-flesh", name: "بشرة - درجة 3", activePalette: 6 },
      { id: "body-flesh", name: "بشرة - درجة 4", activePalette: 9 },
      { id: "body-flesh", name: "بشرة - درجة 5", activePalette: 12 },
      { id: "body-flesh", name: "بشرة - درجة 6", activePalette: 15 },
      { id: "body-flesh", name: "بشرة - درجة 7", activePalette: 18 },
      { id: "body-flesh", name: "بشرة - درجة 8", activePalette: 21 },
      { id: "body-flesh", name: "بشرة - درجة 9", activePalette: 24 },
      { id: "body-flesh", name: "بشرة - درجة 10 (بني غامق)", activePalette: 27 },
      { id: "body-flesh", name: "بشرة - درجة 11", activePalette: 30 },
      { id: "body-flesh", name: "بشرة - درجة 12", activePalette: 33 }
    ]
  },
  {
    label: "شعر أمامي (ذكور)",
    emoji: "💇‍♂️",
    items: [
      { id: "hair_front-n-malecropped01", name: "شعر أمامي ذكور قصير 01" },
      { id: "hair_front-n-malecropped02", name: "شعر أمامي ذكور قصير 02" },
      { id: "hair_front-n-malecropped03", name: "شعر أمامي ذكور قصير 03" },
      { id: "hair_front-n-malecropped04", name: "شعر أمامي ذكور قصير 04" },
      { id: "hair_front-n-malecropped05", name: "شعر أمامي ذكور قصير 05" },
      { id: "hair_front-n-malenew01", name: "شعر أمامي ذكور حديث 01" },
      { id: "hair_front-n-malenew02", name: "شعر أمامي ذكور حديث 02" },
      { id: "hair_front-n-malenew03", name: "شعر أمامي ذكور حديث 03" },
      { id: "hair_front-n-malenew04", name: "شعر أمامي ذكور حديث 04" },
      { id: "hair_front-n-malenew05", name: "شعر أمامي ذكور حديث 05" },
      { id: "hair_front-n-malenew06", name: "شعر أمامي ذكور حديث 06" },
      { id: "hair_front-n-malenew07", name: "شعر أمامي ذكور حديث 07" },
      { id: "hair_front-n-malenew08", name: "شعر أمامي ذكور حديث 08" },
      { id: "hair_front-n-malenew09", name: "شعر أمامي ذكور حديث 09" },
      { id: "hair_front-n-malenew10", name: "شعر أمامي ذكور حديث 10" }
    ]
  },
  {
    label: "شعر خلفي (ذكور)",
    emoji: "💇‍♂️",
    items: [
      { id: "hair_back-n-malecropped01", name: "شعر خلفي ذكور قصير 01" },
      { id: "hair_back-n-malenew01", name: "شعر خلفي ذكور حديث 01" }
    ]
  },
  {
    label: "شعر (إناث)",
    emoji: "💇‍♀️",
    items: [
      { id: "hair_front-n-femalelong01", name: "شعر أمامي إناث طويل 01" },
      { id: "hair_front-n-femalelong02", name: "شعر أمامي إناث طويل 02" },
      { id: "hair_front-n-femalelong03", name: "شعر أمامي إناث طويل 03" },
      { id: "hair_front-n-femalelong04", name: "شعر أمامي إناث طويل 04" },
      { id: "hair_front-n-femalelong05", name: "شعر أمامي إناث طويل 05" },
      { id: "hair_front-n-femalenew01", name: "شعر أمامي إناث حديث 01" },
      { id: "hair_front-n-femalenew02", name: "شعر أمامي إناث حديث 02" },
      { id: "hair_front-n-femalenew03", name: "شعر أمامي إناث حديث 03" },
      { id: "hair_front-n-femalenew04", name: "شعر أمامي إناث حديث 04" },
      { id: "hair_front-n-femalenew05", name: "شعر أمامي إناث حديث 05" },
      { id: "hair_back-n-femalelong01", name: "شعر خلفي إناث طويل 01" },
      { id: "hair_back-n-femalenew01", name: "شعر خلفي إناث حديث 01" }
    ]
  },
  {
    label: "العيون",
    emoji: "👁️",
    items: [
      { id: "eye-n_basic2018malecircle", name: "عين دائرية ذكور" },
      { id: "eye-n_basic2018malesquare", name: "عين مربعة ذكور" },
      { id: "eye-n_basic2018malesquaresleepy", name: "عين ناعسة ذكور" },
      { id: "eye-n_basic2018malealmond", name: "عين لوزية ذكور" },
      { id: "eye-n_basic2018femalecircle", name: "عين دائرية إناث" },
      { id: "eye-n_basic2018femalealmond", name: "عين لوزية إناث" },
      { id: "eye-n_basic2018femalecatlike", name: "عين قطة إناث" }
    ]
  },
  {
    label: "الحواجب",
    emoji: "🤨",
    items: Array.from({ length: 10 }, (_, i) => ({
      id: `eyebrow-n_basic2018newbrows${String(i+1).padStart(2,"0")}`,
      name: `حواجب ${String(i+1).padStart(2,"0")}`
    }))
  },
  {
    label: "الأنف",
    emoji: "👃",
    items: Array.from({ length: 10 }, (_, i) => ({
      id: `nose-n_basic2018newnose${String(i+1).padStart(2,"0")}`,
      name: `أنف ${String(i+1).padStart(2,"0")}`
    }))
  },
  {
    label: "الفم والشفاه",
    emoji: "👄",
    items: [
      { id: "mouth-n_basic2018newlips01", name: "شفاه حديثة 01" },
      { id: "mouth-n_basic2018newlips02", name: "شفاه حديثة 02" },
      { id: "mouth-n_basic2018newlips03", name: "شفاه حديثة 03" },
      { id: "mouth-n_basic2018newlips04", name: "شفاه حديثة 04" },
      { id: "mouth-n_basic2018newlips05", name: "شفاه حديثة 05" },
      { id: "mouth-n_basic2018newlips06", name: "شفاه حديثة 06" },
      { id: "mouth-n_basic2018newlips07", name: "شفاه حديثة 07" },
      { id: "mouth-n_basic2018newlips08", name: "شفاه حديثة 08" },
      { id: "mouth-n_basic2018newmouth01", name: "فم حديث 01" },
      { id: "mouth-n_basic2018newmouth02", name: "فم حديث 02" },
      { id: "mouth-n_basic2018newmouth03", name: "فم حديث 03" }
    ]
  },
  {
    label: "القمصان والبلوزات",
    emoji: "👕",
    items: [
      { id: "top-n_basic2018malecrew01", name: "قميص ذكور كرو 01" },
      { id: "top-n_basic2018malecrew02", name: "قميص ذكور كرو 02" },
      { id: "top-n_basic2018malecrew03", name: "قميص ذكور كرو 03" },
      { id: "top-n_basic2018maletank01", name: "قميص ذكور كت" },
      { id: "top-n_basic2018malev01", name: "قميص ذكور رقبة V" },
      { id: "top-n_basic2018femalecrop01", name: "قميص إناث قصير" },
      { id: "top-n_basic2018femaletank01", name: "قميص إناث كت" }
    ]
  },
  {
    label: "البناطيل والتنانير",
    emoji: "👖",
    items: [
      { id: "bottom-n_basic2018malejeans01", name: "جينز ذكور" },
      { id: "bottom-n_basic2018maleshorts01", name: "شورت ذكور" },
      { id: "bottom-n_basic2018femalejeans01", name: "جينز إناث" },
      { id: "bottom-n_basic2018femaleskirt01", name: "تنورة إناث" }
    ]
  },
  {
    label: "الأحذية",
    emoji: "👟",
    items: [
      { id: "shoe-n_basic2018malesneak01", name: "حذاء رياضي ذكور" },
      { id: "shoe-n_basic2018maleboot01", name: "بوت جلدي ذكور" },
      { id: "shoe-n_basic2018femalesneak01", name: "حذاء رياضي إناث" },
      { id: "shoe-n_basic2018femalepump01", name: "حذاء كعب إناث" }
    ]
  },
  {
    label: "الجاكيتات والمعاطف",
    emoji: "🧥",
    items: [
      { id: "jacket-n_basic2018malejacket01", name: "جاكيت كلاسيك ذكور" },
      { id: "jacket-n_basic2018femalejacket01", name: "جاكيت كلاسيك إناث" }
    ]
  }
];
