import {reactSanad} from './SanadCompanion'
import { useEffect, useId, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { Lang, UserProfile } from '../types';

// Assign an audience per feature, including mixed releases. Newest first.
type Feature = { audience: 'planning' | 'all' | 'admin' | 'account' | 'copy'; ar: string[]; en: string[] }
type Release = {id: string; date: string; features: Feature[]}
const releases: Release[] = [{id:'cutover-review',date:'2026-12-31',features:[{audience:'admin',ar:['متابعة حماية القراءة','في مركز الأمان والحماية راجع سجل الفحوصات وحالة الانتقال للقراءة والبحث عن المقاعد.'],en:['Reading protection','Open Security Center to review check history and the transition for reading and seat searches.']}]},{id:'study-revision',date:'2026-12-30',features:[{audience:'all',ar:['متابعة الدراسة','تابع نسبة الصفحة في كمّل من وين وقفت، وافتح مراجعة المادة بحقيبة الامتحان. ابحث عن أسئلة بالبحث والمفضلة وقيّم نتائج سَنَد. انشر تصحيحاً من خطأ علمي في نقاش المحاضرة.'],en:['Study progress','Check page position in Continue reading, open Subject review in Exam pack, find questions in Search & favorites and rate Sanad results. Report an error in lecture discussions to share corrections.']}]},{id:'overall-check',date:'2026-12-30',features:[{audience:'admin',ar:['مؤشر الأمان','من أمان المنصة افتح حالة الحماية ونشاط الأسبوع لمراجعة الدرجة وتفاصيل الجلسات.'],en:['Security score','Open Protection and weekly activity in Platform security for measured checks and session spikes.']}]},{id:'security-push',date:'2026-12-30',features:[{audience:'admin',ar:['تنبيهات الأمان','من أمان المنصة فعّل إشعارات هذا الجهاز وراجع مؤشرات النشاط الكثيف.'],en:['Security alerts','In Platform security, enable alerts for this device and review activity spikes.']}]},{id:'safety-tools',date:'2026-12-30',features:[{audience:'admin',ar:['الطوارئ والاستعادة','مركز الأمان ← أمان المنصة. أوقف دخول الطلبة والكتابة ٣٠ دقيقة أو استرجع مادة أو تبليغاً أو حصة خلال ٣٠ يوماً.'],en:['Emergency and recovery','Security center → Platform security. Pause student admissions and content writes for 30 minutes or recover courses, notices and classes within 30 days.']}]},{id:'staff-confirmation',date:'2026-12-30',features:[{audience:'admin',ar:['تأكيد إدارة الحسابات','في إدارة الحسابات أدخل كلمة مرورك الحالية عند إنشاء أو تعديل حساب كادر أو إعادة تعيين كلمة مروره.'],en:['Confirm staff changes','In Account management enter your current password when creating, updating or resetting staff accounts.']}]},{id:'db-run-history',date:'2026-12-30',features:[{audience:'admin',ar:['سجل الفحوصات','في مركز الأمان والحماية افتح أمان المنصة لمتابعة مؤشر قاعدة البيانات والنتائج السابقة.'],en:['Check history','Open Platform security in Security center for the database score and past checks.']}]},{id:'sidebar-privacy',date:'2026-12-30',features:[{audience:'all',ar:['الإعدادات والخصوصية','من القائمة الجانبية ثبّت حتى ٤ اختصارات للرئيسية، وافتح آخر ملفاتك وتحكّم بمشاركة الإحصائيات.'],en:['Settings & privacy','Use the sidebar to pin up to four home shortcuts, reopen recent files and control usage sharing.']}]},{id:'daily-protection',date:'2026-12-29',features:[{audience:'admin',ar:['الفحص اليومي','مركز الأمان والحماية ← أمان المنصة. راجع حالة صلاحيات البيانات والدعوات كل يوم الساعة ٩:٢٠ صباحاً بتوقيت كربلاء المقدسة.'],en:['Daily protection check','Security center → Platform security. Review data permissions and invitations daily at 09:20 Holy Karbala.']}]},{id:'invite-health',date:'2026-12-29',features:[{audience:'admin',ar:['مراقبة الدعوات','من حالة الحماية ونشاط الأسبوع راجع محاولات الدعوات خلال آخر ٢٤ ساعة وتنبيه بلوغ حد الشبكة.'],en:['Invitation monitoring','In Protection and weekly activity, review the past 24 hours of failed invitations and network alerts.']}]},{id:'protected-student-login',date:'2026-12-29',features:[{audience:'all',ar:['تحديث دخول الطلبة','من شاشة الدخول استخدم الرمز الجديد ابتداءً من ١ كانون الثاني ٢٠٢٧ الساعة ٩ صباحاً بتوقيت كربلاء المقدسة، مرة لكل متصفح. خذه من الإدارة ولا تنشره.'],en:['Student sign-in update','On the sign-in page use the replacement code once per browser from 1 Jan 2027 at 9 AM Holy Karbala. Get it privately from the administration.']}]},{id:'notice-push',date:'2026-12-28',features:[{audience:'all',ar:['إشعارات الخلفية','من التبليغات الرسمية اسمح بالإشعارات ثم فعّل إشعارات الخلفية على جهازك بدون عرض نص التبليغ.'],en:['Background alerts','In Announcements, allow notifications then enable background alerts. Notice text stays private.']}]},{id:'device-check',date:'2026-12-28',features:[{audience:'all',ar:['فحص جهازي','من علامة الاستفهام بالشريط الرئيسي افتح دليل البرنامج ثم فحص جهازي لتجربة الاتصال والتخزين وفتح PDF والصوت وحركة سَنَد ومعرفة حالة إذن الإشعارات.'],en:['Check my device','Open the top bar question mark → Program guide → Check my device to test connectivity, storage, PDF rendering, audio and Sanad motion, and review notification permission.']}]},{id:'audit-details',date:'2026-12-28',features:[{audience:'admin',ar:['تفاصيل سجل الإدارة','إدارة المنصة ← الاستهلاك وسجل الإدارة. راجع الدور والوجبة والنتيجة ومرجع العمليات المرتبطة عند توفّرها.'],en:['Audit details','Platform management → Usage and admin log. Check role, shift, result and linked operation reference when available.']}]},{id:'weekly-presence',date:'2026-12-28',features:[{audience:'all',ar:['نشاط الأسبوع','بالشريط الرئيسي يظهر نشاط آخر ٧ أيام. بعد أسبوع خمول، الطالب يدخل برمز فعّال. الكادر مستثنى.'],en:['Weekly activity','The header shows the last 7 days. Students re-enter a valid code after a week of inactivity. Staff are exempt.']},{audience:'admin',ar:['حالة الحماية','إدارة المنصة ← مركز الأمان والحماية ← أمان المنصة ← حالة الحماية ونشاط الأسبوع.'],en:['Protection status','Platform management → Security center → Platform security → Protection and weekly activity.']}]},{id:'pulse-activity',date:'2026-12-28',features:[{audience:'admin',ar:['تفاصيل النشاط','إدارة المنصة ← نبض المنصة. اختر القياسات الجديدة فقط ووسّع تفاصيل البطء. يظهر اسم الملف ونطاق الرابط الخارجي عند فحص الملفات.'],en:['Activity details','Platform management → Platform pulse. Select new measurements only and expand slow operations. File scans show external titles and hosts.']}]},{id:'pulse-score',date:'2026-12-28',features:[{audience:'admin',ar:['أداء العمليات','إدارة المنصة ← نبض المنصة. افتح أداء العمليات لمعرفة طريقة الحساب. يظهر تنبيه إذا تضاعفت الفتحات وكانت الفترة السابقة تضم ٢٠ فتحة على الأقل.'],en:['Operation performance','Platform management → Platform pulse. Expand Operation performance for the formula. A notice appears when opens double from at least 20 in the prior period.']}]},{id:'pulse-views',date:'2026-12-27',features:[{audience:'admin',ar:['دقة العدّ','إدارة المنصة ← نبض المنصة. استبعدنا فتح التبويب التلقائي عند التحديث وحسّنّا تصنيف الأجهزة.'],en:['Counting accuracy','Platform management → Platform pulse. Automatic tab restoration on reload is excluded and device detection improved.']}]},{id:'staff-safety',date:'2026-12-27',features:[{audience:'admin',ar:['حماية الحسابات والملفات','إدارة الحسابات ← اختر ممثلاً أو أستاذاً للحذف أو توليد كلمة مؤقتة لمدة ١٥ دقيقة. حماية الملفات ← سلة المحاضرات تمنع الحذف النهائي من الواجهة قبل ٣٠ يوماً.'],en:['Staff and file protection','Manage accounts → select a representative or teacher for deletion or a 15-minute reset. File recovery → Lecture trash delays permanent removal in the app for 30 days.']}]},{id:'secret-visibility',date:'2026-12-27',features:[{audience:'all',ar:['إظهار وإخفاء','اضغط العين داخل حقل كلمة المرور أو رمز الدخول أو المقعد للتأكد من كتابتك. يختفي المحتوى عند مغادرة الحقل.'],en:['Show and hide','Use the eye inside password, invitation and seat code fields. The value hides when you leave the field.']},{audience:'admin',ar:['عداد الدعوات','إدارة رموز الدعوة تعرض الوصف والاستخدامات والمتبقي. تُحسب مرات قبول الرمز حتى لنفس الطالب.'],en:['Invitation counts','Invite Codes Manager separates descriptions, redemptions and remaining uses. Repeat redemptions count.']}]},{id:'equal-admins',date:'2026-12-27',features:[{audience:'admin',ar:['حسابا الإدارة','إدارة المنصة ← إدارة الحسابات ← حسابا الإدارة. صلاحيات متساوية ومصادقة مستقلة لكل حساب.'],en:['Equal administrators','Platform management → Manage accounts → Administrators. Both accounts have equal permissions and separate MFA.']}]},{id:'private-invites',date:'2026-12-27',features:[{audience:'admin',ar:['حماية رموز الدعوة','إدارة المنصة ← إدارة رموز الدعوة ← عرض الرمز. أدخل كلمة مرور الأدمن لعرض رمز واحد لمدة ٣٠ ثانية.'],en:['Private invitations','Platform management → Invite Codes Manager → Reveal code. Confirm the admin password to show one code for 30 seconds.']}]},{id:'pulse-inventory-v3',date:'2026-12-27',features:[{audience:'admin',ar:['حصص الخدمات وفحص المجلدات','من إدارة المنصة ← نبض المنصة، سجّل استهلاك الخدمات يدوياً وافحص مجلدات المحاضرات والملفات الفارغة.'],en:['Service quotas and folder checks','In Platform management → Platform pulse, save manual service readings and check lecture subfolders and empty files.']} ]},{id:'pulse-health-v2',date:'2026-12-26',features:[
 {audience:'admin',ar:['صحة المنصة','بإدارة المنصة ← نبض المنصة، راجع حدود التخزين وافحص روابط المخازن. اضغط أي ميزة لمشاهدة اقتراحات الطلاب.'],en:['Platform health','Under Platform management → Platform pulse, check storage thresholds and file inventories. Select a feature for suggestions.']},
 {audience:'all',ar:['رأيك بالميزات','بعد تكرار الاستخدام اختار «اقتراح» لتحديد التحسين. أسفل ملخّص المحاضرة تگدر تقيّم فائدته أو تتخطّى.'],en:['Feature feedback','After repeated use select Suggest to pick an improvement. Rate or skip a lecture summary below its text.']}
]},{id:'sanad-five-v1',date:'2026-12-26',features:[{audience:'all',ar:['سَنَد 5.0','اضغط سَنَد واسأله باللهجة العراقية عن القوانين وميزات البرنامج. اختار البحث بالمحاضرات والملخصات أو القسم المقصود. في يومي تظهر اقتراحات الامتحان القريب والأخطاء المتكررة عند توفر بياناتها.'],en:['Sanad 5.0','Tap Sanad for more formula and app answers, lecture search and clarification options. My day suggests upcoming exam and mistake reviews when data is available.']} ]},{id:'pulse-shortcuts-v1',date:'2026-12-26',features:[{audience:'all',ar:['الإعدادات والخصوصية','بالمحاضرات والمواد يگدر الطالب يفعّل التخصيص على جهازه ويثبّت اختصاراته ويرجع لآخر خمسة ملفات. التقييم اختياري بعد تكرار الاستخدام.'],en:['Shortcuts & privacy','In Lectures and materials students can enable on-device suggestions, pin shortcuts and reopen five recent files. Optional ratings follow repeated use.']} ]},{id:'platform-pulse-v1',date:'2026-12-26',features:[
 {audience:'admin',ar:['نبض المنصة','من إدارة المنصة افتح نبض المنصة، اختر الفترة والجهاز واضغط الميزة لمقارنة استخدامها.'],en:['Platform pulse','In Platform management open Platform pulse, filter by period and device, then select a feature to compare usage.']},
 {audience:'all',ar:['خصوصية الاستخدام','في المحاضرات والمواد يقدر الطالب يوقف مشاركة العدادات المجمعة من الإعدادات والخصوصية.'],en:['Usage privacy','Students can turn off aggregate counts under Settings & privacy in the sidebar.']}
]},{id:'planning-staff-v1',date:'2026-12-26',features:[
  {audience:'admin',ar:['تفويض الجدول والمقاعد','إدارة الجدول والمقاعد مفعّلة للممثلين والأساتذة. من إدارة الحسابات تگدر تلغي كل صلاحية وحدها.'],en:['Delegate planning','Timetable and seat access start enabled for teachers and representatives. Revoke either separately in Manage accounts.']},
  {audience:'planning',ar:['الجدول والقاعات','من الجدول والقاعات اختر مرحلتك للإدارة حسب تفويضك. الممثل بوجبته والأستاذ بالوجبتين.'],en:['Timetable and rooms','Open Timetable and rooms to manage your stage as assigned. Representatives work in their period and teachers in both.']}
]},{id:"device-install-v1",date:"2026-12-26",features:[{ audience: 'all',ar:["تثبيت التطبيق","من القائمة الجانبية اختار تثبيت التطبيق واتّبع خطوات جهازك. احفظ المحاضرات من داخل التطبيق المثبّت لاستخدامها بدون إنترنت."],en:["Install the app","Choose Install app in the sidebar for device instructions. Save lectures inside the installed app for offline use."]}]},{id:"staff-period-v1",date:"2026-12-26",features:[{ audience: 'admin',"ar":["صلاحيات ممثلي الشُعب","من إدارة الحسابات يحدّد المدير دراسة الممثل ومرحلته. صلاحيات النشر والتعديل والحذف والنسخ والاختبارات والإشراف مستقلة لكل أستاذ وممثل."],"en":["Representative access","Administrators assign a period and stage in Manage accounts. Set publishing, editing, deletion, copying, quizzes and moderation independently for teachers and representatives."]}]},{id:"sanad-sections-v1",date:"2026-12-26",features:[{ audience: 'all',"ar":["سَنَد يدلّك على الأقسام","اكتب بسَنَد «الأسئلة» حتى تختار من الأقسام المتاحة مثل صندوق الأسئلة بالدردشة أو أسئلة المراجعة بالحقيبة أو تحدّي اليوم. اكتب «المكتبة» للتمييز بين مكتبة الطلاب والبحث والمفضلة. «بمحاضراتي» يخصّ بحث المحتوى."],"en":["Find sections with Sanad","Type “questions” in Sanad to choose among available sections such as the chat question box, exam pack review questions and daily challenge. Type “library” to distinguish Student library from Search & favorites. Use “In my lectures” for content."]}]},{id:"sanad-close-search-v1",date:"2026-12-26",features:[{ audience: 'all',"ar":["إغلاق سَنَد والبحث","بسَنَد اكتب «ابحث عن قانون أوم» أو «وين ألكه قانون أوم بمحاضراتي؟». يشمل البحث العناوين وبعض المصطلحات العربية والإنجليزية. «نتيجة قريبة» تعني أن بعض الكلمات فقط تطابقت."],"en":["Sanad chat and search","In Sanad, type “Search for Ohm’s law” or “Where is Ohm’s law in my lectures?”. Search includes titles and selected Arabic and English terms. Related results match only some words."]}]},{id:"sanad-saved-v1",date:"2026-12-24",features:[{ audience: 'all',"ar":["بمحاضراتي","من سهم سَنَد اختار «بمحاضراتي» واكتب كلمات بلغة المصدر. يشمل البحث ملخصات الذكاء الاصطناعي والأسئلة وأجوبتها المحفوظة، ملاحظاتك ومقتطفاتك وبطاقاتك ودفتر القوانين ونص PDF المحفوظ. اضغط «التالي» للتنقل أو افتح الصفحة إذا ظهر رقمها. افتح PDF مرة وأنت متصل لتجهيز القارئ. الصور بلا نص ما تنبحث."],"en":["In my lectures","Choose In my lectures from Sanad’s arrow. Enter keywords to search available AI summaries, saved Q&A, personal notes, excerpts, cards, formulas and offline PDF text. Use Next or open the cited page when available. Open a PDF online once to prepare the reader. Image-only pages are not searchable."]}]},{id:"sanad-local-help-v1",date:"2026-12-24",features:[{ audience: 'all',"ar":["اسأل سَنَد","اسأل سَنَد «شلون أحفظ محاضرة بدون نت؟» أو «شلون أحسب التيار؟». يبحث بالدليل وقوانين الدوائر محلياً ويعرض مثالاً أو خطوات. «افتح القسم» ينتقل للأداة عند توفرها. الأمثلة بأرقام توضيحية."],"en":["Ask Sanad","Ask Sanad “How to save a lecture offline?” or “How to calculate current?”. Local guide and circuit lookups show steps or illustrative examples. Open section takes you to the tool when available."]}]},{
 id:"ootul-ilm-v1",date:"2026-12-24",features:[{ audience: 'all',"ar":["أُوتُوا الْعِلْمَ","مرّر المؤشر فوق الشعار أو المسه حتى يتحرّك. اضغط اسم «أُوتُوا الْعِلْمَ» عند الدخول أو بالقائمة الجانبية لقراءة آية المجادلة ١١ ومعرفة سبب التسمية. أو اسأل سَنَد «شنو معنى اسم المنصة؟»."],"en":["Ootul Ilm","Hover over or touch the logo to animate it. Tap Ootul Ilm at sign-in or in the sidebar to read Al-Mujadilah 58:11 and learn about our name. Or ask Sanad “What does Ootul Ilm mean?”"]}]
},{
 id:"sanad-41-v1",date:"2026-12-24",features:[{ audience: 'all',"ar":["سَنَد الذكي 4.1","من سهم سَنَد اختار «شكلي وهدوئي» للّون واللبس وتلميحات الأزرار وهدوء الامتحان. جرّب «كمّل»، «شنو فاتني؟»، «درّبني» لخطة يومي و«ليلة الامتحان» للمراجعة. بالبحث والمفضلة اختار الكل واكتب حرفين واضغط بحث بعناوين المناقشات ووصفها."],"en":["Smart Sanad 4.1","Open Sanad’s arrow → Appearance & quiet for colors, outfits, button hints and exam quiet. Try Resume, What did I miss?, Coach for My day, or Exam night for review. In Search & favorites select All, type two characters and choose Search discussion titles and descriptions."]}]
},{
 id:'sanad-four-v1',date:'2026-12-23',features:[{ audience: 'all',ar:['سَنَد الذكي 4.0','فعّله من الشريط الرئيسي وجرّب النقر المزدوج على گبعته وخدوده وإيديه ورجليه أو اسحبه بسرعة. يقرأ وياك بالمحاضرة ويحتفل بنجاحك.'],en:['Smart Sanad 4.0','Enable Sanad in the top bar. Double-tap his cap, cheeks, hands or feet, or drag quickly. He reads with you during lectures and celebrates your wins.']}]
},{
 id:'sanad-flight-v1',date:'2026-12-23',features:[{ audience: 'all',ar:['سَنَد يطير وياك','انتقل من غيمة سَنَد إلى البحث أو الدردشة. يتبع مؤشر الكتابة ويتفاعل مع كل حرف، وترجع الغيمة عند مغادرة الحقل.'],en:['Sanad follows your typing','Switch from Sanad’s bubble to search or chat. He follows the cursor and reacts to keystrokes. The bubble returns when you leave the field.']}]
},{
 id:'sanad-version-3',date:'2026-12-23',features:[{ audience: 'all',ar:['سَنَد الذكي 3.0','اضغط على سَنَد، تلقى رقم الإصدار داخل غيمة الرد فوق كلامه.'],en:['Smart Sanad 3.0','Tap Sanad to see the version above his message inside the reply bubble.']}]
},{
 id:'sanad-writing-v1',date:'2026-12-23',features:[{ audience: 'all',ar:['سَنَد وقت الكتابة','فعّل سَنَد من الشريط الرئيسي واكتب في بحث المحاضرات أو الدردشة. اضغط الاقتراح لتبديل الكلمة فقط، بدون إرسال تلقائي. من السهم فعّل تعلّم الكلمات اختيارياً أو امسح عدّاداتها.'],en:['Sanad while typing','Enable Sanad in the top bar and type in lecture search or chat. Tap a suggestion to replace just that word. Use the arrow to opt into local word counts or clear them. No automatic sending.']}]
},{
 id:'sanad-variety-v1',date:'2026-12-23',features:[{ audience: 'all',ar:['سوالف سَنَد','اضغط سَنَد وجرّب «شكو ماكو» أو «ونسني». تتنوّع ردوده العراقية مع السؤال والحركة.'],en:['Sanad replies','Tap Sanad in Arabic and try “شكو ماكو” or “ونسني”. Iraqi Arabic replies rotate for chat and gestures.']}]
},{
 id:'linked-lectures-v1',date:'2026-12-23',features:[{ audience: 'admin',ar:['ربط المحاضرات','في المحاضرات والمواد تظهر 🔗 للأدمن بجانب المحاضرة المرتبطة. من التعديل استبدل الملف للدراستين أو اختر فك الربط عند الحفظ. راجع تقدير المساحة من الاستهلاك وسجل الإدارة.'],en:['Linked lectures','In Lectures and materials admins see 🔗 beside linked lectures. Edit to replace one file for both periods or unlink on save. Check the estimate in Usage & admin activity.']}]
},{
 id:'security-center-v1',date:'2026-12-23',features:[{ audience: 'admin',ar:['مركز الأمان والحماية','من إدارة المنصة اختر أمان المنصة للتنبيهات أو أمان حسابي لمراجعة الجلسات. افتح أي قسم لعرض تفاصيله بعرض الصف.'],en:['Security center','In Platform management open Security center for Platform security alerts or My account sessions. Expand a section to see full-width details.']}]
},{
 id:'login-guard-v1',date:'2026-12-23',features:[{ audience: 'all',ar:['حماية الدخول','في شاشة الدخول، بعد خمس محاولات خاطئة لرمز الطالب خلال الدقيقة انتظر دقيقة ثم جرّب مجدداً.'],en:['Sign-in protection','On the sign-in screen, wait a minute before retrying after five incorrect student codes in a minute.']}]
},{
 id:'sanad-six-v1',date:'2026-12-23',features:[{ audience: 'all',ar:['سَنَد يقترح ويدلّك','اكتب أول حرفين من المادة أو المحاضرة في الحقل الشفاف. من السهم فعّل ذاكرة المواد اختيارياً أو اسأل «وين زر الصوت؟» حتى يشير إله.'],en:['Sanad suggestions and pointers','Type two letters of a course or lecture in the transparent field. Use the arrow to opt into subject memory or ask “Where is sound?” for a pointer.']},{ audience: 'all',ar:['تحدّي اليوم وأوسمتي','من سهم سَنَد اختار تحدّي اليوم أو أوسمتي. يلبس نظارة عند القراءة ويمسك قلم وقت التحدّي. التقدم محلي لكل دراسة.'],en:['Daily challenge and badges','Use Sanad’s arrow to open Daily challenge or Badges. Look for glasses when reading and a pencil during challenges. Progress stays local per study period.']}]
},{
id:'sanad-cloud-chat-v1',date:'2026-12-23',features:[{ audience: 'all',ar:['غيمة سَنَد','اضغط سَنَد واكتب بالحقل مباشرة. الرد يظهر بغيمة والسهم يفتح الاختصارات وإخفاء سَنَد.'],en:['Sanad speech bubble','Tap Sanad and type directly. Replies appear in a speech bubble. Use the arrow for shortcuts or Hide Sanad.']}]
},{
id:'sanad-smart-v2',date:'2026-12-22',features:[{ audience: 'all',ar:['سَنَد الذكي','فعّله يم النوتة، اسحبه بإصبعك أو الماوس واضغط عليه للسؤال. جرّب «وديني للرياضيات» أو «مؤقت ربع ساعة». دگّتين على البطن للمزح. لإيقافه اختار إخفاء من المحادثة.'],en:['Smart Sanad','Enable beside the music note. Drag with touch or mouse and tap to chat. Try a course name or “timer 15”. Double tap the tummy for a joke. Choose Hide in chat to disable.']}]
},{
id:'sanad-companion-v1',date:'2026-12-22',features:[{ audience: 'all',ar:['سَنَد التفاعلي','اضغط شخصية سَنَد بجانب النوتة في الشريط الرئيسي لتفعيلها أو إخفائها. يتفاعل مع التمارين والإنجازات بعبارات عراقية ويبتعد عن مساحة القراءة.'],en:['Sanad companion','Toggle the character beside the music note on the main bar. Sanad reacts to practice and achievements, leaving reading space clear.']},{ audience: 'copy',ar:['بطاقة النسخ','افتح المادة واضغط نسخ. تظهر الخيارات أسفل الاختصارات مباشرة.'],en:['Copy panel','Open a subject and choose Copy. The panel opens directly below the shortcuts.']}]
},{
id:'sound-note-v1',date:'2026-12-22',features:[{ audience: 'all',ar:['نوتة الصوت','من الشريط الرئيسي اضغط النوتة لتشغيل أو كتم النغمات وشرح سَنَد. تبقى إعدادات جرس الدردشة مستقلة.'],en:['Sound control','Use the music note on the main bar to toggle tones and guide narration. Chat notifications stay separate.']}]
},{
id:'topic-source-v1',date:'2026-12-22',features:[{ audience: 'copy',ar:['تحديد المحاضرات','بنسخ المادة اختار محاضرات محددة وحدد من الشبكة. العدد يظهر بزر النسخ.'],en:['Lecture selection','Choose Selected lectures when copying a course. Select from the grid and check the count on the copy button.']},{ audience: 'all',ar:['مرفق عند إنشاء النقاش','من المناقشات الدراسية ← نقاش جديد، اختار المادة ثم مرفق اختياري لربط محاضرة أو ملف أو رابط بأول مشاركة.'],en:['Discussion attachment','Under Study discussions → New discussion choose a subject and optional lecture, file or link for the first post.']}]
},{
 id:'topic-files-v1',date:'2026-12-22',features:[{ audience: 'copy',ar:['النسخ بين الدراستين','افتح المادة من المحاضرات والمواد ثم نسخ للصباحي أو للمسائي. للأدمن والأستاذ والممثل ضمن مرحلته. يبقى الأصل بلا إعادة رفع.'],en:['Copy across periods','In Lectures and materials open a subject, then Copy to morning or evening. Admins and stage staff can reuse files without removing the originals.']},{ audience: 'all',ar:['روابط المناقشات','بالدردشة العامة اختار المناقشات الدراسية. الصق رابط HTTPS أو اربط محاضرة من ملف المادة.'],en:['Discussion links','In Program chat → Study discussions paste an HTTPS link or link a lecture from Course file.']},{ audience: 'all',ar:['مرفقات المناقشات','من الدردشة العامة ← المناقشات الدراسية افتح نقاش واختار «ملف من الجهاز» لإرسال ملف بأي صيغة لحد ٢٠ ميغابايت.'],en:['Discussion files','In Program chat → Study discussions open a topic and select Device file to send any file up to 20 MB.']}]
},{
 id:'subject-rooms-v1',date:'2026-12-21',
 features:[{ audience: 'all',ar:['المناقشات الدراسية','من الدردشة العامة افتح المناقشات الدراسية، اختار المادة واسأل أو شارك ملخّص. تلقى النقاشات المنتهية بالأرشيف، والتدريب بعلامة الاستفهام بجانب المرحلة.'],en:['Study discussions','In Program chat open Study discussions, select a subject and ask or share a summary. Find expired topics in the archive and training beside the stage.']}]
},{
 id:'lecture-image-clarity-v1',date:'2026-12-21',
 features:[{ audience: 'all',"ar":["تحسين وضوح المحاضرات","افتح صورة محاضرة واضغط «تحسين وضوح الصورة»، أو افتح صفحة PDF واضغط «تحسين وضوح الصفحة». حرّك الفاصل لمقارنة الأصل بالمحسّن. «تنزيل نسخة PNG» يحفظ صورة منفصلة للصفحة الحالية. تأكّد من الأرقام والرموز بالأصل."],"en":["Enhance lecture images","Open a lecture image and select Enhance image, or use Enhance page on a PDF. Move the divider to compare. Download PNG copy saves a separate image of the current page. Check symbols and numbers against the original."]},{ audience: 'all',"ar":["تكبير اختياري داخل عارض المحاضرة","التكبير بالذكاء الاصطناعي اختياري. إذا جهازك يدعم WebGPU، اختار ٢× أو ٤× ثم وافق على تحميل النموذج وتشغيله. يحتاج تقريبًا ٤٫٤ غيغابايت وذاكرة كافية. الإلغاء يوقف العملية وقد تبقى أجزاء محمّلة بالمتصفح."],"en":["Optional upscaling in the viewer","AI upscaling is optional. On a compatible WebGPU device select 2× or 4×, then Allow download and run. The model needs about 4.4 GB and sufficient memory. Cancel stops processing. Cached parts may remain."]}]
},{
 id:'device-mobile-back-20261221',date:'2026-12-21',
 features:[{ audience: 'all',"ar":["فتح البرنامج والرجوع بالموبايل","اختار الصباحي أو المسائي مرة وحدة. نفس المتصفح يتذكّر اختيارك حتى بعد الإغلاق، لحد ما تبدّل الدراسة أو تسجّل خروج. بالموبايل، رجوع يسدّ النافذة أو يرجّعك للمحاضرات. من الرئيسية اضغط رجوع مرتين خلال ثانيتين للخروج."],"en":["Reopening and mobile Back","Choose Morning or Evening once. This browser remembers it after closing until you switch or sign out. On mobile, Back closes the open panel or returns to Lectures. From home, press Back twice within two seconds to leave."]},{ audience: 'account',"ar":["الاسم والثقة","من المحاضرات افتح «أجهزتي وجلساتي» بالحساب السحابي. اختار «الاسم والثقة»، اكتب اسم الجهاز وحدد الثقة ثم احفظ. الثقة علامة تعريف فقط. موقع الشبكة التقريبي اختياري من كل متصفح. آخر اتصال يعني آخر تواصل للتطبيق، مو بالضرورة استخدام شخصي."],"en":["Name & trust","On Lectures open My devices & sessions with a cloud account. Choose Name & trust, give the browser a name, set trust and save. Trust is a label only. Approximate network location is optional per browser. Last app contact does not confirm human activity."]}]
},{
  id:'remember-study-period-v1',date:'2026-12-21',
  features:[{ audience: 'all',ar:['تثبيت الدراسة بعد التحديث','تحديث الصفحة بنفس التبويب يبقيك بالصباحي أو المسائي. للتغيير اضغط «تبديل الدراسة» بالقائمة الجانبية، أو سجّل خروج حتى تختار من جديد.'],en:['Keep your study period on refresh','Refreshing the same tab keeps Morning or Evening selected. Use Switch period in the sidebar or sign out to choose again.']}]
},{
 id:'one-narrator-2026-12-21',date:'2026-12-21',
 features:[{ audience: 'all',ar:['صوت واحد لكل درس','من دليل البرنامج اختار «جرّب وياي». الراوي نفسه يشرح ويشجّعك ويكمّل وياك للنهاية. صحّحنا تسجيل تأكيد الإنهاء وتقرير الأسبوع.'],en:['One narrator per lesson','Open Program guide → Try with me. The same Arabic narrator handles steps, feedback and completion. Fixed the session confirmation and weekly report clips.']}]
},{
  id:'sanad-iraqi-actions-2026-12-21',date:'2026-12-21',
  features:[{ audience: 'all',ar:['إدوارد وريّان بدروس سَنَد','افتح دليل البرنامج واختار تبديل الدراسة أو أي درس إضافي. اسمع الشرح بالعراقي حتى لو جهازك ما بيه صوت عربي.'],en:['Edward and Rayaan in Sanad lessons','Open Program guide and select Switch period or another extra lesson. Arabic narration now works without a device voice.']}]
},{
  id:'period-choice-2026-12-21',date:'2026-12-21',
  features:[{ audience: 'all',ar:['الدراسة الصباحية والمسائية',"عند الدخول اختار الدراسة الصباحية أو الدراسة المسائية. من القائمة الجانبية اضغط «تبديل الدراسة» للرجوع للاختيار. احفظ شغلك قبل التبديل. الحساب مشترك، والمحاضرات والتبليغات والجدول والامتحانات والدردشة والتقدّم منفصلة."],en:['Morning and evening study',"Choose Morning or Evening at entry. Save your work before using Switch period in the sidebar. Your account is shared. Lectures, notices, timetables, exams, chat and study progress are separate."]}],
},{
id:'study-companion-2026-12-21',date:'2026-12-21',features:[{ audience: 'all',"ar":["اختصارات الطالب","بالوضع الافتراضي، من محاضراتي اختار يومي، امتحاناتي، تبليغاتي أو ساعدني يا سَنَد. متقدم يفتح باقي الأدوات. فتح مسار الدراسة من يومي يفعّل متقدم."],"en":["Student shortcuts","On Lectures in default mode, choose My day, Exams, Notices or Help me, Sanad. Advanced shows all tools. Opening Study plan from My day enables Advanced."]},{ audience: 'all',"ar":["دروس سَنَد","بدّل الدرس من «اختار الشرح» للتدريب مباشرة أو اضغط الدرس التالي عند النهاية. الأمثلة الجديدة تستخدم صوت الجهاز المحلي إن توفر. إغلاق الدليل يرجّعك لنفس التبويب."],"en":["Sanad lessons","Choose a lesson to practise directly or use Next lesson at the end. New examples use local device voices when available. Close the guide to return to your tab."]},{ audience: 'all',"ar":["شنو فاتني؟","من يومي افتح «شنو فاتني؟» للملفات والتبليغات المضافة أو المعدّلة، واضغط «راجعت الإضافات» لتحديد بداية المراجعة الجاية على جهازك. بدّل سَنَد بين إيقاف ومختصر وتفاعلي للتشجيع المكتوب."],"en":["Catch up","My day → What did I miss? shows new or changed files and notices. Mark additions reviewed sets the next starting point on this device. Set Sanad to Off, Brief or Friendly for written hints."]},{ audience: 'all',"ar":["مراجعة الامتحان","من حقيبة الامتحان اختار المادة وافتح خريطة نقاط الضعف. اضغط اسم الملف لمراجعته. «أنقذني قبل الامتحان» يقسّم الدقائق ويزيد وقت التصحيح عند وجود أخطاء. البطاقات المستحقة من دفتر أخطائي تجي أولاً."],"en":["Exam review","Choose a subject in Exam pack and open Weak areas by file. Select a file to review it. Exam rescue gives more time to correction when mistakes exist. Due mistake cards appear first."]},{ audience: 'all',"ar":["وضع المشوار","في الحقيبة افتح وضع المشوار واضغط استمع لملخّص محفوظ أو إيقاف. تحتاج صوت محلي بلغة الملخص. بالحقيبة والبحث «السابقة حسب الرفع» تفتح محاضرة أقدم بنفس المادة."],"en":["Commute mode","In Exam pack open Commute mode and select Listen or Stop for saved summaries. You need a local voice in that language. In Search and Exam pack, Previous upload opens an earlier lecture in the subject."]},{ audience: 'account',"ar":["جلسات الحساب","من المحاضرات افتح أجهزتي وجلساتي لمراجعة جلسات الحساب السحابي. لإنهاء جلسة أخرى اضغط إنهاء الجلسة ثم تأكيد الإنهاء. نفس الجهاز ممكن يظهر أكثر من مرة."],"en":["Account sessions","On Lectures open My devices & sessions for your cloud account. Select End session then Confirm end for another session. Devices may repeat."]},{ audience: 'admin',"ar":["تقرير الإدارة","من الأمان والتنبيهات افتح تقرير اليوم لآخر ١٠٠ سجل. راجع الاستهلاك وسجل الإدارة لقيم الحقول المختارة قبل وبعد التعديل. تحذير التخزين عند ٨٠٪ من السعة التقديرية للملفات."],"en":["Admin report","Open Security & alerts → Today’s report for the last 100 records. Usage & admin activity shows selected field changes and warns at 80% of estimated file storage."]}]
},{
  id:'admin-alert-groups-2026-12-20',
  date:'2026-12-20',
  features:[{ audience: 'admin',
    ar:['للإدارة فقط · مراجعة التنبيهات','من إدارة المنصة ← الأمان والتنبيهات، افتح تفاصيل المجموعة أو اختَر الجديد فقط. العدد يعرض المجموعات الجديدة.'],
    en:['Admins only · Review alerts','Under Platform management → Security & alerts, expand a group or select New only. The badge counts new groups.']
  }],
},{
  id:'sanad-practice-2026-12-20',
  date:'2026-12-20',
  features:[{ audience: 'all',ar:['سَنَد وياك بالتدريب','من علامة الاستفهام اختار «جرّب وياي». إذا توقّفت، سَنَد يلمّحلك وبعد محاولتين غلط يورّيك الخطوة. بنهاية التدريب تگدر تتذكّر إكمال الدرس بهالمتصفّح. «اللفظ مو صحيح؟» يفتح ملاحظة ترسلها إنت ببريدك.'],en:['Practise with Sanad','Choose Try with me under the question mark. Sanad offers a hint if you wait and demonstrates after two mistakes. Optionally remember completion in this browser. Use Report pronunciation to draft a note you send by email.']}],
},{
  id:'iraqi-narrators-2026-12-20',
  date:'2026-12-20',
  features:[{ audience: 'all',
    ar:['ثلاثة أصوات عراقية بالدليل','من علامة الاستفهام اختار «اسمع وشوف» أو «جرّب وياي». سمير وإدوارد وريّان يشرحون حسب الموضوع. غيّر السرعة من أسفل الشرح إذا تحب.'],
    en:['Three Iraqi Arabic narrators','In Arabic, open the question mark and choose Watch & listen or Try with me. Samir, Edward and Rayaan narrate different topics. Adjust speed below the lesson.']
  }],
},{
  id:'guided-practice-2026-12-19',
  date:'2026-12-19',
  features:[{ audience: 'all',
    ar:['جرّب وياي','اضغط علامة الاستفهام بصفحتك. اختار «اسمع وشوف» لمثال بصوت عراقي أو «جرّب وياي» حتى تطبّق خطوة بخطوة. التدريب ما يحفظ إجاباتك وما يرسل رسائل.'],
    en:['Try with me','Open the question mark on your page. Choose Watch & listen for a narrated example or Try with me to practise step by step. Practice saves no answers and sends no messages.']
  }],
},{

  id:'student-workspace-2026-12-19',
  date:'2026-12-19',
  features:[{ audience: 'all',
    ar:['خطة حسب وقتك','اختر متقدم ← يومي للخطّة والتراكم وتقرير الأسبوع. استخدم «أنجزت» في الحقيبة أو البحث، و«تشغيل الصوت» بجانب أدوات الطالب للنغمات الاختيارية.'],
    en:['Plan around your time','Choose Advanced → My day for planning, backlog and weekly progress. Mark done in Exam pack or Search. Enable sound beside Student tools for optional tones.']
  },{ audience: 'all',
    ar:['ليلة الامتحان','احفظ مقتطفات وبطاقات من مساعد صفحة PDF وراجعها في حقيبة الامتحان. من البحث والمفضلة افحص نصوص الملفات وقارن تغيّر الصفحات.'],
    en:['Exam night','Save excerpts and cards from the PDF page assistant and review them in Exam pack. Search & favorites scans PDF text and compares page changes.']
  },{ audience: 'all',
    ar:['أدوات هندسية','في أدوات الطالب جرّب حساب الدوائر ورسم الإشارات والتقرير والقاموس الهندسي والطبي والتحويلات الجديدة.'],
    en:['Engineering tools','Open Student tools for circuits, signal plots, lab reports, engineering and medical terms and new conversions.']
  },{ audience: 'all',
    ar:['مشاركة المرحلة','من الدردشة العامة اختر + ثم صندوق الأسئلة. من قناة المرحلة افتح اختبار مباشر للانضمام برمز الجولة.'],
    en:['Class participation','In Program chat select + → Question box. In a stage channel open Live quiz and join by code.']
  }]
},{

  id: 'security-triage-2026-12-19',
  date: '2026-12-19',
  features: [{ audience: 'admin',
    ar: ['أولوية التنبيهات', 'من إدارة المنصة افتح «الأمان والتنبيهات» لمعرفة أولوية المراجعة وسبب الرفض والخدمة في السجلات الجديدة.'],
    en: ['Alert priority', 'Open Admin → Security & alerts to see review priority, rejection reasons and affected services for new events.'],
  }],
},{
  id: 'admin-verification-2026-12-16',
  date: '2026-12-16',
  features: [{ audience: 'admin',
    ar: ['حماية حساب المدير', 'افتح إدارة المنصة لربط تطبيق المصادقة ومراجعة تنبيهات طلبات الإدارة المرفوضة في «الأمان والتنبيهات».'],
    en: ['Admin protection', 'Open Admin to link your authenticator and review repeated request denials in Security & alerts.'],
  }],
},{
  id: 'security-alerts-2026-12-16',
  date: '2026-12-16',
  features: [{ audience: 'admin',
    ar: ['تنبيهات الإدارة', 'من إدارة المنصة افتح «الأمان والتنبيهات» لمراجعة تغييرات الإعدادات والحذف غير المعتاد.'],
    en: ['Admin alerts', 'Open Security & alerts in Admin to review settings changes and unusual deletions.'],
  }],
},{
  id: 'compact-guides-2026-12-16',
  date: '2026-12-16',
  features: [{ audience: 'all',
    ar: ['دليل الصفحة', 'اضغط علامة الاستفهام داخل شريط الصفحة لفتح دليلها. تستمر مزامنة المواد والتبليغات بالخلفية من دون عرض الوقت أعلى الصفحة.'],
    en: ['Page guide', 'Select the question mark in the page toolbar for help. Materials and notices still sync in the background without a timestamp above the page.'],
  }],
},{
  id: 'local-review-usage-2026-12-16',
  date: '2026-12-16',
  features: [{ audience: 'all',
    ar: ['مراجعة الحل المصوّر', 'في العرض المتقدم، أرفق صورة حلّك داخل مساعد صفحة PDF إذا كان المتصفح يدعم نموذج الصور المحلي.'],
    en: ['Handwritten review', 'In Advanced view attach a solution photo in the PDF page assistant on browsers with a ready local vision model.'],
  },{ audience: 'admin',
    ar: ['متابعة الاستهلاك', 'من الإدارة افتح «الاستهلاك وسجل الإدارة» لمتابعة طلبات المتصفح والتغييرات المسجلة بعد تفعيل السجل.'],
    en: ['Usage tracking', 'In Admin open Usage & admin activity for browser requests and tracked changes after activity logging is enabled.'],
  }],
}, {
  id: 'backup-check-2026-12-16',
  date: '2026-12-16',
  features: [{ audience: 'admin',
    ar: ['التحقق من نسخ المحاضرات', 'من الإدارة ← حماية الملفات وصحة المنصة، افحص النسخ الجديدة محلياً لمعرفة الملفات المفقودة والمتغيّرة. تجد تعليمات نسخ قاعدة البيانات في دليل الإدارة.'],
    en: ['Lecture backup verification', 'Under Admin → File recovery & health, check new backups locally for missing or changed files. The Admin guide also covers database backups.'],
  }],
}, {
  id: 'display-mode-2026-12-15',
  date: '2026-12-15',
  features: [{ audience: 'all',
    ar: ['افتراضي ومتقدم', 'تبدأ بالأساسيات. اضغط «متقدم» في الشريط العلوي لفتح مسار الدراسة وأدوات الطالب، و«افتراضي» للرجوع. يحفظ المتصفح اختيار كل حساب.'],
    en: ['Default and Advanced', 'Start with essentials. Choose Advanced in the top bar for Study plan and student tools, then Default to return. This browser remembers each account’s choice.'],
  }],
}, {
  id: 'karbala-time-2026-12-15',
  date: '2026-12-15',
  features: [{ audience: 'all',
    ar: ['توقيت كربلاء المقدسة', 'تُعرض المواعيد والتبليغات والمراجعات وفق توقيت كربلاء المقدسة، حتى لو كان جهازك مضبوطاً على توقيت آخر.'],
    en: ['Karbala time', 'Schedules, notices and reviews use Karbala time, even if your device uses a different time zone.'],
  }],
}, {
  id: 'study-and-recovery-2026-12-15',
  date: '2026-12-15',
  features: [{ audience: 'all',
    ar: ['تخصيص الدراسة والتنزيلات','من المواد أو المحفوظة شغّل التركيز أو وضع الامتحان وتابع الملفات المتغيّرة والتنزيلات. افتح حاسبة التراكم في أدوات الطالب.'],
    en: ['Study preferences & downloads','From Subjects or Offline enable focus or exam mode and track changed files and downloads. Find Backlog calculator in Student tools.'],
  },{ audience: 'all',
    ar: ['مشاركات ومراجعة','من + في الدردشة شارك ملخصاً أو مقترحاً أو جلسة. جرّب مساعد الصفحة المحلي في قارئ PDF.'],
    en: ['Community and review','Use + in chat for contributions, suggestions and study sessions. Try the local page assistant in the PDF reader.'],
  },{ audience: 'admin',
    ar: ['سلة المحاضرات','في الإدارة استرجع المحاضرات وافحص الملفات وانسخها وتحكّم بظهور الأدوات.'],
    en: ['Lecture trash','In Admin restore lectures, check and back up files, and manage tool visibility.'],
  }],
}, {
  id: 'agenda-and-backup-2026-12-15',
  date: '2026-12-15',
  features: [{ audience: 'all',
    ar: ['جلساتي وواجباتي', 'من «يومي» رتّب أولوياتك، سجّل مهامك، صدّر موعداً أو انسخ دعوة للدردشة. من أدوات الطالب نزّل نسخة احتياطية شخصية.'],
    en: ['Sessions & tasks', 'In My day review priorities, track tasks, export events and copy invitations. Download a private backup from Student tools.'],
  },{ audience: 'all',
    ar: ['التعاون الدراسي', 'في نقاش المحاضرة أيّد سؤالاً أو جواباً، وفي مسار الدراسة بلّغ عن خطأ.'],
    en: ['Study collaboration', 'Endorse lecture questions or answers and report Study plan errors.'],
  }, { audience:'admin', ar:['حماية الملفات','في المواد تنبيه للتكرار ومهلة للتراجع عن حذف الملف.'], en:['File safeguards','Lectures warn about duplicates and allow undo before deletion.'] }],
}, {
  id: 'student-desk-2026-12-15',
  date: '2026-12-15',
  features: [{ audience: 'all',
    ar: ['قراءة ومراجعة', 'ظلّل صفحات PDF، قارن ملفين وابحث داخل الملفات المحفوظة من البحث والمفضلة. افتح المراجعة المتباعدة في حقيبة الامتحان والقاموس في أدوات الطالب.'],
    en: ['Reading and review', 'Highlight PDFs, compare files and search saved PDFs in Search & favorites. Find spaced review in Exam pack and a glossary in Student tools.'],
  },
  { audience: 'admin', ar:['إحصاءات التخزين','راجع إحصاءات التخزين في أدوات الطالب.'], en:['Storage overview','Check storage in Student tools.'] },{ audience: 'all',
    ar: ['يومي وحقيبة الامتحان', 'من المحاضرات والمواد، راجع يوم غيابك واحفظ ملفات المادة وراجع أخطاءك. استخدم أدوات الطالب للمعدل والغياب والتحويل والمؤقت.'],
    en: ['My day and Exam pack', 'In Lectures & Subjects review missed days, save course files and revisit mistakes. Find calculators, conversions and a timer in Student tools.'],
  },{ audience: 'all',
    ar: ['ملاحظات الصفحات والمفضلة', 'افتح ملاحظاتي وعلاماتي داخل قارئ PDF. استخدم Ctrl+K للبحث وتصدير ملاحظاتك وتفعيل المقارنة دون إنترنت وتمييز المفضلة بنجمة.'],
    en: ['Page notes and favorites', 'Open Notes & bookmarks in the PDF reader. Use Ctrl+K to search, export notes, compare offline and star favorites.'],
  }],
}, {
  id: 'contact-us-2026-12-15',
  date: '2026-12-15',
  features: [{ audience: 'all',
    ar: ['تواصل معنا', 'من القائمة الجانبية أو شاشة الدخول، افتح رسالة بريد لطلب المساعدة أو اقتراح تطوير.'],
    en: ['Contact us', 'Open an email from the sidebar or sign-in screen to ask for help or suggest an improvement.'],
  }],
}, {
  id: 'program-chat-unread-2026-12-15',
  date: '2026-12-15',
  features: [{ audience: 'all',
    ar: ['عداد رسائل الدردشة', 'الرقم بجانب «الدردشة العامة» في القائمة يبيّن عدد الرسائل والردود الجديدة في القنوات غير المكتومة.'],
    en: ['Unread chat count', 'The number beside Program chat in the menu shows new messages and replies from unmuted channels.'],
  }],
}, {
  id: 'subject-sync-and-compact-headers-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['أسماء المواد المحدّثة', 'الحصص المرتبطة بالمادة تستخدم اسمها الحالي في الجدول ومسار الدراسة.'],
    en: ['Current subject names', 'Linked classes use the current name in the timetable and Study Plan.'],
  },
  { audience: 'admin', ar:['رفع المحاضرات','قائمة الرفع تعرض اسم المادة الحالي ورمزها. أدوات الإدارة العلوية بسطر واحد.'], en:['Lecture uploads','The upload list shows each current subject name and code. Admin controls now share one row.'] }, { audience: 'all',
    ar: ['رؤوس صفحات أقصر', 'شوف دليل الاستخدام ووقت المزامنة في نفس السطر. المحفوظة أوفلاين والدردشة العامة تجمع أدواتها العلوية في سطر واحد، وتبقى مقدّمة التبليغات في سطرين.'],
    en: ['Compact page headers', 'Find the user guide and sync time in the same row. Saved Offline and Program chat put their top controls in one row. The Announcements header takes two rows.'],
  }],
}, {
  id: 'student-workflow-updates-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['كمّل من وين وقفت', 'من «المحاضرات والمواد» ارجع إلى آخر ملف وآخر صفحة PDF فتحتها داخل البرنامج على هذا المتصفح.'],
    en: ['Continue reading', 'From Lectures & Subjects, return to the last file and PDF page you viewed inside the app in this browser.'],
  }, { audience: 'all',
    ar: ['أسئلة أراجعها', 'في مسار الدراسة، ارجع للأسئلة التي علّمتها للمراجعة أو اختلفت إجابتك فيها عن المفتاح.'],
    en: ['Questions to review', 'In Study plan, revisit marked questions and questions where your choice differed from the answer key.'],
  }, { audience: 'all',
    ar: ['وقت المزامنة وتغييرات المواعيد', 'يظهر وقت مزامنة المواد والتبليغات أعلى الصفحات، وفي «آخر التغييرات» داخل مسار الدراسة يظهر وقت مزامنة الجدول والموعد والقاعة قبل التعديل وبعده.'],
    en: ['Sync times and timetable changes', 'Find the materials and notices sync time above page content. Study plan’s Recent changes shows the last timetable sync and previous and current times and rooms.'],
  }, { audience: 'all',
    ar: ['أضف الامتحان إلى تقويمك', 'من بطاقة الامتحان في «الجدول والقاعات»، نزّل الموعد بتوقيت كربلاء المقدسة وافتحه في تطبيق التقويم.'],
    en: ['Add exams to your calendar', 'From an exam card in Timetable and rooms, download the Karbala-time event and open it in your calendar app.'],
  }],
}, {
  id: 'online-count-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['تحسين عدّاد المتصلين', 'عدّاد «متصل» في الشريط العلوي يتابع النشاط حتى عند تغيير التبويب ما دام المتصفح يعمل، ويتحدّث عند الرجوع للبرنامج. العداد يغطي آخر ٩٠ ثانية.'],
    en: ['Improved online count', 'The top-bar “Online” count tracks activity while the browser can run in the background and refreshes when you return. It covers the last 90 seconds.'],
  }],
}, {
  id: 'program-page-guides-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['أدلة استخدام لكل صفحة', 'اضغط «دليل الاستخدام» في الصفحة التي تستخدمها. ودليل البرنامج المختصر موجود في الشريط العلوي.'],
    en: ['Guides for each page', 'Select “User guide” on the page you are using. Find the quick Program guide in the top bar.'],
  }],
}, {
  id: 'optional-study-choices-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['اختيارات الأسئلة صارت اختيارية', 'في محرّر السؤال بمسار الدراسة، تظهر خانات الاختيارات بسطر واحد. إذا نُشر السؤال بدونها، يمكن للمساعد اقتراح اختيارات بعد الحل. ملف الشرح والصفحة والمعاينة في سطر واحد أيضًا.'],
    en: ['Optional study question choices', 'The question editor puts the optional choices in one row. If a question has no choices, the tutor can suggest them after solving. The reference file, page, and Preview also share a row.'],
  }],
}, {
  id: 'inline-personal-review-header-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['تحديث الجدول من بطاقة المراجعة', 'زر «تحديث الجدول» صار داخل بطاقة «المراجعة الشخصية» بجانب عنوانها.'],
    en: ['Refresh from the review card', 'Find “Refresh timetable” beside the title inside the Personal review card.'],
  }],
}, {
  id: 'inline-study-class-selector-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['اختيار الحصة بسطر واحد', 'في المراجعة الشخصية، يظهر عنوان «اختر الحصة» بجانب قائمته.'],
    en: ['Class selector on one line', 'In Personal review, the “Choose a class” label sits next to its selector.'],
  }],
}, {
  id: 'compact-study-question-toolbar-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['ترتيب أسئلة الحصة', 'في المراجعة الشخصية، يظهر اسم الحصة في قائمة الاختيار، ويجتمع ملف الحصة وأدوات الأسئلة في سطر واحد.'],
    en: ['Class questions toolbar', 'In Personal review, the class name appears in the selector, and the class file and question actions share one row.'],
  }],
}, {
  id: 'independent-study-question-cards-2026-12-13',
  date: '2026-12-13',
  features: [{ audience: 'all',
    ar: ['بطاقات أسئلة مستقلة', 'في مسار الدراسة، اضغط بطاقة السؤال المصغّرة لفتحه. اضغط «إضافة سؤال» لنشر كل سؤال ببطاقة مستقلة.'],
    en: ['Independent question cards', 'In the Study Plan, select a compact card to open its question. Use “Add question” to publish another independent card.'],
  }],
}, {
  id: 'open-exercise-editor-in-place-2026-12-12',
  date: '2026-12-12',
  features: [{ audience: 'all',
    ar: ['تحرير السؤال مباشرة', 'زر «تعديل السؤال والجواب» يفتح حقول التعديل مكان بطاقة التمرين ويضع المؤشر في خانة نص السؤال.'],
    en: ['Edit questions in place', 'Choose “Edit questions and answers” to open the editor directly in the exercise card, with the cursor in the question text.'],
  }, { audience: 'all',
    ar: ['حساب حل المعادلات', 'زر «احسب حل المعادلات» يطلب الحل الحسابي مباشرة في تمارين الرياضيات.'],
    en: ['Calculate equations', 'Select “Calculate the equations” to request the mathematical solution directly.'],
  }],
}, {
  id: 'solve-equations-from-images-2026-12-12',
  date: '2026-12-12',
  features: [{ audience: 'all',
    ar: ['حل المعادلات من الصورة', 'إذا كانت الصورة تعرض معادلات وحدها، يحاول المساعد إيجاد قيم المجهول أو الدالة. استخدم «إعادة الحل من السؤال» لتحديث جواب قديم.'],
    en: ['Solve equations from images', 'If an image shows equations without an explicit task, the tutor solves for the unknown values or functions. Use “Solve the question again” to update a saved answer.'],
  }],
}, {
  id: 'clear-answers-and-faster-chat-2026-12-12',
  date: '2026-12-12',
  features: [
    { audience: 'all',
      ar: ['النتيجة النهائية', 'يعرض حل التمرين نتيجته في بطاقة مستقلة بعد الخطوات، ويجمع فيها النتائج إذا كان السؤال فيه أكثر من جزء.'],
      en: ['Final answer', 'Exercise solutions finish with a separate card that includes the results of every part.'],
    },
    { audience: 'all',
      ar: ['دردشة أسرع', 'تظهر رسالتك لحظة الإرسال وتصل الردود الجديدة للقناة المفتوحة أسرع.'],
      en: ['Faster chat', 'See your message right away and get replies sooner while the channel is open.'],
    },
  ],
}, {
  id: 'program-chat-direct-messages-2026-12-12',
  date: '2026-12-12',
  features: [{ audience: 'all',
    ar: ['كتابة مباشرة في الدردشة', 'اكتب رسالتك أسفل القناة وأرسلها. علامة + تفتح إرفاق صورة أو ربط محاضرة عند الحاجة، والبحث له زر مستقل.'],
    en: ['Send messages in channels', 'Write and send at the bottom of the channel. Use + to attach an image or link a lecture when needed. Search has its own button.'],
  }],
}, {
  id: 'program-chat-and-study-timer-2026-12-12',
  date: '2026-12-12',
  features: [
    { audience: 'all',
      ar: ['الدردشة العامة', 'بعد تفعيلها من الإدارة، افتحها من القائمة الرئيسية واختر العام أو قناة مرحلتك. اضغط «دليل الاستخدام» للتعرّف على القنوات والإبلاغ.'],
      en: ['Program chat', 'Once enabled by an administrator, open Program chat in the main menu and choose Everyone or your stage. The user guide explains channels and reporting.'],
    },
    { audience: 'all',
      ar: ['الردود والتفاعلات', 'في الدردشة ونقاش المحاضرة، اقتبس الرسالة التي ترد عليها، أو عدّل ردّك، أو تفاعل معها بضغطة واحدة.'],
      en: ['Replies and reactions', 'Quote a message, edit your own reply, or react with one tap in chat and lecture discussions.'],
    },
    { audience: 'all',
      ar: ['تمارين وحل ذكي أسرع في المسائل الواضحة', 'سؤال المتابعة اختياري. يبدأ الحل من نص السؤال أو صورته، ويراجع صفحات المرجع القريبة عند الحاجة. يظهر الوقت المنقضي وتبقى المدة مع الحل.'],
      en: ['Exercises and focused AI solutions', 'The follow-up question is optional. AI starts with the question text or image and checks nearby source pages only if needed. Elapsed time is shown and saved with the solution.'],
    },
  ],
}];

