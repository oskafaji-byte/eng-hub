import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Flag, MessageCircle, Save, Trash2 } from 'lucide-react';
import type { InviteCode, Lang, Material, Subject } from '../types';
import { discussionAdmin, discussionDate, discussionError, type DiscussionModeration,
  type DiscussionSettings, type DiscussionScope, type ModerationAction } from '../lib/discussions';
import './discussion.css';

export function DiscussionAdmin({ lang, materials = [], subjects = [], invites = [], scope = 'lectures', reviewOnly = false, managedOpen }: {
  lang: Lang; materials?: Material[]; subjects?: Subject[]; invites?: InviteCode[]; scope?: DiscussionScope; reviewOnly?: boolean; managedOpen?: boolean;
}) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [expanded, setExpanded] = useState(false);
  const open = managedOpen ?? expanded;
  const [saved, setSaved] = useState<DiscussionSettings | null>(null);
  const [draft, setDraft] = useState<DiscussionSettings | null>(null);
  const [panel, setPanel] = useState<'settings' | 'reports'>(reviewOnly ? 'reports' : 'settings');
  const [queue, setQueue] = useState<DiscussionModeration | null>(null);
  const [resolved, setResolved] = useState(false);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const channels = scope === 'channels';
  const stage = (value: number) => label(`المرحلة ${value}`, `Stage ${value}`);
  const actionLabels: Record<string, string> = {
    resolve: label('إغلاق البلاغ', 'Resolve report'), reopen: label('إعادة فتح البلاغ', 'Reopen report'),
    hide: label('إخفاء المنشور', 'Hide post'), restore: label('إظهار المنشور', 'Restore post'),
    mute: label('إيقاف النشر 24 ساعة', 'Mute for 24 hours'), unmute: label('رفع الإيقاف', 'Lift mute'),
    purge: label('حذف سجل النقاشات', 'Delete discussion history'), save: label('حفظ الإعدادات', 'Save settings'),
    block: label('إبعاد المستخدم', 'Block user'), lock: label('غلق المحادثة', 'Close conversation'),
    unlock: label('فتح المحادثة', 'Reopen conversation'),
    invite_stage: label('تعديل مرحلة رمز دعوة', 'Change an invitation stage'),
  };

  useEffect(() => {
    if (!open || draft || reviewOnly) return;
    let active = true;
    void discussionAdmin<DiscussionSettings>('settings', { scope }).then(settings => {
      if (active) { setSaved(settings); setDraft(settings); }
    }).catch(() => {
      if (active) setError(label('تعذر تحميل إعدادات النقاش. تحقق من تفعيل ترحيل قاعدة البيانات.', 'Could not load discussion settings. Check whether the database migration is installed.'));
    });
    return () => { active = false; };
  }, [draft, lang, open, revision, reviewOnly, scope]);

  useEffect(() => {
    if (!open || panel !== 'reports') return;
    let active = true;
    void discussionAdmin<DiscussionModeration>('reports', { resolved, offset, scope }).then(next => {
      if (active) setQueue(next);
    }).catch(failure => {
      if (active) setError(discussionError(failure, lang));
    });
    return () => { active = false; };
  }, [lang, offset, open, panel, resolved, revision, scope]);

  function update(patch: Partial<DiscussionSettings>) {
    setDraft(previous => previous && { ...previous, ...patch });
    setStatus('');
  }

  async function perform(action: () => Promise<void>, message: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await action();
      setStatus(message);
    } catch (failure) {
      setError(discussionError(failure, lang));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const { retention_available: _, ...settings } = draft;
    void perform(async () => {
      await discussionAdmin('save', { ...settings, scope });
      window.dispatchEvent(new Event('enghub-discussion-settings'));
      setSaved(draft);
    }, label('تم حفظ إعدادات النقاش.', 'Discussion settings saved.'));
  }

  function moderate(report: string, action: ModerationAction) {
    if (action === 'block' && !window.confirm(label('إبعاد هذا المستخدم من هذا القسم؟ يمكن رفع الإبعاد من البلاغ.', 'Block this user from this discussion area? You can lift the block from the report.'))) return;
    void perform(async () => {
      await discussionAdmin(action, { report, scope });
      setRevision(value => value + 1);
    }, label('تم تحديث البلاغ.', 'Report updated.'));
  }

  const subjectById = new Map(subjects.map(item => [item.id, item]));
  const filtered = materials.filter(item => {
    const subject = subjectById.get(item.subjectId);
    const name = subject ? (lang === 'ar' ? subject.nameAr : subject.nameEn) : '';
    return `${item.title} ${name}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  });

  return <section className="card discussion-admin">
    {managedOpen === undefined && <button className="discussion-heading" type="button" aria-expanded={open} onClick={() => setExpanded(!open)}>
      <span className="discussion-icon"><MessageCircle size={21} /></span>
      <span className="discussion-heading-text"><strong>{reviewOnly
        ? (channels ? label('بلاغات قنوات المرحلة', 'Stage channel reports') : label('بلاغات نقاشات المحاضرات', 'Lecture discussion reports'))
        : (channels ? label('إدارة الدردشة العامة', 'Manage program chat') : label('إدارة نقاشات المواد', 'Manage lecture discussions'))}</strong>
        <small>{label('التشغيل والصلاحيات والبلاغات والأرشيف', 'Access, reports, and the discussion archive')}</small></span>
      <ChevronDown size={18} />
    </button>}
    {open && <div className="discussion-content">
      <details className="discussion-admin-detail"><summary>{label('دليل الإدارة', 'Administration guide')}</summary>
        <p>{label('تعالج الإدارة بلاغات الإساءة من هذه اللوحة، مثل إخفاء رسالة أو إغلاق محادثة. المدير يقدر يوقف مشاركة صاحب الإساءة أو يبعده عن قسم الدردشة. للممثل المفوّض صلاحية معالجة بلاغات مرحلته. وضع الإخفاء يوقف الوصول ويحفظ الأرشيف.', 'Use the report queue to hide abusive messages or close conversations. Administrators can mute or block the author. Delegated representatives can handle reports within their stage. Disabling a discussion area preserves its archive.')}</p>
      </details>
      {!reviewOnly && <div className="discussion-tools" aria-label={label('أقسام إدارة النقاش', 'Discussion management sections')}>
        <button type="button" className="btn" aria-pressed={panel === 'settings'} onClick={() => setPanel('settings')}>{label('الإعدادات', 'Settings')}</button>
        <button type="button" className="btn" aria-pressed={panel === 'reports'} onClick={() => setPanel('reports')}><Flag size={16} />{label('البلاغات والسجل', 'Reports and activity')}</button>
      </div>}
      {panel === 'settings' && draft && <>
        <form className="discussion-form" onSubmit={save}>
          <fieldset disabled={busy}>
            <legend>{label('الوصول والنشر', 'Access and posting')}</legend>
            <div className="discussion-form-pair">
              <label>{label('حالة النقاش', 'Discussion mode')}<select className="select" value={draft.mode}
                onChange={event => update({ mode: event.target.value as DiscussionSettings['mode'] })}>
                <option value="disabled">{label('مخفي ومعطّل', 'Hidden and disabled')}</option>
                <option value="readonly">{label('ظاهر للقراءة فقط', 'Visible and read-only')}</option>
                <option value="active">{label('ظاهر ومفتوح للنشر', 'Visible and open to posting')}</option>
              </select></label>
              {!channels && <label>{label('مرحلة الدعوات العامة', 'Default stage for general invitations')}<select className="select" value={draft.default_stage}
                onChange={event => update({ default_stage: Number(event.target.value) })}>
                {[1, 2, 3, 4, 5, 6].map(value => <option key={value} value={value}>{stage(value)}</option>)}
              </select></label>}
            </div>
            {channels && <div className="discussion-checks">
              <label><input type="checkbox" checked={draft.general_channel ?? true}
                onChange={event => update({ general_channel: event.target.checked })} />{label('قناة لجميع الطلاب', 'Everyone channel')}</label>
              <label><input type="checkbox" checked={draft.stage_channel ?? true}
                onChange={event => update({ stage_channel: event.target.checked })} />{label('قنوات المراحل', 'Stage channels')}</label>
            </div>}
            <fieldset><legend>{label('المراحل المسموح لها', 'Allowed stages')}</legend>
              <div className="discussion-checks">{[1, 2, 3, 4, 5, 6].map(value => <label key={value}>
                <input type="checkbox" checked={draft.stages.includes(value)} onChange={event => update({
                  stages: event.target.checked ? [...draft.stages, value] : draft.stages.filter(item => item !== value),
                })} />{stage(value)}
              </label>)}</div>
            </fieldset>
            {!channels && <label className="discussion-check"><input type="checkbox" checked={draft.materials !== null}
              onChange={event => update({ materials: event.target.checked ? [] : null })} />{label('حصر النقاش بمحاضرات محددة', 'Restrict discussions to selected lectures')}</label>
            }{!channels && draft.materials && <div className="discussion-material-picker">
              <label>{label('ابحث في المحاضرات', 'Search lectures')}<input className="input" type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
              <div className="discussion-picker-list">{filtered.map(item => <label className="discussion-check" key={item.id}>
                <input type="checkbox" checked={draft.materials?.includes(item.id)} onChange={event => {
                  const current = draft.materials ?? [];
                  update({ materials: event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id) });
                }} />{item.title}
              </label>)}</div>
            </div>}
          </fieldset>
          <fieldset disabled={busy}>
            <legend>{label('التنبيهات والتخزين', 'Alerts and storage')}</legend>
            <label className="discussion-check"><input type="checkbox" checked={draft.notifications}
              onChange={event => update({ notifications: event.target.checked })} />{channels
              ? label('إظهار تنبيهات القنوات', 'Show channel activity alerts')
              : label('إظهار تنبيه التغييرات داخل عارض المحاضرة', 'Show new activity alerts in the lecture viewer')}</label>
            <div className="discussion-form-pair">
              <label>{label('حد صورة المرفق (كيلوبايت، 0 للتعطيل)', 'Image limit (KB, 0 to disable)')}
                <input className="input" type="number" min={0} max={160} required value={draft.attachment_kb}
                  onChange={event => update({ attachment_kb: Number(event.target.value) })} /></label>
              <label>{label('الفاصل بين منشورين (ثانية)', 'Minimum seconds between posts')}
                <input className="input" type="number" min={3} max={120} required value={draft.posting_gap}
                  onChange={event => update({ posting_gap: Number(event.target.value) })} /></label>
              {draft.retention_available && <label>{label('حذف النقاش الخامل بعد', 'Delete inactive discussions after')}
                <select className="select" value={draft.retention_days} onChange={event => update({ retention_days: Number(event.target.value) })}>
                  <option value={0}>{label('حفظ بلا مدة', 'Keep indefinitely')}</option>
                  {[7, 30, 90, 180, 365, 730].map(days => <option key={days} value={days}>{days} {label('يومًا', 'days')}</option>)}
                </select></label>}
            </div>
          </fieldset>
          <button type="submit" className="btn btn-primary" disabled={busy}><Save size={16} />{actionLabels.save}</button>
        </form>
        {!channels && invites.length > 0 && <details className="discussion-admin-detail">
          <summary>{label('تخصيص رمز دعوة لمرحلة', 'Assign an invitation to a stage')}</summary>
          <form className="discussion-form" onSubmit={event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const chosen = Number(fields.get('stage'));
            void perform(async () => { await discussionAdmin('invite_stage', { invite: String(fields.get('invite')), stage: chosen || null }); },
              label('تم حفظ مرحلة رمز الدعوة. تُطبّق عند استخدام الرمز.', 'Invitation stage saved. It applies when the code is redeemed.'));
          }}>
            <div className="discussion-form-pair">
              <label>{label('رمز الدعوة', 'Invitation code')}<select className="select" name="invite" required>
                {invites.map(invite => <option key={invite.id} value={invite.id}>{invite.label || '#'+invite.id.slice(0,8)}</option>)}
              </select></label>
              <label>{label('المرحلة عند استخدام الرمز', 'Stage on redemption')}<select className="select" name="stage">
                <option value={0}>{label('مرحلة الدعوات العامة', 'Default invitation stage')}</option>
                {[1, 2, 3, 4, 5, 6].map(value => <option key={value} value={value}>{stage(value)}</option>)}
              </select></label>
            </div>
            <button className="btn" type="submit" disabled={busy}><Save size={16} />{label('حفظ تخصيص الرمز', 'Save invitation stage')}</button>
          </form>
        </details>}
        {saved?.mode === 'disabled' && <details className="discussion-admin-detail discussion-danger">
          <summary>{label('حذف أرشيف النقاش نهائيًا', 'Permanently delete discussion archive')}</summary>
          <form className="discussion-form" onSubmit={event => {
            event.preventDefault();
            if (confirmation !== 'PURGE') return;
            void perform(async () => {
              await discussionAdmin('purge', { confirm: confirmation, scope });
              setConfirmation('');
            }, label('تم حذف الأسئلة والردود والصور والبلاغات.', 'Questions, replies, images, and reports were deleted.'));
          }}>
            <label>{label('الحذف دائم. اكتب PURGE للتأكيد.', 'Deletion is permanent. Type PURGE to confirm.')}
              <input className="input" value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" dir="ltr" />
            </label>
            <button className="btn btn-danger" type="submit" disabled={busy || confirmation !== 'PURGE'}><Trash2 size={16} />{actionLabels.purge}</button>
          </form>
        </details>}
      </>}
      {panel === 'settings' && !draft && !error && <p role="status">{label('جارٍ تحميل الإعدادات…', 'Loading settings…')}</p>}
      {panel === 'reports' && <div className="discussion-form">
        <label className="discussion-check"><input type="checkbox" checked={resolved} onChange={event => { setResolved(event.target.checked); setOffset(0); }} />
          {label('عرض البلاغات المغلقة أيضًا', 'Include closed reports')}</label>
        {queue?.reports.length === 0 && <p>{label('لا توجد بلاغات في هذه القائمة.', 'There are no reports in this list.')}</p>}
        {queue?.reports.slice(0, 60).map(report => <article className="discussion-message" key={report.id}>
          <h4>{report.material ?? (report.stage ? stage(report.stage) : label('القناة العامة', 'Everyone'))} · {report.title}</h4>
          <p className="discussion-body" dir="auto">{report.body}</p>
          <p><strong>{label('سبب البلاغ', 'Reason')}</strong> · {report.reason}</p>
          <small>{report.author} · {discussionDate(report.created_at, lang)}</small>
          <div className="discussion-tools">
            {[report.hidden ? 'restore' : 'hide', report.locked ? 'unlock' : 'lock',
              ...(report.can_mute ? (report.blocked ? ['unmute'] : [report.muted ? 'unmute' : 'mute', 'block']) : []),
              report.resolved_at ? 'reopen' : 'resolve'].map(action =>
              <button className="btn" type="button" key={action} disabled={busy}
                onClick={() => moderate(report.id, action as ModerationAction)}>{actionLabels[action]}</button>)}
          </div>
        </article>)}
        {(offset > 0 || (queue?.reports.length ?? 0) > 60) && <div className="discussion-tools">
          <button className="btn" disabled={!offset} onClick={() => setOffset(offset - 60)}>{label('السابق', 'Previous')}</button>
          <button className="btn" disabled={(queue?.reports.length ?? 0) <= 60} onClick={() => setOffset(offset + 60)}>{label('التالي', 'Next')}</button>
        </div>}
        {!reviewOnly && <details className="discussion-admin-detail"><summary>{label('آخر إجراءات الإدارة', 'Recent moderation actions')}</summary>
          <ul>{queue?.audit.map(item => <li key={item.id}>{actionLabels[item.action] ?? item.action} · {discussionDate(item.created_at, lang)}</li>)}</ul>
        </details>}
      </div>}
      {error && <p role="alert" className="discussion-error">{error}</p>}
      {error && !draft && <button type="button" className="btn" onClick={() => { setError(''); setRevision(value => value + 1); }}>
        {label('إعادة المحاولة', 'Try again')}
      </button>}
      <div className="discussion-status" role="status">{busy ? label('جارٍ الحفظ…', 'Saving…') : status}</div>
    </div>}
  </section>;
}
