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
const proposal=name=>({type:'group-create',name,description:'A proposed community',minimumAge:18,themeColor:'#315da8'});

test('creation is pending, server identifies requester, only Super Admin approves and requester owns the group',async()=>{
 const row=(await call('/requests','POST',{...proposal('Requested group'),requester:'yuxin',status:'approved'})).body;
 assert.equal(row.requester,'user1');assert.equal(row.status,'pending');
 assert.equal(await db.collection('groups').countDocuments({name:'Requested group'}),0);
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'approve'})).status,403);
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'approve'},manager)).status,403);
 const results=await Promise.all([call(`/requests/${row.id}`,'PUT',{action:'approve'},root),call(`/requests/${row.id}`,'PUT',{action:'approve'},root)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const group=await db.collection('groups').findOne({name:'Requested group'});
 assert.deepEqual(group.members,['user1']);assert.deepEqual(group.admins,['user1']);
 assert.equal(group.minimumAge,18);assert.equal(group.themeColor,'#315da8');
 assert.equal(await db.collection('groups').countDocuments({name:'Requested group'}),1);
});

test('rejection requires a reason; history survives resubmission; duplicates and direct bypasses fail',async()=>{
 const data=proposal('Rejected proposal');
 const row=(await call('/requests','POST',data)).body;
 assert.equal((await call('/requests','POST',data)).status,409);
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'reject'},root)).status,400);
 const rejected=await call(`/requests/${row.id}`,'PUT',{action:'reject',reason:'Please explain the purpose more clearly.'},root);
 assert.equal(rejected.body.status,'rejected');assert.ok(rejected.body.reason);
 assert.equal((await call('/requests','POST',data)).status,201);
 const mine=(await call('/requests?scope=mine')).body.items;
 assert.equal(mine.filter(r=>r.details.name===data.name).length,2);
 assert.equal((await call('/groups','POST',data,root)).status,403);
 assert.equal((await call('/channels','POST',{groupId:1,name:'bypass',description:'no'},root)).status,403);
 assert.equal((await call('/groups/1','DELETE',undefined,root)).status,403);
 assert.equal((await call('/requests','POST',proposal('Root proposal'),root)).status,403);
 assert.equal((await call(`/requests/${row.id}`,'DELETE')).status,404);
});

test('channel proposals require membership and a different assigned reviewer; stale membership blocks approval',async()=>{
 assert.equal((await call('/requests','POST',{type:'channel-create',groupId:999,name:'x',description:'x'})).status,404);
 const row=(await call('/requests','POST',{type:'channel-create',groupId:1,name:'Proposed room',description:'Talk here'})).body;
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'approve'},root)).status,403);
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'approve'},manager)).status,200);
 assert.ok(await db.collection('channels').findOne({name:'Proposed room',groupId:1}));
 const own=(await call('/requests','POST',{type:'channel-create',groupId:1,name:'Admin proposal',description:'test'},manager)).body;
 assert.equal((await call(`/requests/${own.id}`,'PUT',{action:'approve'},manager)).status,403);
 const stale=(await call('/requests','POST',{type:'channel-create',groupId:1,name:'Stale member',description:'test'})).body;
 await db.collection('groups').updateOne({id:1},{$pull:{members:'user1'}});
 assert.equal((await call(`/requests/${stale.id}`,'PUT',{action:'approve'},manager)).status,409);
 assert.equal((await call('/requests','POST',{type:'channel-create',groupId:1,name:'not-member',description:'test'})).status,403);
 await db.collection('groups').updateOne({id:1},{$addToSet:{members:'user1'}});
});

test('review queues are private and use current assignments',async()=>{
 const own=(await call('/requests?scope=mine', 'GET',undefined,manager)).body.items;
 assert.ok(own.every(r=>r.requester==='groupadmin'));
 const ordinary=(await call('/requests?scope=review')).body.items;
 assert.ok(ordinary.every(r=>r.type==='channel-create' && r.groupName==='Requested group'));
 const queued=(await call('/requests?scope=review','GET',undefined,manager)).body.items;
 assert.ok(queued.every(r=>r.type==='channel-create' && r.requester!=='groupadmin'));
 assert.equal((await call('/requests?scope=all')).status,400);
 assert.equal((await call('/requests?scope=mine&before=bad')).status,400);
});

