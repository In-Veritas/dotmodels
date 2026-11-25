'use strict';
// Continuity, spacing and source preservation for the grouped fish behaviors.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),TAU=Math.PI*2;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function runtime(file,source){const window={};new Function('window',source??fs.readFileSync(file,'utf8'))(window);return {window};}
const current=runtime(path.join(root,'new-model-motion.js'));
function load(id,c=current){
  const data=JSON.parse(fs.readFileSync(path.join(root,`models/experiments/${id}/${id}.json`)));
  const model={...data.meta};
  for(const field of ['positions','normals','triangles','lines'])model[field]=new (['triangles','lines'].includes(field)?Uint32Array:Float32Array)(data[field]);
  return {model,rig:new c.window.DotmodelsNewMotion(model)};
}
function bounds(p,start,count,axis){let min=Infinity,max=-Infinity;for(let i=start;i<start+count;i++){const d=p[i*3]*axis[0]+p[i*3+1]*axis[1]+p[i*3+2]*axis[2];min=Math.min(min,d);max=Math.max(max,d);}return [min,max];}
function separation(p,a,b,axes){
  let best=-Infinity;
  for(let axis of axes){const length=Math.hypot(...axis);if(length<1e-8)continue;axis=axis.map(v=>v/length);
    const aa=bounds(p,a.start,a.count,axis),bb=bounds(p,b.start,b.count,axis);
    best=Math.max(best,aa[0]-bb[1],bb[0]-aa[1]);}
  return best;
}
function equalSource(a,b){return Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength));}
const results={};
const hash=array=>createHash('sha256').update(Buffer.from(array.buffer,array.byteOffset,array.byteLength)).digest('hex');
const family=load('emperor-family'),m=family.model,r=family.rig;
assert.equal(r.config.kind,'school');assert.equal(m.members.length,4);
assert.equal(m.members.filter(x=>x.stage==='juvenile').length,3);assert.equal(m.members.filter(x=>x.stage==='adult').length,1);
assert.deepEqual(m.landmarks.map(x=>x.name),['Juvenile','Adult','Juvenile white circles','Adult stripes']);
for(const mark of m.landmarks)assert.ok(mark.position.every((v,k)=>Math.abs(v-m.positions[mark.vertex*3+k])<1e-6));
for(const member of m.members){
  const source=load(member.sourceId).model;assert.equal(source.pointCount,member.count);
  for(let i=0;i<source.positions.length;i++)assert.ok(Math.abs(m.positions[member.start*3+i]-(member.center[i%3]+member.scale*source.positions[i]))<5e-7,'Source mesh used without extra decorative sampling');
}
const source=new Float32Array(m.positions);let schoolClearance=Infinity,schoolRadius=0,initial,maxSchoolFlowError=0,maxAvoidance=0;
const excursions=r.members.slice(1).map(()=>({x:[Infinity,-Infinity],y:[Infinity,-Infinity],z:[Infinity,-Infinity]}));
for(let frame=0;frame<=120;frame++){
  r.update(frame/120*r.config.period);if(!frame)initial=new Float32Array(r.positions);
  assert.ok(r.positions.every(Number.isFinite));
  for(let a=0;a<r.members.length;a++)for(let b=a+1;b<r.members.length;b++){
    const aa=[r.members[a].frame.aft,r.members[a].frame.up,r.members[a].frame.lateral],bb=[r.members[b].frame.aft,r.members[b].frame.up,r.members[b].frame.lateral];
    const axes=[...aa,...bb,...aa.flatMap(x=>bb.map(y=>cross(x,y)))];
    schoolClearance=Math.min(schoolClearance,separation(r.positions,r.members[a],r.members[b],axes));
  }
  for(let i=0;i<r.positions.length;i+=3)schoolRadius=Math.max(schoolRadius,Math.hypot(r.positions[i],r.positions[i+1],r.positions[i+2]));
  const time=frame/120*r.config.period,previous=r.flowAt(time-.0001),next=r.flowAt(time+.0001);
  r.members.forEach((member,index)=>{
    const f=member.frame;maxAvoidance=Math.max(maxAvoidance,f.avoidance);
    assert.ok(dot(f.aft,f.forward)<-.999999,'Each fish heads along its own physical path');
    assert.ok(f.speed>.6,'School members keep swimming through turns');
    assert.ok(Math.abs(f.strokeRate/f.speed-member.strokeCycles/member.strokeClock.total)<1e-12);
    for(let k=0;k<3;k++)maxSchoolFlowError=Math.max(maxSchoolFlowError,Math.abs((next.members[index].worldCenter[k]-previous.members[index].worldCenter[k])/.0002-f.velocity[k]));
    if(index)for(const [k,axis] of ['x','y','z'].entries()){
      const value=f.center[k]-r.members[0].frame.center[k],range=excursions[index-1][axis];range[0]=Math.min(range[0],value);range[1]=Math.max(range[1],value);
    }
  });
}
assert.ok(schoolClearance>.1,`School clearance ${schoolClearance}`);
assert.ok(schoolRadius<r.framingRadius,'Fixed school framing contains all geometry');
assert.ok(r.positions.every((v,i)=>Math.abs(v-initial[i])<1e-5));assert.ok(equalSource(source,m.positions));
assert.ok(maxAvoidance>.1&&maxSchoolFlowError<.001,'Neighbour response and water motion reach the actual trajectories');
for(const range of excursions){assert.ok(range.x[0]<-1&&range.x[1]>1,'Juvenile advances and falls back');assert.ok(range.y[0]<-2.5&&range.y[1]>2.5,'Juvenile passes below and above adult');assert.ok(range.z[0]<-1.5&&range.z[1]>1.5,'Depth crossing is real, not a 2D shift');}
results.school={members:4,period:r.config.period,minimumSeparatingGap:schoolClearance,maxRadius:schoolRadius,framingRadius:r.framingRadius,sourceUnchanged:true,excursions,maxAvoidance,maxSchoolFlowError};

