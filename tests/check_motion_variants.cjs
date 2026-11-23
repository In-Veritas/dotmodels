'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function load(id){
 const d=JSON.parse(fs.readFileSync(path.join(root,`models/experiments/${id}/${id}.json`)));
 const m={...d.meta};for(const key of ['positions','normals','triangles','lines'])m[key]=new (['triangles','lines'].includes(key)?Uint32Array:Float32Array)(d[key]);return m;
}
const context={window:{},Float32Array,Float64Array,Uint32Array,Int32Array,Int16Array,Math,Map,NaN};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'new-model-motion.js'),'utf8'),context);
const Rig=context.window.DotmodelsNewMotion;
const m=load('pike'),rig=new Rig(m),rest=new Float32Array(m.positions);
assert.equal(rig.setVariant('unknown'),false);assert.equal(rig.variant,'cruise');
rig.update(.8);assert.equal(rig.setVariant('darting'),true);assert.equal(rig.config.period,14);
assert.equal(rig.update(.8),true,'Variant invalidates a paused pose');
let first,minRatio=1,maxRatio=1,maxSpeed=0,maxRadius=0,maxFrameJump=0;
const stages=new Set(),frames=[];let previous;
for(let frame=0;frame<=560;frame++){
 const t=frame/560*rig.config.period;rig.update(t);if(!frame)first=new Float32Array(rig.positions);
 assert.ok(rig.positions.every(Number.isFinite));stages.add(rig.frame.stage);
 frames.push({time:t,...rig.frame});
 if(previous)maxSpeed=Math.max(maxSpeed,Math.hypot(rig.frame.x-previous.x,rig.frame.z-previous.z)/.025);
 previous=rig.frame;
 for(let i=0;i<rig.positions.length;i+=3)maxRadius=Math.max(maxRadius,Math.hypot(rig.positions[i],rig.positions[i+1],rig.positions[i+2]));
 for(let i=0;i<m.lines.length;i+=2){const a=m.lines[i]*3,b=m.lines[i+1]*3;const length=p=>Math.hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2]);const ratio=length(rig.positions)/length(rest);minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);}
 for(let i=0;i<rig.normals.length;i+=3)assert.ok(Math.abs(Math.hypot(rig.normals[i],rig.normals[i+1],rig.normals[i+2])-1)<.001);
 if(frame===560)maxFrameJump=Math.max(...rig.positions.map((v,i)=>Math.abs(v-first[i])));
}
assert.ok(minRatio>.65 && maxRatio<1.35,`Darting distortion ${minRatio}..${maxRatio}`);
assert.ok(maxFrameJump<1e-5,'Dart cycle closes');assert.ok(maxSpeed>4,'Visible fast strike');
assert.ok(maxRadius<rig.framingRadius,'Fixed framing radius contains the complete cycle');
assert.deepEqual([...stages].sort(),['coast','prepare','return','stalk','strike','turn']);
assert.ok(m.positions.every((v,i)=>v===rest[i]));
// The recovery swims forward around a small loop instead of sliding backward.
for(let i=1;i<frames.length;i++){
 const a=frames[i-1],b=frames[i],dx=b.x-a.x,dz=b.z-a.z;
 if(Math.hypot(dx,dz)>1e-6)assert.ok(dx*-Math.cos((a.yaw+b.yaw)/2)+dz*-Math.sin((a.yaw+b.yaw)/2)>-1e-5);
}
rig.setVariant('cruise');assert.equal(rig.config.period,3.1);assert.equal(rig.framingRadius,null);

