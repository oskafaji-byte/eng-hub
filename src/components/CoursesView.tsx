import {SecretInput} from './SecretInput'
import {rememberSubject} from '../lib/sanadExtras'
import {CopyCourse} from './CopyCourse'
import { PageGuide } from './PageGuide';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  FileText,
  FolderPlus,
  GripVertical,
  Image as ImageIcon,
  LayoutGrid,
  LayoutList,
  Link as LinkIcon,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ALL_MATERIAL_CATEGORIES,
  Lang,
  Material,
  MaterialCategory,
  MaterialDeletionResult,
  MaterialFileType,
  MaterialOrder,
  MaterialSort,
  PlatformSettings,
  Subject,
  SubjectDetails,
  UserProfile,
} from '../types';
import { t } from '../i18n';
import { isTypingTarget } from '../lib/keyboard';
import { isCloudConfigured } from '../lib/supabase';
import { COURSE_STAGE_STORAGE_KEY, readCourseStage } from '../lib/courseStage';
import { materialFileAccept } from '../lib/materialAttachment';
import { cloudUploadMaterialFile, directUploadThreshold, fetchMaterialOrder, SubjectWriteError } from '../lib/cloud';

interface CoursesViewProps {
  requested?:{id:string}|null; handled?:()=>void;
  copyPanel?: HTMLDivElement|null;
  shortcutBar?: HTMLDivElement|null;
  lang: Lang;
  settings: PlatformSettings;
  subjects: Subject[];
  materials: Material[];
  offlineIds: string[];
  currentUser: UserProfile;
  onlyOffline?: boolean;
  isModalOpen?: boolean;
  onSaveMaterialOrder?: (subjectId: string, order: MaterialOrder, passphrase: string) => Promise<void>;
  onEditSubject?: (id: string, details: SubjectDetails) => Promise<void>;
  onDeleteSubject?: (id: string, passphrase: string) => Promise<void>;
  onAddSubject: (sub: Omit<Subject, 'id'>, passphrase: string) => Promise<void> | void;
  onAddMaterial: (mat: Omit<Material, 'id' | 'createdAt'>) => void;
  onOpenMaterial: (mat: Material) => void;
  onEditMaterial?: (mat: Material) => void;
  onDeleteMaterial?: (id: string) => Promise<MaterialDeletionResult>;
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  lang,
  settings,
  subjects,
  materials,
  offlineIds,
  currentUser,
  requested,handled,copyPanel,
  shortcutBar,
  onlyOffline = false,
  isModalOpen = false,
  onSaveMaterialOrder,
  onAddSubject,
  onEditSubject,
  onDeleteSubject,
  onAddMaterial,
  onOpenMaterial,
  onEditMaterial,
  onDeleteMaterial,
}) => {
  const dict = t(lang);
  const [materialSearch, setMaterialSearch] = useState('');
  const [subjectFiltersOpen, setSubjectFiltersOpen] = useState(false);
  const [overviewDetailsOpen, setOverviewDetailsOpen] = useState(false);
  const [compactGrid, setCompactGrid] = useState<boolean>(() => {
    try {
      return localStorage.getItem('enghub_compact_grid') !== 'false';
    } catch {
      return true;
    }
  });
  const toggleCompactGrid = () => {
    setCompactGrid((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('enghub_compact_grid', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };
  const courseViewRef = useRef<HTMLDivElement>(null);
  const scrollCoursesToTop = () => courseViewRef.current?.closest('.content-scroll')?.scrollTo({ top: 0 });
  const [orderDraft, setOrderDraft] = useState<{ subjectId: string; order: MaterialOrder }>();
  const [orderPassphrase, setOrderPassphrase] = useState('');
  const [orderError, setOrderError] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [dropTarget, setDropTarget] = useState<string>();
  const [cloudOrder, setCloudOrder] = useState<{ subjectId: string; order: MaterialOrder }>();
  const [selectedStage, setSelectedStage] = useState(() => readCourseStage(settings));
  const [semesterFilter, setSemesterFilter] = useState<'all' | 1 | 2>(() => {
    try {
      const saved = sessionStorage.getItem('enghub_semester_filter');
      if (saved === '1') return 1;
      if (saved === '2') return 2;
    } catch {
      // Ignore
    }
    return 'all';
  });
  const [search, setSearch] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('enghub-last-subject:'+currentUser.id)||null;
    } catch {
      return null;
    }
  });
  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  );
  const setSelectedSubject = (sub: Subject | null) => {
    scrollCoursesToTop();
    if(sub&&!onlyOffline)rememberSubject(currentUser.id,sub.id)
    setSelectedSubjectId(sub ? sub.id : null);
    setMaterialSearch('');
    setSubjectFiltersOpen(false);
    setOrderDraft(undefined);
    setOrderPassphrase('');
    setOrderError('');
  };
  const [categoryFilter, setCategoryFilter] = useState<'all' | MaterialCategory>(() => {
    try {
      const saved = sessionStorage.getItem('enghub_category_filter') as 'all' | MaterialCategory | null;
      if (saved) return saved;
    } catch {
      // Ignore
    }
    return 'all';
  });
  useEffect(()=>{
    if(!requested)return
    const target=subjects.find(s=>s.id===requested.id)
    if(target)setSelectedStage(target.stage)
    setSearch('');setCategoryFilter('all');setSemesterFilter('all');setSelectedSubject(target||null);handled?.()
  },[requested])
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(null);
  const [materialDeleteError, setMaterialDeleteError] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [showAddSubject, setShowAddSubject] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [newSubStage, setNewSubStage] = useState(1);
  const [subjectToDelete, setSubjectToDelete] = useState<string>();
  const deleteSubjectDialog = useRef<HTMLDialogElement>(null);
  const pendingSubjectDeletion = subjects.find(subject => subject.id === subjectToDelete);
  const linkedFiles = materials.filter(material => material.subjectId === pendingSubjectDeletion?.id).length;
  const [subjectDeleteError, setSubjectDeleteError] = useState('');
  const [subjectPassphrase, setSubjectPassphrase] = useState('');
  const [subjectBusy, setSubjectBusy] = useState(false);
  const [subjectError, setSubjectError] = useState('');
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubAr, setNewSubAr] = useState('');
  const [newSubEn, setNewSubEn] = useState('');
  const [newSubSem, setNewSubSem] = useState<1 | 2>(1);

  const [showUpload, setShowUpload] = useState(false);
  const [upSubjectId, setUpSubjectId] = useState('');
  const [upTitle, setUpTitle] = useState('');
  const [upDesc, setUpDesc] = useState('');
  const activeCategories = settings.activeCategories ?? ALL_MATERIAL_CATEGORIES;
  const [upCategory, setUpCategory] = useState<MaterialCategory>(activeCategories[0] ?? 'lecture');
  const [upFileType, setUpFileType] = useState<MaterialFileType>('pdf');
  const [upUrl, setUpUrl] = useState('');
  const [upTags, setUpTags] = useState('');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [pickedSizeKb, setPickedSizeKb] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadPassphrase, setUploadPassphrase] = useState('');
  const requiresUploadPassphrase = isCloudConfigured && pickedFile !== null && pickedFile.size > directUploadThreshold;

  useEffect(() => {
    if (onlyOffline) return;
    try {
      sessionStorage.setItem(COURSE_STAGE_STORAGE_KEY, String(selectedStage));
      sessionStorage.setItem('enghub_semester_filter', String(semesterFilter));
      sessionStorage.setItem('enghub_category_filter', categoryFilter);
      if (selectedSubjectId) sessionStorage.setItem('enghub_selected_subject_id', selectedSubjectId);
      else sessionStorage.removeItem('enghub_selected_subject_id');
      if(selectedSubjectId)localStorage.setItem('enghub-last-subject:'+currentUser.id,selectedSubjectId);
      else localStorage.removeItem('enghub-last-subject:'+currentUser.id);
    } catch {
      // Ignore storage errors
    }
  }, [onlyOffline, selectedStage, semesterFilter, categoryFilter, selectedSubjectId]);

  useEffect(() => {
    const dialog = deleteSubjectDialog.current;
    if (pendingSubjectDeletion && dialog && !dialog.open) dialog.showModal();
  }, [pendingSubjectDeletion]);

  useEffect(() => {
    if (isModalOpen || subjectToDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteId) {
          if (!deletingMaterialId) setConfirmDeleteId(null);
          return;
        }
        if (showUpload) {
          setShowUpload(false);
          setUploadPassphrase('');
          setUploadError('');
          return;
        }
        if (showAddSubject) {
          setShowAddSubject(false);
          return;
        }
        if (selectedSubject) {
          setSelectedSubject(null);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Backspace' && selectedSubject) {
        e.preventDefault();
        setSelectedSubject(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, confirmDeleteId, deletingMaterialId, showUpload, showAddSubject, selectedSubject, subjectToDelete]);

  const visibleSubjects = useMemo(() => {
    return subjects.filter((s) => {
      if (s.stage !== selectedStage) return false;
      if (semesterFilter !== 'all' && s.semester !== semesterFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          s.nameAr.toLowerCase().includes(q) ||
          s.nameEn.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [subjects, selectedStage, semesterFilter, search]);

  const stageUploadSubjects = subjects.filter(subject => subject.stage === selectedStage &&
    (semesterFilter === 'all' || subject.semester === semesterFilter));
  const uploadSubjects = stageUploadSubjects.length ? stageUploadSubjects : subjects;
  const uploadSubjectId = uploadSubjects.find(subject => subject.id === upSubjectId)?.id ?? uploadSubjects[0]?.id ?? '';

  useEffect(() => {
    if (!isCloudConfigured || onlyOffline || !selectedSubjectId) return;
    const controller = new AbortController();
    void fetchMaterialOrder(selectedSubjectId, controller.signal).then((order) => {
      if (order && !controller.signal.aborted) setCloudOrder({ subjectId: selectedSubjectId, order });
    }).catch(() => {});
    return () => controller.abort();
  }, [onlyOffline, selectedSubjectId]);

  const draft = orderDraft?.subjectId === selectedSubject?.id ? orderDraft?.order : undefined;
  const savedOrder = cloudOrder?.subjectId === selectedSubjectId ? cloudOrder?.order : undefined;
  const materialOrder = draft ?? savedOrder ?? selectedSubject?.materialOrder;
  const sortMode = materialOrder?.sort ?? 'newest';
  const canSort = currentUser.role === 'admin' && !onlyOffline && Boolean(onSaveMaterialOrder);
  const canUpload = currentUser.role === 'admin' || currentUser.role === 'contributor';
  const subjectMaterials = useMemo(() => {
    const entries = materials.filter((material) => material.subjectId === selectedSubjectId);
    const rank = new Map(materialOrder?.ids.map((id, index) => [id, index]));
    const collator = new Intl.Collator(lang, { numeric: true, sensitivity: 'base' });
    const newest = (a: Material, b: Material) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
    return entries.sort((a, b) => {
      switch (sortMode) {
        case 'manual':
          return (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || newest(a, b);
        case 'oldest': return newest(b, a);
        case 'largest': return b.fileSizeKb - a.fileSizeKb || newest(a, b);
        case 'smallest': return a.fileSizeKb - b.fileSizeKb || newest(a, b);
        case 'az': return collator.compare(a.title, b.title) || newest(a, b);
        case 'za': return collator.compare(b.title, a.title) || newest(a, b);
        default: return newest(a, b);
      }
    });
  }, [materials, selectedSubjectId, materialOrder, sortMode, lang]);

  const formatSize = (sizeKb: number) => {
    const [value, unit] = sizeKb >= 1048576 ? [sizeKb / 1048576, 'GB']
      : sizeKb >= 1024 ? [sizeKb / 1024, 'MB'] : [sizeKb, 'KB'];
    return `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(value)} ${unit}`;
  };
  const sizesBySubject = useMemo(() => {
    const totals = new Map<string, number>();
    for (const material of materials) {
      if (material.fileType === 'link' || !(material.fileSizeKb > 0)) continue;
      totals.set(material.subjectId, (totals.get(material.subjectId) ?? 0) + material.fileSizeKb);
    }
    return totals;
  }, [materials]);
  const totalSize = (entries: Subject[]) =>
    entries.reduce((total, subject) => total + (sizesBySubject.get(subject.id) ?? 0), 0);

  const query = (onlyOffline ? search : materialSearch).trim().toLocaleLowerCase();
  const visibleMaterials = (onlyOffline ? materials : subjectMaterials).filter((material) => {
    if (onlyOffline && !offlineIds.includes(material.id)) return false;
    if (categoryFilter !== 'all' && material.category !== categoryFilter) return false;
    return !query || [material.title, material.description ?? '', ...material.tags]
      .some((value) => value.toLocaleLowerCase().includes(query));
  });

  const moveMaterial = (from: string, to: string) => {
    if (!canSort || !selectedSubject || from === to || savingOrder) return;
    const ids = subjectMaterials.map(({ id }) => id);
    const index = ids.indexOf(from);
    const destination = ids.indexOf(to);
    if (index < 0 || destination < 0) return;
    ids.splice(index, 1);
    ids.splice(destination, 0, from);
    setOrderDraft({ subjectId: selectedSubject.id, order: { sort: 'manual', ids } });
  };

  const saveOrder = async () => {
    if (!selectedSubject || !draft || !onSaveMaterialOrder || savingOrder) return;
    const subjectId = selectedSubject.id;
    setSavingOrder(true);
    setOrderError('');
    try {
      await onSaveMaterialOrder(subjectId, draft, orderPassphrase);
      if (isCloudConfigured) setCloudOrder({ subjectId, order: draft });
      setOrderDraft(undefined);
      setOrderPassphrase('');
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Could not save order.');
    } finally {
      setSavingOrder(false);
    }
  };

  const sortOptions: Array<[MaterialSort, string, string]> = [
    ['manual', 'ترتيب يدوي', 'Manual order'],
    ['newest', 'الأحدث أولاً', 'Newest first'],
    ['oldest', 'الأقدم أولاً', 'Oldest first'],
    ['largest', 'الأكبر حجماً', 'Largest first'],
    ['smallest', 'الأصغر حجماً', 'Smallest first'],
    ['az', 'الاسم تصاعدياً', 'Name ascending'],
    ['za', 'الاسم تنازلياً', 'Name descending'],
  ];

  const openSubjectForm = (subject: Subject | null) => {
    scrollCoursesToTop();
    setEditingSubject(subject);
    setSubjectPassphrase('');
    setNewSubCode(subject?.code ?? '');
    setNewSubAr(subject?.nameAr ?? '');
    setNewSubEn(subject?.nameEn ?? '');
    setNewSubSem(subject?.semester ?? 1);
    setNewSubStage(subject?.stage ?? selectedStage);
    setSubjectError('');
    setSubjectToDelete(undefined);
    setShowAddSubject(true);
  };

  const subjectEditButton = (sub: Subject) => (
    <button type="button" className="btn btn-ghost btn-icon" disabled={subjectBusy}
      aria-label={lang === 'ar' ? 'تعديل المادة' : 'Edit subject'}
      onClick={event => {
        event.stopPropagation();
        openSubjectForm(sub);
      }}>
      <Pencil size={15} />
    </button>
  );

  const subjectActions = (sub: Subject) => {
    if (currentUser.role !== 'admin') return null;
    return <div className={compactGrid ? 'subject-card-actions-compact' : 'subject-card-actions'}>
      {onEditSubject && subjectEditButton(sub)}
      {onDeleteSubject && <button type="button" className="btn btn-ghost btn-icon" disabled={subjectBusy}
        aria-label={lang === 'ar' ? 'حذف المادة' : 'Delete subject'}
        onClick={event => {
          event.stopPropagation();
          setShowAddSubject(false);
          setSubjectError('');
          setSubjectDeleteError('');
          setSubjectPassphrase('');
          setSubjectToDelete(sub.id);
        }}>
        <Trash2 size={15} color="var(--danger)" />
      </button>}
    </div>;
  };

  const handleSaveSubject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (subjectBusy || (!newSubAr.trim() && !newSubEn.trim()) || (editingSubject && !onEditSubject)) return;
    const details = {
      stage: editingSubject ? newSubStage : selectedStage,
      semester: newSubSem,
      code: newSubCode.trim() || editingSubject?.code || `ENG${selectedStage}0${subjects.length + 1}`,
      nameAr: newSubAr.trim() || newSubEn.trim(),
      nameEn: newSubEn.trim() || newSubAr.trim(),
    };
    setSubjectBusy(true);
    setSubjectError('');
    try {
      if (editingSubject) await onEditSubject?.(editingSubject.id, details);
      else await onAddSubject({ ...details, color: '#2563eb' }, subjectPassphrase);
      setShowAddSubject(false);
      setSubjectPassphrase('');
    } catch (error) {
      const status = error instanceof SubjectWriteError ? error.status : undefined;
      if (status === 401) {
        setSubjectError(editingSubject
          ? (lang === 'ar' ? 'انتهت جلسة الإدارة. سجّل الخروج ثم ادخل مجددًا.' : 'Your admin session ended. Sign out and sign in again.')
          : (lang === 'ar' ? 'رمز رفع الملفات الكبيرة غير صحيح.' : 'The large-file upload passphrase is incorrect.'));
      } else if (status === 403) {
        setSubjectError(lang === 'ar' ? 'تعديل المادة متاح لحساب المدير.' : 'Only an administrator can edit this subject.');
      } else if (status === 400) {
        setSubjectError(lang === 'ar' ? 'تحقق من الاسم والرمز والمرحلة والفصل.' : 'Check the name, course code, stage, and semester.');
      } else if (status === 404) {
        setSubjectError(lang === 'ar' ? 'المادة غير موجودة. حدّث الصفحة وحاول مجددًا.' : 'Subject not found. Reload the page and try again.');
      } else {
        setSubjectError(lang === 'ar' ? 'تعذّر الاتصال بخدمة حفظ المواد. حاول مجددًا.' : 'Could not reach the subject-saving service. Try again.');
      }
    } finally {
      setSubjectBusy(false);
    }
  };

  const deleteSubject = async (id: string) => {
    if (subjectBusy || !onDeleteSubject || linkedFiles > 0) return;
    setSubjectBusy(true);
    setSubjectDeleteError('');
    try {
      await onDeleteSubject(id, subjectPassphrase);
      setSubjectPassphrase('');
      setSubjectToDelete(undefined);
    } catch (error) {
      const status = error instanceof SubjectWriteError ? error.status : undefined;
      if (status === 401) {
        setSubjectDeleteError(lang === 'ar' ? 'رمز رفع الملفات الكبيرة غير صحيح.' : 'The large-file upload passphrase is incorrect.');
      } else if (status === 409) {
        const scheduled = error instanceof SubjectWriteError && error.reason === 'subject_in_timetable';
        setSubjectDeleteError(scheduled
          ? (lang === 'ar' ? 'المادة مرتبطة بحصة أو امتحان. عدّل الارتباط من «الجدول والقاعات» قبل حذفها.' : 'This subject is linked to a class or exam. Change that link in Timetable and rooms before deleting it.')
          : (lang === 'ar' ? 'ما زالت هناك ملفات مرتبطة بالمادة. انقلها أولًا ثم حاول مجددًا.' : 'The subject still has files. Move them before trying again.'));
      } else {
        setSubjectDeleteError(lang === 'ar' ? 'تعذّر حذف المادة. حاول مجددًا.' : 'Could not delete the subject. Try again.');
      }
    } finally {
      setSubjectBusy(false);
    }
  };

  const deleteLecture = async (id: string) => {
    if (deletingMaterialId || !onDeleteMaterial) return;
    setDeletingMaterialId(id);
    setMaterialDeleteError('');
    try {
      const result = await onDeleteMaterial(id);
      setMaterialDeleteError(result.error ?? '');
      if (!result.error) setConfirmDeleteId(null);
    } finally {
      setDeletingMaterialId(null);
    }
  };

  const handleLocalFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setPickedFile(file);
    setPickedSizeKb(Math.max(1, Math.round(file.size / 1024)));
    if (!upTitle) setUpTitle(file.name);
    if (file.type.startsWith('image/')) setUpFileType('image');
    else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) setUpFileType('pdf');
    else setUpFileType('doc');
    setUpUrl(file.name);
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });

  const handleUploadSubmit = async (e: React.FormEvent, fixedSubjectId?: string) => {
    e.preventDefault();
    const targetSubjectId = fixedSubjectId ?? uploadSubjectId;
    if (!subjects.some(subject => subject.id === targetSubjectId) || !upTitle.trim()) return;
    if (!upUrl.trim() && !pickedFile && !upDesc.trim()) {
      setUploadError(
        lang === 'ar'
          ? 'يرجى إرفاق ملف أو رابط، أو كتابة نص/ملاحظات على الأقل.'
          : 'Please attach a file/URL or write text notes.'
      );
      return;
    }
    setUploadError('');

    let finalUrl = upUrl.trim();
    let finalSizeKb = 0;
    const duplicate = materials.find(m => m.subjectId === targetSubjectId && (
      pickedFile ? m.fileSizeKb === Math.max(1, Math.round(pickedFile.size / 1024))
        && m.title.trim().toLowerCase() === upTitle.trim().toLowerCase()
        : finalUrl && m.fileUrl === finalUrl
    ));
    if (duplicate && !window.confirm(lang === 'ar'
      ? 'يوجد رابط مطابق أو ملف بنفس العنوان والحجم التقريبي في المادة. هل تريد المتابعة؟'
      : 'This subject contains the same link or a file with the same title and approximate size. Continue?')) return;

    if (pickedFile) {
      setUploading(true);
      if (isCloudConfigured) {
        const res = await cloudUploadMaterialFile(pickedFile, uploadPassphrase);
        if ('error' in res) {
          setUploading(false);
          setUploadError(
            lang === 'ar'
              ? `فشل رفع الملف إلى السحابة (${res.error}).`
              : `Cloud upload failed: ${res.error}`
          );
          return;
        }
        finalUrl = res.url;
        finalSizeKb = res.sizeKb;
      } else {
        if (pickedFile.size > 3 * 1024 * 1024) {
          setUploading(false);
          setUploadError(
            lang === 'ar'
              ? 'في الوضع المحلي الحد الأقصى 3MB. اربط Supabase لرفع ملفات أكبر.'
              : 'Max 3MB in local demo mode.'
          );
          return;
        }
        finalUrl = await readFileAsDataUrl(pickedFile);
        finalSizeKb = pickedSizeKb;
      }
      setUploading(false);
    }

    onAddMaterial({
      subjectId: targetSubjectId,
      category: activeCategories.includes(upCategory) ? upCategory : activeCategories[0] ?? 'lecture',
      title: upTitle.trim(),
      description: upDesc.trim() || undefined,
      fileUrl: finalUrl,
      fileType: upFileType,
      fileSizeKb: finalSizeKb,
      tags: upTags
        .split(',')
        .map((x) => x.trim())
        .filter(x=>x&&!x.startsWith('__enghub_trash_v1:')),
    });
    setUpTitle('');
    setUpDesc('');
    setUpUrl('');
    setUpTags('');
    setPickedFile(null);
    setPickedSizeKb(0);
    setShowUpload(false);
    setUploadPassphrase('');
  };

  const renderIcon = (type: MaterialFileType) => {
    if (type === 'image') {
      return (
        <div className="icon-box" style={{ width: 36, height: 36, background: 'rgba(14, 165, 233, 0.14)', color: '#0ea5e9' }}>
          <ImageIcon size={18} />
        </div>
      );
    }
    if (type === 'link') {
      return (
        <div className="icon-box" style={{ width: 36, height: 36, background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}>
          <LinkIcon size={18} />
        </div>
      );
    }
    return (
      <div className="icon-box" style={{ width: 36, height: 36, background: 'var(--primary-soft)', color: 'var(--primary)' }}>
        <FileText size={18} />
      </div>
    );
  };

  const renderUploadForm = (fixedSubjectId?: string) => {
    const effectiveCat = activeCategories.includes(upCategory) ? upCategory : activeCategories[0] ?? 'lecture';

    return (
      <form className="card" onSubmit={event => void handleUploadSubmit(event, fixedSubjectId)} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!fixedSubjectId && (
          <div>
            <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 4 }}>
              {lang === 'ar' ? 'اختر المادة الدراسية' : 'Select Subject'}
            </label>
            <select
              className="select"
              value={uploadSubjectId}
              onChange={(e) => setUpSubjectId(e.target.value)}
              required
            >
              {uploadSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {lang === 'ar' ? sub.nameAr || sub.nameEn : sub.nameEn || sub.nameAr} — {sub.code}
                </option>
              ))}
            </select>
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input
            className="input"
            style={{ flex: 2, minWidth: 200 }}
            placeholder={lang === 'ar' ? 'عنوان المحاضرة أو الملف' : 'Lecture / File Title'}
            value={upTitle}
            onChange={(e) => setUpTitle(e.target.value)}
            required
          />
          <select
            className="select"
            style={{ flex: 1, minWidth: 150 }}
            value={effectiveCat}
            onChange={(e) => setUpCategory(e.target.value as MaterialCategory)}
          >
            {activeCategories.map((cat) => (
              <option key={cat} value={cat}>
                {dict.categories[cat]}
              </option>
            ))}
          </select>
        </div>
        <textarea
          className="textarea"
          rows={3}
          placeholder={
            lang === 'ar'
              ? 'اكتب شرحاً، ملاحظات مرفقة مع الملف، أو منشوراً نصياً (اختياري إذا رفعت ملفاً)'
              : 'Write notes, instructions, or a text-only post (optional if attaching a file)'
          }
          value={upDesc}
          onChange={(e) => setUpDesc(e.target.value)}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <input
            className="input"
            style={{ flex: 2, minWidth: 220 }}
            placeholder={lang === 'ar' ? 'رابط الملف / يوتيوب (أو اتركه فارغاً للنشر كنص فقط)' : 'File/YouTube URL (or leave empty for text-only post)'}
            value={upUrl}
            onChange={(e) => {
              setUpUrl(e.target.value);
              setPickedFile(null);
              setPickedSizeKb(0);
            }}
          />
          <input type="file" accept={materialFileAccept} onChange={handleLocalFilePick} />
        </div>
        {pickedFile && (
          <small style={{ color: 'var(--primary)', fontWeight: 600 }}>
            {lang === 'ar'
              ? `ملف جاهز للرفع: ${pickedFile.name} (${pickedSizeKb} KB)`
              : `Ready to upload: ${pickedFile.name} (${pickedSizeKb} KB)`}
          </small>
        )}
        {requiresUploadPassphrase && (
          <label className="field">
            <span>{lang === 'ar' ? 'رمز رفع الملفات الكبيرة' : 'Large file upload passphrase'}</span>
            <SecretInput ar={lang==='ar'}
              className="input"

              autoComplete="off"
              required
              disabled={uploading}
              value={uploadPassphrase}
              onChange={(event) => setUploadPassphrase(event.target.value)}
            />
          </label>
        )}
        {uploadError && (
          <div style={{ color: 'var(--danger)', fontSize: '0.86rem', fontWeight: 600 }}>{uploadError}</div>
        )}
        <input
          className="input"
          placeholder={lang === 'ar' ? 'وسوم ذكية مفصولة بفاصلة (مثال: Laplace, فصل1)' : 'Smart tags comma-separated'}
          value={upTags}
          onChange={(e) => setUpTags(e.target.value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setShowUpload(false);
              setUploadPassphrase('');
              setUploadError('');
            }}
          >
            {lang === 'ar' ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="btn btn-primary" disabled={uploading}>
            {uploading
              ? lang === 'ar'
                ? 'جاري رفع الملف للسحابة...'
                : 'Uploading to cloud...'
              : dict.uploadMaterial}
          </button>
        </div>
      </form>
    );
  };

  // Offline Saved View
  if (onlyOffline) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <header className="app-content-tools"><h2 className="app-tools-title">{dict.offlineSaved}</h2><div className="app-content-guide"><PageGuide lang={lang} page="offline" /></div></header>
        <div className="grid-cards">
          {visibleMaterials.length === 0 && (
            <div className="card" style={{ color: 'var(--text-muted)' }}>
              {dict.noMaterials}
            </div>
          )}
          {visibleMaterials.map((mat) => (
            <div
              key={mat.id}
              data-material-id={mat.id}
              className={`card card-interactive${dropTarget === mat.id ? ' material-drop-target' : ''}`}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              onClick={() => onOpenMaterial(mat)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {renderIcon(mat.fileType)}
                <div>
                    <strong style={{ fontSize: '0.96rem' }}>{mat.linked && <span title={lang==='ar'?'مرتبطة بالدراستين':'Linked across periods'}>🔗 </span>}{mat.title}</strong>
                    {mat.fileType !== 'link' && mat.fileSizeKb > 0 && (
                      <small className="material-size">{lang === 'ar' ? 'حجم الملف' : 'File size'} <bdi>{formatSize(mat.fileSizeKb)}</bdi></small>
                    )}
                  </div>
              </div>
              <small style={{ color: 'var(--text-muted)' }}>{dict.categories[mat.category]}</small>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Inside a Subject
  if (selectedSubject) {
    const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;
    const subjectName = lang === 'ar' ? selectedSubject.nameAr : selectedSubject.nameEn;
    return (
      <div ref={courseViewRef} className="subject-view">
        <div className={`course-sticky-toolbar subject-toolbar${subjectFiltersOpen ? ' subject-filters-open' : ''}`}>
          <button
            type="button"
            className="btn btn-icon"
            aria-label={lang === 'ar' ? 'رجوع' : 'Back'}
            onClick={() => setSelectedSubject(null)}
          >
            <BackIcon size={16} />
          </button>
          <h2 className="subject-toolbar-title" title={subjectName}>{subjectName}</h2>
          <bdi className="subject-toolbar-size">{formatSize(sizesBySubject.get(selectedSubject.id) ?? 0)}</bdi>
          <button
            type="button"
            className="btn btn-icon"
            aria-pressed={compactGrid}
            aria-label={compactGrid
              ? (lang === 'ar' ? 'التبديل إلى العرض التفصيلي' : 'Switch to detailed view')
              : (lang === 'ar' ? 'التبديل إلى العرض الشبكي المختصر (الاسم فقط)' : 'Switch to compact title-only grid')}
            title={compactGrid
              ? (lang === 'ar' ? 'عرض تفصيلي' : 'Detailed view')
              : (lang === 'ar' ? 'عرض مختصر (الاسم فقط)' : 'Compact (Title only)')}
            onClick={toggleCompactGrid}
          >
            {compactGrid ? <LayoutList size={16} /> : <LayoutGrid size={16} />}
          </button>
          <button
            type="button"
            className="btn btn-icon subject-filters-toggle"
            aria-label={lang === 'ar' ? 'البحث والفلاتر' : 'Search and filters'}
            aria-controls="subject-filters"
            aria-expanded={subjectFiltersOpen}
            onClick={() => setSubjectFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={16} />
          </button>
          <PageGuide lang={lang} page="courses" />
          <div id="subject-filters" className="subject-filters">
            <input
              className="input"
              type="search" data-sanad-field="search"
              aria-label={lang === 'ar' ? 'بحث داخل المادة' : 'Search within subject'}
              placeholder={lang === 'ar' ? 'بحث داخل المادة' : 'Search within subject'}
              value={materialSearch}
              onChange={(event) => setMaterialSearch(event.target.value)}
            />
            {canSort && (
              <select
                className="input"
                aria-label={lang === 'ar' ? 'ترتيب المحاضرات' : 'Lecture order'}
                disabled={savingOrder}
                value={sortMode}
                onChange={(event) => {
                  const sort = event.target.value as MaterialSort;
                  const ids = sort === 'manual' ? subjectMaterials.map(({ id }) => id) : materialOrder?.ids ?? [];
                  setOrderDraft({ subjectId: selectedSubject.id, order: { sort, ids } });
                  setOrderError('');
                }}
              >
                {sortOptions.map(([value, ar, en]) => (
                  <option key={value} value={value}>{lang === 'ar' ? ar : en}</option>
                ))}
              </select>
            )}
            <select
              className="input"
              aria-label={lang === 'ar' ? 'نوع المحاضرة' : 'Lecture category'}
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value as MaterialCategory | 'all')}
            >
              {(['all', ...(settings.activeCategories ?? ALL_MATERIAL_CATEGORIES)] as const).map((category) => (
                <option key={category} value={category}>
                  {dict.categories[category]} ({category === 'all'
                    ? subjectMaterials.length
                    : subjectMaterials.filter((material) => material.category === category).length})
                </option>
              ))}
            </select>
          </div>
          {canUpload && (
            <button
              type="button"
              className="btn btn-primary btn-icon subject-upload-toggle"
              aria-label={dict.uploadMaterial}
              aria-expanded={showUpload}
              onClick={() => {
                if (!showUpload) scrollCoursesToTop();
                setShowUpload((open) => !open);
              }}
            >
              <Upload size={16} />
            </button>
          )}
        </div>

        {!onlyOffline&&<CopyCourse panel={copyPanel} bar={shortcutBar} key={selectedSubject.id} user={currentUser} subject={selectedSubject} materials={materials} lang={lang}/>}
        {canUpload && showUpload && renderUploadForm(selectedSubject.id)}
        {materialDeleteError && <div className="card" role="alert">{materialDeleteError}</div>}

        {canSort && draft && (
          <form className="material-order-toolbar" autoComplete="off" onSubmit={event => {
            event.preventDefault();
            void saveOrder();
          }}>
              {isCloudConfigured && (
                <SecretInput ar={lang==='ar'}
                  className="input"

                  autoComplete="off"
                  aria-label={lang === 'ar' ? 'رمز إدارة الملفات' : 'File administration passphrase'}
                  placeholder={lang === 'ar' ? 'رمز رفع الملفات الكبيرة' : 'Large file upload passphrase'}
                  value={orderPassphrase}
                  onChange={(event) => setOrderPassphrase(event.target.value)}
                />
              )}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingOrder || (isCloudConfigured && !orderPassphrase)}
              >
                {lang === 'ar' ? 'حفظ الترتيب' : 'Save order'}
              </button>
              <button type="button" className="btn" disabled={savingOrder} onClick={() => {
                setOrderDraft(undefined);
                setOrderPassphrase('');
                setOrderError('');
              }}>
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>

            {orderError && <span role="alert">{orderError}</span>}
          </form>
        )}

        <div className={`grid-cards lecture-grid${compactGrid ? ' lecture-grid-compact' : ''}`}>
          {visibleMaterials.length === 0 && (
            <div className="card" style={{ color: 'var(--text-muted)' }}>
              {dict.noMaterials}
            </div>
          )}
          {visibleMaterials.map((mat) => (
            <div
              key={mat.id}
              data-material-id={mat.id}
              className={`card card-interactive lecture-card${compactGrid ? ' lecture-card-compact' : ''}${dropTarget === mat.id ? ' material-drop-target' : ''}`}
              onClick={() => onOpenMaterial(mat)}
            >
              {compactGrid ? (
                <strong className="lecture-card-title" title={mat.title}>{mat.linked && <span title={lang==='ar'?'مرتبطة بالدراستين':'Linked across periods'}>🔗 </span>}{mat.title}</strong>
              ) : (
                <>
              <div className="lecture-card-heading">
                  {renderIcon(mat.fileType)}
                  <div>
                    <strong className="lecture-card-title" title={mat.title}>{mat.linked && <span title={lang==='ar'?'مرتبطة بالدراستين':'Linked across periods'}>🔗 </span>}{mat.title}</strong>
                    {mat.fileType !== 'link' && mat.fileSizeKb > 0 && (
                      <small className="material-size">{lang === 'ar' ? 'حجم الملف' : 'File size'} <bdi>{formatSize(mat.fileSizeKb)}</bdi></small>
                    )}
                  </div>
                </div>
              {mat.description && (
                <p className="lecture-card-description">{mat.description}</p>
              )}
              <div className="lecture-card-tags">
                <span className="badge" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                  {dict.categories[mat.category]}
                </span>
                {mat.tags.slice(0, 3).map((tag) => (
                  <span key={tag} className="badge" style={{ background: 'var(--surface-2)', color: 'var(--text-muted)' }}>
                    #{tag}
                  </span>
                ))}
              </div>
                {currentUser.role === 'admin' && (
                  <div
                    className="lecture-card-actions"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {canSort && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon material-drag-handle"
                        disabled={savingOrder}
                        aria-label={lang === 'ar' ? 'تحريك المحاضرة، أو استخدم سهم أعلى وأسفل' : 'Move lecture, or use up and down arrows'}
                        onPointerDown={(event) => {
                          if (event.button !== 0 || !event.isPrimary) return;
                          event.currentTarget.setPointerCapture(event.pointerId);
                        }}
                        onPointerMove={(event) => {
                          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                          const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-material-id]');
                          setDropTarget(target?.dataset.materialId);
                        }}
                        onPointerUp={(event) => {
                          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                          const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-material-id]');
                          if (target?.dataset.materialId) moveMaterial(mat.id, target.dataset.materialId);
                          setDropTarget(undefined);
                        }}
                        onLostPointerCapture={() => setDropTarget(undefined)}
                        onKeyDown={(event) => {
                          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                          event.preventDefault();
                          event.stopPropagation();
                          const index = visibleMaterials.findIndex(({ id }) => id === mat.id);
                          const next = visibleMaterials[index + (event.key === 'ArrowUp' ? -1 : 1)];
                          if (next) moveMaterial(mat.id, next.id);
                        }}
                      >
                        <GripVertical size={15} />
                      </button>
                    )}
                    {confirmDeleteId === mat.id ? (
                      <>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '4px 8px', fontSize: '0.75rem', background: 'var(--danger-fill)', color: '#fff', borderColor: 'var(--danger)' }}
                          disabled={Boolean(deletingMaterialId)}
                          onClick={() => void deleteLecture(mat.id)}
                        >
                          {deletingMaterialId === mat.id ? '…' : (lang === 'ar' ? 'نقل للسلة' : 'Move to trash')}
                        </button>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                          disabled={Boolean(deletingMaterialId)}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setMaterialDeleteError('');
                          }}
                        >
                          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          style={{ width: 30, height: 30 }}
                          title={lang === 'ar' ? 'تعديل' : 'Edit'}
                          onClick={() => onEditMaterial?.(mat)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          style={{ width: 30, height: 30, color: 'var(--danger)' }}
                          title={lang === 'ar' ? 'حذف' : 'Delete'}
                          disabled={Boolean(deletingMaterialId)}
                          onClick={() => {
                            setMaterialDeleteError('');
                            setConfirmDeleteId(mat.id);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const stageSubjects = subjects.filter((subject) => subject.stage === selectedStage);

  const subjectPassphraseLabel = lang === 'ar' ? 'رمز رفع الملفات الكبيرة' : 'Large file upload passphrase';
  const renderSubjectPassphrase = () => isCloudConfigured && (
    <SecretInput ar={lang==='ar'}
      className="input"

      autoComplete="off"
      aria-label={subjectPassphraseLabel}
      placeholder={subjectPassphraseLabel}
      value={subjectPassphrase}
      onChange={(event) => setSubjectPassphrase(event.target.value)}
      required
    />
  );

  // Stages & Subjects Overview
  return (
    <div ref={courseViewRef} className="subject-view">
      <div className={`course-sticky-toolbar overview-toolbar${overviewDetailsOpen ? ' overview-details-open' : ''}`}>
        <select
          className="select overview-stage"
          aria-label={lang === 'ar' ? 'المرحلة' : 'Stage'}
          value={selectedStage}
          onChange={(event) => setSelectedStage(Number(event.target.value))}
        >
          {settings.activeStages.map((stage) => (
            <option key={stage} value={stage}>{dict.stageNames[stage - 1]}</option>
          ))}
        </select>
        <select
          className="select overview-semester"
          aria-label={lang === 'ar' ? 'الفصل' : 'Semester'}
          value={semesterFilter}
          onChange={(event) => setSemesterFilter(event.target.value === 'all' ? 'all' : (Number(event.target.value) as 1 | 2))}
        >
          <option value="all">{dict.allSemesters}</option>
          <option value={1}>{dict.semester1}</option>
          <option value={2}>{dict.semester2}</option>
        </select>
        <div className="overview-search" id="overview-search">
          <Search size={15} aria-hidden="true" />
          <input
            ref={searchInputRef}
            className="input"
            type="search" data-sanad-field="search"
            aria-label={dict.searchPlaceholder}
            placeholder={dict.searchPlaceholder}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <button
          type="button"
          className="btn btn-icon"
          aria-pressed={compactGrid}
          aria-label={compactGrid
            ? (lang === 'ar' ? 'التبديل إلى العرض التفصيلي' : 'Switch to detailed view')
            : (lang === 'ar' ? 'التبديل إلى العرض الشبكي المختصر (الاسم فقط)' : 'Switch to compact title-only grid')}
          title={compactGrid
            ? (lang === 'ar' ? 'عرض تفصيلي' : 'Detailed view')
            : (lang === 'ar' ? 'عرض مختصر (الاسم فقط)' : 'Compact (Title only)')}
          onClick={toggleCompactGrid}
        >
          {compactGrid ? <LayoutList size={16} /> : <LayoutGrid size={16} />}
        </button>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={lang === 'ar' ? 'البحث والأحجام' : 'Search and file totals'}
          aria-expanded={overviewDetailsOpen}
          aria-controls="overview-search overview-totals"
          onClick={() => setOverviewDetailsOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} />
        </button>
        {canUpload && subjects.length > 0 && (
          <button
            type="button"
            className="btn btn-icon"
            aria-label={dict.uploadMaterial}
            title={dict.uploadMaterial}
            onClick={() => {
                if (!showUpload) scrollCoursesToTop();
                setShowUpload((open) => !open);
              }}
          >
            <Upload size={16} />
          </button>
        )}
        {currentUser.role === 'admin' && (
          <button
            type="button"
            className="btn btn-primary btn-icon"
            aria-label={dict.addSubject}
            title={dict.addSubject}
            onClick={() => {
              if (showAddSubject && !editingSubject) setShowAddSubject(false);
              else openSubjectForm(null);
            }}
          >
            <FolderPlus size={16} />
          </button>
        )}
        <PageGuide lang={lang} page="courses" />
        {overviewDetailsOpen && (
          <div className="material-size-summary overview-totals" id="overview-totals">
            <span>{lang === 'ar' ? 'مجموع المرحلة' : 'Stage total'} <bdi>{formatSize(totalSize(stageSubjects))}</bdi></span>
            {([1, 2] as const).filter((semester) => semesterFilter === 'all' || semesterFilter === semester).map((semester) => (
              <span key={semester}>
                {semester === 1 ? dict.semester1 : dict.semester2} <bdi>{formatSize(totalSize(stageSubjects.filter((subject) => subject.semester === semester)))}</bdi>
              </span>
            ))}
            <span>{lang === 'ar' ? 'مجموع كل المراحل' : 'All stages total'} <bdi>{formatSize(totalSize(subjects))}</bdi></span>
          </div>
        )}
      </div>

      {canUpload && showUpload && renderUploadForm()}

      {showAddSubject && (
        <form className="card" autoComplete="off" onSubmit={(event) => void handleSaveSubject(event)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {editingSubject && <strong>{lang === 'ar' ? 'تعديل المادة' : 'Edit subject'}</strong>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 120 }}
              placeholder={lang === 'ar' ? 'رمز المادة (ENG205)' : 'Code (ENG205)'}
              value={newSubCode}
              onChange={(e) => setNewSubCode(e.target.value)}
            />
            <input
              className="input"
              style={{ flex: 2, minWidth: 180 }}
              placeholder={lang === 'ar' ? 'اسم المادة بالعربي' : 'Subject Name (Arabic)'}
              value={newSubAr}
              onChange={(e) => setNewSubAr(e.target.value)}
            />
            <input
              className="input"
              style={{ flex: 2, minWidth: 180 }}
              placeholder={lang === 'ar' ? 'اسم المادة بالإنكليزي' : 'Subject Name (English)'}
              value={newSubEn}
              onChange={(e) => setNewSubEn(e.target.value)}
            />
            {editingSubject && (
              <select
                className="select"
                style={{ flex: 1, minWidth: 130 }}
                aria-label={lang === 'ar' ? 'المرحلة' : 'Stage'}
                value={newSubStage}
                onChange={(event) => setNewSubStage(Number(event.target.value))}
              >
                {Array.from(new Set([editingSubject.stage, ...settings.activeStages])).sort((a, b) => a - b).map((stage) => (
                  <option key={stage} value={stage}>{dict.stageNames[stage - 1]}</option>
                ))}
              </select>
            )}
            <select
              className="select"
              style={{ flex: 1, minWidth: 130 }}
              value={newSubSem}
              onChange={(e) => setNewSubSem(Number(e.target.value) as 1 | 2)}
            >
              <option value={1}>{dict.semester1}</option>
              <option value={2}>{dict.semester2}</option>
            </select>
          </div>
          {!editingSubject && renderSubjectPassphrase()}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" disabled={subjectBusy} onClick={() => setShowAddSubject(false)}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={subjectBusy || (isCloudConfigured && !editingSubject && !subjectPassphrase)}>
              {editingSubject ? (lang === 'ar' ? 'حفظ التعديلات' : 'Save changes') : dict.addSubject}
            </button>
          </div>
        </form>
      )}

      {subjectError && <div className="card" role="alert">{subjectError}</div>}

      {pendingSubjectDeletion && <dialog ref={deleteSubjectDialog} className="modal-box subject-delete-dialog"
        aria-labelledby="subject-delete-title" onCancel={event => {
          event.preventDefault();
          if (!subjectBusy) setSubjectToDelete(undefined);
        }}>
        <form autoComplete="off" onSubmit={event => {
          event.preventDefault();
          void deleteSubject(pendingSubjectDeletion.id);
        }}>
          <h2 id="subject-delete-title">{lang === 'ar' ? 'حذف المادة' : 'Delete subject'} · {lang === 'ar' ? pendingSubjectDeletion.nameAr : pendingSubjectDeletion.nameEn}</h2>
          <p>{linkedFiles ? (lang === 'ar'
            ? `عدد الملفات المرتبطة بهذه المادة هو ${new Intl.NumberFormat('ar-IQ').format(linkedFiles)}. انقلها إلى مادة أخرى قبل الحذف.`
            : `This subject has ${linkedFiles} linked files. Move them to another subject before deleting it.`)
            : (lang === 'ar' ? 'هذه المادة فارغة. أكّد الحذف إذا كنت تريد إزالتها.' : 'This subject is empty. Confirm to delete it.')}</p>
          {!linkedFiles && renderSubjectPassphrase()}
          {subjectDeleteError && <p role="alert">{subjectDeleteError}</p>}
          <div className="subject-delete-actions">
            <button type="button" autoFocus className="btn" disabled={subjectBusy} onClick={() => setSubjectToDelete(undefined)}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            {linkedFiles ? <button type="button" className="btn btn-primary" onClick={() => {
              setSubjectToDelete(undefined);
              setSelectedSubject(pendingSubjectDeletion);
            }}>{lang === 'ar' ? 'فتح المادة' : 'Open subject'}</button>
              : <button type="submit" className="btn" style={{ color: 'var(--danger)' }}
                disabled={subjectBusy || (isCloudConfigured && !subjectPassphrase)}>
                {subjectBusy ? '…' : (lang === 'ar' ? 'تأكيد الحذف' : 'Confirm deletion')}
              </button>}
          </div>
        </form>
      </dialog>}

      {/* Subjects Grid */}
      <div className={`grid-cards${compactGrid ? ' grid-cards-compact' : ''}`}>
        {visibleSubjects.length === 0 && (
          <div className="card" style={{ color: 'var(--text-muted)' }}>
            {dict.noSubjects}
          </div>
        )}
        {visibleSubjects.map((sub) => {
          const count = materials.filter((m) => m.subjectId === sub.id).length;
          if (compactGrid) {
            return (
              <div
                key={sub.id}
                className="card card-interactive subject-card-compact"
                style={{ borderTop: `3px solid ${sub.color}` }}
                onClick={() => setSelectedSubject(sub)}
              >
                <h3 title={lang === 'ar' ? sub.nameAr : sub.nameEn}>
                  {lang === 'ar' ? sub.nameAr : sub.nameEn}
                </h3>
                {subjectActions(sub)}
              </div>
            );
          }
          return (
            <div
              key={sub.id}
              className="card card-interactive"
              style={{ borderTop: `4px solid ${sub.color}` }}
              onClick={() => setSelectedSubject(sub)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="badge" style={{ background: 'var(--surface-2)', color: 'var(--text-muted)' }}>
                  {sub.code}
                </span>
                <span className="badge" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                  {sub.semester === 1 ? dict.semester1 : dict.semester2}
                </span>
              </div>
              <h3 style={{ margin: '6px 0', fontSize: '1.08rem' }}>
                {lang === 'ar' ? sub.nameAr : sub.nameEn}
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                <span
                  className="badge"
                  style={{
                    background: count > 0 ? 'var(--primary-soft)' : 'var(--surface-2)',
                    color: count > 0 ? 'var(--primary)' : 'var(--text-muted)',
                  }}
                >
                  <BookOpen size={13} />
                  {count} {lang === 'ar' ? 'ملفات / محاضرات' : 'Files / Lectures'}
                </span>
                <small className="material-size">{lang === 'ar' ? 'مجموع أحجام الملفات' : 'Total file size'} <bdi>{formatSize(sizesBySubject.get(sub.id) ?? 0)}</bdi></small>
              </div>
              {subjectActions(sub)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