const pair=load('clownfish-darwin-pair');let pairClearance=Infinity,minPitch=Infinity,maxPitch=-Infinity,maxRadius=0,maxHeadingAngle=0,maxFlowError=0;
assert.equal(pair.rig.config.period,14.4);
for(let frame=0;frame<=180;frame++){
  const time=frame/180*pair.rig.config.period;
  pair.rig.update(time);
  if(!frame)initial=new Float32Array(pair.rig.positions);
  const [a,b]=pair.rig.members,aa=[a.frame.aft,a.frame.up,a.frame.lateral],bb=[b.frame.aft,b.frame.up,b.frame.lateral];
  const axes=[...aa,...bb,...aa.flatMap(x=>bb.map(y=>cross(x,y)))];
  pairClearance=Math.min(pairClearance,separation(pair.rig.positions,a,b,axes));
  for(let i=0;i<pair.rig.positions.length;i+=3)maxRadius=Math.max(maxRadius,Math.hypot(...pair.rig.positions.subarray(i,i+3)));
  const before=pair.rig.flowAt(time-.0001),after=pair.rig.flowAt(time+.0001);
  for(const [index,member] of pair.rig.members.entries()){
    const f=member.frame;
    minPitch=Math.min(minPitch,f.pitch);maxPitch=Math.max(maxPitch,f.pitch);
    assert.ok(dot(f.forward,f.aft)<-.999999,'Heading is tangent to physical forward travel');
    assert.ok(f.speed>.2,'Continuous forward progress along the circular trajectory');
    maxHeadingAngle=Math.max(maxHeadingAngle,Math.acos(-f.forward[0]));
    for(let k=0;k<3;k++)maxFlowError=Math.max(maxFlowError,Math.abs((after.members[index].worldCenter[k]-before.members[index].worldCenter[k])/.0002-f.velocity[k]));
    assert.ok(Math.abs(f.strokeRate/f.speed-member.strokeCycles/member.strokeClock.total)<1e-12,'Caudal frequency is proportional to travelled distance');
    const left=pair.rig.pairFrame(index,((time-.0001)/14.4%1+1)%1*TAU),right=pair.rig.pairFrame(index,((time+.0001)/14.4%1+1)%1*TAU);
    let delta=right.strokePhase-left.strokePhase;if(delta<0)delta+=TAU*member.strokeCycles;
    assert.ok(Math.abs(delta/.0002/TAU-f.strokeRate)<.002,'Stroke phase is coherent with physical velocity');
  }
}
assert.ok(pairClearance>.1,`Darwin clearance ${pairClearance}`);assert.ok(minPitch<-.07 && maxPitch>.07,'Both up/down explorations occur');
assert.ok(maxRadius<pair.rig.framingRadius);assert.ok(maxHeadingAngle>2.7,'A complete circle is restored, with the nose on the path tangent');assert.ok(maxFlowError<1e-4);
assert.ok(pair.rig.positions.every((v,i)=>Math.abs(v-initial[i])<1e-5),'Both caudal clocks close with the pair');
for(let index=0;index<2;index++){
  const first=pair.rig.pairFrame(index,0),swapped=pair.rig.pairFrame(1-index,Math.PI);
  assert.ok(first.center.every((v,k)=>Math.abs(v-swapped.center[k])<1e-8),'Height/depth positions exchange after half a cycle');
}
results.pair={period:14.4,minimumSeparatingGap:pairClearance,maxRadius,pitchRangeRadians:[minPitch,maxPitch],maxHeadingAngleRadians:maxHeadingAngle,strokeCycles:pair.rig.members.map(m=>m.strokeCycles),maxAnalyticFlowError:maxFlowError,exchangeAndBurstsRetained:true};

