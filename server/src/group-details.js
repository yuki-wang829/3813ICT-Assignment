import {publicDocument} from './database.js';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function details(body){
 const name=typeof body.name==='string'?body.name.trim():'';
 const description=typeof body.description==='string'?body.description.trim():'';
 if(!name||name.length>80||!description||description.length>500)fail(400,'Use a name of 1–80 characters and a description of 1–500 characters.');
 return {name,nameKey:name.toLowerCase(),description};
}
export function mountGroupDetails(app,db){
 app.put('/api/groups/:id/details',async(req,res)=>{
  const group=await db.collection('groups').findOne({id:Number(req.params.id)});
  if(!group)fail(404,'Group not found.');
  if(!group.admins.includes(req.user.username))fail(403,'Only an assigned group administrator can edit this group.');
  const update=details(req.body);
  if(typeof req.body.themeColor!=='string'||!/^#[a-fA-F0-9]{6}$/.test(req.body.themeColor))fail(400,'Choose a valid group colour.');
  update.themeColor=req.body.themeColor;
  const result=await db.collection('groups').findOneAndUpdate({id:group.id},{$set:update},{returnDocument:'after'});
  res.json(publicDocument(result));
 });
 app.put('/api/channels/:id/details',async(req,res)=>{
  const channel=await db.collection('channels').findOne({id:Number(req.params.id)});
  if(!channel)fail(404,'Channel not found.');
  const group=await db.collection('groups').findOne({id:channel.groupId});
  if(!group?.admins.includes(req.user.username))fail(403,'Only an assigned parent-group administrator can edit this channel.');
  const result=await db.collection('channels').findOneAndUpdate({id:channel.id},{$set:details(req.body)},{returnDocument:'after'});
  res.json({...publicDocument(result),themeColor:group.themeColor??'#315da8'});
 });
}