const pairModel=load('clownfish-darwin-pair'),pair=new Rig(pairModel);
assert.equal(pair.members.length,2);assert.equal(pair.config.period,14.4);
assert.notEqual(pair.members[0].rig.config.period,pair.members[1].rig.config.period);
pair.update(0);const pairInitial=new Float32Array(pair.positions);pair.update(14.4);
assert.ok(pair.positions.every((v,i)=>Math.abs(v-pairInitial[i])<1e-5),'Both individual rhythms close at the common period');
const memberExcursions=pair.members.map(()=>[]);
let pairMinGap=Infinity,pairMaxRadius=0,minPairRate=Infinity,maxPairRate=0;
const dot=(a,b)=>a.reduce((sum,v,d)=>sum+v*b[d],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function memberBox(member){
 const p=member.rig.positions,min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<p.length;i++) {const d=i%3;min[d]=Math.min(min[d],p[i]*member.scale);max[d]=Math.max(max[d],p[i]*member.scale);}
 const frame=member.frame,axes=[frame.aft,frame.up,frame.lateral],mid=min.map((v,d)=>(v+max[d])/2);
 const center=frame.center.map((v,d)=>v+axes.reduce((sum,axis,j)=>sum+mid[j]*axis[d],0));
 return {axes,center,half:min.map((v,d)=>(max[d]-v)/2)};
}
const startingFrames=[pair.pairFrame(0,0),pair.pairFrame(1,0)];
const halfFrames=[pair.pairFrame(0,Math.PI),pair.pairFrame(1,Math.PI)];
for(let i=0;i<2;i++)for(let d=0;d<3;d++)assert.ok(Math.abs(startingFrames[i].center[d]-halfFrames[1-i].center[d])<1e-8,'Individuals exchange positions at half cycle');
for(let frame=0;frame<288;frame++){
 pair.update(frame/20);
 const boxes=pair.members.map(memberBox),[a,b]=boxes,delta=b.center.map((v,d)=>v-a.center[d]);
 const axes=[...a.axes,...b.axes,...a.axes.flatMap(u=>b.axes.map(v=>cross(u,v)))];
 let separatingGap=-Infinity;
 for(const axis of axes){
  const length=Math.hypot(...axis);if(length<1e-8)continue;const n=axis.map(v=>v/length);
  const radius=box=>box.axes.reduce((sum,ax,d)=>sum+Math.abs(dot(ax,n))*box.half[d],0);
  separatingGap=Math.max(separatingGap,Math.abs(dot(delta,n))-radius(a)-radius(b));
 }
 pairMinGap=Math.min(pairMinGap,separatingGap);
 for(let i=0;i<pair.positions.length;i+=3)pairMaxRadius=Math.max(pairMaxRadius,Math.hypot(pair.positions[i],pair.positions[i+1],pair.positions[i+2]));
 for(const member of pair.members){minPairRate=Math.min(minPairRate,member.frame.rate);maxPairRate=Math.max(maxPairRate,member.frame.rate);}

 for(const [i,member] of pair.members.entries()){
  const caudal=member.rig.parts.find(part=>part.name==='caudal');
  memberExcursions[i].push(member.rig.positions[(caudal.start+Math.floor(caudal.count/2))*3+2]);
 }
}
assert.ok(pairMinGap>.1,'Complete animated oriented bounding boxes remain separated');
assert.ok(pairMaxRadius<pair.framingRadius,'Fixed pair framing contains the complete orbit');
assert.ok(maxPairRate/minPairRate>3,'Brief visible speed changes between bursts and recovery');
assert.ok(memberExcursions[0].some((v,i)=>Math.abs(v-memberExcursions[1][i])>.05),'Individuals have distinct phases and rhythms');

const report={pike:{period:14,stages:[...stages],minEdgeRatio:minRatio,maxEdgeRatio:maxRatio,maxSpeedUnitsPerSecond:maxSpeed,framingRadius:maxRadius,cycleJump:maxFrameJump},
 clownfishPair:{commonPeriod:14.4,individualPeriods:pair.members.map(m=>m.rig.config.period),phases:pair.members.map(m=>m.phaseOffset),points:pairModel.pointCount,minBoundingBoxSeparation:pairMinGap,maxRadius:pairMaxRadius,speedRateRange:[minPairRate,maxPairRate]}};
fs.mkdirSync(path.join(root,'previews/new-model-motion'),{recursive:true});
fs.writeFileSync(path.join(root,'previews/new-model-motion/variants-verification.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));console.log('Motion variants passed.');
