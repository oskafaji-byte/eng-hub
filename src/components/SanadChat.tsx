import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, Power, ChevronUp } from 'lucide-react';
import {
  sanadBanter,
  clean,
  findCourses,
  lectureNumber,
  matchingLectures,
  minutes,
} from '../lib/sanadCommands';
import { supabase } from '../lib/supabase';
import { scopeName } from '../lib/period';
import type { Subject, Material, Lang } from '../types';

export type Destination =
  | 'courses'
  | 'announcements'
  | 'planning'
  | 'chat'
  | 'offline'
  | 'study'
  | 'topics'
  | 'tools'
  | 'day'
  | 'review'
  | 'library'
  | 'resume';
type Props = {
  user: string;
  lang: Lang;
  subjects: Subject[];
  items: Material[];
  stage: number;
  close: () => void;
  disable: () => void;
  go: (target: Destination, n?: number) => boolean;
  course: (s: Subject) => void;
  lecture: (m: Material) => void;
};
export function SanadChat({
  user,
  lang,
  subjects,
  items,
  stage,
  close,
  disable,
  go,
  course,
  lecture,
}: Props) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);

  const [text, set] = useState('');
  const [reply, say] = useState(
    t('هلا! اكتبلي «وديني للرياضيات» أو اسألني شلونك.', 'Hi! Ask me to open a course, or say hello.'),
  );
  const [options, list] = useState<{ label: string; run: () => void }[]>([]);
  const [busy, wait] = useState(false);
  const count = useRef(0);
  const banterIndex = useRef(new Map<string, number>());
  const [expanded, expand] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const updateGaze=useRef<()=>void>(()=>{});
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const box = panel.current!;
    const field = input.current!;
    const anchor = document.querySelector('.sanadBuddy')?.getBoundingClientRect();
    const viewport = window.visualViewport;
    const body = document.body;
    const rtl = lang === 'ar';
    const measure = document.createElement('canvas').getContext('2d');
    function look() {
      const style = getComputedStyle(field);
      if (measure) measure.font = style.font;
      const prefix = field.value.slice(0, field.selectionStart ?? field.value.length);
      const width = field.clientWidth - 16;
      const caret = Math.min(
        width,
        Math.max(0, (measure?.measureText(prefix).width ?? prefix.length * 8) - Math.abs(field.scrollLeft)),
      );
      const progress = caret / Math.max(width, 1);
      body.style.setProperty('--sanad-look', String((rtl ? -1 : 1) * (0.16 + 0.32 * progress)));
      body.style.setProperty('--sanad-eyes', (rtl ? -1 : 1) * (3 + 4 * progress) + 'px');
    }
    function align() {
      const w = viewport?.width ?? innerWidth,
        h = viewport?.height ?? innerHeight;
      const ox = viewport?.offsetLeft ?? 0,
        oy = viewport?.offsetTop ?? 0;
      const width = Math.min(373, w - 18);
      const x =
        ox +
        Math.max(
          9,
          Math.min(
            w - width - 9,
            anchor?.width ? anchor.left - ox - (rtl ? width - 72 : 0) : (w - width) / 2,
          ),
        );
      const y = oy + Math.max(5, Math.min(h - 154, Math.max(200,anchor?.height ? anchor.top - oy : h - 174)));
      box.style.width = width + 'px';
      box.style.left = x + 'px';
      box.style.top = y + 'px';
      box.style.setProperty('--available', Math.max(66, y - oy + 74) + 'px');
      body.style.setProperty('--sanad-x', (rtl ? x + width - 72 : x) + 'px');
      body.style.setProperty('--sanad-y', y + 'px');
      look();
    }
    body.classList.add('sanadTalking');
    align();
    updateGaze.current=look;
    field.focus({ preventScroll: true });
    window.addEventListener('resize', align);
    viewport?.addEventListener('resize', align);
    viewport?.addEventListener('scroll', align);
    document.addEventListener('selectionchange', look);
    field.addEventListener('input', look);
    field.addEventListener('scroll', look);
    return () => {
      body.classList.remove('sanadTalking');
      for (const k of ['x', 'y', 'look', 'eyes']) body.style.removeProperty('--sanad-' + k);
      window.removeEventListener('resize', align);
      viewport?.removeEventListener('resize', align);
      viewport?.removeEventListener('scroll', align);
      document.removeEventListener('selectionchange', look);
      field.removeEventListener('input', look);
      field.removeEventListener('scroll', look);
    };
  }, [lang]);
  useLayoutEffect(() => {
    updateGaze.current();
    const el = panel.current?.querySelector('.sanadCloud');
    if (el) el.scrollTop = 0;
  }, [reply]);
  function run(target: Destination, n?: number) {
    if (go(target, n)) close();
    else say(t('هالخيار مو متاح هسّه. جرّب خيار ثاني.', 'Unavailable right now. Try another command.'));
  }
  function choose(s: Subject, n: number) {
    if (!n) {
      course(s);
      close();
      return;
    }
    const files = matchingLectures(
      n,
      items.filter((m) => m.subjectId === s.id),
    );
    const open = (m: Material) => {
      lecture(m);
      close();
    };
    if (files.length === 1) return open(files[0]);
    say(
      files.length
        ? t('أي ملف تقصد؟', 'Which file?')
        : t(
            'ما لگيت هالرقم بعنوان المحاضرات. أفتحلك المادة؟',
            'No matching lecture number. Open the course?',
          ),
    );
    list(
      files.length
        ? files.map((m) => ({ label: m.title, run: () => open(m) }))
        : [{ label: lang === 'ar' ? s.nameAr : s.nameEn, run: () => choose(s, 0) }],
    );
  }
  async function ask(raw: string) {
    if (busy) return;
    const q = clean(raw);
    if (!q) return;
    expand(false);
    list([]);
    set('');
    if (/احذف|امسح|انشر|ارسل|كلمه مرور|delete|publish/.test(q))
      return say(
        t('أگدر أفتحلك الصفحات، بس ما أغيّر بياناتك.', 'I can navigate, but cannot change your data.'),
      );
    const turn = banterIndex.current.get(q) || 0;
    const fun = sanadBanter(q, turn);
    if (fun && lang === 'ar') {
      banterIndex.current.set(q, turn + 1);
      return say(fun);
    }
    if (/^(شكو ماكو( يمعود)?|مشتاقين|يمعود)$/.test(q))
      return say(t('شكو ماكو يمعود؟ مشتاقين!', 'Welcome back!'));
    if (/شلونك|شخبارك|كيف حالك|شلون الصحه|how are you/.test(q))
      return say(t('تمام، بطاريتي فل! إنت شلونك؟', 'Fully charged! How are you?'));
    if (/نكت|ضحكني|مزح|joke/.test(q))
      return say(
        t(
          [
            'المقاومة گالت للتيار «مو كلشي يمشي على كيفك!»',
            'ليش الكتاب بردان؟ لأن كل صفحاته مفتوحة!',
            'ليش المهندس يحب الشاي؟ لأن يعدّل المزاج بلا معادلات!',
            'الكتاب گال للدفتر، شبيك؟ گال له عندي هواية خطوط حمر!',
            'خطّي خرابيش بزون، زين أكتب بالكيبورد!',
          ][count.current++ % 5],
          'Why did the circuit take a break? Too much resistance!',
        ),
      );
    if (/تعبان|نعسان|مليت|tired/.test(q))
      return say(
        t(
          'نرتاح خمس دقايق؟ بس لا نخليها خمس ساعات!',
          'Five minute break? Just don’t turn it into five hours!',
        ),
      );
    if (/^(هلا|مرحبا|السلام عليكم|hi|hello)|شنو اسمك|منو انت/.test(q))
      return say(t('هلا بيك، آني سَنَد. وين نروح؟', 'Hello, I’m Sanad. Where to?'));
    if (/شكرا|عاشت ايدك|thanks/.test(q)) return say(t('تدلّل، آني بالخدمة!', 'Any time!'));
    if (/كمل|اخر محاضره|وين وقفت|resume/.test(q)) return run('resume');
    if (/باچر|باجر|بكره|غدا|tomorrow|شكد باقي|اقرب امتحان|next exam/.test(q)) {
      wait(true);
      try {
        const exam = /شكد باقي|اقرب امتحان|next exam/.test(q);
        const today = new Date(Date.now() + 10800000).toISOString().slice(0, 10);
        const next = new Date(Date.parse(today) + 86400000);
        const day = next.toISOString().slice(0, 10);
        if (!supabase) throw Error();
        const req = supabase
          .from(scopeName('weekly_classes'))
          .select('subject,weekday,starts_at,room,exam_date')
          .eq('stage', stage);
        const { data, error } = await (exam
          ? req.gte('exam_date', today).order('exam_date').order('starts_at').limit(1)
          : req
              .or('exam_date.eq.' + day + ',and(exam_date.is.null,weekday.eq.' + next.getUTCDay() + ')')
              .order('starts_at'));
        if (error) throw error;
        const label = t('المرحلة ', 'Stage ') + stage + ' · ';
        say(
          label +
            (data?.length
              ? data
                  .map(
                    (x) =>
                      x.subject +
                      ' · ' +
                      (x.starts_at || '').slice(0, 5) +
                      ' ' +
                      (x.room || '') +
                      (exam
                        ? ' · ' +
                          x.exam_date +
                          ' (' +
                          Math.round((Date.parse(x.exam_date) - Date.parse(today)) / 86400000) +
                          t(' يوم)', ' days)')
                        : ''),
                  )
                  .join('\n')
              : t('ماكو موعد مسجّل.', 'No entry found.')),
        );
      } catch {
        say(t('ما گدرت أجيب الجدول هسّه.', 'Could not load timetable.'));
      } finally {
        wait(false);
      }
      return;
    }
    const duration = minutes(q);
    if (duration)
      return duration > 180
        ? say(t('اختار من دقيقة إلى ١٨٠ دقيقة.', 'Choose 1–180 minutes.'))
        : run('tools', duration);
    const nav: [RegExp, Destination][] = [
      [/مناقش|discussion/, 'topics'],
      [/دردش|chat/, 'chat'],
      [/تبليغ|اعلان|notice/, 'announcements'],
      [/جدول|قاعات|timetable/, 'planning'],
      [/اوفلاين|محفوظ|offline/, 'offline'],
      [/مسار الدراسه|study plan/, 'study'],
      [/حقيبه|exam pack/, 'review'],
      [/المفضله|بحث|favorites/, 'library'],
      [/ادوات الطالب|tools/, 'tools'],
      [/يومي|my day/, 'day'],
    ];
    const route = nav.find(([re]) => re.test(q));
    if (route) return run(route[1]);
    const n = lectureNumber(q);

    let matches = findCourses(q, subjects);
    if (n && !matches.length) {
      let last = '';
      try {
        last = localStorage.getItem('enghub-last-subject:' + user) || '';
      } catch {}
      if (/^(افتح |وديني )?(ال)?محاضره (رقم )?(\d+|ال\S+)$/.test(q))
        matches = subjects.filter((s) => s.id === last);
      if (!matches.length) matches = subjects;
    }
    if (/^(المواد|افتح المواد|محاضراتي|courses)$/.test(q)) return run('courses');
    if (matches.length === 1) return choose(matches[0], n);
    if (!matches.length && /المواد|محاضراتي|courses/.test(q)) return run('courses');
    say(
      matches.length
        ? t('أي مادة تقصد؟', 'Which subject?')
        : t(
            'بعدني أتعلّم! جرّب اسم مادة، «شنو عندي باچر؟» أو «مؤقت ربع ساعة».',
            'Try a subject, “tomorrow” or “timer 15”.',
          ),
    );
    list(
      matches.map((s) => ({
        label:
          (lang === 'ar' ? s.nameAr : s.nameEn) +
          ' · ' +
          t('مرحلة ', 'Stage ') +
          s.stage +
          ' · ' +
          t('فصل ', 'Term ') +
          s.semester,
        run: () => choose(s, n),
      })),
    );
  }
  return createPortal(
    <section
      ref={panel}
      className="sanadChat"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      aria-label={t('سَنَد الذكي', 'Sanad')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          if (expanded) expand(false);
          else close();
        }
      }}
    >
      <div className="sanadReply">
        {(expanded || options.length > 0) && (
          <div className="sanadChips" id="sanad-actions">
            {options.length
              ? options.map((o, i) => (
                  <button className="btn" key={i} onClick={o.run}>
                    {o.label}
                  </button>
                ))
              : [
                  t('باچر', 'Tomorrow'),
                  t('مناقشات', 'Discussions'),
                  t('حقيبة الامتحان', 'Exam pack'),
                  t('نكتة', 'Joke'),
                ].map((v) => (
                  <button key={v} className="btn" disabled={busy} onClick={() => ask(v)}>
                    {v}
                  </button>
                ))}
            {expanded && (
              <button className="btn" type="button" onClick={disable}>
                <Power size={14} />
                {t('إخفاء سَنَد', 'Hide Sanad')}
              </button>
            )}
          </div>
        )}
        <p className="sanadCloud" role="status">
          {busy ? '…' : reply}
        </p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <button
          type="button"
          aria-label={t('اختصارات سَنَد', 'Sanad shortcuts')}
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <ChevronUp size={19} />
        </button>
        <input
          ref={input}
          aria-label={t('اكتب طلبك', 'Ask Sanad')}
          autoComplete="off"
          maxLength={160}
          placeholder={t('اكتب طلبك هنا…', 'Ask here…')}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label={t('إرسال', 'Send')}>
          <Send size={18} />
        </button>
        <button type="button" aria-label={t('إغلاق', 'Close')} onClick={close}>
          <X size={17} />
        </button>
      </form>
    </section>,
    document.body,
  );
}
