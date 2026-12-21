import type {Topic} from './GuideTraining'
import {useState} from 'react'
import type { Lang } from '../types';
import { GuideDialog } from './GuideDialog';

type Localized = { ar: string; en: string };
type GuidePage = 'program' | 'courses' | 'schedule' | 'rooms' | 'announcements' | 'offline' | 'admin' | 'lecture' | 'login' | 'password' | 'chat' | 'desk';
const guides: Record<GuidePage, { title: Localized; steps: Localized[] }> = {
  desk: {
    title: {ar:'دليل أدوات الطالب',en:'Student tools guide'},
    steps:[{"ar":"بالوضع الافتراضي، من محاضراتي اختار يومي، امتحاناتي، تبليغاتي أو ساعدني يا سَنَد. متقدم يفتح باقي الأدوات. فتح مسار الدراسة من يومي يفعّل متقدم.","en":"On Lectures in default mode, choose My day, Exams, Notices or Help me, Sanad. Advanced shows all tools. Opening Study plan from My day enables Advanced."},
{"ar":"بدّل الدرس من «اختار الشرح» للتدريب مباشرة أو اضغط الدرس التالي عند النهاية. الأمثلة الجديدة تستخدم صوت الجهاز المحلي إن توفر. إغلاق الدليل يرجّعك لنفس التبويب. «أنهِ المثال وافتح» ينقلك للتبويب المقصود بدون حفظ المثال.","en":"Choose a lesson to practise directly or use Next lesson at the end. New examples use local device voices when available. Close the guide to return to your tab. Exit example and open goes to the relevant tab without saving the example."},
{"ar":"من يومي افتح «شنو فاتني؟» للملفات والتبليغات المضافة أو المعدّلة، واضغط «راجعت الإضافات» لتحديد بداية المراجعة الجاية على جهازك. بدّل سَنَد بين إيقاف ومختصر وتفاعلي للتشجيع المكتوب.","en":"My day → What did I miss? shows new or changed files and notices. Mark additions reviewed sets the next starting point on this device. Set Sanad to Off, Brief or Friendly for written hints."},
{"ar":"من حقيبة الامتحان اختار المادة وافتح خريطة نقاط الضعف. اضغط اسم الملف لمراجعته. «أنقذني قبل الامتحان» يقسّم الدقائق ويزيد وقت التصحيح عند وجود أخطاء. البطاقات المستحقة من دفتر أخطائي تجي أولاً.","en":"Choose a subject in Exam pack and open Weak areas by file. Select a file to review it. Exam rescue gives more time to correction when mistakes exist. Due mistake cards appear first."},
{"ar":"في الحقيبة افتح وضع المشوار واضغط استمع لملخّص محفوظ أو إيقاف. تحتاج صوت محلي بلغة الملخص. بالحقيبة والبحث «السابقة حسب الرفع» تفتح محاضرة أقدم بنفس المادة.","en":"In Exam pack open Commute mode and select Listen or Stop for saved summaries. You need a local voice in that language. In Search and Exam pack, Previous upload opens an earlier lecture in the subject."},

      {ar:'اختر «متقدم» ثم «يومي». في «ماذا أدرس اليوم؟» اختر وقتك. «ابدأ» يفتح أقدم ملف متبقٍّ، واسم المادة يفتح حقيبة الامتحان. «لاحقاً» يؤجل المادة لهذه الجلسة. «تشغيل الصوت» بجانب أدوات الطالب يفعّل نغمات الاختيار والمراجعة والمؤقت على هذا الجهاز. اضغط «كتم الصوت» لإيقافها.',en:'Choose Advanced → My day. Set your time under What should I study today? Start opens the oldest pending file. The subject opens Exam pack. Later skips it for this session. Enable sound beside Student tools for choice, review and timer tones on this device. Select Mute to stop.'},
      {ar:'اضغط «أنجزت» بجوار الملف في البحث أو الحقيبة. اضغط «تمّت» للتراجع. في «يومي» افتح «استعدادي والتراكم · تقرير الأسبوع» للمتبقي ونتائج المحاولات ودقائق المؤقت محلياً. لا يُحسب فتح الملف إنجازاً. الوقت المسجّل يشمل دقائق المؤقت المكتملة أثناء تشغيل التطبيق.',en:'Select Mark done next to a file in Search or Exam pack. Select Done to undo. My day → Readiness & backlog · weekly report shows remaining lectures, attempts and local timer minutes. Opening a file does not complete it. Only full timer minutes while the app runs count.'},
      {ar:'في «أدوات الطالب» افتح «الدوائر والقوانين والرموز» وغيّر القيم حسب الوحدات الظاهرة. «رسم الإشارات» يعرض ثانية واحدة. في «تقرير المختبر» اكتب العنوان والنتائج ثم اختر Word أو طباعة / حفظ PDF. المسوّدة محلية واحدة لكل حساب.',en:'Student tools → Circuits, formulas & symbols uses the displayed units. Signal plot shows one second. In Lab report enter your title and results, then choose Word or Print / Save PDF. One local draft per account.'},
      {ar:'في حقيبة الامتحان افتح «ليلة الامتحان» للملاحظات والصفحات المظللة وبطاقاتك. فعّل «دفتر القوانين فقط» لتصفية المقتطفات الخضراء. النسخة الشخصية تشمل المقتطفات ولا تشمل مسوّدة التقرير أو سجل الإنجاز.',en:'In Exam pack open Exam night for notes, highlighted pages and personal cards. Formula notebook only filters green excerpts. Personal backup includes excerpts but excludes the report draft and completion history.'},
      {ar:'افتح «حاسبة التراكم» وأدخل عدد المحاضرات، ومتوسط دقائق المحاضرة، والوقت اليومي المتاح. تحصل على الساعات الإجمالية والأيام المطلوبة بالتقريب لأعلى.',en:'In Backlog calculator enter lecture count, estimated minutes per lecture and daily minutes. Read total hours and days rounded up.'},
      {ar:'في «يومي» اختَر المرحلة والتاريخ من الحقلين المتجاورين. افتح «جلساتي وواجباتي» وأضف موعداً بتوقيت كربلاء المقدسة. اختر تاريخه لعرضه وتعديله أو تحديده كمنجز. السلة تسترجع مهام المرحلة. حصاد الأسبوع يحسب المهام المنجزة خلال سبعة أيام تنتهي بالتاريخ المختار.',en:'In My day choose Stage and Date side by side. In Sessions & tasks add a Karbala-time event. Select its date to edit or complete it. Trash restores tasks for this stage. The weekly count covers seven days ending on the selected date.'},
      {ar:'زر «تقويم» ينزّل ملف موعد. الصق الدعوة المنسوخة بنفسك في الدردشة إذا أردت مشاركة الموعد. ترتّب الخطة المواد حسب قرب الامتحان ثم الأخطاء والمراجعة المستحقة والتراكم. اضغط «راجع» واختر وقتك لتقسيمه بين القراءة والحل والتصحيح.',en:'Calendar downloads an event. Paste a copied invitation in chat to share it. The plan prioritizes exams, mistakes, due reviews and backlog. Select Review and pick a duration to split between reading, practice and correction.'},
      {ar:'في أدوات الطالب نزّل النسخة الاحتياطية الشخصية واحفظها بمكان خاص. للاسترجاع على حسابك اختر ملف JSON وأكّد. تُسترجع سجلات الملفات المطابقة المفقودة فقط. إذا كان للملف سجل ملاحظات موجود يبقى كاملاً دون دمج. لا تشمل النسخة المحاضرات نفسها أو المحادثات.',en:'Download a private backup from Student tools. To restore on the same account choose its JSON file and confirm. Only missing records for matching files are restored. Existing note collections are not merged. Lecture files and conversations are excluded.'},
      {ar:'فعّل «المقارنة دون إنترنت فقط» لمنع تحميل ملفات البحث والمقارنة من الشبكة. اختر المرحلة والمادة ثم صدّر ملاحظاتها كملف نصي خاص. اختيار كل المواد يصدّر ملاحظات المرحلة كلها بصرف النظر عن عبارة البحث. التظليل غير مشمول.',en:'Enable Compare offline only to prevent network downloads for searches and comparisons. Select a stage and subject to export private notes as text. All subjects exports the entire stage regardless of the search phrase. Highlights are excluded.'},
      {ar:'في البحث والمفضلة، افتح بحث داخل PDF. اكتب عبارة واضغط بحث لفحص النص في الملفات المحفوظة أو فعّل «شمول الملفات غير المحفوظة» لاستخدام الشبكة عند السماح بذلك، ثم اضغط نتيجة لفتح الصفحة. تظهر أرقام الصفحات التي تغيّر نصها منذ آخر فحص مكتمل للملف نفسه. الصور غير مشمولة. للمقارنة اختر ملفين من القائمتين، وقد يحتاج فتحهما للإنترنت.',en:'In Search & favorites expand PDF search. Enter a phrase and search text in saved PDFs or enable Include uncached files when online search is allowed, then open a matching page. Changed page numbers compare extracted text with the previous complete scan of the same file. Images are excluded. Pick two files to compare them, which may require internet.'},
      {ar:'من حقيبة الامتحان افتح المراجعة المتباعدة للأسئلة ذات المفتاح. حاول الإجابة ثم أظهر المفتاح. اختر إعادة بعد عشر دقائق أو «تذكّرتها» لتتباعد المراجعات إلى يوم و٣ و٧ و١٤ و٣٠ يوماً. المؤشر تقييم ذاتي وليس درجة.',en:'In Exam pack expand Spaced review for keyed questions. Try answering, reveal the key and retry in ten minutes or choose Recalled for intervals of 1, 3, 7, 14 and 30 days. Progress is self-assessed, not a grade.'},
      {ar:'ابحث بالعربية أو الإنكليزية في القاموس الهندسي والطبي بأدوات الطالب. للمدير قسم إدارة التخزين يعرض مجموع أحجام الملفات المسجلة والروابط المتكررة وتقدير تخزين الموقع في هذا المتصفح فقط.',en:'Search the engineering & medical glossary in English or Arabic in Student tools. Admins can see listed file sizes, duplicate URLs and estimated local browser storage for this site.'},
      {ar:'في «يومي» اختر المرحلة وتاريخ الغياب بتوقيت كربلاء المقدسة. ستجد الملفات المضافة والتبليغات التي ما زالت سارية وحصص اليوم وفق الجدول الحالي، وليس نسخة تاريخية منه. افتح «مسار الدراسة» لتحديث الجدول والأسئلة ثم ارجع إلى «يومي».',en:'In My day select a stage and a date in Karbala time. View files added that day, still-active notices and classes based on the current timetable. Open Study plan to refresh the timetable and exercises, then return.'},
      {ar:'اضغط Ctrl+K أو ⌘K للبحث في أسماء المواد والملفات والوصف والوسوم والملخصات والملاحظات. اختر كل المواد والكل للبحث في التبليغات أيضاً. اضغط النجمة للمفضلة أو رقم الصفحة لفتح الملاحظة.',en:'Press Ctrl+K or ⌘K to search subject names, file titles, descriptions, tags, summaries and notes. Select All subjects and All to include notices. Star a file or click a page note to open it.'},
      {ar:'في «حقيبة الامتحان» اختر المادة ووقت المراجعة. دفتر أخطائي يعرض الإجابات المختلفة عن المفتاح اليدوي أو المولّد، وقد يكون المفتاح خاطئاً. اضغط السؤال لفتح حصته. راجع الحجم قبل حفظ الملفات، وتأكد من العدد المحفوظ. الروابط الخارجية مستثناة.',en:'In Exam pack select a subject and time budget. Mistakes lists differences from a manual or generated key that may itself be incorrect. Click a question to open its class. Check size before saving files and verify the saved count. External links are excluded.'},
      {ar:'داخل قارئ PDF افتح «ملاحظاتي وعلاماتي». اكتب ملاحظة أو ميّز الصفحة بنجمة أو لون. لاسترجاع ملاحظة محذوفة افتح السلة في نفس القائمة. الملاحظات والمفضلة محلية لهذا الحساب وقد تفقدها بمسح بيانات المتصفح.',en:'In the PDF reader expand Notes & bookmarks. Add a note, star or color. Restore deleted notes from Trash in the same list. Notes and favorites are per account on this browser and can be lost if browser data is cleared.'},
      {ar:'في أدوات الطالب اضغط مدة لبدء المؤقت. للمعدل أدخل كل درجة ووحداتها، أو معدل كل فصل ومجموع وحداته بنفس المقياس. للنجاح أدخل النقاط المكتسبة والهدف والمتاح. للغياب أدخل ساعات الغياب والمجموع. للتحويل اختر الوحدات وأدخل القيمة. الحاسبات مؤقتة وتقديرية.',en:'In Student tools pick a duration to start a timer. Enter grades and credits or term averages and total credits on one scale. For passing enter earned, target and available points. Enter missed and total hours for absence. Select conversion units and enter a value. Calculations are temporary estimates.'}
    ]
  },
  program: {
    title: { ar: 'دليل البرنامج المختصر', en: 'Quick program guide' },
    steps: [{"ar":"بالوضع الافتراضي، من محاضراتي اختار يومي، امتحاناتي، تبليغاتي أو ساعدني يا سَنَد. متقدم يفتح باقي الأدوات. فتح مسار الدراسة من يومي يفعّل متقدم.","en":"On Lectures in default mode, choose My day, Exams, Notices or Help me, Sanad. Advanced shows all tools. Opening Study plan from My day enables Advanced."},
{"ar":"بدّل الدرس من «اختار الشرح» للتدريب مباشرة أو اضغط الدرس التالي عند النهاية. الأمثلة الجديدة تستخدم صوت الجهاز المحلي إن توفر. إغلاق الدليل يرجّعك لنفس التبويب.","en":"Choose a lesson to practise directly or use Next lesson at the end. New examples use local device voices when available. Close the guide to return to your tab."},
{"ar":"من المحاضرات افتح أجهزتي وجلساتي لمراجعة جلسات الحساب السحابي. لإنهاء جلسة أخرى اضغط إنهاء الجلسة ثم تأكيد الإنهاء. نفس الجهاز ممكن يظهر أكثر من مرة.","en":"On Lectures open My devices & sessions for your cloud account. Select End session then Confirm end for another session. Devices may repeat."},

      {ar:'تبدأ بالعرض الافتراضي للمواد والتبليغات والجدول والمحفوظات والدردشة عند تفعيلها. اضغط «متقدم» في الشريط العلوي لإظهار مسار الدراسة والأدوات الإضافية المتاحة. اضغط «افتراضي» للرجوع. يُحفظ اختيارك لهذا الحساب في المتصفح. احفظ تعديلاتك قبل مغادرة مسار الدراسة.',en:'Default view shows subjects, notices, timetable, offline files and enabled chat. Select Advanced in the top bar for Study plan and enabled extras. Select Default to return. Your choice is saved per account in this browser. Save edits before leaving Study plan.'},
      {ar:'من المواد أو المحفوظة افتح «تخصيص الدراسة والتنزيلات» للتركيز والامتحان والتباين واستئناف آخر صفحة. في الدردشة افتح + لتصنيف مساهمة أو مقترح أو جلسة. في قارئ PDF جرّب مساعد الصفحة المحلي. يحدد المدير الأدوات الظاهرة.',en:'In Subjects or Offline open Study preferences & downloads for focus, exam mode, contrast and page resume. In chat use + for contributions, suggestions and groups. Try the local assistant in PDF pages. Admins can adjust tool visibility.'},
      {ar:'نظّم واجباتك وشارك موعد جلسة من «يومي». في «أدوات الطالب» احفظ نسخة شخصية. داخل سؤال مسار الدراسة يمكنك إرسال تصحيح بالبريد، وفي نقاش المحاضرة يمكنك تأييد سؤال أو تقييم جواب.',en:'Plan tasks and share session times from My day. Download a personal backup in Student tools. Send corrections by email from a Study plan question and endorse questions or answers in lecture discussions.'},
      {ar:'من المحاضرات والمواد افتح «يومي» و«حقيبة الامتحان» وأدوات الطالب. اضغط Ctrl+K للبحث. داخل كل أداة دليل مفصل.',en:'From Lectures & Subjects open My day, Exam pack and Student tools. Press Ctrl+K for search. Open the guide inside for details.'},
      { ar: 'ابدأ من «المحاضرات والمواد». اختر مرحلتك والمادة، ثم افتح المحاضرة. احفظ ما تحتاجه لتجده في «المحفوظة أوفلاين».', en: 'Start in “Lectures & Subjects.” Pick your stage and subject, then open a lecture. Save files you need in “Saved Offline.”' },
      { ar: 'راجع المواعيد في «الجدول والقاعات»، والرسائل المهمة في «التبليغات الرسمية».', en: 'Check class times in “Timetable and rooms” and important notices in “Announcements.”' },
      { ar: 'استخدم «مسار الدراسة» لمراجعة أسئلة الحصة. إذا ظهرت «الدردشة العامة»، تگدر تسأل زملاءك في القناة المناسبة.', en: 'Use “Study plan” to review class questions. If “Program chat” is available, ask classmates in the relevant channel.' },
      { ar: 'لشرح الأزرار، اضغط على أيقونة علامة الاستفهام من الصفحة التي تعمل عليها. زر «ما الجديد؟» يعرّفك بالتحديثات.', en: 'Select the question mark icon on the page you are using to learn its controls. “What’s new” lists recent changes.' },
      { ar: 'عداد «متصل» في الشريط العلوي يعرض الحسابات والمتصفحات التي سجلت نشاطًا خلال آخر ٩٠ ثانية. فتح أكثر من تبويب في المتصفح نفسه يُحسب مرة واحدة.', en: '“Online” in the top bar counts accounts and browser profiles active in the last 90 seconds. Multiple tabs in the same browser profile count once.' },
      { ar: 'من القائمة الجانبية، اضغط «تواصل معنا» لفتح رسالة بريد إذا عندك مشكلة أو اقتراح لتطوير البرنامج.', en: 'Choose “Contact us” in the sidebar to email us about a problem or suggest an improvement.' },
    ],
  },
  courses: {
    title: { ar: 'دليل المحاضرات والمواد', en: 'Lectures and subjects guide' },
    steps: [{"ar":"من المحاضرات افتح أجهزتي وجلساتي لمراجعة جلسات الحساب السحابي. لإنهاء جلسة أخرى اضغط إنهاء الجلسة ثم تأكيد الإنهاء. نفس الجهاز ممكن يظهر أكثر من مرة.","en":"On Lectures open My devices & sessions for your cloud account. Select End session then Confirm end for another session. Devices may repeat."},
{"ar":"بالوضع الافتراضي، من محاضراتي اختار يومي، امتحاناتي، تبليغاتي أو ساعدني يا سَنَد. متقدم يفتح باقي الأدوات. فتح مسار الدراسة من يومي يفعّل متقدم.","en":"On Lectures in default mode, choose My day, Exams, Notices or Help me, Sanad. Advanced shows all tools. Opening Study plan from My day enables Advanced."},

      {ar:'اضغط «متقدم» بالأعلى لإظهار لوحة الطالب والتنزيلات وأدوات قراءة PDF المتاحة. الرجوع إلى «افتراضي» يخفيها ويحافظ على ملاحظاتك المحفوظة.',en:'Choose Advanced at the top to show enabled student tools, downloads and PDF extras. Default hides them while preserving saved notes.'},
      {ar:'قبل الرفع يظهر تحذير عند تطابق الرابط أو العنوان والحجم التقريبي. «نقل للسلة» يخفي المحاضرة بعد المزامنة مع الاحتفاظ بالملف. للاسترجاع أو الحذف النهائي افتح «حماية الملفات وصحة المنصة» في الإدارة.',en:'Uploads warn about matching links or titles and approximate sizes. Move to trash hides lectures after sync but keeps files. Restore or permanently delete from File recovery & health in Admin.'},
      {ar:'افتح «تخصيص الدراسة والتنزيلات». التركيز يخفي أشرطة التصفح، ووضع الامتحان يخفي تفاصيل إضافية ويُبقي اختصارات المراجعة. اضغط «إنهاء التركيز» للرجوع. اختيارات التباين وتقليل الحركة محفوظة في المتصفح. «آخر صفحة» يرجعك إلى القسم السابق، وتُستعاد آخر مادة لهذا الحساب تلقائياً.',en:'Open Study preferences & downloads. Focus hides navigation bars and Exam mode hides additional details while keeping review shortcuts. Exit focus restores navigation. Contrast and reduced motion persist in this browser. Last page opens the previous section and the last subject resumes for this account.'},
      {ar:'في مركز التنزيلات ابحث بالعنوان واضغط + ثم «حفظ المتبقي أوفلاين». الملفات المتعذرة تبقى للمحاولة التالية. يظهر تنبيه إذا تغيّر رابط ملف محفوظ، ويمكن إيقاف تحديث الملفات التلقائي لتوفير البيانات.',en:'Search by title in Download center, click + then Save remaining offline. Failed files stay queued. A changed saved URL triggers a notice. Pause automatic file updates to save data.'},
      {ar:'اختر «يومي» لمراجعة يوم الغياب، «البحث والمفضلة» لتمييز الملفات، «حقيبة الامتحان» لحفظ ملفات مادة، أو «أدوات الطالب» للحاسبات والمؤقت. افتح دليل الاستخدام داخلها للخطوات.',en:'Choose My day to review absences, Search & favorites to star files, Exam pack to save subject files, or Student tools for calculators and a timer. Open the guide inside for steps.'},
      { ar: 'اختر المرحلة والفصل، أو استخدم البحث للعثور على مادة أو محاضرة.', en: 'Select a stage and semester, or search for a subject or lecture.' },
      { ar: 'اضغط بطاقة المادة لتشوف ملفاتها. استخدم «البحث والفلاتر» داخل المادة لتصفية المحاضرات حسب النوع.', en: 'Open a subject card to view its files. Use “Search and filters” within the subject to filter lectures by category.' },
      { ar: 'افتح المحاضرة للقراءة أو الحفظ أو سؤال المساعد عنها. غيّر عرض البطاقات من زر العرض إذا تحتاج تفاصيل أكثر.', en: 'Open a lecture to read it, save it, or ask the AI about it. Use the view button when you want more card details.' },
      { ar: 'قائمة «اختر المادة الدراسية» عند رفع المحاضرة تعرض الاسم الحالي للمادة باللغة المختارة، ويظهر رمز المادة بجانبه.', en: 'When uploading a lecture, “Select Subject” shows the subject’s current name in the selected language alongside its code.' },
      { ar: 'اضغط «كمّل من وين وقفت» أعلى الصفحة للعودة إلى آخر ملف وصفحة PDF قرأتها داخل البرنامج على نفس المتصفح.', en: 'Choose “Continue reading” at the top to return to the last file and PDF page viewed inside the app on this browser.' },
    ],
  },
  schedule: {
    title: { ar: 'دليل الجدول', en: 'Timetable guide' },
    steps: [
      {ar:'مواعيد الحصص والامتحانات بتوقيت كربلاء المقدسة. قد يعرض تقويم جهازك الموعد المصدّر بتوقيت الجهاز مع الحفاظ على نفس اللحظة.',en:'Classes and exams use Karbala time. Your calendar may display an exported event in the device time zone while preserving the same instant.'},
      { ar: 'اختر المرحلة ونوع الجدول من السطر بجانب عنوان الجدول. العرض الأسبوعي يجمع الحصص، واليومي يركّز على يوم واحد، و«الامتحانات» يعرض مواعيدها. مرّر السطر أفقيًا إذا كانت الشاشة ضيّقة.', en: 'Choose a stage and timetable view in the row beside the heading. Weekly shows the week, Daily shows one day, and Exams lists exam times. Scroll the row sideways on a narrow screen.' },
      { ar: 'اضغط الحصة لعرض تفاصيلها. زر «تهيّأ للحصة» ينقلك إلى أسئلتها وملفاتها في «مسار الدراسة».', en: 'Select a class to see its details. “Prepare for class” opens its questions and files in the Study Plan.' },
      { ar: 'عند إضافة حصة أو امتحان، اختر اسم المادة المطابق من القائمة حتى يظهر اسمها الحالي في الجدول ومسار الدراسة.', en: 'When adding a class or exam, use the matching name from the subject list so its current name appears in the timetable and Study Plan.' },
      { ar: 'إذا ظهر الخطأ 401 بعد محاولة تجديد الجلسة، سجّل الخروج وادخل مجدداً. عند انقطاع الاتصال اختر «إعادة المحاولة» بعد عودته.', en: 'If error 401 persists after session renewal, sign out and back in. After reconnecting, select Retry.' },
      { ar: 'فوق شريط الجدول، استخدم «احتواء على الشاشة» للعرض الأسبوعي أو افتح إعدادات الجدول.', en: 'Above the timetable bar, use “Fit to screen” in the weekly view or open Timetable settings.' },
      { ar: 'داخل «إعدادات الجدول»، افتح «الأيام» أو «المواد» وحدّد ما تريد عرضه. يظهر كل اسم مادة مرتبط في قائمة المواد مرة واحدة مهما كان عدد حصصها.', en: 'In Timetable settings, open Days or Subjects and choose what to show. Each linked subject is listed once, even when it has multiple classes.' },
      { ar: 'من عرض «الامتحانات»، اضغط «أضف إلى التقويم» في بطاقة الامتحان. افتح الملف المحمّل في تطبيق التقويم واستورده، ثم اضبط التذكير حسب رغبتك. إذا تغيّر الموعد، صدّر الملف من جديد وراجع الحدث المحفوظ.', en: 'In Exams, select “Add to calendar” on the exam card. Open the downloaded file in your calendar app, import it, then set a reminder if you want. If the exam changes, export the file again and check the saved event.' },
    ],
  },
  rooms: {
    title: { ar: 'دليل القاعات والمقاعد', en: 'Rooms and seating guide' },
    steps: [
      { ar: 'اختر القاعة من القائمة لعرض مخطط الصفوف والأعمدة.', en: 'Choose a room from the list to see the seating rows and columns.' },
      { ar: 'استخدم «احتواء على الشاشة» إذا احتجت تشوف المخطط بمساحة أكبر.', en: 'Use “Fit to screen” to view a large seating layout.' },
    ],
  },
  announcements: {
    title: { ar: 'دليل التبليغات الرسمية', en: 'Announcements guide' },
    steps: [
      {ar:'أدخل تاريخ ووقت انتهاء التبليغ بتوقيت كربلاء المقدسة. يظهر وقت النشر والانتهاء للجميع بنفس التوقيت.',en:'Enter the expiry in Karbala time. Publication and expiry times use the same zone for everyone.'},
      { ar: 'افتح التبليغ لقراءة نصه. من زر «تصفية التبليغات» في السطر الثاني اختَر المرحلة أو نوع التبليغ.', en: 'Open a notice to read it. Use “Filter notices” in the second row to choose a stage or notice type.' },
      { ar: 'اضغط «تحديد الكل كمقروء» إذا اطلعت على التبليغات.', en: 'Select “Mark All as Read” after you have read the notices.' },
      { ar: 'إذا تريد تنبيهات على هذا الجهاز، اضغط «تفعيل إشعارات المتصفح» ووافق من المتصفح.', en: 'For alerts on this device, select “Enable Browser Alerts” and allow them in your browser.' },
    ],
  },
  offline: {
    title: { ar: 'دليل المحفوظة أوفلاين', en: 'Saved Offline guide' },
    steps: [
      {ar:'لعرض مركز التنزيلات اختر «متقدم» في الشريط العلوي إذا كانت الأداة مفعّلة.',en:'Choose Advanced in the top bar for Download center when enabled.'},
      {ar:'من «تخصيص الدراسة والتنزيلات» ابحث باسم الملف واضغط + ثم احفظ المتبقي. الإيقاف يكون بعد الملف الجاري. أعد المحاولة عند عودة الإنترنت. تنبيه التغيير يعتمد على تغيّر الرابط فقط.',en:'In Study preferences & downloads search titles, click + and save the queue. Stop after the current file or retry when online. Change alerts detect URL changes only.'},
      { ar: 'وأنت متصل، افتح المحاضرة واضغط «حفظ أوفلاين» وانتظر اكتمال الحفظ.', en: 'While online, open the lecture, select “Save Offline,” and wait for it to finish.' },
      { ar: 'ارجع إلى هذه الصفحة على نفس المتصفح والجهاز حتى تفتح الملفات المحفوظة بدون إنترنت.', en: 'Return to this page on the same browser and device to open the saved files offline.' },
      { ar: 'لإزالة النسخة المحفوظة من هذا الجهاز، افتح الملف واضغط «محفوظ أوفلاين».', en: 'To remove the copy from this device, open the file and select its “Saved Offline” button.' },
    ],
  },
  admin: {
    title: { ar: 'دليل إدارة المنصة', en: 'Platform administration guide' },
    steps: [{"ar":"من الأمان والتنبيهات افتح تقرير اليوم لآخر ١٠٠ سجل. راجع الاستهلاك وسجل الإدارة لقيم الحقول المختارة قبل وبعد التعديل. تحذير التخزين عند ٨٠٪ من السعة التقديرية للملفات.","en":"Open Security & alerts → Today’s report for the last 100 records. Usage & admin activity shows selected field changes and warns at 80% of estimated file storage."},
{"ar":"من المحاضرات افتح أجهزتي وجلساتي لمراجعة جلسات الحساب السحابي. لإنهاء جلسة أخرى اضغط إنهاء الجلسة ثم تأكيد الإنهاء. نفس الجهاز ممكن يظهر أكثر من مرة.","en":"On Lectures open My devices & sessions for your cloud account. Select End session then Confirm end for another session. Devices may repeat."},

      {ar:'من «المصادقة الثنائية للمدير» اختر «ربط تطبيق المصادقة». امسح الرمز بتطبيق TOTP، واحتفظ بمفتاح الإعداد في مكان آمن منفصل قبل إدخال الأرقام الستة. لا ترسل صورة الرمز لأحد. حماية الوصول المباشر للقاعدة تحتاج تحديث SQL الخاص بالإدارة.',en:'In Admin two-factor authentication, select Link authenticator. Scan with a TOTP app and store the setup key securely and separately before entering the six digits. Never share the QR code. Direct database protection requires the admin SQL migration.'},
      {ar:'عند ٥ ثم ١٢ رفضاً خلال دقيقة تُحاول الخدمة تسجيل السبب والخدمة دون عنوان الشبكة. قد تشترك حسابات في الشبكة، ويظهر الحساب فقط إن تطابق بعد التحقق في جميع الطلبات. العدّ مؤقت لكل نسخة خادم. بعد ١٢ رفضاً أو ١٢٠ طلباً قد تُقيّد الطلبات حتى نهاية الدقيقة.',en:'At 5 and 12 denials per minute the service tries to record reasons and services without IPs. Networks may be shared. Only a consistent verified account appears. Counts are per server instance. After 12 denials or 120 requests, requests may be limited for the rest of the minute.'},
      {ar:'الأولوية عالية عند ١٢ رفضاً أو حذف مادة أو حذف جماعي أو تنبيه بعد رفض متكرر للحساب خلال ١٠ دقائق. راجع سجل الدخول والإدارة. رفض الجلسة وحده أقل أولوية، والسجلات القديمة غير مصنفة. الأولوية لا تثبت اختراقاً.',en:'High priority covers 12 denials, subject or bulk deletion, or an alert following repeated denials for the same account within 10 minutes. Check authentication and admin logs. Session rejection alone has lower priority. Legacy denials are unrated. Priority does not prove a breach.'},
      {ar:'«الأمان والتنبيهات» يفحص آخر 100 عملية كل دقيقة وصفحة المدير ظاهرة، وعند العودة. راجع حذف مادة وتغييرات إعدادات المنصة والنقاشات و٥ عمليات حذف خلال ٥ دقائق لمعرّف واحد. لا يُجمع الحذف لحساب غير محدد. المراجعة محلية ولا تحذف السجل. لا تشمل محاولات الدخول الفاشلة أو عنوان الشبكة.',en:'Security & alerts checks the latest 100 actions every minute while the admin is viewing the app and on return. Review subject deletions, platform or discussion settings changes and 5 deletes in 5 minutes per account. Unknown actors are excluded from bulk counts. Review is local and preserves logs. Failed logins and IPs are not covered.'},
      {ar:'افتح «الاستهلاك وسجل الإدارة» لمراجعة محاولات Gemini المباشرة من هذا المتصفح اليوم، بما فيها إعادة المحاولة، والوحدات التي أبلغ عنها النموذج. لا تشمل طلبات الخادم أو الأجهزة الأخرى. بعد تطبيق تحديث السجل يمكنك تصفّح تغييرات المواد والتبليغات والجدول والإعدادات بالوقت ومعرّف السجل والحساب عند توفره.',en:'Open Usage & admin activity for today’s direct browser Gemini requests including retries and reported tokens. Server and other device usage is excluded. After installing the activity migration, browse subject, notice, timetable and settings changes by time, record and available account ID.'},
      {ar:'ضمن «حماية الملفات وصحة المنصة» اختر «نسخ الفهرس والملفات لمجلد» في متصفح يدعم اختيار المجلد. احتفظ بملف التحقق مع النسخة. اضغط «تحقق من النسخة» مباشرة، أو «فحص نسخة محلية» لاحقاً واختر المجلد ثم معرّف النسخة. يعرض الفحص الملفات المفقودة والمتغيّرة والمستثناة محلياً دون رفعها. النسخ القديمة بلا ملف تحقق تتطلب نسخة جديدة.',en:'Under File recovery & health choose Back up catalog and files to folder in a supported browser. Keep the check file with the backup. Choose Check backup immediately or Verify local backup later, then select the folder and backup ID. Checks run locally and report missing, changed and skipped files. Older backups without a check file require a new export.'},
      {ar:'نسخ قاعدة البيانات عملية مستقلة على جهاز المدير. اتبع DATABASE_BACKUP.md في المشروع لإنشاء أرشيف وفحصه وتجربة الاسترجاع في قاعدة اختبار فارغة. لا تدخل بيانات اتصال القاعدة في الموقع.',en:'Database backups run separately on the admin computer. Follow DATABASE_BACKUP.md in the project to create and verify an archive and test restoration in an empty test database. Never enter database credentials on the site.'},
      {ar:'افتح «حماية الملفات وصحة المنصة» لاسترجاع محاضرة أو حذفها نهائياً. بعد تأكيد الحذف النهائي لديك ١٠ ثوانٍ للتراجع، وتبديل تبويب المتصفح يلغي العملية أثناء المهلة. السلة تستهلك مساحة ولا تلغي الروابط المباشرة. سجل السلة خاص بهذا الحساب والمتصفح.',en:'Open File recovery & health to restore or permanently delete a lecture. After confirming permanent deletion, undo within ten seconds or switch browser tabs to cancel during that interval. Trash still uses storage and direct links remain accessible. History is local to this account and browser.'},
      {ar:'«فحص الملفات» يتحقق من استجابة الخادم للملفات المستضافة المدعومة. الفشل قد يعني قيود وصول. نزّل الفهرس للمواد والمحاضرات والتبليغات والإعدادات. في المتصفحات الداعمة اختر مجلداً لنسخ الملفات أيضاً بأسمائها المعرّفة. لا تشمل النسخة الحسابات والمحادثات وبقية جداول القاعدة. لا تشارك النسخة علناً.',en:'Check files tests responses for supported hosted files. Failures may indicate access restrictions. Download the catalog for subjects, materials, notices and settings. Supported browsers can also copy hosted files into a folder by ID. Accounts, chat and other tables are excluded. Keep backups private.'},
      {ar:'افتح «ظهور أدوات الطلاب» وغيّر ظهور الأداة ثم أكّد. يسري الاختيار للجميع بعد إعادة التحميل. هذا يخص الواجهة ولا يحذف المحتوى أو يغيّر الصلاحيات.',en:'Open Student tool visibility, toggle an option and confirm. Everyone sees changes on reload. Visibility does not erase content or alter access rights.'},
      { ar: 'من إعدادات القسم والمنصة عدّل اسم الكلية والقسم والمراحل وتبويبات المواد، ثم احفظ.', en: 'Use Department & Platform Settings to change college and department names, stages, and categories, then save.' },
      { ar: 'أدر رموز الدعوة وحسابات الممثلين وصلاحياتهم من الأقسام المخصصة.', en: 'Manage invitations, representative accounts, and their permissions in the relevant sections.' },
      { ar: 'افتح «إدارة الدردشة العامة» أو «إدارة نقاشات المواد» لضبط الظهور والنشر ومراجعة بلاغات كل قسم.', en: 'Open “Manage program chat” or “Manage lecture discussions” to set access and review reports for that area.' },
      { ar: 'لإدارة المحتوى، افتح صفحة المواد أو التبليغات أو الجدول واستخدم أدوات التعديل الموجودة فيها.', en: 'To manage content, open Lectures & Subjects, Announcements, or Timetable and use its editing controls.' },
    ],
  },
  lecture: {
    title: { ar: 'دليل عارض المحاضرة', en: 'Lecture viewer guide' },
    steps: [
      {ar:'في العرض المتقدم افتح مساعد الصفحة المحلي ثم «مقتطف أو بطاقة». حدّد جزءاً من النص أو عدّله، واختر «قانون» للقوانين أو أضف سؤالاً لبطاقة ثم احفظ. في حقيبة الامتحان افتح «ليلة الامتحان» لاسترجاعها. اكتب مصطلحاً للترجمة أو اترك الحقل فارغاً لترجمة الصفحة مع عرض الأصل عند دعم المتصفح.',en:'In Advanced view open Local page assistant → Excerpt or card. Select or edit text, choose Formula for equations or add a question for a card, then save. Review in Exam pack → Exam night. Enter a term or leave it blank for page translation with the original when supported.'},
      {ar:'لعرض التظليل والملاحظات ومساعد الصفحة، أغلق العارض واختر «متقدم» من الشريط العلوي ثم افتح الملف مجدداً.',en:'To see highlights, notes and the enabled page assistant, close the reader, choose Advanced in the top bar and reopen the file.'},
      {ar:'من العرض المتقدم افتح «مساعد الصفحة المحلي». اختر سطور القوانين للبحث عن الرموز. لمراجعة حل بخط اليد افتح «مراجعة حلّي» وأرفق صورة واضحة حتى ٥ ميغابايت واضغط «راجع حلّي». قارن قراءة الرموز مع الأصل. تحتاج الصورة نموذجاً محلياً جاهزاً يدعم الصور. الترجمة والاختبار والمراجعة تستخدم أول ٣٠٠٠ حرف من الصفحة دون طلب سحابي.',en:'In Advanced view open Local page assistant. Select Formula lines to find math symbols. Expand Check my solution and attach a clear handwritten solution up to 5 MB and choose Check my solution. Verify the transcription. Images require a ready on-device vision model. Translation, quizzes and review use the first 3,000 page characters without cloud fallback.'},
      {ar:'في نقاش المادة اضغط «عندي نفس السؤال» لإضافة ❓ أو «جواب مفيد» لإضافة ✅. اضغط مرة ثانية لإلغاء التفاعل. صاحب السؤال يستطيع اختيار الرد الذي أفاده. هذا تقييم طلابي.',en:'In lecture discussion choose Same question for ❓ or Helpful answer for ✅. Press again to undo. Authors may mark the reply that helped. These are peer assessments.'},
      {ar:'داخل قارئ PDF اختر لوناً واسحب فوق الجزء المهم، ثم اضغط «إنهاء التظليل» للتمرير أو «تراجع» لإزالة آخر تظليل. من «ملاحظاتي وعلاماتي» اكتب ملاحظة أو ضع نجمة للصفحة. استرجع المحذوف من السلة بنفس القائمة. تُحفظ محلياً دون تغيير الملف الأصلي.',en:'In the PDF reader choose a color and drag over a passage. Finish highlighting to scroll, or Undo the last mark. In Notes & bookmarks write a note, star a page or restore a deleted note from Trash. Changes stay local and leave the original intact.'},
      { ar: 'اعرض الملف هنا أو افتحه خارجيًا. لقراءته لاحقًا من نفس الجهاز، اختر «حفظ أوفلاين».', en: 'View the file here or open it externally. Choose “Save Offline” to read it later on this device.' },
      { ar: 'استخدم «السابق» و«التالي»، أو اكتب رقم الصفحة واضغط «انتقال». عارض PDF داخل البرنامج يحفظ آخر صفحة فتگدر ترجع إلها من «كمّل من وين وقفت» على نفس المتصفح.', en: 'Use “Previous” and “Next,” or enter a page number and select “Go.” The in-app PDF viewer remembers your last page for “Continue reading” in this browser.' },
      { ar: 'اقرأ الملخص إذا متوفر. اكتب سؤالك عن المحاضرة واضغط «اسأل AI» إذا كان المساعد متاحًا.', en: 'Read the summary when available. Type a lecture question and choose “Ask AI” when the tutor is available.' },
      { ar: 'إذا كانت بطاقة «نقاش المحاضرة» ظاهرة، افتحها حتى تسأل زملاءك عن فكرة أو صفحة محددة.', en: 'If “Lecture discussion” is available, open it to ask classmates about a specific concept or page.' },
    ],
  },
  login: {
    title: { ar: 'دليل تسجيل الدخول', en: 'Sign-in guide' },
    steps: [
      {ar:'إذا فعّلت المصادقة الثنائية للمدير، أدخل بعد كلمة المرور الرمز الحالي من تطبيق المصادقة. عند فقدان الهاتف استعد الحساب في تطبيق المصادقة بمفتاح الإعداد المحفوظ.',en:'Admins with two-factor authentication enter the current authenticator code after the password. If you lose your phone, restore the authenticator entry using the saved setup key.'},
      { ar: 'زر «تواصل معنا» في شاشة الدخول يفتح رسالة بريد لطلب المساعدة.', en: 'Choose “Contact us” on the sign-in screen to ask for help by email.' },
      { ar: 'إذا أنت طالب، اكتب رمز الدعوة الذي استلمته من الإدارة واضغط زر الدخول.', en: 'Students enter the invitation code received from the administrator and sign in.' },
      { ar: 'إذا عندك حساب إدارة أو ممثل أو أستاذ، اختر نوع حسابك وأدخل اسم المستخدم وكلمة المرور.', en: 'For an administrator, representative, or teacher account, choose your role and enter your username and password.' },
      { ar: 'إذا تعذّر الدخول، راجع نوع الحساب والبيانات المدخلة أو تواصل مع إدارة المنصة.', en: 'If you cannot sign in, check your account type and credentials or contact the platform administrator.' },
    ],
  },
  password: {
    title: { ar: 'دليل تغيير كلمة المرور', en: 'Password change guide' },
    steps: [
      { ar: 'اكتب كلمة مرور جديدة في النموذج واحفظها حتى تكمل الدخول.', en: 'Set and save a new password to continue signing in.' },
      { ar: 'إذا تعذّر تغييرها، تواصل مع إدارة المنصة.', en: 'Contact the platform administrator if you cannot change it.' },
    ],
  },
  chat: {
    title: { ar: 'دليل الدردشة العامة', en: 'Program chat guide' },
    steps: [
      {ar:'من + اختر «صندوق الأسئلة» لطرح سؤال برمز الطالب الثابت. لا تكتب اسمك. من قناة المرحلة انضم إلى «اختبار مباشر» بالرمز. أرسل إجابة واحدة وانتظر انتهاء الجولة لرؤية النتائج.',en:'Under + select Question box to ask under your persistent student alias. Omit your name. In the stage channel join Live quiz with a code, answer once and wait for results.'},
      {ar:'اضغط + واختر نوع المشاركة. صفِّ القناة من أزرار المكتبة والمقترحات والمذاكرة. افتح المقترح واضغط «أؤيد المقترح» لإضافة 👍 أو إلغائه. مجموعات المذاكرة نقاشات داخل القناة ويراها أعضاؤها.',en:'Use + to choose a post type. Filter the channel by contributions, suggestions or study groups. Open a suggestion and toggle Upvote to add or remove 👍. Study groups are threads visible to the channel.'},
      { ar: 'إذا كانت الدردشة مفعّلة لمرحلتك، افتح القناة العامة أو قناة المرحلة من قائمة الدردشة.', en: 'When chat is enabled for your stage, open Everyone or your stage channel.' },
      { ar: 'اكتب رسالتك أسفل القناة. تقدر تضغط على رسالة لمتابعة ردودها أو تستخدم زر الجرس لكتم التنبيه.', en: 'Write your message at the bottom of a channel. Select a message to open its replies, or use the bell to mute alerts.' },
    ],
  },
};

