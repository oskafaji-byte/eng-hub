import {useEffect,useState} from 'react'
import {pulseSession,hit} from '../lib/pulse'
import {periodKey} from '../lib/period'
export function StudentPulse({user,stage,tab,material,asking,section,lang}:{user:string;stage:number;tab:string;material?:string;asking:boolean;section:string;lang:string}){
 const key=periodKey('pulse-options:')+user
 const [send,set]=useState(()=>{try{return localStorage.getItem(key)!=='off'}catch{return false}})
 useEffect(()=>pulseSession(stage,(k,id)=>window.dispatchEvent(new CustomEvent('pulse-local',{detail:{k,id}})),send),[stage,send])
 useEffect(()=>{const t=setTimeout(()=>hit(tab==='planning'&&section==='rooms'?'rooms':tab),150);return ()=>clearTimeout(t)},[tab,section])
 useEffect(()=>{if(material){const t=setTimeout(()=>hit('lecture',1,material),200);return ()=>clearTimeout(t)}},[material])
 useEffect(()=>{if(asking)hit('sanad')},[asking])
 if(tab!=='courses')return null
 return <details className="pulsePrefs"><summary>{lang==='ar'?'خصوصية الاستخدام':'Usage privacy'}</summary>
 <label><input type="checkbox" checked={send} onChange={e=>{set(e.target.checked);try{localStorage.setItem(key,e.target.checked?'on':'off')}catch{}}}/>{lang==='ar'?'مشاركة عدّادات الاستخدام المجمعة حسب المرحلة والوجبة والجهاز والملف، بدون اسمك أو نصوصك.':'Share aggregate counts by stage, period, device and file without names or typed text.'}</label></details>
}