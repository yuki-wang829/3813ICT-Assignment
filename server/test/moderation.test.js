import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {connectDatabase} from '../src/database.js';
import {migrateJson} from '../src/migration.js';
import {createApp} from '../src/app.js';
let db,client,server,port,root,member,manager;
async function call(path,method='GET',body,token=member) {
 const res=await fetch(`http://127.0.0.1:${port}/api${path}`,{method,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await res.text();let data;try {data=JSON.parse(text);} catch {data={message:text};}
 return {status:res.status,body:data};
}
before(async()=>{
 process.env.MONGODB_DB=`yuxinchat_test_${randomUUID().replaceAll('-','')}`;
 ({db,client}=await connectDatabase());
 await migrateJson(db,fileURLToPath(new URL('../data',import.meta.url)));
 await db.collection('users').updateMany({},{$set:{age:25}});
 server=createApp(db).listen(0,'127.0.0.1');await once(server,'listening');port=server.address().port;
 root=(await call('/login','POST',{username:'yuxin',password:'yuxin666'})).body.token;
 member=(await call('/login','POST',{username:'user1',password:'user123'})).body.token;
 manager=(await call('/login','POST',{username:'groupadmin',password:'group123'})).body.token;
});
after(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.dropDatabase();if(client)await client.close();});

async function register(username) {
 const body={username,displayName:username,email:username+'@example.com',password:'TestPass123',age:25};
 const created=await call('/register','POST',body);
 assert.equal(created.status,201);
 return {...created.body,token:(await call('/login','POST',body)).body.token};
}
test('reports need independent review; group bans are permanent and do not delete accounts',async()=>{
 const target=await register('reported');
 await db.collection('groups').updateOne({id:1},{$addToSet:{members:'reported'},$set:{admins:['groupadmin','user1']}});
 const report=await call('/requests','POST',{type:'group-ban',groupId:1,target:'reported',reason:'Repeated harassment'});
 assert.equal(report.status,201);
 assert.equal((await call('/requests','POST',{type:'group-ban',groupId:1,target:'reported',reason:'Again'})).status,409);
 assert.equal((await call(`/requests/${report.body.id}`,'PUT',{action:'approve'})).status,403);
 assert.equal((await call(`/requests/${report.body.id}`,'PUT',{action:'approve'},target.token)).status,403);
 assert.equal((await call(`/requests/${report.body.id}`,'PUT',{action:'approve'},manager)).status,200);
 assert.equal((await call('/groups/1/requests','POST',{},target.token)).status,403);
 assert.ok(await db.collection('users').findOne({id:target.id}));
 assert.ok(!(await db.collection('groups').findOne({id:1})).members.includes('reported'));
 assert.equal((await call('/requests?scope=mine','GET',undefined,target.token)).body.items.length,0);
});
test('system bans require Super Admin, block email reuse and revoke sessions while retaining reports',async()=>{
 const target=await register('systemtarget');
 const report=(await call('/requests','POST',{type:'system-ban',target:'systemtarget',reason:'System abuse'})).body;
 assert.equal((await call(`/requests/${report.id}`,'PUT',{action:'approve'},manager)).status,403);
 assert.equal((await call(`/requests/${report.id}`,'PUT',{action:'approve'},root)).status,200);
 assert.equal((await call('/me','GET',undefined,target.token)).status,401);
 assert.equal(await db.collection('users').findOne({id:target.id}),null);
 assert.equal((await call('/register','POST',{username:'anothername',displayName:'Another',email:'SYSTEMTARGET@EXAMPLE.COM',password:'TestPass123',age:25})).status,403);
 assert.equal((await call('/requests?scope=mine')).body.items.find(r=>r.id===report.id).status,'approved');
 assert.equal((await call('/requests?scope=mine')).body.items.find(r=>r.id===report.id).targetEmail,undefined);
});
test('reports validate reasons, protect administrators, and allow rejection with an explanation',async()=>{
 assert.equal((await call('/requests','POST',{type:'system-ban',target:'yuxin',reason:'No'})).status,403);
 assert.equal((await call('/requests','POST',{type:'system-ban',target:'user1',reason:'No'})).status,403);
 assert.equal((await call('/requests','POST',{type:'system-ban',target:'groupadmin',reason:' '})).status,400);
 const report=(await call('/requests','POST',{type:'system-ban',target:'groupadmin',reason:'Review admin conduct'})).body;
 assert.equal((await call(`/requests/${report.id}`,'PUT',{action:'approve'},root)).status,409);
 assert.equal((await call(`/requests/${report.id}`,'PUT',{action:'reject'},root)).status,400);
 const rejected=await call(`/requests/${report.id}`,'PUT',{action:'reject',reason:'Insufficient evidence'},root);
 assert.equal(rejected.status,200);assert.equal(rejected.body.reason,'Insufficient evidence');
 assert.ok(await db.collection('users').findOne({username:'groupadmin'}));
});

test('interrupted system-ban cleanup resumes from stored intent without restoring email eligibility',async()=>{
 const target=await register('resume-ban');
 const report=(await call('/requests','POST',{type:'system-ban',target:target.username,reason:'Recovery case'})).body;
 const stored=await db.collection('requests').findOne({targetId:target.id});
 await db.collection('requests').updateOne({_id:stored._id},{$set:{status:'processing',targetEmail:target.email,reviewedBy:'yuxin'}});
 await db.collection('bannedEmails').insertOne({_id:target.email,requestId:stored._id});
 assert.equal((await call('/me','GET',undefined,target.token)).status,401);
 await db.collection('users').deleteOne({id:target.id});
 assert.equal((await call(`/requests/${report.id}`,'PUT',{action:'approve'},root)).status,200);
 assert.equal(await db.collection('sessions').countDocuments({userId:target.id}),0);
 assert.equal((await call(`/requests/${report.id}`,'PUT',{action:'approve'},root)).status,409);
});

test('ban directories authorize scope, retain deleted identities and omit private report data',async()=>{
 assert.equal((await call('/bans/system')).status,403);
 assert.equal((await call('/bans/system','GET',undefined,manager)).status,403);
 const system=await call('/bans/system','GET',undefined,root);
 assert.equal(system.status,200);
 const record=system.body.items.find(x=>x.username==='systemtarget');
 assert.ok(record);assert.equal(record.displayName,'systemtarget');
 for(const item of system.body.items)for(const key of ['email','targetEmail','age','password','reason','details'])assert.equal(item[key],undefined);
 assert.equal((await call('/groups/1/bans','GET',undefined,root)).status,403);
 const group=await call('/groups/1/bans','GET',undefined,manager);
 assert.equal(group.status,200);assert.ok(group.body.items.some(x=>x.username==='reported'));
 await db.collection('users').deleteOne({username:'reported'});
 assert.ok((await call('/groups/1/bans','GET',undefined,manager)).body.items.some(x=>x.username==='reported'));
 assert.equal((await call('/groups/3/bans','GET',undefined,manager)).status,403);
 assert.equal((await call('/bans/system?before=bad','GET',undefined,root)).status,400);
 assert.equal((await call('/groups/1/bans?before=bad!','GET',undefined,manager)).status,400);
});

test('ban directory pages do not overlap and group records exclude unrelated bans',async()=>{
 const {ObjectId}=await import('mongodb');
 await db.collection('requests').insertMany(Array.from({length:32},(_,i)=>({_id:new ObjectId(),type:'system-ban',status:'approved',targetId:900+i,details:{name:'banned'+i},reviewedAt:new Date(),reviewedBy:'yuxin'})));
 const first=(await call('/bans/system','GET',undefined,root)).body;
 assert.equal(first.items.length,30);assert.ok(first.nextCursor);
 const second=(await call('/bans/system?before='+first.nextCursor,'GET',undefined,root)).body;
 assert.ok(second.items.length>=2);assert.ok(second.items.every(x=>!first.items.some(y=>y.id===x.id)));
 const names=Array.from({length:32},(_,i)=>'ban'+String(i).padStart(3,'0'));
 await db.collection('groups').updateOne({id:1},{$set:{bannedUsers:names}});
 const a=(await call('/groups/1/bans','GET',undefined,manager)).body;
 const b=(await call('/groups/1/bans?before='+a.nextCursor,'GET',undefined,manager)).body;
 assert.equal(a.items.length,30);assert.equal(b.items.length,2);
 assert.deepEqual([...a.items,...b.items].map(x=>x.username),names);
});


test('group-admin reports reach Super Admin only after group assignment, never the reporter queue',async()=>{
 const target=await register('routing-target');
 const groupId=991;
 await db.collection('groups').insertOne({id:groupId,name:'Routing test',members:['groupadmin','yuxin',target.username],admins:['groupadmin'],bannedUsers:[],joinRequests:[],minimumAge:0});
 const report=await call('/requests','POST',{type:'group-ban',groupId,target:target.username,reason:'Disposable routing test'},manager);
 assert.equal(report.status,201);
 const id=report.body.id;
 const queue=async(token)=>(await call('/requests?scope=review','GET',undefined,token)).body.items;
 assert.ok(!(await queue(manager)).some(r=>r.id===id));
 assert.ok(!(await queue(root)).some(r=>r.id===id));
 assert.equal((await call(`/requests/${id}`,'PUT',{action:'approve'},root)).status,403);
 await db.collection('groups').updateOne({id:groupId},{$addToSet:{admins:'yuxin'}});
 assert.ok((await queue(root)).some(r=>r.id===id));
 assert.equal((await call(`/requests/${id}`,'PUT',{action:'approve'},manager)).status,403);
 assert.equal((await call(`/requests/${id}`,'PUT',{action:'approve'},root)).status,200);
 assert.ok(!(await queue(root)).some(r=>r.id===id));
 assert.equal((await call('/groups/'+groupId+'/requests','POST',{},target.token)).status,403);
 assert.ok((await call('/groups/'+groupId+'/bans','GET',undefined,root)).body.items.some(r=>r.username===target.username));
 assert.ok(await db.collection('users').findOne({username:target.username}));
});
