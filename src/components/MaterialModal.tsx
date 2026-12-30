import {lectureUrl} from '../lib/lectureRoute'
import {requestSecret} from './SecretInput'
import {SummaryVote} from './SummaryVote'
import {hit as pulseHit} from '../lib/pulse'
import { cloudUploadMaterialFile, directUploadThreshold } from '../lib/cloud';
import {isCloudConfigured} from '../lib/supabase';
import {ImageClarity} from './ImageClarity'
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Bot,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_MATERIAL_CATEGORIES, Lang, Material, MaterialCategory, MaterialDeletionResult, Subject, UserProfile } from '../types';
import { t } from '../i18n';
import { MaterialDiscussion } from './MaterialDiscussion';
import { PageGuide } from './PageGuide';
import { PdfReadingPreview } from './PdfReadingPreview';
import { notesKey } from './ReaderNotes';
import { askMaterialAiTutor, generateMaterialAiSummary } from '../lib/ai';
import { readRememberedJob, readSummaryJob, rememberSummaryJob, startSummaryJob } from '../lib/aiSummaryJobs';
import { getOfflineCachedBlobUrl } from '../lib/offlineCache';
import { readPdfMetadata } from '../lib/pdfMetadata';
import { readReadingProgress, saveReadingProgress } from '../lib/readingProgress';
import { readTutorHistory, saveTutorHistory, tutorHistoryEvent, tutorHistoryKey } from '../lib/tutorHistory';