export function PageGuide({ lang, page, iconOnly, topic, welcome, buttonLabel:custom,openTab }: { openTab?:(tab:"day"|"review"|"tools"|"library")=>void; buttonLabel?:string; topic?:Topic; welcome?:boolean; lang: Lang; page: GuidePage; iconOnly?: boolean }) {
  const guide = guides[page];
  const buttonLabel = welcome?(lang==='ar'?'إي، علّمني':'Show me'):page === 'program' ? (lang === 'ar' ? 'دليل البرنامج' : 'Program guide') : undefined;
  return <GuideDialog openTab={openTab} welcome={welcome} topic={topic??page} lang={lang} title={guide.title[lang]} buttonLabel={custom??buttonLabel} iconOnly={iconOnly}>
    <section>
      <p>{lang==='ar'?'تحب تشوف مثال؟ اضغط «اسمع وشوف»، أو اختار «جرّب وياي» وجرّب الزر المضيء. تگدر توقف وتعيد وتغيّر السرعة وتكتم الصوت. كل الأمثلة وهمية.':'Choose Watch & listen for a demo, or Try with me to practise using the highlighted control. Pause, replay, adjust speed or mute. All examples use sample data.'}</p>
      <ol>{guide.steps.map(step => <li key={step.en}>{step[lang]}</li>)}</ol>
    </section>
  </GuideDialog>;
}

export function WelcomeTour({lang,user}:{lang:Lang;user:string}){
  const key='enghub-tour-invite:'+user
  const [hidden,hide]=useState(()=>{try{return localStorage.getItem(key)==='dismissed'}catch{return false}})
  const t=(a:string,b:string)=>lang==='ar'?a:b
  if(hidden)return null
  return <aside className="walk-welcome">
    <strong>{t('هلا بيك! تحب نجرب أول محاضرة سوا؟','Welcome! Want to try opening your first lecture?')}</strong>
    <PageGuide page="program" lang={lang} iconOnly={false} welcome/>
    <button type="button" className="btn" onClick={()=>hide(true)}>{t('بعدين','Later')}</button>
    <button type="button" className="btn" onClick={()=>{hide(true);try{localStorage.setItem(key,'dismissed')}catch{}}}>{t('أعرف أستخدمه','I know my way around')}</button>
  </aside>
}
