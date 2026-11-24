'use strict';
// Isolated social export: the approved model, motion and main viewer stay intact.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {chromium}=require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'exports/linkedin-protein'),source=path.join(out,'source');
const preview=process.argv.includes('--preview'),fps=60,duration=20,frames=fps*duration;
fs.mkdirSync(source,{recursive:true});
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const tracked=['models/experiments/insulin/insulin.js','models/experiments/insulin/insulin.json','models/experiments/insulin/source/1MSO.pdb','new-model-motion.js','collection-viewer.js'];
const hashes=Object.fromEntries(tracked.map(file=>[file,hash(path.join(root,file))]));
let renderer=fs.readFileSync(path.join(root,'collection-viewer.js'),'utf8');
function patch(before,after){assert.ok(renderer.includes(before),`Export patch no longer matches: ${before.slice(0,75)}`);renderer=renderer.replace(before,after);}
patch('if (composition && state.model) return fittedCoverCamera(aspect);','// Social export uses the stable full-rotation molecular camera.');
patch('const initialSpecies = species.includes(initial.get("species")) ? initial.get("species") : "blue";', 'const initialSpecies = "insulin";');
patch('uniform float revealTime, revealDuration;', 'uniform float revealTime, revealDuration, colorScan;');
patch('ink = vec3(.14 + pow(tone,.9)*light*.82 + .04*rim);', `
      float colored = 1. - smoothstep(colorScan-.015,colorScan+.015,gl_Position.x/gl_Position.w);
      vec3 neutral = vec3(.9*(.72+.28*light));
      vec3 hue = clamp(color*(.84+.16*light)+vec3(.015*rim),0.,1.);
      ink = mix(neutral,hue,colored);`);
patch('"showBack", "revealTime", "revealDuration"', '"showBack", "revealTime", "revealDuration", "colorScan"');
patch('    return uniforms;', '    gl.uniform1f(uniforms.colorScan,window.linkedinScan ?? -1.2);\n    return uniforms;');
patch('gl.bufferData(gl.ARRAY_BUFFER, model[name], location<2 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);','gl.bufferData(gl.ARRAY_BUFFER, name === "colors" ? window.linkedinColors(model) : model[name], location<2 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);');
patch('lettering.draw(state.model, state.reveal, rect.width, rect.height, dpr, .15, TYPE_INTERVAL, composition?.lettering', 'if (!composition?.hideLettering) lettering.draw(state.model, state.reveal, rect.width, rect.height, dpr, .15, TYPE_INTERVAL, composition?.lettering');
patch('  api.ready=document.fonts.load', `
  api.exportDraw=draw;
  api.exportProject=index=>{
    const p=[...api.swim.positions.subarray(index*3,index*3+3),1];
    const q=[0,1,2,3].map(r=>p.reduce((sum,v,c)=>sum+v*lastMatrix[c*4+r],0));
    const a=composition.modelArea;
    return {x:a.x+(q[0]/q[3]+1)*a.width/2,y:a.y+(1-q[1]/q[3])*a.height/2,z:q[2]/q[3]};
  };
  api.ready=document.fonts.load`);
