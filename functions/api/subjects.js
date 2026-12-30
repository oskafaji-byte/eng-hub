import {securitySignal} from '../../server/security-signal.js'
import { serviceFetch } from '../../server/request-policy.js';
﻿const encoder = new TextEncoder();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const decoder = new TextDecoder();
const maximumBodyBytes = 4096;
const textFields = { code: 64, nameAr: 240, nameEn: 240 };

function result(error, status) {
  return Response.json(error ? { error } : { ok: true }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function readSubjectRequest(request) {
  if (Number(request.headers.get('Content-Length')) > maximumBodyBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(maximumBodyBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(decoder.decode(bytes.subarray(0, size)));
      if (size + value.byteLength > bytes.byteLength) return null;
      bytes.set(value, size);
      size += value.byteLength;
    }
  } catch {
    return null;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function hasUploadPassphrase(header, passphrase) {
  if (!passphrase) return false;
  const [expected, received] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(`Bearer ${passphrase}`)),
    crypto.subtle.digest('SHA-256', encoder.encode(header)),
  ]);
  return crypto.subtle.timingSafeEqual(expected, received);
}

export async function onRequest({ request, env, data, waitUntil }) {
  if (request.method !== 'POST') return result('Method not allowed.', 405);
  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization) return result('Authorization required.', 401);
  const { action, id, details } = (await readSubjectRequest(request)) ?? {};
  if (!['add', 'edit', 'delete'].includes(action) || typeof id !== 'string' || !uuid.test(id)) {
    return result('Invalid subject action.', 400);
  }

  if (action !== 'delete' && (
    !details || !Number.isInteger(details.stage) || details.stage < 1 || details.stage > 6 ||
    ![1, 2].includes(details.semester) ||
    Object.entries(textFields).some(([field, max]) =>
      typeof details[field] !== 'string' || !details[field].trim() || details[field].trim().length > max
    )
  )) {
    return result('Invalid subject details.', 400);
  }

  const endpoint = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!endpoint || !key) return result('Subject database connection is not configured.', 503);
  if (!await hasUploadPassphrase(authorization, env.R2_UPLOAD_PASSPHRASE)) {
    if (action !== 'edit') {
      return env.R2_UPLOAD_PASSPHRASE ? result('Incorrect administration passphrase.', 401)
        : result('Subject administration is unavailable.', 503);
    }
    if (!/^Bearer \S+$/i.test(authorization)) return result('Administrator sign-in required.', 401);
    try {
      const session = await serviceFetch(`${endpoint.replace(/\/+$/, '')}/auth/v1/user`, {
        headers: { apikey: key, Authorization: authorization },
        signal: AbortSignal.timeout(8_000),
      });
      if (session.status === 401 || session.status === 403) return result('Administrator sign-in required.', 401);
      if (!session.ok) return result('Sign-in verification is unavailable.', 502);
      const user = await session.json();
      if (user?.app_metadata?.enghub_role !== 'admin' || user.app_metadata.enghub_temporary_password === true) {
        return result('Administrator access required.', 403);
      }
    } catch {
      return result('Sign-in verification is unavailable.', 502);
    }
  }
  if(!data?.verifiedFileAdmin)return result('Administrator sign-in required.',403)
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;

  let path = request.headers.get('X-EngHub-Period')==='evening'?'eve_subjects':'subjects';
  let method = 'POST';
  let body;
  if (action === 'delete') {
    path = path==='eve_subjects'?'rpc/eve_delete_empty_subject':'rpc/delete_empty_subject';
    body = { target_id: id };
  } else {
    body = {
      stage: details.stage,
      semester: details.semester,
      code: details.code.trim(),
      name_ar: details.nameAr.trim(),
      name_en: details.nameEn.trim(),
    };
    if (action === 'add') {
      Object.assign(body, { id, color: '#2563eb' });
    } else {
      path += `?id=eq.${id}&select=id`;
      method = 'PATCH';
      headers.Accept = 'application/vnd.pgrst.object+json';
      headers.Prefer = 'return=representation';
    }
  }

  const operation=crypto.randomUUID()
  let dispatched=false
  headers['X-Audit-Actor']=data.verifiedFileAdmin
  headers['X-Audit-Operation']=operation
  const audit=async outcome=>{
    const response=await serviceFetch(endpoint.replace(/\/+$/,'')+'/rest/v1/enghub_admin_activity',{
      method:'POST',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),'Content-Type':'application/json',Prefer:'return=minimal'},
      body:JSON.stringify({actor:data.verifiedFileAdmin,area:request.headers.get('X-EngHub-Period')==='evening'?'eve_subject_admin':'subject_admin',action:action.toUpperCase()+'_'+outcome,record_id:id,changes:{operation:[null,operation]}}),
      signal:AbortSignal.timeout(8000)
    })
    return response.ok
  }
  try {
    if(!await audit('REQUEST'))return result('Audit unavailable.',503)
    dispatched=true
    const response = await serviceFetch(`${endpoint.replace(/\/+$/, '')}/rest/v1/${path}`, {
      method,
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    await audit(response.ok?'ACCEPTED':'FAILED').catch(()=>false);
    if (response.ok && action==='delete') waitUntil?.(securitySignal(env,'SUBJECT_DELETE'))
    if (response.ok) return result(null, 200);
    const error = await response.json().catch(() => null);
    if (error?.code === '23503' && action === 'delete') {
      if (error.message?.includes('weekly_classes_subject_id_fkey')) return result('subject_in_timetable', 409);
      return result('The subject still contains lectures.', 409);
    }
    if (response.status === 406 && action === 'edit') return result('Subject not found.', 404);
    return result('The database could not save the subject change.', 502);
  } catch {
    if(dispatched)await audit('UNKNOWN').catch(()=>false)
    return result('The database is unavailable.', 502);
  }
}
