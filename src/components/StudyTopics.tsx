import {serverBrowser} from '../lib/studentSessionPreview'
import {ticket as studentTicket} from '../lib/studentSessionPreview'
import {learnSubmitted} from '../lib/sanadWordMemory';
import {reactSanad} from './SanadCompanion'
import { useState, useEffect, useRef } from 'react';
import { Pin, MessagesSquare, Paperclip } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { scopeName, period } from '../lib/period';
import { discussionError } from '../lib/discussions';
import { prepareQuestionImage } from '../lib/studyQuestionImage';
import type { Lang, Material, Subject, UserProfile } from '../types';
import { GuideDialog } from './GuideDialog';
import './studyTopics.css';

type Room = {
  id: string;
  subject: string;
  title: string;
  description: string;
  locked: boolean;
  archived: boolean;
  expires: string | null;
  total: number;
};
type Post = {
  id: string;
  body: string;
  author: string;
  kind: string;
  created: string;
  parent: string | null;
  featured: boolean;
  image: boolean;
  file_name: string | null;
  file_size: number | null;
  material: string | null;
};
type Result = { admin: boolean; rooms?: Room[]; room?: Room; posts?: Post[]; write?: boolean; kb?: number };
type Props = {
  viewer: UserProfile;
  lang: Lang;
  subjects: Subject[];
  materials: Material[];
  stage: number;
  onOpenReference: (id: string) => void;
};
export function StudyTopics({ viewer, lang, subjects, materials, stage, onOpenReference }: Props) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const courses = subjects.filter((s) => s.stage === stage);
  const name = (s: Subject) => (lang === 'ar' ? s.nameAr : s.nameEn || s.nameAr);
  const [data, set] = useState<Result>();
  const [id, select] = useState('');
  const [offset, page] = useState(0);
  const [archive, tab] = useState(false);
  const [draftSubject, draft] = useState('');
  const [attachment, attach] = useState('');
  const [create, form] = useState(false);
  const [subject, filter] = useState('');
  const [duration, days] = useState('7');
  const [custom, count] = useState(14);
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const [reply, quote] = useState<Post>();
  const [pictures, show] = useState<Record<string, string>>({});
  const [tick, refresh] = useState(0);
  const stamp = useRef(0);
  const room = data?.room;
  const posts = data?.posts || [];
  const labels: Record<string, string> = {
    question: t('سؤال', 'Question'),
    summary: t('ملخص', 'Summary'),
    note: t('ملاحظة', 'Note'),
    reply: t('رد', 'Reply'),
  };
  async function rpc(op: string, args: Record<string, unknown> = {}) {
    if (!supabase) throw Error();
    const res = await supabase.rpc(scopeName('enghub_topics'), {
      device: viewer.cloudAccount ? null : serverBrowser(viewer.id),
      level_id: stage,
      op,
      args: { room: id || null, ...args },
    });
    if (res.error) throw Error(res.error.message);
    return res.data;
  }
  useEffect(() => {
    let live = true;
    async function read() {
      const n = ++stamp.current;
      try {
        const result = await rpc(id ? 'read' : 'list', { offset });
        if (live && stamp.current === n) {
          set(result);
          warn('');
        }
      } catch (e) {
        if (live && stamp.current === n) {
          warn(discussionError(e, lang));
          set(undefined);
        }
      }
    }
    void read();
    const update = () => {
      if (!document.hidden) void read();
    };
    const timer = setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [id, offset, tick, lang]);
  function open(next: string) {
    stamp.current++;
    set(undefined);
    select(next);
    page(0);
    form(false);
    quote(undefined);
    show({});
    days('7');
    warn('');
  }
  const length = duration === 'custom' ? custom : Number(duration) || null;
  async function transfer(file: File | null, args: Record<string, unknown>, post?: Post) {
    if (!supabase) throw Error();
    const form = new FormData();
    form.set('stage', String(stage));
    form.set('room', id);
    form.set('period', period);
    if (!viewer.cloudAccount) form.set('device', serverBrowser(viewer.id)||'');
    if (post) form.set('download', post.id);
    if (file) form.set('file', file);
    if (args.subject) {
      form.set('creating', 'true');
      for (const key of ['subject', 'title', 'description', 'locked', 'days'])
        if (args[key] != null) form.set(key, String(args[key]));
    }
    for (const key of ['body', 'kind', 'material', 'parent']) if (args[key]) form.set(key, String(args[key]));
    const headers = new Headers({ apikey: import.meta.env.VITE_SUPABASE_ANON_KEY });
    if (viewer.cloudAccount) {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      if (!token) throw Error();
      headers.set('Authorization', 'Bearer ' + token);
    }
    if(!viewer.cloudAccount&&studentTicket(viewer.id))headers.set('X-Study-Session',studentTicket(viewer.id))
    const res = await fetch('/topic-file', { method: 'POST', headers, body: form });
    if (!res.ok) throw Error((await res.json()).error);
    if (post) {
      if (!res.headers.get('Content-Type')?.startsWith('application/octet-stream')) throw Error();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await res.blob());
      a.download = post.file_name || 'attachment';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } else {
      const result = await res.json();
      if (!result.success) throw Error();
      return result.room;
    }
  }
  async function act(op: string, args: Record<string, unknown> = {}, el?: HTMLFormElement) {
    if (busy) return;
    wait(true);
    warn('');
    try {
      if (op === 'download') {
        await transfer(null, {}, args.post as Post);
        return;
      }
      const original = el && new FormData(el).get('original');
      const upload = original instanceof File && original.name ? original : null;
      if (upload && (!upload.size || upload.size > 20971520)) {
        warn(t('اختار ملف غير فارغ لحد ٢٠ ميغابايت', 'Select a nonempty file up to 20 MB'));
        return;
      }
      if (el && op === 'post') {
        const file = new FormData(el).get('image');
        if (upload && file instanceof File && file.size) {
          warn(t('اختار صورة أو ملف واحد لكل مشاركة', 'Choose either an image or one file per post'));
          return;
        }
        if (!String(args.body || '').trim())
          args.body =
            upload?.name ||
            (file instanceof File ? file.name : '') ||
            (args.material ? t('محاضرة مرفقة', 'Linked lecture') : '');
        const link = String(new FormData(el).get('link') || '').trim();
        if (link) {
          if (
            !URL.canParse(link) ||
            new URL(link).protocol !== 'https:' ||
            new URL(link).username ||
            new URL(link).password
          ) {
            warn(t('استخدم رابط HTTPS صالح', 'Enter a valid HTTPS link'));
            return;
          }
          args.body = [args.body, link].filter(Boolean).join('\n');
          if (String(args.body).length > 3000) {
            warn(t('قصّر النص أو الرابط', 'Shorten text or link'));
            return;
          }
        }
        if (!String(args.body).trim()) {
          warn(t('اكتب نص أو اختار ملف', 'Write a message or choose a file'));
          return;
        }
        if (file instanceof File && file.size)
          args.image = (await prepareQuestionImage(file, (data?.kb || 0) * 1024)).split(',')[1];
      }
      if (op === 'create' && args.link) {
        const url = String(args.link);
        if (
          !URL.canParse(url) ||
          new URL(url).protocol !== 'https:' ||
          new URL(url).username ||
          new URL(url).password
        ) {
          warn(t('استخدم رابط HTTPS صالح', 'Use a valid HTTPS link'));
          return;
        }
        args.link = new URL(url).href;
      }
      const result = upload ? await transfer(upload, args) : await rpc(op, args);
      if (op === 'create') {
        tab(false);
        filter('');
        open(result);
      } else if (op === 'image') show((p) => ({ ...p, [String(args.id)]: result }));
      else {
        if (op === 'post') {
          learnSubmitted(String(args.body || ''),viewer.id);
          reactSanad('share');el?.reset();
          quote(undefined);
          page(0);
        }
        if (op === 'archive' || op === 'reopen') tab(op === 'archive');
        refresh((n) => n + 1);
      }
    } catch (e) {
      warn(
        e instanceof Error && e.message === 'storage_full'
          ? t('المساحة المتاحة ما تكفي', 'Storage full')
          : e instanceof Error && e.message === 'filename'
            ? t('قصّر اسم الملف', 'Shorten the file name')
            : discussionError(e, lang),
      );
    } finally {
      wait(false);
    }
  }
  const durationPicker = (
    <div className="topicRow">
      <label>
        {t('مدة التثبيت', 'Pin duration')}{' '}
        <select value={duration} onChange={(e) => days(e.target.value)}>
          {[1, 7, 30].map((d) => (
            <option key={d} value={d}>
              {d.toLocaleString(lang)}{' '}
              {t(d === 1 ? 'يوم' : d === 7 ? 'أيام' : 'يوم', d === 1 ? 'day' : 'days')}
            </option>
          ))}
          <option value="custom">{t('مدة مخصصة', 'Custom duration')}</option>
          <option value="0">{t('دائم', 'Permanent')}</option>
        </select>
      </label>
      {duration === 'custom' && (
        <label>
          {t('الأيام', 'Days')}{' '}
          <input
            required
            type="number"
            min={1}
            max={365}
            value={custom || ''}
            onChange={(e) => count(Number(e.target.value))}
          />
        </label>
      )}
    </div>
  );
  const status = (r: Room) =>
    r.archived
      ? t('مؤرشف', 'Archived')
      : (r.locked ? t('للقراءة فقط', 'Read only') : t('مفتوح', 'Open')) +
        ' · ' +
        (r.expires
          ? t('لغاية ', 'Until ') + new Date(r.expires).toLocaleString(lang)
          : t('دائم', 'Permanent'));
  const choices = courses.map((s) => (
    <option key={s.id} value={s.id}>
      {name(s)}
    </option>
  ));
  const list =
    data?.rooms?.filter((r) => r.archived === archive && (!subject || subject === r.subject)) || [];
  const materialList = materials.filter((m) => m.subjectId === room?.subject);
  return (
    <section className="topicDesk card">
      <div className="topicRow">
        <MessagesSquare size={20} />
        <strong>
          {period === 'evening' ? t('مسائي', 'Evening') : t('صباحي', 'Morning')} · {t('المرحلة', 'Stage')}{' '}
          {stage}
        </strong>
        <GuideDialog
          topic={data?.admin ? 'mathTalk' : 'joinTalk'}
          lang={lang}
          title={t('دليل المناقشات الدراسية', 'Study discussion guide')}
        >
          <p>
            {t(
              'افتح المادة من المثبّتة، واختار سؤال أو ملخص أو ملاحظة. اختار صورة للمعاينة أو «ملف من الجهاز» لأي صيغة لحد ٢٠ ميغابايت واضغط إرسال. الصق رابط HTTPS أو اختار «ملف المادة · ربط محاضرة» بدون رفع جديد، حتى بدون كتابة نص. نزّل الملفات من مصادر تثق بيها فقط. للجواب اضغط رد. المشاركات المميزة تظهر أولاً.',
              'Choose a pinned topic. Choose Image for a preview or Device file for any format up to 20 MB, then Send. Paste an HTTPS link or select Course file · Link lecture without uploading again. Text is optional. Download only from trusted sources. Choose Reply to answer. Featured posts come first.',
            )}
          </p>
          {data?.admin && (
            <p>
              {t(
                'اختار مرحلة، نقاش جديد، المادة والعنوان. من مرفق اختياري اربط محاضرة من نفس المادة أو أرفق ملف أو رابط. يظهر بأول مشاركة مميزة. حدّد مدة من يوم إلى ٣٦٥ أو دائم، ثم نشر وتثبيت. القراءة فقط توقف النشر. بنهاية المدة ينتقل للأرشيف وتكدر تعيد فتحه بمدة جديدة.',
                'Choose stage, New discussion, subject and title. Optional attachment links a lecture, file or URL in a featured first post. Choose 1–365 days or Permanent, then Publish and pin. Read only pauses posts. Expired discussions move to the archive and can be reopened with a new duration.',
              )}
            </p>
          )}
        </GuideDialog>
        {id && (
          <button className="btn" disabled={busy} onClick={() => open('')}>
            {t('كل المناقشات', 'All discussions')}
          </button>
        )}
      </div>
      {error && (
        <div role="alert">
          {error}{' '}
          <button className="btn" onClick={() => refresh((n) => n + 1)}>
            {t('تحديث', 'Refresh')}
          </button>
        </div>
      )}
      {!data && !error && <p>{t('لحظة…', 'Loading…')}</p>}
      {data?.rooms && (
        <>
          <div className="topicRow">
            <button className="btn" aria-pressed={!archive} onClick={() => tab(false)}>
              <Pin size={14} />
              {t('المثبّتة', 'Pinned')}
            </button>
            <button className="btn" aria-pressed={archive} onClick={() => tab(true)}>
              {t('الأرشيف', 'Archive list')}
            </button>
            <select
              aria-label={t('المادة', 'Subject')}
              value={subject}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">{t('كل المواد', 'All subjects')}</option>
              {choices}
            </select>
            {data.admin && courses.length > 0 && (
              <button
                className="btn"
                aria-pressed={create}
                disabled={busy}
                onClick={() => {
                  draft(subject);
                  attach('');
                  form(!create);
                }}
              >
                {create ? t('إلغاء', 'Cancel') : t('نقاش جديد', 'New discussion')}
              </button>
            )}
          </div>
          {create && data.admin && (
            <form
              className="topicCreate"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void act(
                  'create',
                  {
                    subject: f.get('subject'),
                    material: f.get('material') || null,
                    link: f.get('link') || null,
                    title: f.get('title'),
                    description: f.get('description'),
                    locked: f.get('mode') === 'lock',
                    days: length,
                  },
                  e.currentTarget,
                );
              }}
            >
              <div className="topicSources">
                <select
                  name="subject"
                  required
                  value={draftSubject}
                  onChange={(e) => {
                    draft(e.target.value);
                    attach('');
                  }}
                >
                  <option value="">{t('اختار المادة', 'Select subject')}</option>
                  {choices}
                </select>
                {draftSubject && (
                  <select
                    aria-label={t('نوع المرفق', 'Attachment type')}
                    value={attachment}
                    onChange={(e) => attach(e.target.value)}
                  >
                    <option value="">{t('مرفق اختياري', 'Optional attachment')}</option>
                    <option value="lecture">{t('اختار محاضرة', 'Link lecture')}</option>
                    {!!data.kb && <option value="file">{t('إرفاق ملف', 'Attach file')}</option>}
                    <option value="link">{t('رابط خارجي', 'External link')}</option>
                  </select>
                )}
                {attachment === 'lecture' && (
                  <select name="material" required defaultValue="">
                    <option value="">
                      {materials.some((m) => m.subjectId === draftSubject)
                        ? t('محاضرات المادة', 'Course lectures')
                        : t('ماكو محاضرات بعد', 'No lectures yet')}
                    </option>
                    {materials
                      .filter((m) => m.subjectId === draftSubject)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                  </select>
                )}
                {attachment === 'file' && (
                  <label className="topicUpload">
                    <input type="file" name="original" required />
                    20 MB
                  </label>
                )}
                {attachment === 'link' && (
                  <input name="link" type="url" required placeholder="https://" maxLength={2048} />
                )}
              </div>
              <div className="topicFields">
                <input
                  name="title"
                  placeholder={t('عنوان النقاش', 'Discussion title')}
                  required
                  maxLength={120}
                  pattern=".*\S.*"
                />
                <input
                  name="description"
                  placeholder={t('وصف اختياري', 'Optional description')}
                  maxLength={1200}
                />
              </div>
              <div className="topicSubmit">
                {durationPicker}
                <select name="mode">
                  <option value="open">{t('مفتوح', 'Open')}</option>
                  <option value="lock">{t('للقراءة فقط', 'Read only')}</option>
                </select>
                <button className="btn" aria-pressed="true" disabled={busy}>
                  {t('نشر وتثبيت', 'Publish and pin')}
                </button>
              </div>
            </form>
          )}
          {!list.length && !create && (
            <p>
              {data.admin && !courses.length
                ? t('أضف مواد لهذه المرحلة أولاً.', 'Add subjects to this stage first.')
                : t('ماكو نقاشات هنا حالياً.', 'No discussions here yet.')}
            </p>
          )}
          {list.map((r) => (
            <button className="topicCard" key={r.id} disabled={busy} onClick={() => open(r.id)}>
              <small>
                {courses.filter((s) => s.id === r.subject).map(name)} · {status(r)}
              </small>
              <strong>{r.title}</strong>
              <span>
                {r.total} {t('مشاركة', 'posts')}
              </span>
            </button>
          ))}
        </>
      )}
      {room && (
        <>
          <div>
            <small>
              {courses.filter((s) => s.id === room.subject).map(name)} · {status(room)}
            </small>
            <h3>{room.title}</h3>
            {room.description}
          </div>
          {data?.admin &&
            (room.archived ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act('reopen', { days: length });
                }}
              >
                {durationPicker}
                <button className="btn" disabled={busy}>
                  {t('إعادة فتح', 'Reopen')}
                </button>
              </form>
            ) : (
              <div className="topicRow">
                <button className="btn" disabled={busy} onClick={() => act(room.locked ? 'unlock' : 'lock')}>
                  {room.locked ? t('فتح المشاركة', 'Allow posts') : t('للقراءة فقط', 'Read only')}
                </button>
                <button className="btn" disabled={busy} onClick={() => act('archive')}>
                  {t('أرشفة', 'Archive')}
                </button>
              </div>
            ))}
          {data?.write ? (
            <form
              id="topicCompose"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void act(
                  'post',
                  {
                    body: f.get('body'),
                    kind: f.get('kind'),
                    material: f.get('material') || null,
                    parent: reply?.id || null,
                  },
                  e.currentTarget,
                );
              }}
            >
              {reply ? (
                <button type="button" className="btn" onClick={() => quote(undefined)}>
                  × {reply.author} · {reply.body.slice(0, 60)}
                </button>
              ) : (
                <select name="kind">
                  {['question', 'summary', 'note'].map((k) => (
                    <option key={k} value={k}>
                      {labels[k]}
                    </option>
                  ))}
                </select>
              )}
              <textarea name="body" data-sanad-field="chat" maxLength={3000} placeholder={t('اكتب مشاركتك هنا…', 'Write a post…')} />
              <div className="topicRow">
                {!!data.kb && (
                  <label className="btn">
                    <Paperclip size={15} />
                    {t('صورة', 'Image')}
                    <input type="file" accept="image/*" name="image" />
                  </label>
                )}
                {!!data.kb && (
                  <label className="btn">
                    <Paperclip size={15} />
                    {t('ملف من الجهاز', 'Device file')} · 20 MB
                    <input type="file" name="original" />
                  </label>
                )}
                <input
                  type="url"
                  name="link"
                  placeholder={t('رابط خارجي https://', 'External link https://')}
                  maxLength={2048}
                />
                {!!materialList.length && (
                  <select name="material">
                    <option value="">{t('ملف المادة · ربط محاضرة', 'Course file · Link lecture')}</option>
                    {materialList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                )}
                <button disabled={busy} className="btn" aria-pressed="true">
                  {t('إرسال', 'Send')}
                </button>
              </div>
            </form>
          ) : (
            <small>{t('للقراءة فقط', 'Read only')}</small>
          )}
          {posts.slice(0, 50).map((p) => (
            <article key={p.id} className="topicCard">
              <small>
                {p.featured ? '★ ' : ''}
                {labels[p.kind]} · {p.author} · {new Date(p.created).toLocaleString(lang)}
              </small>
              {p.parent && (
                <blockquote>
                  {posts.find((q) => q.id === p.parent)?.body.slice(0, 150) ||
                    t('رد على مشاركة سابقة', 'Reply to earlier post')}
                </blockquote>
              )}
              <div style={{ whiteSpace: 'pre-wrap' }} dir="auto">
                {p.body.split(/(https:\/\/[^\s]+)/gi).map((v, i) =>
                  i % 2 && URL.canParse(v) && !new URL(v).username && !new URL(v).password ? (
                    <a key={i} href={v} target="_blank" rel="noopener noreferrer nofollow" dir="ltr">
                      {v}
                    </a>
                  ) : (
                    v
                  ),
                )}
              </div>
              {p.file_name && (
                <button
                  className="btn"
                  style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                  disabled={busy}
                  onClick={() => act('download', { post: p })}
                >
                  <Paperclip size={15} />
                  {t('تنزيل', 'Download')} <bdi>{p.file_name}</bdi> · {Math.ceil((p.file_size || 0) / 1024)}{' '}
                  KB
                </button>
              )}
              {p.image &&
                (pictures[p.id] ? (
                  <img alt={t('صورة مرفقة', 'Attachment')} src={'data:image/jpeg;base64,' + pictures[p.id]} />
                ) : (
                  <button className="btn" disabled={busy} onClick={() => act('image', { id: p.id })}>
                    {t('عرض الصورة', 'View image')}
                  </button>
                ))}
              <div className="topicRow">
                {materialList
                  .filter((m) => m.id === p.material)
                  .map((m) => (
                    <button key={m.id} className="btn" onClick={() => onOpenReference(m.id)}>
                      {m.title}
                    </button>
                  ))}
                {data?.write && (
                  <button
                    className="btn"
                    onClick={() => {
                      quote(p);
                      document.querySelector<HTMLTextAreaElement>('#topicCompose textarea')?.focus();
                    }}
                  >
                    {labels.reply}
                  </button>
                )}
                {data?.admin && (
                  <button disabled={busy} className="btn" onClick={() => act('feature', { id: p.id })}>
                    {p.featured ? t('إلغاء التمييز', 'Unfeature') : t('تمييز', 'Feature')}
                  </button>
                )}
              </div>
            </article>
          ))}
          <div className="topicRow">
            {offset > 0 && (
              <button className="btn" onClick={() => page(offset - 50)}>
                {t('السابق', 'Previous')}
              </button>
            )}
            {posts.length > 50 && (
              <button className="btn" onClick={() => page(offset + 50)}>
                {t('التالي', 'Next')}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
