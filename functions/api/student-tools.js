import { serviceFetch } from '../../server/request-policy.js';
const path='__enghub/preferences/student-tools-v1.json';
const defaults={desk:true,downloads:true,topics:true,reader:true};
function reply(value,status=200){return Response.json(value,{status,headers:{'Cache-Control':'no-store'}})}
export async function onRequest({request,env}){
  const bucket=env.MATERIALS_BUCKET;
  if(!bucket)return reply({error:'Unavailable'},503);
  if(request.method==='GET'){
    const jwt=request.headers.get('Authorization'),ticket=request.headers.get('X-Study-Session');
    if(Date.now()>=Date.parse('2027-01-01T06:00:00Z')){
      if(!jwt&&!ticket)return reply({},403);
      const headers={apikey:env.VITE_SUPABASE_ANON_KEY||request.headers.get('apikey'),'Content-Type':'application/json'};
      if(jwt)headers.Authorization=jwt;
      else headers['x-study-session']=ticket;
      const response=await serviceFetch((env.SUPABASE_URL||env.VITE_SUPABASE_URL).replace(/\/+$/,'')+'/rest/v1/rpc/enghub_file_session',
        {method:'POST',headers,body:'{}',signal:AbortSignal.timeout(5000)});
      if(!response.ok||await response.json()!==true)return reply({},403);
    }
    const obj=await bucket.get(path);
    if(!obj)return reply({flags:defaults,version:''});
    const flags=await obj.json();
    return reply({flags:Object.fromEntries(Object.keys(defaults).map(k=>[k,flags[k]!==false])),version:jwt?obj.etag:''});
  }
  if(request.method!=='PUT')return reply({},405);
  const auth=request.headers.get('Authorization')||'';
  if(!/^Bearer \S+$/.test(auth))return reply({},401);
  const endpoint=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
  if(!endpoint||!env.SUPABASE_SERVICE_ROLE_KEY)return reply({},503);
  const res=await serviceFetch(endpoint.replace(/\/+$/,'')+'/auth/v1/user',{headers:{Authorization:auth,apikey:env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(8000)});
  if(!res.ok)return reply({},403);
  const {app_metadata:meta}=await res.json();
  if(meta?.enghub_role!=='admin'||meta.enghub_temporary_password)return reply({},403);
  const input=await request.json().catch(()=>null);
  if(typeof input?.version!=='string'||input.version.length>128||Object.keys(defaults).some(k=>typeof input.flags?.[k]!=='boolean'))return reply({},400);
  const flags=Object.fromEntries(Object.keys(defaults).map(k=>[k,input.flags[k]]));
  const obj=await bucket.put(path,JSON.stringify(flags),{onlyIf:input.version?{etagMatches:input.version}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
  return obj?reply({flags,version:obj.etag}):reply({},409);
}
