'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/euphyllia-studies');fs.mkdirSync(out,{recursive:true});
const catalog=JSON.parse(fs.readFileSync(path.join(root,'models/studies/euphyllia/catalog.json'))).models;
function load(entry){
 const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,entry.asset+'.js'),'utf8'),context);
 const source=context.window.DOTMODELS[entry.id+':spaced-2'],model={...source.meta};
 for(const key of ['positions','normals','colors','sizes','triangles','lines','colorOrder']){const raw=Buffer.from(source[key],'base64');model[key]=new (['triangles','lines'].includes(key)?Uint32Array:Float32Array)(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));}return model;
}
async function numeric(){
 const context={window:{},Float32Array,Float64Array,Uint16Array,Math};vm.runInNewContext(fs.readFileSync(path.join(root,'coral-motion.js'),'utf8'),context);
 const report={models:[],passed:false};assert.equal(catalog.length,8);assert.equal(catalog.filter(m=>m.group==='colony').length,5);
 for(const entry of catalog){
  const model=load(entry),rig=new context.window.DotmodelsCoralMotion(model),skeleton=model.parts.filter(p=>p.category==='skeleton'),tentacles=model.parts.filter(p=>p.category==='tentacle');
  assert.equal(model.pointCount,model.positions.length/3);assert.equal(model.landmarks.length,4);assert.equal(tentacles.length,entry.tentacleCount);assert.ok(rig.torch);assert.ok(model.positions.every(Number.isFinite));
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,entry.asset+'.js'))).digest('hex'),entry.sha256);
  assert.ok(model.colors.every(v=>v>=0&&v<=1));assert.ok(model.colorOrder.every(v=>v>=0&&v<=1));
  let first,minEdge=Infinity,maxEdge=0,maxRadius=0,maxTravel=0,rootError=0,segmentError=0;const motionStart=performance.now();
  for(let f=0;f<=32;f++){
   rig.update(f*.75);if(!f)first=rig.positions.slice();
   for(let i=0;i<rig.positions.length;i+=3){assert.ok(Number.isFinite(rig.positions[i]+rig.positions[i+1]+rig.positions[i+2]));assert.ok(Math.abs(Math.hypot(rig.normals[i],rig.normals[i+1],rig.normals[i+2])-1)<1e-5);maxRadius=Math.max(maxRadius,Math.hypot(rig.positions[i],rig.positions[i+1],rig.positions[i+2]));maxTravel=Math.max(maxTravel,Math.hypot(rig.positions[i]-first[i],rig.positions[i+1]-first[i+1],rig.positions[i+2]-first[i+2]));}
   for(const p of skeleton)for(let i=p.start*3;i<(p.start+p.count)*3;i++)assert.equal(rig.positions[i],model.positions[i]);
   for(let i=0;i<model.lines.length;i+=16){const a=model.lines[i]*3,b=model.lines[i+1]*3,rest=Math.hypot(...[0,1,2].map(k=>model.positions[a+k]-model.positions[b+k])),length=Math.hypot(...[0,1,2].map(k=>rig.positions[a+k]-rig.positions[b+k]));minEdge=Math.min(minEdge,length/rest);maxEdge=Math.max(maxEdge,length/rest);}
   for(const s of rig.spines){const p=s.part,k=p.start*3;rootError=Math.max(rootError,Math.hypot(...[0,1,2].map(d=>rig.positions[k+d]-model.positions[k+d])));for(let j=3;j<s.rest.length;j+=3){const a=Math.hypot(...[0,1,2].map(d=>s.rest[j+d]-s.rest[j+d-3])),b=Math.hypot(...[0,1,2].map(d=>s.centers[j+d]-s.centers[j+d-3]));segmentError=Math.max(segmentError,Math.abs(a-b));}}
  }
  assert.ok(rig.positions.every((v,i)=>v===first[i]),'Seamless 24-second loop');assert.ok(minEdge>.70&&maxEdge<1.30,entry.id+' distortion '+minEdge+' / '+maxEdge);assert.ok(rootError<1e-6);assert.ok(segmentError<1e-10);assert.ok(maxRadius<rig.framingRadius,entry.id+' fits');assert.ok(maxTravel>1.6);
  if(entry.group==='single'){assert.equal(entry.headCount,1);assert.equal(entry.mainBranchCount,1);assert.ok(entry.tentacleCount>=64);assert.ok(tentacles.every(t=>t.rings>=44&&t.sides===8));}
  const row={id:entry.id,points:model.pointCount,heads:entry.headCount,tentacles:entry.tentacleCount,mainBranches:entry.mainBranchCount,angles:entry.branchAnglesFromVertical,minEdge,maxEdge,maxRadius,framingRadius:rig.framingRadius,maxTravel,rootError,segmentError,phases:33,msPerPoseWithChecks:(performance.now()-motionStart)/33};report.models.push(row);console.log(row.id,row.points,'points / travel',maxTravel.toFixed(3));
 }
 const singles=report.models.slice(5);assert.ok(singles[0].maxTravel<singles[1].maxTravel&&singles[1].maxTravel<singles[2].maxTravel);
 report.passed=true;fs.writeFileSync(path.join(out,'geometry-verification.json'),JSON.stringify(report,null,2)+'\n');
}
async function browser(){
 const {chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),errors=[],report={models:[],passed:false};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1080},deviceScaleFactor:1});page.on('pageerror',e=>errors.push(e.message));
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.goto(pathToFileURL(path.join(root,'euphyllia-study.html')).href+'?capture');await page.waitForFunction(()=>window.euphylliaStudy&&window.dotmodels?.state.model);
  for(const entry of catalog){
   await page.evaluate(async id=>{await euphylliaStudy.select(id);dotmodels.setSwimPlaying(false);dotmodels.finishReveal();dotmodels.state.swim.elapsed=4.4;dotmodels.lettering.draw=()=>{};dotmodels.render();},entry.id);await settle();
   const frame=await page.evaluate(()=>{const c=document.getElementById('scene'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);let visible=0,color=0,minX=c.width,maxX=0,minY=c.height,maxY=0;for(let i=0;i<p.length;i+=4){if(Math.max(p[i],p[i+1],p[i+2])>25){visible++;const x=i/4%c.width,y=c.height-1-Math.floor(i/4/c.width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}if(Math.max(p[i],p[i+1],p[i+2])-Math.min(p[i],p[i+1],p[i+2])>12)color++;}const output=document.createElement('canvas');output.width=720;output.height=600;const ctx=output.getContext('2d'),w=maxX-minX+1,h=maxY-minY+1,scale=Math.min(620/w,500/h);ctx.fillStyle='#000';ctx.fillRect(0,0,720,600);ctx.drawImage(c,minX,minY,w,h,(720-w*scale)/2,(600-h*scale)/2,w*scale,h*scale);return{error:g.getError(),appError:dotmodels.error,visible,color,png:output.toDataURL()};});
   assert.equal(frame.error,0);assert.equal(frame.appError,null);assert.ok(frame.visible>1000&&frame.color>500);fs.writeFileSync(path.join(out,entry.code+'.png'),Buffer.from(frame.png.split(',')[1],'base64'));delete frame.png;
   const before=await page.locator('#scene').screenshot();await page.evaluate(()=>{dotmodels.state.swim.elapsed=8.2;dotmodels.render();});await settle();assert.notDeepEqual(await page.locator('#scene').screenshot(),before,'Animated geometry changes');
   await page.locator('#study-skeleton').click();await settle();assert.equal(await page.evaluate(()=>dotmodels.state.molecular.tentacle),false);await page.locator('#scene').screenshot({path:path.join(out,entry.code+'-skeleton.png')});await page.locator('#study-skeleton').click();
   report.models.push({id:entry.id,...frame});
  }
  await page.goto(pathToFileURL(path.join(root,'euphyllia-study.html')).href);await page.waitForFunction(()=>window.euphylliaStudy&&dotmodels.state.model);await page.locator('#study-complete').click();await page.locator('#study-pause').click();await settle();
  await page.locator('#contact-grid img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));await page.locator('#all-studies').screenshot({path:path.join(out,'contact-sheet.png')});await page.screenshot({path:path.join(out,'comparison-page.png')});
  await page.locator('#study-list [data-study="euphyllia-study-08"]').click();await page.waitForFunction(()=>dotmodels.state.model.id==='euphyllia-study-08');assert.equal(await page.evaluate(()=>dotmodels.state.reveal.elapsed<1),true);
  await page.locator('#study-complete').click();await page.locator('#study-color').click();await settle();assert.equal(await page.evaluate(()=>euphylliaStudy.colored),false);
  await page.locator('#study-color').click();await page.locator('[data-camera="top"]').click();assert.equal(await page.evaluate(()=>dotmodels.state.view),'top');
  await page.setViewportSize({width:390,height:844});await page.locator('[data-camera="perspective"]').click();await page.locator('#study-pause').click();await settle();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:path.join(out,'mobile.png'),fullPage:true});
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>dotmodels.state.swim.playing),false);
  assert.deepEqual(errors,[]);report.errors=errors;report.passed=true;fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log('Eight WebGL models, motion, skeleton views, previews and responsive comparison passed.');
 }finally{await browser.close();}
}
(process.argv.includes('--zen')?Promise.resolve(require('./check_euphyllia_zen.cjs')):process.argv.includes('--browser')?browser():numeric()).catch(e=>{console.error(e);process.exitCode=1;});
