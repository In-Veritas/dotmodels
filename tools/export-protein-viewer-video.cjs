'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'exports/linkedin-viewer');
const source=process.env.PROTEIN_SOURCE||'/home/veritas/protein-dotmodels',url=process.env.PROTEIN_URL||'http://127.0.0.1:8082/';
const preview=process.argv.includes('--preview'),fps=60,duration=36,total=fps*duration;
const width=1920,height=1080,errors=[],states=[];fs.mkdirSync(out,{recursive:true});
const captureFile=path.join(out,`protein-viewer-capture-${process.pid}.mp4`);
const lock=path.join(out,'.capture.lock');
const lockFd=fs.openSync(lock,'wx');fs.writeFileSync(lockFd,String(process.pid));fs.closeSync(lockFd);
process.on('exit',()=>{try{fs.unlinkSync(lock);}catch{}});
const logFile=path.join(out,preview?'preview.log':'capture.log');fs.writeFileSync(logFile,'');
for(const level of ['log','error']){const original=console[level];console[level]=(...args)=>{fs.appendFileSync(logFile,args.map(v=>v instanceof Error?v.stack:String(v)).join(' ')+'\n');original(...args);};}
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const files=['src/viewer.js','src/app.js','src/structure.js','src/interactions.js','src/geometry.js','samples/1A6M.cif'];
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
   const needle=' return {setStructure,setOptions,setInteractions,selectAtom,focusAtom,resetView,replayReveal,finishReveal,exportPNG,destroy,projectAtom,';
   assert.ok(code.includes(needle),'Capture hook matches the reviewed viewer');
   code=code.replace(needle,` window.__movieControl={
     camera:()=>({yaw,pitch,zoom,distance,target:[...target]}),
     setCamera:p=>{if(p.yaw!==undefined)yaw=p.yaw;if(p.pitch!==undefined)pitch=p.pitch;if(p.zoom!==undefined)zoom=p.zoom;if(p.distance!==undefined)distance=p.distance;if(p.target)target=[...p.target];pickDirty=true;},
     draw:t=>{window.__movieTime=t*1000;elapsed=t;previousTime=null;cancelAnimationFrame(animation);animation=0;draw(t*1000);cancelAnimationFrame(animation);animation=0;}
   };\n`+needle);
   await route.fulfill({response,body:code});
 });
 const events=new Set([8.8,13,18.5,23,24.5,28.5,29.8].map(t=>Math.round(t*fps)));
 const proofs=new Map([[.5,'01-reveal'],[4,'02-monochrome'],[8.7,'03-color'],[11.8,'04-zoom'],[16.8,'05-deposited-contact'],[21,'06-water-contact'],[24.3,'07-water-visible'],[26,'08-water-hidden'],[29,'09-ligands-hidden'],[30.7,'10-ligands-restored'],[35,'11-outro']].map(([t,name])=>[Math.round(t*fps),name]));
 try{
   await page.goto(url);await page.waitForFunction(()=>window.proteinApp?.state.ready&&!proteinApp.state.busy&&!proteinApp.viewer.debug.building,{},{timeout:45000,polling:50});
   await page.addScriptTag({path:path.join(__dirname,'protein-viewer-film-scene.js')});
   const setup=await page.evaluate(()=>movieScene.prepare());
   await page.waitForFunction(()=>!proteinApp.state.busy&&!proteinApp.viewer.debug.building,{},{polling:50});
   await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,180)));
   assert.equal(setup.waterCount,186);assert.equal(setup.metal.source,'deposited');assert.equal(setup.waterContact.source,'distance');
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
   const waterBefore=states.find(s=>Math.abs(s.time-24.3)<.02),waterAfter=states.find(s=>s.time===26);
   assert.equal(waterBefore.visibleAtoms-waterAfter.visibleAtoms,186);
   const hiddenLigands=states.find(s=>s.time===29),restoredLigands=states.find(s=>Math.abs(s.time-30.7)<.02);
   assert.equal(restoredLigands.visibleAtoms-hiddenLigands.visibleAtoms,setup.ligandAtoms);
   assert.ok(states.some(s=>s.selected===setup.metal.id&&s.contacts===1));assert.ok(states.some(s=>s.selected===setup.waterContact.id&&s.contacts===1));
   for(const p of files)assert.equal(hash(path.join(source,p)),sourceHashes[p],'Live source untouched: '+p);
   fs.copyFileSync(path.join(out,'05-deposited-contact.png'),path.join(out,'poster.png'));
   const report={passed:true,preview,width,height,fps,duration,framesWritten,sourceURL:url,sourceHashes,setup,states,errors,
     capture:'Deterministic real WebGL and DOM capture. Recording-only clock/camera hooks and captions; production files unchanged.',
     scientific:'1A6M deposited coordinates. Metal connection deposited; H-bond contact is a distance-derived candidate. Rotation is camera movement, not MD.'};
   if(!preview){
     command('ffmpeg',['-v','error','-xerror','-i',captureFile,'-f','null','-']);
     fs.renameSync(captureFile,path.join(out,'protein-viewer-linkedin-1080p60.mp4'));
     report.decodedWithoutErrors=true;
     const info=JSON.parse(command('ffprobe',['-v','quiet','-print_format','json','-show_format','-show_streams',path.join(out,'protein-viewer-linkedin-1080p60.mp4')]));
     const v=info.streams.find(s=>s.codec_type==='video');assert.equal(v.codec_name,'h264');assert.equal(v.pix_fmt,'yuv420p');assert.equal(v.width,width);assert.equal(v.height,height);assert.equal(v.avg_frame_rate,'60/1');assert.equal(Number(v.nb_frames),total);assert.equal(Number(info.format.duration),duration);
     fs.writeFileSync(path.join(out,'video-metadata.json'),JSON.stringify(info,null,2)+'\n');
   }
   fs.writeFileSync(path.join(out,preview?'preview-verification.json':'verification.json'),JSON.stringify(report,null,2)+'\n');
   console.log(preview?'Storyboard ready.':'Full 1080p60 video and poster ready.');
 }finally{await browser.close();if(encoder&&!encoder.killed&&encoder.exitCode===null)encoder.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
