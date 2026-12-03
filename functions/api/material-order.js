const encoder = new TextEncoder();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const sortModes = new Set(['manual', 'newest', 'oldest', 'largest', 'smallest', 'az', 'za']);

async function signOrder(secret, subjectId, order) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([subjectId, order])));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequest({ request, env }) {
  const bucket = env.MATERIALS_BUCKET;
  if (!bucket || !env.R2_SECRET_ACCESS_KEY) return json({ error: 'Material order storage is unavailable.' }, 503);

  if (request.method === 'GET') {
    const subjectId = new URL(request.url).searchParams.get('subjectId');
    if (!uuid.test(subjectId ?? '')) return json({ error: 'Invalid subject.' }, 400);
    const id = subjectId.toLowerCase();
    const object = await bucket.get(`__enghub/material-order/${id}.json`);
    const record = object ? await object.json().catch(() => null) : null;
    if (!record?.order || typeof record.signature !== 'string') return json(null);
    const signature = await signOrder(env.R2_SECRET_ACCESS_KEY, id, record.order);
    const valid = record.signature.length === signature.length &&
      crypto.subtle.timingSafeEqual(encoder.encode(record.signature), encoder.encode(signature));
    return json(valid ? record.order : null);
  }

  if (request.method !== 'PUT') return json({ error: 'Method not allowed.' }, 405);
  if (!env.R2_UPLOAD_PASSPHRASE) return json({ error: 'Material order authorization is unavailable.' }, 503);
  const [expected, actual] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(`Bearer ${env.R2_UPLOAD_PASSPHRASE}`)),
    crypto.subtle.digest('SHA-256', encoder.encode(request.headers.get('Authorization') ?? '')),
  ]);
  if (!crypto.subtle.timingSafeEqual(expected, actual)) return json({ error: 'Incorrect administration passphrase.' }, 401);

  const length = Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(length) || length < 1 || length > 200000) return json({ error: 'Invalid order size.' }, 400);
  const { subjectId, sort, ids } = (await request.json().catch(() => null)) ?? {};
  if (typeof subjectId !== 'string' || !uuid.test(subjectId) || !sortModes.has(sort) ||
      !Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !uuid.test(id))) {
    return json({ error: 'Invalid material order.' }, 400);
  }

  const order = { sort, ids: [...new Set(ids)] };
  const id = subjectId.toLowerCase();
  const signature = await signOrder(env.R2_SECRET_ACCESS_KEY, id, order);
  await bucket.put(`__enghub/material-order/${id}.json`, JSON.stringify({ order, signature }), {
    httpMetadata: { contentType: 'application/json' },
  });
  return json(order);
}
