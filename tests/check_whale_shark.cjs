'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/whale-shark');fs.mkdirSync(out,{recursive:true});
const data=JSON.parse(fs.readFileSync(path.join(root,'models/experiments/whale-shark/whale-shark.json'))),m={...data.meta};
for(const k of ['positions','normals','colors','sizes','triangles','lines'])m[k]=new (['triangles','lines'].includes(k)?Uint32Array:Float32Array)(data[k]);
const context={window:{},Math,Float32Array,Float64Array,Int16Array};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'whale-shark-motion.js'),'utf8'),context);
const rig=new context.window.DotmodelsWhaleSharkMotion(m),source=m.positions.slice(),sourceNormals=m.normals.slice(),edges=[];
for(let i=0;i<m.lines.length;i+=2){const a=m.lines[i]*3,b=m.lines[i+1]*3;edges.push([a,b,Math.hypot(m.positions[a]-m.positions[b],m.positions[a+1]-m.positions[b+1],m.positions[a+2]-m.positions[b+2])]);}
let min=Infinity,max=0,oralMin=Infinity,oralMax=0,radius=0,movement=0,first,minArea=Infinity;
const feeding=m.motion.feeding;assert.ok(feeding&&feeding.interiorVertices.length>200,'Sampled oral cavity is present');
const morphVertices=new Set();for(let i=0;i<feeding.closedDeltas.length;i+=4)morphVertices.add(feeding.closedDeltas[i]);
const bodyPart=m.parts.find(p=>p.name==='body'),bodyFaces=[];
for(let j=0;j<m.triangles.length;j+=3)if(m.triangles[j]>=bodyPart.start&&m.triangles[j]<bodyPart.start+bodyPart.count)bodyFaces.push(j);
const finChecks=m.parts.filter(p=>p!==bodyPart).map(part=>{
 assert.equal(part.spanParameters.length,part.count);assert.ok(part.attachment.rootVertices.length>=3);
 return{part,edges:edges.filter(([a,b])=>a/3>=part.start&&a/3<part.start+part.count),minimumRootClearance:Infinity,minimumCrossingEdges:Infinity,restRoots:part.attachment.rootVertices.length};
});

