import {useStyle,feedback,rate,currentMode} from '../lib/sanadStyle';
import {hit,interactions} from '../lib/companionEngine';
import {localLines} from '../lib/sanadLines';
import { useWritingBuddy, acceptWord } from './useWritingBuddy';
import {nextLine} from '../lib/sanadCommands';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SanadFigure } from './SanadFigure';
import type { Lang } from '../types';
import './sanad.css';

const Model = lazy(() => import('./SanadModel').catch(() => ({ default: SanadFigure })));
const lines = {
  eyes:['عيني يمعود!', 'Mind my eyes!'], cheeks:['خجلتني!', 'You made me blush!'],
  arms:['هلا بيك!', 'High five!'], feet:['رجلي!', 'Ticklish toes!'],
  dizzy:['دوختني!', 'I see stars!'], dodge:['شردت!', 'Catch me if you can!'],
  drag: ['وصلنا لو بعدنا؟ دوّختني!', 'Are we there yet? I’m dizzy!'],
  tickle: ['آخ بطني! تره آني روبوت هم أدغدغ!', 'Ouch! Even robots are ticklish!'],
  belly: ['ها، بطني مو زر إرسال!', 'Hey, my tummy isn’t the send button!'],
  head: ['دير بالك عالقبعة، بعدني ما متخرّج!', 'Careful with the cap, I haven’t graduated yet!'],
  welcome: ['هلا بيك! آني سَنَد، وياك خطوة بخطوة.', 'Hi! I’m Sanad, your study buddy.'],
  win: ['عاشت إيدك! هاي شلون سوّيتها؟', 'Nailed it! How did you do that?'],
  great: ['إي والله، حلّك مضبوط!', 'Spot on! Nice work.'],
  retry: ['عادي، حتى الحاسبة بيها زر مسح!', 'Even calculators have a clear key!'],
  again: ['ناخذ نفس ونجربها مرّة ثانية؟', 'Take a breath and try again?'],
  done: ['كفو! هاي وحدة خلصت، وين الشاي؟', 'One down! Tea break?'],
  share: ['هيچ التعاون لو بلاش!', 'That’s teamwork!'],
  copy: ['وصلت النسخة، والأصل بمكانه!', 'Copied. The original stays put!'],
  news: ['أكو شي جديد، نطلّ عليه؟', 'Want to see what’s new?'],
  idle: ['آني بس أريّح عيوني شويّة…', 'Just resting my eyes…'],
  back: ['هلا بالرجعة!', 'Welcome back!'],
  chat: ['سؤال واحد يمكن يفيد المرحلة كلّها.', 'One question can help the whole class.'],
  planning: ['خلّ نشوف شنو عدنا اليوم!', 'What’s on today?'],
  study: ['نسخّن بسؤال؟', 'Warm up with a question?'],
  courses: ['يلا، محاضرة محاضرة ونخلّصها!', 'One lecture at a time!'],
  wave: ['هلا بالمهندس!', 'Hi, engineer!'],
};
type Action = keyof typeof lines;
const variants: Partial<Record<Action, string[]>> = {
  win: [
    lines.win[0],
    lines.great[0],
    'يا عيني عالترتيب!',
    'هاي الإجابة تستاهل استكان چاي',
    'عاشت هاليد، رفعت راسي وگبعتي!',
  ],
  retry: [lines.retry[0], lines.again[0], 'عادي، نرجعها عالهادي', 'خل نفكّها حبة حبة', 'شد حيلك، آني وياك'],
  tickle: [lines.tickle[0], 'آخ يا ضلع، مو طبلة بطني!'],
  drag: ['وين تريد توصل يمعود؟', lines.drag[0], 'تجي لو أروح؟', 'بالراحة يمعود، گبعتي طارت!'],
  belly: [lines.belly[0], 'هاي شبيك؟ دفضه عاد ههههه', 'شويّة شويّة، بعدني متريّگ!'],
  head: [lines.head[0], 'گبعتي أمانة، لا تطيّرها'],
  idle: [lines.idle[0], 'بس أغمّض عيوني، لا تحسبني نمت','وين صرت؟ آني بعدني هنا!','ها، دبّرته لو لا؟','تجي لو أروح؟ چايّي برد!'],
  back: ['شكو ماكو يمعود؟ مشتاقين!', lines.back[0], 'نوّرت، چنت أحرس المحاضرات', 'هلا باللي عليه المعوّل!','وين صرت يمعود؟ مشتاقين!'],
  courses: [lines.courses[0], 'هسّه نبلّش لو نرتّب الأقلام مرّة ثانية؟', 'يلا نفتحها، يمكن المحاضرة مشتاقتلنا'],
  study: [lines.study[0], 'صفحة اليوم تسهّل باچر'],
};

