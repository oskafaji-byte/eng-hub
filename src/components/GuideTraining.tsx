import { voices, replyPath } from './guideVoices';
import { Completion, PronunciationNote, remembered } from './GuideExtras';
import { tone, useAppSound } from '../lib/studySound';
import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Headphones,
  Hand,
  Pause,
  Play,
  RotateCcw,
  MousePointer2,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import type { Lang } from '../types';
import clips from './guideTours.json';
import narration from './guideIraq.json';
import { actions } from './guideActions';
const tours = { ...clips, ...actions };
import './training.css';

export type Topic = Exclude<keyof typeof tours, 'cheer' | 'retry'>;
type Mode = 'read' | 'listen' | 'practice';
const related: Partial<Record<Topic, Topic[]>> = {
  program: (Object.keys(tours) as Topic[]).filter(
    (k) => !['admin', 'edit', 'dailyAudit','mathTalk','bioTalk','manageTalk', 'cheer', 'retry'].includes(k),
  ),
  login: ['periods'],
  admin: ['mathTalk','bioTalk','manageTalk','periods', 'dailyAudit', 'devices'],
  desk: [
    ...(Object.keys(actions) as Topic[]).filter((k) => !['dailyAudit','mathTalk','bioTalk','manageTalk'].includes(k)),
    'agenda',
    'library',
    'review',
    'tools',
    'report',
    'timer',
    'grades',
    'study',
    'focus',
    'download',
  ],
  courses: ['focus', 'lecture', 'desk', 'library', 'offline', 'download'],
  lecture: ['notes', 'discussion', 'review', 'library'],
  study: ['desk', 'review', 'lecture', 'schedule'],
  chat: ['joinTalk','quiz'],
  mathTalk:['bioTalk','joinTalk','manageTalk'],
  offline: ['download', 'courses', 'library'],
  schedule: ['exam', 'rooms', 'study'],
};
const deskTopics: Topic[] = ['desk', 'library', 'review', 'tools', 'report'];
const names = (topic: Topic) => [
  ...new Set([topic, ...(deskTopics.includes(topic) ? related.desk!.concat('desk') : related[topic] || [])]),
];
const privateTopics: Topic[] = ['password', 'login', 'admin', 'edit'];

