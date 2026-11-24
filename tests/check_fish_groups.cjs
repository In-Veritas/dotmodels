'use strict';
// Continuity, spacing and source preservation for the grouped fish behaviors.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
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
const family=load('emperor-family'),m=family.model,r=family.rig;
assert.equal(r.config.kind,'school');assert.equal(m.members.length,4);
assert.equal(m.members.filter(x=>x.stage==='juvenile').length,3);assert.equal(m.members.filter(x=>x.stage==='adult').length,1);
assert.deepEqual(m.landmarks.map(x=>x.name),['Juvenile','Adult','Juvenile white circles','Adult stripes']);
for(const mark of m.landmarks)assert.ok(mark.position.every((v,k)=>Math.abs(v-m.positions[mark.vertex*3+k])<1e-6));
for(const member of m.members){
  const source=load(member.sourceId).model;assert.equal(source.pointCount,member.count);
  for(let i=0;i<source.positions.length;i++)assert.ok(Math.abs(m.positions[member.start*3+i]-(member.center[i%3]+member.scale*source.positions[i]))<5e-7,'Source mesh used without extra decorative sampling');
}
const source=new Float32Array(m.positions);let schoolClearance=Infinity,schoolRadius=0,initial;
for(let frame=0;frame<=120;frame++){
  r.update(frame/120*r.config.period);if(!frame)initial=new Float32Array(r.positions);
  assert.ok(r.positions.every(Number.isFinite));
  const axes=[r.frame.aft,r.frame.up,r.frame.lateral];
  for(let a=0;a<r.members.length;a++)for(let b=a+1;b<r.members.length;b++)schoolClearance=Math.min(schoolClearance,separation(r.positions,r.members[a],r.members[b],axes));
  for(let i=0;i<r.positions.length;i+=3)schoolRadius=Math.max(schoolRadius,Math.hypot(r.positions[i],r.positions[i+1],r.positions[i+2]));
}
assert.ok(schoolClearance>.1,`School clearance ${schoolClearance}`);
assert.ok(schoolRadius<r.framingRadius,'Fixed school framing contains all geometry');
assert.ok(r.positions.every((v,i)=>Math.abs(v-initial[i])<1e-5));assert.ok(equalSource(source,m.positions));
results.school={members:4,period:r.config.period,minimumSeparatingGap:schoolClearance,maxRadius:schoolRadius,framingRadius:r.framingRadius,sourceUnchanged:true};

const pair=load('clownfish-darwin-pair');let pairClearance=Infinity,minPitch=Infinity,maxPitch=-Infinity;
for(let frame=0;frame<=120;frame++){
  pair.rig.update(frame/120*pair.rig.config.period);
  const [a,b]=pair.rig.members,aa=[a.frame.aft,a.frame.up,a.frame.lateral],bb=[b.frame.aft,b.frame.up,b.frame.lateral];
  const axes=[...aa,...bb,...aa.flatMap(x=>bb.map(y=>cross(x,y)))];
  pairClearance=Math.min(pairClearance,separation(pair.rig.positions,a,b,axes));
  for(const member of pair.rig.members){minPitch=Math.min(minPitch,member.frame.pitch);maxPitch=Math.max(maxPitch,member.frame.pitch);}
}
assert.ok(pairClearance>.1,`Darwin clearance ${pairClearance}`);assert.ok(minPitch<-.07 && maxPitch>.07,'Both up/down explorations occur');
results.pair={minimumSeparatingGap:pairClearance,pitchRangeRadians:[minPitch,maxPitch],exchangeAndBurstsRetained:true};

const pike=load('pike'),p=pike.rig;assert.equal(p.variant,'sequence');assert.equal(p.config.period,24);
let minSpeed=Infinity,maxSpeed=0,maximumBoundaryVelocity=0;
for(let i=0;i<2400;i++){
  const t=i/100,frame=p.dartFrame(t/24*TAU),next=p.dartFrame((t+.001)/24*TAU);
  minSpeed=Math.min(minSpeed,frame.speed);maxSpeed=Math.max(maxSpeed,frame.speed);
  const velocity=[next.x-frame.x,0,next.z-frame.z],forward=[-Math.cos(frame.yaw),0,-Math.sin(frame.yaw)];
  assert.ok(dot(velocity,forward)>0,'No backward translation');
  if(t>=5 && t<=6.1)assert.ok(Math.abs(frame.yaw)<1e-12,'Strike stays in a straight forward lane');
}
for(const t of [0,4,4.8,4.9,5,5.16,5.75,6,6.1,7.4,7.6,24]){
  const h=.0001;p.update(t-h);const before=new Float32Array(p.positions);p.update(t+h);
  let velocity=0;for(let i=0;i<p.positions.length;i++)velocity=Math.max(velocity,Math.abs(p.positions[i]-before[i])/(2*h));
  maximumBoundaryVelocity=Math.max(maximumBoundaryVelocity,velocity);
  assert.ok(velocity<30,`No reset at t=${t}: ${velocity}`);
}
assert.ok(minSpeed>.4 && maxSpeed>5*minSpeed);p.update(0);initial=new Float32Array(p.positions);p.update(24);
assert.ok(p.positions.every((v,i)=>Math.abs(v-initial[i])<1e-5));
results.pike={defaultVariant:p.variant,period:24,forwardSpeedRange:[minSpeed,maxSpeed],maximumBoundaryVelocity,cycleCloses:true};

const baselineRevision='bfc1d36';
const oldSource=execFileSync('git',['show',`${baselineRevision}:new-model-motion.js`],{cwd:root,encoding:'utf8'});
assert.equal(createHash('sha256').update(oldSource).digest('hex'),'c4cb4738da98f35386cb8426ce343f0757d0e2163c78df2ec09adffa9fc4f554');
{
  const old=runtime(null,oldSource),a=load('insulin'),b=load('insulin',old);
  for(const fluctuations of [true,false]){a.rig.setMolecularFluctuations(fluctuations);b.rig.setMolecularFluctuations(fluctuations);
    for(let frame=0;frame<=100;frame++){const t=frame/100*28;a.rig.update(t);b.rig.update(t);
      assert.ok(equalSource(a.rig.positions,b.rig.positions),'Insulin position behavior changed');
      assert.ok(equalSource(a.rig.normals,b.rig.normals),'Insulin normal behavior changed');}}
  const assetHashes={
    'models/experiments/insulin/insulin.js':'5e49a5915154c09def01927fdc66cba36e83782863fd2e26114c6cacbbd4247b',
    'models/experiments/insulin/insulin.json':'3d78e0df2738d458b2a726eccc6898972db02a1036c1842755dc1e1ef03e3bc0',
    'tools/build_insulin_detail.py':'7ba51e026128b3444ff5680688ca1afa28285e47474bd2bc52e30903971765eb'
  };
  for(const [file,expected] of Object.entries(assetHashes))assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),expected,`Approved insulin file changed: ${file}`);
  results.insulin={baselineRevision,positionsAndNormalsBitIdenticalToPreviousRig:true,phases:101,fluctuationsOnAndOff:true,assetHashes};
}
fs.mkdirSync(path.join(root,'previews/fish-groups'),{recursive:true});
fs.writeFileSync(path.join(root,'previews/fish-groups/verification.json'),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results,null,2));
