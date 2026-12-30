import {clean} from './sanadCommands.ts';

const skip=new Set(clean('احسب شمعني شنهي شون اگدر اكدر تعريف فهمني حباب عيني يمعود احجيلي اشرحلي سالفه شنو شنوهو ما هو هي وين الكه الگه الكا الكاه الگيه الگاه الكي الكيه الگى القى الكة تلكه ابحث دور عنلي اجد اريد اشرحلي شنوهي ممكن تكدر احصل بخصوص موضوع معني بالتفصيل فضلا رجاء please tell me شلون عن من في علي داخل تعريف اشرح لي كم كيف هذا هاي يعني what is are how does the a i where search for find explain define of in and').split(' '));
const equivalents=new Map<string,string>();
for(const group of [
 'عظمه عظم bone','نسيج tissue','عضله muscle','دم blood','قلب heart','عصب nerve','اشاره signal',
 'ممانعه impedance','محاثه inductance','محول transformer','دايود ثنايي diode','ترانزستور transistor',
 'انضغاط compression','قص shear','لزوجة لزوجه viscosity','توصيل conduction','كسر fracture',
 'قانون law','اوم ohm ohms','نيوتن newton','تيار current','جهد فولتيه voltage','مقاومه resistance',
 'مكثف متسعه capacitor','سعه capacitance','توازي parallel','توالي series','قدره power','طاقه energy',
 'شحنه charge','تردد frequency','حراره heat','انتقال transfer','قوه force','كتله mass','سرعه speed',
 'تسارع تعجيل acceleration','ضغط pressure','اجهاد stress','انفعال strain','كثافه density',
 'مهندس engineer','انحناء bending','شد tension','صلاده hardness','مرونه elasticity','معامل modulus','يونغ يونك يونگ young','احتكاك friction','عزم torque','دائره circuit','خلية خليه cell','مشتقه derivative','مواد materials','اشتقاق differentiation','تكامل integration','لابلاس laplace','مصفوفه matrix'
]){
 const names=group.split(' ');
 for(const name of names)equivalents.set(name,names[0]);
}
const canonical=(key:string)=>equivalents.get(key)??key;
const normalize=(word:string)=>word.replace(/^(?:وال|بال|ال)(?=.{3})/,'');
export function lectureRequest(raw:string){
 const q=clean(raw);
 const marker=/(?:^| )(?:بمحاضراتي|(?:في|من|داخل) محاضراتي|in my lectures)(?= |$)/;
 if(!marker.test(q)){
  const direct=q.match(/^(?:ابحث عن|دورلي علي|دور علي|search for) (.+)$/);
  return direct?.[1];
 }
 return q.replace(marker,' ').trim();
}
export function lectureTerms(question:string){
 return [...new Set(clean(question.replace(/['’]s\b/gi,'')).split(' ').filter(w=>w&&!skip.has(w)).map(normalize))];
}
export function passage(text:string,terms:string[]){
 if(!terms.length)return;
 terms=[...new Set(terms.map(canonical))];
 const flat=text.replace(/\s+/gu,' ').trim();
 const tokens=[...flat.matchAll(/[\p{L}\p{M}\d٠-٩]+/gu)];
 let best:{score:number;quote:string;related:boolean}|undefined;
 const wanted=new Set(terms);
 const words=tokens.map(t=>canonical(normalize(clean(t[0]))));
 for(let i=0;i<words.length;i++){
  if(!wanted.has(words[i]))continue;
  const nearby=words.slice(i,i+24);
  const positions=terms.map(w=>nearby.indexOf(w)).filter(n=>n>=0);
  const related=positions.length<terms.length;
  if(related&&(positions.length<2||positions.length*3<terms.length*2))continue;
  const span=Math.max(...positions);
  const score=related?positions.length/terms.length*20-span/24:(terms.every((w,j)=>nearby[j]===w)?100:50)-span;
  if(best&&score<=best.score)continue;
  const start=tokens[Math.max(0,i-6)].index!;
  const end=tokens[i+span+30]?.index??flat.length;
  best={score,related,quote:(start?'…':'')+flat.slice(start,end).trim()+(end<flat.length?'…':'')};
  if(score===101-terms.length)break;
 }
 return best;
}
