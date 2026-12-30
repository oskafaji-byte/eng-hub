import {SecretInput} from './SecretInput'
import './staffAccounts.css';
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { normalizeLogin, usernameEmail } from '../lib/accountIdentity';
import type { Lang, StaffPermission, StaffRole } from '../types';

interface Account {
  id: string;
  username: string;
  name: string;
  role: StaffRole;
  stage: number;
  period:'morning'|'evening';
  permissions: StaffPermission[];
}

export async function requestAccounts(method: string, body?: object) {
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new Error('session');
  const response = await fetch('/api/accounts', {
    method,
    cache:'no-store',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const data=await response.json().catch(()=>null);
    throw new Error(data?.code||({401:'session',403:'access',429:'rate',503:'service'} as Record<number,string>)[response.status]||'save_failed');
  }
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('service');
  return response.json();
}

function AdminPair({ar}:{ar:boolean}){
  const t=(a:string,b:string)=>ar?a:b
  const [admins,setAdmins]=useState<{name:string;self:boolean}[]>([])
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [done,setDone]=useState(false)
  async function load(){
    try{setAdmins(await requestAccounts('POST',{action:'adminRoster'}))}
    catch{setStatus(t('تعذّر تحميل حسابات الإدارة.','Could not load administrators.'))}
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(busy||done)return
    const form=e.currentTarget
    const fields=new FormData(form)
    const password=String(fields.get('password'))
    if(password!==fields.get('confirm')||password===fields.get('currentPassword')){
      setStatus(t('تأكد من تطابق التأكيد واختلاف كلمتَي مرور الحسابين.','Match confirmation and use separate passwords.'))
      return
    }
    if(!window.confirm(t('إنشاء أدمن ثانٍ بكامل صلاحياتك؟','Create a second administrator with full equal access?')))return
    setBusy(true);setStatus('')
    const payload={action:'createPeerAdmin',name:fields.get('name'),username:fields.get('username'),currentPassword:fields.get('currentPassword'),password}
    form.querySelectorAll<HTMLInputElement>('input[data-secret]').forEach(el=>{el.value=''})
    try{
      const result=await requestAccounts('POST',payload)
      setDone(true)
      setStatus(result.logged?t('تم الإنشاء. يدخل الثاني بحسابه ويفعّل المصادقة من هاتفه.','Created. Sign in separately and enable MFA on your own phone.'):t('تم الإنشاء، تعذّر تسجيل النتيجة.','Created, but outcome logging failed.'))
      await load()
    }catch(err){
      const code=err instanceof Error?err.message:''
      setStatus(code==='access'?t('تحقق من كلمة مرورك والجلسة.','Check your password and session.'):code==='full'?t('حسابا الإدارة موجودان.','Both administrators exist.'):t('تعذّر الإنشاء. راجع اسم المستخدم وكلمة المرور وقائمة الحسابات.','Check the login, password and administrator list.'))
      await load()
    }finally{setBusy(false)}
  }
  return <details className="card" onToggle={e=>{if(e.currentTarget.open)void load();else e.currentTarget.querySelector('form')?.reset()}}>
    <summary>{t('حسابا الإدارة','Administrators')}</summary>
    <p>{t('نفس الصلاحيات. كل واحد يدير كلمة مروره ومصادقته فقط.','Equal access. Each administrator manages only their own password and MFA.')}</p>
    {admins.map((a,i)=><div key={i}>{a.name}{a.self?t(' (أنت)',' (you)'):''}</div>)}
    {admins.length===1&&admins[0].self&&!done&&<form onSubmit={submit} autoComplete="off" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,190px),1fr))',gap:8,marginTop:10}}>
      <label>{t('اسم الأدمن الثاني','Second admin name')}<input className="input" required name="name" maxLength={64}/></label>
      <label>{t('اسم المستخدم بالإنجليزية','Username')}<input className="input" required name="username" dir="ltr" minLength={3} maxLength={32}/></label>
      <label>{t('كلمة مرورك الحالية','Your current password')}<SecretInput ar={ar} className="input" required name="currentPassword"  autoComplete="current-password"/></label>
      <label>{t('كلمة مرور الأدمن الجديد (١٢ خانة فأكثر)','New admin password (12+ characters)')}<SecretInput ar={ar} className="input" required name="password"  minLength={12} autoComplete="new-password"/></label>
      <label>{t('تأكيد كلمة المرور الجديدة','Confirm new password')}<SecretInput ar={ar} className="input" required name="confirm"  minLength={12} autoComplete="new-password"/></label>
      <button className="btn btn-primary" disabled={busy}>{t('إنشاء أدمن مساوٍ','Create equal administrator')}</button>
    </form>}
    <div role="status">{status}</div>
  </details>
}

