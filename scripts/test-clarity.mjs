import test from 'node:test';
import assert from 'node:assert/strict';
import { improvePixels, previewSize } from '../src/lib/clarity.ts';
test('Ordinary mode retains strong stroke edges, smooths noise and leaves original untouched', () => {
  const pixels = new Uint8ClampedArray(9 * 9 * 4);
  for (let i = 0; i < 81; i++) pixels.set([160, 160, 160, 255], i * 4);
  for (let i = 0; i < 9; i++) pixels.set([90, 90, 90, 255], (i * 9 + 4) * 4);
  pixels.set([168, 168, 168, 255], (4 * 9 + 1) * 4);
  const orig = pixels.slice();
  const out = improvePixels(pixels, 9, 9);
  assert.deepEqual(pixels, orig);
  assert.ok(out[40 * 4] < 90);
  assert.ok(out[39 * 4] > 160);
  assert.ok(Math.abs(out[37 * 4] - out[38 * 4]) < 8);
  assert.ok(out.every((v, i) => i % 4 !== 3 || v === 255));
});
test('Processing size is bounded, never increases the input and keeps normal sizes', () => {
  for (const scale of [1, 2, 4]) {
    assert.deepEqual(previewSize(512, 256, scale), { width: 512, height: 256 });
    for (const [w, h] of [
      [4096, 4096],
      [50000, 2],
      [1, 65000],
      [1024, 768],
    ]) {
      const { width, height } = previewSize(w, h, scale);
      assert.ok(width > 0 && height > 0 && width <= w && height <= h);
      assert.ok(width * height * scale * scale <= 8000000);
      assert.ok(Math.max(width, height) * scale <= 4096);
    }
  }
});
