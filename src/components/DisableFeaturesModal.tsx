import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, Search, Power, ShieldAlert, CheckCircle2, AlertCircle, 
  Sparkles, Gamepad2, Shield, Cog, Crown, Music, RefreshCw, 
  Layers, Check, Filter, VolumeX, Volume2, Info, ArrowDownAZ,
  Zap, Eye, ToggleLeft, ToggleRight
} from 'lucide-react';
import { Bot } from '../types';

export interface BotFeatureItem {
  id: string;
  title: string;
  category: 'general' | 'games' | 'admin' | 'automation' | 'owner';
  categoryName: string;
  categoryBadgeBg: string;
  commands: string[];
  description: string;
}

export const ALL_BOT_FEATURES_CATALOG: BotFeatureItem[] = [
  // 💃 GENERAL (عامة ورقص)
  { id: "dance", title: "أوامر الرقص الفردي والتكرار الحركي", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["1-100", "loop", "توقف", "0"], description: "تشغيل أوامر الرقص بالأرقام الفردية والتكرار الحركي المستمر وإيقاف الرقص بالصفر." },
  { id: "duet_dance", title: "الرقص الثنائي والعناق والتفاعل المزدوج", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["[رقم] @شخص", "دويتو", "عناق", "حضن"], description: "الرقص التفاعلي المزدوج بين لاعبين ومؤثرات العناق والاحتضان." },
  { id: "elevator", title: "المصعد واستعراض الطوابق المحفوظة", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["مصعد", "المصعد", "طوابق"], description: "استعراض دليل وشاشة الطوابق المحفوظة والنقاط الهامة بالغرفة." },
  { id: "warp_teleport", title: "السفر والانتقال الفوري للطوابق", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["[اسم النقطة]", "سفر", "انتقال"], description: "القفز والانتقال المباشر للنقاط الجغرافية والطوابق المحددة." },
  { id: "bot_walk", title: "الحركة والتجول العشوائي للبوت", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["تمشى", "توقف مشي"], description: "تفعيل حركة وتجول البوت التلقائي داخل مساحة الغرفة." },
  { id: "visual_fx", title: "تأثيرات وأضواء الشات البصرية", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["تأثيرات", "تأثيرات_البصرية"], description: "إطلاق المفرقعات الملونة والأضواء الاستعراضية بالغرفة." },
  { id: "my_location", title: "استعراض إحداثيات الموقع الحالي", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["!موقع", "موقعي"], description: "إظهار الإحداثيات الدقيقة لموقع وقوف الشخص X, Y, Z." },
  { id: "ping_test", title: "اختبار سرعة السيرفر والبوت", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["!اختبار", "اختبار"], description: "فحص قياس سرعة استجابة البوت ومستويات البنج والذاكرة." },
  { id: "time_makkah", title: "عرض التوقيت المكّي والوقت", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["توقيت", "الوقت", "ساعة"], description: "عرض الساعة والتوقيت المحلي الحقيقي بمدينة مكة المكرمة." },
  { id: "player_count", title: "عرض عدد وقائمة اللاعبين المتواجدين", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["العدد", "اللاعبين"], description: "استعراض عدد الحاضرين وقائمة أسماء المتواجدين حالياً." },
  { id: "help_menu", title: "دليل الأوامر والشرح (!help)", category: "general", categoryName: "عامة ورقص 💃", categoryBadgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/30", commands: ["الاوامر", "!help", "أوامر"], description: "عرض قائمة وقواعد أوامر البوت المنظمة بالشات." },

  // 🎮 GAMES & ENTERTAINMENT (ألعاب وتسلية)
  { id: "trivia_game", title: "مسابقة الأسئلة والثقافة العامة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["اسئلة", "ابدأ", "ستوب"], description: "طرح أسئلة الثقافة العامة وتتبع الإجابات واختيار المستوى (سهل/متوسط/صعب)." },
  { id: "xo_game", title: "لعبة اكس او (Tic-Tac-Toe)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["اكس او بوت", "اكس او @شخص", "توقف xo"], description: "لعبة إكس أو التفاعلية ضد البوت أو ضد لاعب آخر عبر إحداثيات 1-9." },
  { id: "rock_paper", title: "لعبة حجر ورقة مقص (RPS)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حجر ورقة مقص بوت", "حجر ورقة مقص @شخص", "توقف حجر"], description: "منافسة البوت أو الحضور في لعبة حجر ورقة مقص بالشات والهمس." },
  { id: "guess_number", title: "لعبة تخمين الرقم السري (1-100)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["تخمين [الرقم]"], description: "توليد رقم سري وإعطاء تلميحات بالزيادة أو النقصان حتى اكتشافه." },
  { id: "typing_speed", title: "تحدي سرعة الكتابة بالشات", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["سرعة كتابة"], description: "عرض جملة سريعة واحتساب أسرع لاعب يكتبها بالشات بدقة." },
  { id: "word_scramble", title: "ترتيب الحروف المبعثرة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["ترتيب الحروف"], description: "تفكيك أحرف كلمة عربية واكتشاف الكلمة الصحيحة قبل الآخرين." },
  { id: "complete_proverb", title: "مسابقة أكمل المثل الشعبي", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["مثل", "أكمل المثل"], description: "طرح بداية مثل عربي معروف وتخمين تكملته الصحيحة." },
  { id: "true_false", title: "مسابقة صح أم خطأ السريعة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["صح", "خطأ"], description: "معلومات عامة وسريعة للإجابة بصح أو خطأ وحصد النقاط." },
  { id: "hot_seat", title: "لعبة كرسي الاعتراف والأسئلة الحرجة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["اعتراف", "كرسي الاعتراف"], description: "توجيه أسئلة صريحة ومحرجة للشخص الجالس على كرسي الاعتراف." },
  { id: "who_is_it", title: "لعبة من هو الشخص؟ (الألغاز)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["من هو", "منهو"], description: "وصف شخصية تاريخية أو خيالية وتخمين اسمها من الوصف." },
  { id: "emoji_search", title: "مسابقة البحث عن الإيموجي", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["ايموجي"], description: "عرض لغز إيموجيات وتخمين المعنى أو المثل المشفر بها." },
  { id: "math_challenge", title: "تحدي الحساب والمعادلات الرياضية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["احسب", "رياضيات"], description: "طرح معادلات حسابية وسرعة إيجاد الناتج الصحيح." },
  { id: "truth_or_dare", title: "لعبة حقيقة أو تحدي التفاعلية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حقيقة", "تحدي"], description: "المنافسة الممتعة بين خياري قول الحقيقة أو تنفيذ التحدي." },
  { id: "bomb_game", title: "لعبة القنبلة الموقوتة وتفكيك الأسلاك", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["قنبلة", "فك القنبلة"], description: "تمرير القنبلة قبل انفجارها ومحاولة قطع السلك الصحيح." },
  { id: "king_of_room", title: "مسابقة تتويج ملك الغرفة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["ملك الغرفة", "ملك"], description: "منافسات وتحديات لتتويج الفائز كملك للغرفة وامتلاك صلاحيات رمزية." },
  { id: "guess_color", title: "لعبة تخمين اللون السري", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["خمن اللون", "لون"], description: "اختيار لون سري ومحاولة اكتشافه من بين الخيارات المتاحة." },
  { id: "word_letter", title: "لعبة كلمات تبدأ بحرف محدد", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["كلمات", "كلمة"], description: "توليد حرف عشوائي وتحدي المتواجدين بإيجاد كلمات تبدأ به." },
  { id: "party_dance_events", title: "فعاليات الرقص الكبرى والكراسي الموسيقية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حفلة_رقص", "كراسي_موسيقية", "معركة_الرقص"], description: "إطلاق حفلات رقص شاملة ولعبة الكراسي الموسيقية الحماسية." },
  { id: "wyr_game", title: "لعبة لو خيروك الكوميدية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["لو خيروك"], description: "المفاضلة والاختيار الصعب بين موقفين كوميديين بالشات." },
  { id: "jokes", title: "النكات والألغاز الضاحكة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["نكتة", "نكت"], description: "إلقاء نكات طريفة وألغاز كوميدية لطيفة بالشات العامة." },
  { id: "dice", title: "رمي زهر النرد العشوائي", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["نرد"], description: "رمي النرد العشوائي وإخراج النتيجة من 1 إلى 6." },
  { id: "story", title: "أداة تأليف وسرد القصص المضحكة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["قصة"], description: "حكاية وتأليف قصص مضحكة مخصصة بالمنشن." },
  { id: "poetry", title: "أبيات الشعر والقصائد الفصيحة", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["شعر"], description: "إلقاء واستعراض أبيات شعرية معبرة وفصيحة." },
  { id: "wisdom", title: "الحكم والأمثال والمواعظ العربية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حكمة"], description: "عرض أقوال وحكم ومواعظ عربية عريقة." },
  { id: "fortune_luck", title: "نسب الحظ والجمال والطول التخيلية", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حظي", "جمالي", "طولي"], description: "حساب نسبة الحظ والجمال والطول التخيلية بالأرقام." },
  { id: "love_calculator", title: "مقياس الحب والقلب الكوميدي", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["حب @شخص", "قلب @شخص"], description: "قياس نسبة المحبة والتوافق بين شخصين بالشات." },
  { id: "slap_slay", title: "مؤثرات الأفعال (كف/كفوف/ضرب/صاعقة/قتل)", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["كف", "كفوف", "اضرب", "صاعقة", "اقتل"], description: "تنفيذ أفعال كوميدية ومؤثرات ضاحكة أو رقصات كفوف متتالية على اللاعب المستهدف." },
  { id: "diaries", title: "نظام المذكرات الشخصية للاعبين", category: "games", categoryName: "ألعاب وتسلية 🎮", categoryBadgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", commands: ["مذكراتي", "أضف مذكرة", "احذف مذكرة"], description: "تخزين واستعراض الملاحظات والمذكرات الشخصية بحساب اللاعب." },

  // 🛡️ ADMIN & PROTECTION (إشراف وحماية)
  { id: "pull_teleport", title: "سحب وجلب واستدعاء اللاعبين وتوجه البوت", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["سحب", "اجلب", "انتقل", "هات", "تبديل", "توجه"], description: "سحب وجلب أي لاعب لموقعك أو الانتقال إليه أو توجه البوت لموقعه فوراً." },
  { id: "kick_ban_mute", title: "أوامر الطرد والحظر والكتم والسجن", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["طرد", "حظر", "كتم", "سجن"], description: "تطبيق عقوبات الطرد والحظر والكتم على المخالفين." },
  { id: "jail_punish", title: "أمر عاقب وسجن الرقص الإجباري", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["عاقب", "تحرير", "حرر"], description: "نقل اللاعب لزنزانة العقاب وإجباره على الرقص المستمر." },
  { id: "sky_jail_2", title: "سجن الفضاء وتثبيت الكاميرا", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["سجن 2"], description: "رفع الشخص لأعلى نقطة بالسماء وقفل زاوية رؤيته." },
  { id: "sky_jail_3", title: "سجن أقصى السماء (Y=999999) والتثبيت الجوي", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["سجن 3"], description: "رفع الشخص لارتفاع شاهق وتجميد حركته لمنع السكرول أو التجول." },
  { id: "vip_floor", title: "منطقة وطابق الـ VIP المحمي", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["تعيين نقطة vip", "ذهاب vip"], description: "تحديد وطرد الدخلاء غير المصرح لهم من طابق الـ VIP." },
  { id: "super_protection", title: "الحماية القصوى وإتاحة الأوامر للأدمن", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["حماية_قصوى", "لا_حماية", "اتاحة اوامر"], description: "منع السحب أو الطرد أو التحكم بالنظام ضد الأشخاص المحميين." },
  { id: "save_warp_point", title: "حفظ وتعيين طوابق المصعد بالشات", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["هنا", "مسح"], description: "إضافة أو تعديل نقاط انتقال المصعد بالطوابق مباشرة بالشات." },
  { id: "room_announcement", title: "الإعلان الإداري الملفت وبث الرسائل", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["اعلان [النص]"], description: "بث إعلان إداري ممتد وملفت لجميع المتواجدين ورسائل دورية." },
  { id: "whisper_repeat", title: "تكرار الكلام والهمس الإداري", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["كرر", "توقف كرر", "تحدث"], description: "جعل البوت يكرر الهمس الصادر من المشرف بالشات." },
  { id: "group_actions", title: "المؤثرات الجماعية (حب/كف/انفجار)", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["حب جماعي", "كف جماعي", "انفجار"], description: "تطبيق الأفعال والمؤثرات الضخمة على كافة الموجودين بالغرفة." },
  { id: "follow_player", title: "تتبع وملاحقة اللاعبين في الغرفة", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["اتبعني", "لا تتبعني"], description: "جعل البوت يرافق ويمشي خلف الشخص المنسق له." },
  { id: "mass_dance_stop", title: "ترقيص وإيقاف حركة الجميع فوراً", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["رقصوا", "كفوا", "تسسوا"], description: "إجبار كافة الحضور على الرقص أو إيقاف حركتهم فوراً." },
  { id: "silent_mode", title: "الوضع الصامت العام للبوت", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["وضع صامت", "لا وضع صامت"], description: "كتم ردود البوت في الشات العامة لتجنب الإزعاج." },
  { id: "room_code_lock", title: "قفل الغرفة بكود مرور سري", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["كود_الغرفة"], description: "تجميد حركة القادمين حتى إدخال رمز المرور بالخاص." },
  { id: "dimension_movement", title: "تحريكات الارتفاع والأبعاد الهوائية", category: "admin", categoryName: "إشراف وحماية 🛡️", categoryBadgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", commands: ["صعود", "تحت", "يمين", "يسار"], description: "رفع وتعديل موقع وقوف المشرف في أبعاد الهواء." },

  // ⚙️ AUTOMATION (تلقائية وأنظمة)
  { id: "welcome_service", title: "نظام الترحيب التلقائي بالأعضاء", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["ترحيب تلقائي"], description: "إرسال عبارات الترحيب الملونة فور دخول أي شخص القاعة." },
  { id: "goodbye_service", title: "نظام التوديع التلقائي عند الخروج", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["توديع تلقائي"], description: "إرسال رسائل توديع لطيفة عند مغادرة اللاعب للغرفة." },
  { id: "auto_kick_service", title: "أداة الطرد التلقائي للمزعجين والمحظورين", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["طرد تلقائي", "!طرد_تلقائي"], description: "طرد الأشخاص المحظورين تلقائياً عند دخولهم دون تدخل بشري." },
  { id: "fetch_shortcuts_service", title: "أداة اختصارات أمر (اجلب/سحب) للأسماء", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["اختصارات اجلب"], description: "جلب وسحب الأشخاص بمجرد كتابة اسمهم المختصر بالشات." },
  { id: "radio_music_service", title: "تشغيل أداة الراديو وبث الصوتيات", category: "automation", categoryName: "تلقائية وأنظمة ⚙️", categoryBadgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30", commands: ["تشغيل راديو", "توقف راديو"], description: "بث مقطوعات الأثير والموسيقى الهادئة بالغرفة." },

  // 👑 OWNER (المالك والمطور)
  { id: "enable_disable_bot", title: "تفعيل وتعطيل البوت بالكامل بالشات", category: "owner", categoryName: "المالك والمطور 👑", categoryBadgeBg: "bg-rose-500/20 text-rose-300 border-rose-500/30", commands: ["تفعيل البوت", "تعطيل البوت"], description: "إيقاف أو تفعيل استجابة البوت بالكامل مؤقتاً بأمر من المالك." },
  { id: "freeze_bot", title: "تثبيت موقع البوت وحركته بالشات", category: "owner", categoryName: "المالك والمطور 👑", categoryBadgeBg: "bg-rose-500/20 text-rose-300 border-rose-500/30", commands: ["تثبيت البوت", "إلغاء التثبيت"], description: "تثبيت موقع البوت ومنع حركته أو سحبه من قِبل الآخرين." }
];

interface DisableFeaturesModalProps {
  bot: Bot;
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  initialDisabledMap?: Record<string, boolean>;
  onSaveSuccess?: (updatedMap: Record<string, boolean>) => void;
}

export const DisableFeaturesModal: React.FC<DisableFeaturesModalProps> = ({
  bot,
  isOpen,
  onClose,
  showToast,
  initialDisabledMap = {},
  onSaveSuccess
}) => {
  const [disabledMap, setDisabledMap] = useState<Record<string, boolean>>(initialDisabledMap);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const saveDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // جلب أحدث إعدادات الميزات المحفوظة على السيرفر فور فتح الواجهة
  useEffect(() => {
    if (!isOpen || !bot.id) return;
    let isMounted = true;
    const fetchLatest = async () => {
      try {
        const res = await fetch(`/api/bots/${bot.id}/data`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted) {
            let map: Record<string, boolean> = {};
            if (Array.isArray(data.disabled_features)) {
              data.disabled_features.forEach((k: string) => { map[k] = true; });
            } else if (data.disabled_features && typeof data.disabled_features === 'object') {
              map = { ...data.disabled_features };
            }
            setDisabledMap(map);
          }
        }
      } catch (err) {
        console.error("Error fetching disabled features:", err);
      }
    };
    fetchLatest();
    return () => { 
      isMounted = false;
      if (saveDebounceTimerRef.current) {
        clearTimeout(saveDebounceTimerRef.current);
      }
    };
  }, [isOpen, bot.id]);

  // إحصائيات الميزات
  const totalFeatures = ALL_BOT_FEATURES_CATALOG.length;
  const disabledCount = useMemo(() => {
    return ALL_BOT_FEATURES_CATALOG.filter(f => !!disabledMap[f.id]).length;
  }, [disabledMap]);
  const enabledCount = totalFeatures - disabledCount;

  // تصفية وبحث الميزات
  const filteredFeatures = useMemo(() => {
    return ALL_BOT_FEATURES_CATALOG.filter(f => {
      // تصفية حسب التصنيف
      if (activeCategory !== 'all' && f.category !== activeCategory) {
        return false;
      }
      // تصفية حسب الحالة (مفعلة / موقوفة)
      const isDisabled = !!disabledMap[f.id];
      if (statusFilter === 'enabled' && isDisabled) return false;
      if (statusFilter === 'disabled' && !isDisabled) return false;

      // تصفية حسب نص البحث
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inTitle = f.title.toLowerCase().includes(q);
        const inDesc = f.description.toLowerCase().includes(q);
        const inCat = f.categoryName.toLowerCase().includes(q);
        const inCmds = f.commands.some(c => c.toLowerCase().includes(q));
        return inTitle || inDesc || inCat || inCmds;
      }

      return true;
    });
  }, [activeCategory, statusFilter, searchQuery, disabledMap]);

  // حفظ الإعدادات على الخادم وتطبيقها فورياً
  const handleSave = async (overrideMap?: Record<string, boolean>, isSilentAutoSave: boolean = false) => {
    if (saveDebounceTimerRef.current) {
      clearTimeout(saveDebounceTimerRef.current);
      saveDebounceTimerRef.current = null;
    }

    setIsSaving(true);
    const mapToSave = overrideMap !== undefined ? overrideMap : disabledMap;
    try {
      const res = await fetch(`/api/bots/${bot.id}/data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disabled_features: mapToSave })
      });

      if (res.ok) {
        setDisabledMap(mapToSave);
        if (onSaveSuccess) onSaveSuccess(mapToSave);
        setLastSavedTime(new Date().toLocaleTimeString('ar-SA'));
        if (!isSilentAutoSave) {
          showToast("✅ تم حفظ إعدادات إيقاف وتفعيل الميزات وتطبيق الوضع الصامت فورياً على البوت بنجاح!", "success");
        }
      } else {
        showToast("❌ حدث خطأ أثناء حفظ إعدادات الميزات على السيرفر", "error");
      }
    } catch (e) {
      showToast("❌ تعذر الاتصال بالخادم لحفظ الإعدادات", "error");
    } finally {
      setIsSaving(false);
    }
  };

  // جدولة الحفظ التلقائي في الخلفية مع استجابة فورية للواجهة (Debounced Auto-Save)
  const scheduleDebouncedSave = (newMap: Record<string, boolean>) => {
    if (saveDebounceTimerRef.current) {
      clearTimeout(saveDebounceTimerRef.current);
    }
    saveDebounceTimerRef.current = setTimeout(() => {
      handleSave(newMap, true);
    }, 450);
  };

  // تبديل حالة ميزة فردية مع استجابة فورية وحفظ تلقائي
  const toggleFeature = (featureId: string) => {
    setDisabledMap(prev => {
      const next = { ...prev };
      if (next[featureId]) {
        delete next[featureId];
      } else {
        next[featureId] = true;
      }
      scheduleDebouncedSave(next);
      return next;
    });
  };

  // تفعيل كافة الميزات
  const handleEnableAll = () => {
    const emptyMap: Record<string, boolean> = {};
    setDisabledMap(emptyMap);
    handleSave(emptyMap, false);
  };

  // إيقاف كافة الميزات (وضع صامت كامل)
  const handleDisableAll = () => {
    const allDisabled: Record<string, boolean> = {};
    ALL_BOT_FEATURES_CATALOG.forEach(f => {
      allDisabled[f.id] = true;
    });
    setDisabledMap(allDisabled);
    handleSave(allDisabled, false);
  };

  // إيقاف تصنيف معين
  const handleDisableCategory = (cat: string) => {
    setDisabledMap(prev => {
      const updated = { ...prev };
      ALL_BOT_FEATURES_CATALOG.filter(f => f.category === cat).forEach(f => {
        updated[f.id] = true;
      });
      handleSave(updated, false);
      return updated;
    });
  };

  // تفعيل تصنيف معين
  const handleEnableCategory = (cat: string) => {
    setDisabledMap(prev => {
      const updated = { ...prev };
      ALL_BOT_FEATURES_CATALOG.filter(f => f.category === cat).forEach(f => {
        delete updated[f.id];
      });
      handleSave(updated, false);
      return updated;
    });
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 text-right overflow-y-auto" 
      dir="rtl"
    >
      {/* Modal Dialog Container with explicit fixed flex-col & height bounds */}
      <div 
        className="relative w-full max-w-5xl h-[92vh] max-h-[92vh] flex flex-col bg-zinc-950 border border-zinc-800/90 rounded-2xl shadow-2xl shadow-black/90 overflow-hidden my-auto"
      >
        {/* Modal Top Header (Fixed shrink-0) */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-zinc-800/80 bg-zinc-900/95 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-500/20 border border-rose-500/40 rounded-xl text-rose-400 shadow-inner shrink-0">
              <Power className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white tracking-wide">
                  أداة توقيف وتعطيل ميزات وأوامر البوت
                </h2>
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700/60">
                  {bot.name || bot.realName || "البوت"}
                </span>
                <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${
                  bot.status === 'Running' 
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                    : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                }`}>
                  {bot.status === 'Running' ? 'متصل ونشط 🟢' : 'متوقف ⚪'}
                </span>
                {lastSavedTime && (
                  <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-emerald-400 font-mono bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-800/60">
                    <Zap className="w-3 h-3" /> تم الحفظ: {lastSavedTime}
                  </span>
                )}
                {isSaving && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 font-bold bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-700/60 animate-pulse">
                    <RefreshCw className="w-3 h-3 animate-spin" /> جاري الحفظ والتطبيق...
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-zinc-400 mt-0.5 leading-relaxed line-clamp-1 sm:line-clamp-none">
                تحكم فوري ودقيق في تشغيل أو إيقاف أي ميزة أو أمر. عند إيقاف أي ميزة، يتم تفعيل <span className="text-rose-300 font-bold">الوضع الصامت التام (Silent Mode)</span> ولن يستجيب البوت لأي أمر يخصها حتى تعيد تفعيلها.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Quick Header Save Button */}
            <button
              onClick={() => handleSave()}
              disabled={isSaving}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-black rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-50"
              title="حفظ وتطبيق التغييرات فورياً على البوت"
            >
              {isSaving ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Power className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">حفظ وتطبيق الآن</span>
              <span className="sm:hidden">حفظ</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800/80 rounded-xl transition-colors cursor-pointer"
              title="إغلاق النافذة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Counters & Quick Action Bar (Fixed shrink-0) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 bg-zinc-900/60 border-b border-zinc-800/80 shrink-0">
          <div className="flex items-center justify-between p-2 rounded-xl bg-zinc-900/90 border border-zinc-800">
            <span className="text-xs text-zinc-400 font-medium">إجمالي الميزات:</span>
            <span className="text-sm font-black text-white px-2 py-0.5 bg-zinc-800 rounded-lg">{totalFeatures}</span>
          </div>
          <div className="flex items-center justify-between p-2 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
            <span className="text-xs text-emerald-300 font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              المفعلة (نشطة):
            </span>
            <span className="text-sm font-black text-emerald-300 px-2 py-0.5 bg-emerald-500/20 rounded-lg">{enabledCount}</span>
          </div>
          <div className="flex items-center justify-between p-2 rounded-xl bg-rose-950/20 border border-rose-500/30">
            <span className="text-xs text-rose-300 font-medium flex items-center gap-1.5">
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              الموقوفة (صامتة):
            </span>
            <span className="text-sm font-black text-rose-300 px-2 py-0.5 bg-rose-500/20 rounded-lg">{disabledCount}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleEnableAll}
              className="flex-1 py-2 px-2 text-xs font-bold rounded-xl bg-emerald-600/25 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/40 transition-all text-center cursor-pointer shadow-sm active:scale-95"
              title="تفعيل جميع الميزات والأوامر بنقرة واحدة"
            >
              تفعيل الكل ⚡
            </button>
            <button
              onClick={handleDisableAll}
              className="flex-1 py-2 px-2 text-xs font-bold rounded-xl bg-rose-600/25 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 transition-all text-center cursor-pointer shadow-sm active:scale-95"
              title="توقيف جميع الميزات (وضع صامت كامل للبوت)"
            >
              كتم الكل 🛑
            </button>
          </div>
        </div>

        {/* Search, Filter Tabs & Category Controls (Fixed shrink-0) */}
        <div className="p-3 border-b border-zinc-800/80 bg-zinc-900/40 flex flex-col gap-2.5 shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" />
              <input
                type="text"
                placeholder="ابحث باسم الميزة، أو الأمر (مثال: سحب، رقص، كف، اسئلة، طرد)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-3 pr-9 py-2 text-xs rounded-xl bg-zinc-900 border border-zinc-700/80 text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500/60 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Status Filter Toggles */}
            <div className="flex items-center gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800 shrink-0">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-zinc-800 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                الكل ({totalFeatures})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('enabled')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  statusFilter === 'enabled'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                    : 'text-zinc-400 hover:text-emerald-400'
                }`}
              >
                المفعلة ({enabledCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('disabled')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  statusFilter === 'disabled'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm'
                    : 'text-zinc-400 hover:text-rose-400'
                }`}
              >
                الموقوفة ({disabledCount})
              </button>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-zinc-800">
            {[
              { id: 'all', label: 'كافة التصنيفات', icon: Layers },
              { id: 'general', label: 'عامة ورقص 💃', icon: Sparkles },
              { id: 'games', label: 'ألعاب وتسلية 🎮', icon: Gamepad2 },
              { id: 'admin', label: 'إشراف وحماية 🛡️', icon: Shield },
              { id: 'automation', label: 'تلقائية وأنظمة ⚙️', icon: Cog },
              { id: 'owner', label: 'المالك والمطور 👑', icon: Crown },
            ].map(tab => {
              const Icon = tab.icon;
              const isSelected = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25 border border-rose-400/50'
                      : 'bg-zinc-900/80 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}

            {/* Category Quick Action Buttons */}
            {activeCategory !== 'all' && (
              <div className="flex items-center gap-1 mr-auto shrink-0">
                <button
                  type="button"
                  onClick={() => handleEnableCategory(activeCategory)}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-colors whitespace-nowrap cursor-pointer active:scale-95"
                  title="تفعيل جميع ميزات هذا التصنيف"
                >
                  تفعيل التصنيف ⚡
                </button>
                <button
                  type="button"
                  onClick={() => handleDisableCategory(activeCategory)}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 transition-colors whitespace-nowrap cursor-pointer active:scale-95"
                  title="توقيف جميع ميزات هذا التصنيف"
                >
                  إيقاف التصنيف 🛑
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Feature Cards Grid (Scrollable: flex-1 min-h-0 overflow-y-auto ensures robust scrolling!) */}
        <div 
          className="flex-1 min-h-0 overflow-y-auto overscroll-y-auto p-4 space-y-3 scrollbar-thin scrollbar-thumb-zinc-600 scrollbar-track-zinc-900/50 touch-pan-y"
        >
          {filteredFeatures.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-500 gap-2">
              <Search className="w-10 h-10 opacity-30 text-zinc-400" />
              <p className="text-sm font-bold text-zinc-400">لم يتم العثور على ميزات تطابق البحث المحدد</p>
              <button
                onClick={() => { setSearchQuery(""); setActiveCategory("all"); setStatusFilter("all"); }}
                className="text-xs text-rose-400 hover:underline mt-1 cursor-pointer"
              >
                إعادة ضبط خيارات البحث
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredFeatures.map(item => {
                const isDisabled = !!disabledMap[item.id];
                return (
                  <div
                    key={item.id}
                    onClick={() => toggleFeature(item.id)}
                    className={`relative p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between active:scale-[0.99] ${
                      isDisabled
                        ? 'bg-rose-950/25 border-rose-500/60 hover:border-rose-400 hover:bg-rose-950/35 shadow-md shadow-rose-950/25'
                        : 'bg-zinc-900/70 border-zinc-800/90 hover:border-zinc-700 hover:bg-zinc-900 shadow-sm'
                    }`}
                  >
                    <div>
                      {/* Top Row: Category Badge & Status Pill & Switch */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className={`px-2 py-0.5 text-[11px] font-bold rounded-lg border ${item.categoryBadgeBg}`}>
                          {item.categoryName}
                        </span>

                        <div className="flex items-center gap-2">
                          {/* Action Button: تشغيل / إيقاف */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFeature(item.id);
                            }}
                            className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                              isDisabled
                                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40 shadow-sm'
                                : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border-rose-500/40'
                            }`}
                          >
                            {isDisabled ? "تشغيل وتفعيل ⚡" : "إيقاف (صامت) 🛑"}
                          </button>

                          {/* Interactive Toggle Switch */}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={!isDisabled}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFeature(item.id);
                            }}
                            className={`w-12 h-6 rounded-full transition-colors relative flex items-center px-0.5 cursor-pointer shrink-0 ${
                              isDisabled ? 'bg-zinc-700 justify-start' : 'bg-emerald-600 justify-end'
                            }`}
                            title={isDisabled ? "الميزة موقوفة (صامتة). اضغط للتفعيل وتشغيلها." : "الميزة مفعلة. اضغط لإيقافها (وضع صامت)."}
                          >
                            <div className="w-5 h-5 rounded-full bg-white shadow-md transform transition-transform" />
                          </button>
                        </div>
                      </div>

                      {/* Title & Description */}
                      <h3 className={`text-sm font-black mb-1 flex items-center gap-1.5 ${isDisabled ? 'text-rose-200 line-through decoration-rose-500/60' : 'text-white'}`}>
                        {isDisabled ? (
                          <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : (
                          <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        {item.title}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed mb-3">
                        {item.description}
                      </p>
                    </div>

                    {/* Bottom: Commands Keywords Tags */}
                    <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-bold text-zinc-500 ml-1">الأوامر:</span>
                      {item.commands.map((cmd, cIdx) => (
                        <span 
                          key={cIdx}
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md border ${
                            isDisabled 
                              ? 'bg-rose-950/40 text-rose-300 border-rose-900/60' 
                              : 'bg-zinc-800/90 text-zinc-300 border-zinc-700/60'
                          }`}
                        >
                          {cmd}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Bottom Sticky Footer (Fixed shrink-0) */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-zinc-800/80 bg-zinc-900/95 shrink-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Info className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              يتم حفظ التغييرات وتطبيقها فورياً على البوت بالذاكرة <span className="text-white font-bold">دون فصل البوت من الغرفة</span>.
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2 text-xs font-bold rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              إغلاق
            </button>
            <button
              onClick={() => handleSave()}
              disabled={isSaving}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-black rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>جاري الحفظ والتطبيق...</span>
                </>
              ) : (
                <>
                  <Power className="w-4 h-4" />
                  <span>حفظ وتطبيق التغييرات الآن</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
