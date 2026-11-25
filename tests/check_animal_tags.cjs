'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const site=path.resolve(__dirname,'..'),viewer=true,root=site,out=path.join(viewer?root:site,'previews',viewer?'animal-tags-r27':'r22');fs.mkdirSync(out,{recursive:true});
const ids=['blue','right','humpback','vaquita','orca','emperor-family','pike','clownfish-darwin-pair','whale-shark','euphyllia-glabrescens','corallium-rubrum','pumping-xenia'];
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),errors=[],report={models:{},passed:false};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?species=pike');await page.waitForFunction(()=>window.dotmodels?.state.model&&window.dotmodels.anatomy);
  if(!viewer)await page.evaluate(()=>inVeritas.skipIntro());
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  async function prepare(id){await page.evaluate(async({id,viewer})=>{await dotmodels.select(id);if(viewer)dotmodels.setSwimPlaying(false);else dotmodels.setMotionPaused(true);dotmodels.finishReveal();dotmodels.anatomy.reset(dotmodels.state.model,true);dotmodels.anatomy.pointer=null;}, {id,viewer});await page.waitForTimeout(viewer?50:1200);await settle();}
  async function sample(time,wave=6){await page.evaluate(({time,wave})=>{dotmodels.state.reveal.elapsed=wave;dotmodels.state.reveal.settledElapsed=time;dotmodels.state.swim.elapsed=6+time;dotmodels.render();},{time,wave});await settle();return page.evaluate(()=>{
   const a=dotmodels.anatomy,c=a.canvas.getBoundingClientRect();return a.nodes.filter(n=>getComputedStyle(n.node).display!=='none').map(n=>{const r=n.label.getBoundingClientRect();return {name:n.label.dataset.fullText,text:n.text.textContent,opacity:Number(n.node.style.opacity),box:{x:r.x,y:r.y,width:r.width,height:r.height},canvas:{x:c.x,y:c.y,width:c.width,height:c.height}};});
  });}
  for(const id of ids){
   await prepare(id);assert.equal((await sample(8,5.99)).length,0,id+' no labels during reveal');assert.equal((await sample(0)).length,0);
   const slots=await page.evaluate(()=>dotmodels.anatomy.timeline),seen=[];
   for(const slot of slots){
    let labels=await sample(slot.start+.38);assert.equal(labels.length,1,id+' one entering callout');assert.ok(labels[0].text.length<labels[0].name.length,id+' partial entry '+JSON.stringify(labels));assert.ok(labels[0].opacity>0&&labels[0].opacity<1);
    labels=await sample(slot.start+slot.eraseAt-.2);assert.equal(labels.length,1);assert.equal(labels[0].text,labels[0].name);seen.push(labels[0].name);
    const b=labels[0].box,c=labels[0].canvas;assert.ok(b.x>=c.x&&b.x+b.width<=c.x+c.width+1&&b.y>=c.y&&b.y+b.height<=c.y+c.height,id+' label stays in view');
    if(!viewer){const overlap=await page.evaluate(()=>{const tag=document.querySelector('#annotations .annotation:not([hidden]) .annotation-label').getBoundingClientRect();return ['navigation','wordmark','specimen-link'].some(id=>{const e=document.getElementById(id);if(!e||e.hidden)return false;const r=e.getBoundingClientRect();return tag.left<r.right&&tag.right>r.left&&tag.top<r.bottom&&tag.bottom>r.top;});});assert.equal(overlap,false,id+' label clears navigation and caption');}
    if(id==='pike'&&/jaw|mouth/i.test(labels[0].name))await page.screenshot({path:path.join(out,'pike-one-tag.png')});
    labels=await sample(slot.start+slot.eraseAt+.4);assert.equal(labels.length,1);assert.ok(labels[0].opacity<1&&labels[0].opacity>0);assert.ok(labels[0].text.length<labels[0].name.length);
    assert.equal((await sample(slot.start+slot.duration+.20)).length,0,id+' empty gap between tags');
   }
   assert.equal(new Set(seen).size,slots.length);assert.equal((await sample(await page.evaluate(()=>dotmodels.anatomy.tourDuration+1))).length,0,'Automatic tour ends');
   const error=await page.evaluate(()=>({app:dotmodels.error,gl:document.getElementById('scene').getContext('webgl2').getError()}));assert.deepEqual(error,{app:null,gl:0});report.models[id]={tags:seen,noLabelsDuringWave:true,oneAtATime:true,fadeOut:true};
  }
  await prepare('pike');await sample(0);
  if(viewer){
   await page.evaluate(()=>{const input=document.getElementById('landmarks');input.checked=false;input.dispatchEvent(new Event('change'));});await settle();assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length),0);
   await page.evaluate(()=>{const input=document.getElementById('landmarks');input.checked=true;input.dispatchEvent(new Event('change'));});await settle();assert.equal((await sample(2)).length,1,'Re-enabling landmarks restarts the tour');
  }
  await page.evaluate(()=>{
   const a=dotmodels.anatomy,p=a.projected,t=a.model.triangles;a.automatic=false;
   for(let i=0;i<t.length;i+=3){const x=(p[t[i]*3]+p[t[i+1]*3]+p[t[i+2]*3])/3,y=(p[t[i]*3+1]+p[t[i+1]*3+1]+p[t[i+2]*3+1])/3;if(x>20&&x<a.canvas.clientWidth-20&&y>80&&y<a.canvas.clientHeight-120){a.pointer=[x,y];if(a.hit())break;}}
   a.hovered=true;a.hoverStart=performance.now()/1000-a.timeline[0].start-1.4;dotmodels.render();
  });await settle();assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length),1);
  const before=await page.evaluate(()=>dotmodels.anatomy.nodes.find(n=>!n.node.hidden).text.textContent.length);
  await page.evaluate(()=>document.getElementById('scene').dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'})));await page.waitForTimeout(220);
  const fading=await page.evaluate(()=>dotmodels.anatomy.nodes.filter(n=>!n.node.hidden).map(n=>({chars:n.text.textContent.length,opacity:Number(n.node.style.opacity)})));
  assert.equal(fading.length,1);assert.ok(fading[0].chars<before&&fading[0].opacity<1);await page.waitForTimeout(2200);assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length),0);report.hoverErases=true;
  await page.setViewportSize({width:390,height:844});await prepare('pike');const slots=await page.evaluate(()=>dotmodels.anatomy.timeline);
  for(const slot of slots){const labels=await sample(slot.start+slot.eraseAt-.2);assert.equal(labels.length,1,'Mobile pike tag visible');const b=labels[0].box;assert.ok(b.x>=0&&b.x+b.width<=390);}
  await page.screenshot({path:path.join(out,'pike-mobile.png'),fullPage:viewer});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);report.mobile=true;
  await page.emulateMedia({reducedMotion:'reduce'});await settle();assert.equal(await page.evaluate(()=>dotmodels.anatomy.visible.length<=1),true);report.reducedMotion=true;
  assert.deepEqual(errors,[]);report.errors=errors;report.passed=true;fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');console.log((viewer?'Viewer':'Site')+': all 12 animal/coral tours render first, show one tag, keep text separated and fade out.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
