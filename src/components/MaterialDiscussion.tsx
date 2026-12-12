import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bell, BellOff, BookOpen, Check, ChevronDown, ChevronUp, Flag, LockKeyhole, MessageCircle, Pencil, Pin, Plus, Reply, Search, Send, Smile } from 'lucide-react';
import type { Lang, Material, UserProfile } from '../types';
import { discussionDate, discussionError, discussionPreference, discussionRequest, saveDiscussionPreference,
  type DiscussionAccess, type DiscussionPost, type DiscussionQuestion, type DiscussionThread } from '../lib/discussions';
import { prepareQuestionImage } from '../lib/studyQuestionImage';
import './discussion.css';

type Reference = { id: string; title: string };
type Props = { viewer: UserProfile; lang: Lang } & (
  { material: Material; pageCount?: number; channel?: never }
  | { material?: never; pageCount?: never; channel: {
    stage: number; references: Reference[]; onOpenReference: (id: string) => void;
  } }
);

function sourcePageUrl(material: Material, page: number) {
  if (material.fileType !== 'pdf') return undefined;
  try {
    const url = new URL(material.fileUrl, location.href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    url.hash = `page=${page}`;
    return url.href;
  } catch {
    return undefined;
  }
}

export function MaterialDiscussion({ material, viewer, lang, pageCount, channel }: Props) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const materialId = material?.id;
  const stage = channel?.stage;
  const destination = useMemo(() => materialId ?? { stage: stage ?? 0 }, [materialId, stage]);
  const [access, setAccess] = useState<DiscussionAccess | null>(null);
  const [open, setOpen] = useState(Boolean(channel));
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [editingReply, setEditingReply] = useState<string | null>(null);
  const [quoted, setQuoted] = useState<Pick<DiscussionPost, 'id' | 'author' | 'body'> | null>(null);
  const [reactionPicker, setReactionPicker] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [entries, setEntries] = useState<DiscussionQuestion[]>([]);
  const [thread, setThread] = useState<DiscussionThread | null>(null);
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0);
  const [pollVersion, setPollVersion] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const replyComposer = useRef<HTMLDivElement>(null);
  const deviceKey = `enghub-discussion:${viewer.id}:${materialId ?? `channel:${stage}`}`;
  const [seen, setSeen] = useState(() => discussionPreference(`${deviceKey}:seen`));
  const [mutedAlerts, setMutedAlerts] = useState(() => discussionPreference(`${deviceKey}:mute`) === '1');

  useEffect(() => {
    let controller: AbortController | undefined;
    async function poll() {
      if (document.visibilityState !== 'visible') return;
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const next = await discussionRequest<DiscussionAccess | null>(destination, viewer, 'status', {}, request.signal);
        if (request.signal.aborted) return;
        setAccess(next);
        if (next && open) setPollVersion(last => last + 1);
        if (!next) {
          setOpen(Boolean(channel));
          setThread(null);
          setEntries([]);
          setPictures({});
        }
      } catch {
        // Temporary connection failures do not erase an open draft.
      }
    }
    void poll();
    const timer = window.setInterval(poll, 15_000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [destination, open, stage, viewer.id, viewer.cloudAccount, version]);

  const mode = access?.mode;
  const latest = access?.latest;
  useEffect(() => {
    if (!latest || (!open && seen)) return;
    setSeen(latest);
    saveDiscussionPreference(`${deviceKey}:seen`, latest);
  }, [deviceKey, latest, open, seen]);

  useEffect(() => {
    if (!open || !mode) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      const refresh = async () => {
        try {
          if (selected) {
            const next = await discussionRequest<DiscussionThread>(destination, viewer, 'thread', {
              thread: selected, offset,
            }, controller.signal);
            if (!controller.signal.aborted) setThread(next);
          } else {
            const next = await discussionRequest<DiscussionQuestion[]>(destination, viewer, 'list', { query, offset }, controller.signal);
            if (!controller.signal.aborted) setEntries(next);
          }
        } catch (failure) {
          if (!controller.signal.aborted) {
            setError(discussionError(failure, lang));
            if (failure instanceof Error && failure.message === 'discussion_unavailable') setThread(null);
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      };
      void refresh();
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [lang, latest, destination, mode, offset, open, query, selected, version, pollVersion, viewer.id, viewer.cloudAccount]);

  if (!access) return null;
  const writable = access.mode === 'active' && !access.muted;
  const canReply = writable && !thread?.locked;
  const unread = access.notifications && !mutedAlerts && !open && Boolean(seen && latest && latest > seen);
  const batchSize = selected ? 30 : 20;
  const entriesCount = selected ? thread?.posts.length ?? 0 : entries.length;

  function choose(id: string | null) {
    setSelected(id);
    setThread(null);
    setOffset(0);
    setCreating(false);
    setReport(null);
    setEditingReply(null);
    setQuoted(null);
    setReactionPicker(null);
    setPictures({});
    setError('');
    setStatus('');
  }

  async function run(action: () => Promise<void>) {
    if (busy) return false;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await action();
      return true;
    } catch (failure) {
      setError(discussionError(failure, lang));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function write(payload: { title?: string; body: string; page?: number; image?: string; reference?: string }) {
    return run(async () => {
      if (selected) {
        await discussionRequest(destination, viewer, 'reply', { ...payload, thread: selected, reply_to: quoted?.id });
        setQuoted(null);
      } else {
        const id = await discussionRequest<string>(destination, viewer, 'create', payload);
        choose(id);
      }
      setVersion(v => v + 1);
      setStatus(label('تم النشر.', 'Posted.'));
    });
  }

  function changePost(operation: 'accept' | 'pin' | 'react', post?: string, emoji?: string) {
    void run(async () => {
      await discussionRequest(destination, viewer, operation, { thread: selected, post, emoji });
      setReactionPicker(null);
      setVersion(v => v + 1);
    });
  }

  const postingNotice = !writable && <p className="discussion-notice">
    {access.muted ? label('النشر موقوف مؤقتًا لهذا الحساب.', 'Posting is temporarily paused for this account.')
      : label('النقاش للقراءة فقط.', 'This discussion is read-only.')}
  </p>;
  const pageLink = (page: number | null) => {
    const url = material && page && sourcePageUrl(material, page);
    return url ? <a href={url} target="_blank" rel="noreferrer" className="discussion-page"><BookOpen size={15} />
      {label('صفحة', 'Page')} {page}</a> : null;
  };
  const reactionChoices = [
    { emoji: '👍', label: label('أعجبني', 'Like') }, { emoji: '🙏', label: label('شكرًا', 'Thanks') },
    { emoji: '✅', label: label('مفيد', 'Helpful') }, { emoji: '💡', label: label('فكرة', 'Good idea') },
    { emoji: '❓', label: label('أحتاج توضيحًا', 'Needs clarification') },
  ];

  return <section className="discussion" aria-label={channel ? label('محادثات القناة', 'Channel conversations') : label('نقاش المحاضرة', 'Lecture discussion')}>
    {!channel && <button className="discussion-heading" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="discussion-icon"><MessageCircle size={20} /></span>
      <span className="discussion-heading-text"><strong>{label('نقاش المحاضرة', 'Lecture discussion')}</strong>
        <small>{label('اسأل زملاءك أو ابحث في الأجوبة', 'Ask classmates or search the answers')}</small></span>
      {unread && <span className="discussion-unread"><Bell size={15} />{label('جديد', 'New')}</span>}
      {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
    </button>}
    {open && <div className="discussion-content">
      {!channel && <details className="discussion-admin-detail"><summary>{label('دليل الاستخدام', 'User guide')}</summary>
        <p>{label('اسأل عن فكرة أو صفحة في هذه المحاضرة. اختر «ردّ على هذه الرسالة» للاقتباس، أو الابتسامة للتفاعل، أو «تعديل الرد» لتصحيح ردّك. تقدر تبلغ عن الإساءة أو تكتم تنبيه المحاضرة.', 'Ask about a concept or page in this lecture. Use “Reply to this message” to quote it, the smile button to react, or “Edit reply” to correct your own response. You can report abuse or mute lecture alerts.')}</p>
      </details>}
      <div className="discussion-tools">
        {selected ? <button className="btn" type="button" disabled={busy} onClick={() => choose(null)}>{label('كل الأسئلة', 'All questions')}</button>
          : <label className="discussion-search"><Search size={17} /><input type="search" value={query}
            aria-label={label('ابحث في هذا النقاش', 'Search this discussion')} placeholder={label('ابحث في الأسئلة والأجوبة', 'Search questions and answers')}
            maxLength={130} onChange={event => { setQuery(event.target.value); setOffset(0); }} /></label>}
        {!selected && writable && <button className="btn btn-primary" type="button" onClick={() => setCreating(!creating)} aria-expanded={creating}>
          <Plus size={17} /> {channel ? label('ابدأ محادثة', 'Start a conversation') : label('اسأل زملاءك', 'Ask classmates')}
        </button>}
        {access.notifications && <button className="btn btn-icon" type="button" aria-pressed={mutedAlerts}
          aria-label={label('كتم تنبيه هذا النقاش', 'Mute this discussion’s alert')} onClick={() => {
            setMutedAlerts(!mutedAlerts);
            saveDiscussionPreference(`${deviceKey}:mute`, mutedAlerts ? '0' : '1');
          }}>{mutedAlerts ? <BellOff size={17} /> : <Bell size={17} />}</button>}
      </div>
      {postingNotice}
      {creating && !selected && writable && <DiscussionComposer key="question" lang={lang} access={access} busy={busy}
        question pdfPages={material?.fileType === 'pdf' ? pageCount ?? 10000 : undefined} references={channel?.references} onSend={write} />}
      {!selected && <ul className="discussion-list">
        {entries.slice(0, 20).map(item => <li key={item.id}>
          <button type="button" onClick={() => choose(item.id)} className="discussion-item">
            <span><strong>{item.pinned && <Pin size={14} />} {item.title}</strong><small>{item.preview}</small></span>
            <span className="discussion-item-meta">
              {item.answered && <span className="discussion-accepted"><Check size={14} /> {label('مجاب', 'Answered')}</span>}
              {item.locked && <span><LockKeyhole size={14} />{label('مغلقة', 'Closed')}</span>}
              <span><MessageCircle size={14} /> {item.replies}</span>
            </span>
          </button>
        </li>)}
      </ul>}
      {!loading && !error && !selected && entries.length === 0 && <p className="discussion-empty">
        {query.trim() ? label('ماكو نتائج لهذا البحث.', 'No matching questions.') : channel
          ? label('ماكو محادثات في هذه القناة بعد.', 'No conversations in this channel yet.')
          : label('ماكو أسئلة لهذه المحاضرة بعد.', 'No questions for this lecture yet.')}
      </p>}
      {selected && thread && <>
        <header className="discussion-thread-heading">
          <h4>{thread.title}</h4>
          <div className="discussion-tools">
            {pageLink(thread.page)}
            {channel && thread.reference && <button type="button" className="btn"
              onClick={() => channel.onOpenReference(thread.reference!.id)}><BookOpen size={15} />{thread.reference.title}</button>}
            {access.moderator && access.mode === 'active' && <button type="button" className="btn" disabled={busy}
              onClick={() => changePost('pin')}><Pin size={14} />{thread.pinned ? label('إلغاء التثبيت', 'Unpin') : label('تثبيت السؤال', 'Pin question')}</button>}
          </div>
        </header>
        {thread.locked && <p className="discussion-notice">{label('المحادثة مغلقة. تقدر تقرأ الردود السابقة.', 'This conversation is closed. Previous replies remain readable.')}</p>}
        <ol className="discussion-messages">
          {thread.posts.slice(0, 30).map(post => <li key={post.id} className={post.accepted ? 'discussion-message discussion-message--accepted' : 'discussion-message'}>
            <div className="discussion-message-meta">
              <strong>{post.role === 'student' ? label('طالب', 'Student') + ' ' + post.author : post.author}</strong>
              {post.role === 'teacher' && <span>{label('مدرّس', 'Teacher')}</span>}
              {post.role === 'chapter_representative' && <span>{label('ممثل المرحلة', 'Stage representative')}</span>}
              {post.role === 'admin' && <span>{label('الإدارة', 'Admin')}</span>}
              {post.role === 'archive' && <span>{label('من الأرشيف', 'Archived')}</span>}
              {post.edited_at && <small>{label('تم التعديل', 'Edited')}</small>}
              <time dateTime={post.created_at}>{discussionDate(post.created_at, lang)}</time>
            </div>
            {post.reply_to && <blockquote className="discussion-quote"><bdi>{post.reply_to.author}</bdi><span dir="auto">{post.reply_to.body}</span></blockquote>}
            {editingReply === post.id ? <form className="discussion-form discussion-edit-reply" onSubmit={event => {
              event.preventDefault();
              const body = String(new FormData(event.currentTarget).get('body') ?? '').trim();
              if (!body || !canReply) return;
              void run(async () => {
                await discussionRequest(destination, viewer, 'edit', { thread: selected, post: post.id, body });
                setEditingReply(null);
                setVersion(v => v + 1);
                setStatus(label('تم تعديل الرد.', 'Reply updated.'));
              });
            }}>
              <label>{label('نص الرد', 'Reply text')}<textarea className="input" name="body" rows={3} required maxLength={4000} defaultValue={post.body} autoFocus /></label>
              <div className="discussion-tools"><button className="btn btn-primary" type="submit" disabled={busy || !canReply}>{label('حفظ التعديل', 'Save edit')}</button>
                <button className="btn" type="button" onClick={() => setEditingReply(null)}>{label('إلغاء', 'Cancel')}</button></div>
            </form> : <p className="discussion-body" dir="auto">{post.body}</p>}
            {post.has_image && (pictures[post.id] ? <img className="discussion-image"
              src={`data:image/jpeg;base64,${pictures[post.id]}`} alt={label('صورة مرفقة بالنقاش', 'Image attached to the discussion')} />
              : <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => {
                const image = await discussionRequest<string>(destination, viewer, 'image', { thread: selected, post: post.id });
                if (image) setPictures(current => ({ ...current, [post.id]: image }));
              })}>{label('عرض الصورة', 'View image')}</button>)}
            <div className="discussion-tools">
              {post.accepted && <span className="discussion-accepted"><Check size={16} /> {label('أفادت صاحب السؤال', 'Helped the question author')}</span>}
              {post.id !== selected && thread.mine && canReply && <button className="btn" type="button" disabled={busy}
                onClick={() => changePost('accept', post.id)}>{post.accepted ? label('إلغاء الاختيار', 'Undo selection') : label('هذا الرد أفادني', 'This helped')}</button>}
              {canReply && <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => {
                setQuoted(post);
                replyComposer.current?.querySelector('textarea')?.focus();
              }}><Reply size={15} />{label('ردّ على هذه الرسالة', 'Reply to this message')}</button>}
              {post.id !== selected && post.mine && canReply && editingReply !== post.id && <button className="btn btn-ghost" type="button" disabled={busy}
                onClick={() => setEditingReply(post.id)}><Pencil size={15} />{label('تعديل الرد', 'Edit reply')}</button>}
              {canReply && <button className="btn btn-ghost btn-icon" type="button" disabled={busy} aria-expanded={reactionPicker === post.id}
                aria-label={label('أضف تفاعلًا', 'Add a reaction')} title={label('أضف تفاعلًا', 'Add a reaction')}
                onClick={() => setReactionPicker(reactionPicker === post.id ? null : post.id)}><Smile size={17} /></button>}
              {!post.mine && <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => setReport(report === post.id ? null : post.id)}>
                <Flag size={15} />{label('إبلاغ', 'Report')}</button>}
            </div>
            {(reactionPicker === post.id || Boolean(post.reactions?.length)) && <div className="discussion-reactions">
              {reactionChoices.map(choice => {
                const reaction = post.reactions?.find(item => item.emoji === choice.emoji);
                if (reactionPicker !== post.id && !reaction) return null;
                return <button className="btn" type="button" key={choice.emoji} disabled={busy || !canReply} aria-pressed={reaction?.mine ?? false}
                  aria-label={reaction ? `${choice.label} (${reaction.count})` : choice.label}
                  onClick={() => changePost('react', post.id, choice.emoji)}>{choice.emoji}{reaction ? ` ${reaction.count}` : ''}</button>;
              })}
            </div>}
            {report === post.id && <form className="discussion-form" onSubmit={event => {
              event.preventDefault();
              const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
              if (!reason) return;
              void run(async () => {
                await discussionRequest(destination, viewer, 'report', { thread: selected, post: post.id, reason });
                setReport(null);
                setStatus(label('وصل البلاغ إلى المشرف.', 'Report sent to the moderator.'));
              });
            }}>
              <label>{label('سبب الإبلاغ', 'Report reason')}<textarea className="input" name="reason" required maxLength={300} rows={2} /></label>
              <button className="btn" type="submit" disabled={busy}>{label('إرسال البلاغ', 'Send report')}</button>
            </form>}
          </li>)}
        </ol>
        {canReply && <div ref={replyComposer}>
          {quoted && <div className="discussion-quote discussion-quote--composer"><span><bdi>{quoted.author}</bdi> · {quoted.body.slice(0, 150)}</span>
            <button className="btn btn-ghost" type="button" onClick={() => setQuoted(null)}>{label('إلغاء الاقتباس', 'Cancel quote')}</button></div>}
          <DiscussionComposer key={selected} lang={lang} access={access} busy={busy} onSend={write} />
        </div>}
      </>}
      {(offset > 0 || entriesCount > batchSize) && <div className="discussion-tools">
        <button className="btn" type="button" disabled={offset === 0 || loading} onClick={() => setOffset(offset - batchSize)}>{label('السابق', 'Previous')}</button>
        <button className="btn" type="button" disabled={entriesCount <= batchSize || loading} onClick={() => setOffset(offset + batchSize)}>{label('التالي', 'Next')}</button>
      </div>}
      {error && <p role="alert" className="discussion-error">{error}</p>}
      <div role="status" className="discussion-status">{busy ? label('جارٍ الإرسال…', 'Sending…') : loading ? label('جارٍ التحميل…', 'Loading…') : status}</div>
    </div>}
  </section>;
}
function DiscussionComposer({ access, lang, question, pdfPages, references, busy, onSend }: {
  access: DiscussionAccess;
  lang: Lang;
  question?: boolean;
  pdfPages?: number;
  references?: Reference[];
  busy: boolean;
  onSend: (payload: { title?: string; body: string; page?: number; image?: string; reference?: string }) => Promise<boolean>;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || preparing) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const body = String(fields.get('body') ?? '').trim();
    const title = String(fields.get('title') ?? '').trim();
    const page = Number(fields.get('page')) || undefined;
    const reference = String(fields.get('reference') ?? '') || undefined;
    const file = fields.get('image');
    if (!body || (question && !title)) return;
    setProblem('');
    setPreparing(true);
    try {
      let image: string | undefined;
      if (file instanceof File && file.size > 0) {
        image = (await prepareQuestionImage(file)).split(',')[1];
        if (atob(image).length > access.attachment_kb * 1024) throw new Error('discussion_image_limit');
      }
      if (await onSend({ title: question ? title : undefined, body, page, reference, image })) form.reset();
    } catch {
      setProblem(label('تعذر تجهيز الصورة. استخدم صورة أصغر بالصيغة JPG أو PNG أو WebP.', 'Could not prepare the image. Use a smaller JPG, PNG, or WebP.'));
    } finally {
      setPreparing(false);
    }
  }

  return <form className="discussion-form" onSubmit={event => void submit(event)}>
    {question && <div className="discussion-form-pair">
      <label>{label('عنوان السؤال', 'Question title')}<input className="input" name="title" required maxLength={140} /></label>
      {pdfPages && <label>{label('صفحة الملزمة (اختياري)', 'Lecture page (optional)')}<input className="input" name="page"
        type="number" min={1} max={pdfPages} inputMode="numeric" /></label>}
    </div>}
    {!!references?.length && <label>{label('اربط محاضرة (اختياري)', 'Link a lecture (optional)')}
      <select className="select" name="reference">
        <option value="">{label('اختر محاضرة', 'Choose a lecture')}</option>
        {references.map(reference => <option key={reference.id} value={reference.id}>{reference.title}</option>)}
      </select>
    </label>}
    <label>{question ? label('تفاصيل السؤال', 'Question details') : label('اكتب الرد', 'Write a reply')}
      <textarea className="input" name="body" required maxLength={4000} rows={3} /></label>
    {access.attachment_kb > 0 && <label>{label('صورة اختيارية', 'Optional image')} · {access.attachment_kb} KB
      <input className="input" type="file" name="image" accept="image/jpeg,image/png,image/webp" /></label>}
    {problem && <p role="alert" className="discussion-error">{problem}</p>}
    <button type="submit" className="btn btn-primary" disabled={busy || preparing}><Send size={16} />
      {preparing ? label('جارٍ التجهيز…', 'Preparing…') : question ? label('نشر السؤال', 'Post question') : label('إرسال الرد', 'Send reply')}
    </button>
  </form>;
}
