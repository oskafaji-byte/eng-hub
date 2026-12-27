import {InviteReveal} from './InviteReveal'
import { SwitchPeriod } from './PeriodChooser';
import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, KeyRound, MessageCircle, Plus, Settings, Sparkles, Trash2 } from 'lucide-react';
import { ALL_MATERIAL_CATEGORIES, InviteCode, Lang, Material, MaterialCategory, PlatformSettings, Subject } from '../types';
import { t } from '../i18n';
import { AccountManagement } from './AccountManagement';
import { DiscussionAdmin } from './DiscussionAdmin';
import { PageGuide } from './PageGuide';

interface AdminPanelProps {
  lang: Lang;
  canManageAccounts: boolean;
  settings: PlatformSettings;
  inviteCodes: InviteCode[];
  materials: Material[];
  subjects: Subject[];
  onSaveSettings: (next: PlatformSettings) => void;
  onCreateInvite: (label: string) => void;
  onToggleInvite: (id: string) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  lang,
  canManageAccounts,
  settings,
  inviteCodes,
  materials,
  subjects,
  onSaveSettings,
  onCreateInvite,
  onToggleInvite,
}) => {
  const dict = t(lang);
  const [discussionPanel, setDiscussionPanel] = useState<'lectures' | 'channels' | null>(null);
  const [openSettings, setOpenSettings] = useState<'department' | 'stages' | 'categories' | 'accounts' | null>(null);
  const [accountsOpened, setAccountsOpened] = useState(false);
  const settingsSections = [
    { id: 'department', label: lang === 'ar' ? 'الكلية والقسم' : 'College and department' },
    { id: 'stages', label: lang === 'ar' ? 'المراحل' : 'Stages' },
    { id: 'categories', label: lang === 'ar' ? 'تبويبات المواد' : 'Subject categories' },
    ...(canManageAccounts ? [{ id: 'accounts' as const, label: lang === 'ar' ? 'إدارة الحسابات' : 'Manage accounts' }] : []),
  ] as const;
  const [form, setForm] = useState<PlatformSettings>(settings);
  useEffect(() => {
    setForm(settings);
  }, [settings]);
  const [savedToast, setSavedToast] = useState(false);
  const [newCodeLabel, setNewCodeLabel] = useState('');

  const toggleStage = (stageNum: number) => {
    const exists = form.activeStages.includes(stageNum);
    const next = exists
      ? form.activeStages.filter((s) => s !== stageNum)
      : [...form.activeStages, stageNum].sort((a, b) => a - b);
    if (next.length === 0) return;
    setForm({
      ...form,
      activeStages: next,
      defaultStage: next.includes(form.defaultStage) ? form.defaultStage : next[0],
    });
  };

  const activeCategories = form.activeCategories ?? ALL_MATERIAL_CATEGORIES;

  const toggleCategory = (cat: MaterialCategory) => {
    const exists = activeCategories.includes(cat);
    const next = exists
      ? activeCategories.filter((c) => c !== cat)
      : ALL_MATERIAL_CATEGORIES.filter((c) => c === cat || activeCategories.includes(c));
    if (next.length === 0) return;
    setForm({
      ...form,
      activeCategories: next,
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(form);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  const [revealing,reveal]=useState('')
  const hideInvite=React.useCallback(()=>reveal(''),[])
  const handleAddInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCodeLabel.trim()) return;
    onCreateInvite(newCodeLabel.trim());
    setNewCodeLabel('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="app-content-tools admin-content-tools">
        {canManageAccounts && <>
          <button className="btn" type="button" aria-expanded={discussionPanel === 'lectures'} aria-controls="admin-lecture-discussions"
            onClick={() => setDiscussionPanel(current => current === 'lectures' ? null : 'lectures')}>
            <MessageCircle size={16} />{lang === 'ar' ? 'إدارة نقاشات المواد' : 'Manage lecture discussions'}
          </button>
          <button className="btn" type="button" aria-expanded={discussionPanel === 'channels'} aria-controls="admin-program-chat"
            onClick={() => setDiscussionPanel(current => current === 'channels' ? null : 'channels')}>
            <MessageCircle size={16} />{lang === 'ar' ? 'إدارة الدردشة العامة' : 'Manage program chat'}
          </button>
        </>}
        <SwitchPeriod lang={lang} />
        <div className="app-content-guide"><PageGuide lang={lang} page="admin" /></div>
      </div>
      {canManageAccounts && <>
        <div id="admin-lecture-discussions" hidden={discussionPanel !== 'lectures'}>
          <DiscussionAdmin lang={lang} materials={materials} subjects={subjects} invites={inviteCodes} managedOpen={discussionPanel === 'lectures'} />
        </div>
        <div id="admin-program-chat" hidden={discussionPanel !== 'channels'}>
          <DiscussionAdmin lang={lang} scope="channels" managedOpen={discussionPanel === 'channels'} />
        </div>
      </>}
      {/* Department & Stages Settings */}
      <div className="card admin-settings" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Settings size={20} color="var(--primary)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{dict.settingsTitle}</h2>
        </div>

        <div className={`admin-settings-sections${canManageAccounts ? ' admin-settings-sections--with-accounts' : ''}`}>
          {settingsSections.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="admin-settings-section"
              aria-expanded={openSettings === id}
              aria-controls={`admin-settings-${id}`}
              onClick={() => {
                if (id === 'accounts') setAccountsOpened(true);
                setOpenSettings(openSettings === id ? null : id);
              }}
            >
              <span>{label}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          ))}
        </div>

        <div hidden={openSettings === 'accounts'}>
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div id="admin-settings-department" className="admin-settings-details" hidden={openSettings !== 'department'}>
              <div className="admin-settings-fields">
                <div>
                  <label htmlFor="admin-setting-collegeAr">{dict.collegeAr}</label>
                  <input
                    className="input"
                    id="admin-setting-collegeAr"
                    value={form.collegeNameAr}
                    onChange={(e) => setForm({ ...form, collegeNameAr: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="admin-setting-collegeEn">{dict.collegeEn}</label>
                  <input
                    className="input"
                    id="admin-setting-collegeEn"
                    value={form.collegeNameEn}
                    onChange={(e) => setForm({ ...form, collegeNameEn: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="admin-setting-deptAr">{dict.deptAr}</label>
                  <input
                    className="input"
                    id="admin-setting-deptAr"
                    value={form.departmentNameAr}
                    onChange={(e) => setForm({ ...form, departmentNameAr: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="admin-setting-deptEn">{dict.deptEn}</label>
                  <input
                    className="input"
                    id="admin-setting-deptEn"
                    value={form.departmentNameEn}
                    onChange={(e) => setForm({ ...form, departmentNameEn: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div id="admin-settings-stages" className="admin-settings-details" hidden={openSettings !== 'stages'}>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                {dict.activeStagesLabel}
              </label>
              <div className="admin-setting-options">
                {[1, 2, 3, 4, 5, 6].map((s) => {
                  const active = form.activeStages.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={active}
                      className={`stage-pill ${active ? 'active' : ''}`}
                      onClick={() => toggleStage(s)}
                    >
                      {dict.stageNames[s - 1]}
                    </button>
                  );
                })}
              </div>
              <div className="admin-setting-default-stage">
                <label htmlFor="admin-default-stage">{dict.defaultStageLabel}</label>
                <select
                  className="select" id="admin-default-stage"
                  value={form.defaultStage}
                  onChange={(e) => setForm({ ...form, defaultStage: Number(e.target.value) })}
                >
                  {form.activeStages.map((s) => (
                    <option key={s} value={s}>
                      {dict.stageNames[s - 1]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div id="admin-settings-categories" className="admin-settings-details" hidden={openSettings !== 'categories'}>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                {lang === 'ar' ? 'التبويبات المفعلة داخل المواد' : 'Active Category Tabs Inside Subjects'}
              </label>
              <div className="admin-setting-options">
                {ALL_MATERIAL_CATEGORIES.map((cat) => {
                  const active = activeCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      className={`stage-pill ${active ? 'active' : ''}`}
                      onClick={() => toggleCategory(cat)}
                    >
                      {dict.categories[cat]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button type="submit" className="btn btn-primary">
                <Check size={16} />
                {dict.saveSettings}
              </button>
              {savedToast && (
                <span style={{ color: 'var(--success)', fontWeight: 600, fontSize: '0.9rem' }}>{dict.savedSuccess}</span>
              )}
            </div>
          </form>
        </div>
        {canManageAccounts && (
          <div id="admin-settings-accounts" hidden={openSettings !== 'accounts'}>
            {accountsOpened && <AccountManagement lang={lang} />}
          </div>
        )}
      </div>

      {/* Invite Codes Manager */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <KeyRound size={20} color="var(--primary)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{dict.inviteCodesTitle}</h2>
        </div>

        <form onSubmit={handleAddInvite} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 200 }}
            placeholder={dict.codeLabelPlaceholder}
            value={newCodeLabel}
            onChange={(e) => setNewCodeLabel(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            <Plus size={16} />
            {dict.createInvite}
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {inviteCodes.map((inv) => (
            <div
              key={inv.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div>
                {revealing===inv.id?<InviteReveal id={inv.id} ar={lang==='ar'} close={hideInvite}/>:
                  <button type="button" className="btn" onClick={()=>reveal(inv.id)}>{lang==='ar'?'•••• عرض الرمز':'•••• Reveal code'}</button>}
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {inv.label&&<div>{lang==='ar'?'الوصف':'Description'} · <bdi>{inv.label}</bdi></div>}
                  {lang==='ar'?`استُخدم ${inv.usesCount} من ${inv.maxUses} · المتبقي ${Math.max(0,inv.maxUses-inv.usesCount)}`:`Used ${inv.usesCount} of ${inv.maxUses} · Remaining ${Math.max(0,inv.maxUses-inv.usesCount)}`}
                  {!inv.isActive&&(lang==='ar'?' · معطّل':' · Disabled')}
                </div>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => onToggleInvite(inv.id)}
                style={{ color: inv.isActive ? 'var(--danger)' : 'var(--success)' }}
              >
                <Trash2 size={15} />
                {inv.isActive ? (lang === 'ar' ? 'تعطيل' : 'Disable') : (lang === 'ar' ? 'تفعيل' : 'Enable')}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Gemini AI Settings */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={20} color="var(--primary)" />
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
              {lang === 'ar' ? 'الذكاء الاصطناعي (Google Gemini)' : 'AI Assistant (Google Gemini)'}
            </h2>
          </div>
        </div>
        <small>{lang === 'ar' ? 'تُدار خدمة الذكاء الاصطناعي من الخادم فقط.' : 'AI configuration is managed on the server.'}</small>
      </div>
    </div>
  );
};
