export const WEEK=168*60*60*1000
const LAST='enghub-student-last-activity'
const NOTICE='enghub-student-expired'
export function expired(last:number,now=Date.now()){
 return Number.isFinite(last)&&last>0&&now-last>=WEEK
}
export function studentExpired(){
 try{return expired(Number(localStorage.getItem(LAST)))}catch{return false}
}
export function markStudent(){
 try{localStorage.setItem(LAST,String(Date.now()));localStorage.removeItem(NOTICE)}catch{/* server clock remains authoritative */}
}
export function noteExpiry(){
 try{localStorage.setItem(NOTICE,'1')}catch{/* storage unavailable */}
}
export function showExpiry(){
 try{return localStorage.getItem(NOTICE)==='1'}catch{return false}
}
export function canTick(visible:boolean,lastInput:number,now=Date.now()){
 return visible&&now-lastInput<90000
}
