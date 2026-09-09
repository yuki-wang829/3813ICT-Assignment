import express from 'express';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const sessions = new Map();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json({ limit: '32kb' }));

const usersFile = path.resolve(
  __dirname,
  process.env.DATA_DIR || 'data',
  'users.json'
);

const groupsFile = path.resolve(
  __dirname,
  process.env.DATA_DIR || 'data',
  'groups.json'
);

const channelsFile = path.resolve(
  __dirname,
  process.env.DATA_DIR || 'data',
  'channels.json'
);

function readJsonFile(filePath) {
  try {
    const data = fs.readFileSync(
      filePath,
      'utf8'
    );

    if (!data.trim()) {
      return [];
    }

    return JSON.parse(data);
  } catch (error) {
    // Never replace unreadable persistent data with an empty collection.
    throw new Error(`Cannot read ${path.basename(filePath)}: ${error.message}`);
  }
}

function writeJsonFile(filePath, data) {
  const temporary = `${filePath}.tmp`;
  fs.writeFileSync(
    temporary,
    JSON.stringify(data, null, 2),
    'utf8'
  );
  fs.renameSync(temporary, filePath);
}

// Salt new passwords; accept the existing Phase 1 fixtures for migration.
function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
function matchesPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  if (!stored.startsWith('scrypt:')) return password === stored;
  const [, salt, digest] = stored.split(':');
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(digest, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
function safeUser({ password, ...user }) { return user; }
function canManageGroup(user, group) {
  return user.role === 'super-admin' ||
    (user.role === 'group-admin' && group.members.includes(user.username));
}

// Self-registration cannot grant administrator privileges, even with a forged role.
app.post('/api/register', (req, res) => {
  const { password } = req.body;
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const displayName = typeof req.body.displayName === 'string' ? req.body.displayName.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!/^[a-zA-Z0-9_-]{3,30}$/.test(username) || !displayName || displayName.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: 'Use a 3-30 character username, display name, valid email and an 8-128 character password.' });
  }
  const users = readJsonFile(usersFile);
  if (users.some(u => u.username.trim().toLowerCase() === username.trim().toLowerCase() || u.email.toLowerCase() === email)) {
    return res.status(409).json({ message: 'Username or email already exists.' });
  }
  const user = { id: Math.max(0, ...users.map(u => u.id)) + 1, username, displayName, email,
    password: hashPassword(password), role: 'user' };
  users.push(user);
  writeJsonFile(usersFile, users);
  res.status(201).json(safeUser(user));
});

/*
  LOGIN
*/
app.post('/api/login', (req, res) => {
  const {
    username,
    password
  } = req.body;

  const users = readJsonFile(usersFile);

  const user = users.find(
    (item) =>
      typeof username === 'string' && item.username.trim().toLowerCase() === username.trim().toLowerCase() &&
      matchesPassword(password, item.password)
  );

  if (!user) {
    return res.status(401).json({
      success: false,
      message:
        'Incorrect username or password.'
    });
  }

  const token = randomBytes(32).toString('hex');
  sessions.set(token, { userId: user.id, expires: Date.now() + 8 * 60 * 60 * 1000 });
  res.json({
    token,
    success: true,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      role: user.role
    }
  });
});

// Resolve roles from persistent server data, never from a client-supplied role.
app.use('/api', (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  const session = sessions.get(token);
  if (!session || session.expires < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ message: 'Please sign in again.' });
  }
  req.user = readJsonFile(usersFile).find(u => u.id === session.userId);
  if (!req.user) return res.status(401).json({ message: 'Account no longer exists.' });
  req.token = token;
  next();
});
app.get('/api/me', (req, res) => res.json(safeUser(req.user)));
app.post('/api/logout', (req, res) => { sessions.delete(req.token); res.sendStatus(204); });
// Members request for themselves; no request-supplied identity or role is trusted.
app.post('/api/groups/:id/requests', (req, res) => {
  const groups = readJsonFile(groupsFile);
  const group = groups.find(g => g.id === Number(req.params.id));
  if (!group) return res.status(404).json({ message: 'Group not found.' });
  if (group.members.includes(req.user.username)) return res.status(409).json({ message: 'You are already a member of this group.' });
  group.joinRequests ??= [];
  const existing = group.joinRequests.find(r => r.username === req.user.username);
  if (existing?.status === 'pending') return res.status(409).json({ message: 'Your request is already awaiting approval.' });
  const request = { username: req.user.username, status: 'pending', requestedAt: new Date().toISOString() };
  // Rejected requests may be retried; store the latest attempt for each user.
  group.joinRequests = group.joinRequests.filter(r => r.username !== req.user.username);
  group.joinRequests.push(request);
  writeJsonFile(groupsFile, groups);
  res.status(201).json(request);
});

