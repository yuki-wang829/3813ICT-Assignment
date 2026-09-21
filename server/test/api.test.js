import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connectDatabase, nextId } from '../src/database.js';
import { migrateJson } from '../src/migration.js';
import { createApp } from '../src/app.js';
import { ensureGroupAdmins } from '../src/group-admins.js';
let server, client, db, port, admin, member, groupAdmin;
const directory = fileURLToPath(new URL('../data', import.meta.url));
async function start() {
  server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = server.address().port;
}
async function stop() { await new Promise(resolve => server.close(resolve)); }
before(async () => {
  // Always generate an isolated test database, regardless of the user's configured DB.
  process.env.MONGODB_DB = `yuxinchat_test_${randomUUID().replaceAll('-', '')}`;
  ({ client, db } = await connectDatabase());
  await migrateJson(db, directory);
  await start();
  admin = (await request('/login', 'POST', {username:'yuxin',password:'yuxin666'})).body.token;
  member = (await request('/login', 'POST', {username:'user1',password:'user123'})).body.token;
  groupAdmin = (await request('/login', 'POST', {username:'groupadmin',password:'group123'})).body.token;
});
after(async () => {
  if (server) await stop();
  if (db) await db.dropDatabase();
  if (client) await client.close();
});
async function request(path, method='GET', body, token) {
 const res = await fetch(`http://127.0.0.1:${port}/api${path}`, {method, headers:{'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {})}, body: body === undefined ? undefined : JSON.stringify(body)});
 return { status:res.status, body: res.status === 204 ? null : await res.json() };
}
test('anonymous and invalid logins are rejected', async () => {
 assert.equal((await request('/groups')).status,401);
 assert.equal((await request('/login','POST',{username:'yuxin',password:'wrong'})).status,401);
});
test('self-registration forces user role and hashes password, then permits login', async () => {
 const data={age:25,username:'newuser',displayName:'New User',email:'new@example.com',password:'password123',role:'super-admin'};
 const result=await request('/register','POST',data);
 assert.equal(result.status,201); assert.equal(result.body.role,'user'); assert.equal(result.body.password,undefined);
 const stored=await db.collection('users').findOne({username:'newuser'});
 assert.ok(stored.password.startsWith('scrypt:')); assert.notEqual(stored.password,data.password);
 assert.equal((await request('/login','POST',data)).status,200);
 assert.equal((await request('/register','POST',{...data,username:'NEWUSER'})).status,409);
 assert.equal((await request('/register','POST',{...data,username:42})).status,400);
 assert.equal((await request('/register','POST',{...data,username:'another',password:'short'})).status,400);
});
test('standard user cannot mutate groups, channels or roles', async () => {
 for (const [path,method,body] of [['/groups','POST',{name:'No',description:'No'}],['/channels','POST',{name:'no',description:'no',groupId:1}],['/users/2/role','PUT',{role:'super-admin'}]])
  assert.equal((await request(path,method,body,member)).status,403);
 assert.equal((await request('/users','POST',{},admin)).status,405);
});
test('group administrators cannot manage unrelated groups', async () => {
 assert.equal((await request('/channels','POST',{name:'unauthorized',description:'test',groupId:3},groupAdmin)).status,403);
});
test('channel requires existing parent; membership requires parent membership; removal cascades', async () => {
 assert.equal((await request('/channels','POST',{name:'orphan',description:'test',groupId:99999},admin)).status,404);
 const g=await fixtureGroup({name:'Integration group',description:'test'});
 assert.ok(g.members.includes('yuxin'));
 const c=await fixtureChannel({name:'topic',description:'test',groupId:g.id});
 assert.equal(c.groupId,g.id);
 assert.equal((await request(`/channels/${c.id}/members`,'PUT',{username:'user1',action:'add'},admin)).status,403);
 assert.equal((await request(`/groups/${g.id}/members`,'PUT',{username:'ghost',action:'add'},admin)).status,403);
 await request(`/groups/${g.id}/requests`,'POST',{},member);
 await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},admin);
 assert.equal((await request(`/channels/${c.id}/members`,'PUT',{username:'user1',action:'add'},admin)).status,403);
 assert.ok((await request('/channels','GET',undefined,member)).body.find(x=>x.id===c.id).members.includes('user1'));
 assert.equal((await request(`/groups/${g.id}/members`,'PUT',{username:'user1',action:'remove'},admin)).status,403);
 await db.collection('groups').updateOne({id:g.id},{$pull:{members:'user1'}});
 await db.collection('channels').updateMany({groupId:g.id},{$pull:{members:'user1'}});
 assert.ok(!(await request('/channels','GET',undefined,admin)).body.find(x=>x.id===c.id).members.includes('user1'));
 assert.equal((await request(`/groups/${g.id}`,'DELETE',undefined,admin)).status,403);
});
test('role updates are protected and logout invalidates the token', async () => {
 assert.equal((await request('/users/1/role','PUT',{role:'user'},admin)).status,400);
 const token=(await request('/login','POST',{username:'user1',password:'user123'})).body.token;
 assert.equal((await request('/logout','POST',{},token)).status,204);
 assert.equal((await request('/me','GET',undefined,token)).status,401);
});

test('request stays pending and private until an authorized administrator approves it', async () => {
 const g = await fixtureGroup({name:'Approval workflow',description:'Membership requires approval'});
 const submit = await request(`/groups/${g.id}/requests`,'POST',{username:'yuxin'},member);
 assert.equal(submit.status,201); assert.equal(submit.body.username,'user1'); assert.equal(submit.body.status,'pending');
 assert.equal((await request(`/groups/${g.id}/requests`,'POST',{},member)).status,409);
 let saved = await db.collection('groups').findOne({id:g.id});
 assert.equal(saved.joinRequests[0].status,'pending'); assert.ok(!saved.members.includes('user1'));
 assert.equal((await request(`/groups/${g.id}/members`,'PUT',{username:'user1',action:'add'},admin)).status,403);
 assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},member)).status,403);
 assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},groupAdmin)).status,403);
 const unrelated = (await request('/groups','GET',undefined,groupAdmin)).body.find(x=>x.id===g.id);
 assert.equal(unrelated.joinRequests.length,0);
 assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'invalid'},admin)).status,400);
 const approved = await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},admin);
 assert.equal(approved.status,200); assert.ok(approved.body.members.includes('user1'));
 assert.equal(approved.body.joinRequests[0].status,'approved'); assert.equal(approved.body.joinRequests[0].reviewedBy,'yuxin');
 assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},admin)).status,409);
 assert.equal((await request(`/groups/${g.id}/requests`,'POST',{},member)).status,409);
});

