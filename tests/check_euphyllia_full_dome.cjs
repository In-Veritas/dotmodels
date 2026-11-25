'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/euphyllia-clusters-r7');fs.mkdirSync(out,{recursive:true});
function decode(source){const m={...source.meta};for(const k of ['positions','normals','colors','sizes','triangles','lines','colorOrder']){const T=['triangles','lines'].includes(k)?Uint32Array:Float32Array;if(typeof source[k]==='string'){const b=Buffer.from(source[k],'base64');m[k]=new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));}else m[k]=new T(source[k]);}return m;}
const context={window:{},Float32Array,Float64Array,Uint16Array,Math};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'coral-motion.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'models/studies/euphyllia/euphyllia-study-05.js'),'utf8'),context);
const before=decode(context.window.DOTMODELS['euphyllia-study-05:spaced-2']),m=decode(JSON.parse(fs.readFileSync(path.join(root,'models/experiments/euphyllia-glabrescens/euphyllia-glabrescens.json'))));
const rig=new context.window.DotmodelsCoralMotion(m),oldRig=new context.window.DotmodelsCoralMotion(before);
const tentacles=m.parts.filter(p=>p.category==='tentacle'),adult=tentacles.filter(p=>p.developmentalStage==='adult'),bud=m.parts.find(p=>p.category==='polyp'&&p.developmentalStage==='bud'),stalk=m.parts.find(p=>p.category==='skeleton'&&p.polypId===bud.polypId);
assert.equal(m.colony.mainBranchCount,4);assert.equal(m.colony.adultHeadCount,20);assert.equal(m.colony.budCount,1);assert.equal(tentacles.length,654);
assert.deepEqual(m.viewReference.yaw,-.34);assert.deepEqual(m.viewReference.pitch,.38);assert.ok(adult.every(p=>p.rings===32));
const heads=m.parts.filter(p=>p.category==='polyp'&&p.developmentalStage==='adult'),expansions=heads.map(p=>p.polypExpansion);
assert.ok(expansions.every(e=>e>=.85&&e<=1.15));assert.ok(Math.max(...expansions)-Math.min(...expansions)>.18,'Subtle, head-specific expansion');
const heights=heads.map(p=>p.headCenter[1]);assert.ok(Math.max(...heights)-Math.min(...heights)>1.3,'Staggered head heights');
let discSeparation=Infinity;
for(let i=0;i<heads.length;i++)for(let j=i+1;j<heads.length;j++){const a=heads[i],b=heads[j],r=a.headRadius+b.headRadius,d=a.headCenter.map((v,k)=>v-b.headCenter[k]);discSeparation=Math.min(discSeparation,Math.hypot(d[0]/r,d[1]/.42,d[2]/(r*.92)));}
assert.ok(discSeparation>1.08,'Separate oral discs in the clustered canopy');
assert.ok(length(stalk)<1.4,'Compact lateral stalk');
const nearestAdult=Math.min(...heads.map(p=>Math.hypot(...p.headCenter.map((v,k)=>v-bud.headCenter[k]))));assert.ok(nearestAdult<1.7,'Small head sits close to the colony');
assert.equal(stalk.skeletalParent,'corallite_10');
function length(p){let n=0;for(let i=3;i<p.spine.length;i+=3)n+=Math.hypot(...[0,1,2].map(k=>p.spine[i+k]-p.spine[i-3+k]));return n;}
const average=parts=>parts.reduce((n,p)=>n+length(p),0)/parts.length;
const growth=average(adult)/average(before.parts.filter(p=>p.category==='tentacle'&&p.developmentalStage==='adult'));assert.ok(growth>1.20&&growth<1.4);
for(const p of tentacles){const i=(p.start+p.count-1)*3,[r,g,b]=m.colors.subarray(i,i+3);assert.ok(g>.94&&b>.9&&r>.30&&r<.45&&Math.abs(g-b)<.1,'Pale turquoise terminal tips');}
// Conservative capsules enclose each adjacent pair of rigid surface rings.
// Soft tissue must clear every other stalk, and the new lateral shaft must
// leave the skeletal junction instead of passing through the central trunk.
const capsules=[];
for(const p of m.parts.filter(p=>p.category==='skeleton'&&p!==stalk)){
 const radii=[0];for(let j=0;j<p.rings;j++){let r=0;for(let s=0;s<p.sides;s++){const i=(p.start+1+j*p.sides+s)*3,k=(j+1)*3;r=Math.max(r,Math.hypot(...[0,1,2].map(a=>m.positions[i+a]-p.spine[k+a])));}radii.push(r);}radii.push(0);
 for(let j=0;j<radii.length-1;j++){const a=p.spine.slice(j*3,j*3+3),d=p.spine.slice(j*3+3,j*3+6).map((v,k)=>v-a[k]),den=d.reduce((n,v)=>n+v*v,0);capsules.push({a,d,den,r:Math.max(radii[j],radii[j+1]),name:p.name});}
}
function clearance(point,skipParent=false){let distance=Infinity,part;for(const c of capsules){if(skipParent&&c.name===stalk.skeletalParent)continue;const x=point[0]-c.a[0],y=point[1]-c.a[1],z=point[2]-c.a[2],t=Math.max(0,Math.min(1,(x*c.d[0]+y*c.d[1]+z*c.d[2])/c.den)),dx=x-t*c.d[0],dy=y-t*c.d[1],dz=z-t*c.d[2],squared=dx*dx+dy*dy+dz*dz;if(distance>=0&&squared>=(distance+c.r)**2)continue;const value=Math.sqrt(squared)-c.r;if(value<distance){distance=value;part=c.name;}}return{distance,part};}
let shaftClearance=Infinity;
for(let j=Math.ceil(stalk.rings*.40);j<stalk.rings;j++)for(let s=0;s<stalk.sides;s++){const i=(stalk.start+1+j*stalk.sides+s)*3;shaftClearance=Math.min(shaftClearance,clearance(Array.from(m.positions.subarray(i,i+3)),j/stalk.rings<.65).distance);}
const budParts=m.parts.filter(p=>p.polypId===bud.polypId&&p.category!=='skeleton');
let clearanceMin=Infinity,worst=null,maxTravel=0,oldTravel=0,maxRadius=0,first,oldFirst;
const poses=49;
for(let f=0;f<poses;f++){
 const time=f*.5;rig.update(time);oldRig.update(time);if(!f){first=rig.positions.slice();oldFirst=oldRig.positions.slice();}
 for(const p of budParts)for(let i=p.start*3;i<(p.start+p.count)*3;i+=3){const c=clearance(Array.from(rig.positions.subarray(i,i+3)));if(c.distance<clearanceMin){clearanceMin=c.distance;worst={time,tissue:p.name,skeleton:c.part};}}
 for(let i=0;i<rig.positions.length;i+=3){maxRadius=Math.max(maxRadius,Math.hypot(...rig.positions.subarray(i,i+3)));maxTravel=Math.max(maxTravel,Math.hypot(...[0,1,2].map(k=>rig.positions[i+k]-first[i+k])));}
 for(let i=0;i<oldRig.positions.length;i+=3)oldTravel=Math.max(oldTravel,Math.hypot(...[0,1,2].map(k=>oldRig.positions[i+k]-oldFirst[i+k])));
}
const report={points:m.pointCount,heads:m.colony.headCount,tentacles:tentacles.length,lengthRatio:growth,stalkLength:length(stalk),nearestAdult,headHeightRange:[Math.min(...heights),Math.max(...heights)],polypExpansionRange:[Math.min(...expansions),Math.max(...expansions)],discSeparation,shaftClearance,budClearance:clearanceMin,worst,maxTravel,oldTravel,travelRatio:maxTravel/oldTravel,maxRadius,framingRadius:rig.framingRadius,poses,passed:false};
assert.ok(shaftClearance>.02,'Lateral shaft leaves the junction without crossing other branches');assert.ok(clearanceMin>.02,'Small crown and tentacles stay outside the rigid skeleton through the full current cycle');
assert.ok(maxTravel>oldTravel*1.25,'Noticeably stronger flow');assert.ok(maxRadius<rig.framingRadius);assert.deepEqual(rig.positions,first);
report.passed=true;fs.writeFileSync(path.join(out,'geometry-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(report);