const extra: Partial<Record<Action,string[]>> = {
  "welcome": [
    "هلا بيك يمعود، شنو نفتح اليوم؟",
    "يا هلا، آني سَنَد. شتحتاج منّي؟",
    "هلا وغلا، آني يمّك. منين نبلّش؟",
    "حيّاك، نرتّب يومك لو نطبّ عالدراسة؟"
  ],
  "wave": [
    "هلا بيك يا طيّب!",
    "ها يمعود، شلونك اليوم؟",
    "يا هلا بالورد!"
  ],
  "win": [
    "ولك عيني، منين جبت هالحل الحلو؟",
    "إي هيچ، هسّه أصفّگلك بإيدي الثنتين!",
    "عاشت إيدك، هاي إجابة تبرّد الگلب!",
    "يا سلام، ضبطتها عدل!"
  ],
  "retry": [
    "ولا يهمّك، نقرا السؤال مرّة لخ ونشوف.",
    "هوّنها يمعود، نجرب سوه.",
    "نرجع خطوة؟ يمكن فاتتنا شغلة صغيرة.",
    "عادي حبيبي، من الغلط نتعلّم."
  ],
  "drag": [
    "ها، نغيّر جو لو شنو؟",
    "هاي وين مودّيني؟ لا تنساني بالزاوية!",
    "خلّيني يمّك، أخاف أضيع بين المواد!"
  ],
  "head": [
    "ها شبيك بگبعتي؟ توّني معدّلها!",
    "على مهلك، الأفكار بعدهن بصفّ واحد!",
    "هاي گبعة تخرّج لو جرس باب؟"
  ],
  "belly": [
    "يمعود بطني تدغدغ، ارحمني ههههه!",
    "ها، تريد تعرف شنو متريّگ؟",
    "بس عاد، راح أگلب من الضحك!"
  ],
  "tickle": [
    "آخ بطني، گتلك أدغدغ!",
    "يمّه منك، هاي شلون لگيتها؟",
    "ههههه خلّيني آخذ نفس!"
  ],
  "done": [
    "دبّرناها يمعود، شنو بقى؟",
    "خلصت هاي، هسّه يحقّلك تتمطّى!",
    "عاشت إيدك، شطبنا وحدة!"
  ],
  "share": [
    "عاشت إيدك، يمكن غيرك جان يدور عليها!",
    "هاي سوالف أهل الفزعة!",
    "خوش شغلة، خلي الكل يستفاد."
  ],
  "copy": [
    "دبّرناها، والأصل بعده بمكانه!",
    "تمّت يمعود، ما احتجنا نرفعها مرّة لخ.",
    "هاي هم خلصت، والأصل ما مسّيناه."
  ],
  "news": [
    "ها، نشوف شكو ماكو؟",
    "تعال نباوع شنو مستجدّ!",
    "أكو شي جديد، نطلّ عليه سوه؟"
  ],
  "idle": [
    "ها وين صرت؟ تره آني ما تحرّكت!",
    "چنت أعدّ الصفحات وضيّعت العدّ ههههه.",
    "تجي لو أسوّي چاي وأرجع؟"
  ],
  "back": [
    "هلا بيك، شلونها الغيبة؟",
    "وين هالغيبة يمعود؟ نوّرت!",
    "رجعت؟ خوش، هسّه نكمّل."
  ],
  "courses": [
    "ها، شنو أوّل مادة ببالك؟",
    "خل نفتح وحدة، والباقي يهون.",
    "نبلّش بالسهلة لو نتحدّى الصعبة؟"
  ],
  "chat": [
    "شكو ماكو بالدردشة؟",
    "عندك سؤال؟ اسأل، يمكن نص المرحلة محتارة بيه.",
    "نشوف شنو يحچون الربع؟"
  ],
  "planning": [
    "خل نباوع عالجدول قبل لا نتوهّگ.",
    "شنو عدنا باچر؟ خل نشوف.",
    "ها، نرتّبها من هسّه ونرتاح؟"
  ],
  "study": [
    "يلا يمعود، نجرب سؤال سوه؟",
    "خل نجرّب وحدة ونشوف شلونها.",
    "بسم الله، منين تحب نبلّش؟"
  ]
};
function allLines(action:Action) {
  const group=action==='great'?'win':action==='again'?'retry':action;
  return Array.from(new Set([...(variants[group] ?? [lines[group][0]]),...(extra[group] ?? []),...(localLines[group] ?? [])]));
}
function reactionLine(action:Action) {
  const votes=feedback();
  const pool=allLines(action).filter(line=>votes['phrase:'+line]!=='off');
  return pool.length?nextLine('reaction-'+(action==='great'?'win':action==='again'?'retry':action),pool):'';
}