function visibleReleases(user: UserProfile) {
  const admin = user.role === 'admin'
  const signedIn = user.cloudAccount && !user.temporaryPassword
  const copy = signedIn && (admin || (['teacher','chapter_representative'].includes(user.role) &&
    user.permissions?.includes('copy_courses')))
  return releases.map(release => ({
    ...release,
    features: release.features.filter(({audience}) =>
      audience === 'all' || (audience === 'planning' && signedIn && !admin &&
        ['teacher','chapter_representative'].includes(user.role) && user.permissions?.some(p=>p==='manage_schedule'||p==='manage_seats')) || (audience === 'admin' && admin) ||
      (audience === 'account' && signedIn && (admin || user.role === 'teacher' || user.role === 'chapter_representative')) ||
      (audience === 'copy' && copy))
  })).filter(release => release.features.length)
}

export function ReleaseNotes({ viewer, lang, mobile = false }: { viewer: UserProfile; lang: Lang; mobile?: boolean }) {
  const title = lang === 'ar' ? 'ما الجديد؟' : 'What’s new';
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const key = `enghub-seen-release:${viewer.id}`;
  const visible = visibleReleases(viewer);
  const latest = visible[0]?.id;
  const isUnread = () => {
    if (!latest) return false
    try {
      const seen = localStorage.getItem(key)
      const index = releases.findIndex(r => r.id === seen)
      return index < 0 || index > releases.findIndex(r => r.id === latest)
    } catch { return true }
  };
  const [unread, setUnread] = useState(isUnread);

  useEffect(() => {
    function refresh() {
      setUnread(isUnread);
    }
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('enghub-release-read', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('enghub-release-read', refresh);
    };
  }, [key, latest]);

  if (!latest) return null;
  return <>
    <button type="button" className={mobile ? 'btn btn-icon release-trigger' : 'btn release-trigger release-trigger--desktop'}
      title={title} aria-label={unread ? (lang === 'ar' ? 'ما الجديد؟ توجد ميزات جديدة' : 'What’s new? New features available') : title}
      onClick={() => {
        reactSanad('news')
        dialog.current?.showModal();
        setUnread(false);
        try {
          localStorage.setItem(key, latest);
          window.dispatchEvent(new Event('enghub-release-read'));
        } catch { /* The notice is read for this visit. */ }
      }}>
      <Sparkles size={17} />{!mobile && <span>{title}</span>}
      {unread && <span className="release-unread" aria-hidden="true" />}
    </button>
    <dialog className="release-dialog" aria-labelledby={titleId} ref={dialog} dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onClick={event => { if (event.currentTarget === event.target) dialog.current?.close(); }}>
      <header><h2 id={titleId}><Sparkles size={19} />{title}</h2>
        <button type="button" className="btn btn-icon" autoFocus aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          onClick={() => dialog.current?.close()}><X size={18} /></button></header>
      {visible.map(release => <section key={release.id}>
        <time dateTime={release.date}>{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en', {
          dateStyle: 'long', timeZone: 'UTC', calendar: 'gregory',
        }).format(new Date(release.date))}</time>
        <ul>{release.features.map(feature => <li key={feature.en[0]}>
          <strong>{feature[lang][0]}</strong><p>{feature[lang][1]}</p>
        </li>)}</ul>
      </section>)}
    </dialog>
  </>;
}
