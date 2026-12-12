import { useId, useRef } from 'react';
import { CircleHelp, X } from 'lucide-react';
import type { Lang } from '../types';

export function StudyHelp({ lang, mayEdit }: { lang: Lang; mayEdit: boolean }) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return <>
    <button type="button" className="btn study-help-button" onClick={() => dialog.current?.showModal()}>
      <CircleHelp size={17} /> {label('دليل الاستخدام', 'User guide')}
    </button>
    <dialog ref={dialog} className="study-help" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{label('دليل مسار الدراسة', 'Study plan guide')}</h2>
        <button className="btn btn-icon" type="button" onClick={() => dialog.current?.close()}
          aria-label={label('إغلاق الدليل', 'Close guide')} autoFocus><X size={19} /></button>
      </header>
      <div className="study-help-content">
        <section>
          <h3>{label('المراجعة الشخصية', 'Personal review')}</h3>
          <ol>
            <li>{label('اختر الحصة من القائمة هنا، أو افتحها من زر «تهيّأ للحصة» في الجدول.', 'Choose a class here, or use “Prepare for class” in the timetable.')}</li>
            <li>{label('افتح ملف الحصة ثم اختر إحدى الإجابات. إن وُجد مفتاح إجابة، تُقارَن إجابتك بالمفتاح الذي أدخله معدّ التمرين، وقد يحتاج المفتاح إلى تصحيح. يظهر شرح التمرين ورابط الصفحة بعد الإجابة.', 'Open the class file and choose an answer. If an answer key exists, your choice is compared with the key entered by the exercise author, which may need correction. The explanation and source page appear after you answer.')}</li>
            <li>{label('اضغط «حل بالذكاء الاصطناعي» ليحل نص السؤال أو صورته أولًا، حتى لو كان مثالًا خارجيًا ضمن نفس الموضوع. الخيارات والمفتاح تُقارَن بالناتج بعد الحل عندما يكون الجواب واضحًا ومفردًا. عند الحاجة لشرح من المحاضرة، يراجع الصفحة المرتبطة والصفحات المجاورة ويخبرك إذا لم يجد فيها المطلوب.', 'Select “Solve with AI” to start with the question text or image, including exercises from outside the lecture on the same topic. Choices and the entered key are compared after solving when there is one clear answer. When course material is needed, the tutor consults the linked page and its neighbors and tells you if the evidence is missing.')}</li>
            <li>{label('يظهر الوقت المنقضي أثناء إعداد الحل، وتبقى المدة مع الحل بعد اكتماله. يحفظ المتصفح حل كل سؤال في نسخته الحالية. افتحه من «عرض الحل المحفوظ» أو استخدم «ابحث عن طريقة أبسط» لطلب طريقة مختلفة مع إبقاء الحل السابق.', 'The timer shows elapsed time while the tutor works. The solution keeps its measured duration. Reopen the current version with “Show saved solution” or use “Look for a simpler method” to request a different approach and keep the earlier one.')}</li>
            <li>{label('اقرأ خلاصة الحل في بطاقة «النتيجة النهائية» بعد الخطوات. تعرض البطاقة جميع النتائج إذا كان السؤال من عدة أجزاء. للحلول القديمة استخدم «عرض النتيجة النهائية من الحل المحفوظ» لاستخراجها من الشرح نفسه.', 'Read the “Final answer” card after the steps. It shows every result for a multipart question. For older solutions, select “Extract final answer from saved solution” to summarize the saved steps.')}</li>
            <li>{label('إذا عرضت الصورة معادلات وحدها، يحاول المساعد إيجاد المجهول أو الدالة لكل معادلة. إذا كان المطلوب مكتوبًا، مثل «صنّف»، يتبع المطلوب. سطر النتيجة يعطيك الحل ويخبرك إذا ماكو خيار مطابق. استخدم «إعادة الحل من السؤال» لتحديث حل محفوظ يحتاج مراجعة.', 'If the image shows equations without an explicit task, the tutor solves for the unknown or unknown function in each equation. It follows explicit requests such as “classify.” The final answer line gives the result and identifies when none of the choices matches. Select “Solve the question again” to update a saved solution that needs review.')}</li>
            <li>{label('إذا تريد حساب الدالة أو قيمة المجهول في تمرين رياضيات، اضغط «احسب حل المعادلات». يطلب الزر حلًا حسابيًا حتى لو كانت عناوين الصورة تتكلم عن التصنيف.', 'Use “Calculate the equations” to find the unknown function or value in a math exercise, even when the screenshot includes classification labels.')}</li>
            <li>{label('استخدم «إعادة التمرين» بعد إنهائه لتجربته من البداية. إجاباتك في مسار الدراسة تُحفظ في هذا المتصفح. عند تغيير الجهاز أو مسح بيانات المتصفح تبدأ من جديد.', 'Use “Start over” after completing an exercise. Your answers are stored in this browser. On another device or after clearing browser data, you start fresh.')}</li>
          </ol>
        </section>
        <section>
          <h3>{label('مراجعة سريعة', 'Quick review')}</h3>
          <p>{label('اختر ٥ أو ١٥ أو ٣٠ دقيقة واضغط «ابدأ المراجعة». يقترح المسار ملفًا أو تمرينًا للحصة القادمة حسب الوقت المتاح. هذا الاختيار لا يشغّل مؤقتًا.', 'Choose 5, 15, or 30 minutes and select “Start reviewing.” The plan suggests a file or exercise for the next class based on the time you have. No timer starts.')}</p>
        </section>
        <section>
          <h3>{label('آخر التغييرات', 'Recent changes')}</h3>
          <p>{label('تتحقق الصفحة تلقائيًا من تغييرات الحصص والملفات والتبليغات وهي مفتوحة ومتّصلة بالإنترنت. أول زيارة تسجّل الحالة الحالية. إذا وصل تغيير جديد، يتحوّل الجرس بجانب «آخر التغييرات» إلى الأحمر ويومض إلى أن تضغط «اطلعت على التغييرات». استخدم «تحديث الجدول» إذا أردت جلب تحديثات الحصص فورًا.', 'While the page is open and online, it checks automatically for changes to classes, files, and notices. The first visit records the current state. When a change arrives, the bell beside “Recent changes” turns red and pulses until you select “Mark changes as seen.” Use “Refresh timetable” to check for class updates immediately.')}</p>
        </section>
        <section>
          <h3>{label('ملفات دون إنترنت', 'Offline files')}</h3>
          <p>{label('راجع قائمة ملفات الحصص للأيام السبعة المقبلة، ثم اضغط «حفظ الملفات» وأنت متصل. راقب عدد الملفات التي تم حفظها. الملفات الجاهزة تظهر في «المحفوظة أوفلاين» على نفس المتصفح.', 'Check the files for the next seven days, then select “Save files” while online. Check how many saved successfully. Those files appear in “Saved Offline” in the same browser.')}</p>
        </section>
        {mayEdit && <section>
          <h3>{label('إدارة التمارين للمدير والممثل المفوّض', 'Manage exercises as administrator or delegated representative')}</h3>
          <ol>
            <li>{label('اختر الحصة وافتح «إدارة التمارين»، ثم اضغط «إضافة تمرين». اكتب عنوانًا قصيرًا للتمرين مثل «حل المعادلة». اسم المادة يُؤخذ من الحصة المختارة.', 'Choose a class, open “Manage exercises,” and select “Add exercise.” Use a short title such as “Solve the equation.” The subject comes from the chosen class.')}</li>
            <li>{label('اختر ملف الشرح واكتب رقم الصفحة كما يظهر في عارض PDF، ثم افتحها للمعاينة.', 'Choose the reference file, enter the page number shown by the PDF viewer, and preview it.')}</li>
            <li>{label('أضف السؤال نصًا أو صورةً واكتب ثلاثة اختيارات والشرح. أدخل مفتاح الإجابة إذا كنت متأكدًا، أو اختر «بدون مفتاح إجابة». يكفي نشر سؤال واحد، ويمكن تفعيل «إضافة سؤال متابعة» عند الحاجة.', 'Add the question as text or an image and enter three choices and the explanation. Set an answer key if you are sure, or choose “No answer key.” You can publish one question and turn on “Add a follow-up question” whenever needed.')}</li>
            <li>{label('اختر «تعديل السؤال والجواب». يفتح المحرّر بنفس مكان البطاقة ويحدّد خانة «نص السؤال». تقدر تلصق لقطة الشاشة في الخانة أو تستخدم «إرفاق صورة للسؤال»، وتشوف معاينتها قبل «حفظ التعديلات». من هنا أيضًا تعدّل الخيارات والمفتاح والشرح، أو تستخدم «حذف» من إدارة التمارين بعد التأكيد.', 'Choose “Edit questions and answers” to open the editor in the exercise card and focus the question text. Paste a screenshot or use “Attach question image,” then preview it before saving. Edit the choices, key, or explanation here, or use “Delete” from Manage exercises.')}</li>
          </ol>
        </section>}
      </div>
    </dialog>
  </>;
}
