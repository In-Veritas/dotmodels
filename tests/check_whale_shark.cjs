'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/whale-shark');fs.mkdirSync(out,{recursive:true});
const data=JSON.parse(fs.readFileSync(path.join(root,'models/experiments/whale-shark/whale-shark.json'))),m={...data.meta};
for(const k of ['positions','normals','colors','sizes','triangles','lines'])m[k]=new (['triangles','lines'].includes(k)?Uint32Array:Float32Array)(data[k]);
const context={window:{},Math,Float32Array,Float64Array,Int16Array};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'whale-shark-motion.js'),'utf8'),context);
const rig=new context.window.DotmodelsWhaleSharkMotion(m),source=m.positions.slice(),edges=[];
for(let i=0;i<m.lines.length;i+=2){const a=m.lines[i]*3,b=m.lines[i+1]*3;edges.push([a,b,Math.hypot(m.positions[a]-m.positions[b],m.positions[a+1]-m.positions[b+1],m.positions[a+2]-m.positions[b+2])]);}
let min=Infinity,max=0,radius=0,movement=0,first;
for(let f=0;f<=120;f++){
 rig.update(f/120*rig.config.period);if(!f)first=rig.positions.slice();
 for(let i=0;i<rig.positions.length;i+=3){assert.ok(rig.positions.subarray(i,i+3).every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...rig.normals.subarray(i,i+3))-1)<1e-5);radius=Math.max(radius,Math.hypot(...rig.positions.subarray(i,i+3)));movement=Math.max(movement,Math.hypot(rig.positions[i]-first[i],rig.positions[i+1]-first[i+1],rig.positions[i+2]-first[i+2]));}
 for(const [a,b,length]of edges)if(length>1e-8){const ratio=Math.hypot(rig.positions[a]-rig.positions[b],rig.positions[a+1]-rig.positions[b+1],rig.positions[a+2]-rig.positions[b+2])/length;min=Math.min(min,ratio);max=Math.max(max,ratio);}
}
assert.ok(min>.72&&max<1.28,'Mesh deformation distortion '+min+' / '+max);
assert.ok(rig.positions.every((v,i)=>Math.abs(v-first[i])<1e-6),'Cycle closes exactly');assert.deepEqual(m.positions,source);
assert.ok(radius<rig.framingRadius);assert.ok(movement>.5);assert.equal(m.landmarks.length,4);assert.equal(m.eyes.length,2);
assert.ok(m.colors.every((v,i)=>Math.abs(v-m.colors[i-i%3])<1e-7));
const report={points:m.pointCount,triangles:m.triangleCount,period:rig.config.period,minEdgeRatio:min,maxEdgeRatio:max,maxRadius:radius,framingRadius:rig.framingRadius,maxTravel:movement,passed:true};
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
