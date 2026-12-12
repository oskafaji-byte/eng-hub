import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Check, ImagePlus, Pencil, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import type { Lang, Material } from '../types';
import { solveStudyExercise, summarizeSavedExerciseAnswer } from '../lib/ai';
import { readStudyData, saveStudyData, type StudyGuide, type StudyQuestion } from '../lib/study';
import type { StudyGuideContent } from '../lib/studyPilot';
import { prepareQuestionImage, questionImageUrl } from '../lib/studyQuestionImage';
import { supabase } from '../lib/supabase';

type Labels = (ar: string, en: string) => string;
type Practice = { first: number | null; retry: number | null };
type SavedSolutions = {
  answers: string[];
  exhausted: boolean;
  times?: (number | null)[];
  finalAnswers?: (string | null)[];
  comparisons?: (string | null)[];
};
type QuestionField = 'first' | 'retry';
const illustratedQuestion = 'سؤال مصوّر';

function ExerciseSolution({ question, source, page, topic, lang, cacheKey }: {
  question: StudyQuestion;
  source?: Material;
  page: number;
  topic: string;
  lang: Lang;
  cacheKey: string;
}) {
  const label: Labels = (ar, en) => lang === 'ar' ? ar : en;
  const [saved, setSaved] = useState<SavedSolutions>(() => readStudyData(cacheKey, { answers: [], exhausted: false }));
  const solutions = saved.answers;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastDuration, setLastDuration] = useState<number | null>(null);

  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => setElapsedSeconds(Math.floor((performance.now() - startedAt) / 1000)), 250);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  async function showSolution(action: 'show' | 'alternative' | 'extract' | 'redo' | 'calculate' = 'show') {
    const alternative = action === 'alternative';
    if (busy || (alternative && saved.exhausted)) return;
    if (solutions.length && action === 'show') {
      setVisible(current => !current);
      return;
    }
    setBusy(true);
    setError('');
    setNote('');
    const start = performance.now();
    setStartedAt(start);
    setElapsedSeconds(0);
    setLastDuration(null);
    try {
      if (action === 'extract') {
        const answer = await summarizeSavedExerciseAnswer(solutions[selected], lang);
        if (!answer) {
          setNote(label('الحل المحفوظ ما يحتوي نتيجة واضحة يمكن استخراجها.', 'The saved steps do not contain a clear final answer to extract.'));
          return;
        }
        const entry = { ...saved, finalAnswers: solutions.map((_, index) => index === selected ? answer : saved.finalAnswers?.[index] ?? null) };
        setSaved(entry);
        if (!saveStudyData(cacheKey, entry)) setNote(label('تعذّر حفظ النتيجة في هذا المتصفح.', 'This browser could not save the final answer.'));
        return;
      }
      const prompt = question.prompt === illustratedQuestion && question.image ? '' : question.prompt;
      const result = await solveStudyExercise({ question: prompt, image: question.image, source, page, topic, lang,
        choices: question.choices, answerKey: question.answer, solveEquations: action === 'calculate',
        previousSolutions: alternative ? solutions : undefined });
      if (result.status === 'clarify') {
        setNote(result.solution);
        return;
      }
      const answer = result.solution;
      const normalized = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ').trim();
      if (result.status === 'no_simpler_method' || (alternative && solutions.some(item => normalized(item) === normalized(answer)))) {
        const next = { ...saved, exhausted: true };
        setSaved(next);
        saveStudyData(cacheKey, next);
        return;
      }
      const index = (action === 'redo' || action === 'calculate') && solutions.length ? selected : solutions.length;
      const next = [...solutions];
      next[index] = answer;
      const elapsed = Math.floor((performance.now() - start) / 1000);
      const entry = {
        answers: next,
        exhausted: false,
        times: next.map((_, i) => i === index ? elapsed : saved.times?.[i] ?? null),
        finalAnswers: next.map((_, i) => i === index ? result.finalAnswer : saved.finalAnswers?.[i] ?? null),
        comparisons: next.map((_, i) => i === index ? result.comparison : saved.comparisons?.[i] ?? null),
      };
      setSaved(entry);
      setSelected(index);
      if (!saveStudyData(cacheKey, entry)) setNote(label('تعذّر حفظ الحل في هذا المتصفح.', 'This browser could not save the solution.'));
      setVisible(true);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '';
      setError(message === 'NO_API_KEY'
        ? label('الذكاء الاصطناعي غير مفعّل على المنصة.', 'AI is not configured on the platform.')
        : message && !/^(Gemini API|Empty response)/.test(message) ? message
          : label('تعذّر إعداد الحل. حاول مرة أخرى.', 'Could not prepare a solution. Try again.'));
    } finally {
      setLastDuration(Math.floor((performance.now() - start) / 1000));
      setStartedAt(null);
      setBusy(false);
    }
  }

  const time = (seconds: number) => {
    const format = new Intl.NumberFormat(lang);
    if (seconds === 0) return label('أقل من ثانية', 'Less than a second');
    if (seconds < 60) return label(`${format.format(seconds)} ث`, `${format.format(seconds)} s`);
    return label(`${format.format(Math.floor(seconds / 60))} د ${format.format(seconds % 60)} ث`,
      `${format.format(Math.floor(seconds / 60))} min ${format.format(seconds % 60)} s`);
  };
  const savedDuration = visible ? saved.times?.[selected] : null;
  const finalAnswer = visible ? saved.finalAnswers?.[selected] : null;
  const comparison = visible ? saved.comparisons?.[selected] : null;
  const showEquationAction = /math|equation|ode\b|رياضيات|معادل|تفاضل/i.test(`${topic} ${question.prompt}`);

  return <div className="study-solution">
    <div className="study-actions study-solution-controls">
      <button className="btn" type="button" onClick={() => void showSolution()} disabled={busy} aria-expanded={visible}>
        <Sparkles size={15} /> {visible ? label('إخفاء الحل', 'Hide solution')
          : solutions.length ? label('عرض الحل المحفوظ', 'Show saved solution') : label('حل بالذكاء الاصطناعي', 'Solve with AI')}
      </button>
      {showEquationAction && <button className="btn" type="button" disabled={busy}
        onClick={() => void showSolution('calculate')}>{label('احسب حل المعادلات', 'Calculate the equations')}</button>}
    </div>
    {visible && <div className="study-actions">
      {solutions.length > 1 && <label>{label('طريقة الحل', 'Solution method')} <select className="select" value={selected} disabled={busy}
        onChange={event => setSelected(Number(event.target.value))}>
        {solutions.map((_, index) => <option key={index} value={index}>{label('الطريقة', 'Method')} {index + 1}</option>)}
      </select></label>}
      {solutions.length < 3 && !saved.exhausted && <button className="btn" type="button" disabled={busy}
        onClick={() => void showSolution('alternative')}>{label('ابحث عن طريقة أبسط', 'Look for a simpler method')}</button>}
      <button className="btn" type="button" disabled={busy} onClick={() => void showSolution('redo')}>
        <RotateCcw size={15} />{label('إعادة الحل من السؤال', 'Solve the question again')}
      </button>
    </div>}
    <div role="status">
      {busy && <p>{label('جارٍ إعداد الحل…', 'Preparing a solution…')}</p>}
      {note && <p>{note}</p>}
      {visible && saved.exhausted && <p>{label('بقي الحل المحفوظ متاحًا. المساعد لم يجد طريقة أبسط ومختلفة.', 'Your saved solution is still available. The tutor did not find a simpler, different method.')}</p>}
      {visible && solutions[selected] && <p className="study-feedback study-solution-answer" dir="auto">{solutions[selected]}</p>}
      {finalAnswer && <div className="study-final-answer">
        <p><strong>{label('النتيجة النهائية', 'Final answer')}</strong>{' · '}
          <bdi>{finalAnswer.split(/\r?\n/).map(line => line.trim()).filter(Boolean).join(' · ')}</bdi>
          {comparison && <small className="study-solution-comparison">{' · '}{comparison}</small>}
        </p>
      </div>}
    </div>
    {visible && !finalAnswer && <button className="btn" type="button" disabled={busy}
      onClick={() => void showSolution('extract')}>{label('عرض النتيجة النهائية من الحل المحفوظ', 'Extract final answer from saved solution')}</button>}
    {(busy || savedDuration != null || lastDuration != null) && <small className="study-solution-time">
      {busy ? label('الوقت المنقضي', 'Elapsed time') : savedDuration != null ? label('استغرق إعداد الحل', 'Solution time') : label('استغرقت المحاولة', 'Attempt time')}
      {' · '}{time(busy ? elapsedSeconds : savedDuration ?? lastDuration ?? 0)}
    </small>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function StudyExercise({ guide, source, storageKey, topic, lang, onOpen, onEdit }: {
  guide: StudyGuide;
  source: Material | undefined;
  storageKey: string;
  topic: string;
  lang: Lang;
  onOpen: (material: Material, page: number) => void;
  onEdit?: () => void;
}) {
  const label: Labels = (ar, en) => lang === 'ar' ? ar : en;
  const key = `${storageKey}:exercise:${guide.id}:${guide.revision}`;
  const [practice, setPractice] = useState<Practice>(() => readStudyData(key, { first: null, retry: null }));
  const readableSource = source?.fileUrl === guide.source_url && source.fileType === 'pdf';
  const mismatch = practice.first !== null && practice.first !== guide.question.answer;
  const retry = mismatch ? guide.retry : null;
  const completed = practice.first !== null && (!retry || practice.retry !== null);

  function updatePractice(next: Practice) {
    setPractice(next);
    saveStudyData(key, next);
  }

  const sourceLink = readableSource && source
    ? <button className="btn" type="button" onClick={() => onOpen(source, guide.source_page)}>
        <BookOpen size={16} /> {source.title} · {label('صفحة', 'Page')} {guide.source_page}
      </button>
    : <p className="study-muted">{label('يحتاج رابط الصفحة إلى مراجعة بعد تحديث الملف.', 'The source reference needs review after the file update.')}</p>;

  function question(item: StudyQuestion, chosen: number | null, isRetry: boolean) {
    const image = questionImageUrl(item.image);
    return <fieldset className="study-options">
      <legend>{image && item.prompt === illustratedQuestion ? label(illustratedQuestion, 'Illustrated question') : item.prompt}</legend>
      {image && <img className="study-question-image" src={image} alt={label('صورة السؤال من المصدر', 'Image of the question from the source')} />}
      {item.choices.map((option, index) => (
        <button key={index} type="button" className="btn" disabled={chosen !== null}
          aria-pressed={chosen === index} onClick={() => updatePractice({ ...practice, [isRetry ? 'retry' : 'first']: index })}>
          {chosen === index && <Check size={15} />} {option}
        </button>
      ))}
      <ExerciseSolution key={lang} cacheKey={`${key}:focused-solution:${isRetry ? 'retry' : 'first'}:${lang}`}
        question={item} source={readableSource ? source : undefined} page={guide.source_page} topic={topic} lang={lang} />
    </fieldset>;
  }

  return <article className="study-exercise">
    <header className="study-actions study-exercise-heading"><h4>{guide.title}</h4>
      {onEdit && <button type="button" className="btn" onClick={onEdit}><Pencil size={15} />{label('تعديل السؤال والجواب', 'Edit questions and answers')}</button>}
    </header>
    {question(guide.question, practice.first, false)}
    {practice.first !== null && <div className="study-feedback" role="status">
      <strong>{guide.question.answer === null ? label('إجابتك مسجّلة. هذا السؤال بدون مفتاح إجابة.', 'Answer recorded. This question has no answer key.')
        : mismatch ? (retry ? label('اختيارك يختلف عن المفتاح المدخَل. جرّب السؤال الثاني.', 'Your choice differs from the entered key. Try the second question.')
          : label('اختيارك يختلف عن المفتاح المدخَل. راجع الشرح.', 'Your choice differs from the entered key. Read the explanation.'))
          : label('اختيارك يطابق المفتاح المدخَل.', 'Your choice matches the entered key.')}</strong>
      <p>{guide.feedback}</p>
      {sourceLink}
    </div>}
    {retry && <>
      {question(retry, practice.retry, true)}
      {practice.retry !== null && <p role="status">{retry.answer === null ? label('هذا السؤال بدون مفتاح إجابة.', 'This question has no answer key.')
        : practice.retry === retry.answer ? label('اختيارك يطابق المفتاح المدخَل.', 'Your choice matches the entered key.')
          : `${label('المفتاح المدخَل', 'Entered answer key')} · ${retry.choices[retry.answer]}`}</p>}
    </>}
    {completed && <button type="button" className="btn study-reset"
      onClick={() => updatePractice({ first: null, retry: null })}>
      <RotateCcw size={15} /> {label('إعادة التمرين', 'Start over')}
    </button>}
  </article>;
}

export function StudyExerciseEditor({ draft, starter, pdfs, lessonId, lang, onOpen, onClose, onSaved }: {
  draft?: StudyGuide;
  starter?: StudyGuideContent;
  pdfs: Material[];
  lessonId: string;
  lang: Lang;
  onOpen: (material: Material, page: number) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const label: Labels = (ar, en) => lang === 'ar' ? ar : en;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editorForm = useRef<HTMLFormElement>(null);
  const content = draft ?? starter;
  useEffect(() => {
    const form = editorForm.current;
    form?.scrollIntoView({ block: 'start' });
    form?.querySelector<HTMLElement>(draft ? 'textarea[name="first"]' : 'input[name="title"]')?.focus({ preventScroll: true });
  }, [draft?.id]);
  const [includeRetry, setIncludeRetry] = useState(Boolean(content?.retry));
  const [sourceId, setSourceId] = useState(content?.material_id ?? '');
  const [sourcePage, setSourcePage] = useState(content?.source_page ?? 1);
  const source = pdfs.find(item => item.id === sourceId);
  const [images, setImages] = useState(() => ({
    first: questionImageUrl(content?.question.image),
    retry: questionImageUrl(content?.retry?.image),
  }));
  const [imageBusy, setImageBusy] = useState({ first: false, retry: false });
  const [imageErrors, setImageErrors] = useState({ first: '', retry: '' });
  const pending = useRef({ first: false, retry: false });
  const processingImage = imageBusy.first || imageBusy.retry;

  async function selectImage(name: QuestionField, file: File) {
    if (pending.current[name]) return;
    pending.current[name] = true;
    setImageBusy(previous => ({ ...previous, [name]: true }));
    setImageErrors(previous => ({ ...previous, [name]: '' }));
    try {
      const image = await prepareQuestionImage(file);
      setImages(previous => ({ ...previous, [name]: image }));
    } catch {
      setImageErrors(previous => ({
        ...previous,
        [name]: label('تعذّرت قراءة الصورة. اختر صورة JPG أو PNG أو WebP بحجم 12 ميغابايت أو أقل.', 'Could not read the image. Choose a JPG, PNG, or WebP image up to 12 MB.'),
      }));
    } finally {
      pending.current[name] = false;
      setImageBusy(previous => ({ ...previous, [name]: false }));
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || pending.current.first || pending.current.retry) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const question = (name: QuestionField): StudyQuestion => ({
      prompt: text(name) || (images[name] ? illustratedQuestion : ''),
      choices: [0, 1, 2].map(index => text(`${name}-choice-${index}`)),
      answer: text(`${name}-answer`) === '' ? null : Number(text(`${name}-answer`)),
      ...(images[name] ? { image: images[name] } : {}),
    });
    const values = {
      lesson_id: lessonId, title: text('title'), material_id: text('material'), source_page: Number(text('page')),
      question: question('first'), retry: includeRetry ? question('retry') : null, feedback: text('feedback'),
    };
    if (![values.question, values.retry].every(item => item === null || (item.prompt && item.choices.every(Boolean) && new Set(item.choices).size === 3))) {
      setError(label('أضف نصًا أو صورة وثلاثة اختيارات مختلفة لكل سؤال تنشره.', 'Add text or an image and three distinct choices for each question you publish.'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const query = draft ? supabase.from('study_guides').update(values).eq('id', draft.id)
        : supabase.from('study_guides').insert(values);
      const result = await query.select('id').single();
      if (result.error) throw result.error;
      onSaved();
    } catch {
      setError(label('تعذّر نشر التمرين. تحقق من مصدر PDF وصلاحية النشر.', 'Could not publish the exercise. Check the PDF source and publishing permission.'));
    } finally {
      setBusy(false);
    }
  }

  const fields = (name: QuestionField, title: string, initial?: StudyQuestion) => <fieldset className="study-form-fields">
    <legend>{title}</legend>
    <label>{label('نص السؤال', 'Question text')}
      <textarea name={name} required={!images[name]} maxLength={800}
        placeholder={label('اكتب السؤال أو الصق صورة هنا', 'Type the question or paste an image here')}
        defaultValue={initial?.image && initial.prompt === illustratedQuestion ? '' : initial?.prompt}
        onPaste={event => {
          const imageItem = Array.from(event.clipboardData.items)
            .find(item => item.kind === 'file' && item.type.startsWith('image/'));
          const file = imageItem?.getAsFile() ??
            Array.from(event.clipboardData.files).find(item => item.type.startsWith('image/'));
          if (!file) return;
          event.preventDefault();
          void selectImage(name, file);
        }} />
      <small>{label('تقدر تلصق لقطة الشاشة هنا، أو ترفقها من الزر أدناه.', 'Paste a screenshot here, or attach the image using the button below.')}</small>
    </label>
    <label className="study-image-input">
      <span><ImagePlus size={16} /> {images[name] ? label('استبدال صورة السؤال', 'Replace question image') : label('إرفاق صورة للسؤال', 'Attach question image')}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={imageBusy[name]}
        onChange={event => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          input.value = '';
          if (file) void selectImage(name, file);
        }} />
    </label>
    {imageBusy[name] && <small role="status">{label('جارٍ تجهيز الصورة…', 'Preparing image…')}</small>}
    {imageErrors[name] && <small role="alert">{imageErrors[name]}</small>}
    {images[name] && <div>
      <img className="study-question-image" src={images[name]} alt={label('معاينة صورة السؤال', 'Question image preview')} />
      <button type="button" className="btn" disabled={imageBusy[name]}
        onClick={() => {
          setImages(previous => ({ ...previous, [name]: undefined }));
          setImageErrors(previous => ({ ...previous, [name]: '' }));
        }}><Trash2 size={15} /> {label('إزالة الصورة', 'Remove image')}</button>
    </div>}
    {[0, 1, 2].map(index => <label key={index}>
      {label('الاختيار', 'Choice')} {index + 1}
      <input name={`${name}-choice-${index}`} required maxLength={240} defaultValue={initial?.choices[index]} />
    </label>)}
    <label>{label('مفتاح الإجابة المدخَل', 'Entered answer key')}<select name={`${name}-answer`} defaultValue={initial?.answer ?? ''}>
      <option value="">{label('بدون مفتاح إجابة', 'No answer key')}</option>
      {[0, 1, 2].map(index => <option key={index} value={index}>{index + 1}</option>)}
    </select></label>
  </fieldset>;

  return <form className="study-editor" ref={editorForm} onSubmit={save}>
    <h4>{draft ? label('تعديل التمرين', 'Edit exercise') : label('إضافة تمرين', 'Add exercise')}</h4>
    <fieldset className="study-form-fields" disabled={busy}>
      {fields('first', label('السؤال الأول', 'First question'), content?.question)}
      <label>{label('عنوان التمرين', 'Exercise title')}<input name="title" required maxLength={120} defaultValue={content?.title} /></label>
      <label>{label('ملف الشرح', 'Reference file')}<select name="material" required value={sourceId}
        onChange={event => setSourceId(event.currentTarget.value)}>
        <option value="" disabled>{label('اختر ملف PDF', 'Choose a PDF')}</option>
        {pdfs.map(pdf => <option key={pdf.id} value={pdf.id}>{pdf.title}</option>)}
      </select></label>
      <label>{label('رقم الصفحة في الملف', 'Page number in the file')}<input name="page" type="number" min={1} max={10000} required
        value={Number.isNaN(sourcePage) ? '' : sourcePage} onChange={event => setSourcePage(event.currentTarget.valueAsNumber)} /></label>
      {source && Number.isInteger(sourcePage) && sourcePage > 0 && sourcePage <= 10000 && <div>
        <button type="button" className="btn" onClick={() => onOpen(source, sourcePage)}>
          <BookOpen size={16} /> {label('معاينة الصفحة', 'Preview page')}
        </button>
      </div>}
      <label>{label('الشرح الذي يظهر بعد الإجابة', 'Explanation shown after answering')}<textarea name="feedback" required maxLength={800} defaultValue={content?.feedback} /></label>
      <label className="study-retry-toggle"><input type="checkbox" checked={includeRetry} disabled={imageBusy.retry}
        onChange={event => setIncludeRetry(event.target.checked)} />{label('إضافة سؤال متابعة (اختياري)', 'Add a follow-up question (optional)')}</label>
      {includeRetry && fields('retry', label('سؤال المتابعة', 'Follow-up question'), content?.retry ?? undefined)}
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <div className="study-actions">
      <button type="submit" className="btn btn-primary" disabled={busy || processingImage || pdfs.length === 0}><Plus size={16} />
        {busy ? label('جارٍ الحفظ…', 'Saving…') : draft ? label('حفظ التعديلات', 'Save changes') : label('نشر التمرين', 'Publish exercise')}
      </button>
      <button type="button" className="btn" onClick={onClose} disabled={busy}>{label('إلغاء', 'Cancel')}</button>
    </div>
  </form>;
}
