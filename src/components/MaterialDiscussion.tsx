import {lectureUrl} from '../lib/lectureRoute'
import {hit as pulseHit} from '../lib/pulse'
import {learnSubmitted} from '../lib/sanadWordMemory';
import {periodKey} from '../lib/period'
import { GuideDialog } from './GuideDialog';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bell, BellOff, BookOpen, Check, ChevronDown, ChevronUp, Flag, ImagePlus, Link2, LockKeyhole, MessageCircle, Pencil, Pin, Plus, Reply, Search, Send, Smile, X } from 'lucide-react';
import type { Lang, Material, UserProfile } from '../types';
import { discussionDate, discussionError, discussionPreference, discussionRequest, saveDiscussionPreference,
  type DiscussionAccess, type DiscussionPost, type DiscussionQuestion, type DiscussionThread } from '../lib/discussions';
import { prepareQuestionImage } from '../lib/studyQuestionImage';
import './discussion.css';
import {useContext} from 'react';
import {ToggleContext} from './ToolOptions';

type Reference = { id: string; title: string };
type PendingMessage = { thread: string | null; body: string; sent: boolean };
const imageOnlyMessage = 'صورة مرفقة';
const lectureOnlyMessage = 'محاضرة مرفقة';
const topics=[['#سؤال','صندوق الأسئلة','Question box'],['#مساهمة','مكتبة الطلاب','Contributions'],['#مقترح','مقترحات','Suggestions'],['#مذاكرة','مجموعات مذاكرة','Study groups']];
type Props = { viewer: UserProfile; lang: Lang } & (
  { material: Material; currentPage?:number; pageCount?: number; channel?: never }
  | { material?: never; currentPage?:never; pageCount?: never; channel: {
    requestedTag?:string;handled?:()=>void;stage: number; references: Reference[]; onOpenReference: (id: string) => void;
  } }
);

