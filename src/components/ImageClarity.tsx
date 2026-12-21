import { useEffect, useRef, useState } from 'react';
import { ScanEye, X } from 'lucide-react';
import type { Lang } from '../types';
import { previewSize } from '../lib/clarity';
import './clarity.css';

type Source = HTMLImageElement | HTMLCanvasElement;
type Props = { lang: Lang; source: () => Source | null; page?: number; demo?: boolean };
type GPUCheck = { gpu?: { requestAdapter: () => Promise<unknown> } };
export function ImageClarity({ lang, source, page, demo }: Props) {
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const label = demo
    ? t('جرّب تحسين صورة وهمية', 'Practise with a sample image')
    : page
      ? t('تحسين وضوح الصفحة', 'Enhance page')
      : t('تحسين وضوح الصورة', 'Enhance image');
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, set] = useState(false);
  return (
    <div className="clarity-start">
      <button
        type="button"
        className="btn"
        onClick={() => {
          dialog.current?.showModal();
          set(true);
        }}
      >
        <ScanEye size={17} />
        {label}
      </button>
      <dialog
        className="clarity-dialog"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        aria-label={label}
        ref={dialog}
        onClose={() => set(false)}
      >
        <header>
          <strong>
            {label} {page}
          </strong>
          <button
            className="btn"
            type="button"
            aria-label={t('إغلاق', 'Close')}
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </header>
        {open && <Compare lang={lang} source={source} page={page} demo={demo} />}
      </dialog>
    </div>
  );
}

