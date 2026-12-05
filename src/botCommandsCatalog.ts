export type BotCommandPermission =
  | "everyone"
  | "vip"
  | "moderator"
  | "admin_or_owner"
  | "room_or_soul_admin"
  | "soul_admin";

export type BotCommandChannel =
  | "room_chat"
  | "room_chat_and_whisper"
  | "dm"
  | "bot_maker_dm";

export interface BotCommandEntry {
  id: string;
  command: string;
  aliases: string[];
  usage: string;
  permission: BotCommandPermission;
  permissionLabel: string;
  channel: BotCommandChannel;
  description: string;
}

export interface BotCommandCategory {
  id: string;
  sectionLetter: "A" | "B" | "C" | "D" | "E" | "F" | "J";
  nameAr: string;
  nameEn: string;
  commands: BotCommandEntry[];
}

export interface BotCommandsExportSchema {
  botEngine: string;
  version: string;
  format: string;
  totalCategories: number;
  totalCommands: number;
  categories: BotCommandCategory[];
}

export const BOT_COMMAND_CATEGORIES: BotCommandCategory[] = [
  {
    id: "general_and_dance",
    sectionLetter: "A",
    nameAr: "الأوامر العامة والرقص والحركة والتفاعل",
    nameEn: "General, Dance & Movement",
    commands: [
      {
        id: "play_dance_by_number_or_name",
        command: "[1-280] / [اسم الرقصة]",
        aliases: ["1-280", "[اسم الرقصة]", "once [رقم]", "[رقم] مرة", "سولو", "!رقص"],
        usage: "15 أو سولو أو 15 مرة أو !رقص",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat_and_whisper",
        description: "تشغيل رقصة محددة برقمها أو باسمها المخصص (مع تكرار تلقائي ما لم يكتب مرة/once)."
      },
      {
        id: "loop_dance",
        command: "loop [رقم]",
        aliases: ["loop [رقم]", "loop[رقم]", "[رقم] loop"],
        usage: "loop 25 أو loop25",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat_and_whisper",
        description: "تشغيل الرقصة في حلقة تكرار مستمرة بدون توقف."
      },
      {
        id: "duet_dance",
        command: "[رقم] @شخص",
        aliases: ["[رقم] @شخص", "loop [رقم] @شخص", "دويتو @شخص", "معي @شخص", "عناق", "حضن"],
        usage: "25 @username أو دويتو @username",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat_and_whisper",
        description: "تشغيل رقصة ثنائية متزامنة مع لاعب آخر عبر المنشن."
      },
      {
        id: "quick_pose_emotes",
        command: "جوست / ريست / نوم",
        aliases: ["جوست", "ghost", "توقف جوست", "ريست", "rest", "توقف ريست", "نوم", "sleep", "انبطاح", "توقف نوم"],
        usage: "جوست | ريست | نوم | توقف جوست",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat_and_whisper",
        description: "تشغيل أو إيقاف وضعيات الجوست والجلوس والنوم المستمرة فوراً."
      },
      {
        id: "stop_dance",
        command: "0 / توقف",
        aliases: ["0", "00", "٠", "٠٠", "توقف", "وقف", "قف", "stop", "كفوا", "ستوب رقص", "توقف رقص", "توقف @شخص"],
        usage: "0 أو توقف أو توقف @username",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat_and_whisper",
        description: "إيقاف الرقص والتكرار فوراً لنفسك أو للاعب محدد."
      },
      {
        id: "list_dances",
        command: "/رقصات / اختصارات الرقصات",
        aliases: ["/رقصات", "اختصارات الرقصات", "اختصارات رقصات", "دليل الرقصات", "دليل الرقصات المخصصة"],
        usage: "/رقصات أو دليل الرقصات",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "عرض قائمة الرقصات المتاحة واختصارات الرقصات المخصصة في الغرفة."
      },
      {
        id: "elevator_and_warp",
        command: "مصعد / [اسم النقطة]",
        aliases: ["مصعد", "المصعد", "طوابق", "الطوابق", "المصاعد", "قائمة المصاعد", "[اسم النقطة]"],
        usage: "مصعد أو اكتب اسم النقطة مباشرة مثل: طابق_2",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "استعراض الطوابق ونقاط السفر المحفوظة والانتقال الفوري إليها."
      },
      {
        id: "commands_help",
        command: "اوامر / !help",
        aliases: ["اوامر", "أوامر", "الاوامر", "الأوامر", "/اوامر", "!help", "help", "commands", "تفاصيل اوامر", "اوامر [1-5]"],
        usage: "اوامر أو اوامر 2 أو !help",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat_and_whisper",
        description: "عرض دليل أوامر البوت الكامل مقسماً إلى صفحات في الشات."
      },
      {
        id: "my_position",
        command: "!موقع",
        aliases: ["!موقع", "موقعي"],
        usage: "!موقع",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "عرض إحداثيات موقع اللاعب الحالية في الغرفة (X, Y, Z)."
      },
      {
        id: "ping_speed_test",
        command: "!اختبار / بينج",
        aliases: ["!اختبار", "اختبار", "!ping", "ping", "بينج", "البينج", "سرعة البوت", "سرعة", "فحص السرعة", "استجابة"],
        usage: "!اختبار أو بينج",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "فحص سرعة استجابة البوت والاتصال بالسيرفر."
      },
      {
        id: "makkah_time",
        command: "توقيت / الوقت",
        aliases: ["توقيت", "الوقت", "الساعة"],
        usage: "توقيت",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "عرض التوقيت الحالي بتوقيت مكة المكرمة والتاريخ."
      },
      {
        id: "room_players_count",
        command: "العدد / اللاعبين",
        aliases: ["العدد", "اللاعبين", "متواجدين", "مين بالغرفة", "مين_بالغرفة"],
        usage: "العدد أو مين بالغرفة",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "عرض إحصائية وعدد اللاعبين المتواجدين في الغرفة."
      },
      {
        id: "my_rank",
        command: "رتبتي / من انا",
        aliases: ["رتبتي", "من انا", "من أنا", "صلاحياتي", "رتبة", "الرتبة", "رتبة @شخص"],
        usage: "رتبتي أو من انا أو رتبة @username",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "فحص رتبتك وصلاحياتك داخل البوت والغرفة أو رتبة لاعب آخر."
      },
      {
        id: "xp_points_and_leaderboard",
        command: "نقاطي / ترتيب النقاط",
        aliases: ["نقاطي", "نقاط", "رصيدي", "ترتيب النقاط", "المتصدرين", "لوحة الصدارة", "ترتيب"],
        usage: "نقاطي أو ترتيب النقاط",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "عرض رصيد نقاط التفاعل الخاص بك ولوحة المتصدرين في الغرفة."
      },
      {
        id: "bot_call_greeting",
        command: "بوت / يا بوت / [اسم البوت]",
        aliases: ["بوت", "يا بوت", "البوت", "[اسم البوت]", "تفاصيل [اسم البوت]"],
        usage: "بوت أو يا بوت",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "النداء على البوت للحصول على رد تفاعلي ومعلومات سريعة."
      },
      {
        id: "visual_effects",
        command: "تأثيرات",
        aliases: ["تأثيرات", "تأثيرات_البصرية", "تأثيرات البصرية", "تأثيرات الغرفة", "effects", "fx"],
        usage: "تأثيرات",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "تشغيل وإطلاق المؤثرات البصرية والتفاعلية في الغرفة."
      },
      {
        id: "ai_chat",
        command: "ذكاء [سؤالك]",
        aliases: ["ذكاء "],
        usage: "ذكاء ما هي عاصمة اليابان؟",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "سؤال البوت والتفاعل معه في محادثة فورية."
      }
    ]
  },
  {
    id: "games_and_entertainment",
    sectionLetter: "B",
    nameAr: "الألعاب والمسابقات والتسلية والتفاعل",
    nameEn: "Games & Entertainment",
    commands: [
      {
        id: "trivia_game",
        command: "اسئلة / ابدا",
        aliases: ["اسئلة", "اسئله", "أسئلة", "سؤال", "ابدا", "ابدأ", "مسابقة", "مسابقه", "ترايفيا", "ستوب"],
        usage: "اسئلة سهل | اسئلة متوسط | اسئلة صعب | ابدا | ستوب",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "بدء مسابقة الأسئلة الثقافية والتفاعلية بمستويات متعددة وإيقافها بأمر ستوب."
      },
      {
        id: "xo_game",
        command: "اكس او بوت / اكس او @شخص",
        aliases: ["اكس او", "اكس او بوت", "اكس او @شخص", "لعبة اكس او", "xo", "1-9", "توقف اكس او", "توقف xo", "ستوب"],
        usage: "اكس او بوت أو اكس او @username ثم اختيار 1-9",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "لعبة إكس أو (Tic-Tac-Toe) ضد البوت أو ضد لاعب آخر في الغرفة."
      },
      {
        id: "rps_game",
        command: "حجر ورقة مقص بوت / @شخص",
        aliases: ["حجر ورقة مقص", "حجر ورقة مقص بوت", "حجر ورقة مقص @شخص", "العب حجر", "rps", "حجر", "ورقة", "مقص", "توقف حجر"],
        usage: "حجر ورقة مقص بوت أو حجر ورقة مقص @username",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat_and_whisper",
        description: "لعبة حجر ورقة مقص ضد البوت أو ضد لاعب آخر مع دعم اللعب السري بالهمس."
      },
      {
        id: "mafia_game",
        command: "ابدا المافيا [عدد]",
        aliases: ["ابدا المافيا", "ابدأ المافيا", "ابدا مافيا", "قبول الدعوة", "قبول", "تصويت", "صوت", "اقتل", "احمي", "الغاء المافيا", "توقف المافيا"],
        usage: "ابدا المافيا 8 | قبول الدعوة | تصويت | الغاء المافيا",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك (البدء) / الجميع (اللعب)",
        channel: "room_chat_and_whisper",
        description: "لعبة المافيا الجماعية مع توزيع الأدوار السرية (مافيا، دكتور، محقق، مواطن) والتصويت."
      },
      {
        id: "math_calculator_and_auto",
        command: "احسب [معادلة]",
        aliases: ["احسب [معادلة]", "حساب", "تفعيل الحساب", "لا حساب", "تعطيل الحساب"],
        usage: "احسب 25*4+10 | حساب | لا حساب",
        permission: "everyone",
        permissionLabel: "الجميع (الحاسبة) / المشرفون (تفعيل وتعطيل الحساب التلقائي)",
        channel: "room_chat",
        description: "حساب المعادلات الرياضية مباشرة أو تفعيل/تعطيل الحساب التلقائي في الشات."
      },
      {
        id: "challenge_and_random_event",
        command: "تحدي / فعالية",
        aliases: ["تحدي", "تحدي @شخص", "فعالية", "فعاليه", "فعالية عشوائية"],
        usage: "تحدي @username أو فعالية",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "إطلاق تحديات حماسية وفعاليات ترفيهية عشوائية في الغرفة."
      },
      {
        id: "social_text_games",
        command: "صراحة / لو خيروك / نكتة / نرد",
        aliases: ["صراحة", "صراحه", "لو خيروك", "wyr", "نكتة", "نكته", "joke", "نرد", "حجر النرد", "dice"],
        usage: "صراحة | لو خيروك | نكتة | نرد",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "أسئلة صراحة، لو خيروك، نكت طريفة، ورمي حجر النرد العشوائي."
      },
      {
        id: "fun_meters_and_culture",
        command: "حظي / جمالي / طولي / شعر / حكمة / قصة / غني",
        aliases: ["حظي", "جمالي", "طولي", "شعر", "حكمة", "قصة", "قصة قصيرة", "اغنية", "غني"],
        usage: "حظي | جمالي | طولي | شعر | حكمة | قصة | غني",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "نسب الحظ والجمال والطول التخيلية، بالإضافة إلى أبيات الشعر والحكم والقصص والأغاني."
      },
      {
        id: "fun_player_actions",
        command: "حب / بوس / كف / ركل / اضرب / اقتل / صاعقة @شخص",
        aliases: ["حب @شخص", "قلب", "قلب @شخص", "بوس @شخص", "بوسة @شخص", "تقبيل @شخص", "ركل @شخص", "اركل @شخص", "شوت @شخص", "اضرب @شخص", "اقتل @شخص", "صاعقة @شخص", "كف @شخص", "صفع @شخص"],
        usage: "حب @username | بوس @username | كف @username | صاعقة @username",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "أفعال ومؤثرات ترفيهية وتفاعلية بين اللاعبين في الغرفة."
      },
      {
        id: "personal_notes",
        command: "أضف مذكرة / مذكراتي / احذف مذكرة",
        aliases: ["أضف مذكرة ", "اضف مذكرة ", "مذكراتي", "مذكرة", "مذكرات", "احذف مذكرة ", "حذف مذكرة ", "مذكرات الجميع", "مذكرات @شخص"],
        usage: "أضف مذكرة مراجعة | مذكراتي | احذف مذكرة 1",
        permission: "everyone",
        permissionLabel: "الجميع (مذكراتي) / الأدمن (مذكرات الجميع)",
        channel: "room_chat",
        description: "حفظ واستعراض وحذف الملاحظات والمذكرات الشخصية في البوت."
      }
    ]
  },
  {
    id: "moderation_and_vip",
    sectionLetter: "C",
    nameAr: "أوامر الإشراف والـ VIP والعقوبات والتحكم",
    nameEn: "Moderation, VIP & Player Control",
    commands: [
      {
        id: "kick_player",
        command: "طرد @شخص [سبب]",
        aliases: ["طرد ", "كيك ", "kick "],
        usage: "طرد @username مخالفة القوانين",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "طرد اللاعب المخالف من الغرفة فوراً."
      },
      {
        id: "ban_unban_player",
        command: "حظر @شخص [دقائق] / فك حظر @شخص",
        aliases: ["حظر ", "بان ", "ban ", "فك حظر ", "الغاء حظر ", "unban "],
        usage: "حظر @username 30 أو فك حظر @username",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "حظر لاعب من الغرفة أو فك الحظر عنه."
      },
      {
        id: "mute_unmute_player",
        command: "كتم @شخص [دقائق] / فك كتم @شخص",
        aliases: ["كتم ", "ميوت ", "mute ", "فك كتم ", "الغاء كتم ", "تكلم ", "unmute "],
        usage: "كتم @username 10 أو فك كتم @username",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "كتم صوت وشات اللاعب مؤقتاً أو إلغاء الكتم عنه."
      },
      {
        id: "auto_kick_blacklist",
        command: "طرد تلقائي @شخص [سبب] / الغاء طرد @شخص / قائمة الطرد",
        aliases: ["طرد تلقائي ", "!طرد تلقائي ", "!طرد_تلقائي ", "طرد_تلقائي ", "حظر تلقائي ", "!حظر تلقائي ", "!حظر_تلقائي ", "حظر_تلقائي ", "الغاء طرد ", "!الغاء_طرد ", "الغاء_طرد ", "فك الحظر ", "!فك_الحظر ", "فك_الحظر ", "قائمة الطرد", "!قائمة_الطرد", "قائمة_الطرد", "المحظورين"],
        usage: "طرد تلقائي @username | الغاء طرد @username | قائمة الطرد",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "إضافة لاعب للقائمة السوداء بشكل صامت بدون أي رد لطرده تلقائياً فور دخوله أو إزالته منها."
      },
      {
        id: "jail_modes",
        command: "سجن @شخص / سجن 2 @شخص / سجن 3 @شخص",
        aliases: ["سجن ", "اسجن ", "حبس ", "jail ", "سجن 2 ", "سجن2 ", "سجن 3 ", "سجن3 ", "jail 3 "],
        usage: "سجن @username | سجن 2 @username | سجن 3 @username",
        permission: "vip",
        permissionLabel: "VIP والمشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "نقل وتقييد اللاعب في السجن العادي أو سجن الفضاء (سجن 2) أو سجن السماء (سجن 3)."
      },
      {
        id: "punish_and_free_jail",
        command: "عاقب @شخص [نوع] / تحرير @شخص",
        aliases: ["عاقب ", "تحرير @شخص", "حرر @شخص", "تحرير ", "حرر ", "عفو "],
        usage: "عاقب @username | تحرير @username",
        permission: "vip",
        permissionLabel: "VIP والمشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "معاقبة اللاعب أو تحريره وإطلاق سراحه من جميع أنواع السجن."
      },
      {
        id: "freeze_unfreeze_player",
        command: "تثبيت @شخص / فك تثبيت @شخص",
        aliases: ["تثبيت @شخص", "تتبيت @شخص", "تثبيت شخص @شخص", "فك تثبيت @شخص", "الغاء تثبيت @شخص", "تفكيك تثبيت @شخص"],
        usage: "تثبيت @username أو فك تثبيت @username",
        permission: "vip",
        permissionLabel: "VIP والمشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "تثبيت لاعب في إحداثياته الحالية ومنعه من الحركة أو فك تثبيته."
      },
      {
        id: "pull_teleport_swap",
        command: "اجلب @شخص / انتقل @شخص / تبديل @شخص / الجميع_هنا",
        aliases: ["اجلب ", "سحب ", "جلب ", "هات ", "جيب ", "انتقل ", "روح ", "اذهب ", "توجه ", "تبديل ", "الجميع_هنا"],
        usage: "سحب @username | انتقل @username | تبديل @username | الجميع_هنا",
        permission: "vip",
        permissionLabel: "VIP والمشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "سحب لاعب لموقعك أو الانتقال إليه أو تبادل الأماكن أو جلب جميع المتواجدين لموقعك."
      },
      {
        id: "fetch_shortcuts_cmds",
        command: "اختصار اجلب [الاسم] @شخص / اختصارات اجلب / الغاء اختصار [الاسم]",
        aliases: ["اختصار اجلب ", "اختصار_اجلب ", "اختصار هات ", "الغاء اختصار ", "حذف اختصار ", "اختصارات اجلب", "عرض اختصارات اجلب"],
        usage: "اختصار اجلب حمودة @username | اختصارات اجلب | الغاء اختصار حمودة",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "إنشاء اختصارات أسماء لجلب وسحب اللاعبين سريعاً بمجرد كتابة الاختصار."
      },
      {
        id: "mass_dance_tss_slap",
        command: "رقصوا [رقم] / كفوا / تسسوا / كفوف / انفجار",
        aliases: ["رقصوا ", "كفوا", "تسسوا", "تسس", "tss", "كفوف", "وضع كفوف", "توقف كفوف", "حب جماعي", "كف جماعي", "انفجار @شخص"],
        usage: "رقصوا 12 | كفوا | تسسوا | كفوف @username | انفجار @username",
        permission: "vip",
        permissionLabel: "VIP والمشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "ترقيص جميع من في الغرفة أو إيقافهم أو تنفيذ مؤثرات جماعية."
      },
      {
        id: "bot_movement_and_follow",
        command: "تمشى / توقف مشي / اتبعني / لا تتبعني / صعود / نزول / يمين / يسار",
        aliases: ["تمشى", "تمشي", "wander", "walk", "توقف مشي", "stop walk", "اتبعني", "اتبعني @شخص", "لا تتبعني", "صعود", "فوق", "نزول", "تحت", "يمين", "يسار"],
        usage: "تمشى | توقف مشي | اتبعني | لا تتبعني | صعود | نزول | يمين | يسار",
        permission: "vip",
        permissionLabel: "VIP والمشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "التحكم في تجول البوت، ملاحقة اللاعبين، وتحريك البوت في الاتجاهات الأربعة والارتفاع."
      },
      {
        id: "bot_self_dance",
        command: "رقص بوت [رقم] / ستوب رقص",
        aliases: ["رقص بوت ", "رقص_بوت ", "ستوب رقص", "توقف رقص"],
        usage: "رقص بوت 22 أو ستوب رقص",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "تشغيل رقصة على البوت نفسه أو إيقاف رقص البوت فوراً."
      },
      {
        id: "announce_repeat_silent",
        command: "اعلان [نص] / كرر [نص] / وضع صامت",
        aliases: ["اعلان ", "إعلان ", "كرر ", "قل ", "توقف كرر", "وضع صامت", "لا وضع صامت", "silent", "unsilent"],
        usage: "اعلان أهلاً بالجميع | كرر مرحبا | توقف كرر | وضع صامت",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat_and_whisper",
        description: "نشر إعلانات في الغرفة، أو تكرار كلام المشرف، أو تفعيل/إلغاء الوضع الصامت للبوت."
      },
      {
        id: "spy_and_mod_duration",
        command: "متجسسين / تصفير المتجسسين / مدة مشرفين",
        aliases: ["متجسسين", "المتجسسين", "سجل الزوار", "زوار الغرفة", "تصفير المتجسسين", "مدة مشرفين", "وقت مشرفين"],
        usage: "متجسسين | تصفير المتجسسين | مدة مشرفين",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "عرض سجل زوار الغرفة والمتواجدين ومدة تواجد المشرفين."
      }
    ]
  },
  {
    id: "zones_warps_and_elevators",
    sectionLetter: "D",
    nameAr: "أوامر المناطق والمصاعد والسفر وقفل الغرفة",
    nameEn: "Zones, Dance Zones, Warps & Elevators",
    commands: [
      {
        id: "save_delete_warp",
        command: "هنا [اسم النقطة] [a/mod/king] / مسح [اسم النقطة]",
        aliases: ["هنا ", "اضف نقطة ", "مسح ", "حذف ", "حذف نقطة ", "تعديل نقطة ", "عرض نقاط"],
        usage: "هنا سطح a | مسح سطح | تعديل نقطة سطح mod",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "حفظ وتعديل وحذف نقاط السفر والانتقال الفوري في الغرفة."
      },
      {
        id: "elevator_management",
        command: "تعيين مصعد [اسم] / مسح مصعد [اسم] / نقطة [x y z]",
        aliases: ["تعيين مصعد ", "انشاء مصعد ", "مسح مصعد ", "حذف مصعد ", "مسح جميع المصاعد", "نقطة ", "نقطة تحت", "نقطة فوق"],
        usage: "تعيين مصعد الطابق_الأول | مسح مصعد الطابق_الأول | مسح جميع المصاعد",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "إنشاء وحذف طوابق ونقاط المصعد في الغرفة."
      },
      {
        id: "trace_dance_zone",
        command: "اتبع منطقة رقص -> التقت منطقة رقص",
        aliases: ["اتبع منطقة رقص", "تتبع منطقة رقص", "التقت منطقة رقص", "التقت نقاط منطقة رقص", "الغاء تتبع منطقة رقص"],
        usage: "1) اكتب: اتبع منطقة رقص  2) تحرك حول المحيط  3) اكتب: التقت منطقة رقص",
        permission: "room_or_soul_admin",
        permissionLabel: "أدمن الغرفة (المالك / نائب الأدمن) أو الأدمن الروحي فقط",
        channel: "room_chat",
        description: "رسم حدود منطقة رقص مخصصة بدقة خطوة بخطوة؛ كل من يدخل المحيط يرقص وفور خروجه يتوقف الرقص."
      },
      {
        id: "manage_dance_zones",
        command: "تعيين منطقة رقص / قائمة مناطق رقص / الغاء منطقة رقص",
        aliases: ["تعيين منطقة رقص", "منطقة رقص", "تشغيل منطقة رقص هنا", "قائمة مناطق رقص", "الغاء منطقة رقص", "حذف منطقة رقص", "توقيف منطقة رقص هنا", "الغاء توقيف رقص"],
        usage: "تعيين منطقة رقص | تشغيل منطقة رقص هنا | قائمة مناطق رقص | الغاء منطقة رقص",
        permission: "moderator",
        permissionLabel: "المشرفون وأدمن الغرفة والمالك",
        channel: "room_chat",
        description: "إدارة مناطق الرقص التلقائي ونقاط منع الرقص في الغرفة."
      },
      {
        id: "dance_furniture_and_vip_dances",
        command: "تعيين اثاث رقص / اضف رقصة vip / قائمة رقص vip",
        aliases: ["تعيين اثاث رقص", "الغاء اثاث رقص", "قائمة اثاث رقص", "اضف رقصة vip ", "حذف رقصة vip ", "قائمة رقص vip", "اضافة رقصة اثاث "],
        usage: "تعيين اثاث رقص | اضف رقصة vip 22 | حذف رقصة vip 22",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "ربط الأثاث بالرقص التلقائي وتخصيص قائمة رقصات الأثاث والـ VIP."
      },
      {
        id: "vip_zone_management",
        command: "تعيين نقطة vip / ذهاب vip / الغاء نقطة vip",
        aliases: ["تعيين نقطة vip", "تعيين منطقة vip", "الغاء نقطة vip", "حذف نقطة vip", "vip", "ذهاب vip", "ذهاب vip @شخص", "دعوة vip @شخص"],
        usage: "تعيين نقطة vip | ذهاب vip | دعوة vip @username | الغاء نقطة vip",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك (التعيين) / VIP (الذهاب)",
        channel: "room_chat",
        description: "إنشاء منطقة وطابق VIP المحمي وإدارتها ودعوة اللاعبين إليها."
      },
      {
        id: "jail_and_exit_points",
        command: "تعيين السجن / تعيين نقطة خروج / برا @شخص",
        aliases: ["تعيين السجن", "تعيين منطقة سجن", "الغاء السجن", "مسح السجن", "تعيين نقطة خروج", "الغاء نقطة خروج", "برا @شخص", "اخرج @شخص"],
        usage: "تعيين السجن | تعيين نقطة خروج | برا @username",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "تحديد موقع زنزانة السجن ونقطة الخروج لإبعاد اللاعبين إليها."
      },
      {
        id: "room_code_lock",
        command: "كود الغرفة [الرمز] / الغاء كود الغرفة",
        aliases: ["كود الغرفة", "كود الغرفة [الرمز]", "تعيين كود الغرفة ", "الغاء كود الغرفة", "هنا عادي", "تمنع مستخدمين", "مستخدمين + vip", "تمنع ادمن", "تمنع شخص @شخص"],
        usage: "هنا عادي | كود الغرفة 1234 | الغاء كود الغرفة",
        permission: "admin_or_owner",
        permissionLabel: "الأدمن والمالك",
        channel: "room_chat_and_whisper",
        description: "قفل الغرفة بكود دخول سري وتحديد أنماط التقييد والفئات الممنوعة."
      },
      {
        id: "zero_gravity_teleport",
        command: "on / off (انعدام الجاذبية)",
        aliases: ["on", "off", "جاذبية", "لا جاذبية", "انعدام الجاذبية", "نقل فوري", "انتقال فوري"],
        usage: "on أو off",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "room_chat",
        description: "تفعيل أو تعطيل النقل الفوري بدون جاذبية عند الصعود والنزول بين الطوابق."
      }
    ]
  },
  {
    id: "owner_admin_and_settings",
    sectionLetter: "E",
    nameAr: "أوامر المالك والإدارة العليا والرتب وإعدادات البوت",
    nameEn: "Owner, Roles & Bot System Settings",
    commands: [
      {
        id: "enable_disable_restart_bot",
        command: "تفعيل البوت / توقيف البوت / ريستارت",
        aliases: ["تفعيل البوت", "تشغيل البوت", "!start", "توقيف البوت", "تعطيل البوت", "ايقاف البوت", "stop bot", "اعادة تشغيل البوت", "ريستارت", "حفظ_بيانات"],
        usage: "تفعيل البوت | توقيف البوت | ريستارت | حفظ_بيانات",
        permission: "admin_or_owner",
        permissionLabel: "المالك والأدمن",
        channel: "room_chat",
        description: "تفعيل أو تعليق استجابة البوت، حفظ بياناته فوراً، أو إعادة تشغيل اتصاله."
      },
      {
        id: "bot_home_and_freeze",
        command: "احفظ / ارجع مكانك / تثبيت البوت / إلغاء التثبيت",
        aliases: ["احفظ", "احفظ المكان", "احفظ موقعك", "save home", "ارجع مكانك", "مكانك", "bot home", "تثبيت البوت", "إلغاء التثبيت", "الغي تثبيت"],
        usage: "احفظ | ارجع مكانك | تثبيت البوت | إلغاء التثبيت",
        permission: "admin_or_owner",
        permissionLabel: "المالك والأدمن",
        channel: "room_chat",
        description: "حفظ مقر البوت الدائم وإعادته إليه وتثبيت موقعه ومنع تحريكه."
      },
      {
        id: "listen_only_me_prefix_language",
        command: "اسمعني وحدي / تغيير_بادئة / لغة البوت / نقل البوت",
        aliases: ["اسمعني وحدي", "لا تسمعني", "تغيير_بادئة ", "لغة البوت ", "نقل البوت ", "67", "تعيين_غرفة_67 "],
        usage: "اسمعني وحدي | لا تسمعني | تغيير_بادئة ! | لغة البوت عربي | نقل البوت [ID]",
        permission: "admin_or_owner",
        permissionLabel: "المالك والأدمن",
        channel: "room_chat",
        description: "تقييد استجابة البوت لك فقط، تغيير البادئة واللغة، أو نقل البوت لغرفة أخرى."
      },
      {
        id: "manage_roles",
        command: "تعيين ادمن / نائب ادمن / منح vip / اضف_مشرف",
        aliases: ["تعيين ادمن @شخص", "حذف ادمن @شخص", "قائمة الادمن", "نائب ادمن @شخص", "حذف نائب @شخص", "قائمة النواب", "منح vip @شخص", "سحب vip @شخص", "تنزيل vip @شخص", "قائمة vip", "اضف_مشرف @شخص", "ازل_مشرف @شخص"],
        usage: "تعيين ادمن @username | منح vip @username | نائب ادمن @username",
        permission: "admin_or_owner",
        permissionLabel: "المالك والأدمن / الأدمن الروحي",
        channel: "room_chat",
        description: "ترقية وتنزيل واستعراض قوائم رتب الأدمن والنواب والمشرفين والـ VIP."
      },
      {
        id: "super_protection_commands",
        command: "حماية_قصوى @شخص / لا_حماية @شخص / اتاحة اوامر",
        aliases: ["حماية_قصوى ", "حماية قصوى ", "لا_حماية ", "لا حماية ", "اتاحة اوامر", "لا اتاحة"],
        usage: "حماية_قصوى @username | لا_حماية @username | اتاحة اوامر",
        permission: "soul_admin",
        permissionLabel: "الأدمن الروحي والمالك",
        channel: "room_chat",
        description: "منح أو إزالة درع الحماية القصوى ضد الأوامر الإدارية والتحكم بحصانة الأدمن الروحي."
      },
      {
        id: "custom_emote_management",
        command: "اضف رقصة [الاسم/الرقم] [الرابط] / حد الرقصات / سرعة رقص / مدة رقصة",
        aliases: ["اضف رقصة ", "تعيين اختصار رقصة ", "إزالة رقصة ", "حذف اختصار رقصة ", "حد الرقصات ", "سرعة رقص ", "مدة رقصة "],
        usage: "اضف رقصة حماس https://high.rs/item?id=... | حد الرقصات 280 | سرعة رقص 3",
        permission: "admin_or_owner",
        permissionLabel: "المالك والأدمن",
        channel: "room_chat",
        description: "إضافة وحذف الرقصات واختصاراتها وتعديل حد الرقصات وسرعة ومدد التكرار."
      },
      {
        id: "welcomes_goodbyes_and_radio",
        command: "/addwelcome / اضف ترحيب / تشغيل راديو",
        aliases: ["/addwelcome ", "/delwelcome ", "/welcomes", "/togglewelcome", "اضف ترحيب ", "اضف توديع ", "تعديل ترحيب ", "حذف ترحيب ", "عرض ترحيب", "عرض توديع", "تشغيل راديو", "توقف راديو"],
        usage: "اضف ترحيب منور @username | عرض ترحيب | حذف ترحيب 1 | تشغيل راديو",
        permission: "admin_or_owner",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "إدارة رسائل الترحيب والتوديع التلقائية من الشات وتشغيل وإيقاف الراديو."
      }
    ]
  },
  {
    id: "wardrobe_and_appearance",
    sectionLetter: "F",
    nameAr: "أوامر المظهر والملابس والأطقم والحقيبة",
    nameEn: "Wardrobe, Outfits & Inventory",
    commands: [
      {
        id: "outfit_presets_100",
        command: "طقم [1-100]",
        aliases: ["طقم ", "الطقم ", "اطقم", "طقم"],
        usage: "طقم 1 أو طقم 25",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك والأدمن الروحي",
        channel: "room_chat",
        description: "ارتداء أي طقم جاهز للبوت من أصل 100 طقم مبرمج."
      },
      {
        id: "equip_and_unequip_items",
        command: "البس [رابط/ID] / خلع [رابط/ID] / حذف الكل",
        aliases: ["البس ", "!البس ", "wear ", "خلع ", "انزع ", "حذف قطعة ", "unequip ", "حذف الكل", "unequip all"],
        usage: "البس https://high.rs/item?id=shirt-... | خلع shirt-... | حذف الكل",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك والأدمن الروحي",
        channel: "room_chat",
        description: "إلباس البوت قطعة ملابس محددة أو خلعها أو تفريغ جميع القطع الإضافية دفعة واحدة."
      },
      {
        id: "customize_avatar_colors",
        command: "شعر / حاجب / فم / عيون / بشرة [رقم/لون]",
        aliases: ["شعر [رقم/لون]", "حاجب [رقم/لون]", "شعر وجه [رقم/لون]", "فم [رقم/لون]", "عيون [رقم/لون]", "بشرة [رقم/لون]"],
        usage: "شعر 1 | حاجب 2 | عيون 5 | فم 3 | بشرة 27",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك والأدمن الروحي",
        channel: "room_chat",
        description: "تغيير ألوان الشعر والحواجب والعيون والفم والبشرة لشخصية البوت."
      },
      {
        id: "inventory_wallet_buy",
        command: "!جرد / !ذهب / !شراء [item_id]",
        aliases: ["!جرد", "جرد", "!مخزون", "!حقيبة", "!ذهب", "ذهب", "!محفظة", "!رصيد", "!شراء ", "شراء "],
        usage: "!جرد | !ذهب | !شراء shirt-...",
        permission: "moderator",
        permissionLabel: "المشرفون والمالك",
        channel: "room_chat",
        description: "عرض حقيبة وملابس البوت ورصيد الذهب وشراء العناصر."
      }
    ]
  },
  {
    id: "dm_and_bot_maker",
    sectionLetter: "J",
    nameAr: "أوامر الرسائل الخاصة وصانع البوتات BOT_MAKER555",
    nameEn: "Direct Messages & BOT_MAKER555",
    commands: [
      {
        id: "dm_all_commands",
        command: "اوامر (في الخاص DM)",
        aliases: ["اوامر", "أوامر", "الاوامر", "الأوامر", "اوامر الكل", "الاوامر كاملة", "commands", "help"],
        usage: "أرسل كلمة (اوامر) في الرسائل الخاصة لأي بوت",
        permission: "everyone",
        permissionLabel: "الجميع",
        channel: "dm",
        description: "يرد أي بوت في الرسائل الخاصة بقائمة أوامر البوت الكاملة فقط دون معالجة رسائل خاصة أخرى."
      },
      {
        id: "bot_maker_create_bot",
        command: "Token: ... id: ... (في خاص BOT_MAKER555)",
        aliases: ["Token: ... id: ...", "token ... url ...", "رابط الغرفة + التوكن مباشرة"],
        usage: "أرسل التوكن ورابط/ID الغرفة في رسالة واحدة لـ BOT_MAKER555",
        permission: "everyone",
        permissionLabel: "مستخدم واحد = بوت واحد (الأدمن الروحي مستثنى)",
        channel: "bot_maker_dm",
        description: "الأمر الحصري لصانع البوتات BOT_MAKER555 لإنشاء وحفظ وتشغيل بوت شخصي للمستخدم تلقائياً داخل الموقع."
      },
      {
        id: "bot_maker_self_start",
        command: "تشغيل بوت (في خاص BOT_MAKER555)",
        aliases: ["تشغيل بوت", "تشغيل البوت", "شغل بوت", "تشغيل بوت [الرقم/الاسم]"],
        usage: "أرسل (تشغيل بوت) في خاص BOT_MAKER555 لتشغيل بوتك",
        permission: "everyone",
        permissionLabel: "مالك البوت عبر خاص BOT_MAKER555",
        channel: "bot_maker_dm",
        description: "تشغيل البوت الشخصي الخاص بالمستخدم مباشرة عبر الرسائل الخاصة مع BOT_MAKER555."
      },
      {
        id: "bot_maker_self_stop",
        command: "ايقاف بوت (في خاص BOT_MAKER555)",
        aliases: ["ايقاف بوت", "إيقاف بوت", "ايقاف البوت", "توقيف بوت", "وقف بوت"],
        usage: "أرسل (ايقاف بوت) في خاص BOT_MAKER555 لإيقاف بوتك",
        permission: "everyone",
        permissionLabel: "مالك البوت عبر خاص BOT_MAKER555",
        channel: "bot_maker_dm",
        description: "إيقاف البوت الشخصي ويبقى متوقفاً تماماً ولا يعمل إلا عند إرسال أمر تشغيل بوت."
      },
      {
        id: "bot_maker_self_change_room",
        command: "غرفة (id / url) (في خاص BOT_MAKER555)",
        aliases: ["غرفة [رابط/ID]", "غرفه [رابط/ID]", "تغيير غرفة [رابط/ID]"],
        usage: "غرفة https://high.rs/room?id=... أو غرفة [Room ID]",
        permission: "everyone",
        permissionLabel: "مالك البوت عبر خاص BOT_MAKER555",
        channel: "bot_maker_dm",
        description: "نقل بوتك الشخصي إلى غرفة جديدة فوراً وتحديث الغرفة المحفوظة في الموقع."
      },
      {
        id: "bot_maker_self_delete",
        command: "حذف بوت (في خاص BOT_MAKER555)",
        aliases: ["حذف بوت", "حذف البوت", "ازالة بوت", "مسح بوت"],
        usage: "أرسل (حذف بوت) في خاص BOT_MAKER555 لإيقاف وحذف بوتك من الموقع",
        permission: "everyone",
        permissionLabel: "مالك البوت عبر خاص BOT_MAKER555",
        channel: "bot_maker_dm",
        description: "إيقاف البوت الشخصي وحذفه مباشرة ونهائياً من الموقع."
      }
    ]
  }
];

export function buildBotCommandsExport(): BotCommandsExportSchema {
  const totalCommands = BOT_COMMAND_CATEGORIES.reduce(
    (sum, category) => sum + category.commands.length,
    0
  );
  return {
    botEngine: "Highrise Bot Engine",
    version: "2.2",
    format: "json",
    totalCategories: BOT_COMMAND_CATEGORIES.length,
    totalCommands,
    categories: BOT_COMMAND_CATEGORIES
  };
}