fs.writeFileSync(path.join(source,'renderer.snapshot.js'),renderer);
fs.copyFileSync(path.join(root,'new-model-motion.js'),path.join(source,'motion.snapshot.js'));
fs.writeFileSync(path.join(out,'index.html'),`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<base href="../../"><title>Insulin — LinkedIn export</title>
<style>@font-face{font-family:PlexMono;src:url('assets/fonts/IBMPlexMono-Regular.ttf')}*{box-sizing:border-box}html,body{margin:0;background:#000}#viewport{position:absolute;width:1080px;height:1080px}#scene,#output{position:absolute;inset:0;width:1080px;height:1080px}#scene{visibility:hidden}#annotations,#loading,#error{display:none}</style>
<script src="exports/linkedin-protein/source/composition.js"></script>
<script src="scene-lettering.js" defer></script>
<script src="protein-motion.js" defer></script>
<script src="protein-presentation.js" defer></script>
<script src="scene-drift.js" defer></script>
<script src="exports/linkedin-protein/source/motion.snapshot.js" defer></script>
<script src="exports/linkedin-protein/source/renderer.snapshot.js" defer></script>
<script src="exports/linkedin-protein/source/presentation.js" defer></script>
</head><body><div id="viewport"><canvas id="scene"></canvas><div id="annotations"></div><div id="loading"></div><div id="error" hidden></div></div><canvas id="output" width="1080" height="1080"></canvas></body></html>`);
for(const file of ['composition.js','presentation.js'])fs.copyFileSync(path.join(root,'tools/linkedin-protein',file),path.join(source,file));
function command(binary,args){const r=spawnSync(binary,args,{encoding:'utf8',maxBuffer:2e6});if(r.status!==0)throw new Error(r.stderr||r.stdout);return r.stdout;}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization']});
 const page=await browser.newPage({viewport:{width:1080,height:1080},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const framing=[],annotations=[];
 const checkFrame=async time=>{
  const b=await page.evaluate(()=>{
   const c=document.getElementById('scene'),g=c.getContext('webgl2'),a=new Uint8Array(c.width*c.height*4);
   g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,a);
   let minX=c.width,maxX=0,minY=c.height,maxY=0,count=0,colored=0,coloredLeft=0,coloredRight=0;
   const split=DOTMODELS_COMPOSITION.modelArea.x+(linkedinScan+1)*DOTMODELS_COMPOSITION.modelArea.width/2;
   for(let i=0;i<a.length;i+=4)if(Math.max(a[i],a[i+1],a[i+2])>35){
    const x=i/4%c.width,y=c.height-1-Math.floor(i/4/c.width);count++;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    if(Math.max(a[i],a[i+1],a[i+2])-Math.min(a[i],a[i+1],a[i+2])>20){colored++;if(x<split)coloredLeft++;else if(x>split+10)coloredRight++;}
   }
   return {minX,maxX,minY,maxY,count,colored,coloredLeft,coloredRight,state:exportState};
  });
  assert.ok(b.count>1000&&b.minX>55&&b.maxX<1025&&b.minY>180&&b.maxY<900,JSON.stringify(b));
  if(time<2)assert.equal(b.colored,0,'Opening is monochrome');
  if(time>6)assert.ok(b.colored>1000,'Full color after scan');
  if(time>2&&time<5.8)assert.equal(b.coloredRight,0,'Scan leaves color only to its left');
  assert.ok(b.state.labels.length<=4);
  for(const label of b.state.labels){assert.ok(label.anchor.x>54&&label.anchor.x<1026&&label.anchor.y>180&&label.anchor.y<900);annotations.push({time,...label});}
  framing.push({time,...b});
 };
 const save=async(time,file)=>{const uri=await page.evaluate(t=>exportFrame(t),time);fs.writeFileSync(file,Buffer.from(uri.split(',')[1],'base64'));};
 let frameDir;
 try{
  await page.goto(pathToFileURL(path.join(out,'index.html')).href+'?species=insulin&capture=1');
  await page.waitForFunction(()=>window.exportReady,{timeout:30000});
  for(const [i,t] of [1,3.9,6.35,8,12.5,17.5,19.8].entries()){await save(t,path.join(out,`proof-${i}.png`));await checkFrame(t);}
  assert.ok(annotations.some(label=>label.chars>0&&label.chars<label.name.length),'Partial typewriter labels');
  assert.equal(new Set(annotations.map(label=>label.name)).size,6,'Every molecular label shown');
  fs.copyFileSync(path.join(out,'proof-3.png'),path.join(out,'insulin-poster.png'));
  const geometry=await page.evaluate(()=>({points:dotmodels.state.model.pointCount,triangles:dotmodels.state.model.triangleCount,period:dotmodels.swim.config.period,webglError:document.getElementById('scene').getContext('webgl2').getError()}));
  assert.equal(geometry.webglError,0);assert.deepEqual(errors,[]);
  if(!preview){
   frameDir=fs.mkdtempSync('/tmp/dotmodels-linkedin-frames-');
   for(let i=0;i<frames;i++){
    await save(i/fps,path.join(frameDir,`frame-${String(i).padStart(4,'0')}.png`));
    if(i%60===0)await checkFrame(i/fps);
    if(i%60===0)console.log(`Frames ${i}/${frames}`);
   }
  }
  fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({preview,geometry,errors,framing,sourceHashes:hashes,fps,duration,frameCount:preview?7:frames,modelTimeScale:28/duration,annotations,palette:JSON.parse(await page.evaluate(()=>JSON.stringify(linkedinPalette)))},null,2)+'\n');
 }finally{await browser.close();}
 for(const file of tracked.filter(file=>file.startsWith('models/')))assert.equal(hash(path.join(root,file)),hashes[file],`Approved source unchanged: ${file}`);
 if(!preview){
  command('ffmpeg',['-y','-v','error','-framerate',String(fps),'-i',path.join(frameDir,'frame-%04d.png'),'-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-threads','2','-movflags','+faststart',path.join(out,'insulin-dotmodels-linkedin.mp4')]);
  command('ffmpeg',['-y','-v','error','-i',path.join(out,'insulin-dotmodels-linkedin.mp4'),'-filter_complex','fps=20,scale=720:720:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle','-loop','0','-threads','2',path.join(out,'insulin-preview.gif')]);
  const probe=JSON.parse(command('ffprobe',['-v','quiet','-print_format','json','-show_format','-show_streams',path.join(out,'insulin-dotmodels-linkedin.mp4')]));
  assert.equal(probe.streams[0].codec_name,'h264');assert.equal(probe.streams[0].pix_fmt,'yuv420p');assert.equal(probe.streams[0].width,1080);assert.equal(probe.streams[0].height,1080);
  assert.equal(probe.streams[0].r_frame_rate,'60/1');assert.equal(Number(probe.streams[0].nb_frames),frames);
  assert.ok(Math.abs(Number(probe.format.duration)-duration)<.01);fs.writeFileSync(path.join(out,'video-metadata.json'),JSON.stringify(probe,null,2)+'\n');
 }
 console.log(preview?'Seven proof frames and poster ready.':'MP4, GIF, poster and metadata ready.');
})().catch(error=>{console.error(error);process.exitCode=1;});
