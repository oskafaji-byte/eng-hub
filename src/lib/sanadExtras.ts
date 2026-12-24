import type { Material, Subject } from '../types';
import { clean } from './sanadCommands';
import { periodKey } from './period';
import { karbalaDay } from './karbalaTime';
export const memoryKey = (user: string) => periodKey('enghub-sanad-memory:' + user);
export function countsFor(user: string): Record<string, number> | null {
  try {
    const raw = localStorage.getItem(memoryKey(user));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
export function rememberSubject(user: string, id: string) {
  const counts = countsFor(user);
  if (!counts || !id) return;
  counts[id] = (Number(counts[id]) || 0) + 1;
  try {
    localStorage.setItem(memoryKey(user), JSON.stringify(counts));
  } catch {}
}
export function suggest(
  input: string,
  subjects: Subject[],
  items: Material[],
  counts: Record<string, number> | null,
) {
  const q = clean(input)
    .replace(/^(وديني|افتح|روح|اريد|open)\s+/, '')
    .replace(/^(على |الي |ماده |لل|ال)+/, '');
  const match = (s: string) => clean(s || '').includes(q);
  const courses = subjects
    .filter((s) => (q.length >= 2 ? [s.nameAr, s.nameEn, s.code].some(match) : !input && counts?.[s.id]))
    .sort((a, b) => (counts?.[b.id] || 0) - (counts?.[a.id] || 0))
    .slice(0, 3);
  const allowed = new Set(subjects.map((s) => s.id));
  const files =
    q.length < 2 ? [] : items.filter((m) => allowed.has(m.subjectId) && match(m.title)).slice(0, 3);
  if (q.length >= 2 && courses.length === 1)
    for (const m of items) {
      if (files.length >= 3) break;
      if (m.subjectId === courses[0].id && !files.includes(m)) files.push(m);
    }
  return { courses, files };
}
export function challenge(date = karbalaDay(Date.now())) {
  const day = Math.floor(Date.parse(date) / 86400000);
  const a = 2 + (day % 8),
    b = 2 + (Math.floor(day / 8) % 7);
  const bank: [string, string, number, string][] = [
    [
      `جهد ${a * b} فولت ومقاومة ${b} أوم. شكد التيار بالأمبير؟`,
      `${a * b} V across ${b} Ω. Current in A?`,
      a,
      'I = V / R',
    ],
    [`شنو مشتقة ${a}x² عند x = ${b}؟`, `Derivative of ${a}x² at x = ${b}?`, 2 * a * b, '2ax'],
    [
      `مقاومتان ${a} و${b} أوم على التوالي. شكد المجموع؟`,
      `${a} and ${b} Ω in series. Total Ω?`,
      a + b,
      'R = R₁ + R₂',
    ],
    [`حوّل ${b} كيلو أوم إلى أوم.`, `Convert ${b} kΩ to Ω.`, b * 1000, '1 kΩ = 1000 Ω'],
    [
      `قوة ${a * b} نيوتن على كتلة ${a} كغم. شكد التسارع بالمتر لكل ثانية مربعة؟`,
      `Net force ${a * b} N on ${a} kg. Acceleration in m/s²?`,
      b,
      'a = F / m',
    ],
    [
      `جهد ${a} فولت وتيار مستمر ${b} أمبير. شكد القدرة بالواط؟`,
      `${a} V at ${b} A DC. Power in W?`,
      a * b,
      'P = VI',
    ],
    [`إذا x + ${a} = ${a + b}، شكد x؟`, `Solve x + ${a} = ${a + b}.`, b, 'x = ' + (a + b) + ' − ' + a],
  ];
  const [ar, en, answer, hint] = bank[day % bank.length];
  const choices = [answer + 1, answer >= 10 ? answer - 2 : answer + 3];
  choices.splice((day + Math.floor(day / 3)) % 3, 0, answer);
  return { ar, en, answer, hint, choices, date };
}
export function dailyProgress(user: string, solved?: string) {
  const key = periodKey('enghub-sanad-daily:' + user);
  let record = { last: '', total: 0, streak: 0, best: 0 };
  try {
    const stored = JSON.parse(localStorage.getItem(key) || 'null');
    if (
      stored &&
      typeof stored.last === 'string' &&
      [stored.total, stored.streak, stored.best].every(Number.isSafeInteger)
    )
      record = stored;
    if (solved && record.last < solved) {
      const streak = Date.parse(solved) - Date.parse(record.last) === 86400000 ? record.streak + 1 : 1;
      record = { last: solved, total: record.total + 1, streak, best: Math.max(record.best, streak) };
      localStorage.setItem(key, JSON.stringify(record));
    }
    return record;
  } catch {
    return null;
  }
}
