'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/corals');fs.mkdirSync(out,{recursive:true});
const ctx={window:{},Float32Array,Int32Array,Math};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'coral-motion.js'),'utf8'),ctx);
const ids=['euphyllia-glabrescens','corallium-rubrum'],report={passed:false,models:[]};
for(const id of ids){
 const data=JSON.parse(fs.readFileSync(path.join(root,'models/experiments',id,id+'.json'))),m={...data.meta};
 for(const k of ['positions','normals','colors','sizes','triangles','lines','colorOrder'])m[k]=new (['triangles','lines'].includes(k)?Uint32Array:Float32Array)(data[k]);
 assert.equal(m.colorOrder.length,m.pointCount);assert.ok(m.colorOrder.every(v=>v>=0&&v<=1));assert.ok(m.colors.every(v=>v>=0&&v<=1));assert.equal(m.landmarks.length,4);
 assert.equal(m.topology.pointsAreVertices,true);assert.equal(m.topology.occlusionUsesSameVertices,true);
 const rig=new ctx.window.DotmodelsCoralMotion(m),src=m.positions.slice(),normals=m.normals.slice(),edges=[],skeleton=[];
 for(const p of m.parts)if(p.category==='skeleton')for(let i=p.start;i<p.start+p.count;i++)skeleton.push(i*3);
 for(let i=0;i<m.lines.length;i+=2){const a=m.lines[i]*3,b=m.lines[i+1]*3;edges.push([a,b,Math.hypot(src[a]-src[b],src[a+1]-src[b+1],src[a+2]-src[b+2])]);}
 const polyps=new Set(m.parts.filter(p=>p.category==='polyp').map(p=>p.polypId));
 const tentacles=m.parts.filter(p=>p.category==='tentacle'),branches=m.parts.filter(p=>p.category==='skeleton');
 const lengths=tentacles.map(p=>{let length=0;for(let j=3;j<p.spine.length;j+=3)length+=Math.hypot(p.spine[j]-p.spine[j-3],p.spine[j+1]-p.spine[j-2],p.spine[j+2]-p.spine[j-1]);return length;});
 const anatomy={heads:polyps.size,tentacles:tentacles.length,branches:branches.length,minTentacleLength:Math.min(...lengths),meanTentacleLength:lengths.reduce((a,b)=>a+b,0)/lengths.length,maxTentacleLength:Math.max(...lengths)};
 if(id==='euphyllia-glabrescens'&&m.revision>=6){
  const adults=m.parts.filter(p=>p.category==='polyp'&&p.developmentalStage==='adult'),buds=m.parts.filter(p=>p.category==='polyp'&&p.developmentalStage==='bud');
  assert.equal(polyps.size,21);assert.equal(adults.length,20);assert.equal(buds.length,1);assert.equal(tentacles.length,654);assert.equal(m.colony.mainBranchCount,4);
  assert.equal(m.colony.tradeMorph,'Dragon Soul');assert.ok(m.motion.flexScale>1.2);assert.ok(anatomy.meanTentacleLength>3.0);assert.equal(m.viewReference.yaw,-.34);assert.equal(m.viewReference.pitch,.38);
  for(const p of tentacles){const i=(p.start+p.count-1)*3;assert.ok(m.colors[i]>.30&&m.colors[i]<.45&&m.colors[i+1]>.94&&m.colors[i+2]>.90,'Pale turquoise tips');assert.ok(m.colorOrder[p.start+p.count-1]>m.colorOrder[p.start]+.5);}
 }else if(id==='euphyllia-glabrescens'){
  const adultHeads=m.parts.filter(p=>p.category==='polyp'&&p.developmentalStage==='adult'),buds=m.parts.filter(p=>p.category==='polyp'&&p.developmentalStage==='bud');
  const adultLengths=lengths.filter((_,i)=>tentacles[i].developmentalStage==='adult'),budLengths=lengths.filter((_,i)=>tentacles[i].developmentalStage==='bud');
  anatomy.adultHeads=adultHeads.length;anatomy.buds=buds.length;anatomy.clusterCount=new Set(adultHeads.map(p=>p.clusterId)).size;
  anatomy.meanAdultTentacleLength=adultLengths.reduce((a,b)=>a+b,0)/adultLengths.length;anatomy.meanBudTentacleLength=budLengths.reduce((a,b)=>a+b,0)/budLengths.length;
  assert.equal(polyps.size,13);assert.equal(adultHeads.length,12);assert.equal(buds.length,1);assert.equal(tentacles.length,326);assert.equal(m.colony.tradeMorph,'Dragon Soul');
  assert.equal(m.name,'Dragon Soul torch coral');assert.equal(m.scientificName,'Euphyllia glabrescens');
  const ringRadius=p=>Math.hypot(...[0,1,2].map(k=>m.positions[(p.start+1)*3+k]-p.spine[3+k]));
  anatomy.basalFirstRingRadius=ringRadius(branches.find(p=>p.name==='skeletal_base'));
  const skeletalY=skeleton.map(i=>m.positions[i+1]);
  anatomy.skeletalHeight=Math.max(...skeletalY)-Math.min(...skeletalY);
  assert.ok(Math.min(...skeletalY)>-2.2&&anatomy.skeletalHeight<3.2,'Short supporting skeleton beneath unchanged crowns');
  assert.ok(anatomy.basalFirstRingRadius>.42,'Substantial supporting base');
  for(const p of branches.filter(p=>p.name.startsWith('cluster_branch_')))assert.ok(ringRadius(p)>.42,'Robust bifurcation');
  for(const p of branches.filter(p=>p.name.startsWith('corallite_')))assert.ok(ringRadius(p)>(p.developmentalStage==='bud'?.145:.23),'Stout secondary stalks with controlled variation');
  assert.equal(anatomy.clusterCount,2);assert.deepEqual([0,1].map(cluster=>adultHeads.filter(p=>p.clusterId===cluster).length),[7,5],'Seven-head and five-head adult clusters');
  anatomy.clusterSpacing=Math.hypot(...m.colony.clusterCenters[0].map((v,i)=>v-m.colony.clusterCenters[1][i]));assert.ok(anatomy.clusterSpacing<3.5,'Closer cluster centers');
  const widths=adultHeads.map(p=>p.headRadius),depths=adultHeads.map(p=>p.cupDepth),bases=adultHeads.map(p=>p.basalRadius);
  anatomy.headRadiusRange=[Math.min(...widths),Math.max(...widths)];anatomy.cupDepthRange=[Math.min(...depths),Math.max(...depths)];anatomy.stalkBaseRadiusRange=[Math.min(...bases),Math.max(...bases)];
  assert.ok(Math.max(...widths)/Math.min(...widths)>1.35&&Math.max(...depths)/Math.min(...depths)>1.7&&Math.max(...bases)/Math.min(...bases)>1.35,'Distinct mature corallite size, depth and thickness');
  let clearance=Infinity;
  for(let a=0;a<adultHeads.length;a++)for(let b=a+1;b<adultHeads.length;b++){
   const u=adultHeads[a],v=adultHeads[b],r=u.headRadius+v.headRadius,d=u.headCenter.map((x,i)=>x-v.headCenter[i]);
   clearance=Math.min(clearance,Math.hypot(d[0]/r,d[1]/.38,d[2]/(r*.92)));
  }
  anatomy.approximateOralDiscSeparation=clearance;assert.ok(clearance>1.05,'Staggered oral discs stay separated in an oblate-envelope check');
  assert.ok(anatomy.meanAdultTentacleLength>2.20,'Long adult Dragon Soul tentacles');assert.ok(anatomy.meanBudTentacleLength<anatomy.meanAdultTentacleLength*.45,'Small lateral bud');
  assert.ok(buds[0].root[0]<Math.min(...adultHeads.map(p=>p.root[0]))&&buds[0].root[1]<Math.min(...adultHeads.map(p=>p.root[1])),'Bud on the lower outer flank');
  for(const p of tentacles){
   const root=p.start*3,tip=(p.start+p.count-1)*3;
   assert.ok(m.colors[root+2]>m.colors[root]&&m.colors[root]>m.colors[root+1]*2,'Violet proximal tissue');
   assert.ok(m.colors[tip+1]>m.colors[tip]*1.5&&m.colors[tip+1]>m.colors[tip+2]*4,'Lime fluorescent terminal knob');
   const mid=(p.start+1+Math.floor(p.rings*.65)*p.sides)*3;
   assert.ok(m.colors[mid]>m.colors[mid+2]*1.5&&m.colors[mid+1]>m.colors[mid+2],'Gold-amber shaft');
   assert.ok(m.colorOrder[p.start+p.count-1]>m.colorOrder[p.start]+.5,'Local base-to-tip colour reveal');
  }
 }else{assert.equal(branches.length,18);assert.equal(polyps.size,29);assert.equal(m.pointCount,30258);}
 if(id==='corallium-rubrum')for(const n of polyps)assert.equal(m.parts.filter(p=>p.category==='tentacle'&&p.polypId===n).length,8,'Octocoral crown');
 let min=Infinity,max=0,travel=0,radius=0,first,centerlineError=0,attachmentError=0,ringRadiusError=0;
 const ownTravel=new Map(rig.spines.map(s=>[s.part.name,0]));
 const rotate=(v,q)=>{const[x,y,z]=v,[a,b,c,w]=q,tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x);return[x+w*tx+b*tz-c*ty,y+w*ty+c*tx-a*tz,z+w*tz+a*ty-b*tx];};
 const started=performance.now();
 for(let f=0;f<=96;f++){
  rig.update(f/96*rig.config.period);if(!f)first=rig.positions.slice();assert.equal(rig.update(f/96*rig.config.period),false);
  for(let i=0;i<rig.positions.length;i+=3){
   assert.ok(rig.positions.subarray(i,i+3).every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...rig.normals.subarray(i,i+3))-1)<1e-5);
   radius=Math.max(radius,Math.hypot(...rig.positions.subarray(i,i+3)));travel=Math.max(travel,Math.hypot(rig.positions[i]-first[i],rig.positions[i+1]-first[i+1],rig.positions[i+2]-first[i+2]));
  }
  for(const i of skeleton)for(let k=0;k<3;k++)assert.equal(rig.positions[i+k],src[i+k],'Rigid calcified skeleton');
  for(const[a,b,length]of edges){const ratio=Math.hypot(rig.positions[a]-rig.positions[b],rig.positions[a+1]-rig.positions[b+1],rig.positions[a+2]-rig.positions[b+2])/length;min=Math.min(min,ratio);max=Math.max(max,ratio);}
  for(const s of rig.spines){
   for(let j=1;j<s.count;j++){
    const i=j*3,restLength=Math.hypot(s.rest[i]-s.rest[i-3],s.rest[i+1]-s.rest[i-2],s.rest[i+2]-s.rest[i-1]);
    const length=Math.hypot(s.centers[i]-s.centers[i-3],s.centers[i+1]-s.centers[i-2],s.centers[i+2]-s.centers[i-1]);
    centerlineError=Math.max(centerlineError,Math.abs(length/restLength-1));
   }
   const parent=s.parent?s.parent.sample(s.attachment):{position:s.rest.subarray(0,3),rotation:[0,0,0,1]};
   attachmentError=Math.max(attachmentError,Math.hypot(s.centers[0]-parent.position[0],s.centers[1]-parent.position[1],s.centers[2]-parent.position[2]));
   const i=s.rest.length-3,local=rotate([s.rest[i]-s.rest[0],s.rest[i+1]-s.rest[1],s.rest[i+2]-s.rest[2]],parent.rotation);
   const independent=Math.hypot(s.centers[i]-parent.position[0]-local[0],s.centers[i+1]-parent.position[1]-local[1],s.centers[i+2]-parent.position[2]-local[2]);
   ownTravel.set(s.part.name,Math.max(ownTravel.get(s.part.name),independent));
   // A transverse ring keeps its radius even when its centerline is bent.
   for(let j=1;j<s.part.count-1;j+=s.part.sides){
    const k=(s.part.start+j)*3,c=s.stations[j]*3,actual=Math.hypot(rig.positions[k]-s.centers[c],rig.positions[k+1]-s.centers[c+1],rig.positions[k+2]-s.centers[c+2]);
    const expected=Math.hypot(s.offsets[j*3],s.offsets[j*3+1],s.offsets[j*3+2]);
    ringRadiusError=Math.max(ringRadiusError,Math.abs(actual-expected));
   }
  }
 }
 assert.ok(min>.74&&max<1.25,`Distortion ${id}: ${min}..${max}`);assert.ok(travel>(id==='euphyllia-glabrescens'?1.2:.30));assert.ok(radius<rig.framingRadius);
 assert.ok(rig.positions.every((v,i)=>Math.abs(v-first[i])<1e-6),'Continuous loop closure');assert.deepEqual(m.positions,src);assert.deepEqual(m.normals,normals);
 assert.ok(centerlineError<1e-10,'Inextensible centerline');assert.ok(attachmentError<1e-10,'Attached child roots');assert.ok(ringRadiusError<3e-7,'No inflated or squashed rings');
 const categoryMotion={};
 for(const s of rig.spines){
  const c=s.category,v=ownTravel.get(s.part.name);(categoryMotion[c]??=[]).push(v);
  if(c==='tentacle')assert.ok(v>(id==='euphyllia-glabrescens'?.2:.03),'Every tentacle flexes independently');
  if(c==='pinnule')assert.ok(v>.003,'Every pinnule flexes independently');
  if(c==='polyp')assert.ok(v>.01,'Every red polyp flexes independently');
 }
 for(const[c,values]of Object.entries(categoryMotion))categoryMotion[c]={count:values.length,min:Math.min(...values),max:Math.max(...values)};
 // Match the velocity on both sides of the seamless period boundary.
 const eps=1e-4;rig.update(24-eps);const before=rig.positions.slice();rig.update(0);const at=rig.positions.slice();rig.update(eps);let seamVelocityError=0;
 for(let i=0;i<at.length;i++)seamVelocityError=Math.max(seamVelocityError,Math.abs((at[i]-before[i])/eps-(rig.positions[i]-at[i])/eps));
 assert.ok(seamVelocityError<.008,'Smooth velocity at loop seam');
 // Deterministic seeking and nearby water samples remain coherent.
 rig.update(3.719);const sought=rig.positions.slice();rig.update(17.53);rig.update(3.719);assert.deepEqual(rig.positions,sought);
 const flow=rig.flowAt(8,[0,0,0]),near=rig.flowAt(8,[.05,0,.05]);assert.ok(Math.hypot(...flow.map((v,i)=>v-near[i]))<.04);
 report.models.push({id,points:m.pointCount,triangles:m.triangleCount,polyps:polyps.size,anatomy,period:rig.config.period,phases:97,minEdgeRatio:min,maxEdgeRatio:max,maxTravel:travel,maxRadius:radius,framingRadius:rig.framingRadius,maxRelativeCenterlineLengthError:centerlineError,maxAttachmentError:attachmentError,maxRingRadiusError:ringRadiusError,seamVelocityError,independentTipMotion:categoryMotion,rigAndChecksMs:(performance.now()-started)/97});
}
report.passed=true;fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');console.log(report);
if(process.argv.includes('--browser'))(async()=>{
 const{chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const fixture='/tmp/coral-preview.html';
 fs.writeFileSync(fixture,`<!doctype html><html><head><base href="file://${root}/"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="collection.css"><link rel="stylesheet" href="protein-presentation.css"></head><body class="render-only"><div class="viewport" id="viewport"><canvas id="scene"></canvas><div id="annotations"></div><div id="loading"></div><div id="error" hidden></div></div></body></html>`);
 try{
  for(const m of report.models){
   const page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('file://'+fixture+'?species='+m.id);
   for(const name of ['content.en.js','scene-lettering.js','swim-motion.js','protein-motion.js','protein-presentation.js','new-model-motion.js','scene-drift.js','whale-shark-motion.js','coral-motion.js','coral-reveal.js','collection-viewer.js'])await page.addScriptTag({path:path.join(root,name)});
   await page.waitForFunction(()=>dotmodels.state.model||dotmodels.error);assert.equal(await page.evaluate(()=>dotmodels.error),null);
   await page.evaluate(()=>{dotmodels.finishReveal();dotmodels.setSwimPlaying(false);});
   m.views={};
   for(const[name,view,faces,phase]of[['side','side',false,0],['surface','side',true,0],['top','top',false,0],['perspective','perspective',false,0],['perspective-surface','perspective',true,0],['sway-a','perspective',false,.14],['sway-b','perspective',false,.28]]){
    await page.evaluate(({view,faces,phase})=>{dotmodels.setView(view);dotmodels.state.faces=faces;dotmodels.setSwimPhase(phase);dotmodels.render();},{view,faces,phase});await page.waitForTimeout(150);
    const probe=await page.evaluate(()=>{const c=document.getElementById('scene'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);let visible=0;for(let i=0;i<p.length;i+=4)if(p[i]+p[i+1]+p[i+2]>40)visible++;return{visible,error:g.getError(),image:c.toDataURL()};});
    assert.equal(probe.error,0);assert.ok(probe.visible>1500);fs.writeFileSync(path.join(out,m.id+'-'+name+'.png'),Buffer.from(probe.image.split(',')[1],'base64'));m.views[name]={visible:probe.visible,error:probe.error};
   }
   assert.deepEqual(errors,[]);await page.close();
  }
  report.browserPassed=true;fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');console.log('Coral browser views passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
