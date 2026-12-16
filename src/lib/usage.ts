import {karbalaDay} from './karbalaTime';
type Daily={requests:number;failed:number;tokens:number;reported:number};
export function usageToday():Daily{
  try{
    const data=JSON.parse(localStorage.getItem('enghub-browser-usage')||'null');
    if(data?.date===karbalaDay(Date.now()))return data;
  }catch{/* Storage can be disabled. */}
  return {requests:0,failed:0,tokens:0,reported:0};
}
export function recordUsage(kind:'request'|'failed'|'tokens',count?:number){
  if(typeof window==='undefined')return;
  const data=usageToday();
  if(kind==='request')data.requests++;
  if(kind==='failed')data.failed++;
  if(kind==='tokens'&&typeof count==='number'&&Number.isSafeInteger(count)&&count>=0){
    data.tokens+=count;data.reported++;
  }
  try{localStorage.setItem('enghub-browser-usage',JSON.stringify({...data,date:karbalaDay(Date.now())}))}catch{/* Optional counter */}
}
