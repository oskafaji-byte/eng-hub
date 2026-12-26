import {useState} from 'react'
import {periodKey} from '../lib/period'
import {hit} from '../lib/pulse'

export function SummaryVote({user,file,ar}:{user:string;file:string;ar:boolean}){
 const key=periodKey('summary-feedback:')+user+':'+file
 const [done,set]=useState(()=>{
   try{return localStorage.getItem(key)!==null||JSON.parse(localStorage.getItem(periodKey('pulse-options:')+user)||'{}')?.send===false}catch{return true}
 })
 const [thanks,T]=useState(false)
 function vote(result?:boolean){
   if(done)return
   if(result!==undefined){hit(result?'summaryYes':'summaryNo');T(true)}
   try{localStorage.setItem(key,'1')}catch{}
   set(true)
 }
 if(done)return thanks?<small role="status">{ar?'شكراً لرأيك':'Thanks for your feedback'}</small>:null
 return <div className="pulseRow">{ar?'فادك الملخّص؟':'Was this summary helpful?'}
 <button type="button" className="btn" onClick={()=>vote(true)}>{ar?'نعم':'Yes'}</button>
 <button type="button" className="btn" onClick={()=>vote(false)}>{ar?'لا':'No'}</button>
 <button type="button" className="btn" onClick={()=>vote()}>{ar?'تخطّي':'Skip'}</button></div>
}