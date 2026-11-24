'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/new-fish-protein');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization']});
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],results=[];
  page.on('pageerror',e=>errors.push(e.message));
  try {
    for(const id of process.argv.length>2?process.argv.slice(2):['emperor-family','pike','clownfish-darwin-pair']){
      await page.goto(pathToFileURL(path.join(root,'collection-render.html')).href+'?species='+id);
      await page.waitForFunction(id=>window.dotmodels?.state.model?.id===id,id);
      await page.evaluate(()=>{dotmodels.finishReveal();dotmodels.setSwimPlaying(false);dotmodels.setSwimPhase(0);dotmodels.state.size=2.2;dotmodels.state.opacity=.9;});
      for(const view of ['side','perspective']){
        await page.evaluate(view=>{dotmodels.setView(view);dotmodels.state.landmarks=false;dotmodels.state.faces=false;dotmodels.render();},view);
        await page.waitForTimeout(120);
        const data=await page.evaluate(()=>document.getElementById('scene').toDataURL('image/png'));
        fs.writeFileSync(path.join(out,id+'-'+view+'.png'),Buffer.from(data.split(',')[1],'base64'));
      }
      await page.evaluate(()=>{dotmodels.state.faces=true;dotmodels.render();});await page.waitForTimeout(100);
      const data=await page.evaluate(()=>document.getElementById('scene').toDataURL('image/png'));
      fs.writeFileSync(path.join(out,id+'-faces.png'),Buffer.from(data.split(',')[1],'base64'));
      for (const faces of [false,true]) {
        await page.evaluate(faces=>{dotmodels.setView('head');dotmodels.state.landmarks=false;dotmodels.state.faces=faces;dotmodels.render();},faces);
        await page.waitForTimeout(120);
        const head=await page.evaluate(()=>document.getElementById('scene').toDataURL('image/png'));
        fs.writeFileSync(path.join(out,id+(faces?'-head-faces.png':'-head.png')),Buffer.from(head.split(',')[1],'base64'));
      }
      if(['emperor-family','pike','clownfish-darwin-pair'].includes(id)) {
        for(const phase of [0,.22,.255,.5,.75,.99]) {
          await page.evaluate(phase=>{dotmodels.setView('perspective');dotmodels.setSwimPhase(phase);dotmodels.state.faces=false;dotmodels.state.landmarks=false;dotmodels.render();},phase);
          await page.waitForTimeout(70);
          const pose=await page.evaluate(()=>document.getElementById('scene').toDataURL('image/png'));
          fs.writeFileSync(path.join(out,`${id}-phase-${phase}.png`),Buffer.from(pose.split(',')[1],'base64'));
        }
        if(id==='emperor-family') {
          await page.evaluate(()=>{dotmodels.setSwimPhase(.2);dotmodels.state.landmarks=true;dotmodels.render();});
          await page.waitForTimeout(70);await page.screenshot({path:path.join(out,'emperor-family-labels.png')});
        }
      }
      const result=await page.evaluate(()=>{
        const c=document.getElementById('scene'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);
        let count=0;for(let i=0;i<p.length;i+=4)if(p[i]>40||p[i+1]>60||p[i+2]>80)count++;
        return {id:dotmodels.state.model.id,points:dotmodels.state.model.pointCount,triangles:dotmodels.state.model.triangleCount,size:dotmodels.state.size,opacity:dotmodels.state.opacity,pixels:count,error:g.getError(),appError:dotmodels.error};
      });
      assert.equal(result.error,0);assert.equal(result.appError,null);assert.ok(result.pixels>1000);results.push(result);
    }
    assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({results,errors,passed:true},null,2)+'\n');console.log(JSON.stringify(results,null,2));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
