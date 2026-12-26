import {understood,extraAnswer} from './sanadIraqi.ts'
import {clean} from './sanadCommands.ts';
import {guides,type GuidePage} from './platformGuides.ts';
type Language='ar'|'en';
type Destination='topics'|'tools'|'offline'|'courses'|'chat'|'announcements'|'planning'|'library';
type Answer={text:string;target?:Destination;choices?:string[]};
const formulas=[
 [/توازي|متوازي|parallel/,'مقاومتين عالتوازي','Parallel resistors','R = R₁R₂ / (R₁ + R₂)','6 Ω ∥ 3 Ω = 2 Ω'],
 [/توالي|متسلسل|series/,'مقاومات التوالي','Series resistors','R = R₁ + R₂','6 Ω + 3 Ω = 9 Ω'],
 [/تردد القطع|تردد القص|cutoff/,'تردد القطع','RC cutoff','fc = 1 / (2πRC)','1 kΩ, 1 µF → ≈159 Hz'],
 [/ثابت الزمن|ثابت الوقت|time constant/,'ثابت الزمن','RC time constant','τ = RC','1 kΩ × 1 µF = 1 ms'],
 [/طاقه المكثف|الطاقه المخزونه|capacitor energy/,'طاقة المكثف','Capacitor energy','E = ½CV²','2 µF, 3 V → 9 µJ'],
 [/شحنه المكثف|شحنه كهربائيه|capacitor charge/,'شحنة المكثف','Capacitor charge','Q = CV','2 µF × 3 V = 6 µC'],
 [/القدره الكهربائيه|قدره المقاومه|الاستطاعه الكهربائيه|resistor power|electric power/,'قدرة المقاومة','Resistor power','P = V² / R','(6 V)² / 3 Ω = 12 W'],
 [/(?:قانون |^)اوم$|قانون اوم |\bohm'?s? law\b|(?:احسب|اطلع|اجد|حساب|شده) (?:شده )?التيار|تيار المقاومه|calculate (?:the )?current/,'قانون أوم','Ohm’s law','I = V / R','12 V / 6 Ω = 2 A']
] as const;

const ignore=new Set(clean('شلون شون اشلون كيف وين اين شنو هو هي اكدر اقدر اسوي اريد ممكن عندي عندك من في عن الي علي هاي لي يا بلكي الكه الگه القي اجد افتح استخدم طريقه اعرف علمني سند زين مال اشرح ليش وشلون اكتب ان او بهذا هذا بالبرنامج البرنامج المنصه احصل شغله شغلات how can i do where is the to my a in on what you me please').split(' '));
function words(q:string){
 const normalized=clean(q).replace(/بدون (?:انترنت|نت)|بلا نت|دون انترنت|اوف لاين|بلا انترنت|without internet/g,'اوفلاين')
 return [...new Set(normalized.split(' ').filter(w=>w.length>1&&!ignore.has(w)).map(w=>{
  const key=w.replace(/^(?:وال|بال|لل|ال)(?=.{3})/,'');
  const synonyms:Record<string,string>={احفظ:'حفظ',اخزن:'حفظ',انزل:'تنزيل',انزلها:'تنزيل',ابحث:'بحث',ادور:'بحث',اضيف:'اضافه',اغير:'تغيير',ابدل:'تبديل',محاضرات:'محاضره',ملفات:'ملف',رساله:'رسائل',باسوورد:'مرور',باسورد:'مرور',محادثه:'دردشه',اساتذه:'استاذ',مناقشه:'مناقشات',نجمه:'مفضله',اقرا:'قراءه',انترنت:'نت',lectures:'lecture'};
  return synonyms[key]||key;
 }))];
}
const routes:Partial<Record<GuidePage,Destination>>={offline:'offline',courses:'courses',chat:'chat',announcements:'announcements',schedule:'planning'};
function index(lang:Language){
 const seen=new Set<string>();
 return (Object.keys(guides) as GuidePage[]).filter(page=>page!=='admin').flatMap(page=>
  guides[page].steps.flatMap(step=>{
   if(step.en.startsWith('In Sanad, type')||step.en.startsWith('Choose In my lectures')||step.en.startsWith('Ask Sanad ')||seen.has(step[lang]))return [];
   seen.add(step[lang]);
   return [{page,text:step[lang],keys:new Set(words(step.ar+' '+step.en))}];
  }));
}
const cache:Partial<Record<Language,ReturnType<typeof index>>>={};
export function localAnswer(raw:string,lang:Language):Answer|undefined{
 const q=understood(raw),ar=lang==='ar';
 if(/^(?:وديني|افتح|روح|خذني|open|go to) /.test(q)||/^(شلونك|شلونج|كيف حالك|how are you|شنو اخبارك|شنو فاتني|شنو عندي|وين وقفت)/.test(q)||/باچر|باجر|غدا|tomorrow|اقرب امتحان|next exam/.test(q))return;
 const extra=extraAnswer(q,ar);if(extra)return extra;
 const formula=formulas.find(([pattern])=>pattern.test(q)) ??
  (/(فولتيه|جهد|voltage)/.test(q)&&/مقاومه|resistance/.test(q)&&/تيار|current/.test(q)?formulas[7]:undefined);
 if(formula){
  const [,a,b,equation,example]=formula;
  const tip=formula===formulas[7]?(ar?'حتى تطلع التيار بالأمبير اقسم الفولتية بالفولت على المقاومة بالأوم. ':'Divide volts by ohms for amperes. '):'';
  return {text:(ar?a:b)+' · '+tip+'⁦'+equation+'⁩ · '+(ar?'مثال ':'Example ')+'⁦'+example+'⁩ · '+(ar?'أدوات الطالب ← الدوائر والقوانين والرموز':'Student tools → Circuits, formulas & symbols'),target:'tools'};
 }

 if(/قانون|قوانين|\bformula\b|\blaw\b/.test(q)&&!/دفتر|سطور|داخل الملف/.test(q)){
  return {text:ar?'ما حدّدت قانون مطابق. تقصد واحد من هذني؟ أو اكتب اسم القانون والمعطيات.':'No exact formula match. Pick one or give its name and known quantities.',choices:ar?['قانون أوم','التوالي','التوازي','تردد القطع']:['Ohm law','Series','Parallel','Cutoff']};
 }
 if(!/(?:^| )(?:شلون|اشلون|شون|كيف|وين|اين|شنو|اشرح|علمني|طريقه|how|where|what)(?: |$)/.test(q))return;
 if(/^(وين|اين|where) /.test(q)&&!/الگه|الكه|اجد|احصل|find/.test(q))return;
 if(/كلمه (?:ال)?مرور|باسو?ورد|password/.test(q)&&!/رمز|تحقق|verification/.test(q))
  return {text:(ar?'إذا ظهرلك نموذج تغيير كلمة المرور، ':'If the password change form appears, ')+guides.password.steps.map(x=>x[lang]).join(' ')+' · '+guides.password.title[lang]};
 if(/مناقش|discussion/.test(q)&&!/بحث|ابحث|search|اضيف|ارفق/.test(q))
  return {text:ar?'من الدردشة اضغط «المناقشات الدراسية»، اختار المادة وافتح النقاش المثبّت أو الأرشيف.':'From chat choose Study discussions, pick a subject and open a pinned or archived topic.',target:'topics'};
 if(/تبديل الدراسه|ابدل الدراسه|من الصباحي للمسائي|من المسائي للصباحي|switch period/.test(q))
  return {text:ar?'احفظ شغلك أولاً. من القائمة الجانبية اضغط «تبديل الدراسة» واختار صباحي أو مسائي. المتصفح يتذكّر اختيارك.':'Save your work first. Choose Switch period in the sidebar, then Morning or Evening. This browser remembers your choice.'};
 const keys=words(q);
 if((keys.includes('اوفلاين')||keys.includes('offline'))&&keys.some(k=>['حفظ','محاضره','ملف','تنزيل','lecture','file'].includes(k))&&!/حذف|امسح|الغي|remove|delete/.test(q)){
  return {text:guides.offline.steps.slice(-3,-1).map(x=>x[lang]).join(' ')+' · '+guides.offline.title[lang],target:'offline'};
 }
 const docs=cache[lang]??=index(lang);
 const weights=keys.map(k=>Math.log((docs.length+1)/(1+docs.filter(d=>d.keys.has(k)).length)));
 const best=docs.map(d=>({...d,score:keys.reduce((sum,k,i)=>sum+(d.keys.has(k)?weights[i]:0),0)})).sort((a,b)=>b.score-a.score)[0];
 if(!best||(docs.filter(d=>keys.every(k=>d.keys.has(k))).length>1&&keys.length<2)||best.score<2.5||best.score<weights.reduce((a,b)=>a+b,0)*0.59){
  if(/^(وين|اين|where) /.test(q))return;
  return {text:ar?'ما لگيت شرح واضح بالدليل. حدّد اسم الأداة وشنو تريد تسوّي بيها. مثلاً':'No clear guide match. Which tool and task do you mean? Try',choices:ar?['شلون أحفظ محاضرة بدون نت؟','شلون أبدّل الدراسة؟','قانون أوم']:['How to save a lecture offline?','How to switch period?','Ohm law']};
 }
 return {text:best.text+' · '+guides[best.page].title[lang],target:routes[best.page]};
}
