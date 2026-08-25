import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const PORT = 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json());

const usersFile = path.join(
  __dirname,
  'data',
  'users.json'
);

const groupsFile = path.join(
  __dirname,
  'data',
  'groups.json'
);

const channelsFile = path.join(
  __dirname,
  'data',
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
    console.error(
      'Error reading JSON file:',
      error
    );

    return [];
  }
}

function writeJsonFile(filePath, data) {
  fs.writeFileSync(
    filePath,
    JSON.stringify(data, null, 2),
    'utf8'
  );
}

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
      item.username === username &&
      item.password === password
  );

  if (!user) {
    return res.status(401).json({
      success: false,
      message:
        'Incorrect username or password.'
    });
  }

  res.json({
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

app.post('/api/users', (req, res) => {
  const users = readJsonFile(usersFile);

  const {
    username,
    password,
    displayName,
    email,
    role
  } = req.body;

  if (
    !username ||
    !password ||
    !displayName ||
    !email ||
    !role
  ) {
    return res.status(400).json({
      message:
        'All user fields are required.'
    });
  }

  const usernameExists = users.some(
    (user) =>
      user.username.toLowerCase() ===
      username.toLowerCase()
  );

  if (usernameExists) {
    return res.status(400).json({
      message:
        'Username already exists.'
    });
  }

  const emailExists = users.some(
    (user) =>
      user.email.toLowerCase() ===
      email.toLowerCase()
  );

  if (emailExists) {
    return res.status(400).json({
      message:
        'Email already exists.'
    });
  }

  const nextId =
    users.length === 0
      ? 1
      : Math.max(
          ...users.map(
            (user) => user.id
          )
        ) + 1;

  const newUser = {
    id: nextId,
    username,
    password,
    displayName,
    email,
    role
  };

  users.push(newUser);

  writeJsonFile(
    usersFile,
    users
  );

  res.status(201).json({
    id: newUser.id,
    username: newUser.username,
    displayName: newUser.displayName,
    email: newUser.email,
    role: newUser.role
  });
});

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

  if (user.username === 'yuxin') {
    return res.status(400).json({
      message:
        'The primary Super Administrator cannot be deleted.'
    });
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

  res.json(groups);
});

app.post('/api/groups', (req, res) => {
  const groups =
    readJsonFile(groupsFile);

  const {
    name,
    description
  } = req.body;

  if (!name || !description) {
    return res.status(400).json({
      message:
        'Group name and description are required.'
    });
  }

  const groupExists =
    groups.some(
      (group) =>
        group.name.toLowerCase() ===
        name.toLowerCase()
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
    name,
    description,
    members: []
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
    !name ||
    !description ||
    !groupId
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
        channel.name.toLowerCase() ===
          name.toLowerCase()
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
    name,
    description,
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

app.listen(PORT, () => {
  console.log(
    `YuxinChat server running on http://localhost:${PORT}`
  );
});