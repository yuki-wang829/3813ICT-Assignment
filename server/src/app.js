import express from 'express';
import cors from 'cors';
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, matchesPassword } from './passwords.js';
import { nextId, publicDocument } from './database.js';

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

  app.post('/api/register', async (req, res) => {
    const username = clean(req.body.username), displayName = clean(req.body.displayName);
    const email = clean(req.body.email).toLowerCase(), password = req.body.password;
    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(username) || !displayName || displayName.length > 80 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        typeof password !== 'string' || password.length < 8 || password.length > 128)
      fail(400, 'Use a 3-30 character username, display name, valid email and an 8-128 character password.');
    const user = { id: await nextId(db, 'users'), username, usernameKey: username.toLowerCase(), displayName, email, password: hashPassword(password), role: 'user' };
    await users.insertOne(user);
    res.status(201).json(publicDocument(user));
  });

  app.post('/api/login', async (req, res) => {
    const user = await users.findOne({ usernameKey: clean(req.body.username).toLowerCase() });
    if (!user || !matchesPassword(req.body.password, user.password))
      return res.status(401).json({ success: false, message: 'Incorrect username or password.' });
    const token = randomBytes(32).toString('hex');
    await sessions.insertOne({ _id: tokenHash(token), userId: user.id, expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000) });
    res.json({ success: true, token, user: publicDocument(user) });
  });

  app.use('/api', async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!token) fail(401, 'Please sign in again.');
    req.sessionId = tokenHash(token);
    // TTL cleanup is asynchronous, so enforce expiry on every request too.
    const session = await sessions.findOne({ _id: req.sessionId, expiresAt: { $gt: new Date() } });
    if (!session) fail(401, 'Please sign in again.');
    req.user = await users.findOne({ id: session.userId });
    if (!req.user) fail(401, 'Account no longer exists.');
    next();
  });
  app.get('/api/me', (req, res) => res.json(publicDocument(req.user)));
  app.post('/api/logout', async (req, res) => { await sessions.deleteOne({ _id: req.sessionId }); res.sendStatus(204); });

  app.post('/api/groups/:id/requests', async (req, res) => {
    const group = await groups.findOne({ id: Number(req.params.id) });
    if (!group) fail(404, 'Group not found.');
    const username = req.user.username;
    if (group.members.includes(username)) fail(409, 'You are already a member of this group.');
    if (group.joinRequests.some(r => r.username === username && r.status === 'pending')) fail(409, 'Your request is already awaiting approval.');
    const request = { username, status: 'pending', requestedAt: new Date().toISOString() };
    await groups.updateOne({ id: group.id }, { $set: { joinRequests: [...group.joinRequests.filter(r => r.username !== username), request] } });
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
    const request = group.joinRequests.find(r => r.username === req.params.username);
    if (!request) fail(404, 'Join request not found.');
    if (request.status !== 'pending') fail(409, 'This request has already been reviewed. Refresh the list.');
    if (!await users.findOne({ username: request.username })) fail(404, 'The requesting account no longer exists.');
    const update = { $set: {
      'joinRequests.$.status': action === 'approve' ? 'approved' : 'rejected',
      'joinRequests.$.reviewedBy': req.user.username,
      'joinRequests.$.reviewedAt': new Date().toISOString(),
    } };
    if (action === 'approve') update.$addToSet = { members: request.username };
    // Review state and membership change atomically in the same MongoDB document.
    const result = await groups.findOneAndUpdate({ id: group.id, joinRequests: { $elemMatch: { username: request.username, status: 'pending' } } }, update, { returnDocument: 'after' });
    if (!result) fail(409, 'This request has already been reviewed.');
    res.json(publicDocument(result));
  });

  app.get('/api/users', async (req, res) => res.json((await users.find().sort({ id: 1 }).toArray()).map(publicDocument)));
  app.post('/api/users', (req, res) => fail(405, 'Users must create their own account through registration.'));
  app.put('/api/users/:id/role', async (req, res) => {
    const user = await users.findOne({ id: Number(req.params.id) });
    if (!user) fail(404, 'User not found.');
    fail(400, 'Global role changes are disabled. Manage administrators within their group.');
  });
  app.delete('/api/users/:id', async (req, res) => {
    const user = await users.findOne({ id: Number(req.params.id) });
    if (!user) fail(404, 'User not found.');
    if (user.role === 'super-admin' || user.id === req.user.id) fail(400, 'The primary Super Administrator or your own account cannot be deleted.');
    if (await groups.findOne({admins:user.username})) fail(409, 'Demote this group administrator after assigning a replacement before deleting the account.');
    await users.deleteOne({ id: user.id });
    await sessions.deleteMany({ userId: user.id });
    await groups.updateMany({}, { $pull: { members: user.username, joinRequests: { username: user.username } } });
    await channels.updateMany({}, { $pull: { members: user.username } });
    res.json({ message: 'User deleted successfully.' });
  });

  app.get('/api/groups', async (req, res) => {
    const all = await groups.find().sort({ id: 1 }).toArray();
    res.json(all.map(group => ({ ...publicDocument(group), joinRequests: group.joinRequests.filter(r => manage(req.user, group) || r.username === req.user.username) })));
  });
  app.post('/api/groups', async (req, res) => {
    const name = clean(req.body.name), description = clean(req.body.description);
    if (!name || name.length > 80 || !description || description.length > 500) fail(400, 'Group name and description are required.');
    const group = { id: await nextId(db, 'groups'), name, nameKey: name.toLowerCase(), description, members: [req.user.username], admins: [req.user.username], joinRequests: [] };
    await groups.insertOne(group);
    res.status(201).json(publicDocument(group));
  });
  // Only an explicitly assigned administrator can change this group's administrators.
  // The conditional pull keeps at least one administrator even under competing requests.
  app.put('/api/groups/:id/admins', async (req, res) => {
    const id = Number(req.params.id);
    const group = await groups.findOne({id});
    if (!group) fail(404, 'Group not found.');
    if (!group.admins.includes(req.user.username)) fail(403, 'Only an administrator assigned to this group can change its administrators.');
    const {username, action} = req.body;
    if (typeof username !== 'string' || !['promote', 'demote'].includes(action)) fail(400, 'Choose a member and promote or demote.');
    if (!group.members.includes(username) || !await users.findOne({username})) fail(400, 'The user must be an existing group member.');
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
    if (action === 'remove' && existing.admins.includes(username)) {
      fail(409, 'Demote this administrator before removing membership; each group must retain an administrator.');
    }
    if (action === 'add') {
      const user = await users.findOne({ username });
      if (!user) fail(400, 'User does not exist.');
      if (user.role === 'user') fail(403, 'Standard Users must request to join. Approve their request instead.');
    }
    const group = await groups.findOneAndUpdate({ id }, action === 'add' ? { $addToSet: { members: username } } : { $pull: { members: username } }, { returnDocument: 'after' });
    if (!group) fail(404, 'Group not found.');
    if (action === 'remove') await channels.updateMany({ groupId: id }, { $pull: { members: username } });
    res.json(publicDocument(group));
  });
  app.delete('/api/groups/:id', async (req, res) => {
    const group = await groups.findOne({ id: Number(req.params.id) });
    if (!group) fail(404, 'Group not found.');
    if (group.name === 'General Community') fail(400, 'The General Community group cannot be deleted.');
    await groups.deleteOne({ id: group.id });
    await channels.deleteMany({ groupId: group.id });
    res.json({ message: 'Group deleted successfully.' });
  });

  app.get('/api/channels', async (req, res) => res.json((await channels.find().sort({ id: 1 }).toArray()).map(publicDocument)));
  app.post('/api/channels', async (req, res) => {
    const name = clean(req.body.name), description = clean(req.body.description), groupId = Number(req.body.groupId);
    if (!name || name.length > 80 || !description || description.length > 500 || !Number.isSafeInteger(groupId) || groupId < 1) fail(400, 'Channel name, description and group are required.');
    const channel = { id: await nextId(db, 'channels'), name, nameKey: name.toLowerCase(), description, groupId, members: [] };
    await channels.insertOne(channel);
    res.status(201).json(publicDocument(channel));
  });
  app.put('/api/channels/:id/members', async (req, res) => {
    const channel = await channels.findOne({ id: Number(req.params.id) });
    if (!channel) fail(404, 'Channel not found.');
    const { username, action } = req.body;
    if (typeof username !== 'string' || !['add', 'remove'].includes(action)) fail(400, 'Invalid member action.');
    if (action === 'add') {
      const group = await groups.findOne({ id: channel.groupId, members: username });
      if (!group || !await users.findOne({ username })) fail(400, 'The user must belong to the parent group before joining its channel.');
    }
    res.json(publicDocument(await channels.findOneAndUpdate({ id: channel.id }, action === 'add' ? { $addToSet: { members: username } } : { $pull: { members: username } }, { returnDocument: 'after' })));
  });
  app.delete('/api/channels/:id', async (req, res) => {
    const channel = await channels.findOne({ id: Number(req.params.id) });
    if (!channel) fail(404, 'Channel not found.');
    if (channel.name === 'general' && channel.groupId === 1) fail(400, 'The main General Community channel cannot be deleted.');
    await channels.deleteOne({ id: channel.id });
    res.json({ message: 'Channel deleted successfully.' });
  });
  app.get('/', (req, res) => res.send('YuxinChat server is running with MongoDB.'));
  app.use((error, req, res, next) => {
    if (error.code === 11000) return res.status(409).json({ message: 'Username, email or name already exists.' });
    const status = error.status || 500;
    if (status === 500) console.error('Database request failed:', error.name);
    res.status(status).json({ message: error.type === 'entity.parse.failed' ? 'Invalid JSON request.' : status < 500 ? error.message : 'Unable to complete the request. Please try again.' });
  });
  return app;
}
