import {clean} from './sanadCommands.ts';

const skip=new Set(clean('شنو شنوهو ما هو هي وين الكه الگه اجد اريد شلون عن من في علي داخل تعريف اشرح لي كم كيف هذا هاي يعني what is are how does the a i where find explain define of in and').split(' '));
const normalize=(word:string)=>word.replace(/^(?:وال|ال)(?=.{3})/,'');
export function lectureTerms(question:string){
 return [...new Set(clean(question).split(' ').filter(w=>w&&!skip.has(w)).map(normalize))];
}
export function passage(text:string,terms:string[]){
 if(!terms.length)return;
 const flat=text.replace(/\s+/gu,' ').trim();
 const tokens=[...flat.matchAll(/[\p{L}\p{M}\d٠-٩]+/gu)];
 let best:{score:number;quote:string}|undefined;
 const wanted=new Set(terms);
 const words=tokens.map(t=>normalize(clean(t[0])));
 for(let i=0;i<words.length;i++){
  if(!wanted.has(words[i]))continue;
  const nearby=words.slice(i,i+24);
  if(!terms.every(w=>nearby.includes(w)))continue;
  const span=Math.max(...terms.map(w=>nearby.indexOf(w)));
  const score=(terms.every((w,j)=>nearby[j]===w)?100:50)-span;
  if(best&&score<=best.score)continue;
  const start=tokens[Math.max(0,i-6)].index!;
  const end=tokens[i+span+30]?.index??flat.length;
  best={score,quote:(start?'…':'')+flat.slice(start,end).trim()+(end<flat.length?'…':'')};
  if(score===101-terms.length)break;
 }
 return best;
}
