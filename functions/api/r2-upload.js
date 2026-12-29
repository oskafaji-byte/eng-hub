import {matchesLecture,verifyLarge} from '../../server/lecture-format.js'
import {serviceFetch} from '../../server/request-policy.js'
const allowedFile=/\.(pdf|docx?|dotx|pptx?|xlsx?|odt|odp|ods|txt|md|csv|png|jpe?g|gif|webp|avif|bmp|heic|heif|tiff?)$/i
const counts=new Map()
function allow(actor){
  if(counts.size>2048)counts.clear()
  let record=counts.get(actor)
  if(!record||Date.now()>=record.until){record={n:0,until:Date.now()+60000};counts.set(actor,record)}
  return ++record.n<=30
}
async function soleReference(env,key,id,evening){
  if(!env.R2_PUBLIC_BASE_URL||!/^\w{8}(-\w{4}){3}-\w{12}$/.test(id))return false
  const token=env.SUPABASE_SERVICE_ROLE_KEY
  const headers={apikey:token,...(token.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+token})}
  const file=env.R2_PUBLIC_BASE_URL.replace(/\/+$/,'')+'/'+key
  for(const table of ['materials','eve_materials']){
    const url=new URL('/rest/v1/'+table,env.SUPABASE_URL||env.VITE_SUPABASE_URL)
    url.search=new URLSearchParams({select:'id,tags,file_url',file_url:'like.*'+key+'*',limit:'2'})
    const res=await serviceFetch(url,{headers})
    if(!res.ok)return false
    const rows=await res.json()
    if((table==='eve_materials')!==evening){if(rows.length)return false;continue}
    if(rows.length!==1||rows[0].id!==id||rows[0].file_url!==file||
       !rows[0].tags?.some(t=>/^__enghub_trash_v1:\d{13}$/.test(t)&&Number(t.split(':')[1])<=Date.now()-30*86400000))return false
  }
  return true
}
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
  const signedHeaders = 'content-length;content-type;host;if-none-match';
  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${env.R2_ACCESS_KEY_ID}/${scope}`,
    'X-Amz-Date': timestamp,
    'X-Amz-Expires': '900',
    'X-Amz-SignedHeaders': signedHeaders,
  }).toString();
  const headers = `content-length:${size}\ncontent-type:${contentType}\nhost:${host}\nif-none-match:*\n`;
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

export async function onRequest({ request, env, data }) {
  if (!['POST', 'DELETE'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
  // The API middleware verifies the admin session before setting this actor.
  if(!data?.verifiedFileAdmin)return json({},403)
  if(!allow(data.verifiedFileAdmin))return json({},429)
  const base=(env.R2_PUBLIC_BASE_URL||'').replace(/\/+$/,'')
  if(request.method==='POST'&&request.headers.has('X-Material-Path')){
    const name=request.headers.get('X-Material-Path')
    const size=Number(request.headers.get('Content-Length'))
    if(!filePathPattern.test(name)||!allowedFile.test(name)||!request.body||!(size>0&&size<=45*1024*1024))return json({},400)
    if(!base||!env.MATERIALS_BUCKET)return json({},503)
    const key=name.replace(/^\d+-[a-z0-9]+-/,Date.now()+'-'+crypto.randomUUID().slice(0,6)+'-')
    const types={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'}
    const ext=key.split('.').pop().toLowerCase()
    const bytes=await request.arrayBuffer()
    const prefix=new Uint8Array(bytes,0,Math.min(1024,bytes.byteLength))
    if(bytes.byteLength!==size||!matchesLecture(name,prefix))return json({},400)
    const stored=await env.MATERIALS_BUCKET.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:types[ext]||'application/octet-stream'}})
    if(!stored)return json({},409)
    console.info('material-upload',{actor:data.verifiedFileAdmin,size})
    return json({url:base+'/'+key})
  }
  const smallDelete=request.method==='DELETE'&&request.headers.get('X-Legacy-File')==='1'
  if(!smallDelete){
  if (!env.R2_UPLOAD_PASSPHRASE) return json({ error: 'R2 direct upload is not configured.' }, 503);
  const [expected, actual] = await Promise.all([
    digest(`Bearer ${env.R2_UPLOAD_PASSPHRASE}`),
    digest(request.headers.get('Authorization') ?? ''),
  ]);
  if (!crypto.subtle.timingSafeEqual(expected, actual)) return json({ error: 'Invalid large file upload passphrase.' }, 401);

  }
  const length = Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(length) || length < 1 || length > 2048) return json({ error: 'Invalid request size.' }, 400);
  const body = await request.json().catch(() => null);
  if (request.method === 'DELETE') {
    if (typeof body?.key !== 'string' || body.key.startsWith('direct-upload-')===smallDelete ||
        !filePathPattern.test(smallDelete?body.key:body.key.slice('direct-upload-'.length))) {
      return json({ error: 'Invalid file key.' }, 400);
    }
    if (!env.MATERIALS_BUCKET) return json({ error: 'R2 bucket binding is not configured.' }, 503);
    if(!await soleReference(env,body.key,body.id,request.headers.get('X-EngHub-Period')==='evening'))return json({},409)
    await env.MATERIALS_BUCKET.delete(body.key);
    console.info('material-delete',{actor:data.verifiedFileAdmin,id:body.id})
    return json({ deleted: true });
  }

  if(body?.action==='verify'){
    const key=body.key
    if(typeof key!=='string'||!key.startsWith('direct-upload-')||
       !filePathPattern.test(key.slice('direct-upload-'.length))||!base)return json({},400)
    if(!await verifyLarge(env.MATERIALS_BUCKET,key,body.size))return json({error:'File verification failed'},422)
    console.info('large-material-verified',{actor:data.verifiedFileAdmin,size:body.size})
    return json({url:base+'/'+key})
  }
  if (!/^[a-f0-9]{32}$/.test(env.R2_ACCOUNT_ID ?? '') ||
      !/^[a-z0-9][a-z0-9-]+$/.test(env.R2_BUCKET_NAME ?? '') ||
      !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY || !env.R2_PUBLIC_BASE_URL) {
    return json({ error: 'R2 direct upload is not configured.' }, 503);
  }
  const { size, contentType, filePath } = body ?? {};
  if (!Number.isInteger(size) || size <= 45*1024*1024 || size > maxBytes) {
    return json({ error: 'The maximum direct upload size is 512 MiB.' }, 400);
  }
  if (typeof filePath !== 'string' || !filePathPattern.test(filePath) || !allowedFile.test(filePath) || /^(text\/html|application\/javascript|image\/svg)/i.test(contentType) ||
      typeof contentType !== 'string' || !/^[\w.+-]+\/[\w.+-]+$/.test(contentType)) {
    return json({ error: 'Invalid filename or content type.' }, 400);
  }

  const key = 'direct-upload-'+filePath.replace(/^\d+-[a-z0-9]+-/,Date.now()+'-'+crypto.randomUUID().slice(0,6)+'-');
  return json({
    key,
    uploadUrl: await signUpload(env, key, size, contentType),
    publicUrl: `${env.R2_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${key}`,
  });
}
