'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const context={window:{},Float32Array,Float64Array,Uint8Array,Math,NaN};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'swim-motion.js'),'utf8'),context);
const results=[];
for(const id of ['blue','right','humpback']) {
  vm.runInContext(fs.readFileSync(path.join(root,'models/variants/spaced-2',id+'.js'),'utf8'),context);
  const data=context.window.DOTMODELS[id+':spaced-2'], model={...data.meta};
  for(const key of ['positions','normals','triangles','lines']){
    const b=Buffer.from(data[key],'base64'), Type=['triangles','lines'].includes(key)?Uint32Array:Float32Array;
    model[key]=new Type(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  }
  const original=Buffer.from(model.positions.buffer).toString('base64'), rig=new context.window.DotmodelsSwimming(model);
  let minRatio=Infinity,maxRatio=0,headTravel=0,tailMin=Infinity,tailMax=-Infinity;
  let initial;
  const tailVertex=model.parts.find(p=>p.name==='fluke_1').start;
  for(let frame=0;frame<=60;frame++){
    rig.update(frame/60*rig.config.period);
    if(frame===0)initial=Float32Array.from(rig.positions);
    if(frame===60)assert.ok(rig.positions.every((v,i)=>Math.abs(v-initial[i])<1e-5),'A complete cycle closes without a jump');
    assert.ok(rig.positions.every(Number.isFinite));
    for(let i=0;i<rig.normals.length;i+=3)assert.ok(Math.abs(Math.hypot(...rig.normals.subarray(i,i+3))-1)<.001);
    for(let i=0;i<model.lines.length;i+=2){
      const a=model.lines[i]*3,b=model.lines[i+1]*3;
      const old=Math.hypot(...[0,1,2].map(k=>model.positions[a+k]-model.positions[b+k]));
      const now=Math.hypot(...[0,1,2].map(k=>rig.positions[a+k]-rig.positions[b+k]));
      const ratio=now/old;minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);
    }
    headTravel=Math.max(headTravel,Math.abs(rig.positions[1]-model.positions[1]));
    tailMin=Math.min(tailMin,rig.positions[tailVertex*3+1]);tailMax=Math.max(tailMax,rig.positions[tailVertex*3+1]);
  }
  assert.equal(Buffer.from(model.positions.buffer).toString('base64'),original,'Rest coordinates remain unchanged');
  assert.ok(minRatio>.70 && maxRatio<1.30,`Local edge distortion excessive ${id}: ${minRatio}..${maxRatio}`);
  assert.ok(tailMax-tailMin>1 && headTravel<.25,`${id}: tail ${tailMax-tailMin}; head ${headTravel}`);
  results.push({id,period:rig.config.period,minEdgeRatio:minRatio,maxEdgeRatio:maxRatio,headTravel,tailExcursion:tailMax-tailMin});
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(pathToFileURL(path.join(root,'swim.html')).href);
    await page.waitForFunction(()=>window.dotmodels?.state.model && window.dotmodels.state.frames>2);
    for(const id of ['blue','right','humpback']){
      await page.evaluate(async id=>{await dotmodels.select(id);dotmodels.setView('side');dotmodels.setSwimPlaying(false);},id);
      for(const [label,phase] of [['up',.25],['down',.75]]){
        await page.evaluate(phase=>{dotmodels.setSwimPhase(phase);dotmodels.state.faces=true;dotmodels.render();},phase);
        await page.waitForTimeout(120);
        const stats=await page.evaluate(()=>{
          const c=document.getElementById('scene'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);
          let count=0;for(let i=0;i<p.length;i+=4)if(p[i]>30||p[i+1]>70||p[i+2]>75)count++;
          return {count,error:g.getError(),appError:dotmodels.error};
        });
        assert.ok(stats.count>300);assert.equal(stats.error,0);assert.equal(stats.appError,null);
        await page.locator('#scene').screenshot({path:path.join(root,'previews/swimming',id+'-'+label+'.png')});
      }
      await page.evaluate(()=>{dotmodels.state.faces=false;dotmodels.setView('perspective');dotmodels.setSwimPhase(.22);});
      await page.waitForTimeout(100);
      await page.locator('#scene').screenshot({path:path.join(root,'previews/swimming',id+'-points.png')});
    }
    await page.click('#swim-toggle');const before=await page.evaluate(()=>dotmodels.state.swim.elapsed);await page.waitForTimeout(200);assert.ok(await page.evaluate(t=>dotmodels.state.swim.elapsed>t,before));
    await page.click('#swim-toggle');const paused=await page.evaluate(()=>dotmodels.state.swim.elapsed);await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>dotmodels.state.swim.elapsed),paused);
    await page.locator('#swim-phase').fill('50');assert.ok(await page.evaluate(()=>Math.abs(dotmodels.state.swim.elapsed/dotmodels.swim.config.period-.5)<1e-6));
    const yaw=await page.evaluate(()=>dotmodels.state.yaw);await page.locator('#scene').focus();await page.keyboard.press('ArrowLeft');assert.notEqual(await page.evaluate(()=>dotmodels.state.yaw),yaw);
    await page.screenshot({path:path.join(root,'previews/swimming/viewer.png')});
    await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:path.join(root,'previews/swimming/mobile.png'),fullPage:true});
    await page.goto(pathToFileURL(path.join(root,'whales.html')).href);await page.waitForFunction(()=>window.dotmodels?.state.model);await page.evaluate(()=>dotmodels.finishReveal());await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>dotmodels.state.swim.enabled),false);
    const frames=await page.evaluate(()=>dotmodels.state.frames);await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>dotmodels.state.frames),frames,'Static viewer has no permanent animation loop');
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(root,'previews/swimming/verification.json'),JSON.stringify({geometry:results,browser:'Chromium',checks:'three visible species, full cycle continuity, rest data, normals, edge strain, pause/resume/scrub, orbit, mobile overflow, static viewer'},null,2)+'\n');
    console.log(JSON.stringify(results,null,2));console.log('Swimming checks passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