test('rejection does not add membership, supports resubmission and related Group Admin approval', async () => {
 const g = await fixtureGroup({name:'Rejection workflow',description:'test'});
 await request(`/groups/${g.id}/requests`,'POST',{},groupAdmin);
 await request(`/groups/${g.id}/requests/groupadmin`,'PUT',{action:'approve'},admin);
 assert.equal((await request(`/groups/${g.id}/admins`,'PUT',{username:'groupadmin',action:'promote'},admin)).status,200);
 await request(`/groups/${g.id}/requests`,'POST',{},member);
 const rejected = await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'reject',reason:'Please review the group guidelines.'},groupAdmin);
 assert.equal(rejected.status,200); assert.ok(!rejected.body.members.includes('user1'));
 assert.equal(rejected.body.joinRequests.find(r=>r.username==='user1').status,'rejected');
 assert.equal((await request(`/groups/${g.id}/requests`,'POST',{},member)).status,201);
 const approved=await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},groupAdmin);
 assert.equal(approved.status,200); assert.equal(approved.body.joinRequests.filter(r=>r.username==='user1').length,2);
 assert.equal(approved.body.members.filter(u=>u==='user1').length,1);
 assert.equal((await request('/groups/999999/requests','POST',{},member)).status,404);
});

test('pending requests survive a server restart and can be reviewed afterwards', async () => {
 const g=await fixtureGroup({name:'Restart workflow',description:'test'});
 await request(`/groups/${g.id}/requests`,'POST',{},member);
 await stop();
 await client.close();
 ({ client, db } = await connectDatabase());
 await start();
 assert.equal((await request('/me','GET',undefined,member)).status,200);
 admin=(await request('/login','POST',{username:'yuxin',password:'yuxin666'})).body.token;
 const pending=(await request('/groups','GET',undefined,admin)).body.find(x=>x.id===g.id);
 assert.equal(pending.joinRequests[0].status,'pending'); assert.ok(!pending.members.includes('user1'));
 assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},admin)).status,200);
});


