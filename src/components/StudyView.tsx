import { useEffect, useRef, useState } from 'react';
import { Bell, BookOpen, CalendarDays, ChevronDown, Download, GraduationCap, LockKeyhole, Plus, RefreshCw, Timer } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { saveStudyPackFile } from '../lib/studyPack';
import { studyPilotDrafts, studyPilotMaterialId, type StudyGuideContent } from '../lib/studyPilot';
import {
  changesSince, materialForStudyLesson, readStudyData, saveStudyData, studyFile, studyUpdates, upcomingStudyLessons,
  type StudyGuide, type StudyLesson, type StudyWeek,
} from '../lib/study';
import { isAnnouncementActive, type Announcement, type Lang, type Material, type PlatformSettings, type Subject, type UserProfile } from '../types';
import { t } from '../i18n';
import { StudyExercise, StudyExerciseEditor } from './StudyExercise';
import { StudyHelp } from './StudyHelp';
import './study.css';

type StudyViewProps = {
  lang: Lang;
  user: UserProfile;
  settings: PlatformSettings;
  announcements: Announcement[];
  subjects: Subject[];
  materials: Material[];
  cloudReady: boolean;
  target: { id: string; stage: number } | null;
  onOpen: (material: Material, page?: number) => void;
  onOpenAnnouncements: () => void;
  onSaveOffline: (id: string) => void;
};

export function StudyView(props: StudyViewProps) {
  const { lang, user, settings, target } = props;
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const stageKey = `enghub-study:${user.id}:stage`;
  const [stage, setStage] = useState(() => {
    const saved = target?.stage ?? readStudyData(stageKey, user.stage);
    return Number.isInteger(saved) && saved >= 1 && saved <= 6 ? saved : user.stage;
  });
  const staff = user.cloudAccount && !user.temporaryPassword;
  const mayEdit = Boolean(staff && (user.role === 'admin' || user.role === 'chapter_representative'
    && user.stage === stage && user.permissions?.includes('edit_study_exercises')));

  useEffect(() => {
    saveStudyData(stageKey, stage);
  }, [stageKey, stage]);

  return <section className="study-view">
    <header className="study-header card">
      <div>
        <div className="study-heading">
          <h2><GraduationCap size={26} /> {label('مسار الدراسة', 'Study plan')}</h2>
          <StudyHelp lang={lang} mayEdit={mayEdit} />
        </div>
        <p>{label('اختر حصة، افتح ملفها، وراجع تمارينها قبل الدرس.', 'Choose a class, open its file, and review its exercises before class.')}</p>
      </div>
      {user.role === 'admin' && <label>
        {label('المرحلة', 'Stage')}{' '}
        <select className="select" value={stage} onChange={event => setStage(Number(event.currentTarget.value))}>
          {[...new Set([...settings.activeStages, stage])].sort().map(value =>
            <option key={value} value={value}>{t(lang).stageNames[value - 1]}</option>)}
        </select>
      </label>}
    </header>
    <StudyStage key={stage} {...props} mayEdit={mayEdit} stage={stage} />
  </section>;
}

