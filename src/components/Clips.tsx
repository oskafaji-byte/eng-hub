import { useRef, useState } from 'react';
import type { Lang, Material } from '../types';
import { readStudyData, saveStudyData } from '../lib/study';
import { tone } from '../lib/studySound';
import { notesKey, readNotes } from './ReaderNotes';

type Clip = {
  id: string;
  page: number;
  text: string;
  question: string;
  color: string;
  due: number;
  level: number;
};
const read = (id: string) => readStudyData<Clip[]>(id + ':clips', []);
export function Capture({
  id,
  page,
  lang,
  source,
}: {
  id: string;
  page: number;
  lang: Lang;
  source: string;
}) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const excerptField = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(source);
  const [question, setQuestion] = useState('');
  const [color, setColor] = useState('#fbd466');
  const [status, setStatus] = useState('');
  return (
    <div>
      <label>
        {t('حدّد عبارة من النص أو عدّلها واحفظها كاملة', 'Select an excerpt or edit and save all text')}
        <textarea
          ref={excerptField}
          className="input"
          dir="auto"
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <input
        className="input"
        value={question}
        maxLength={280}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder={t('سؤال اختياري لتحويل المقتطف إلى بطاقة', 'Optional question to make a flashcard')}
      />
      <div className="desk-line">
        {['#fbd466', '#75dbbf', '#b7b3ff'].map((c, i) => (
          <button
            type="button"
            key={c}
            aria-pressed={color === c}
            className="btn"
            onClick={() => setColor(c)}
            style={{ borderBottom: '5px solid ' + c }}
          >
            {[t('مهم', 'Key'), t('قانون', 'Formula'), t('مراجعة', 'Review')][i]}
          </button>
        ))}
        <button
          className="btn btn-primary"
          type="button"
          disabled={!text.trim()}
          onClick={() => {
            const el = excerptField.current;
            const excerpt = (
              el && el.selectionEnd > el.selectionStart
                ? text.slice(el.selectionStart, el.selectionEnd)
                : text
            ).trim();
            if (!excerpt) return;
            const prev = read(id);
            const next = {
              id: crypto.randomUUID(),
              page,
              text: excerpt,
              question: question.trim(),
              color,
              level: 0,
              due: 0,
            };
            const ok = saveStudyData(id + ':clips', [
              next,
              ...prev.filter((x) => x.page !== page || x.text !== excerpt || x.question !== next.question),
            ]);
            setStatus(ok ? t('حُفظ في حقيبة الامتحان', 'Saved in Exam pack') : t('تعذّر الحفظ', 'Save failed'));
            if (ok) tone('finish');
          }}
        >
          {t('حفظ', 'Save')}
        </button>
      </div>
      <small role="status">{status}</small>
    </div>
  );
}
export function Clips({
  files,
  user,
  lang,
  open,
}: {
  files: Material[];
  user: string;
  lang: Lang;
  open: (id: string, p: number) => void;
}) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const [, refresh] = useState(0);
  const [error, setError] = useState(false);
  const [laws, setLaws] = useState(false);
  const [marks] = useState(() => {
    const pages = new Map<string, number[]>();
    try {
      for (const key of Object.keys(localStorage)) {
        const i = key.lastIndexOf(':highlight:');
        if (i < 0 || !readStudyData<unknown[]>(key, []).length) continue;
        const id = key.slice(0, i);
        pages.set(id, [...(pages.get(id) || []), Number(key.slice(i + 11))]);
      }
    } catch {}
    return pages;
  });
  function update(key: string, c: Clip, ok?: boolean) {
    const level = ok ? Math.min(5, c.level + 1) : 0;
    const next = read(key).filter((x) => x.id !== c.id);
    if (ok !== undefined)
      next.push({ ...c, level, due: Date.now() + [10, 1440, 4320, 10080, 20160, 43200][level] * 60000 });
    if (saveStudyData(key + ':clips', next)) {
      refresh((n) => n + 1);
      tone(ok === false ? 'alert' : 'choose');
    } else setError(true);
  }
  return (
    <details className="desk-summary">
      <summary>{t('ليلة الامتحان · ملخصي وبطاقاتي', 'Exam night · notes & cards')}</summary>
      <label>
        <input type="checkbox" checked={laws} onChange={(e) => setLaws(e.target.checked)} />
        {t('دفتر القوانين فقط', 'Formula notebook only')}
      </label>
      <p>
        {t(
          'من مساعد الصفحة اختر «مقتطف أو بطاقة». افتح السؤال لتكشف الإجابة ثم قيّم تذكّرك.',
          'Choose Excerpt or card in the page assistant. Open a question to reveal the answer and rate recall.',
        )}
      </p>
      {error && <p role="alert">{t('تعذّر الحفظ', 'Save failed')}</p>}
      {files.map((m) => {
        const key = notesKey(user, m.id, m.fileUrl);
        const clips = read(key).filter((c) => !laws || c.color === '#75dbbf');
        const notes = Object.entries(readNotes(key)).filter(([, v]) => !laws && !v.deleted && v.text);
        const marked = laws ? [] : marks.get(key) || [];
        if (!marked.length && !clips.length && !notes.length) return null;
        return (
          <section key={key}>
            <b>{m.title}</b>
            <div className="desk-line">
              {marked
                .sort((a, b) => a - b)
                .map((n) => (
                  <button key={n} className="btn" onClick={() => open(m.id, n)}>
                    {t('تظليل ص', 'Highlight p.')} {n}
                  </button>
                ))}
            </div>
            {notes.map(([p, n]) => (
              <p key={p}>
                <button className="btn" onClick={() => open(m.id, +p)}>
                  #{p}
                </button>{' '}
                {n.text}
              </p>
            ))}
            {clips
              .sort((a, b) => a.due - b.due)
              .map((c) => (
                <details
                  key={c.id + c.due}
                  style={{ borderInlineStart: '5px solid ' + c.color, padding: 8, overflowWrap: 'anywhere' }}
                  open={!c.question}
                >
                  <summary>
                    {c.question || '#' + c.page}{' '}
                    {c.question &&
                      (c.due > Date.now() ? new Date(c.due).toLocaleString(lang) : t('· مستحقة', '· Due'))}
                  </summary>
                  <p dir="auto" style={{ whiteSpace: 'pre-wrap' }}>
                    {c.text}
                  </p>
                  <div className="desk-line">
                    <button className="btn" onClick={() => open(m.id, c.page)}>
                      #{c.page}
                    </button>
                    {c.question && (
                      <>
                        <button className="btn" onClick={() => update(key, c, true)}>
                          {t('تذكّرت', 'Recalled')}
                        </button>
                        <button className="btn" onClick={() => update(key, c, false)}>
                          {t('بعد ١٠ دقائق', 'Retry in 10 min')}
                        </button>
                      </>
                    )}
                    <button className="btn" onClick={() => update(key, c)}>
                      {t('حذف', 'Delete')}
                    </button>
                  </div>
                </details>
              ))}
          </section>
        );
      })}
    </details>
  );
}
