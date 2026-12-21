const paths = {

  "mathTalk": [
    "رياضيات لأسبوع",
    "Math for a week",
    "المناقشات الدراسية|Study discussions",
    "المرحلة الأولى|Stage 1",
    "نقاش جديد|New discussion",
    "الرياضيات|Math",
    "مراجعة التكامل|Integration review",
    "٧ أيام|7 days",
    "مفتوح|Open",
    "نشر وتثبيت|Publish and pin"
  ],
  "bioTalk": [
    "بايولوجي دائم",
    "Permanent biology topic",
    "نقاش جديد|New discussion",
    "البايولوجي|Biology",
    "أسئلة وملخصات الخلية|Cell questions and summaries",
    "دائم|Permanent",
    "نشر وتثبيت|Publish and pin",
    "ملخص|Summary",
    "ملف المادة|Course file",
    "إرسال|Send",
    "تمييز|Feature"
  ],
  "joinTalk": [
    "اسأل وجاوب",
    "Ask and reply",
    "المناقشات الدراسية|Study discussions",
    "مراجعة التكامل|Integration review",
    "سؤال|Question",
    "صورة|Image",
    "إرسال|Send",
    "رد|Reply",
    "إرسال|Send"
  ],
  "manageTalk": [
    "إدارة النقاش والأرشيف",
    "Manage and archive",
    "للقراءة فقط|Read only",
    "أرشفة|Archive",
    "الأرشيف|Archive list",
    "مراجعة التكامل|Integration review",
    "مدة مخصصة|Custom duration",
    "إعادة فتح|Reopen"
  ]
,
  periods:['تبديل الدراسة','Switch period','الدراسة الصباحية|Morning','القائمة الجانبية|Sidebar','تبديل الدراسة|Switch period','الدراسة المسائية|Evening'],
  catchup: [
    'شنو فاتني؟',
    'What did I miss?',
    'يومي|My day',
    'شنو فاتني؟|What did I miss?',
    'ملف الدوائر|Circuits file',
    'راجعت الإضافات|Mark additions reviewed',
  ],
  progress: [
    'الإنجاز والمفضلة',
    'Completion and favorites',
    'البحث والمفضلة|Search & favorites',
    'أنجزت|Mark done',
    '☆|☆',
    'المفضلة|Favorites',
    'تمّت|Done',
  ],
  prepare: [
    'أنقذني قبل الامتحان',
    'Exam rescue',
    'حقيبة الامتحان|Exam pack',
    'الديناميك|Dynamics',
    'أنقذني قبل الامتحان|Exam rescue',
    '20 د|20 min',
    'راجع سؤالاً|Review a question',
  ],
  map: [
    'خريطة نقاط الضعف',
    'Weak areas by file',
    'حقيبة الامتحان|Exam pack',
    'خريطة نقاط الضعف حسب الملف|Weak areas by file',
    'محاضرة 2 · 3|Lecture 2 · 3',
  ],
  catch: [
    'دفتر أخطائي',
    'My mistakes',
    'حقيبة الامتحان|Exam pack',
    'دفتر أخطائي|Mistakes',
    'سؤال قانون أوم|Ohm’s law question',
  ],
  ride: [
    'وضع المشوار',
    'Commute mode',
    'حقيبة الامتحان|Exam pack',
    'وضع المشوار|Commute mode',
    'استمع · الدوائر|Listen · Circuits',
    'إيقاف|Stop',
  ],
  before: [
    'المحاضرة السابقة',
    'Previous lecture',
    'البحث والمفضلة|Search & favorites',
    'الديناميك|Dynamics',
    'السابقة حسب الرفع|Previous upload',
  ],
  sanad: ['خيارات سَنَد', 'Sanad options', 'يومي|My day', 'سَنَد|Sanad', 'تفاعلي|Friendly', 'إيقاف|Off'],
  storage: [
    'حفظ المادة',
    'Save subject',
    'حقيبة الامتحان|Exam pack',
    'الدوائر|Circuits',
    'حفظ ملفات المادة أوفلاين|Save subject files offline',
  ],
  exportNotes: [
    'تصدير الملاحظات',
    'Export notes',
    'البحث والمفضلة|Search & favorites',
    'ملاحظاتي|Notes',
    'تصدير ملاحظات المواد المحددة|Export selected subject notes',
  ],
  backup: [
    'نسخة احتياطية شخصية',
    'Personal backup',
    'أدوات الطالب|Student tools',
    'نسخة احتياطية شخصية|Personal backup',
    'تنزيل النسخة|Download backup',
  ],
  units: [
    'تحويل الوحدات',
    'Unit conversion',
    'أدوات الطالب|Student tools',
    'تحويل الوحدات|Unit conversion',
    'القيمة · 5|Value · 5',
    'الوحدات|Units',
  ],
  signals: [
    'رسم الإشارات',
    'Signal plot',
    'أدوات الطالب|Student tools',
    'رسم الإشارات|Signal plot',
    'الدالة|Function',
    'السعة · 2|Amplitude · 2',
    'Hz · 50|Hz · 50',
  ],
  glossary: [
    'القاموس',
    'Glossary',
    'أدوات الطالب|Student tools',
    'قاموس هندسي وطبي|Engineering & medical glossary',
    'مصطلح عربي أو إنكليزي|Arabic or English term',
  ],
  backlog: [
    'حاسبة التراكم',
    'Backlog calculator',
    'أدوات الطالب|Student tools',
    'حاسبة التراكم|Backlog calculator',
    'عدد المحاضرات · 4|Lectures · 4',
    'دقائق لكل محاضرة · 30|Minutes each · 30',
    'دقائق يومياً · 60|Minutes per day · 60',
  ],
  devices: [
    'أجهزتي وجلساتي',
    'My devices & sessions',
    'محاضراتي|Lectures',
    'أجهزتي وجلساتي|My devices & sessions',
    'إنهاء الجلسة|End session',
    'تأكيد الإنهاء|Confirm end',
  ],
  dailyAudit: [
    'تقرير الأمان اليومي',
    'Daily security report',
    'إدارة المنصة|Platform management',
    'الأمان والتنبيهات|Security & alerts',
    'تقرير اليوم|Today’s report',
    'الاستهلاك وسجل الإدارة|Usage & admin activity',
  ],
  restore: [
    'استرجاع نسخة',
    'Restore backup',
    'أدوات الطالب|Student tools',
    'نسخة احتياطية شخصية|Personal backup',
    'استرجاع نسخة|Restore backup',
  ],
  weekly: [
    'تقرير الأسبوع',
    'Weekly report',
    'يومي|My day',
    'استعدادي والتراكم · تقرير الأسبوع|Readiness & backlog · weekly report',
    'الرياضيات|Math',
  ],
  sounds: ['نغمات الأدوات', 'Tool sounds', 'تشغيل الصوت|Enable sound', 'كتم الصوت|Mute'],
};
function lesson([ar, en, ...actions]: string[]) {
  return {
    name: [ar, en],
    finish: ['عاشت إيدك! هذا مثال وما غيّرنا شي.', 'Well done! No changes were made.'],
    steps: actions.map((label, i) => {
      const target = label.split('|');
      const other = actions[(i + 1) % actions.length].split('|');
      return {
        target,
        other,
        line: [
          (i ? 'هسّه اختار ' : 'حتى تجرّب «' + ar + '» اختار ') + target[0],
          (i ? 'Now select ' : 'To try ' + en + ', select ') + target[1],
        ],
      };
    }),
  };
}
export const actions = Object.fromEntries(Object.entries(paths).map(([k, v]) => [k, lesson(v)])) as Record<
  keyof typeof paths,
  ReturnType<typeof lesson>
>;