app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  if (req.path.startsWith('/users') && req.user.role !== 'super-admin')
    return res.status(403).json({ message: 'Super Administrator permission required.' });
  if (req.path.startsWith('/groups') || req.path.startsWith('/channels')) {
    if (req.user.role === 'user') return res.status(403).json({ message: 'Administrator permission required.' });
    if (req.path === '/groups' && req.method === 'POST' || /^\/groups\/\d+$/.test(req.path) && req.method === 'DELETE') {
      if (req.user.role !== 'super-admin') return res.status(403).json({ message: 'Super Administrator permission required.' });
    } else {
      const groups = readJsonFile(groupsFile);
      const id = Number(req.path.split('/')[2]);
      const channel = req.path.startsWith('/channels/') ? readJsonFile(channelsFile).find(c => c.id === id) : null;
      const groupId = req.path.startsWith('/groups/') ? id : channel?.groupId ?? Number(req.body.groupId);
      const group = groups.find(g => g.id === groupId);
      if (!group) return res.status(404).json({ message: 'Parent group not found.' });
      if (!canManageGroup(req.user, group)) return res.status(403).json({ message: 'You can only manage groups you belong to.' });
    }
  }
  next();
});

// Approval and membership are saved together in the same JSON document.
app.put('/api/groups/:id/requests/:username', (req, res) => {
  const groups = readJsonFile(groupsFile);
  const group = groups.find(g => g.id === Number(req.params.id));
  if (!group) return res.status(404).json({ message: 'Group not found.' });
  const { action } = req.body;
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ message: 'Choose approve or reject.' });
  const request = (group.joinRequests ?? []).find(r => r.username === req.params.username);
  if (!request) return res.status(404).json({ message: 'Join request not found.' });
  if (request.status !== 'pending') return res.status(409).json({ message: 'This request has already been reviewed. Refresh the list.' });
  if (!readJsonFile(usersFile).some(u => u.username === request.username)) return res.status(404).json({ message: 'The requesting account no longer exists.' });
  request.status = action === 'approve' ? 'approved' : 'rejected';
  request.reviewedBy = req.user.username;
  request.reviewedAt = new Date().toISOString();
  if (action === 'approve' && !group.members.includes(request.username)) group.members.push(request.username);
  writeJsonFile(groupsFile, groups);
  res.json(group);
});

app.put('/api/users/:id/role', (req, res) => {
  const users = readJsonFile(usersFile);
  const user = users.find(u => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ message: 'User not found.' });
  if (!['user', 'group-admin', 'super-admin'].includes(req.body.role)) return res.status(400).json({ message: 'Invalid role.' });
  if (user.username === 'yuxin' || user.id === req.user.id) return res.status(400).json({ message: 'Cannot change the primary administrator or your own role.' });
  user.role = req.body.role;
  writeJsonFile(usersFile, users);
  res.json(safeUser(user));
});

/*
  USERS
*/
app.get('/api/users', (req, res) => {
  const users = readJsonFile(usersFile);

  const safeUsers = users.map((user) => ({
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    role: user.role
  }));

  res.json(safeUsers);
});

app.post('/api/users', (req, res) => res.status(405).json({ message: 'Users must create their own account through registration.' }));

app.delete('/api/users/:id', (req, res) => {
  const users = readJsonFile(usersFile);

  const userId = Number(
    req.params.id
  );

  const user = users.find(
    (item) =>
      item.id === userId
  );

  if (!user) {
    return res.status(404).json({
      message:
        'User not found.'
    });
  }

  if (user.username === 'yuxin' || user.id === req.user.id) {
    return res.status(400).json({
      message:
        'The primary Super Administrator cannot be deleted.'
    });
  }

  // A deleted account's session must not survive a later numeric ID reuse.
  for (const [token, session] of sessions) {
    if (session.userId === userId) sessions.delete(token);
  }

  const updatedUsers = users.filter(
    (item) =>
      item.id !== userId
  );

  writeJsonFile(
    usersFile,
    updatedUsers
  );

  /*
    Remove the deleted user from groups.
  */
  const groups =
    readJsonFile(groupsFile);

  const updatedGroups =
    groups.map(
      (group) => ({
        ...group,
        joinRequests: (group.joinRequests ?? []).filter(request => request.username !== user.username),
        members:
          group.members.filter(
            (member) =>
              member !== user.username
          )
      })
    );

  writeJsonFile(
    groupsFile,
    updatedGroups
  );

  /*
    Remove the deleted user from channels.
  */
  const channels =
    readJsonFile(channelsFile);

  const updatedChannels =
    channels.map(
      (channel) => ({
        ...channel,
        members:
          (channel.members ?? []).filter(
            (member) =>
              member !== user.username
          )
      })
    );

  writeJsonFile(
    channelsFile,
    updatedChannels
  );

  res.json({
    message:
      'User deleted successfully.'
  });
});

