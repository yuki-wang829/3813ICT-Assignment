import express from 'express';
import sharp from 'sharp';
import {ObjectId} from 'mongodb';
import {eligibleAge} from './age-rules.js';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export async function channelAccess(db,user,id) {
 const channel=await db.collection('channels').findOne({id});
 const group=channel&&await db.collection('groups').findOne({id:channel.groupId,members:user.username});
 return !!group&&!group.bannedUsers?.includes(user.username)&&eligibleAge(user,group);
}
export function mountMedia(app,db) {
 app.post('/api/media/:kind',express.raw({type:['image/png','image/jpeg','image/webp'],limit:'5mb'}),async(req,res)=>{
  const kind=req.params.kind;
  if(!['avatar','chat'].includes(kind))fail(400,'Choose an avatar or chat image.');
  if(!Buffer.isBuffer(req.body)||!req.body.length)fail(400,'Choose a PNG, JPEG or WebP image, up to 5 MB.');
  const channelId=Number(req.query.channelId);
  if(kind==='chat'&&(!Number.isSafeInteger(channelId)||!await channelAccess(db,req.user,channelId)))fail(403,'Channel access is required to upload an image.');
  let data;
  try {
   const input=sharp(req.body,{limitInputPixels:16000000,failOn:'warning'});
   const meta=await input.metadata();
   if(!['png','jpeg','webp'].includes(meta.format)||(meta.pages??1)>1)fail(400,'Only still PNG, JPEG and WebP images are supported.');
   data=await input.rotate().resize(kind==='avatar'?256:1600,kind==='avatar'?256:1600,{fit:kind==='avatar'?'cover':'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();
  } catch {fail(400,'Unable to decode this image. Use a still PNG, JPEG or WebP under 16 million pixels.');}
  const image={_id:new ObjectId(),ownerId:req.user.id,kind,...(kind==='chat'?{channelId}:{}),data,mime:'image/webp',createdAt:new Date()};
  await db.collection('media').insertOne(image);
  if(kind==='avatar')await db.collection('users').updateOne({id:req.user.id},{$set:{avatarId:image._id.toHexString()}});
  res.status(201).json({id:image._id.toHexString(),kind});
 });
 app.get('/api/media/:id',async(req,res)=>{
  if(!/^[a-f0-9]{24}$/.test(req.params.id))fail(404,'Image not found.');
  const image=await db.collection('media').findOne({_id:new ObjectId(req.params.id)});
  if(!image)fail(404,'Image not found.');
  if(image.kind==='chat') {
   if(!await channelAccess(db,req.user,image.channelId))fail(403,'Channel access ended.');
   if(image.ownerId!==req.user.id&&!await db.collection('messages').findOne({channelId:image.channelId,imageId:req.params.id}))fail(403,'This image has not been shared.');
  }
  res.set({'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).send(Buffer.from(image.data.buffer));
 });
}
