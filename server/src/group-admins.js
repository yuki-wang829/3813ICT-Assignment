// Upgrade legacy groups once. Explicit assignments are never inferred again after migration.
export async function ensureGroupAdmins(db) {
  const users = await db.collection('users').find().toArray();
  const byName = new Map(users.map(user => [user.username, user]));
  // A persisted rename may have moved references before the login handle. Keep startup
  // available so the owner can resume; only accept an alias reserved to that same ID.
  for (const user of users.filter(user => user.pendingRename)) {
    const reservation = await db.collection('reservedUsernames').findOne({_id:user.pendingRename.toLowerCase(),userId:user.id});
    if (reservation && !byName.has(user.pendingRename)) byName.set(user.pendingRename,user);
  }
  const updates = [];
  for (const group of await db.collection('groups').find().toArray()) {
    const admins = group.admins === undefined ? group.members.filter(name => byName.get(name)?.role === 'group-admin') : group.admins;
    if (group.admins === undefined && !admins.length) {
      const fallback = group.members.find(name => byName.get(name)?.role === 'super-admin');
      if (fallback) admins.push(fallback);
    }
    if (!Array.isArray(admins) || !admins.length || new Set(admins).size !== admins.length ||
        !admins.every(name => byName.has(name) && group.members.includes(name))) {
      throw new Error(`Group ${group.id} needs at least one valid member administrator. No assignments were changed.`);
    }
    if (group.admins === undefined) updates.push({id:group.id, admins});
  }
  for (const {id, admins} of updates) {
    await db.collection('groups').updateOne({id, admins:{$exists:false}}, {$set:{admins}});
  }
}
