'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const viewer=true,root=viewer?'/home/veritas/dotmodels':path.resolve(__dirname,'..');
const out=path.join(root,'previews',viewer?'euphyllia-tags':'r25');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),errors=[],report={viewer,passed:false};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?species=euphyllia-glabrescens');
  await page.waitForFunction(()=>dotmodels?.state.model?.id==='euphyllia-glabrescens');
  if(!viewer){await page.evaluate(()=>document.fonts.ready);await page.evaluate(()=>inVeritas.skipIntro());await page.waitForFunction(()=>inVeritas.state.ready&&document.getElementById('wordmark').textContent==='In:Veritas');}
  await page.evaluate(viewer=>{if(viewer)dotmodels.setSwimPlaying(false);else dotmodels.setMotionPaused(true);dotmodels.finishReveal();dotmodels.anatomy.reset(dotmodels.state.model,true);dotmodels.anatomy.pointer=null;},viewer);
  await page.waitForTimeout(viewer?100:1200);
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  async function sample(time,{wave=6,color=time,motion=6+time}={}){
   await page.evaluate(({time,wave,color,motion})=>{const d=dotmodels;Object.assign(d.state.reveal,{elapsed:wave,settledElapsed:time,componentElapsed:color});d.state.swim.elapsed=motion;d.render();},{time,wave,color,motion});await settle();
   return page.evaluate(()=>{
    const a=dotmodels.anatomy;return a.nodes.flatMap(({node,label,text},index)=>{
     if(getComputedStyle(node).display==='none')return [];
     const m=a.model.landmarks[index],v=m.vertex*3,r=label.getBoundingClientRect(),c=a.canvas.getBoundingClientRect(),rgb=node.style.getPropertyValue('--annotation-color');
     const source=Array.from(dotmodels.coral.colors.subarray(v,v+3)),peak=Math.max(...source,.001),mix=dotmodels.coral.mixAt(m.vertex,dotmodels.state.reveal.componentElapsed);
     const tint=source.map(x=>x*Math.max(1,.72/peak)),brightness=tint[0]*.2126+tint[1]*.7152+tint[2]*.0722;const lift=Math.max(0,(.64-brightness)/Math.max(.001,1-brightness));const expected=tint.map(x=>Math.round(255*(1-mix+mix*(x+(1-x)*lift))));
     const overlap=['navigation','wordmark','specimen-link'].some(id=>{const e=document.getElementById(id);if(!e||e.hidden)return false;const b=e.getBoundingClientRect();return r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top;});
     return [{index,name:m.name,part:m.partName,vertex:m.vertex,text:text.textContent,opacity:Number(node.style.opacity),color:rgb,expected,
      dotColor:getComputedStyle(node,'::after').backgroundColor,leaderColor:getComputedStyle(node,'::before').backgroundColor,labelColor:getComputedStyle(label).color,
      anchor:[parseFloat(node.style.left),parseFloat(node.style.top)],projected:Array.from(a.projected.subarray(v,v+2)),
      inBounds:r.left>=c.left&&r.right<=c.right+1&&r.top>=c.top&&r.bottom<=c.bottom,overlap}];
    });
   });
  }
  const facts=await page.evaluate(()=>{const m=dotmodels.state.model;return{points:m.pointCount,heads:m.colony.headCount,camera:[dotmodels.state.yaw,dotmodels.state.pitch],revision:m.revision,landmarkRevision:m.landmarkRevision,marks:m.landmarks.map(mark=>({...mark,category:m.parts.find(p=>p.name===mark.partName)?.category,ownsVertex:m.parts.some(p=>p.name===mark.partName&&mark.vertex>=p.start&&mark.vertex<p.start+p.count)}))};});
  assert.equal(facts.points,135562);assert.equal(facts.heads,21);assert.deepEqual(facts.camera,[-.34,.38]);assert.equal(facts.revision,7);assert.equal(facts.landmarkRevision,1);
  assert.deepEqual(facts.marks.map(m=>m.category),['tentacle','skeleton','tentacle','mouth']);assert.ok(facts.marks.every(m=>m.ownsVertex));report.model=facts;
  assert.equal((await sample(3,{wave:5.99})).length,0);assert.equal((await sample(0)).length,0);
  const slots=await page.evaluate(()=>dotmodels.anatomy.timeline);report.tags=[];
  for(const slot of slots){
   let rows=await sample(slot.start+.38);assert.equal(rows.length,1);assert.equal(rows[0].index,slot.index);assert.ok(rows[0].text.length>0&&rows[0].text.length<rows[0].name.length);assert.ok(rows[0].opacity>0&&rows[0].opacity<1);
   rows=await sample(slot.start+slot.eraseAt-.25);assert.equal(rows.length,1);let row=rows[0];assert.equal(row.text,row.name);assert.ok(row.inBounds);if(!viewer)assert.equal(row.overlap,false);
   assert.ok(Math.hypot(...row.anchor.map((v,i)=>v-row.projected[i]))<.002);assert.equal(row.color,'rgb('+row.expected.join(',')+')');assert.equal(row.dotColor,row.labelColor);assert.equal(row.leaderColor,row.labelColor);
   await page.screenshot({path:path.join(out,`tag-${slot.index+1}.png`)});report.tags.push(row);
   rows=await sample(slot.start+slot.eraseAt+.4);assert.equal(rows.length,1);assert.ok(rows[0].opacity<1&&rows[0].opacity>0);assert.ok(rows[0].text.length<rows[0].name.length);
   assert.equal((await sample(slot.start+slot.duration+.2)).length,0);
  }
  assert.equal((await sample(await page.evaluate(()=>dotmodels.anatomy.tourDuration+1))).length,0);
  // Same vertex moves with the tentacle; the skeleton stays fixed. Check the
  // anchor coordinates and colors independently from the animation clock.
  report.motion=[];
  for(const slot of slots){const poses=[];for(const motion of [0,6,12,18]){const rows=await sample(slot.start+slot.eraseAt-.25,{color:12,motion});assert.equal(rows.length,1);assert.ok(Math.hypot(...rows[0].anchor.map((v,i)=>v-rows[0].projected[i]))<.002);poses.push(rows[0].anchor);}if(slot.index===1||slot.index===3)assert.equal(new Set(poses.map(JSON.stringify)).size,1);else assert.ok(new Set(poses.map(JSON.stringify)).size>1);report.motion.push(poses);}
  report.color=[];for(const color of [0,3.5,12]){const [row]=await sample(slots[0].start+slots[0].eraseAt-.25,{color,motion:4.4});report.color.push(row.color);}assert.equal(report.color[0],'rgb(255,255,255)');assert.notEqual(report.color[0],report.color[2]);
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(800);
  for(const slot of slots){const [row,...extra]=await sample(slot.start+slot.eraseAt-.25);assert.ok(row&&row.inBounds);assert.equal(extra.length,0);if(!viewer)assert.equal(row.overlap,false);await page.screenshot({path:path.join(out,`mobile-tag-${slot.index+1}.png`),fullPage:viewer});}report.mobile=true;
  await page.evaluate(()=>dotmodels.replay());await settle();assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length),0);report.replay=true;
  assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.getElementById('scene').getContext('webgl2').getError()),0);report.errors=errors;report.passed=true;
  fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');console.log((viewer?'Viewer':'Site')+': four accurate colored anchors, sequential typing/fade, motion tracking and desktop/mobile passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
