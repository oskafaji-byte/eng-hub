import { serviceFetch } from '../../server/request-policy.js';
import { createClient } from '@supabase/supabase-js';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const reply = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequest({ request, env }) {
  if (!['GET', 'POST'].includes(request.method)) return reply({ error: 'Method not allowed' }, 405);
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  if (!env.AI_SUMMARY_WORKER || !supabaseUrl || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return reply({ error: 'Background summaries are unavailable' }, 503);
  }
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply({ error: 'Sign-in required' }, 401);

  const db = createClient(supabaseUrl, env.SUPABASE_SERVICE_ROLE_KEY, {
    global: { fetch: serviceFetch }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) return reply({ error: 'Sign-in required' }, 401);

  const workerUrl = new URL('https://eng-hub-ai-summary.internal/');
  if (request.method === 'GET') {
    const requestId = new URL(request.url).searchParams.get('id');
    if (typeof requestId !== 'string' || !uuid.test(requestId)) return reply({ error: 'Invalid job' }, 400);
    workerUrl.searchParams.set('jobId', `${data.user.id}:${requestId}`);
    return env.AI_SUMMARY_WORKER.fetch(workerUrl);
  }

  const payload = await request.json().catch(() => null);
  const { materialId, requestId, lang } = payload ?? {};
  if (typeof materialId !== 'string' || !uuid.test(materialId) ||
      typeof requestId !== 'string' || !uuid.test(requestId) || !['ar', 'en'].includes(lang)) {
    return reply({ error: 'Invalid summary job' }, 400);
  }

  return env.AI_SUMMARY_WORKER.fetch(workerUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ evening:request.headers.get('X-EngHub-Period')==='evening',materialId, lang, jobId: `${data.user.id}:${requestId}` }),
  });
}
