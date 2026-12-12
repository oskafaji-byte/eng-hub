export type TutorTurn = {
  id: string;
  question: string;
  answer: string;
  answeredAt: number;
};

export const tutorHistoryEvent = 'enghub-tutor-history';

export function tutorHistoryKey(userId: string, materialId: string) {
  return `enghub-tutor:${encodeURIComponent(userId)}:${encodeURIComponent(materialId)}`;
}

export function readTutorHistory(key: string): TutorTurn[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(saved) ? saved.filter((turn): turn is TutorTurn =>
      turn && typeof turn.id === 'string' && typeof turn.question === 'string' &&
      typeof turn.answer === 'string' && Number.isFinite(turn.answeredAt) && Math.abs(turn.answeredAt) <= 8.64e15
    ).slice(-30) : [];
  } catch {
    return [];
  }
}

export function saveTutorHistory(key: string, turns: TutorTurn[]) {
  const recent = turns.slice(-30);
  while (recent.length > 1 && JSON.stringify(recent).length > 240_000) recent.shift();
  try {
    if (recent.length) localStorage.setItem(key, JSON.stringify(recent));
    else localStorage.removeItem(key);
    window.dispatchEvent(new CustomEvent(tutorHistoryEvent, { detail: key }));
    return { recent, saved: true };
  } catch {
    return { recent, saved: false };
  }
}
