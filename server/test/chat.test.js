import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { io as clientSocket } from 'socket.io-client';
import { ObjectId } from 'mongodb';
import { connectDatabase } from '../src/database.js';
import { migrateJson } from '../src/migration.js';
import { createApp } from '../src/app.js';
import { attachChat } from '../src/chat.js';
let client, db, server, chat, url, a, b, token;
const sockets=[];
async function connect(t) {
 const socket=clientSocket(url,{auth:{token:t},transports:['websocket'],reconnection:false});sockets.push(socket);
 await Promise.race([once(socket,'connect'),once(socket,'connect_error').then(([e])=>{throw e;})]);return socket;
}
const emit=(socket,event,payload)=>socket.timeout(2000).emitWithAck(event,payload);
async function login(username,password) {
 const response=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});return (await response.json()).token;
}
before(async()=>{
 process.env.MONGODB_DB='yuxinchat_test_chat_'+randomUUID().replaceAll('-','');
 ({client,db}=await connectDatabase());await migrateJson(db,fileURLToPath(new URL('../data',import.meta.url)));
 const app=createApp(db);server=createServer(app);chat=await attachChat(server,db);app.locals.chat=chat;
 server.listen(0,'127.0.0.1');await once(server,'listening');url=`http://127.0.0.1:${server.address().port}`;
 a=await connect(await login('yuxin','yuxin666'));token=await login('user1','user123');b=await connect(token);
});
after(async()=>{for(const s of sockets)s.disconnect();if(chat)await chat.close();if(db)await db.dropDatabase();if(client)await client.close();});

test('socket rejects unauthenticated handshake and non-member history',async()=>{
 await assert.rejects(connect('invalid'),/sign in/);
 await db.collection('groups').insertOne({id:900,name:'private',nameKey:'private',members:['yuxin'],admins:['yuxin'],joinRequests:[]});
 await db.collection('channels').insertOne({id:900,groupId:900,name:'private',nameKey:'private',members:['user1']});
 assert.equal((await emit(b,'channel:join',{channelId:900})).code,'FORBIDDEN');
 assert.equal((await emit(b,'channel:history',{channelId:900})).code,'FORBIDDEN');
});
test('two users receive saved messages; sender identity cannot be forged',async()=>{
 assert.equal((await emit(a,'channel:join',{channelId:1})).ok,true);
 const notice=once(a,'presence:changed');
 assert.equal((await emit(b,'channel:join',{channelId:1})).ok,true);
 assert.equal((await notice)[0].action,'joined');
 const delivered=once(b,'message:created');
 const result=await emit(a,'message:send',{channelId:1,clientId:randomUUID(),text:'Hello live chat',username:'forged',senderId:999});
 assert.equal(result.ok,true);assert.equal(result.message.username,'yuxin');
 assert.equal((await delivered)[0].id,result.message.id);
 assert.equal((await db.collection('messages').findOne({_id:new ObjectId(result.message.id)})).text,'Hello live chat');
});
test('retry is idempotent; changed payload conflicts; invalid text is rejected',async()=>{
 const payload={channelId:1,clientId:randomUUID(),text:'Retry me'};
 const first=await emit(a,'message:send',payload), second=await emit(a,'message:send',payload);
 assert.equal(first.message.id,second.message.id);
 assert.equal(await db.collection('messages').countDocuments({clientId:payload.clientId}),1);
 assert.equal((await emit(a,'message:send',{...payload,text:'Changed'})).code,'CONFLICT');
 for(const text of [' ', 'x'.repeat(2001), {$ne:null}])assert.equal((await emit(a,'message:send',{...payload,clientId:randomUUID(),text})).code,'INVALID');
});
test('history paginates without overlap and remains after reconnection',async()=>{
 await db.collection('messages').insertMany(Array.from({length:55},(_,i)=>({_id:new ObjectId(),channelId:1,clientId:randomUUID(),senderId:1,username:'yuxin',displayName:'Yuxin',text:'History '+i,createdAt:new Date()})));
 const first=await emit(b,'channel:history',{channelId:1});assert.equal(first.messages.length,50);assert.ok(first.before);
 const second=await emit(b,'channel:history',{channelId:1,before:first.before});assert.equal(second.messages.length,7);assert.equal(second.before,null);
 assert.ok(second.messages.every(m=>!first.messages.some(n=>n.id===m.id)));
 assert.equal((await emit(b,'channel:history',{channelId:1,before:'bad'})).code,'INVALID');
 b.disconnect();b=await connect(token);
 const restored=await emit(b,'channel:join',{channelId:1});assert.equal(restored.messages.length,50);
});
test('revocation blocks sending, history and future live deliveries',async()=>{
 const revoked=once(b,'access:revoked');
 await db.collection('groups').updateOne({id:1},{$pull:{members:'user1'}});await chat.revalidate();await revoked;
 assert.equal((await emit(b,'message:send',{channelId:1,clientId:randomUUID(),text:'blocked'})).code,'FORBIDDEN');
 assert.equal((await emit(b,'channel:history',{channelId:1})).code,'FORBIDDEN');
 let leaked=false;b.on('message:created',()=>{leaked=true;});
 assert.equal((await emit(a,'message:send',{channelId:1,clientId:randomUUID(),text:'Private after removal'})).ok,true);
 assert.equal(leaked,false);
 await db.collection('sessions').deleteMany({userId:3});
 assert.equal((await emit(b,'channel:history',{channelId:1})).code,'UNAUTHORIZED');
});

