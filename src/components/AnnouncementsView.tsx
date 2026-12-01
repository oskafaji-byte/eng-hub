import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CheckCheck,
  Clock,
  FileWarning,
  Megaphone,
  Pin,
  Plus,
  Sparkles,
} from 'lucide-react';
import { Announcement, AnnouncementPriority, Lang, PlatformSettings, UserProfile } from '../types';
import { t } from '../i18n';
import { isTypingTarget } from '../lib/keyboard';

interface AnnouncementsViewProps {
  lang: Lang;
  announcements: Announcement[];
  settings: PlatformSettings;
  currentUser: UserProfile;
  readIds: string[];
  notifPermission: NotificationPermission | 'unsupported';
  onRequestNotifPermission: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onAddAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt'>) => void;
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
  settings,
  currentUser,
  readIds,
  notifPermission,
  onRequestNotifPermission,
  onMarkRead,
  onMarkAllRead,
  onAddAnnouncement,
}) => {
  const dict = t(lang);
  const [showForm, setShowForm] = useState(false);
  const [stageFilter, setStageFilter] = useState<'all' | 'mine'>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<AnnouncementPriority>('general');
  const [stage, setStage] = useState<string>('all');
  const [isPinned, setIsPinned] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showForm) {
        setShowForm(false);
        return;
      }
      if (!isTypingTarget(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key.toLowerCase() === 'n' && currentUser.role === 'admin') {
          e.preventDefault();
          setShowForm((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForm, currentUser.role]);

  const filteredAndSorted = useMemo(() => {
    return [...announcements]
      .filter((a) => {
        if (stageFilter === 'mine') {
          return a.stage === null || a.stage === currentUser.stage;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [announcements, stageFilter, currentUser.stage]);

  const unreadCount = useMemo(
    () => announcements.filter((a) => !readIds.includes(a.id)).length,
    [announcements, readIds]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    onAddAnnouncement({
      title: title.trim(),
      body: body.trim(),
      priority,
      stage: stage === 'all' ? null : Number(stage),
      isPinned,
    });
    setTitle('');
    setBody('');
    setIsPinned(false);
    setShowForm(false);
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
                ? 'تنبيهات فورية وتبليغات رسمية منظمة حسب المرحلة'
                : 'Live official notices organized by academic stage'}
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
          {currentUser.role === 'admin' && (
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

      {/* Stage Filter Pills */}
      <div className="stage-tabs" style={{ marginBottom: 4 }}>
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

      {/* Compose Announcement Form */}
      {showForm && (
        <form className="card" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="input"
            placeholder={dict.announcementTitle}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <textarea
            className="textarea"
            rows={3}
            placeholder={dict.announcementBody}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <select
              className="select"
              style={{ flex: 1, minWidth: 160 }}
              value={priority}
              onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
            >
              <option value="general">{dict.priorities.general}</option>
              <option value="urgent">{dict.priorities.urgent}</option>
              <option value="exam">{dict.priorities.exam}</option>
              <option value="schedule">{dict.priorities.schedule}</option>
            </select>
            <select
              className="select"
              style={{ flex: 1, minWidth: 160 }}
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
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600 }}>
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
              <span>{dict.pinTop}</span>
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setShowForm(false)}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary">
              {dict.postAnnouncement}
            </button>
          </div>
        </form>
      )}

      {/* Announcements List */}
      {filteredAndSorted.length === 0 && (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>
          {lang === 'ar' ? 'لا توجد تبليغات في هذا القسم حالياً.' : 'No announcements here yet.'}
        </div>
      )}

      {filteredAndSorted.map((ann) => {
        const pStyle = PRIORITY_STYLES[ann.priority];
        const isUnread = !readIds.includes(ann.id);
        return (
          <div
            key={ann.id}
            className="card card-interactive"
            onClick={() => isUnread && onMarkRead(ann.id)}
            style={{
              borderInlineStart: `4px solid ${ann.isPinned ? 'var(--primary)' : pStyle.border}`,
              background: isUnread ? 'var(--surface)' : undefined,
              boxShadow: isUnread ? '0 8px 26px rgba(79, 70, 229, 0.12)' : undefined,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div className="icon-box" style={{ width: 34, height: 34, borderRadius: 10, background: pStyle.bg, color: pStyle.color }}>
                  {pStyle.icon}
                </div>
                {ann.isPinned && <Pin size={16} color="var(--primary)" />}
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{ann.title}</h3>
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
            <p style={{ margin: '0 0 10px', whiteSpace: 'pre-line', color: 'var(--text)', lineHeight: 1.7 }}>{ann.body}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <Clock size={13} />
              <span>{formatTime(ann.createdAt)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
