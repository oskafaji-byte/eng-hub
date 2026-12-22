import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SanadFigure } from './SanadFigure';
import type { Lang } from '../types';
import './sanad.css';

const lines = {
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
  toggle,
}: {
  lang: Lang;
  enabled: boolean;
  toggle: () => void;
}) {
  const [reaction,change]=useState<Action|null>(null)
  useEffect(()=>{
    if(!enabled){change(null);return}
    let timer=0
    const cue=(e:Event)=>{
      const key=(e as CustomEvent).detail
      if(!Object.hasOwn(lines,key))return
      change(key)
      clearTimeout(timer)
      timer=window.setTimeout(()=>change(null),3600)
    }
    window.addEventListener(eventName,cue)
    return ()=>{clearTimeout(timer);window.removeEventListener(eventName,cue)}
  },[enabled])
  const label = lang === 'ar' ? (enabled ? 'إخفاء سَنَد' : 'تفعيل سَنَد') : enabled ? 'Hide Sanad' : 'Show Sanad';
  return (
    <button
      type="button"
      className="btn btn-icon sanadSwitch"
      data-action={reaction||undefined}
      title={reaction?lines[reaction][lang==="ar"?0:1]:label}
      aria-label={label}
      aria-pressed={enabled}
      onClick={toggle}
    >
      <SanadFigure />
    </button>
  );
}

type Spot = { x: number; y: number; side: 'left' | 'right' | ''; root: Element };
function freeSpot(offset: number, talking: boolean): Spot | null {
  const modal = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
  const area = modal || document.querySelector('main.content-scroll');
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
        const el = document.elementFromPoint(x + i, y + j);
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
export function Companion({ lang, tab }: { lang: Lang; tab: string }) {
  const [spot, place] = useState<Spot | null>(null);
  const [action, show] = useState<Action | null>('welcome');
  const [motion, animate] = useState(0);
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
      talking = true,
      alternate = false;
    let idleTimer = 0,
      frame = 0,
      hide = 0,
      settle = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function layout() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => place(freeSpot(offset, talking)));
    }
    function rest() {
      clearTimeout(hide);
      hide = window.setTimeout(() => {
        talking = false;
        if (!idle) show(null);
      }, 4400);
    }
    function say(type: Action) {
      if (document.hidden) return;
      if (type === 'win' || type === 'retry') {
        alternate = !alternate;
        if (!alternate) type = type === 'win' ? 'great' : 'again';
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
      if(events.some(e=> {
        if(e.target instanceof Element&&e.target.closest('.sanadBuddy'))return false
        if(e.type==='attributes')return true
        return [...e.addedNodes,...e.removedNodes].some(n=>!(n instanceof Element&&n.matches('.sanadBuddy')))
      }))layout()
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open', 'hidden'],
    });
    const roam = setInterval(() => {
      if (!idle && !document.hidden && !reduced.matches && Date.now() - lastMove >= 26000) {
        lastMove = Date.now();
        offset = (offset + 1) % 5;
        animate(v=>v+1);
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
  }, []);
  if (!spot) return null;
  return createPortal(
    <div
      key={motion}
      aria-hidden="true"
      className="sanadBuddy"
      data-action={action || 'rest'}
      style={{ left: spot.x, top: spot.y }}
    >
      <SanadFigure />
      {action && spot.side && (
        <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className={'sanadLine ' + spot.side}>
          {lines[action][lang === 'ar' ? 0 : 1]}
        </div>
      )}
    </div>,
    spot.root,
  );
}