/*
  GROUPS
*/
app.get('/api/groups', (req, res) => {
  const groups =
    readJsonFile(groupsFile);

  res.json(groups.map(group => ({
    ...group,
    // Administrators see their groups' queues; applicants see only their own status.
    joinRequests: (group.joinRequests ?? []).filter(request => canManageGroup(req.user, group) || request.username === req.user.username)
  })));
});

app.post('/api/groups', (req, res) => {
  const groups =
    readJsonFile(groupsFile);

  const {
    name,
    description
  } = req.body;

  if (typeof name !== 'string' || !name.trim() || name.length > 80 || typeof description !== 'string' || !description.trim() || description.length > 500) {
    return res.status(400).json({
      message:
        'Group name and description are required.'
    });
  }

  const groupExists =
    groups.some(
      (group) =>
        group.name.trim().toLowerCase() ===
        name.trim().toLowerCase()
    );

  if (groupExists) {
    return res.status(400).json({
      message:
        'Group already exists.'
    });
  }

  const nextId =
    groups.length === 0
      ? 1
      : Math.max(
          ...groups.map(
            (group) => group.id
          )
        ) + 1;

  const newGroup = {
    id: nextId,
    name: name.trim(),
    description: description.trim(),
    members: [req.user.username],
    joinRequests: []
  };

  groups.push(newGroup);

  writeJsonFile(
    groupsFile,
    groups
  );

  res.status(201).json(
    newGroup
  );
});

app.put(
  '/api/groups/:id/members',
  (req, res) => {
    const groups =
      readJsonFile(groupsFile);

    const groupId = Number(
      req.params.id
    );

    const {
      username,
      action
    } = req.body;

    const group = groups.find(
      (item) =>
        item.id === groupId
    );

    if (!group) {
      return res.status(404).json({
        message:
          'Group not found.'
      });
    }

    if (action === 'add') {
      const target = readJsonFile(usersFile).find(u => u.username === username);
      if (!target) return res.status(400).json({ message: 'User does not exist.' });
      // Ordinary users must follow request -> review; the legacy assignment API cannot bypass it.
      if (target.role === 'user') return res.status(403).json({ message: 'Standard Users must request to join. Approve their request instead.' });

      if (
        !group.members.includes(
          username
        )
      ) {
        group.members.push(
          username
        );
      }

    } else if (
      action === 'remove'
    ) {

      group.members =
        group.members.filter(
          (member) =>
            member !== username
        );

      /*
        Also remove the user from channels
        that belong to this group.
      */
      const channels =
        readJsonFile(channelsFile);

      const updatedChannels =
        channels.map(
          (channel) => {

            if (
              channel.groupId === groupId
            ) {

              return {
                ...channel,
                members:
                  (channel.members ?? []).filter(
                    (member) =>
                      member !== username
                  )
              };
            }

            return channel;
          }
        );

      writeJsonFile(
        channelsFile,
        updatedChannels
      );

    } else {

      return res.status(400).json({
        message:
          'Invalid member action.'
      });
    }

    writeJsonFile(
      groupsFile,
      groups
    );

    res.json(group);
  }
);

