import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Armchair, CalendarDays, Clock3, Copy, MapPin, Pencil, Plus, Search, Trash2, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { t } from '../i18n';
import type { Lang, PlatformSettings, UserProfile } from '../types';
import './academic-planning.css';

type LessonKind = 'lecture' | 'lab' | 'tutorial' | 'exam';
type Lesson = {
  id: string; stage: number; weekday: number; subject: string; instructor: string;
  room: string; kind: LessonKind; starts_at: string; ends_at: string;
  exam_date: string | null;
};
type Seat = { student_name: string; stage: number; room: string; row_number: number; seat_number: number };
type AssignedSeat = Seat & { id: string; lookup_code: string };
type Entry = Lesson | AssignedSeat;

const days = {
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
};
const kinds = {
  lecture: { ar: 'محاضرة', en: 'Lecture' },
  lab: { ar: 'مختبر', en: 'Lab' },
  tutorial: { ar: 'تمارين', en: 'Tutorial' },
  exam: { ar: 'امتحان', en: 'Exam' },
} as const;
const roomKey = (name: string) => name.trim().toLowerCase();

export function AcademicPlanning({ section, lang, settings, user }: {
  section: 'schedule' | 'rooms'; lang: Lang; settings: PlatformSettings; user: UserProfile;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const stages = settings.activeStages;
  const stageNames = t(lang).stageNames;
  const defaultStage = stages.includes(user.stage) ? user.stage : stages[0] ?? user.stage;
  const mayEdit = user.role === 'admin' && Boolean(user.cloudAccount) && !user.temporaryPassword;
  const schedule = section === 'schedule';
  const [stage, setStage] = useState(defaultStage);
  const [day, setDay] = useState<number | null>(null);
  const [scheduleMode, setScheduleMode] = useState<'weekly' | 'daily' | 'exams'>('weekly');
  const exams = scheduleMode === 'exams';
  const [room, setRoom] = useState('');
  const [rosterQuery, setRosterQuery] = useState('');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [seats, setSeats] = useState<AssignedSeat[]>([]);
  const [editor, setEditor] = useState<Entry | 'new' | null>(null);
  const [code, setCode] = useState('');
  const [seat, setSeat] = useState<Seat | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const editorRef = useRef<HTMLFormElement>(null);
  const table = schedule ? 'weekly_classes' : 'room_seats';

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!supabase) { setLoadError(true); setLoading(false); return; }
    if (!schedule && !mayEdit) { setLoading(false); return; }
    const query = schedule
      ? supabase.from('weekly_classes').select('*').eq('stage', stage).order('exam_date').order('starts_at')
      : supabase.from('room_seats').select('*').order('room').order('row_number').order('seat_number');
    try {
      const pageSize = 500;
      const data = [];
      query.order('id');
      if (signal) query.abortSignal(signal);
      for (let offset = 0; ; offset += pageSize) {
        const page = await query.range(offset, offset + pageSize - 1);
        if (signal?.aborted) return;
        if (page.error) throw page.error;
        data.push(...page.data);
        if (page.data.length < pageSize) break;
      }
      setLoadError(false);
      if (schedule) setLessons(data as Lesson[]);
      else setSeats(data as AssignedSeat[]);
    } catch {
      if (!signal?.aborted) setLoadError(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [schedule, mayEdit, stage]);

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
  const openEditor = (entry: Entry | 'new') => { setMessage(null); setEditor(entry); };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !mayEdit || pending) return;
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? '').trim();
    const examDate = exams ? text('exam_date') : null;
    const examDay = examDate ? new Date(`${examDate}T00:00:00Z`).getUTCDay() : -1;
    if (exams && !(examDay >= 0 && examDay <= 4)) {
      setMessage({ text: label('اختر تاريخ امتحان من الأحد إلى الخميس.', 'Choose an exam date from Sunday to Thursday.'), error: true });
      return;
    }
    const values = schedule ? {
      stage, weekday: exams ? examDay : Number(text('weekday')), subject: text('subject'), instructor: text('instructor'),
      room: text('room'), kind: exams ? 'exam' as const : text('kind') as LessonKind,
      starts_at: text('starts_at'), ends_at: text('ends_at'), exam_date: examDate,
    } : {
      stage: Number(text('stage')), student_name: text('student_name'), room: text('room'),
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
      const result = id
        ? await supabase.from(table).update(values).eq('id', id).select('id').single()
        : await supabase.from(table).insert<Partial<Lesson & AssignedSeat>>(values).select('id').single();
      if (result.error) {
        const conflict = ['23P01', '23505'].includes(result.error.code);
        setMessage({ error: true, text: conflict
          ? schedule ? label('يتعارض هذا الوقت مع حصة في نفس المرحلة.', 'This class overlaps another class for this stage.')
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
      const { error } = await supabase.from(table).delete().eq('id', entry.id).select('id').single();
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
      const { data, error } = await supabase.rpc('enghub_find_room_seat', { seat_code: lookup }).maybeSingle();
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

  const rooms = new Map(seats.map(item => [roomKey(item.room), item.room]));
  const selectedRoom = rooms.has(room) ? room : rooms.keys().next().value;
  const roomSeats = seats.filter(item => roomKey(item.room) === selectedRoom);
  const visibleSeats = roomSeats.filter(item => roomKey(item.student_name).includes(roomKey(rosterQuery)));
  const rows = [...new Set(visibleSeats.map(item => item.row_number))].sort((a, b) => a - b);
  const today = days.en.indexOf(new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'Asia/Baghdad' }).format(new Date()));
  const weekLessons = lessons.filter(item => !item.exam_date);
  const datedExams = lessons.filter(item => item.exam_date);
  const examDates = [...new Set(datedExams.map(item => item.exam_date!))].sort();
  const displayExamDate = (value: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en', {
    dateStyle: 'full', timeZone: 'UTC', calendar: 'gregory',
  }).format(new Date(`${value}T00:00:00Z`));
  const stageOptions = [...new Set([...stages, defaultStage, ...(editSeat ? [editSeat.stage] : [])])].sort();
  const stageList = stageOptions.map(num => <option key={num} value={num}>{stageNames[num - 1]}</option>);
  const HeadingIcon = schedule ? CalendarDays : Armchair;

  const actions = (entry: Entry) => mayEdit && <div className="academic-actions">
    {'lookup_code' in entry && <button className="btn" type="button" onClick={() => void copyCode(entry.lookup_code)}><Copy size={14} />{label('نسخ الرمز', 'Copy code')}</button>}
    <button className="btn" type="button" disabled={pending} onClick={() => openEditor(entry)} aria-label={label('تعديل', 'Edit')}><Pencil size={15} /></button>
    <button className="btn" type="button" disabled={pending} onClick={() => void remove(entry)} aria-label={label('حذف', 'Remove')}><Trash2 size={15} /></button>
  </div>;

  const lessonCard = (lesson: Lesson) => <article key={lesson.id} className="academic-lesson" data-kind={lesson.kind}>
    <div className="academic-time"><Clock3 size={14} /><bdi>{lesson.starts_at.slice(0, 5)} – {lesson.ends_at.slice(0, 5)}</bdi></div>
    <h4>{lesson.subject}</h4><span className="academic-kind">{kinds[lesson.kind][lang]}</span>
    {lesson.room && <div className="academic-detail"><MapPin size={14} />{lesson.room}</div>}
    {lesson.instructor && <div className="academic-detail"><UserRound size={14} />{lesson.instructor}</div>}
    {actions(lesson)}
  </article>;

  return <section className={`academic-planning academic-${section}`}>
    <header className="academic-header">
      <div className="academic-heading"><span className="academic-symbol"><HeadingIcon size={26} /></span><div>
        <h2>{schedule ? exams ? label('جدول الامتحانات', 'Exam timetable') : scheduleMode === 'daily'
          ? label('الجدول اليومي', 'Daily timetable') : label('الجدول الأسبوعي', 'Weekly timetable') : label('القاعات والمقاعد', 'Rooms & seating')}</h2>
        <p>{schedule ? label('من الأحد إلى الخميس · توقيت بغداد', 'Sunday to Thursday · Baghdad time')
          : mayEdit ? label('تخصيص المقاعد وإدارة رموز الاستعلام', 'Assign seats and manage lookup codes')
            : label('اعرف قاعتك ومقعدك بالرمز الذي سلّمته لك الإدارة.', 'Find your room and seat with the code provided by administration.')}</p>
      </div></div>
      {mayEdit && <button className="btn btn-primary" type="button" disabled={pending} onClick={() => openEditor('new')}>
        <Plus size={17} />{schedule ? exams ? label('إضافة امتحان', 'Add exam') : label('إضافة حصة', 'Add class') : label('تخصيص مقعد', 'Assign seat')}
      </button>}
    </header>

    {message && <p className="academic-message" data-error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    {loadError && <p className="academic-message" data-error="true" role="alert">
      {label('تعذّر تحميل البيانات.', 'Could not load the data.')} <button className="btn" type="button" onClick={() => void refresh()}>{label('إعادة المحاولة', 'Retry')}</button>
    </p>}

    {editor && mayEdit && <form ref={editorRef} className="card academic-editor" key={editor === 'new' ? 'new' : editor.id} onSubmit={save}>
      <h3>{editor === 'new' ? schedule ? exams ? label('امتحان جديد', 'New exam') : label('حصة جديدة', 'New class') : label('تخصيص مقعد', 'Assign a seat') : label('تعديل البيانات', 'Edit details')}</h3>
      <fieldset className="academic-fields" disabled={pending}>
        {schedule ? <>
          <label>{label('المادة', 'Subject')}<input className="input" name="subject" maxLength={120} defaultValue={editLesson?.subject} required /></label>
          <label>{label('التدريسي', 'Instructor')}<input className="input" name="instructor" maxLength={120} defaultValue={editLesson?.instructor} /></label>
          {exams ? <label>{label('تاريخ الامتحان', 'Exam date')}<input className="input" name="exam_date" type="date" defaultValue={editLesson?.exam_date ?? ''} required /></label> : <>
            <label>{label('اليوم', 'Day')}<select className="select" name="weekday" defaultValue={editLesson?.weekday ?? day ?? 0}>{days[lang].map((name, index) => <option value={index} key={name}>{name}</option>)}</select></label>
            <label>{label('نوع الحصة', 'Class type')}<select className="select" name="kind" defaultValue={editLesson?.kind ?? 'lecture'}>{(['lecture', 'lab', 'tutorial'] as const).map(id => <option key={id} value={id}>{kinds[id][lang]}</option>)}</select></label>
          </>}
          <label>{label('وقت البداية', 'Start time')}<input className="input" name="starts_at" type="time" defaultValue={editLesson?.starts_at.slice(0, 5)} required /></label>
          <label>{label('وقت النهاية', 'End time')}<input className="input" name="ends_at" type="time" defaultValue={editLesson?.ends_at.slice(0, 5)} required /></label>
        </> : <>
          <label>{label('اسم الطالب', 'Student name')}<input className="input" name="student_name" maxLength={120} defaultValue={editSeat?.student_name} required /></label>
          <label>{label('المرحلة', 'Stage')}<select className="select" name="stage" defaultValue={editSeat?.stage ?? defaultStage}>{stageList}</select></label>
          <label>{label('رقم الصف', 'Row number')}<input className="input" name="row_number" type="number" min={1} max={99} defaultValue={editSeat?.row_number} required /></label>
          <label>{label('رقم المقعد', 'Seat number')}<input className="input" name="seat_number" type="number" min={1} max={99} defaultValue={editSeat?.seat_number} required /></label>
        </>}
        <label>{label('القاعة', 'Room')}<input className="input" name="room" list="academic-room-names" maxLength={80} defaultValue={editLesson?.room ?? editSeat?.room ?? (!schedule && selectedRoom ? rooms.get(selectedRoom) : '')} required={!schedule} /></label>
        <datalist id="academic-room-names">{[...rooms.values()].map(name => <option value={name} key={name} />)}</datalist>
      </fieldset>
      <div className="academic-actions"><button type="submit" className="btn btn-primary" disabled={pending}>{label('حفظ', 'Save')}</button><button className="btn" type="button" disabled={pending} onClick={() => setEditor(null)}>{label('إلغاء', 'Cancel')}</button></div>
    </form>}

    {schedule && <>
      <div className="academic-days" aria-label={label('نوع الجدول', 'Timetable view')}>
        {(['weekly', 'daily', 'exams'] as const).map(mode => <button type="button" className="btn" key={mode}
          aria-pressed={scheduleMode === mode} disabled={pending} onClick={() => {
            if (mode === scheduleMode) return;
            setScheduleMode(mode); setDay(mode === 'daily' ? Math.max(today, 0) : null); setEditor(null); setMessage(null);
          }}>{mode === 'weekly' ? label('أسبوعي', 'Weekly') : mode === 'daily' ? label('يومي', 'Daily') : label('امتحانات', 'Exams')}</button>)}
      </div>
      <div className="academic-toolbar">
        <label>{label('المرحلة', 'Stage')}<select className="select" value={stage} disabled={pending} onChange={event => {
          setStage(Number(event.target.value)); setLessons([]); setLoading(true); setEditor(null); setMessage(null);
        }}>{stageList}</select></label>
        {!exams && <div className="academic-days" aria-label={label('فلترة الأيام', 'Filter days')}>
          {(scheduleMode === 'daily' ? [0, 1, 2, 3, 4] : [null, 0, 1, 2, 3, 4]).map(index => <button className="btn" key={index ?? 'all'} type="button" aria-pressed={day === index} onClick={() => setDay(index)}>{index === null ? label('كل الأيام', 'All days') : days[lang][index]}</button>)}
        </div>}
      </div>
      {loading ? <p role="status">{label('جارٍ تحميل الجدول…', 'Loading timetable…')}</p> : !loadError &&
        (exams ? <div className="academic-exams">
          {examDates.map(date => <section className="academic-day" key={date}>
            <h3><CalendarDays size={16} />{displayExamDate(date)}</h3>
            {datedExams.filter(item => item.exam_date === date).map(lessonCard)}
          </section>)}
          {!examDates.length && <p className="academic-empty">{label('لا توجد امتحانات لهذه المرحلة.', 'No exams for this stage.')}</p>}
        </div> : <div className="academic-week" data-single={day !== null}>
          {days[lang].map((name, index) => (day === null || day === index) && <section className="academic-day" key={name}>
            <h3>{name}{index === today && <span>{label('اليوم', 'Today')}</span>}</h3>
            {weekLessons.filter(lesson => lesson.weekday === index).map(lessonCard)}
            {!weekLessons.some(lesson => lesson.weekday === index) && <p className="academic-empty">{label('لا توجد حصص', 'No classes')}</p>}
          </section>)}
        </div>)}
    </>}

    {!schedule && (mayEdit ? loading ? <p role="status">{label('جارٍ تحميل المقاعد…', 'Loading seats…')}</p> : !loadError && <>
      {selectedRoom ? <>
        <div className="academic-toolbar"><label>{label('القاعة', 'Room')}<select className="select" value={selectedRoom} onChange={event => setRoom(event.target.value)}>
          {[...rooms].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label><label>{label('ابحث باسم الطالب', 'Search by student name')}<input className="input" type="search" value={rosterQuery} onChange={event => setRosterQuery(event.target.value)} /></label>
        <span>{label('المقاعد المعروضة', 'Seats shown')} · {visibleSeats.length} / {roomSeats.length}</span></div>
        <div className="academic-seat-plan">
          {!rows.length && <p className="academic-empty">{label('لا توجد أسماء مطابقة.', 'No matching names.')}</p>}
          {rows.map(row => <section key={row}><h3>{label('الصف', 'Row')} <bdi>{row}</bdi></h3><div className="academic-seat-grid">
            {visibleSeats.filter(item => item.row_number === row).sort((a, b) => a.seat_number - b.seat_number).map(item => <article className="academic-seat" key={item.id}>
              <div className="academic-detail"><Armchair size={17} />{label('مقعد', 'Seat')} {item.seat_number}</div>
              <h4>{item.student_name}</h4><small>{stageNames[item.stage - 1]}</small>{actions(item)}
            </article>)}
          </div></section>)}
        </div>
      </> : <p className="academic-empty">{label('ماكو مقاعد مخصّصة بعد.', 'No seats have been assigned yet.')}</p>}
    </> : <>
      <form className="card academic-lookup" onSubmit={findSeat}>
        <label>{label('رمز المقعد', 'Seat code')}<input className="input" dir="ltr" value={code} maxLength={40} onChange={event => { setCode(event.target.value); setSeat(null); setMessage(null); }} disabled={pending} autoComplete="off" required /></label>
        <button className="btn btn-primary" type="submit" disabled={pending || !supabase}><Search size={17} />{pending ? label('جارٍ البحث…', 'Searching…') : label('اعرض مقعدي', 'Find my seat')}</button>
      </form>
      {seat && <article className="card academic-ticket" aria-live="polite">
        <h3>{seat.student_name}</h3><small>{stageNames[seat.stage - 1]}</small>
        <dl><div><dt>{label('القاعة', 'Room')}</dt><dd>{seat.room}</dd></div><div><dt>{label('الصف', 'Row')}</dt><dd>{seat.row_number}</dd></div><div><dt>{label('المقعد', 'Seat')}</dt><dd>{seat.seat_number}</dd></div></dl>
      </article>}
    </>)}
  </section>;
}
