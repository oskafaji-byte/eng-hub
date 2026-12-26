import {hit} from '../lib/pulse'
import {ImageClarity} from './ImageClarity'
import { useContext, useEffect, useRef, useState } from 'react';
import {AdvancedMode} from './DisplayMode';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { loadPdfLibrary } from '../lib/pdfMetadata';
import type { Lang } from '../types';

import { ReaderNotes } from './ReaderNotes';
import { PageMarker } from './PageMarker';
import {ReadingAssistant} from './ReadingAssistant';
export function PdfReadingPreview({ noteId, url, title, initialPage, lang, onRead, onDocument }: {
  noteId: string;
  url: string;
  title: string;
  initialPage: number;
  lang: Lang;
  onRead: (page: number) => void;
  onDocument: (pages: number) => void;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(initialPage);
  const advanced=useContext(AdvancedMode);
  const [draft, setDraft] = useState(String(initialPage));
  const [readyPage, setReadyPage] = useState<number>();
  const [failed, setFailed] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    let destroy: (() => Promise<void>) | undefined;
    const timer = window.setTimeout(() => {
      if (!active) return;
      active = false;
      setFailed(true);
      void destroy?.().catch(() => {});
    }, 25_000);
    void loadPdfLibrary().then(async ({ getDocument }) => {
      if (!active) return;
      const task = getDocument({ url, disableAutoFetch: true, disableStream: true });
      destroy = () => task.destroy();
      const document = await task.promise;
      if (!active) return;
      const start = Math.min(initialPage, document.numPages);
      setPage(start);
      setDraft(String(start));
      setPdf(document);
      onDocument(document.numPages);
    }).catch(() => { if (active) {hit('loadFail');setFailed(true)} })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      window.clearTimeout(timer);
      void destroy?.().catch(() => {});
    };
  }, [initialPage, onDocument, url]);

  useEffect(() => {
    if (!pdf || failed || !surface.current) return;
    const container = surface.current;
    let active = true;
    let render: RenderTask | undefined;
    void pdf.getPage(page).then(async (documentPage) => {
      if (!active) return;
      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${title} · ${page}`);
      const natural = documentPage.getViewport({ scale: 1 });
      const cssWidth = Math.min(1000, Math.max(320, viewer.current?.clientWidth ?? 0));
      const deviceScale = Math.min(window.devicePixelRatio || 1, 2);
      const maxScale = Math.min(4096 / natural.width, 4096 / natural.height);
      const viewport = documentPage.getViewport({ scale: Math.min(maxScale, cssWidth * deviceScale / natural.width) });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      render = documentPage.render({ canvas, viewport });
      await render.promise;
      if (!active) return;
      container.replaceChildren(canvas);
      if (viewer.current) viewer.current.scrollTop = 0;
      setReadyPage(page);
      onRead(page);
    }).catch(() => { if (active) {hit('loadFail');setFailed(true)} });
    return () => { active = false; render?.cancel(); };
  }, [failed, onRead, page, pdf, title]);

  const go = (number: number) => {
    const next = pdf && Number.isSafeInteger(number) ? Math.max(1, Math.min(number, pdf.numPages)) : page;
    setPage(next);
    setDraft(String(next));
  };

  if (failed) return <>
    <p className="pdf-reading-status">{label('تعذّر فتح عارض صفحات القراءة. تگدر تفتح الملف بالعارض المعتاد.', 'The reading viewer could not load. You can still open the file in the standard viewer.')}</p>
    <iframe src={`${url.split('#')[0]}#page=${page}`} title={title} style={{ width: '100%', height: 380, border: 0, display: 'block' }} />
  </>;

  return <div className="pdf-reading">
    {pdf && <form className="pdf-reading-controls" onSubmit={event => { event.preventDefault(); go(Number(draft)); }}>
      <button className="btn" type="button" disabled={page <= 1} onClick={() => go(page - 1)}>{label('السابق', 'Previous')}</button>
      <label>{label('صفحة', 'Page')} <input className="input" type="number" inputMode="numeric" min={1} max={pdf.numPages}
        value={draft} required onChange={event => setDraft(event.currentTarget.value)} /></label>
      <span>{label('من', 'of')} {new Intl.NumberFormat(lang).format(pdf.numPages)}</span>
      <button className="btn" type="submit">{label('انتقال', 'Go')}</button>
      <button className="btn" type="button" disabled={page >= pdf.numPages} onClick={() => go(page + 1)}>{label('التالي', 'Next')}</button>
    </form>}
    {readyPage !== page && <p className="pdf-reading-status" role="status">{label('جارٍ تحميل الصفحة…', 'Loading page…')}</p>}
    {pdf&&readyPage===page&&<ImageClarity key={"enhance-"+page} lang={lang} page={page} source={()=>surface.current?.querySelector("canvas")??null}/>}
    {advanced && pdf && <ReaderNotes key={noteId} id={noteId} page={page} go={go} lang={lang} />}
    {pdf && <ReadingAssistant id={noteId} key={page} lang={lang} page={page} pdf={pdf}/>}
    <div ref={viewer} className="pdf-reading-scroll" aria-busy={readyPage !== page} tabIndex={0} aria-label={title}>
      <div className="desk-sheet">
        <div className="desk-canvas" ref={surface} hidden={readyPage !== page} />
        {advanced && readyPage===page && <PageMarker key={page} id={noteId+':highlight:'+page} lang={lang}/>}
      </div>
    </div>
  </div>;
}
