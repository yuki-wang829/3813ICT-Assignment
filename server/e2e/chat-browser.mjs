/** Real browser acceptance against a fresh database, real HTTP and Socket.IO.
 * Build the Angular client first. Never connects to an existing application database.
 */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import express from 'express';
import sharp from 'sharp';
import {chromium} from 'playwright';
import {connectDatabase} from '../src/database.js';
import {migrateJson} from '../src/migration.js';
import {createApp} from '../src/app.js';
import {attachChat} from '../src/chat.js';

const root=fileURLToPath(new URL('../../',import.meta.url));
const dist=path.join(root,'client/dist/client/browser');
const output=path.join(root,'server/e2e-results');
await readFile(path.join(dist,'index.html')); // Fail before opening any database if the build is missing.
await mkdir(output,{recursive:true});
process.env.MONGODB_DB='yuxinchat_test_browser_'+randomUUID().replaceAll('-','');
const {db,client}=await connectDatabase();
let server,chat,browser;
const results=[],errors=[];
function passed(name){results.push(name);console.log('PASS:',name);}
// Bounded condition polling makes network/UI readiness explicit without fixed sleeps.
async function until(check,label){
 const deadline=Date.now()+10000;
 do{if(await check())return;await new Promise(r=>setTimeout(r,80));}while(Date.now()<deadline);
 throw new Error('Timed out: '+label);
}
async function decoded(locator){await locator.waitFor({state:'visible'});await until(()=>locator.evaluate(img=>img.complete&&img.naturalWidth>0),'decoded image');}
async function login(page,username,password){
 await page.goto(origin+'/login');
 await page.getByRole('textbox',{name:'Username',exact:true}).fill(username);
 await page.getByRole('textbox',{name:'Password',exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.waitForURL('**/dashboard');
}
async function join(page,id){await page.goto(origin+'/chat/'+id);await page.getByRole('status').filter({hasText:/^Connected$/}).waitFor();}
let origin;
try{
 await migrateJson(db,path.join(root,'server/data'));
 const backend=createApp(db),app=express();
 // Rewrite only the test-served build's API origin; no production source/config is changed.
 app.use(async(req,res,next)=>{
  if(req.path.startsWith('/api'))return next();
  if(req.path.endsWith('.js')){
   const file=path.resolve(dist,'.'+req.path);
   if(!file.startsWith(dist+path.sep))return res.sendStatus(400);
   try{return res.type('js').send((await readFile(file,'utf8')).replaceAll('http://localhost:3000',origin));}catch{return res.sendStatus(404);}
  }
  next();
 });
 app.use(express.static(dist));
 app.use(backend);
 app.use((req,res)=>req.path.startsWith('/api')?res.sendStatus(404):res.sendFile(path.join(dist,'index.html')));
 server=app.listen(0,'127.0.0.1');await once(server,'listening');origin='http://127.0.0.1:'+server.address().port;
 chat=await attachChat(server,db);backend.locals.chat=chat;chat.io.engine.opts.cors.origin.push(origin);
 browser=await chromium.launch({headless:true,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});
 const senderContext=await browser.newContext({viewport:{width:1280,height:800}});
 const receiverContext=await browser.newContext({viewport:{width:1280,height:800}});
 const sender=await senderContext.newPage(),receiver=await receiverContext.newPage();
 for(const p of [sender,receiver])p.on('pageerror',e=>errors.push(e.message));
 await login(sender,'user1','user123');await login(receiver,'groupadmin','group123');
 passed('Two independent accounts log in through browser forms');
 const png=await sharp({create:{width:240,height:160,channels:3,background:'#227755'}}).png().toBuffer();
 const file={name:'acceptance.png',mimeType:'image/png',buffer:png};
 await sender.goto(origin+'/profile');
 await sender.getByLabel('Upload a PNG, JPEG or WebP (up to 5 MB)').setInputFiles(file);
 await sender.getByText('Avatar updated.',{exact:true}).waitFor();
 await decoded(sender.locator('img[alt="Your avatar"]'));
 await sender.reload();await decoded(sender.locator('img[alt="Your avatar"]'));
 passed('Browser file input uploads avatar and it survives reload');
 await join(sender,1);await join(receiver,1);
 await sender.getByText('Online in this channel · 2',{exact:true}).waitFor();
 await receiver.getByText('Online in this channel · 2',{exact:true}).waitFor();
 passed('Two independent browser sessions appear in live roster');
 await sender.getByLabel('Attach image',{exact:true}).setInputFiles(file);
 await decoded(sender.locator('img[alt="Image ready to send"]'));
 await sender.getByRole('textbox',{name:'Message',exact:true}).fill('Browser image acceptance');
 await sender.getByRole('button',{name:'Send',exact:true}).click();
 await receiver.getByText('Browser image acceptance',{exact:true}).waitFor();
 await decoded(receiver.locator('img[alt="Image shared by Standard User"]'));
 await decoded(receiver.getByRole('region',{name:'Messages',exact:true}).locator('img[alt="Standard User avatar"]'));
 assert.equal(await db.collection('messages').countDocuments({text:'Browser image acceptance'}),1);
 passed('Image with caption and sender avatar arrives live in second browser and saves once');
 await receiver.reload();await decoded(receiver.locator('img[alt="Image shared by Standard User"]'));
 passed('Receiver reload restores image history');
 await sender.getByLabel('Attach image',{exact:true}).setInputFiles({name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('not an image')});
 await sender.getByRole('alert').filter({hasText:'Choose a PNG, JPEG or WebP image up to 5 MB.'}).waitFor();
 passed('Unsupported file displays a useful validation error');
 await sender.getByLabel('Attach image',{exact:true}).setInputFiles(file);
 await decoded(sender.locator('img[alt="Image ready to send"]'));
 await sender.getByRole('button',{name:'Remove image',exact:true}).click();
 await sender.locator('img[alt="Image ready to send"]').waitFor({state:'detached'});
 await sender.getByRole('alert').filter({hasText:'Choose a PNG, JPEG or WebP image up to 5 MB.'}).waitFor({state:'detached'});
 passed('Valid re-selection clears upload error and an unsent attachment can be removed');
 await receiver.getByRole('textbox',{name:'Message',exact:true}).fill('Reply received in realtime');
 await receiver.getByRole('button',{name:'Send',exact:true}).click();
 await sender.getByText('Reply received in realtime',{exact:true}).waitFor();
 passed('Realtime text delivery works in reverse direction');
 await sender.setViewportSize({width:390,height:844});
 await sender.getByRole('textbox',{name:'Message',exact:true}).fill('Mobile keyboard message');
 await sender.getByRole('textbox',{name:'Message',exact:true}).press('Enter');
 await receiver.getByText('Mobile keyboard message',{exact:true}).waitFor();
 const box=await sender.getByRole('textbox',{name:'Message',exact:true}).boundingBox();
 assert.ok(box&&box.x>=0&&box.x+box.width<=391&&box.y+box.height<=844,'mobile composer stays inside viewport');
 assert.ok(await sender.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');
 await sender.screenshot({path:path.join(output,'mobile-chat.png'),fullPage:true});
 await sender.getByRole('button',{name:'Show conversations',exact:true}).click();
 await sender.getByRole('link',{name:'# announcements Important system and community announcements.',exact:true}).click();
 await sender.getByRole('heading',{name:'announcements',exact:true}).waitFor();
 await sender.getByRole('status').filter({hasText:/^Connected$/}).waitFor();
 assert.equal(await sender.getByText('Browser image acceptance',{exact:true}).count(),0);
 passed('390px layout fits composer, supports Enter send and switches channels without leaking history');
 await sender.setViewportSize({width:390,height:550});
 const shortBox=await sender.getByRole('textbox',{name:'Message',exact:true}).boundingBox();
 assert.ok(shortBox&&shortBox.y>=0&&shortBox.y+shortBox.height<=550,'composer fits reduced height');
 assert.ok(await sender.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'short viewport has no horizontal overflow');
 passed('Composer remains visible at 390 × 550 reduced viewport height');
 await receiver.screenshot({path:path.join(output,'desktop-chat.png'),fullPage:true});
 // Read-only directory UI fixtures: historical identities no longer have live accounts.
 await db.collection('groups').updateOne({id:1},{$addToSet:{bannedUsers:'past_member'}});
 await receiver.goto(origin+'/groups');
 await receiver.locator('.member-actions button').first().waitFor();
 for(const width of [1512,1100,390]){
  await receiver.setViewportSize({width,height:900});
  const layout=await receiver.locator('.member-actions > *').evaluateAll(actions=>actions.map(action=>{
   const box=action.getBoundingClientRect(),card=action.closest('.group-card').getBoundingClientRect();
   return box.left>=card.left&&box.right<=card.right&&box.bottom<=card.bottom;
  }));
  assert.ok(layout.length>0&&layout.every(Boolean),'member actions stay inside cards at '+width+'px');
  assert.ok(await receiver.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'groups page fits '+width+'px');
  if(width!==1100)await receiver.screenshot({path:path.join(output,'groups-admin-'+width+'.png'),fullPage:true});
 }
 passed('Group administrator actions remain inside cards at desktop, tablet and mobile widths');
 await receiver.setViewportSize({width:1280,height:800});
 await receiver.getByRole('button',{name:'View banned members',exact:true}).first().click();
 await receiver.getByRole('region',{name:'Permanently banned accounts',exact:true}).getByText('past_member',{exact:true}).waitFor();
 passed('Assigned administrator can expand the group ban directory');
 await db.collection('requests').insertOne({type:'system-ban',status:'approved',targetId:99999,details:{name:'past_account'},targetDisplayName:'Former Account',reviewedAt:new Date(),reviewedBy:'yuxin'});
 await login(sender,'yuxin','yuxin666');await sender.goto(origin+'/users');
 await sender.getByRole('heading',{name:'Permanently banned system accounts',exact:true}).waitFor();
 await sender.getByText('Former Account',{exact:true}).waitFor();
 passed('Super Admin system directory renders a completed ban without a live account');
 // Exercise creation through actual browser forms; inspect only this isolated database.
 await receiver.goto(origin+'/requests');
 await receiver.getByLabel('Request type',{exact:true}).selectOption('group-create');
 await receiver.getByLabel('Proposed name',{exact:true}).fill('Browser approval group');
 await receiver.getByLabel('Description',{exact:true}).fill('Created through independent approval');
 await receiver.getByRole('button',{name:'Send request',exact:true}).click();
 await receiver.getByText('Request submitted. Nothing changes until it is approved.',{exact:true}).waitFor();
 const ownGroup=receiver.getByRole('region',{name:'My requests',exact:true}).locator('article').filter({hasText:'Browser approval group'});
 await ownGroup.getByText('pending',{exact:true}).waitFor();
 assert.equal(await ownGroup.getByRole('button',{name:'Approve',exact:true}).count(),0);
 assert.equal(await db.collection('groups').countDocuments({name:'Browser approval group'}),0);
 await sender.goto(origin+'/requests');
 const groupReview=sender.getByRole('region',{name:'Review queue',exact:true}).locator('article').filter({hasText:'Browser approval group'});
 await groupReview.getByRole('button',{name:'Approve',exact:true}).click();
 await sender.getByText('Request approved.',{exact:true}).waitFor();
 const createdGroup=await db.collection('groups').findOne({name:'Browser approval group'});
 assert.ok(createdGroup);assert.deepEqual(createdGroup.admins,['groupadmin']);
 await receiver.reload();await ownGroup.getByText('approved',{exact:true}).waitFor();
 await receiver.goto(origin+'/groups');
 await receiver.getByRole('heading',{name:'Browser approval group',exact:true}).waitFor();
 passed('Group proposal stays pending until Super Admin approval and appears with requester as administrator');
 await login(receiver,'user1','user123');
 await receiver.goto(origin+'/requests?type=channel-create&groupId=1');
 await receiver.getByLabel('Proposed name',{exact:true}).fill('browser-approved-room');
 await receiver.getByLabel('Description',{exact:true}).fill('A child of General Community');
 await receiver.getByRole('button',{name:'Send request',exact:true}).click();
 await receiver.getByText('Request submitted. Nothing changes until it is approved.',{exact:true}).waitFor();
 assert.equal(await db.collection('channels').countDocuments({name:'browser-approved-room'}),0);
 assert.equal(await receiver.getByRole('region',{name:'Review queue',exact:true}).locator('article').filter({hasText:'browser-approved-room'}).count(),0);
 await login(sender,'groupadmin','group123');await sender.goto(origin+'/requests');
 const channelReview=sender.getByRole('region',{name:'Review queue',exact:true}).locator('article').filter({hasText:'browser-approved-room'});
 await channelReview.getByRole('button',{name:'Approve',exact:true}).click();
 await sender.getByText('Request approved.',{exact:true}).waitFor();
 const createdChannel=await db.collection('channels').findOne({name:'browser-approved-room'});
 assert.equal(createdChannel.groupId,1);
 await receiver.goto(origin+'/channels?groupId=1');
 await receiver.getByRole('heading',{name:'#browser-approved-room',exact:true}).waitFor();
 await join(receiver,createdChannel.id);
 passed('Channel proposal requires independent group admin approval and creates accessible chat under its parent');
 // Add a disposable child to the group created above; deletion is driven through UI.
 const deletionChild=99001;
 await db.collection('channels').insertOne({id:deletionChild,groupId:createdGroup.id,name:'delete-child',nameKey:'delete-child',description:'Deletion fixture',members:[]});
 await join(sender,deletionChild);
 await sender.goto(origin+'/requests?type=group-delete&groupId='+createdGroup.id);
 await sender.getByLabel('Why should this group be deleted?',{exact:true}).fill('Disposable acceptance group completed');
 await sender.getByRole('button',{name:'Send request',exact:true}).click();
 await sender.getByText('Request submitted. Nothing changes until it is approved.',{exact:true}).waitFor();
 assert.equal(await db.collection('groups').countDocuments({id:createdGroup.id}),1);
 assert.equal(await db.collection('channels').countDocuments({id:deletionChild}),1);
 await login(receiver,'yuxin','yuxin666');await receiver.goto(origin+'/requests');
 const deletionReview=receiver.getByRole('region',{name:'Review queue',exact:true}).locator('article').filter({hasText:'Delete group'}).filter({hasText:'Browser approval group'});
 await deletionReview.getByRole('button',{name:'Approve',exact:true}).click();
 await receiver.getByText('Request approved.',{exact:true}).waitFor();
 assert.equal(await db.collection('groups').countDocuments({id:createdGroup.id}),0);
 assert.equal(await db.collection('channels').countDocuments({groupId:createdGroup.id}),0);
 await sender.reload();
 await sender.getByRole('region',{name:'My requests',exact:true}).locator('article').filter({hasText:'Delete group'}).filter({hasText:'Browser approval group'}).getByText('approved',{exact:true}).waitFor();
 await sender.goto(origin+'/groups');
 assert.equal(await sender.getByRole('heading',{name:'Browser approval group',exact:true}).count(),0);
 await sender.goto(origin+'/chat/'+deletionChild);
 await sender.getByRole('alert').waitFor();
 assert.equal(await sender.getByRole('textbox',{name:'Message',exact:true}).isEnabled(),false);
 assert.equal(await sender.locator('.message-bubble').count(),0);
 passed('Group deletion waits for approval, removes child channels, retains decision history and denies old chat URL');
 const bannedContext=await browser.newContext();
 const bannedPage=await bannedContext.newPage();bannedPage.on('pageerror',e=>errors.push(e.message));
 async function registerBanAccount(username){
  await bannedPage.goto(origin+'/register');
  await bannedPage.getByLabel('Display name',{exact:true}).fill('Disposable Ban Test');
  await bannedPage.getByLabel('Username (3–30 letters, numbers, _ or -)',{exact:true}).fill(username);
  await bannedPage.getByLabel('Email',{exact:true}).fill('browser-ban@example.com');
  await bannedPage.getByLabel('Your age (whole years)',{exact:true}).fill('25');
  await bannedPage.getByLabel('Password (8–128 characters)',{exact:true}).fill('BrowserTest123');
  await bannedPage.getByLabel('Confirm password',{exact:true}).fill('BrowserTest123');
  await bannedPage.getByRole('button',{name:'Create account',exact:true}).click();
 }
 await registerBanAccount('browser-ban');
 await bannedPage.getByText('Your account is ready. You can now sign in.',{exact:true}).waitFor();
 await login(bannedPage,'browser-ban','BrowserTest123');
 await sender.goto(origin+'/requests?type=system-ban');
 await sender.getByLabel('Reported username',{exact:true}).fill('browser-ban');
 await sender.getByLabel('What happened?',{exact:true}).fill('Disposable system-ban acceptance test');
 await sender.getByRole('button',{name:'Send request',exact:true}).click();
 await sender.getByText('Request submitted. Nothing changes until it is approved.',{exact:true}).waitFor();
 await receiver.goto(origin+'/requests');
 const systemReview=receiver.getByRole('region',{name:'Review queue',exact:true}).locator('article').filter({hasText:'Report for system ban · browser-ban'});
 await systemReview.getByRole('button',{name:'Approve',exact:true}).click();
 await receiver.getByText('Request approved.',{exact:true}).waitFor();
 assert.equal(await db.collection('users').countDocuments({username:'browser-ban'}),0);
 await bannedPage.goto(origin+'/groups');await bannedPage.waitForURL('**/login');
 await bannedPage.getByRole('textbox',{name:'Username',exact:true}).fill('browser-ban');
 await bannedPage.getByRole('textbox',{name:'Password',exact:true}).fill('BrowserTest123');
 await bannedPage.getByRole('button',{name:'Sign in',exact:true}).click();
 await bannedPage.getByRole('alert').waitFor();
 await registerBanAccount('browser-ban-new');
 await bannedPage.getByRole('alert').waitFor();
 assert.equal(await db.collection('users').countDocuments({username:'browser-ban-new'}),0);
 await receiver.goto(origin+'/users');
 await receiver.getByText('Disposable Ban Test',{exact:true}).waitFor();
 passed('System ban revokes the live session, rejects login and email reuse, and preserves the banned identity');
 await receiver.goto(origin+'/audit');
 await receiver.getByLabel('Operation type',{exact:true}).selectOption('request.decision');
 await Promise.all([receiver.waitForResponse(r=>r.url().includes('/api/audit?')&&r.url().includes('type=request.decision')&&r.status()===200),receiver.getByRole('button',{name:'Apply filters / Refresh',exact:true}).click()]);
 const auditRows=receiver.getByRole('region',{name:'Audit records',exact:true}).locator('article');
 await until(async()=>{const rows=await auditRows.allTextContents();return rows.length>0&&rows.every(row=>row.includes('request.decision'));},'audit filter applied');
 await auditRows.filter({hasText:'Subject: browser-ban'}).waitFor();
 for(const content of await auditRows.allTextContents())assert.ok(content.includes('request.decision'));
 const banAudit=auditRows.filter({hasText:'Subject: browser-ban'});
 assert.match(await banAudit.textContent(),/By yuxin/);
 assert.match(await banAudit.textContent(),/Request: system-ban/);
 assert.match(await banAudit.textContent(),/Action: approved/);
 await sender.goto(origin+'/audit');await sender.waitForURL('**/dashboard');
 passed('Audit filter shows the system-ban approval with correct actor and blocks Group Admin access');
 await bannedContext.close();
 assert.deepEqual(errors,[],'no browser runtime exceptions');
 passed('No uncaught browser runtime exceptions');
 console.log(JSON.stringify({passed:results.length,results},null,2));
}finally{
 await browser?.close();
 if(chat)await chat.close();else if(server)await new Promise(r=>server.close(r));
 assert.ok(db.databaseName.startsWith('yuxinchat_test_browser_'));
 await db.dropDatabase();await client.close();
}
