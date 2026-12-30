import {allowed, authorization, db} from './notice-push.js'

// Per-isolate hints only. Never write the network address or file names to storage.
const traffic = new Map()
export function elevated(kind, network, file, now = Date.now()) {
  if (!network) return false
  const key = kind === 'JOIN_SURGE' ? kind : kind + network
  let window = traffic.get(key)
  if (!window || window.until <= now) {
    if (traffic.size >= 2048) traffic.delete(traffic.keys().next().value)
    window = {until:now + 300000, files:new Set(), count:0, reported:false}
    traffic.set(key,window)
  }
  if (window.reported) return false
  if (file) window.files.add(file)
  window.count++
  const report = kind === 'FILE_SURGE' ? window.files.size >= 20 :
    window.count >= (kind === 'INVITE_SURGE' ? 10 : 30)
  window.reported = report
  return report
}

export async function securitySignal(env, kind) {
  try {
    const rows = await db(env,'rpc/enghub_security_signal',{kind_in:kind})
    const tokens = new Map()
    await Promise.allSettled(rows.map(async ({dest}) => {
      if (!allowed(dest)) return
      const origin = new URL(dest).origin
      if (!tokens.has(origin)) tokens.set(origin,authorization(env,origin))
      const response = await fetch(dest,{
        method:'POST',redirect:'manual',signal:AbortSignal.timeout(5000),
        headers:{Authorization:await tokens.get(origin),TTL:'600',Urgency:'high'}
      })
      await response.body?.cancel()
      if (!response.ok) console.warn('Security notification delivery failed',response.status)
    }))
  } catch { console.warn('Security notification unavailable') }
}