function renderInlineBold(line: string): React.ReactNode {
  const cleaned = line.replace(/`([^`]+)`/g, '$1');
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx}>{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function renderFormattedAiText(text: string): React.ReactNode {
  return text.split('\n').map((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) return <div key={idx} style={{ height: 6 }} />;
    if (line === '---' || line === '***') {
      return <hr key={idx} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }} />;
    }
    if (/^#{1,6}\s+/.test(line)) {
      const heading = line.replace(/^#{1,6}\s+/, '').replace(/\*\*/g, '');
      return (
        <div key={idx} style={{ fontWeight: 800, color: 'var(--primary)', marginTop: 8, marginBottom: 4 }}>
          {heading}
        </div>
      );
    }
    if (line.startsWith('* ')) {
      return (
        <div key={idx} style={{ marginBottom: 3, paddingInlineStart: 8 }}>
          • {renderInlineBold(line.slice(2))}
        </div>
      );
    }
    return (
      <div key={idx} style={{ marginBottom: 2 }}>
        {renderInlineBold(rawLine)}
      </div>
    );
  });
}

interface MaterialModalProps {
  lang: Lang;
  material: Material;
  subjects: Subject[];
  isOfflineSaved: boolean;
  currentUser: UserProfile;
  activeCategories?: MaterialCategory[];
  initialEditMode?: boolean;
  initialPage?: number;
  onClose: () => void;
  onToggleOffline: (id: string) => Promise<boolean> | void;
  onSaveAiSummary: (materialId: string, summary: string, persist?: boolean) => void;
  onDeleteAiSummary: (materialId: string) => Promise<void>;
  onUpdateMaterial: (id: string, patch: Partial<Material>, detach: boolean) => Promise<void>;
  onDeleteMaterial: (id: string) => Promise<MaterialDeletionResult>;
}

export const MaterialModal: React.FC<MaterialModalProps> = ({
  lang,
  material,
  subjects,
  isOfflineSaved,
  currentUser,
  activeCategories = ALL_MATERIAL_CATEGORIES,
  initialEditMode = false,
  initialPage,
  onClose,
  onToggleOffline,
  onSaveAiSummary,
  onDeleteAiSummary,
  onUpdateMaterial,
  onDeleteMaterial,
}) => {
  const dict = t(lang);
  const [aiLoading, setAiLoading] = useState(false);
  const summaryBox=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const box=summaryBox.current
    if(!box||!window.IntersectionObserver)return
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){pulseHit('summary');observer.disconnect()}})
    observer.observe(box)
    return ()=>observer.disconnect()
  },[material.aiSummary])
  const jobKey = `enghub-ai-summary:${currentUser.id}:${material.id}`;
  const [backgroundJob, setBackgroundJob] = useState<{ key: string; id: string } | null>(null);
  const activeJob = backgroundJob?.key === jobKey ? backgroundJob : null;
  const saveSummaryRef = useRef(onSaveAiSummary);
  const summaryBusy = aiLoading || Boolean(activeJob);
  const [aiError, setAiError] = useState('');
  const [deletingAiSummary, setDeletingAiSummary] = useState(false);
  const [copiedAi, setCopiedAi] = useState(false);
  const [tutorQuestion, setTutorQuestion] = useState('');
  const historyKey = tutorHistoryKey(currentUser.id, material.id);
  const [tutorHistory, setTutorHistory] = useState(() => readTutorHistory(historyKey));
  const [tutorError, setTutorError] = useState('');
  const [historyStorageError, setHistoryStorageError] = useState(false);
  const [tutorLoading, setTutorLoading] = useState(false);
  const imagePreview=useRef<HTMLImageElement>(null)
  const tutorLog = useRef<HTMLDivElement>(null);
  const [isEditing, setIsEditing] = useState(initialEditMode);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingMaterial, setDeletingMaterial] = useState(false);
  const [materialDeleteError, setMaterialDeleteError] = useState('');
  const [editTitle, setEditTitle] = useState(material.title);
  const [editSubjectId, setEditSubjectId] = useState(material.subjectId);
  const [editCategory, setEditCategory] = useState<MaterialCategory>(material.category);
  const [editDesc, setEditDesc] = useState(material.description || '');
  const [editTags, setEditTags] = useState(material.tags.join(', '));
  const [offlineBlobUrl, setOfflineBlobUrl] = useState<string | null>(null);
  const [offlineLoading, setOfflineLoading] = useState(false);
  const [offlineError, setOfflineError] = useState('');
  const [pdfInfo, setPdfInfo] = useState<{ url: string; pages: number; sizeKb: number } | null>(null);
  const [previewInfo, setPreviewInfo] = useState<{ url: string; pages: number } | null>(null);
  const [savedPosition] = useState(() => readReadingProgress(currentUser.id, material.id));
  const startPage = initialPage && Number.isSafeInteger(initialPage) && initialPage > 0 ? initialPage
    : savedPosition?.url === material.fileUrl ? savedPosition.page ?? 1 : 1;
  const [readPage, setReadPage] = useState<{ start: number; page: number }>();

  const currentSubject = subjects.find((s) => s.id === material.subjectId);
  const targetSubject = subjects.find((s) => s.id === editSubjectId);
  const resolvedFileUrl = offlineBlobUrl || lectureUrl(material.fileUrl);
  const pdfPage = readPage?.start === startPage ? readPage.page : startPage;
  const pdfPageUrl = pdfPage > 1 && resolvedFileUrl
    ? `${resolvedFileUrl.split('#')[0]}#page=${pdfPage}`
    : resolvedFileUrl;
  const subjectName = lang === 'ar'
    ? currentSubject?.nameAr || currentSubject?.nameEn
    : currentSubject?.nameEn || currentSubject?.nameAr;
  const currentPdfInfo = pdfInfo?.url === resolvedFileUrl ? pdfInfo : null;
  const pageCount = previewInfo?.url === resolvedFileUrl ? previewInfo.pages : currentPdfInfo?.pages;
  const recordPage = useCallback((page: number) => {
    setReadPage({ start: startPage, page });
    saveReadingProgress(currentUser.id, { materialId: material.id, url: material.fileUrl, page, pages:pageCount });
  }, [currentUser.id, material.id, material.fileUrl, startPage, pageCount]);
  const recordPdfDocument = useCallback((pages: number) => {
    setPreviewInfo({ url: resolvedFileUrl, pages });
  }, [resolvedFileUrl]);
  const sizeKb = material.fileSizeKb > 0 ? material.fileSizeKb : currentPdfInfo?.sizeKb;
  const numberFormat = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const sizeText = sizeKb && (sizeKb >= 1048576 ? `${numberFormat.format(sizeKb / 1048576)} GB`
    : sizeKb >= 1024 ? `${numberFormat.format(sizeKb / 1024)} MB` : `${numberFormat.format(sizeKb)} KB`);
  const pageText = pageCount && (lang === 'ar'
    ? `${numberFormat.format(pageCount)} صفحة`
    : `${numberFormat.format(pageCount)} ${pageCount === 1 ? 'page' : 'pages'}`);
  const isStandalonePwa =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone));
  const downloadFileName = (() => {
    const base = (material.title || 'file').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'file';
    const extMatch = material.fileUrl?.split('?')[0].match(/\.([a-z0-9]{1,10})$/i);
    if (extMatch && !base.toLowerCase().endsWith(`.${extMatch[1].toLowerCase()}`)) {
      return `${base}.${extMatch[1]}`;
    }
    return material.fileType === 'pdf' && !base.toLowerCase().endsWith('.pdf') ? `${base}.pdf` : base;
  })();

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setOfflineBlobUrl(null);
    if (!material.fileUrl) return;
    void getOfflineCachedBlobUrl(material.fileUrl).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      createdUrl = url;
      setOfflineBlobUrl(url);
    });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [material.id, material.fileUrl, isOfflineSaved]);

  useEffect(() => {
    if (isEditing || !material.fileUrl || material.fileUrl.startsWith('blob:')) return;
    const saved = readReadingProgress(currentUser.id, material.id);
    const page = material.fileType === 'pdf' && saved?.url === material.fileUrl ? saved.page : undefined;
    saveReadingProgress(currentUser.id, { materialId: material.id, url: material.fileUrl, page, pages:saved?.url===material.fileUrl?saved.pages:undefined });
  }, [currentUser.id, isEditing, material.fileType, material.fileUrl, material.id]);

  useEffect(() => {
    if (material.fileType !== 'pdf' || !resolvedFileUrl || material.fileSizeKb > 0) return;
    const controller = new AbortController();
    void readPdfMetadata(resolvedFileUrl, controller.signal).then(info => {
      if (!controller.signal.aborted && info.pages > 0) {
        setPdfInfo({ url: resolvedFileUrl, ...info });
      }
    }).catch(() => {
      // Page count is optional for unavailable, protected, or invalid PDFs.
    });
    return () => controller.abort();
  }, [material.fileType, material.fileSizeKb, resolvedFileUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (deletingMaterial) return;
        if (confirmDelete) setConfirmDelete(false);
        else if (isEditing) setIsEditing(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete, deletingMaterial, isEditing, onClose]);

  const [detach, setDetach] = useState(false);
  const [replacement, pick] = useState<File>();
  const [saving, save] = useState(false);
  const [saveError, showError] = useState('');
  const uploaded = useRef<{file:File;url:string;sizeKb:number} | null>(null);
  const arEdit = lang === 'ar';
  useEffect(() => {
    if (!isEditing) { pick(undefined); setDetach(false); showError(''); uploaded.current=null; }
  },[isEditing]);
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim() || saving) return;
    save(true);
    showError('');
    try {
      const filePatch:Partial<Material> = {};
      if (replacement) {
        if (!replacement.size) throw Error();
        if (uploaded.current?.file !== replacement) {
          const pass = replacement.size > directUploadThreshold
            ? await requestSecret(arEdit ? 'رمز رفع الملفات الكبيرة' : 'Large file passphrase',arEdit) : undefined;
          if (pass === null) return;
          const result = await cloudUploadMaterialFile(replacement,pass);
          if ('error' in result) {
            showError(arEdit ? 'تعذّر رفع الملف. تأكد من الاتصال ورمز الرفع.' : 'Upload failed. Check connection and upload credentials.');
            return;
          }
          uploaded.current={file:replacement,...result};
        }
        filePatch.fileUrl=uploaded.current.url;
        filePatch.fileSizeKb=uploaded.current.sizeKb;
        filePatch.fileType=replacement.type.startsWith('image/')?'image':/\.pdf$/i.test(replacement.name)||replacement.type==='application/pdf'?'pdf':'doc';
        filePatch.aiSummary=undefined;
      }
      await onUpdateMaterial(material.id, {
      ...filePatch,
      title: editTitle.trim(),
      subjectId: editSubjectId,
      category: editCategory,
      description: editDesc.trim() || undefined,
      tags: editTags
        .split(',')
        .map((x) => x.trim())
        .filter(x=>x&&!x.startsWith('__enghub_trash_v1:')),
      }, !!material.linked && detach);
      setIsEditing(false);
    } catch {
      window.dispatchEvent(new Event('enghub-links'));
      showError(arEdit?'تعذّر تأكيد الحفظ. راجع حالة الربط وحدّث الصفحة.':'Save not confirmed. Check link status and refresh.');
    } finally { save(false); }
  };

  useEffect(() => {
    saveSummaryRef.current = onSaveAiSummary;
  }, [onSaveAiSummary]);

  useEffect(() => {
    const id = readRememberedJob(jobKey);
    setBackgroundJob(id ? { key: jobKey, id } : null);
  }, [jobKey]);

  useEffect(() => {
    if (!activeJob) return;
    const controller = new AbortController();
    let timer: number | undefined;
    const stop = () => {
      rememberSummaryJob(activeJob.key, null);
      setBackgroundJob(null);
    };
    const poll = async () => {
      try {
        const result = await readSummaryJob(activeJob.id, controller.signal);
        if (controller.signal.aborted) return;
        if (result.status === 'complete' && result.summary) {
          saveSummaryRef.current(material.id, result.summary, false);
          stop();
          return;
        }
        if (['errored', 'terminated', 'unknown', 'complete'].includes(result.status)) {
          setAiError(lang === 'ar' ? 'تعذّر إكمال التلخيص بالخلفية.' : 'The background summary could not be completed.');
          stop();
          return;
        }
      } catch {
        // Keep the remembered job through transient network failures.
      }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 5000);
    };
    void poll();
    return () => {
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [activeJob, lang, material.id]);

  const handleGenerateAi = async () => {
    if (summaryBusy || deletingAiSummary) return;
    setAiLoading(true);
    setAiError('');
    try {
      if (material.fileType !== 'link') {
        const id = crypto.randomUUID();
        if (await startSummaryJob(material.id, lang, id)) {
          rememberSummaryJob(jobKey, id);
          setBackgroundJob({ key: jobKey, id });
          return;
        }
      }
      const generated = await generateMaterialAiSummary(material, lang);
      onSaveAiSummary(material.id, generated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NO_API_KEY') {
        setAiError(
          lang === 'ar'
            ? 'خدمة الذكاء الاصطناعي غير متاحة حالياً.'
            : 'AI service is temporarily unavailable.'
        );
      } else {
        setAiError(msg || (lang === 'ar' ? 'تعذر إنشاء ملخص الملف.' : 'Could not summarize the file.'));
      }
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    const refreshHistory = () => setTutorHistory(readTutorHistory(historyKey));
    const onStorage = (event: StorageEvent) => {
      if (event.key === historyKey || event.key === null) refreshHistory();
    };
    const onHistory = (event: Event) => {
      if ((event as CustomEvent<string>).detail === historyKey) refreshHistory();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(tutorHistoryEvent, onHistory);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(tutorHistoryEvent, onHistory);
    };
  }, [historyKey]);

  useEffect(() => {
    if (tutorLog.current) tutorLog.current.scrollTop = tutorLog.current.scrollHeight;
  }, [tutorHistory, tutorLoading]);

  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = tutorQuestion.trim();
    if (!question || tutorLoading) return;
    setTutorLoading(true);
    setTutorError('');
    try {
      const answer = await askMaterialAiTutor(material, question, lang);
      const previous = historyStorageError ? tutorHistory : readTutorHistory(historyKey);
      const result = saveTutorHistory(historyKey, [...previous, {
        id: crypto.randomUUID(), question, answer, answeredAt: Date.now(),
      }]);
      setTutorHistory(result.recent);
      setHistoryStorageError(!result.saved);
      setTutorQuestion('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setTutorError(
        msg === 'NO_API_KEY'
          ? lang === 'ar'
            ? 'يرجى إضافة مفتاح Gemini AI في إدارة المنصة أولاً.'
            : 'Please add a Gemini AI key in Admin Settings first.'
          : msg || (lang === 'ar' ? 'تعذّر الحصول على إجابة.' : 'Could not get an answer.')
      );
    } finally {
      setTutorLoading(false);
    }
  };

  const clearTutorHistory = () => {
    if (tutorLoading || !window.confirm(lang === 'ar' ? 'مسح سجل مناقشة هذه المحاضرة من المتصفح؟' : 'Clear this lecture’s discussion from this browser?')) return;
    const result = saveTutorHistory(historyKey, []);
    if (result.saved) setTutorHistory([]);
    setHistoryStorageError(!result.saved);
  };

  const handleDeleteAiSummary = async () => {
    if (currentUser.role !== 'admin' || summaryBusy || deletingAiSummary) return;
    if (!window.confirm(lang === 'ar' ? 'حذف الملخّص المحفوظ لهذا الملف؟' : 'Delete the saved summary for this file?')) return;
    setDeletingAiSummary(true);
    setAiError('');
    try {
      await onDeleteAiSummary(material.id);
    } catch {
      setAiError(lang === 'ar' ? 'تعذّر حذف الملخّص. حاول مرة ثانية.' : 'Could not delete the summary. Try again.');
    } finally {
      setDeletingAiSummary(false);
    }
  };

  const handleDeleteMaterial = async () => {
    if (deletingMaterial) return;
    setDeletingMaterial(true);
    setMaterialDeleteError('');
    try {
      const result = await onDeleteMaterial(material.id);
      setMaterialDeleteError(result.error ?? '');
      if (!result.error) setConfirmDelete(false);
    } finally {
      setDeletingMaterial(false);
    }
  };

  const handleCopyAi = async () => {
    if (!material.aiSummary) return;
    try {
      await navigator.clipboard.writeText(material.aiSummary);pulseHit('summaryCopy');
      setCopiedAi(true);
      setTimeout(() => setCopiedAi(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: '1 1 auto', minWidth: 0 }}>
            <h2
              title={[subjectName, material.title].filter(Boolean).join(' · ')}
              tabIndex={0}
              style={{ overflowX: 'auto', whiteSpace: 'nowrap', margin: 0, fontSize: '1.1rem' }}
            >
              {subjectName && <><bdi>{subjectName}</bdi>{' · '}</>}
              <bdi>{material.title}</bdi>
            </h2>
            {(sizeText || pageText) && <small style={{ display: 'block', marginTop: 4, color: 'var(--text-muted)' }}>
              {sizeText && <bdi>{sizeText}</bdi>}
              {sizeText && pageText && ' · '}
              {pageText && <bdi>{pageText}</bdi>}
            </small>}
          </div>
          <span data-sanad-reader="" />
          <PageGuide lang={lang} page="lecture" iconOnly />
          <button type="button" className="btn btn-ghost" onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'} style={{ flexShrink: 0 }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className={`btn ${isOfflineSaved ? 'btn-primary' : ''}`}
            disabled={offlineLoading}
            onClick={async () => {
              setOfflineError('');
              setOfflineLoading(true);
              try {
                const ok = await onToggleOffline(material.id);
                if (ok === false) {
                  setOfflineError(
                    lang === 'ar'
                      ? 'تعذّر حفظ الملف أوفلاين. تأكد من الاتصال بالإنترنت وفتح الموقع عبر HTTPS.'
                      : 'Failed to save file offline. Check internet connection and HTTPS.'
                  );
                }
              } finally {
                setOfflineLoading(false);
              }
            }}
          >
            {isOfflineSaved ? <BookmarkCheck size={16} /> : <BookmarkPlus size={16} />}
            {offlineLoading ? '...' : isOfflineSaved ? dict.savedOffline : dict.saveOffline}
          </button>
          {resolvedFileUrl && (
            <a
              className="btn"
              href={resolvedFileUrl}
              download={offlineBlobUrl && isStandalonePwa ? downloadFileName : undefined}
              target={offlineBlobUrl && isStandalonePwa ? undefined : '_blank'}
              rel="noreferrer"
            >
              <ExternalLink size={16} />
              {dict.openExternal}
            </a>
          )}
          <button type="button" className="btn" onClick={handleGenerateAi} disabled={summaryBusy || deletingAiSummary}>
            <Sparkles size={16} />
            {summaryBusy ? '...' : dict.generateAiSummary}
          </button>
          {currentUser.role === 'admin' && (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setEditTitle(material.title);
                  setEditSubjectId(material.subjectId);
                  setEditCategory(material.category);
                  setEditDesc(material.description || '');
                  setEditTags(material.tags.join(', '));
                  setIsEditing((v) => !v);
                  setConfirmDelete(false);
                }}
              >
                <Pencil size={15} />
                {lang === 'ar' ? 'تعديل' : 'Edit'}
              </button>
              {!confirmDelete ? (
                <button
                  type="button"
                  className="btn"
                  style={{ color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                  onClick={() => {
                    setMaterialDeleteError('');
                    setConfirmDelete(true);
                  }}
                >
                  <Trash2 size={15} />
                  {lang === 'ar' ? 'نقل للسلة' : 'Move to trash'}
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ background: 'var(--danger-fill)', color: '#fff', borderColor: 'var(--danger)' }}
                    disabled={deletingMaterial}
                    onClick={() => void handleDeleteMaterial()}
                  >
                    {deletingMaterial ? '…' : (lang === 'ar' ? 'تأكيد الحذف' : 'Confirm Delete')}
                  </button>
                  <button type="button" className="btn" disabled={deletingMaterial} onClick={() => {
                    setConfirmDelete(false);
                    setMaterialDeleteError('');
                  }}>
                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {materialDeleteError && <div className="card" role="alert">{materialDeleteError}</div>}

        {isEditing && (
          <form
            onSubmit={handleSaveEdit}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border-strong)',
              borderRadius: 12,
              padding: 14,
              marginBottom: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {isCloudConfigured && <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:8}}>
              {material.linked===undefined ? <button type="button" className="btn" onClick={()=>window.dispatchEvent(new Event('enghub-links'))}>{arEdit?'تحديث حالة الربط':'Refresh link status'}</button> :
                material.linked && <>
                  <strong>{detach ? (arEdit?'لهذه الدراسة فقط':'This period only') : (arEdit?'🔗 التعديل يشمل الدراستين':'🔗 Changes apply to both periods')}</strong>
                  <label><input type="checkbox" checked={detach} disabled={saving} onChange={e=>{setDetach(e.target.checked);setEditSubjectId(material.subjectId)}}/> {arEdit?'فك الربط عند الحفظ':'Unlink on save'}</label>
                </>}
              <label className="btn" style={{maxWidth:'100%',overflowWrap:'anywhere'}}>
                {replacement?.name || (arEdit?'استبدال الملف':'Replace file')}
                <input hidden type="file" disabled={saving} onChange={e=>pick(e.target.files?.[0])}/>
              </label>
              {replacement && <button type="button" className="btn" disabled={saving} onClick={()=>pick(undefined)}>{arEdit?'تراجع':'Undo'}</button>}
            </div>}
            {saveError && <span role="alert">{saveError}</span>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <input
                className="input"
                style={{ flex: 2, minWidth: 200 }}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
              />
              <select
                className="select"
                style={{ flex: 1, minWidth: 140 }}
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as MaterialCategory)}
              >
                {activeCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {dict.categories[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 4 }}>
                {lang === 'ar' ? 'نقل إلى مادة أخرى (الدرس)' : 'Move to Subject'}
              </label>
              <select
                className="select"
                disabled={!!material.linked && !detach}
                value={editSubjectId}
                onChange={(e) => setEditSubjectId(e.target.value)}
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {dict.stageNames[sub.stage - 1]} • {sub.code} — {lang === 'ar' ? sub.nameAr : sub.nameEn}
                  </option>
                ))}
              </select>
            </div>
            {(editSubjectId !== material.subjectId || editCategory !== material.category) && (
              <div
                style={{
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  borderRadius: 10,
                  padding: '8px 12px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                }}
              >
                {lang === 'ar'
                  ? `نقل من: (${currentSubject ? currentSubject.nameAr : '—'} / ${dict.categories[material.category]}) ← إلى: (${targetSubject ? targetSubject.nameAr : '—'} / ${dict.categories[editCategory]})`
                  : `Moving from: (${currentSubject ? currentSubject.nameEn : '—'} / ${dict.categories[material.category]}) → to: (${targetSubject ? targetSubject.nameEn : '—'} / ${dict.categories[editCategory]})`}
              </div>
            )}
            <textarea
              className="textarea"
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder={lang === 'ar' ? 'الشرح أو الملاحظات المرفقة...' : 'Notes or attached text...'}
            />
            <input
              className="input"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder={lang === 'ar' ? 'الوسوم مفصولة بفاصلة' : 'Comma-separated tags'}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setIsEditing(false)}>
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" disabled={saving || (isCloudConfigured && material.linked===undefined)} className="btn btn-primary">
                {saving?'…':lang === 'ar' ? 'حفظ التعديلات' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {material.description && (
          <div
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 14,
              marginBottom: 16,
              whiteSpace: 'pre-line',
              lineHeight: 1.7,
              fontSize: '0.94rem',
            }}
          >
            {material.description}
          </div>
        )}

        {offlineError && (
          <div
            style={{
              background: 'var(--danger-soft)',
              color: 'var(--danger)',
              borderRadius: 12,
              padding: '10px 14px',
              marginBottom: 14,
              fontSize: '0.88rem',
              fontWeight: 600,
            }}
          >
            {offlineError}
          </div>
        )}

        {/* In-App Preview */}
        {resolvedFileUrl && (
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 12,
            overflow: 'hidden',
            background: 'var(--surface-2)',
            marginBottom: 16,
          }}
        >
          {material.fileUrl?.startsWith('blob:') ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--danger)', fontWeight: 600 }}>
              {lang === 'ar'
                ? 'هذا الملف رُفع بالنسخة القديمة كرابط مؤقت (blob) ولا يمكن فتحه على الأجهزة الأخرى. يرجى إعادة رفعه من جديد.'
                : 'This file was uploaded as a temporary local blob link and cannot be opened. Please re-upload it.'}
            </div>
          ) : material.fileType === 'image' ? (
            <><ImageClarity key={resolvedFileUrl} source={()=>imagePreview.current} lang={lang}/><img ref={imagePreview}
              src={resolvedFileUrl}
              alt={material.title}
              style={{ width: '100%', maxHeight: 380, objectFit: 'contain', display: 'block' }}
            /></>
          ) : material.fileType === 'pdf' ? (
            <div>
              <PdfReadingPreview key={JSON.stringify([resolvedFileUrl, startPage])} url={resolvedFileUrl} title={material.title}
                noteId={notesKey(currentUser.id, material.id, material.fileUrl)}
                initialPage={startPage} lang={lang} onRead={recordPage} onDocument={recordPdfDocument} />
              <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <small style={{ color: 'var(--text-muted)' }}>
                  {initialPage ? `${lang === 'ar' ? 'صفحة المراجعة' : 'Reference page'} ${initialPage}`
                    : (lang === 'ar' ? 'عارض الملف الأصلي' : 'Original PDF viewer')}
                </small>
                <a
                  href={pdfPageUrl}
                  download={offlineBlobUrl && isStandalonePwa ? downloadFileName : undefined}
                  target={offlineBlobUrl && isStandalonePwa ? undefined : '_blank'}
                  rel="noreferrer"
                  className="btn btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                >
                  <ExternalLink size={14} />
                  {dict.openExternal}
                </a>
              </div>
            </div>
          ) : (
            <div style={{ padding: 24, textAlign: 'center' }}>
              <a
                href={resolvedFileUrl}
                download={offlineBlobUrl && isStandalonePwa ? downloadFileName : undefined}
                target={offlineBlobUrl && isStandalonePwa ? undefined : '_blank'}
                rel="noreferrer"
                className="btn btn-primary"
              >
                <ExternalLink size={16} />
                {dict.openExternal}
              </a>
            </div>
          )}
        </div>
        )}

        {activeJob && (
          <p role="status">
            {lang === 'ar'
              ? 'التلخيص قيد التنفيذ بالخلفية. تقدر تغلق الصفحة وترجع لاحقًا.'
              : 'The summary is running in the background. You can close this page and return later.'}
          </p>
        )}

        {/* AI Error Alert */}
        {aiError && (
          <div
            style={{
              background: 'var(--danger-soft)',
              color: 'var(--danger)',
              borderRadius: 12,
              padding: '10px 14px',
              marginBottom: 14,
              fontSize: '0.88rem',
              fontWeight: 600,
            }}
          >
            {aiError}
          </div>
        )}

        {/* AI Summary Box */}
        {material.aiSummary && (
          <div ref={summaryBox}
            style={{
              background: 'var(--primary-soft)',
              border: '1px solid rgba(79, 70, 229, 0.2)',
              borderRadius: 14,
              padding: 16,
              marginBottom: 16,
              whiteSpace: 'pre-line',
              fontSize: '0.92rem',
              lineHeight: 1.75,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--primary)' }}>
                <Sparkles size={17} />
                <span>{dict.aiSummaryTitle}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  onClick={() => void handleCopyAi()}
                >
                  {copiedAi ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                  {copiedAi ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : (lang === 'ar' ? 'نسخ' : 'Copy')}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  onClick={handleGenerateAi}
                  disabled={summaryBusy || deletingAiSummary}
                >
                  <RefreshCw size={13} />
                  {summaryBusy ? '...' : (lang === 'ar' ? 'إعادة التوليد' : 'Regenerate')}
                </button>
                {currentUser.role === 'admin' && (
                  <button type="button" className="btn"
                    style={{ padding: '4px 10px', fontSize: '0.78rem', color: 'var(--danger)' }}
                    onClick={() => void handleDeleteAiSummary()}
                    disabled={summaryBusy || deletingAiSummary}>
                    <Trash2 size={13} />
                    {deletingAiSummary ? '…' : lang === 'ar' ? 'حذف الملخّص' : 'Delete summary'}
                  </button>
                )}
              </div>
            </div>
            {renderFormattedAiText(material.aiSummary)}
            {currentUser.role==='student'&&<SummaryVote user={currentUser.id} file={material.id} ar={lang==='ar'}/>}
          </div>
        )}

        {/* Interactive AI Tutor */}
        <div
          style={{
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            borderRadius: 14,
            padding: 14,
            marginBottom: 18,
          }}
        >
          <div className="tutor-header">
            <h3><Bot size={17} /> {lang === 'ar' ? 'مناقشة المحاضرة مع الذكاء الاصطناعي' : 'Discuss this lecture with AI'}</h3>
            {tutorHistory.length > 0 && <button type="button" className="btn btn-ghost" onClick={clearTutorHistory} disabled={tutorLoading}>
              <Trash2 size={14} /> {lang === 'ar' ? 'مسح السجل' : 'Clear history'}
            </button>}
          </div>
          <small className="tutor-note">{lang === 'ar' ? 'يُحفظ سجل هذه المحاضرة في هذا المتصفح.' : 'This lecture’s discussion is saved in this browser.'}</small>
          <p className="tutor-note">{lang === 'ar'
            ? 'المسائل الحسابية تُحل خطوة بخطوة، وأسئلة الشرح تُجاب من هذه المحاضرة.'
            : 'Calculations are shown step by step. Explanations are based on this lecture.'}</p>
          {(tutorHistory.length > 0 || tutorLoading) && <div className="tutor-log" ref={tutorLog} role="log" tabIndex={0}
            aria-label={lang === 'ar' ? 'سجل المناقشة' : 'Discussion history'}>
            {tutorHistory.map(turn => <article key={turn.id} className="tutor-turn">
              <div className="tutor-message tutor-message-question">
                <strong>{lang === 'ar' ? 'أنت' : 'You'}</strong>
                <p dir="auto">{turn.question}</p>
              </div>
              <div className="tutor-message">
                <strong>{lang === 'ar' ? 'الذكاء الاصطناعي' : 'AI tutor'}</strong>
                <div dir="auto">{renderFormattedAiText(turn.answer)}</div>
              </div>
            </article>)}
            {tutorLoading && <p className="tutor-note" role="status">{lang === 'ar' ? 'جارٍ إعداد الإجابة…' : 'Preparing an answer…'}</p>}
          </div>}
          <form onSubmit={handleAskTutor} className="tutor-form">
            <input
              className="input"
              aria-label={lang === 'ar' ? 'سؤالك عن المحاضرة' : 'Your question about the lecture'}
              maxLength={2000}
              disabled={tutorLoading}
              placeholder={
                lang === 'ar'
                  ? 'مثال: حل مسألة الصفحة ٤ أو اشرح القانون كما ورد في المحاضرة'
                  : 'e.g., Solve the problem on page 4 or explain the law as presented in the lecture'
              }
              value={tutorQuestion}
              onChange={(e) => setTutorQuestion(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={tutorLoading || !tutorQuestion.trim()}>
              <Sparkles size={15} />
              {tutorLoading ? '...' : (lang === 'ar' ? 'اسأل AI' : 'Ask AI')}
            </button>
          </form>
          {tutorError && <p className="tutor-note" role="alert">{tutorError}</p>}
          {historyStorageError && <p className="tutor-note" role="alert">{lang === 'ar'
            ? 'تعذّر تحديث السجل المحفوظ في المتصفح.' : 'Could not update the discussion saved in this browser.'}</p>}
        </div>

        <MaterialDiscussion currentPage={pdfPage} material={material} viewer={currentUser} lang={lang} pageCount={pageCount} />
      </div>
    </div>
  );
};
