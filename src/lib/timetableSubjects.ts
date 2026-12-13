import type { Lang, Subject } from '../types';

type TimetableSubject = { id: string; stage: number; subject: string; subject_id?: string | null };

// These classes predate the subject rename and retain its original timetable text.
const legacyDynamicsLessons = new Set([
  '842527f3-2e7e-4e4c-8dc7-094e0fd065b3',
  'cdb78b30-bdd5-44bc-b23d-bc3b42608ae8',
]);
const dynamicsSubjectId = '09c1925e-ff76-4fa8-8ab8-25756ae1ef87';

export const timetableSubjectKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export function findTimetableSubject(lesson: TimetableSubject, subjects: Subject[]) {
  if (lesson.subject_id) return subjects.find(subject => subject.id === lesson.subject_id);
  const name = timetableSubjectKey(lesson.subject);
  if (lesson.stage === 2 && legacyDynamicsLessons.has(lesson.id) && name === 'الميكانيك الهندسي : الداينمك') {
    return subjects.find(subject => subject.id === dynamicsSubjectId);
  }
  const matches = subjects.filter(subject => subject.stage === lesson.stage &&
    [subject.nameAr, subject.nameEn, subject.code].some(value => timetableSubjectKey(value) === name));
  return matches.length === 1 ? matches[0] : undefined;
}

export function timetableSubjectTitle(subject: Subject, lang: Lang) {
  return lang === 'ar' ? subject.nameAr || subject.nameEn : subject.nameEn || subject.nameAr;
}
