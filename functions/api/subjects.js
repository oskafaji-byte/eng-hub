const encoder = new TextEncoder();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const textFields = { code: 64, nameAr: 240, nameEn: 240 };

function result(error, status) {
  return Response.json(error ? { error } : { ok: true }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return result('Method not allowed.', 405);
  if (!env.R2_UPLOAD_PASSPHRASE) return result('Subject administration is unavailable.', 503);

  const [expected, received] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(`Bearer ${env.R2_UPLOAD_PASSPHRASE}`)),
    crypto.subtle.digest('SHA-256', encoder.encode(request.headers.get('Authorization') ?? '')),
  ]);
  if (!crypto.subtle.timingSafeEqual(expected, received)) return result('Incorrect administration passphrase.', 401);

  const length = Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(length) || length < 1 || length > 4096) return result('Invalid request size.', 400);
  const { action, id, details } = (await request.json().catch(() => null)) ?? {};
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
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;

  let path = 'subjects';
  let method = 'POST';
  let body;
  if (action === 'delete') {
    path = 'rpc/delete_empty_subject';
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

  try {
    const response = await fetch(`${endpoint.replace(/\/+$/, '')}/rest/v1/${path}`, {
      method,
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) return result(null, 200);
    const error = await response.json().catch(() => null);
    if (error?.code === '23503' && action === 'delete') return result('The subject still contains lectures.', 409);
    if (response.status === 406 && action === 'edit') return result('Subject not found.', 404);
    return result('The database could not save the subject change.', 502);
  } catch {
    return result('The database is unavailable.', 502);
  }
}
