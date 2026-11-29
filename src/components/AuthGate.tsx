import React, { useState } from 'react';
import { GraduationCap, KeyRound, Languages, ShieldCheck, UserCheck } from 'lucide-react';
import { InviteCode, Lang, PlatformSettings, UserProfile } from '../types';
import { t } from '../i18n';

interface AuthGateProps {
  lang: Lang;
  onToggleLang: () => void;
  settings: PlatformSettings;
  inviteCodes: InviteCode[];
  onLogin: (user: UserProfile, usedCodeId?: string) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  lang,
  onToggleLang,
  settings,
  inviteCodes,
  onLogin,
}) => {
  const dict = t(lang);
  const [fullName, setFullName] = useState('');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState(settings.defaultStage);
  const [error, setError] = useState('');
  const [showAdminPrompt, setShowAdminPrompt] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [adminError, setAdminError] = useState('');

  const expectedAdminPin = (import.meta.env.VITE_ADMIN_PASSCODE as string | undefined) || 'admin2026';

  const handleStudentEnter = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!fullName.trim()) {
      setError(dict.nameRequired);
      return;
    }

    let usedCodeId: string | undefined;
    if (settings.registrationMode === 'invite') {
      const matched = inviteCodes.find(
        (c) => c.code.trim().toUpperCase() === code.trim().toUpperCase() && c.isActive && c.usesCount < c.maxUses
      );
      if (!matched) {
        setError(dict.invalidCode);
        return;
      }
      usedCodeId = matched.id;
    }

    onLogin(
      {
        id: 'stu-' + Date.now(),
        fullName: fullName.trim(),
        role: 'student',
        stage,
      },
      usedCodeId
    );
  };

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    if (adminPin.trim() !== expectedAdminPin) {
      setAdminError(lang === 'ar' ? 'كلمة سر المدير غير صحيحة.' : 'Invalid admin password.');
      return;
    }
    onLogin({
      id: 'adm-1',
      fullName: fullName.trim() || (lang === 'ar' ? 'ممثل المرحلة (المدير)' : 'Stage Rep (Admin)'),
      role: 'admin',
      stage: settings.defaultStage,
    });
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div className="card" style={{ maxWidth: 460, width: '100%', padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'var(--primary)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <GraduationCap size={24} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.25rem' }}>{dict.appName}</h1>
              <small style={{ color: 'var(--text-muted)' }}>
                {lang === 'ar' ? settings.departmentNameAr : settings.departmentNameEn}
              </small>
            </div>
          </div>
          <button type="button" className="btn" onClick={onToggleLang}>
            <Languages size={16} />
            {lang === 'ar' ? 'EN' : 'عربي'}
          </button>
        </div>

        <div
          style={{
            background: 'var(--primary-soft)',
            padding: '12px 14px',
            borderRadius: 12,
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--primary)' }}>
            <ShieldCheck size={18} />
            <span>{dict.inviteGateTitle}</span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            {settings.registrationMode === 'invite' ? dict.inviteGateDesc : dict.openGateDesc}
          </p>
        </div>

        <form onSubmit={handleStudentEnter} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: 4 }}>
              {dict.fullName}
            </label>
            <input
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: علي حسين محمد' : 'e.g., Ali Hussein'}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: 4 }}>
              {dict.stage}
            </label>
            <select className="select" value={stage} onChange={(e) => setStage(Number(e.target.value))}>
              {settings.activeStages.map((s) => (
                <option key={s} value={s}>
                  {dict.stageNames[s - 1]}
                </option>
              ))}
            </select>
          </div>

          {settings.registrationMode === 'invite' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: 4 }}>
                {dict.inviteCode}
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={lang === 'ar' ? 'أدخل رمز الدعوة الخاص بك' : 'Enter your invite code'}
                  style={{ fontFamily: 'monospace', letterSpacing: 1 }}
                />
              </div>
            </div>
          )}

          {error && (
            <div style={{ color: 'var(--danger)', fontSize: '0.85rem', fontWeight: 600 }}>{error}</div>
          )}

          <button type="submit" className="btn btn-primary" style={{ marginTop: 4 }}>
            <KeyRound size={17} />
            {dict.enterAsStudent}
          </button>
        </form>

        <div style={{ borderTop: '1px solid var(--border)', marginTop: 18, paddingTop: 14 }}>
          {!showAdminPrompt ? (
            <button
              type="button"
              className="btn"
              style={{ width: '100%' }}
              onClick={() => {
                setShowAdminPrompt(true);
                setAdminError('');
              }}
            >
              <UserCheck size={17} />
              {dict.enterAsAdminDemo}
            </button>
          ) : (
            <form onSubmit={handleAdminLogin} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                type="password"
                className="input"
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder={lang === 'ar' ? 'أدخل كلمة سر المدير' : 'Enter admin password'}
                autoFocus
              />
              {adminError && (
                <div style={{ color: 'var(--danger)', fontSize: '0.83rem', fontWeight: 600 }}>{adminError}</div>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                  <UserCheck size={16} />
                  {lang === 'ar' ? 'تأكيد الدخول' : 'Confirm'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setShowAdminPrompt(false);
                    setAdminPin('');
                    setAdminError('');
                  }}
                >
                  {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
