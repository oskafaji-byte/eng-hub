import {createContext, useState} from 'react';
import type {Lang} from '../types';

export const AdvancedMode = createContext(false);

export function useDisplayMode(user?:string) {
  const key = 'enghub-display-mode:' + user;
  const [choice,setChoice] = useState<{key:string; advanced:boolean}>();
  let advanced = false;
  if (user) {
    if (choice?.key === key) advanced = choice.advanced;
    else try { advanced = localStorage.getItem(key) === 'advanced'; } catch { /* use default */ }
  }
  function toggle() {
    setChoice({key,advanced:!advanced});
    try { localStorage.setItem(key,advanced ? 'default' : 'advanced'); } catch { /* session only */ }
  }
  return {advanced,toggle};
}

export function ModeButton({advanced,lang,onClick}:{advanced:boolean;lang:Lang;onClick:()=>void}) {
  const ar=lang==='ar';
  const label=advanced ? (ar?'افتراضي':'Default') : (ar?'متقدم':'Advanced');
  const description=advanced ? (ar?'الرجوع إلى العرض الافتراضي':'Return to default view')
    : (ar?'عرض الأدوات المتقدمة':'Show advanced tools');
  return <button type="button" className="btn display-mode" title={description}
    aria-label={label+' · '+description} onClick={onClick}>{label}</button>;
}
