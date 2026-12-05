import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { defaultResetPassword } from '../lib/accountIdentity';
import type { Lang, StaffPermission, StaffRole } from '../types';

interface Account {
  id: string;
  username: string;
  name: string;
  role: StaffRole;
  stage: number;
  permissions: StaffPermission[];
}

async function requestAccounts(method: string, body?: object) {
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new Error('Session unavailable');
  const response = await fetch('/api/accounts', {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

export function AccountManagement({ lang }: { lang: Lang }) {
  const ar = lang === 'ar';
  const roleLabels = {
    chapter_representative: ar ? 'ممثل الشعبة' : 'Division representative',
    teacher: ar ? 'الأساتذة' : 'Teacher',
  };
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const target = accounts.find((account) => account.id === selected);

  useEffect(() => {
    let active = true;
    void requestAccounts('GET').then((data: Account[]) => {
      if (active) setAccounts(data);
    }).catch(() => {
      if (active) setStatus(ar ? 'تعذّر تحميل الحسابات.' : 'Could not load accounts.');
    });
    return () => { active = false; };
  }, [ar]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get('password'));
    setBusy(true);
    setStatus('');
    try {
      const saved: Account = await requestAccounts('POST', {
        id: target?.id,
        username: fields.get('username'),
        name: fields.get('name'),
        stage: Number(fields.get('stage')),
        role: fields.get('role'),
        grants: fields.getAll('permission'),
        password: password || undefined,
      });
      setAccounts((previous) => [...previous.filter((account) => account.id !== saved.id), saved]);
      setSelected(saved.id);
      form.querySelector<HTMLInputElement>('[name=password]')!.value = '';
      setStatus(ar ? 'تم حفظ الحساب.' : 'Account saved.');
    } catch {
      setStatus(ar ? 'تعذّر حفظ الحساب. تحقق من اسم المستخدم والبيانات.' : 'Could not save the account. Check the username and details.');
    } finally {
      setBusy(false);
    }
  }

  async function setPassword(action: 'resetStaffPassword' | 'studentPassword', password?: string) {
    setBusy(true);
    setStatus('');
    try {
      await requestAccounts('POST', { action, id: target?.id, password });
      setStatus(password
        ? (ar ? 'تم حفظ كلمة مرور المستخدم العادي.' : 'Ordinary user password saved.')
        : (ar ? `تمت إعادة التعيين إلى ${defaultResetPassword}.` : `Password reset to ${defaultResetPassword}.`));
      return true;
    } catch {
      setStatus(ar ? 'تعذّر تغيير كلمة المرور.' : 'Could not change the password.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" style={{ padding: 16, marginBottom: 16 }}>
      <h2>{ar ? 'إدارة حسابات ممثلي الشُعب والأساتذة' : 'Manage representatives and teachers'}</h2>
      <label>
        {ar ? 'الحساب' : 'Account'}
        <select className="input" value={selected} disabled={busy} onChange={(event) => {
          setSelected(event.target.value);
          setStatus('');
        }}>
          <option value="">{ar ? 'حساب جديد' : 'New account'}</option>
          {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.username}</option>)}
        </select>
      </label>
      <form key={selected} onSubmit={save}>
        <fieldset disabled={busy} style={{ display: 'grid', gap: 8, border: 0, padding: 0 }}>
          <label>{ar ? 'الاسم' : 'Name'} <input className="input" required maxLength={120} name="name" defaultValue={target?.name} /></label>
          <label>{ar ? 'اسم المستخدم (حروف إنجليزية أو أرقام)' : 'Username (English letters or digits)'}
            <input className="input" required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{2,31}" name="username" autoComplete="off" defaultValue={target?.username} readOnly={Boolean(target?.username)} />
          </label>
          <label>{ar ? 'الدور' : 'Role'} <select className="input" name="role" defaultValue={target?.role}>
            <option value="chapter_representative">{roleLabels.chapter_representative}</option>
            <option value="teacher">{roleLabels.teacher}</option>
          </select></label>
          <label>{ar ? 'المرحلة' : 'Stage'} <select className="input" name="stage" defaultValue={target?.stage ?? 1}>
            {[1, 2, 3, 4, 5, 6].map((stage) => <option key={stage} value={stage}>{stage}</option>)}
          </select></label>
          <label>{ar ? 'كلمة مرور جديدة (12 حرفًا على الأقل)' : 'New password (at least 12 characters)'}
            <input className="input" name="password" type="password" autoComplete="new-password" required={!target} minLength={12} maxLength={72} />
          </label>
          <label><input type="checkbox" name="permission" value="publish_announcements" defaultChecked={target?.permissions.includes('publish_announcements')} /> {ar ? 'نشر الإعلانات' : 'Publish announcements'}</label>
          <label><input type="checkbox" name="permission" value="manage_announcements" defaultChecked={target?.permissions.includes('manage_announcements')} /> {ar ? 'تعديل وحذف الإعلانات' : 'Edit and delete announcements'}</label>
          <button type="submit" className="btn btn-primary">{ar ? 'حفظ الحساب' : 'Save account'}</button>
        </fieldset>
      </form>
      {target && (
        <button type="button" className="btn" disabled={busy || !target.username} onClick={() => {
          if (window.confirm(ar ? `إعادة كلمة مرور ${target.name} إلى ${defaultResetPassword}؟` : `Reset the password for ${target.name} to ${defaultResetPassword}?`)) {
            void setPassword('resetStaffPassword');
          }
        }}>{ar ? 'إعادة تعيين كلمة مرور الحساب' : 'Reset account password'}</button>
      )}
      <h3>{ar ? 'كلمة مرور المستخدم العادي' : 'Ordinary user password'}</h3>
      <form onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const password = String(new FormData(form).get('password'));
        if (await setPassword('studentPassword', password)) form.reset();
      }}>
        <label>{ar ? 'كلمة المرور المشتركة' : 'Shared password'}
          <input className="input" type="password" name="password" autoComplete="new-password" minLength={12} maxLength={72} required disabled={busy} />
        </label>
        <button className="btn" disabled={busy}>{ar ? 'حفظ' : 'Save'}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => {
          if (window.confirm(ar ? `إعادة كلمة المرور المشتركة إلى ${defaultResetPassword}؟` : `Reset the shared password to ${defaultResetPassword}?`)) {
            void setPassword('studentPassword');
          }
        }}>{ar ? 'إعادة تعيين الكلمة المشتركة' : 'Reset shared password'}</button>
      </form>
      <p role="status">{status}</p>
    </section>
  );
}

