import test from 'node:test';
import assert from 'node:assert/strict';
import { dayPlan, readiness } from '../src/lib/dayPlan.ts';
test('prioritize exams, mistakes and backlog within time', () => {
  const base = { missed: 0, left: 1, review: false };
  const items = [
    { ...base, id: 'a' },
    { ...base, id: 'b', missed: 2 },
    { ...base, id: 'c', exam: '2027-01-01' },
    { ...base, id: 'd', left: 0 },
  ];
  for (const n of [15, 30, 60, 90, 120]) {
    const plan = dayPlan(items, n);
    assert.equal(
      plan.reduce((s, i) => s + i.minutes, 0),
      n,
    );
    assert.equal(plan[0].id, 'c');
    if (n >= 30) assert.equal(plan[1].id, 'b');
    assert.ok(!plan.some((i) => i.id === 'd'));
  }
  assert.deepEqual(dayPlan([], 60), []);
  assert.equal(readiness(0, 0, 0, 0, 0), null);
  assert.equal(readiness(2, 1, 1, 1, 1), 50);
});
