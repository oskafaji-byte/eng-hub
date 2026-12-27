import { serviceFetch } from '../../server/request-policy.js';
import { createClient } from '@supabase/supabase-js';
import { defaultResetPassword, normalizeLogin, usernameEmail } from '../../src/lib/accountIdentity.js';

const roles = ['chapter_representative', 'teacher'];
const representativePermissions = ['edit_study_exercises','moderate_stage_discussions'];
const permissions = ['publish_announcements','edit_announcements','delete_announcements','manage_schedule','manage_seats','copy_courses','host_quiz','teacher_stage_reports', ...representativePermissions];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function account(user) {
  const metadata = user.app_metadata;
  return {
    id: user.id,
    username: metadata.enghub_username ?? '',
    name: metadata.enghub_name,
    role: metadata.enghub_role,
    stage: metadata.enghub_stage,
    period: metadata.enghub_period === 'evening' ? 'evening' : 'morning',
    permissions: [...new Set([
      ...(metadata.enghub_permissions??[]).flatMap(p=>p==='manage_announcements'?['edit_announcements','delete_announcements']:[p]),
      ...(metadata.enghub_grants_version==null?['copy_courses','host_quiz']:[])
    ])],
  };
}

export async function onRequest({ request, env }) {
  const reply = (body, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return reply({ error: 'Account service unavailable.' }, 503);

  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply({ error: 'Sign-in required.' }, 401);
  const client = createClient(url, key, { global: { fetch: serviceFetch }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: caller, error: authError } = await client.auth.getUser(token);
  if (authError || !caller.user) return reply({ error: 'Sign-in required.' }, 401);
  const callerMetadata = caller.user.app_metadata;
  const payload = request.method === 'POST' ? await request.json().catch(() => null) : null;

  if (payload?.action === 'replaceTemporaryPassword') {
    const { password } = payload;
    if (!roles.includes(callerMetadata.enghub_role) || callerMetadata.enghub_temporary_password !== true) {
      return reply({ error: 'Access denied.' }, 403);
    }
    if (!validPassword(password)) return reply({ error: 'Invalid password.' }, 400);
    const { error } = await client.auth.admin.updateUserById(caller.user.id, {
      password, app_metadata: { enghub_temporary_password: false },
    });
    return error ? reply({ error: 'Could not change password.' }, 400) : reply({ ok: true });
  }
  if (callerMetadata.enghub_role !== 'admin') return reply({ error: 'Access denied.' }, 403);
  if(payload?.action==='revealInvite'){
    const {id,password}=payload
    const email=caller.user.email
    if(!email||typeof id!=='string'||!uuid.test(id)||typeof password!=='string'||!password||password.length>256)return reply({},400)
    // Isolate the password check from both the admin session and service client.
    const verifier=createClient(url,key,{global:{fetch:serviceFetch},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
    const {data,error}=await verifier.auth.signInWithPassword({email,password})
    if(error||!data.session)return reply({},403)
    try{
      if(data.user?.id!==caller.user.id||data.user.app_metadata?.enghub_role!=='admin')return reply({},403)
      const read=await client.from('invite_codes').select('code').eq('id',id).single()
      if(read.error||!read.data?.code)return reply({},404)
      const audit=await client.from('enghub_admin_activity').insert({actor:caller.user.id,area:'invite_codes',action:'REVEAL',record_id:id})
      if(audit.error)return reply({},503)
      return reply({code:read.data.code})
    }finally{await verifier.auth.signOut({scope:'local'})}
  }

  if (request.method === 'GET') {
    const accounts = [];
    for (let page = 1; ; page += 1) {
      const { data, error } = await client.auth.admin.listUsers({ page, perPage: 100 });
      if (error) return reply({ error: 'Could not load accounts.' }, 502);
      accounts.push(...data.users.filter((user) => roles.includes(user.app_metadata.enghub_role)).map(account));
      if (!data.nextPage || data.users.length === 0) break;
    }
    return reply(accounts);
  }
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);

  const { action, id, username, name, role, stage, grants, password, period } = payload ?? {};
  if (action === 'resetStaffPassword') {
    if (typeof id !== 'string' || !uuid.test(id)) return reply({ error: 'Invalid account.' }, 400);
    const { data, error } = await client.auth.admin.getUserById(id);
    if (error || !data.user || !roles.includes(data.user.app_metadata.enghub_role)) {
      return reply({ error: 'Staff account unavailable.' }, 404);
    }
    const result = await client.auth.admin.updateUserById(id, {
      password: defaultResetPassword, app_metadata: { enghub_temporary_password: true },
    });
    return result.error ? reply({ error: 'Could not reset password.' }, 400) : reply({ ok: true });
  }

  const email = typeof username === 'string' ? usernameEmail(username) : null;
  if ((id !== undefined && (typeof id !== 'string' || !uuid.test(id))) ||
      !email ||
      typeof name !== 'string' || !name.trim() || name.length > 120 ||
      !roles.includes(role) || !Number.isInteger(stage) || stage < 1 || stage > 6 ||
      !Array.isArray(grants) || grants.some((grant) => !permissions.includes(grant)) ||
      ((!id || password !== undefined) && !validPassword(password))) {
    return reply({ error: 'Invalid account details.' }, 400);
  }

  if (role==='chapter_representative' && !['morning','evening'].includes(period)) {
    return reply({error:'Select study period.',code:'period'},400);
  }
  const attributes = {
    email,
    email_confirm: true,
    ...(password !== undefined ? { password } : {}),
    app_metadata: {
      enghub_name: name.trim(), enghub_role: role, enghub_stage: stage,
      enghub_username: normalizeLogin(username),
      enghub_period: role==='chapter_representative'?period:null,
      enghub_grants_version: 2,
      enghub_permissions: [...new Set(grants)].filter(grant =>
        role === 'chapter_representative' ? grant!=='teacher_stage_reports' : !representativePermissions.includes(grant)),
      ...(password !== undefined ? { enghub_temporary_password: false } : {}),
    },
  };
  if (id) {
    const { data, error } = await client.auth.admin.getUserById(id);
    if (error || !data.user || !roles.includes(data.user.app_metadata.enghub_role)) {
      return reply({ error: 'Staff account unavailable.' }, 404);
    }
  }
  const { data, error } = id
    ? await client.auth.admin.updateUserById(id, attributes)
    : await client.auth.admin.createUser(attributes);
  if (error || !data.user) {
    const code = ['email_exists','user_already_exists'].includes(error?.code) ? 'duplicate'
      : error?.code==='weak_password' ? 'weak'
      : error?.status===429 ? 'rate'
      : error?.code==='email_address_invalid' ? 'username'
      : 'save_failed';
    return reply({error:'Could not save account.',code},code==='duplicate'?409:code==='rate'?429:400);
  }
  return reply(account(data.user));
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && new TextEncoder().encode(password).length <= 72;
}