const pike=load('pike'),p=pike.rig,cruise=load('pike').rig;cruise.setVariant('cruise');
assert.equal(p.variant,'sequence');assert.equal(p.config.period,15.5);assert.equal(p.framingRadius,null);assert.equal(p.framingRadius,cruise.framingRadius);
const cruiseFixture=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/pike-approved-cruise.json')));
for(const pose of cruiseFixture.poses){cruise.update(pose.time);assert.equal(hash(cruise.positions),pose.positions,'Approved steady cruise positions preserved');assert.equal(hash(cruise.normals),pose.normals,'Approved steady cruise normals preserved');}
let minSpeed=Infinity,maxSpeed=0,maximumBoundaryVelocity=0,maxLocalShift=0,matchedCruiseFrames=0,maxCruiseError=0,maxJawAngle=0;
for(let i=0;i<1550;i++){
  const t=i/100,frame=p.dartFrame(t/15.5*TAU,t),flow=p.flowAt(t),next=p.flowAt(t+.0001);
  minSpeed=Math.min(minSpeed,flow.speed);maxSpeed=Math.max(maxSpeed,flow.speed);maxLocalShift=Math.max(maxLocalShift,Math.abs(frame.x));maxJawAngle=Math.max(maxJawAngle,frame.jawAngle);
  assert.ok(dot(flow.velocity,flow.forward)>0,'No physical backward translation');
  assert.ok(next.worldCenter[0]<flow.worldCenter[0],'Physical travel remains forward during camera recenter');
  assert.ok(Math.abs(frame.yaw)<.04&&Math.abs(frame.z)<.12);assert.ok(frame.x<=1e-12&&frame.x>=-.46000001);
  if(i%10===0 && !(t>8.15 && t<9.53)){
    p.update(t);cruise.update(t);matchedCruiseFrames++;
    for(let k=0;k<p.positions.length;k++)maxCruiseError=Math.max(maxCruiseError,Math.abs(p.positions[k]-(cruise.positions[k]+(k%3===0?frame.x:0))));
    if(frame.x===0)assert.ok(equalSource(p.positions,cruise.positions),'Exact baseline outside the feeding/recenter interval');
  }
}
for(const t of [0,8.15,8.25,8.30,8.48,8.74,8.97,9.15,9.16,9.53,9.6,12.8,15.5]){
  const h=.0001;p.update(t-h);const before=new Float32Array(p.positions);p.update(t+h);
  let velocity=0;for(let i=0;i<p.positions.length;i++)velocity=Math.max(velocity,Math.abs(p.positions[i]-before[i])/(2*h));
  maximumBoundaryVelocity=Math.max(maximumBoundaryVelocity,velocity);
  assert.ok(velocity<20,`No reset at t=${t}: ${velocity}`);
}
for(const time of [0,3,5.2,6,7.5,8.1]){const frame=p.dartFrame(time/15.5*TAU,time);assert.equal(frame.jawAngle,0);assert.equal(frame.boost,0,'Reveal finishes before the feeding burst');}
assert.ok(minSpeed>.1 && maxSpeed>1.5);assert.ok(maxCruiseError<1e-6);assert.ok(maxJawAngle>=.33);
p.update(0);initial=new Float32Array(p.positions);p.update(15.5);
assert.ok(p.positions.every((v,i)=>Math.abs(v-initial[i])<1e-5));
const closedMouth=load('pike');closedMouth.rig.motion={...closedMouth.rig.motion,jawParts:[]};
p.update(8.6);closedMouth.rig.update(8.6);let jawTravel=0,otherTravel=0;
const jawParts=new Set(p.motion.jawParts);
for(let i=0;i<p.count;i++)for(let k=0;k<3;k++){
  const delta=Math.abs(p.positions[i*3+k]-closedMouth.rig.positions[i*3+k]);
  if(jawParts.has(p.parts[p.vertexPart[i]]?.name))jawTravel=Math.max(jawTravel,delta);else otherTravel=Math.max(otherTravel,delta);
}
assert.ok(jawTravel>.65 && otherTravel===0,'Only the jaw and its lower teeth open together');
assert.deepEqual(p.flowAt(3.123),p.flowAt(3.123),'Flow is independent of update/replay order');

