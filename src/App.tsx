import {disableSecurity} from './lib/securityPush'
import {useLectureAccess,clearLecture} from './lib/lectureAccess'
import {StudentTransition} from './components/StudentTransition'
import {serverBrowser} from './lib/studentSessionPreview'
import {preview as sessionPreview} from './lib/studentSessionPreview'
import {canTick,markStudent,noteExpiry,studentExpired} from './lib/studentIdle'
import {operation} from './lib/pulseActivity'
import {Pulse} from './components/Pulse'
import {StudentPulse} from './components/StudentPulse'
import {hit} from './lib/pulse'
import { InstallApp } from './components/InstallApp';
import {isChatFilter,type FilterName} from './lib/sanadSections';
import {BrandMark} from './components/BrandMark';
import {PlatformName} from './components/PlatformName';
import {useLectureIndex} from './lib/lectureIndex';
import {rememberSubject} from './lib/sanadExtras'
import {SanadChat} from './components/SanadChat'
import {SanadLab,Companion,CompanionSwitch,useCompanion} from './components/SanadCompanion'
import { SoundButton } from './components/SoundButton'
import {useMobileBack} from './lib/useMobileBack'
import {periodKey,period,clearPeriod} from './lib/period'
import {SwitchPeriod} from './components/PeriodChooser'
import {MySessions} from './components/MySessions'
import {WelcomeTour} from './components/PageGuide'
import {AdminMfa} from './components/AdminMfa';
import {sessionLevel} from './lib/sessionLevel';
import {SecurityCenter} from './components/SecurityCenter';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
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
  MessageCircle,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { Announcement, Lang, Material, MaterialDeletionResult } from './types';
import { t } from './i18n';
import { isTypingTarget } from './lib/keyboard';
import { cacheMaterialForOffline, removeMaterialFromOfflineCache } from './lib/offlineCache';
import { changedStudyPackFiles, saveStudyPackFile } from './lib/studyPack';
import { readReadingProgress, readingProgressEvent, type ReadingProgress } from './lib/readingProgress';
import { saveStudyData } from './lib/study';
import { getCloudAccount, isCloudConfigured, supabase } from './lib/supabase';
import { ChangePassword } from './components/AccountManagement';
import { cloudCreateInvite, cloudUpdateInvite } from './lib/cloud';
import { canEditAnnouncements, canDeleteAnnouncements, canManageAnnouncements, canPublishAnnouncements, isAnnouncementActive } from './types';
import {
  cloudAddAnnouncement,
  cloudAddMaterial,
  cloudEditSubject,
  SubjectWriteError,
  cloudWriteSubject,
  cloudDeleteAnnouncement,
  cloudResendAnnouncement,
  cloudDeleteMaterial,
  LargeFilePassphraseError,
  cloudSaveSettings,
  cloudSaveMaterialOrder,
  cloudUpdateAnnouncement,
  cloudUpdateMaterial,
  cloudUpdateMaterialAiSummary,
  cloudDeleteMaterialAiSummary,
  fetchCloudSnapshot,
  isR2Configured,
  subscribeToLiveChanges,
} from './lib/cloud';
import { AppState, loadState, saveState, rememberLogin } from './lib/store';
import { AuthGate } from './components/AuthGate';
import { CoursesView } from './components/CoursesView';
import { AnnouncementsView } from './components/AnnouncementsView';
import { AcademicPlanning } from './components/AcademicPlanning';
import { AdminPanel } from './components/AdminPanel';
import { MaterialModal } from './components/MaterialModal';
import { StudyView } from './components/StudyView';
import { ProgramChat, useProgramChat } from './components/ProgramChat';
import { enabled as backgroundNotices, leavePush } from './lib/noticePush'
import { ReleaseNotes } from './components/ReleaseNotes';
import { PageGuide } from './components/PageGuide';
import { StudentDesk } from './components/StudentDesk';
import { trashedAt, setTrashed, recordChange, stillInTrash } from './lib/recovery';
import { RecoveryCenter } from './components/RecoveryCenter';
import {AdminActivity} from './components/AdminActivity';
import { StudentPreferences } from './components/StudentPreferences';
import {ToggleContext,ToolOptions,useOptions} from './components/ToolOptions';
import {AdvancedMode,ModeButton,useDisplayMode} from './components/DisplayMode';
import { ContactLink } from './components/ContactLink';

type Tab = 'courses' | 'planning' | 'announcements' | 'offline' | 'admin' | 'study' | 'chat';

const interfaceFonts = {
  cairo: "'Cairo', system-ui, sans-serif",
  tajawal: "'Tajawal', system-ui, sans-serif",
  almarai: "'Almarai', system-ui, sans-serif",
  ibm: "'IBM Plex Sans Arabic', system-ui, sans-serif",
  kufi: "'Noto Kufi Arabic', system-ui, sans-serif",
  readex: "'Readex Pro', system-ui, sans-serif",
  amiri: "'Amiri', serif",
  system: "system-ui, sans-serif",
};
type InterfaceFont = keyof typeof interfaceFonts;

function readAppearance() {
  try {
    const saved = JSON.parse(localStorage.getItem('enghub_appearance') ?? '{}');
    return {
      font: (Object.hasOwn(interfaceFonts, saved?.font) ? saved.font : 'cairo') as InterfaceFont,
      zoom: [50, 60, 70, 80, 90, 100, 110, 120, 130].includes(saved?.zoom) ? Number(saved.zoom) : 100,
    };
  } catch {
    return { font: 'cairo' as InterfaceFont, zoom: 100 };
  }
}

