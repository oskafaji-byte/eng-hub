import type { Subject, Material } from '../types';
export function clean(s: string) {
  return s
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u064b-\u065fـ]/g, '')
    .replace(/[٠-٩]/g, (x) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)))
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim();
}
function near(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length < b.length) return near(b, a);
  let i = 0;
  while (i < b.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + (a.length === b.length ? 1 : 0));
}
const stripped = (s: string) => s.replace(/^(?:لل|ال)/, '');
export function findCourses(q: string, subjects: Subject[]) {
  const words = clean(q).split(' ').map(stripped);
  const ranked = subjects.map((s) => {
    const score = Math.max(
      ...[s.nameAr, s.nameEn, s.code].map((name) => {
        const tokens = clean(name || '')
          .split(' ')
          .map(stripped)
          .filter(Boolean);
        if (!tokens.length) return 0;
        if (tokens.every((w) => words.includes(w))) return 20 + tokens.length;
        if (tokens.every((w) => words.some((v) => near(w, v)))) return 10 + tokens.length;
        return tokens.some((w) => w.length >= 4 && words.includes(w)) ? 1 : 0;
      }),
    );
    return { s, score };
  });
  const best = Math.max(0, ...ranked.map((r) => r.score));
  return ranked.filter((r) => best && r.score === best).map((r) => r.s);
}
export function lectureNumber(q: string) {
  const s = clean(q);
  const number = s.match(/(?:محاضره|lecture|م)\s*(?:رقم\s*)?(\d+)\b/);
  if (number) return Number(number[1]);
  if (!/محاضره|lecture/.test(s)) return 0;
  return (
    1 +
    [
      'الاولي',
      'الثانيه',
      'الثالثه',
      'الرابعه',
      'الخامسه',
      'السادسه',
      'السابعه',
      'الثامنه',
      'التاسعه',
      'العاشره',
    ].findIndex((w) => s.split(' ').includes(clean(w)))
  );
}
export function matchingLectures(n: number, items: Material[]) {
  return items.filter((m) => {
    const name = clean(m.title);
    return (
      lectureNumber(name) === n ||
      name.split(' ').includes(String(n)) ||
      new RegExp('(?:lec|مح|م|ع)0*' + n + '(?![0-9])').test(name)
    );
  });
}
export function minutes(q: string) {
  const s = clean(q);
  if (!/موقت|مؤقت|تايمر|timer|تركيز/.test(s)) return 0;
  const n = Number(s.match(/\d+/)?.[0]);
  return /ربع ساعه/.test(s)
    ? 15
    : /نص ساعه|نصف ساعه/.test(s)
      ? 30
      : /ثلث ساعه/.test(s)
        ? 20
        : /ساعه/.test(s)
          ? (n || 1) * 60
          : n || 25;
}

// Only fixed category keys and numeric choices are saved, never chat text.
const decks = new Map<string, number[]>();
export function nextLine(category:string, lines:string[]) {
  if (lines.length < 2) return lines[0] ?? '';
  const key = 'enghub-sanad-lines-v1:' + category + ':' + lines.length;
  let used = decks.get(key);
  if (!used) {
    used = [];
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(saved) && saved.length <= lines.length && new Set(saved).size === saved.length &&
          saved.every(i=>Number.isInteger(i) && i>=0 && i<lines.length)) used=saved;
    } catch { /* In-memory rotation still works. */ }
  }
  const last = used[used.length-1];
  if (used.length === lines.length) used = [];
  const choices = lines.map((_,i)=>i).filter(i=>i!==last && !used.includes(i));
  const selected = choices[Math.floor(Math.random()*choices.length)];
  used.push(selected);
  decks.set(key,used);
  try { localStorage.setItem(key,JSON.stringify(used)); } catch { /* Optional. */ }
  return lines[selected];
}

const banter:[RegExp,string[]][]=[
[/^(?:ها |يمعود )?دبرتها? لو لا$/,['أدبّرها وياك، بس گلي شنو المطلوب؟','آني حاضر، إنت بس سمّ المادة وخلي الباقي عليه!',"ها، شنو اللي تريد ندبّره سوه؟","دبّرلي اسم المادة وآني أدبّرلك الباقي!"]],
[/شغلتك تعبانه|شبيك تعبان|هاي شبيك/,['ههههه الظاهر شغلتي تعبانة، أحتاج استكان چاي وتحديث!','آني زين، بس الگبعة ضاغطة عالأسلاك ههههه',"ها شبيّه؟ چنّي نسيت أشحن گبعتي!","يمعود آني بخير، بس أريدلي فد استراحة."]],
[/^(?:ها |يمعود )?وين (?:صرت|رحت|مختفي)$/,['هنا يم النوتة، چنت أرتّب أفكاري!','آني يمّك، بس صغرت روحي حتى ما أغطي المحاضرة!',"موجود يمعود، عيني عالشاشة!","هنا، بس چنت صافن بالمحاضرات."]],
[/^(?:ها )?تجي لو اروح$/,['جاي جاي! بس خل أعدّل گبعتي.','تعال نروح سوا، وين تريد توصل؟',"لا تروح، آني جاي وياك!","دقيقة ألبس گبعتي وألحقك!"]],
[/^(?:ها )?(?:وين تريد توصل|وين رايح)$/,['للنجاح وياك، بس إنت دلّيني عالطريق!','لأقرب استكان چاي، ومنّه للمحاضرة!',"وين ما تودّيني، بس لا للامتحان بلا مراجعة!","للصفحة الأخيرة، وبعدين نرتاح."]],
[/^(?:ها )?(?:دفضه|دفضها|دفضه عاد|دفضها عاد)$/,['حاضر، رجعنا للجد! شنو نفتح؟',"تدلّل، خلّ نرجع لدراستنا.","على راسي، هسّه نبلّش.","صار يمعود، شنو تريد نفتح؟"]],
[/^(?:ها )?(?:احسنت|كفو|عفيه|بطل|عاشت ايدك)$/,['عاشت أيامك! هسّه گبعتي ما تسعني من الفرحة.','الكفو إنت، آني بس أدلّيك عالطريق!',"تسلملي، هذا من ذوقك!","عاشت إيدك إنت، خوش فريق صرنا!","فدوة لهالحچي الحلو!"]]
]
export function sanadBanter(raw:string,index?:number){
 const q=clean(raw).replace(/( ه{2,}| يمعود)+$/,'').trim()
 const group=banter.findIndex(([test])=>test.test(q))
 if(group<0)return
 const pool=banter[group][1]
 return index===undefined ? nextLine('banter'+group,pool) : pool[index%pool.length]
}
