const utf8 = new TextEncoder();
const decode = new TextDecoder();
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const maxFileSize = 4 * 1024 * 1024;
const maxXmlSize = 3 * 1024 * 1024;
const maxRows = 300;
const weekDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
const englishDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'];
const classKinds: Record<string, 'lecture' | 'lab' | 'tutorial'> = {
  lecture: 'lecture', lab: 'lab', tutorial: 'tutorial', محاضرة: 'lecture', مختبر: 'lab', تمارين: 'tutorial',
};

export type WorkbookLesson = {
  subject: string; weekday: number; starts_at: string; ends_at: string; room: string; instructor: string;
  kind: 'lecture' | 'lab' | 'tutorial' | 'exam'; exam_date: string | null;
};
export type WorkbookProblem = { row: number; type: 'structure' | 'formula' | 'values' | 'overlap' | 'size' };

const headers = (exams: boolean) => [
  'المادة / Subject', exams ? 'تاريخ الامتحان / Exam date' : 'اليوم / Day', 'من / Start', 'إلى / End',
  'القاعة / Room', 'التدريسي / Instructor', ...(exams ? [] : ['نوع الحصة / Class type']),
];
const xml = (value: string) => value.replace(/[<>&"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char]!);
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const office = 'http://schemas.openxmlformats.org';
const sheetNs = `${office}/spreadsheetml/2006/main`;
const relNs = `${office}/officeDocument/2006/relationships`;
const packageNs = `${office}/package/2006/relationships`;

function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

// Only the generated template uses uncompressed ZIP entries. Excel may deflate them on save.
function packWorkbook(files: Record<string, string>): Blob {
  const local: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let centralSize = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = utf8.encode(path);
    const data = utf8.encode(declaration + content);
    const checksum = crc32(data);
    const entry = new DataView(new ArrayBuffer(30));
    entry.setUint32(0, 0x04034b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint32(14, checksum, true);
    entry.setUint32(18, data.length, true);
    entry.setUint32(22, data.length, true);
    entry.setUint16(26, name.length, true);
    local.push(entry.buffer, name, data);
    const directory = new DataView(new ArrayBuffer(46));
    directory.setUint32(0, 0x02014b50, true);
    directory.setUint16(4, 20, true);
    directory.setUint16(6, 20, true);
    directory.setUint32(16, checksum, true);
    directory.setUint32(20, data.length, true);
    directory.setUint32(24, data.length, true);
    directory.setUint16(28, name.length, true);
    directory.setUint32(42, offset, true);
    central.push(directory.buffer, name);
    centralSize += directory.byteLength + name.length;
    offset += entry.byteLength + name.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length / 2, true);
  end.setUint16(10, central.length / 2, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...central, end.buffer], { type: mime });
}

export function createPlanningTemplate(exams: boolean) {
  const row = headers(exams).map((header, index) =>
    `<c r="${String.fromCharCode(65 + index)}1" t="inlineStr" s="1"><is><t>${xml(header)}</t></is></c>`).join('');
  return packWorkbook({
    '[Content_Types].xml': `<Types xmlns="${office}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${packageNs}"><Relationship Id="rId1" Type="${relNs}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${sheetNs}" xmlns:r="${relNs}"><sheets><sheet name="${exams ? 'Exams' : 'Timetable'}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageNs}"><Relationship Id="rId1" Type="${relNs}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${relNs}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${sheetNs}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3730A3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${sheetNs}"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="32" customWidth="1"/><col min="2" max="7" width="23" customWidth="1"/></cols><sheetData><row r="1">${row}</row></sheetData></worksheet>`,
  });
}

async function readZip(file: File) {
  if (file.size > maxFileSize) throw new Error('size');
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  let end = view.byteLength - 22;
  while (end >= Math.max(0, view.byteLength - 65557) && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < Math.max(0, view.byteLength - 65557)) throw new Error('structure');
  const count = view.getUint16(end + 10, true);
  if (count > 256) throw new Error('size');
  let offset = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  const required = new Set(['xl/worksheets/sheet1.xml', 'xl/sharedStrings.xml', 'xl/workbook.xml']);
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
    if (files.has(path) || size > maxXmlSize || local + 30 > end || view.getUint32(local, true) !== 0x04034b50) throw new Error('structure');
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

function parseXml(source: string) {
  if (/<!DOCTYPE/i.test(source)) throw new Error('structure');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('structure');
  return doc;
}

const plainDigits = (value: string) => value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
const two = (value: number) => String(value).padStart(2, '0');
function parseTime(value: string, numeric: boolean) {
  const raw = plainDigits(value);
  if (numeric && /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) {
    const minutes = Math.round(Number(raw) * 1440);
    if (minutes >= 0 && minutes < 1440) return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  }
  const match = /^(\d{1,2}):(\d{2})(?::00)?\s*(AM|PM|ص|م)?$/i.exec(raw);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3]?.toLowerCase();
  if (minute > 59 || hour > 23 || (period && (hour < 1 || hour > 12))) return null;
  return `${two(period ? hour % 12 + (['pm', 'م'].includes(period) ? 12 : 0) : hour)}:${two(minute)}`;
}

export async function parsePlanningWorkbook(file: File, exams: boolean): Promise<{ lessons: WorkbookLesson[]; problems: WorkbookProblem[] }> {
  const files = await readZip(file);
  const sheet = files.get('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error('structure');
  const workbook = files.get('xl/workbook.xml');
  const uses1904 = workbook && ['1', 'true'].includes(parseXml(workbook).querySelector('workbookPr')?.getAttribute('date1904') ?? '');
  const sharedStrings = files.get('xl/sharedStrings.xml');
  const richText = (element: Element) => [...element.querySelectorAll('t')].map(text => text.textContent ?? '').join('');
  const strings = sharedStrings ? [...parseXml(sharedStrings).querySelectorAll('si')].map(richText) : [];
  const rows = [...parseXml(sheet).querySelectorAll('sheetData > row')];
  const expected = headers(exams);
  const problems: WorkbookProblem[] = [];
  const lessons: WorkbookLesson[] = [];
  if (!rows.length || rows[0].getAttribute('r') !== '1') throw new Error('structure');
  let filled = 0;
  for (const row of rows) {
    const number = Number(row.getAttribute('r'));
    const cells = [...row.querySelectorAll('c')];
    const at = new Map(cells.map(cell => [cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0], cell]));
    const values = expected.map((_, index) => at.get(String.fromCharCode(65 + index)));
    const data = values.map(cell => {
      if (!cell) return '';
      const raw = cell.querySelector('v')?.textContent ?? '';
      const type = cell.getAttribute('t');
      return (type === 's' ? strings[Number(raw)] ?? '' : type === 'inlineStr' ? richText(cell) : raw).trim();
    });
    if (number === 1) {
      if (!expected.every((name, index) => name === data[index]) || row.querySelector('f')) throw new Error('structure');
      continue;
    }
    if (row.querySelector('f')) { problems.push({ row: number, type: 'formula' }); continue; }
    if (data.every(value => !value)) continue;
    if (++filled > maxRows) throw new Error('size');
    const numeric = (index: number) => !values[index]?.getAttribute('t') || values[index]?.getAttribute('t') === 'n';
    const [subject, day, start, end, room, instructor, kindValue] = data;
    const starts_at = parseTime(start, numeric(2));
    const ends_at = parseTime(end, numeric(3));
    let exam_date: string | null = null;
    let weekday = Math.max(weekDays.indexOf(day), englishDays.indexOf(day.toLowerCase()));
    if (exams) {
      const input = plainDigits(day);
      const serial = Number(input);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(input) ? new Date(`${input}T00:00:00Z`)
        : numeric(1) && Number.isInteger(serial) && serial > 0 && serial < 2958466
          ? new Date(Date.UTC(uses1904 ? 1904 : 1899, uses1904 ? 0 : 11, uses1904 ? 1 : 30) + serial * 86400000) : null;
      if (date && Number.isFinite(date.valueOf())) {
        const iso = date.toISOString().slice(0, 10);
        if (!input.includes('-') || iso === input) { exam_date = iso; weekday = date.getUTCDay(); }
      }
    }
    const kindName = kindValue?.toLowerCase() ?? '';
    const kind = exams ? 'exam' : Object.hasOwn(classKinds, kindName) ? classKinds[kindName] : null;
    if (!subject || subject.length > 120 || room.length > 80 || instructor.length > 120 || !kind ||
      weekday < 0 || weekday > 4 || !starts_at || !ends_at || starts_at >= ends_at || (exams && !exam_date)) {
      problems.push({ row: number, type: 'values' });
      continue;
    }
    if (lessons.some(lesson => lesson.weekday === weekday && lesson.exam_date === exam_date &&
      lesson.starts_at < ends_at && lesson.ends_at > starts_at)) {
      problems.push({ row: number, type: 'overlap' });
      continue;
    }
    lessons.push({ subject, weekday, starts_at, ends_at, room, instructor, kind, exam_date });
  }
  return { lessons, problems };
}
