import { isBan, proposeBan, approveBan } from './moderation.js';
import { ObjectId } from 'mongodb';
import { nextId } from './database.js';
import { eligibleAge } from './age-rules.js';

const clean = value => typeof value === 'string' ? value.trim() : '';
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const view = ({_id, activeKey, targetEmail, ...row}) => ({id:_id.toHexString(), ...row});

/** Authenticated request workflows, mounted before legacy management authorization. */
export function mountRequests(app, db) {
  const requests = db.collection('requests'), groups = db.collection('groups');
  const channels = db.collection('channels'), users = db.collection('users');

  /** Evaluate current resource authority, never a stored browser role or old reviewer list. */
  async function canReview(user, row) {
    if (row.requester === user.username || (isBan(row.type) && row.details.name === user.username)) return false;
    if (!['channel-create','group-ban'].includes(row.type)) return user.role === 'super-admin';
    return !!await groups.findOne({id:row.groupId, admins:user.username});
  }

  app.get('/api/requests', async (req, res) => {
    if (!['mine','review'].includes(req.query.scope)) fail(400, 'Choose mine or review.');
    const before = req.query.before;
    if (before !== undefined && (typeof before !== 'string' || !/^[a-f0-9]{24}$/.test(before))) fail(400, 'Invalid request cursor.');
    let filter = {requester:req.user.username};
    if (req.query.scope === 'review') {
      const assigned = await groups.find({admins:req.user.username}, {projection:{id:1}}).toArray();
      const permitted = [{type:{$in:['channel-create','group-ban']}, groupId:{$in:assigned.map(g => g.id)}}];
      if (req.user.role === 'super-admin') permitted.push({type:{$in:['group-create','group-delete','system-ban']}});
      filter = {requester:{$ne:req.user.username}, $nor:[{type:{$in:['group-ban','system-ban']},'details.name':req.user.username}], status:{$in:['pending','processing']}, $or:permitted};
    }
    if (before) filter._id = {$lt:new ObjectId(before)};
    const rows = await requests.find(filter).sort({_id:-1}).limit(31).toArray();
    res.json({items:rows.slice(0,30).map(view), nextCursor:rows.length > 30 ? rows[29]._id.toHexString() : null});
  });

  app.post('/api/requests', async (req, res) => {
    const {type} = req.body;
    if (isBan(type)) { const row=await proposeBan(db,req.user,req.body); await requests.insertOne(row); return res.status(201).json(view(row)); }
    if (!['group-create','group-delete','channel-create'].includes(type)) fail(400, 'Invalid request type.');
    let group;
    const groupId = req.body.groupId;
    if (type !== 'group-create') {
      if (!Number.isSafeInteger(groupId) || groupId < 1) fail(400, 'Choose a group.');
      group = await groups.findOne({id:groupId});
      if (!group) fail(404, 'Group not found.');
      if (!(type === 'group-delete' ? group.admins : group.members).includes(req.user.username)) fail(403, 'You cannot submit this request for this group.');
    }
    if (type !== 'channel-create' && req.user.role === 'super-admin') fail(403, 'The Super Administrator reviews requests from other users.');
    const details = {};
    if (type === 'group-delete') {
      details.name = group.name;
      details.reason = clean(req.body.reason);
      if (!details.reason || details.reason.length > 500) fail(400, 'Explain the deletion request in 1–500 characters.');
    } else {
      details.name = clean(req.body.name);
      details.description = clean(req.body.description);
      if (!details.name || details.name.length > 80 || !details.description || details.description.length > 500) fail(400, 'Use a name of 1–80 and description of 1–500 characters.');
      const collection = type === 'group-create' ? groups : channels;
      if (await collection.findOne({nameKey:details.name.toLowerCase(), ...(group ? {groupId} : {})})) fail(409, 'That name is already in use.');
      if (type === 'group-create') {
        details.minimumAge = req.body.minimumAge;
        details.themeColor = req.body.themeColor;
        if (!Number.isInteger(details.minimumAge) || details.minimumAge < 0 || details.minimumAge > 120 ||
            typeof details.themeColor !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(details.themeColor)) fail(400, 'Supply a minimum age from 0–120 and a valid colour.');
      }
    }
    if (type === 'group-create' && !eligibleAge(req.user, details)) fail(403, 'Your age must meet the proposed group limit. Update your age in Groups first.');
    if (type === 'channel-create' && !eligibleAge(req.user, group)) fail(403, 'Your age must meet the group limit.');
    const row = {_id:new ObjectId(), type, requester:req.user.username, ...(group ? {groupId,groupName:group.name} : {}),
      details, status:'pending', requestedAt:new Date(),
      activeKey:JSON.stringify([type, req.user.username, groupId ?? null, type === 'group-delete' ? '' : details.name.toLowerCase()])};
    await requests.insertOne(row);
    res.status(201).json(view(row));
  });

  app.put('/api/requests/:id', async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) fail(400, 'Invalid request ID.');
    let row = await requests.findOne({_id:new ObjectId(req.params.id)});
    if (!row) fail(404, 'Request not found.');
    if (!await canReview(req.user, row)) fail(403, 'You cannot review this request. Self-review is not allowed.');
    if (!['pending','processing'].includes(row.status)) fail(409, 'This request has already been reviewed.');
    const {action} = req.body, reason = clean(req.body.reason);
    if (!['approve','reject'].includes(action)) fail(400, 'Choose approve or reject.');
    if (action === 'reject') {
      if (row.status === 'processing') fail(409, 'Approval is already being applied. Resume approval instead.');
      if (!reason || reason.length > 500) fail(400, 'A rejection reason of 1–500 characters is required.');
      row = await requests.findOneAndUpdate({_id:row._id,status:'pending'}, {$set:{status:'rejected',reason,reviewedBy:req.user.username,reviewedAt:new Date()},$unset:{activeKey:''}}, {returnDocument:'after'});
      return res.json(view(row));
    }
    if (isBan(row.type)) return res.json(view(await approveBan(db,row,req.user)));
    const parent = row.groupId && await groups.findOne({id:row.groupId});
    if (row.status === 'pending') {
      const requester = await users.findOne({username:row.requester});
      if (!requester) fail(409, 'The requester no longer exists. Reject this request.');
      if (row.type !== 'group-delete' && !eligibleAge(requester, row.type === 'group-create' ? row.details : parent ?? {})) fail(409, 'The requester no longer meets the age limit. Reject this request.');
      if (row.type !== 'group-create' && (!parent || !(row.type === 'group-delete' ? parent.admins : parent.members).includes(row.requester))) fail(409, 'The requester is no longer eligible. Reject this request.');
      if (row.type !== 'group-delete') {
        const collection = row.type === 'group-create' ? groups : channels;
        if (await collection.findOne({nameKey:row.details.name.toLowerCase(), ...(parent ? {groupId:parent.id} : {})})) fail(409, 'That name is already in use. Reject this request with an explanation.');
      }
      const resultId = row.type === 'group-delete' ? row.groupId : await nextId(db,row.type === 'group-create' ? 'groups' : 'channels');
      // Persist intent and stable resource ID before applying effects. Failed approvals can be resumed.
      row = await requests.findOneAndUpdate({_id:row._id,status:'pending'}, {$set:{status:'processing',resultId,reviewedBy:req.user.username}}, {returnDocument:'after'});
    }
    if (row.type === 'group-delete') {
      await channels.deleteMany({groupId:row.groupId});
      await groups.deleteOne({id:row.groupId});
    } else {
      const common = {id:row.resultId,name:row.details.name,nameKey:row.details.name.toLowerCase(),description:row.details.description};
      const document = row.type === 'group-create'
        ? {...common,minimumAge:row.details.minimumAge,themeColor:row.details.themeColor,members:[row.requester],admins:[row.requester],joinRequests:[]}
        : {...common,groupId:row.groupId,members:[]};
      // Stable ID makes retry after a database or process interruption non-duplicating.
      await (row.type === 'group-create' ? groups : channels).updateOne({id:row.resultId}, {$setOnInsert:document}, {upsert:true});
    }
    row = await requests.findOneAndUpdate({_id:row._id}, {$set:{status:'approved',reviewedAt:new Date()},$unset:{activeKey:''}}, {returnDocument:'after'});
    res.json(view(row));
  });
}
