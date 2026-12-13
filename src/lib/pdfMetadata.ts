import type { PDFDocumentLoadingTask } from 'pdfjs-dist';
import { readAttachmentBody } from './materialAttachment';

const chunkSize = 64 * 1024;
const metadataLimit = 50_000_000;
const metadataCache = new Map<string, { pages: number; sizeKb: number }>();

export async function loadPdfLibrary() {
  const [library, { default: workerSrc }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  library.GlobalWorkerOptions.workerSrc = workerSrc;
  return library;
}

export async function readPdfMetadata(url: string, signal: AbortSignal) {
  const cacheable = !url.startsWith('blob:');
  const cached = cacheable && metadataCache.get(url);
  if (cached) return cached;

  const lifetime = new AbortController();
  const requestSignal = AbortSignal.any([signal, lifetime.signal, AbortSignal.timeout(25_000)]);
  const remote = (init: RequestInit) => fetch(url, { ...init, signal: requestSignal });
  const first = await remote({ headers: { Range: `bytes=0-${chunkSize - 1}` } });
  if (!first.ok) {
    await first.body?.cancel().catch(() => {});
    throw new Error('PDF could not be loaded');
  }
  const partial = first.status === 206;
  const firstBytes = new Uint8Array(await (await readAttachmentBody(first, partial ? chunkSize : metadataLimit)).arrayBuffer());
  if (!new TextDecoder('latin1').decode(firstBytes.subarray(0, 1024)).includes('%PDF-')) {
    throw new Error('Invalid PDF');
  }
  let size = firstBytes.byteLength;
  if (partial) {
    const total = first.headers.get('content-range')?.match(/^bytes 0-\d+\/(\d+)$/i)?.[1];
    if (total) size = Number(total);
    else {
      const head = await remote({ method: 'HEAD' });
      size = head.ok ? Number(head.headers.get('content-length')) : 0;
    }
    if (!Number.isSafeInteger(size) || size <= 0 || firstBytes.byteLength !== Math.min(chunkSize, size)) {
      throw new Error('PDF length is unavailable');
    }
  }

  const { getDocument, PDFDataRangeTransport } = await loadPdfLibrary();
  requestSignal.throwIfAborted();
  let task: PDFDocumentLoadingTask | undefined;
  let fail: (reason: unknown) => void = () => {};
  const interrupted = new Promise<never>((_, reject) => { fail = reject; });
  const onAbort = () => fail(requestSignal.reason);
  requestSignal.addEventListener('abort', onAbort, { once: true });
  let requestedBytes = firstBytes.byteLength;

  try {
    if (size === firstBytes.byteLength) {
      task = getDocument({ data: firstBytes });
    } else {
      const range = new PDFDataRangeTransport(size, firstBytes, true);
      range.requestDataRange = (begin, end) => {
        requestedBytes += end - begin;
        if (requestedBytes > metadataLimit) {
          fail(new Error('PDF metadata exceeds the read limit'));
          return;
        }
        void (async () => {
          const reply = await remote({ headers: { Range: `bytes=${begin}-${end - 1}` } });
          if (reply.status !== 206) {
            await reply.body?.cancel().catch(() => {});
            throw new Error('PDF partial content is unavailable');
          }
          const bytes = new Uint8Array(await (await readAttachmentBody(reply, end - begin)).arrayBuffer());
          if (bytes.byteLength !== end - begin) throw new Error('Invalid PDF partial content');
          if (!requestSignal.aborted) range.onDataRange(begin, bytes);
        })().catch(fail);
      };
      task = getDocument({ range, rangeChunkSize: chunkSize, disableAutoFetch: true, disableStream: true });
    }
    const pdf = await Promise.race([task.promise, interrupted]);
    const data = { pages: pdf.numPages, sizeKb: size / 1024 };
    if (cacheable && data.pages > 0) metadataCache.set(url, data);
    return data;
  } finally {
    requestSignal.removeEventListener('abort', onAbort);
    lifetime.abort();
    await task?.destroy().catch(() => {});
  }
}