export function App() {
  const [appearance, setAppearance] = useState(readAppearance);
  useEffect(() => {
    document.body.style.fontFamily = interfaceFonts[appearance.font];
    try { localStorage.setItem('enghub_appearance', JSON.stringify(appearance)); } catch { /* Storage can be unavailable. */ }
  }, [appearance]);
  const [mfa,setMfa]=useState<{pending:boolean;factors:{id:string;name:string}[]}>({pending:false,factors:[]});
  const [state, setState] = useState<AppState>(() => loadState());

  const options=useOptions(state.currentUser?.id);
  const {advanced,toggle}=useDisplayMode(state.currentUser?.id);
  const flags=advanced ? options.config?.flags??{desk:true,reader:true,downloads:true,topics:true}
    : {desk:false,reader:false,downloads:false,topics:false};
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

  const [askSanad,asking]=useState(false)
  const [requestedSubject,requestSubject]=useState<{id:string}|null>(null)
  const [requestedTopics,requestTopics]=useState<false|true|FilterName>(false)
  const companion=useCompanion(state.currentUser?.id)
  const [copyPanel,setCopyPanel]=useState<HTMLDivElement|null>(null)
  const [privacySlot, setPrivacySlot] = useState<HTMLDivElement | null>(null)
  const [shortcutBar,setShortcutBar]=useState<HTMLDivElement|null>(null)
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    try {
      const saved = sessionStorage.getItem(periodKey('enghub_active_tab'));
      if (saved === 'courses' || saved === 'announcements' || saved === 'planning' || saved === 'offline' || saved === 'admin' || saved === 'study' || saved === 'chat') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'courses';
  });
  const [planningSection, setPlanningSection] = useState<'schedule' | 'rooms'>('schedule');
  useEffect(()=>{
    if(state.currentUser && !advanced && activeTab==='study')setActiveTab('courses');
  },[state.currentUser,advanced,activeTab]);
  const openPlanning = (section: 'schedule' | 'rooms') => {
    setPlanningSection(section);
    setActiveTab('planning');
  };
  const [openMaterialId, setOpenMaterialId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(periodKey('enghub_open_material_id')) || null;
    } catch {
      return null;
    }
  });
  const [openInEditMode, setOpenInEditMode] = useState<boolean>(false);
  const [openPdfPage, setOpenPdfPage] = useState<number>();
  const [studyTarget, setStudyTarget] = useState<{ id: string; stage: number } | null>(null);
  const [studyCloudReady, setStudyCloudReady] = useState(false);
  const [reading, setReading] = useState<ReadingProgress | null>(null);
  const markCloudSync = useCallback(() => {
    const syncedAt = Date.now();
    saveStudyData('enghub-last-cloud-sync', syncedAt);
  }, []);
  const navigate = (tab: Tab) => {
    if (tab === 'study') setStudyTarget(null);
    setActiveTab(tab);
  };
  useEffect(()=>{
    const id=state.currentUser?.id
    const subject=state.materials.find(m=>m.id===openMaterialId)?.subjectId
    if(id&&subject)rememberSubject(id,subject)
  },[openMaterialId,state.currentUser?.id])
  const exitHint=useMobileBack(Boolean(state.currentUser),()=>{
    if(askSanad){asking(false);return true}
    if(document.querySelector('.modal-backdrop')){
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
    }else if(sidebarOpen) closeSidebar()
    else if(topbarOpen) setTopbarOpen(false)
    else if(activeTab!=='courses') navigate('courses')
    else return false
    return true
  })
  const [announcementClock, setAnnouncementClock] = useState(Date.now);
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
  const pendingMaterialDeletes = useRef(new Set<string>());
  const [deletion,setDeletion]=useState<{title:string;user:string;finish:(ok:boolean)=>void}>();
  useEffect(()=>{
    if(!deletion)return;
    const cancel=()=>deletion.finish(false);
    if(state.currentUser?.id!==deletion.user||state.currentUser?.role!=='admin'||document.hidden){cancel();return}
    const timer=window.setTimeout(()=>deletion.finish(!document.hidden),10000);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',cancel)};
  },[deletion,state.currentUser?.id,state.currentUser?.role]);
  const subjectRevision = useRef(0);

  const trackOperation = useCallback(
    async <T,>(labelAr: string, labelEn: string, task: Promise<T>, fromNavigationStart = false): Promise<T> => {
      const start = performance.now();
      const category=operation(labelEn)
      setSyncStatus({ busy: true, labelAr, labelEn, durationMs: null });
      try {
        return await task;
      } catch(error){if(category)hit("op"+category+"Fail");hit("failed");throw error
      } finally {
        const elapsed = fromNavigationStart
          ? Math.round(performance.now())
          : Math.round(performance.now() - start);
        if(category){hit("op"+category+"Count");hit("op"+category+"Ms",Math.max(1,Math.min(elapsed,60000)));if(elapsed>3000)hit("op"+category+"Slow")}
        hit("sync");hit("ms",Math.max(1,Math.min(elapsed,60000)));if(elapsed>3000)hit("slow");
        setSyncStatus({ busy: false, labelAr, labelEn, durationMs: elapsed });
      }
    },
    []
  );

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const account = getCloudAccount(session?.user);
      const factors = account?.role==='admin' ? (session?.user.factors??[]).filter(f=>f.factor_type==='totp'&&f.status==='verified').map(f=>({id:f.id,name:f.friendly_name||'TOTP'})) : [];
      const pending = factors.length>0 && sessionLevel(session?.access_token||'')!=='aal2';
      setMfa({pending,factors});
      setState((prev) => {
        if(pending)return {...prev,currentUser:null};
        if (account) return { ...prev, currentUser: account };
        return prev.currentUser && prev.currentUser.role !== 'student' ? { ...prev, currentUser: null } : prev;
      });
    });
    return () => subscription.unsubscribe();
  }, []);

  const [presence, setPresence] = useState<{ online: number; total: number } | null>(null);
  const viewerId = state.currentUser?.id;
  const adminIndex=useLectureIndex(state.currentUser?.role==='admin' && state.currentUser.cloudAccount && !state.currentUser.temporaryPassword ? viewerId : undefined,state.materials,activeTab==='admin');
  const library=useMemo(()=>state.materials.filter(m=>!trashedAt(m)).map(m=>adminIndex?{...m,linked:adminIndex.linked.has(m.id)}:m),[state.materials,adminIndex]);
  const [economyRevision,refreshEconomy]=useState(0);
  useEffect(()=>{
    const refresh=()=>refreshEconomy(x=>x+1);
    window.addEventListener('enghub-economy',refresh);
    return ()=>window.removeEventListener('enghub-economy',refresh);
  },[]);
  useEffect(() => {
    const refreshReading = () => setReading(viewerId ? readReadingProgress(viewerId) : null);
    refreshReading();
    window.addEventListener(readingProgressEvent, refreshReading);
    window.addEventListener('storage', refreshReading);
    return () => {
      window.removeEventListener(readingProgressEvent, refreshReading);
      window.removeEventListener('storage', refreshReading);
    };
  }, [viewerId]);
  const cloudAccount = state.currentUser?.cloudAccount;
  const ordinaryUser = state.currentUser?.role === 'student';
  useLectureAccess(viewerId,cloudAccount)
  const temporaryPassword = state.currentUser?.temporaryPassword;
  const writingWords=useMemo(()=>{
    if(!companion.enabled || temporaryPassword) return [];
    const subjects=state.subjects.filter(s=>s.stage===state.currentUser?.stage);
    const ids=new Set(subjects.map(s=>s.id));
    const titles=[...subjects.flatMap(s=>[s.nameAr,s.nameEn]),...library.filter(m=>ids.has(m.subjectId)).map(m=>m.title)];
    return Array.from(new Set(titles.flatMap(s=>s?.match(/\p{L}[\p{L}\p{M}]{3,25}/gu)??[]))).slice(0,600);
  },[companion.enabled,temporaryPassword,state.currentUser?.stage,state.subjects,library]);
  const programChat = useProgramChat(temporaryPassword ? undefined : viewerId, cloudAccount);
  const chat = programChat?.channels;
  const unreadChatCount = Object.values(programChat?.unread ?? {}).reduce((total, count) => total + count, 0);
  useEffect(() => {
    if (!viewerId || !studyCloudReady || temporaryPassword) return;
    try{if(localStorage.getItem(periodKey('enghub-personal:')+viewerId+':economy')==='true')return}catch{/* storage disabled */}
    const files = changedStudyPackFiles(viewerId, library, state.offlineMaterialIds);
    if (!files.length) return;
    let active = true;
    const update = async () => {
      if (!navigator.onLine) return;
      for (const file of files) {
        if (!active) return;
        await saveStudyPackFile(viewerId, file);
      }
    };
    void update();
    window.addEventListener('online', update);
    return () => {
      active = false;
      window.removeEventListener('online', update);
    };
  }, [viewerId, studyCloudReady, temporaryPassword, library, state.offlineMaterialIds,economyRevision]);

  useEffect(() => {
    setPresence(null);
    if (!viewerId || !supabase || temporaryPassword) return;
    const client = supabase;
    let active = true;
    let request: AbortController | undefined;
    let verifying = false;
    // For students the saved profile ID is the browser ID accepted at sign-in.
    const browserId = ordinaryUser && viewerId ? serverBrowser(viewerId) : null;
    let lastInput=Date.now()
    const expire=()=>{
      if(!active||!ordinaryUser)return
      active=false
      void leavePush()
      rememberLogin(null)
      noteExpiry()
      setState(prev=>prev.currentUser?.id===viewerId&&prev.currentUser.role==='student'?{...prev,currentUser:null}:prev)
      location.reload()
    }
    const tick = async () => {
      if(!active)return
      if(ordinaryUser&&studentExpired()){expire();return}
      if(!canTick(document.visibilityState==='visible',lastInput)||request||!navigator.onLine)return
      const controller = new AbortController();
      request = controller;
      const deadline = window.setTimeout(() => controller.abort(), 10000);
      try {
        const { data, error } = await client.rpc('enghub_presence_tick', { browser_id: browserId })
          .abortSignal(controller.signal);
        if(active&&ordinaryUser&&!error&&data?.expired){expire();return}
        if(active&&ordinaryUser&&!error&&data?.total!=null)markStudent()
        if (active && navigator.onLine) setPresence(error ? null : data);
      } catch {
        if (active) setPresence(null);
      } finally {
        window.clearTimeout(deadline);
        request = undefined;
      }
      if (!cloudAccount || !active || verifying || document.visibilityState !== 'visible') return;
      verifying = true;
      try {
        const { data: verified, error } = await client.auth.getUser();
        if (!active || error) return;
        setState((previous) => previous.currentUser?.id === viewerId
          ? { ...previous, currentUser: getCloudAccount(verified.user ?? undefined) } : previous);
      } catch {
        // Keep the current account when verification cannot reach the server.
      } finally {
        verifying = false;
      }
    };
    const resume=()=>{if(!document.hidden){lastInput=Date.now();void tick()}}
    const touch=()=>{
      if(document.hidden)return
      const idle=!canTick(true,lastInput)
      lastInput=Date.now()
      if(idle)void tick()
    }
    const events=['keydown','pointerdown','touchstart','scroll','wheel']
    for(const event of events)window.addEventListener(event,touch,{capture:true,passive:true})
    const clearOffline = () => setPresence(null);
    void tick();
    const timer = window.setInterval(tick, 30000);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', tick);
    window.addEventListener('online', tick);
    window.addEventListener('offline', clearOffline);
    return () => {
      active = false;
      request?.abort();
      for(const event of events)window.removeEventListener(event,touch,true)
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', tick);
      window.removeEventListener('online', tick);
      window.removeEventListener('offline', clearOffline);
    };
  }, [viewerId, cloudAccount, ordinaryUser, temporaryPassword]);

  useEffect(() => {
    knownAnnouncementIdsRef.current = new Set(state.announcements.map((a) => a.id));
  }, [state.announcements]);

  const notifyUserOfAnnouncement = useCallback(
    (ann: Announcement) => {
      if (!isAnnouncementActive(ann)) return;
      setToastAnnouncement(ann);
      if(backgroundNotices())return;
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const notif = new Notification(`${dict.newAnnouncementToast}`, {
            body: '',
            icon: '/icon.svg',
            tag: `enghub-ann-${ann.id}`,
          });
          notif.onclick = () => {
            window.focus();
            setActiveTab('announcements');
            notif.close();
          };
        } catch {
          if ('serviceWorker' in navigator) {
            void navigator.serviceWorker.getRegistration().then(reg => reg?.showNotification(
              dict.newAnnouncementToast,
              {body: '', icon:'/app-192.png', tag:'enghub-ann-'+ann.id}
            )).catch(() => {}) // The in-app banner stays visible.
          }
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
    const revision = subjectRevision.current;
    void trackOperation('تحميل الصفحة', 'Page Load', fetchCloudSnapshot(), true).then((snapshot) => {
      if (cancelled || !snapshot) return;
      setStudyCloudReady(true);
      markCloudSync();
      setState((prev) => ({
        ...prev,
        settings: snapshot.settings ?? prev.settings,
        inviteCodes: snapshot.inviteCodes,
        subjects: revision === subjectRevision.current ? snapshot.subjects : prev.subjects,
        materials: snapshot.materials,
        announcements: snapshot.announcements,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [trackOperation, cloudAccount, markCloudSync,sessionPreview?viewerId:null]);

  // Realtime + polling fallback for all cloud tables
  useEffect(() => {
    if (!isCloudConfigured) return;
    let active = true;
    let pending = false;
    let queued = false;

    const syncSnapshot = async () => {
      if (!active || !navigator.onLine) return;
      if (pending) { queued = true; return; }
      pending = true;
      const revision = subjectRevision.current;
      const snapshot = await trackOperation('مزامنة', 'Sync', fetchCloudSnapshot()).finally(() => {
        pending = false;
        if (queued) { queued = false; void syncSnapshot(); }
      });
      if (!active || !snapshot) return;
      setStudyCloudReady(true);
      markCloudSync();
      const newOnes = snapshot.announcements.filter((a) => !knownAnnouncementIdsRef.current.has(a.id) && isAnnouncementActive(a));
      newOnes.forEach((a) => knownAnnouncementIdsRef.current.add(a.id));
      setState((prev) => ({
        ...prev,
        settings: snapshot.settings ?? prev.settings,
        inviteCodes: snapshot.inviteCodes,
        subjects: revision === subjectRevision.current ? snapshot.subjects : prev.subjects,
        materials: snapshot.materials,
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
    window.addEventListener('online', syncSnapshot);
    window.addEventListener('focus', syncSnapshot);

    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(pollInterval);
      window.removeEventListener('online', syncSnapshot);
      window.removeEventListener('focus', syncSnapshot);
    };
  }, [notifyUserOfAnnouncement, trackOperation, markCloudSync]);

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
      sessionStorage.setItem(periodKey('enghub_active_tab'), activeTab);
    } catch {
      // Ignore storage errors
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      if (openMaterialId) sessionStorage.setItem(periodKey('enghub_open_material_id'), openMaterialId);
      else sessionStorage.removeItem(periodKey('enghub_open_material_id'));
    } catch {
      // Ignore storage errors
    }
  }, [openMaterialId]);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!state.currentUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return;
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

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onNotification = (event: MessageEvent) => {
      if (event.data === 'open-announcements') setActiveTab('announcements')
    }
    navigator.serviceWorker.addEventListener('message',onNotification)
    return () => navigator.serviceWorker.removeEventListener('message',onNotification)
  }, [])

  const requestNotifPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try { setNotifPermission(await Notification.requestPermission()) }
    catch { setNotifPermission('unsupported') }
  };

  const activeAnnouncements = useMemo(
    () => state.announcements.filter((ann) => isAnnouncementActive(ann, Math.max(Date.now(), announcementClock))),
    [state.announcements, announcementClock]
  );

  useEffect(() => {
    const now = Date.now();
    const nextExpiry = activeAnnouncements.reduce((earliest, ann) => (
      ann.expiresAt ? Math.min(earliest, Date.parse(ann.expiresAt)) : earliest
    ), Infinity);
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(
      () => setAnnouncementClock(Date.now()),
      Math.min(2147483647, Math.max(1, nextExpiry - now))
    );
    return () => window.clearTimeout(timer);
  }, [activeAnnouncements]);

  const unreadAnnouncementsCount = useMemo(() => {
    const userStage = state.currentUser?.stage;
    return activeAnnouncements.filter((a) => {
      const relevant = a.stage === null || !userStage || a.stage === userStage;
      return relevant && !state.readAnnouncementIds.includes(a.id);
    }).length;
  }, [activeAnnouncements, state.readAnnouncementIds, state.currentUser?.stage]);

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
      readAnnouncementIds: Array.from(new Set([...prev.readAnnouncementIds, ...prev.announcements.filter((ann) => isAnnouncementActive(ann)).map((a) => a.id)])),
    }));
  };

  const storageStats = useMemo(() => {
    const totalMb = isR2Configured ? 11264 : 1024;
    const unique=new Map<string,number>();
    for(const m of state.materials) if(m.fileUrl && m.fileSizeKb>0) unique.set(m.fileUrl,Math.max(unique.get(m.fileUrl)||0,m.fileSizeKb));
    const totalKb = adminIndex?.kb ?? Array.from(unique.values()).reduce((sum,kb)=>sum+kb,0);
    const usedMb = totalKb / 1024;
    const remainingMb = Math.max(0, totalMb - usedMb);
    return {
      totalMb,
      usedMb: usedMb.toFixed(2),
      remainingMb: remainingMb.toFixed(1),
      filesCount: adminIndex?.files ?? unique.size,
      combined: !!adminIndex,
    };
  }, [state.materials,adminIndex]);

  const formatDuration = (ms: number | null) => {
    if (ms === null) return '...';
    return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
  };

  const moveMaterial = async (id:string,trash:boolean):Promise<MaterialDeletionResult>=>{
    const target=state.materials.find(m=>m.id===id);
    if(!target||state.currentUser?.role!=='admin'||pendingMaterialDeletes.current.size||Boolean(trashedAt(target))===trash)return {deleted:false};
    pendingMaterialDeletes.current.add(id);
    try{
      const tags=await trackOperation(trash?'نقل للسلة':'استرجاع',trash?'Move to trash':'Restore',setTrashed(target,trash));
      setState(p=>({...p,materials:p.materials.map(m=>m.id===id?{...m,tags}:m)}));
      recordChange(state.currentUser.id,target,trash?'trash':'restore');
      if(trash&&openMaterialId===id){setOpenMaterialId(null);setOpenInEditMode(false);setOpenPdfPage(undefined)}
      return {deleted:true};
    }catch{return {deleted:false,error:lang==='ar'?'تعذّر تحديث السلة. حدّث الصفحة وتحقق من الصلاحيات.':'Trash update failed. Refresh and check permissions.'}}
    finally{pendingMaterialDeletes.current.delete(id)}
  };
  const deleteMaterial=(id:string)=>moveMaterial(id,true);
  const purgeMaterial = async (id: string): Promise<MaterialDeletionResult> => {
    const target = state.materials.find(material => material.id === id);
    if (!target || !trashedAt(target) || state.currentUser?.role !== 'admin' || pendingMaterialDeletes.current.has(id)) return { deleted: false };
    if(Date.now()-trashedAt(target)<30*86400000)return {deleted:false,error:lang==='ar'?'تُحمى المحاضرة في السلة لمدة ٣٠ يوماً.':'Lectures are protected for 30 days.'};
    if(pendingMaterialDeletes.current.size)return {deleted:false};
    if(target.fileUrl && state.materials.some(other=>other.id!==id&&other.fileUrl===target.fileUrl))
      return {deleted:false,error:lang==='ar'?'الرابط مستخدم بمحاضرة ثانية. غيّر الرابط المكرر قبل الحذف حتى ما ينحذف الملف المشترك.':'Another lecture shares this URL. Change the duplicate link before deleting to protect the shared file.'};
    pendingMaterialDeletes.current.add(id);
    try {
      const user=state.currentUser.id;
      const proceed=await new Promise<boolean>(resolve=>setDeletion({user,title:target.title,finish:ok=>{setDeletion(undefined);resolve(ok)}}));
      if(!proceed)return {deleted:false};
      if(!await stillInTrash(target))return {deleted:false,error:lang==='ar'?'تغيّر الملف أو الرابط مشترك أو تعذّر التحقق. حدّث الصفحة.':'File changed, shared URL or verification failed. Refresh.'};
      const deleted = await trackOperation('حذف ملف', 'Delete Material', cloudDeleteMaterial(id, target.fileUrl, lang));
      if (!deleted) return { deleted: false };
      recordChange(user,target,'purge');
      await removeMaterialFromOfflineCache(target.fileUrl);
      setState(previous => ({
        ...previous,
        materials: previous.materials.filter(material => material.id !== id),
        offlineMaterialIds: previous.offlineMaterialIds.filter(materialId => materialId !== id),
      }));
      if (openMaterialId === id) {
        setOpenMaterialId(current => current === id ? null : current);
        setOpenInEditMode(false);
        setOpenPdfPage(undefined);
      }
      return { deleted: true };
    } catch (error) {
      const message = error instanceof LargeFilePassphraseError
        ? (lang === 'ar' ? 'رمز رفع الملفات الكبيرة غير صحيح.' : 'The large-file upload passphrase is incorrect.')
        : (lang === 'ar' ? 'تعذّر حذف الملف. جرّب مرة ثانية.' : 'Could not delete the file. Try again.');
      return { deleted: false, error: message };
    } finally {
      pendingMaterialDeletes.current.delete(id);
    }
  };

  const logout = async () => {
    if(sessionPreview&&ordinaryUser&&supabase)try{await supabase.rpc('enghub_end_student').abortSignal(AbortSignal.timeout(5000))}catch{/* still clear locally */}
    if ((mfa.pending || state.currentUser?.cloudAccount) && supabase) {
      try {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) throw error;
      } catch {
        window.alert(dict.logoutFailed);
        return;
      }
    }
    setSidebarOpen(false);
    setActiveTab('courses');
    setOpenMaterialId(null);
    setOpenPdfPage(undefined);
    setStudyTarget(null);
    void clearLecture();
    if(currentUser?.role==='admin') await disableSecurity().catch(()=>{})
    await leavePush();
    rememberLogin(null);
    clearPeriod();
    setState((prev) => ({ ...prev, currentUser: null }));
    location.reload();
  };

  if (mfa.pending) return <AdminMfa lang={lang} factors={mfa.factors} logout={logout}/>;
  if (!state.currentUser) {
    return (
      <AuthGate
        lang={lang}
        onToggleLang={toggleLang}
        settings={state.settings}
        onLogin={(user) => {rememberLogin(user);setState((prev) => ({ ...prev, currentUser: user }))}}
      />
    );
  }

  if (state.currentUser.temporaryPassword) {
    return (
      <main className="card" style={{ maxWidth: 460, margin: '8vh auto', padding: 20 }}>
        <div className="app-page-guide"><PageGuide lang={lang} page="password" /></div>
        <ChangePassword lang={lang} username={state.currentUser.username} temporary />
        <button className="btn" onClick={logout}>{dict.logout}</button>
      </main>
    );
  }

  const currentUser = state.currentUser;
  const openMaterial: Material | undefined = library.find((m) => m.id === openMaterialId);
  const readingMaterial = reading && library.find(material => material.id === reading.materialId && material.fileUrl === reading.url);
  const roleLabels = {
    admin: dict.roleAdmin,
    chapter_representative: dict.roleChapterRepresentative,
    teacher: lang === 'ar' ? 'الأساتذة' : 'Teacher',
    contributor: dict.roleStudent,
    student: lang === 'ar' ? 'مستخدم عادي' : 'Ordinary user',
  };
  const presenceLabel = (
    <span className="presence-count" title={lang === 'ar' ? 'المتصلون خلال ٩٠ ثانية من مجموع متصفحات الطلبة وحسابات الكادر النشطة خلال أسبوع' : 'Online in the last 90 seconds out of student browsers and staff accounts active this week'}>
      {lang === 'ar' ? 'متصل' : 'Online'} {presence?.online ?? '—'}{lang === 'ar' ? ' من ' : ' of '}{presence?.total ?? '—'}
    </span>
  );

  const navItems: { id: Tab; label: string; icon: React.ReactNode; badge?: number; adminOnly?: boolean }[] = [
    { id: 'courses', label: dict.courses, icon: <BookOpen size={18} /> },
    {
      id: 'announcements',
      label: dict.announcements,
      icon: <Megaphone size={18} />,
      badge: unreadAnnouncementsCount > 0 ? unreadAnnouncementsCount : undefined,
    },
    { id: 'planning', label: lang === 'ar' ? 'الجدول والقاعات' : 'Timetable and rooms', icon: <CalendarClock size={18} /> },
    { id: 'study', label: lang === 'ar' ? 'مسار الدراسة' : 'Study plan', icon: <GraduationCap size={18} /> },
    ...(chat ? [{ id: 'chat' as const, label: lang === 'ar' ? 'الدردشة العامة' : 'Program chat', icon: <MessageCircle size={18} />, badge: unreadChatCount || undefined }] : []),
    { id: 'offline', label: dict.offlineSaved, icon: <BookmarkCheck size={18} /> },
    { id: 'admin', label: dict.adminPanel, icon: <Settings size={18} />, adminOnly: true },
  ];

  const adminTools = <>
    {activeTab==='admin'&&currentUser.role==='admin'&&<SanadLab lang={lang}/>}
            {activeTab==='admin'&&currentUser.role==='admin'&&<ToolOptions lang={lang} options={options}/>}
            {activeTab==='admin'&&currentUser.role==='admin'&&currentUser.cloudAccount&&<AdminMfa key={'mfa-'+currentUser.id} lang={lang} factors={mfa.factors}/>}
            {activeTab==='admin'&&currentUser.role==='admin'&&<AdminActivity lang={lang} storage={storageStats}/>}
            {activeTab==='admin'&&currentUser.role==='admin'&&<RecoveryCenter lang={lang} state={state} user={currentUser.id}
              restore={id=>moveMaterial(id,false)} purge={purgeMaterial}/>}
  </>;
  const visibleNav = navItems.filter(n => (advanced||n.id!=='study')&&(!n.adminOnly||currentUser.role==='admin'));
  const modeButton=<ModeButton advanced={advanced} lang={lang} onClick={()=>{
    if(advanced&&activeTab==='study')setActiveTab('courses');
    toggle();
  }}/>;

  return (
    <AdvancedMode.Provider value={advanced}><ToggleContext.Provider value={flags}><div className={`app-shell${sidebarOpen ? ' sidebar-is-open' : ''}`}
      style={{
        fontFamily: interfaceFonts[appearance.font],
        '--interface-zoom': appearance.zoom / 100,
      } as React.CSSProperties}>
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
            <BrandMark/>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: '1.1rem', letterSpacing: '-0.02em' }}><PlatformName lang={lang} name={dict.appName}/></div>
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
            key={item.id} data-sanad={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => {
              navigate(item.id);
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

        {ordinaryUser && <div ref={setPrivacySlot} />}
        <InstallApp lang={lang}/>
        <SwitchPeriod lang={lang}/>
        <ContactLink lang={lang} sidebar />
        <div className="sidebar-account">
          {state.currentUser.cloudAccount && !ordinaryUser && <ChangePassword lang={lang} username={currentUser.username} />}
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
              {state.currentUser.fullName || roleLabels[state.currentUser.role]}
            </strong>
            <span>
              {roleLabels[state.currentUser.role]}{currentUser.representativePeriod&&(' · '+(currentUser.representativePeriod==='evening'?(lang==='ar'?'مسائي':'Evening'):(lang==='ar'?'صباحي':'Morning')))} •{' '}
              {dict.stageNames[state.currentUser.stage - 1]}
            </span>
          </div>
          <button
            type="button"
            className="nav-item"
            style={{ color: 'var(--danger)' }}
            onClick={logout}
          >
            <span className="nav-item-main">
              <LogOut size={18} />
              <span>{dict.logout}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      {exitHint&&<div role="status" className="mobile-exit-hint">{lang==='ar'?'اضغط رجوع مرّة ثانية للخروج':'Press Back again to leave'}</div>}
      <div className="main-area" inert={sidebarOpen}>
        <StudentTransition ar={lang==='ar'} student={ordinaryUser?viewerId:undefined}/>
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
            {presenceLabel}
            {modeButton}
            <SoundButton lang={lang}/><CompanionSwitch lang={lang} {...companion} ask={()=>asking(true)}/>
            <ReleaseNotes viewer={currentUser} lang={lang} mobile />
            <PageGuide lang={lang} page="program" iconOnly />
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
                  {period==='evening'?(lang==='ar'?'مسائي':'Evening'):(lang==='ar'?'صباحي':'Morning')} · {lang === 'ar' ? state.settings.departmentNameAr : state.settings.departmentNameEn}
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
              <div className="app-desktop-guide">{modeButton}</div>
              <div className="app-desktop-guide"><SoundButton lang={lang}/></div><div className="app-desktop-guide"><CompanionSwitch lang={lang} {...companion} ask={()=>asking(true)}/></div>
              <div className="app-desktop-guide"><PageGuide lang={lang} page="program" /></div>
              <ReleaseNotes viewer={currentUser} lang={lang} />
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
              <details className="appearance-settings">
                <summary className="btn">{lang === 'ar' ? 'المظهر' : 'Appearance'}</summary>
                <div className="appearance-settings-controls">
                  <label>{lang === 'ar' ? 'خط البرنامج' : 'Interface font'}
                    <select className="select" value={appearance.font} onChange={event => {
                      const font = event.target.value as InterfaceFont;
                      setAppearance(current => ({ ...current, font }));
                    }}>
                      <option value="cairo">{lang === 'ar' ? 'القاهرة (Cairo)' : 'Cairo'}</option>
                      <option value="tajawal">{lang === 'ar' ? 'تجول (Tajawal)' : 'Tajawal'}</option>
                      <option value="almarai">{lang === 'ar' ? 'المراعي (Almarai)' : 'Almarai'}</option>
                      <option value="ibm">{lang === 'ar' ? 'آي بي إم (IBM Plex)' : 'IBM Plex Sans Arabic'}</option>
                      <option value="kufi">{lang === 'ar' ? 'كوفي (Noto Kufi)' : 'Noto Kufi Arabic'}</option>
                      <option value="readex">{lang === 'ar' ? 'ريدكس (Readex Pro)' : 'Readex Pro'}</option>
                      <option value="amiri">{lang === 'ar' ? 'أميري (Amiri)' : 'Amiri'}</option>
                      <option value="system">{lang === 'ar' ? 'خط النظام' : 'System font'}</option>
                    </select>
                  </label>
                  <div className="appearance-zoom" role="group" aria-label={lang === 'ar' ? 'حجم واجهة البرنامج' : 'Interface zoom'}>
                    <button className="btn" type="button" disabled={appearance.zoom <= 50} aria-label={lang === 'ar' ? 'تصغير' : 'Zoom out'}
                      onClick={() => setAppearance(current => ({ ...current, zoom: current.zoom - 10 }))}>−</button>
                    <button className="btn" type="button" title={lang === 'ar' ? 'استعادة الحجم الافتراضي' : 'Reset zoom'}
                      onClick={() => setAppearance(current => ({ ...current, zoom: 100 }))}>{appearance.zoom}%</button>
                    <button className="btn" type="button" disabled={appearance.zoom >= 130} aria-label={lang === 'ar' ? 'تكبير' : 'Zoom in'}
                      onClick={() => setAppearance(current => ({ ...current, zoom: current.zoom + 10 }))}>+</button>
                  </div>
                </div>
              </details>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => window.location.reload()}
                aria-label={lang === 'ar' ? 'تحديث الصفحة' : 'Refresh page'}
                title={lang === 'ar' ? 'تحديث' : 'Refresh'}
              >
                <RefreshCw size={17} />
              </button>
              {presenceLabel}
              <button
                type="button"
                className="btn btn-icon"
                style={{ color: 'var(--danger)' }}
                onClick={logout}
                aria-label={dict.logout}
                title={dict.logout}
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </header>

        {/* Live Announcement Toast */}
        {toastAnnouncement && activeAnnouncements.some((ann) => ann.id === toastAnnouncement.id) && (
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
          {deletion && <dialog ref={element=>{if(element&&!element.open)element.showModal()}} className="desk" style={{maxWidth:410,padding:20}}
            onCancel={event=>{event.preventDefault();deletion.finish(false)}}>
            <strong>{lang==='ar'?'حذف نهائي بعد 10 ثوانٍ':'Permanent deletion in 10 seconds'}</strong>
            <p dir="auto">{deletion.title}</p>
            <button type="button" className="btn btn-primary" autoFocus onClick={()=>deletion.finish(false)}>{lang==='ar'?'تراجع عن الحذف':'Undo deletion'}</button>
          </dialog>}
          <div className={`content-wrap${activeTab === 'planning' ? ' content-wrap-wide' : ''}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            {currentUser.role==='admin' && currentUser.cloudAccount && !currentUser.temporaryPassword ?
              <SecurityCenter key={'SecurityCenter:'+currentUser.id} user={currentUser.id} lang={lang} admin={activeTab==='admin'} courses={activeTab==='courses'} openAdmin={()=>navigate('admin')}>
                {adminTools}
              </SecurityCenter> : <>
                {currentUser.cloudAccount&&!currentUser.temporaryPassword&&<div hidden={activeTab!=='courses'&&activeTab!=='admin'}><MySessions key={currentUser.id} user={currentUser.id} lang={lang}/></div>}
                {adminTools}
              </>}
            {activeTab==='admin'&&currentUser.role==='admin'&&currentUser.cloudAccount&&<Pulse key={'Pulse:'+currentUser.id} user={currentUser.id} lang={lang} storage={storageStats}/>}
            {ordinaryUser&&<StudentPulse slot={privacySlot} dismiss={() => { if (sidebarOpen) closeSidebar() }} key={'StudentPulse:'+currentUser.id} user={currentUser.id} stage={currentUser.stage} tab={activeTab} material={openMaterial?.id} asking={askSanad} section={planningSection} lang={lang}
              files={library} subjects={state.subjects} sanad={companion.enabled}
              actions={[...visibleNav.filter(n=>n.id!=='courses'&&n.id!=='admin').map(n=>n.id),...(flags.desk||(!advanced&&options.config?.flags.desk!==false)?['day','library','review','tools']:[])]}
              go={(k,id,page)=>{
                if(k==='lecture'&&id){setOpenInEditMode(false);setOpenPdfPage(page);setOpenMaterialId(id);return}
                const item=visibleNav.find(n=>n.id===k)
                if(item){navigate(item.id);return}
                const subject=state.subjects.find(s=>s.id===library.find(m=>m.id===id)?.subjectId)
                window.dispatchEvent(new CustomEvent('sanad-desk',{detail:{target:k,subject}}))
              }}/>}
            {currentUser.role==='student'&&<div hidden={activeTab!=='courses'}><WelcomeTour key={currentUser.id} lang={lang} user={currentUser.id}/></div>}
            {flags.downloads&&<StudentPreferences key={'prefs'+currentUser.id} lang={lang} user={currentUser.id} tab={activeTab} go={setActiveTab} files={library}
              saved={state.offlineMaterialIds} onSave={id=>setState(p=>p.offlineMaterialIds.includes(id)?p:{...p,offlineMaterialIds:[...p.offlineMaterialIds,id]})}/>}
            {(flags.desk||(!advanced&&currentUser.role==="student"&&options.config?.flags.desk!==false))&&<StudentDesk barRef={setShortcutBar} simple={!advanced} go={tab=>{navigate(tab);if(tab==="courses")document.querySelector(".study-shortcuts")?.nextElementSibling?.scrollIntoView()}} key={'StudentDesk:'+currentUser.id} visible={activeTab === 'courses'} lang={lang} user={currentUser}
              subjects={state.subjects} materials={library} notices={activeAnnouncements} settings={state.settings}
              onOpen={(id,page)=>{setOpenInEditMode(false);setOpenPdfPage(page);setOpenMaterialId(id)}}
              onStudy={(stage,id)=>{if(!advanced)toggle();setStudyTarget({id,stage});setActiveTab('study')}}
              onSaved={id=>setState(p=>p.offlineMaterialIds.includes(id)?p:{...p,offlineMaterialIds:[...p.offlineMaterialIds,id]})}/>}
            {activeTab==='courses'&&shortcutBar&&<div ref={setCopyPanel} className="copyPanelSlot"/>}
            {activeTab === 'courses' && readingMaterial && <div className="reading-resume card">
              <BookOpen size={18} aria-hidden="true" />
              <span><strong dir="auto">{readingMaterial.title}</strong>
                {reading?.page && <small>{lang === 'ar' ? 'صفحة' : 'Page'} {new Intl.NumberFormat(lang).format(reading.page)}
                  {reading.pages && reading.page<=reading.pages && <bdi> / {reading.pages} · {Math.round(100*reading.page/reading.pages)}%</bdi>}
                </small>}
              </span>
              <button type="button" className="btn btn-primary" onClick={() => {
                setOpenInEditMode(false);
                setOpenPdfPage(undefined);
                setOpenMaterialId(readingMaterial.id);
              }}>{lang === 'ar' ? 'كمّل من وين وقفت' : 'Continue reading'}</button>
            </div>}
            {activeTab === 'courses' && (
              <CoursesView requested={requestedSubject} handled={()=>requestSubject(null)} copyPanel={copyPanel} shortcutBar={shortcutBar}
                lang={lang}
                settings={state.settings}
                subjects={state.subjects}
                materials={library}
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
                onEditSubject={async (id, details) => {
                  if (state.currentUser?.role !== 'admin') return;
                  await cloudEditSubject(id, details);
                  subjectRevision.current++;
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
                    throw new SubjectWriteError(409);
                  }
                  await cloudWriteSubject('delete', id, passphrase);
                  subjectRevision.current++;
                  setState((previous) => ({
                    ...previous,
                    subjects: previous.subjects.filter((subject) => subject.id !== id),
                  }));
                }}
                onAddSubject={async (sub, passphrase) => {
                  if (state.currentUser?.role !== 'admin') return;
                  const nextSub = { ...sub, id: crypto.randomUUID() };
                  await cloudWriteSubject('add', nextSub.id, passphrase, sub);
                  subjectRevision.current++;
                  setState((previous) => ({
                    ...previous,
                    subjects: previous.subjects.some(subject => subject.id === nextSub.id) ? previous.subjects : [...previous.subjects, nextSub],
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
                onDeleteMaterial={deleteMaterial}
              />
            )}

            {activeTab === 'offline' && (
              <CoursesView
                lang={lang}
                settings={state.settings}
                subjects={state.subjects}
                materials={library}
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
                onDeleteMaterial={deleteMaterial}
              />
            )}

            {activeTab === 'planning' && (
                <AcademicPlanning
                  key={planningSection}
                  section={planningSection}
                  onSectionChange={setPlanningSection}
                  lang={lang}
                  settings={state.settings}
                  user={currentUser}
                  courseSubjects={state.subjects}
                  onPrepareLesson={!advanced?undefined:(lesson) => {
                    setStudyTarget({ id: lesson.id, stage: lesson.stage });
                    setActiveTab('study');
                  }}
                  onSaveSettings={(next) => {
                    setState((p) => ({ ...p, settings: next }));
                    void trackOperation('حفظ الإعدادات', 'Save Settings', cloudSaveSettings(next));
                  }}
                />
            )}

            {advanced && activeTab === 'study' && <StudyView key={'StudyView:'+currentUser.id}
              lang={lang}
              user={currentUser}
              settings={state.settings}
              announcements={state.announcements}
              materials={library}
              subjects={state.subjects}
              cloudReady={studyCloudReady}
              target={studyTarget}
              onOpen={(material, page) => {
                setOpenInEditMode(false);
                setOpenPdfPage(page);
                setOpenMaterialId(material.id);
              }}
              onOpenAnnouncements={() => setActiveTab('announcements')}
              onSaveOffline={(id) => setState(previous => previous.offlineMaterialIds.includes(id) ? previous : {
                ...previous, offlineMaterialIds: [...previous.offlineMaterialIds, id],
              })}
            />}

            {activeTab === 'chat' && (chat ? <ProgramChat requested={requestedTopics} handled={()=>requestTopics(false)} viewer={currentUser} channels={chat} materials={library}
              subjects={state.subjects} lang={lang} onOpenReference={id => {
                setOpenInEditMode(false);
                setOpenPdfPage(undefined);
                setOpenMaterialId(id);
              }} /> : <div className="card discussion-notice">
              <PageGuide lang={lang} page="chat" />
              <p>{lang === 'ar' ? 'الدردشة العامة غير متاحة حاليًا.' : 'Program chat is currently unavailable.'}</p>
              <button className="btn" type="button" onClick={() => navigate('courses')}>{dict.courses}</button>
            </div>)}
            {activeTab === 'announcements' && (
              <AnnouncementsView
                onOpenPlanning={openPlanning}
                lang={lang}
                announcements={canManageAnnouncements(currentUser) ? state.announcements : activeAnnouncements}
                activeAnnouncements={activeAnnouncements}
                settings={state.settings}
                currentUser={state.currentUser}
                readIds={state.readAnnouncementIds}
                notifPermission={notifPermission}
                onRequestNotifPermission={requestNotifPermission}
                onMarkRead={markAnnouncementRead}
                onMarkAllRead={markAllAnnouncementsRead}
                onAddAnnouncement={async (ann) => {
                  if (!canPublishAnnouncements(currentUser)) return false;
                  const nextAnn = { ...ann, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
                  try {
                    knownAnnouncementIdsRef.current.add(nextAnn.id);
                    await trackOperation('نشر إعلان', 'Post Notice', cloudAddAnnouncement(nextAnn));
                    setState((p) => ({
                      ...p,
                      announcements: [nextAnn, ...p.announcements.filter((item) => item.id !== nextAnn.id)],
                      readAnnouncementIds: [...p.readAnnouncementIds, nextAnn.id],
                    }));
                    return true;
                  } catch {
                    knownAnnouncementIdsRef.current.delete(nextAnn.id);
                    window.alert(lang === 'ar' ? 'تعذّر نشر الإعلان.' : 'Could not publish notice.');
                    return false;
                  }
                }}
                onUpdateAnnouncement={async (annId, patch) => {
                  if (!canEditAnnouncements(currentUser)) return;
                  try {
                    await trackOperation('تعديل إعلان', 'Update Notice', cloudUpdateAnnouncement(annId, patch));
                    setState((p) => ({
                      ...p,
                      announcements: p.announcements.map((a) => (a.id === annId ? { ...a, ...patch } : a)),
                    }));
                  } catch {
                    window.alert(lang === 'ar' ? 'تعذّر تعديل الإعلان.' : 'Could not update notice.');
                  }
                }}
                onDeleteAnnouncement={async (annId) => {
                  if (!canDeleteAnnouncements(currentUser)) return;
                  try {
                    await trackOperation('حذف إعلان', 'Delete Notice', cloudDeleteAnnouncement(annId));
                    setState((p) => ({
                      ...p,
                      announcements: p.announcements.filter((a) => a.id !== annId),
                      readAnnouncementIds: p.readAnnouncementIds.filter((id) => id !== annId),
                    }));
                  } catch {
                    window.alert(lang === 'ar' ? 'تعذّر حذف الإعلان.' : 'Could not delete notice.');
                  }
                }}
                onResendAnnouncement={async (ann) => {
                  if (!canEditAnnouncements(currentUser) || !canPublishAnnouncements(currentUser) || !isAnnouncementActive(ann)) return false;
                  const freshAnn = { ...ann, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
                  try {
                    knownAnnouncementIdsRef.current.add(freshAnn.id);
                    await trackOperation('إعادة إرسال إعلان', 'Resend Notice', cloudResendAnnouncement(ann.id, freshAnn.id, freshAnn.createdAt));
                    setState((p) => ({
                      ...p,
                      announcements: [freshAnn, ...p.announcements.filter((a) => a.id !== ann.id && a.id !== freshAnn.id)],
                      readAnnouncementIds: [...p.readAnnouncementIds.filter((id) => id !== ann.id), freshAnn.id],
                    }));
                    return true;
                  } catch {
                    knownAnnouncementIdsRef.current.delete(freshAnn.id);
                    window.alert(lang === 'ar' ? 'تعذّرت إعادة إرسال الإعلان.' : 'Could not resend notice.');
                    return false;
                  }
                }}
              />
            )}

            {activeTab === 'admin' && state.currentUser.role === 'admin' && (
              <AdminPanel
                canManageAccounts={Boolean(state.currentUser.cloudAccount)}
                lang={lang}
                settings={state.settings}
                inviteCodes={state.inviteCodes}
                materials={library}
                subjects={state.subjects}
                onCreateInvite={async (label) => {
                  const invite = {
                    id: crypto.randomUUID(), label,
                    maxUses: 200, usesCount: 0, isActive: true, createdAt: new Date().toISOString(),
                  };
                  try {
                    await cloudCreateInvite(invite);
                    setState((previous) => ({ ...previous, inviteCodes: [invite, ...previous.inviteCodes] }));
                  } catch {
                    window.alert(lang === 'ar' ? 'تعذّر إنشاء رمز الدعوة.' : 'Could not create the invite code.');
                  }
                }}
                onToggleInvite={async (id) => {
                  const invite = state.inviteCodes.find((item) => item.id === id);
                  if (!invite) return;
                  try {
                    await cloudUpdateInvite(id, { isActive: !invite.isActive });
                    setState((previous) => ({
                      ...previous,
                      inviteCodes: previous.inviteCodes.map((item) => item.id === id ? { ...item, isActive: !invite.isActive } : item),
                    }));
                  } catch {
                    window.alert(lang === 'ar' ? 'تعذّر تعديل رمز الدعوة.' : 'Could not update the invite code.');
                  }
                }}
                onSaveSettings={(next) => {
                  setState((p) => ({ ...p, settings: next }));
                  void trackOperation('حفظ الإعدادات', 'Save Settings', cloudSaveSettings(next));
                }}
              />
            )}
          </div>
        </main>
        {askSanad&&companion.enabled&&!temporaryPassword&&<SanadChat access={{chat:!!chat,filters:!!flags.topics,topics:!!chat?.stages.length,advanced,admin:currentUser.role==='admin',desk:!!(flags.desk||(!advanced&&currentUser.role==='student'&&options.config?.flags.desk!==false))}} key={'sanad-chat:'+currentUser.id} saved={state.offlineMaterialIds} user={currentUser.id} lang={lang} subjects={state.subjects.filter(s=>state.settings.activeStages.includes(s.stage))} items={library} stage={currentUser.stage}
        close={()=>asking(false)} disable={()=>{asking(false);companion.toggle()}}
        course={s=>{requestSubject({id:s.id});navigate('courses')}}
        lecture={(m,page)=>{setOpenInEditMode(false);setOpenPdfPage(page);setOpenMaterialId(m.id)}}
        go={(target,n)=>{
        if(target==='resume'){
          if(!readingMaterial)return false
          setOpenInEditMode(false);setOpenPdfPage(reading?.page||undefined);setOpenMaterialId(readingMaterial.id);return true
        }
        if(isChatFilter(target)){
          if(!chat||!flags.topics)return false
          requestTopics(target);navigate('chat');return true
        }
        if(target==='topics'){
          if(!chat?.stages.length)return false
          requestTopics(true);navigate('chat');return true
        }
        if(target==='cards'||target==='mistakes'||target==='catchup'||target==='tools'||target==='day'||target==='library'||target==='review'){
          if(!(flags.desk||(!advanced&&currentUser.role==='student'&&options.config?.flags.desk!==false)))return false
          requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent('sanad-desk',{detail:{target:target==='catchup'?'day':target==='cards'||target==='mistakes'?'review':target,n,section:target}})));return true
        }
        if(!visibleNav.some(x=>x.id===target))return false
        if(target==='courses')requestSubject({id:''})
        navigate(target);return true
        }}/>}
        {companion.enabled&&!temporaryPassword&&(askSanad||activeTab!=="admin")&&<Companion user={currentUser.id} writingOnly={!!openMaterialId&&!askSanad} words={writingWords} ask={()=>asking(true)} key={'sanad-buddy:'+currentUser.id} lang={lang} tab={activeTab}/>}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav inert={sidebarOpen} className="mobile-nav">
        {visibleNav.map((item) => (
          <button
            key={item.id} data-sanad={item.id}
            type="button"
            className={activeTab === item.id ? 'active' : ''}
            onClick={() => navigate(item.id)}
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
          key={JSON.stringify([currentUser.id, openMaterial.id, openMaterial.fileUrl])}
          lang={lang}
          material={openMaterial}
          subjects={state.subjects}
          isOfflineSaved={state.offlineMaterialIds.includes(openMaterial.id)}
          currentUser={state.currentUser}
          activeCategories={state.settings.activeCategories}
          initialEditMode={openInEditMode}
          initialPage={openPdfPage}
          onClose={() => {
            setOpenMaterialId(null);
            setOpenInEditMode(false);
            setOpenPdfPage(undefined);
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
              if(cached)try{
                const key=periodKey('enghub-study-pack:')+currentUser.id;
                localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)||'{}'),[id]:target.fileUrl}));
              }catch{/* saving still works when storage is full */}
              hit(cached?'saved':'saveFail');if (!cached) return false;
            }
            setState((p) => ({
              ...p,
              offlineMaterialIds: p.offlineMaterialIds.includes(id)
                ? p.offlineMaterialIds
                : [...p.offlineMaterialIds, id],
            }));
            return true;
          }}
          onSaveAiSummary={(materialId, summary, persist = true) => {
            setState((p) => ({
              ...p,
              materials: p.materials.map((m) => (m.id === materialId ? { ...m, aiSummary: summary } : m)),
            }));
            if (persist) void cloudUpdateMaterialAiSummary(materialId, summary);
          }}
          onDeleteAiSummary={async (materialId) => {
            if (state.currentUser?.role !== 'admin') throw new Error('Access denied');
            await cloudDeleteMaterialAiSummary(materialId);
            setState((previous) => ({
              ...previous,
              materials: previous.materials.map((material) =>
                material.id === materialId ? { ...material, aiSummary: undefined } : material
              ),
            }));
          }}
          onUpdateMaterial={async (materialId, patch, detach) => {
            await trackOperation('تعديل ملف', 'Update Material', cloudUpdateMaterial(openMaterial, patch, detach));
            setState((p) => ({
              ...p,
              materials: p.materials.map((m) => (m.id === materialId ? { ...m, ...patch } : m)),
            }));
            setOpenInEditMode(false);
          }}
          onDeleteMaterial={deleteMaterial}
        />
      )}
    </div></ToggleContext.Provider></AdvancedMode.Provider>
  );
}

export default App;
