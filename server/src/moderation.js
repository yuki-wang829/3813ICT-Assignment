import { ObjectId } from 'mongodb';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export const isBan = type => ['group-ban','system-ban'].includes(type);

export async function proposeBan(db,user,body) {
  const target=await db.collection('users').findOne({username:body.target});
  if(!target) fail(404,'Reported user not found.');
  if(target.id===user.id || target.role==='super-admin') fail(403,'You cannot report yourself or the Super Administrator for a ban.');
  const reason=typeof body.reason==='string'?body.reason.trim():'';
  if(!reason || reason.length>500) fail(400,'Describe the report in 1–500 characters.');
  let group;
  if(body.type==='group-ban') {
    group=await db.collection('groups').findOne({id:body.groupId});
    if(!group || !group.members.includes(user.username) || !group.members.includes(target.username)) fail(403,'Both users must belong to the reported group.');
    if(group.bannedUsers?.includes(target.username)) fail(409,'This user is already banned from the group.');
  }
  if(body.type==='system-ban' && user.role==='super-admin') fail(403,'The Super Administrator reviews reports from other users.');
  return {_id:new ObjectId(),type:body.type,requester:user.username,targetId:target.id,
    ...(group?{groupId:group.id,groupName:group.name}:{}),
    details:{name:target.username,reason},status:'pending',requestedAt:new Date(),
    activeKey:JSON.stringify([body.type,user.username,group?.id??null,target.id])};
}

/** Persist enforcement before cleanup. Repeated application is safe after interruption. */
export async function approveBan(db,row,reviewer) {
  const users=db.collection('users'),groups=db.collection('groups'),requests=db.collection('requests');
  const target=await users.findOne({id:row.targetId});
  const group=row.type==='group-ban'?await groups.findOne({id:row.groupId}):null;
  if(target && (row.type==='group-ban' ? group?.admins.includes(target.username) : await groups.findOne({admins:target.username}))) fail(409,'Assign a replacement and demote the reported administrator before approving the ban.');
  if(row.status==='pending') {
    if(!target || target.role==='super-admin' || target.id===reviewer.id) fail(409,'The reported account is no longer eligible for this decision.');
    if(row.type==='group-ban' && (!group || !group.members.includes(row.requester) || !group.members.includes(target.username))) fail(409,'Group membership changed. Reject this report with an explanation.');
    row=await requests.findOneAndUpdate({_id:row._id,status:'pending'},{$set:{status:'processing',reviewedBy:reviewer.username,targetEmail:target.email.toLowerCase(),targetDisplayName:target.displayName}},{returnDocument:'after'});
  }
  if(row.type==='group-ban') {
    await groups.updateOne({id:row.groupId},{$addToSet:{bannedUsers:row.details.name},$pull:{members:row.details.name,admins:row.details.name}});
    await db.collection('channels').updateMany({groupId:row.groupId},{$pull:{members:row.details.name}});
  } else {
    await db.collection('bannedEmails').updateOne({_id:row.targetEmail},{$setOnInsert:{requestId:row._id,createdAt:new Date()}},{upsert:true});
    await db.collection('sessions').deleteMany({userId:row.targetId});
    await groups.updateMany({},{$pull:{members:row.details.name,admins:row.details.name}});
    await db.collection('channels').updateMany({},{$pull:{members:row.details.name}});
    await users.deleteOne({id:row.targetId});
  }
  return requests.findOneAndUpdate({_id:row._id},{$set:{status:'approved',reviewedAt:new Date()},$unset:{activeKey:''}},{returnDocument:'after'});
}
