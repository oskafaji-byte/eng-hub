import {useRef,useState,type PointerEvent} from 'react';
import {readStudyData,saveStudyData} from '../lib/study';
import type {Lang} from '../types';

type Point={x:number;y:number};
type Rect=Point & {width:number;height:number;color:string};
function point(e:PointerEvent<HTMLDivElement>){
  const r=e.currentTarget.getBoundingClientRect();
  const pct=(n:number)=>Math.min(100,Math.max(0,n*100));
  return {x:pct((e.clientX-r.left)/r.width),y:pct((e.clientY-r.top)/r.height)};
}
export function PageMarker({id,lang}:{id:string;lang:Lang}){
  const [marks,setMarks]=useState(()=>readStudyData<Rect[]>(id,[]));
  const [color,setColor]=useState('');
  const origin=useRef<Point|undefined>(undefined);
  const [preview,setPreview]=useState<Rect>();
  const [failed,setFailed]=useState(false);
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  function store(next:Rect[]){
    setFailed(!saveStudyData(id,next));
    setMarks(next);
  }
  function box(p:Point){
    const start=origin.current;
    if(start)return {x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),width:Math.abs(p.x-start.x),height:Math.abs(p.y-start.y),color};
  }
  function reset(){origin.current=undefined;setPreview(undefined)}
  return <>
    <div style={{position:'sticky',top:0,zIndex:2,background:'var(--surface)',display:'flex',gap:6,padding:4,flexWrap:'wrap'}}>
      <select className="select" style={{width:'auto'}} aria-label={t('التظليل','Highlighter')} value={color} onChange={e=>setColor(e.target.value)}>
        <option value="">{t('تصفح · اختر لوناً للتظليل','Browse · select to highlight')}</option>
        <option value="#ffe000">{t('أصفر','Yellow')}</option><option value="#00db90">{t('أخضر','Green')}</option><option value="#fc5999">{t('وردي','Pink')}</option>
      </select>
      {color&&<button className="btn" type="button" onClick={()=>setColor('')}>{t('إنهاء التظليل','Finish highlighting')}</button>}
      {marks.length>0&&<button className="btn" type="button" onClick={()=>store(marks.slice(0,-1))}>{t('تراجع','Undo')}</button>}
      {failed&&<span role="alert">{t('لم يُحفظ التظليل','Highlight not saved')}</span>}
    </div>
    <div className="desk-overlay" style={{pointerEvents:color?'auto':'none',touchAction:color?'none':'auto',cursor:'crosshair'}}
      onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);origin.current=point(e)}}
      onPointerMove={e=>{if(origin.current&&e.isPrimary)setPreview(box(point(e)))}}
      onPointerCancel={reset}
      onPointerUp={e=>{if(!e.isPrimary)return;const r=box(point(e));if(r&&r.width>.2&&r.height>.1)store([...marks,r]);reset()}}>
      {(preview?[...marks,preview]:marks).map((r,i)=><div key={i} style={{position:'absolute',left:r.x+'%',top:r.y+'%',width:r.width+'%',height:r.height+'%',background:r.color,opacity:.36}}/>)}
    </div>
  </>;
}
