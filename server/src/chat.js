import { Server } from 'socket.io';
import { eligibleAge } from './age-rules.js';
import { ObjectId } from 'mongodb';
import { createHash } from 'node:crypto';
const reject = (code, message) => { throw Object.assign(new Error(message), { code }); };
const view = m => ({ id: m._id.toHexString(), channelId: m.channelId, clientId: m.clientId, senderId: m.senderId, username: m.username, displayName: m.displayName, text: m.text, imageId:m.imageId??null, avatarId:m.avatarId??null, createdAt: m.createdAt.toISOString() });

export async function attachChat(server, db) {
  const messages = db.collection('messages');
  await messages.createIndex({ channelId: 1, _id: -1 });
  await messages.createIndex({ senderId: 1, clientId: 1 }, { unique: true });
  const io = new Server(server, { cors: { origin: ['http://localhost:4200', 'http://127.0.0.1:4200'] }, maxHttpBufferSize: 16384 });
  async function identity(socket) {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) reject('UNAUTHORIZED', 'Please sign in again.');
    const session = await db.collection('sessions').findOne({ _id: createHash('sha256').update(token).digest('hex'), expiresAt: { $gt: new Date() } });
    const user = session && await db.collection('users').findOne({ id: session.userId });
    if (user && await db.collection('bannedEmails').findOne({_id:user.email.toLowerCase()})) reject('UNAUTHORIZED', 'Account access ended.');
    if (user?.pendingRename) reject('UNAUTHORIZED', 'Finish your username change in My profile.');
    if (!user) reject('UNAUTHORIZED', 'Please sign in again.');
    return user;
  }
  async function access(socket, channelId) {
    if (!Number.isSafeInteger(channelId) || channelId < 1) reject('INVALID', 'Invalid channel.');
    const user = await identity(socket);
    const channel = await db.collection('channels').findOne({ id: channelId });
    const group = channel && await db.collection('groups').findOne({ id: channel.groupId, members: user.username });
    if (!group || group.bannedUsers?.includes(user.username) || !eligibleAge(user, group)) reject('FORBIDDEN', 'You must belong to the parent group and meet its minimum age.');
    return { user, channel, group };
  }
  // Check recipients against live database state, not stale room membership.
  async function broadcast(channelId, event, payload) {
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.channelId !== channelId) continue;
      try { await access(socket, channelId); socket.emit(event, payload); }
      catch { socket.data.channelId = null; socket.emit('access:revoked', { message: 'Channel access ended. Please sign in or check your membership.' }); }
    }
  }
  async function history(channelId, before) {
    if (before !== undefined && (typeof before !== 'string' || !/^[a-f0-9]{24}$/.test(before))) reject('INVALID', 'Invalid history cursor.');
    const rows = await messages.find({ channelId, ...(before ? { _id: { $lt: new ObjectId(before) } } : {}) }).sort({ _id: -1 }).limit(51).toArray();
    const hasMore = rows.length > 50; const page = rows.slice(0, 50).reverse();
    const senders=await db.collection('users').find({id:{$in:page.map(m=>m.senderId)}},{projection:{id:1,avatarId:1}}).toArray();
    const avatars=new Map(senders.map(user=>[user.id,user.avatarId]));
    return { messages:page.map(m=>view({...m,avatarId:avatars.get(m.senderId)??m.avatarId})), before:hasMore?page[0]._id.toHexString():null };
  }
  io.use(async (socket, next) => {
    try { socket.data.user = await identity(socket); next(); }
    catch { next(new Error('Please sign in again.')); }
  });
  io.on('connection', socket => {
    let queue = Promise.resolve();
    let calls = 0, windowStart = Date.now();
    // Serialize events on one socket; bound rate and queue growth.
    function on(event, handler) {
      socket.on(event, (payload, ack) => {
        if (typeof ack !== 'function') return;
        if (Date.now() - windowStart > 10000) { calls = 0; windowStart = Date.now(); }
        if (++calls > 30) return ack({ ok: false, code: 'RATE_LIMIT', message: 'Please slow down and try again.' });
        queue = queue.then(async () => {
          if (!socket.connected) return;
          try { ack({ ok: true, ...await handler(payload ?? {}) }); }
          catch (e) { ack({ ok: false, code: typeof e.code === 'string' ? e.code : 'SERVER_ERROR', message: typeof e.code === 'string' ? e.message : 'Unable to complete the request. Please retry.' }); }
        });
      });
    }
    on('channel:join', async ({ channelId }) => {
      const { user, channel, group } = await access(socket, channelId);
      const previous = socket.data.channelId;
      socket.data.channelId = channelId;
      if (previous && previous !== channelId) await broadcast(previous, 'presence:changed', { channelId: previous, username: user.username, action: 'left' });
      if (previous !== channelId) await broadcast(channelId, 'presence:changed', { channelId, username: user.username, action: 'joined' });
      return { channel: { id: channel.id, name: channel.name, groupName: group.name }, ...await history(channelId) };
    });
    on('channel:history', async ({ channelId, before }) => {
      await access(socket, channelId);
      return history(channelId, before);
    });
    on('channel:leave', async () => {
      const id = socket.data.channelId; socket.data.channelId = null;
      if (id) await broadcast(id, 'presence:changed', { channelId: id, username: socket.data.user.username, action: 'left' });
      return {};
    });
    on('message:send', async ({ channelId, clientId, text, imageId }) => {
      const { user } = await access(socket, channelId);
      if (socket.data.channelId !== channelId) reject('FORBIDDEN', 'Open this channel before sending.');
      if (typeof clientId !== 'string' || !/^[a-zA-Z0-9-]{16,64}$/.test(clientId) || typeof text !== 'string' || (!text.trim()&&!imageId) || text.length > 2000) reject('INVALID', 'Messages must contain 1–2000 characters.');
      if(imageId!==undefined&&imageId!==null){
        if(typeof imageId!=='string'||!/^[a-f0-9]{24}$/.test(imageId))reject('INVALID','Invalid image.');
        const image=await db.collection('media').findOne({_id:new ObjectId(imageId),kind:'chat',ownerId:user.id,channelId});
        if(!image)reject('FORBIDDEN','Upload your own image in this channel first.');
      }
      let message = { _id: new ObjectId(), channelId, clientId, senderId: user.id, username: user.username, displayName: user.displayName, text: text.trim(), imageId:imageId??null, avatarId:user.avatarId??null, createdAt: new Date() };
      try { await messages.insertOne(message); }
      catch (e) {
        if (e.code !== 11000) throw e;
        message = await messages.findOne({ senderId: user.id, clientId });
        if (message.channelId !== channelId || message.text !== text.trim() || (message.imageId??null)!==(imageId??null)) reject('CONFLICT', 'Retry identifier belongs to a different message.');
      }
      // Persist first. Duplicate retries reuse the saved ID; clients merge by that ID.
      await broadcast(channelId, 'message:created', view(message));
      return { message: view(message) };
    });
    socket.on('disconnect', () => {
      const id = socket.data.channelId;
      if (id) void broadcast(id, 'presence:changed', { channelId: id, username: socket.data.user.username, action: 'left' }).catch(() => {});
    });
  });
  async function revalidate() {
    for (const socket of io.sockets.sockets.values()) {
      try {
        if (socket.data.channelId) await access(socket, socket.data.channelId); else await identity(socket);
      } catch {
        socket.data.channelId = null;
        socket.emit('access:revoked', { message: 'Your session or channel membership has changed.' });
      }
    }
  }
  const timer = setInterval(() => { void revalidate().catch(() => {}); }, 5000);
  timer.unref(); io.on('close', () => clearInterval(timer));
  return { io, revalidate, close: async () => { clearInterval(timer); await new Promise(resolve => io.close(resolve)); } };
}
