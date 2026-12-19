export type Priority = { id: string; exam?: string; missed: number; left: number; review: boolean };
export function dayPlan(items: Priority[], minutes: number) {
  const sorted = items
    .filter((i) => i.left || i.missed || i.review || i.exam)
    .sort(
      (a, b) =>
        (a.exam || '9999').localeCompare(b.exam || '9999') ||
        b.missed - a.missed ||
        Number(b.review) - Number(a.review) ||
        b.left - a.left,
    );
  const chosen = sorted.slice(0, Math.min(4, Math.max(1, Math.floor(minutes / 15))));
  return chosen.map((item, i) => ({
    ...item,
    minutes: Math.floor(minutes / chosen.length) + Number(i < minutes % chosen.length),
  }));
}
export function readiness(total: number, done: number, cards: number, known: number, missed: number) {
  const weight = total + cards + missed;
  return weight ? Math.round((100 * (done + known)) / weight) : null;
}
