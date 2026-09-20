import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {io} from 'socket.io-client';
import {connectDatabase} from '../src/database.js';
import {migrateJson} from '../src/migration.js';
import {createApp} from '../src/app.js';
import {attachChat} from '../src/chat.js';
let db,client,server,chat,port,root,member,avatar,image;
const sockets=[];
async function call(path,method='GET',body,token=member) {
 const res=await fetch(`http://127.0.0.1:${port}/api${path}`,{method,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await res.text();let data;try{data=JSON.parse(text);}catch{data={};}return {status:res.status,body:data};
}
before(async()=>{
 process.env.MONGODB_DB=`yuxinchat_test_media_${randomUUID().replaceAll('-','')}`;
 ({db,client}=await connectDatabase());
 await migrateJson(db,fileURLToPath(new URL('../data',import.meta.url)));
 const app=createApp(db);server=app.listen(0,'127.0.0.1');await once(server,'listening');port=server.address().port;
 chat=await attachChat(server,db);app.locals.chat=chat;
 root=(await call('/login','POST',{username:'yuxin',password:'yuxin666'})).body.token;
 member=(await call('/login','POST',{username:'user1',password:'user123'})).body.token;
});
after(async()=>{for(const s of sockets)s.disconnect();if(chat)await chat.close();if(db)await db.dropDatabase();if(client)await client.close();});
const png=()=>sharp({create:{width:20,height:20,channels:3,background:'#4466aa'}}).png().toBuffer();
async function upload(kind,bytes,token=member,type='image/png'){
 const res=await fetch(`http://127.0.0.1:${port}/api/media/${kind}`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':type},body:bytes});
 return {status:res.status,body:await res.json()};
}
async function socket(token){const s=io(`http://127.0.0.1:${port}`,{auth:{token},transports:['websocket'],reconnection:false});sockets.push(s);await once(s,'connect');return s;}
const emit=(s,event,body)=>s.timeout(2000).emitWithAck(event,body);
test('avatar upload decodes and persists an image and requires authentication',async()=>{
 const uploaded=await upload('avatar',await png());assert.equal(uploaded.status,201);avatar=uploaded.body.id;
 assert.equal((await call('/me')).body.avatarId,avatar);assert.equal(uploaded.body.data,undefined);
 const res=await fetch(`http://127.0.0.1:${port}/api/media/${avatar}`,{headers:{Authorization:`Bearer ${root}`}});
 assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.equal((await sharp(Buffer.from(await res.arrayBuffer())).metadata()).format,'webp');
 assert.equal((await fetch(`http://127.0.0.1:${port}/api/media/${avatar}`)).status,401);
 for(const data of [Buffer.from('not an image'),Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')])assert.equal((await upload('avatar',data)).status,400);
 assert.equal((await upload('avatar',Buffer.alloc(5*1024*1024+1))).status,413);
});
test('image messages broadcast, persist, deduplicate and enforce channel and owner access',async()=>{
 const uploaded=await upload('chat?channelId=1',await png());assert.equal(uploaded.status,201);image=uploaded.body.id;
 assert.equal((await call('/media/'+image,'GET',undefined,root)).status,403);
 const sender=await socket(member),receiver=await socket(root);
 await emit(sender,'channel:join',{channelId:1});await emit(receiver,'channel:join',{channelId:1});
 assert.equal((await emit(receiver,'message:send',{channelId:1,clientId:randomUUID(),text:'',imageId:image})).code,'FORBIDDEN');
 const payload={channelId:1,clientId:randomUUID(),text:'Photo caption',imageId:image};
 const delivered=once(receiver,'message:created');const first=await emit(sender,'message:send',payload);
 assert.equal(first.ok,true);assert.equal(first.message.avatarId,avatar);assert.equal((await delivered)[0].imageId,image);
 const retry=await emit(sender,'message:send',payload);assert.equal(retry.message.id,first.message.id);
 assert.equal((await emit(sender,'message:send',{...payload,imageId:null})).code,'CONFLICT');
 assert.equal((await call('/media/'+image,'GET',undefined,root)).status,200);
 const history=await emit(receiver,'channel:history',{channelId:1});assert.equal(history.messages[0].imageId,image);
 await db.collection('groups').insertOne({id:951,name:'Other',nameKey:'other',admins:['user1'],members:['user1'],joinRequests:[]});
 await db.collection('channels').insertOne({id:951,groupId:951,name:'other',nameKey:'other',members:[]});
 await emit(sender,'channel:join',{channelId:951});assert.equal((await emit(sender,'message:send',{...payload,clientId:randomUUID(),channelId:951})).code,'FORBIDDEN');
 await db.collection('groups').updateOne({id:1},{$pull:{members:'user1'}});
 assert.equal((await call('/media/'+image)).status,403);
 assert.equal((await upload('chat?channelId=1',await png())).status,403);
});
