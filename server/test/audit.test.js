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

test('audit is Super Admin only and logs successful operations without credentials or forged actor',async()=>{
 assert.equal((await call('/audit','GET',undefined,member)).status,403);
 assert.equal((await call('/audit','GET',undefined,manager)).status,403);
 assert.equal((await call('/audit','GET',undefined,'invalid')).status,401);
 const payload={username:'audituser',displayName:'Audit',email:'audituser@example.com',password:'PrivatePass123',age:25,actor:'forged'};
 assert.equal((await call('/register','POST',payload)).status,201);
 const logs=(await call('/audit?type=account.register','GET',undefined,root)).body.items;
 assert.equal(logs[0].actor,'audituser');
 const text=JSON.stringify(logs);
 for(const secret of ['PrivatePass123','audituser@example.com','forged',root])assert.ok(!text.includes(secret));
 assert.equal((await call('/audit','POST',{},root)).status,404);
 const before=await db.collection('auditLogs').countDocuments({type:'account.register'});
 await call('/register','POST',payload);
 assert.equal(await db.collection('auditLogs').countDocuments({type:'account.register'}),before);
});
test('audit preserves exact date ordering and keyset pagination within type and UTC date filters',async()=>{
 await db.collection('auditLogs').insertMany(Array.from({length:35},(_,i)=>({type:'profile.age',actor:'fixture',resource:String(i),occurredAt:new Date('2020-01-02T12:00:00Z')})));
 await db.collection('auditLogs').insertOne({type:'profile.age',actor:'outside',occurredAt:new Date('2020-01-03T00:00:00Z')});
 const path='/audit?type=profile.age&from=2020-01-02&to=2020-01-02';
 const first=(await call(path,'GET',undefined,root)).body;
 assert.equal(first.items.length,30);assert.ok(first.nextCursor);
 const second=(await call(path+'&before='+encodeURIComponent(first.nextCursor),'GET',undefined,root)).body;
 assert.equal(second.items.length,5);assert.equal(second.nextCursor,null);
 assert.equal(new Set([...first.items,...second.items].map(r=>r.id)).size,35);
 assert.deepEqual([...first.items,...second.items].map(r=>r.resource),Array.from({length:35},(_,i)=>String(34-i)));
 for(const query of ['type=unknown','from=2020-02-30','from=2020-03-01&to=2020-01-01','before=garbage'])assert.equal((await call('/audit?'+query,'GET',undefined,root)).status,400);
});
test('request submission and approval audit survives resource deletion and server restart',async()=>{
 const row=(await call('/requests','POST',{type:'group-create',name:'Audit group',description:'test',minimumAge:0,themeColor:'#123456'})).body;
 const approval=await call('/requests/'+row.id,'PUT',{action:'approve'},root);
 assert.equal(approval.status,200);
 const logs=(await call('/audit?type=request.decision','GET',undefined,root)).body.items;
 assert.equal(logs[0].actor,'yuxin');assert.equal(logs[0].resource,row.id);assert.equal(logs[0].action,'approved');
 await db.collection('groups').deleteOne({id:approval.body.resultId});
 await new Promise(r=>server.close(r));server=createApp(db).listen(0,'127.0.0.1');await once(server,'listening');port=server.address().port;
 assert.ok((await call('/audit?type=request.decision','GET',undefined,root)).body.items.some(r=>r.id===logs[0].id));
});