function sourcePageUrl(material: Material, page: number) {
  if (material.fileType !== 'pdf') return undefined;
  try {
    const url = new URL(lectureUrl(material.fileUrl), location.href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    url.hash = `page=${page}`;
    return url.href;
  } catch {
    return undefined;
  }
}

export function MaterialDiscussion({ material, viewer, lang, currentPage, pageCount, channel }: Props) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const materialId = material?.id;
  const stage = channel?.stage;
  const destination = useMemo(() => materialId ?? { stage: stage ?? 0 }, [materialId, stage]);
  const [access, setAccess] = useState<DiscussionAccess | null>(null);
  const [open, setOpen] = useState(Boolean(channel));
  const [correction,setCorrection]=useState(false)
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [editingReply, setEditingReply] = useState<string | null>(null);
  const [quoted, setQuoted] = useState<Pick<DiscussionPost, 'id' | 'author' | 'body'> | null>(null);
  const [reactionPicker, setReactionPicker] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const showTopics=useContext(ToggleContext).topics;
  const [searchOpen, setSearchOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [entries, setEntries] = useState<DiscussionQuestion[]>([]);
  const [thread, setThread] = useState<DiscussionThread | null>(null);
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState<PendingMessage | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [fetchError, setFetchError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const replyComposer = useRef<HTMLDivElement>(null);
  const conversationList = useRef<HTMLUListElement>(null);
  const followLatest = useRef(true);
  const lastQuery = useRef('');
  const loadedView = useRef('');
  const deviceKey = `${periodKey('enghub-discussion:')}${viewer.id}:${materialId ?? `channel:${stage}`}`;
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
  }, [destination, stage, viewer.id, viewer.cloudAccount]);

  const mode = access?.mode;
  const latest = access?.latest;
  useEffect(() => {
    if (!latest || (!open && seen) || (channel && document.visibilityState !== 'visible')) return;
    setSeen(latest);
    saveDiscussionPreference(`${deviceKey}:seen`, latest);
  }, [deviceKey, latest, open, seen]);

  useEffect(() => {
    if (!open || !mode) return;
    const view = JSON.stringify([destination, selected, offset, query, viewer.id]);
    const delay = !selected && query && lastQuery.current !== query ? 220 : 0;
    let request: AbortController | undefined;
    async function refresh() {
      if (document.visibilityState !== 'visible' || request) return;
      lastQuery.current = query;
      const controller = new AbortController();
      request = controller;
      const firstLoad = loadedView.current !== view;
      if (firstLoad) setLoading(true);
      try {
        if (selected) {
          const next = await discussionRequest<DiscussionThread>(destination, viewer, 'thread', { thread: selected, offset }, controller.signal);
          if (controller.signal.aborted) return;
          setThread(next);
        } else {
          const next = await discussionRequest<DiscussionQuestion[]>(destination, viewer, 'list', { query, offset }, controller.signal);
          if (controller.signal.aborted) return;
          setEntries(next);
        }
        loadedView.current = view;
        setFetchError('');
        setPending(current => current?.sent && current.thread === selected ? null : current);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof Error && failure.message === 'discussion_unavailable') {
          setThread(null);
          setEntries([]);
          if (!selected) setAccess(null);
        }
        if (firstLoad) setFetchError(discussionError(failure, lang));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
        request = undefined;
      }
    }
    const initial = window.setTimeout(refresh, delay);
    const interval = window.setInterval(refresh, channel ? 4000 : 8000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
      request?.abort();
    };
  }, [lang, destination, mode, offset, open, query, selected, version, stage, viewer.id, viewer.cloudAccount]);

  useEffect(() => {
    const list = conversationList.current;
    if (list && offset === 0 && !query && followLatest.current) list.scrollTop = list.scrollHeight;
  }, [entries, offset, pending, query, selected]);

  const requestedTag=channel?.requestedTag;
  useEffect(()=>{
    if(!requestedTag||busy)return;
    if(showTopics){
      setSelected(null);setThread(null);setOffset(0);setCreating(false);
      setSearchOpen(true);setQuery(requestedTag);
    }
    channel?.handled?.();
  },[requestedTag,busy,showTopics]);
  if (!access) return null;
  const writable = access.mode === 'active' && !access.muted;
  const canReply = writable && !thread?.locked;
  const unread = access.notifications && !mutedAlerts && !open && Boolean(seen && latest && latest > seen);
  const batchSize = selected ? 30 : 20;
  const entriesCount = selected ? thread?.posts.length ?? 0 : entries.length;

  function choose(id: string | null) {
    pulseHit('discussion');setSelected(id);
    setThread(null);
    setOffset(0);
    setCreating(false);
    setReport(null);
    setEditingReply(null);
    setQuoted(null);
    setReactionPicker(null);
    setPictures({});
    setPending(null);
    setError('');
    setFetchError('');
    setStatus('');
    followLatest.current = true;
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
    if (busy) return false;
    const preview = { thread: selected, body: payload.body, sent: false };
    if (channel) {
      followLatest.current = true;
      setPending(preview);
    }
    const success = await run(async () => {
      if (selected) {
        await discussionRequest(destination, viewer, 'reply', { ...payload, thread: selected, reply_to: quoted?.id });
        setQuoted(null);
      } else {
        const id = await discussionRequest<string>(destination, viewer, 'create', payload);
        if (channel) {
          followLatest.current = true;
          setQuery('');
          setSearchOpen(false);
          setOffset(0);
        } else {
          choose(id);
        }
      }
      learnSubmitted(payload.body,viewer.id);
      if (channel) setPending({ ...preview, sent: true });
      setVersion(v => v + 1);
      setStatus(label('تم النشر.', 'Posted.'));
    });
    if (!success && channel) setPending(null);
    return success;
  }

  function changePost(operation: 'accept' | 'pin' | 'react', post?: string, emoji?: string) {
    void run(async () => {
      await discussionRequest(destination, viewer, operation, { thread: selected, post, emoji });
      if(operation==='accept'&&!thread?.posts.some(p=>p.id===post&&p.accepted))pulseHit('helpful');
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
  const visibleEntries = entries.slice(0, 20);
  if (channel) visibleEntries.sort((first, second) => Date.parse(first.created_at ?? first.updated_at) - Date.parse(second.created_at ?? second.updated_at));
  const authorName = (author: string, role: DiscussionPost['role']) =>
    role === 'student' ? `${label('طالب', 'Student')} ${author}` : author;
  const messagePreview = (body: string) => body === imageOnlyMessage ? label(imageOnlyMessage, 'Attached image')
    : body === lectureOnlyMessage ? label(lectureOnlyMessage, 'Linked lecture') : body;
  const pendingBubble = pending && pending.thread === selected && <li className="discussion-message discussion-pending">
    <div className="discussion-message-meta"><strong>{label('أنت', 'You')}</strong>
      <small>{pending.sent ? label('تم الإرسال', 'Sent') : label('جارٍ الإرسال…', 'Sending…')}</small></div>
    <p className="discussion-body" dir="auto">{messagePreview(pending.body)}</p>
  </li>;

  return <section className="discussion" aria-label={channel ? label('محادثات القناة', 'Channel conversations') : label('نقاش المحاضرة', 'Lecture discussion')}>
    {!channel && <button className="discussion-heading" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="discussion-icon"><MessageCircle size={20} /></span>
      <span className="discussion-heading-text"><strong>{label('نقاش المحاضرة', 'Lecture discussion')}</strong>
        <small>{label('اسأل زملاءك أو ابحث في الأجوبة', 'Ask classmates or search the answers')}</small></span>
      {unread && <span className="discussion-unread"><Bell size={15} />{label('جديد', 'New')}</span>}
      {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
    </button>}
    {open && <div className="discussion-content">
      <div className={channel&&!selected?"discussion-tools chat-quick":"discussion-tools"}>
      {!channel && <GuideDialog topic="discussion" lang={lang} title={label("دليل نقاش المحاضرة", "Lecture discussion guide")}>
        <p>{label('عندي نفس السؤال يضيف ❓ وجواب مفيد يضيف ✅. اضغط مجدداً لإلغاء تفاعلك.','Same question adds ❓ and Helpful answer adds ✅. Press again to undo.')}</p>
        <p>{label('اسأل عن فكرة أو صفحة في هذه المحاضرة. اختر «ردّ على هذه الرسالة» للاقتباس، أو الابتسامة للتفاعل، أو «تعديل الرد» لتصحيح ردّك. تقدر تبلغ عن الإساءة أو تكتم تنبيه المحاضرة.', 'Ask about a concept or page in this lecture. Use “Reply to this message” to quote it, the smile button to react, or “Edit reply” to correct your own response. You can report abuse or mute lecture alerts.')}</p>
      </GuideDialog>}
        {selected ? <button className="btn" type="button" disabled={busy} onClick={() => choose(null)}>
          {channel ? label('الرجوع للدردشة', 'Back to chat') : label('كل الأسئلة', 'All questions')}</button>
          : channel ? <button className="btn" type="button" aria-label={label('بحث','Search')} aria-expanded={searchOpen} onClick={() => {
            setSearchOpen(!searchOpen);
            if (searchOpen) { setQuery(''); setOffset(0); followLatest.current = true; }
          }}><Search size={16} />{label('بحث', 'Search')}</button>
          : <label className="discussion-search"><Search size={17} /><input type="search" data-sanad-field="search" value={query}
            aria-label={label('ابحث في هذا النقاش', 'Search this discussion')} placeholder={label('ابحث في الأسئلة والأجوبة', 'Search questions and answers')}
            maxLength={130} onChange={event => { setQuery(event.target.value); setOffset(0); }} /></label>}
        {!channel && !selected && writable && <button className="btn btn-primary" type="button" onClick={() => {setCorrection(false);setCreating(!creating || correction)}} aria-expanded={creating}>
          <Plus size={17} /> {label('اسأل زملاءك', 'Ask classmates')}
        </button>}
        {material && !selected && writable && <button type="button" className="btn" onClick={()=>{setCorrection(true);setCreating(!creating||!correction)}}>{label('خطأ علمي','Report an error')}</button>}
        {access.notifications && <button className="btn btn-icon" type="button" aria-pressed={mutedAlerts}
          aria-label={label('كتم تنبيه هذا النقاش', 'Mute this discussion’s alert')} onClick={() => {
            setMutedAlerts(!mutedAlerts);
            saveDiscussionPreference(`${deviceKey}:mute`, mutedAlerts ? '0' : '1');
          }}>{mutedAlerts ? <BellOff size={17} /> : <Bell size={17} />}</button>}
      {showTopics&&channel&&!selected&&<>
        {topics.map(([tag,ar,en],index)=><button title={label(ar,en)} className="btn" type="button" key={tag} aria-pressed={query===tag}
          onClick={()=>{setSearchOpen(query!==tag);setOffset(0);setQuery(query===tag?'':tag)}}>
          {label(['الأسئلة','المكتبة','مقترحات','مجموعات'][index],['Questions','Library','Ideas','Groups'][index])}</button>)}
      </>}
      </div>
      {channel && !selected && searchOpen && <label className="discussion-search discussion-channel-search"><Search size={17} />
        <input type="search" data-sanad-field="search" value={query} aria-label={label('ابحث في رسائل القناة', 'Search channel messages')}
          placeholder={label('ابحث في الرسائل', 'Search messages')} maxLength={130} autoFocus
          onChange={event => { setQuery(event.target.value); setOffset(0); }} />
      </label>}
      {postingNotice}
      {creating && !selected && writable && <DiscussionComposer key={correction?'correction':'question'} correction={correction} currentPage={currentPage} lang={lang} access={access} busy={busy}
        question pdfPages={material?.fileType === 'pdf' ? pageCount ?? 10000 : undefined} references={channel?.references} onSend={write} />}
      {!selected && <ul className={channel ? 'discussion-list discussion-channel-messages' : 'discussion-list'}
        ref={channel ? conversationList : undefined} onScroll={event => {
          const list = event.currentTarget;
          followLatest.current = list.scrollHeight - list.scrollTop - list.clientHeight < 32;
        }}>
        {visibleEntries.map(item => <li key={item.id}>
          <button type="button" disabled={busy} onClick={() => choose(item.id)} className="discussion-item">
            {channel ? <span className="discussion-channel-message">
              <strong>{item.pinned && <Pin size={14} />}<bdi>{authorName(item.author, item.role)}</bdi></strong>
              <span dir="auto">{messagePreview(item.preview)}</span>
            </span> : <span><strong>{item.pinned && <Pin size={14} />} {item.title}</strong><small>{item.preview}</small></span>}
            <span className="discussion-item-meta">
              {channel && <time dateTime={item.created_at ?? item.updated_at}>
                {discussionDate(item.created_at ?? item.updated_at, lang)}
              </time>}
              {item.answered && <span className="discussion-accepted"><Check size={14} /> {label('مجاب', 'Answered')}</span>}
              {item.locked && <span><LockKeyhole size={14} />{label('مغلقة', 'Closed')}</span>}
              <span><MessageCircle size={14} /> {item.replies}{channel && label(' رد', ' replies')}</span>
            </span>
          </button>
        </li>)}
        {pendingBubble}
      </ul>}
      {!loading && !error && !fetchError && !selected && entries.length === 0 && !pending && <p className="discussion-empty">
        {query.trim() ? label('ماكو نتائج لهذا البحث.', 'No matching questions.') : channel
          ? label('ماكو رسائل في هذه القناة بعد.', 'No messages in this channel yet.')
          : label('ماكو أسئلة لهذه المحاضرة بعد.', 'No questions for this lecture yet.')}
      </p>}
      {selected && thread && <>
        <header className="discussion-thread-heading">
          <h4>{channel ? label('الرسالة وردودها', 'Message and replies') : thread.title}</h4>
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
              <strong>{authorName(post.author, post.role)}</strong>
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
              <label>{label('نص الرد', 'Reply text')}<textarea className="input" name="body" data-sanad-field="chat" rows={3} required maxLength={4000} defaultValue={post.body} autoFocus /></label>
              <div className="discussion-tools"><button className="btn btn-primary" type="submit" disabled={busy || !canReply}>{label('حفظ التعديل', 'Save edit')}</button>
                <button className="btn" type="button" onClick={() => setEditingReply(null)}>{label('إلغاء', 'Cancel')}</button></div>
            </form> : (post.body !== imageOnlyMessage || !post.has_image) && <p className="discussion-body" dir="auto">{messagePreview(post.body)}</p>}
            {post.has_image && (pictures[post.id] ? <img className="discussion-image"
              src={`data:image/jpeg;base64,${pictures[post.id]}`} alt={label('صورة مرفقة بالنقاش', 'Image attached to the discussion')} />
              : <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => {
                const image = await discussionRequest<string>(destination, viewer, 'image', { thread: selected, post: post.id });
                if (image) setPictures(current => ({ ...current, [post.id]: image }));
              })}>{label('عرض الصورة', 'View image')}</button>)}
            <div className="discussion-tools">
              {post.accepted && <span className="discussion-accepted"><Check size={16} /> {label('أفادت صاحب السؤال', 'Helped the question author')}</span>}
              {showTopics&&channel&&post.id===selected&&post.body.startsWith('#مقترح')&&<button type="button" className="btn" disabled={!canReply||busy}
                aria-pressed={post.reactions?.some(r=>r.emoji==='👍'&&r.mine)??false} onClick={()=>changePost('react',post.id,'👍')}>
                {label('أؤيد المقترح','Upvote')} · {post.reactions?.find(r=>r.emoji==='👍')?.count??0}</button>}
              {!channel && !post.mine && canReply &&
                <button className="btn" type="button" disabled={busy}
                  aria-pressed={post.reactions?.some(r=>r.emoji===(post.id===selected?'❓':'✅')&&r.mine)??false}
                  onClick={()=>changePost('react',post.id,post.id===selected?'❓':'✅')}>
                  {post.id===selected?label('عندي نفس السؤال ❓','Same question ❓'):label('جواب مفيد ✅','Helpful answer ✅')}
                </button>}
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
          {pendingBubble}
        </ol>
        {canReply && <div ref={replyComposer}>
          {quoted && <div className="discussion-quote discussion-quote--composer"><span><bdi>{quoted.author}</bdi> · {quoted.body.slice(0, 150)}</span>
            <button className="btn btn-ghost" type="button" onClick={() => setQuoted(null)}>{label('إلغاء الاقتباس', 'Cancel quote')}</button></div>}
          <DiscussionComposer key={selected} lang={lang} access={access} busy={busy} chat={Boolean(channel)} onSend={write} />
        </div>}
      </>}
      {(offset > 0 || entriesCount > batchSize) && <div className="discussion-tools">
        <button className="btn" type="button" disabled={offset === 0 || loading} onClick={() => setOffset(offset - batchSize)}>
          {channel && !selected ? label('رسائل أحدث', 'Newer messages') : label('السابق', 'Previous')}</button>
        <button className="btn" type="button" disabled={entriesCount <= batchSize || loading} onClick={() => setOffset(offset + batchSize)}>
          {channel && !selected ? label('رسائل أقدم', 'Older messages') : label('التالي', 'Next')}</button>
      </div>}
      {channel && !selected && writable && <DiscussionComposer key="channel-message" lang={lang} access={access} busy={busy}
        chat newMessage references={channel.references} onSend={write} />}
      {(error || fetchError) && <p role="alert" className="discussion-error">{error || fetchError}</p>}
      <div role="status" className="discussion-status">{busy ? label('جارٍ الإرسال…', 'Sending…') : loading ? label('جارٍ التحميل…', 'Loading…') : status}</div>
    </div>}
  </section>;
}
function DiscussionComposer({ correction,currentPage,access, lang, question, pdfPages, references, busy, chat, newMessage, onSend }: {
  access: DiscussionAccess;
  lang: Lang;
  question?: boolean;
  correction?:boolean; currentPage?:number;
  pdfPages?: number;
  references?: Reference[];
  busy: boolean;
  chat?: boolean;
  newMessage?: boolean;
  onSend: (payload: { title?: string; body: string; page?: number; image?: string; reference?: string }) => Promise<boolean>;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState('');
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [fileName, setFileName] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [topic,setTopic]=useState('');
  const showTopics=useContext(ToggleContext).topics;
  const extrasId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const sending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || sending.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const body = String(fields.get('body') ?? '').trim();
    const title = String(fields.get('title') ?? '').trim();
    const page = Number(fields.get('page')) || undefined;
    const reference = String(fields.get('reference') ?? '') || undefined;
    const file = fields.get('image');
    const hasImage = access.attachment_kb > 0 && file instanceof File && file.size > 0;
    if ((!body && (!chat || (!hasImage && !reference))) || (question && !title)) {
      setProblem(label('اكتب رسالة أو أضف مرفقًا.', 'Write a message or add an attachment.'));
      return;
    }
    sending.current = true;
    setProblem('');
    setPreparing(true);
    try {
      let image: string | undefined;
      if (hasImage) {
        image = (await prepareQuestionImage(file, access.attachment_kb * 1024)).split(',')[1];
      }
      const message = (topic?topic+' ':'')+(body || (image ? imageOnlyMessage : lectureOnlyMessage));
      if(message.length>4000){setProblem(label('اختصر الرسالة لتتسع للتصنيف','Shorten the message to include the topic'));return}
      const generatedTitle = newMessage ? Array.from(message.replace(/\s+/g, ' ')).slice(0, 120).join('').trim() : undefined;
      if (await onSend({ title: question ? title : generatedTitle, body: message, page, reference, image })) {
        form.reset();
        setTopic('');
        setExtrasOpen(false);
        setFileName('');
        setReferenceId('');
      }
    } catch {
      setProblem(label(`تعذر تجهيز الصورة ضمن حد ${access.attachment_kb} كيلوبايت. جرّب صورة JPG أو PNG أو WebP أصغر.`,
        `Could not prepare the image within ${access.attachment_kb} KB. Try a smaller JPG, PNG, or WebP image.`));
    } finally {
      sending.current = false;
      setPreparing(false);
    }
  }

  if (chat) {
    const canAttach = (showTopics&&newMessage) || access.attachment_kb > 0 || Boolean(references?.length);
    const linkedLecture = references?.find(reference => reference.id === referenceId);
    const messageLabel = newMessage ? label('اكتب رسالة', 'Write a message') : label('اكتب الرد', 'Write a reply');
    return <form className="discussion-chat-composer" onSubmit={event => void submit(event)}>
      {canAttach && <div id={extrasId} className="discussion-composer-extras" hidden={!extrasOpen}>
        {showTopics&&newMessage&&<label>{label('نوع المشاركة','Post type')}
          <select className="select" value={topic} onChange={e=>setTopic(e.target.value)} disabled={busy||preparing}>
            <option value="">{label('رسالة عادية','Message')}</option>
            {topics.map(([tag,ar,en])=><option value={tag} key={tag}>{label(ar,en)}</option>)}
          </select>{topic==='#سؤال'&&<small>{label('يظهر الطالب برمز ثابت يمكن ربط مشاركاته به. تظهر أسماء المشرفين. تجنّب التفاصيل الشخصية.','Students use a persistent alias. Staff names remain visible. Avoid identifying details.')}</small>}</label>}
        {!!references?.length && <label><Link2 size={16} />{label('ربط محاضرة', 'Link a lecture')}
          <select className="select" name="reference" value={referenceId} onChange={event => setReferenceId(event.target.value)} disabled={busy || preparing}>
            <option value="">{label('اختر المحاضرة', 'Choose a lecture')}</option>
            {references.map(reference => <option key={reference.id} value={reference.id}>{reference.title}</option>)}
          </select>
        </label>}
        {access.attachment_kb > 0 && <>
          <button className="btn" type="button" onClick={() => fileInput.current?.click()} disabled={busy || preparing}>
            <ImagePlus size={17} />{label('إرفاق صورة', 'Attach image')} · {access.attachment_kb} KB
          </button>
          <input hidden ref={fileInput} type="file" name="image" accept="image/jpeg,image/png,image/webp"
            onChange={event => setFileName(event.target.files?.[0]?.name ?? '')} />
        </>}
      </div>}
      {(fileName || linkedLecture || topic) && <div className="discussion-attachments">
        {topic&&<span>{topic}<button type="button" className="btn btn-icon btn-ghost" disabled={busy||preparing} aria-label={label('إزالة التصنيف','Remove topic')} onClick={()=>setTopic('')}><X size={14}/></button></span>}
        {fileName && <span><bdi>{fileName}</bdi><button type="button" className="btn btn-icon btn-ghost" disabled={busy || preparing}
          aria-label={label('إزالة الصورة', 'Remove image')} onClick={() => {
            if (fileInput.current) fileInput.current.value = '';
            setFileName('');
          }}><X size={14} /></button></span>}
        {linkedLecture && <span><bdi>{linkedLecture.title}</bdi><button type="button" className="btn btn-icon btn-ghost" disabled={busy || preparing}
          aria-label={label('إزالة رابط المحاضرة', 'Remove lecture link')} onClick={() => setReferenceId('')}><X size={14} /></button></span>}
      </div>}
      <div className="discussion-composer-row">
        {canAttach && <button type="button" className="btn btn-icon" aria-label={label('إضافة مرفق', 'Add attachment')}
          title={label('إضافة مرفق', 'Add attachment')} aria-controls={extrasId} aria-expanded={extrasOpen}
          onClick={() => setExtrasOpen(!extrasOpen)} disabled={busy || preparing}><Plus size={21} /></button>}
        <textarea className="input" name="body" data-sanad-field="chat" aria-label={messageLabel} placeholder={topic||messageLabel} dir="auto"
          maxLength={4000} rows={1} readOnly={busy || preparing}
          onChange={() => { if (problem) setProblem(''); }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }} />
        <button type="submit" className="btn btn-primary btn-icon" disabled={busy || preparing}
          title={label('إرسال', 'Send')} aria-label={preparing ? label('جارٍ التجهيز…', 'Preparing…') : label('إرسال', 'Send')}>
          <Send size={18} />
        </button>
      </div>
      {problem && <p role="alert" className="discussion-error">{problem}</p>}
    </form>;
  }

  return <form className="discussion-form" onSubmit={event => void submit(event)}>
    {question && <div className="discussion-form-pair">
      {correction&&<p>{label('اكتب التصحيح ومصدره. يظهر لزملائك في نقاش المحاضرة عند النشر.','Describe the correction and source. Posting shares it in the lecture discussion.')}</p>}
      <label>{label('عنوان السؤال', 'Question title')}<input className="input" name="title" defaultValue={correction?label('مراجعة خطأ علمي','Scientific correction'):''} required maxLength={140} /></label>
      {pdfPages && <label>{label('صفحة الملزمة (اختياري)', 'Lecture page (optional)')}<input className="input" name="page"
        type="number" defaultValue={correction?currentPage:undefined} min={1} max={pdfPages} inputMode="numeric" /></label>}
    </div>}
    {!!references?.length && <label>{label('اربط محاضرة (اختياري)', 'Link a lecture (optional)')}
      <select className="select" name="reference">
        <option value="">{label('اختر محاضرة', 'Choose a lecture')}</option>
        {references.map(reference => <option key={reference.id} value={reference.id}>{reference.title}</option>)}
      </select>
    </label>}
    <label>{question ? label('تفاصيل السؤال', 'Question details') : label('اكتب الرد', 'Write a reply')}
      <textarea className="input" name="body" data-sanad-field="chat" required maxLength={4000} rows={3} /></label>
    {access.attachment_kb > 0 && <label>{label('صورة اختيارية', 'Optional image')} · {access.attachment_kb} KB
      <input className="input" type="file" name="image" accept="image/jpeg,image/png,image/webp" /></label>}
    {problem && <p role="alert" className="discussion-error">{problem}</p>}
    <button type="submit" className="btn btn-primary" disabled={busy || preparing}><Send size={16} />
      {preparing ? label('جارٍ التجهيز…', 'Preparing…') : question ? label('نشر السؤال', 'Post question') : label('إرسال الرد', 'Send reply')}
    </button>
  </form>;
}
