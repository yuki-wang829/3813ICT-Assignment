import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hashPassword } from './passwords.js';

// Validate everything before writing. Imports only into an empty target database.
export async function migrateJson(db, directory) {
  if (await db.collection('migrations').findOne({ _id: 'phase1-json' })) return { alreadyImported: true };
  const data = {};
  for (const name of ['users', 'groups', 'channels']) {
    if (await db.collection(name).countDocuments()) throw new Error('Target contains data; choose a new MONGODB_DB. Nothing was overwritten.');
    data[name] = JSON.parse(await readFile(join(directory, `${name}.json`), 'utf8'));
    if (!Array.isArray(data[name])) throw new Error(`${name}.json must contain an array.`);
    const ids = new Set();
    for (const row of data[name]) {
      if (!Number.isSafeInteger(row.id) || row.id < 1 || ids.has(row.id)) throw new Error(`Invalid/duplicate ${name} ID.`);
      ids.add(row.id);
    }
  }
  if (data.users.filter(user => user.role === 'super-admin').length !== 1) {
    throw new Error('Source must contain exactly one Super Administrator. Nothing was imported.');
  }
  const usernames = new Set();
  const emails = new Set();
  for (const user of data.users) {
    user.usernameKey = user.username.trim().toLowerCase();
    user.email = user.email.trim().toLowerCase();
    if (usernames.has(user.usernameKey) || emails.has(user.email)) throw new Error('Duplicate username/email in source.');
    if (!['user', 'group-admin', 'super-admin'].includes(user.role) || typeof user.password !== 'string') throw new Error('Invalid source user.');
    usernames.add(user.usernameKey); emails.add(user.email);
    if (!user.password.startsWith('scrypt:')) user.password = hashPassword(user.password);
  }
  const members = new Set(data.users.map(u => u.username));
  const names = new Set();
  for (const group of data.groups) {
    group.nameKey = group.name.trim().toLowerCase();
    group.joinRequests ??= [];
    if (group.admins === undefined) {
      group.admins = group.members.filter(name => data.users.some(u => u.username === name && u.role === 'group-admin'));
      if (!group.admins.length) group.admins = group.members.filter(name => data.users.some(u => u.username === name && u.role === 'super-admin'));
    }
    if (!Array.isArray(group.admins) || !group.admins.length || !group.admins.every(name => members.has(name) && group.members.includes(name))) throw new Error('Group needs a valid administrator.');
    if (names.has(group.nameKey)) throw new Error('Duplicate source group name.');
    names.add(group.nameKey);
    if (!group.members.every(u => members.has(u)) || !group.joinRequests.every(r => members.has(r.username) && ['pending','approved','rejected'].includes(r.status))) throw new Error('Invalid group relationship.');
  }
  const channelNames = new Set();
  for (const channel of data.channels) {
    channel.nameKey = channel.name.trim().toLowerCase();
    channel.members ??= [];
    const parent = data.groups.find(g => g.id === channel.groupId);
    if (!parent || !channel.members.every(u => parent.members.includes(u))) throw new Error('Invalid channel parent/member.');
    const key = `${channel.groupId}:${channel.nameKey}`;
    if (channelNames.has(key)) throw new Error('Duplicate source channel name.');
    channelNames.add(key);
  }
  // A failed import is deliberately not silently retried into a partially populated database.
  // Keep the original JSON and choose a fresh database if interrupted.
  for (const name of ['users', 'groups', 'channels']) {
    if (data[name].length) await db.collection(name).insertMany(data[name]);
    await db.collection('counters').updateOne({ _id: name }, { $max: { value: Math.max(0, ...data[name].map(x => x.id)) } }, { upsert: true });
  }
  await db.collection('migrations').insertOne({ _id: 'phase1-json', completedAt: new Date() });
  return Object.fromEntries(Object.entries(data).map(([name, rows]) => [name, rows.length]));
}
