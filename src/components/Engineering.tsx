import {periodKey} from '../lib/period'
import { useState } from 'react';
import type { Lang } from '../types';
import { readStudyData, saveStudyData } from '../lib/study';

export function Engineering({ lang, user }: { lang: Lang; user: string }) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const [r, setR] = useState('1000'),
    [b, setB] = useState('2000'),
    [c, setC] = useState('10'),
    [v, setV] = useState('5');
  const [amp, setAmp] = useState('1'),
    [freq, setFreq] = useState('2'),
    [wave, setWave] = useState('sin');
  const key = periodKey('enghub-study:') + user + ':lab';
  const labels = [
    t('عنوان التجربة', 'Experiment'),
    t('الاسم والمجموعة', 'Name and group'),
    t('الهدف', 'Objective'),
    t('الأجهزة', 'Equipment'),
    t('خطوات العمل', 'Procedure'),
    t('القياسات والحسابات', 'Measurements and calculations'),
    t('النتائج والمناقشة', 'Results and discussion'),
    t('المراجع', 'References'),
  ];
  const [report, setReport] = useState(() =>
    readStudyData<string[]>(
      key,
      labels.map(() => ''),
    ),
  );
  const [failed, setFailed] = useState(false);
  const field = (name: string, value: string, change: (v: string) => void) => (
    <label>
      {name}
      <input
        className="input"
        type="number"
        step="any"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
  const fmt = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(5)).toString() : '—');
  const functions: Record<string, (x: number) => number> = {
    sin: Math.sin,
    cos: Math.cos,
    square: (x) => (Math.sin(x) >= 0 ? 1 : -1),
    triangle: (x) => (2 * Math.asin(Math.sin(x))) / Math.PI,
  };
  const valid = !!amp && Math.abs(+amp) <= 1e6 && !!freq && +freq > 0 && +freq <= 30;
  const points = Array.from({ length: 901 }, (_, i) =>
    [
      i / 2,
      90 - 74 * (+amp / Math.max(1, Math.abs(+amp))) * functions[wave]((2 * Math.PI * +freq * i) / 900),
    ].join(','),
  ).join(' ');
  async function exportReport(print: boolean) {
    setFailed(false);
    const root = document.createElement('article');
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    labels.forEach((label, i) => {
      const title = document.createElement(i ? 'h2' : 'h1'),
        body = document.createElement('p');
      title.textContent = i ? label : report[0];
      body.textContent = i ? report[i] : '';
      body.style.whiteSpace = 'pre-wrap';
      root.append(title, body);
    });
    if (print) {
      const win = window.open('', '_blank');
      if (!win) {
        setFailed(true);
        return;
      }
      win.opener = null;
      const style = win.document.createElement('style');
      style.textContent = 'body{font:16px/1.6 Arial;margin:8%;overflow-wrap:anywhere}h2{color:#24516a;break-after:avoid}';
      win.document.head.append(style);
      win.document.body.replaceChildren(win.document.importNode(root, true));
      win.focus();
      win.print();
    } else {
      const a = document.createElement('a');
      try {
        const { labReport } = await import('../lib/labReport');
        a.href = URL.createObjectURL(labReport(labels, report, lang === 'ar'));
      } catch {
        setFailed(true);
        return;
      }
      a.download = 'Lab-report.docx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
  }
  return (
    <>
      <details className="desk-summary">
        <summary>{t('الدوائر والقوانين والرموز', 'Circuits, formulas & symbols')}</summary>
        <p dir="ltr">
          ─▭─ R · {t('مقاومة', 'Resistor')}　─││─ C · {t('مكثف', 'Capacitor')}　─∩∩∩─ L ·{' '}
          {t('ملف', 'Inductor')}　⏚ {t('أرضي', 'Ground')}
        </p>
        <div className="desk-filters" dir="ltr">
          {field('R₁ (Ω)', r, setR)}
          {field('R₂ (Ω)', b, setB)}
          {field('C (µF)', c, setC)}
          {field('V (V)', v, setV)}
        </div>
        {[r, b, c].every((x) => +x > 0) && v !== '' ? (
          <div dir="ltr" aria-live="polite">
            <p>
              I₁ = V / R₁ = {fmt((+v / +r) * 1000)} mA · P₁ = V² / R₁ = {fmt((+v) ** 2 / +r)} W
            </p>
            <p>
              R₁ + R₂ = {fmt(+r + +b)} Ω · R₁ ∥ R₂ = {fmt(1 / (1 / +r + 1 / +b))} Ω
            </p>
            <p>
              τ = R₁C = {fmt((+r * +c) / 1000)} ms · f꜀ = 1/(2πR₁C) = {fmt(1e6 / (2 * Math.PI * +r * +c))} Hz
            </p>
            <p>
              Q = CV = {fmt(+c * +v)} µC · E = ½CV² = {fmt(0.5 * +c * (+v) ** 2)} µJ
            </p>
          </div>
        ) : (
          <p>
            {t(
              'أدخل مقاومات وسعة موجبة وجهداً.',
              'Enter positive resistances and capacitance, and a voltage.',
            )}
          </p>
        )}
      </details>
      <details className="desk-summary">
        <summary>{t('رسم الإشارات', 'Signal plot')}</summary>
        <select
          className="select"
          aria-label={t('الدالة', 'Function')}
          value={wave}
          onChange={(e) => setWave(e.target.value)}
        >
          {Object.keys(functions).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <div className="desk-filters">
          {field(t('السعة', 'Amplitude'), amp, setAmp)}
          {field('Hz', freq, setFreq)}
        </div>
        {valid ? (
          <svg viewBox="0 0 480 205" width="100%" role="img" aria-label={wave + ' ' + freq + ' Hz'}>
            <path d="M20 10V170 M20 90H470 M20 16H470 M20 164H470" stroke="currentColor" opacity=".25" />
            <polyline
              points={points}
              transform="translate(20)"
              stroke="#5786ef"
              fill="none"
              strokeWidth="2"
            />
            <text x="20" y="193" fill="currentColor">
              0 s
            </text>
            <text x="210" y="193" fill="currentColor">
              ±{Math.max(1, Math.abs(+amp))}
            </text>
            <text x="440" y="193" fill="currentColor">
              1 s
            </text>
          </svg>
        ) : (
          <p>0 &lt; f ≤ 30 Hz · |A| ≤ 10⁶</p>
        )}
      </details>
      <details className="desk-summary">
        <summary>{t('تقرير المختبر · مسوّدة محلية', 'Lab report · local draft')}</summary>
        {labels.map((label, i) => (
          <label key={i}>
            {label}
            <textarea
              rows={i < 2 ? 1 : 3}
              dir="auto"
              className="input"
              value={report[i]}
              onChange={(e) => {
                const next = report.map((v, j) => (j === i ? e.target.value : v));
                setReport(next);
                setFailed(!saveStudyData(key, next));
              }}
            />
          </label>
        ))}
        <div className="desk-line">
          <button className="btn" disabled={!report[0]?.trim()} onClick={() => exportReport(true)}>
            {t('طباعة / حفظ PDF', 'Print / Save PDF')}
          </button>
          <button className="btn" disabled={!report[0]?.trim()} onClick={() => exportReport(false)}>
            Word (.docx)
          </button>
        </div>
        {failed && (
          <p role="alert">
            {t(
              'تعذر الحفظ أو فتح الطباعة. انسخ النص قبل المغادرة.',
              'Storage or printing failed. Copy your text before leaving.',
            )}
          </p>
        )}
      </details>
    </>
  );
}
