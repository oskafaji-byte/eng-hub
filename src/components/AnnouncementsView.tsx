import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  Armchair,
  Check,
  CheckCheck,
  Clock,
  Copy,
  FileWarning,
  Megaphone,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Announcement, AnnouncementPriority, Lang, PlatformSettings, UserProfile } from '../types';
import { canManageAnnouncements, canPublishAnnouncements } from '../types';
import { t } from '../i18n';
import { isTypingTarget } from '../lib/keyboard';
import { AcademicPlanning } from './AcademicPlanning';

interface AnnouncementsViewProps {
  lang: Lang;
  announcements: Announcement[];
  activeAnnouncements: Announcement[];
  settings: PlatformSettings;
  currentUser: UserProfile;
  readIds: string[];
  notifPermission: NotificationPermission | 'unsupported';
  onRequestNotifPermission: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onAddAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt'>) => Promise<boolean>;
  onUpdateAnnouncement: (
    id: string,
    patch: Partial<Pick<Announcement, 'title' | 'body' | 'priority' | 'stage' | 'isPinned' | 'expiresAt'>>
  ) => void;
  onDeleteAnnouncement: (id: string) => void;
  onResendAnnouncement: (ann: Announcement) => Promise<boolean>;
}

function toLocalDateTime(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function AnnouncementExpiryField({ lang, value, onChange, minimum }: {
  lang: Lang;
  value: string | null;
  onChange: (value: string | null) => void;
  minimum?: string;
}) {
  return (
    <div className="announcement-expiry" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={value === null} onChange={(e) => onChange(e.target.checked ? null : '')} />
        {lang === 'ar' ? 'مدة مفتوحة' : 'No expiration'}
      </label>
      {value !== null && (
        <label className="announcement-expiry-date">
          <span>{lang === 'ar' ? 'تاريخ ووقت الانتهاء (بتوقيت جهازك)' : 'Expiration date and time (local time)'}</span>
          <input className="input" type="datetime-local" value={value} min={minimum}
            onChange={(e) => onChange(e.target.value)} required />
        </label>
      )}
    </div>
  );
}

const PRIORITY_STYLES: Record<
  AnnouncementPriority,
  { bg: string; color: string; border: string; icon: React.ReactNode }
> = {
  urgent: {
    bg: 'rgba(239, 68, 68, 0.14)',
    color: '#ef4444',
    border: '#ef4444',
    icon: <AlertTriangle size={15} />,
  },
  exam: {
    bg: 'rgba(245, 158, 11, 0.16)',
    color: '#d97706',
    border: '#f59e0b',
    icon: <FileWarning size={15} />,
  },
  schedule: {
    bg: 'rgba(14, 165, 233, 0.15)',
    color: '#0284c7',
    border: '#0ea5e9',
    icon: <CalendarClock size={15} />,
  },
  rooms: {
    bg: 'rgba(13, 148, 136, 0.14)',
    color: '#0f766e',
    border: '#0d9488',
    icon: <Armchair size={15} />,
  },
  general: {
    bg: 'rgba(99, 102, 241, 0.13)',
    color: '#6366f1',
    border: '#6366f1',
    icon: <Bell size={15} />,
  },
};

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  lang,
  announcements,
  activeAnnouncements,
  settings,
  currentUser,
  readIds,
  notifPermission,
  onRequestNotifPermission,
  onMarkRead,
  onMarkAllRead,
  onAddAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
  onResendAnnouncement,
}) => {
  const dict = t(lang);
  const [section, setSection] = useState<'notices' | 'schedule' | 'rooms'>('notices');
  const [showForm, setShowForm] = useState(false);
  const [stageFilter, setStageFilter] = useState<'all' | 'mine'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | AnnouncementPriority>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<AnnouncementPriority>('general');
  const [stage, setStage] = useState<string>('all');
  const [isPinned, setIsPinned] = useState(false);
  const [expiry, setExpiry] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editPriority, setEditPriority] = useState<AnnouncementPriority>('general');
  const [editStage, setEditStage] = useState<string>('all');
  const [editPinned, setEditPinned] = useState(false);
  const [editExpiry, setEditExpiry] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [resentId, setResentId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const mayPublish = canPublishAnnouncements(currentUser);
  const mayManage = canManageAnnouncements(currentUser);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteId) setConfirmDeleteId(null);
        else if (editingId) setEditingId(null);
        else if (showForm) setShowForm(false);
        return;
      }
      if (!isTypingTarget(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key.toLowerCase() === 'n' && mayPublish) {
          e.preventDefault();
          setShowForm((v) => !v);
        }
      }
    };
    if (section !== 'notices') return;
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForm, editingId, confirmDeleteId, mayPublish, section]);

  const filteredAndSorted = useMemo(() => {
    return [...announcements]
      .filter((a) => {
        if (stageFilter === 'mine' && a.stage !== null && a.stage !== currentUser.stage) {
          return false;
        }
        if (priorityFilter !== 'all' && a.priority !== priorityFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [announcements, stageFilter, priorityFilter, currentUser.stage]);

  const activeIds = useMemo(() => new Set(activeAnnouncements.map((ann) => ann.id)), [activeAnnouncements]);
  const earliestExpiry = toLocalDateTime(new Date(Date.now() + 60000).toISOString());
  const unreadCount = useMemo(
    () => activeAnnouncements.filter((a) => !readIds.includes(a.id)).length,
    [activeAnnouncements, readIds]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mayPublish || publishing || !title.trim() || !body.trim()) return;
    setPublishing(true);
    try {
      const saved = await onAddAnnouncement({
        title: title.trim(),
        body: body.trim(),
        priority,
        stage: stage === 'all' ? null : Number(stage),
        isPinned,
        expiresAt: expiry === null ? null : new Date(expiry).toISOString(),
      });
      if (!saved) return;
      setTitle('');
      setBody('');
      setIsPinned(false);
      setExpiry(null);
      setShowForm(false);
    } finally {
      setPublishing(false);
    }
  };

  const startEditing = (ann: Announcement) => {
    setEditingId(ann.id);
    setEditTitle(ann.title);
    setEditBody(ann.body);
    setEditPriority(ann.priority);
    setEditStage(ann.stage ? String(ann.stage) : 'all');
    setEditPinned(ann.isPinned);
    setEditExpiry(ann.expiresAt ? toLocalDateTime(ann.expiresAt) : null);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = (e: React.FormEvent, ann: Announcement) => {
    e.preventDefault();
    if (!editTitle.trim() || !editBody.trim()) return;
    const previousExpiry = ann.expiresAt ? toLocalDateTime(ann.expiresAt) : null;
    onUpdateAnnouncement(ann.id, {
      ...(editExpiry !== previousExpiry && { expiresAt: editExpiry === null ? null : new Date(editExpiry).toISOString() }),
      title: editTitle.trim(),
      body: editBody.trim(),
      priority: editPriority,
      stage: editStage === 'all' ? null : Number(editStage),
      isPinned: editPinned,
    });
    setEditingId(null);
  };

  const handleCopy = async (ann: Announcement) => {
    try {
      await navigator.clipboard.writeText(`${ann.title}\n\n${ann.body}`);
      setCopiedId(ann.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const formatTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <nav className="academic-nav" aria-label={lang === 'ar' ? 'أقسام التبليغات' : 'Notice sections'}>
        {([{ id: 'notices', label: dict.announcements, Icon: Megaphone },
          { id: 'schedule', label: dict.priorities.schedule, Icon: CalendarClock },
          { id: 'rooms', label: dict.priorities.rooms, Icon: Armchair }] as const).map(({ id, label, Icon }) => (
          <button type="button" className="btn" key={id} aria-pressed={section === id} onClick={() => setSection(id)}>
            <Icon size={17} /> {label}
          </button>
        ))}
      </nav>
      {section !== 'notices' ? (
        <AcademicPlanning key={section} section={section} lang={lang} settings={settings} user={currentUser} />
      ) : <>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="icon-box" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
            <Megaphone size={21} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{dict.announcements}</h2>
              {unreadCount > 0 && <span className="unread-pill">{unreadCount}</span>}
            </div>
            <small style={{ color: 'var(--text-muted)' }}>
              {lang === 'ar'
                ? 'تنبيهات فورية وتبليغات رسمية منظمة حسب المرحلة والأهمية'
                : 'Live official notices organized by stage and priority'}
            </small>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {unreadCount > 0 && (
            <button type="button" className="btn" onClick={onMarkAllRead}>
              <CheckCheck size={16} color="var(--success)" />
              {dict.markAllRead}
            </button>
          )}
          {mayPublish && (
            <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
              <Plus size={17} />
              {dict.postAnnouncement}
            </button>
          )}
        </div>
      </div>

      {/* Browser Notification Permission Banner */}
      {notifPermission !== 'unsupported' && (
        <div
          className="card"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '12px 16px',
            background:
              notifPermission === 'granted'
                ? 'var(--success-soft)'
                : notifPermission === 'denied'
                ? 'var(--danger-soft)'
                : 'var(--primary-soft)',
            borderColor: 'transparent',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
            {notifPermission === 'granted' ? (
              <BellRing size={19} color="var(--success)" />
            ) : notifPermission === 'denied' ? (
              <BellOff size={19} color="var(--danger)" />
            ) : (
              <Bell size={19} color="var(--primary)" />
            )}
            <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              {notifPermission === 'granted'
                ? dict.notificationsEnabled
                : notifPermission === 'denied'
                ? dict.notificationsBlocked
                : dict.notifBannerDesc}
            </span>
          </div>
          {notifPermission === 'default' && (
            <button type="button" className="btn btn-primary" onClick={onRequestNotifPermission}>
              <BellRing size={15} />
              {dict.enableNotifications}
            </button>
          )}
        </div>
      )}

      <details className="notice-filters">
      <summary className="btn">
        <SlidersHorizontal size={16} aria-hidden="true" />
        {lang === 'ar' ? 'تصفية التبليغات' : 'Filter notices'}
        {(stageFilter === 'mine' || priorityFilter !== 'all') && (
          <span className="notice-filters-active">
            {[stageFilter === 'mine' ? dict.myStageOnly : '', priorityFilter !== 'all' ? dict.priorities[priorityFilter] : ''].filter(Boolean).join(' · ')}
          </span>
        )}
      </summary>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="stage-tabs" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`stage-pill ${stageFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStageFilter('all')}
          >
            {dict.allStages} ({announcements.length})
          </button>
          <button
            type="button"
            className={`stage-pill ${stageFilter === 'mine' ? 'active' : ''}`}
            onClick={() => setStageFilter('mine')}
          >
            {dict.myStageOnly} ({dict.stageNames[currentUser.stage - 1]})
          </button>
        </div>

        <div className="stage-tabs" style={{ marginBottom: 0 }}>
          {(['all', 'urgent', 'exam', 'schedule', 'rooms', 'general'] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`stage-pill ${priorityFilter === p ? 'active' : ''}`}
              onClick={() => setPriorityFilter(p)}
            >
              {p === 'all' ? (lang === 'ar' ? 'كل الأولويات' : 'All Priorities') : dict.priorities[p]}
            </button>
          ))}
        </div>
      </div>
      </details>

      {/* Compose Announcement Form */}
      {showForm && (
        <form className="card announcement-compose" onSubmit={handleSubmit}>
          <input
            className="input announcement-compose-title"
            aria-label={dict.announcementTitle}
            placeholder={dict.announcementTitle}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <select
            className="select announcement-compose-select"
            aria-label={lang === 'ar' ? 'أولوية التبليغ' : 'Announcement priority'}
            value={priority}
            onChange={(e) => {
              const next = e.target.value as AnnouncementPriority;
              if (next === 'schedule' || next === 'rooms') setSection(next);
              else setPriority(next);
            }}
          >
            <option value="general">{dict.priorities.general}</option>
            <option value="urgent">{dict.priorities.urgent}</option>
            <option value="exam">{dict.priorities.exam}</option>
            <option value="schedule">{dict.priorities.schedule}</option>
            <option value="rooms">{dict.priorities.rooms}</option>
          </select>
          <select
            className="select announcement-compose-select"
            aria-label={lang === 'ar' ? 'المرحلة' : 'Stage'}
            value={stage}
            onChange={(e) => setStage(e.target.value)}
          >
            <option value="all">{dict.allStages}</option>
            {settings.activeStages.map((s) => (
              <option key={s} value={s}>
                {dict.stageNames[s - 1]}
              </option>
            ))}
          </select>
          <label className="announcement-compose-pin">
            <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
            <span>{dict.pinTop}</span>
          </label>
          <AnnouncementExpiryField lang={lang} value={expiry} onChange={setExpiry} minimum={earliestExpiry} />
          <div className="announcement-compose-actions">
            <button type="button" className="btn" onClick={() => setShowForm(false)}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={publishing}>
              <Send size={15} />
              {lang === 'ar' ? 'نشر' : 'Publish'}
            </button>
          </div>
          <textarea
            className="textarea announcement-compose-body"
            aria-label={dict.announcementBody}
            rows={3}
            placeholder={dict.announcementBody}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        </form>
      )}

      {/* Announcements List */}
      {filteredAndSorted.length === 0 && (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>
          {lang === 'ar' ? 'لا توجد تبليغات مطابقة في هذا القسم حالياً.' : 'No matching announcements here yet.'}
        </div>
      )}

      {filteredAndSorted.map((ann) => {
        const pStyle = PRIORITY_STYLES[ann.priority];
        const isActive = activeIds.has(ann.id);
        const isUnread = isActive && !readIds.includes(ann.id);
        const isEditingThis = editingId === ann.id;

        return (
          <div
            key={ann.id}
            className="card"
            onClick={() => isUnread && !isEditingThis && onMarkRead(ann.id)}
            style={{
              borderInlineStart: `4px solid ${ann.isPinned ? 'var(--primary)' : pStyle.border}`,
              boxShadow: isUnread ? '0 8px 26px rgba(79, 70, 229, 0.14)' : undefined,
            }}
          >
            {isEditingThis ? (
              <form
                onSubmit={(e) => handleSaveEdit(e, ann)}
                onClick={(e) => e.stopPropagation()}
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <input
                  className="input"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
                <textarea
                  className="textarea"
                  rows={3}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  required
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <select
                    className="select"
                    style={{ flex: 1, minWidth: 150 }}
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as AnnouncementPriority)}
                  >
                    <option value="general">{dict.priorities.general}</option>
                    <option value="urgent">{dict.priorities.urgent}</option>
                    <option value="exam">{dict.priorities.exam}</option>
                    <option value="schedule">{dict.priorities.schedule}</option>
                    <option value="rooms">{dict.priorities.rooms}</option>
                  </select>
                  <select
                    className="select"
                    style={{ flex: 1, minWidth: 150 }}
                    value={editStage}
                    onChange={(e) => setEditStage(e.target.value)}
                  >
                    <option value="all">{dict.allStages}</option>
                    {settings.activeStages.map((s) => (
                      <option key={s} value={s}>
                        {dict.stageNames[s - 1]}
                      </option>
                    ))}
                  </select>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600 }}>
                    <input type="checkbox" checked={editPinned} onChange={(e) => setEditPinned(e.target.checked)} />
                    <span>{dict.pinTop}</span>
                  </label>
                </div>
                <AnnouncementExpiryField lang={lang} value={editExpiry} onChange={setEditExpiry}
                  minimum={ann.expiresAt && editExpiry === toLocalDateTime(ann.expiresAt) ? undefined : earliestExpiry} />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn" onClick={() => setEditingId(null)}>
                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button type="submit" className="btn btn-primary">
                    <Check size={15} />
                    {lang === 'ar' ? 'حفظ التعديل' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div
                      className="icon-box"
                      style={{ width: 36, height: 36, borderRadius: 10, background: pStyle.bg, color: pStyle.color }}
                    >
                      {pStyle.icon}
                    </div>
                    {ann.isPinned && <Pin size={16} color="var(--primary)" />}
                    <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>{ann.title}</h3>
                    {isUnread && (
                      <span
                        className="badge"
                        style={{
                          background: 'var(--danger)',
                          color: '#fff',
                          fontSize: '0.7rem',
                        }}
                      >
                        <Sparkles size={11} />
                        {dict.newBadge}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge" style={{ background: pStyle.bg, color: pStyle.color }}>
                      {dict.priorities[ann.priority]}
                    </span>
                    <span className="badge" style={{ background: 'var(--surface-2)', color: 'var(--text-muted)' }}>
                      {ann.stage ? dict.stageNames[ann.stage - 1] : dict.allStages}
                    </span>
                  </div>
                </div>

                <p style={{ margin: '0 0 12px', whiteSpace: 'pre-line', color: 'var(--text)', lineHeight: 1.8 }}>
                  {ann.body}
                </p>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    paddingTop: 10,
                    borderTop: '1px solid var(--border)',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <Clock size={13} />
                    <span>{formatTime(ann.createdAt)}</span>
                    {ann.expiresAt && (
                      <span>
                        {isActive ? (lang === 'ar' ? 'ينتهي' : 'Expires') : (lang === 'ar' ? 'انتهى' : 'Expired')}
                        {' · '}{formatTime(ann.expiresAt)}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                      onClick={() => void handleCopy(ann)}
                    >
                      {copiedId === ann.id ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                      {copiedId === ann.id ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}
                    </button>

                    {mayManage && (
                      <>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                          onClick={() => onUpdateAnnouncement(ann.id, { isPinned: !ann.isPinned })}
                        >
                          {ann.isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                          {ann.isPinned ? (lang === 'ar' ? 'إلغاء التثبيت' : 'Unpin') : lang === 'ar' ? 'تثبيت' : 'Pin'}
                        </button>
                        {mayPublish && isActive && <button
                          type="button"
                          className="btn"
                          style={{ padding: '5px 10px', fontSize: '0.78rem', color: 'var(--primary)' }}
                          onClick={async () => {
                            if (!await onResendAnnouncement(ann)) return;
                            setResentId(ann.id);
                            setTimeout(() => setResentId(null), 2200);
                          }}
                        >
                          <Send size={13} />
                          {resentId === ann.id
                            ? lang === 'ar'
                              ? 'تمت إعادة الإرسال'
                              : 'Resent'
                            : lang === 'ar'
                            ? 'إعادة إرسال'
                            : 'Resend'}
                        </button>}
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                          onClick={() => startEditing(ann)}
                        >
                          <Pencil size={13} />
                          {lang === 'ar' ? 'تعديل' : 'Edit'}
                        </button>
                        {confirmDeleteId === ann.id ? (
                          <>
                            <button
                              type="button"
                              className="btn"
                              style={{
                                padding: '5px 10px',
                                fontSize: '0.78rem',
                                background: 'var(--danger)',
                                color: '#fff',
                                borderColor: 'var(--danger)',
                              }}
                              onClick={() => {
                                onDeleteAnnouncement(ann.id);
                                setConfirmDeleteId(null);
                              }}
                            >
                              {lang === 'ar' ? 'تأكيد' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '5px 10px', fontSize: '0.78rem', color: 'var(--danger)' }}
                            onClick={() => setConfirmDeleteId(ann.id)}
                          >
                            <Trash2 size={13} />
                            {lang === 'ar' ? 'حذف' : 'Delete'}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })}
      </>}
    </div>
  );
};
