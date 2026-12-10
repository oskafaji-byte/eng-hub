import type { Material } from '../types';

const documentMimes: Record<string, string> = {
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text',
  odp: 'application/vnd.oasis.opendocument.presentation',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
};

export const materialFileAccept = ['.pdf', 'image/*', ...Object.keys(documentMimes).map(extension => `.${extension}`)].join(',');

export function materialAttachmentLimit(fileType: Material['fileType']) {
  return fileType === 'pdf' ? 50_000_000 : 12 * 1024 * 1024;
}

export function materialAttachmentMime(fileType: Material['fileType'], url: string, contentType = '') {
  const mime = contentType.split(';', 1)[0].trim().toLowerCase();
  if (fileType === 'pdf') return 'application/pdf';
  if (fileType === 'image') return /^image\/(jpeg|png|webp|heic|heif)$/.test(mime) ? mime : null;
  if (fileType !== 'doc') return null;
  const extension = url.split(/[?#]/, 1)[0].match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  if (extension && Object.hasOwn(documentMimes, extension)) return documentMimes[extension];
  return Object.values(documentMimes).includes(mime) ? mime : null;
}

export class AttachmentTooLargeError extends Error {}

export async function readAttachmentBody(response: Response, limit: number, mime?: string): Promise<Blob> {
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel().catch(() => {});
    throw new AttachmentTooLargeError();
  }
  const reader = response.body?.getReader();
  if (!reader) return new Blob([], { type: mime });
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw new AttachmentTooLargeError();
      chunks.push(value);
    }
    return new Blob(chunks, { type: mime });
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
