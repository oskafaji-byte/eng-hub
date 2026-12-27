import {SecretInput} from './SecretInput'
import {hit as pulseHit} from '../lib/pulse'
import {period,scopeName} from '../lib/period'
import { karbalaZone } from '../lib/karbalaTime';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Armchair, ArrowLeft, ArrowLeftRight, ArrowRight, CalendarClock, CalendarDays, CalendarPlus, Clock3, Copy, Download, MapPin, Maximize2, Pencil, Plus, Search, Settings, Trash2, Upload, UserRound, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { t } from '../i18n';
import type { Lang, PlatformSettings, Subject, UserProfile } from '../types';
import { createPlanningTemplate, createRoomWorkbook, parsePlanningWorkbook, parseRoomWorkbook, type WorkbookLesson, type WorkbookProblem } from '../lib/planningWorkbook';
import { examCalendarFile } from '../lib/examCalendar';
import { findTimetableSubject, timetableSubjectKey, timetableSubjectTitle } from '../lib/timetableSubjects';
import { PageGuide } from './PageGuide';
import './academic-planning.css';

function MatrixViewport({ children, title, lang, fit: controlledFit, onFitChange }: {
  children: ReactNode; title: string; lang: Lang; fit?: boolean; onFitChange?: (fit: boolean) => void;
}) {
  const [internalFit, setInternalFit] = useState(false);
  const fit = controlledFit ?? internalFit;
  const setFit = onFitChange ?? setInternalFit;
  const [scale, setScale] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const matrix = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fit) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFit(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fit]);

  useEffect(() => {
    if (!fit || !viewport.current || !matrix.current) return;
    const container = viewport.current;
    const content = matrix.current;
    const resize = () => setScale(Math.min(1, (container.clientWidth - 4) / Math.max(1, content.offsetWidth)));
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    observer.observe(content);
    resize();
    return () => observer.disconnect();
  }, [fit]);

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  return <div className="academic-matrix-frame" data-fullscreen={fit || undefined} role={fit ? 'dialog' : undefined} aria-modal={fit || undefined} aria-label={fit ? title : undefined}>
    {fit ? (
      <div className="academic-matrix-fullscreen-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-icon" type="button" aria-label={lang === 'ar' ? 'رجوع' : 'Back'} onClick={() => setFit(false)}>
            <BackIcon size={18} />
          </button>
          <strong>{title}</strong>
        </div>
        <button className="btn btn-icon" type="button" aria-label={lang === 'ar' ? 'إغلاق' : 'Close'} onClick={() => setFit(false)}>
          <X size={18} />
        </button>
      </div>
    ) : controlledFit === undefined ? (
      <button className="btn" type="button" aria-pressed={fit} onClick={() => setFit(true)}>
        <Maximize2 size={15} /> {lang === 'ar' ? 'احتواء على الشاشة' : 'Fit to screen'}
      </button>
    ) : null}
    <div ref={viewport} className="academic-matrix-scroll" tabIndex={0} role="region" aria-label={title}>
      <div ref={matrix} className="academic-matrix-size" data-fit={fit} style={{ zoom: fit ? scale : 1 }}>
        {children}
      </div>
    </div>
  </div>;
}

type LessonKind = 'lecture' | 'lab' | 'tutorial' | 'exam';
type Lesson = {
  id: string; stage: number; weekday: number; subject: string; instructor: string;
  room: string; kind: LessonKind; starts_at: string; ends_at: string;
  subject_id?: string | null;
  exam_date: string | null;
};
type Seat = { student_name: string; stage: number; room: string; row_number: number; seat_number: number };
type AssignedSeat = Seat & { id: string; lookup_code: string };
type Entry = Lesson | AssignedSeat;
type RoomLayout = { room: string; room_key: string; row_count: number; column_count: number };

const days = {
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};
const kinds = {
  lecture: { ar: 'محاضرة', en: 'Lecture' },
  lab: { ar: 'مختبر', en: 'Lab' },
  tutorial: { ar: 'تمارين', en: 'Tutorial' },
  exam: { ar: 'امتحان', en: 'Exam' },
} as const;
const roomKey = (name: string) => name.trim().toLowerCase();
// Keep room colors separate from the indigo, teal, amber and pink lesson colors.
const roomColors = [
  '#ce342b', '#403631', '#942caa', '#666666',
] as const;

function getRoomColor(room: string) {
  const key = roomKey(room).normalize('NFC').replace(/\s+/g, ' ');
  if (!key) return undefined;
  let hash = 2166136261;
  for (let index = 0; index < key.length; index++) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  }
  return roomColors[(hash >>> 0) % roomColors.length];
}

