'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),file=path.join(root,'models/experiments/pumping-xenia/pumping-xenia.json');
const data=JSON.parse(fs.readFileSync(file)),model={...data.meta};
for(const key of ['positions','normals','colors','sizes','triangles','lines','colorOrder'])model[key]=new (['triangles','lines'].includes(key)?Uint32Array:Float32Array)(data[key]);
const context={window:{},Math,Float32Array,Float64Array,Uint16Array,Map};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'xenia-motion.js'),'utf8'),context);
const rig=new context.window.DotmodelsXeniaMotion(model),source=model.positions.slice(),sourceNormals=model.normals.slice(),base=model.parts.find(p=>p.category==='base');
const polypCount=25,period=36,frames=288;
assert.equal(rig.config.kind,'xenia');assert.equal(rig.config.period,period);assert.equal(model.motion.period,period);assert.equal(model.colony.polypCount,polypCount);assert.equal(model.landmarks.length,4);assert.ok(model.pointCount<45000);
assert.equal(model.scientificName,'Xenia umbellata');
assert.equal(model.parts.filter(p=>p.category==='tentacle').length,polypCount*8);assert.equal(model.parts.filter(p=>p.category==='pinnule').length,polypCount*80);assert.equal(model.parts.filter(p=>p.category==='stalk').length,5);
assert.equal(model.colorOrder.length,model.pointCount);assert.ok(model.colorOrder.every(v=>v>=0&&v<=1));assert.ok(model.sizes.every(v=>v===1));
let paletteLuminance=0;for(let i=0;i<model.colors.length;i+=3){const[r,g,b]=model.colors.subarray(i,i+3);assert.ok(r>=0&&r<=1&&g>=0&&g<=1&&b>=0&&b<=1);assert.ok(r>g&&b>g,'Pink/lilac hue retained');paletteLuminance+=.2126*r+.7152*g+.0722*b;}
paletteLuminance/=model.pointCount;assert.ok(paletteLuminance>.77&&paletteLuminance<.79,'Slightly lighter pastel palette');
const edges=[];for(let i=0;i<model.lines.length;i+=2){const a=model.lines[i]*3,b=model.lines[i+1]*3;edges.push([a,b,Math.hypot(source[a]-source[b],source[a+1]-source[b+1],source[a+2]-source[b+2])]);}
let minEdge=Infinity,maxEdge=0,maxRadius=0,minArea=Infinity,maxAttachmentError=0,maxLengthError=0,first,maxTravel=0;
const crowns=Array.from({length:polypCount},()=>({open:[],closed:[]}));
for(let frame=0;frame<=frames;frame++){
 const time=frame/frames*period;rig.update(time);if(!frame)first=rig.positions.slice();
 assert.ok(rig.positions.every(Number.isFinite));assert.ok(rig.normals.every(Number.isFinite));
 for(let i=0;i<rig.positions.length;i+=3){assert.ok(Math.abs(Math.hypot(...rig.normals.subarray(i,i+3))-1)<1e-5);maxRadius=Math.max(maxRadius,Math.hypot(...rig.positions.subarray(i,i+3)));maxTravel=Math.max(maxTravel,Math.hypot(...rig.positions.subarray(i,i+3).map((v,k)=>v-first[i+k])));}
 for(let i=base.start*3;i<(base.start+base.count)*3;i++)assert.equal(rig.positions[i],source[i],'Basal tissue remains fixed');
 for(const spine of rig.spines){
  const attached=spine.parent?spine.parent.sample(spine.attachment).position:spine.rest.subarray(0,3),k=spine.part.start*3;
  maxAttachmentError=Math.max(maxAttachmentError,Math.hypot(...attached.map((v,i)=>v-rig.positions[k+i])));
  for(let j=3;j<spine.rest.length;j+=3){const rest=Math.hypot(...spine.rest.subarray(j,j+3).map((v,k)=>v-spine.rest[j-3+k])),now=Math.hypot(...spine.centers.subarray(j,j+3).map((v,k)=>v-spine.centers[j-3+k]));maxLengthError=Math.max(maxLengthError,Math.abs(now-rest));}
 }
 for(const[a,b,length]of edges){const ratio=Math.hypot(rig.positions[a]-rig.positions[b],rig.positions[a+1]-rig.positions[b+1],rig.positions[a+2]-rig.positions[b+2])/length;minEdge=Math.min(minEdge,ratio);maxEdge=Math.max(maxEdge,ratio);}
 for(let i=0;i<model.triangles.length;i+=3){const p=rig.positions,a=model.triangles[i]*3,b=model.triangles[i+1]*3,c=model.triangles[i+2]*3,u=[0,1,2].map(k=>p[b+k]-p[a+k]),v=[0,1,2].map(k=>p[c+k]-p[a+k]);minArea=Math.min(minArea,Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2);}
 for(let polyp=0;polyp<polypCount;polyp++){
  const pulse=rig.pulseAt(time,polyp);if(pulse>.12&&pulse<.95)continue;
  const body=rig.spinesByName.get('pedicel_'+polyp),center=body.centers.subarray(body.centers.length-3),q=body.quaternions.subarray(body.quaternions.length-4),axis=model.parts.find(p=>p.name==='pedicel_'+polyp).axis;
  const[a,b,c,w]=q,[x,y,z]=axis,tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x),up=[x+w*tx+b*tz-c*ty,y+w*ty+c*tx-a*tz,z+w*tz+a*ty-b*tx];
  let radius=0;for(let arm=0;arm<8;arm++){const s=rig.spinesByName.get(`tentacle_${polyp}_${arm}`),p=s.centers.subarray(s.centers.length-3),d=Array.from(p,(v,k)=>v-center[k]),along=d.reduce((a,v,k)=>a+v*up[k],0);radius+=Math.hypot(...d.map((v,k)=>v-along*up[k]))/8;}
  crowns[polyp][pulse>.95?'closed':'open'].push(radius);
 }
}
assert.ok(minEdge>.62&&maxEdge<1.40,'Sane surface distortion '+minEdge+'/'+maxEdge);assert.ok(minArea>1e-9);assert.ok(maxAttachmentError<1e-6);assert.ok(maxLengthError<1e-10);assert.ok(maxRadius<rig.framingRadius);
assert.ok(rig.positions.every((v,i)=>Math.abs(v-first[i])<1e-6),'36 s loop closes');assert.deepEqual(model.positions,source);assert.deepEqual(model.normals,sourceNormals);
const crownSummary=crowns.map((samples,id)=>{const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,open=avg(samples.open),closed=avg(samples.closed);assert.ok(Number.isFinite(open+closed)&&closed<open*.70,'Every crown visibly closes');return{id,openRadius:open,closedRadius:closed};});
assert.ok(new Set(Array.from({length:polypCount},(_,id)=>rig.pulseAt(2,id).toFixed(2))).size>12,'Polyps have independent phases');
let maxPulseRate=0,maxPulseAcceleration=0;const pulseStep=.0125;
for(let id=0;id<polypCount;id++){
 const part=rig.polyps.get(id);assert.ok(part.pulseCycles/period>=.28&&part.pulseCycles/period<=.38,'Slower pulse frequencies');
 for(let time=0;time<period;time+=.1){const before=rig.pulseAt(time-pulseStep,id),middle=rig.pulseAt(time,id),after=rig.pulseAt(time+pulseStep,id);maxPulseRate=Math.max(maxPulseRate,Math.abs(after-before)/(2*pulseStep));maxPulseAcceleration=Math.max(maxPulseAcceleration,Math.abs(after-2*middle+before)/(pulseStep*pulseStep));}
}
assert.ok(maxPulseRate<2.05&&maxPulseAcceleration<8,'Gentler closure speed and acceleration');
const dt=.002;rig.update(-dt);const before=rig.positions.slice();rig.update(0);const seam=rig.positions.slice();rig.update(dt);let velocityMismatch=0;for(let i=0;i<seam.length;i++)velocityMismatch=Math.max(velocityMismatch,Math.abs((rig.positions[i]-seam[i])-(seam[i]-before[i]))/dt);assert.ok(velocityMismatch<.16,'Smooth loop velocities');
rig.update(4.375);const repeated=rig.positions.slice();rig.update(17);rig.update(4.375);assert.deepEqual(rig.positions,repeated,'Updates are deterministic');assert.equal(rig.update(4.375),false);
const report={points:model.pointCount,triangles:model.triangleCount,parts:model.parts.length,polyps:polypCount,tentaclesPerPolyp:8,pinnulePairsPerTentacle:5,period,poses:frames+1,minEdgeRatio:minEdge,maxEdgeRatio:maxEdge,minTriangleArea:minArea,maxRadius,framingRadius:rig.framingRadius,maxTravel,maxAttachmentError,maxLengthError,velocityMismatch,maxPulseRate,maxPulseAcceleration,crowns:crownSummary,passed:true};
fs.mkdirSync(path.join(root,'previews/xenia'),{recursive:true});fs.writeFileSync(path.join(root,'previews/xenia/verification.json'),JSON.stringify(report,null,2)+'\n');console.log(report);
