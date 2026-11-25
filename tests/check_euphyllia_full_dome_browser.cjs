'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const site=path.resolve(__dirname,'..'),viewer=true,root=site,out=path.join(root,'previews',viewer?'euphyllia-clusters-r7':'r24');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),errors=[],report={viewer,passed:false};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?species=euphyllia-glabrescens');await page.waitForFunction(()=>window.dotmodels?.state.model);
  if(!viewer)await page.evaluate(()=>inVeritas.skipIntro());
  await page.evaluate(viewer=>{if(viewer)dotmodels.setSwimPlaying(false);else dotmodels.setMotionPaused(true);},viewer);
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const facts=await page.evaluate(()=>({camera:[dotmodels.state.yaw,dotmodels.state.pitch],heads:dotmodels.state.model.colony.headCount,points:dotmodels.state.model.pointCount,revision:dotmodels.state.model.revision}));
  assert.deepEqual(facts.camera,[-.34,.38]);assert.equal(facts.heads,21);assert.equal(facts.revision,7);report.model=facts;
  const pixel=()=>page.evaluate(()=>{const c=document.getElementById('scene'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);let colored=0,turquoise=0;for(let i=0;i<p.length;i+=4){const[r,g,b]=p.subarray(i,i+3);if(Math.max(r,g,b)-Math.min(r,g,b)>12)colored++;if(g>r*1.5&&b>r*1.5&&g>30&&b>30&&g/b<1.4&&b/g<1.4)turquoise++;}return{colored,turquoise,error:g.getError(),appError:dotmodels.error};});
  await page.evaluate(()=>{dotmodels.state.reveal.elapsed=2;dotmodels.state.reveal.componentElapsed=0;dotmodels.render();});await settle();assert.equal((await pixel()).colored,0);assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length),0);
  await page.evaluate(()=>{dotmodels.finishReveal();dotmodels.state.swim.elapsed=4.4;dotmodels.state.reveal.settledElapsed=0;dotmodels.render();});await settle();
  const stages=[];for(const time of [0,2.8,5.5,8.5]){await page.evaluate(time=>{dotmodels.state.reveal.componentElapsed=time;dotmodels.render();},time);await settle();stages.push(await pixel());}
  assert.equal(stages[0].colored,0);assert.ok(stages[3].turquoise>200);assert.ok(stages[1].colored<stages[2].colored&&stages[2].colored<=stages[3].colored);report.color=stages;
  await page.screenshot({path:path.join(out,'full-dome-desktop.png')});
  const poses=[];for(const time of [0,4.4,8.2,12,18,22]){await page.evaluate(time=>{dotmodels.state.swim.elapsed=time;dotmodels.render();},time);await settle();const stats=await pixel();assert.equal(stats.error,0);assert.equal(stats.appError,null);poses.push(await page.evaluate(()=>document.getElementById('scene').toDataURL()));if(time===4.4||time===18)await page.locator('#scene').screenshot({path:path.join(out,'current-'+time+'.png')});}assert.equal(new Set(poses).size,6);report.poses=6;
  await page.evaluate(()=>{dotmodels.anatomy.reset(dotmodels.state.model,true);dotmodels.state.swim.elapsed=4.4;dotmodels.state.reveal.settledElapsed=2;dotmodels.render();});await settle();assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length),1);report.sequentialTags=true;
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(800);await settle();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.ok((await pixel()).turquoise>40);await page.screenshot({path:path.join(out,'full-dome-mobile.png'),fullPage:viewer});report.mobile=true;
  await page.evaluate(()=>dotmodels.replay());await settle();assert.equal(await page.evaluate(()=>dotmodels.state.reveal.elapsed<1),true);assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length),0);report.replay=true;
  await page.emulateMedia({reducedMotion:'reduce'});await settle();assert.equal(await page.evaluate(viewer=>viewer?dotmodels.state.swim.playing:dotmodels.state.reveal.running,viewer),false);report.reducedMotion=true;
  assert.deepEqual(errors,[]);report.errors=errors;report.passed=true;fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log((viewer?'Viewer':'Site')+': Full dome geometry, camera, turquoise bloom, six flowing poses, tags, mobile and replay passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
