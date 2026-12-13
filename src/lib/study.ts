import type { Announcement, Material, Subject } from '../types';

export type StudyLesson = {
  id: string;
  stage: number;
  weekday: number;
  subject: string;
  room: string;
  kind: 'lecture' | 'lab' | 'tutorial' | 'exam';
  starts_at: string;
  ends_at: string;
  exam_date: string | null;
};

export type StudyQuestion = { prompt: string; choices: string[]; answer: number | null; image?: string };
export type StudyGeneratedChoices = { choices: string[]; answer: number };
export type StudyGuide = {
  id: string;
  lesson_id: string;
  title: string;
  material_id: string;
  source_url: string;
  source_page: number;
  question: StudyQuestion;
  feedback: string;
  revision: string;
  position: number;
  legacy_source?: string | null;
  legacy_revision?: string | null;
};

export type StudyWeek = { lessons: StudyLesson[]; guides: StudyGuide[] };

export function readStudyData<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback; }
  catch { return fallback; }
}

export function saveStudyData<T>(key: string, data: T) {
  try { localStorage.setItem(key, JSON.stringify(data)); return true; }
  catch { return false; }
}

export type StudyReviewFlag = { revision: string; marked: boolean; missed: boolean };

export function studyPracticeKeys(storageKey: string, guide: StudyGuide) {
  const key = `${storageKey}:exercise:${guide.id}:${guide.revision}`;
  const legacy = guide.legacy_source && guide.legacy_revision === guide.revision;
  return {
    key,
    previousKey: legacy ? `${storageKey}:exercise:${guide.legacy_source}:${guide.revision}` : key,
    previousSlot: legacy ? 'retry' as const : 'first' as const,
  };
}

export function readStudyChoice({ key, previousKey, previousSlot }: ReturnType<typeof studyPracticeKeys>) {
  const previous = readStudyData<{ first: number | null; retry: number | null }>(previousKey, { first: null, retry: null });
  return readStudyData<{ value: number | null }>(`${key}:choice`, { value: previous[previousSlot] }).value;
}

export function studyReviewFlag(storageKey: string, guide: StudyGuide, saved?: StudyReviewFlag): StudyReviewFlag {
  if (saved?.revision === guide.revision) return saved;
  const keys = studyPracticeKeys(storageKey, guide);
  const choice = readStudyChoice(keys);
  const generated = guide.question.choices.length === 0
    ? readStudyData<StudyGeneratedChoices | null>(`${keys.key}:generated-choices`, null) : null;
  const answer = generated?.answer ?? guide.question.answer;
  return { revision: guide.revision, marked: false,
    missed: Number.isInteger(choice) && Number.isInteger(answer) && choice !== answer };
}

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Baghdad', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function upcomingStudyLessons(lessons: StudyLesson[], days?: number[], now = new Date()) {
  const parts = Object.fromEntries(clock.formatToParts(now).map(part => [part.type, part.value]));
  const today = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  const time = `${parts.hour}:${parts.minute}`;
  return Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(today + offset * 86_400_000);
    const date = day.toISOString().slice(0, 10);
    return lessons.filter(lesson => {
      const matches = lesson.exam_date ? lesson.exam_date === date
        : lesson.weekday === day.getUTCDay() && (!days?.length || days.includes(lesson.weekday));
      return matches && (offset > 0 || lesson.ends_at.slice(0, 5) > time);
    }).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(lesson => ({ ...lesson, date }));
  }).flat();
}

const subjectNameKey = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export function materialForStudyLesson(lesson: StudyLesson, subjects: Subject[], materials: Material[]) {
  const key = subjectNameKey(lesson.subject);
  const matches = subjects.filter(subject => subject.stage === lesson.stage &&
    [subject.nameAr, subject.nameEn, subject.code].some(name => subjectNameKey(name) === key));
  if (matches.length !== 1) return undefined;
  const candidates = materials.filter(material => material.subjectId === matches[0].id && studyFile(material));
  const preferred = lesson.kind === 'tutorial' ? 'assignment' : lesson.kind;
  candidates.sort((a, b) => Number(b.category === preferred) - Number(a.category === preferred) ||
    b.createdAt.localeCompare(a.createdAt));
  return candidates[0];
}

export function studyFile(material: Material) {
  return material.fileType !== 'link' && /^https?:\/\//i.test(material.fileUrl);
}

type UpdateItem = {
  id: string;
  type: 'lesson' | 'file' | 'announcement';
  title: string;
  version: string;
  details?: string;
  weekday?: number;
};
export function studyUpdates(lessons: StudyLesson[], materials: Material[], announcements: Announcement[]): UpdateItem[] {
  return [
    ...lessons.map(lesson => {
      const time = `${lesson.starts_at.slice(0, 5)} – ${lesson.ends_at.slice(0, 5)}`;
      const details = [lesson.exam_date, lesson.room, time].filter(Boolean).join(' · ');
      return {
        id: lesson.id, type: 'lesson' as const, title: lesson.subject, details,
        weekday: lesson.exam_date ? undefined : lesson.weekday,
        version: JSON.stringify([lesson.subject, lesson.weekday, details, lesson.kind]),
      };
    }),
    ...materials.map(file => ({
      id: file.id, type: 'file' as const, title: file.title,
      version: JSON.stringify([file.title, file.fileUrl, file.fileSizeKb, file.category]),
    })),
    ...announcements.map(item => ({
      id: item.id, type: 'announcement' as const, title: item.title, details: item.body,
      version: JSON.stringify([item.title, item.body, item.priority, item.createdAt, item.expiresAt]),
    })),
  ];
}

export function changesSince(previous: UpdateItem[], current: UpdateItem[]) {
  const key = (item: UpdateItem) => `${item.type}:${item.id}`;
  const before = new Map(previous.map(item => [key(item), item]));
  const next = new Set(current.map(key));
  const changes = current.flatMap(item => {
    const old = before.get(key(item));
    return old?.version === item.version ? [] : [{ item, previous: old, removed: false }];
  });
  const cancelled = previous.filter(item => item.type === 'lesson' && !next.has(key(item)))
    .map(item => ({ item, previous: undefined, removed: true }));
  return [...changes, ...cancelled];
}
