// Explicit opt-in. Never send the IP or precise coordinates to the client.
import { serviceFetch } from '../server/request-policy.js';
export async function onRequestPost({ request, env }) {
  const auth=request.headers.get('Authorization')||'';
  const deny=()=>new Response(null,{status:403,headers:{'Cache-Control':'no-store'}});
  if(!/^Bearer \S+$/.test(auth))return deny();
  const endpoint=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
  const res=await serviceFetch(endpoint.replace(/\/+$/,'')+'/auth/v1/user',{headers:{Authorization:auth,apikey:env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(4000)});
  if(!res.ok)return deny();
  const meta=(await res.json()).app_metadata;
  if(!meta?.enghub_role||meta.enghub_temporary_password)return deny();
  const { city, region, country } = request.cf || {};
  const place = [
    ...new Set([city, region, country].filter((x) => typeof x === 'string' && x && x !== 'XX' && x !== 'T1')),
  ]
    .join(', ')
    .slice(0, 120);
  return Response.json({ place: place || null }, { headers: { 'Cache-Control': 'private, no-store' } });
}
