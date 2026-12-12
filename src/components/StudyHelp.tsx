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
            <li>{label('افتح ملف الحصة إن توفر، ثم اختر إجابة من التمرين المنشور. إذا أخطأت، يظهر الشرح ورابط الصفحة وسؤال ثانٍ للتدريب.', 'Open the class file if available, then answer a published exercise. An incorrect answer shows the explanation, the reference page, and a second practice question.')}</li>
            <li>{label('مع تمرين مرتبط بملف المحاضرة، اضغط «حل بالذكاء الاصطناعي» لتحليل نص السؤال أو صورته. يعرض المساعد خطوات الحساب ويبيّن أي قانون لم يجده في الملف. في أسئلة الشرح، يعتمد على المحاضرة وحدها ويخبرك إذا لم يجد الجواب فيها. يمكنك أيضًا كتابة سؤالك في «اسأل AI» داخل عارض المحاضرة.', 'For an exercise with a linked lecture file, select “Solve with AI” to read the question text or image. The tutor shows calculation steps and labels formulas it cannot find in the file. For explanations it uses only the lecture and tells you when the answer is missing. You can also type a question in “Ask AI” in the lecture viewer.')}</li>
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
          <h3>{label('إدارة التمارين للمدرّس والمدير', 'Manage exercises as a teacher or administrator')}</h3>
          <ol>
            <li>{label('اختر الحصة وافتح «إدارة التمارين»، ثم اضغط «إضافة تمرين». اكتب عنوانًا قصيرًا للتمرين مثل «حل المعادلة». اسم المادة يُؤخذ من الحصة المختارة.', 'Choose a class, open “Manage exercises,” and select “Add exercise.” Use a short title such as “Solve the equation.” The subject comes from the chosen class.')}</li>
            <li>{label('اختر ملف الشرح واكتب رقم الصفحة كما يظهر في عارض PDF، ثم افتحها للمعاينة.', 'Choose the reference file, enter the page number shown by the PDF viewer, and preview it.')}</li>
            <li>{label('أضف السؤال الأول نصًا أو صورةً، واكتب ثلاثة اختيارات وحدد الإجابة الصحيحة. اكتب الشرح ثم أضف سؤالًا ثانيًا يظهر عند الخطأ.', 'Add text or an image for the first question, enter three choices, and select the correct answer. Write the explanation, then add a second question shown after a mistake.')}</li>
            <li>{label('اضغط «نشر التمرين» لإتاحته للطلاب. للتغيير استخدم «تعديل» ثم «حفظ التعديلات». «حذف» يزيل التمرين من الحصة بعد التأكيد.', 'Select “Publish exercise” to make it available to students. To change it, choose “Edit” and save. “Delete” removes the exercise from the class after confirmation.')}</li>
          </ol>
        </section>}
      </div>
    </dialog>
  </>;
}
