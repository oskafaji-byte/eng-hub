const decode = new TextDecoder();

export async function readZipText(file: Blob, required: ReadonlySet<string>, fileLimit: number, xmlLimit: number, entryLimit = 256) {
  if (file.size > fileLimit) throw new Error('size');
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  let end = view.byteLength - 22;
  while (end >= Math.max(0, view.byteLength - 65557) && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < Math.max(0, view.byteLength - 65557)) throw new Error('structure');
  const count = view.getUint16(end + 10, true);
  if (count > entryLimit) throw new Error('size');
  let offset = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw new Error('structure');
    const compressed = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameSize = view.getUint16(offset + 28, true);
    const method = view.getUint16(offset + 10, true);
    const local = view.getUint32(offset + 42, true);
    const path = decode.decode(new Uint8Array(buffer, offset + 46, nameSize));
    offset += 46 + nameSize + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
    if (!required.has(path)) continue;
    if (files.has(path) || size > xmlLimit || local + 30 > end || view.getUint32(local, true) !== 0x04034b50) throw new Error('structure');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + compressed > end || ![0, 8].includes(method)) throw new Error('structure');
    const source = new Uint8Array(buffer, start, compressed);
    if (method === 0) {
      if (compressed !== size) throw new Error('structure');
      files.set(path, decode.decode(source));
      continue;
    }
    const reader = new Blob([source]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const result = new Uint8Array(size);
    let cursor = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (cursor + value.length > size) throw new Error('size');
        result.set(value, cursor);
        cursor += value.length;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    if (cursor !== size) throw new Error('structure');
    files.set(path, decode.decode(result));
  }
  return files;
}
