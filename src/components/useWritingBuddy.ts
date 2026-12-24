import {registerWords,rankedWords,learnSubmitted} from '../lib/sanadWordMemory';
import {useEffect,useState} from 'react';
import {wordSuggestion} from '../lib/sanadWords';
type Field=HTMLInputElement|HTMLTextAreaElement;
type Dock={field:Field;origin?:{x:number;y:number};beat:number;x:number;y:number;look:number;below:boolean;host:Element;hint:ReturnType<typeof wordSuggestion>;left:boolean};
const marked='input[type="search"][data-sanad-field],textarea[data-sanad-field="chat"]';
export function useWritingBuddy(user:string,words:string[]){
 const [dock,set]=useState<Dock>();
 useEffect(()=>{
   const release=registerWords(user,words);
   let vocabulary=rankedWords(user,words);
   let beat=0;
   let origin:Dock['origin'];
   let edited:EventTarget|null=null;
   function edit(e:Event){
     if(e.target instanceof Element && e.target.matches(marked)){
       beat++;
       if(e.target instanceof HTMLInputElement)edited=e.target;
     }
   }
   function blur(e:Event){
     if(e.target===edited && edited instanceof HTMLInputElement && edited.matches(marked)){
       learnSubmitted(edited.value,user);
       edited=null;
     }
   }
   function focus(e:Event){
     if(!(e.target instanceof Element && e.target.matches(marked)))return;
     vocabulary=rankedWords(user,words);
     const rect=document.querySelector('.sanadBuddy')?.getBoundingClientRect();
     origin=rect?.width?{x:rect.left,y:rect.top}:undefined;
     beat=0;
   }
   document.addEventListener('focusin',focus);
   document.addEventListener('input',edit);
   document.addEventListener('focusout',blur);
   let frame=0, composing=false;
   const ctx=document.createElement('canvas').getContext('2d');
   const view=window.visualViewport;
   function layout(){
     const field=document.activeElement;
     if(!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) ||
       !field.matches(marked) || field.readOnly || field.disabled || field.closest('[inert]') || document.hidden){
       set(undefined);return;
     }
     const box=field.getBoundingClientRect();
     const top=view?.offsetTop??0, bottom=top+(view?.height??innerHeight);
     const min=view?.offsetLeft??0, max=min+(view?.width??innerWidth);
     if(!box.width || box.right<min || box.left>max || box.bottom<top || box.top>bottom){set(undefined);return}
     const below=box.top-top<57;
     if(below && bottom-box.bottom<57){set(undefined);return}
     const at=field.selectionStart??field.value.length;
     const style=getComputedStyle(field);
     if(ctx)ctx.font=style.font;
     const line=field.value.slice(0,at).split('\n').pop()||'';
     const width=ctx?.measureText(line).width??0;
     const rtl=style.direction==='rtl';
     const pos=field instanceof HTMLTextAreaElement && width>box.width?width%box.width:width;
     const caret=(rtl?box.right-12-pos:box.left+12+pos)-field.scrollLeft;
     // Follow the insertion point on either writing direction, leaving room for the hint.
     const cursor=Math.max(box.left,Math.min(box.right,caret));
     const x=Math.max(min+6,Math.min(max-54,cursor+(rtl?8:-56)));
     const left=x+48+Math.min(156,(max-min)*.45)<=max-4;
     const y=below?box.bottom+2:box.top-53;
     const hint=!composing && field.selectionEnd===at ? wordSuggestion(field.value,at,vocabulary):undefined;
     set({field,x,y,below,left,origin,beat,host:field.closest('dialog[open]')??document.body,
       look:Math.max(-.52,Math.min(.52,(caret-x-24)/Math.max(84,box.width*.72))),hint});
   }
   function queue(){cancelAnimationFrame(frame);frame=requestAnimationFrame(layout)}
   function start(){composing=true;queue()}
   function end(){composing=false;queue()}
   const events=['focusin','focusout','input','selectionchange','scroll','visibilitychange','reset'];
   events.forEach(e=>document.addEventListener(e,queue,true));
   document.addEventListener('compositionstart',start);
   document.addEventListener('compositionend',end);
   window.addEventListener('resize',queue);
   view?.addEventListener('resize',queue);
   view?.addEventListener('scroll',queue);
   const observer=new MutationObserver(()=>{if(document.activeElement?.matches(marked))queue();else if(document.activeElement===document.body)set(undefined)});
   observer.observe(document.body,{childList:true,subtree:true});
   queue();
   return ()=>{
     release();
     document.removeEventListener('focusin',focus);
     document.removeEventListener('input',edit);
     document.removeEventListener('focusout',blur);
     observer.disconnect();cancelAnimationFrame(frame);
     events.forEach(e=>document.removeEventListener(e,queue,true));
     document.removeEventListener('compositionstart',start);
     document.removeEventListener('compositionend',end);
     window.removeEventListener('resize',queue);
     view?.removeEventListener('resize',queue);
     view?.removeEventListener('scroll',queue);
   }
 },[words,user]);
 return dock;
}
export function acceptWord({field,hint}:Dock){
 if(!hint || document.activeElement!==field || field.readOnly || field.disabled ||
    field.selectionStart!==hint.end || field.selectionEnd!==hint.end ||
    field.value.slice(hint.start,hint.end)!==hint.word)return;
 const next=field.value.slice(0,hint.start)+hint.value+field.value.slice(hint.end);
 if(field.maxLength>=0 && next.length>field.maxLength)return;
 const prototype=field instanceof HTMLInputElement?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;
 Object.getOwnPropertyDescriptor(prototype,'value')?.set?.call(field,next);
 const pos=hint.start+hint.value.length;
 field.setSelectionRange(pos,pos);
 field.dispatchEvent(new Event('input',{bubbles:true}));
}
