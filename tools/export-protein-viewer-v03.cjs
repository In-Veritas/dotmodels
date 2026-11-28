'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'exports/linkedin-viewer-v03');
const source=process.env.PROTEIN_SOURCE||'/home/veritas/protein-dotmodels',url=process.env.PROTEIN_URL||'http://127.0.0.1:8082/';
const preview=process.argv.includes('--preview'),fps=60,duration=30,total=fps*duration;
const width=1080,height=1080,errors=[],states=[];fs.mkdirSync(out,{recursive:true});
const captureFile=path.join(out,`protein-viewer-capture-${process.pid}.mp4`);
const lock=path.join(out,'.capture.lock');
const lockFd=fs.openSync(lock,'wx');fs.writeFileSync(lockFd,String(process.pid));fs.closeSync(lockFd);
process.on('exit',()=>{try{fs.unlinkSync(lock);}catch{}});
const logFile=path.join(out,preview?'preview.log':'capture.log');fs.writeFileSync(logFile,'');
for(const level of ['log','error']){const original=console[level];console[level]=(...args)=>{fs.appendFileSync(logFile,args.map(v=>v instanceof Error?v.stack:String(v)).join(' ')+'\n');original(...args);};}
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const files=['src/viewer.js','src/app.js','src/structure.js','src/interactions.js','src/geometry.js','src/aromatic.js','src/inspection.js','samples/1EVE.cif','samples/1D3Z.cif'];
const sourceHashes=Object.fromEntries(files.map(p=>[p,hash(path.join(source,p))]));
const command=(cmd,args)=>{const r=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:4e6});if(r.status!==0)throw Error(r.stderr||r.stdout);return r.stdout;};
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization']});
 let encoder,encoderDone,encoderLog='',framesWritten=0;
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
   window.__movieTime=0;let id=0;const callbacks=new Map();
   window.requestAnimationFrame=fn=>{callbacks.set(++id,fn);return id;};
   window.cancelAnimationFrame=key=>callbacks.delete(key);
   Object.defineProperty(performance,'now',{value:()=>window.__movieTime});
 });
 await page.route('**/src/viewer.js',async route=>{
   const response=await route.fetch();let code=await response.text();
   code=code.replace('const REVEAL_DURATION=4.8,COLOR_DURATION=3.6,COLOR_DELAY=.25;', 'const REVEAL_DURATION=2.4,COLOR_DURATION=1.4,COLOR_DELAY=.15;');
   const needle=' return {setStructure,setOptions,setInteractions,selectAtom,focusAtom,resetView,replayReveal,finishReveal,exportPNG,destroy,projectAtom,';
   assert.ok(code.includes(needle),'Capture hook matches the reviewed viewer');
   code=code.replace(needle,` window.__movieControl={
     camera:()=>({yaw,pitch,zoom,distance,target:[...target]}),
     project:p=>project(p),
     setCamera:p=>{if(p.yaw!==undefined)yaw=p.yaw;if(p.pitch!==undefined)pitch=p.pitch;if(p.zoom!==undefined)zoom=p.zoom;if(p.distance!==undefined)distance=p.distance;if(p.target)target=[...p.target];pickDirty=true;},
     draw:(t,phase=t)=>{window.__movieTime=t*1000;elapsed=phase;previousTime=null;cancelAnimationFrame(animation);animation=0;draw(t*1000);cancelAnimationFrame(animation);animation=0;}
   };\n`+needle);
   await route.fulfill({response,body:code});
 });
 const events=new Set([4.3,5.3,6.2,7,7.4,10,12.3,14.8,17.4,21,24,25.2,26.4].map(t=>Math.round(t*fps)));
 const proofs=new Map([[.42,'00-typing'],[1.3,'01-reveal'],[3.2,'02-color'],[4.8,'03-water-hidden'],[5.8,'04-ligands-hidden'],[6.6,'05-ligands-restored'],[9,'06-pocket'],[11.5,'07-pi-trp84'],[13.8,'08-pi-trp279'],[15.9,'09-water-contact'],[19.8,'10-bfactors'],[22.5,'11-backbone'],[25,'12-nmr1'],[26,'13-nmr5'],[27.4,'14-nmr10'],[29.5,'15-outro']].map(([t,name])=>[Math.round(t*fps),name]));
 try{
   await page.goto(url);await page.waitForFunction(()=>window.proteinApp?.state.ready&&!proteinApp.state.busy&&!proteinApp.viewer.debug.building,{},{timeout:45000,polling:50});
   await page.addScriptTag({path:path.join(__dirname,'protein-viewer-film-v03.js')});
   const setup=await page.evaluate(()=>movieScene.prepare());
   await page.waitForFunction(()=>!proteinApp.state.busy&&!proteinApp.viewer.debug.building,{},{polling:50});
   await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,180)));
   assert.equal(setup.waterCount,396);assert.equal(setup.piA.source,'geometry');assert.equal(setup.piB.source,'geometry');assert.equal(setup.metadata.resolution,2.5);
   if(!preview){
     encoder=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-vcodec','png','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','medium','-crf','16','-pix_fmt','yuv420p','-threads','2','-movflags','+faststart',captureFile],{stdio:['pipe','ignore','pipe']});
     encoder.stderr.on('data',c=>encoderLog=(encoderLog+c).slice(-10000));
     encoderDone=new Promise((resolve,reject)=>{encoder.on('error',reject);encoder.on('exit',code=>code===0?resolve():reject(Error('ffmpeg '+code+' '+encoderLog)));});encoderDone.catch(()=>{});
   }
   for(let frame=0;frame<total;frame++){
     const t=frame/fps;
     if(events.has(frame)){
       await page.evaluate(time=>{window.__movieTime=time*1000;return movieScene.event(time);},t);
       await page.waitForFunction(()=>!proteinApp.state.busy&&!proteinApp.viewer.debug.building,{},{polling:50});
     }
     if(preview&&!proofs.has(frame)&&!events.has(frame))continue;
     const state=await page.evaluate(time=>movieScene.frame(time),t);
     let png;if(!preview||proofs.has(frame))png=await page.screenshot({type:'png',animations:'allow',caret:'hide',timeout:30000});
     if(proofs.has(frame)){fs.writeFileSync(path.join(out,proofs.get(frame)+'.png'),png);states.push(state);}
     if(!preview){if(!encoder.stdin.write(png))await once(encoder.stdin,'drain');framesWritten++;}
     if(!preview&&frame%(fps*2)===0)console.log(`Captured ${frame}/${total} frames (${t.toFixed(0)}s)`);
   }
   if(encoder){encoder.stdin.end();await encoderDone;}
   assert.deepEqual(errors,[]);assert.ok(states.every(s=>!s.glError));
   assert.ok(states.every(s=>!s.panelsVisible),'No control panels in the film');
   assert.ok(states.some(s=>s.typed.length>0&&s.typed.length<s.caption.length),'Actual character-by-character typing');
   assert.equal(states.find(s=>s.time===4.8).visibleAtoms,setup.atoms-setup.waterCount);
   const hidden=states.find(s=>s.time===5.8),restored=states.find(s=>s.time===6.6);
   assert.equal(restored.visibleAtoms-hidden.visibleAtoms,setup.ligandAtoms);
   assert.ok(states.some(s=>s.pocket&&s.visibleAtoms<1000));
   assert.ok(states.some(s=>s.selected===setup.piA.id&&s.contacts===1));
   assert.ok(states.some(s=>s.selected===setup.piB.id&&s.contacts===1));
   assert.ok(states.some(s=>s.selected===setup.water.id&&s.contacts===1));
   for(const model of ['1','5','10'])assert.ok(states.some(s=>s.id==='1D3Z'&&s.model===model));
   assert.ok(states.some(s=>s.representation==='surface'&&s.colorMode==='bfactor'));

   for(const p of files)assert.equal(hash(path.join(source,p)),sourceHashes[p],'Live source untouched: '+p);
   fs.copyFileSync(path.join(out,'02-color.png'),path.join(out,'poster.png'));
   const report={passed:true,preview,width,height,fps,duration,framesWritten,sourceURL:url,sourceHashes,setup,states,errors,
     capture:'Deterministic real WebGL and DOM capture. Recording-only clock/camera hooks, hidden control panels, faster reveal and short typed captions; molecular data and filters from the actual application, source files unchanged by capture.',
     scientific:'1EVE deposited coordinates, X-ray diffraction 2.50 A. Aromatic contacts are geometry-derived using CCD aromatic rings, plane angles and offsets, not PLIP output. The displayed H-bond is a distance candidate. Per-residue B-factor colors are a displacement/disorder proxy, not RMSF. 1D3Z is solution NMR: selected conformers are not an MD trajectory.'};
   if(!preview){
     command('ffmpeg',['-v','error','-xerror','-i',captureFile,'-f','null','-']);
     fs.renameSync(captureFile,path.join(out,'protein-viewer-linkedin-square60.mp4'));
     report.decodedWithoutErrors=true;
     const info=JSON.parse(command('ffprobe',['-v','quiet','-print_format','json','-show_format','-show_streams',path.join(out,'protein-viewer-linkedin-square60.mp4')]));
     const v=info.streams.find(s=>s.codec_type==='video');assert.equal(v.codec_name,'h264');assert.equal(v.pix_fmt,'yuv420p');assert.equal(v.width,width);assert.equal(v.height,height);assert.equal(v.avg_frame_rate,'60/1');assert.equal(Number(v.nb_frames),total);assert.equal(Number(info.format.duration),duration);
     fs.writeFileSync(path.join(out,'video-metadata.json'),JSON.stringify(info,null,2)+'\n');
   }
   fs.writeFileSync(path.join(out,preview?'preview-verification.json':'verification.json'),JSON.stringify(report,null,2)+'\n');
   console.log(preview?'Storyboard ready.':'Full 1080-square / 60fps video and poster ready.');
 }finally{await browser.close();if(encoder&&!encoder.killed&&encoder.exitCode===null)encoder.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