// Actual buccal geometry must expand in three dimensions, with a delayed
// posterior recovery. Use the identical burst with only feeding channels off
// as the counterfactual, so forward travel and body bends cancel out.
const closed=load('pike').rig,feedingFrame=closed.dartFrame.bind(closed);
closed.dartFrame=(...args)=>({...feedingFrame(...args),jawAngle:0,cranialElevation:0,buccalExpansion:0,hyoidDepression:0,opercularExpansion:0,gularExpansion:0});
const nearest=(name,target)=>{const part=p.parts.find(a=>a.name===name);let result=part.start,best=Infinity;for(let i=part.start;i<part.start+part.count;i++){const d=target.reduce((sum,v,k)=>sum+(p.model.positions[i*3+k]-v)**2,0);if(d<best){best=d;result=i;}}return result;};
const upper=nearest('body',[-4.65,.12,.12]),lower=nearest('jaw',[-4.65,-.2,.12]);
const left=nearest('body',[-2.6,-.08,-.50]),right=nearest('body',[-2.6,-.08,.50]);
const distance=(pose,a,b)=>Math.hypot(...[0,1,2].map(k=>pose[a*3+k]-pose[b*3+k]));
let maxGapeRatio=0,maxCheekRatio=0,lateCheekRatio=0,headLift=0;
for(const time of [5.35,5.49,5.60,5.72,5.95,6.15]){
 p.update(time+3.1);closed.update(time+3.1);
 maxGapeRatio=Math.max(maxGapeRatio,distance(p.positions,upper,lower)/distance(closed.positions,upper,lower));
 const ratio=distance(p.positions,left,right)/distance(closed.positions,left,right);
 maxCheekRatio=Math.max(maxCheekRatio,ratio);if(time===6.15)lateCheekRatio=ratio;
 headLift=Math.max(headLift,p.positions[upper*3+1]-closed.positions[upper*3+1]);
}
assert.ok(maxGapeRatio>3&&headLift>.12,'Upper skull and lower jaw separate together');
assert.ok(maxCheekRatio>1.12,'Suspensorial cheeks actually expand across the head');
assert.ok(lateCheekRatio>1.005&&p.dartFrame(9.25/15.5*TAU).jawAngle===0,'Gill chamber relaxes after jaw closure');
results.feeding={maxGapeRatio,maxCheekRatio,lateCheekRatio,headLift};

results.pike={defaultVariant:p.variant,period:15.5,framingRadius:p.framingRadius,forwardSpeedRange:[minSpeed,maxSpeed],maxLocalShift,maximumBoundaryVelocity,cycleCloses:true,matchedCruiseFrames,maxCruiseError,maxJawAngle,jawTravel,approvedCruisePoseHashes:cruiseFixture.poses.length};

{
  const fixture=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/insulin-approved-motion.json'))),a=load('insulin');
  for(const pose of fixture.poses){a.rig.setMolecularFluctuations(pose.fluctuations);a.rig.update(pose.time);assert.equal(hash(a.rig.positions),pose.positions,'Insulin position behavior changed');assert.equal(hash(a.rig.normals),pose.normals,'Insulin normal behavior changed');}
  const {assetHashes,baselineRevision}=fixture;
  for(const [file,expected] of Object.entries(assetHashes))assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),expected,`Approved insulin file changed: ${file}`);
  results.insulin={baselineRevision,positionsAndNormalsBitIdenticalToPreviousRig:true,phases:101,fluctuationsOnAndOff:true,assetHashes};
}
fs.mkdirSync(path.join(root,'previews/fish-groups'),{recursive:true});
fs.writeFileSync(path.join(root,'previews/fish-groups/verification.json'),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results,null,2));
