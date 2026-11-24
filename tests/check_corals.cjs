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
 if(id==='corallium-rubrum')for(const n of polyps)assert.equal(m.parts.filter(p=>p.category==='tentacle'&&p.polypId===n).length,8,'Octocoral crown');
 let min=Infinity,max=0,travel=0,radius=0,first;
 const started=performance.now();
 for(let f=0;f<=96;f++){
  rig.update(f/96*rig.config.period);if(!f)first=rig.positions.slice();assert.equal(rig.update(f/96*rig.config.period),false);
  for(let i=0;i<rig.positions.length;i+=3){
   assert.ok(rig.positions.subarray(i,i+3).every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...rig.normals.subarray(i,i+3))-1)<1e-5);
   radius=Math.max(radius,Math.hypot(...rig.positions.subarray(i,i+3)));travel=Math.max(travel,Math.hypot(rig.positions[i]-first[i],rig.positions[i+1]-first[i+1],rig.positions[i+2]-first[i+2]));
  }
  for(const i of skeleton)for(let k=0;k<3;k++)assert.equal(rig.positions[i+k],src[i+k],'Rigid calcified skeleton');
  for(const[a,b,length]of edges){const ratio=Math.hypot(rig.positions[a]-rig.positions[b],rig.positions[a+1]-rig.positions[b+1],rig.positions[a+2]-rig.positions[b+2])/length;min=Math.min(min,ratio);max=Math.max(max,ratio);}
 }
 assert.ok(min>.72&&max<1.28,`Distortion ${id}: ${min}..${max}`);assert.ok(travel>(id==='euphyllia-glabrescens'?.3:.04));assert.ok(radius<rig.framingRadius);
 assert.ok(rig.positions.every((v,i)=>Math.abs(v-first[i])<1e-6),'Continuous loop closure');assert.deepEqual(m.positions,src);assert.deepEqual(m.normals,normals);
 report.models.push({id,points:m.pointCount,triangles:m.triangleCount,polyps:polyps.size,period:rig.config.period,phases:97,minEdgeRatio:min,maxEdgeRatio:max,maxTravel:travel,maxRadius:radius,framingRadius:rig.framingRadius,rigAndChecksMs:(performance.now()-started)/97});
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