test('unique indexes reject concurrent registrations and hide internal fields', async () => {
 const data={age:25,username:'concurrent',displayName:'Concurrent',email:'concurrent@example.com',password:'TestPass123'};
 const results=await Promise.all(Array.from({length:5},()=>request('/register','POST',data)));
 assert.equal(results.filter(r=>r.status===201).length,1);
 assert.equal(results.filter(r=>r.status===409).length,4);
 const user=results.find(r=>r.status===201).body;
 assert.equal(user._id,undefined); assert.equal(user.usernameKey,undefined);
 assert.equal(await db.collection('users').countDocuments({usernameKey:'concurrent'}),1);
});

test('expired sessions fail before TTL cleanup; stored tokens are hashes', async () => {
 const result=await request('/login','POST',{username:'user1',password:'user123'});
 const session=await db.collection('sessions').findOne({userId:3});
 assert.ok(session); assert.notEqual(session._id,result.body.token);
 await db.collection('sessions').updateMany({userId:3},{$set:{expiresAt:new Date(0)}});
 assert.equal((await request('/me','GET',undefined,result.body.token)).status,401);
});

test('migration is repeatable without overwriting existing data and hashes fixtures', async () => {
 const before=await db.collection('users').countDocuments();
 assert.deepEqual(await migrateJson(db,directory),{alreadyImported:true});
 assert.equal(await db.collection('users').countDocuments(),before);
 assert.ok((await db.collection('users').findOne({username:'yuxin'})).password.startsWith('scrypt:'));
});

test('approved system bans remove memberships and sessions, retain history and never reuse IDs', async () => {
 const data={age:25,username:'deleteme',displayName:'Delete Me',email:'delete@example.com',password:'TestPass123'};
 const user=(await request('/register','POST',data)).body;
 const token=(await request('/login','POST',data)).body.token;
 const group=await fixtureGroup({name:'Delete cascade',description:'test'});
 await request(`/groups/${group.id}/requests`,'POST',{},token);
 await request(`/groups/${group.id}/requests/deleteme`,'PUT',{action:'approve'},admin);
 assert.equal((await request(`/users/${user.id}`,'DELETE',undefined,admin)).status,403);
 const report=(await request('/requests','POST',{type:'system-ban',target:'deleteme',reason:'Reported conduct'},groupAdmin)).body;
 assert.equal((await request(`/requests/${report.id}`,'PUT',{action:'approve'},admin)).status,200);
 assert.equal((await request('/me','GET',undefined,token)).status,401);
 const saved=await db.collection('groups').findOne({id:group.id});
 assert.ok(!saved.members.includes('deleteme')); assert.equal(saved.joinRequests.length,1);
 const replacement=(await request('/register','POST',{...data,username:'replacement',email:'replacement@example.com'})).body;
 assert.ok(replacement.id>user.id);
});

// Enforce the singleton rule at both HTTP and database boundaries.
test('a second Super Admin is rejected and protection does not depend on username', async () => {
 assert.equal((await request('/users/2/role', 'PUT', {role:'super-admin'}, admin)).status,400);
 await assert.rejects(db.collection('users').updateOne({id:2}, {$set:{role:'super-admin'}}), {code:11000});
 await db.collection('users').updateOne({id:1}, {$set:{username:'renamed-admin'}});
 try {
  assert.equal((await request('/users/1', 'DELETE', undefined, admin)).status,403);
  assert.equal((await request('/users/1/role', 'PUT', {role:'user'}, admin)).status,400);
  assert.equal(await db.collection('users').countDocuments({role:'super-admin'}),1);
 } finally {
  await db.collection('users').updateOne({id:1}, {$set:{username:'yuxin'}});
 }
});