// Query the actual closed, moving body triangles, independently of the authored
// surface formulas or attachment labels. A small XY grid accelerates +Z rays
// and local point-to-triangle distances without replacing the body's mesh.
function bodyQuery(p){
 const cell=.25,grid=new Map(),key=(x,y)=>x+':'+y;
 for(const face of bodyFaces){
  const a=m.triangles[face]*3,b=m.triangles[face+1]*3,c=m.triangles[face+2]*3;
  const x0=Math.floor(Math.min(p[a],p[b],p[c])/cell),x1=Math.floor(Math.max(p[a],p[b],p[c])/cell);
  const y0=Math.floor(Math.min(p[a+1],p[b+1],p[c+1])/cell),y1=Math.floor(Math.max(p[a+1],p[b+1],p[c+1])/cell);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(face);}
 }
 const nearby=(x0,y0,x1,y1)=>{
  const faces=new Set();for(let x=Math.floor(x0/cell);x<=Math.floor(x1/cell);x++)for(let y=Math.floor(y0/cell);y<=Math.floor(y1/cell);y++)for(const f of grid.get(key(x,y))||[])faces.add(f);return faces;
 };
 const inside=i=>{
  const x=p[i],y=p[i+1],z=p[i+2],hits=[];
  for(const face of grid.get(key(Math.floor(x/cell),Math.floor(y/cell)))||[]){
   const a=m.triangles[face]*3,b=m.triangles[face+1]*3,c=m.triangles[face+2]*3;
   const ux=p[b]-p[a],uy=p[b+1]-p[a+1],vx=p[c]-p[a],vy=p[c+1]-p[a+1],det=ux*vy-uy*vx;
   if(Math.abs(det)<1e-12)continue;const dx=x-p[a],dy=y-p[a+1],u=(dx*vy-dy*vx)/det,v=(ux*dy-uy*dx)/det;
   if(u< -1e-9||v< -1e-9||u+v>1+1e-9)continue;
   const hit=p[a+2]+u*(p[b+2]-p[a+2])+v*(p[c+2]-p[a+2]);if(hit>z+1e-9)hits.push(hit);
  }
  hits.sort((a,b)=>a-b);let count=0,last=-Infinity;for(const h of hits)if(h-last>1e-7){count++;last=h;}return count%2===1;
 };
 const distance2=(i,face)=>{
  const a=m.triangles[face]*3,b=m.triangles[face+1]*3,c=m.triangles[face+2]*3;
  const ab=[0,1,2].map(k=>p[b+k]-p[a+k]),ac=[0,1,2].map(k=>p[c+k]-p[a+k]),ap=[0,1,2].map(k=>p[i+k]-p[a+k]);
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2],squared=v=>dot(v,v),residual=(origin,u,t)=>origin.map((v,k)=>v-u[k]*t);
  const d1=dot(ab,ap),d2=dot(ac,ap);if(d1<=0&&d2<=0)return squared(ap);
  const bp=[0,1,2].map(k=>p[i+k]-p[b+k]),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return squared(bp);
  const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0)return squared(residual(ap,ab,d1/(d1-d3)));
  const cp=[0,1,2].map(k=>p[i+k]-p[c+k]),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return squared(cp);
  const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0)return squared(residual(ap,ac,d2/(d2-d6)));
  const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0)return squared(residual(bp,ac.map((v,k)=>v-ab[k]),(d4-d3)/(d4-d3+d5-d6)));
  const inv=1/(va+vb+vc),v=vb*inv,w=vc*inv;return squared(ap.map((x,k)=>x-v*ab[k]-w*ac[k]));
 };
 const clearance=i=>{
  let distance=Infinity;for(const f of nearby(p[i]-.4,p[i+1]-.4,p[i]+.4,p[i+1]+.4))distance=Math.min(distance,distance2(i,f));return Math.sqrt(distance);
 };
 const crosses=(a,b)=>{
  const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
  for(const face of nearby(Math.min(p[a],p[b]),Math.min(p[a+1],p[b+1]),Math.max(p[a],p[b]),Math.max(p[a+1],p[b+1]))){
   const i=m.triangles[face]*3,j=m.triangles[face+1]*3,k=m.triangles[face+2]*3;
   const ux=p[j]-p[i],uy=p[j+1]-p[i+1],uz=p[j+2]-p[i+2],vx=p[k]-p[i],vy=p[k+1]-p[i+1],vz=p[k+2]-p[i+2];
   const hx=dy*vz-dz*vy,hy=dz*vx-dx*vz,hz=dx*vy-dy*vx,det=ux*hx+uy*hy+uz*hz;if(Math.abs(det)<1e-12)continue;
   const sx=p[a]-p[i],sy=p[a+1]-p[i+1],sz=p[a+2]-p[i+2],u=(sx*hx+sy*hy+sz*hz)/det;if(u< -1e-8||u>1+1e-8)continue;
   const qx=sy*uz-sz*uy,qy=sz*ux-sx*uz,qz=sx*uy-sy*ux,v=(dx*qx+dy*qy+dz*qz)/det;if(v< -1e-8||u+v>1+1e-8)continue;
   const t=(vx*qx+vy*qy+vz*qz)/det;if(t>=-1e-8&&t<=1+1e-8)return true;
  }return false;
 };
 return{inside,clearance,crosses};
}
function checkAttachments(p,time){
 const q=bodyQuery(p);
 for(const check of finChecks){
  const part=check.part,inside=new Uint8Array(part.count);
  for(let i=part.start;i<part.start+part.count;i++)inside[i-part.start]=q.inside(i*3)?1:0;
  for(const i of part.attachment.rootVertices){
   assert.ok(inside[i-part.start],part.name+' root '+i+' outside body at '+time);
   const depth=q.clearance(i*3);check.minimumRootClearance=Math.min(check.minimumRootClearance,depth);
   assert.ok(depth>.004,part.name+' root nearly separated at '+time+': '+depth);
  }
  let crossingEdges=0;
  for(const[a,b]of check.edges)if(inside[a/3-part.start]!==inside[b/3-part.start]){
   assert.ok(q.crosses(a,b),part.name+' surface edge must cross a real body triangle');crossingEdges++;
  }
  assert.ok(crossingEdges>=4,part.name+' must have a broad true surface intersection at '+time);
  check.minimumCrossingEdges=Math.min(check.minimumCrossingEdges,crossingEdges);
 }
}
checkAttachments(source,'rest');
for(let f=0;f<=120;f++){
 rig.update(f/120*rig.config.period);if(!f)first=rig.positions.slice();
 checkAttachments(rig.positions,f/120*rig.config.period);
 for(let i=0;i<rig.positions.length;i+=3){assert.ok(rig.positions.subarray(i,i+3).every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...rig.normals.subarray(i,i+3))-1)<1e-5);radius=Math.max(radius,Math.hypot(...rig.positions.subarray(i,i+3)));movement=Math.max(movement,Math.hypot(rig.positions[i]-first[i],rig.positions[i+1]-first[i+1],rig.positions[i+2]-first[i+2]));}
 for(const [a,b,length]of edges)if(length>1e-8){const ratio=Math.hypot(rig.positions[a]-rig.positions[b],rig.positions[a+1]-rig.positions[b+1],rig.positions[a+2]-rig.positions[b+2])/length;if(morphVertices.has(a/3)||morphVertices.has(b/3)){oralMin=Math.min(oralMin,ratio);oralMax=Math.max(oralMax,ratio);}else{min=Math.min(min,ratio);max=Math.max(max,ratio);}}
 for(let i=0;i<m.triangles.length;i+=3){const p=rig.positions,a=m.triangles[i]*3,b=m.triangles[i+1]*3,c=m.triangles[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];minArea=Math.min(minArea,Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2);}
}
assert.ok(min>.72&&max<1.28,'Mesh deformation distortion '+min+' / '+max);
assert.ok(oralMin>.025&&oralMax<1.5,'Oral folds compress without collapsing or excessive stretching '+oralMin+' / '+oralMax);assert.ok(minArea>1e-8,'No collapsed feeding triangles');
assert.ok(rig.positions.every((v,i)=>Math.abs(v-first[i])<1e-6),'Cycle closes exactly');assert.deepEqual(m.positions,source);assert.deepEqual(m.normals,sourceNormals);
assert.ok(radius<rig.framingRadius);assert.ok(movement>.5);assert.equal(m.landmarks.length,4);assert.equal(m.eyes.length,2);
assert.ok(m.colors.every((v,i)=>Math.abs(v-m.colors[i-i%3])<1e-7));
assert.ok(m.sizes.every((v,i)=>m.eyes.some(e=>e.center===i)||v===1),'Spot emphasis never enlarges points');
const body=m.parts.find(p=>p.name==='body'),dorsal=[];for(let i=body.start;i<body.start+body.count;i++){const k=i*3;if(m.positions[k]>-2.8&&m.positions[k]<2.5&&m.positions[k+1]>.16)dorsal.push(m.colors[k]);}
assert.ok(dorsal.filter(c=>c>.88).length>dorsal.length*.09,'Distinct white spots across the back');assert.ok(dorsal.filter(c=>c<.36).length>dorsal.length*.4,'Dark base skin still separates spots');
const point=(p,i)=>Array.from(p.subarray(i*3,i*3+3));
function firstHit(p,origin){
 let nearest=Infinity;for(let i=0;i<m.triangles.length;i+=3){const a=point(p,m.triangles[i]),b=point(p,m.triangles[i+1]),c=point(p,m.triangles[i+2]),u=b.map((v,k)=>v-a[k]),v=c.map((q,k)=>q-a[k]),h=[0,-v[2],v[1]],det=u.reduce((s,q,k)=>s+q*h[k],0);if(Math.abs(det)<1e-10)continue;
 const s=origin.map((q,k)=>q-a[k]),uu=s.reduce((q,w,k)=>q+w*h[k],0)/det;if(uu<0||uu>1)continue;const q=[s[1]*u[2]-s[2]*u[1],s[2]*u[0]-s[0]*u[2],s[0]*u[1]-s[1]*u[0]],vv=q[0]/det;if(vv<0||uu+vv>1)continue;const d=v.reduce((s,w,k)=>s+w*q[k],0)/det;if(d>0)nearest=Math.min(nearest,d);
 }return origin[0]+nearest;
}
const mouth=[];for(const time of [0,2.5,3.6,5.0,7.8,9.2]){rig.update(time);const [upper,right,lower,left]=feeding.lipVertices.map(i=>point(rig.positions,i)),center=upper.map((v,k)=>(v+lower[k])/2);const front=Math.min(upper[0],lower[0]),hits=[];for(const dy of [-.12,0,.12])for(const dz of [-.32,0,.32])hits.push(firstHit(rig.positions,[-6,center[1]+dy,center[2]+dz]));mouth.push({time,gape:rig.feedingFrame.gape,height:Math.hypot(...upper.map((v,k)=>v-lower[k])),width:Math.hypot(...right.map((v,k)=>v-left[k])),center,front,cavityHits:hits});}
assert.ok(mouth[0].height<.09&&mouth[2].height>.78,'Lips close and open a broad feeding aperture');
assert.ok(mouth[2].cavityHits.every(x=>Number.isFinite(x)&&x-mouth[2].front>.55),'Open mouth rays enter the cavity, not a hidden front cap');
const pectoralTips=m.parts.filter(p=>p.name.startsWith('pectoral_')).map(part=>{let tip=part.start;for(let i=part.start;i<part.start+part.count;i++)if(Math.abs(source[i*3+2])>Math.abs(source[tip*3+2]))tip=i;return tip;});
const water=[];for(const time of [0,1.2,2.6,3.6,4.8,6,7.8,8.8,10.8]){
 rig.update(time);const w=rig.waterFrame,f=rig.flowFrame,dt=.001,left=rig.flowAt(time-dt),right=rig.flowAt(time+dt);
 for(let k=0;k<3;k++){assert.ok(Math.abs(f.worldCenter[k]-f.center[k]-f.cameraCenter[k])<1e-7);assert.ok(Math.abs((right.worldCenter[k]-left.worldCenter[k])/(2*dt)-f.velocity[k])<1e-5);}
 assert.ok(Math.abs(Math.hypot(...f.forward)-1)<1e-8);assert.ok(Math.abs(w.pitch)<.05&&Math.abs(w.roll)<.04&&Math.abs(w.heave)<.06,'Modest water response');
 const tipDeflection=pectoralTips.map(i=>{const [x,y,z]=point(rig.positions,i),yy=x*Math.sin(w.pitch)+(y-w.heave)*Math.cos(w.pitch);return yy*Math.cos(w.roll)+z*Math.sin(w.roll)-source[i*3+1];});
 const [upper,,lower]=feeding.lipVertices.map(i=>point(rig.positions,i));assert.ok(Math.abs(Math.hypot(...upper.map((v,k)=>v-lower[k]))-(.05+.77*rig.feedingFrame.gape))<1e-5,'Water motion preserves approved oral shape');
 water.push({time,load:w.load,intake:w.intake,pitchDegrees:w.pitch*180/Math.PI,rollDegrees:w.roll*180/Math.PI,heave:w.heave,pectoralTipDeflection:tipDeflection});
}
assert.ok(water.find(w=>w.time===3.6).pectoralTipDeflection.every(y=>y<-.10),'Both pectorals visibly trim during feeding');
const epsilon=.004;rig.update(-epsilon);const before=rig.positions.slice();rig.update(0);const seam=rig.positions.slice();rig.update(epsilon);let seamVelocityMismatch=0;
for(let i=0;i<before.length;i++)seamVelocityMismatch=Math.max(seamVelocityMismatch,Math.abs((rig.positions[i]-seam[i])-(seam[i]-before[i]))/epsilon);
assert.ok(seamVelocityMismatch<.04,'No velocity discontinuity at loop seam');
const attachments=finChecks.map(c=>({part:c.part.name,embeddedRootVertices:c.restRoots,minimumRootClearance:c.minimumRootClearance,minimumIntersectingEdges:c.minimumCrossingEdges}));
const report={points:m.pointCount,triangles:m.triangleCount,period:rig.config.period,minEdgeRatio:min,maxEdgeRatio:max,oralMinEdgeRatio:oralMin,oralMaxEdgeRatio:oralMax,minTriangleArea:minArea,maxRadius:radius,framingRadius:rig.framingRadius,maxTravel:movement,oralPoints:feeding.interiorVertices.length,mouth,water,seamVelocityMismatch,attachmentPhases:121,attachments,passed:true};
fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');console.log(report);
if(process.argv.includes('--browser'))(async()=>{
 const {chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const fixture='/tmp/whale-shark-preview.html';
 fs.writeFileSync(fixture,`<!doctype html><html><head><base href="file://${root}/"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="collection.css"><link rel="stylesheet" href="protein-presentation.css"></head><body class="render-only"><div class="viewport" id="viewport"><canvas id="scene"></canvas><div id="annotations"></div><div id="loading"></div><div id="error" hidden></div></div></body></html>`);
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('file://'+fixture+'?species=whale-shark');
  for(const name of ['content.en.js','scene-lettering.js','swim-motion.js','protein-motion.js','protein-presentation.js','new-model-motion.js','scene-drift.js','coral-reveal.js','coral-motion.js','whale-shark-motion.js'])await page.addScriptTag({path:path.join(root,name)});
  let viewer=fs.readFileSync(path.join(root,'collection-viewer.js'),'utf8');
  viewer=viewer.replace('const species = [...whales,','const species = [...whales,"whale-shark",');
  viewer=viewer.replace('new window.DotmodelsNewMotion(model)',"(model.id==='whale-shark'?new window.DotmodelsWhaleSharkMotion(model):new window.DotmodelsNewMotion(model))");
  await page.addScriptTag({content:viewer});assert.deepEqual(errors,[]);await page.waitForFunction(()=>dotmodels.state.model||dotmodels.error);assert.equal(await page.evaluate(()=>dotmodels.error),null);
  await page.evaluate(()=>{dotmodels.finishReveal();dotmodels.setSwimPlaying(false);});
  report.views={};
  for(const [name,view,faces,phase]of [['side','side',false,0],['surface','side',true,0],['top','top',false,0],['top-surface','top',true,0],['front','front',true,0],['perspective','perspective',false,0],['perspective-surface','perspective',true,0],['swim-a','perspective',false,.06],['swim-b','perspective',false,.18]]){
   await page.evaluate(({view,faces,phase})=>{dotmodels.setView(view);dotmodels.state.faces=faces;dotmodels.setSwimPhase(phase);dotmodels.render();},{view,faces,phase});await page.waitForTimeout(120);
   const probe=await page.evaluate(()=>{const c=document.getElementById('scene'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);let visible=0;for(let i=0;i<p.length;i+=4)if(p[i]>20)visible++;return {visible,error:g.getError(),image:c.toDataURL()};});assert.equal(probe.error,0);assert.ok(probe.visible>1500);fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(probe.image.split(',')[1],'base64'));report.views[name]={visible:probe.visible,error:probe.error};
  }
  assert.deepEqual(errors,[]);report.browserPassed=true;fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');console.log('Whale shark browser views passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
