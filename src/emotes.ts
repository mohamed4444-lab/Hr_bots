export interface Emote {
  number: string;
  id: string;
  nameAr: string;
  nameEn: string;
  duration?: number;
  category: "رقصات تيك توك" | "رقصات كيبوب" | "حركات تعبيرية" | "رقصات كلاسيكية" | "رقصات عصرية" | "وضعيات ووقفات" | "الرقصات النادرة";
}

const fullEmotesList: { name: string; id: string; nameAr: string; nameEn: string; duration?: number }[] = [
  {
    "name": "snake",
    "id": "emote-snake",
    "nameAr": "حركة الأفعى الملتوية الاستعراضية",
    "nameEn": "Snake Dance",
    "duration": 4.7
  },
  {
    "name": "heartshape",
    "id": "emote-heartshape",
    "nameAr": "رسم شكل قلب كبير باليدين",
    "nameEn": "Heart Shape",
    "duration": 6.2
  },
  {
    "name": "heartfingers",
    "id": "emote-heartfingers",
    "nameAr": "إشارة القلب بالأصابع الكورية الكيوت",
    "nameEn": "Heart Fingers",
    "duration": 4
  },
  {
    "name": "hug",
    "id": "emote-hug",
    "nameAr": "حركة العناق الصادق واللطيف للأصدقاء",
    "nameEn": "Warm Hug",
    "duration": 3.5
  },
  {
    "name": "eyeroll",
    "id": "emoji-eyeroll",
    "nameAr": "رقصة Eyeroll",
    "nameEn": "Eyeroll",
    "duration": 3
  },
  {
    "name": "float",
    "id": "emote-float",
    "nameAr": "الطفو والتحليق السحري فوق الأرض",
    "nameEn": "Floating",
    "duration": 8.1
  },
  {
    "name": "embarrassed",
    "id": "emote-embarrassed",
    "nameAr": "حركة الاحمرار والخجل والارتباك الشديد",
    "nameEn": "Embarrassed Face",
    "duration": 7.4
  },
  {
    "name": "telekinesis",
    "id": "emote-telekinesis",
    "nameAr": "حركة تحريك الأشياء بالعقل الخارقة",
    "nameEn": "Telekinesis",
    "duration": 9.6
  },
  {
    "name": "sexydance",
    "id": "dance-sexy",
    "nameAr": "الرقصة الاستعراضية الجريئة والجذابة",
    "nameEn": "Sexy Dance",
    "duration": 12.3
  },
  {
    "name": "fighteridle",
    "id": "idle-fighter",
    "nameAr": "رقصة Fighteridle",
    "nameEn": "Fighteridle",
    "duration": 17.2
  },
  {
    "name": "puppet",
    "id": "emote-puppet",
    "nameAr": "حركة دمية الماريونيت المعلقة بالخيوط",
    "nameEn": "Puppet Doll",
    "duration": 16.3
  },
  {
    "name": "penguindance",
    "id": "dance-pinguin",
    "nameAr": "رقصة Penguindance",
    "nameEn": "Penguindance",
    "duration": 10.8
  },
  {
    "name": "creepypuppet",
    "id": "dance-creepypuppet",
    "nameAr": "رقصة Creepypuppet",
    "nameEn": "Creepypuppet",
    "duration": 5.9
  },
  {
    "name": "maniac",
    "id": "emote-maniac",
    "nameAr": "رقصة Maniac",
    "nameEn": "Maniac",
    "duration": 4.5
  },
  {
    "name": "sleigh",
    "id": "emote-sleigh",
    "nameAr": "وضعية ركوب زلاجة الجليد المرحة",
    "nameEn": "Cozy Sleigh Ride",
    "duration": 11.1
  },
  {
    "name": "energyball",
    "id": "emote-energyball",
    "nameAr": "تكوين وإطلاق كرة الطاقة الخارقة باليدين",
    "nameEn": "Energy Ball",
    "duration": 7.2
  },
  {
    "name": "singing",
    "id": "idle_singing",
    "nameAr": "رقصة Singing",
    "nameEn": "Singing",
    "duration": 9.8
  },
  {
    "name": "cute",
    "id": "emote-cute",
    "nameAr": "الوضعية الكيوت الجذابة باليدين والابتسامة",
    "nameEn": "Cute Pose",
    "duration": 3.3
  },
  {
    "name": "frog",
    "id": "emote-frog",
    "nameAr": "قفزة الضفدع الكوميدية الطريفة",
    "nameEn": "Frog Jump",
    "duration": 14.1
  },
  {
    "name": "tiktokdance9",
    "id": "dance-tiktok9",
    "nameAr": "رقصة تيك توك التريند الحماسية 9",
    "nameEn": "TikTok Dance 9",
    "duration": 11.5
  },
  {
    "name": "weirddance",
    "id": "dance-weird",
    "nameAr": "الرقصة الغريبة الفكاهية المضحكة جداً",
    "nameEn": "Weird Dance",
    "duration": 21.1
  },
  {
    "name": "pose7",
    "id": "emote-pose7",
    "nameAr": "وضعية استعراض المودل الجذابة 7",
    "nameEn": "Pose 7",
    "duration": 4
  },
  {
    "name": "tiktokdance10",
    "id": "dance-tiktok10",
    "nameAr": "رقصة تيك توك التريند الحماسية 10",
    "nameEn": "TikTok 10 Dance",
    "duration": 7.5
  },
  {
    "name": "pose8",
    "id": "emote-pose8",
    "nameAr": "وضعية استعراض المودل الجذابة 8",
    "nameEn": "Pose 8",
    "duration": 4.8
  },
  {
    "name": "casualdance",
    "id": "idle-dance-casual",
    "nameAr": "رقصة Casualdance",
    "nameEn": "Casualdance",
    "duration": 8.8
  },
  {
    "name": "pose3",
    "id": "emote-pose3",
    "nameAr": "وضعية استعراض المودل الأنيق 3",
    "nameEn": "Pose 3",
    "duration": 4.5
  },
  {
    "name": "pose1",
    "id": "emote-pose1",
    "nameAr": "وضعية استعراض المودل الأنيق 1",
    "nameEn": "Pose 1",
    "duration": 2.3
  },
  {
    "name": "pose5",
    "id": "emote-pose5",
    "nameAr": "وضعية استعراض المودل الأنيق 5",
    "nameEn": "Pose 5",
    "duration": 4.2
  },
  {
    "name": "cutey",
    "id": "emote-cutey",
    "nameAr": "حركة الجاذبية واللطافة الاستعراضية",
    "nameEn": "Cutey Pose",
    "duration": 2.7
  },
  {
    "name": "zombierun",
    "id": "emote-zombierun",
    "nameAr": "حركة الجري المرعب كوحوش الزومبي",
    "nameEn": "Zombie Run",
    "duration": 8.7
  },
  {
    "name": "punkguitar",
    "id": "emote-punkguitar",
    "nameAr": "رقصة Punkguitar",
    "nameEn": "Punkguitar",
    "duration": 8.7
  },
  {
    "name": "fashionista",
    "id": "emote-fashionista",
    "nameAr": "حركة الفاشونيستا وعرض الأزياء الأنيق",
    "nameEn": "Fashionista Pose",
    "duration": 5.1
  },
  {
    "name": "gravity",
    "id": "emote-gravity",
    "nameAr": "التحليق والتغلب المؤقت على الجاذبية",
    "nameEn": "Anti Gravity",
    "duration": 8.5
  },
  {
    "name": "wrongdance",
    "id": "dance-wrong",
    "nameAr": "رقصة الحركات الخاطئة المضحكة الكوميدية",
    "nameEn": "Wrong Dance",
    "duration": 11.9
  },
  {
    "name": "icecreamdance",
    "id": "dance-icecream",
    "nameAr": "رقصة الآيس كريم اللذيذة والمرحة",
    "nameEn": "Ice Cream Dance",
    "duration": 6.3
  },
  {
    "name": "uwu",
    "id": "idle-uwu",
    "nameAr": "رقصة Uwu",
    "nameEn": "Uwu",
    "duration": 24.8
  },
  {
    "name": "tiktokdance4",
    "id": "idle-dance-tiktok4",
    "nameAr": "رقصة Tiktokdance4",
    "nameEn": "Tiktokdance4",
    "duration": 15.1
  },
  {
    "name": "anime_dance",
    "id": "dance-anime",
    "nameAr": "رقصة الأنمي اليابانية الاستعراضية",
    "nameEn": "Anime Dance JPop",
    "duration": 7.8
  },
  {
    "name": "advancedshy",
    "id": "emote-shy2",
    "nameAr": "رقصة Advancedshy",
    "nameEn": "Advancedshy",
    "duration": 4.8
  },
  {
    "name": "kawaii",
    "id": "dance-kawai",
    "nameAr": "رقصة Kawaii",
    "nameEn": "Kawaii",
    "duration": 9.7
  },
  {
    "name": "scritchy",
    "id": "idle-wild",
    "nameAr": "رقصة Scritchy",
    "nameEn": "Scritchy",
    "duration": 26.6
  },
  {
    "name": "surprisebig",
    "id": "emote-pose6",
    "nameAr": "رقصة Surprisebig",
    "nameEn": "Surprisebig",
    "duration": 5
  },
  {
    "name": "iceskating",
    "id": "emote-iceskating",
    "nameAr": "التزلج على الجليد ببراعة وبخطوات رشيقة",
    "nameEn": "Ice Skating Spin",
    "duration": 7
  },
  {
    "name": "celebrationstep",
    "id": "emote-celebrationstep",
    "nameAr": "رقصة Celebrationstep",
    "nameEn": "Celebrationstep",
    "duration": 3
  },
  {
    "name": "creepycute",
    "id": "emote-creepycute",
    "nameAr": "حركة اللطف الغامض والمخيف الكيوت",
    "nameEn": "Creepy Cute",
    "duration": 7.3
  },
  {
    "name": "pose10",
    "id": "emote-pose10",
    "nameAr": "وضعية استعراض المودل الأنيق 10",
    "nameEn": "Pose 10",
    "duration": 3.5
  },
  {
    "name": "frustrated",
    "id": "emote-frustrated",
    "nameAr": "حركة الإحباط والضيق وتنهيدة اليأس",
    "nameEn": "Frustrated Sigh",
    "duration": 5.6
  },
  {
    "name": "sitrelaxed",
    "id": "sit-relaxed",
    "nameAr": "رقصة Sitrelaxed",
    "nameEn": "Sitrelaxed",
    "duration": 29.6
  },
  {
    "name": "laidback",
    "id": "sit-open",
    "nameAr": "رقصة Laidback",
    "nameEn": "Laidback",
    "duration": 26
  },
  {
    "name": "slap",
    "id": "emote-slap",
    "nameAr": "حركة صفعة الوجه الكوميدية باليد",
    "nameEn": "Slap Face",
    "duration": 2.7
  },
  {
    "name": "stargaze",
    "id": "emote-stargaze",
    "nameAr": "حركة تأمل ومراقبة النجوم في السماء",
    "nameEn": "Stargaze Sky",
    "duration": 1.1
  },
  {
    "name": "boxer",
    "id": "emote-boxer",
    "nameAr": "وضعية الملاكم المستعد للكمة القاضية",
    "nameEn": "Boxer Fight",
    "duration": 6.6
  },
  {
    "name": "headblowup",
    "id": "emote-headblowup",
    "nameAr": "حركة انفجار الرأس من شدة التفكير المضحكة",
    "nameEn": "Head Blow Up",
    "duration": 11.3
  },
  {
    "name": "shrink",
    "id": "emote-shrink",
    "nameAr": "حركة التقلص والاتضاع الكوميدية الكيوت",
    "nameEn": "Shrink Size",
    "duration": 8.7
  },
  {
    "name": "tiktok7",
    "id": "idle-dance-tiktok7",
    "nameAr": "رقصة Tiktok7",
    "nameEn": "Tiktok7",
    "duration": 13
  },
  {
    "name": "ditzypose",
    "id": "emote-pose9",
    "nameAr": "رقصة Ditzypose",
    "nameEn": "Ditzypose",
    "duration": 4
  },
  {
    "name": "teleporting",
    "id": "emote-teleporting",
    "nameAr": "حركة الانتقال الآني السريع والساحر",
    "nameEn": "Teleporting",
    "duration": 11.5
  },
  {
    "name": "airguitar",
    "id": "idle-guitar",
    "nameAr": "رقصة Airguitar",
    "nameEn": "Airguitar",
    "duration": 13.5
  },
  {
    "name": "touch",
    "id": "dance-touch",
    "nameAr": "رقصة Touch",
    "nameEn": "Touch",
    "duration": 11.3
  },
  {
    "name": "thisisforyou",
    "id": "emote-gift",
    "nameAr": "رقصة Thisisforyou",
    "nameEn": "Thisisforyou",
    "duration": 4.5
  },
  {
    "name": "pushit",
    "id": "dance-employee",
    "nameAr": "رقصة Pushit",
    "nameEn": "Pushit",
    "duration": 6.5
  },
  {
    "name": "tiktok11",
    "id": "dance-tiktok11",
    "nameAr": "رقصة تيك توك الشهيرة والحديثة 11",
    "nameEn": "TikTok Dance 11",
    "duration": 9.2
  },
  {
    "name": "sweetsmooch",
    "id": "emote-kissing",
    "nameAr": "رقصة Sweetsmooch",
    "nameEn": "Sweetsmooch",
    "duration": 5
  },
  {
    "name": "cutesalute",
    "id": "emote-cutesalute",
    "nameAr": "التحية العسكرية اللطيفة جداً والكيوت",
    "nameEn": "Cute Salute",
    "duration": 2.4
  },
  {
    "name": "salut",
    "id": "emote-salute",
    "nameAr": "رقصة Salut",
    "nameEn": "Salut",
    "duration": 3
  },
  {
    "name": "fail3",
    "id": "emote-fail3",
    "nameAr": "حركة الفشل الدرامي الكوميدي الساخر",
    "nameEn": "Fail Level 3",
    "duration": 6.7
  },
  {
    "name": "tough",
    "id": "idle_tough",
    "nameAr": "رقصة Tough",
    "nameEn": "Tough",
    "duration": 26.7
  },
  {
    "name": "theatricaltest",
    "id": "emote-theatrical-test",
    "nameAr": "رقصة Theatricaltest",
    "nameEn": "Theatricaltest",
    "duration": 10.855672
  },
  {
    "name": "runvertical",
    "id": "run-vertical",
    "nameAr": "رقصة Runvertical",
    "nameEn": "Runvertical",
    "duration": 1
  },
  {
    "name": "walkvertical",
    "id": "walk-vertical",
    "nameAr": "رقصة Walkvertical",
    "nameEn": "Walkvertical",
    "duration": 1
  },
  {
    "name": "disappointed",
    "id": "emote-receive-disappointed",
    "nameAr": "رقصة Disappointed",
    "nameEn": "Disappointed",
    "duration": 5.3
  },
  {
    "name": "confused2",
    "id": "emote-confused2",
    "nameAr": "حركة الحيرة والتشوش الذهني المضحكة 2",
    "nameEn": "Confused 2",
    "duration": 7.1
  },
  {
    "name": "mine",
    "id": "mining-mine",
    "nameAr": "رقصة Mine",
    "nameEn": "Mine",
    "duration": 3
  },
  {
    "name": "miningfail",
    "id": "mining-fail",
    "nameAr": "رقصة Miningfail",
    "nameEn": "Miningfail",
    "duration": 2.8
  },
  {
    "name": "miningsuccess",
    "id": "mining-success",
    "nameAr": "رقصة Miningsuccess",
    "nameEn": "Miningsuccess",
    "duration": 2.5
  },
  {
    "name": "fishingpull",
    "id": "fishing-pull",
    "nameAr": "رقصة Fishingpull",
    "nameEn": "Fishingpull",
    "duration": 1
  },
  {
    "name": "fishing",
    "id": "fishing-idle",
    "nameAr": "رقصة Fishing",
    "nameEn": "Fishing",
    "duration": 16
  },
  {
    "name": "catch",
    "id": "fishing-pull-small",
    "nameAr": "رقصة Catch",
    "nameEn": "Catch",
    "duration": 1
  },
  {
    "name": "fishingcast",
    "id": "fishing-cast",
    "nameAr": "رقصة Fishingcast",
    "nameEn": "Fishingcast",
    "duration": 1.5
  },
  {
    "name": "hipshake",
    "id": "dance-hipshake",
    "nameAr": "رقصة هز الورك الاستعراضية اللطيفة",
    "nameEn": "Hip Shake Dance",
    "duration": 12
  },
  {
    "name": "fruity",
    "id": "dance-fruity",
    "nameAr": "رقصة الفواكه الاستعراضية المرحة",
    "nameEn": "Fruity Dance",
    "duration": 17.6
  },
  {
    "name": "magnetic",
    "id": "dance-tiktok14",
    "nameAr": "رقصة Magnetic",
    "nameEn": "Magnetic",
    "duration": 10.5
  },
  {
    "name": "cheer",
    "id": "dance-cheerleader",
    "nameAr": "رقصة Cheer",
    "nameEn": "Cheer",
    "duration": 11.5
  },
  {
    "name": "fairytwirl",
    "id": "emote-looping",
    "nameAr": "رقصة Fairytwirl",
    "nameEn": "Fairytwirl",
    "duration": 8.6
  },
  {
    "name": "fairyfloat",
    "id": "idle-floating",
    "nameAr": "رقصة Fairyfloat",
    "nameEn": "Fairyfloat",
    "duration": 26.1
  },
  {
    "name": "moonlithowl",
    "id": "emote-howl",
    "nameAr": "حركة العواء البري الحماسية",
    "nameEn": "Howl",
    "duration": 10
  },
  {
    "name": "karma",
    "id": "dance-wild",
    "nameAr": "رقصة Karma",
    "nameEn": "Karma",
    "duration": 20
  },
  {
    "name": "howl",
    "id": "idle-howl",
    "nameAr": "رقصة Howl",
    "nameEn": "Howl",
    "duration": 10
  },
  {
    "name": "trampoline",
    "id": "emote-trampoline",
    "nameAr": "حركة القفز على الترامبولين المرحة",
    "nameEn": "Trampoline Jump",
    "duration": 15
  },
  {
    "name": "stargazing",
    "id": "emote-stargazer",
    "nameAr": "رقصة Stargazing",
    "nameEn": "Stargazing",
    "duration": 6.5
  },
  {
    "name": "launch",
    "id": "emote-launch",
    "nameAr": "حركة الإطلاق والصعود الفضائي",
    "nameEn": "Space Launch",
    "duration": 8.4
  },
  {
    "name": "hotcocoa",
    "id": "emote-holding-hot-cocoa",
    "nameAr": "رقصة Hotcocoa",
    "nameEn": "Hotcocoa",
    "duration": 3.87
  },
  {
    "name": "mittens",
    "id": "emote-mittens",
    "nameAr": "حركة ارتداء القفازات الشتوية الدافئة",
    "nameEn": "Mittens Cozy",
    "duration": 3.17
  },
  {
    "name": "coolstand",
    "id": "emote-pose-stand1",
    "nameAr": "رقصة Coolstand",
    "nameEn": "Coolstand",
    "duration": 4
  },
  {
    "name": "groundsit",
    "id": "emote-pose-sit",
    "nameAr": "رقصة Groundsit",
    "nameEn": "Groundsit",
    "duration": 6
  },
  {
    "name": "gothpose1",
    "id": "emote-pose-goth1",
    "nameAr": "رقصة Gothpose1",
    "nameEn": "Gothpose1",
    "duration": 10
  },
  {
    "name": "gothpose2",
    "id": "emote-pose-goth2",
    "nameAr": "رقصة Gothpose2",
    "nameEn": "Gothpose2",
    "duration": 10
  },
  {
    "name": "bloompose1",
    "id": "emote-bloomify-pose1",
    "nameAr": "رقصة Bloompose1",
    "nameEn": "Bloompose1",
    "duration": 6.5
  },
  {
    "name": "gothpose3",
    "id": "emote-pose-goth3",
    "nameAr": "رقصة Gothpose3",
    "nameEn": "Gothpose3",
    "duration": 10
  },
  {
    "name": "bloompose2",
    "id": "emote-bloomify-pose2",
    "nameAr": "رقصة Bloompose2",
    "nameEn": "Bloompose2",
    "duration": 7.5
  },
  {
    "name": "bloompose3",
    "id": "emote-bloomify-pose3",
    "nameAr": "رقصة Bloompose3",
    "nameEn": "Bloompose3",
    "duration": 4
  },
  {
    "name": "sugarpose2",
    "id": "emote-sugarbite-pose2",
    "nameAr": "رقصة Sugarpose2",
    "nameEn": "Sugarpose2",
    "duration": 10.6
  },
  {
    "name": "sugarpose1",
    "id": "emote-sugarbite-pose1",
    "nameAr": "رقصة Sugarpose1",
    "nameEn": "Sugarpose1",
    "duration": 10.5
  },
  {
    "name": "sugarpose3",
    "id": "emote-sugarbite-pose3",
    "nameAr": "رقصة Sugarpose3",
    "nameEn": "Sugarpose3",
    "duration": 10.5
  },
  {
    "name": "punkpose1",
    "id": "emote-punkandlaces-pose1",
    "nameAr": "رقصة Punkpose1",
    "nameEn": "Punkpose1",
    "duration": 3.5
  },
  {
    "name": "punkpose3",
    "id": "emote-punkandlaces-pose3",
    "nameAr": "رقصة Punkpose3",
    "nameEn": "Punkpose3",
    "duration": 3.5
  },
  {
    "name": "punkpose2",
    "id": "emote-punkandlaces-pose2",
    "nameAr": "رقصة Punkpose2",
    "nameEn": "Punkpose2",
    "duration": 3.5
  },
  {
    "name": "back off",
    "id": "emote-offdutyangels-backoff",
    "nameAr": "رقصة Back Off",
    "nameEn": "Back Off",
    "duration": 5.8
  },
  {
    "name": "come here",
    "id": "emote-offdutyangels-comehere",
    "nameAr": "رقصة Come Here",
    "nameEn": "Come Here",
    "duration": 5.8
  },
  {
    "name": "celebrateright",
    "id": "emote-collab-celebrate-right",
    "nameAr": "رقصة Celebrateright",
    "nameEn": "Celebrateright",
    "duration": 15
  },
  {
    "name": "kawaiipose",
    "id": "emote-kawaiipose",
    "nameAr": "رقصة Kawaiipose",
    "nameEn": "Kawaiipose",
    "duration": 7
  },
  {
    "name": "shy",
    "id": "emote-shy",
    "nameAr": "ضم الركبتين والخجل اللطيف",
    "nameEn": "Shy",
    "duration": 4.5
  },
  {
    "name": "tired",
    "id": "emote-tired",
    "nameAr": "حركة التعب والإجهاد العميق",
    "nameEn": "Tired Body",
    "duration": 4.4
  },
  {
    "name": "party",
    "id": "emote-celebrate",
    "nameAr": "الاحتفال والقفز الحماسي السعيد",
    "nameEn": "Celebrate",
    "duration": 3.9
  },
  {
    "name": "smooch",
    "id": "emote-kissing-bound",
    "nameAr": "رقصة Smooch",
    "nameEn": "Smooch",
    "duration": 5.8
  },
  {
    "name": "coolguy",
    "id": "emote-coolguy",
    "nameAr": "وضعية الشاب الرائع الواثق",
    "nameEn": "Cool Guy",
    "duration": 4
  },
  {
    "name": "riflethrow",
    "id": "emote-rifle-throw",
    "nameAr": "رقصة Riflethrow",
    "nameEn": "Riflethrow",
    "duration": 6.6
  },
  {
    "name": "swingnet3",
    "id": "emote-swing-net-3",
    "nameAr": "رقصة Swingnet3",
    "nameEn": "Swingnet3",
    "duration": 2
  },
  {
    "name": "swingsneakidle",
    "id": "emote-swing-sneak-Idle",
    "nameAr": "رقصة Swingsneakidle",
    "nameEn": "Swingsneakidle",
    "duration": 2.5
  },
  {
    "name": "swingcelebrate",
    "id": "emote-swing-celebrate",
    "nameAr": "رقصة Swingcelebrate",
    "nameEn": "Swingcelebrate",
    "duration": 1.6
  },
  {
    "name": "swingnet2",
    "id": "emote-swing-net-2",
    "nameAr": "رقصة Swingnet2",
    "nameEn": "Swingnet2",
    "duration": 2.5
  },
  {
    "name": "idlesleep",
    "id": "sit-idle-sleep",
    "nameAr": "رقصة Idlesleep",
    "nameEn": "Idlesleep",
    "duration": 17.3
  },
  {
    "name": "swingnet",
    "id": "emote-swing-net",
    "nameAr": "رقصة Swingnet",
    "nameEn": "Swingnet",
    "duration": 2.6
  },
  {
    "name": "yoga",
    "id": "emote-yoga-treePose",
    "nameAr": "رقصة Yoga",
    "nameEn": "Yoga",
    "duration": 5
  },
  {
    "name": "yogawarrior",
    "id": "emote-yoga-warrior2",
    "nameAr": "رقصة Yogawarrior",
    "nameEn": "Yogawarrior",
    "duration": 5
  },
  {
    "name": "stand2",
    "id": "emote-pose-stand2",
    "nameAr": "رقصة Stand2",
    "nameEn": "Stand2",
    "duration": 5
  },
  {
    "name": "yogawarrior3",
    "id": "emote-yoga-warrior3",
    "nameAr": "رقصة Yogawarrior3",
    "nameEn": "Yogawarrior3",
    "duration": 5.5
  },
  {
    "name": "stormmood",
    "id": "emote-rainstruck-fail",
    "nameAr": "رقصة Stormmood",
    "nameEn": "Stormmood",
    "duration": 6.5
  },
  {
    "name": "stormgroove",
    "id": "emote-rainstruck-success",
    "nameAr": "رقصة Stormgroove",
    "nameEn": "Stormgroove",
    "duration": 5.5
  },
  {
    "name": "sixseven",
    "id": "emote-sixseven",
    "nameAr": "رقصة Sixseven",
    "nameEn": "Sixseven",
    "duration": 4.7
  },
  {
    "name": "zen",
    "id": "emote-meditate-idle",
    "nameAr": "رقصة Zen",
    "nameEn": "Zen",
    "duration": 15
  },
  {
    "name": "scubadance",
    "id": "emote-scuba-dance",
    "nameAr": "رقصة Scubadance",
    "nameEn": "Scubadance",
    "duration": 8.5
  },
  {
    "name": "emote-wink-star",
    "id": "emote-wink-star",
    "nameAr": "رقصة Emote Wink Star",
    "nameEn": "Emote Wink Star",
    "duration": 7
  },
  {
    "name": "pumpkindance",
    "id": "emote-solo-pumpkindance-left",
    "nameAr": "رقصة سولو (Pumpkindance Left)",
    "nameEn": "Solo Pumpkindance Left",
    "duration": 8
  },
  {
    "name": "head in clouds",
    "id": "emote-cloud-idle",
    "nameAr": "رقصة Head In Clouds",
    "nameEn": "Head In Clouds",
    "duration": 15
  },
  {
    "name": "pumpkindancetogether",
    "id": "emote-collab-pumpkindance-left",
    "nameAr": "رقصة Pumpkindancetogether",
    "nameEn": "Pumpkindancetogether",
    "duration": 8
  },
  {
    "name": "scaredtodeath",
    "id": "emote-jumpscared1",
    "nameAr": "رقصة Scaredtodeath",
    "nameEn": "Scaredtodeath",
    "duration": 8
  },
  {
    "name": "theexorcism",
    "id": "emote-jumpscared3",
    "nameAr": "رقصة Theexorcism",
    "nameEn": "Theexorcism",
    "duration": 3
  },
  {
    "name": "boogotyou",
    "id": "emote-jumpscared2",
    "nameAr": "رقصة Boogotyou",
    "nameEn": "Boogotyou",
    "duration": 7
  },
  {
    "name": "summoning",
    "id": "emote-summoning",
    "nameAr": "رقصة Summoning",
    "nameEn": "Summoning",
    "duration": 7
  },
  {
    "name": "zombie",
    "id": "idle_zombie",
    "nameAr": "رقصة Zombie",
    "nameEn": "Zombie",
    "duration": 28.8
  },
  {
    "name": "attentive",
    "id": "idle_layingdown",
    "nameAr": "رقصة Attentive",
    "nameEn": "Attentive",
    "duration": 24.6
  },
  {
    "name": "relaxed",
    "id": "idle_layingdown2",
    "nameAr": "رقصة Relaxed",
    "nameEn": "Relaxed",
    "duration": 21.5
  },
  {
    "name": "sleepy",
    "id": "idle-sleep",
    "nameAr": "رقصة Sleepy",
    "nameEn": "Sleepy",
    "duration": 22.6
  },
  {
    "name": "poutyface",
    "id": "idle-sad",
    "nameAr": "رقصة Poutyface",
    "nameEn": "Poutyface",
    "duration": 24.4
  },
  {
    "name": "tiredloop",
    "id": "idle-loop-tired",
    "nameAr": "رقصة Tiredloop",
    "nameEn": "Tiredloop",
    "duration": 22
  },
  {
    "name": "posh",
    "id": "idle-posh",
    "nameAr": "رقصة Posh",
    "nameEn": "Posh",
    "duration": 21.9
  },
  {
    "name": "taploop",
    "id": "idle-loop-tapdance",
    "nameAr": "رقصة Taploop",
    "nameEn": "Taploop",
    "duration": 6.3
  },
  {
    "name": "sit",
    "id": "idle-loop-sitfloor",
    "nameAr": "رقصة Sit",
    "nameEn": "Sit",
    "duration": 21.7
  },
  {
    "name": "bummed",
    "id": "idle-loop-sad",
    "nameAr": "رقصة Bummed",
    "nameEn": "Bummed",
    "duration": 6.1
  },
  {
    "name": "shyloop",
    "id": "idle-loop-shy",
    "nameAr": "رقصة Shyloop",
    "nameEn": "Shyloop",
    "duration": 16.5
  },
  {
    "name": "chillin",
    "id": "idle-loop-happy",
    "nameAr": "رقصة Chillin",
    "nameEn": "Chillin",
    "duration": 18.8
  },
  {
    "name": "annoyed",
    "id": "idle-loop-annoyed",
    "nameAr": "رقصة Annoyed",
    "nameEn": "Annoyed",
    "duration": 17.1
  },
  {
    "name": "ponder",
    "id": "idle-lookup",
    "nameAr": "رقصة Ponder",
    "nameEn": "Ponder",
    "duration": 22.3
  },
  {
    "name": "aerobics",
    "id": "idle-loop-aerobics",
    "nameAr": "رقصة Aerobics",
    "nameEn": "Aerobics",
    "duration": 8.5
  },
  {
    "name": "heropose",
    "id": "idle-hero",
    "nameAr": "رقصة Heropose",
    "nameEn": "Heropose",
    "duration": 21.9
  },
  {
    "name": "relaxing",
    "id": "idle-floorsleeping2",
    "nameAr": "رقصة Relaxing",
    "nameEn": "Relaxing",
    "duration": 17.3
  },
  {
    "name": "feelthebeat",
    "id": "idle-dance-headbobbing",
    "nameAr": "رقصة Feelthebeat",
    "nameEn": "Feelthebeat",
    "duration": 25.4
  },
  {
    "name": "cozynap",
    "id": "idle-floorsleeping",
    "nameAr": "رقصة Cozynap",
    "nameEn": "Cozynap",
    "duration": 13.9
  },
  {
    "name": "irritated",
    "id": "idle-angry",
    "nameAr": "رقصة Irritated",
    "nameEn": "Irritated",
    "duration": 25.4
  },
  {
    "name": "afk",
    "id": "emote-afk-idle",
    "nameAr": "رقصة Afk",
    "nameEn": "Afk",
    "duration": 10
  },
  {
    "name": "slowsing",
    "id": "emote-sicklycute-sing-slow",
    "nameAr": "رقصة Slowsing",
    "nameEn": "Slowsing",
    "duration": 10
  },
  {
    "name": "fastsing",
    "id": "emote-sicklycute-sing-fast",
    "nameAr": "رقصة Fastsing",
    "nameEn": "Fastsing",
    "duration": 11
  },
  {
    "name": "yesemote",
    "id": "emote-yes",
    "nameAr": "إيماءة الموافقة (نعم)",
    "nameEn": "Yes Nod",
    "duration": 1.9
  },
  {
    "name": "ibelieveicanfly",
    "id": "emote-wings",
    "nameAr": "رقصة Ibelieveicanfly",
    "nameEn": "Ibelieveicanfly",
    "duration": 13.1
  },
  {
    "name": "think",
    "id": "emote-think",
    "nameAr": "وضعية وضع اليد على الذقن والتفكير الذكي",
    "nameEn": "Deep Thinking",
    "duration": 3.7
  },
  {
    "name": "thewave",
    "id": "emote-wave",
    "nameAr": "حركة التلويح باليد والترحيب",
    "nameEn": "Wave Greeting",
    "duration": 2.5
  },
  {
    "name": "theatrical",
    "id": "emote-theatrical",
    "nameAr": "الانحناءة المسرحية الكلاسيكية العميقة الفاخرة",
    "nameEn": "Grand Theatrical Bow",
    "duration": 8.6
  },
  {
    "name": "tapdance",
    "id": "emote-tapdance",
    "nameAr": "رقصة Tapdance",
    "nameEn": "Tapdance",
    "duration": 11.1
  },
  {
    "name": "superpunch",
    "id": "emote-superpunch",
    "nameAr": "حركة لكمة القوة المزدوجة المتفجرة بالهواء",
    "nameEn": "Megaton Super Punch",
    "duration": 3.8
  },
  {
    "name": "superrun",
    "id": "emote-superrun",
    "nameAr": "مشهد الجري الخارق السريع كأبطال القصص",
    "nameEn": "Superhero Run",
    "duration": 6.3
  },
  {
    "name": "sumofight",
    "id": "emote-sumo",
    "nameAr": "رقصة Sumofight",
    "nameEn": "Sumofight",
    "duration": 10.9
  },
  {
    "name": "thumbsuck",
    "id": "emote-suckthumb",
    "nameAr": "رقصة Thumbsuck",
    "nameEn": "Thumbsuck",
    "duration": 4.2
  },
  {
    "name": "snowballfight",
    "id": "emote-snowball",
    "nameAr": "حركة استهداف ورمي كرات الثلج المستمرة",
    "nameEn": "Snowball Throw Fight",
    "duration": 4.6
  },
  {
    "name": "splitsdrop",
    "id": "emote-splitsdrop",
    "nameAr": "رقصة Splitsdrop",
    "nameEn": "Splitsdrop",
    "duration": 4.5
  },
  {
    "name": "snowangel",
    "id": "emote-snowangel",
    "nameAr": "رسم ملاك جليدي ناعم بالاستلقاء والتحريك",
    "nameEn": "Snow Angel Move",
    "duration": 5.5
  },
  {
    "name": "handshake",
    "id": "emote-secrethandshake",
    "nameAr": "رقصة Handshake",
    "nameEn": "Handshake",
    "duration": 3.9
  },
  {
    "name": "pull",
    "id": "emote-ropepull",
    "nameAr": "رقصة Pull",
    "nameEn": "Pull",
    "duration": 8.8
  },
  {
    "name": "sad",
    "id": "emote-sad",
    "nameAr": "حركة الحزن والبكاء الهادئ",
    "nameEn": "Sad Cry",
    "duration": 5.4
  },
  {
    "name": "roll",
    "id": "emote-roll",
    "nameAr": "الدحرجة والتدحرج المرح المضحك على الأرض",
    "nameEn": "Rolling Around",
    "duration": 3.6
  },
  {
    "name": "rofl",
    "id": "emote-rofl",
    "nameAr": "الاستلقاء والتدحرج من شدة الضحك والمرح",
    "nameEn": "Rolling on Floor Laughing",
    "duration": 6.3
  },
  {
    "name": "rainbow",
    "id": "emote-rainbow",
    "nameAr": "رقصة Rainbow",
    "nameEn": "Rainbow",
    "duration": 2.8
  },
  {
    "name": "robot",
    "id": "emote-robot",
    "nameAr": "رقصة Robot",
    "nameEn": "Robot",
    "duration": 7.6
  },
  {
    "name": "proposing",
    "id": "emote-proposing",
    "nameAr": "حركة الركوع وتقديم عرض الزواج الأسطوري",
    "nameEn": "Will You Marry Me",
    "duration": 4.3
  },
  {
    "name": "peekaboo",
    "id": "emote-peekaboo",
    "nameAr": "حركة الغميضة الكوميدية والمضحكة للعب",
    "nameEn": "Peek-a-boo Game",
    "duration": 3.6
  },
  {
    "name": "panic",
    "id": "emote-panic",
    "nameAr": "حركة الهلع والجري من الفزع الشديد",
    "nameEn": "Panic Run",
    "duration": 2.9
  },
  {
    "name": "peace",
    "id": "emote-peace",
    "nameAr": "إشارة السلام والنصر بالأصابع",
    "nameEn": "Peace Sign",
    "duration": 5.8
  },
  {
    "name": "no",
    "id": "emote-no",
    "nameAr": "حركة الرفض التام (لا)",
    "nameEn": "No Shake",
    "duration": 2.3
  },
  {
    "name": "ninjarun",
    "id": "emote-ninjarun",
    "nameAr": "رقصة Ninjarun",
    "nameEn": "Ninjarun",
    "duration": 4.8
  },
  {
    "name": "monsterfail",
    "id": "emote-monster_fail",
    "nameAr": "رقصة Monsterfail",
    "nameEn": "Monsterfail",
    "duration": 4.6
  },
  {
    "name": "nightfever",
    "id": "emote-nightfever",
    "nameAr": "رقصة Nightfever",
    "nameEn": "Nightfever",
    "duration": 5.5
  },
  {
    "name": "model",
    "id": "emote-model",
    "nameAr": "وقفة عارضي الأزياء الأنيقة",
    "nameEn": "Catwalk Model",
    "duration": 5.9
  },
  {
    "name": "model strut",
    "id": "emote-modelwalk",
    "nameAr": "رقصة Model Strut",
    "nameEn": "Model Strut",
    "duration": 10
  },
  {
    "name": "amused",
    "id": "emote-laughing2",
    "nameAr": "رقصة Amused",
    "nameEn": "Amused",
    "duration": 5.1
  },
  {
    "name": "levelup",
    "id": "emote-levelup",
    "nameAr": "حركة الاحتفال السعيد بترقية وزيادة المستوى",
    "nameEn": "Level Up Congratz",
    "duration": 6.1
  },
  {
    "name": "laugh",
    "id": "emote-laughing",
    "nameAr": "الضحك الهيستيري الصاخب والممتع",
    "nameEn": "Laughing Out Loud",
    "duration": 2.5
  },
  {
    "name": "kiss",
    "id": "emote-kiss",
    "nameAr": "إرسال قبلة طائرة مبهجة ورومانسية",
    "nameEn": "Blow Kiss",
    "duration": 2.4
  },
  {
    "name": "jump",
    "id": "emote-jumpb",
    "nameAr": "رقصة Jump",
    "nameEn": "Jump",
    "duration": 3.6
  },
  {
    "name": "superkick",
    "id": "emote-kicking",
    "nameAr": "رقصة Superkick",
    "nameEn": "Superkick",
    "duration": 4.9
  },
  {
    "name": "judochop",
    "id": "emote-judochop",
    "nameAr": "ضربة الجودو القاطعة السريعة الاستعراضية",
    "nameEn": "Judo Karate Chop",
    "duration": 2.4
  },
  {
    "name": "jetpack",
    "id": "emote-jetpack",
    "nameAr": "حركة التحليق بالسترة النفاثة الخيالية الرائعة",
    "nameEn": "SciFi Jetpack Fly",
    "duration": 16.8
  },
  {
    "name": "sweating",
    "id": "emote-hot",
    "nameAr": "مسح الجبين والشكوى من شدة الحرارة",
    "nameEn": "Hot Shiver",
    "duration": 4.4
  },
  {
    "name": "hugyourself",
    "id": "emote-hugyourself",
    "nameAr": "حركة احتضان النفس والتقدير والرضا الذاتي",
    "nameEn": "Self Hug Warmth",
    "duration": 5
  },
  {
    "name": "hello",
    "id": "emote-hello",
    "nameAr": "حركة الترحيب الودية العامة",
    "nameEn": "Hello",
    "duration": 2.5
  },
  {
    "name": "harlemshake",
    "id": "emote-harlemshake",
    "nameAr": "رقصة Harlemshake",
    "nameEn": "Harlemshake",
    "duration": 13.6
  },
  {
    "name": "handstand",
    "id": "emote-handstand",
    "nameAr": "حركة الوقوف الصعبة والمتوازنة على اليدين",
    "nameEn": "Acrobatic Handstand",
    "duration": 4
  },
  {
    "name": "happy",
    "id": "emote-happy",
    "nameAr": "التصفيق والقفز الخفيف بفرح وسعادة مفرطة",
    "nameEn": "Happy Clapping Day",
    "duration": 3.5
  },
  {
    "name": "greedyemote",
    "id": "emote-greedy",
    "nameAr": "حركة فرك الأيدي طمعاً وجشعاً بشكل مضحك",
    "nameEn": "Greedy Rub Hands",
    "duration": 4.2
  },
  {
    "name": "moonwalk",
    "id": "emote-gordonshuffle",
    "nameAr": "رقصة Moonwalk",
    "nameEn": "Moonwalk",
    "duration": 8.1
  },
  {
    "name": "gangnamstyle",
    "id": "emote-gangnam",
    "nameAr": "رقصة Gangnamstyle",
    "nameEn": "Gangnamstyle",
    "duration": 7.3
  },
  {
    "name": "ghostfloat",
    "id": "emote-ghost-idle",
    "nameAr": "رقصة Ghostfloat",
    "nameEn": "Ghostfloat",
    "duration": 19.6
  },
  {
    "name": "faint",
    "id": "emote-fainting",
    "nameAr": "رقصة Faint",
    "nameEn": "Faint",
    "duration": 18.4
  },
  {
    "name": "clumsy",
    "id": "emote-fail2",
    "nameAr": "رقصة Clumsy",
    "nameEn": "Clumsy",
    "duration": 6.5
  },
  {
    "name": "facepalm",
    "id": "emote-exasperatedb",
    "nameAr": "رقصة Facepalm",
    "nameEn": "Facepalm",
    "duration": 2.7
  },
  {
    "name": "fall",
    "id": "emote-fail1",
    "nameAr": "رقصة Fall",
    "nameEn": "Fall",
    "duration": 5.6
  },
  {
    "name": "exasperated",
    "id": "emote-exasperated",
    "nameAr": "حركة النفاد الشديد للصبر والاستغاثة المضحكة",
    "nameEn": "Exasperated Sigh",
    "duration": 2.4
  },
  {
    "name": "elbowbump",
    "id": "emote-elbowbump",
    "nameAr": "تحية الكوع الودية العصرية بين الأصدقاء",
    "nameEn": "Hip Elbow Bump",
    "duration": 3.8
  },
  {
    "name": "blastoff",
    "id": "emote-disappear",
    "nameAr": "رقصة Blastoff",
    "nameEn": "Blastoff",
    "duration": 6.2
  },
  {
    "name": "disco",
    "id": "emote-disco",
    "nameAr": "رقصة Disco",
    "nameEn": "Disco",
    "duration": 5.4
  },
  {
    "name": "faintdrop",
    "id": "emote-deathdrop",
    "nameAr": "رقصة Faintdrop",
    "nameEn": "Faintdrop",
    "duration": 3.8
  },
  {
    "name": "collapse",
    "id": "emote-death2",
    "nameAr": "رقصة Collapse",
    "nameEn": "Collapse",
    "duration": 4.9
  },
  {
    "name": "dab",
    "id": "emote-dab",
    "nameAr": "رقصة Dab",
    "nameEn": "Dab",
    "duration": 2.7
  },
  {
    "name": "revival",
    "id": "emote-death",
    "nameAr": "رقصة Revival",
    "nameEn": "Revival",
    "duration": 6.6
  },
  {
    "name": "curtsy",
    "id": "emote-curtsy",
    "nameAr": "الانحناءة الملوكية الراقية للسيدات",
    "nameEn": "Royal Curtsy",
    "duration": 2.2
  },
  {
    "name": "confusion",
    "id": "emote-confused",
    "nameAr": "حركة حك الرأس والاستغراب الشديد والحيرة",
    "nameEn": "Confused Shrug",
    "duration": 8.1
  },
  {
    "name": "charging",
    "id": "emote-charging",
    "nameAr": "حركة الثبات وإعادة شحن البطارية",
    "nameEn": "Recharging",
    "duration": 7.6
  },
  {
    "name": "cold",
    "id": "emote-cold",
    "nameAr": "الارتجاف الشديد وضم الذراعين من البرد",
    "nameEn": "Cold Shiver",
    "duration": 3.7
  },
  {
    "name": "bunnyhop",
    "id": "emote-bunnyhop",
    "nameAr": "رقصة Bunnyhop",
    "nameEn": "Bunnyhop",
    "duration": 12.4
  },
  {
    "name": "bow",
    "id": "emote-bow",
    "nameAr": "الركوع والانحناءة المهذبة العميقة",
    "nameEn": "Respectful Bow",
    "duration": 2.8
  },
  {
    "name": "homerun",
    "id": "emote-baseball",
    "nameAr": "رقصة Homerun",
    "nameEn": "Homerun",
    "duration": 7.3
  },
  {
    "name": "boo",
    "id": "emote-boo",
    "nameAr": "حركة المفاجأة لإخافة الآخرين: بوو!",
    "nameEn": "Scary Boo Prank",
    "duration": 4.5
  },
  {
    "name": "fallingapart",
    "id": "emote-apart",
    "nameAr": "رقصة Fallingapart",
    "nameEn": "Fallingapart",
    "duration": 4.8
  },
  {
    "name": "thumbsup",
    "id": "emoji-thumbsup",
    "nameAr": "إشارة رفع الإبهام للموافقة والإعجاب",
    "nameEn": "Thumbs Up",
    "duration": 2.3
  },
  {
    "name": "sneeze",
    "id": "emoji-sneeze",
    "nameAr": "رقصة Sneeze",
    "nameEn": "Sneeze",
    "duration": 3
  },
  {
    "name": "point",
    "id": "emoji-there",
    "nameAr": "رقصة Point",
    "nameEn": "Point",
    "duration": 2.1
  },
  {
    "name": "smirk",
    "id": "emoji-smirking",
    "nameAr": "رقصة Smirk",
    "nameEn": "Smirk",
    "duration": 4.8
  },
  {
    "name": "sick",
    "id": "emoji-sick",
    "nameAr": "رقصة Sick",
    "nameEn": "Sick",
    "duration": 5.1
  },
  {
    "name": "punch",
    "id": "emoji-punch",
    "nameAr": "رقصة Punch",
    "nameEn": "Punch",
    "duration": 1.8
  },
  {
    "name": "gasp",
    "id": "emoji-scared",
    "nameAr": "رقصة Gasp",
    "nameEn": "Gasp",
    "duration": 3
  },
  {
    "name": "pray",
    "id": "emoji-pray",
    "nameAr": "رقصة Pray",
    "nameEn": "Pray",
    "duration": 4.5
  },
  {
    "name": "stinky",
    "id": "emoji-poop",
    "nameAr": "رقصة Stinky",
    "nameEn": "Stinky",
    "duration": 4.8
  },
  {
    "name": "mindblown",
    "id": "emoji-mind-blown",
    "nameAr": "رقصة Mindblown",
    "nameEn": "Mindblown",
    "duration": 2.4
  },
  {
    "name": "naughty",
    "id": "emoji-naughty",
    "nameAr": "رقصة Naughty",
    "nameEn": "Naughty",
    "duration": 4.3
  },
  {
    "name": "lying",
    "id": "emoji-lying",
    "nameAr": "رقصة Lying",
    "nameEn": "Lying",
    "duration": 6.3
  },
  {
    "name": "levitate",
    "id": "emoji-halo",
    "nameAr": "رقصة Levitate",
    "nameEn": "Levitate",
    "duration": 5.8
  },
  {
    "name": "giveup",
    "id": "emoji-give-up",
    "nameAr": "رقصة Giveup",
    "nameEn": "Giveup",
    "duration": 5.4
  },
  {
    "name": "fireballlunge",
    "id": "emoji-hadoken",
    "nameAr": "رقصة Fireballlunge",
    "nameEn": "Fireballlunge",
    "duration": 2.7
  },
  {
    "name": "tummyache",
    "id": "emoji-gagging",
    "nameAr": "رقصة Tummyache",
    "nameEn": "Tummyache",
    "duration": 5.7
  },
  {
    "name": "stunned",
    "id": "emoji-dizzy",
    "nameAr": "رقصة Stunned",
    "nameEn": "Stunned",
    "duration": 4.1
  },
  {
    "name": "clap",
    "id": "emoji-clapping",
    "nameAr": "رقصة Clap",
    "nameEn": "Clap",
    "duration": 2.2
  },
  {
    "name": "sob",
    "id": "emoji-crying",
    "nameAr": "رقصة Sob",
    "nameEn": "Sob",
    "duration": 3.7
  },
  {
    "name": "raisetheroof",
    "id": "emoji-celebrate",
    "nameAr": "رقصة Raisetheroof",
    "nameEn": "Raisetheroof",
    "duration": 3
  },
  {
    "name": "arrogance",
    "id": "emoji-arrogance",
    "nameAr": "رقصة Arrogance",
    "nameEn": "Arrogance",
    "duration": 6.9
  },
  {
    "name": "voguehands",
    "id": "dance-voguehands",
    "nameAr": "رقصة Voguehands",
    "nameEn": "Voguehands",
    "duration": 9.2
  },
  {
    "name": "angry",
    "id": "emoji-angry",
    "nameAr": "رقصة Angry",
    "nameEn": "Angry",
    "duration": 6.4
  },
  {
    "name": "savagedance",
    "id": "dance-tiktok8",
    "nameAr": "رقصة تيك توك التريند الحماسية 8",
    "nameEn": "TikTok 8 Dance",
    "duration": 10.2
  },
  {
    "name": "dontstartnow",
    "id": "dance-tiktok2",
    "nameAr": "رقصة تيك توك التريند الشهير 2",
    "nameEn": "TikTok 2 Dance",
    "duration": 10
  },
  {
    "name": "ringonit",
    "id": "dance-singleladies",
    "nameAr": "رقصة Ringonit",
    "nameEn": "Ringonit",
    "duration": 21.2
  },
  {
    "name": "smoothwalk",
    "id": "dance-smoothwalk",
    "nameAr": "رقصة مشية المشي السلسة والأنيقة جداً",
    "nameEn": "Smooth Walk",
    "duration": 6.7
  },
  {
    "name": "letsgoshopping",
    "id": "dance-shoppingcart",
    "nameAr": "رقصة عربة التسوق المرحة الكوميدية",
    "nameEn": "Shopping Cart Dance",
    "duration": 3.7
  },
  {
    "name": "russian",
    "id": "dance-russian",
    "nameAr": "رقصة الكوزاك الروسية التقليدية الصعبة",
    "nameEn": "Russian Folk Dance",
    "duration": 9.6
  },
  {
    "name": "orangejuicedance",
    "id": "dance-orangejustice",
    "nameAr": "رقصة أورنج جاستس فورت نايت الشهيرة",
    "nameEn": "Orange Justice",
    "duration": 6.5
  },
  {
    "name": "pennywise",
    "id": "dance-pennywise",
    "nameAr": "رقصة المهرج بيني وايز المخيفة من فيلم IT",
    "nameEn": "Pennywise Dance",
    "duration": 0.7
  },
  {
    "name": "rockout",
    "id": "dance-metal",
    "nameAr": "رقصة Rockout",
    "nameEn": "Rockout",
    "duration": 15.1
  },
  {
    "name": "macarena",
    "id": "dance-macarena",
    "nameAr": "رقصة الماكرينا التسعينية الكلاسيكية",
    "nameEn": "Macarena Dance",
    "duration": 11.7
  },
  {
    "name": "duckwalk",
    "id": "dance-duckwalk",
    "nameAr": "رقصة مشية البطة الكوميدية الرائعة",
    "nameEn": "Duck Walk Classic",
    "duration": 11.7
  },
  {
    "name": "handsintheair",
    "id": "dance-handsup",
    "nameAr": "رقصة رفع الأيدي المبهجة وتفاعل الجمهور",
    "nameEn": "Hands Up Dance",
    "duration": 22.3
  },
  {
    "name": "kpopdance",
    "id": "dance-blackpink",
    "nameAr": "رقصة كيبوب بلاك بينك الأنيقة",
    "nameEn": "Blackpink Dance",
    "duration": 6.4
  },
  {
    "name": "pushups",
    "id": "dance-aerobics",
    "nameAr": "حركات التمارين السويدية والأيروبيكس الرياضية الحيوية",
    "nameEn": "Aerobics Workout Fit",
    "duration": 8.8
  },
  {
    "name": "jinglebell",
    "id": "dance-jinglebell",
    "nameAr": "رقصة جينغل بيل الشتوية المبهجة",
    "nameEn": "Jingle Bell Dance",
    "duration": 10.6
  },
  {
    "name": "hyped",
    "id": "emote-hyped",
    "nameAr": "رقصة Hyped",
    "nameEn": "Hyped",
    "duration": 7
  },
  {
    "name": "nervous",
    "id": "idle-nervous",
    "nameAr": "رقصة Nervous",
    "nameEn": "Nervous",
    "duration": 22.6
  },
  {
    "name": "toilet",
    "id": "idle-toilet",
    "nameAr": "رقصة Toilet",
    "nameEn": "Toilet",
    "duration": 31.9
  },
  {
    "name": "astronaut",
    "id": "emote-astronaut",
    "nameAr": "حركة رائد الفضاء المعلق بالجاذبية",
    "nameEn": "Astronaut Mode",
    "duration": 14.4
  },
  {
    "name": "attention",
    "id": "emote-attention",
    "nameAr": "الوقوف في وضع الانتباه والتحية العسكرية",
    "nameEn": "Attention Stand",
    "duration": 4.4
  },
  {
    "name": "dancezombie",
    "id": "dance-zombie",
    "nameAr": "رقصة وحش الزومبي المرعبة الشهيرة",
    "nameEn": "Zombie Dance",
    "duration": 12.9
  },
  {
    "name": "ghost",
    "id": "emoji-ghost",
    "nameAr": "رقصة Ghost",
    "nameEn": "Ghost",
    "duration": 3.5
  },
  {
    "name": "swordfight",
    "id": "emote-swordfight",
    "nameAr": "حركة المبارزة واستعراض السيف الأسطوري",
    "nameEn": "Sword Fight",
    "duration": 5.3
  },
  {
    "name": "hearteyes",
    "id": "emote-hearteyes",
    "nameAr": "حركة عيون القلوب والإعجاب الشديد",
    "nameEn": "Heart Eyes",
    "duration": 4
  },
  {
    "name": "timejump",
    "id": "emote-timejump",
    "nameAr": "حركة القفز عبر الزمن والاختفاء الساحر",
    "nameEn": "Time Jump",
    "duration": 3.5
  }
];