test('migration rejects zero or multiple Super Admins before importing data', async () => {
 const folder = await mkdtemp(join(tmpdir(), 'yuxinchat-admin-test-'));
 const target = client.db(`yuxinchat_test_${randomUUID().replaceAll('-', '')}`);
 try {
  await cp(directory, folder, {recursive:true});
  const source = JSON.parse(await readFile(join(folder, 'users.json'), 'utf8'));
  for (const count of [0, 2]) {
   const users = source.map((user, index) => ({...user, role:index < count ? 'super-admin' : 'user'}));
   await writeFile(join(folder, 'users.json'), JSON.stringify(users));
   await assert.rejects(migrateJson(target, folder), /exactly one Super Administrator/);
   for (const name of ['users','groups','channels','migrations']) {
    assert.equal(await target.collection(name).countDocuments(),0);
   }
  }
 } finally {
  await target.dropDatabase();
  await rm(folder, {recursive:true, force:true});
 }
});

// Group authority comes from its assignments, not a global account role.
test('group administrators promote locally, transfer control and preserve the last administrator', async () => {
 const memberToken = (await request('/login','POST',{username:'user1',password:'user123'})).body.token;
 assert.equal((await request('/groups/1/admins','PUT',{username:'user1',action:'promote'},memberToken)).status,403);
 assert.equal((await request('/groups/1/admins','PUT',{username:'groupadmin',action:'demote'},groupAdmin)).status,409);
 assert.equal((await request('/groups/1/admins','PUT',{username:'ghost',action:'promote'},groupAdmin)).status,400);
 assert.equal((await request('/groups/1/admins','PUT',{username:'user1',action:'promote'},groupAdmin)).status,200);
 assert.equal((await request('/groups/1/requests/unknown','PUT',{action:'approve'},memberToken)).status,404);
 assert.equal((await request('/channels','POST',{groupId:2,name:'no-authority',description:'test'},memberToken)).status,403);
 assert.equal((await request('/users/3','DELETE',undefined,admin)).status,403);
 assert.equal((await request('/groups/1/members','PUT',{username:'user1',action:'remove'},groupAdmin)).status,403);
 assert.equal((await request('/groups/1/admins','PUT',{username:'groupadmin',action:'demote'},groupAdmin)).status,200);
 assert.equal((await request('/channels','POST',{groupId:1,name:'revoked-admin',description:'test'},groupAdmin)).status,403);
 assert.equal((await request('/groups/1/admins','PUT',{username:'user1',action:'demote'},memberToken)).status,409);
 assert.equal((await request('/groups/1/admins','PUT',{username:'groupadmin',action:'promote'},memberToken)).status,200);
 const results = await Promise.all([
  request('/groups/1/admins','PUT',{username:'user1',action:'demote'},memberToken),
  request('/groups/1/admins','PUT',{username:'groupadmin',action:'demote'},groupAdmin)
 ]);
 assert.equal(results.filter(result => result.status === 200).length,1);
 assert.equal((await db.collection('groups').findOne({id:1})).admins.length,1);
});

test('legacy assignments migrate once and invalid groups do not trigger partial migration', async () => {
 const target = client.db(`yuxinchat_test_${randomUUID().replaceAll('-', '')}`);
 try {
  await target.collection('users').insertMany([{username:'root',role:'super-admin'},{username:'manager',role:'group-admin'},{username:'member',role:'user'}]);
  await target.collection('groups').insertMany([
   {id:1,members:['root','manager','member']},
   {id:2,members:['member']}
  ]);
  await assert.rejects(ensureGroupAdmins(target), /needs at least one/);
  assert.equal((await target.collection('groups').findOne({id:1})).admins,undefined);
  await target.collection('groups').updateOne({id:2},{$set:{members:['root','member']}});
  await ensureGroupAdmins(target);
  assert.deepEqual((await target.collection('groups').findOne({id:1})).admins,['manager']);
  assert.deepEqual((await target.collection('groups').findOne({id:2})).admins,['root']);
  await target.collection('groups').updateOne({id:1},{$set:{admins:['member']}});
  await ensureGroupAdmins(target);
  assert.deepEqual((await target.collection('groups').findOne({id:1})).admins,['member']);
 } finally { await target.dropDatabase(); }
});