function StudyStage({
  lang, user, settings, announcements, subjects, materials, cloudReady, target, stage, mayEdit,
  onOpen, onOpenAnnouncements, onSaveOffline,
}: StudyViewProps & { stage: number; mayEdit: boolean }) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const dict = t(lang);
  const storageKey = `enghub-study:${user.id}:${stage}`;
  const historyKey = `${storageKey}:updates`;
  const preferencesKey = `${storageKey}:view`;
  const [week, setWeek] = useState<StudyWeek>(() => readStudyData(`${storageKey}:week`, { lessons: [], guides: [] }));
  const [seen, setSeen] = useState<ReturnType<typeof studyUpdates> | null>(() => readStudyData(historyKey, null));
  const [loaded, setLoaded] = useState(false);
  const [guideAccess, setGuideAccess] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [refreshCount, setRefreshCount] = useState(0);
  const [preferences, setPreferences] = useState(() => {
    const saved = readStudyData<Partial<{ lesson: string; budget: number; packExpanded: boolean }>>(preferencesKey, {});
    return {
      lesson: target?.stage === stage ? target.id : typeof saved.lesson === 'string' ? saved.lesson : '',
      budget: saved.budget === 5 || saved.budget === 30 ? saved.budget : 15,
      packExpanded: saved.packExpanded === true,
    };
  });
  const [editing, setEditing] = useState<{ guide?: StudyGuide; starter?: StudyGuideContent } | null>(null);
  const [openQuestion, setOpenQuestion] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [pack, setPack] = useState<{ checked: number; total: number; saved: number } | null>(null);
  const [packing, setPacking] = useState(false);
  const { budget, packExpanded } = preferences;
  const [now, setNow] = useState(() => new Date());
  const preparation = useRef<HTMLElement>(null);
  const openedFromTimetable = useRef(false);

  useEffect(() => {
    const ticker = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!supabase) { setRefreshing(false); return; }
    const client = supabase;
    let active = true;
    let hasSynced = false;
    let request: AbortController | undefined;
    const refresh = async (background = false) => {
      if (background && (request || !navigator.onLine)) return;
      request?.abort();
      if (!navigator.onLine) {
        request = undefined;
        setRefreshing(false);
        return;
      }
      const controller = new AbortController();
      request = controller;
      if (!background) setRefreshing(true);
      try {
        const lessons: StudyLesson[] = [];
        for (let offset = 0; ; offset += 500) {
          const result = await client.from('weekly_classes')
            .select('id,stage,weekday,subject,room,kind,starts_at,ends_at,exam_date')
            .eq('stage', stage).order('id').range(offset, offset + 499).abortSignal(controller.signal);
          if (result.error) throw result.error;
          lessons.push(...result.data as StudyLesson[]);
          if (result.data.length < 500) break;
        }
        if (!active || controller.signal.aborted) return;
        if (background && hasSynced) {
          setWeek(previous => JSON.stringify(previous.lessons) === JSON.stringify(lessons)
            ? previous
            : { ...previous, lessons });
          return;
        }
        const guides: StudyGuide[] = [];
        let guideFailure = false;
        for (let offset = 0; ; offset += 500) {
          const result = await client.from('study_guides')
            .select('id,lesson_id,title,material_id,source_url,source_page,question,feedback,revision,position,legacy_source,legacy_revision,weekly_classes!inner(stage)')
            .eq('weekly_classes.stage', stage).order('lesson_id').order('position').order('id').range(offset, offset + 499).abortSignal(controller.signal);
          if (result.error) { guideFailure = true; break; }
          guides.push(...result.data as StudyGuide[]);
          if (result.data.length < 500) break;
        }
        if (!active || controller.signal.aborted) return;
        hasSynced = true;
        setWeek(previous => ({ lessons, guides: guideFailure ? previous.guides : guides }));
        setGuideAccess(!guideFailure);
        setLoaded(true);
      } catch {
        if (active && !controller.signal.aborted && !hasSynced) setLoaded(false);
      } finally {
        if (request === controller) request = undefined;
        if (!background && active && !controller.signal.aborted) setRefreshing(false);
      }
    };
    const refreshNow = () => { void refresh(); };
    refreshNow();
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, 30_000);
    window.addEventListener('online', refreshNow);
    window.addEventListener('focus', refreshNow);
    return () => {
      active = false;
      request?.abort();
      window.clearInterval(poll);
      window.removeEventListener('online', refreshNow);
      window.removeEventListener('focus', refreshNow);
    };
  }, [refreshCount, stage, storageKey]);

  useEffect(() => {
    if (loaded) saveStudyData(`${storageKey}:week`, week);
  }, [loaded, storageKey, week]);

  useEffect(() => {
    saveStudyData(preferencesKey, preferences);
  }, [preferencesKey, preferences]);

  const byId = new Map(materials.map(material => [material.id, material]));
  const stageSubjects = new Set(subjects.filter(subject => subject.stage === stage).map(subject => subject.id));
  const stageMaterials = materials.filter(material => stageSubjects.has(material.subjectId));
  const relevantAnnouncements = announcements.filter(item => (item.stage === null || item.stage === stage) && isAnnouncementActive(item, +now));
  const latest = studyUpdates(week.lessons, stageMaterials, relevantAnnouncements);
  const changes = seen && loaded && cloudReady ? changesSince(seen, latest) : [];
  const hasNewChanges = changes.length > 0;
  const recent = upcomingStudyLessons(week.lessons, settings.timetableDays, now);
  const nextLesson = recent[0];
  const lesson = week.lessons.find(item => item.id === preferences.lesson) ?? nextLesson;
  const lessonGuides = week.guides.filter(guide => guide.lesson_id === lesson?.id);
  const pilotDrafts = studyPilotDrafts(lesson, byId.get(studyPilotMaterialId))
    .filter(starter => !lessonGuides.some(guide => guide.title === starter.title));
  const nextGuides = week.guides.filter(guide => guide.lesson_id === nextLesson?.id);
  const nextFile = nextLesson && materialForStudyLesson(nextLesson, subjects, materials);
  const pdfs = materials.filter(item => item.fileType === 'pdf' && studyFile(item));
  const date = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en', {
    weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC', calendar: 'gregory',
  });
  const files = new Map<string, Material>();
  for (const entry of recent) {
    const sources = week.guides.filter(guide => guide.lesson_id === entry.id)
      .map(guide => byId.get(guide.material_id)).filter((file): file is Material => Boolean(file && studyFile(file)));
    const suggested = materialForStudyLesson(entry, subjects, materials);
    for (const file of suggested ? [...sources, suggested] : sources) files.set(file.id, file);
  }
  const fileCount = files.size;
  const knownSize = [...files.values()].reduce((size, file) => size + file.fileSizeKb, 0);
  const unknownSize = [...files.values()].some(file => file.fileSizeKb <= 0);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });

  useEffect(() => {
    if (!target || target.id !== lesson?.id || openedFromTimetable.current) return;
    openedFromTimetable.current = true;
    preparation.current?.scrollIntoView({ block: 'start' });
    preparation.current?.focus({ preventScroll: true });
  }, [lesson?.id, target]);

  useEffect(() => {
    if (seen !== null || !loaded || !cloudReady || refreshing) return;
    const stages = new Set(subjects.filter(subject => subject.stage === stage).map(subject => subject.id));
    const baseline = studyUpdates(week.lessons, materials.filter(file => stages.has(file.subjectId)), announcements
      .filter(item => (item.stage === null || item.stage === stage) && isAnnouncementActive(item)));
    saveStudyData(historyKey, baseline);
    setSeen(baseline);
  }, [announcements, cloudReady, historyKey, loaded, materials, refreshing, seen, stage, subjects, week.lessons]);

  function markSeen() {
    saveStudyData(historyKey, latest);
    setSeen(latest);
  }

  function chooseLesson(id: string) {
    setPreferences(previous => ({ ...previous, lesson: id }));
    setEditing(null);
    setOpenQuestion(null);
    setActionError('');
  }

  async function saveWeek() {
    if (packing || fileCount === 0) return;
    setPacking(true);
    let saved = 0;
    let checked = 0;
    setPack({ checked, total: fileCount, saved });
    try {
      for (const file of files.values()) {
        const available = await saveStudyPackFile(user.id, file);
        if (available) {
          saved++;
          onSaveOffline(file.id);
        }
        setPack({ checked: ++checked, total: fileCount, saved });
      }
    } finally {
      setPacking(false);
    }
  }

  async function removeGuide(guide: StudyGuide) {
    if (!supabase || !window.confirm(label('حذف هذا السؤال من الحصة؟', 'Delete this question from the class?'))) return;
    setActionError('');
    const result = await supabase.from('study_guides').delete().eq('id', guide.id).select('id').single();
    if (result.error) { setActionError(label('تعذّر حذف السؤال.', 'Could not remove the question.')); return; }
    setOpenQuestion(current => current === guide.id ? null : current);
    setRefreshCount(value => value + 1);
  }

  function openNext() {
    if (!nextLesson) return;
    if (budget >= 15 && nextGuides.length) {
      chooseLesson(nextLesson.id);
      preparation.current?.scrollIntoView({ block: 'start' });
    } else if (nextFile) onOpen(nextFile);
    else {
      chooseLesson(nextLesson.id);
      preparation.current?.scrollIntoView({ block: 'start' });
    }
  }

  const material = lesson && materialForStudyLesson(lesson, subjects, materials);
  const lessonTitle = (item: StudyLesson) => `${item.subject} · ${item.starts_at.slice(0, 5)}${item.room ? ` · ${item.room}` : ''}`;
  const lessonOptions = lesson && !recent.some(item => item.id === lesson.id) ? [lesson, ...recent] : recent;
  const weekdays = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en', { weekday: 'long', timeZone: 'UTC' });
  const updateDetails = (item: ReturnType<typeof studyUpdates>[number]) =>
    item.weekday === undefined ? item.details : `${weekdays.format(new Date(Date.UTC(2026, 0, 4 + item.weekday)))} · ${item.details}`;
  const editor = editing && lesson && mayEdit && guideAccess ? <StudyExerciseEditor draft={editing.guide} starter={editing.starter}
    key={editing.guide?.id ?? editing.starter?.title ?? 'new'} lang={lang} lessonId={lesson.id} pdfs={pdfs}
    defaultSource={material?.fileType === 'pdf' ? material.id : undefined}
    onOpen={onOpen} onClose={() => setEditing(null)}
    onSaved={() => { setEditing(null); setRefreshCount(value => value + 1); }} /> : null;

  const privacyNote = label('إجاباتك محفوظة على هذا المتصفح', 'Your answers stay in this browser');

  return <>
    <section ref={preparation} tabIndex={-1} className="study-panel study-preparation card">
      <div className="study-review-heading">
        <h3><CalendarDays size={18} /> {label('المراجعة الشخصية', 'Personal review')}</h3>
        <small title={privacyNote}><LockKeyhole size={14} /><span>{privacyNote}</span></small>
        <button className="btn study-refresh" type="button" disabled={refreshing} onClick={() => setRefreshCount(value => value + 1)}>
          <RefreshCw size={15} /> {label('تحديث الجدول', 'Refresh timetable')}
        </button>
      </div>
      <span className="study-status" role="status">{refreshing ? label('جارٍ التحديث…', 'Updating…')
        : !loaded ? label('تعذّر تحديث الجدول. تُعرض البيانات المحفوظة إن توفرت.', 'Could not refresh. Saved information is shown when available.') : ''}</span>
      {lessonOptions.length > 0 && <label className="study-class-picker">
        <span>{label('اختر الحصة', 'Choose a class')}</span>
        <select className="select" value={lesson?.id ?? ''} onChange={event => chooseLesson(event.currentTarget.value)}>
          {lessonOptions.map(item => <option key={item.id} value={item.id}>
            {'date' in item ? `${date.format(new Date(String(item.date)))} · ` : ''}{lessonTitle(item)}
          </option>)}
        </select>
      </label>}
      {lesson ? <>
        <div className="study-question-toolbar">
          <h4>{label('أسئلة الحصة', 'Class questions')}</h4>
          {material && !editor && <button type="button" className="btn study-class-file" onClick={() => onOpen(material)}
            title={material.title} aria-label={`${label('ملف الحصة', 'Class file')} · ${material.title}`}>
            <BookOpen size={16} /><span className="study-class-file-label">{label('ملف الحصة', 'Class file')}</span>
            <span className="study-class-file-title"> · {material.title}</span>
          </button>}
          {mayEdit && guideAccess && <button className="btn btn-primary study-add-question" type="button" onClick={() => setEditing({})}>
            <Plus size={16} />{label('إضافة سؤال', 'Add question')}
          </button>}
        </div>
        {!lessonGuides.length && <p>{guideAccess ? label('لا يوجد سؤال منشور لهذه الحصة بعد.', 'No question has been published for this class.')
          : label('تمارين المسار غير متاحة حاليًا.', 'Preparation exercises are currently unavailable.')}</p>}
        {editor && !editing?.guide && editor}
        <div className="study-question-grid">
          {lessonGuides.map((guide, index) => editor && editing?.guide?.id === guide.id ? editor
            : <StudyExercise key={`${guide.id}:${guide.revision}`} guide={guide} number={index + 1}
              source={byId.get(guide.material_id)} storageKey={storageKey} topic={lesson.subject} lang={lang} onOpen={onOpen}
              expanded={openQuestion === guide.id} onToggle={() => setOpenQuestion(current => current === guide.id ? null : guide.id)}
              onEdit={mayEdit && guideAccess ? () => setEditing({ guide }) : undefined}
              onDelete={mayEdit && guideAccess ? () => void removeGuide(guide) : undefined} />)}
        </div>
        {actionError && <p role="alert">{actionError}</p>}
        {mayEdit && guideAccess && pilotDrafts.length > 0 && <details className="study-management">
          <summary>{label('مسوّدات الأسئلة', 'Question drafts')}</summary>
          <div className="study-actions">
            {pilotDrafts.map(starter => <button key={starter.title} type="button" className="btn" onClick={() => setEditing({ starter })}>
              {label('فتح مسودة', 'Open draft')} · {starter.title}
            </button>)}
          </div>
        </details>}
      </> : <p>{label('لا توجد حصة جاهزة للعرض.', 'There is no class to prepare for yet.')}</p>}
    </section>
    <div className="study-grid">
      <section className="study-panel card">
        <h3><Bell size={18} aria-hidden="true" className={hasNewChanges ? 'study-change-bell--unread' : undefined} /> {label('آخر التغييرات', 'Recent changes')}</h3>
        <span className="study-change-status" role="status">{hasNewChanges ? label('تغييرات جديدة', 'New changes') : ''}</span>
        {!loaded || !cloudReady ? <p>{label('يتحدّث سجل التغييرات بعد المزامنة.', 'Changes appear after syncing.')}</p>
          : changes.length === 0 ? <p>{label('ماكو تغييرات جديدة.', 'No new changes.')}</p>
          : <>
            <ul className="study-change-list">
              {changes.map(({ item, previous, removed }) => {
                const file = item.type === 'file' ? byId.get(item.id) : undefined;
                return <li key={`${item.type}:${item.id}`}>
                  <small>{item.type === 'lesson'
                    ? (removed ? label('حُذفت حصة من الجدول', 'Class removed') : previous ? label('تغيّرت حصة', 'Class changed') : label('حصة جديدة', 'New class'))
                    : item.type === 'file' ? (previous ? label('تحديث ملف', 'File updated') : label('ملف جديد', 'New file'))
                    : (previous ? label('تحديث تبليغ', 'Notice updated') : dict.newAnnouncementToast)}</small>
                  <strong>{item.title}</strong>
                  {previous?.details && item.type === 'lesson' && <span>{label('سابقًا', 'Before')} · {updateDetails(previous)}</span>}
                  {item.details && <span>{updateDetails(item)}</span>}
                  {file && <button type="button" className="btn" onClick={() => onOpen(file)}>{label('افتح الملف', 'Open file')}</button>}
                  {item.type === 'announcement' && <button type="button" className="btn" onClick={onOpenAnnouncements}>{dict.announcements}</button>}
                </li>;
              })}
            </ul>
            <button className="btn" type="button" onClick={markSeen}>{label('اطلعت على التغييرات', 'Mark changes as seen')}</button>
          </>}
      </section>
      <section className="study-panel card">
        <h3><Timer size={18} /> {label('مراجعة سريعة', 'Quick review')}</h3>
        <div className="study-actions" aria-label={label('مدة المراجعة', 'Study time')}>
          {[5, 15, 30].map(minutes => <button type="button" className="btn" key={minutes} aria-pressed={budget === minutes}
            onClick={() => setPreferences(previous => ({ ...previous, budget: minutes }))}>{number.format(minutes)} {label('دقيقة', 'min')}</button>)}
        </div>
        {nextLesson ? <>
          <p>{label('الحصة القادمة', 'Next class')} · {nextLesson.subject} · {date.format(new Date(nextLesson.date))}</p>
          <p>{budget >= 15 && nextGuides.length ? label('حل تمرينًا من مسار هذه الحصة وراجع صفحة المصدر.', 'Try a preparation exercise and review its reference page.')
            : nextFile ? (budget === 5 ? label('راجع مثالًا واحدًا من الملف المرتبط بالمادة.', 'Review one example from the related file.')
              : budget === 15 ? label('راجع الفكرة الأساسية وحاول حل مثال من الملف.', 'Review the main idea and work through an example.')
              : label('راجع الموضوع، ثم أعد حل مثالين من الملف.', 'Review the topic, then try two examples from the file.'))
              : label('افتح تفاصيل الحصة لمراجعة مسارها.', 'Open the class to see its preparation details.')}</p>
          <button className="btn btn-primary" type="button" onClick={openNext}>{label('ابدأ المراجعة', 'Start studying')}</button>
        </> : <p>{label('لا توجد حصة قادمة في الأيام السبعة المقبلة.', 'No upcoming class in the next seven days.')}</p>}
      </section>
      <section className="study-panel card">
        <h3><Download size={18} /> {label('ملفات دون إنترنت', 'Offline files')}</h3>
        <p>{label('ملفات الحصص في الأيام السبعة المقبلة', 'Class files for the next seven days')} · {number.format(fileCount)}</p>
        {knownSize > 0 && <p>{number.format(knownSize / 1024)} MB {unknownSize && label('وحجم بعض الملفات غير معروف', 'plus files with unknown sizes')}</p>}
        {fileCount > 0 && <details open={packExpanded} onToggle={event => {
          const open = event.currentTarget.open;
          setPreferences(previous => previous.packExpanded === open ? previous : { ...previous, packExpanded: open });
        }}>
          <summary>{label('عرض الملفات', 'View files')} <ChevronDown size={15} /></summary>
          <ul>{[...files.values()].map(file => <li key={file.id}>{file.title}</li>)}</ul>
        </details>}
        <button type="button" className="btn btn-primary" onClick={() => void saveWeek()} disabled={packing || !fileCount}>
          <Download size={16} /> {packing ? label('جارٍ الحفظ…', 'Saving…') : label('حفظ الملفات', 'Save files')}
        </button>
        {pack && <p role="status">{label('ملفات جاهزة دون إنترنت', 'Files available offline')} · {pack.saved} / {pack.total}
          {packing ? ` · ${pack.checked} / ${pack.total}` : pack.saved < pack.total && ` · ${label('يمكن إعادة المحاولة للملفات المتبقية.', 'Retry to download the remaining files.')}`}</p>}
      </section>
    </div>
  </>;
}
