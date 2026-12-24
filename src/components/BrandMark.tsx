import './brand-mark.css';
export function BrandMark({size=44}:{size?:number}){
 return <span aria-hidden="true" className="ilmMark" style={{width:size,height:size}}
  onPointerDown={e=>{
   if(e.pointerType==='mouse')return;
   e.currentTarget.setPointerCapture(e.pointerId);
   e.currentTarget.dataset.pressed='true';
  }}
  onLostPointerCapture={e=>{delete e.currentTarget.dataset.pressed}}
  onPointerMove={e=>{
   if(e.pointerType==='touch')return;
   const el=e.currentTarget,r=el.getBoundingClientRect();
   el.style.setProperty('--pitch',(0.5-(e.clientY-r.top)/r.height)*28+'deg');
   el.style.setProperty('--yaw',((e.clientX-r.left)/r.width-0.5)*32+'deg');
  }}>
   <span>{['base','book','steps','star'].map(id=>
    <img key={id} draggable={false} src={'/icon.svg#'+id} alt=""/>)}</span>
 </span>
}