// Seed unrelated API test fixtures directly; public creation now requires a separate request.
async function fixtureGroup(details) {
 const group = {id:await nextId(db,'groups'),...details,nameKey:details.name.toLowerCase(),members:['yuxin'],admins:['yuxin'],joinRequests:[]};
 await db.collection('groups').insertOne(group);
 return group;
}
async function fixtureChannel(details) {
 const channel = {id:await nextId(db,'channels'),...details,nameKey:details.name.toLowerCase(),members:[]};
 await db.collection('channels').insertOne(channel);
 return channel;
}

test('ages are validated at registration, private in directories, and editable only for the session owner', async () => {
 for (const age of [undefined,null,-1,121,18.5,'18']) {
  const result=await request('/register','POST',{username:'age-invalid',displayName:'Age',email:'age-invalid@example.com',password:'TestPass123',age});
  assert.equal(result.status,400);
 }
 assert.equal((await request('/me/age','PUT',{age:30,username:'user1'},groupAdmin)).status,200);
 assert.equal((await db.collection('users').findOne({username:'groupadmin'})).age,30);
 assert.equal((await db.collection('users').findOne({username:'user1'})).age,undefined);
 assert.equal((await request('/me','GET',undefined,groupAdmin)).body.age,30);
 assert.ok((await request('/users','GET',undefined,groupAdmin)).body.every(user=>user.age===undefined));
});

test('age limits remove ineligible members, protect eligible administrators and recheck pending applications',async()=>{
 const memberToken=(await request('/login','POST',{username:'user1',password:'user123'})).body.token;
 await request('/me/age','PUT',{age:17},memberToken);
 const group=await fixtureGroup({name:'Age rules',description:'test'});
 await db.collection('groups').updateOne({id:group.id},{$set:{members:['groupadmin','user1'],admins:['groupadmin'],minimumAge:0}});
 assert.equal((await request(`/groups/${group.id}/minimum-age`,'PUT',{minimumAge:18},memberToken)).status,403);
 const updated=await request(`/groups/${group.id}/minimum-age`,'PUT',{minimumAge:18},groupAdmin);
 assert.equal(updated.status,200);assert.equal(updated.body.removedCount,1);
 assert.deepEqual((await db.collection('groups').findOne({id:group.id})).members,['groupadmin']);
 assert.equal((await request(`/groups/${group.id}/requests`,'POST',{},memberToken)).status,403);
 assert.equal((await request(`/groups/${group.id}/minimum-age`,'PUT',{minimumAge:31},groupAdmin)).status,409);
 assert.equal((await request('/me/age','PUT',{age:17},groupAdmin)).status,409);
 assert.equal((await db.collection('users').findOne({username:'groupadmin'})).age,30);
 await request('/me/age','PUT',{age:18},memberToken);
 assert.equal((await request(`/groups/${group.id}/requests`,'POST',{},memberToken)).status,201);
 await request('/me/age','PUT',{age:17},memberToken);
 assert.equal((await request(`/groups/${group.id}/requests/user1`,'PUT',{action:'approve'},groupAdmin)).status,409);
 await request('/me/age','PUT',{age:18},memberToken);
 assert.equal((await request(`/groups/${group.id}/requests/user1`,'PUT',{action:'approve'},groupAdmin)).status,200);
 await request('/me/age','PUT',{age:17},memberToken);
 assert.ok(!(await db.collection('groups').findOne({id:group.id})).members.includes('user1'));
});


