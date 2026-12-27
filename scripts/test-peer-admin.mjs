import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {usernameEmail,normalizeLogin} from '../src/lib/accountIdentity.js'
const source=readFileSync('functions/api/accounts.js','utf8').replace(/^import .*$/gm,'').replace('export async function onRequest','async function onRequest')
test('two equal administrators, isolated credentials, no peer edit or reset',async()=>{
 const owner={id:'owner',email:'test@example.invalid',app_metadata:{enghub_role:'admin',enghub_stage:1,enghub_name:'A'}}
 const users=[owner],events=[]
 let current=owner
 const admin={
   listUsers:async()=>({data:{users}}),
   getUserById:async id=>({data:{user:users.find(u=>u.id===id)}}),
   createUser:async attrs=>{const user={id:attrs.id,app_metadata:attrs.app_metadata,email:attrs.email};users.push(user);return {data:{user}}}
 }
 const auth={admin,getUser:async()=>({data:{user:current}}),signInWithPassword:async({password})=>({data:{user:current,session:password==='fictional123'}}),signOut:async()=>{}}
 const handler=Function('createClient','serviceFetch','usernameEmail','normalizeLogin',source+';return onRequest')(()=>({auth,from:()=>({insert:async event=>{events.push(event);return {}}})}),fetch,usernameEmail,normalizeLogin)
 const run=body=>handler({env:{SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'dummy'},request:new Request('https://example.invalid/api/accounts',{method:'POST',headers:{Authorization:'Bearer dummy'},body:JSON.stringify(body)})})
 const payload={action:'createPeerAdmin',username:'peer',password:'different12345',currentPassword:'fictional123',name:'B'}
 current={app_metadata:{enghub_role:'teacher'}}
 assert.equal((await run(payload)).status,403)
 current=owner
 assert.equal((await run({...payload,currentPassword:'wrongpass'})).status,403)
 assert.equal((await run({...payload,id:'override'})).status,400)
 assert.equal((await run(payload)).status,200)
 const peer=users[1]
 assert.equal(peer.app_metadata.enghub_role,'admin')
 assert.equal(peer.app_metadata.enghub_stage,1)
 assert.equal((await run({action:'resetStaffPassword',id:peer.id})).status,404)
 assert.equal((await run({...payload,action:'save',id:peer.id,role:'teacher',grants:[],stage:1})).status,404)
 current=peer
 assert.equal((await run(payload)).status,409)
 assert.equal((await (await run({action:'adminRoster'})).json())[1].self,true)
 assert.equal(users.length,2)
 assert.deepEqual(events.map(e=>e.action),['CREATE_REQUEST','CREATED'])
 assert.doesNotMatch(JSON.stringify(events),/fictional|different/)
})
