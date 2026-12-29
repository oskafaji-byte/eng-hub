import {serverBrowser} from '../lib/studentSessionPreview'
import {chatFilters,type FilterName} from '../lib/sanadSections';
import {StudyTopics} from './StudyTopics'
import {periodKey} from '../lib/period'
import {scopeName} from '../lib/period'
import {LiveQuiz} from './LiveQuiz'
import { useEffect, useState } from 'react';
import { Bell, Globe2, GraduationCap, MessageCircle } from 'lucide-react';
import type { Lang, Material, Subject, UserProfile } from '../types';
import { discussionChannels, discussionPreference, saveDiscussionPreference, type DiscussionChannels } from '../lib/discussions';
import { supabase } from '../lib/supabase';
import { DiscussionAdmin } from './DiscussionAdmin';
import { MaterialDiscussion } from './MaterialDiscussion';
import { GuideDialog } from './GuideDialog';

export function useProgramChat(viewerId?: string, cloudAccount?: boolean) {
  const [result, setResult] = useState<{ viewer: string; channels: DiscussionChannels | null; unread: Record<number, number> }>();
  useEffect(() => {
    if (!viewerId || !supabase) return;
    const client = supabase;
    let request: AbortController | undefined;
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const channels = await discussionChannels({ id: viewerId, cloudAccount }, current.signal);
        if (current.signal.aborted) return;
        let unread: Record<number, number> = {};
        if (channels?.notifications) {
          const stages = channels.general ? [0, ...channels.stages] : channels.stages;
          const since = Array<string | null>(7).fill(null);
          for (const stage of stages) {
            const key = `${periodKey('enghub-discussion:')}${viewerId}:channel:${stage}`;
            if (discussionPreference(`${key}:mute`) === '1') continue;
            const seen = discussionPreference(`${key}:seen`);
            if (seen) since[stage] = seen;
            else saveDiscussionPreference(`${key}:seen`, channels.activity[stage] ?? new Date().toISOString());
          }
          const count = await client.rpc(scopeName('enghub_program_chat_unread'), {
            device: cloudAccount ? null : serverBrowser(viewerId), since,
          }).abortSignal(current.signal);
          if (!count.error) unread = count.data ?? {};
        }
        if (!current.signal.aborted) setResult({ viewer: viewerId, channels, unread });
      } catch {
        // Keep the previous access state during a temporary failure.
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener('visibilitychange', refresh);
    let update: number | undefined;
    const preferencesChanged = (event: Event) => {
      if (event instanceof StorageEvent && !event.key?.startsWith(`${periodKey('enghub-discussion:')}${viewerId}:channel:`)) return;
      window.clearTimeout(update);
      update = window.setTimeout(refresh, 250);
    };
    window.addEventListener('enghub-discussion-preference', preferencesChanged);
    window.addEventListener('storage', preferencesChanged);
    window.addEventListener('enghub-discussion-settings', refresh);
    window.addEventListener('online', refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.clearTimeout(update);
      window.removeEventListener('enghub-discussion-preference', preferencesChanged);
      window.removeEventListener('storage', preferencesChanged);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('enghub-discussion-settings', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [viewerId, cloudAccount]);
  return result?.viewer === viewerId ? result : undefined;
}

export function ProgramChat({ requested,handled,viewer, channels, materials, subjects, lang, onOpenReference }: {
  requested?:boolean|FilterName;handled?:()=>void;
  viewer: UserProfile;
  channels: DiscussionChannels;
  materials: Material[];
  subjects: Subject[];
  lang: Lang;
  onOpenReference: (id: string) => void;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const key = `enghub-program-chat:${viewer.id}:channel`;
  const [topics,toggle]=useState(false)
  useEffect(()=>{if(requested===true){toggle(true);handled?.()}else if(requested){toggle(false)}},[requested])
  const [preferred, setPreferred] = useState(() => Number(discussionPreference(key)));
  const [, redraw] = useState(0);
  const stages = channels.general ? [0, ...channels.stages] : channels.stages;
  const active = stages.includes(preferred) ? preferred : stages[0];
  const referenceStage = active || channels.own_stage;
  const subjectIds = new Set(subjects.filter(subject => subject.stage === referenceStage).map(subject => subject.id));
  const references = materials.filter(material => subjectIds.has(material.subjectId)).sort((a, b) => a.title.localeCompare(b.title, lang));

  useEffect(() => {
    const refresh = () => redraw(n => n + 1);
    window.addEventListener('enghub-discussion-preference', refresh);
    return () => window.removeEventListener('enghub-discussion-preference', refresh);
  }, []);

  function hasUnseen(stage: number) {
    if (!channels.notifications || stage === active) return false;
    const prefix = `${periodKey('enghub-discussion:')}${viewer.id}:channel:${stage}`;
    const seen = discussionPreference(`${prefix}:seen`);
    const latest = channels.activity[stage];
    return Boolean(seen && latest && latest > seen && discussionPreference(`${prefix}:mute`) !== '1');
  }

  return <section className="program-chat">
    <header className="program-chat-header card">
      <div className="program-chat-title">
        <span className="discussion-icon"><MessageCircle size={23} /></span>
        <h2>{label('الدردشة العامة', 'Program chat')}</h2>
      </div>
      <nav className="program-chat-channels" aria-label={label('قنوات الدردشة', 'Chat channels')}>
        {stages.map(stage => <button key={stage} type="button" className="btn" aria-pressed={!topics && stage === active}
          onClick={() => {
            toggle(false);setPreferred(stage);
            try { localStorage.setItem(key, String(stage)); } catch { /* The choice is kept for this visit. */ }
          }}>
          {stage === 0 ? <Globe2 size={18} /> : <GraduationCap size={19} />}
          {stage === 0 ? label('عام لجميع الطلاب', 'Everyone') : label(`المرحلة ${stage}`, `Stage ${stage}`)}
          {hasUnseen(stage) && <span className="discussion-unread"><Bell size={14} />{label('جديد', 'New')}</span>}
        </button>)}
      </nav>
      <GuideDialog topic="chat" lang={lang} title={label('دليل الدردشة العامة', 'Program chat guide')}>
        <div className="program-chat-guide">
          <h3>{label('وين تكتب سؤالك؟', 'Where should you ask?')}</h3>
          <dl><dt>{label('المناقشات الدراسية','Study discussions')}</dt><dd>{label('اختار المادة وافتح النقاش المثبّت أو الأرشيف. اضغط علامة الاستفهام بجانب المرحلة للتدريب.','Pick a subject and open a pinned or archived topic. Use the question mark beside the stage for training.')}</dd>
            <dt>{label('عام لجميع الطلاب', 'Everyone')}</dt>
            <dd>{label('للأسئلة المشتركة عن استخدام البرنامج وتنظيم الدراسة، ويراها طلاب المراحل المسموح لها.', 'For shared questions about the app and organizing study. Students in allowed stages can see them.')}</dd>
            <dt>{label('قناة المرحلة', 'Stage channel')}</dt>
            <dd>{label('للواجبات أو تنظيم المراجعة مع طلاب مرحلتك. المرحلة تُحدد حسب دعوتك أو حسابك.', 'For assignments and review groups with students in your stage. Your invitation or account sets your stage.')}</dd>
            <dt>{label('نقاش المحاضرة', 'Lecture discussion')}</dt>
            <dd>{label('لسؤال عن فكرة أو صفحة محددة. افتح المحاضرة وانزل إلى «نقاش المحاضرة».', 'For a question about a specific concept or page. Open the lecture and scroll to “Lecture discussion.”')}</dd>
          </dl>
          <h3>{label('النشر والرد', 'Posting and replying')}</h3>
          <p>{label('الرقم بجانب «الدردشة العامة» يحسب الرسائل والردود الجديدة بالقنوات غير المكتومة. عند فتح القناة تُزال رسائلها من العدّاد.', 'The number beside Program chat counts new messages and replies in unmuted channels. Opening a channel clears its messages from the count.')}</p>
          <p>{label('اكتب رسالتك أسفل القناة واضغط إرسال. إذا احتجت تربط محاضرة أو ترفق صورة، افتح علامة «+» بجانب خانة الكتابة. اضغط على رسالة لقراءة ردودها، أو استخدم زر «بحث» للعثور على رسالة قديمة. داخل الردود تقدر تقتبس رسالة وتعدّل ردّك وتتفاعل معها.', 'Type a message at the bottom of the channel and send it. Select “+” beside the composer to link a lecture or attach an image if enabled. Select a message to read its replies, or use Search to find an earlier message. Within a thread, you can quote a message, edit your own reply, and react.')}</p>
          <p>{label('تظهر رسالتك فور الضغط على إرسال مع حالة الإرسال، وتتحدث الرسائل والردود تلقائيًا ما دامت القناة مفتوحة ومتّصلة بالإنترنت.', 'Your message appears as soon as you send it with its delivery status. Messages and replies update automatically while the channel is open and online.')}</p>
          <p>{label('يظهر الطالب باسم مستعار ثابت على متصفحه مثل «طالب ‎#A12BC3‎». يظهر المدير والممثل بالاسم المسجّل وصفتهما. استخدم الجرس لكتم تنبيه القناة و«إبلاغ» عند وجود إساءة. المحادثة المغلقة تبقى للقراءة.', 'Students appear under a browser pseudonym, such as “Student #A12BC3.” Administrators and representatives appear by their account name and role. Use the bell to mute a channel and “Report” to report abuse. Closed conversations remain readable.')}</p>
        </div>
          <p>{label('من قناة المرحلة افتح «اختبار مباشر». ينشئ المدير أو المدرس أو الممثل المخوّل سؤالاً ويشارك الرمز. أدخل الرمز واختر مرة واحدة. تظهر النتيجة عند الإنهاء أو بعد عشر دقائق.','In a stage channel open Live quiz. Admins and authorized teachers or representatives create a question and shares its code. Join and choose once. Results appear on close or after ten minutes.')}</p>
          <p>{label('من + اختر نوع المشاركة وأرسلها. أزرار الأسئلة والمكتبة والمقترحات والمجموعات تبحث بالوسم داخل القناة. اضغط الزر مرة أخرى للإلغاء. افتح المقترح واضغط «أؤيد المقترح» للتصويت أو سحبه بنفس تفاعل 👍. مجموعات المذاكرة نقاشات يراها أعضاء القناة.', 'Choose a post type under + before sending. Questions, Library, Ideas and Groups filter by channel tag. Press again to clear. Open a suggestion and toggle Upvote using the same 👍 reaction. Study group threads are visible to channel members.')}</p>
          <p>{label('لإظهار تصنيفات المشاركات عند تفعيلها، اختر «متقدم» من الشريط الرئيسي.', 'Select Advanced in the main bar to see enabled post categories.')}</p>
      </GuideDialog>
    </header>
    {!!channels.stages.length && <div className="program-chat-channels topic-navigation">
      <button className="btn" data-sanad="topics" aria-pressed={topics} onClick={()=>toggle(!topics)}>{label('المناقشات الدراسية','Study discussions')}</button>
      {topics && <>
        <button className="btn" onClick={()=>toggle(false)}>{label('رجوع للدردشة','Back to chat')}</button>
        {channels.stages.map(s=><button className="btn" key={s} aria-pressed={(active||channels.stages[0])===s} onClick={()=>setPreferred(s)}>{label('المرحلة','Stage')} {s}</button>)}
      </>}
    </div>}
    {topics&&channels.stages.length?<>
    <StudyTopics key={viewer.id+':'+(active||channels.stages[0])} viewer={viewer} lang={lang} stage={active||channels.stages[0]} subjects={subjects} materials={materials} onOpenReference={onOpenReference}/></>:<>
    {!!active&&<LiveQuiz key={viewer.id+':'+active} viewer={viewer} stage={active} lang={lang}/>}
    <MaterialDiscussion key={`${viewer.id}:${active}`} viewer={viewer} lang={lang}
      channel={{ stage: active, references, onOpenReference, requestedTag:typeof requested==="string"?chatFilters[requested]:undefined, handled }} /></>}
    {channels.moderator && <>
      <DiscussionAdmin lang={lang} scope="channels" reviewOnly />
      <DiscussionAdmin lang={lang} scope="lectures" reviewOnly />
    </>}
  </section>;
}
