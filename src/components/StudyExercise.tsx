import {hit as pulseHit} from '../lib/pulse'
import {reactSanad} from './SanadCompanion'
import {scopeName} from '../lib/period'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Bookmark, BookOpen, Check, ChevronDown, FileQuestion, ImagePlus, Pencil, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import type { Lang, Material } from '../types';
import { solveStudyExercise, summarizeSavedExerciseAnswer } from '../lib/ai';
import { readStudyChoice, readStudyData, saveStudyData, studyPracticeKeys, type StudyGeneratedChoices, type StudyGuide, type StudyQuestion } from '../lib/study';
import type { StudyGuideContent } from '../lib/studyPilot';
import { prepareQuestionImage, questionImageUrl } from '../lib/studyQuestionImage';
import { supabase } from '../lib/supabase';

type Labels = (ar: string, en: string) => string;
type SavedSolutions = {
  answers: string[];
  exhausted: boolean;
  times?: (number | null)[];
  finalAnswers?: (string | null)[];
  comparisons?: (string | null)[];
};
const illustratedQuestion = 'سؤال مصوّر';

function ExerciseSolution({ question, source, page, topic, lang, cacheKey, onGenerated }: {
  question: StudyQuestion;
  source?: Material;
  page: number;
  topic: string;
  lang: Lang;
  cacheKey: string;
  onGenerated: (choices: StudyGeneratedChoices | null) => void;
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
      if (!question.choices.length && !alternative) onGenerated(result.generatedChoices ?? null);
      if (!saveStudyData(cacheKey, entry)) setNote(label('تعذّر حفظ الحل في هذا المتصفح.', 'This browser could not save the solution.'));
      else if (!question.choices.length && !alternative && !result.generatedChoices) {
        setNote(label('ظهر الحل، وتعذّر اقتراح اختيارات مناسبة له.', 'The solution is available. No suitable choices could be suggested.'));
      }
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

export function StudyExercise({ guide, source, storageKey, topic, lang, number, expanded, marked, onMark, onAnswer, onToggle, onOpen, onEdit, onDelete }: {
  guide: StudyGuide;
  source: Material | undefined;
  storageKey: string;
  topic: string;
  lang: Lang;
  number: number;
  expanded: boolean;
  marked: boolean;
  onMark: () => void;
  onAnswer: (missed: boolean) => void;
  onToggle: () => void;
  onOpen: (material: Material, page: number) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const label: Labels = (ar, en) => lang === 'ar' ? ar : en;
  const keys = studyPracticeKeys(storageKey, guide);
  const { key, previousKey, previousSlot } = keys;
  const [choice, setChoice] = useState<number | null>(() => readStudyChoice(keys));
  const [generated, setGenerated] = useState<StudyGeneratedChoices | null>(() => readStudyData(`${key}:generated-choices`, null));
  const panel = useId();
  const readableSource = source?.fileUrl === guide.source_url && source.fileType === 'pdf';
  const { question } = guide;
  const generatedOptions = question.choices.length === 0 ? generated : null;
  const choices = generatedOptions?.choices ?? question.choices;
  const answerKey = generatedOptions?.answer ?? question.answer;
  const mismatch = choice !== null && choice !== answerKey;
  const image = questionImageUrl(question.image);
  const prompt = image && question.prompt === illustratedQuestion ? label(illustratedQuestion, 'Illustrated question') : question.prompt;
  const questionLabel = label(`سؤال ${new Intl.NumberFormat('ar-IQ').format(number)}`, `Question ${number}`);

  function recordChoice(value: number | null) {
    setChoice(value);
    saveStudyData(`${key}:choice`, { value });
    if (value !== null && answerKey !== null) {if(mismatch)pulseHit(value===answerKey?'recovered':'repeated');pulseHit(value===answerKey?'win':'retry');onAnswer(value !== answerKey);reactSanad(value===answerKey?'win':'retry')}
  }

  function updateGeneratedChoices(value: StudyGeneratedChoices | null) {
    setGenerated(value);
    saveStudyData(`${key}:generated-choices`, value);
    recordChoice(null);
  }

  const sourceLink = readableSource && source
    ? <button className="btn" type="button" onClick={() => onOpen(source, guide.source_page)}>
        <BookOpen size={16} /> {source.title} · {label('صفحة', 'Page')} {guide.source_page}
      </button>
    : <p className="study-muted">{label('يحتاج رابط الصفحة إلى مراجعة بعد تحديث الملف.', 'The source reference needs review after the file update.')}</p>;

  return <article className={`study-exercise study-question-card${expanded ? ' study-question-card--open' : ''}`}>
    <button className="study-question-summary" type="button" aria-expanded={expanded} aria-controls={panel} onClick={onToggle}>
      <span className="study-question-icon"><FileQuestion size={19} /></span>
      <span className="study-question-title">
        <small>{questionLabel}</small>
        <strong dir="auto">{guide.title}</strong>
        {prompt !== guide.title && <span className="study-question-preview" dir="auto">{prompt}</span>}
      </span>
      {choice !== null && <Check size={17} role="img" aria-label={label('تمت الإجابة', 'Answered')} />}
      <ChevronDown size={17} className="study-question-chevron" />
    </button>
    <div id={panel} hidden={!expanded}>
      {expanded && <>
        <div className="study-actions">
          <button type="button" className="btn" aria-pressed={marked} onClick={onMark}>
            <Bookmark size={15} />{label('أحتاج أراجعها', 'Review later')}
          </button>
          <a className="btn" href={'mailto:okafaji@gmail.com?subject='+encodeURIComponent(label('مراجعة سؤال · ','Question review · ')+guide.title.slice(0,80))+'&body='+encodeURIComponent([guide.id,source?.title,guide.source_page,prompt.slice(0,300),'',label('الخطأ والتصحيح المقترح','Issue and suggested correction')].join('\n'))}>
            {label('بلّغ عن خطأ علمي','Report an academic error')}
          </a>
          {onEdit && <button type="button" className="btn" onClick={onEdit}><Pencil size={15} />{label('تعديل السؤال والجواب', 'Edit questions and answers')}</button>}
          {onDelete && <button type="button" className="btn" onClick={onDelete}><Trash2 size={15} />{label('حذف السؤال', 'Delete question')}</button>}
        </div>
        <fieldset className="study-options">
          <legend dir="auto">{prompt}</legend>
          {image && <img className="study-question-image" src={image} alt={label('صورة السؤال من المصدر', 'Image of the question from the source')} />}
          {generatedOptions && <small className="study-muted">{label('اختيارات اقترحها الذكاء الاصطناعي', 'AI-suggested choices')}</small>}
          {!!choices.length && <div className="study-answer-row">
            {choices.map((option, index) => (
              <button key={index} type="button" className="btn" disabled={choice !== null}
                aria-pressed={choice === index} onClick={() => recordChoice(index)}>
                {choice === index && <Check size={15} />} <span dir="auto">{option}</span>
              </button>
            ))}
          </div>}
          <ExerciseSolution key={lang} cacheKey={`${previousKey}:focused-solution:${previousSlot}:${lang}`}
            question={question} source={readableSource ? source : undefined} page={guide.source_page} topic={topic} lang={lang}
            onGenerated={updateGeneratedChoices} />
        </fieldset>
        {choice !== null && <>
          <div className="study-feedback" role="status">
            <strong>{answerKey === null ? label('إجابتك مسجّلة. هذا السؤال بدون مفتاح إجابة.', 'Answer recorded. This question has no answer key.')
              : generatedOptions ? (mismatch ? label('اختيارك يختلف عن حلّ المساعد.', 'Your choice differs from the AI solution.')
                : label('اختيارك يطابق حلّ المساعد.', 'Your choice matches the AI solution.'))
                : mismatch ? label('اختيارك يختلف عن المفتاح المدخَل. راجع الشرح.', 'Your choice differs from the entered key. Read the explanation.')
                  : label('اختيارك يطابق المفتاح المدخَل.', 'Your choice matches the entered key.')}</strong>
            <p>{guide.feedback}</p>
            {sourceLink}
          </div>
          <button type="button" className="btn study-reset" onClick={() => recordChoice(null)}>
            <RotateCcw size={15} /> {label('إعادة التمرين', 'Start over')}
          </button>
        </>}
      </>}
    </div>
  </article>;
}

export function StudyExerciseEditor({ draft, starter, pdfs, lessonId, defaultSource, lang, onOpen, onClose, onSaved }: {
  draft?: StudyGuide;
  starter?: StudyGuideContent;
  pdfs: Material[];
  lessonId: string;
  defaultSource?: string;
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
    form?.querySelector<HTMLElement>('textarea[name="question"]')?.focus({ preventScroll: true });
  }, [draft?.id]);
  const [sourceId, setSourceId] = useState(content?.material_id ?? defaultSource ?? '');
  const [sourcePage, setSourcePage] = useState(content?.source_page ?? 1);
  const source = pdfs.find(item => item.id === sourceId);
  const [image, setImage] = useState(() => questionImageUrl(content?.question.image));
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState('');
  const pending = useRef(false);

  async function selectImage(file: File) {
    if (pending.current) return;
    pending.current = true;
    setImageBusy(true);
    setImageError('');
    try {
      setImage(await prepareQuestionImage(file));
    } catch {
      setImageError(label('تعذّرت قراءة الصورة. اختر صورة JPG أو PNG أو WebP بحجم 12 ميغابايت أو أقل.', 'Could not read the image. Choose a JPG, PNG, or WebP image up to 12 MB.'));
    } finally {
      pending.current = false;
      setImageBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || pending.current) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const enteredChoices = choiceInputs.map((value, index) => ({ value: value.trim(), index })).filter(({ value }) => value);
    const mappedKey = enteredChoices.findIndex(({ index }) => index === answerIndex);
    const question: StudyQuestion = {
      prompt: text('question') || (image ? illustratedQuestion : ''),
      choices: enteredChoices.map(({ value }) => value),
      answer: mappedKey === -1 ? null : mappedKey,
      ...(image ? { image } : {}),
    };
    const values = {
      lesson_id: lessonId, title: content?.title ?? question.prompt.replace(/\s+/g, ' ').slice(0, 120),
      material_id: text('material'), source_page: Number(text('page')), question, feedback: text('feedback'),
    };
    if (!question.prompt || new Set(question.choices).size !== question.choices.length) {
      setError(label('أضف نصًا أو صورة للسؤال، وإذا كتبت اختيارات خلّيها مختلفة.', 'Add text or an image. If you enter choices, make them distinct.'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const query = draft ? supabase.from(scopeName('study_guides')).update(values).eq('id', draft.id)
        : supabase.from(scopeName('study_guides')).insert(values);
      const result = await query.select('id').single();
      if (result.error) throw result.error;
      onSaved();
    } catch {
      setError(label('تعذّر نشر التمرين. تحقق من مصدر PDF وصلاحية النشر.', 'Could not publish the exercise. Check the PDF source and publishing permission.'));
    } finally {
      setBusy(false);
    }
  }

  const initial = content?.question;
  const [choiceInputs, setChoiceInputs] = useState(() => [0, 1, 2].map(index => content?.question.choices[index] ?? ''));
  const [answerIndex, setAnswerIndex] = useState<number | null>(content?.question.answer ?? null);
  return <form className="study-editor" ref={editorForm} onSubmit={save}>
    <h4>{draft ? label('تعديل السؤال', 'Edit question') : label('إضافة سؤال', 'Add question')}</h4>
    <fieldset className="study-form-fields" disabled={busy}>
      <label>{label('نص السؤال', 'Question text')}
        <textarea name="question" required={!image} maxLength={800}
          placeholder={label('اكتب السؤال أو الصق صورة هنا', 'Type the question or paste an image here')}
          defaultValue={initial?.image && initial.prompt === illustratedQuestion ? '' : initial?.prompt}
          onPaste={event => {
            const imageItem = Array.from(event.clipboardData.items)
              .find(item => item.kind === 'file' && item.type.startsWith('image/'));
            const file = imageItem?.getAsFile() ??
              Array.from(event.clipboardData.files).find(item => item.type.startsWith('image/'));
            if (!file) return;
            event.preventDefault();
            void selectImage(file);
          }} />
        <small>{label('تقدر تلصق لقطة الشاشة هنا، أو ترفقها من الزر أدناه.', 'Paste a screenshot here, or attach the image using the button below.')}</small>
      </label>
      <label className="study-image-input">
        <span><ImagePlus size={16} /> {image ? label('استبدال صورة السؤال', 'Replace question image') : label('إرفاق صورة للسؤال', 'Attach question image')}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={imageBusy}
          onChange={event => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            input.value = '';
            if (file) void selectImage(file);
          }} />
      </label>
      {imageBusy && <small role="status">{label('جارٍ تجهيز الصورة…', 'Preparing image…')}</small>}
      {imageError && <small role="alert">{imageError}</small>}
      {image && <div>
        <img className="study-question-image" src={image} alt={label('معاينة صورة السؤال', 'Question image preview')} />
        <button type="button" className="btn" disabled={imageBusy}
          onClick={() => {
            setImage(undefined);
            setImageError('');
          }}><Trash2 size={15} /> {label('إزالة الصورة', 'Remove image')}</button>
      </div>}
      <div className="study-choice-inputs">
        {choiceInputs.map((value, index) => <label key={index}>
          {label('الاختيار', 'Choice')} {index + 1}
          <input name={`choice-${index}`} maxLength={240} value={value} onChange={event => {
            const updated = event.target.value;
            setChoiceInputs(previous => previous.map((item, i) => i === index ? updated : item));
            if (answerIndex === index && !updated.trim()) setAnswerIndex(null);
          }} />
        </label>)}
      </div>
      <small className="study-muted">{label('الاختيارات اختيارية. إذا تركتها فارغة، يقترحها المساعد بعد الحل.', 'Choices are optional. Leave them blank and the tutor can suggest choices after solving.')}</small>
      <label>{label('مفتاح الإجابة المدخَل', 'Entered answer key')}<select name="answer" value={answerIndex ?? ''}
        disabled={!choiceInputs.some(value => value.trim())} onChange={event => setAnswerIndex(event.target.value === '' ? null : Number(event.target.value))}>
        <option value="">{label('بدون مفتاح إجابة', 'No answer key')}</option>
        {choiceInputs.map((value, index) => <option key={index} value={index} disabled={!value.trim()}>{index + 1}</option>)}
      </select></label>
      <div className="study-reference-row">
        <label>{label('ملف الشرح', 'Reference file')}<select name="material" required value={sourceId}
          onChange={event => setSourceId(event.currentTarget.value)}>
          <option value="" disabled>{label('اختر ملف PDF', 'Choose a PDF')}</option>
          {pdfs.map(pdf => <option key={pdf.id} value={pdf.id}>{pdf.title}</option>)}
        </select></label>
        <label>{label('رقم الصفحة', 'Page number')}<input name="page" type="number" min={1} max={10000} required
          value={Number.isNaN(sourcePage) ? '' : sourcePage} onChange={event => setSourcePage(event.currentTarget.valueAsNumber)} /></label>
        <button type="button" className="btn" disabled={!source || !Number.isInteger(sourcePage) || sourcePage < 1 || sourcePage > 10000}
          onClick={() => { if (source) onOpen(source, sourcePage); }}>
          <BookOpen size={16} /> {label('معاينة', 'Preview')}
        </button>
      </div>
      <label>{label('الشرح الذي يظهر بعد الإجابة', 'Explanation shown after answering')}<textarea name="feedback" required maxLength={800} defaultValue={content?.feedback} /></label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <div className="study-actions">
      <button type="submit" className="btn btn-primary" disabled={busy || imageBusy || pdfs.length === 0}><Plus size={16} />
        {busy ? label('جارٍ الحفظ…', 'Saving…') : draft ? label('حفظ التعديلات', 'Save changes') : label('نشر السؤال', 'Publish question')}
      </button>
      <button type="button" className="btn" onClick={onClose} disabled={busy}>{label('إلغاء', 'Cancel')}</button>
    </div>
  </form>;
}
