import {BrandMark} from './BrandMark';
import {useRef} from 'react';
import {createPortal} from 'react-dom';
import type {Lang} from '../types';

export function PlatformName({lang,name}:{lang:Lang;name:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const ar=lang==='ar';
 const title=ar?'معنى اسم المنصة':'About the name';
 return <>
  <button type="button" aria-haspopup="dialog" title={title} onClick={()=>dialog.current?.showModal()}
   style={{font:'inherit',color:'inherit',background:'transparent',padding:0,border:0,cursor:'pointer',lineHeight:1.8,whiteSpace:'nowrap'}}>{name}</button>
  {createPortal(<dialog ref={dialog} dir={ar?'rtl':'ltr'} aria-label={title}
   style={{width:'min(92vw, 540px)',maxHeight:'85dvh',padding:'22px',border:0,borderRadius:20,background:'var(--surface)',color:'var(--text)',textAlign:'center',boxShadow:'0 12px 80px #09173055'}}>
   <BrandMark size={96}/>
   <h2 style={{margin:0}}>{name}</h2>
   <p>{ar?'أخذنا اسم المنصة من قول الله تعالى في سورة المجادلة، الآية ١١.':'Our name means “those given knowledge”, from Surah Al-Mujadilah, verse 11.'}</p>
   <blockquote dir="rtl" lang="ar" style={{margin:'12px 0',padding:'12px',background:'var(--success-soft)',color:'var(--text)',borderRadius:14,lineHeight:2.2,fontSize:'1.18rem'}}>
   ﴿يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا قِيلَ لَكُمْ تَفَسَّحُوا فِي الْمَجَالِسِ فَافْسَحُوا يَفْسَحِ اللَّهُ لَكُمْ وَإِذَا قِيلَ انْشُزُوا فَانْشُزُوا يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنْكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ وَاللَّهُ بِمَا تَعْمَلُونَ خَبِيرٌ﴾
   </blockquote>
   <p>{ar?'أنشأنا هذه المنصة لتيسير طلب العلم وخدمة الطلبة مجاناً، هديةً إلى صاحب العصر والزمان، الإمام المهدي عجّل الله تعالى فرجه الشريف.':'We built this free platform to help students learn. We dedicate it to Imam Al-Mahdi, may God hasten his reappearance.'}</p>
   <button type="button" className="btn" onClick={()=>dialog.current?.close()}>{ar?'إغلاق':'Close'}</button>
  </dialog>,document.body)}
 </>
}
