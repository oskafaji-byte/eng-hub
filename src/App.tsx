import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookmarkCheck,
  BookOpen,
  Cloud,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GraduationCap,
  HardDrive,
  Languages,
  LogOut,
  Megaphone,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { Announcement, Lang, Material } from './types';
import { t } from './i18n';
import { isTypingTarget } from './lib/keyboard';
import { cacheMaterialForOffline, removeMaterialFromOfflineCache } from './lib/offlineCache';
import { isCloudConfigured } from './lib/supabase';
import {
  cloudAddAnnouncement,
  cloudAddComment,
  cloudAddMaterial,
  cloudWriteSubject,
  cloudCreateInvite,
  cloudDeleteAnnouncement,
  cloudDeleteMaterial,
  cloudSaveSettings,
  cloudSaveMaterialOrder,
  cloudTogglePinComment,
  cloudUpdateAnnouncement,
  cloudUpdateInvite,
  cloudUpdateMaterial,
  cloudUpdateMaterialAiSummary,
  fetchCloudSnapshot,
  isR2Configured,
  subscribeToLiveChanges,
} from './lib/cloud';
import { AppState, loadState, saveState } from './lib/store';
import { AuthGate } from './components/AuthGate';
import { CoursesView } from './components/CoursesView';
import { AnnouncementsView } from './components/AnnouncementsView';
import { AdminPanel } from './components/AdminPanel';
import { MaterialModal } from './components/MaterialModal';

type Tab = 'courses' | 'announcements' | 'offline' | 'admin';

