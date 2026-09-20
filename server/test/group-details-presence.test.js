import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {io} from 'socket.io-client';
import {connectDatabase} from '../src/database.js';
import {migrateJson} from '../src/migration.js';
import {createApp} from '../src/app.js';
import {attachChat} from '../src/chat.js';
let db,client,server,chat,port,root,member,manager;
const sockets=[];
async function call(path,method='GET',body,token=member){
 const response=await fetch(`http://127.0.0.1:${port}/api${path}`,{method,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,body:await response.json()};
}
before(async()=>{
 process.env.MONGODB_DB=`yuxinchat_test_presence_${randomUUID().replaceAll('-','')}`;
 ({db,client}=await connectDatabase());await migrateJson(db,fileURLToPath(new URL('../data',import.meta.url)));
 await db.collection('groups').updateOne({id:1},{$set:{admins:['groupadmin']}});
 const app=createApp(db);server=app.listen(0,'127.0.0.1');await once(server,'listening');port=server.address().port;
 chat=await attachChat(server,db);app.locals.chat=chat;
 root=(await call('/login','POST',{username:'yuxin',password:'yuxin666'})).body.token;
 member=(await call('/login','POST',{username:'user1',password:'user123'})).body.token;
 manager=(await call('/login','POST',{username:'groupadmin',password:'group123'})).body.token;
});
after(async()=>{for(const s of sockets)s.disconnect();if(chat)await chat.close();if(db)await db.dropDatabase();if(client)await client.close();});
async function connect(token){const s=io(`http://127.0.0.1:${port}`,{auth:{token},transports:['websocket'],reconnection:false});sockets.push(s);await once(s,'connect');return s;}
const emit=(s,event,body)=>s.timeout(2000).emitWithAck(event,body);
function roster(s,predicate){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{s.off('presence:roster',handler);reject(new Error('Roster timeout'));},3000);const handler=event=>{if(predicate(event)){clearTimeout(timer);s.off('presence:roster',handler);resolve(event);}};s.on('presence:roster',handler);});}
test('only assigned administrators edit details and all child channels inherit the parent colour',async()=>{
 const draft={name:'Updated community',description:'Edited description',themeColor:'#aa2255'};
 assert.equal((await call('/groups/1/details','PUT',draft)).status,403);
 assert.equal((await call('/groups/1/details','PUT',draft,root)).status,403);
 assert.equal((await call('/groups/1/details','PUT',{...draft,themeColor:'red'},manager)).status,400);
 assert.equal((await call('/groups/1/details','PUT',draft,manager)).status,200);
 const channels=(await call('/channels')).body.filter(c=>c.groupId===1);assert.ok(channels.length);assert.ok(channels.every(c=>c.themeColor==='#aa2255'));
 assert.equal((await call('/channels/1/details','PUT',{name:'renamed-room',description:'New room description',groupId:999},manager)).status,200);
 assert.equal((await db.collection('channels').findOne({id:1})).groupId,1);
 assert.equal((await call('/channels/1/details','PUT',{name:'announcements',description:'Duplicate'},manager)).status,409);
 assert.equal((await call('/channels/1/details','PUT',{name:'',description:'Invalid'},manager)).status,400);
 assert.equal((await call('/channels/1/details','PUT',{name:'forbidden',description:'Forbidden'})).status,403);
});
test('online roster deduplicates accounts, tracks last connection leaving and omits private data',async()=>{
 const a=await connect(manager),b=await connect(member),c=await connect(member);
 await emit(a,'channel:join',{channelId:1});await emit(b,'channel:join',{channelId:1});
 const joined=await emit(c,'channel:join',{channelId:1});assert.equal(joined.members.length,2);
 assert.equal(joined.members.find(m=>m.username==='groupadmin').isGroupAdmin,true);
 assert.ok(joined.members.every(m=>!('email' in m)&&!('age' in m)));
 const notices=[];a.on('presence:changed',event=>notices.push(event));
 const stillHere=roster(a,e=>e.members.length===2);b.disconnect();await stillHere;assert.ok(!notices.some(e=>e.username==='user1'&&e.action==='left'));
 const left=roster(a,e=>e.members.length===1);await emit(c,'channel:leave',{});await left;
 assert.equal((await emit(c,'channel:join',{channelId:1})).members.length,2);
 const update=roster(a,e=>e.channel?.themeColor==='#118866');
 await call('/groups/1/details','PUT',{name:'Live update',description:'Live description',themeColor:'#118866'},manager);
 assert.equal((await update).channel.groupName,'Live update');
 const promoted=roster(a,e=>e.members.some(m=>m.username==='user1'&&m.isGroupAdmin));
 await call('/groups/1/admins','PUT',{username:'user1',action:'promote'},manager);await promoted;
 const removed=roster(a,e=>!e.members.some(m=>m.username==='user1'));
 await db.collection('groups').updateOne({id:1},{$pull:{members:'user1',admins:'user1'}});await chat.revalidate();await removed;
 assert.equal((await emit(c,'channel:join',{channelId:1})).code,'FORBIDDEN');
});
