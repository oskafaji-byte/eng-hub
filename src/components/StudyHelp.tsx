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
            <li>{label('اضغط «حل بالذكاء الاصطناعي» مع تمرين مرتبط بمحاضرة ليحل نص السؤال أو صورته بشكل مستقل، ثم يقارن حله بالخيارات والمفتاح المدخَل ويشير إلى أي اختلاف. في أسئلة الشرح، يستند إلى المحاضرة ويقول إذا كان الجواب غائبًا.', 'Select “Solve with AI” on an exercise linked to a lecture. The tutor solves the text or image independently, then compares its result with the choices and the entered key and flags discrepancies. It uses the lecture for explanations and tells you when the answer is missing.')}</li>
            <li>{label('يحفظ المتصفح حل كل سؤال في نسخته الحالية. افتحه مرة أخرى من «عرض الحل المحفوظ». استخدم «ابحث عن طريقة أبسط» لطلب طريقة مختلفة؛ يبقى الحل السابق متاحًا.', 'The browser saves the solution for the current version of each question. Reopen it with “Show saved solution.” Use “Look for a simpler method” to request a different approach. The previous solution stays available.')}</li>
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
            <li>{label('أضف السؤال الأول نصًا أو صورةً، واكتب ثلاثة اختيارات. أدخل مفتاح الإجابة إذا كنت متأكدًا، أو اختر «بدون مفتاح إجابة». اكتب الشرح وأضف سؤال المتابعة.', 'Add text or an image for the first question and enter three choices. Set an answer key if you are sure, or choose “No answer key.” Write the explanation and add the follow-up question.')}</li>
            <li>{label('اختر «تعديل السؤال والجواب» من بطاقة التمرين لتغيير النص والصور والخيارات والمفتاح والشرح وملف المصدر والصفحة. إذا أشار حل الذكاء الاصطناعي إلى اختلاف، تحقّق من المصدر ثم احفظ التصحيح. «حذف» يزيل التمرين من الحصة بعد التأكيد.', 'Choose “Edit questions and answers” on the exercise to change the text, images, choices, keys, explanation, and source page. If AI flags a discrepancy, verify it against the source before saving a correction. “Delete” removes the exercise from the class after confirmation.')}</li>
          </ol>
        </section>}
      </div>
    </dialog>
  </>;
}
