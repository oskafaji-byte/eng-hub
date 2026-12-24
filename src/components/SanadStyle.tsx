import {useStyle} from '../lib/sanadStyle';
import type {Lang} from '../types';
export function SanadStyle({user,lang}:{user:string;lang:Lang}){
 const {style,update,failed}=useStyle(user);
 const t=(a:string,b:string)=>lang==='ar'?a:b;
 return <div className="sanadChips">
   <label>{t('لوني','Color')} <select value={style.color} onChange={e=>update({color:Number(e.target.value)})}>
   {['💜','💙','💚','🧡'].map((v,i)=><option key={v} value={i}>{v} {t(['بنفسجي','أزرق','أخضر','برتقالي'][i],['Violet','Blue','Green','Orange'][i])}</option>)}</select></label>
   <label>{t('لبسي','Style')} <select value={style.outfit} onChange={e=>update({outfit:e.target.value as typeof style.outfit})}>
     <option value="classic">{t('عادي','Classic')}</option><option value="bow">{t('ربطة','Bow tie')}</option><option value="glasses">{t('نظّارة','Glasses')}</option>
   </select></label>
   {(['quiet','auto','tips'] as const).map((id,i)=><button key={id} type="button" className="btn" aria-pressed={style[id]} onClick={()=>update({[id]:!style[id]})}>
    {t(['هدوء','هدوء الامتحان','تلميحات الأزرار'][i],['Quiet','Exam quiet','Button tips'][i])} {style[id]?'✓':'–'}
   </button>)}
   {failed&&<span role="alert">{t('تعذّر الحفظ على الجهاز','Local storage unavailable')}</span>}
 </div>
}