/** Ages are self-reported whole years, not identity-verified dates of birth. */
export const validAge = age => Number.isInteger(age) && age >= 0 && age <= 120;
/** Missing legacy ages never count as proof of eligibility for a restricted group. */
export const eligibleAge = (user, group) => (group.minimumAge ?? 0) === 0 ||
  (validAge(user.age) && user.age >= group.minimumAge);
const fail = (status,message) => {throw Object.assign(new Error(message),{status});};

/** Enforce age edits in the existing single-process mutation queue. */
export function mountAgeRules(app,db) {
  const users=db.collection('users'), groups=db.collection('groups');
  app.put('/api/me/age',async(req,res)=>{
    const age=req.body.age;
    if(!validAge(age)) fail(400,'Enter your age as a whole number from 0 to 120.');
    const memberships=await groups.find({members:req.user.username}).toArray();
    const leaving=memberships.filter(group=>!eligibleAge({age},group));
    for (const group of leaving.filter(group => group.admins.includes(req.user.username))) {
      const others = await users.find({username:{$in:group.admins.filter(name => name !== req.user.username)}}).toArray();
      if (!others.some(user => eligibleAge(user,group))) fail(409,'Assign an eligible replacement administrator before changing your age below a group limit.');
    }
    await users.updateOne({id:req.user.id},{$set:{age}});
    // Write the age first: socket access denies ineligible users even if cleanup is interrupted.
    if(leaving.length) await groups.updateMany({id:{$in:leaving.map(g=>g.id)}},{$pull:{members:req.user.username,admins:req.user.username}});
    res.json({age,removedFrom:leaving.map(g=>g.name)});
  });

  app.put('/api/groups/:id/minimum-age',async(req,res)=>{
    const group=await groups.findOne({id:Number(req.params.id)});
    if(!group) fail(404,'Group not found.');
    if(!group.admins.includes(req.user.username)) fail(403,'Only an assigned group administrator can change the age limit.');
    const minimumAge=req.body.minimumAge;
    if(!validAge(minimumAge)) fail(400,'Choose a whole-number minimum age from 0 to 120.');
    const members=await users.find({username:{$in:group.members}}).toArray();
    const remaining=members.filter(user=>eligibleAge(user,{minimumAge})).map(user=>user.username);
    const admins=group.admins.filter(name=>remaining.includes(name));
    if(!admins.length) fail(409,'At least one administrator must meet the new age limit. Assign an eligible replacement first.');
    const updated=await groups.findOneAndUpdate({id:group.id},{$set:{minimumAge,members:remaining,admins}},{returnDocument:'after'});
    // Do not return private request queues to a caller removed by the new limit.
    res.json({id:updated.id,minimumAge,removedCount:group.members.length-remaining.length});
  });
}
