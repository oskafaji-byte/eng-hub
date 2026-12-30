import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequest} from '../functions/api/accounts.js'
test('mock staff provisioning and permission boundaries',async t=>{
 const writes=[],audit=[]
 let rejectAudit=false
 const env={SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'local-test'}
 let caller='admin'
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   const path=new URL(url).pathname
   if(path==='/auth/v1/user')return Response.json({id:'caller',email:'staff@example.invalid',app_metadata:{enghub_role:caller}})
   if(path==='/auth/v1/token')return Response.json({access_token:'mock',refresh_token:'mock',expires_in:3600,token_type:'bearer',user:{id:'caller',app_metadata:{enghub_role:caller}}})
   if(path==='/auth/v1/logout')return new Response(null,{status:204})
   if(path==='/rest/v1/enghub_admin_activity'){
     if(rejectAudit)return Response.json({message:'unavailable'},{status:503})
     audit.push(JSON.parse(init.body))
     return new Response(null,{status:201})
   }
   assert.equal(path,'/auth/v1/admin/users')
   assert.equal(init.method,'POST')
   const body=JSON.parse(init.body)
   writes.push(body)
   return Response.json({id:'fixture',app_metadata:body.app_metadata})
 })
 const missing=await onRequest({env,request:new Request('https://example.invalid/api/accounts',{method:'POST',headers:{Authorization:'Bearer fixture'},body:'{}'})})
 assert.equal(missing.status,400)
 const create=(role,period,teacherReports=false,planning=true)=>onRequest({env,request:new Request('https://example.invalid/api/accounts',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({currentPassword:crypto.randomUUID(),name:'تجربة',username:'test٨٠',role,stage:2,period,grants:[...(teacherReports?['teacher_stage_reports']:[]),'publish_announcements','edit_announcements','delete_announcements',...(planning?['manage_schedule','manage_seats']:[]),'copy_courses','host_quiz','edit_study_exercises','moderate_stage_discussions'],password:crypto.randomUUID()})})})
 for(const p of ['morning','evening']){
   const response=await create('chapter_representative',p)
   assert.equal(response.status,200)
   const result=await response.json()
   assert.equal(result.period,p)
   assert.equal(result.username,'test80')
   assert.equal(result.permissions.length,9)
   assert.ok(!('password' in result))
 }
 assert.equal((await create('chapter_representative','other')).status,400)
 assert.equal((await create('admin','morning')).status,400)
 const teacher=await create('teacher',null)
 assert.equal(teacher.status,200)
 const grants=(await teacher.json()).permissions
 assert.ok(grants.includes('manage_schedule') && grants.includes('manage_seats'))
 assert.ok(!grants.includes('moderate_stage_discussions')&&!grants.includes('teacher_stage_reports')&&!grants.includes('edit_study_exercises'))
 const approved=await create('teacher',null,true)
 assert.ok((await approved.json()).permissions.includes('teacher_stage_reports'))
 const rep=await create('chapter_representative','morning',true)
 assert.ok(!(await rep.json()).permissions.includes('teacher_stage_reports'))
 const disabled=await create('teacher',null,false,false)
 assert.deepEqual((await disabled.json()).permissions.filter(p=>p.startsWith('manage_')),[])
 assert.equal(audit.length,2*writes.length)
 assert.equal(audit[0].action,'CREATE_REQUEST')
 assert.equal(audit[1].action,'CREATE_ACCEPTED')
 assert.deepEqual(audit[0].changes.operation,audit[1].changes.operation)
 assert.doesNotMatch(JSON.stringify(audit),/password|تجربة|test80/)
 rejectAudit=true
 assert.equal((await create('teacher',null)).status,503)
 caller='teacher'
 assert.equal((await create('teacher',null)).status,403)
 assert.equal(writes.length,6)
})
