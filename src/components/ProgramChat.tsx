import { useEffect, useState } from 'react';
import { Bell, CircleHelp, Globe2, GraduationCap, MessageCircle } from 'lucide-react';
import type { Lang, Material, Subject, UserProfile } from '../types';
import { discussionChannels, discussionPreference, type DiscussionChannels } from '../lib/discussions';
import { DiscussionAdmin } from './DiscussionAdmin';
import { MaterialDiscussion } from './MaterialDiscussion';

export function useProgramChat(viewerId?: string, cloudAccount?: boolean) {
  const [result, setResult] = useState<{ viewer: string; channels: DiscussionChannels | null }>();
  useEffect(() => {
    if (!viewerId) return;
    let request: AbortController | undefined;
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const channels = await discussionChannels({ id: viewerId, cloudAccount }, current.signal);
        if (!current.signal.aborted) setResult({ viewer: viewerId, channels });
      } catch {
        // Keep the previous access state during a temporary failure.
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('enghub-discussion-settings', refresh);
    window.addEventListener('online', refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('enghub-discussion-settings', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [viewerId, cloudAccount]);
  return result?.viewer === viewerId ? result?.channels ?? null : null;
}

export function ProgramChat({ viewer, channels, materials, subjects, lang, onOpenReference }: {
  viewer: UserProfile;
  channels: DiscussionChannels;
  materials: Material[];
  subjects: Subject[];
  lang: Lang;
  onOpenReference: (id: string) => void;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const key = `enghub-program-chat:${viewer.id}:channel`;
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
    const prefix = `enghub-discussion:${viewer.id}:channel:${stage}`;
    const seen = discussionPreference(`${prefix}:seen`);
    const latest = channels.activity[stage];
    return Boolean(seen && latest && latest > seen && discussionPreference(`${prefix}:mute`) !== '1');
  }

  return <section className="program-chat">
    <header className="program-chat-header card">
      <div className="program-chat-title">
        <span className="discussion-icon"><MessageCircle size={23} /></span>
        <div><h2>{label('الدردشة العامة', 'Program chat')}</h2>
          <p>{label('أسئلة الدراسة والنقاش بين الطلاب', 'Study questions and student conversations')}</p></div>
      </div>
      <details className="program-chat-help">
        <summary className="btn"><CircleHelp size={17} />{label('دليل الاستخدام', 'User guide')}</summary>
        <div className="program-chat-guide">
          <h3>{label('وين تكتب سؤالك؟', 'Where should you ask?')}</h3>
          <dl>
            <dt>{label('عام لجميع الطلاب', 'Everyone')}</dt>
            <dd>{label('للأسئلة المشتركة عن استخدام البرنامج وتنظيم الدراسة، ويراها طلاب المراحل المسموح لها.', 'For shared questions about the app and organizing study. Students in allowed stages can see them.')}</dd>
            <dt>{label('قناة المرحلة', 'Stage channel')}</dt>
            <dd>{label('للواجبات أو تنظيم المراجعة مع طلاب مرحلتك. المرحلة تُحدد حسب دعوتك أو حسابك.', 'For assignments and review groups with students in your stage. Your invitation or account sets your stage.')}</dd>
            <dt>{label('نقاش المحاضرة', 'Lecture discussion')}</dt>
            <dd>{label('لسؤال عن فكرة أو صفحة محددة. افتح المحاضرة وانزل إلى «نقاش المحاضرة».', 'For a question about a specific concept or page. Open the lecture and scroll to “Lecture discussion.”')}</dd>
          </dl>
          <h3>{label('النشر والرد', 'Posting and replying')}</h3>
          <p>{label('اكتب رسالتك أسفل القناة واضغط إرسال. إذا احتجت تربط محاضرة أو ترفق صورة، افتح علامة «+» بجانب خانة الكتابة. اضغط على رسالة لقراءة ردودها، أو استخدم زر «بحث» للعثور على رسالة قديمة. داخل الردود تقدر تقتبس رسالة وتعدّل ردّك وتتفاعل معها.', 'Type a message at the bottom of the channel and send it. Select “+” beside the composer to link a lecture or attach an image if enabled. Select a message to read its replies, or use Search to find an earlier message. Within a thread, you can quote a message, edit your own reply, and react.')}</p>
          <p>{label('تظهر رسالتك فور الضغط على إرسال مع حالة الإرسال، وتتحدث الرسائل والردود تلقائيًا ما دامت القناة مفتوحة ومتّصلة بالإنترنت.', 'Your message appears as soon as you send it with its delivery status. Messages and replies update automatically while the channel is open and online.')}</p>
          <p>{label('يظهر الطالب باسم مستعار ثابت على متصفحه مثل «طالب ‎#A12BC3‎». يظهر المدير والممثل بالاسم المسجّل وصفتهما. استخدم الجرس لكتم تنبيه القناة و«إبلاغ» عند وجود إساءة. المحادثة المغلقة تبقى للقراءة.', 'Students appear under a browser pseudonym, such as “Student #A12BC3.” Administrators and representatives appear by their account name and role. Use the bell to mute a channel and “Report” to report abuse. Closed conversations remain readable.')}</p>
        </div>
      </details>
    </header>
    <nav className="program-chat-channels" aria-label={label('قنوات الدردشة', 'Chat channels')}>
      {stages.map(stage => <button key={stage} type="button" className="btn" aria-pressed={stage === active}
        onClick={() => {
          setPreferred(stage);
          try { localStorage.setItem(key, String(stage)); } catch { /* The choice is kept for this visit. */ }
        }}>
        {stage === 0 ? <Globe2 size={18} /> : <GraduationCap size={19} />}
        {stage === 0 ? label('عام لجميع الطلاب', 'Everyone') : label(`المرحلة ${stage}`, `Stage ${stage}`)}
        {hasUnseen(stage) && <span className="discussion-unread"><Bell size={14} />{label('جديد', 'New')}</span>}
      </button>)}
    </nav>
    <MaterialDiscussion key={`${viewer.id}:${active}`} viewer={viewer} lang={lang}
      channel={{ stage: active, references, onOpenReference }} />
    {channels.moderator && <>
      <DiscussionAdmin lang={lang} scope="channels" reviewOnly />
      <DiscussionAdmin lang={lang} scope="lectures" reviewOnly />
    </>}
  </section>;
}
