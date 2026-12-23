// Pure, offline suggestions. No user history or remote requests.
const corrections: Record<string,string> = {
  الرياضايات:'الرياضيات', الرياظيات:'الرياضيات', رياظيات:'رياضيات', المحاظرة:'المحاضرة',
  محاظرة:'محاضرة', محاظره:'محاضرة', محاظرات:'محاضرات', المحاظرات:'المحاضرات',
  الامتحن:'الامتحان', امتحنات:'امتحانات', امتحاناتت:'امتحانات', جدولل:'جدول',
  الفيزيا:'الفيزياء', الكيميا:'الكيمياء', الملخصص:'الملخص', سوأل:'سؤال', شكراا:'شكراً',
  للرياضايات:'للرياضيات', محاضرهه:'محاضرة', lectuer:'lecture', exma:'exam', mathemtics:'mathematics'
};
const normalize=(word:string)=>word.toLowerCase().replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065fـ]/g,'');
export function wordSuggestion(text:string,at:number,words:string[]){
  const word=text.slice(0,at).match(/(?:^|\s)(\p{L}[\p{L}\p{M}]{1,31})$/u)?.[1];
  if(!word || /[\p{L}\p{M}\d@._/]/u.test(text.charAt(at)))return;
  const key=normalize(word);
  const correction=Object.hasOwn(corrections,key)?corrections[key]:undefined;
  const value=correction ?? (key.length>=3 && !words.some(w=>normalize(w)===key)
    ? words.find(w=>normalize(w).startsWith(key)):undefined);
  if(!value || word===value)return;
  return {word,value,start:at-word.length,end:at};
}
