import {StudentTransition} from './StudentTransition'
import {production,preview,saveTicket} from '../lib/studentSessionPreview'
import {markStudent,showExpiry} from '../lib/studentIdle'
import {SecretInput} from './SecretInput'
import {BrandMark} from './BrandMark';
import {PlatformName} from './PlatformName';
import {SwitchPeriod} from './PeriodChooser'
import { useState, type FormEvent } from 'react';
import { KeyRound, Languages } from 'lucide-react';
import { t } from '../i18n';
import { usernameEmail } from '../lib/accountIdentity';
import { createTransientAuthClient, getCloudAccount, supabase } from '../lib/supabase';
import type { Lang, PlatformSettings, UserProfile, UserRole } from '../types';
import { PageGuide } from './PageGuide';
import { ContactLink } from './ContactLink';

type SignInRole = Extract<UserRole, 'student' | 'admin' | 'chapter_representative' | 'teacher'>;

interface AuthGateProps {
  lang: Lang;
  onToggleLang: () => void;
  settings: PlatformSettings;
  onLogin: (user: UserProfile) => void;
}

export function AuthGate({ lang, onToggleLang, settings, onLogin }: AuthGateProps) {
  const ar = lang === 'ar';
  const dict = t(lang);
  const [role, setRole] = useState<SignInRole>('student');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const labels = {
    student: ar ? 'دخول المستخدم العادي' : 'Ordinary user sign-in',
    admin: dict.enterAsAdminDemo,
    chapter_representative: dict.enterAsChapterRepresentative,
    teacher: ar ? 'دخول الأساتذة' : 'Teacher sign-in',
  };

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get('password'));
    const username = String(fields.get('username') ?? '').trim();
    if (!supabase) {
      setError(ar ? 'تسجيل الدخول يتطلب الاتصال بخدمة الحسابات.' : 'Sign-in requires the account service.');
      return;
    }
    if (role === 'student') {
      setBusy(true);
      try {
        const browserId = localStorage.getItem('enghub-presence-id') || crypto.randomUUID();
        localStorage.setItem('enghub-presence-id', browserId);
        const { data, error } = production?await fetch('/student-access',{method:'POST',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({invite_code:password.trim(),attempt_id:browserId})}).then(async r=>{
          if(r.status>=500)throw Error()
          return {data:r.ok?await r.json():null,error:!r.ok}
        }):preview?await supabase.rpc('enghub_start_student',{invite_code:password.trim(),attempt_id:browserId}):await supabase.rpc('enghub_redeem_invite', { invite_code: password.trim(), browser_id: browserId });
        if (error || !data) {
          setError(dict.invalidCode + (ar ? ' إذا كررت المحاولة انتظر دقيقة.' : ' After repeated attempts, wait a minute.'));
          return;
        }
        if(preview&&!data.legacy)saveTicket(data,browserId)
        markStudent()
        onLogin({ id: browserId, fullName: '', stage: settings.defaultStage, role: 'student' });
      } catch {
        setError(ar ? 'تعذّر الاتصال. حاول مرة أخرى.' : 'Connection failed. Try again.');
      } finally {
        setBusy(false);
      }
      return;
    }
    const email = role === 'admin' && username.includes('@') ? username : usernameEmail(username);
    if (!email) {
      setError(ar ? 'تحقق من اسم المستخدم.' : 'Check the username.');
      return;
    }

    setBusy(true);
    try {
      // Verify the selected role before installing the session in the shared client.
      const { data, error } = await signInForRole(email, password, role);
      if (error?.status === 429) {
        setError(ar ? 'محاولات كثيرة. انتظر قبل إعادة المحاولة.' : 'Too many attempts. Please wait before retrying.');
      } else if (error || !data) {
        setError(ar ? 'تعذّر الدخول. تحقق من بيانات الدخول والدور المختار.' : 'Sign-in failed. Check the credentials and selected role.');
      }
    } catch {
      setError(ar ? 'تعذّر الاتصال. حاول مرة أخرى.' : 'Connection failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div className="card" style={{ maxWidth: 460, width: '100%', padding: 30 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="brand-badge"><BrandMark/></div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.3rem' }}><PlatformName lang={lang} name={dict.appName}/></h1>
              <small>{ar ? settings.departmentNameAr : settings.departmentNameEn}</small>
            </div>
          </div>
          <PageGuide lang={lang} page="login" />
          <button type="button" className="btn" onClick={onToggleLang}>
            <Languages size={16} /> {ar ? 'EN' : 'عربي'}
          </button>
        </div>
        <SwitchPeriod lang={lang}/>
        {role==='student'&&showExpiry()&&<p role="status">{ar?"انتهت جلسة الطالب بعد أسبوع من الخمول. أدخل رمز دعوة فعّال حتى ترجع.":"Student session expired after a week of inactivity. Enter an active invitation code."}</p>}
        <form key={role} onSubmit={signIn} autoComplete={role === 'student' || !supabase ? 'off' : undefined} style={{ display: 'grid', gap: 10 }}>
          {role !== 'student' && (role !== 'admin' || supabase) && (
            <label>{ar ? 'اسم المستخدم' : 'Username'}
              <input className="input" name="username" autoComplete="username" autoCapitalize="none" required disabled={busy} />
            </label>
          )}
          {role==='student'&&<StudentTransition ar={ar}/>}
          <label>{role === 'student' ? dict.inviteCode : dict.representativePassword}
            <SecretInput ar={ar} key={role} className="input"  name="password" autoComplete={role === 'student' || !supabase ? 'off' : 'current-password'} required disabled={busy} />
          </label>
          {error && <div role="alert" style={{ color: 'var(--danger)' }}>{error}</div>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <KeyRound size={17} /> {labels[role]}
          </button>
        </form>
        <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
          {(Object.keys(labels) as SignInRole[]).filter((option) => option !== role).map((option) => (
            <button type="button" key={option} className="btn" disabled={busy} onClick={() => {
              setRole(option);
              setError('');
            }}>{labels[option]}</button>
          ))}
          <ContactLink lang={lang} />
        </div>
      </div>
    </div>
  );
}

async function signInForRole(email: string, password: string, role: SignInRole) {
  const client = createTransientAuthClient();
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error || !result.data.session) return { data: null, error: result.error };
  const meta=result.data.user.app_metadata;
  if (getCloudAccount(result.data.user)?.role !== role || (meta.enghub_temporary_password && !(Number(meta.enghub_reset_until)>Date.now()))) {
    await client.auth.signOut({ scope: 'local' });
    return { data: null, error: null };
  }
  return supabase!.auth.setSession(result.data.session);
}
