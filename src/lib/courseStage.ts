import type { PlatformSettings } from '../types';

export const COURSE_STAGE_STORAGE_KEY = 'enghub_selected_stage';

export function readCourseStage({ activeStages, defaultStage }: PlatformSettings): number {
  try {
    const saved = Number(sessionStorage.getItem(COURSE_STAGE_STORAGE_KEY));
    if (activeStages.includes(saved)) return saved;
  } catch {
    // The configured default also works when browser storage is unavailable.
  }
  return activeStages.includes(defaultStage) ? defaultStage : activeStages[0] ?? defaultStage;
}