const eventName = 'enghub-sanad-action';
export function reactSanad(action: Action) {
  window.dispatchEvent(new CustomEvent(eventName, { detail: action }));
}
export function useCompanion(user?: string) {
  const key = 'enghub-companion:' + user;
  const [pref, save] = useState<{ key: string; on: boolean }>();
  let enabled = false;
  try {
    enabled = localStorage.getItem(key) === 'yes';
  } catch {}
  if (pref?.key === key) enabled = pref.on;
  return {
    enabled,
    toggle: () => {
      try {
        localStorage.setItem(key, enabled ? 'no' : 'yes');
      } catch {}
      save({ key, on: !enabled });
    },
  };
}
export function CompanionSwitch({
  lang,
  enabled,
  ask,
  toggle,
}: {
  lang: Lang;
  ask: () => void;
  enabled: boolean;
  toggle: () => void;
}) {
  const [reaction, change] = useState<Action | null>(null);
  useEffect(() => {
    if (!enabled) {
      change(null);
      return;
    }
    let timer = 0;
    const cue = (e: Event) => {
      const key = (e as CustomEvent).detail;
      if (!Object.hasOwn(lines, key)) return;
      change(key);
      clearTimeout(timer);
      timer = window.setTimeout(() => change(null), 3600);
    };
    window.addEventListener(eventName, cue);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(eventName, cue);
    };
  }, [enabled]);
  const label = lang === 'ar' ? (enabled ? 'اسأل سَنَد' : 'تفعيل سَنَد') : enabled ? 'Ask Sanad' : 'Show Sanad';
  return (
    <button
      type="button"
      className="btn btn-icon sanadSwitch"
      data-action={reaction || undefined}
      title={reaction ? lines[reaction][lang === 'ar' ? 0 : 1] : label}
      aria-label={label}
      aria-pressed={enabled}
      onClick={enabled ? ask : toggle}
    >
      <SanadFigure />
    </button>
  );
}

