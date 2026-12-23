import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { scopeName, periodHeaders, periodKey, choosePeriod } from '../src/lib/period.ts';

test('Morning keeps existing keys, evening gets independent keys and endpoints', () => {
  for (const name of [
    'subjects',
    'materials',
    'announcements',
    'weekly_classes',
    'room_seats',
    'enghub_quiz',
    'enghub_discussion',
  ])
    assert.equal(scopeName(name), name);
  assert.equal(periodKey('enghub_local_state_v1'), 'enghub_local_state_v1');
  choosePeriod('evening');
  assert.equal(periodHeaders()['X-EngHub-Period'], 'evening');
  assert.equal(periodKey('enghub_local_state_v1'), 'evening:enghub_local_state_v1');
  for (const name of [
    'subjects',
    'materials',
    'announcements',
    'weekly_classes',
    'room_seats',
    'enghub_quiz',
    'enghub_discussion',
  ])
    assert.equal(scopeName(name), 'eve_' + name);
  assert.throws(() => choosePeriod('morning'));
});
test('All catalog RPC and realtime targets are scoped', () => {
  for (const file of [
    'lib/cloud.ts',
    'lib/lectureIndex.ts',
    'lib/discussions.ts',
    'components/AcademicPlanning.tsx',
    'components/ProgramChat.tsx',
    'components/StudyView.tsx',
    'components/StudyExercise.tsx',
    'components/LiveQuiz.tsx',
  ]) {
    const s = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
    // Pair operations are shared RPCs, but must explicitly select the caller's period.
    const scoped = s.replace(/\.rpc\('enghub_(save_lecture|link_stats)',\s*\{\s*evening:\s*period\s*===\s*'evening'/g, '');
    assert.doesNotMatch(
      scoped,
      /\.rpc\('enghub_|(?<!storage)\.from\('(?:materials|subjects|weekly_classes|study_guides|room_seats|room_layouts|announcements|platform_settings)'|schema: 'public', table: '/,
    );
  }
});

test('Reload restores either period while switch and logout clear the selection', async () => {
  const values = new Map();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
      removeItem: (k) => values.delete(k),
    },
  });
  try {
    for (const choice of ['morning', 'evening']) {
      const app = await import('../src/lib/period.ts?first=' + choice);
      assert.equal(app.savedPeriod(), null);
      app.choosePeriod(choice);
      const reload = await import('../src/lib/period.ts?reload=' + choice);
      assert.equal(reload.savedPeriod(), choice);
      reload.choosePeriod(reload.savedPeriod());
      assert.equal(reload.scopeName('subjects'), choice === 'evening' ? 'eve_subjects' : 'subjects');
      reload.clearPeriod();
      assert.equal(reload.savedPeriod(), null);
    }
  } finally {
    if (before) Object.defineProperty(globalThis, 'sessionStorage', before);
    else delete globalThis.sessionStorage;
  }
});

test('Closing the tab keeps the browser preference until sign-out', async () => {
  const memory = new Map();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => memory.set(k, v),
      removeItem: (k) => memory.delete(k),
    },
  });
  try {
    const a = await import('../src/lib/period.ts?persist');
    a.choosePeriod('evening');
    const b = await import('../src/lib/period.ts?reopen');
    assert.equal(b.savedPeriod(), 'evening');
    b.clearPeriod();
    assert.equal(memory.size, 0);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  }
});
