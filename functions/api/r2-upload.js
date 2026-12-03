const encoder = new TextEncoder();
const maxBytes = 512 * 1024 * 1024;
const filePathPattern = /^\d+-[a-z0-9]{1,6}-[a-zA-Z0-9_-]{1,40}\.[a-z0-9]{1,12}$/;
const hex = (bytes) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
const digest = (value) => crypto.subtle.digest('SHA-256', encoder.encode(value));

async function hmac(key, value) {
  const imported = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', imported, encoder.encode(value));
}

async function signUpload(env, key, size, contentType) {
  const host = `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const path = `/${env.R2_BUCKET_NAME}/${key}`;
  const timestamp = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = timestamp.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const signedHeaders = 'content-length;content-type;host';
  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${env.R2_ACCESS_KEY_ID}/${scope}`,
    'X-Amz-Date': timestamp,
    'X-Amz-Expires': '900',
    'X-Amz-SignedHeaders': signedHeaders,
  }).toString();
  const headers = `content-length:${size}\ncontent-type:${contentType}\nhost:${host}\n`;
  const canonical = ['PUT', path, query, headers, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', timestamp, scope, hex(await digest(canonical))].join('\n');
  const dateKey = await hmac(encoder.encode(`AWS4${env.R2_SECRET_ACCESS_KEY}`), day);
  const regionKey = await hmac(dateKey, 'auto');
  const serviceKey = await hmac(regionKey, 's3');
  const signingKey = await hmac(serviceKey, 'aws4_request');
  const signature = hex(await hmac(signingKey, toSign));
  return `https://${host}${path}?${query}&X-Amz-Signature=${signature}`;
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequest({ request, env }) {
  if (!['POST', 'DELETE'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
  if (!env.R2_UPLOAD_PASSPHRASE) return json({ error: 'R2 direct upload is not configured.' }, 503);
  const [expected, actual] = await Promise.all([
    digest(`Bearer ${env.R2_UPLOAD_PASSPHRASE}`),
    digest(request.headers.get('Authorization') ?? ''),
  ]);
  if (!crypto.subtle.timingSafeEqual(expected, actual)) return json({ error: 'Invalid large file upload passphrase.' }, 401);

  const length = Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(length) || length < 1 || length > 2048) return json({ error: 'Invalid request size.' }, 400);
  const body = await request.json().catch(() => null);
  if (request.method === 'DELETE') {
    if (typeof body?.key !== 'string' || !body.key.startsWith('direct-upload-') ||
        !filePathPattern.test(body.key.slice('direct-upload-'.length))) {
      return json({ error: 'Invalid file key.' }, 400);
    }
    if (!env.MATERIALS_BUCKET) return json({ error: 'R2 bucket binding is not configured.' }, 503);
    await env.MATERIALS_BUCKET.delete(body.key);
    return json({ deleted: true });
  }

  if (!/^[a-f0-9]{32}$/.test(env.R2_ACCOUNT_ID ?? '') ||
      !/^[a-z0-9][a-z0-9-]+$/.test(env.R2_BUCKET_NAME ?? '') ||
      !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY || !env.R2_PUBLIC_BASE_URL) {
    return json({ error: 'R2 direct upload is not configured.' }, 503);
  }
  const { size, contentType, filePath } = body ?? {};
  if (!Number.isInteger(size) || size <= 0 || size > maxBytes) {
    return json({ error: 'The maximum direct upload size is 512 MiB.' }, 400);
  }
  if (typeof filePath !== 'string' || !filePathPattern.test(filePath) ||
      typeof contentType !== 'string' || !/^[\w.+-]+\/[\w.+-]+$/.test(contentType)) {
    return json({ error: 'Invalid filename or content type.' }, 400);
  }

  const key = `direct-upload-${filePath}`;
  return json({
    uploadUrl: await signUpload(env, key, size, contentType),
    publicUrl: `${env.R2_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${key}`,
  });
}
