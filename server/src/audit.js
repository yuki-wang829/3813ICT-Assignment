import { ObjectId } from 'mongodb';
export const auditTypes = ['account.register','account.login','profile.age','profile.update','media.upload','group.age','group.edit','channel.edit','membership.request','membership.decision','membership.add','group.admin','channel.delete','request.submit','request.decision'];
const routes = {
 'PUT /api/groups/:id/details':'group.edit','PUT /api/channels/:id/details':'channel.edit',
 'POST /api/media/:kind':'media.upload',
 'POST /api/register':'account.register', 'POST /api/login':'account.login',
 'PUT /api/me/profile':'profile.update', 'PUT /api/me/age':'profile.age', 'PUT /api/groups/:id/minimum-age':'group.age',
 'POST /api/groups/:id/requests':'membership.request', 'PUT /api/groups/:id/requests/:username':'membership.decision',
 'PUT /api/groups/:id/members':'membership.add', 'PUT /api/groups/:id/admins':'group.admin',
 'DELETE /api/channels/:id':'channel.delete', 'POST /api/requests':'request.submit','PUT /api/requests/:id':'request.decision'
};
/** Only explicit successful domain operations; never copy request bodies or credentials. */
export function auditWrites(db) {
 return (req,res,next)=>{
  const json=res.json.bind(res);
  res.json=body=>{
   const type=routes[`${req.method} ${req.route?.path}`];
   if(!type || res.statusCode>=400) return json(body);
   const entry={type,occurredAt:new Date(),actor:req.user?.username ?? body?.user?.username ?? body?.username,
    resource:String(req.params.id ?? body?.id ?? ''),
    ...(req.params.username?{subject:req.params.username}:{}),
    ...(['membership.add','group.admin'].includes(type)?{subject:req.body.username,action:req.body.action}:{}),
    ...(type==='membership.decision'?{action:req.body.action}:{}),
    ...(type.startsWith('request.')?{requestType:body.type,subject:body.details?.name,action:body.status}:{}),
    httpStatus:res.statusCode};
   // Wait for persistence before acknowledging success. Failure is visible, not silently ignored.
   return db.collection('auditLogs').insertOne(entry).then(()=>json(body)).catch(next);
  };
  next();
 };
}
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
export function mountAudit(app,db) {
 app.get('/api/audit',async(req,res)=>{
  if(req.user.role!=='super-admin') throw Object.assign(new Error('Super Administrator permission required.'),{status:403});
  const {type,from,to,before}=req.query;
  const filter={};
  if(type!==undefined){if(!auditTypes.includes(type))fail('Choose a valid audit type.');filter.type=type;}
  const dates={};
  for(const [name,value] of Object.entries({from,to})) {
   if(value===undefined)continue;
   if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)fail('Use valid YYYY-MM-DD dates (UTC).');
   dates[name]=new Date(value);
  }
  if(dates.from&&dates.to&&dates.from>dates.to)fail('Start date must not follow end date.');
  if(dates.from||dates.to)filter.occurredAt={...(dates.from?{$gte:dates.from}:{}),...(dates.to?{$lt:new Date(+dates.to+86400000)}:{})};
  if(before!==undefined){
   if(typeof before!=='string'||before.length>200)fail('Invalid audit cursor.');
   let cursor;try{cursor=JSON.parse(Buffer.from(before,'base64url').toString());}catch{fail('Invalid audit cursor.');}
   if(!cursor||typeof cursor.id!=='string'||!/^[a-f0-9]{24}$/.test(cursor.id)||typeof cursor.time!=='string'||!Number.isFinite(Date.parse(cursor.time)))fail('Invalid audit cursor.');
   const time=new Date(cursor.time);
   filter.$or=[{occurredAt:{$lt:time}},{occurredAt:time,_id:{$lt:new ObjectId(cursor.id)}}];
  }
  const rows=await db.collection('auditLogs').find(filter).sort({occurredAt:-1,_id:-1}).limit(31).toArray();
  const page=rows.slice(0,30),last=page.at(-1);
  res.json({items:page.map(({_id,...row})=>({id:_id.toHexString(),...row})),types:auditTypes,
   nextCursor:rows.length>30?Buffer.from(JSON.stringify({id:last._id.toHexString(),time:last.occurredAt.toISOString()})).toString('base64url'):null});
 });
}
