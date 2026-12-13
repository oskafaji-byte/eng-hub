import type { Lang, Subject } from '../types';

type TimetableSubject = { stage: number; subject: string; subject_id?: string | null };

export const timetableSubjectKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export function findTimetableSubject(lesson: TimetableSubject, subjects: Subject[]) {
  if (lesson.subject_id) return subjects.find(subject => subject.id === lesson.subject_id);
  const name = timetableSubjectKey(lesson.subject);
  const matches = subjects.filter(subject => subject.stage === lesson.stage &&
    [subject.nameAr, subject.nameEn, subject.code].some(value => timetableSubjectKey(value) === name));
  return matches.length === 1 ? matches[0] : undefined;
}

export function timetableSubjectTitle(subject: Subject, lang: Lang) {
  return lang === 'ar' ? subject.nameAr || subject.nameEn : subject.nameEn || subject.nameAr;
}
