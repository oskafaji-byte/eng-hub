import React, { useState } from 'react';
import { Bell, Megaphone, Pin, Plus } from 'lucide-react';
import { Announcement, AnnouncementPriority, Lang, PlatformSettings, UserProfile } from '../types';
import { t } from '../i18n';

interface AnnouncementsViewProps {
  lang: Lang;
  announcements: Announcement[];
  settings: PlatformSettings;
  currentUser: UserProfile;
  onAddAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt'>) => void;
}

const PRIORITY_COLORS: Record<AnnouncementPriority, { bg: string; color: string }> = {
  urgent: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444' },
  exam: { bg: 'rgba(245, 158, 11, 0.16)', color: '#d97706' },
  schedule: { bg: 'rgba(14, 165, 233, 0.15)', color: '#0284c7' },
  general: { bg: 'rgba(100, 116, 139, 0.15)', color: '#64748b' },
};

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  lang,
  announcements,
  settings,
  currentUser,
  onAddAnnouncement,
}) => {
  const dict = t(lang);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<AnnouncementPriority>('general');
  const [stage, setStage] = useState<string>('all');
  const [isPinned, setIsPinned] = useState(false);

  const sorted = [...announcements].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Megaphone size={22} color="var(--primary)" />
          <h2 style={{ margin: 0 }}>{dict.announcements}</h2>
        </div>
        {currentUser.role === 'admin' && (
          <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
            <Plus size={17} />
            {dict.postAnnouncement}
          </button>
        )}
      </div>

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
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
              <span>{dict.pinTop}</span>
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary">
              {dict.postAnnouncement}
            </button>
          </div>
        </form>
      )}

      {sorted.map((ann) => {
        const style = PRIORITY_COLORS[ann.priority];
        return (
          <div
            key={ann.id}
            className="card"
            style={{
              borderInlineStart: ann.isPinned ? '4px solid var(--primary)' : undefined,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {ann.isPinned && <Pin size={16} color="var(--primary)" />}
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{ann.title}</h3>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <span className="badge" style={{ background: style.bg, color: style.color }}>
                  <Bell size={12} />
                  {dict.priorities[ann.priority]}
                </span>
                <span className="badge" style={{ background: 'var(--surface-2)', color: 'var(--text-muted)' }}>
                  {ann.stage ? dict.stageNames[ann.stage - 1] : dict.allStages}
                </span>
              </div>
            </div>
            <p style={{ margin: 0, whiteSpace: 'pre-line', color: 'var(--text)' }}>{ann.body}</p>
            <small style={{ display: 'block', marginTop: 10, color: 'var(--text-muted)' }}>
              {new Date(ann.createdAt).toLocaleString(lang === 'ar' ? 'ar-IQ' : 'en-US')}
            </small>
          </div>
        );
      })}
    </div>
  );
};