type Spot = { x: number; y: number; side: 'left' | 'right' | ''; root: Element };
function freeSpot(offset: number, talking: boolean, pin?: { x: number; y: number } | null): Spot | null {
  const modal = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
  if (modal) return null;
  const area = document.querySelector('main.content-scroll');
  if (
    !area ||
    document.hidden ||
    document.querySelector(
      'input:focus, textarea:focus, [contenteditable=true]:focus, [aria-modal=true],.walk-choices',
    )
  )
    return null;
  const bounds = area.getBoundingClientRect();
  const left = Math.max(0, bounds.left) + 8,
    right = Math.min(innerWidth, bounds.right) - 8;
  const top = Math.max(0, bounds.top) + 8,
    bottom = Math.min(innerHeight, bounds.bottom) - 10;
  if (right - left < 76 || bottom - top < 96) return null;
  const range = document.createRange();
  function clear(x: number, y: number, w: number, h: number) {
    if (x < left || x + w > right || y < top || y + h > bottom) return false;
    const hit = (r: DOMRect) =>
      r.width > 0 && r.height > 0 && r.right > x && r.left < x + w && r.bottom > y && r.top < y + h;
    const seen = new Set<Element>();
    for (let i = 3; i < w; i += 18)
      for (let j = 3; j < h; j += 16) {
        const el = document.elementsFromPoint(x + i, y + j).find((v) => !v.closest('.sanadBuddy'));
        if (
          !el ||
          !area!.contains(el) ||
          el.closest(
            'a,button,input,select,label,textarea,summary,img,canvas,video,iframe,svg,[role=button],nav,header,table,progress',
          )
        )
          return false;
        if (seen.has(el)) continue;
        seen.add(el);
        for (const node of el.childNodes) {
          if (node.nodeType === 3 && node.textContent?.trim()) {
            range.selectNodeContents(node);
            if (Array.from(range.getClientRects()).some(hit)) return false;
          }
          if (node instanceof Element && hit(node.getBoundingClientRect()) && !seen.has(node)) return false;
        }
      }
    return true;
  }
  if (pin && clear(pin.x, pin.y, 72, 88))
    return {
      ...pin,
      root: document.body,
      side:
        talking && clear(pin.x + 72, pin.y, 162, 88)
          ? 'right'
          : talking && clear(pin.x - 162, pin.y, 162, 88)
            ? 'left'
            : '',
    };
  const slots = [0, 1, 0.5, 0.25, 0.75];
  let backup: Spot | null = null;
  for (let i = 0; i < slots.length; i++) {
    const x = left + (right - left - 72) * slots[(i + offset) % slots.length];
    for (const f of [1, 0, 0.5, 0.78, 0.23]) {
      const y = top + (bottom - top - 88) * f;
      if (!clear(x, y, 72, 88)) continue;
      const root = modal || document.body;
      if (!talking) return { x, y, side: '', root };
      if (clear(x + 72, y, 162, 88)) return { x, y, side: 'right', root };
      if (clear(x - 162, y, 162, 88)) return { x, y, side: 'left', root };
      backup ??= { x, y, side: '', root };
    }
  }
  return backup;
}
export function Companion({ lang, tab, ask, words, writingOnly, user }: { user:string; writingOnly:boolean; words:string[]; lang: Lang; tab: string; ask: () => void }) {
  const [spot, place] = useState<Spot | null>(null);
  const {style}=useStyle(user);
  const [mode,setMode]=useState(()=>currentMode(user));
  const [tip,showTip]=useState('');
  const silent=mode==='quiet'||mode==='exam';
  const writing=useWritingBuddy(user,words);
  const dock=silent?undefined:writing;
  useEffect(()=>{
    const refresh=()=>setMode(currentMode(user));
    refresh();
    const watch=new MutationObserver(refresh);
    watch.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    watch.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-sanad-quiz']});
    const clock=setInterval(refresh,60000);
    return ()=>{watch.disconnect();clearInterval(clock)};
  },[style,user]);
  useEffect(()=>{
    if(!style.tips||silent||writingOnly)return;
    let timer=0;
    function clear(){clearTimeout(timer);showTip('')}
    function hover(e:Event){
      clear();
      const button=e.target instanceof Element?e.target.closest('button[data-sanad]'):null;
      if(!button)return;
      const tips:Record<string,string[]>={
        courses:['هنا تختار المادة وتفتح المحاضرة','Choose a course and open a lecture'],
        study:['رتّب دراستك وراجع الأسئلة','Organize study and practice'],
        announcements:['هنا تراجع التبليغات الجديدة','Review new notices'],
        planning:['شوف حصصك ووقت الامتحان','View classes and exam times'],
        chat:['اسأل زملاءك أو افتح المناقشات','Ask classmates or open discussions'],
        offline:['ملفاتك المحفوظة بدون إنترنت','Open your offline files'],
        topics:['افتح نقاش خاص بمادة','Open a subject discussion']
      };
      const text=tips[button.getAttribute('data-sanad')||'']?.[lang==='ar'?0:1];
      if(text)timer=window.setTimeout(()=>{showTip(text);timer=window.setTimeout(clear,4000)},850);
    }
    document.addEventListener('pointerover',hover);document.addEventListener('focusin',hover);
    document.addEventListener('pointerout',clear);document.addEventListener('focusout',clear);
    return ()=>{clear();document.removeEventListener('pointerover',hover);document.removeEventListener('focusin',hover);document.removeEventListener('pointerout',clear);document.removeEventListener('focusout',clear)};
  },[lang,silent,style.tips,writingOnly]);
  const lastSpot=useRef<{x:number;y:number} | null>(null);
  const [action, show] = useState<Action | null>('welcome');
  const [phrase, setPhrase] = useState('');
  const greeted=useRef(false);
  useEffect(()=>{if(lang==='ar' && !greeted.current){greeted.current=true;setPhrase(reactionLine('welcome'))}},[lang]);
  useEffect(()=>{if(tip)place(freeSpot(0,true))},[tip]);
  const [motion, animate] = useState(0);
  const pinned = useRef<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const tap = useRef(0);
  useEffect(()=>{if(spot && !dock) lastSpot.current=spot},[spot,dock]);
  const [gestures]=useState(interactions);
  const dragStart=useRef(0);
  const [reader,setReader]=useState<Element|null>(null);
  useEffect(()=>{
    const slot=writingOnly?document.querySelector('[data-sanad-reader]'):null;
    if(reader!==slot)setReader(slot);
  });
  const jokes = useRef(0);
  useEffect(() => () => clearTimeout(tap.current), []);
  function press(e: React.PointerEvent<HTMLDivElement>) {
    if (document.body.classList.contains('sanadTalking') || !e.isPrimary || e.button !== 0 || !spot) return;
    dragStart.current=performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      dx: e.clientX - spot.x,
      dy: e.clientY - spot.y,
      moved: false,
    };
  }
  function move(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !spot || !e.isPrimary) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    clearTimeout(tap.current);
    tap.current = 0;
    d.moved = true;
    place({
      ...spot,
      x: Math.max(0, Math.min(innerWidth - 72, e.clientX - d.dx)),
      y: Math.max(0, Math.min(innerHeight - 88, e.clientY - d.dy)),
      side: '',
    });
  }
  function lift(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !e.isPrimary || !spot) return;
    drag.current = null;
    if (d.moved) {
      pinned.current = { x: spot.x, y: spot.y };
      place(freeSpot(0, false, pinned.current));
      const distance=Math.hypot(e.clientX-d.x,e.clientY-d.y);
      if(distance>32)reactSanad(gestures.drag(distance,performance.now()-dragStart.current));
      return;
    }
    if (tap.current) {
      clearTimeout(tap.current);
      tap.current = 0;
      const zone=hit(d.dx/72,d.dy/88);
      const combo=gestures.poke();
      reactSanad(combo!=='touch'?combo:zone==='belly' && jokes.current++%2?'tickle':zone);
    } else
      tap.current = window.setTimeout(() => {
        tap.current = 0;
        ask();
      }, 340);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && pinned.current) {
        pinned.current = null;
        place(freeSpot(0, false));
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const previous = useRef(tab);
  useEffect(() => {
    if (previous.current === tab) return;
    previous.current = tab;
    if (tab === 'chat' || tab === 'planning' || tab === 'study' || tab === 'courses') reactSanad(tab);
  }, [tab]);
  useEffect(() => {
    let offset = 0,
      last = 0,
      lastMove = Date.now(),
      idle = false,
      talking = true;
    const counts: Partial<Record<Action, number>> = {};
    let idleTimer = 0,
      frame = 0,
      hide = 0,
      settle = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function layout() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!drag.current) place(freeSpot(offset, talking, pinned.current));
      });
    }
    function rest() {
      clearTimeout(hide);
      hide = window.setTimeout(() => {
        talking = false;
        if (!idle) show(null);
      }, 4400);
    }
    function say(type: Action) {
      if(document.hidden || silent || feedback()['motion:'+type]==='off')return;
      const index = counts[type] || 0;
      counts[type] = index + 1;
      if(lang==='ar')setPhrase(type==='back'&&mode==='morning'?'صبّحك الله بالخير! شنو نبلّش؟':type==='idle'&&mode==='night'?'صار وكت الراحة، لا تنسى تنام.':reactionLine(type));
      if (index % 2 === 1) {
        if (type === 'win' && feedback()['motion:great']!=='off') type = 'great';
        else if (type === 'retry' && feedback()['motion:again']!=='off') type = 'again';
      }
      talking = true;
      last = Date.now();
      show(type);
      animate((v) => v + 1);
      rest();
      layout();
    }
    function activity() {
      clearTimeout(idleTimer);
      if (idle) {
        idle = false;
        say('back');
      }
      idleTimer = window.setTimeout(() => {
        idle = true;
        say('idle');
        hideIdle();
      }, 90000);
    }
    function hideIdle() {
      clearTimeout(hide);
      hide = window.setTimeout(() => {
        talking = false;
        layout();
      }, 4300);
    }
    function click(e: MouseEvent) {
      activity();
      if (!(e.target instanceof Element)) return;
      const b = e.target.closest('button');
      if (!b || b.closest('.sanadSwitch,.app-sound,.walk-choices')) return;
      if (Date.now() - last > 1600) {
        animate((v) => v + 1);
        last = Date.now();
      }
      layout();
    }
    function signal(e: Event) {
      const key = (e as CustomEvent).detail;
      if (Object.hasOwn(lines, key)) say(key);
    }
    function reposition() {
      activity();
      cancelAnimationFrame(frame);
      place(null);
      clearTimeout(settle);
      settle = window.setTimeout(layout, 180);
    }
    const observer = new MutationObserver((events) => {
      if (
        events.some((e) => {
          if (e.target instanceof Element && e.target.closest('.sanadBuddy')) return false;
          if (e.type === 'attributes') return true;
          return [...e.addedNodes, ...e.removedNodes].some(
            (n) => !(n instanceof Element && n.matches('.sanadBuddy')),
          );
        })
      )
        layout();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open', 'hidden'],
    });
    const roam = setInterval(() => {
      if (
        !silent && mode!=='night' && !pinned.current &&
        !idle &&
        !document.hidden &&
        !reduced.matches &&
        Date.now() - lastMove >= 26000
      ) {
        lastMove = Date.now();
        offset = (offset + 1) % 5;
        animate((v) => v + 1);
        layout();
      }
    }, 27000);
    window.addEventListener(eventName, signal);
    window.addEventListener('click', click, true);
    window.addEventListener('keydown', activity);
    window.addEventListener('resize', reposition);
    document.addEventListener('scroll', reposition, true);
    document.addEventListener('focusin', layout);
    document.addEventListener('focusout', layout);
    document.addEventListener('visibilitychange', layout);
    activity();
    rest();
    layout();
    return () => {
      observer.disconnect();
      clearInterval(roam);
      clearTimeout(hide);
      clearTimeout(settle);
      clearTimeout(idleTimer);
      cancelAnimationFrame(frame);
      window.removeEventListener(eventName, signal);
      window.removeEventListener('click', click, true);
      window.removeEventListener('keydown', activity);
      window.removeEventListener('resize', reposition);
      document.removeEventListener('scroll', reposition, true);
      document.removeEventListener('focusin', layout);
      document.removeEventListener('focusout', layout);
      document.removeEventListener('visibilitychange', layout);
    };
  }, [lang,silent,mode]);

  if(writingOnly && !dock) return reader ? createPortal(<span className="sanadReader" aria-hidden="true"><Suspense fallback={<SanadFigure/>}><Model mood="reading" pulse={0}/></Suspense></span>,reader) : null;
  const mood=silent?'rest':dock ? dock.hint?'suggest':dock.field instanceof HTMLInputElement?'search':'writing' : action || 'rest';
  const celebrate=!silent&&!dock && (action==='win'||action==='great'||action==='done');
  const fieldHelp=dock && !dock.beat && !dock.field.value && !dock.hint;
  const line=tip||(!silent && action ? (lang==='ar'?phrase:lines[action][1]):'');
  const example=dock?.field.closest('.discussion-search') ? (lang==='ar'?'دوّر بكلمة من الرسالة':'Search by message keyword') : dock?.field instanceof HTMLInputElement
    ? (lang==='ar'?'جرّب كلمة مثل «رياضيات»':'Try a keyword like “math”')
    : (lang==='ar'?'مثلاً، منو يشرح السؤال؟':'Try “Can anyone explain this?”');
  return createPortal(
    <>
    <div
      data-quiet={silent} data-skin={style.color}
      role={dock?undefined:'button'}
      aria-hidden={dock?true:undefined}
      tabIndex={dock?-1:0}
      aria-label={lang === 'ar' ? 'اسأل سَنَد' : 'Ask Sanad'}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={() => {
        drag.current = null;
        place(freeSpot(0, false, pinned.current));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          ask();
        }
      }}
      className={dock?"sanadBuddy sanadThinking":"sanadBuddy"}
      data-beat={dock?.beat ? (dock.beat%2 ? 'a' : 'b') : undefined}
      data-away={spot && spot.x>innerWidth/2?"left":"right"} data-action={silent?'rest':dock?'thinking':action || 'rest'}
      style={dock ? {
        left:dock.x-12, top:dock.y-19,
        '--flight-x':((dock.origin?.x??lastSpot.current?.x??dock.x+50)-dock.x+12)+'px',
        '--flight-y':((dock.origin?.y??lastSpot.current?.y??dock.y-75)-dock.y+19)+'px',
        '--gaze':dock.look*9+'px'
      } as React.CSSProperties : { left: spot?.x, top: spot?.y, display: spot && !writingOnly ? 'grid' : 'none' }}
    >
      {celebrate && <span key={motion} className="sanadBurst">{Array.from({length:10},(_,i)=><i key={i} style={{rotate:(i*36)+'deg'}}/>)}</span>}
      {!silent && !dock && action==='dizzy' && <span className="sanadOrbit">⭐　💫</span>}
      {!silent && !dock && action==='idle' && <span className="sanadDream">💭 🎓</span>}
      {dock && <><i className="sanadWing"/><i className="sanadWing opposite"/></>}
      <Suspense fallback={<SanadFigure />}>
        <Model outfit={style.outfit} mood={mood} pulse={dock?.beat??motion} search={dock?.field instanceof HTMLInputElement} lookAt={dock?.look} below={dock?.below}/>
      </Suspense>
      {!dock && line && spot?.side && (
        <div aria-hidden="true" dir={lang === 'ar' ? 'rtl' : 'ltr'} className={'sanadLine ' + spot.side}>
          {line}
        </div>
      )}
    </div>
    {dock && fieldHelp && <span className="sanadHint sanadExample" dir="auto" style={{top:dock.y+8,left:dock.left?dock.x+48:undefined,right:dock.left?undefined:innerWidth-dock.x,maxWidth:Math.min(156,dock.left?innerWidth-dock.x-52:dock.x-4)}}>{example}</span>}
    {dock?.hint && <button type="button" className="sanadHint" dir="auto"
      style={{top:dock.y+8,left:dock.left?dock.x+48:undefined,right:dock.left?undefined:innerWidth-dock.x,maxWidth:Math.min(156,dock.left?innerWidth-dock.x-52:dock.x-4)}}
      onPointerDown={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()}
      onClick={()=>acceptWord(dock)}>
      {lang==='ar'?'تقصد «'+dock.hint.value+'»؟':'Try “'+dock.hint.value+'”'}
    </button>}
    </>,
    dock?.host??document.body,
  );
}

