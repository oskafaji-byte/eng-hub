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
