import {hit as rateSanadResult} from '../lib/pulse'
import {understood} from '../lib/sanadIraqi'
import {sectionMatches,type Section,type Access} from '../lib/sanadSections';
import {personalHits,ranked,sources,type Hit} from '../lib/sanadSources';
import {lectureTerms,lectureRequest} from '../lib/sanadPassage';
import {searchSaved} from '../lib/sanadSaved';
import {localAnswer} from '../lib/sanadKnowledge';
import {SanadStyle} from './SanadStyle';
import {hasWordMemory,toggleWords} from '../lib/sanadWordMemory';
import { challenge, dailyProgress, countsFor, memoryKey, suggest } from '../lib/sanadExtras';
import { reactSanad } from './SanadCompanion';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, Power, ChevronUp } from 'lucide-react';
import {
  sanadBanter, nextLine,
  findCourses,
  lectureNumber,
  matchingLectures,
  minutes,
} from '../lib/sanadCommands';
import { supabase } from '../lib/supabase';
import { scopeName } from '../lib/period';
import type { Subject, Material, Lang } from '../types';

export type Destination = Exclude<Section,'challenge'>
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
  | 'catchup'
  | 'resume';
type Props = {
  access?:Access;
  user: string;
  lang: Lang;
  subjects: Subject[];
  items: Material[];
  stage: number;
  close: () => void;
  disable: () => void;
  go: (target: Destination, n?: number) => boolean;
  course: (s: Subject) => void;
  saved?: string[];
  lecture: (m: Material,page?:number) => void;
};
export function SanadChat({
  access={chat:false,filters:false,topics:false,desk:true,advanced:false,admin:false},
  saved=[],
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

  const assistantName = t('سَنَد الذكي', 'Smart Sanad');
  const version = '5.0';
  const [custom,customize]=useState(false);
  const [text, set] = useState('');
  const [reply, say] = useState(
    t('هلا! اكتبلي «وديني للرياضيات» أو اسألني شلونك.', 'Hi! Ask me to open a course, or say hello.'),
  );
  const [options, list] = useState<{ label: string; run: () => void }[]>([]);
  const [busy, wait] = useState(false);
  const opening = useRef(false);
  useLayoutEffect(()=>{
    if(lang==='ar' && !opening.current){
      opening.current=true;
      say(nextLine('chat-open',['هلا يمعود، اكتبلي «ودّيني للرياضيات».','هلا بيك! جرّب تسألني «شنو عندي باچر؟»','ها، شنو نفتح؟ اكتبلي اسم المادة.','تدلّل، تريد نكتة لو نبلّش دراسة؟','سمّعني، شتحتاج؟ جرّب «مؤقت ربع ساعة».']));
    }
  },[lang]);
  const iraqi=(group:string,phrases:string[])=>lang==='ar'?nextLine(group,phrases):'';
  const [expanded, expand] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const updateGaze = useRef<() => void>(() => {});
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
      const y =
        oy + Math.max(5, Math.min(h - 154, Math.max(200, anchor?.height ? anchor.top - oy : h - 174)));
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
    updateGaze.current = look;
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
  const [memory, recall] = useState(() => countsFor(user));
  const [quiz, setQuiz] = useState<ReturnType<typeof challenge> | null>(null);
  const sections=sectionMatches(text,access,true);
  function openSection(id:Section){
    set('');list([]);expand(false);setQuiz(null);
    if(id==='challenge')daily();
    else run(id);
  }
  const results = suggest(text, subjects, items, memory);
  const suggestions =
    lectureRequest(text)===undefined && !busy && !expanded && !quiz && !options.length && !!(sections.length || results.courses.length || results.files.length);
  function changeMemory(on: boolean) {
    try {
      if (on) localStorage.setItem(memoryKey(user), '{}');
      else localStorage.removeItem(memoryKey(user));
      recall(on ? {} : null);
      say(
        on
          ? t('تم التفعيل. تتذكر المواد الأكثر فتحاً هنا فقط.', 'Enabled on this device.')
          : t('مسحت سجل المواد وأوقفت الذاكرة.', 'Subject history cleared.'),
      );
    } catch {
      say(t('التخزين مو متاح على جهازك.', 'Storage unavailable.'));
    }
    list([]);
    expand(false);
  }
  const [learning,enableLearning]=useState(()=>hasWordMemory(user));
  function wordsPrompt(){
    expand(false);
    setQuiz(null);
    say(learning ? t('أمسح عدّادات الكلمات وأوقف التعلّم؟','Clear word counts and stop learning?') :
      t('تسمح أعدّ تكرار كلمات المواد والمحاضرات ببحثك ورسائلك المرسلة على هالجهاز؟ ما أحفظ الجمل.','Count course words in searches and sent messages on this device? No sentences saved.'));
    list([{label:learning?t('إيقاف ومسح','Disable & clear'):t('أوافق','Allow'),run:()=>{
      try{
        toggleWords(user,!learning);
        enableLearning(!learning);
        say(learning?t('مسحت الكلمات ووقفت التعلّم.','Word counts cleared.'):t('تم، أقدّم الكلمات اللي تكرّرها.','Repeated words will come first.'));
      }catch{say(t('التخزين مو متاح.','Storage unavailable.'))}
      list([]);
    }},{label:t('إلغاء','Cancel'),run:()=>{list([]);say(t('ما غيّرنا شي.','Unchanged.'))}}]);
  }
  function memoryPrompt() {
    expand(false);
    setQuiz(null);
    set('');
    say(
      memory
        ? t('إيقاف الذاكرة يمسح عدادات فتح المواد من هالجهاز.', 'Turning off clears subject counts here.')
        : t(
            'تسمح أحفظ عدد مرات فتح كل مادة بهالجهاز حتى أقترحها عليك؟ ما أخزّن كلامك.',
            'Save local subject open counts for suggestions? No chat is saved.',
          ),
    );
    list([
      {
        label: memory ? t('إيقاف ومسح', 'Disable & clear') : t('أوافق', 'Allow'),
        run: () => changeMemory(!memory),
      },
      {
        label: t('إلغاء', 'Cancel'),
        run: () => {
          list([]);
          say(t('ما غيّرنا شي.', 'Unchanged.'));
        },
      },
    ]);
  }
  function awards() {
    const p = dailyProgress(user);
    if (!p) {
      say(t('الحفظ المحلي غير متاح.', 'Storage unavailable.'));
      return;
    }
    const badges = [
      p.total >= 1 ? t('⭐ أول حل', '⭐ First solve') : '',
      p.best >= 3 ? t('🔥 ٣ أيام متتالية', '🔥 3-day streak') : '',
      p.total >= 7 ? t('🏅 ٧ تحديات', '🏅 7 challenges') : '',
    ].filter(Boolean);
    say(
      [
        t('تحديات محلولة ', 'Solved ') + p.total,
        t('أفضل سلسلة أيام ', 'Best streak ') + p.best,
        ...badges,
        p.total < 1 ? t('حلّ تحدّي اليوم لأول وسام.', 'Solve today’s challenge for a badge.') : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );
  }
  function daily() {
    const next = challenge();
    if (dailyProgress(user)?.last === next.date) {
      awards();
      return;
    }
    setQuiz(next);
    say(t(next.ar, next.en));
  }
  function answer(n: number) {
    if (!quiz) return;
    if (quiz.date !== challenge().date) {
      daily();
      return;
    }
    if (n !== quiz.answer) {
      reactSanad('retry');
      say(t(iraqi('talk5',["خل نفكّها حبة حبة","نجرّبها مرّة لخ؟","خل نباوع عالتلميح سوه","على مهلك، جرّب هالطريقة"]), 'One step at a time') + ' · ' + quiz.hint + '\n' + t(quiz.ar, quiz.en));
      return;
    }
    const p = dailyProgress(user, quiz.date);
    setQuiz(null);
    reactSanad('win');
    say(
      t(iraqi('talk6',["عاشت إيدك!","إي عيني، مضبوط!","خوش جواب، كفو!","يا سلام عليك!","هاي هيّ، جبتها!"]), 'Well done!') +
        ' ' +
        n +
        ' ✓ · ' +
        quiz.hint +
        '\n' +
        (p ? t('أيام متتالية ', 'Day streak ') + p.streak : t('الحفظ غير متاح', 'Storage unavailable')),
    );
    list([
      {
        label: t('أوسمتي', 'Badges'),
        run: () => {
          list([]);
          awards();
        },
      },
    ]);
  }
  function point(q: string) {
    const entry = (
      [
        [/صوت|نوت|sound/, 'sound'],
        [/مناقش|discussion/, 'topics'],
        [/دردش|chat/, 'chat'],
        [/جدول|timetable/, 'planning'],
        [/تبليغ|notice/, 'announcements'],
        [/محاضر|المواد|course/, 'courses'],
        [/حقيبه|exam pack/, 'review'],
        [/ادوات|tools/, 'tools'],
        [/يومي|my day/, 'day'],
        [/بحث|مفضله|library/, 'library'],
      ] as const
    ).find(([pattern]) => pattern.test(q));
    if (!entry) return false;
    const target = Array.from(document.querySelectorAll<HTMLElement>('[data-sanad="' + entry[1] + '"]')).find(
      (el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width &&
          r.height &&
          r.left >= 0 &&
          r.right <= innerWidth + 1 &&
          r.top >= 0 &&
          r.bottom <= innerHeight
        );
      },
    );
    if (!target) {
      const to = entry[1] === 'topics' ? 'chat' : 'courses';
      say(t('الزر مو ظاهر هنا.', 'That button is not visible here.'));
      list([
        {
          label: to === 'chat' ? t('افتح الدردشة', 'Open chat') : t('افتح المواد', 'Open courses'),
          run: () => run(to),
        },
      ]);
      return true;
    }
    close();
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    target.classList.add('sanadHighlight');
    const hand = document.createElement('span');
    hand.className = 'sanadHandPointer';
    hand.textContent = '👆';
    hand.setAttribute('aria-hidden', 'true');
    document.body.append(hand);
    function place() {
      if (!target?.isConnected) {
        clear();
        return;
      }
      const r = target.getBoundingClientRect();
      hand.style.left = Math.max(0, Math.min(innerWidth - 38, r.left + r.width / 2 - 19)) + 'px';
      hand.style.top = (r.bottom + 44 > innerHeight ? r.top - 42 : r.bottom + 1) + 'px';
      hand.textContent = r.bottom + 44 > innerHeight ? '👇' : '👆';
    }
    function clear() {
      target?.classList.remove('sanadHighlight');
      hand.remove();
      document.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    }
    place();
    document.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    setTimeout(clear, 4200);
    return true;
  }
  const scan=useRef<AbortController|null>(null);
  const [scanning,showScan]=useState(false);
  useLayoutEffect(()=>()=>scan.current?.abort(),[]);
  async function consult(question:string){
    const terms=lectureTerms(question);
    if(!terms.length){
      say(t('اكتب الموضوع بعد «بمحاضراتي» مثل بمحاضراتي قانون أوم','Type a topic after “In my lectures”, e.g. In my lectures Ohm'));
      set(t('بمحاضراتي ','In my lectures '));
      input.current?.focus();
      return;
    }
    const files=items.filter(m=>saved.includes(m.id)&&m.fileType==='pdf'&&subjects.some(s=>s.id===m.subjectId));
    const control=new AbortController();
    scan.current=control;
    wait(true);showScan(true);
    say(t('أفحص المحاضرات المحفوظة…','Checking saved lectures…'));
    try{
      const pool=await personalHits(user,items,subjects,terms,control.signal);
      let blank=0,skipped=0;
      if(files.length&&!control.signal.aborted){
        try{
          const result=await searchSaved(files,terms,control.signal,title=>say(t('أبحث في ','Searching ')+title));
          blank=result.blank;skipped=result.skipped;
          pool.push(...result.hits.map((h):Hit=>({...h,kind:'pdf'})));
        }catch{skipped=files.length}
      }
      const hits=ranked(pool);
      if(control.signal.aborted)return;
      const note=(blank?' · '+t('صفحات بلا نص قابل للبحث ','Pages without searchable text ')+blank:'')+
        (skipped?' · '+t('ملفات تعذّر فحصها ','Files skipped ')+skipped:'');
      const rated = new Set<number>()
      function show(i:number){
        const h=hits[i];
        const origin=sources[h.kind][lang==='ar'?0:1];
        const page=h.page?t(' · صفحة ',' · Page ')+h.page:'';
        say((h.related?t('نتيجة قريبة · ','Related result · '):'')+origin+' · '+h.file.title+page+' — «'+h.quote+'»'+note);
        function rateResult(useful:boolean){
          if(rated.has(i))return
          rated.add(i)
          rateSanadResult(useful?'up_sanad':'down_sanad')
          if(!useful && i+1<hits.length)show(i+1)
          else show(i)
        }
        list([{label:h.page?t('افتح الصفحة','Open page')+' '+h.page:t('افتح المحاضرة','Open lecture'),run:()=>{
          const source=items.find(m=>m.id===h.file.id&&m.fileUrl===h.file.fileUrl);
          if(source){lecture(source,h.page);close()}
        }},...(hits.length>1?[{label:t('التالي','Next')+' '+(i+1)+'/'+hits.length,run:()=>show((i+1)%hits.length)}]:[]),
          ...rated.has(i)?[]:[
            {label:t('فادتني','Helpful'),run:()=>rateResult(true)},
            {label:t('مو قصدي','Not what I meant'),run:()=>rateResult(false)}
          ]]);
      }
      if(hits.length)show(0);
      else {
        const coverage=files.length
         ?t('ملفات PDF المفحوصة ','PDFs checked ')+(files.length-skipped)+'/'+files.length
         :t('ماكو PDF محفوظ. بحثت بالعناوين والمصادر المحلية المتاحة.','No saved PDFs. Checked titles and available local sources.');
        say(t('ما لگيت تطابق. ','No match. ')+coverage+note);
        list([...(terms.length>1?terms.slice(0,3).map(label=>({label,run:()=>void consult(label)})):[]),
          ...(access.desk?[{label:t('البحث والمفضلة','Search & favorites'),run:()=>run('library')}]:[]),
          ...(access.topics?[{label:t('اسأل بالمناقشات','Ask in discussions'),run:()=>run('topics')}]:[])])
      }
    }catch{
      if(!control.signal.aborted)say(t('تعذّر البحث بالمصادر المحفوظة.','Saved source search unavailable.'));
    }finally{
      if(scan.current===control){scan.current=null;wait(false);showScan(false)}
    }
  }
  async function ask(raw: string) {
    if (busy || scan.current) return;
    const q = understood(raw);
    if (!q) return;
    expand(false);
    list([]);
    set('');
    setQuiz(null);
    const choices=sectionMatches(q,access);
    if(choices.length){
      const courses=findCourses(q,subjects);
      if(choices.length===1&&!courses.length)return openSection(choices[0].id);
      say(/اسئله|اساله|سوال|questions?/.test(q)?t('أي أسئلة تقصد؟','Which questions do you mean?'):t('أي واحد تقصد؟','Which one do you mean?'));
      list([...choices.map(x=>({label:t(x.ar,x.en),run:()=>openSection(x.id)})),
        ...courses.map(s=>({label:t('مادة · '+s.nameAr,'Subject · '+s.nameEn),run:()=>choose(s,0)}))]);
      return;
    }
    const request=lectureRequest(q);
    if(request!==undefined)return consult(request);
    if (/اوتو[ا]? العلم|معني اسم المنصه|معني اسم البرنامج|ليش هالاسم|ootul ilm|platform name/.test(q))
      return say(t('«أُوتُوا الْعِلْمَ» يعني اللي منحهم الله العلم. الاسم من سورة المجادلة، الآية ١١. اضغط اسم المنصة حتى تقراها كاملة.','Ootul Ilm means “those given knowledge”. Tap the platform name to read Al-Mujadilah 58:11.'));
    if (/^(شنو فاتني|فاتني|what did i miss)$/.test(q))return run('catchup');
    if (/^(دربني|رتب يومي|مدربي|coach)$/.test(q))return run('day');
    if (/^(ليله الامتحان|exam night)$/.test(q))return run('review');
    if (/تحدي اليوم|daily challenge/.test(q)) return daily();
    if (/اوسمتي|انجازاتي|badges/.test(q)) return awards();
    const info=localAnswer(raw,lang);
    if(info){
      say(info.text);
      const target=info.target;
      const actions=target?[{label:t('افتح القسم','Open section'),run:()=>run(target)}]:
        (info.choices??[]).map(label=>({label,run:()=>void ask(label)}));
      if(lectureTerms(raw).length)actions.unshift({label:t('ابحث بمحاضراتي','Search my lectures'),run:()=>void ask(t('بمحاضراتي ','In my lectures ')+raw)});
      list(actions);
      return;
    }
    if (/^(وين|دلني|دليني|where)/.test(q) && point(q)) return;
    if (/احذف|امسح|انشر|ارسل|كلمه مرور|delete|publish/.test(q))
      return say(
        t('أگدر أفتحلك الصفحات، بس ما أغيّر بياناتك.', 'I can navigate, but cannot change your data.'),
      );
    const fun=lang==='ar'?sanadBanter(q):undefined;
    if(fun) return say(fun);
    if (/^(شكو ماكو( يمعود)?|شكوماكو|مشتاقين|يمعود|شمسوي|شنو اخبارك)$/.test(q))
      return say(t(iraqi('talk0',["شكو ماكو يمعود؟ مشتاقين!","ها يمعود، شكو عندك من أخبار؟","مشتاقين أكثر! وين هالغيبة؟","ماكو غير الخير، إنت شلونك؟","هلا باللي جان بالبال!","ها حبيبي، شنو علومك؟"]), 'Welcome back!'));
    if (/شلونك|شلونج|شونك|اشلونك|شخبارك|كيف حالك|شلون الصحه|how are you/.test(q))
      return say(t(iraqi('talk1',["تمام، بطاريتي فل! إنت شلونك؟","آني زين دامك زين، شخبارك إنت؟","الحمد لله، بعدني أقاوم النعاس ههههه.","بخير وعافية، إنت شمسوّي؟","هسّه من شفتك صرت أحسن!","مثل اللوز، بس ناقصني استكان چاي."]), 'Fully charged! How are you?'));
    if (/نكت|ضحكني|مزح|ونسني|سولفلي|joke/.test(q))
      return say(
        t(
          iraqi('joke',[
            'المقاومة گالت للتيار «مو كلشي يمشي على كيفك!»',
            'ليش الكتاب بردان؟ لأن كل صفحاته مفتوحة!',
            'ليش المهندس يحب الشاي؟ لأن يعدّل المزاج بلا معادلات!',
            'الكتاب گال للدفتر، شبيك؟ گال له عندي هواية خطوط حمر!',
            'خطّي خرابيش بزون، زين أكتب بالكيبورد!',
            'گلت للمنبّه گعّدني عالستة، گال لي منو يگعّدني آني؟',
            'كتبت بالجدول «مراجعة سريعة»… أسرع شي بيها جان الوقت!',
            'گلت أفتح الكتاب دقيقتين، فتحت الفهرس ولگيت نفسي أحتاج خريطة!',
            'المحاضرة گالتلي وين صرت؟ گتلها بعدني أدوّر على قلم يكتب.',
            'گلت للحاسبة عندي مشكلة، گالتلي لا تدخلني بالتفاصيل، انطيني أرقام!',
            'أقصر استراحة بالتاريخ؟ من تگول بس أغمّض عيني وتفتحها باچر!',
            'سألت القلم ليش ساكت؟ گال خلص الحچي، بعدني بس أخطّط!',
          ]),
          'Why did the circuit take a break? Too much resistance!',
        ),
      );
    if (/تعبان|نعسان|مليت|مالي خلك|مالي خلگ|ما عندي واهس|tired/.test(q))
      return say(
        t(
          iraqi('talk2',["نرتاح خمس دقايق؟ بس لا نخليها خمس ساعات!","هوّنها على روحك، گوم اشرب مي وارجع.","خل نرتاح شويّة، المحاضرة ما تطير.","تعبت؟ نخلّيها صفحة وحدة وبعدين استراحة؟","حقّك تتعب، خذ راحتك وآني يمّك."]),
          'Five minute break? Just don’t turn it into five hours!',
        ),
      );
    if (/^(هلا|مرحبا|السلام عليكم|hi|hello)|شنو اسمك|منو انت/.test(q))
      return say(t(iraqi('talk3',["هلا بيك، آني سَنَد. وين نروح؟","يا هلا، سمّيني سَنَد. شتحتاج؟","هلا وغلا، آني سَنَد. شنو ببالك؟","حيّاك الله، سَنَد وياك!","هلا يمعود، آني سَنَد. شلون أساعدك؟"]), 'Hello, I’m Sanad. Where to?'));
    if (/شكرا|عاشت ايدك|تسلم|ممنون|thanks/.test(q)) return say(t(iraqi('talk4',["تدلّل، آني بالخدمة!","ولو يمعود، إحنا شعدنا غيرك؟","على راسي، تدلّل!","تسلملي، آني حاضر.","العفو حبيبي، بالخدمة!"]), 'Any time!'));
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
    if(!matches.length&&lectureTerms(q).length&&/^(وين|شنو|اشرح|عرف|ما هو|تعريف|شلون احسب|فهمني|شمعنى|شنهي|what|where|explain|define) /.test(q))return consult(q);
    if (!matches.length && /المواد|محاضراتي|courses/.test(q)) return run('courses');
    if(!matches.length){
      const nearby=sectionMatches(q,access,true)
      say(t('تقصد موضوع بمحاضراتك لو تريد أفتحلك قسم؟','Is this a lecture topic or an app section?'))
      list([{label:t('فتّش بمحاضراتي وملخصاتي','Search my files and summaries'),run:()=>void consult(q)},
        ...nearby.map(x=>({label:t(x.ar,x.en),run:()=>openSection(x.id)})),
        ...(access.desk&&!nearby.length?[{label:t('أدوات الطالب','Student tools'),run:()=>run('tools')},{label:t('حقيبة الامتحان','Exam pack'),run:()=>run('review')}]:[])])
      return
    }
    say(t(iraqi('talk7',["أي مادة تقصد؟","طَلَعن أكثر من وحدة، يا وحدة تريد؟","حدّدلي يا مادة من هذني؟","هاي المواد اللي لگيتها، يا وحدة نفتح؟"]), 'Which subject?'));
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
      aria-label={assistantName + ' ' + version}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          if (expanded) expand(false);
          else close();
        }
      }}
    >
      <div className="sanadReply" data-sanad-quiz={quiz ? 'yes' : undefined}>
        {suggestions && (
          <div className="sanadChips" aria-label={t('اقتراحات', 'Suggestions')}>
            {sections.map(x=><button type="button" className="btn" key={'section:'+x.id} onClick={()=>openSection(x.id)}>{t(x.ar,x.en)}</button>)}
            {results.courses.map((s) => (
              <button type="button" key={s.id} className="btn" onClick={() => choose(s, 0)}>
                {lang === 'ar' ? s.nameAr : s.nameEn} · {s.stage}/{s.semester}
              </button>
            ))}
            {results.files.map((m) => (
              <button
                type="button"
                key={m.id}
                className="btn"
                onClick={() => {
                  lecture(m);
                  close();
                }}
              >
                📄 {m.title}
              </button>
            ))}
          </div>
        )}
        {quiz && !expanded && (
          <div className="sanadChips">
            {quiz.choices.map((n) => (
              <button key={n} className="btn" onClick={() => answer(n)}>
                {n}
              </button>
            ))}
          </div>
        )}
        {(expanded || options.length > 0) && (
          <div className="sanadChips" id="sanad-actions">
            {options.length
              ? options.map((o, i) => (
                  <button className="btn" key={i} onClick={o.run}>
                    {o.label}
                  </button>
                ))
              : [
                  t('بمحاضراتي','In my lectures'),t('كمّل','Resume'),t('شنو فاتني؟','What did I miss?'),t('درّبني','Coach'),t('ليلة الامتحان','Exam night'),
                  t('تحدّي اليوم', 'Daily challenge'),
                  t('أوسمتي', 'Badges'),
                  t('وين زر الصوت؟', 'Where is sound?'),
                  t('باچر', 'Tomorrow'),
                  t('مناقشات', 'Discussions'),
                  t('حقيبة الامتحان', 'Exam pack'),
                  t('نكتة', 'Joke'),
                ].map((v) => (
                  <button key={v} className="btn" disabled={busy} onClick={() => ask(v)}>
                    {v}
                  </button>
                ))}
            {expanded && <button className="btn" aria-expanded={custom} onClick={()=>customize(!custom)}>{t('شكلي وهدوئي','Appearance & quiet')}</button>}
            {expanded && custom && <SanadStyle user={user} lang={lang}/>}
            {expanded && <button className="btn" onClick={wordsPrompt}>{learning?t('مسح كلمات سَنَد','Clear word memory'):t('تعلّم الكلمات','Word learning')}</button>}
            {expanded && (
              <button className="btn" onClick={memoryPrompt}>
                {memory ? t('إيقاف الذاكرة', 'Disable memory') : t('ذاكرة المواد', 'Subject memory')}
              </button>
            )}
            {expanded && (
              <button className="btn" type="button" onClick={disable}>
                <Power size={14} />
                {t('إخفاء سَنَد', 'Hide Sanad')}
              </button>
            )}
          </div>
        )}
        <p className="sanadCloud">
          <span className="sanadVersion" aria-hidden="true">{assistantName} <bdi dir="ltr">{version}</bdi></span>
          <span role="status">{busy&&!scanning ? '…' : reply}</span>
          {scanning&&<button type="button" className="btn" onClick={()=>{scan.current?.abort();scan.current=null;wait(false);showScan(false);say(t('توقّف البحث','Search stopped'))}}>{t('إيقاف','Stop')}</button>}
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
          onClick={() => {if(!expanded)list([]);expand(!expanded)}}
        >
          <ChevronUp size={19} />
        </button>
        <input
          ref={input}
          aria-label={t('اكتب طلبك', 'Ask Sanad')}
          autoComplete="off"
          maxLength={160}
          readOnly={scanning}
          placeholder={t('اكتب طلبك هنا…', 'Ask here…')}
          value={text}
          onChange={(e) => {
            set(e.target.value);
            expand(false);
            list([]);
            setQuiz(null);
          }}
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