export function AcademicPlanning({ section, lang, settings, user, courseSubjects = [], onSectionChange, onSaveSettings, onPrepareLesson }: {
  section: 'schedule' | 'rooms'; lang: Lang; settings: PlatformSettings; user: UserProfile;
  courseSubjects?: Subject[];
  onSectionChange: (section: 'schedule' | 'rooms') => void;
  onSaveSettings?: (next: PlatformSettings) => void;
  onPrepareLesson?: (lesson: { id: string; stage: number }) => void;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const stages = settings.activeStages;
  const stageNames = t(lang).stageNames;
  const defaultStage = stages.includes(user.stage) ? user.stage : stages[0] ?? user.stage;
  const admin = user.role === 'admin' && Boolean(user.cloudAccount) && !user.temporaryPassword;
  const schedule = section === 'schedule';
  function switchSection(next: typeof section) {
    if (next === section) return;
    onSectionChange(next);
    window.requestAnimationFrame(() => document.getElementById(`planning-section-${next}`)?.focus());
  }
  const [stage, setStage] = useState(defaultStage);
  const assigned = user.role === 'teacher' ||
    (user.role === 'chapter_representative' && (user.representativePeriod ?? 'morning') === period);
  const mayEdit = admin || Boolean(assigned && user.cloudAccount && !user.temporaryPassword &&
    (!schedule || stage === user.stage) && user.permissions?.includes(schedule ? 'manage_schedule' : 'manage_seats'));
  const [selectedDays, setSelectedDays] = useState<Set<number> | null>(null);
  const [selectedSubjects, setSelectedSubjects] = useState<Set<string> | null>(null);
  const [scheduleMode, setScheduleMode] = useState<'weekly' | 'daily' | 'exams'>('weekly');
  const [timetableSettingsOpen, setTimetableSettingsOpen] = useState(false);
  const [roomSettingsOpen, setRoomSettingsOpen] = useState(false);
  const [matrixFullscreen, setMatrixFullscreen] = useState(false);
  const [roomFullscreen, setRoomFullscreen] = useState(false);
  const [expandedLessonIds, setExpandedLessonIds] = useState<Set<string>>(() => new Set());
  const [expandedSeatIds, setExpandedSeatIds] = useState<Set<string>>(() => new Set());
  const toggleLessonDetails = (id: string) => setExpandedLessonIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const toggleSeatDetails = (id: string) => setExpandedSeatIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const exams = scheduleMode === 'exams';
  const [room, setRoom] = useState('');
  const [rosterQuery, setRosterQuery] = useState('');
  const [layouts, setLayouts] = useState<RoomLayout[]>([]);
  const [layoutEditor, setLayoutEditor] = useState<RoomLayout | 'new' | null>(null);
  const [seatPosition, setSeatPosition] = useState<{ row: number; column: number } | null>(null);
  const [importPreview, setImportPreview] = useState<{ lessons: WorkbookLesson[]; problems: WorkbookProblem[] } | null>(null);
  const [roomPreview, setRoomPreview] = useState<Awaited<ReturnType<typeof parseRoomWorkbook>> | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [seats, setSeats] = useState<AssignedSeat[]>([]);
  const [editor, setEditor] = useState<Entry | 'new' | null>(null);
  const [code, setCode] = useState('');
  const [seat, setSeat] = useState<Seat | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<number | null>(null);
  const retryAfter = useRef(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const editorRef = useRef<HTMLFormElement>(null);
  const table = schedule ? 'weekly_classes' : 'room_seats';

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const client = supabase;
    if (!client) { setLoadError(-1); setLoading(false); return; }
    const auth = client.auth;
    async function read<T extends {status: number; error: unknown}>(request: () => PromiseLike<T>) {
      let result = await request();
      if (result.status === 401 && user.cloudAccount && !signal?.aborted && Date.now() >= retryAfter.current) {
        retryAfter.current = Date.now() + 60000;
        const {data, error} = await auth.refreshSession();
        if (!error && data.session && !signal?.aborted) result = await request();
      }
      if (result.error) throw result.status;
      return result;
    }
    function failed(error: unknown) {
      if(!signal?.aborted)pulseHit('loadFail');
      if (!signal?.aborted) setLoadError(typeof error === 'number' && error > 0 ? error : -2);
    }
    if (!schedule && !mayEdit) {
      try {
        const query = client.from(scopeName('room_layouts')).select('room,room_key,row_count,column_count').order('room');
        const result = await read(() => signal ? query.abortSignal(signal) : query);
        if (signal?.aborted) return;
        if (result.error) throw result.error;
        setLayouts(result.data);
        setLoadError(null);
      } catch (error) { failed(error);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
      return;
    }
    const query = schedule
      ? client.from(scopeName('weekly_classes')).select('*').eq('stage', stage).order('exam_date').order('starts_at')
      : client.from(scopeName('room_seats')).select('*').order('room').order('row_number').order('seat_number');
    if (!schedule && !admin) query.eq('stage', user.stage);
    try {
      const pageSize = 500;
      const data = [];
      query.order('id');
      if (signal) query.abortSignal(signal);
      for (let offset = 0; ; offset += pageSize) {
        const page = await read(() => query.range(offset, offset + pageSize - 1));
        if (signal?.aborted) return;
        if (page.error) throw page.error;
        data.push(...page.data);
        if (page.data.length < pageSize) break;
      }
      setLoadError(null);
      if (schedule) setLessons(data as Lesson[]);
      else {
        const layoutQuery = client.from(scopeName('room_layouts')).select('*').order('room');
        const result = await read(() => signal ? layoutQuery.abortSignal(signal) : layoutQuery);
        if (signal?.aborted) return;
        if (result.error) throw result.error;
        setSeats(data as AssignedSeat[]);
        setLayouts(result.data as RoomLayout[]);
      }
    } catch (error) { failed(error);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [schedule, mayEdit, stage, user.cloudAccount, user.id, user.stage, admin]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const update = () => void refresh(controller.signal);
    update();
    if (!schedule) return () => controller.abort();
    window.addEventListener('focus', update);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 30000);
    return () => {
      controller.abort();
      window.removeEventListener('focus', update);
      window.clearInterval(timer);
    };
  }, [refresh, schedule]);

  useEffect(() => {
    if (!editor) return;
    editorRef.current?.querySelector('input')?.focus();
  }, [editor]);

  const editLesson = editor && editor !== 'new' && 'weekday' in editor ? editor : null;
  const editSeat = editor && editor !== 'new' && 'lookup_code' in editor ? editor : null;
  const openEditor = (entry: Entry | 'new') => { setMessage(null); setSeatPosition(null); setLayoutEditor(null); setEditor(entry); };

  async function saveLayout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !admin || !layoutEditor || pending) return;
    const fields = new FormData(event.currentTarget);
    const roomName = String(fields.get('room') ?? '').trim();
    if (!roomName) return;
    const dimensions = { row_count: Number(fields.get('rows')), column_count: Number(fields.get('columns')) };
    setPending(true);
    setMessage(null);
    try {
      const result = layoutEditor === 'new'
        ? await supabase.from(scopeName('room_layouts')).insert({ room: roomName, ...dimensions }).select('room_key').single()
        : await supabase.from(scopeName('room_layouts')).update(dimensions).eq('room_key', layoutEditor.room_key).select('room_key').single();
      if (result.error) {
        const text = result.error.code === '23514' ? label('الأبعاد الجديدة تستبعد مقاعد مخصّصة. انقلها أولًا.', 'Move assigned seats outside the new dimensions first.')
          : result.error.code === '23505' ? label('هذه القاعة موجودة بالفعل.', 'This room already exists.')
            : label('تعذّر حفظ تصميم القاعة.', 'Could not save the room layout.');
        setMessage({ error: true, text });
        return;
      }
      setRoom(result.data.room_key);
      setRoomPreview(null);
      setLayoutEditor(null);
      setMessage({ text: label('تم حفظ تصميم القاعة.', 'Room layout saved.') });
      await refresh();
    } catch {
      setMessage({ error: true, text: label('تعذّر حفظ تصميم القاعة.', 'Could not save the room layout.') });
    } finally { setPending(false); }
  }

  function downloadFile(file: Blob, filename: string) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadTemplate() {
    downloadFile(createPlanningTemplate(exams), exams ? 'EngHub-Exam-Template.xlsx' : 'EngHub-Timetable-Template.xlsx');
  }

  function addExamToCalendar(lesson: Lesson) {
    const file = examCalendarFile(lesson, `${label('امتحان', 'Exam')} · ${lessonSubjectName(lesson)}`);
    if (!file) {
      setMessage({ error: true, text: label('تعذّر تصدير الموعد. تحقق من تاريخ الامتحان ووقته.', 'Could not export the event. Check the exam date and time.') });
      return;
    }
    downloadFile(file, `EngHub-Exam-${lesson.exam_date}.ics`);
  }

  async function previewRoomWorkbook(file: File) {
    setRoomPreview(null);
    setMessage(null);
    setPending(true);
    try {
      const result = await parseRoomWorkbook(file);
      if (!result.seats.length && !result.problems.length) {
        setMessage({ error: true, text: label('أدخل بيانات الطلاب ابتداءً من الصف الثاني في ملف Excel.', 'Enter student data starting on row two.') });
        return;
      }
      setRoomPreview(result);
    } catch {
      setMessage({ error: true, text: label('تعذّرت قراءة الملف. استخدم قالب القاعة واترك رؤوس الأعمدة كما هي.', 'Could not read the file. Use the room template and keep its headers unchanged.') });
    } finally {
      setPending(false);
    }
  }

  async function importRoomSeats() {
    if (!supabase || !mayEdit || pending || !plan || !roomPreview?.seats.length || roomProblems.length) return;
    setPending(true);
    setMessage(null);
    const records = roomPreview.seats.map(({ student_name, stage, row_number, seat_number }) => ({
      student_name, stage, row_number, seat_number, room: plan.room,
    }));
    try {
      const { error } = await supabase.from(scopeName('room_seats')).insert(records);
      if (error) {
        setMessage({ error: true, text: label('تعذّر الاستيراد. تحقّق من أبعاد القاعة والمقاعد المشغولة. لم تُحفظ أي مقاعد من الملف.', 'Import failed. Check the room dimensions and occupied seats. No seats from the file were saved.') });
        await refresh();
        return;
      }
      setRoomPreview(null);
      setMessage({ text: label(`تم استيراد ${records.length} مقعدًا.`, `${records.length} seats imported.`) });
      await refresh();
    } catch {
      setMessage({ error: true, text: label('انقطع الاتصال. تحقّق من القاعة قبل إعادة الاستيراد.', 'Connection interrupted. Check the room before retrying.') });
      await refresh();
    } finally {
      setPending(false);
    }
  }

  async function previewWorkbook(file: File) {
    setPending(true);
    setImportPreview(null);
    setMessage(null);
    try {
      const result = await parsePlanningWorkbook(file, exams);
      if (!result.lessons.length && !result.problems.length) throw new Error('empty');
      setImportPreview(result);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const text = reason === 'empty' ? label('النموذج فارغ. أدخل البيانات ابتداءً من الصف الثاني.', 'Enter data starting on row two.')
        : reason === 'size' ? label('الحد الأعلى 300 سجل و4 ميغابايت لكل ملف.', 'The limit is 300 entries and 4 MB per file.')
          : label('تعذّرت قراءة الملف. استخدم نموذج Excel الخاص بهذا الجدول وأبقِ العناوين كما هي.', 'Use this timetable’s Excel template and keep its headers unchanged.');
      setMessage({ error: true, text });
    } finally { setPending(false); }
  }

  async function importLessons() {
    if (!supabase || !mayEdit || pending || !importPreview?.lessons.length || importPreview.problems.length) return;
    setPending(true);
    setMessage(null);
    try {
      const { error } = await supabase.from(scopeName('weekly_classes')).insert(importPreview.lessons.map(lesson => ({ ...lesson, stage })));
      if (error) {
        setMessage({ error: true, text: error.code === '23P01'
          ? label('أُلغي الاستيراد بالكامل بسبب تعارض مع موعد موجود في هذه المرحلة.', 'The import was rolled back because a time overlaps an existing entry for this stage.')
          : label('تعذّر الاستيراد. لم تُحفظ أي سجلات من الملف.', 'Import failed. No rows from the file were saved.') });
        return;
      }
      setMessage({ text: label(`تم استيراد ${importPreview.lessons.length} سجل.`, `${importPreview.lessons.length} entries imported.`) });
      setImportPreview(null);
      await refresh();
    } catch {
      setMessage({ error: true, text: label('انقطع الاتصال. تحقّق من الجدول قبل إعادة المحاولة.', 'Connection interrupted. Check the timetable before retrying.') });
    } finally { setPending(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !mayEdit || pending) return;
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? '').trim();
    const enteredSubject = text('subject');
    const savedSubject = editLesson?.subject_id && enteredSubject === lessonSubjectName(editLesson) ? editLesson.subject : enteredSubject;
    const examDate = exams ? text('exam_date') : null;
    const examDay = examDate ? new Date(`${examDate}T00:00:00Z`).getUTCDay() : -1;
    if (exams && !(examDay >= 0 && examDay <= 6)) {
      setMessage({ text: label('اختر تاريخ امتحان صحيحاً.', 'Choose a valid exam date.'), error: true });
      return;
    }
    const values = schedule ? {
      stage, weekday: exams ? examDay : Number(text('weekday')), subject: savedSubject, instructor: text('instructor'),
      room: text('room'), kind: exams ? 'exam' as const : text('kind') as LessonKind,
      starts_at: text('starts_at'), ends_at: text('ends_at'), exam_date: examDate,
    } : {
      stage: admin ? Number(text('stage')) : user.stage, student_name: text('student_name'), room: text('room'),
      row_number: Number(text('row_number')), seat_number: Number(text('seat_number')),
    };
    if (schedule && (!values.subject || values.starts_at! >= values.ends_at!)) {
      setMessage({ text: label('اكتب اسم المادة وتأكد أن وقت النهاية بعد البداية.', 'Enter a subject and an end time after the start.'), error: true });
      return;
    }
    if (!schedule && (!values.student_name || !values.room)) {
      setMessage({ text: label('أدخل اسم الطالب والقاعة.', 'Enter the student’s name and room.'), error: true });
      return;
    }
    setPending(true);
    setMessage(null);
    try {
      const id = editLesson?.id ?? editSeat?.id;
      if (schedule) {
        const conflictQuery = supabase.from(scopeName('weekly_classes'))
          .select('id,stage,weekday,exam_date,subject,room,instructor,starts_at,ends_at');
        const { data: existingEntries, error: checkError } = exams
          ? await conflictQuery.eq('exam_date', examDate!)
          : await conflictQuery.is('exam_date', null).eq('weekday', Number(text('weekday')));
        if (checkError) throw checkError;
        const normRoom = text('room').toLowerCase();
        const normInstructor = text('instructor').toLowerCase();
        const startVal = text('starts_at');
        const endVal = text('ends_at');
        for (const item of existingEntries ?? []) {
          if (item.id === id) continue;
          const itemStart = item.starts_at.slice(0, 5);
          const itemEnd = item.ends_at.slice(0, 5);
          if (!(itemStart < endVal && itemEnd > startVal)) continue;
          if (item.stage === stage) {
            setMessage({ error: true, text: label(`تعارض وقت في نفس المرحلة مع «${item.subject}» (${itemStart} – ${itemEnd}).`, `Time overlaps "${item.subject}" (${itemStart} – ${itemEnd}) in this stage.`) });
            return;
          }
          if (normRoom && (item.room ?? '').trim().toLowerCase() === normRoom) {
            setMessage({ error: true, text: label(`القاعة «${item.room}» محجوزة في هذا الوقت لـ «${item.subject}» (${stageNames[item.stage - 1]}، ${itemStart} – ${itemEnd}).`, `Room "${item.room}" is booked for "${item.subject}" (${stageNames[item.stage - 1]}, ${itemStart} – ${itemEnd}).`) });
            return;
          }
          if (normInstructor && (item.instructor ?? '').trim().toLowerCase() === normInstructor) {
            setMessage({ error: true, text: label(`التدريسي «${item.instructor}» لديه «${item.subject}» في نفس الوقت (${stageNames[item.stage - 1]}، ${itemStart} – ${itemEnd}).`, `Instructor "${item.instructor}" is teaching "${item.subject}" (${stageNames[item.stage - 1]}, ${itemStart} – ${itemEnd}).`) });
            return;
          }
        }
      }
      const result = id
        ? await supabase.from(scopeName(table)).update(values).eq('id', id).select('id').single()
        : await supabase.from(scopeName(table)).insert<Partial<Lesson & AssignedSeat>>(values).select('id').single();
      if (result.error) {
        const conflict = ['23P01', '23505'].includes(result.error.code);
        const errMsg = result.error.message ?? '';
        setMessage({ error: true, text: !schedule && result.error.code === '23514'
          ? label('المقعد خارج أبعاد القاعة.', 'The seat is outside the room layout.') : conflict
          ? schedule ? (errMsg.includes('ROOM_CONFLICT')
            ? label('القاعة محجوزة في هذه الفترة الزمنية.', 'This room is already booked during this time range.')
            : errMsg.includes('INSTRUCTOR_CONFLICT')
              ? label('التدريسي مشغول في هذه الفترة الزمنية.', 'This instructor is already scheduled during this time range.')
              : label('يتعارض هذا الوقت مع حصة في نفس المرحلة.', 'This class overlaps another class for this stage.'))
            : label('هذا المقعد مخصّص لطالب بالفعل.', 'This seat is already assigned.')
          : label('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Try again.') });
        return;
      }
      if (!schedule) setRoom(roomKey(values.room));
      setEditor(null);
      const newCode = !schedule && editSeat && (editSeat.student_name !== values.student_name || editSeat.stage !== values.stage);
      setMessage({ text: newCode ? label('تم الحفظ وإصدار رمز جديد للطالب.', 'Saved. A new student code was issued.') : label('تم الحفظ.', 'Saved.') });
      await refresh();
    } catch {
      setMessage({ error: true, text: label('تعذّر الاتصال بالخادم.', 'Could not connect to the server.') });
    } finally {
      setPending(false);
    }
  }

  async function remove(entry: Entry) {
    if (!supabase || !mayEdit || pending || !window.confirm(schedule
      ? label('تحذف هذه الحصة من الجدول؟', 'Remove this class from the timetable?')
      : label('تلغي تخصيص هذا المقعد ورمز الاستعلام؟', 'Remove this assignment and revoke its lookup code?'))) return;
    setPending(true);
    try {
      const { error } = await supabase.from(scopeName(table)).delete().eq('id', entry.id).select('id').single();
      if (error) throw error;
      if (editor && editor !== 'new' && editor.id === entry.id) setEditor(null);
      setMessage({ text: label('تم الحذف.', 'Removed.') });
      await refresh();
    } catch {
      setMessage({ error: true, text: label('تعذّر الحذف.', 'Could not remove this entry.') });
    } finally {
      setPending(false);
    }
  }

  async function findSeat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || pending) return;
    setPending(true);
    setSeat(null);
    setMessage(null);
    try {
      const lookup = code.trim();
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(lookup)) {
        setMessage({ error: true, text: label('تأكد من نسخ رمز المقعد كاملًا.', 'Enter the complete seat code.') });
        return;
      }
      const { data, error } = await supabase.rpc(scopeName('enghub_find_room_seat'), { seat_code: lookup }).maybeSingle();
      if (error) throw error;
      setSeat(data as Seat | null);
      if (!data) setMessage({ error: true, text: label('لم نعثر على مقعد بهذا الرمز.', 'There is no seat for this code.') });
    } catch {
      setMessage({ error: true, text: label('تعذّر الاستعلام عن المقعد.', 'Could not look up the seat.') });
    } finally {
      setPending(false);
    }
  }

  async function copyCode(codeToCopy: string) {
    try {
      await navigator.clipboard.writeText(codeToCopy);
      setMessage({ text: label('نُسخ رمز الاستعلام. شاركه مع صاحب المقعد فقط.', 'Code copied. Share it only with the assigned student.') });
    } catch {
      setMessage({ error: true, text: label('تعذّر النسخ من المتصفح.', 'The browser could not copy the code.') });
    }
  }

  const rooms = new Map(layouts.map(item => [item.room_key, item.room]));
  const selectedRoom = rooms.has(room) ? room : rooms.keys().next().value;
  const plan = layouts.find(item => item.room_key === selectedRoom);
  const roomSeats = seats.filter(item => roomKey(item.room) === selectedRoom);
  const visibleSeats = roomSeats.filter(item => roomKey(item.student_name).includes(roomKey(rosterQuery)));
  const seatAt = new Map(roomSeats.map(item => [`${item.row_number}:${item.seat_number}`, item]));
  const roomColumns = plan ? Array.from({ length: plan.column_count }, (_, index) => index + 1) : [];
  const roomRows = plan ? Array.from({ length: plan.row_count }, (_, index) => index + 1) : [];
  const layoutViewer = loading ? <p role="status">{label('جاري تحميل القاعات…', 'Loading rooms…')}</p>
    : loadError ? null : plan ? <>
      <div className="academic-toolbar academic-single-row">
        <div className="academic-actions" style={{ marginTop: 0 }}>
          <select className="select" aria-label={label('القاعة', 'Room')} style={{ width: 'auto', minWidth: 'max-content' }} value={selectedRoom} onChange={event => setRoom(event.target.value)}>
            {[...rooms].map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </div>
        <button
          type="button"
          className="btn"
          aria-pressed={roomFullscreen}
          title={label('احتواء على الشاشة', 'Fit to screen')}
          onClick={() => setRoomFullscreen(true)}
        >
          <Maximize2 size={15} />
          <span>{label('احتواء على الشاشة', 'Fit to screen')}</span>
        </button>
      </div>
      <p className="academic-room-front">{label('مقدمة القاعة', 'Front of room')}</p>
      <MatrixViewport title={label('مخطط القاعة', 'Room layout')} lang={lang} fit={roomFullscreen} onFitChange={setRoomFullscreen}>
        <table className="academic-matrix academic-room-grid">
          <thead><tr><th scope="col">{label('الصف', 'Row')}</th>
            {roomColumns.map(column => <th scope="col" key={column}>{label('عمود', 'Column')} {column}</th>)}
          </tr></thead>
          <tbody>{roomRows.map(row => <tr key={row}>
            <th scope="row">{row}</th>
            {roomColumns.map(column => <td key={column}><Armchair size={16} aria-hidden="true" /> {row} × {column}</td>)}
          </tr>)}</tbody>
        </table>
      </MatrixViewport>
    </> : <p>{label('ماكو مخططات قاعات مضافة بعد.', 'No room layouts have been added yet.')}</p>;
  const roomProblems = roomPreview?.problems.map(problem => ({
    row: problem.row,
    text: problem.type === 'formula' ? label('استبدل المعادلة بقيمة ثابتة.', 'Replace the formula with a value.')
      : label('تحقّق من الاسم والمرحلة والصف والعمود.', 'Check the name, stage, row and column.'),
  })) ?? [];
  if (plan && roomPreview) {
    const positions = new Set<string>();
    for (const seat of roomPreview.seats) {
      if (!admin && seat.stage !== user.stage) {
        roomProblems.push({row: seat.sourceRow, text: label('هذا الطالب من مرحلة ثانية.', 'This student belongs to another stage.')});
      }
      const position = `${seat.row_number}:${seat.seat_number}`;
      if (seat.row_number > plan.row_count || seat.seat_number > plan.column_count) {
        roomProblems.push({ row: seat.sourceRow, text: label('المقعد خارج أبعاد القاعة.', 'The seat is outside the room dimensions.') });
      } else if (seatAt.has(position) || positions.has(position)) {
        roomProblems.push({ row: seat.sourceRow, text: label('المقعد مشغول أو مكرر في الملف.', 'The seat is occupied or duplicated in the file.') });
      }
      positions.add(position);
    }
  }
  const today = days.en.indexOf(new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: karbalaZone }).format(new Date()));
  const subjects = new Map<string, string>();
  const lessonSubjects = new Map(lessons.map(lesson => [lesson.id, findTimetableSubject(lesson, courseSubjects)]));
  const lessonSubjectName = (lesson: Lesson) => {
    const subject = lessonSubjects.get(lesson.id);
    return subject ? timetableSubjectTitle(subject, lang) : lesson.subject;
  };
  const subjectKey = (lesson: Lesson) => lessonSubjects.get(lesson.id)?.id ?? `text:${timetableSubjectKey(lesson.subject)}`;
  for (const subject of courseSubjects) {
    if (subject.stage !== stage) continue;
    subjects.set(subject.id, timetableSubjectTitle(subject, lang));
  }
  for (const entry of lessons) {
    if (Boolean(entry.exam_date) !== exams) continue;
    const key = subjectKey(entry);
    if (!subjects.has(key)) subjects.set(key, lessonSubjectName(entry));
  }
  const subjectOptions = [...subjects].sort(([, first], [, second]) => first.localeCompare(second, lang));
  const adminDays = settings.timetableDays && settings.timetableDays.length > 0 ? settings.timetableDays : [0, 1, 2, 3, 4];
  const transposed = Boolean(settings.timetableTransposed);
  const allDayOptions = days[lang].map((name, index) => ({ name, index }));
  const activeDayOptions = allDayOptions.filter(({ index }) => adminDays.includes(index));
  const dayOptions = activeDayOptions.length > 0 ? activeDayOptions : allDayOptions;
  const visibleDays = dayOptions.filter(({ index }) => selectedDays === null || selectedDays.has(index));
  const defaultDay = visibleDays.length === 1 ? visibleDays[0].index : (dayOptions[0]?.index ?? 0);
  const filteredLessons = lessons.filter(item => (selectedDays === null ? adminDays.includes(item.weekday) || Boolean(item.exam_date) : selectedDays.has(item.weekday)) &&
    (selectedSubjects === null || selectedSubjects.has(subjectKey(item))));
  const weekLessons = filteredLessons.filter(item => !item.exam_date);
  const datedExams = filteredLessons.filter(item => item.exam_date);
  const examDates = [...new Set(datedExams.map(item => item.exam_date!))].sort();
  const orderedSubjects = subjectOptions.filter(([key]) => selectedSubjects === null || selectedSubjects.has(key));
  const displayExamDate = (value: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en', {
    dateStyle: 'full', timeZone: 'UTC', calendar: 'gregory',
  }).format(new Date(`${value}T00:00:00Z`));
  const stageOptions = [...new Set([...stages, defaultStage, ...(editSeat ? [editSeat.stage] : [])])].sort();
  const stageList = (!schedule && !admin ? [user.stage] : stageOptions).map(num => <option key={num} value={num}>{stageNames[num - 1]}</option>);
  const HeadingIcon = schedule ? CalendarDays : Armchair;

  const actions = (entry: Entry) => mayEdit && <div className="academic-actions">
    {'lookup_code' in entry && <button className="btn" type="button" onClick={() => void copyCode(entry.lookup_code)}><Copy size={14} />{label('نسخ الرمز', 'Copy code')}</button>}
    <button className="btn" type="button" disabled={pending} onClick={() => openEditor(entry)} aria-label={label('تعديل', 'Edit')}><Pencil size={15} /></button>
    <button className="btn" type="button" disabled={pending} onClick={() => void remove(entry)} aria-label={label('حذف', 'Remove')}><Trash2 size={15} /></button>
  </div>;

  const lessonCard = (lesson: Lesson, compact = false) => {
    const expanded = !compact || expandedLessonIds.has(lesson.id);
    const roomColor = getRoomColor(lesson.room);
    return (
      <article
        key={lesson.id}
        className={`academic-lesson${compact ? ' academic-lesson-compact' : ''}`}
        data-kind={lesson.kind}
        data-expanded={compact ? expanded : undefined}
        data-has-room={roomColor ? true : undefined}
        style={roomColor ? { '--lesson-room-accent': roomColor } as CSSProperties : undefined}
        role={compact ? 'button' : undefined}
        tabIndex={compact ? 0 : undefined}
        aria-expanded={compact ? expanded : undefined}
        title={compact && !expanded ? label('اضغط لعرض التفاصيل', 'Click to view details') : undefined}
        onClick={compact ? () => toggleLessonDetails(lesson.id) : undefined}
        onKeyDown={compact ? (event) => {
          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            toggleLessonDetails(lesson.id);
          }
        } : undefined}
      >
        <div className="academic-time"><Clock3 size={14} /><bdi>{lesson.starts_at.slice(0, 5)} – {lesson.ends_at.slice(0, 5)}</bdi></div>
        {expanded && (
          <>
            <h4>{lessonSubjectName(lesson)}</h4>
            <span className="academic-kind">{kinds[lesson.kind][lang]}</span>
            {roomColor && <div className="academic-detail academic-lesson-room"><MapPin size={14} />{lesson.room}</div>}
            {lesson.instructor && <div className="academic-detail"><UserRound size={14} />{lesson.instructor}</div>}
            {!!lesson.exam_date && <div className="academic-actions">
              <button type="button" className="btn" onClick={() => addExamToCalendar(lesson)}>
                <CalendarPlus size={16} />{label('أضف إلى التقويم', 'Add to calendar')}
              </button>
            </div>}
            {onPrepareLesson && <div className="academic-actions">
              <button type="button" className="btn" onClick={(event) => {
                event.stopPropagation();
                onPrepareLesson(lesson);
              }}>{label('تهيّأ للحصة', 'Prepare for class')}</button>
            </div>}
            {mayEdit && <div onClick={(event) => event.stopPropagation()}>{actions(lesson)}</div>}
          </>
        )}
      </article>
    );
  };

  return <section className={`academic-planning academic-${section}`}>
    <div className="academic-header-group">
      {schedule && <div className="academic-status-row" dir="rtl">
        {schedule && <div className="academic-header-actions academic-timetable-actions" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
          {scheduleMode === 'weekly' && (
            <button
              type="button"
              className="btn"
              aria-pressed={matrixFullscreen}
              title={label('احتواء على الشاشة', 'Fit to screen')}
              onClick={() => setMatrixFullscreen(true)}
            >
              <Maximize2 size={15} />
              <span>{label('احتواء على الشاشة', 'Fit to screen')}</span>
            </button>
          )}
          <button
            type="button"
            className={`btn btn-icon${timetableSettingsOpen ? ' btn-primary' : ''}`}
            aria-expanded={timetableSettingsOpen}
            aria-controls="timetable-settings-panel"
            aria-label={label('إعدادات الجدول', 'Timetable settings')}
            title={label('إعدادات الجدول', 'Timetable settings')}
            onClick={() => setTimetableSettingsOpen((open) => !open)}
          >
            <Settings size={17} />
          </button>
        </div>}
      </div>}
      <header className="academic-header">
        <div className="academic-heading"><span className="academic-symbol"><HeadingIcon size={26} /></span><div>
          <h2>{schedule ? exams ? label('جدول الامتحانات', 'Exam timetable') : scheduleMode === 'daily'
            ? label('الجدول اليومي', 'Daily timetable') : label('الجدول الأسبوعي', 'Weekly timetable') : label('القاعات والمقاعد', 'Rooms & seating')}</h2>
          <p>{schedule ? label(`${dayOptions[0]?.name ?? days[lang][0]} – ${dayOptions[dayOptions.length - 1]?.name ?? days[lang][4]} · توقيت كربلاء المقدسة`, `${dayOptions[0]?.name ?? days[lang][0]} – ${dayOptions[dayOptions.length - 1]?.name ?? days[lang][4]} · Karbala time`)
            : mayEdit ? label('تخصيص المقاعد وإدارة رموز الاستعلام', 'Assign seats and manage lookup codes')
              : label('اعرف قاعتك ومقعدك بالرمز الذي سلّمته لك الإدارة.', 'Find your room and seat with the code provided by administration.')}</p>
        </div></div>
        <nav className="academic-nav" aria-label={label('الجدول والقاعات', 'Timetable and rooms')}>
          <button type="button" id="planning-section-schedule" className="btn" aria-pressed={schedule} onClick={() => switchSection('schedule')}>
            <CalendarClock size={17} /> {t(lang).priorities.schedule}
          </button>
          <button type="button" id="planning-section-rooms" className="btn" aria-pressed={!schedule} onClick={() => switchSection('rooms')}>
            <Armchair size={17} /> {t(lang).priorities.rooms}
          </button>
        </nav>
        {schedule &&
          <div className="academic-header-actions">
            <select
              className="select"
              aria-label={label('نوع الجدول', 'Timetable view')}
              value={scheduleMode}
              disabled={pending}
              onChange={(event) => {
                const mode = event.target.value as 'weekly' | 'daily' | 'exams';
                if (mode === scheduleMode) return;
                if ((mode === 'exams') !== exams) setSelectedSubjects(null);
                setScheduleMode(mode);
                setSelectedDays(mode === 'daily' ? new Set([Math.max(today, 0)]) : null);
                setEditor(null);
                setImportPreview(null);
                setMessage(null);
              }}
            >
              <option value="weekly">{label('أسبوعي', 'Weekly')}</option>
              <option value="daily">{label('يومي', 'Daily')}</option>
              <option value="exams">{label('امتحانات', 'Exams')}</option>
            </select>
            <select className="select" aria-label={label('المرحلة', 'Stage')} value={stage} disabled={pending} onChange={event => {
              setStage(Number(event.target.value)); setSelectedSubjects(null); setLessons([]); setLoading(true); setEditor(null); setImportPreview(null); setMessage(null);
            }}>{stageList}</select>
          </div>
        }
        <PageGuide lang={lang} page={section} />
        {mayEdit && <button className="btn btn-primary" type="button" disabled={pending || (!schedule && !plan)} onClick={() => openEditor('new')}>
          <Plus size={17} />{schedule ? exams ? label('إضافة امتحان', 'Add exam') : label('إضافة حصة', 'Add class') : label('تخصيص مقعد', 'Assign seat')}
        </button>}
      </header>
    </div>

    {message && <p className="academic-message" data-error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    {loadError && <p className="academic-message" data-error="true" role="alert">
      {loadError === 401 ? label('رُفض طلب الدخول (401). سجّل الخروج ثم ادخل من جديد.', 'Access rejected (401). Sign out and sign back in.')
        : loadError === 403 ? label('صلاحيات الحساب لا تسمح بعرض البيانات (403).', 'Permission denied (403).')
        : loadError === -1 ? label('الاتصال بقاعدة البيانات غير مهيّأ.', 'Database connection is not configured.')
        : loadError === -2 ? label('تعذّر الاتصال بالخادم. تحقّق من الإنترنت وأعد المحاولة.', 'Cannot reach the server. Check your connection and retry.')
        : label('تعذّر تحميل البيانات.', 'Could not load the data.') + ' (' + loadError + ')'}{' '}
      <button className="btn" type="button" onClick={() => void refresh()}>{label('إعادة المحاولة', 'Retry')}</button>
    </p>}

    {layoutEditor && admin && <form className="card academic-editor" onSubmit={saveLayout}>
      <h3>{label('تصميم القاعة', 'Room layout')}</h3>
      <fieldset className="academic-fields" disabled={pending}>
        <label>{label('اسم القاعة', 'Room name')}<input className="input" name="room" maxLength={80} defaultValue={layoutEditor === 'new' ? '' : layoutEditor.room} readOnly={layoutEditor !== 'new'} required /></label>
        <label>{label('عدد الصفوف', 'Rows')}<input className="input" name="rows" type="number" min={1} max={99} defaultValue={layoutEditor === 'new' ? '' : layoutEditor.row_count} required /></label>
        <label>{label('عدد الأعمدة', 'Columns')}<input className="input" name="columns" type="number" min={1} max={99} defaultValue={layoutEditor === 'new' ? '' : layoutEditor.column_count} required /></label>
      </fieldset>
      <div className="academic-actions"><button type="submit" className="btn btn-primary" disabled={pending}>{label('حفظ التصميم', 'Save layout')}</button><button type="button" className="btn" disabled={pending} onClick={() => setLayoutEditor(null)}>{label('إلغاء', 'Cancel')}</button></div>
    </form>}

    {editor && mayEdit && <form ref={editorRef} className="card academic-editor" key={editor === 'new' ? 'new' : editor.id} onSubmit={save}>
      <h3>{editor === 'new' ? schedule ? exams ? label('امتحان جديد', 'New exam') : label('حصة جديدة', 'New class') : label('تخصيص مقعد', 'Assign a seat') : label('تعديل البيانات', 'Edit details')}</h3>
      <fieldset className="academic-fields" disabled={pending}>
        {schedule ? <>
          <label>{label('المادة', 'Subject')}<input className="input" name="subject" list="academic-subject-options" maxLength={120}
            defaultValue={editLesson ? lessonSubjectName(editLesson) : undefined} required /></label>
          <datalist id="academic-subject-options">{subjectOptions.map(([key, name]) => <option key={key} value={name} />)}</datalist>
          <label>{label('التدريسي', 'Instructor')}<input className="input" name="instructor" maxLength={120} defaultValue={editLesson?.instructor} /></label>
          {exams ? <label>{label('تاريخ الامتحان', 'Exam date')}<input className="input" name="exam_date" type="date" defaultValue={editLesson?.exam_date ?? ''} required /></label> : <>
            <label>{label('اليوم', 'Day')}<select className="select" name="weekday" defaultValue={editLesson?.weekday ?? defaultDay}>{days[lang].map((name, index) => <option value={index} key={name}>{name}</option>)}</select></label>
            <label>{label('نوع الحصة', 'Class type')}<select className="select" name="kind" defaultValue={editLesson?.kind ?? 'lecture'}>{(['lecture', 'lab', 'tutorial'] as const).map(id => <option key={id} value={id}>{kinds[id][lang]}</option>)}</select></label>
          </>}
          <label>{label('وقت البداية', 'Start time')}<input className="input" name="starts_at" type="time" defaultValue={editLesson?.starts_at.slice(0, 5)} required /></label>
          <label>{label('وقت النهاية', 'End time')}<input className="input" name="ends_at" type="time" defaultValue={editLesson?.ends_at.slice(0, 5)} required /></label>
        </> : <>
          <label>{label('اسم الطالب', 'Student name')}<input className="input" name="student_name" maxLength={120} defaultValue={editSeat?.student_name} required /></label>
          <label>{label('المرحلة', 'Stage')}<select className="select" name="stage" defaultValue={editSeat?.stage ?? defaultStage}>{stageList}</select></label>
          <label>{label('رقم الصف', 'Row number')}<input className="input" name="row_number" type="number" min={1} max={99} defaultValue={editSeat?.row_number ?? seatPosition?.row} required /></label>
          <label>{label('رقم العمود', 'Column number')}<input className="input" name="seat_number" type="number" min={1} max={99} defaultValue={editSeat?.seat_number ?? seatPosition?.column} required /></label>
        </>}
        <label>{label('القاعة', 'Room')}{schedule ? <input className="input" name="room" maxLength={80} defaultValue={editLesson?.room} />
          : <select className="select" name="room" defaultValue={editSeat ? rooms.get(roomKey(editSeat.room)) : plan?.room} required>
            {layouts.map(item => <option value={item.room} key={item.room_key}>{item.room}</option>)}
          </select>}</label>
      </fieldset>
      <div className="academic-actions"><button type="submit" className="btn btn-primary" disabled={pending}>{label('حفظ', 'Save')}</button><button className="btn" type="button" disabled={pending} onClick={() => setEditor(null)}>{label('إلغاء', 'Cancel')}</button></div>
    </form>}

    {schedule && <>
      {timetableSettingsOpen && (
        <div id="timetable-settings-panel" className="card academic-settings-panel">
          {admin && scheduleMode === 'weekly' && onSaveSettings && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontWeight: 600 }}>{label('اتجاه عرض الجدول الأسبوعي', 'Weekly timetable orientation')}</span>
              <button
                type="button"
                className="btn"
                aria-pressed={transposed}
                onClick={() => onSaveSettings({ ...settings, timetableTransposed: !transposed })}
              >
                <ArrowLeftRight size={16} />
                {transposed ? label('الوضع الافتراضي (المواد صفوف)', 'Default (Subjects as rows)') : label('قلب الجدول (الأيام صفوف)', 'Transpose (Days as rows)')}
              </button>
            </div>
          )}
          {admin && onSaveSettings && !exams && (
            <details className="card">
              <summary style={{ cursor: 'pointer' }}>
                {label('أيام الجدول الرسمية (إعدادات الأدمن)', 'Official timetable days (Admin)')} · {adminDays.length}
              </summary>
              <fieldset style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBlockStart: 12, border: 0, padding: 0 }}>
                <legend style={{ marginBottom: 6, fontWeight: 600 }}>{label('اختر أيام الأسبوع التي تظهر للجميع في الجدول', 'Select which days of the week appear in the timetable')}</legend>
                {allDayOptions.map(({ name, index }) => {
                  const checked = adminDays.includes(index);
                  return (
                    <label key={index} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => {
                          const next = event.target.checked
                            ? [...adminDays, index].sort((a, b) => a - b)
                            : adminDays.filter((d) => d !== index);
                          if (next.length === 0) return;
                          onSaveSettings({ ...settings, timetableDays: next });
                        }}
                      />
                      {name}
                    </label>
                  );
                })}
              </fieldset>
            </details>
          )}
          <details className="card academic-filter">
            <summary>
              {label('الأيام', 'Days')} · {selectedDays === null ? label('كل الأيام', 'All days') : visibleDays.length}
            </summary>
            <fieldset className="academic-filter-list">
              <legend>{label('الأيام المعروضة في الجدول', 'Days shown in the timetable')}</legend>
              <label><input type="checkbox" checked={selectedDays === null}
                onChange={event => setSelectedDays(event.target.checked ? null : new Set())} /> {label('عرض كل الأيام', 'Show all days')}</label>
              {dayOptions.map(({ name, index }) => <label key={index}>
                <input type="checkbox" checked={selectedDays === null || selectedDays.has(index)} onChange={event => {
                  const checked = event.target.checked;
                  setSelectedDays(current => {
                    const next = new Set(current ?? dayOptions.map(option => option.index));
                    if (checked) next.add(index);
                    else next.delete(index);
                    return next.size === dayOptions.length ? null : next;
                  });
                }} /> {name}
              </label>)}
            </fieldset>
          </details>
          {subjectOptions.length > 0 && <details className="card academic-filter">
            <summary>
              {label('المواد', 'Subjects')} · {selectedSubjects === null
                ? label('كل المواد', 'All subjects')
                : subjectOptions.filter(([key]) => selectedSubjects.has(key)).length}
            </summary>
            <fieldset className="academic-filter-list">
              <legend>{label('المواد المعروضة في الجدول', 'Subjects shown in the timetable')}</legend>
              <label><input type="checkbox" checked={selectedSubjects === null}
                onChange={event => setSelectedSubjects(event.target.checked ? null : new Set())} /> {label('عرض كل المواد', 'Show all subjects')}</label>
              {subjectOptions.map(([key, name]) => <label key={key}>
                <input type="checkbox" checked={selectedSubjects === null || selectedSubjects.has(key)} onChange={event => {
                  const checked = event.target.checked;
                  setSelectedSubjects(current => {
                    const next = new Set(current ?? subjects.keys());
                    if (checked) next.add(key);
                    else next.delete(key);
                    return subjectOptions.every(([id]) => next.has(id)) ? null : next;
                  });
                }} /> {name}
              </label>)}
            </fieldset>
          </details>}
          {mayEdit && <div className="academic-import">
            <div className="academic-actions">
              <button className="btn" type="button" disabled={pending} onClick={downloadTemplate}><Download size={16} />{label('تنزيل نموذج Excel', 'Download Excel template')}</button>
              <label className="btn academic-file"><Upload size={16} />{label('قراءة ملف Excel', 'Read Excel file')}<input aria-label={label('قراءة ملف Excel', 'Read Excel file')}
                type="file" accept=".xlsx" disabled={pending} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void previewWorkbook(file); }} /></label>
            </div>
            <small>{label('أدخل البيانات من الصف الثاني. اكتب الأوقات مثل 08:30', 'Start on row 2. Enter times such as 08:30.')}
              {' · '}{exams ? label('التاريخ مثل 2026-12-08', 'Dates such as 2026-12-08') : label('الأيام من الأحد للسبت، والنوع محاضرة أو مختبر أو تمارين', 'Sunday to Saturday, with Lecture, Lab or Tutorial as type')}</small>
          </div>}
        </div>
      )}
      {mayEdit && importPreview && (
        <div className="card academic-import-preview">
          <h3>{label('مراجعة الاستيراد', 'Review import')} · {stageNames[stage - 1]}</h3>
          <p>{label(`${importPreview.lessons.length} سجل صالح`, `${importPreview.lessons.length} valid entries`)}</p>
          {importPreview.problems.length > 0 && <ul role="alert">{importPreview.problems.slice(0, 12).map(problem => <li key={`${problem.row}-${problem.type}`}>
            {label('الصف', 'Row')} {problem.row} · {problem.type === 'formula' ? label('استبدل الصيغة بقيمة.', 'Replace the formula with a value.')
              : problem.type === 'overlap' ? label('الوقت يتعارض مع سجل آخر في الملف.', 'Time overlaps another entry in the file.') : label('راجع المادة واليوم أو التاريخ والأوقات ونوع الحصة.', 'Check subject, day or date, times, and class type.')}</li>)}</ul>}
          <ul>{importPreview.lessons.slice(0, 6).map((lesson, index) => <li key={index}>{lesson.subject} · {lesson.exam_date ?? days[lang][lesson.weekday]} · <bdi>{lesson.starts_at}–{lesson.ends_at}</bdi></li>)}</ul>
          <div className="academic-actions"><button className="btn btn-primary" type="button" disabled={pending || Boolean(importPreview.problems.length) || !importPreview.lessons.length} onClick={() => void importLessons()}>{label('تأكيد الاستيراد', 'Confirm import')}</button>
            <button className="btn" type="button" disabled={pending} onClick={() => setImportPreview(null)}>{label('إلغاء', 'Cancel')}</button></div>
        </div>
      )}
      {loading ? <p role="status">{label('جارٍ تحميل الجدول…', 'Loading timetable…')}</p> : !loadError &&
        (!visibleDays.length ? <p className="academic-empty">{label('اختَر يومًا واحدًا على الأقل لعرض الجدول.', 'Select at least one day to view the timetable.')}</p>
          : exams ? <div className="academic-exams">
          {examDates.map(date => <section className="academic-day" key={date}>
            <h3><CalendarDays size={16} />{displayExamDate(date)}</h3>
            {datedExams.filter(item => item.exam_date === date).map(lesson => lessonCard(lesson))}
          </section>)}
          {!examDates.length && <p className="academic-empty">{label('لا توجد امتحانات لهذه المرحلة.', 'No exams for this stage.')}</p>}
        </div> : scheduleMode === 'weekly' ? <MatrixViewport title={transposed ? label('جدول الأيام والمواد', 'Days and subjects matrix') : label('جدول المواد والأيام', 'Subjects and days matrix')} lang={lang} fit={matrixFullscreen} onFitChange={setMatrixFullscreen}>
          {transposed ? (
            <table className="academic-matrix"><thead><tr><th scope="col">{label('اليوم', 'Day')}</th>
              {orderedSubjects.map(([key, name]) => <th scope="col" key={key}>{name}</th>)}
            </tr></thead><tbody>
              {visibleDays.map(({ name, index }) => <tr key={name}><th scope="row" data-today={index === today}>{name}</th>
                {orderedSubjects.map(([key]) => <td key={key}>
                  {weekLessons.filter(item => item.weekday === index && subjectKey(item) === key).map(lesson => lessonCard(lesson, true))}
                </td>)}
              </tr>)}
              {!orderedSubjects.length && <tr><td colSpan={1}>{label('لا توجد حصص لهذه المرحلة.', 'No classes for this stage.')}</td></tr>}
            </tbody></table>
          ) : (
            <table className="academic-matrix"><thead><tr><th scope="col">{label('المادة', 'Subject')}</th>
              {visibleDays.map(({ name, index }) => <th scope="col" data-today={index === today} key={name}>{name}</th>)}
            </tr></thead><tbody>
              {orderedSubjects.map(([key, name]) => <tr key={key}><th scope="row">{name}</th>
                {visibleDays.map(({ name, index }) => <td key={name}>
                  {weekLessons.filter(item => item.weekday === index && subjectKey(item) === key).map(lesson => lessonCard(lesson, true))}
                </td>)}
              </tr>)}
              {!orderedSubjects.length && <tr><td colSpan={visibleDays.length + 1}>{label('لا توجد حصص لهذه المرحلة.', 'No classes for this stage.')}</td></tr>}
            </tbody></table>
          )}
        </MatrixViewport> : <div className="academic-week" data-single={visibleDays.length === 1} style={{ '--week-days': Math.max(1, visibleDays.length) } as CSSProperties}>
          {visibleDays.map(({ name, index }) => <section className="academic-day" key={name}>
            <h3>{name}{index === today && <span>{label('اليوم', 'Today')}</span>}</h3>
            {weekLessons.filter(lesson => lesson.weekday === index).map(lesson => lessonCard(lesson))}
            {!weekLessons.some(lesson => lesson.weekday === index) && <p className="academic-empty">{label('لا توجد حصص', 'No classes')}</p>}
          </section>)}
        </div>)}
    </>}

    {!schedule && mayEdit && !admin && <small>{label('تظهر مقاعد مرحلتك فقط. قد تكون المقاعد الأخرى محجوزة لمرحلة ثانية.', 'Only your stage is shown. Other seats may be reserved for another stage.')}</small>}
    {!schedule && (mayEdit ? loading ? <p role="status">{label('جارٍ تحميل المقاعد…', 'Loading seats…')}</p> : !loadError && <>
      <div className="academic-toolbar academic-single-row">
        <div className="academic-actions" style={{ marginTop: 0 }}>
          {plan && (
            <>
              <select className="select" aria-label={label('القاعة', 'Room')} style={{ width: 'auto', minWidth: 'max-content' }} value={selectedRoom} disabled={pending} onChange={event => { setRoom(event.target.value); setRoomPreview(null); }}>
                {[...rooms].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <input
                className="input"
                type="search"
                style={{ width: 'min(13rem, 42vw)' }}
                aria-label={label('ابحث باسم الطالب', 'Search by student name')}
                placeholder={label('ابحث باسم الطالب', 'Search by student name')}
                value={rosterQuery}
                onChange={event => setRosterQuery(event.target.value)}
              />
              <span className="badge" style={{ background: 'var(--surface-2)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {roomSeats.length} / {plan.row_count * plan.column_count}
              </span>
            </>
          )}
        </div>
        <div className="academic-actions" style={{ marginTop: 0 }}>
          {plan && (
            <button
              type="button"
              className="btn"
              aria-pressed={roomFullscreen}
              title={label('احتواء على الشاشة', 'Fit to screen')}
              onClick={() => setRoomFullscreen(true)}
            >
              <Maximize2 size={15} />
              <span>{label('احتواء على الشاشة', 'Fit to screen')}</span>
            </button>
          )}
          <button
            type="button"
            className={`btn btn-icon${roomSettingsOpen ? ' btn-primary' : ''}`}
            aria-expanded={roomSettingsOpen}
            aria-controls="room-settings-panel"
            aria-label={label('إعدادات القاعات', 'Room settings')}
            title={label('إعدادات القاعات', 'Room settings')}
            onClick={() => setRoomSettingsOpen((open) => !open)}
          >
            <Settings size={17} />
          </button>
        </div>
      </div>
      {roomSettingsOpen && (
        <div id="room-settings-panel" className="card" style={{ display: 'grid', gap: 12 }}>
          {admin && <div className="academic-actions" style={{ marginTop: 0 }}>
            <button type="button" className="btn" disabled={pending} onClick={() => { setEditor(null); setLayoutEditor('new'); setMessage(null); }}>
              <Plus size={16} />{label('تصميم قاعة جديدة', 'Create room layout')}
            </button>
            {plan && (
              <button type="button" className="btn" disabled={pending} onClick={() => { setEditor(null); setLayoutEditor(plan); setMessage(null); }}>
                <Pencil size={16} />{label('تعديل أبعاد القاعة', 'Edit room dimensions')}
              </button>
            )}
          </div>}
          {plan && (
            <div className="academic-import">
              <strong>{label(`ملفات Excel لقاعة ${plan.room}`, `Excel files for ${plan.room}`)}</strong>
              <div className="academic-actions" style={{ marginTop: 0 }}>
                <button className="btn" type="button" disabled={pending} onClick={() => downloadFile(createRoomWorkbook(), 'EngHub-Room-Template.xlsx')}>
                  <Download size={16} />{label('تنزيل قالب Excel', 'Download Excel template')}
                </button>
                <button className="btn" type="button" disabled={pending || !roomSeats.length} onClick={() => downloadFile(createRoomWorkbook(roomSeats), 'EngHub-Room-Seats.xlsx')}>
                  <Download size={16} />{label('تصدير مقاعد القاعة', 'Export room seats')}
                </button>
                <label className="btn academic-file"><Upload size={16} />{label('قراءة ملف Excel', 'Read Excel file')}
                  <input type="file" accept=".xlsx" aria-label={label('قراءة ملف Excel للمقاعد', 'Read seats Excel file')} disabled={pending}
                    onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void previewRoomWorkbook(file); }} />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
      {plan ? <>
        {roomPreview && (
          <div className="card academic-import-preview">
            <p>{label(`معاينة: ${roomPreview.seats.length} مقعدًا.`, `Preview: ${roomPreview.seats.length} seats.` )}</p>
            <ul>{roomPreview.seats.slice(0, 6).map(item => <li key={item.sourceRow}>
              {item.student_name} · {stageNames[item.stage - 1]} · {item.row_number} × {item.seat_number}
            </li>)}</ul>
            {roomProblems.length > 0 && <ul role="alert">{roomProblems.slice(0, 10).map(problem => <li key={problem.row}>
              {label(`سطر ${problem.row}: ${problem.text}`, `Row ${problem.row}: ${problem.text}`)}
            </li>)}</ul>}
            <div className="academic-actions">
              <button className="btn btn-primary" type="button" disabled={pending || !roomPreview.seats.length || Boolean(roomProblems.length)} onClick={() => void importRoomSeats()}>
                {label('تأكيد الاستيراد', 'Confirm import')}
              </button>
              <button className="btn" type="button" disabled={pending} onClick={() => setRoomPreview(null)}>{label('إلغاء', 'Cancel')}</button>
            </div>
          </div>
        )}
        <p className="academic-room-front">{label('مقدمة القاعة', 'Front of room')}</p>
        {(() => {
          const roomStages = [...new Set(roomSeats.map((s) => s.stage))].sort((a, b) => a - b);
          if (roomStages.length <= 1) return null;
          return (
            <div className="academic-stage-legend" aria-label={label('دليل ألوان المراحل', 'Stage color legend')}>
              {roomStages.map((s) => (
                <span key={s} className="academic-stage-badge" data-stage={s}>
                  <i aria-hidden="true" />
                  {stageNames[s - 1]}
                </span>
              ))}
            </div>
          );
        })()}
        {rosterQuery.trim() && !visibleSeats.length && <p className="academic-empty">{label('لا توجد أسماء مطابقة.', 'No matching names.')}</p>}
        <MatrixViewport title={label('مخطط مقاعد القاعة', 'Room seating chart')} lang={lang} fit={roomFullscreen} onFitChange={setRoomFullscreen}>
          <table className="academic-matrix academic-room-grid"><thead><tr><th scope="col">{label('الصف', 'Row')}</th>
            {Array.from({ length: plan.column_count }, (_, index) => <th scope="col" key={index}>{label('عمود', 'Column')} {index + 1}</th>)}
          </tr></thead><tbody>{Array.from({ length: plan.row_count }, (_, rowIndex) => <tr key={rowIndex}>
            <th scope="row">{rowIndex + 1}</th>
            {Array.from({ length: plan.column_count }, (_, columnIndex) => {
              const row = rowIndex + 1;
              const column = columnIndex + 1;
              const item = seatAt.get(`${row}:${column}`);
              const matches = !rosterQuery.trim() || (item && roomKey(item.student_name).includes(roomKey(rosterQuery)));
              const expanded = item ? expandedSeatIds.has(item.id) : false;
              const hasMultiStages = new Set(roomSeats.map((s) => s.stage)).size > 1;
              return <td key={column} data-dimmed={!matches}>
                {item ? (
                  <article
                    className="academic-seat academic-seat-compact"
                    data-stage={hasMultiStages ? item.stage : undefined}
                    data-expanded={expanded}
                    role="button"
                    tabIndex={0}
                    aria-expanded={expanded}
                    title={!expanded ? label('اضغط لعرض التفاصيل', 'Click to view details') : undefined}
                    onClick={() => toggleSeatDetails(item.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggleSeatDetails(item.id);
                      }
                    }}
                  >
                    <h4>{item.student_name}</h4>
                    {expanded && (
                      <>
                        <div className="academic-detail"><Armchair size={15} />{row} · {column}</div>
                        <small>{stageNames[item.stage - 1]}</small>
                        <div onClick={(event) => event.stopPropagation()}>{actions(item)}</div>
                      </>
                    )}
                  </article>
                ) : (
                  <button className="btn academic-empty-seat" type="button" disabled={pending} onClick={() => { openEditor('new'); setSeatPosition({ row, column }); }}
                    aria-label={label(`تخصيص الصف ${row} العمود ${column}`, `Assign row ${row} column ${column}`)}><Plus size={14} />{label('فارغ', 'Available')}</button>
                )}
              </td>;
            })}
          </tr>)}</tbody></table>
        </MatrixViewport>
      </> : <p className="academic-empty">{label('ماكو مقاعد مخصّصة بعد.', 'No seats have been assigned yet.')}</p>}
    </> : <>
      {layoutViewer}
      <form className="card academic-lookup" onSubmit={findSeat}>
        <label>{label('رمز المقعد', 'Seat code')}<SecretInput ar={lang==='ar'} className="input" dir="ltr" value={code} maxLength={40} onChange={event => { setCode(event.target.value); setSeat(null); setMessage(null); }} disabled={pending} autoComplete="off" required /></label>
        <button className="btn btn-primary" type="submit" disabled={pending || !supabase}><Search size={17} />{pending ? label('جارٍ البحث…', 'Searching…') : label('اعرض مقعدي', 'Find my seat')}</button>
      </form>
      {seat && <article className="card academic-ticket" aria-live="polite">
        <h3>{seat.student_name}</h3><small>{stageNames[seat.stage - 1]}</small>
        <dl><div><dt>{label('القاعة', 'Room')}</dt><dd>{seat.room}</dd></div><div><dt>{label('الصف', 'Row')}</dt><dd>{seat.row_number}</dd></div><div><dt>{label('المقعد', 'Seat')}</dt><dd>{seat.seat_number}</dd></div></dl>
      </article>}
    </>)}
  </section>;
}
