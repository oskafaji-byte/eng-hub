import {serviceFetch} from './request-policy.js'

export async function writesAllowed(env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY
  const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
  if (!base || !key) return false
  const headers = {apikey:key, 'Content-Type':'application/json'}
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key
  try {
    const response = await serviceFetch(base + '/rest/v1/rpc/enghub_emergency_active', {
      method:'POST', headers, body:'{}', signal:AbortSignal.timeout(5000)
    })
    return response.ok && (await response.json()) === false
  } catch {
    return false
  }
}