export function ChangePassword({ lang, temporary = false }: { lang: Lang; temporary?: boolean }) {
  const ar = lang === 'ar';
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get('password'));
    if (password !== fields.get('confirm')) {
      setStatus(ar ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (!supabase) throw new Error('Authentication unavailable');
      if (temporary) {
        const { data } = await supabase.auth.getSession();
        const email = data.session?.user.email;
        if (!email) throw new Error('Session unavailable');
        await requestAccounts('POST', { action: 'replaceTemporaryPassword', password });
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
      }
      form.reset();
      setStatus(ar ? 'تم تغيير كلمة المرور.' : 'Password changed.');
    } catch {
      setStatus(ar ? 'تعذّر تغيير كلمة المرور. سجّل الدخول من جديد وحاول مرة أخرى.' : 'Could not change password. Sign in again and retry.');
    } finally {
      setBusy(false);
    }
  }

  const form = (
      <form onSubmit={change}>
        <label>{ar ? 'كلمة المرور الجديدة' : 'New password'} <input className="input" name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /></label>
        <label>{ar ? 'تأكيد كلمة المرور' : 'Confirm password'} <input className="input" name="confirm" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /></label>
        <button className="btn" disabled={busy}>{ar ? 'حفظ كلمة المرور' : 'Save password'}</button>
        <p role="status">{status}</p>
      </form>
  );
  if (temporary) return <section><h2>{ar ? 'غيّر كلمة المرور المؤقتة للمتابعة' : 'Change your temporary password to continue'}</h2>{form}</section>;
  return (
    <details>
      <summary>{ar ? 'تغيير كلمة المرور' : 'Change password'}</summary>
      {form}
    </details>
  );
}
