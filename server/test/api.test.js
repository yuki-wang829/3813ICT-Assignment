import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const dir = mkdtempSync(join(tmpdir(), 'yuxinchat-test-'));
const port = 31383;
let server;
let admin;
let member;
let groupAdmin;
// Run a real HTTP server with disposable copies, never with the student's data.
before(async () => {
  for (const name of ['users','groups','channels']) copyFileSync(new URL(`../data/${name}.json`, import.meta.url), join(dir, `${name}.json`));
  server = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: {...process.env, PORT: String(port), DATA_DIR: dir}, stdio: ['ignore','pipe','pipe'] });
  await once(server.stdout, 'data');
  admin = (await request('/login', 'POST', {username:'yuxin',password:'yuxin666'})).body.token;
  member = (await request('/login', 'POST', {username:'user1',password:'user123'})).body.token;
  groupAdmin = (await request('/login', 'POST', {username:'groupadmin',password:'group123'})).body.token;
});
after(async () => { if(server && server.exitCode === null) { server.kill(); await once(server, 'exit'); } rmSync(dir, {recursive:true,force:true}); });
async function request(path, method='GET', body, token) {
 const res = await fetch(`http://127.0.0.1:${port}/api${path}`, {method, headers:{'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {})}, body: body === undefined ? undefined : JSON.stringify(body)});
 return { status:res.status, body: res.status === 204 ? null : await res.json() };
}
test('anonymous and invalid logins are rejected', async () => {
 assert.equal((await request('/groups')).status,401);
 assert.equal((await request('/login','POST',{username:'yuxin',password:'wrong'})).status,401);
});
test('self-registration forces user role and hashes password, then permits login', async () => {
 const data={username:'newuser',displayName:'New User',email:'new@example.com',password:'password123',role:'super-admin'};
 const result=await request('/register','POST',data);
 assert.equal(result.status,201); assert.equal(result.body.role,'user'); assert.equal(result.body.password,undefined);
 const stored=JSON.parse(readFileSync(join(dir,'users.json'))).find(u=>u.username==='newuser');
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
 const g=(await request('/groups','POST',{name:'Integration group',description:'test'},admin)).body;
 assert.ok(g.members.includes('yuxin'));
 const c=(await request('/channels','POST',{name:'topic',description:'test',groupId:g.id},admin)).body;
 assert.equal(c.groupId,g.id);
 assert.equal((await request(`/channels/${c.id}/members`,'PUT',{username:'user1',action:'add'},admin)).status,400);
 assert.equal((await request(`/groups/${g.id}/members`,'PUT',{username:'ghost',action:'add'},admin)).status,400);
 await request(`/groups/${g.id}/requests`,'POST',{},member);
 await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},admin);
 assert.equal((await request(`/channels/${c.id}/members`,'PUT',{username:'user1',action:'add'},admin)).status,200);
 await request(`/groups/${g.id}/members`,'PUT',{username:'user1',action:'remove'},admin);
 assert.ok(!(await request('/channels','GET',undefined,admin)).body.find(x=>x.id===c.id).members.includes('user1'));
 await request(`/groups/${g.id}`,'DELETE',undefined,admin);
 assert.ok(!(await request('/channels','GET',undefined,admin)).body.some(x=>x.id===c.id));
});
test('role updates are protected and logout invalidates the token', async () => {
 assert.equal((await request('/users/1/role','PUT',{role:'user'},admin)).status,400);
 const token=(await request('/login','POST',{username:'user1',password:'user123'})).body.token;
 assert.equal((await request('/logout','POST',{},token)).status,204);
 assert.equal((await request('/me','GET',undefined,token)).status,401);
});

test('request stays pending and private until an authorized administrator approves it', async () => {
 const g = (await request('/groups','POST',{name:'Approval workflow',description:'Membership requires approval'},admin)).body;
 const submit = await request(`/groups/${g.id}/requests`,'POST',{username:'yuxin'},member);
 assert.equal(submit.status,201); assert.equal(submit.body.username,'user1'); assert.equal(submit.body.status,'pending');
 assert.equal((await request(`/groups/${g.id}/requests`,'POST',{},member)).status,409);
 let saved = JSON.parse(readFileSync(join(dir,'groups.json'))).find(x=>x.id===g.id);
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
 const g = (await request('/groups','POST',{name:'Rejection workflow',description:'test'},admin)).body;
 await request(`/groups/${g.id}/members`,'PUT',{username:'groupadmin',action:'add'},admin);
 await request(`/groups/${g.id}/requests`,'POST',{},member);
 const rejected = await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'reject'},groupAdmin);
 assert.equal(rejected.status,200); assert.ok(!rejected.body.members.includes('user1'));
 assert.equal(rejected.body.joinRequests[0].status,'rejected');
 assert.equal((await request(`/groups/${g.id}/requests`,'POST',{},member)).status,201);
 const approved=await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},groupAdmin);
 assert.equal(approved.status,200); assert.equal(approved.body.joinRequests.length,1);
 assert.equal(approved.body.members.filter(u=>u==='user1').length,1);
 assert.equal((await request('/groups/999999/requests','POST',{},member)).status,404);
});

test('pending requests survive a server restart and can be reviewed afterwards', async () => {
 const g=(await request('/groups','POST',{name:'Restart workflow',description:'test'},admin)).body;
 await request(`/groups/${g.id}/requests`,'POST',{},member);
 server.kill(); await once(server,'exit');
 server = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: {...process.env, PORT: String(port), DATA_DIR: dir}, stdio: ['ignore','pipe','pipe'] });
 await once(server.stdout,'data');
 admin=(await request('/login','POST',{username:'yuxin',password:'yuxin666'})).body.token;
 const pending=(await request('/groups','GET',undefined,admin)).body.find(x=>x.id===g.id);
 assert.equal(pending.joinRequests[0].status,'pending'); assert.ok(!pending.members.includes('user1'));
 assert.equal((await request(`/groups/${g.id}/requests/user1`,'PUT',{action:'approve'},admin)).status,200);
});
