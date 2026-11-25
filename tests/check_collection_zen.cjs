/* Native Gecko regression: populated buffers must actually draw visible pixels.
 * Node 22+; uses WebDriver BiDi directly and an isolated, temporary Zen profile.
 * ZEN_BINARY=/path/to/zen node tests/check_zen_browser.cjs
 * --connect=ws://127.0.0.1:PORT/session reuses an isolated test browser.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const argument = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const root = path.resolve(argument('root') || path.join(__dirname, '..'));
const out = argument('out') || path.join(root,'previews/collection');
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const pixelProbe = `(() => {
  const canvas = document.getElementById('scene'), gl = canvas.getContext('webgl2');
  const pixels = new Uint8Array(canvas.width * canvas.height * 4);
  gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const title = window.dotmodels.lettering.frame.bounds, scale = canvas.width/canvas.clientWidth;
  let visible = 0, minX = canvas.width, maxX = -1, titlePixels = 0, colored = 0, minY=canvas.height, maxY=-1;
  for (let i = 0; i < pixels.length; i += 4) {
    if(Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2])>1)colored++;
    if (pixels[i] > 20 || pixels[i + 1] > 40 || pixels[i + 2] > 50) {
      const x = (i/4)%canvas.width, y = canvas.height-1-Math.floor(i/4/canvas.width);
      if(x>=title.x*scale && x<(title.x+title.width)*scale && y>=title.y*scale && y<(title.y+title.height)*scale) {titlePixels++;continue;}
      visible++;
      minX = Math.min(minX,x); maxX = Math.max(maxX,x); minY=Math.min(minY,y); maxY=Math.max(maxY,y);
    }
  }
  return { visible, minX, maxX, minY, maxY, titlePixels, colored, error: gl.getError(), appError: window.dotmodels.error };
})()`;
(async () => {
  let child, profile, ws, context, endpoint = argument('connect');
  const jobs = new Map(), errors = [];
  let serial = 0, send;
  try {
    if (!endpoint) {
      profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dotmodels-zen-profile-'));
      const binary = process.env.ZEN_BINARY || '/home/veritas/.tarball-installations/zen/zen';
      child = spawn(binary, ['--no-remote', '--profile', profile, '--headless', '--remote-debugging-port', '0', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
      endpoint = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Zen did not expose its test endpoint')), 20000);
        let log = '';
        const onData = data => {
          log = (log + data.toString()).slice(-12000);
          const match = log.match(/WebDriver BiDi listening on (ws:\/\/127\.0\.0\.1:\d+)/);
          if (match) { clearTimeout(timer); resolve(match[1] + '/session'); }
        };
        child.stderr.on('data', onData); child.stdout.on('data', onData);
        child.once('error', error => { clearTimeout(timer); reject(error); });
        child.once('exit', code => { clearTimeout(timer); reject(new Error(`Zen exited (${code}): ${log}`)); });
      });
    }
    ws = new WebSocket(endpoint);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Zen WebSocket connection timed out')), 10000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('Cannot connect to the isolated Zen test browser')); };
    });
    ws.onmessage = event => {
      const message = JSON.parse(event.data), job = jobs.get(message.id);
      if (job) {
        clearTimeout(job.timer); jobs.delete(message.id);
        if (message.type === 'error') job.reject(new Error(JSON.stringify(message)));
        else job.resolve(message.result);
      } else if (message.method === 'log.entryAdded' && message.params.level === 'error') {
        errors.push(message.params.text);
      }
    };
    send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++serial;
      const timer = setTimeout(() => { jobs.delete(id); reject(new Error(`BiDi timeout: ${method}`)); }, 20000);
      jobs.set(id, { resolve, reject, timer }); ws.send(JSON.stringify({ id, method, params }));
    });
    const session = await send('session.new', { capabilities: { alwaysMatch: {} } });
    console.log(`Testing ${session.capabilities.browserName} ${session.capabilities.browserVersion}, native WebGL, ${argument('url') || 'file://'} public entry`);
    await send('session.subscribe', { events: ['log.entryAdded'] });
    ({ context } = await send('browsingContext.create', { type: 'tab' }));
    await send('browsingContext.setViewport', { context, viewport: { width: 1600, height: 1000 }, devicePixelRatio: 1 });
    const evaluate = async expression => {
      const result = await send('script.evaluate', { expression: `(async () => JSON.stringify(await (${expression})))()`, target: { context }, awaitPromise: true });
      assert.equal(result.type, 'success', JSON.stringify(result));
      return JSON.parse(result.result.value);
    };
    const settle = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
    const screenshot = async name => {
      const result = await send('browsingContext.captureScreenshot', { context });
      fs.writeFileSync(path.join(out, name), Buffer.from(result.data, 'base64'));
    };
    const visible = async () => {
      await settle();
      const stats = await evaluate(pixelProbe);
      assert.equal(stats.error, 0); assert.equal(stats.appError, null);if(await evaluate('Boolean(dotmodels.presentation?.model && dotmodels.presentation.frame.progress>0 || dotmodels.coral?.model && dotmodels.coral.progress(dotmodels.state.reveal.componentElapsed)>0)'))assert.ok(stats.colored>50,'Protein or coral colors are visible');else assert.equal(stats.colored,0,'Animal pixels stay neutral');
      assert.ok(stats.visible > 100, `Blank model despite no WebGL error: ${JSON.stringify(stats)}`);
      return stats.visible;
    };
    await send('browsingContext.navigate', { context, url: argument('url') || pathToFileURL(path.join(root, 'index.html')).href, wait: 'complete' });
    for (let i=0;i<50;i++) { if(await evaluate('Boolean(window.dotmodels?.state.model && window.dotmodels.state.frames)'))break; await sleep(100); }
    const results={browser:session.capabilities.browserName,version:session.capabilities.browserVersion,models:{}};
    for (const id of (argument('models')?.split(',') || ['blue','right','humpback','vaquita','orca','emperor-family','pike','clownfish-darwin-pair','insulin','human-myoglobin','whale-myoglobin','rvfv-nucleoprotein','hantaan-gn','whale-shark','euphyllia-glabrescens','corallium-rubrum','pumping-xenia'])) {
      await evaluate(`(async()=>{await dotmodels.select(${JSON.stringify(id)});dotmodels.setView('perspective');return true;})()`);
      assert.ok(await evaluate('dotmodels.state.reveal.elapsed<6 && dotmodels.state.swim.playing'));
      assert.ok(await evaluate('dotmodels.state.model.landmarks.length<=4'));
      await evaluate(`(()=>{dotmodels.setSwimPhase(.25);return true;})()`);
      assert.ok(await evaluate(`(()=>{const b=document.getElementById('viewport').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight;})()`),'The complete 3D viewport fits the desktop screen');
      const up=await visible();
      const a=await evaluate('Array.from(dotmodels.swim.positions)');
      await screenshot('zen-'+id+'-up.png');
      results.models[id]={visiblePixels:up,pointCount:await evaluate('dotmodels.state.model.pointCount')};
      assert.equal(await evaluate(`document.querySelector('[data-species="${id}"]').getAttribute("aria-pressed")`),'true');
      await evaluate('(dotmodels.setSwimPhase('+(id==='pike'?.68:.75)+'),true)');
      await visible();
      const b=await evaluate('Array.from(dotmodels.swim.positions)');assert.notDeepEqual(a,b);
      await screenshot('zen-'+id+'-down.png');
      assert.equal(await evaluate('dotmodels.state.landmarks'),true);
      await evaluate('(dotmodels.state.reveal.settledElapsed=2.5,dotmodels.render(),true)');await settle();
      if(await evaluate('Boolean(dotmodels.anatomy&&!dotmodels.presentation.model)'))assert.equal(await evaluate('dotmodels.anatomy.visible.length'),1);
      assert.ok(await evaluate('(dotmodels.presentation?.model ? dotmodels.presentation.frame.labels.length : document.querySelectorAll("#annotations .annotation:not([hidden])").length)')>0,'Anatomical or molecular tags appear');
      if(id==='emperor-family'){
        assert.deepEqual(await evaluate('dotmodels.state.model.landmarks.map(m=>m.name).sort()'),['Adult','Adult stripes','Juvenile','Juvenile white circles']);
        const members=await evaluate('dotmodels.state.model.motion.members.map(m=>m.sourceId)');
        assert.equal(members.filter(id=>id==='emperor-juvenile').length,3);assert.equal(members.filter(id=>id==='emperor-adult').length,1);
      }
      if(id==='pike'){
        assert.equal(await evaluate('dotmodels.swim.variant'),'sequence','Cruise plus dart is the default');
        assert.equal(await evaluate('document.getElementById("motion-variant-control").hidden'),false);
        await evaluate(`(()=>{const input=document.getElementById('motion-variant');input.value='sequence';input.dispatchEvent(new Event('change'));dotmodels.setSwimPlaying(false);return true;})()`);
        assert.equal(await evaluate('dotmodels.swim.variant'),'sequence');
        const phases=[];
        for(const phase of [.23,.515,.555,.60,.85]){
          await evaluate('(dotmodels.setSwimPhase('+phase+'),true)');await settle();await visible();
          const probe=await evaluate(pixelProbe);assert.ok(probe.minX>1&&probe.minY>1,'Darting remains inside the fixed camera');
          phases.push(probe);
        }
        await evaluate('(dotmodels.setSwimPhase(.555),true)');await settle();await screenshot('zen-pike-darting.png');
        assert.ok(await evaluate('document.getElementById("open-render").href.includes("motion=sequence")'));
        await evaluate('(dotmodels.setMotionVariant("cruise"),true)');
        results.darting=phases;
      }else assert.equal(await evaluate('document.getElementById("motion-variant-control").hidden'),true);
      if(id==='insulin'){
        assert.equal(await evaluate('document.getElementById("molecular-controls").hidden'),false);
        assert.equal(await evaluate('document.getElementById("molecular-key").hidden'),false);
        assert.ok(await evaluate('dotmodels.state.model.landmarks.some(m=>m.name.includes("Chain A"))'));
        assert.ok(await evaluate('dotmodels.state.model.landmarks.some(m=>m.name.includes("Chain B"))'));
        const framing=await evaluate(pixelProbe);assert.ok(framing.minX>4&&framing.minY>4,'Molecular detail and solvent remain inside the frame');
        const categories=await evaluate('Array.from(new Set(dotmodels.state.model.parts.map(p=>p.category)))');
        for(const name of ['backbone','sidechain','water','ion','coordination','disulfide'])assert.ok(categories.includes(name),name+' geometry exists');
        const full=await visible();
        const filters={};
        for(const category of ['sidechain','water','ion']){
          await evaluate(`(()=>{const input=document.getElementById('molecular-${category}');input.checked=false;input.dispatchEvent(new Event('change'));return true;})()`);
          const reduced=await visible();
          assert.notEqual(reduced,full,category+' toggle changes actual framebuffer pixels');
          assert.equal(await evaluate(`dotmodels.state.molecular[${JSON.stringify(category)}]`),false);
          filters[category]={full,reduced};
          await evaluate(`(dotmodels.setMolecularLayer(${JSON.stringify(category)},true),true)`);await settle();
        }
        assert.ok(!/met(er|re)/i.test(await evaluate('document.getElementById("length").textContent')));
        const fluctuating=await evaluate('Array.from(dotmodels.swim.positions)');
        await evaluate(`(()=>{const input=document.getElementById('molecular-fluctuations');input.checked=false;input.dispatchEvent(new Event('change'));return true;})()`);
        await settle();await visible();
        const rigid=await evaluate('Array.from(dotmodels.swim.positions)');
        const fluctuation=Math.max(...rigid.map((v,i)=>Math.abs(v-fluctuating[i])));
        assert.ok(fluctuation>.001&&fluctuation<.3,'Molecular fluctuations move vertices subtly beyond the rigid rotation');
        await evaluate('(dotmodels.setMolecularFluctuations(true),true)');await settle();
        results.molecule={categories,filters,fluctuation};
        await screenshot('zen-insulin-detail.png');
        const saveCanvas=async name=>{const data=await evaluate('document.getElementById("scene").toDataURL("image/png")');fs.writeFileSync(path.join(out,name),Buffer.from(data.split(',')[1],'base64'));};
        await saveCanvas('insulin-canvas.png');
        await evaluate('(dotmodels.state.zoom=1.6,dotmodels.render(),true)');await settle();
        await saveCanvas('insulin-close.png');
        await evaluate('(dotmodels.state.zoom=1,dotmodels.render(),true)');await settle();
      }
      if(await evaluate("dotmodels.state.model.motion?.kind==='protein'")){
        assert.equal(await evaluate('document.getElementById("molecular-controls").hidden'),false);
        assert.equal(await evaluate('dotmodels.state.model.landmarks.length'),4);
        const labels=await evaluate('dotmodels.state.model.landmarks.map(m=>({category:m.category,part:m.partName,vertex:m.vertex}))');
        assert.ok(labels.every(label=>Number.isInteger(label.vertex)));
        await evaluate('(dotmodels.setSwimPhase(.31),true)');await settle();
        const fluctuating=await evaluate('Array.from(dotmodels.swim.positions)');
        await evaluate('(dotmodels.setMolecularFluctuations(false),true)');await settle();
        const rigid=await evaluate('Array.from(dotmodels.swim.positions)');
        assert.ok(rigid.some((v,i)=>Math.abs(v-fluctuating[i])>.001),'Illustrative fluctuations reach the geometry');
        await evaluate('(dotmodels.setMolecularFluctuations(true),true)');await settle();
      }
      console.log(id,up,'visible pixels; deformed poses render in native Gecko');
    }
    await evaluate('(dotmodels.setSwimPlaying(true),true)');
    const before=await evaluate('dotmodels.state.swim.elapsed');await sleep(220);assert.ok(await evaluate(`dotmodels.state.swim.elapsed>${before}`));
    await evaluate('(dotmodels.setSwimPlaying(false),true)');
    const paused=await evaluate('dotmodels.state.swim.elapsed');await sleep(180);assert.equal(await evaluate('dotmodels.state.swim.elapsed'),paused);
    await send('browsingContext.setViewport',{context,viewport:{width:390,height:844},devicePixelRatio:1});await settle();
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));await visible();await screenshot('zen-mobile.png');
    // The same palette also reaches the original offline whale viewer.
    results.originalPages={};
    for(const file of ['whales.html','swim.html','render.html']){
      await send('browsingContext.navigate',{context,url:pathToFileURL(path.join(root,file)).href,wait:'complete'});
      for(let i=0;i<100;i++){if(await evaluate('Boolean(window.dotmodels?.state.model && window.dotmodels.state.frames)'))break;await sleep(100);}
      await evaluate('(dotmodels.finishReveal(),true)');
      results.originalPages[file]=await visible();
      if(file==='whales.html'){
        assert.ok(await evaluate('document.querySelector(".masthead .reference-link").getAttribute("href")')==='collection.html');
        assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
        await screenshot('zen-original-mobile.png');
      }
    }
    assert.deepEqual(errors,[]);results.passed=true;results.errors=errors;fs.writeFileSync(path.join(out,'verification-zen.json'),JSON.stringify(results,null,2)+'\n');console.log('Collection: '+Object.keys(results.models).length+' models, visible motion and protein colors, native WebGL, controls and mobile passed.');
  } finally {
    if (ws?.readyState === WebSocket.OPEN && send) {
      if (context) await send('browsingContext.close', { context }).catch(() => {});
      if (child) await send('browser.close').catch(() => {});
      else await send('session.end').catch(() => {});
      ws.close();
    }
    for (const job of jobs.values()) clearTimeout(job.timer);
    if (child && child.exitCode === null) {
      child.kill('SIGTERM');
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(3000)]);
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
    if (profile && (!child || child.exitCode !== null || child.signalCode !== null)) fs.rmSync(profile, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
