import { MongoClient } from 'mongodb';
import { ensureGroupAdmins } from './group-admins.js';

// One connection pool per server; fail startup instead of falling back to JSON.
export async function connectDatabase() {
  const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017', {
    serverSelectionTimeoutMS: 5000,
  });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'yuxinchat');
    await db.command({ ping: 1 });
    for (const name of ['users', 'groups', 'channels']) {
      await db.collection(name).createIndex({ id: 1 }, { unique: true });
    }
    await db.collection('users').createIndex({ usernameKey: 1 }, { unique: true });
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    // Reject concurrent attempts to create a second system administrator.
    // Existing duplicates fail startup rather than silently demoting accounts.
    await db.collection('users').createIndex({ role: 1 }, {
      name: 'single_super_admin', unique: true,
      partialFilterExpression: { role: 'super-admin' },
    });
    await db.collection('groups').createIndex({ nameKey: 1 }, { unique: true });
    await db.collection('channels').createIndex({ groupId: 1, nameKey: 1 }, { unique: true });
    await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    await db.collection('sessions').createIndex({ userId: 1 });
    await db.collection('requests').createIndex({activeKey:1}, {unique:true,sparse:true});
    await db.collection('requests').createIndex({requester:1,_id:-1});
    await db.collection('requests').createIndex({status:1,type:1,groupId:1,_id:-1});
    await db.collection('auditLogs').createIndex({occurredAt:-1,_id:-1});
    await db.collection('auditLogs').createIndex({type:1,occurredAt:-1,_id:-1});
    await ensureGroupAdmins(db);
    return { client, db };
  } catch (error) {
    await client.close();
    throw error;
  }
}

// Atomic counters do not reuse a deleted account's ID or race on max(id) + 1.
export async function nextId(db, name) {
  const counter = await db.collection('counters').findOneAndUpdate(
    { _id: name }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' },
  );
  return counter.value;
}

export function publicDocument({ _id, usernameKey, nameKey, password, age, ...document }) {
  return document;
}
