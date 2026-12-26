import {clean} from './sanadCommands.ts';

export const chatFilters={box:'#سؤال',contributions:'#مساهمة',ideas:'#مقترح',groups:'#مذاكرة'};
export type FilterName=keyof typeof chatFilters;
export function isChatFilter(name:string):name is FilterName{
 return Object.prototype.hasOwnProperty.call(chatFilters,name);
}
export type Access={chat:boolean;filters:boolean;topics:boolean;desk:boolean;advanced:boolean;admin:boolean};
const entries=[
 ['box','صندوق الأسئلة · الدردشة','Question box · Chat','الأسئلة|اسئله|اسأله|اسئلة الطلاب|سؤال|questions|question|ask students'],
 ['cards','أسئلة المراجعة · حقيبة الامتحان','Review questions · Exam pack','الأسئلة|اسأله|سؤال|مراجعة|مراجعة متباعدة|بطاقات المراجعة|questions|question|spaced review'],
 ['challenge','أسئلة تحدّي اليوم','Daily challenge questions','الأسئلة|اسأله|سؤال|تحدي اليوم|تحدي|questions|question|daily challenge'],
 ['mistakes','دفتر أخطائي','My mistakes','الأخطاء|اخطائي|أسئلة أخطأت بها|mistakes'],
 ['contributions','مكتبة الطلاب · الدردشة','Student library · Chat','المكتبة|مساهمات|library|contributions'],
 ['ideas','مقترحات · الدردشة','Suggestions · Chat','اقتراحات|مقترحات|ideas|suggestions'],
 ['groups','مجموعات مذاكرة','Study groups','المجموعات|مجموعات الدراسة|groups'],
 ['library','البحث والمفضلة','Search & favorites','المكتبة|مكتبة المحاضرات|البحث|المفضلة|البحث داخل الملف|library|search|favorites'],
 ['topics','المناقشات الدراسية','Study discussions','المناقشات|نقاشات المواد|discussions'],
 ['chat','الدردشة العامة','Program chat','دردشة|شات|chat'],
 ['planning','الجدول والقاعات','Timetable and rooms','الجدول|القاعات|جدول المحاضرات|جدول الامتحانات|timetable|rooms|schedule'],
 ['announcements','التبليغات الرسمية','Official notices','الاعلانات|تبليغات|notices|announcements'],
 ['offline','المحفوظة أوفلاين','Saved offline','اوفلاين|محفوظاتي|التنزيلات|المحفوظات|offline|downloads'],
 ['courses','المحاضرات والمواد','Lectures and subjects','المحاضرات|المواد|courses|lectures'],
 ['day','يومي','My day','خطة اليوم|study today'],
 ['catchup','شنو فاتني؟','What did I miss?','فاتني'],
 ['review','حقيبة الامتحان','Exam pack','الحقيبة|ليلة الامتحان|exam night'],
 ['tools','أدوات الطالب','Student tools','الادوات|tools'],
 ['study','مسار الدراسة','Study plan','المسار'],
 ['admin','إدارة المنصة','Platform administration','الادارة|admin']
] as const;
export type Section=typeof entries[number][0];
function phrase(text:string){
 return clean(text).replace(/اسئله|اساله|اسايله/g,'اسئله').replace(/(^| )ال(?=.{3})/g,'$1');
}
const catalog=entries.map(([id,ar,en,extra])=>({id,ar,en,keys:[ar.split(' · ')[0],en.split(' · ')[0],...extra.split('|')].map(phrase)}));
export function sectionMatches(raw:string,access:Access,typing=false){
 const q=phrase(clean(raw).replace(/^(?:وديني|وديني علي|خذني|افتحلي|افتح|روح|وين الكه|وين الگه|وين|اريد|ابحث عن|open|go to|where is|search for) (?:علي |الي |قسم |the )?/,'').replace(/^لل/,'ال'));
 if(!q)return [];
 const visible=catalog.filter(({id})=>{
  if(isChatFilter(id))return access.chat&&access.filters;
  if(id==='chat')return access.chat;
  if(id==='topics')return access.topics;
  if(id==='study')return access.advanced;
  if(id==='admin')return access.admin;
  if(['cards','mistakes','library','day','catchup','tools','review'].includes(id))return access.desk;
  return true;
 });
 const exact=visible.filter(x=>x.keys.includes(q));
 if(exact.length||!typing||q.length<3)return exact;
 return visible.filter(x=>x.keys.some(k=>k.startsWith(q))).slice(0,4);
}
