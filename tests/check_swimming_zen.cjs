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
    await send('browsingContext.navigate', { context, url: pathToFileURL(path.join(root, 'swim.html')).href, wait: 'complete' });
    for (let i=0;i<50;i++) { if(await evaluate('Boolean(window.dotmodels?.state.model && window.dotmodels.state.frames)'))break; await sleep(100); }
    for (const id of ['blue','right','humpback']) {
      await evaluate(`(async()=>{await dotmodels.select(${JSON.stringify(id)});dotmodels.setView('perspective');dotmodels.setSwimPhase(.25);return true;})()`);
      const up=await visible();
      const a=await evaluate('Array.from(dotmodels.swim.positions.slice(-30))');
      await screenshot('zen-'+id+'-up.png');
      await evaluate('(dotmodels.setSwimPhase(.75),true)');
      await visible();
      const b=await evaluate('Array.from(dotmodels.swim.positions.slice(-30))');assert.notDeepEqual(a,b);
      await screenshot('zen-'+id+'-down.png');
      console.log(id,up,'visible pixels; deformed poses render in native Gecko');
    }
    await evaluate('(dotmodels.setSwimPlaying(true),true)');
    const before=await evaluate('dotmodels.state.swim.elapsed');await sleep(220);assert.ok(await evaluate(`dotmodels.state.swim.elapsed>${before}`));
    await evaluate('(dotmodels.setSwimPlaying(false),true)');
    const paused=await evaluate('dotmodels.state.swim.elapsed');await sleep(180);assert.equal(await evaluate('dotmodels.state.swim.elapsed'),paused);
    await send('browsingContext.setViewport',{context,viewport:{width:390,height:844},devicePixelRatio:1});await settle();
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));await visible();await screenshot('zen-mobile.png');
    assert.deepEqual(errors,[]);console.log('Swimming: three species, visible deformation, native depth/points, pause/resume and mobile passed.');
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