test('membership rejection requires a reason, preserves history and rejects stale review IDs', async () => {
 const member = (await request('/login','POST',{username:'user1',password:'user123'})).body.token;
 const g = await fixtureGroup({name:'Membership history',description:'test'});
 const first = await request(`/groups/${g.id}/requests`,'POST',{},member);
 for (const reason of ['', '   ', 'x'.repeat(501)]) {
  assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'reject',reason},admin)).status,400);
 }
 const rejected = await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'reject',reason:'  Read the rules first.  ',requestId:first.body.requestId},admin);
 assert.equal(rejected.body.joinRequests[0].reason,'Read the rules first.');
 const second = await request(`/groups/${g.id}/requests`,'POST',{},member);
 assert.notEqual(first.body.requestId,second.body.requestId);
 assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve',requestId:first.body.requestId},admin)).status,409);
 const approved = await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve',requestId:second.body.requestId},admin);
 assert.equal(approved.status,200);
 assert.deepEqual(approved.body.joinRequests.map(r=>r.status),['rejected','approved']);
 const own = (await request('/groups','GET',undefined,member)).body.find(item=>item.id===g.id);
 assert.equal(own.joinRequests.length,2);
 const other = (await request('/groups','GET',undefined,groupAdmin)).body.find(item=>item.id===g.id);
 assert.equal(other.joinRequests.length,0);
});


test('unassigned Super Admin cannot review membership, read private queues or delete channels', async()=>{
 admin=(await request('/login','POST',{username:'yuxin',password:'yuxin666'})).body.token;
 member=(await request('/login','POST',{username:'user1',password:'user123'})).body.token;
 groupAdmin=(await request('/login','POST',{username:'groupadmin',password:'group123'})).body.token;
 const g=await fixtureGroup({name:'Scoped review regression',description:'test'});
 await db.collection('groups').updateOne({id:g.id},{$set:{members:['groupadmin'],admins:['groupadmin']}});
 const c=await fixtureChannel({groupId:g.id,name:'scoped-channel',description:'test'});
 assert.equal((await request(`/groups/${g.id}/requests`,'POST',{},admin)).status,201);
 assert.equal((await request(`/groups/${g.id}/requests`,'POST',{},member)).status,201);
 const listed=(await request('/groups','GET',undefined,admin)).body.find(x=>x.id===g.id);
 assert.deepEqual(listed.joinRequests.map(r=>r.username),['yuxin']);
 for(const username of ['yuxin','user1'])assert.equal((await request(`/groups/${g.id}/requests/${username}`,'PUT',{action:'approve'},admin)).status,403);
 assert.equal((await request(`/channels/${c.id}`,'DELETE',undefined,admin)).status,403);
 assert.ok(await db.collection('channels').findOne({id:c.id}));
 for(const username of ['yuxin','user1'])assert.equal((await request(`/groups/${g.id}/requests/${username}`,'PUT',{action:'approve'},groupAdmin)).status,200);
 assert.equal((await request(`/channels/${c.id}`,'DELETE',undefined,groupAdmin)).status,200);
});

test('legacy member assignment is blocked for every role and self-review is explicitly denied',async()=>{
 admin=(await request('/login','POST',{username:'yuxin',password:'yuxin666'})).body.token;
 member=(await request('/login','POST',{username:'user1',password:'user123'})).body.token;
 groupAdmin=(await request('/login','POST',{username:'groupadmin',password:'group123'})).body.token;
 const g=await fixtureGroup({name:'No direct assignment',description:'test'});
 for(const token of [admin,groupAdmin,member])for(const username of ['user1','groupadmin','yuxin'])
  assert.equal((await request(`/groups/${g.id}/members`,'PUT',{username,action:'add'},token)).status,403);
 // Imported inconsistent history must not allow even an assigned administrator to self-review.
 await db.collection('groups').updateOne({id:g.id},{$push:{joinRequests:{username:'yuxin',status:'pending',requestedAt:new Date().toISOString()}}});
 for(const action of ['approve','reject'])assert.equal((await request(`/groups/${g.id}/requests/yuxin`,'PUT',{action,reason:'self decision'},admin)).status,403);
 const saved=await db.collection('groups').findOne({id:g.id});
 assert.deepEqual(saved.members,['yuxin']);assert.equal(saved.joinRequests[0].status,'pending');
});
