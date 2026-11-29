import React, { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  BookOpen,
  Cloud,
  GraduationCap,
  Languages,
  LogOut,
  Megaphone,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { Lang, Material } from './types';
import { t } from './i18n';
import { isCloudConfigured } from './lib/supabase';
import {
  cloudAddAnnouncement,
  cloudAddComment,
  cloudAddMaterial,
  cloudAddSubject,
  cloudCreateInvite,
  cloudSaveSettings,
  cloudTogglePinComment,
  cloudUpdateInvite,
  cloudUpdateMaterialAiSummary,
  fetchCloudSnapshot,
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
  const [lang, setLang] = useState<Lang>('ar');
  const [dark, setDark] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<Tab>('courses');
  const [openMaterialId, setOpenMaterialId] = useState<string | null>(null);

  const dict = t(lang);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (!isCloudConfigured) return;
    let cancelled = false;
    fetchCloudSnapshot().then((snapshot) => {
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
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const toggleLang = () => setLang((l) => (l === 'ar' ? 'en' : 'ar'));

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

  const navItems: { id: Tab; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { id: 'courses', label: dict.courses, icon: <BookOpen size={18} /> },
    { id: 'announcements', label: dict.announcements, icon: <Megaphone size={18} /> },
    { id: 'offline', label: dict.offlineSaved, icon: <BookmarkCheck size={18} /> },
    { id: 'admin', label: dict.adminPanel, icon: <Settings size={18} />, adminOnly: true },
  ];

  const visibleNav = navItems.filter((n) => !n.adminOnly || state.currentUser?.role === 'admin');

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 8px 16px' }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'var(--primary)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <GraduationCap size={22} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{dict.appName}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {lang === 'ar' ? state.settings.collegeNameAr : state.settings.collegeNameEn}
            </div>
          </div>
        </div>

        {visibleNav.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.82rem', padding: '0 8px 8px', color: 'var(--text-muted)' }}>
            <strong style={{ display: 'block', color: 'var(--text)' }}>{state.currentUser.fullName}</strong>
            <span>
              {state.currentUser.role === 'admin' ? dict.roleAdmin : dict.roleStudent} • {dict.stageNames[state.currentUser.stage - 1]}
            </span>
          </div>
          <button
            type="button"
            className="nav-item"
            style={{ color: 'var(--danger)' }}
            onClick={() => setState((p) => ({ ...p, currentUser: null }))}
          >
            <LogOut size={18} />
            <span>{dict.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div style={{ minWidth: 0 }}>
            <strong style={{ display: 'block', fontSize: '1rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {lang === 'ar' ? state.settings.departmentNameAr : state.settings.departmentNameEn}
            </strong>
            <small style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)', fontSize: '0.75rem' }}>
              <Cloud size={13} color={isCloudConfigured ? 'var(--success)' : 'var(--warning)'} />
              {isCloudConfigured ? dict.cloudConnectedBanner : dict.demoModeBanner}
            </small>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn" onClick={toggleLang}>
              <Languages size={16} />
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>
            <button type="button" className="btn" onClick={() => setDark((d) => !d)} aria-label="Theme">
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <main className="content-wrap">
          {activeTab === 'courses' && (
            <CoursesView
              lang={lang}
              settings={state.settings}
              subjects={state.subjects}
              materials={state.materials}
              offlineIds={state.offlineMaterialIds}
              currentUser={state.currentUser}
              onAddSubject={(sub) => {
                const nextSub = { ...sub, id: crypto.randomUUID() };
                setState((p) => ({
                  ...p,
                  subjects: [...p.subjects, nextSub],
                }));
                void cloudAddSubject(nextSub);
              }}
              onAddMaterial={(mat) => {
                const nextMat = { ...mat, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
                setState((p) => ({
                  ...p,
                  materials: [nextMat, ...p.materials],
                }));
                void cloudAddMaterial(nextMat);
              }}
              onOpenMaterial={(mat) => setOpenMaterialId(mat.id)}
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
              onlyOffline
              onAddSubject={() => {}}
              onAddMaterial={() => {}}
              onOpenMaterial={(mat) => setOpenMaterialId(mat.id)}
            />
          )}

          {activeTab === 'announcements' && (
            <AnnouncementsView
              lang={lang}
              announcements={state.announcements}
              settings={state.settings}
              currentUser={state.currentUser}
              onAddAnnouncement={(ann) => {
                const nextAnn = { ...ann, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
                setState((p) => ({
                  ...p,
                  announcements: [nextAnn, ...p.announcements],
                }));
                void cloudAddAnnouncement(nextAnn);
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
                void cloudSaveSettings(next);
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
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav">
        {visibleNav.map((item) => (
          <button
            key={item.id}
            type="button"
            className={activeTab === item.id ? 'active' : ''}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Material Viewer + Q&A + AI Summary Modal */}
      {openMaterial && (
        <MaterialModal
          lang={lang}
          material={openMaterial}
          comments={state.comments.filter((c) => c.materialId === openMaterial.id)}
          isOfflineSaved={state.offlineMaterialIds.includes(openMaterial.id)}
          currentUser={state.currentUser}
          onClose={() => setOpenMaterialId(null)}
          onToggleOffline={(id) =>
            setState((p) => ({
              ...p,
              offlineMaterialIds: p.offlineMaterialIds.includes(id)
                ? p.offlineMaterialIds.filter((x) => x !== id)
                : [...p.offlineMaterialIds, id],
            }))
          }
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
        />
      )}
    </div>
  );
}

export default App;
