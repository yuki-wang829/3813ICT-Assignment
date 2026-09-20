import {hashPassword,matchesPassword} from './passwords.js';
export const directoryUser = user => ({id:user.id,username:user.username,displayName:user.displayName,role:user.role,avatarId:user.avatarId??null});
export const ownProfile = user => ({...directoryUser(user),email:user.email,age:user.age??null,pendingUsername:user.pendingRename??null});
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
/** Reserve former handles permanently so historical identity cannot be impersonated. */
export async function reserveUsername(db,name,userId) {
 const key=name.toLowerCase();
 const existing=await db.collection('users').findOne({usernameKey:key});
 if(existing && existing.id!==userId)fail(409,'That username is unavailable.');
 const reservation=await db.collection('reservedUsernames').findOne({_id:key});
 if(reservation && reservation.userId!==userId)fail(409,'That username is unavailable.');
 await db.collection('reservedUsernames').updateOne({_id:key},{$setOnInsert:{userId}},{upsert:true});
}
export function mountProfile(app,db) {
 app.put('/api/me/profile',async(req,res)=>{
  const {username,displayName,currentPassword,newPassword}=req.body;
  if('email' in req.body || 'role' in req.body || 'id' in req.body)fail(400,'Email and account permissions cannot be edited.');
  if(typeof username!=='string'||!/^[a-zA-Z0-9_-]{3,30}$/.test(username)||typeof displayName!=='string'||!displayName.trim()||displayName.trim().length>80)fail(400,'Use a 3–30 character username and a display name of 1–80 characters.');
  if(!matchesPassword(currentPassword,req.user.password))fail(403,'Enter your current password to save profile changes.');
  if(newPassword!==undefined&&newPassword!==''&&(typeof newPassword!=='string'||newPassword.length<8||newPassword.length>128))fail(400,'New password must contain 8–128 characters.');
  if(req.user.pendingRename && req.user.pendingRename!==username)fail(409,'Finish the interrupted username change before choosing another username.');
  const previous=req.user.username;
  await reserveUsername(db,previous,req.user.id);
  await reserveUsername(db,username,req.user.id);
  if(previous!==username) {
   await db.collection('users').updateOne({id:req.user.id},{$set:{pendingRename:username}});
   // References move before the login handle: interrupted changes fail closed for old membership.
   const rename={ $map:{input:'$$names',as:'name',in:{$cond:[{$eq:['$$name',previous]},username,'$$name']}}};
   const field=name=>({$let:{vars:{names:{$ifNull:['$'+name,[]]}},in:rename}});
   const joinRequests = {$map:{
    input:{$ifNull:['$joinRequests',[]]}, as:'r',
    in:{$mergeObjects:['$$r',{username:{$cond:[{$eq:['$$r.username',previous]},username,'$$r.username']}}]}
   }};
   await db.collection('groups').updateMany({},[{$set:{members:field('members'),admins:field('admins'),bannedUsers:field('bannedUsers'),joinRequests}}]);
   await db.collection('channels').updateMany({},[{$set:{members:field('members')}}]);
   const requests=await db.collection('requests').find({$or:[{requester:previous},{targetId:req.user.id}]}).toArray();
   for(const row of requests) {
    const set={};
    if(row.requester===previous){set.requester=username;if(row.activeKey){const key=JSON.parse(row.activeKey);key[1]=username;set.activeKey=JSON.stringify(key);}}
    if(row.targetId===req.user.id)set['details.name']=username;
    await db.collection('requests').updateOne({_id:row._id},{$set:set});
   }
  }
  const update={username,usernameKey:username.toLowerCase(),displayName:displayName.trim()};
  if(newPassword)update.password=hashPassword(newPassword);
  if(newPassword||previous!==username)await db.collection('sessions').deleteMany({userId:req.user.id,_id:{$ne:req.sessionId}});
  const user=await db.collection('users').findOneAndUpdate({id:req.user.id},{$set:update,$unset:{pendingRename:''}},{returnDocument:'after'});
  res.json(ownProfile(user));
 });
}
