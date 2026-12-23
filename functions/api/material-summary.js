import { serviceFetch } from '../../server/request-policy.js';
import { createClient } from '@supabase/supabase-js';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function onRequestDelete({ request, env }) {
  const reply = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  if (!url || !env.SUPABASE_SERVICE_ROLE_KEY) return reply({ error: 'Service unavailable' }, 503);

  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply({ error: 'Sign-in required' }, 401);

  const client = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
    global: { fetch: serviceFetch }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return reply({ error: 'Sign-in required' }, 401);
  if (data.user.app_metadata.enghub_role !== 'admin') return reply({ error: 'Access denied' }, 403);

  const payload = await request.json().catch(() => null);
  if (typeof payload?.materialId !== 'string' || !uuid.test(payload.materialId)) {
    return reply({ error: 'Invalid material' }, 400);
  }

  const { error: updateError } = await client.from(request.headers.get('X-EngHub-Period')==='evening'?'eve_materials':'materials')
    .update({ ai_summary: null })
    .eq('id', payload.materialId);
  if (updateError) return reply({ error: 'Could not delete summary' }, 502);
  return reply({ ok: true }, 200);
}