test('deletion requires a group administrator request; approval deletes children and preserves the decision',async()=>{
 const group=await db.collection('groups').findOne({name:'Requested group'});
 await db.collection('channels').insertOne({id:900,groupId:group.id,name:'child',nameKey:'child',members:[]});
 assert.equal((await call('/requests','POST',{type:'group-delete',groupId:group.id,reason:'finished'},manager)).status,403);
 const row=(await call('/requests','POST',{type:'group-delete',groupId:group.id,reason:'Community finished'})).body;
 assert.ok(await db.collection('groups').findOne({id:group.id}));
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'approve'},root)).status,200);
 assert.equal(await db.collection('groups').countDocuments({id:group.id}),0);
 assert.equal(await db.collection('channels').countDocuments({groupId:group.id}),0);
 assert.equal((await call('/requests?scope=mine')).body.items.find(r=>r.id===row.id).status,'approved');
});

test('interrupted approvals resume without duplicate resources and recover deletion cleanup',async()=>{
 const row=(await call('/requests','POST',proposal('Resume proposal'))).body;
 const record=await db.collection('requests').findOne({requester:'user1','details.name':'Resume proposal'});
 // Simulate interruption after stable intent and resource were stored, before final status.
 await db.collection('requests').updateOne({_id:record._id},{$set:{status:'processing',resultId:990,reviewedBy:'yuxin'}});
 await db.collection('groups').insertOne({id:990,name:'Resume proposal',nameKey:'resume proposal',members:['user1'],admins:['user1'],joinRequests:[]});
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'reject',reason:'too late'},root)).status,409);
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'approve'},root)).status,200);
 assert.equal(await db.collection('groups').countDocuments({nameKey:'resume proposal'}),1);
 const deletion=(await call('/requests','POST',{type:'group-delete',groupId:990,reason:'Finished'})).body;
 await db.collection('requests').updateOne({'details.name':'Resume proposal',type:'group-delete'},{$set:{status:'processing',resultId:990,reviewedBy:'yuxin'}});
 await db.collection('groups').deleteOne({id:990});
 await db.collection('channels').insertOne({id:991,groupId:990,name:'remaining',nameKey:'remaining',members:[]});
 assert.equal((await call(`/requests/${deletion.id}`,'PUT',{action:'approve'},root)).status,200);
 assert.equal(await db.collection('channels').countDocuments({groupId:990}),0);
});

test('creation validates full proposal details and paginates history without overlap',async()=>{
 for(const data of [{...proposal('bad'),minimumAge:-1},{...proposal('bad'),themeColor:'red'},{...proposal('bad'),name:' '}]) {
  assert.equal((await call('/requests','POST',data)).status,400);
 }
 for(let i=0;i<32;i++) assert.equal((await call('/requests','POST',proposal(`History ${i}`))).status,201);
 const first=(await call('/requests?scope=mine')).body;
 const second=(await call(`/requests?scope=mine&before=${first.nextCursor}`)).body;
 assert.equal(first.items.length,30);assert.ok(second.items.length>0);
 assert.ok(second.items.every(item=>!first.items.some(previous=>previous.id===item.id)));
});

test('group proposals cannot exceed requester age and approval rechecks changed ages',async()=>{
 assert.equal((await call('/requests','POST',{...proposal('Too old'),minimumAge:26})).status,403);
 const row=(await call('/requests','POST',{...proposal('Age recheck'),minimumAge:25})).body;
 assert.equal((await call('/me/age','PUT',{age:24})).status,200);
 assert.equal((await call(`/requests/${row.id}`,'PUT',{action:'approve'},root)).status,409);
 assert.equal(await db.collection('groups').countDocuments({name:'Age recheck'}),0);
});