app.delete('/api/groups/:id', (req, res) => {
  const groups =
    readJsonFile(groupsFile);

  const groupId = Number(
    req.params.id
  );

  const group = groups.find(
    (item) =>
      item.id === groupId
  );

  if (!group) {
    return res.status(404).json({
      message:
        'Group not found.'
    });
  }

  if (
    group.name ===
    'General Community'
  ) {
    return res.status(400).json({
      message:
        'The General Community group cannot be deleted.'
    });
  }

  const updatedGroups =
    groups.filter(
      (item) =>
        item.id !== groupId
    );

  writeJsonFile(
    groupsFile,
    updatedGroups
  );

  /*
    Delete channels that belong
    to the deleted group.
  */
  const channels =
    readJsonFile(channelsFile);

  const updatedChannels =
    channels.filter(
      (channel) =>
        channel.groupId !== groupId
    );

  writeJsonFile(
    channelsFile,
    updatedChannels
  );

  res.json({
    message:
      'Group deleted successfully.'
  });
});

/*
  CHANNELS
*/
app.get('/api/channels', (req, res) => {
  const channels =
    readJsonFile(channelsFile);

  res.json(channels);
});

app.post('/api/channels', (req, res) => {
  const channels =
    readJsonFile(channelsFile);

  const {
    name,
    description,
    groupId
  } = req.body;

  if (
    typeof name !== 'string' || !name.trim() || name.length > 80 ||
    typeof description !== 'string' || !description.trim() || description.length > 500 ||
    !Number.isSafeInteger(Number(groupId)) || Number(groupId) <= 0
  ) {
    return res.status(400).json({
      message:
        'Channel name, description and group are required.'
    });
  }

  const duplicateChannel =
    channels.some(
      (channel) =>
        channel.groupId ===
          Number(groupId) &&
        channel.name.trim().toLowerCase() ===
          name.trim().toLowerCase()
    );

  if (duplicateChannel) {
    return res.status(400).json({
      message:
        'Channel already exists in this group.'
    });
  }

  const nextId =
    channels.length === 0
      ? 1
      : Math.max(
          ...channels.map(
            (channel) =>
              channel.id
          )
        ) + 1;

  const newChannel = {
    id: nextId,
    name: name.trim(),
    description: description.trim(),
    groupId: Number(groupId),
    members: []
  };

  channels.push(newChannel);

  writeJsonFile(
    channelsFile,
    channels
  );

  res.status(201).json(
    newChannel
  );
});

app.put(
  '/api/channels/:id/members',
  (req, res) => {
    const channels =
      readJsonFile(channelsFile);

    const channelId = Number(
      req.params.id
    );

    const {
      username,
      action
    } = req.body;

    const channel = channels.find(
      (item) =>
        item.id === channelId
    );

    if (!channel) {
      return res.status(404).json({
        message:
          'Channel not found.'
      });
    }

    if (!channel.members) {
      channel.members = [];
    }

    if (action === 'add') {
      const group = readJsonFile(groupsFile).find(g => g.id === channel.groupId);
      if (!readJsonFile(usersFile).some(u => u.username === username) || !group?.members.includes(username))
        return res.status(400).json({ message: 'The user must belong to the parent group before joining its channel.' });

      if (
        !channel.members.includes(
          username
        )
      ) {
        channel.members.push(
          username
        );
      }

    } else if (
      action === 'remove'
    ) {

      channel.members =
        channel.members.filter(
          (member) =>
            member !== username
        );

    } else {

      return res.status(400).json({
        message:
          'Invalid member action.'
      });
    }

    writeJsonFile(
      channelsFile,
      channels
    );

    res.json(channel);
  }
);

app.delete(
  '/api/channels/:id',
  (req, res) => {
    const channels =
      readJsonFile(channelsFile);

    const channelId = Number(
      req.params.id
    );

    const channel =
      channels.find(
        (item) =>
          item.id === channelId
      );

    if (!channel) {
      return res.status(404).json({
        message:
          'Channel not found.'
      });
    }

    if (
      channel.name === 'general' &&
      channel.groupId === 1
    ) {
      return res.status(400).json({
        message:
          'The main General Community channel cannot be deleted.'
      });
    }

    const updatedChannels =
      channels.filter(
        (item) =>
          item.id !== channelId
      );

    writeJsonFile(
      channelsFile,
      updatedChannels
    );

    res.json({
      message:
        'Channel deleted successfully.'
    });
  }
);

/*
  TEST ROUTE
*/
app.get('/', (req, res) => {
  res.send(
    'YuxinChat server is running.'
  );
});

app.use((error, req, res, next) => {
  console.error(error.message);
  res.status(error.status || 500).json({ message: error.status === 400 ? 'Invalid JSON request.' : 'Unable to complete the request. Please try again.' });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(
    `YuxinChat server running on http://localhost:${PORT}`
  );
});