export function SanadLab({lang}:{lang:Lang}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const [active,setActive]=useState(false);
  const [action,choose]=useState<Action>('win');
  const [i,index]=useState(0);
  const [pulse,replay]=useState(0);
  const [votes,vote]=useState(feedback);
  const [error,fail]=useState(false);
  const pool=allLines(action);
  const phrase=pool[i]??pool[0];
  const key='phrase:'+phrase;
  const mark=(id:string,value:'good'|'off')=>{
    try{rate(id,votes[id]===value?undefined:value);vote(feedback());fail(false)}catch{fail(true)}
  };
  return <details className="desk-summary" onToggle={e=>setActive(e.currentTarget.open)}>
   <summary>{t('مختبر حركات سَنَد','Sanad animation lab')}</summary>
   {active&&<>
    <div className="desk-line">
     <select className="select" aria-label={t('الحركة','Reaction')} value={action} onChange={e=>{choose(e.target.value as Action);index(0);replay(pulse+1)}}>
       {(Object.keys(lines) as Action[]).map(a=><option key={a} value={a}>{lines[a][lang==='ar'?0:1]} {votes['motion:'+a]==='off'?'⏸':''}</option>)}
     </select>
     <button className="btn" onClick={()=>replay(pulse+1)}>{t('إعادة الحركة','Replay')}</button>
     <button className="btn" aria-pressed={votes['motion:'+action]==='off'} onClick={()=>mark('motion:'+action,'off')}>{votes['motion:'+action]==='off'?t('تفعيل الحركة','Enable motion'):t('تعطيل الحركة','Disable motion')}</button>
    </div>
    <div className="desk-line">
     <span className="sanadPreview"><Suspense fallback={<SanadFigure/>}><Model mood={action} pulse={pulse}/></Suspense></span>
     <select className="select" aria-label={t('العبارة','Phrase')} value={i} onChange={e=>{index(+e.target.value);replay(pulse+1)}}>
       {pool.map((line,n)=><option key={line} value={n}>{votes['phrase:'+line]==='off'?'⏸ ':votes['phrase:'+line]==='good'?'★ ':''}{line}</option>)}
     </select>
     <button className="btn" onClick={()=>{index((i+1)%pool.length);replay(pulse+1)}}>{t('التالية','Next')} {i+1}/{pool.length}</button>
     <button className="btn" aria-pressed={votes[key]==='good'} onClick={()=>mark(key,'good')}>★ {t('ممتازة','Good')}</button>
     <button className="btn" aria-pressed={votes[key]==='off'} onClick={()=>mark(key,'off')}>{votes[key]==='off'?t('تفعيل العبارة','Enable phrase'):t('تعطيل العبارة','Disable phrase')}</button>
    </div>
    <small>{error?t('تعذّر الحفظ','Save failed'):t('تقييمات وتعطيل على هذا المتصفح فقط.','Ratings and changes apply to this browser only.')}</small>
   </>}
  </details>
}