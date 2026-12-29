import {serverBrowser} from '../lib/studentSessionPreview'
import {quizResult} from '../lib/pulseHealth'
import {hit as pulseHit} from '../lib/pulse'
import {reactSanad} from './SanadCompanion'
import {period,scopeName,periodKey} from '../lib/period'
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { tone } from '../lib/studySound';
import type { Lang, UserProfile } from '../types';

type Round = {
  code: string;
  host: boolean;
  prompt: string;
  choices: string[];
  ends: string;
  ended: boolean;
  answer: number | null;
  counts: Record<number, number> | null;
  solution: number | null;
};
export function LiveQuiz({ viewer, stage, lang }: { viewer: UserProfile; stage: number; lang: Lang }) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const key = periodKey('enghub-round:') + viewer.id + ':' + stage;
  const [code, setCode] = useState(() => {
    try {
      return localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  });
  const tracked=useRef('')
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState<Round>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(['', '']);
  const [solution, setSolution] = useState(0);
  const [prompt, setPrompt] = useState('');
  const busy = useRef(false);
  const token = useRef(0);
  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );
  const host = viewer.role==='admin'||(!!viewer.permissions?.includes('host_quiz')&&viewer.stage===stage&&(viewer.role==='teacher'||(viewer.role==='chapter_representative'&&(viewer.representativePeriod??'morning')===period)));
  async function request(action: string, extra: Record<string, unknown> = {}) {
    if (!supabase) {
      setError(t('الاتصال السحابي غير متاح', 'Cloud unavailable'));
      return;
    }
    if (busy.current && (action === 'read' || pending)) return;
    const id = ++token.current;
    busy.current = true;
    if (action !== 'read' || !round) setPending(true);
    try {
      const { data, error } = await supabase.rpc(scopeName('enghub_quiz'), {
        device: viewer.cloudAccount ? null : serverBrowser(viewer.id),
        target: stage,
        action_name: action,
        data: { code, ...extra },
      });
      if (token.current !== id) return;
      if (error || !data) {
        if (error?.message.includes('quiz_active'))
          setError(
            t(
              'لديك جولة نشطة. أدخل رمزها أو انتظر انتهاءها.',
              'An active round exists. Enter its code or wait for it to end.',
            ),
          );
        else
          setError(
            t(
              'تعذّر الاتصال بالجولة. تحقق من الرمز وتفعيل الاختبارات وقناة المرحلة.',
              'Round unavailable. Check code, quiz setup and stage channel.',
            ),
          );
        return;
      }
      const next = data as Round;
      if(!next.host && viewer.role==='student'){
        const stamp=key+':observed:'+next.code+':'
        let seen=tracked.current
        try{seen=sessionStorage.getItem(key+':pulse')||seen}catch{}
        if(!next.ended&&next.answer===null&&!seen.startsWith(stamp)){
          pulseHit('quiz',1,undefined,stage);pulseHit('joined',1,undefined,stage)
          seen=stamp+'open'
        }
        const outcome=quizResult(seen===stamp+'open',next.answer!==null,next.ended)
        if(outcome){
          pulseHit(outcome,1,undefined,stage)
          if(next.answer!==null)pulseHit('voted',1,undefined,stage)
          seen=stamp+'done'
        }
        if(seen.startsWith(stamp)){
          tracked.current=seen
          try{sessionStorage.setItem(key+':pulse',seen)}catch{}
        }
      }
      if (next.ended && !round?.ended) {
 tone('finish')
 if(!next.host&&next.answer!==null&&next.solution!==null)reactSanad(next.answer===next.solution?'win':'retry')
}
      else if (!round || action === 'vote') tone();
      setRound(next);
      setCode(next.code);
      setError('');
      try {
        localStorage.setItem(key, next.code);
      } catch {}
    } catch {
      if (id === token.current) setError(t('انقطع الاتصال', 'Connection interrupted'));
    } finally {
      if (id === token.current) {
        busy.current = false;
        setPending(false);
      }
    }
  }
  useEffect(() => {
    if (!round || round.ended || !open || error) return;
    const timer = setInterval(() => {
      if (!document.hidden) void request('read');
    }, 5000);
    return () => clearInterval(timer);
  }, [round, open, error]);
  return (
    <details data-sanad-quiz={open&&round&&!round.ended?"yes":undefined} className="desk-summary" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {t('اختبار مباشر', 'Live quiz')} · {round?.code || t('١٠ دقائق', '10 minutes')}
      </summary>
      {error && (
        <p role="alert">
          {error}{' '}
          {round && (
            <button className="btn" onClick={() => void request('read')}>
              {t('تحديث', 'Refresh')}
            </button>
          )}
        </p>
      )}
      {!round ? (
        <>
          <p>
            {t(
              'تُعتمد أول إجابة فقط. تظهر النتيجة عند إنهاء الجولة أو بعد عشر دقائق.',
              'Only your first answer counts. Results appear when the host ends the round or after ten minutes.',
            )}
          </p>
          <form
            className="desk-line"
            onSubmit={(e) => {
              e.preventDefault();
              void request('read');
            }}
          >
            <input
              className="input"
              dir="ltr"
              required
              pattern="[A-Fa-f0-9]{8}"
              maxLength={8}
              placeholder={t('رمز الجولة', 'Round code')}
              value={code}
              onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
            />
            <button className="btn btn-primary" disabled={pending}>
              {t('انضم', 'Join')}
            </button>
          </form>
          {host && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void request('create', { prompt, choices: draft, solution });
              }}
            >
              <label>
                {t('سؤال جديد · حدّد الإجابة الصحيحة', 'New question · select the correct answer')}
                <textarea
                  className="input"
                  required
                  maxLength={500}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>
              {draft.map((v, i) => (
                <label key={i} className="desk-line">
                  <input
                    type="radio"
                    name="solution"
                    checked={i === solution}
                    onChange={() => setSolution(i)}
                  />
                  {i + 1}
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    required
                    maxLength={150}
                    value={v}
                    onChange={(e) => setDraft(draft.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                </label>
              ))}
              <div className="desk-line">
                {draft.length < 4 && (
                  <button type="button" className="btn" onClick={() => setDraft([...draft, ''])}>
                    +
                  </button>
                )}
                {draft.length > 2 && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setSolution(0);
                      setDraft(draft.slice(0, -1));
                    }}
                  >
                    −
                  </button>
                )}
                <button
                  disabled={
                    pending ||
                    !prompt.trim() ||
                    draft.some((v) => !v.trim()) ||
                    new Set(draft.map((x) => x.trim().toLowerCase())).size !== draft.length
                  }
                  className="btn btn-primary"
                >
                  {t('ابدأ الجولة', 'Start round')}
                </button>
              </div>
            </form>
          )}
        </>
      ) : (
        <>
          {round.host && !round.ended && (
            <p>
              {t('شارك هذا الرمز فقط مع مرحلتك', 'Share only this code with your class')} ·{' '}
              <bdi>{round.code}</bdi>
            </p>
          )}
          <strong>
            {round.ended
              ? t('النتائج', 'Results')
              : t('النهاية', 'Ends') + ' ' + new Date(round.ends).toLocaleTimeString(lang)}{' '}
            · {round.code}
          </strong>
          <p dir="auto">{round.prompt}</p>
          {round.choices.map((v, i) => (
            <div className="desk-line" key={i}>
              <button
                className="btn"
                disabled={pending || round.host || round.ended || round.answer !== null}
                aria-pressed={round.answer === i}
                onClick={() => void request('vote', { choice: i })}
              >
                {round.solution === i ? '✓ ' : ''}
                {v}
              </button>
              {round.answer === i && t('اختيارك', 'Your pick')}{' '}
              {round.counts && t('الأصوات', 'Votes') + ' ' + round.counts[i]}
            </div>
          ))}
          {round.host && !round.ended && (
            <button disabled={pending} className="btn btn-primary" onClick={() => void request('close')}>
              {t('إنهاء وإظهار النتائج', 'End & reveal')}
            </button>
          )}
          <button
            disabled={pending}
            className="btn"
            onClick={() => {
              token.current++;
              busy.current = false;
              setRound(undefined);
              setError('');
            }}
          >
            {t('رجوع', 'Back')}
          </button>
        </>
      )}
    </details>
  );
}
