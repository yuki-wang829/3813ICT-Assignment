import {ObjectId} from 'mongodb';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
/** Minimal completed-ban identities; never expose email, report text or private profiles. */
export function mountBanDirectory(app,db){
 app.get('/api/bans/system',async(req,res)=>{
  if(req.user.role!=='super-admin')fail(403,'Super Administrator permission required.');
  const before=req.query.before;
  if(before!==undefined&&(typeof before!=='string'||!/^[a-f0-9]{24}$/.test(before)))fail(400,'Invalid ban cursor.');
  const rows=await db.collection('requests').find({type:'system-ban',status:'approved',...(before?{_id:{$lt:new ObjectId(before)}}:{})}).sort({_id:-1}).limit(31).toArray();
  res.json({items:rows.slice(0,30).map(r=>({id:r._id.toHexString(),userId:r.targetId,username:r.details.name,displayName:r.targetDisplayName??r.details.name,bannedAt:r.reviewedAt,reviewedBy:r.reviewedBy})),nextCursor:rows.length>30?rows[29]._id.toHexString():null});
 });
 app.get('/api/groups/:id/bans',async(req,res)=>{
  const group=await db.collection('groups').findOne({id:Number(req.params.id)});
  if(!group)fail(404,'Group not found.');
  if(!group.admins.includes(req.user.username))fail(403,'Only an assigned group administrator can view banned members.');
  const before=req.query.before;
  if(before!==undefined&&(typeof before!=='string'||!/^[a-zA-Z0-9_-]{3,30}$/.test(before)))fail(400,'Invalid ban cursor.');
  const names=[...new Set(group.bannedUsers??[])].sort().filter(name=>before===undefined||name>before).slice(0,31);
  const users=await db.collection('users').find({username:{$in:names.slice(0,30)}},{projection:{username:1,displayName:1}}).toArray();
  res.json({items:names.slice(0,30).map(username=>({id:username,username,displayName:users.find(u=>u.username===username)?.displayName??username})),nextCursor:names.length>30?names[29]:null});
 });
}
