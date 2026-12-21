// Edge-aware smoothing followed by a luminance-only unsharp mask.
// Never replace a stroke with its neighbours or sharpen transparent pixels.
export function improvePixels(src: Uint8ClampedArray, width: number, height: number) {
  const dst = src.slice();
  const value = new Uint8Array(width * height);
  const smoothed = new Uint8Array(value.length);
  for (let p = 0; p < value.length; p++) {
    const i = p * 4;
    value[p] = (77 * src[i] + 150 * src[i + 1] + 29 * src[i + 2] + 128) >> 8;
  }
  smoothed.set(value);
  const offsets = [-1, 1, -width, width];
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      let sum = 2 * value[p],
        count = 2;
      for (const d of offsets)
        if (Math.abs(value[p + d] - value[p]) < 18) {
          sum += value[p + d];
          count++;
        }
      smoothed[p] = Math.round(sum / count);
    }
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x,
        i = p * 4;
      if (!src[i + 3]) continue;
      const v = smoothed[p];
      const edge = v - (smoothed[p - width] + smoothed[p + width] + smoothed[p - 1] + smoothed[p + 1]) / 4;
      const delta = v - value[p] + (v - 128) * 0.13 + Math.min(26, Math.max(-26, edge * 0.72));
      for (let c = 0; c < 3; c++) dst[i + c] = src[i + c] + delta;
    }
  return dst;
}

export function previewSize(width: number, height: number, factor: number) {
  const ratio = Math.min(
    1,
    4096 / (factor * Math.max(width, height)),
    Math.sqrt(8000000 / (width * height)) / factor,
  );
  return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
}
