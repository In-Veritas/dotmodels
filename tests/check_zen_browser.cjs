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
const out = argument('out') || fs.mkdtempSync(path.join(os.tmpdir(), 'dotmodels-zen-results-'));
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const pixelProbe = `(() => {
  const canvas = document.getElementById('scene'), gl = canvas.getContext('webgl2');
  const pixels = new Uint8Array(canvas.width * canvas.height * 4);
  gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const title = window.dotmodels.lettering.frame.bounds, scale = canvas.width/canvas.clientWidth;
  let visible = 0, minX = canvas.width, maxX = -1, titlePixels = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] > 20 || pixels[i + 1] > 40 || pixels[i + 2] > 50) {
      const x = (i/4)%canvas.width, y = canvas.height-1-Math.floor(i/4/canvas.width);
      if(x>=title.x*scale && x<(title.x+title.width)*scale && y>=title.y*scale && y<(title.y+title.height)*scale) {titlePixels++;continue;}
      visible++;
      minX = Math.min(minX,x); maxX = Math.max(maxX,x);
    }
  }
  return { visible, minX, maxX, titlePixels, error: gl.getError(), appError: window.dotmodels.error };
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
    console.log(`Testing ${session.capabilities.browserName} ${session.capabilities.browserVersion}, native WebGL, file://`);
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
      assert.equal(stats.error, 0); assert.equal(stats.appError, null);
      assert.ok(stats.visible > 100, `Blank model despite no WebGL error: ${JSON.stringify(stats)}`);
      return stats.visible;
    };
    await send('browsingContext.navigate', { context, url: pathToFileURL(path.join(root, 'whales.html')).href, wait: 'complete' });
    for (let i = 0; i < 50; i++) {
      if (await evaluate('Boolean(window.dotmodels?.state.model && window.dotmodels.state.frames)')) break;
      await sleep(100);
    }
    assert.equal(await evaluate('window.dotmodels.state.level'), 'spaced-2');
    assert.equal(await evaluate('window.dotmodels.state.reveal.duration'),6);
    assert.equal(await evaluate('window.dotmodels.state.reveal.running'), true);
    await evaluate('(document.getElementById("pause-reveal").click(),true)');
    await evaluate('(window.dotmodels.state.reveal.elapsed=0,window.dotmodels.render(),true)');
    await settle();
    assert.equal((await evaluate(pixelProbe)).visible,0,'Intro begins with an empty canvas');
    assert.equal(await evaluate('document.querySelectorAll(".annotation:not([hidden])").length'),0,'Landmarks wait for their points');
    assert.equal((await evaluate(pixelProbe)).titlePixels,0);
    await evaluate('(window.dotmodels.state.reveal.elapsed=window.dotmodels.state.model.landmarks[0].revealAt+.12,window.dotmodels.render(),true)');
    await settle();
    const typed=await evaluate('document.querySelector(".annotation-label").textContent');
    assert.ok(typed.length>0 && typed.length<7 && 'Rostrum'.startsWith(typed),'Terminal typing works in Gecko');
    assert.ok((await evaluate(pixelProbe)).titlePixels>0,'Typed species name is in the WebGL canvas');
    const lettering=await evaluate('window.dotmodels.lettering.frame');
    assert.ok(lettering.scientific.text.length>0 && lettering.scientific.text.length<lettering.scientific.full.length);
    assert.equal(lettering.common.text,'','Latin name types first');
    await screenshot('zen-typing.png');
    await evaluate('(window.dotmodels.state.reveal.elapsed=3,window.dotmodels.render(),true)');
    const partialPixels = await visible();
    const partialBounds = await evaluate(pixelProbe);
    const partialLabels=await evaluate('document.querySelectorAll(".annotation:not([hidden])").length');
    assert.ok(partialLabels>0 && partialLabels<4,'Landmarks reveal progressively in Gecko');
    await screenshot('zen-wave-half.png');
    await evaluate('(window.dotmodels.finishReveal(),true)');
    const initialPixels = await visible();
    assert.equal(await evaluate('document.querySelectorAll(".annotation:not([hidden])").length'),4);
    assert.equal(await evaluate('document.querySelectorAll(".typing").length'),0);
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".annotation-label")].map(el=>el.textContent)'),['Rostrum','Blowholes','Thorax','Caudal peduncle']);
    const completeBounds = await evaluate(pixelProbe);
    // Temporary edges can light more pixels than the finished dot-only model.
    // Check the spatial frontier instead of assuming a monotonic pixel count.
    assert.ok(partialPixels>100 && partialBounds.maxX < completeBounds.maxX-(completeBounds.maxX-completeBounds.minX)*.3,'Partial wave renders in native Gecko');
    console.log(`Initial frame: ${initialPixels} visible pixels`);
    for (const id of ['blue', 'right', 'humpback']) {
      const counts = [];
      for (const level of ['spaced-2']) {
        await evaluate(`(async()=>{await window.dotmodels.select(${JSON.stringify(id)},${JSON.stringify(level)});return true;})()`);
        await evaluate('(window.dotmodels.finishReveal(),true)');
        counts.push(await visible());
      }
      console.log(`${id}: ${counts.join(', ')} visible pixels`);
    }
    const normal = await visible();
    await evaluate('(window.dotmodels.state.xray=true,window.dotmodels.render(),true)');
    const xray = await visible(); assert.ok(xray > normal, 'The depth prepass must hide back-facing points');
    await evaluate('(window.dotmodels.state.xray=false,window.dotmodels.state.faces=true,window.dotmodels.render(),true)');
    const faces = await visible(); assert.ok(faces > normal * 3, 'Face inspection should fill the whale silhouette');
    await evaluate('(window.dotmodels.state.faces=false,window.dotmodels.state.network=true,window.dotmodels.render(),true)');
    await visible();
    await evaluate('(window.dotmodels.state.network=false,window.dotmodels.render(),true)');
    for (const view of ['side', 'top', 'front', 'head', 'perspective']) {
      await evaluate(`(window.dotmodels.setView(${JSON.stringify(view)}),true)`); await visible();
    }
    await screenshot('zen-viewer.png');
    await send('browsingContext.navigate', { context, url: pathToFileURL(path.join(root,'render.html')).href+'?species=humpback', wait: 'complete' });
    for(let i=0;i<50;i++) {
      if(await evaluate('Boolean(window.dotmodels?.state.model && window.dotmodels.state.frames)')) break;
      await sleep(100);
    }
    assert.equal(await evaluate('document.querySelectorAll("button,aside,header,nav").length'),0);
    await evaluate('(window.dotmodels.finishReveal(),true)');await visible();
    assert.ok((await evaluate(pixelProbe)).titlePixels>1000,'Standalone scene includes the names in native Gecko');
    const sceneNames=await evaluate('window.dotmodels.lettering.frame');
    assert.equal(sceneNames.scientific.text,'Megaptera novaeangliae');
    assert.equal(sceneNames.common.text,'Humpback whale');
    assert.notEqual(sceneNames.scientific.font,sceneNames.common.font);
    await screenshot('zen-scene.png');
    await send('browsingContext.navigate', { context, url: pathToFileURL(path.join(root, 'docs/espacamentos.html')).href, wait: 'complete' });
    const images = await evaluate(`(async()=>{
      document.querySelectorAll('details').forEach(item=>item.open=true);
      const images=[...document.images];
      await Promise.all(images.map(async image=>{image.loading='eager';await image.decode();}));
      return images.map(image=>({src:image.getAttribute('src'),width:image.naturalWidth}));
    })()`);
    assert.equal(images.length, 12); assert.ok(images.every(image => image.width > 0));
    await screenshot('zen-gallery.png');
    await send('browsingContext.navigate', { context, url: pathToFileURL(path.join(root,'cover.html')).href, wait: 'complete' });
    for(let i=0;i<50;i++) {
      if(await evaluate('Boolean(window.dotmodels?.state.model && window.dotmodels.state.frames)')) break;
      await sleep(100);
    }
    for(const id of ['blue','right','humpback']) {
      await evaluate(`(async()=>{await window.dotmodels.select(${JSON.stringify(id)});window.dotmodels.finishReveal();return true;})()`);
      await visible();
      const cover=await evaluate(pixelProbe);
      assert.ok(cover.visible>1000 && cover.minX>340 && cover.maxX<1530 && cover.titlePixels>100);
      assert.deepEqual(await evaluate('[document.getElementById("scene").width,document.getElementById("scene").height]'),[1584,396]);
      const data=await evaluate('document.getElementById("scene").toDataURL("image/png").split(",")[1]');
      fs.writeFileSync(path.join(out,`zen-cover-${id}.png`),Buffer.from(data,'base64'));
    }
    await screenshot('zen-cover-page.png');
    await send('browsingContext.setViewport', { context, viewport: { width:390,height:844 }, devicePixelRatio:2 });
    await settle();
    assert.deepEqual(await evaluate('[document.getElementById("scene").width,document.getElementById("scene").height]'),[1584,396]);
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
    await screenshot('zen-cover-mobile.png');
    assert.deepEqual(errors, []);
    console.log(`All 3 models, occlusion, faces, edges, wave reveal, 12 gallery images and 3 LinkedIn covers passed. Screenshots: ${out}`);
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
