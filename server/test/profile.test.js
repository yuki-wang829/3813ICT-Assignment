import {ensureGroupAdmins} from '../src/group-admins.js';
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

test('private profile data is only returned to its owner and email/privilege edits are rejected',async()=>{
 for(const token of [root,manager,member]) {
  const list=(await call('/users','GET',undefined,token)).body;
  assert.ok(list.every(user=>!('email' in user)&&!('age' in user)&&!('password' in user)));
 }
 assert.equal((await call('/me')).body.email,'user1@example.com');
 const form={username:'user1',displayName:'Updated',currentPassword:'user123'};
 for(const extra of [{email:'other@example.com'},{role:'super-admin'},{id:1}])assert.equal((await call('/me/profile','PUT',{...form,...extra})).status,400);
 assert.equal((await call('/me/profile','PUT',{...form,currentPassword:'wrong'})).status,403);
 assert.equal((await call('/me/profile','PUT',{...form,username:'x'})).status,400);
 assert.equal((await call('/me/profile','PUT',{...form,newPassword:'short'})).status,400);
});
test('renaming preserves memberships, administrator assignments, pending proposals and bans',async()=>{
 await db.collection('groups').updateOne({id:1},{$addToSet:{admins:'user1'}});
 await db.collection('groups').insertOne({id:950,name:'Banned group',nameKey:'banned group',members:['yuxin'],admins:['yuxin'],bannedUsers:['user1'],joinRequests:[{username:'user1',status:'rejected',requestedAt:'2026-01-01'}]});
 const proposal=(await call('/requests','POST',{type:'group-create',name:'Rename proposal',description:'test',minimumAge:0,themeColor:'#123456'})).body;
 const report=(await call('/requests','POST',{type:'system-ban',target:'user1',reason:'Example report'},manager)).body;
 const result=await call('/me/profile','PUT',{username:'renamed',displayName:'New name',currentPassword:'user123'});
 assert.equal(result.status,200);assert.equal(result.body.username,'renamed');
 const group=await db.collection('groups').findOne({id:1});assert.ok(group.members.includes('renamed'));assert.ok(group.admins.includes('renamed'));assert.ok(!group.members.includes('user1'));
 assert.equal((await call('/groups/950/requests','POST',{})).status,403);
 assert.ok((await call('/requests?scope=mine')).body.items.some(r=>r.id===proposal.id));
 const targetReport=await db.collection('requests').findOne({targetId:3});assert.equal(targetReport.details.name,'renamed');
 assert.equal((await call('/requests/'+report.id,'PUT',{action:'approve'})).status,403);
 assert.equal((await call('/register','POST',{username:'user1',displayName:'Imposter',email:'imposter@example.com',password:'Password123',age:25})).status,409);
 assert.equal((await call('/login','POST',{username:'user1',password:'user123'})).status,401);
 assert.equal((await call('/login','POST',{username:'renamed',password:'user123'})).status,200);
});
test('password changes revoke other sessions and keep current session; conflicts do not rename references',async()=>{
 const second=(await call('/login','POST',{username:'renamed',password:'user123'})).body.token;
 assert.equal((await call('/me/profile','PUT',{username:'groupadmin',displayName:'Bad',currentPassword:'user123'})).status,409);
 assert.equal((await call('/me')).body.username,'renamed');
 const result=await call('/me/profile','PUT',{username:'renamed',displayName:'Final name',currentPassword:'user123',newPassword:'NewPassword123'});
 assert.equal(result.status,200);assert.equal(result.body.password,undefined);
 assert.equal((await call('/me','GET',undefined,second)).status,401);
 assert.equal((await call('/me')).status,200);
 assert.equal((await call('/login','POST',{username:'renamed',password:'user123'})).status,401);
 assert.equal((await call('/login','POST',{username:'renamed',password:'NewPassword123'})).status,200);
 const logs=(await call('/audit?type=profile.update','GET',undefined,root)).body.items;
 assert.ok(logs.length>=2);assert.ok(!JSON.stringify(logs).includes('NewPassword123'));
});

test('interrupted renames block normal access, permit restart and resume without losing administrator identity',async()=>{
 await db.collection('reservedUsernames').insertOne({_id:'resumed',userId:3});
 await db.collection('users').updateOne({id:3},{$set:{pendingRename:'resumed'}});
 await db.collection('groups').insertOne({id:951,name:'Partial rename',nameKey:'partial rename',members:['resumed'],admins:['resumed'],joinRequests:[]});
 await ensureGroupAdmins(db);
 assert.equal((await call('/groups')).status,409);
 assert.equal((await call('/me')).body.pendingUsername,'resumed');
 assert.equal((await call('/me/profile','PUT',{username:'different',displayName:'Name',currentPassword:'NewPassword123'})).status,409);
 const saved=await call('/me/profile','PUT',{username:'resumed',displayName:'Recovered',currentPassword:'NewPassword123'});
 assert.equal(saved.status,200);assert.equal(saved.body.pendingUsername,null);
 assert.equal((await call('/groups')).status,200);
 assert.ok((await db.collection('groups').findOne({id:1})).admins.includes('resumed'));
 await ensureGroupAdmins(db);
});
