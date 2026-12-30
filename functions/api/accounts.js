import {securitySignal} from '../../server/security-signal.js'
import { serviceFetch } from '../../server/request-policy.js';
import { createClient } from '@supabase/supabase-js';
import { normalizeLogin, usernameEmail } from '../../src/lib/accountIdentity.js';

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

export async function onRequest({ request, env, waitUntil }) {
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
    if(!(Number(callerMetadata.enghub_reset_until)>Date.now())) return reply({code:'expired'},403);
    if (!validPassword(password)) return reply({ error: 'Invalid password.' }, 400);
    const { error } = await client.auth.admin.updateUserById(caller.user.id, {
      password, app_metadata: { enghub_temporary_password: false, enghub_reset_until:null },
    });
    return error ? reply({ error: 'Could not change password.' }, 400) : reply({ ok: true });
  }
  if (callerMetadata.enghub_role !== 'admin') return reply({ error: 'Access denied.' }, 403);
  if(request.method==='POST' && ['adminRoster','createPeerAdmin'].includes(payload?.action)){
    const roster=[]
    for(let page=1;;page++){
      const {data,error}=await client.auth.admin.listUsers({page,perPage:100})
      if(error)return reply({},503)
      for(const u of data.users){
        if(u.app_metadata?.enghub_role==='admin')
          roster.push({name:u.app_metadata.enghub_name,self:u.id===caller.user.id})
      }
      if(!data.nextPage||!data.users.length)break
    }
    if(payload.action==='adminRoster')return reply(roster)
    if(roster.length!==1||!roster[0].self)return reply({code:'full'},409)
    const {name,username,password,currentPassword}=payload
    const email=typeof username==='string'&&usernameEmail(username)
    if(!email||typeof name!=='string'||!name.trim()||name.length>64||
      !validPassword(password)||password.length<12||!validPassword(currentPassword)||
      password===currentPassword||!caller.user.email||payload.id!==undefined||payload.role!==undefined)
      return reply({code:'details'},400)
    const verifier=createClient(url,key,{global:{fetch:serviceFetch},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
    const proof=await verifier.auth.signInWithPassword({email:caller.user.email,password:currentPassword})
    if(proof.error||!proof.data.session)return reply({},403)
    try{
      if(proof.data.user.id!==caller.user.id||proof.data.user.app_metadata?.enghub_role!=='admin')return reply({},403)
      // A single reserved UUID makes concurrent create-only requests collide in Auth.
      const peerId='420fa4b0-a9a9-4085-9c76-0632b25ed623'
      const operation=crypto.randomUUID()
      const audit=action=>client.from('enghub_admin_activity').insert({actor:caller.user.id,area:'admin_accounts',action,record_id:peerId,operation_id:operation})
      if((await audit('CREATE_REQUEST')).error)return reply({},503)
      const {data,error}=await client.auth.admin.createUser({
        id:peerId,email,email_confirm:true,password,
        app_metadata:{enghub_role:'admin',enghub_stage:callerMetadata.enghub_stage,
          enghub_username:normalizeLogin(username),enghub_name:name.trim()}
      })
      if(error||!data.user){await audit('CREATE_FAILED');return reply({code:'create'},409)}
      const log=await audit('CREATED')
      return reply({ok:true,logged:!log.error})
    }finally{await verifier.auth.signOut({scope:'local'})}
  }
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
  if(!caller.user.email||typeof payload.currentPassword!=='string'||!payload.currentPassword||payload.currentPassword.length>256)return reply({},400)
  const verifier=createClient(url,key,{global:{fetch:serviceFetch},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const proof=await verifier.auth.signInWithPassword({email:caller.user.email,password:payload.currentPassword})
  if(proof.error||!proof.data.session)return reply({},403)
  try{
    if(proof.data.user.id!==caller.user.id||proof.data.user.app_metadata?.enghub_role!=='admin')return reply({},403)
  }finally{await verifier.auth.signOut({scope:'local'})}
  if (action === 'platformSafety') {
    const {operation, item} = payload
    if (!['pause','resume','restore'].includes(operation)) return reply({},400)
    if (operation === 'restore' && (typeof item !== 'string' || !uuid.test(item))) return reply({},400)
    const result = await client.rpc('enghub_safety_action',{
      operation, item_id: operation === 'restore' ? item : null, admin_id: caller.user.id
    })
    if (result.data === true && operation === 'pause') waitUntil?.(securitySignal(env,'EMERGENCY'))
    return result.data === true && !result.error ? reply({ok:true}) : reply({},409)
  }
  if (action === 'resetStaffPassword'||action==='deleteStaff') {
    if(typeof id!=='string'||!uuid.test(id)||id===caller.user.id)return reply({},400)
    const {data,error}=await client.auth.admin.getUserById(id)
    if(error||!data.user||!roles.includes(data.user.app_metadata.enghub_role))return reply({},404)
    const deleting=action==='deleteStaff'
    const op=deleting?'DELETE':'RESET'
    const operation=crypto.randomUUID()
    const audit=suffix=>client.from('enghub_admin_activity').insert({actor:caller.user.id,area:'staff_accounts',action:op+suffix,record_id:id,operation_id:operation})
    if((await audit('_REQUEST')).error)return reply({},503)
    const temporary='T9!a'+crypto.randomUUID().replaceAll('-','')
    const result=deleting?await client.auth.admin.deleteUser(id):await client.auth.admin.updateUserById(id,{
      password:temporary,app_metadata:{enghub_temporary_password:true,enghub_reset_until:Date.now()+900000}
    })
    if(!deleting&&!result.error){
      const cleared=await client.rpc('enghub_staff_reset_sessions',{target:id})
      if(cleared.error){await audit('_SESSION_ERROR');return reply({code:'reset_sessions'},503)}
    }
    const log=await audit(result.error?'_FAILED':'')
    if(result.error)return reply({},409)
    return reply({ok:true,logged:!log.error,...(deleting?{}:{temporary})})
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
  let before=null
  if (id) {
    const { data, error } = await client.auth.admin.getUserById(id);
    if (error || !data.user || !roles.includes(data.user.app_metadata.enghub_role)) {
      return reply({ error: 'Staff account unavailable.' }, 404);
    }
    before=account(data.user)
  }
  const opId=crypto.randomUUID()
  const changes={operation:[null,opId]}
  const next=account(attributes)
  for(const field of ['role','stage','period','permissions']){
    const read=record=>{
      if(!record)return null
      if(field==='period'&&record.role==='teacher')return 'both'
      if(field==='permissions')return record.permissions.filter(p=>permissions.includes(p)).sort()
      return record[field]
    }
    const prev=read(before),value=read(next)
    if(JSON.stringify(prev)!==JSON.stringify(value))changes[field]=[prev,value]
  }
  const trace=(suffix,target)=>client.from('enghub_admin_activity').insert({
    actor:caller.user.id,area:'staff_accounts',record_id:target??null,
    action:(id?'EDIT':'CREATE')+'_'+suffix,changes:suffix==='ACCEPTED'?changes:{operation:changes.operation}
  })
  if((await trace('REQUEST',id)).error)return reply({},503)
  const { data, error } = id
    ? await client.auth.admin.updateUserById(id, attributes)
    : await client.auth.admin.createUser(attributes);
  if (error || !data.user) {
    await trace('FAILED',id)
    const code = ['email_exists','user_already_exists'].includes(error?.code) ? 'duplicate'
      : error?.code==='weak_password' ? 'weak'
      : error?.status===429 ? 'rate'
      : error?.code==='email_address_invalid' ? 'username'
      : 'save_failed';
    return reply({error:'Could not save account.',code},code==='duplicate'?409:code==='rate'?429:400);
  }
  const logged=await trace('ACCEPTED',data.user.id)
  return reply({...account(data.user),logged:!logged.error});
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && new TextEncoder().encode(password).length <= 72;
}
