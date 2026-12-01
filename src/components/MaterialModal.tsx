import React, { useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  ExternalLink,
  MessageSquare,
  Pin,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { Comment, Lang, Material, UserProfile } from '../types';
import { t } from '../i18n';

interface MaterialModalProps {
  lang: Lang;
  material: Material;
  comments: Comment[];
  isOfflineSaved: boolean;
  currentUser: UserProfile;
  onClose: () => void;
  onToggleOffline: (id: string) => void;
  onAddComment: (materialId: string, body: string) => void;
  onTogglePinComment: (commentId: string) => void;
  onSaveAiSummary: (materialId: string, summary: string) => void;
}

export const MaterialModal: React.FC<MaterialModalProps> = ({
  lang,
  material,
  comments,
  isOfflineSaved,
  currentUser,
  onClose,
  onToggleOffline,
  onAddComment,
  onTogglePinComment,
  onSaveAiSummary,
}) => {
  const dict = t(lang);
  const [commentText, setCommentText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(material.id, commentText.trim());
    setCommentText('');
  };

  const handleGenerateAi = () => {
    setAiLoading(true);
    setTimeout(() => {
      const generated =
        lang === 'ar'
          ? `• الفكرة الأساسية: ${material.title}\n• نقاط المراجعة المهمة: ركّز على التعاريف والقوانين الرئيسية والأمثلة المحلولة.\n• سؤال تدريبي (MCQ): ما هي الخطوة الأولى عند تطبيق مفاهيم "${material.title}"؟`
          : `• Core Topic: ${material.title}\n• Key Study Points: Focus on fundamental equations and solved examples.\n• Practice MCQ: Which principle governs the primary workflow in "${material.title}"?`;
      onSaveAiSummary(material.id, generated);
      setAiLoading(false);
    }, 500);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{material.title}</h2>
            {material.description && (
              <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {material.description}
              </p>
            )}
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className={`btn ${isOfflineSaved ? 'btn-primary' : ''}`}
            onClick={() => onToggleOffline(material.id)}
          >
            {isOfflineSaved ? <BookmarkCheck size={16} /> : <BookmarkPlus size={16} />}
            {isOfflineSaved ? dict.savedOffline : dict.saveOffline}
          </button>
          <a className="btn" href={material.fileUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={16} />
            {dict.openExternal}
          </a>
          <button type="button" className="btn" onClick={handleGenerateAi} disabled={aiLoading}>
            <Sparkles size={16} />
            {aiLoading ? '...' : dict.generateAiSummary}
          </button>
        </div>

        {/* In-App Preview */}
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 12,
            overflow: 'hidden',
            background: 'var(--surface-2)',
            marginBottom: 16,
          }}
        >
          {material.fileUrl.startsWith('blob:') ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--danger)', fontWeight: 600 }}>
              {lang === 'ar'
                ? 'هذا الملف رُفع بالنسخة القديمة كرابط مؤقت (blob) ولا يمكن فتحه على الأجهزة الأخرى. يرجى إعادة رفعه من جديد.'
                : 'This file was uploaded as a temporary local blob link and cannot be opened. Please re-upload it.'}
            </div>
          ) : material.fileType === 'image' ? (
            <img
              src={material.fileUrl}
              alt={material.title}
              style={{ width: '100%', maxHeight: 380, objectFit: 'contain', display: 'block' }}
            />
          ) : material.fileType === 'pdf' ? (
            <div>
              <iframe
                src={material.fileUrl}
                title={material.title}
                style={{ width: '100%', height: 380, border: 'none', display: 'block' }}
              />
              <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <small style={{ color: 'var(--text-muted)' }}>
                  {lang === 'ar' ? 'إذا لم تظهر المعاينة على هاتفك:' : 'If preview does not load on mobile:'}
                </small>
                <a href={material.fileUrl} target="_blank" rel="noreferrer" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '0.82rem' }}>
                  <ExternalLink size={14} />
                  {dict.openExternal}
                </a>
              </div>
            </div>
          ) : (
            <div style={{ padding: 24, textAlign: 'center' }}>
              <a href={material.fileUrl} target="_blank" rel="noreferrer" className="btn btn-primary">
                <ExternalLink size={16} />
                {dict.openExternal}
              </a>
            </div>
          )}
        </div>

        {/* AI Summary Box */}
        {material.aiSummary && (
          <div
            style={{
              background: 'var(--primary-soft)',
              borderRadius: 12,
              padding: 14,
              marginBottom: 18,
              whiteSpace: 'pre-line',
              fontSize: '0.9rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--primary)', marginBottom: 6 }}>
              <Sparkles size={16} />
              <span>{dict.aiSummaryTitle}</span>
            </div>
            {material.aiSummary}
          </div>
        )}

        {/* Contextual Q&A */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 10 }}>
            <MessageSquare size={18} />
            <span>
              {dict.qaTitle} ({comments.length})
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            {comments.map((c) => (
              <div
                key={c.id}
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: c.isPinnedAnswer ? '1px solid var(--success)' : '1px solid var(--border)',
                  background: c.isPinnedAnswer ? 'rgba(16, 185, 129, 0.08)' : 'var(--surface-2)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{c.authorName}</strong>
                    {c.authorRole === 'admin' && (
                      <span className="badge" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                        {dict.roleAdmin}
                      </span>
                    )}
                    {c.isPinnedAnswer && (
                      <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--success)' }}>
                        <Pin size={12} /> {dict.pinned}
                      </span>
                    )}
                  </div>
                  {currentUser.role === 'admin' && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                      onClick={() => onTogglePinComment(c.id)}
                    >
                      <Pin size={13} />
                      {dict.pinAnswer}
                    </button>
                  )}
                </div>
                <div style={{ fontSize: '0.92rem' }}>{c.body}</div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSendComment} style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={dict.writeComment}
            />
            <button type="submit" className="btn btn-primary">
              <Send size={16} />
              {dict.send}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