export const rawEmotesList = fullEmotesList.map(item => ({
  ...item,
  duration: typeof item.duration === "number"
    ? Math.max(0.5, Number((item.duration - 1).toFixed(2)))
    : undefined
}));

export const emotes: Emote[] = rawEmotesList.map((item, index) => {
  const num = index + 1;
  const nameLower = item.name.toLowerCase();
  const idLower = item.id.toLowerCase();

  let category: Emote["category"] = "حركات تعبيرية";
  if (idLower.includes("tiktok") || nameLower.includes("tiktok")) {
    category = "رقصات تيك توك";
  } else if (idLower.includes("kpop") || idLower.includes("blackpink") || idLower.includes("gangnam") || nameLower.includes("kpop")) {
    category = "رقصات كيبوب";
  } else if (idLower.includes("pose") || idLower.includes("sit") || idLower.includes("idle") || nameLower.includes("pose") || nameLower.includes("sit")) {
    category = "وضعيات ووقفات";
  } else if (idLower.startsWith("dance-") || nameLower.includes("dance")) {
    category = "رقصات عصرية";
  } else if (num > 200) {
    category = "الرقصات النادرة";
  }

  return {
    number: String(num),
    id: item.id,
    nameAr: `${item.nameAr} (${num})`,
    nameEn: `${item.nameEn} (${num})`,
    duration: item.duration,
    category
  };
});

export function getDefaultCustomEmotesMap(): Record<string, string> {
  return {};
}