test('group membership grants every channel; raising the age limit revokes active chat and history',async()=>{
 await db.collection('users').updateOne({username:'groupadmin'},{$set:{age:30}});
 await db.collection('users').updateOne({username:'user1'},{$set:{age:17}});
 await db.collection('groups').insertOne({id:901,name:'Age chat',nameKey:'age chat',members:['groupadmin','user1'],admins:['groupadmin'],minimumAge:0,joinRequests:[]});
 await db.collection('channels').insertOne({id:901,groupId:901,name:'inherited',nameKey:'inherited',members:[]});
 const user=await connect(await login('user1','user123'));
 assert.equal((await emit(user,'channel:join',{channelId:901})).ok,true);
 const adminToken=await login('groupadmin','group123');
 const revoked=once(user,'access:revoked');
 const response=await fetch(url+'/api/groups/901/minimum-age',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:`Bearer ${adminToken}`},body:JSON.stringify({minimumAge:18})});
 assert.equal(response.status,200);await revoked;
 assert.equal((await emit(user,'channel:history',{channelId:901})).code,'FORBIDDEN');
 assert.equal((await emit(user,'message:send',{channelId:901,text:'blocked',clientId:randomUUID()})).code,'FORBIDDEN');
 // Stored age is checked independently of cleanup, including legacy unknown ages.
 await db.collection('groups').updateOne({id:901},{$addToSet:{members:'user1'}});
 assert.equal((await emit(user,'channel:join',{channelId:901})).code,'FORBIDDEN');
 await db.collection('users').updateOne({username:'user1'},{$unset:{age:''}});
 assert.equal((await emit(user,'channel:join',{channelId:901})).code,'FORBIDDEN');
});


test('approved group and system reports revoke existing sockets and deny subsequent history',async()=>{
 token=await login('user1','user123');b=await connect(token);
 await db.collection('users').updateOne({username:'user1'},{$set:{age:25}});
 await db.collection('groups').updateOne({id:1},{$addToSet:{members:'user1'},$set:{admins:['groupadmin'],minimumAge:0}});
 const rootToken=await login('yuxin','yuxin666'), managerToken=await login('groupadmin','group123');
 async function api(path,method,body,t) {
  const result=await fetch(url+'/api'+path,{method,headers:{'Content-Type':'application/json',Authorization:`Bearer ${t}`},body:JSON.stringify(body)});
  assert.equal(result.ok,true);return result.json();
 }
 assert.equal((await emit(b,'channel:join',{channelId:1})).ok,true);
 const report=await api('/requests','POST',{type:'group-ban',groupId:1,target:'user1',reason:'Repeated abuse'},rootToken);
 const revoked=once(b,'access:revoked');
 await api('/requests/'+report.id,'PUT',{action:'approve'},managerToken);
 await revoked;
 assert.equal((await emit(b,'channel:history',{channelId:1})).code,'FORBIDDEN');
 const system=await api('/requests','POST',{type:'system-ban',target:'user1',reason:'System abuse'},managerToken);
 await api('/requests/'+system.id,'PUT',{action:'approve'},rootToken);
 assert.equal((await emit(b,'channel:history',{channelId:1})).code,'UNAUTHORIZED');
 await assert.rejects(connect(token),/sign in/);
});
