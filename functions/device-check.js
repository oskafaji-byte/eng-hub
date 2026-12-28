// Fixed synthetic payload only. No storage, authentication or request logging.
export async function onRequest({request}) {
  const headers = {'Cache-Control':'no-store','Content-Type':'text/plain'}
  const reply = (status, body='') => new Response(body,{status,headers})
  if(request.method !== 'POST') return reply(405)
  if(request.headers.get('Origin') !== new URL(request.url).origin) return reply(403)
  if(request.headers.get('Content-Length') !== '1024' ||
     request.headers.get('Content-Type') !== 'application/octet-stream') return reply(400)
  const bytes = new Uint8Array(await request.arrayBuffer())
  return bytes.length === 1024 && bytes.every(n=>n===42) ? reply(200,'ok') : reply(400)
}
