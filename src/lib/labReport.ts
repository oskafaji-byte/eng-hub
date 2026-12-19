import { zipSync, strToU8 } from 'fflate';

export function labReport(labels: string[], values: string[], rtl: boolean) {
  const xml = (s: string) =>
    s
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  const para = (s: string, heading: boolean) =>
    '<w:p><w:pPr>' +
    (heading ? '<w:keepNext/>' : '') +
    (rtl ? '<w:bidi/>' : '') +
    '<w:spacing w:before="120" w:after="80"/></w:pPr><w:r><w:rPr>' +
    (heading
      ? '<w:b/><w:bCs/><w:color w:val="24516A"/><w:sz w:val="30"/><w:szCs w:val="30"/>'
      : '<w:sz w:val="24"/><w:szCs w:val="24"/>') +
    (rtl ? '<w:rtl/>' : '') +
    '</w:rPr><w:t xml:space="preserve">' +
    xml(s) +
    '</w:t></w:r></w:p>';
  const body = labels
    .map((name, i) =>
      i
        ? para(name, true) +
          values[i]
            .split('\n')
            .map((line) => para(line, false))
            .join('')
        : para(values[0], true),
    )
    .join('');
  const bytes = zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    'word/document.xml': strToU8(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        body +
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>',
    ),
  });
  return new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