export function AccountManagement({ lang }: { lang: Lang }) {
  const ar = lang === 'ar';
  const roleLabels = {
    chapter_representative: ar ? 'ممثل الشعبة' : 'Division representative',
    teacher: ar ? 'الأساتذة' : 'Teacher',
  };
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState('');
  const [selectedRole, setSelectedRole] = useState<StaffRole>('chapter_representative');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const target = accounts.find((account) => account.id === selected);

  useEffect(() => {
    let active = true;
    void requestAccounts('GET').then((data: Account[]) => {
      if (active) setAccounts(previous=>[...previous,...data.filter(a=>!previous.some(b=>b.id===a.id))]);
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
    const username=normalizeLogin(String(fields.get('username')||''));
    if(!usernameEmail(username))return setStatus(ar?'اسم المستخدم من ٣ إلى ٣٢ خانة. ابدأ بحرف إنجليزي أو رقم، ويسمح بالنقطة والشرطة والشرطة السفلية.':'Use 3–32 characters, starting with an English letter or digit. Dots, underscores and hyphens allowed.');
    if(!String(fields.get('name')||'').trim())return setStatus(ar?'أدخل الاسم.':'Enter a name.');
    if((!target||password)&&(password.length<8||new TextEncoder().encode(password).length>72))
      return setStatus(ar?'كلمة المرور تحتاج ٨ خانات على الأقل وبحد أقصى ٧٢ بايت.':'Use at least 8 characters and at most 72 bytes.');
    if(accounts.some(a=>a.id!==target?.id&&a.username.toLowerCase()===username))
      return setStatus(ar?'اسم المستخدم موجود. اختر الحساب للتعديل أو اكتب اسماً مختلفاً.':'Username taken. Select the existing account or use a different username.');
    setBusy(true);
    setStatus('');
    try {
      const currentPassword = fields.get('currentPassword')
      if (!currentPassword) return setStatus(ar?'أدخل كلمة مرورك الحالية للتأكيد':'Enter your current password to confirm')
      const confirmation = form.elements.namedItem('currentPassword')
      if (confirmation instanceof HTMLInputElement) confirmation.value = ''
      const saved: Account = await requestAccounts('POST', {
        currentPassword,
        id: target?.id,
        username, period:fields.get('period'),
        name: fields.get('name'),
        stage: Number(fields.get('stage')),
        role: fields.get('role'),
        grants: fields.getAll('permission'),
        password: password || undefined,
      });
      if(!saved?.id||saved.username!==username||saved.role!==fields.get('role'))throw Error('service');
      setAccounts((previous) => [...previous.filter((account) => account.id !== saved.id), saved]);
      setSelected(saved.id);
      setSelectedRole(saved.role);
      form.querySelector<HTMLInputElement>('[name=password]')!.value = '';
      setStatus((ar?(target?'تم تعديل الحساب':'تم إنشاء الحساب'):(target?'Updated account':'Created account'))+' · '+saved.username+' · '+roleLabels[saved.role]);
    } catch (e) {
      const messages:Record<string,string[]>={
        save_failed:['خدمة الحسابات رفضت الحفظ. تحقّق من متطلبات كلمة المرور واسم المستخدم.','Account service declined this request. Verify password requirements and username.'],
        duplicate:['اسم المستخدم موجود. اختر اسماً آخر.','Username already exists.'],
        session:['انتهت الجلسة، سجّل الدخول من جديد.','Sign in again.'],
        access:['تحقق من صلاحية الإدارة والجلسة.','Check administrator access and session.'],
        weak:['اختر كلمة مرور أقوى.','Choose a stronger password.'],
        service:['خدمة الحسابات غير متاحة حالياً.','Account service unavailable.'],
        rate:['طلبات كثيرة، انتظر قليلاً.','Too many requests. Try later.'],
        period:['حدد الدراسة ثم احفظ.','Select a study period.'],
        username:['تحقق من صيغة اسم المستخدم.','Check the username format.']
      };
      setStatus(messages[e instanceof Error?e.message:'']?.[ar?0:1]??(ar?'تعذّر تأكيد الحفظ. حدّث قائمة الحسابات قبل إعادة المحاولة.':'Could not confirm. Refresh accounts before retrying.'));

    } finally {
      setBusy(false);
    }
  }

  const [deleting,setDeleting]=useState('')
  const [temporary,setTemporary]=useState('')
  useEffect(()=>{
    const clear=()=>{setTemporary('');setDeleting('')}
    clear()
    document.addEventListener('visibilitychange',clear)
    return ()=>document.removeEventListener('visibilitychange',clear)
  },[selected])
  useEffect(()=>{
    if(!temporary)return
    const timer=setTimeout(()=>setTemporary(''),60000)
    return ()=>clearTimeout(timer)
  },[temporary])
  async function removeStaff(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(!target||busy||deleting!==target.id)return
    if(!window.confirm(ar?'حذف حساب '+target.name+' نهائياً؟ لا يمكن التراجع.':'Permanently delete '+target.name+'? This cannot be undone.'))return
    const currentPassword=new FormData(e.currentTarget).get('currentPassword')
    e.currentTarget.reset()
    setBusy(true);setStatus('')
    try{
      const result=await requestAccounts('POST',{action:'deleteStaff',id:target.id,currentPassword})
      setAccounts(list=>list.filter(a=>a.id!==target.id))
      setSelected('')
      setSelectedRole('chapter_representative')
      setStatus(result.logged?(ar?'تم حذف الحساب.':'Account deleted.'):(ar?'حُذف الحساب وتعذّر تسجيل النتيجة.':'Deleted, outcome log unavailable.'))
    }catch{setStatus(ar?'تعذّر الحذف. تحقّق من كلمة مرورك وحالة الحساب.':'Deletion failed. Check your password and the account.')}
    finally{setBusy(false)}
  }
  async function resetPassword(currentPassword: string) {
    setBusy(true);
    setStatus('');
    try {
      setTemporary('')
      const result=await requestAccounts('POST', { action: 'resetStaffPassword', currentPassword, id: target?.id })
      setTemporary(result.temporary)
      setStatus(ar?'كلمة مؤقتة لمدة ١٥ دقيقة. انسخها خلال دقيقة.':'Temporary password valid for 15 minutes. Copy within a minute.')
      return true;
    } catch {
      setStatus(ar ? 'تعذّر تغيير كلمة المرور.' : 'Could not change the password.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <AdminPair ar={ar}/>
    <section className="card staffAccounts">
      <h2>{ar ? 'حسابات الممثلين والأساتذة' : 'Manage representatives and teachers'}</h2>
      <label className="staffPicker">
        {ar ? 'الحساب' : 'Account'}
        <select className="input" value={selected} disabled={busy} onChange={(event) => {
          setSelected(event.target.value);
          setSelectedRole(accounts.find(account => account.id === event.target.value)?.role ?? 'chapter_representative');
          setStatus('');
        }}>
          <option value="">{ar ? 'حساب جديد' : 'New account'}</option>
          {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.username} · {roleLabels[account.role]} {account.role==='chapter_representative'?(account.period==='evening'?(ar?'مسائي':'Evening'):(ar?'صباحي':'Morning')):''}</option>)}
        </select>
      </label>
      <form id="staff-editor" key={selected} onSubmit={save} noValidate>
        <fieldset disabled={busy} className="staffFields">
          <label>{ar ? 'الاسم' : 'Name'} <input className="input" required maxLength={120} name="name" defaultValue={target?.name} /></label>
          <label>{ar ? 'اسم المستخدم' : 'Username'}
            <input className="input" required minLength={3} maxLength={32} name="username" dir="ltr" placeholder="abc123" autoComplete="username" defaultValue={target?.username} readOnly={Boolean(target?.username)} />
          </label>
          <label>{ar ? 'الدور' : 'Role'} <select className="input" name="role" value={selectedRole}
            onChange={event => setSelectedRole(event.target.value as StaffRole)}>
            <option value="chapter_representative">{roleLabels.chapter_representative}</option>
            <option value="teacher">{roleLabels.teacher}</option>
          </select></label>
          {selectedRole==='chapter_representative'&&<label>{ar?'دراسة الممثل':'Representative period'}<select className="input" name="period" defaultValue={target?.period??'morning'}>
            <option value="morning">{ar?'صباحي':'Morning'}</option><option value="evening">{ar?'مسائي':'Evening'}</option>
          </select></label>}
          <label>{ar ? 'المرحلة' : 'Stage'} <select className="input" name="stage" defaultValue={target?.stage ?? 1}>
            {[1, 2, 3, 4, 5, 6].map((stage) => <option key={stage} value={stage}>{stage}</option>)}
          </select></label>
          <label>{ar ? 'كلمة المرور' : 'Password'}
            <SecretInput ar={ar} className="input" name="password"  autoComplete="new-password" placeholder={target?(ar?'بدون تغيير':'Unchanged'):(ar?'٨ خانات فأكثر':'8+ characters')} required={!target} minLength={8} maxLength={72} />
          </label>
        </fieldset>
        <fieldset disabled={busy} className="staffPermissions">
          <legend>{ar?'الصلاحيات':'Permissions'}</legend>
          <label><input type="checkbox" name="permission" value="publish_announcements" defaultChecked={target?.permissions.includes('publish_announcements')} /> {ar ? 'نشر التبليغات' : 'Publish announcements'}</label>
          {([
            ['edit_announcements','تعديل وتثبيت التبليغات','Edit and pin notices'],
            ['delete_announcements','حذف التبليغات','Delete notices'],
            ['manage_schedule','إدارة جدول المرحلة والامتحانات','Manage stage timetable and exams'],
            ['manage_seats','إدارة مقاعد المرحلة ورموزها','Manage stage seats and lookup codes'],
            ['copy_courses','نسخ بين الوجبتين','Copy courses both ways in assigned stage'],
            ['host_quiz','اختبار مباشر','Host live quizzes'],
            [selectedRole==='teacher'?'teacher_stage_reports':'moderate_stage_discussions',selectedRole==='teacher'?'بلاغات الوجبتين دون حظر':'بلاغات المرحلة بوجبته','Moderate stage reports'+(selectedRole==='teacher'?' in both periods (no user bans)':' in assigned period')]
          ] as const).map(([value,arabic,english])=><label key={value}><input type="checkbox" name="permission" value={value} defaultChecked={target ? target.permissions.includes(value) : value==='manage_schedule'||value==='manage_seats'}/> {ar?arabic:english}</label>)}
          {selectedRole === 'chapter_representative' && <>
            <label><input type="checkbox" name="permission" value="edit_study_exercises" defaultChecked={target?.permissions.includes('edit_study_exercises')} /> {ar ? 'تعديل تمارين المرحلة' : 'Delegate editing stage exercises to the representative'}</label>
          </>}
        </fieldset>
          <label>{ar?'كلمة مرورك لتأكيد الحفظ أو إعادة التعيين':'Your password to save or reset'}
            <SecretInput ar={ar} name="currentPassword" className="input" autoComplete="current-password" required />
          </label>
          <button type="submit" disabled={busy} className="btn btn-primary">{busy?'…':target?(ar?'حفظ التعديلات':'Save changes'):(ar?'إنشاء الحساب':'Create account')}</button>
      </form>
      {target && (
        <button type="button" className="btn" disabled={busy || !target.username} onClick={() => {
          if(window.confirm(ar?'توليد كلمة مؤقتة لحساب '+target.name+'؟':'Generate a temporary password for '+target.name+'?')){
            const input = document.querySelector<HTMLInputElement>('#staff-editor input[name="currentPassword"]')
            if (!input?.value) {
              input?.reportValidity()
              return
            }
            void resetPassword(input.value)
            input.value = ''
          }
        }}>{ar ? 'إعادة تعيين كلمة مرور الحساب' : 'Reset account password'}</button>
      )}
      {temporary&&<output dir="ltr" style={{overflowWrap:'anywhere',userSelect:'all'}}>{temporary}</output>}
      {target&&<button className="btn" type="button" disabled={busy} style={{color:'var(--danger)'}} onClick={()=>{setDeleting(target.id);setTemporary('')}}>{ar?'حذف الحساب':'Delete account'}</button>}
      {target&&deleting===target.id&&<form onSubmit={removeStaff}>
        <label>{ar?'كلمة مرورك لتأكيد حذف ':'Your password to delete '}{target.name}
          <SecretInput ar={ar} className="input" name="currentPassword" required autoComplete="current-password"/>
        </label>
        <button disabled={busy} className="btn" type="submit">{ar?'حذف نهائي':'Delete permanently'}</button>
        <button className="btn" type="button" onClick={()=>setDeleting('')}>{ar?'إلغاء':'Cancel'}</button>
      </form>}
      <p role="status">{status}</p>
    </section></>
  );
}

export function ChangePassword({ lang, username, temporary = false }: { lang: Lang; username?: string; temporary?: boolean }) {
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
        <input type="text" hidden name="username" autoComplete="username" value={username ?? ''} readOnly />
        <label>{ar ? 'كلمة المرور الجديدة (٨ خانات على الأقل)' : 'New password (at least 8 characters)'} <SecretInput ar={ar} className="input" name="password"  required minLength={8} maxLength={72} autoComplete="new-password" /></label>
        <label>{ar ? 'تأكيد كلمة المرور' : 'Confirm password'} <SecretInput ar={ar} className="input" name="confirm"  required minLength={8} maxLength={72} autoComplete="new-password" /></label>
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
