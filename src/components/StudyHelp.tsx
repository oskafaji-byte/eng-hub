import type { Lang } from '../types';
import { GuideDialog } from './GuideDialog';

export function StudyHelp({ lang, mayEdit }: { lang: Lang; mayEdit: boolean }) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  return <GuideDialog mayEdit={mayEdit} topic="study" lang={lang} title={label('دليل مسار الدراسة', 'Study plan guide')} className="study-help" iconOnly>
        <section>
          <h3>{label('تعلّم بالمثال','Learn by example')}</h3>
          <p>{label('اضغط «اسمع وشوف» حتى تشوف مراجعة سريعة، أو «جرّب وياي» حتى تتدرّب على تأشير سؤال. تگدر تبدّل الشرح من القائمة. التدريب ما يسجّل إجابات ولا يغيّر خطّتك.','Choose Watch & listen for a quick review, or Try with me to practise marking a question. Switch lessons in the list. Practice records no answers and leaves your plan unchanged.')}</p>
          <p>{label('من علامة الاستفهام اختار «جرّب وياي». إذا توقّفت، سَنَد يلمّحلك وبعد محاولتين غلط يورّيك الخطوة. بنهاية التدريب تگدر تتذكّر إكمال الدرس بهالمتصفّح. «اللفظ مو صحيح؟» يفتح ملاحظة ترسلها إنت ببريدك.','Choose Try with me under the question mark. Sanad offers a hint if you wait and demonstrates after two mistakes. Optionally remember completion in this browser. Use Report pronunciation to draft a note you send by email.')}</p>
        </section>
        <section>
          <h3>{label('من الجدول إلى خطتك اليومية','From timetable to daily plan')}</h3>
          <p>{label('بعد تحميل الحصص والأسئلة ارجع إلى المحاضرات والمواد ← يومي. اختر وقتك واضغط اسم المادة لمراجعة الأخطاء أو «ابدأ» للقراءة. حدّد «أنجزت» من حقيبة الامتحان لتحديث التراكم. تقدير الاستعداد محلي ويعتمد على المحاضرات والمختبرات والأسئلة المحمّلة وتقييمك للبطاقات.','After classes and questions load, return to Lectures & Subjects → My day. Pick your time and choose a subject to review mistakes or Start to read. Select Mark done in Exam pack to update backlog. Readiness is a local estimate based on lectures, labs, loaded questions and self-rated recall.')}</p>
          <p>{label('من مساعد صفحة PDF احفظ «مقتطف أو بطاقة». اجمع الملاحظات والقوانين والبطاقات في حقيبة الامتحان ← ليلة الامتحان. افتح السؤال وقيّم تذكّرك لتحديد موعد المراجعة.','Use Excerpt or card in the PDF page assistant. Review notes, formulas and cards in Exam pack → Exam night. Open a question and rate recall to schedule review.')}</p>
        </section>
        <section>
          <h3>{label('المراجعة الشخصية', 'Personal review')}</h3>
          <p>{label('يظهر مسار الدراسة في العرض المتقدم. احفظ التعديلات قبل الضغط على «افتراضي» للرجوع إلى المواد. للعودة اضغط «متقدم» ثم «مسار الدراسة».', 'Study plan appears in Advanced view. Save edits before choosing Default to return to Subjects. Choose Advanced then Study plan to return.')}</p>
          <p>{label('لتقليل المشتتات افتح «تخصيص الدراسة والتنزيلات» من المواد، ثم «وضع الامتحان» واختر «مسار الدراسة». اضغط «إنهاء التركيز» للعودة للواجهة الكاملة.', 'From Subjects open Study preferences & downloads, select Exam mode and choose Study plan. Exit focus restores full navigation.')}</p>
          <p>{label('افتح السؤال واضغط «بلّغ عن خطأ علمي». راجع مسودة البريد وأضف التصحيح قبل الإرسال. لا تُرسل الصورة تلقائياً. لترتيب المواد حسب الامتحان والإجابات المختلفة والملفات غير المفتوحة، افتح «يومي» ثم «راجع».', 'Open a question and choose Report an academic error. Review the email draft and add a correction before sending. Images are not attached automatically. Open My day and choose Review for priorities based on exams, mismatches and unopened files.')}</p>
          <p>{label('بعد تحديث الجدول، افتح «يومي» في المحاضرات والمواد لعرض الحصص المحفوظة، أو «حقيبة الامتحان» لمراجعة الأسئلة التي اختلفت إجاباتك فيها عن المفتاح وحفظ ملفات المادة.', 'After syncing, open My day in Lectures & Subjects for saved classes or Exam pack to review answers differing from the key and save subject files.')}</p>
          <ol>
            <li>{label('استخدم القائمة بجانب «اختر الحصة»، أو افتح الحصة من زر «تهيّأ للحصة» في الجدول. تجد «ملف الحصة» بجانب عنوان «أسئلة الحصة».', 'Use the selector beside “Choose a class,” or use “Prepare for class” in the timetable. The class file is next to “Class questions.”')}</li>
            <li>{label('الحصة المرتبطة بمادة تعرض اسمها الحالي كما يظهر في «المحاضرات والمواد»، ويظل ملف الحصة مرتبطًا بها بعد تغيير الاسم.', 'A class linked to a subject shows its current name from Lectures & Subjects. Its class file stays linked after renaming.')}</li>
            <li>{label('اضغط بطاقة السؤال المصغّرة حتى تظهر الصورة والخيارات والحل. إذا نُشر السؤال بلا اختيارات، يقترح المساعد اختيارات بعد حله إن أمكن، ويحفظها في متصفحك مع الحل. بعد الاختيار يظهر الشرح ورابط الصفحة.', 'Select a compact card to see the question and solution controls. If it was published without choices, the tutor can suggest choices after solving and save them in your browser. Selecting an answer reveals the explanation and source page.')}</li>
            <li>{label('اضغط «حل بالذكاء الاصطناعي» ليحل نص السؤال أو صورته أولًا، حتى لو كان مثالًا خارجيًا ضمن نفس الموضوع. الخيارات والمفتاح تُقارَن بالناتج بعد الحل عندما يكون الجواب واضحًا ومفردًا. عند الحاجة لشرح من المحاضرة، يراجع الصفحة المرتبطة والصفحات المجاورة ويخبرك إذا لم يجد فيها المطلوب.', 'Select “Solve with AI” to start with the question text or image, including exercises from outside the lecture on the same topic. Choices and the entered key are compared after solving when there is one clear answer. When course material is needed, the tutor consults the linked page and its neighbors and tells you if the evidence is missing.')}</li>
            <li>{label('يظهر الوقت المنقضي أثناء إعداد الحل، وتبقى المدة مع الحل بعد اكتماله. يحفظ المتصفح حل كل سؤال في نسخته الحالية. افتحه من «عرض الحل المحفوظ» أو استخدم «ابحث عن طريقة أبسط» لطلب طريقة مختلفة مع إبقاء الحل السابق.', 'The timer shows elapsed time while the tutor works. The solution keeps its measured duration. Reopen the current version with “Show saved solution” or use “Look for a simpler method” to request a different approach and keep the earlier one.')}</li>
            <li>{label('اقرأ خلاصة الحل في بطاقة «النتيجة النهائية» بعد الخطوات. تعرض البطاقة جميع النتائج إذا كان السؤال من عدة أجزاء. للحلول القديمة استخدم «عرض النتيجة النهائية من الحل المحفوظ» لاستخراجها من الشرح نفسه.', 'Read the “Final answer” card after the steps. It shows every result for a multipart question. For older solutions, select “Extract final answer from saved solution” to summarize the saved steps.')}</li>
            <li>{label('إذا عرضت الصورة معادلات وحدها، يحاول المساعد إيجاد المجهول أو الدالة لكل معادلة. إذا كان المطلوب مكتوبًا، مثل «صنّف»، يتبع المطلوب. سطر النتيجة يعطيك الحل ويخبرك إذا ماكو خيار مطابق. استخدم «إعادة الحل من السؤال» لتحديث حل محفوظ يحتاج مراجعة.', 'If the image shows equations without an explicit task, the tutor solves for the unknown or unknown function in each equation. It follows explicit requests such as “classify.” The final answer line gives the result and identifies when none of the choices matches. Select “Solve the question again” to update a saved solution that needs review.')}</li>
            <li>{label('إذا تريد حساب الدالة أو قيمة المجهول في تمرين رياضيات، اضغط «احسب حل المعادلات». يطلب الزر حلًا حسابيًا حتى لو كانت عناوين الصورة تتكلم عن التصنيف.', 'Use “Calculate the equations” to find the unknown function or value in a math exercise, even when the screenshot includes classification labels.')}</li>
            <li>{label('استخدم «إعادة التمرين» بعد إنهائه لتجربته من البداية. إجاباتك في مسار الدراسة تُحفظ في هذا المتصفح. عند تغيير الجهاز أو مسح بيانات المتصفح تبدأ من جديد.', 'Use “Start over” after completing an exercise. Your answers are stored in this browser. On another device or after clearing browser data, you start fresh.')}</li>
          </ol>
        </section>
        <section>
          <h3>{label('أسئلة أراجعها', 'Questions to review')}</h3>
          <p>{label('اضغط «أحتاج أراجعها» داخل أي سؤال لإضافته. تظهر هنا أيضًا الأسئلة اللي يختلف اختيارك فيها عن المفتاح المدخَل أو حلّ المساعد. اضغط «افتح السؤال» للعودة إليه، أو «إزالة من المراجعة» إذا خلصت. القائمة خاصة بهذا المتصفح.', 'Select “Review later” inside any question to add it. Questions also appear here when your choice differs from the entered key or the AI answer. Select “Open question” to return to it or “Remove from review” when done. The list stays in this browser.')}</p>
        </section>
        <section>
          <h3>{label('مراجعة سريعة', 'Quick review')}</h3>
          <p>{label('اختر ٥ أو ١٥ أو ٣٠ دقيقة واضغط «ابدأ المراجعة». يقترح المسار ملفًا أو تمرينًا للحصة القادمة حسب الوقت المتاح. هذا الاختيار لا يشغّل مؤقتًا.', 'Choose 5, 15, or 30 minutes and select “Start reviewing.” The plan suggests a file or exercise for the next class based on the time you have. No timer starts.')}</p>
        </section>
        <section>
          <h3>{label('آخر التغييرات', 'Recent changes')}</h3>
          <p>{label('تتحقق الصفحة تلقائيًا من تغييرات الحصص والملفات والتبليغات وهي مفتوحة ومتّصلة بالإنترنت. أول زيارة تسجّل الحالة الحالية. إذا وصل تغيير جديد، يتحوّل الجرس بجانب «آخر التغييرات» إلى الأحمر ويومض إلى أن تضغط «اطلعت على التغييرات». زر «تحديث الجدول» موجود في سطر عنوان بطاقة «المراجعة الشخصية».', 'While the page is open and online, it checks automatically for changes to classes, files, and notices. The first visit records the current state. When a change arrives, the bell beside “Recent changes” turns red and pulses until you select “Mark changes as seen.” Find “Refresh timetable” in the Personal review card header.')}</p>
          <p>{label('شوف «آخر مزامنة للجدول» لمعرفة وقت آخر تحديث ناجح بتوقيت كربلاء المقدسة. إذا تغيّر الموعد أو القاعة، تعرض نفس البطاقة التفاصيل السابقة والحالية.', '“Last timetable sync” shows the last successful update in Karbala time. When a time or room changes, the same card shows the previous and current details.')}</p>
        </section>
        <section>
          <h3>{label('ملفات دون إنترنت', 'Offline files')}</h3>
          <p>{label('راجع قائمة ملفات الحصص للأيام السبعة المقبلة، ثم اضغط «حفظ الملفات» وأنت متصل. راقب عدد الملفات التي تم حفظها. الملفات الجاهزة تظهر في «المحفوظة أوفلاين» على نفس المتصفح.', 'Check the files for the next seven days, then select “Save files” while online. Check how many saved successfully. Those files appear in “Saved Offline” in the same browser.')}</p>
        </section>
        {mayEdit && <section>
          <h3>{label('إدارة التمارين للمدير والممثل المفوّض', 'Manage exercises as administrator or delegated representative')}</h3>
          <ol>
            <li>{label('اختر الحصة واضغط «إضافة سؤال». انشر كل سؤال على حدة، ويأخذ السؤال الجديد عنوان بطاقته من النص أو من كونه سؤالًا مصوّرًا.', 'Choose a class and select “Add question.” Publish each question separately. A new card takes its title from the question text or the illustrated question label.')}</li>
            <li>{label('ملف الشرح ورقم الصفحة وزر «معاينة» في سطر واحد داخل المحرّر. اختر الملف واكتب رقم الصفحة كما يظهر في عارض PDF.', 'The reference file, page number, and Preview share one row in the editor. Choose the file and enter the page number shown in the PDF viewer.')}</li>
            <li>{label('أضف السؤال نصًا أو صورةً واكتب الشرح. تقدر تكتب اختيارات في السطر المخصص وتحدد المفتاح، أو تتركها فارغة ليقترحها المساعد بعد الحل. اضغط «نشر السؤال».', 'Add the question as text or an image and write the explanation. Enter choices and set a key if needed, or leave the row blank so the tutor can suggest choices after solving. Select “Publish question.”')}</li>
            <li>{label('افتح البطاقة ثم اختر «تعديل السؤال والجواب» لتغيير النص أو لصق لقطة شاشة في المحرّر. يظهر المحرّر بمكان البطاقة. زر «حذف السؤال» داخل البطاقة يزيل هذا السؤال بعد التأكيد.', 'Open the card and select “Edit questions and answers” to edit the text or paste a screenshot in place. “Delete question” removes that question after confirmation.')}</li>
          </ol>
        </section>}
  </GuideDialog>;
}
