import {writesAllowed} from '../server/emergency.js'
import { permittedSource, serviceFetch } from '../server/request-policy.js';
const limit = 20 * 1024 * 1024;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const fail = (status, error = 'file_error') => Response.json({ error }, { status });
export async function onRequestPost({ request, env }) {
  if (!permittedSource(request)) return Response.json({error:'Forbidden'}, {status:403});
  const size = Number(request.headers.get('Content-Length'));
  if (!size || size > limit + 65536) return fail(413);
  const endpoint = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const secret = env.SUPABASE_SERVICE_ROLE_KEY;
  const key = env.VITE_SUPABASE_ANON_KEY || request.headers.get('apikey');
  if (!secret || !endpoint || !key) return fail(503);
  const form = await request.formData();
  const creating = form.get('creating') === 'true';
  const room = creating ? crypto.randomUUID() : form.get('room'),
    evening = form.get('period') === 'evening';
  if (typeof room !== 'string' || !uuid.test(room)) return fail(400);
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  const token = request.headers.get('Authorization');
  if (token) headers.Authorization = token;
  else if(request.headers.has('x-study-session'))headers['x-study-session']=request.headers.get('x-study-session')||'';
  const rpc = async (op, args) =>
    serviceFetch(endpoint + '/rest/v1/rpc/' + (evening ? 'eve_' : '') + 'enghub_topics', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        device: form.get('device'),
        level_id: Number(form.get('stage')),
        op,
        args: { ...args, room },
      }),
    });
  const storage = { apikey: secret };
  if (!secret.startsWith('sb_secret_')) storage.Authorization = 'Bearer ' + secret;
  const base = endpoint + '/storage/v1';
  const prefix = 'topic-files/' + (evening ? 'eve_' : 'day_') + room + '/';
  const id = form.get('download');
  if (id) {
    const check = await rpc('download', { id });
    if (!check.ok) return fail(403);
    const fid = await check.json();
    if (!uuid.test(fid)) return fail(404);
    const res = await serviceFetch(base + '/object/authenticated/' + prefix + fid, { headers: storage });
    if (!res.ok) return fail(404);
    return new Response(res.body, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  }
  const file = form.get('file');
  if (!file?.size || file.size > limit) return fail(413);
  const name = file.name.replace(/[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '_').trim();
  if (!name || name.length > 180) return fail(400, 'filename');
  const check = await rpc(creating ? 'create_file_check' : 'file_check', {});
  if (!check.ok) return fail(403, (await check.json()).message);
  if (!await writesAllowed(env)) return fail(503)
  const bucket = await serviceFetch(base + '/bucket/topic-files', { headers: storage });
  if (!bucket.ok) {
    const created = await serviceFetch(base + '/bucket', {
      method: 'POST',
      headers: { ...storage, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'topic-files', name: 'topic-files', public: false, file_size_limit: limit }),
    });
    if (!created.ok) return fail(503);
  } else if ((await bucket.json()).public !== false) return fail(503);
  const fid = crypto.randomUUID();
  const obj = base + '/object/' + prefix + fid;
  const upload = await serviceFetch(obj, {
    method: 'POST',
    headers: { ...storage, 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (!upload.ok) return fail(503);
  const posted = await rpc(creating ? 'create' : 'post', {
    ...(creating
      ? {
          subject: form.get('subject'),
          title: form.get('title'),
          description: form.get('description'),
          locked: form.get('locked') === 'true',
          days: form.get('days'),
        }
      : {}),
    body: form.get('body') || name,
    kind: form.get('kind'),
    parent: form.get('parent'),
    material: form.get('material'),
    file_key: fid,
    file_name: name,
  });
  if (!posted.ok) {
    if (posted.status < 500) await serviceFetch(obj, { method: 'DELETE', headers: storage });
    return fail(400, (await posted.json()).message);
  }
  return Response.json({ success: true, room });
}
