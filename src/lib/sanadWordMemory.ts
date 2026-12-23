import {periodKey} from './period';
const storageKey=(user:string)=>periodKey('enghub-sanad-word-counts:'+user);
const counts=(user:string):Record<string,number>|null=>{
  try{
    const saved=localStorage.getItem(storageKey(user));
    if(!saved)return null;
    const parsed=JSON.parse(saved);
    if(!parsed || typeof parsed!=='object'||Array.isArray(parsed))return null;
    return Object.fromEntries(Object.entries(parsed).filter(([,v])=>typeof v==='number' && Number.isInteger(v) && v>0 && v<=999)) as Record<string,number>;
  }catch{return null}
}
export const hasWordMemory=(user:string)=>counts(user)!==null;
export function toggleWords(user:string,allow:boolean){
  if(allow)localStorage.setItem(storageKey(user),'{}');
  else localStorage.removeItem(storageKey(user));
}
export function rankedWords(user:string,words:string[]){
  const seen=counts(user);
  if(!seen)return words;
  const rank=(w:string)=>Object.hasOwn(seen,w) && seen[w]>=2?seen[w]:0;
  return [...words].sort((a,b)=>rank(b)-rank(a));
}
// Register only while the companion is active. Never persist a draft or an unknown word.
let active: {user:string;words:string[]}|undefined;
export function registerWords(user:string,words:string[]){
  const entry={user,words};
  active=entry;
  return ()=>{if(active===entry)active=undefined};
}
export function learnSubmitted(text:string,user:string){
  if(!active || active.user!==user)return;
  const seen=counts(active.user);
  if(!seen)return;
  const tokens=new Set(text.toLowerCase().split(/\s+/).map(w=>w.replace(/^[،,؟!]+|[،,؟!.]+$/g,'')));
  let changed=false;
  for(const word of active.words){
    if(!tokens.has(word.toLowerCase()))continue;
    seen[word]=Math.min(999,1+(Object.hasOwn(seen,word)?seen[word]:0));
    changed=true;
  }
  if(changed)try{
    const top=Object.entries(seen).sort((a,b)=>b[1]-a[1]).slice(0,80);
    localStorage.setItem(storageKey(active.user),JSON.stringify(Object.fromEntries(top)));
  }catch{ /* Suggestions remain available without persistence. */ }
}