function Compare({ lang, source, page, demo }: Props) {
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const [getSource] = useState(() => source);
  const [busy, setBusy] = useState(false);
  const [status, say] = useState('');
  const [gpu, check] = useState<boolean | null>(null);
  const [scale, factor] = useState<2 | 4>(2);
  const [ready, show] = useState<0 | 1 | 2 | 4>(0);
  const [split, slide] = useState(50);
  const [zoom, magnify] = useState(100);
  const [dimensions, dims] = useState('');
  const [reduced, limit] = useState(false);
  const base = useRef<HTMLCanvasElement>(null);
  const enhanced = useRef<HTMLCanvasElement>(null);
  const op = useRef<AbortController | null>(null);
  function stop() {
    op.current?.abort();
    op.current = null;
  }
  async function run(size: 1 | 2 | 4) {
    stop();
    const job = new AbortController();
    op.current = job;
    setBusy(true);
    say(size === 1 ? t('جارٍ تحسين الوضوح…', 'Enhancing…') : t('جارٍ تجهيز النموذج…', 'Preparing model…'));
    function finish(msg: string) {
      if (job.signal.aborted) return;
      stop();
      setBusy(false);
      say(msg);
    }
    const error = () =>
      finish(
        size === 1
          ? t(
              'تعذّرت قراءة الصورة. تأكد من تحميلها والسماح بقراءتها من المصدر.',
              'Image unavailable. Check that it loaded and allows cross-origin access.',
            )
          : t(
              'تعذّر تشغيل النموذج. تأكد من الاتصال والذاكرة أو استخدم التحسين العادي.',
              'AI failed. Check connection and memory or use standard enhancement.',
            ),
      );
    try {
      let input = getSource();
      if (!input) throw Error();
      if (input instanceof HTMLImageElement) {
        await input.decode();
        if (job.signal.aborted) return;
        // Keep the existing viewer usable even when the host does not allow CORS.
        if (new URL(input.src).origin !== location.origin && !input.src.startsWith('data:')) {
          const res = await fetch(input.src, { mode: 'cors', signal: job.signal });
          if (!res.ok) throw Error();
          const url = URL.createObjectURL(await res.blob());
          job.signal.addEventListener('abort', () => URL.revokeObjectURL(url));
          input = new Image();
          input.src = url;
          await input.decode();
        }
      }
      if (job.signal.aborted) return;
      const w = input instanceof HTMLImageElement ? input.naturalWidth : input.width;
      const h = input instanceof HTMLImageElement ? input.naturalHeight : input.height;
      if (!w || !h) throw Error();
      const { width, height } = previewSize(w, h, size);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(input, 0, 0, width, height);
      const image = ctx.getImageData(0, 0, width, height);
      const worker = new Worker(new URL('../lib/clarity.worker.ts', import.meta.url), { type: 'module' });
      job.signal.addEventListener('abort', () => worker.terminate());
      worker.onerror = error;
      worker.onmessage = ({ data }) => {
        if (job.signal.aborted) return;
        if (data.error === 'unsupported') {
          check(false);
          finish(t('الجهاز غير متوافق مع النموذج.', 'Model unsupported on this device.'));
          return;
        }
        if (data.error) {
          error();
          return;
        }
        if (data.processing) {
          say(t('جارٍ تحسين التفاصيل…', 'Enhancing details…'));
          return;
        }
        if (data.loading) {
          say(
            t('تحميل جزء النموذج', 'Loading model part') +
              ' · ' +
              (data.part || '') +
              ' · ' +
              data.mb +
              ' MB',
          );
          return;
        }
        try {
          const a = base.current!,
            b = enhanced.current!;
          a.width = width;
          a.height = height;
          a.getContext('2d')!.drawImage(canvas, 0, 0);
          b.width = data.width;
          b.height = data.height;
          b.getContext('2d')!.putImageData(new ImageData(data.pixels, data.width, data.height), 0, 0);
          dims(width + ' × ' + height + ' → ' + b.width + ' × ' + b.height);
          limit(width < w || height < h);
          show(size);
          slide(50);
          finish('');
        } catch {
          error();
        }
      };
      worker.postMessage({ image, scale: size }, [image.data.buffer]);
    } catch {
      error();
    }
  }
  useEffect(() => {
    let live = true;
    const gpu = (navigator as Navigator & GPUCheck).gpu;
    if (demo || !gpu || !window.indexedDB) check(false);
    else
      void gpu
        .requestAdapter()
        .then((adapter) => {
          if (live) check(Boolean(adapter));
        })
        .catch(() => {
          if (live) check(false);
        });
    void run(1);
    return () => {
      live = false;
      stop();
    };
  }, []);
  function download() {
    enhanced.current?.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      link.download =
        'EngHub-' +
        (page ? 'page-' + page : 'image') +
        '-' +
        (ready === 1 ? 'clear' : 'AI-' + ready + 'x') +
        '.png';
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  }
  return (
    <>
      <div className="desk-line">
        <button
          className="btn"
          type="button"
          disabled={busy}
          aria-pressed={ready === 1}
          onClick={() => run(1)}
        >
          {t('تحسين عادي', 'Standard')}
        </button>
        <small>
          {t('حدّة وتباين وتقليل التشويش على جهازك', 'Local sharpening, contrast and noise reduction')}
        </small>
      </div>
      {!demo && (
        <details className="clarity-ai">
          <summary>{t('تكبير بالذكاء الاصطناعي · اختياري', 'AI upscaling · optional')}</summary>
          {gpu === null ? (
            t('نفحص التوافق…', 'Checking support…')
          ) : !gpu ? (
            t(
              'يحتاج متصفح يدعم WebGPU والتخزين المحلي. التحسين العادي يبقى متاح.',
              'Needs WebGPU and local storage. Standard enhancement remains available.',
            )
          ) : (
            <>
              <p>
                {t(
                  'نموذج Kandinsky من Hugging Face يحتاج تقريبًا ٤٫٤ غيغابايت وذاكرة كافية. استخدم واي فاي. قد يحتاج إعادة التنزيل إذا انمسحت بيانات المتصفح. الصورة تبقى بجهازك.',
                  'Kandinsky from Hugging Face needs about 4.4 GB and sufficient memory. Use Wi-Fi. Clearing browser storage may require downloading again. Your image stays on this device.',
                )}
              </p>
              <div className="desk-line">
                {([2, 4] as const).map((n) => (
                  <button
                    type="button"
                    className="btn"
                    dir="ltr"
                    key={n}
                    aria-pressed={n === scale}
                    disabled={busy}
                    onClick={() => factor(n)}
                  >
                    {n}×
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || !ready}
                  onClick={() => run(scale)}
                >
                  {t('أوافق على التحميل والتشغيل', 'Allow download and run')}
                </button>
              </div>
            </>
          )}
        </details>
      )}
      <div role="status">{status}</div>
      {busy && (
        <button
          className="btn"
          type="button"
          onClick={() => {
            stop();
            setBusy(false);
            say(t('توقف التحسين', 'Stopped'));
          }}
        >
          {t('إلغاء', 'Cancel')}
        </button>
      )}
      <div hidden={!ready}>
        <p>
          {t(
            'حرّك الفاصل وقارن الأرقام والرموز بالأصل. التحسين ممكن يغيّر التفاصيل.',
            'Drag the divider and verify numbers and symbols against the original. Enhancement can alter details.',
          )}
        </p>
        <div className="clarity-labels" dir="ltr">
          <b>{t('الأصل', 'Original')}</b>
          <b>{ready === 1 ? t('المحسّن', 'Enhanced') : 'AI ' + ready + '×'}</b>
        </div>
        <input
          dir="ltr"
          type="range"
          min="0"
          max="100"
          aria-label={t('فاصل المقارنة', 'Comparison divider')}
          value={split}
          onChange={(e) => slide(+e.target.value)}
        />
        <div className="clarity-scroll" dir="ltr">
          <div style={{ position: 'relative', width: zoom + '%' }}>
            <canvas ref={base} />
            <canvas
              ref={enhanced}
              style={{
                position: 'absolute',
                inset: 0,
                height: '100%',
                clipPath: 'inset(0 0 0 ' + split + '%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: split + '%',
                borderLeft: '2px solid #5550ef',
              }}
            />
          </div>
        </div>
        <div className="desk-line">
          <button type="button" className="btn" onClick={() => slide(100)}>
            {t('الأصل', 'Original')}
          </button>
          <button type="button" className="btn" onClick={() => slide(0)}>
            {t('المحسّن', 'Enhanced')}
          </button>
          <select
            className="select"
            aria-label={t('تكبير العرض', 'View zoom')}
            value={zoom}
            onChange={(e) => magnify(+e.target.value)}
          >
            {[100, 150, 200, 300, 400].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
          {!demo && (
            <button type="button" disabled={busy} className="btn btn-primary" onClick={download}>
              {t('تنزيل نسخة PNG', 'Download PNG copy')}
            </button>
          )}
        </div>
        <small>
          <bdi dir="ltr">{dimensions}</bdi>{' '}
          {reduced &&
            t('صغّرنا نسخة المعالجة لتقليل استهلاك الذاكرة.', 'Processing copy reduced to limit memory use.')}
        </small>
      </div>
    </>
  );
}
export function ClarityPractice({ lang }: { lang: Lang }) {
  function sample() {
    const canvas = document.createElement('canvas');
    canvas.width = 850;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#e1e5ed';
    ctx.fillRect(0, 0, 850, 320);
    ctx.fillStyle = '#777c85';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('V = I × R', 425, 100);
    ctx.font = '44px sans-serif';
    ctx.fillText('5 mA × 1000 Ω = 5 V', 425, 210);
    return canvas;
  }
  return <ImageClarity lang={lang} demo source={sample} />;
}
