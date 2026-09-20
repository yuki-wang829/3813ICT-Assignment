import {auditWrites,mountAudit} from './audit.js';
import {mountProfile,ownProfile,directoryUser,reserveUsername} from './profile.js';
import {mountMedia} from './media.js';
import {mountGroupDetails} from './group-details.js';
import express from 'express';
import cors from 'cors';
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, matchesPassword } from './passwords.js';
import { nextId, publicDocument } from './database.js';
import { mountRequests } from './requests.js';
import { validAge, eligibleAge, mountAgeRules } from './age-rules.js';

const clean = value => typeof value === 'string' ? value.trim() : '';
const tokenHash = token => createHash('sha256').update(token).digest('hex');
const manage = (user, group) => user.role === 'super-admin' || group.admins.includes(user.username);
function fail(status, message) { throw Object.assign(new Error(message), { status }); }

export function createApp(db) {
  const app = express();
  const users = db.collection('users'), groups = db.collection('groups');
  const channels = db.collection('channels'), sessions = db.collection('sessions');
  app.use(cors());
  app.use(express.json({ limit: '32kb' }));
  app.use((req, res, next) => { req.body ??= {}; next(); });

  // This assignment runs one API process. Serialize mutations across related collections
  // so concurrent HTTP requests cannot approve/delete or assign/remove out of order.
  // This is not a database transaction: replica-set transactions are needed for crash atomicity.
  let mutations = Promise.resolve();
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const previous = mutations;
    let release;
    mutations = new Promise(resolve => { release = resolve; });
    const end = res.end;
    res.end = function (...args) { try { return end.apply(this, args); } finally { release(); void app.locals.chat?.revalidate().catch(() => {}); } };
    // Do not release on an early client disconnect while the handler still writes.
    previous.then(() => { if (res.destroyed) release(); else next(); });
  });

  app.use(auditWrites(db));

  app.post('/api/register', async (req, res) => {
    const username = clean(req.body.username), displayName = clean(req.body.displayName);
    const email = clean(req.body.email).toLowerCase(), password = req.body.password;
    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(username) || !displayName || displayName.length > 80 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        typeof password !== 'string' || password.length < 8 || password.length > 128)
      fail(400, 'Use a 3-30 character username, display name, valid email and an 8-128 character password.');
    if (!validAge(req.body.age)) fail(400, 'Enter your age as a whole number from 0 to 120.');
    if (await db.collection('bannedEmails').findOne({_id:email})) fail(403, 'This email cannot be used to register.');
    if (await users.findOne({email})) fail(409, 'That email is already registered.');
    const user = { age:req.body.age, id: await nextId(db, 'users'), username, usernameKey: username.toLowerCase(), displayName, email, password: hashPassword(password), role: 'user' };
    await reserveUsername(db,username,user.id);
    await users.insertOne(user);
    res.status(201).json(publicDocument(user));
  });

  app.post('/api/login', async (req, res) => {
    const user = await users.findOne({ usernameKey: clean(req.body.username).toLowerCase() });
    if (!user || await db.collection('bannedEmails').findOne({_id:user.email.toLowerCase()}) || !matchesPassword(req.body.password, user.password))
      return res.status(401).json({ success: false, message: 'Incorrect username or password.' });
    const token = randomBytes(32).toString('hex');
    await sessions.insertOne({ _id: tokenHash(token), userId: user.id, expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000) });
    res.json({ success: true, token, user: ownProfile(user) });
  });

  app.use('/api', async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!token) fail(401, 'Please sign in again.');
    req.sessionId = tokenHash(token);
    // TTL cleanup is asynchronous, so enforce expiry on every request too.
    const session = await sessions.findOne({ _id: req.sessionId, expiresAt: { $gt: new Date() } });
    if (!session) fail(401, 'Please sign in again.');
    req.user = await users.findOne({ id: session.userId });
    if (req.user && await db.collection('bannedEmails').findOne({_id:req.user.email.toLowerCase()})) fail(401, 'Account access ended.');
    if (!req.user) fail(401, 'Account no longer exists.');
    if (req.user.pendingRename && !['/me','/me/profile','/logout'].includes(req.path)) fail(409, 'Finish your interrupted username change in My profile before continuing.');
    next();
  });
  app.get('/api/me', (req, res) => res.json(ownProfile(req.user)));
  app.post('/api/logout', async (req, res) => { await sessions.deleteOne({ _id: req.sessionId }); res.sendStatus(204); });

  mountGroupDetails(app, db);
  mountMedia(app, db);
  mountProfile(app, db);
  mountAudit(app, db);
  mountAgeRules(app, db);
  mountRequests(app, db);

  app.post('/api/groups/:id/requests', async (req, res) => {
    const group = await groups.findOne({ id: Number(req.params.id) });
    if (!group) fail(404, 'Group not found.');
    if (!eligibleAge(req.user, group)) fail(403, `This group requires a self-reported age of at least ${group.minimumAge}. Update your age in Groups.`);
    const username = req.user.username;
    if (group.bannedUsers?.includes(username)) fail(403, 'You are permanently banned from this group.');
    if (group.members.includes(username)) fail(409, 'You are already a member of this group.');
    if (group.joinRequests.some(r => r.username === username && r.status === 'pending')) fail(409, 'Your request is already awaiting approval.');
    const request = { requestId: randomBytes(16).toString('hex'), username, status: 'pending', requestedAt: new Date().toISOString() };
    await groups.updateOne({ id: group.id }, { $set: { joinRequests: [...group.joinRequests, request] } });
    res.status(201).json(request);
  });

  app.use('/api', async (req, res, next) => {
    if (req.method === 'GET') return next();
    if (req.path.startsWith('/users') && req.user.role !== 'super-admin') fail(403, 'Super Administrator permission required.');
    if (req.path.startsWith('/groups') || req.path.startsWith('/channels')) {
      if ((req.path === '/groups' && req.method === 'POST') || (/^\/groups\/\d+$/.test(req.path) && req.method === 'DELETE')) {
        if (req.user.role !== 'super-admin') fail(403, 'Super Administrator permission required.');
      } else {
        const id = Number(req.path.split('/')[2]);
        const channel = req.path.startsWith('/channels/') ? await channels.findOne({ id }) : null;
        const groupId = req.path.startsWith('/groups/') ? id : channel?.groupId ?? Number(req.body.groupId);
        const group = await groups.findOne({ id: groupId });
        if (!group) fail(404, 'Parent group not found.');
        if (!manage(req.user, group)) fail(403, 'You can only manage groups you belong to.');
      }
    }
    next();
  });

  app.put('/api/groups/:id/requests/:username', async (req, res) => {
    const group = await groups.findOne({ id: Number(req.params.id) });
    if (!group) fail(404, 'Group not found.');
    const { action } = req.body;
    if (!['approve', 'reject'].includes(action)) fail(400, 'Choose approve or reject.');
    const request = [...group.joinRequests].reverse().find(r => r.username === req.params.username);
    if (!request) fail(404, 'Join request not found.');
    if (request.status !== 'pending') fail(409, 'This request has already been reviewed. Refresh the list.');
    if (req.body.requestId && req.body.requestId !== request.requestId) fail(409, 'A newer application exists. Refresh the list.');
    const reason = clean(req.body.reason);
    if (action === 'reject' && (!reason || reason.length > 500)) fail(400, 'Enter a rejection reason of 1 to 500 characters.');
    if (action === 'approve' && group.bannedUsers?.includes(request.username)) fail(403, 'This user is permanently banned from the group.');
    const applicant = await users.findOne({ username: request.username });
    if (!applicant) fail(404, 'The requesting account no longer exists.');
    if (action === 'approve' && !eligibleAge(applicant, group)) fail(409, 'The applicant does not meet the current group age limit.');
    const update = { $set: {
      'joinRequests.$.status': action === 'approve' ? 'approved' : 'rejected',
      'joinRequests.$.reason': action === 'reject' ? reason : '',
      'joinRequests.$.reviewedBy': req.user.username,
      'joinRequests.$.reviewedAt': new Date().toISOString(),
    } };
    if (action === 'approve') update.$addToSet = { members: request.username };
    // Review state and membership change atomically in the same MongoDB document.
    const result = await groups.findOneAndUpdate({ id: group.id, joinRequests: { $elemMatch: { username: request.username, status: 'pending' } } }, update, { returnDocument: 'after' });
    if (!result) fail(409, 'This request has already been reviewed.');
    res.json(publicDocument(result));
  });

  app.get('/api/users', async (req, res) => res.json((await users.find().sort({ id: 1 }).toArray()).map(directoryUser)));
  app.post('/api/users', (req, res) => fail(405, 'Users must create their own account through registration.'));
  app.put('/api/users/:id/role', async (req, res) => {
    const user = await users.findOne({ id: Number(req.params.id) });
    if (!user) fail(404, 'User not found.');
    fail(400, 'Global role changes are disabled. Manage administrators within their group.');
  });
  app.delete('/api/users/:id', async (req, res) => {
    fail(403, 'Submit a system-ban report for independent approval in Requests.');
  });

  app.get('/api/groups', async (req, res) => {
    const all = await groups.find().sort({ id: 1 }).toArray();
    res.json(all.map(group => ({ ...publicDocument(group), joinRequests: group.joinRequests.filter(r => manage(req.user, group) || r.username === req.user.username) })));
  });
  app.post('/api/groups', (req, res) => fail(403, 'Submit a group creation request instead.'));
  // Only an explicitly assigned administrator can change this group's administrators.
  // The conditional pull keeps at least one administrator even under competing requests.
  app.put('/api/groups/:id/admins', async (req, res) => {
    const id = Number(req.params.id);
    const group = await groups.findOne({id});
    if (!group) fail(404, 'Group not found.');
    if (!group.admins.includes(req.user.username)) fail(403, 'Only an administrator assigned to this group can change its administrators.');
    const {username, action} = req.body;
    if (typeof username !== 'string' || !['promote', 'demote'].includes(action)) fail(400, 'Choose a member and promote or demote.');
    const target = await users.findOne({username});
    if (!group.members.includes(username) || !target) fail(400, 'The user must be an existing group member.');
    if (action === 'promote' && !eligibleAge(target, group)) fail(400, 'The member must meet the group age limit.');
    let result;
    if (action === 'promote') {
      result = await groups.findOneAndUpdate({id}, {$addToSet:{admins:username}}, {returnDocument:'after'});
    } else {
      if (!group.admins.includes(username)) fail(409, 'This member is not a group administrator.');
      result = await groups.findOneAndUpdate({id, 'admins.1':{$exists:true}}, {$pull:{admins:username}}, {returnDocument:'after'});
      if (!result) fail(409, 'A group must retain at least one administrator. Promote a replacement first.');
    }
    // A self-demoted caller must not receive other members' private requests.
    res.json({...publicDocument(result), joinRequests:result.joinRequests.filter(r => manage(req.user,result) || r.username === req.user.username)});
  });

  app.put('/api/groups/:id/members', async (req, res) => {
    const id = Number(req.params.id), { username, action } = req.body;
    if (typeof username !== 'string' || !['add', 'remove'].includes(action)) fail(400, 'Invalid member action.');
    const existing = await groups.findOne({id});
    if (!existing) fail(404, 'Group not found.');
    if (action === 'remove') fail(403, 'Submit a group-ban report for independent approval in Requests.');
    if (action === 'add') {
      const user = await users.findOne({ username });
      if (!user) fail(400, 'User does not exist.');
      if ((existing.bannedUsers?.includes(user.username) || !eligibleAge(user, existing))) fail(403, 'The user does not meet the group age limit.');
      if (user.role === 'user') fail(403, 'Standard Users must request to join. Approve their request instead.');
    }
    const group = await groups.findOneAndUpdate({ id }, { $addToSet: { members: username } }, { returnDocument: 'after' });
    if (!group) fail(404, 'Group not found.');
    res.json(publicDocument(group));
  });
  app.delete('/api/groups/:id', (req, res) => fail(403, 'Submit a group deletion request instead.'));

  // Channel access inherits the parent membership; legacy channel.members is no longer authority.
  app.get('/api/channels', async (req, res) => {
    const parents = new Map((await groups.find().toArray()).map(g => [g.id,g]));
    const ages = new Map((await users.find({}, {projection:{username:1,age:1}}).toArray()).map(u => [u.username,u]));
    const rows = await channels.find().sort({id:1}).toArray();
    res.json(rows.map(channel => {
      const parent = parents.get(channel.groupId);
      const members = parent?.members.filter(name => !parent.bannedUsers?.includes(name) && ages.has(name) && eligibleAge(ages.get(name),parent)) ?? [];
      return {...publicDocument(channel),members,themeColor:parent?.themeColor??'#315da8'};
    }));
  });
  app.post('/api/channels', (req, res) => fail(403, 'Submit a channel proposal instead.'));
  app.put('/api/channels/:id/members', (req, res) => fail(403, 'Channel access follows group membership. Manage members in the parent group.'));
  app.delete('/api/channels/:id', async (req, res) => {
    const channel = await channels.findOne({ id: Number(req.params.id) });
    if (!channel) fail(404, 'Channel not found.');
    if (channel.name === 'general' && channel.groupId === 1) fail(400, 'The main General Community channel cannot be deleted.');
    await channels.deleteOne({ id: channel.id });
    res.json({ message: 'Channel deleted successfully.' });
  });
  app.get('/', (req, res) => res.send('YuxinChat server is running with MongoDB.'));
  app.use((error, req, res, next) => {
    if (error.code === 11000) return res.status(409).json({ message: 'Username, email, name or pending request already exists.' });
    const status = error.status || 500;
    if (status === 500) console.error('Database request failed:', error.name);
    res.status(status).json({ message: error.type === 'entity.parse.failed' ? 'Invalid JSON request.' : status < 500 ? error.message : 'Unable to complete the request. Please try again.' });
  });
  return app;
}
