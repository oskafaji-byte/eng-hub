import {useEffect,useState} from 'react';
import {companionMode} from './companionEngine';
type Preferences={color:number;outfit:'classic'|'bow'|'glasses';quiet:boolean;tips:boolean;auto:boolean};
const defaults:Preferences={color:0,outfit:'classic',quiet:false,tips:true,auto:true};
const key=(user:string)=>'sanad-style-v1:'+user;
function read(user:string):Preferences {
  try{return {...defaults,...JSON.parse(localStorage.getItem(key(user))||'{}')}}catch{return defaults}
}
export function useStyle(user:string){
 const [style,set]=useState(()=>read(user));
 const [failed,fail]=useState(false);
 useEffect(()=>{
   const refresh=()=>set(read(user));
   window.addEventListener('sanad-style',refresh);
   return ()=>window.removeEventListener('sanad-style',refresh);
 },[user]);
 function update(patch:Partial<Preferences>){
   try{localStorage.setItem(key(user),JSON.stringify({...style,...patch}));window.dispatchEvent(new Event('sanad-style'));fail(false)}
   catch{fail(true)}
 }
 return {style,update,failed};
}
export function currentMode(user:string){
 const p=read(user);
 return companionMode(p.quiet||document.documentElement.classList.contains('eng-quiet'),
 p.auto&&(document.documentElement.classList.contains('eng-exam')||!!document.querySelector('[data-sanad-quiz="yes"],.live-quiz form,.exam-active')),new Date().getHours());
}
export type Feedback=Record<string,'good'|'off'>;
const labKey='sanad-preview-local-v1';
export function feedback():Feedback{try{return JSON.parse(localStorage.getItem(labKey)||'{}')||{}}catch{return {}}}
export function rate(id:string,value:'good'|'off'|undefined){
 const data=feedback();
 if(value)data[id]=value;else delete data[id];
 localStorage.setItem(labKey,JSON.stringify(data));
}
