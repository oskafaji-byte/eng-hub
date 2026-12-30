import {periodKey} from './period'
export type ReadingProgress = { materialId: string; url: string; page?: number; pages?: number };

export const readingProgressEvent = 'enghub-reading-progress';

function progressKey(viewer: string, materialId?: string) {
  return JSON.stringify([periodKey('enghub-reading'), viewer, materialId]);
}

export function readReadingProgress(viewer: string, materialId?: string): ReadingProgress | null {
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey(viewer, materialId)) ?? 'null');
    if (!saved || typeof saved.materialId !== 'string' || typeof saved.url !== 'string') return null;
    return { materialId: saved.materialId, url: saved.url,
      pages: Number.isSafeInteger(saved.pages) && saved.pages > 0 ? saved.pages : undefined,
      page: Number.isSafeInteger(saved.page) && saved.page > 0 ? saved.page : undefined };
  } catch {
    return null;
  }
}

export function saveReadingProgress(viewer: string, progress: ReadingProgress) {
  try {
    const data = JSON.stringify(progress);
    localStorage.setItem(progressKey(viewer, progress.materialId), data);
    const recent = progressKey(viewer);
    if (localStorage.getItem(recent) === data) return;
    localStorage.setItem(recent, data);
    window.dispatchEvent(new Event(readingProgressEvent));
  } catch {
    // Reading remains available when browser storage is disabled.
  }
}
