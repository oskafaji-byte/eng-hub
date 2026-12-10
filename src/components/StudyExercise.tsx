import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Check, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Lang, Material } from '../types';
import { readStudyData, saveStudyData, type StudyGuide, type StudyQuestion } from '../lib/study';
import type { StudyGuideContent } from '../lib/studyPilot';
import { prepareQuestionImage, questionImageUrl } from '../lib/studyQuestionImage';
import { supabase } from '../lib/supabase';

type Labels = (ar: string, en: string) => string;
type Practice = { first: number | null; retry: number | null };
type Result = { retry: boolean; answer: number; attempts: number };
type QuestionField = 'first' | 'retry';
const illustratedQuestion = 'سؤال مصوّر';

export function StudyExercise({ guide, source, storageKey, lang, mayEdit, onOpen, onEdit, onRemove }: {
  guide: StudyGuide;
  source: Material | undefined;
  storageKey: string;
  lang: Lang;
  mayEdit: boolean;
  onOpen: (material: Material, page: number) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const label: Labels = (ar, en) => lang === 'ar' ? ar : en;
  const key = `${storageKey}:exercise:${guide.id}:${guide.revision}`;
  const [practice, setPractice] = useState<Practice>(() => readStudyData(key, { first: null, retry: null }));
  const [results, setResults] = useState<Result[] | null>(null);
  const [resultsError, setResultsError] = useState(false);
  const [resultsBusy, setResultsBusy] = useState(false);
  const readableSource = source?.fileUrl === guide.source_url && source.fileType === 'pdf';
  const retry = practice.first !== null && practice.first !== guide.question.answer;

  useEffect(() => {
    if (!supabase || practice.first === null || mayEdit) return;
    const browser = readStudyData<string | null>(`${storageKey}:device`, null) ?? crypto.randomUUID();
    if (!saveStudyData(`${storageKey}:device`, browser)) return;
    const client = supabase;
    const first = practice.first;
    const submit = async () => {
      if (!navigator.onLine) return;
      const options = { target_guide: guide.id, target_revision: guide.revision, device: browser };
      const { error } = await client.rpc('enghub_record_study_attempt', { ...options, choice: first, is_retry: false });
      if (!error && practice.retry !== null) {
        await client.rpc('enghub_record_study_attempt', { ...options, choice: practice.retry, is_retry: true });
      }
    };
    void submit();
    window.addEventListener('online', submit);
    return () => window.removeEventListener('online', submit);
  }, [guide.id, guide.revision, mayEdit, practice, storageKey]);

  function answer(choice: number, isRetry: boolean) {
    const next = { ...practice, [isRetry ? 'retry' : 'first']: choice };
    setPractice(next);
    saveStudyData(key, next);
  }

  async function loadResults() {
    if (!supabase) return;
    setResultsBusy(true);
    setResultsError(false);
    try {
      const result = await supabase.rpc('enghub_study_results', { target_guide: guide.id });
      if (result.error) throw result.error;
      setResults(result.data as Result[]);
    } catch {
      setResultsError(true);
    } finally {
      setResultsBusy(false);
    }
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
          aria-pressed={chosen === index} onClick={() => answer(index, isRetry)}>
          {chosen === index && <Check size={15} />} {option}
        </button>
      ))}
    </fieldset>;
  }

  return <article className="study-exercise">
    <h4>{guide.title}</h4>
    {question(guide.question, practice.first, false)}
    {practice.first !== null && <div className="study-feedback" role="status">
      <strong>{retry ? label('راجع الفكرة وجرّب السؤال التالي', 'Review the concept and try the next question')
        : label('إجابة صحيحة', 'Correct answer')}</strong>
      <p>{guide.feedback}</p>
      {sourceLink}
    </div>}
    {retry && <>
      {question(guide.retry, practice.retry, true)}
      {practice.retry !== null && <p role="status">{practice.retry === guide.retry.answer
        ? label('أحسنت، صحّحت الخطأ.', 'You corrected the mistake.')
        : `${label('الإجابة الصحيحة', 'Correct answer')} · ${guide.retry.choices[guide.retry.answer]}`}</p>}
    </>}
    {mayEdit && <div className="study-actions">
      {practice.first === null && sourceLink}
      <button type="button" className="btn" onClick={onEdit}><Pencil size={15} /> {label('تعديل', 'Edit')}</button>
      <button type="button" className="btn" onClick={onRemove}><Trash2 size={15} /> {label('حذف', 'Remove')}</button>
      <button type="button" className="btn" disabled={resultsBusy} onClick={() => void loadResults()}>{label('نتائج الشعبة', 'Class results')}</button>
    </div>}
    {resultsError && <p role="alert">{label('تعذّر تحميل النتائج.', 'Could not load results.')}</p>}
    {results && <div className="study-results" aria-live="polite">
      {results.length === 0 ? label('تظهر النتائج المجمّعة بعد خمس مشاركات على الأقل في السؤال.', 'Aggregated results appear after at least five responses to a question.')
        : results.map(result => <p key={`${result.retry}-${result.answer}`}>
            {result.retry ? label('المحاولة الثانية', 'Follow-up') : label('السؤال الأول', 'First question')}
            {' · '}{(result.retry ? guide.retry : guide.question).choices[result.answer]} · {result.attempts}
          </p>)}
    </div>}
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
  const content = draft ?? starter;
  const [sourceId, setSourceId] = useState(content?.material_id ?? '');
  const [sourcePage, setSourcePage] = useState(content?.source_page ?? 1);
  const source = pdfs.find(item => item.id === sourceId);
  const [images, setImages] = useState(() => ({
    first: questionImageUrl(content?.question.image),
    retry: questionImageUrl(content?.retry.image),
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
      answer: Number(text(`${name}-answer`)),
      ...(images[name] ? { image: images[name] } : {}),
    });
    const values = {
      lesson_id: lessonId, title: text('title'), material_id: text('material'), source_page: Number(text('page')),
      question: question('first'), retry: question('retry'), feedback: text('feedback'),
    };
    if (![values.question, values.retry].every(item => item.prompt && item.choices.every(Boolean) && new Set(item.choices).size === 3)) {
      setError(label('أضف نصًا أو صورة، وثلاثة اختيارات مختلفة لكل سؤال.', 'Add text or an image and three distinct choices for each question.'));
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
    <label>{label('الاختيار الصحيح', 'Correct choice')}<select name={`${name}-answer`} defaultValue={initial?.answer ?? 0}>
      {[0, 1, 2].map(index => <option key={index} value={index}>{index + 1}</option>)}
    </select></label>
  </fieldset>;

  return <form className="study-editor" onSubmit={save}>
    <h4>{draft ? label('تعديل التمرين', 'Edit exercise') : label('إضافة تمرين', 'Add exercise')}</h4>
    <fieldset className="study-form-fields" disabled={busy}>
      <label>{label('عنوان المفهوم', 'Concept title')}<input name="title" required maxLength={120} defaultValue={content?.title} /></label>
      <label>{label('ملف المراجعة', 'Reference PDF')}<select name="material" required value={sourceId}
        onChange={event => setSourceId(event.currentTarget.value)}>
        <option value="" disabled>{label('اختر ملف PDF', 'Choose a PDF')}</option>
        {pdfs.map(pdf => <option key={pdf.id} value={pdf.id}>{pdf.title}</option>)}
      </select></label>
      <label>{label('رقم صفحة الملف', 'PDF page number')}<input name="page" type="number" min={1} max={10000} required
        value={Number.isNaN(sourcePage) ? '' : sourcePage} onChange={event => setSourcePage(event.currentTarget.valueAsNumber)} /></label>
      {source && Number.isInteger(sourcePage) && sourcePage > 0 && sourcePage <= 10000 && <div>
        <button type="button" className="btn" onClick={() => onOpen(source, sourcePage)}>
          <BookOpen size={16} /> {label('راجع صفحة المرجع', 'Preview the reference page')}
        </button>
      </div>}
      {fields('first', label('السؤال الأول', 'First question'), content?.question)}
      <label>{label('شرح الفكرة بعد الإجابة', 'Explanation after answering')}<textarea name="feedback" required maxLength={800} defaultValue={content?.feedback} /></label>
      {fields('retry', label('سؤال بديل لمن أخطأ', 'Follow-up after an incorrect answer'), content?.retry)}
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <div className="study-actions">
      <button type="submit" className="btn btn-primary" disabled={busy || processingImage || pdfs.length === 0}><Plus size={16} />
        {busy ? label('جارٍ النشر…', 'Publishing…') : label('نشر التمرين', 'Publish exercise')}
      </button>
      <button type="button" className="btn" onClick={onClose} disabled={busy}>{label('إلغاء', 'Cancel')}</button>
    </div>
  </form>;
}
