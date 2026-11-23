'use strict';
// Focused anatomy / animation integration QA for the new mammal meshes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/new-mammals');
fs.mkdirSync(out,{recursive:true});
const ids=process.argv.slice(2).length?process.argv.slice(2):['vaquita','orca'];
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization']});
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],results={};
  page.on('pageerror',e=>errors.push(e.message));
  try{
    for(const id of ids){
      await page.goto(pathToFileURL(path.join(root,'collection-render.html')).href+'?species='+id);
      await page.waitForFunction(()=>window.dotmodels?.state.model || window.dotmodels?.error);
      assert.equal(await page.evaluate(()=>dotmodels.error),null);
      await page.evaluate(()=>{dotmodels.finishReveal();dotmodels.setSwimPlaying(false);});
      const spec=JSON.parse(fs.readFileSync(path.join(root,'models/experiments',id,id+'.json'),'utf8'));
      assert.ok(spec.colors.every((v,i)=>v===spec.colors[i-i%3]),`${id} stores equal RGB components`);
      results[id]={points:spec.meta.pointCount,triangles:spec.meta.triangleCount,views:{}};
      for(const [label,view,faces,phase] of [['side','side',false,0],['top','top',false,0],['perspective','perspective',false,0],['surface','perspective',true,0],['side-surface','side',true,0],['motion-a','perspective',false,.25],['motion-b','perspective',false,.75]]){
        await page.evaluate(({view,faces,phase})=>{dotmodels.setView(view);dotmodels.state.faces=faces;dotmodels.setSwimPhase(phase);dotmodels.render();},{view,faces,phase});
        await page.waitForTimeout(140);
        const record=await page.evaluate(()=>{
          const c=document.getElementById('scene'),g=c.getContext('webgl2'),a=new Uint8Array(c.width*c.height*4);
          g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,a);
          let visible=0,maxChroma=0;for(let i=0;i<a.length;i+=4){if(a[i]>40||a[i+1]>70||a[i+2]>80)visible++;maxChroma=Math.max(maxChroma,Math.abs(a[i]-a[i+1]),Math.abs(a[i+1]-a[i+2]));}
          return {visible,maxChroma,error:g.getError(),image:c.toDataURL()};
        });
        assert.ok(record.visible>700,`${id}/${label} has visible mesh pixels`);assert.equal(record.error,0);
        assert.ok(record.maxChroma<=1,`${id}/${label} framebuffer is monochrome`);
        fs.writeFileSync(path.join(out,id+'-'+label+'.png'),Buffer.from(record.image.split(',')[1],'base64'));
        results[id].views[label]={visible:record.visible,maxChroma:record.maxChroma,error:record.error};
      }
      if(id==='vaquita'){
        for(const faces of [false,true]){
          await page.evaluate(faces=>{
            const d=dotmodels;d.setView('side');d.state.zoom=2.7;d.state.pan=[-2.8,0,0];d.state.faces=faces;d.setSwimPhase(0);d.render();
          },faces);
          await page.waitForTimeout(140);
          const image=await page.evaluate(()=>document.getElementById('scene').toDataURL());
          fs.writeFileSync(path.join(out,id+'-eye-detail'+(faces?'-surface':'')+'.png'),Buffer.from(image.split(',')[1],'base64'));
        }
      }
      const motion=await page.evaluate(()=>{
        const d=dotmodels,source=Array.from(d.state.model.positions),first=Array.from(d.swim.positions);
        d.swim.update(d.swim.config.period*.5);const second=Array.from(d.swim.positions);
        return {kind:d.swim.config.kind,period:d.swim.config.period,restIntact:source.every((v,i)=>v===d.state.model.positions[i]),moved:first.some((v,i)=>Math.abs(v-second[i])>.01)};
      });
      assert.ok(motion.restIntact&&motion.moved);results[id].motion=motion;
    }
    assert.deepEqual(errors,[]);results.errors=errors;results.passed=true;
    fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(results,null,2)+'\n');
    console.log(JSON.stringify(results,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