function Snapshot({ topic, index, en }: { topic: Topic; index: number; en: boolean }) {
  const t = (a: string, b: string) => (en ? b : a);
  const detail: Partial<Record<Topic, string[]>> = {
    mathTalk: [
      t('الدردشة العامة','Program chat'), t('صباحي · مثال فقط','Morning · example only'),
      t('المثبّتة','Pinned'),t('المادة','Subject'), t('الوصف · نحل تمارين الفصل الثالث سوا','Description · Solve chapter three together'),
      t('مدة التثبيت · يوم، أسبوع، شهر أو مدة مخصصة','Pin for 1, 7, 30 or a custom number of days'),
      t('السماح بالأسئلة والردود','Allow questions and replies'), t('رياضيات · مراجعة التكامل · ٧ أيام','Math · Integration review · 7 days')
    ],
    bioTalk: [
      t('المناقشات الدراسية','Study discussions'),t('المادة','Subject'),t('عنوان النقاش','Discussion title'),
      t('مدة التثبيت','Pin duration'), t('البايولوجي · دائم','Biology · Permanent'),
      t('الغشاء ينظّم مرور المواد من وإلى الخلية.','The membrane regulates movement into and out of the cell.'),
      'Cell.pdf', t('ملخّص + ملف المحاضرة','Summary + lecture file'),t('★ جواب مفيد · يظهر بالأعلى','★ Helpful answer · shown first')
    ],
    joinTalk: [
      t('الدردشة العامة','Program chat'),t('الرياضيات · المثبّتة','Math · Pinned'),t('شلون أكامل س تربيع؟','How do I integrate x squared?'),
      t('أو ملف من الجهاز · ٢٠ ميغابايت','Or Device file · 20 MB'),t('سؤال + صورة الحل','Question + photo'),t('زميلك يسأل عن ثابت التكامل','A classmate asks about the constant'),
      '∫ x² dx = x³/3 + C'
    ],
    manageTalk: [
      t('إيقاف الكتابة مؤقتاً','Pause posting'),t('حفظ النقاش ضمن الأرشيف','Keep discussion in archive'),
      t('كل المناقشات','All discussions'),t('الرياضيات · مؤرشف','Math · Archived'),
      t('مثلاً ١٠ أيام','For example, 10 days'),t('مفتوح · ١٠ أيام','Open · 10 days')
    ],
    sounds: [t('♫ النوتة بالشريط الرئيسي','♫ Main bar'),t('♫ اضغط النوتة مرّة ثانية','♫ Press the note again')],
    agenda: [
      t('يومي', 'My day'),
      t('جلساتي وواجباتي', 'Sessions & tasks'),
      t('واجب الرياضيات · 16:00 – 17:00', 'Maths task · 16:00 – 17:00'),
    ],
    download: ['', t('مركز التنزيلات', 'Download center'), 'Dynamics.pdf · 2 MB'],
    notes: ['PDF · 7', 'PDF · 7', t('أراجع المثال الثاني', 'Review example two')],
    grades: ['', t('المطلوب للنجاح بالنقاط', 'Points needed to pass'), '50 − 35 = ?'],
    timer: ['', t('مؤقت التركيز', 'Focus timer'), '12:34'],
    exam: [t('الجدول', 'Timetable'), t('الرياضيات · 9:00', 'Maths · 9:00')],
    edit: [t('الرياضيات', 'Maths'), '01.pdf · 7', 'x + 3 = 8'],
    program: ['', t('المرحلة الثانية', 'Stage two'), t('الرياضيات', 'Mathematics'), '01.pdf'],
    desk: [
      t('ماذا أدرس اليوم؟', 'What should I study today?'),
      t('خطّتك · ٦٠ دقيقة', 'Your plan · 60 min'),
      t('حقيبة الامتحان · الرياضيات', 'Exam pack · Maths'),
      t('✓ تمّت محاضرة واحدة', '✓ One lecture complete'),
    ],
    library: ['', t('فولتيّة', 'Voltage'), t('نتيجتين · فولتيّة', '2 results · Voltage')],
    review: ['', t('شنو وحدة المقاومة؟', 'Unit of resistance?'), 'Ω · ' + t('أوم', 'Ohm')],
    tools: ['', 'R₁ (Ω)', 'R₁ = 1000 Ω  ·  V (V)'],
    courses: ['', t('المرحلة الثانية', 'Stage two'), t('الديناميك', 'Dynamics'), '03.pdf'],
    schedule: [
      '',
      t('الأحد · توقيت كربلاء', 'Sunday · Karbala time'),
      t('رياضيات · 9:00 · قاعة 2', 'Maths · 9:00 · Room 2'),
    ],
    rooms: ['', t('قاعة 2', 'Room 2'), t('الصف · المقعد', 'Row · Seat')],
    announcements: [
      '',
      t('تصفية حسب المرحلة', 'Filter by stage'),
      t('تبليغات المرحلة الثانية', 'Stage two notices'),
    ],
    offline: ['', t('ملفّين محفوظين', '2 files saved'), '01.pdf'],
    study: [t('مراجعة سريعة', 'Quick review'), t('الرياضيات · 15 دقيقة', 'Maths · 15 min'), 'x + 3 = 8'],
    lecture: [
      'PDF · 7',
      'V = I × R',
      t('شنو قانون أوم؟', 'What is Ohm’s law?') + '   V = I × R',
      t('بطاقة · قانون أوم', 'Card · Ohm’s law'),
    ],
    chat: [
      t('اكتب رسالة', 'Write a message'),
      t('نوع المشاركة', 'Post type'),
      t('شنو نحتاج للمختبر؟', 'What do we need for the lab?'),
    ],
    quiz: [t('قناة المرحلة', 'Stage channel'), 'A12B34CD', t('شنو وحدة المقاومة؟', 'Unit of resistance?')],
    discussion: [
      '',
      t('سؤال عن قانون أوم', 'Question about Ohm’s law'),
      t('ص 7 · شلون نحسب التيار؟', 'p. 7 · How do we find current?'),
    ],
    login: [t('مثال فقط · لا تدخل بياناتك', 'Example only · no personal details'), 'DEMO-000'],
    password: [
      t('مثال فقط · لا تكتب كلمة مرورك', 'Demo only · do not enter a password'),
      '••••••••',
      '••••••••  ✓  ••••••••',
    ],
    admin: ['', t('مثال · تنبيه واحد', 'Sample · one alert'), '#24 · 15:30'],
    report: ['', t('عنوان التجربة', 'Experiment'), t('قانون أوم · 5 V · 5 mA', 'Ohm’s law · 5 V · 5 mA')],
    focus: ['', t('خيارات العرض', 'Display options'), '01.pdf'],
  };
  const text = detail[topic]?.[index];
  return (
    <>
      {text && (
        <strong className="walk-example" dir="auto">
          {text}
        </strong>
      )}
      {topic === 'desk' && index === 1 && (
        <div className="walk-slots">
          {(en
            ? ['Maths', 'Dynamics', 'Materials', 'Biology']
            : ['الرياضيات', 'الديناميك', 'علم المواد', 'علم الخلية']
          ).map((s) => (
            <span key={s}>
              {s}
              <b>15 {t('د', 'min')}</b>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

// Examples use static data. Only the explicit exit button navigates to a real tab.
export function Training({
  lang,
  topic,
  initial = 'read',
  children,
  openTab,
  mayEdit,
}: {
  openTab?: (tab: 'day' | 'review' | 'tools' | 'library') => void;
  mayEdit?: boolean;
  lang: Lang;
  topic: Topic;
  initial?: Mode;
  children: React.ReactNode;
}) {
  const en = lang === 'en',
    l = en ? 1 : 0;
  const t = (a: string, b: string) => (en ? b : a);
  const [lesson, select] = useState(topic);
  const [mode, setMode] = useState<Mode>(initial);
  const [i, setIndex] = useState(0);
  const [replay, repeat] = useState(0);
  const [paused, pause] = useState(false);
  const muted = !useAppSound();
  const [manualRate, speed] = useState(0);
  const [queued,setQueued]=useState<boolean|null>(null);
  const [failed, fail] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'retry' | 'cheer'; id: number } | null>(null);
  const [pointing, point] = useState(false);
  const [ended, end] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const [misses, setMisses] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [brief, setBrief] = useState(false);
  const [note, setNote] = useState<{ resume: boolean; clip: string; line: string; title: string } | null>(
    null,
  );
  const [showing, setShowing] = useState(false);
  const [, refresh] = useState(0);
  const streak = useRef(0);
  const answered = useRef(new Set<number>());
  const cheers = useRef(0);
  const tour = tours[lesson];
  const step = tour.steps[i];
  const done = i === tour.steps.length;
  const active = mode !== 'read';
  const recorded =
    !en && !feedback && Object.hasOwn(narration, lesson)
      ? narration[lesson as keyof typeof narration][i]
      : undefined;
  const message = feedback
    ? (tours[feedback.kind].steps[feedback.id]?.line ?? tours[feedback.kind].finish)
    : done
      ? tour.finish
      : step.line;
  const spokenLine = recorded?.line ?? message[l];
  const samir = voices[lesson] === 'samir';
  const rate =
    manualRate || (en ? 1 : spokenLine.length > 55 || recorded?.id === 'periods-0' ? 0.94 : samir ? 0.96 : 1);
  const path =
    !en && feedback
      ? replyPath(lesson, feedback.kind, feedback.id)
      : recorded
        ? '/guide-iq/' +
          recorded.id +
          '.mp3' +
          (['bioTalk-5','bioTalk-1','weekly-0','dailyAudit-2','catch-2','joinTalk-3','sounds-0','sounds-1'].includes(recorded.id)?'?v=sanad-3':['devices-3', 'weekly-1'].includes(recorded.id) ? '?v=2' : '')
        : '/guide-v1/' +
          lang +
          '-' +
          (feedback ? feedback.kind : lesson) +
          '-' +
          (feedback?.id ?? i) +
          '.mp3' +
          (lang === 'ar' ? (lesson==='courses'&&i===2?'?v=sanad-3':'?v=iraq-2') : '');
  const move = (index: number) => {
    setWaiting(false);
    setMisses(0);
    setShowing(false);
    setQueued(null);
    setBrief(false);
    setNote(null);
    if (index === 0) {
      answered.current.clear();
      streak.current = 0;
    }
    setIndex(index);
    pause(false);
    setFeedback(null);
    point(false);
    end(false);
    repeat((n) => n + 1);
  };
  function change(next: Mode) {
    setMode(next);
    move(0);
  }
  function choose(correct: boolean) {
    if (paused || showing || feedback?.kind === 'cheer' || mode !== 'practice') return;
    setWaiting(false);
    if (!muted) tone(correct ? 'finish' : 'alert');
    if (correct) {
      answered.current.add(i);
      streak.current++;
      if (privateTopics.includes(lesson)) {
        move(i + 1);
        return;
      }
      setBrief(muted && streak.current >= 2);
    } else {
      streak.current = 0;
      setMisses((n) => n + 1);
      if (misses >= 1) setShowing(true);
    }
    const id = correct
      ? cheers.current++ % 5
      : privateTopics.includes(lesson)
        ? 4
        : misses >= 1
          ? 0
          : lesson === 'desk' && i === 0
            ? 2
            : [0, 1, 3][i % 3];
    setFeedback({ kind: correct ? 'cheer' : 'retry', id });
    point(correct);
    end(false);
    repeat((n) => n + 1);
  }
  useEffect(()=>{
    if(queued===null||paused||(!muted&&!failed&&!ended))return
    const timer=setTimeout(()=>{setQueued(null);choose(queued)},180)
    return ()=>clearTimeout(timer)
  },[queued,paused,ended,muted,failed])
  const local = en && lesson in actions;
  const speaking = useRef<SpeechSynthesisUtterance | null>(null);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  useEffect(() => {
    const a = audio.current;
    if (!active || !a || muted || brief) return;
    end(false);
    if (local) {
      const synth = window.speechSynthesis;
      const voice = synth?.getVoices().find((v) => v.localService && v.lang.startsWith(lang));
      if (!voice) {
        fail(true);
        return;
      }
      const u = new SpeechSynthesisUtterance(spokenLine);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = rateRef.current;
      fail(false);
      speaking.current = u;
      u.onend = () => {
        if (speaking.current === u) end(true);
      };
      u.onerror = () => {
        if (speaking.current === u) fail(true);
      };
      synth.speak(u);
      return () => {
        speaking.current = null;
        synth.cancel();
        synth.resume();
      };
    }
    let live = true;
    fail(false);
    const timeout = window.setTimeout(() => {
      if (live && a.readyState < 2) {
        a.pause();
        fail(true);
      }
    }, 12000);
    a.src = path;
    a.playbackRate = rateRef.current;
    a.onended = () => {
      if (live) end(true);
    };
    a.onerror = () => {
      if (live) fail(true);
    };
    void a.play().catch((error) => {
      if (live && error?.name !== 'AbortError') fail(true);
    });
    return () => {
      window.clearTimeout(timeout);
      live = false;
      a.onended = null;
      a.onerror = null;
      a.pause();
      a.removeAttribute('src');
      a.load();
    };
  }, [path, replay, active, muted, brief]);
  useEffect(() => {
    if (audio.current) audio.current.playbackRate = rate;
  }, [rate]);
  useEffect(() => {
    if (!active || paused || done) return;
    if (showing) {
      const timer = window.setTimeout(
        () => {
          if (!pointing) point(true);
          else if (ended || muted || failed) {
            setShowing(false);
            point(false);
            setWaiting(true);
            setMisses(0);
          }
        },
        pointing ? 1100 : 550,
      );
      return () => clearTimeout(timer);
    }
    if (mode === 'practice' && !feedback && !waiting) {
      const timer = window.setTimeout(() => setWaiting(true), 9000);
      return () => clearTimeout(timer);
    }
    if (brief) {
      const timer = window.setTimeout(() => move(i + 1), 520);
      return () => clearTimeout(timer);
    }
    const automatic = mode === 'listen' || feedback?.kind === 'cheer';
    if (!automatic) return;
    if (!ended && !failed && !muted) return;
    const delay =
      feedback && muted ? 480 : pointing ? 550 : ended ? 120 : Math.max(2600, spokenLine.length * 62) / rate;
    const timer = window.setTimeout(() => {
      if (pointing) move(i + 1);
      else point(true);
    }, delay);
    return () => clearTimeout(timer);
  }, [
    showing,
    waiting,
    brief,
    active,
    paused,
    done,
    mode,
    feedback,
    ended,
    failed,
    muted,
    pointing,
    i,
    rate,
    message,
    l,
    replay,
  ]);
  const togglePause = () => {
    const a = audio.current;
    if (speaking.current) {
      if (paused) window.speechSynthesis.resume();
      else window.speechSynthesis.pause();
    } else if (!paused) a?.pause();
    else if (!muted && a && !a.ended && !failed) void a.play().catch(() => fail(true));
    pause(!paused);
  };
  const options = names(topic);
  if (mayEdit && topic === 'study') options.push('edit');
  const destination = ['desk', 'agenda', 'sanad', 'catchup', 'weekly', 'sounds'].includes(lesson)
    ? ('day' as const)
    : ['review', 'map', 'catch', 'ride', 'prepare', 'storage'].includes(lesson)
      ? ('review' as const)
      : ['library', 'before', 'progress', 'exportNotes'].includes(lesson)
        ? ('library' as const)
        : [
              'tools',
              'report',
              'grades',
              'timer',
              'signals',
              'backup',
              'restore',
              'units',
              'glossary',
              'backlog',
            ].includes(lesson)
          ? ('tools' as const)
          : null;
  const nextLesson = options[options.indexOf(lesson) + 1];
  const times = lesson === 'desk' && i === 0;
  const choices = times
    ? [15, 30, 60, 90, 120].map((n) => ({ label: n + t(' د', ' min'), correct: n === 60 }))
    : !step
      ? []
      : (i % 2 ? [false, true] : [true, false]).map((correct) => ({
          correct,
          label: (correct ? step.target : step.other)[l],
        }));

  const showHelp = mode === 'practice' && !done && (showing || waiting);
  const encouragement = showing
    ? t('تعال نسويها سوا، شوف وين أضغط.', 'Watch the highlighted choice, then try it yourself.')
    : t('جرّب تضغط على', 'Try selecting');
  const completed = answered.current.size === tour.steps.length;
  const hint = t('سَنَد · تدريب بلا درجات', 'Sanad · practice only');
  const action = t('جرّب وياي', 'Try with me');
  return (
    <>
      <div className="walk-controls">
        <div className="walk-modes">
          {(
            [
              ['read', BookOpen, t('أقرا', 'Read')],
              ['listen', Headphones, t('اسمع وشوف', 'Watch & listen')],
              ['practice', Hand, action],
            ] as const
          ).map(([key, Icon, name]) => (
            <button
              type="button"
              key={key}
              aria-pressed={mode === key}
              onClick={() => {
                if (mode !== key) change(key);
              }}
            >
              <Icon size={17} />
              {name}
            </button>
          ))}
        </div>
        {options.length > 1 && (
          <select
            className="select"
            aria-label={t('اختار الشرح', 'Choose a lesson')}
            value={lesson}
            onChange={(e) => {
              select(e.target.value as Topic);
              if (!active) setMode('practice');
              move(0);
            }}
          >
            {options.map((k) => (
              <option key={k} value={k}>
                {remembered(k) ? '✓ ' : ''}
                {tours[k].name[l]}
              </option>
            ))}
          </select>
        )}
      </div>
      {active && openTab && destination && (
        <button type="button" className="btn" onClick={() => openTab(destination)}>
          {t('أنهِ المثال وافتح', 'Exit example and open')} ·{' '}
          {
            {
              day: t('يومي', 'My day'),
              review: t('حقيبة الامتحان', 'Exam pack'),
              library: t('البحث والمفضلة', 'Search & favorites'),
              tools: t('أدوات الطالب', 'Student tools'),
            }[destination]
          }
        </button>
      )}
      {!active ? (
        <div className="app-guide-content">{children}</div>
      ) : (
        <div className="walk-player" data-paused={paused}>
          <audio ref={audio} muted={muted} preload="none" />
          <div className="walk-top">
            <span>
              <ShieldCheck size={16} />
              {hint}
            </span>
            <b dir="ltr">
              {Math.min(i + 1, tour.steps.length)} / {tour.steps.length}
            </b>
          </div>
          <div className="walk-progress">
            {tour.steps.map((_, j) => (
              <span key={j} data-state={j < i ? 'past' : j === i ? 'now' : ''} />
            ))}
          </div>
          {options.length === 1 && <strong>{tour.name[l]}</strong>}
          <div className="walk-caption" role="status" aria-live="polite" aria-atomic="true">
            {feedback && <small>{step.line[l]}</small>}
            {spokenLine}
          </div>
          {done ? (
            <div className="walk-finish">
              {completed && mode === 'practice' && (
                <Completion topic={lesson} lang={lang} onChange={() => refresh((x) => x + 1)} />
              )}
              <CheckCircle2 size={36} />
              {nextLesson && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    select(nextLesson);
                    move(0);
                  }}
                >
                  {t('الدرس التالي', 'Next lesson')} · {tours[nextLesson].name[l]}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => change(mode === 'listen' ? 'practice' : 'listen')}
              >
                {mode === 'listen' ? action : t('شوف المثال', 'Watch example')}
              </button>
              <button type="button" className="btn" onClick={() => move(0)}>
                {t('من البداية', 'Restart')}
              </button>
            </div>
          ) : (
            <div className="walk-scene" key={lesson + i} data-demo={showing}>
              {showHelp && (
                <div role="status" className="walk-assist">
                  {encouragement} «{step.target[l]}»
                </div>
              )}
              <Snapshot topic={lesson} index={i} en={en} />
              <div className="walk-choices" data-times={times}>
                {choices.map(({ label, correct }) => (
                  <button
                    type="button"
                    key={label}
                    className={correct ? 'walk-target' : ''}
                    disabled={queued!==null || paused || showing || mode === 'listen' || feedback?.kind === 'cheer'}
                    data-hit={correct && pointing}
                    onClick={() => muted||ended||failed ? choose(correct) : setQueued(correct)}
                  >
                    {label}
                    {correct && <MousePointer2 className="walk-cursor" size={23} aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <small>
                {queued!==null&&!paused?t('وصل اختيارك، خلّ نكمّل الجملة…','Choice saved. Finishing the sentence…'):showing && !paused
                  ? t('هسّه دور سَنَد', 'Sanad is demonstrating')
                  : paused
                    ? t('موقوف مؤقتاً', 'Paused')
                    : mode === 'listen'
                      ? t('تابع المؤشّر، المثال يمشي وحده', 'Watch the pointer · plays automatically')
                      : t('دورك! اضغط الزر المضيء', 'Your turn · press the highlighted button')}
              </small>
            </div>
          )}
          {failed && !muted && (
            <small role="alert">
              {t(
                'الصوت ما اشتغل. تابع بالنص أو اضغط إعادة.',
                'Audio unavailable. Follow the text or replay.',
              )}
            </small>
          )}
          {note ? (
            <PronunciationNote
              lang={lang}
              {...note}
              close={() => {
                setNote(null);
                if (note.resume && paused) togglePause();
              }}
            />
          ) : (
            <>
              <div className="walk-actions">
                <button type="button" className="btn" disabled={!i} onClick={() => move(i - 1)}>
                  {t('السابق', 'Back')}
                </button>
                <button
                  type="button"
                  className="btn"
                  aria-label={paused ? t('كمّل', 'Resume') : t('إيقاف مؤقت', 'Pause')}
                  disabled={done && ended}
                  onClick={togglePause}
                >
                  {paused ? <Play size={17} /> : <Pause size={17} />}
                </button>
                <button
                  type="button"
                  className="btn"
                  aria-label={t('إعادة الخطوة', 'Replay step')}
                  onClick={() => move(i)}
                >
                  <RotateCcw size={17} />
                </button>
                <select
                  className="select"
                  aria-label={t('سرعة الشرح', 'Narration speed')}
                  value={manualRate}
                  onChange={(e) => speed(+e.target.value)}
                >
                  <option value={0}>{t('تلقائي', 'Auto')}</option>
                  {[0.75, 1, 1.25, 1.5].map((n) => (
                    <option value={n} key={n}>
                      {n}×
                    </option>
                  ))}
                </select>
                <button type="button" className="btn" onClick={() => (done ? change('read') : move(i + 1))}>
                  {done ? t('الدليل', 'Guide') : t('التالي', 'Next')}
                </button>
              </div>
              <button
                type="button"
                className="walk-report"
                onClick={() => {
                  if (!paused) togglePause();
                  setNote({
                    resume: !paused,
                    clip: local
                      ? 'local-' + (feedback?.kind ?? lesson) + '-' + (feedback?.id ?? i)
                      : path.split('/').pop()!.split('?')[0],
                    line: spokenLine,
                    title: tour.name[l],
                  });
                }}
              >
                {t('اللفظ مو صحيح؟', 'Report pronunciation')}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
