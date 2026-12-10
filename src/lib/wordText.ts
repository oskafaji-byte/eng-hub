import { SaxesParser } from 'saxes';
import { materialAttachmentLimit } from './materialAttachment';
import { readZipText } from './zipText';

const documentPath = 'word/document.xml';
const wordNamespaces = new Set([
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]);
const mathNamespaces = new Set([
  'http://schemas.openxmlformats.org/officeDocument/2006/math',
  'http://purl.oclc.org/ooxml/officeDocument/math',
]);

export async function readWordText(blob: Blob) {
  const files = await readZipText(blob, new Set([documentPath]), materialAttachmentLimit('doc'), 3 * 1024 * 1024, 4096);
  const document = files.get(documentPath);
  if (!document) return '';
  const parser = new SaxesParser({ xmlns: true });
  const parts: string[] = [];
  let reading = false;
  parser.on('doctype', () => { throw new Error('Word file contains a document type declaration'); });
  parser.on('opentag', tag => {
    if (tag.local === 't' && (wordNamespaces.has(tag.uri) || mathNamespaces.has(tag.uri))) reading = true;
    if (wordNamespaces.has(tag.uri) && ['tab', 'br', 'cr'].includes(tag.local)) {
      parts.push(tag.local === 'tab' ? '\t' : '\n');
    }
  });
  parser.on('text', text => { if (reading) parts.push(text); });
  parser.on('closetag', tag => {
    if (tag.local === 't' && (wordNamespaces.has(tag.uri) || mathNamespaces.has(tag.uri))) reading = false;
    if (tag.local === 'p' && wordNamespaces.has(tag.uri)) parts.push('\n');
  });
  parser.write(document).close();
  return parts.join('').trim();
}