export function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return localStorage.getItem('enghub_lang') === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('enghub_dark') === 'true';
    } catch {
      return false;
    }
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [topbarOpen, setTopbarOpen] = useState(false);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const sidebarCloseRef = useRef<HTMLButtonElement>(null);

  const closeSidebar = () => {
    setSidebarOpen(false);
    window.requestAnimationFrame(() => sidebarToggleRef.current?.focus());
  };

  useEffect(() => {
    if (!sidebarOpen) return;
    const mobile = window.matchMedia('(max-width: 1024px)');
    const onResize = () => {
      if (!mobile.matches) setSidebarOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setSidebarOpen(false);
      window.requestAnimationFrame(() => sidebarToggleRef.current?.focus());
    };
    sidebarCloseRef.current?.focus();
    mobile.addEventListener('change', onResize);
    window.addEventListener('keydown', onKey, true);
    return () => {
      mobile.removeEventListener('change', onResize);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [sidebarOpen]);

  const [activeTab, setActiveTab] = useState<Tab>(() => {
    try {
      const saved = sessionStorage.getItem('enghub_active_tab');
      if (saved === 'courses' || saved === 'announcements' || saved === 'offline' || saved === 'admin') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'courses';
  });
  const [openMaterialId, setOpenMaterialId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('enghub_open_material_id') || null;
    } catch {
      return null;
    }
  });
  const [openInEditMode, setOpenInEditMode] = useState<boolean>(false);
  const [toastAnnouncement, setToastAnnouncement] = useState<Announcement | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [syncStatus, setSyncStatus] = useState<{ busy: boolean; labelAr: string; labelEn: string; durationMs: number | null }>({
    busy: isCloudConfigured,
    labelAr: 'تحميل السحابة',
    labelEn: 'Cloud Load',
    durationMs: null,
  });

  const dict = t(lang);
  const knownAnnouncementIdsRef = useRef<Set<string>>(new Set(state.announcements.map((a) => a.id)));

  const trackOperation = useCallback(
    async <T,>(labelAr: string, labelEn: string, task: Promise<T>, fromNavigationStart = false): Promise<T> => {
      const start = performance.now();
      setSyncStatus({ busy: true, labelAr, labelEn, durationMs: null });
      try {
        return await task;
      } finally {
        const elapsed = fromNavigationStart
          ? Math.round(performance.now())
          : Math.round(performance.now() - start);
        setSyncStatus({ busy: false, labelAr, labelEn, durationMs: elapsed });
      }
    },
    []
  );

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    knownAnnouncementIdsRef.current = new Set(state.announcements.map((a) => a.id));
  }, [state.announcements]);

  const notifyUserOfAnnouncement = useCallback(
    (ann: Announcement) => {
      setToastAnnouncement(ann);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const notif = new Notification(`${dict.newAnnouncementToast}: ${ann.title}`, {
            body: ann.body.slice(0, 140),
            icon: '/icon.svg',
            tag: `enghub-ann-${ann.id}`,
          });
          notif.onclick = () => {
            window.focus();
            setActiveTab('announcements');
            notif.close();
          };
        } catch {
          // Ignore environments that block direct Notification constructor
        }
      }
    },
    [dict.newAnnouncementToast]
  );

  // Auto-hide toast after 7 seconds
  useEffect(() => {
    if (!toastAnnouncement) return;
    const timer = window.setTimeout(() => setToastAnnouncement(null), 7000);
    return () => window.clearTimeout(timer);
  }, [toastAnnouncement]);

  // Initial cloud snapshot
  useEffect(() => {
    if (!isCloudConfigured) {
      setSyncStatus({
        busy: false,
        labelAr: 'تحميل الصفحة',
        labelEn: 'Page Load',
        durationMs: Math.round(performance.now()),
      });
      return;
    }
    let cancelled = false;
    void trackOperation('تحميل الصفحة', 'Page Load', fetchCloudSnapshot(), true).then((snapshot) => {
      if (cancelled || !snapshot) return;
      setState((prev) => ({
        ...prev,
        settings: snapshot.settings ?? prev.settings,
        inviteCodes: snapshot.inviteCodes,
        subjects: snapshot.subjects,
        materials: snapshot.materials,
        comments: snapshot.comments,
        announcements: snapshot.announcements,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [trackOperation]);

  // Realtime + polling fallback for all cloud tables
  useEffect(() => {
    if (!isCloudConfigured) return;

    const syncSnapshot = async () => {
      const snapshot = await trackOperation('مزامنة', 'Sync', fetchCloudSnapshot());
      if (!snapshot) return;
      const newOnes = snapshot.announcements.filter((a) => !knownAnnouncementIdsRef.current.has(a.id));
      newOnes.forEach((a) => knownAnnouncementIdsRef.current.add(a.id));
      setState((prev) => ({
        ...prev,
        settings: snapshot.settings ?? prev.settings,
        inviteCodes: snapshot.inviteCodes,
        subjects: snapshot.subjects,
        materials: snapshot.materials,
        comments: snapshot.comments,
        announcements: snapshot.announcements,
      }));
      if (newOnes.length > 0) {
        notifyUserOfAnnouncement(newOnes[0]);
      }
    };

    const handleIncomingAnnouncement = (incoming: Announcement) => {
      if (knownAnnouncementIdsRef.current.has(incoming.id)) return;
      knownAnnouncementIdsRef.current.add(incoming.id);
      setState((prev) => ({
        ...prev,
        announcements: [incoming, ...prev.announcements.filter((a) => a.id !== incoming.id)],
      }));
      notifyUserOfAnnouncement(incoming);
    };

    const unsubscribe = subscribeToLiveChanges(handleIncomingAnnouncement, () => {
      void syncSnapshot();
    });

    const pollInterval = window.setInterval(() => {
      void syncSnapshot();
    }, 25000);

    return () => {
      unsubscribe();
      window.clearInterval(pollInterval);
    };
  }, [notifyUserOfAnnouncement]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('enghub_lang', lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    try {
      localStorage.setItem('enghub_dark', String(dark));
    } catch {
      // Ignore storage errors
    }
  }, [dark]);

  useEffect(() => {
    try {
      sessionStorage.setItem('enghub_active_tab', activeTab);
    } catch {
      // Ignore storage errors
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      if (openMaterialId) sessionStorage.setItem('enghub_open_material_id', openMaterialId);
      else sessionStorage.removeItem('enghub_open_material_id');
    } catch {
      // Ignore storage errors
    }
  }, [openMaterialId]);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!state.currentUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && toastAnnouncement && !openMaterialId) {
        setToastAnnouncement(null);
        return;
      }
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (openMaterialId) return;

      if (e.key === '1') setActiveTab('courses');
      else if (e.key === '2') setActiveTab('announcements');
      else if (e.key === '3') setActiveTab('offline');
      else if (e.key === '4' && state.currentUser?.role === 'admin') setActiveTab('admin');
      else if (e.key.toLowerCase() === 't') setDark((d) => !d);
      else if (e.key.toLowerCase() === 'l') setLang((l) => (l === 'ar' ? 'en' : 'ar'));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.currentUser, toastAnnouncement, openMaterialId]);

  const toggleLang = () => setLang((l) => (l === 'ar' ? 'en' : 'ar'));

  const requestNotifPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const res = await Notification.requestPermission();
    setNotifPermission(res);
  };

  const unreadAnnouncementsCount = useMemo(() => {
    const userStage = state.currentUser?.stage;
    return state.announcements.filter((a) => {
      const relevant = a.stage === null || !userStage || a.stage === userStage;
      return relevant && !state.readAnnouncementIds.includes(a.id);
    }).length;
  }, [state.announcements, state.readAnnouncementIds, state.currentUser?.stage]);

  const markAnnouncementRead = (id: string) => {
    setState((prev) =>
      prev.readAnnouncementIds.includes(id)
        ? prev
        : { ...prev, readAnnouncementIds: [...prev.readAnnouncementIds, id] }
    );
  };

  const markAllAnnouncementsRead = () => {
    setState((prev) => ({
      ...prev,
      readAnnouncementIds: Array.from(new Set([...prev.readAnnouncementIds, ...prev.announcements.map((a) => a.id)])),
    }));
  };

  const storageStats = useMemo(() => {
    const totalMb = isR2Configured ? 11264 : 1024;
    const totalKb = state.materials.reduce((sum, m) => sum + (m.fileSizeKb || 0), 0);
    const usedMb = totalKb / 1024;
    const remainingMb = Math.max(0, totalMb - usedMb);
    return {
      totalMb,
      usedMb: usedMb.toFixed(2),
      remainingMb: remainingMb.toFixed(1),
      filesCount: state.materials.length,
    };
  }, [state.materials]);

  const formatDuration = (ms: number | null) => {
    if (ms === null) return '...';
    return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
  };

  if (!state.currentUser) {
    return (
      <AuthGate
        lang={lang}
        onToggleLang={toggleLang}
        settings={state.settings}
        inviteCodes={state.inviteCodes}
        onLogin={(user, usedCodeId) => {
          const usedCode = usedCodeId ? state.inviteCodes.find((c) => c.id === usedCodeId) : undefined;
          setState((prev) => ({
            ...prev,
            currentUser: user,
            inviteCodes: usedCodeId
              ? prev.inviteCodes.map((c) => (c.id === usedCodeId ? { ...c, usesCount: c.usesCount + 1 } : c))
              : prev.inviteCodes,
          }));
          if (usedCode) {
            void cloudUpdateInvite(usedCode.id, { usesCount: usedCode.usesCount + 1 });
          }
        }}
      />
    );
  }

  const openMaterial: Material | undefined = state.materials.find((m) => m.id === openMaterialId);

  const navItems: { id: Tab; label: string; icon: React.ReactNode; badge?: number; adminOnly?: boolean }[] = [
    { id: 'courses', label: dict.courses, icon: <BookOpen size={18} /> },
    {
      id: 'announcements',
      label: dict.announcements,
      icon: <Megaphone size={18} />,
      badge: unreadAnnouncementsCount > 0 ? unreadAnnouncementsCount : undefined,
    },
    { id: 'offline', label: dict.offlineSaved, icon: <BookmarkCheck size={18} /> },
    { id: 'admin', label: dict.adminPanel, icon: <Settings size={18} />, adminOnly: true },
  ];

  const visibleNav = navItems.filter((n) => !n.adminOnly || state.currentUser?.role === 'admin');

  return (
    <div className={`app-shell${sidebarOpen ? ' sidebar-is-open' : ''}`}>
      {sidebarOpen && <div className="sidebar-scrim" aria-hidden="true" onClick={closeSidebar} />}
      <aside
        id="app-sidebar"
        className="sidebar"
        role={sidebarOpen ? 'dialog' : undefined}
        aria-modal={sidebarOpen || undefined}
        aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Main navigation'}
      >
        <div className="sidebar-brand">
          <div className="brand-badge">
            <GraduationCap size={23} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: '1.1rem', letterSpacing: '-0.02em' }}>{dict.appName}</div>
            <div
              style={{
                fontSize: '0.76rem',
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {lang === 'ar' ? state.settings.collegeNameAr : state.settings.collegeNameEn}
            </div>
          </div>
          <button
            ref={sidebarCloseRef}
            type="button"
            className="btn btn-icon sidebar-close"
            aria-label={lang === 'ar' ? 'إخفاء الشريط الجانبي' : 'Hide sidebar'}
            onClick={closeSidebar}
          >
            {lang === 'ar' ? <ChevronRight size={21} /> : <ChevronLeft size={21} />}
          </button>
        </div>

        {visibleNav.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(item.id);
              if (sidebarOpen) closeSidebar();
            }}
          >
            <span className="nav-item-main">
              {item.icon}
              <span>{item.label}</span>
            </span>
            {item.badge !== undefined && <span className="unread-pill">{item.badge}</span>}
          </button>
        ))}

        <div className="sidebar-account">
          <div
            style={{
              fontSize: '0.82rem',
              padding: '10px 12px',
              marginBottom: 8,
              borderRadius: 12,
              background: 'var(--surface-2)',
              color: 'var(--text-muted)',
            }}
          >
            <strong style={{ display: 'block', color: 'var(--text)', fontSize: '0.9rem' }}>
              {state.currentUser.fullName}
            </strong>
            <span>
              {state.currentUser.role === 'admin' ? dict.roleAdmin : dict.roleStudent} •{' '}
              {dict.stageNames[state.currentUser.stage - 1]}
            </span>
          </div>
          <button
            type="button"
            className="nav-item"
            style={{ color: 'var(--danger)' }}
            onClick={() => {
              setSidebarOpen(false);
              setState((p) => ({ ...p, currentUser: null }));
            }}
          >
            <span className="nav-item-main">
              <LogOut size={18} />
              <span>{dict.logout}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area" inert={sidebarOpen}>
        <header className={`topbar${topbarOpen ? ' topbar-is-open' : ''}`}>
          <div className="topbar-mobile-controls">
            <button
              ref={sidebarToggleRef}
              type="button"
              className="btn btn-icon sidebar-toggle"
              aria-label={lang === 'ar' ? 'إظهار الشريط الجانبي' : 'Show sidebar'}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              {lang === 'ar' ? <ChevronLeft size={21} /> : <ChevronRight size={21} />}
            </button>
            <button
              type="button"
              className="btn btn-icon"
              aria-label={lang === 'ar' ? 'تحديث الصفحة' : 'Refresh page'}
              title={lang === 'ar' ? 'تحديث' : 'Refresh'}
              onClick={() => window.location.reload()}
            >
              <RefreshCw size={19} />
            </button>
            <button
              type="button"
              className="btn btn-icon"
              aria-label={lang === 'ar'
                ? (topbarOpen ? 'إخفاء الشريط العلوي' : 'إظهار الشريط العلوي')
                : (topbarOpen ? 'Hide top bar' : 'Show top bar')}
              aria-expanded={topbarOpen}
              aria-controls="topbar-details"
              onClick={() => setTopbarOpen((open) => !open)}
            >
              {topbarOpen ? <ChevronUp size={21} /> : <ChevronDown size={21} />}
            </button>
          </div>
          <div id="topbar-details" className="topbar-details">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0 }}>
              <div style={{ minWidth: 0 }}>
                <strong
                  style={{
                    display: 'block',
                    fontSize: '0.98rem',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {lang === 'ar' ? state.settings.departmentNameAr : state.settings.departmentNameEn}
                </strong>
                <small style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)', fontSize: '0.73rem' }}>
                  <Cloud size={12} color={isCloudConfigured ? 'var(--success)' : 'var(--warning)'} />
                  {isCloudConfigured ? dict.cloudConnectedBanner : dict.demoModeBanner}
                </small>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span
                  className="badge"
                  style={{
                    background: 'var(--surface-2)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                  }}
                >
                  <HardDrive size={12} color="var(--primary)" />
                  {lang === 'ar'
                    ? `السحابة: ${storageStats.totalMb}MB | متبقي: ${storageStats.remainingMb}MB | الملفات: ${storageStats.filesCount}`
                    : `Cloud: ${storageStats.totalMb}MB | Left: ${storageStats.remainingMb}MB | Files: ${storageStats.filesCount}`}
                </span>
                <span
                  className="badge"
                  style={{
                    background: syncStatus.busy ? 'var(--warning-soft)' : 'var(--primary-soft)',
                    color: syncStatus.busy ? 'var(--warning)' : 'var(--primary)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                  }}
                >
                  <Zap size={12} />
                  {syncStatus.busy
                    ? lang === 'ar'
                      ? `جاري ${syncStatus.labelAr}...`
                      : `${syncStatus.labelEn}...`
                    : lang === 'ar'
                    ? `${syncStatus.labelAr}: ${formatDuration(syncStatus.durationMs)}`
                    : `${syncStatus.labelEn}: ${formatDuration(syncStatus.durationMs)}`}
                </span>
              </div>
            </div>

            <div className="topbar-actions">
              {unreadAnnouncementsCount > 0 ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setActiveTab('announcements');
                    setTopbarOpen(false);
                  }}
                  style={{
                    background: 'var(--danger-soft)',
                    color: 'var(--danger)',
                    borderColor: 'rgba(239, 68, 68, 0.3)',
                    fontWeight: 700,
                  }}
                >
                  <Bell size={16} />
                  <span>
                    {lang === 'ar'
                      ? `لديك ${unreadAnnouncementsCount} تبليغ غير مقروء`
                      : `${unreadAnnouncementsCount} unread notice${unreadAnnouncementsCount > 1 ? 's' : ''}`}
                  </span>
                  <span className="unread-pill">{unreadAnnouncementsCount}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => {
                    setActiveTab('announcements');
                    setTopbarOpen(false);
                  }}
                  aria-label={dict.announcements}
                  title={dict.announcements}
                >
                  <Bell size={17} />
                </button>
              )}
              <button type="button" className="btn" onClick={toggleLang}>
                <Languages size={16} />
                {lang === 'ar' ? 'EN' : 'عربي'}
              </button>
              <button type="button" className="btn btn-icon" onClick={() => setDark((d) => !d)} aria-label="Theme">
                {dark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => window.location.reload()}
                aria-label={lang === 'ar' ? 'تحديث الصفحة' : 'Refresh page'}
                title={lang === 'ar' ? 'تحديث' : 'Refresh'}
              >
                <RefreshCw size={17} />
              </button>
              <button
                type="button"
                className="btn btn-icon"
                style={{ color: 'var(--danger)' }}
                onClick={() => setState((p) => ({ ...p, currentUser: null }))}
                aria-label={dict.logout}
                title={dict.logout}
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
          <div id="topbar-details" className="topbar-details">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0 }}>
              <div style={{ minWidth: 0 }}>
                <strong
                  style={{
                    display: 'block',
                    fontSize: '0.98rem',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {lang === 'ar' ? state.settings.departmentNameAr : state.settings.departmentNameEn}
                </strong>
                <small style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)', fontSize: '0.73rem' }}>
                  <Cloud size={12} color={isCloudConfigured ? 'var(--success)' : 'var(--warning)'} />
                  {isCloudConfigured ? dict.cloudConnectedBanner : dict.demoModeBanner}
                </small>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span
                  className="badge"
                  style={{
                    background: 'var(--surface-2)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                  }}
                >
                  <HardDrive size={12} color="var(--primary)" />
                  {lang === 'ar'
                    ? `السحابة: ${storageStats.totalMb}MB | متبقي: ${storageStats.remainingMb}MB | الملفات: ${storageStats.filesCount}`
                    : `Cloud: ${storageStats.totalMb}MB | Left: ${storageStats.remainingMb}MB | Files: ${storageStats.filesCount}`}
                </span>
                <span
                  className="badge"
                  style={{
                    background: syncStatus.busy ? 'var(--warning-soft)' : 'var(--primary-soft)',
                    color: syncStatus.busy ? 'var(--warning)' : 'var(--primary)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                  }}
                >
                  <Zap size={12} />
                  {syncStatus.busy
                    ? lang === 'ar'
                      ? `جاري ${syncStatus.labelAr}...`
                      : `${syncStatus.labelEn}...`
                    : lang === 'ar'
                    ? `${syncStatus.labelAr}: ${formatDuration(syncStatus.durationMs)}`
                    : `${syncStatus.labelEn}: ${formatDuration(syncStatus.durationMs)}`}
                </span>
              </div>
            </div>

            <div className="topbar-actions">
              {unreadAnnouncementsCount > 0 ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setActiveTab('announcements');
                    setTopbarOpen(false);
                  }}
                  style={{
                    background: 'var(--danger-soft)',
                    color: 'var(--danger)',
                    borderColor: 'rgba(239, 68, 68, 0.3)',
                    fontWeight: 700,
                  }}
                >
                  <Bell size={16} />
                  <span>
                    {lang === 'ar'
                      ? `لديك ${unreadAnnouncementsCount} تبليغ غير مقروء`
                      : `${unreadAnnouncementsCount} unread notice${unreadAnnouncementsCount > 1 ? 's' : ''}`}
                  </span>
                  <span className="unread-pill">{unreadAnnouncementsCount}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => {
                    setActiveTab('announcements');
                    setTopbarOpen(false);
                  }}
                  aria-label={dict.announcements}
                  title={dict.announcements}
                >
                  <Bell size={17} />
                </button>
              )}
              <button type="button" className="btn" onClick={toggleLang}>
                <Languages size={16} />
                {lang === 'ar' ? 'EN' : 'عربي'}
              </button>
              <button type="button" className="btn btn-icon" onClick={() => setDark((d) => !d)} aria-label="Theme">
                {dark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              <button
                type="button"
                className="btn btn-icon"
                style={{ color: 'var(--danger)' }}
                onClick={() => setState((p) => ({ ...p, currentUser: null }))}
                aria-label={dict.logout}
                title={dict.logout}
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </header>

        {/* Live Announcement Toast */}
        {toastAnnouncement && (
          <div className="toast-container">
            <div className="toast-card">
              <div className="icon-box" style={{ width: 36, height: 36, background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                <Megaphone size={18} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)', marginBottom: 2 }}>
                  {dict.newAnnouncementToast}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: 2 }}>{toastAnnouncement.title}</div>
                <div
                  style={{
                    fontSize: '0.82rem',
                    color: 'var(--text-muted)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {toastAnnouncement.body}
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ marginTop: 8, padding: '5px 12px', fontSize: '0.78rem' }}
                  onClick={() => {
                    markAnnouncementRead(toastAnnouncement.id);
                    setToastAnnouncement(null);
                    setActiveTab('announcements');
                  }}
                >
                  {lang === 'ar' ? 'فتح التبليغ' : 'View'}
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                style={{ width: 28, height: 28 }}
                onClick={() => setToastAnnouncement(null)}
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        <main className="content-scroll" dir="rtl">
          <div className="content-wrap" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            {activeTab === 'courses' && (
              <CoursesView
                lang={lang}
                settings={state.settings}
                subjects={state.subjects}
                materials={state.materials}
                offlineIds={state.offlineMaterialIds}
                currentUser={state.currentUser}
                isModalOpen={Boolean(openMaterialId)}
                onSaveMaterialOrder={async (subjectId, order, passphrase) => {
                  if (state.currentUser?.role !== 'admin') return;
                  await cloudSaveMaterialOrder(subjectId, order, passphrase);
                  setState((previous) => ({
                    ...previous,
                    subjects: previous.subjects.map((subject) =>
                      subject.id === subjectId ? { ...subject, materialOrder: order } : subject
                    ),
                  }));
                }}
                onEditSubject={async (id, details, passphrase) => {
                  if (state.currentUser?.role !== 'admin') return;
                  await cloudWriteSubject('edit', id, passphrase, details);
                  setState((previous) => ({
                    ...previous,
                    subjects: previous.subjects.map((subject) =>
                      subject.id === id ? { ...subject, ...details } : subject
                    ),
                  }));
                }}
                onDeleteSubject={async (id, passphrase) => {
                  if (state.currentUser?.role !== 'admin') return;
                  if (state.materials.some((material) => material.subjectId === id)) {
                    throw new Error('Subject contains lectures.');
                  }
                  await cloudWriteSubject('delete', id, passphrase);
                  setState((previous) => ({
                    ...previous,
                    subjects: previous.subjects.filter((subject) => subject.id !== id),
                  }));
                }}
                onAddSubject={async (sub, passphrase) => {
                  if (state.currentUser?.role !== 'admin') return;
                  const nextSub = { ...sub, id: crypto.randomUUID() };
                  await cloudWriteSubject('add', nextSub.id, passphrase, sub);
                  setState((previous) => ({
                    ...previous,
                    subjects: [...previous.subjects, nextSub],
                  }));
                }}
                onAddMaterial={(mat) => {
                  const nextMat = { ...mat, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
                  setState((p) => ({
                    ...p,
                    materials: [nextMat, ...p.materials],
                  }));
                  void trackOperation('حفظ ملف', 'Save Material', cloudAddMaterial(nextMat));
                }}
                onOpenMaterial={(mat) => {
                  setOpenInEditMode(false);
                  setOpenMaterialId(mat.id);
                }}
                onEditMaterial={(mat) => {
                  setOpenInEditMode(true);
                  setOpenMaterialId(mat.id);
                }}
                onDeleteMaterial={(materialId) => {
                  const target = state.materials.find((m) => m.id === materialId);
                  setState((p) => ({
                    ...p,
                    materials: p.materials.filter((m) => m.id !== materialId),
                    offlineMaterialIds: p.offlineMaterialIds.filter((id) => id !== materialId),
                  }));
                  void trackOperation('حذف ملف', 'Delete Material', cloudDeleteMaterial(materialId, target?.fileUrl));
                }}
              />
            )}

            {activeTab === 'offline' && (
              <CoursesView
                lang={lang}
                settings={state.settings}
                subjects={state.subjects}
                materials={state.materials}
                offlineIds={state.offlineMaterialIds}
                currentUser={state.currentUser}
                isModalOpen={Boolean(openMaterialId)}
                onlyOffline
                onAddSubject={() => {}}
                onAddMaterial={() => {}}
                onOpenMaterial={(mat) => {
                  setOpenInEditMode(false);
                  setOpenMaterialId(mat.id);
                }}
                onEditMaterial={(mat) => {
                  setOpenInEditMode(true);
                  setOpenMaterialId(mat.id);
                }}
                onDeleteMaterial={(materialId) => {
                  const target = state.materials.find((m) => m.id === materialId);
                  setState((p) => ({
                    ...p,
                    materials: p.materials.filter((m) => m.id !== materialId),
                    offlineMaterialIds: p.offlineMaterialIds.filter((id) => id !== materialId),
                  }));
                  void trackOperation('حذف ملف', 'Delete Material', cloudDeleteMaterial(materialId, target?.fileUrl));
                }}
              />
            )}

            {activeTab === 'announcements' && (
              <AnnouncementsView
                lang={lang}
                announcements={state.announcements}
                settings={state.settings}
                currentUser={state.currentUser}
                readIds={state.readAnnouncementIds}
                notifPermission={notifPermission}
                onRequestNotifPermission={requestNotifPermission}
                onMarkRead={markAnnouncementRead}
                onMarkAllRead={markAllAnnouncementsRead}
                onAddAnnouncement={(ann) => {
                  const nextAnn = { ...ann, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
                  knownAnnouncementIdsRef.current.add(nextAnn.id);
                  setState((p) => ({
                    ...p,
                    announcements: [nextAnn, ...p.announcements],
                    readAnnouncementIds: [...p.readAnnouncementIds, nextAnn.id],
                  }));
                  void trackOperation('نشر تبليغ', 'Post Notice', cloudAddAnnouncement(nextAnn));
                }}
                onUpdateAnnouncement={(annId, patch) => {
                  setState((p) => ({
                    ...p,
                    announcements: p.announcements.map((a) => (a.id === annId ? { ...a, ...patch } : a)),
                  }));
                  void trackOperation('تعديل تبليغ', 'Update Notice', cloudUpdateAnnouncement(annId, patch));
                }}
                onDeleteAnnouncement={(annId) => {
                  setState((p) => ({
                    ...p,
                    announcements: p.announcements.filter((a) => a.id !== annId),
                    readAnnouncementIds: p.readAnnouncementIds.filter((id) => id !== annId),
                  }));
                  void trackOperation('حذف تبليغ', 'Delete Notice', cloudDeleteAnnouncement(annId));
                }}
                onResendAnnouncement={(ann) => {
                  const freshAnn = {
                    title: ann.title,
                    body: ann.body,
                    priority: ann.priority,
                    stage: ann.stage,
                    isPinned: ann.isPinned,
                    id: crypto.randomUUID(),
                    createdAt: new Date().toISOString(),
                  };
                  knownAnnouncementIdsRef.current.add(freshAnn.id);
                  setState((p) => ({
                    ...p,
                    announcements: [freshAnn, ...p.announcements.filter((a) => a.id !== ann.id)],
                    readAnnouncementIds: [...p.readAnnouncementIds.filter((id) => id !== ann.id), freshAnn.id],
                  }));
                  void trackOperation(
                    'إعادة إرسال تبليغ',
                    'Resend Notice',
                    Promise.all([cloudDeleteAnnouncement(ann.id), cloudAddAnnouncement(freshAnn)])
                  );
                }}
              />
            )}

            {activeTab === 'admin' && state.currentUser.role === 'admin' && (
              <AdminPanel
                lang={lang}
                settings={state.settings}
                inviteCodes={state.inviteCodes}
                materials={state.materials}
                onSaveSettings={(next) => {
                  setState((p) => ({ ...p, settings: next }));
                  void trackOperation('حفظ الإعدادات', 'Save Settings', cloudSaveSettings(next));
                }}
                onCreateInvite={(label) => {
                  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
                  const nextInvite = {
                    id: crypto.randomUUID(),
                    code: `ENG-${rand}`,
                    label,
                    maxUses: 200,
                    usesCount: 0,
                    isActive: true,
                    createdAt: new Date().toISOString(),
                  };
                  setState((p) => ({
                    ...p,
                    inviteCodes: [nextInvite, ...p.inviteCodes],
                  }));
                  void cloudCreateInvite(nextInvite);
                }}
                onToggleInvite={(id) => {
                  const target = state.inviteCodes.find((c) => c.id === id);
                  setState((p) => ({
                    ...p,
                    inviteCodes: p.inviteCodes.map((c) => (c.id === id ? { ...c, isActive: !c.isActive } : c)),
                  }));
                  if (target) {
                    void cloudUpdateInvite(id, { isActive: !target.isActive });
                  }
                }}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav inert={sidebarOpen} className="mobile-nav">
        {visibleNav.map((item) => (
          <button
            key={item.id}
            type="button"
            className={activeTab === item.id ? 'active' : ''}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className="unread-pill"
                style={{
                  position: 'absolute',
                  top: 2,
                  insetInlineEnd: '22%',
                  minWidth: 17,
                  height: 17,
                  fontSize: '0.65rem',
                  padding: '0 4px',
                }}
              >
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Material Viewer + Q&A + AI Summary Modal */}
      {openMaterial && (
        <MaterialModal
          lang={lang}
          material={openMaterial}
          subjects={state.subjects}
          comments={state.comments.filter((c) => c.materialId === openMaterial.id)}
          isOfflineSaved={state.offlineMaterialIds.includes(openMaterial.id)}
          currentUser={state.currentUser}
          activeCategories={state.settings.activeCategories}
          initialEditMode={openInEditMode}
          onClose={() => {
            setOpenMaterialId(null);
            setOpenInEditMode(false);
          }}
          onToggleOffline={async (id) => {
            const target = state.materials.find((m) => m.id === id);
            const currentlySaved = state.offlineMaterialIds.includes(id);
            if (currentlySaved) {
              setState((p) => ({
                ...p,
                offlineMaterialIds: p.offlineMaterialIds.filter((x) => x !== id),
              }));
              if (target?.fileUrl) {
                await removeMaterialFromOfflineCache(target.fileUrl);
              }
              return true;
            }
            if (target?.fileUrl) {
              const cached = await cacheMaterialForOffline(target.fileUrl);
              if (!cached) return false;
            }
            setState((p) => ({
              ...p,
              offlineMaterialIds: p.offlineMaterialIds.includes(id)
                ? p.offlineMaterialIds
                : [...p.offlineMaterialIds, id],
            }));
            return true;
          }}
          onAddComment={(materialId, body) => {
            const nextComment = {
              id: crypto.randomUUID(),
              materialId,
              authorName: state.currentUser!.fullName,
              authorRole: state.currentUser!.role,
              body,
              isPinnedAnswer: false,
              createdAt: new Date().toISOString(),
            };
            setState((p) => ({
              ...p,
              comments: [...p.comments, nextComment],
            }));
            void cloudAddComment(nextComment);
          }}
          onTogglePinComment={(commentId) => {
            const target = state.comments.find((c) => c.id === commentId);
            setState((p) => ({
              ...p,
              comments: p.comments.map((c) => (c.id === commentId ? { ...c, isPinnedAnswer: !c.isPinnedAnswer } : c)),
            }));
            if (target) {
              void cloudTogglePinComment(commentId, !target.isPinnedAnswer);
            }
          }}
          onSaveAiSummary={(materialId, summary) => {
            setState((p) => ({
              ...p,
              materials: p.materials.map((m) => (m.id === materialId ? { ...m, aiSummary: summary } : m)),
            }));
            void cloudUpdateMaterialAiSummary(materialId, summary);
          }}
          onUpdateMaterial={(materialId, patch) => {
            setState((p) => ({
              ...p,
              materials: p.materials.map((m) => (m.id === materialId ? { ...m, ...patch } : m)),
            }));
            void trackOperation('تعديل ملف', 'Update Material', cloudUpdateMaterial(materialId, patch));
          }}
          onDeleteMaterial={(materialId) => {
            const target = state.materials.find((m) => m.id === materialId);
            setState((p) => ({
              ...p,
              materials: p.materials.filter((m) => m.id !== materialId),
              offlineMaterialIds: p.offlineMaterialIds.filter((id) => id !== materialId),
            }));
            setOpenMaterialId(null);
            void trackOperation('حذف ملف', 'Delete Material', cloudDeleteMaterial(materialId, target?.fileUrl));
          }}
        />
      )}
    </div>
  );
}

export default App;
