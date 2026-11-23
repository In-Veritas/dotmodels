/* file:// QA: retained models, actual reveal pixels, controls and offline exports. */
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
let playwright;
try { playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); }
catch { playwright = require('/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
async function pixels(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2');
    const data = new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    const title = window.dotmodels.lettering.frame.bounds, scale=canvas.width/canvas.clientWidth;
    let count=0, minX=canvas.width, maxX=-1;
    for(let i=0;i<data.length;i+=4) if(data[i]>20 || data[i+1]>40 || data[i+2]>50) {
      const x=(i/4)%canvas.width, y=canvas.height-1-Math.floor(i/4/canvas.width);
      if(x>=title.x*scale && x<(title.x+title.width)*scale && y>=title.y*scale && y<(title.y+title.height)*scale) continue;
      count++; minX=Math.min(minX,x); maxX=Math.max(maxX,x);
    }
    return {count,minX,maxX,error:gl.getError()};
  });
}
async function settle(page) {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
async function visible(page) {
  await settle(page);
  const stats=await pixels(page);
  assert.equal(stats.error,0); assert.ok(stats.count>100,`Blank model: ${JSON.stringify(stats)}`);
  return stats;
}
async function finish(page) {
  await page.evaluate(()=>window.dotmodels.finishReveal()); await settle(page);
}
async function letteringPixels(page, png=false) {
  return page.evaluate(async png=>{
    const canvas=document.getElementById('scene'), frame=window.dotmodels.lettering.frame;
    const scale=canvas.width/canvas.clientWidth, b=frame.bounds;
    let data;
    if(png) {
      const image=await createImageBitmap(await new Promise(resolve=>canvas.toBlob(resolve,'image/png')));
      const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
      const ctx=copy.getContext('2d');ctx.drawImage(image,0,0);image.close();
      data=ctx.getImageData(0,0,copy.width,copy.height).data;
    } else {
      const gl=canvas.getContext('webgl2'); data=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    }
    let scientific=0,common=0;
    const split=b.y+frame.common.baseline-parseFloat(frame.common.font);
    for(let y=Math.ceil(b.y*scale);y<(b.y+b.height)*scale;y++) for(let x=Math.ceil(b.x*scale);x<(b.x+b.width)*scale;x++) {
      const i=((png?y:canvas.height-1-y)*canvas.width+x)*4;
      if(data[i]>20 || data[i+1]>40 || data[i+2]>50) {if(y<split*scale) scientific++;else common++;}
    }
    return {frame,scientific,common,count:scientific+common};
  },png);
}
async function checkLettering(page) {
  const at=async time=>{
    await page.evaluate(time=>{const api=window.dotmodels;api.state.reveal.paused=true;api.state.reveal.elapsed=time;api.render();},time);
    await settle(page);return letteringPixels(page);
  };
  assert.equal((await at(0)).count,0);
  const first=await at(.30);
  assert.ok(first.frame.scientific.full.startsWith(first.frame.scientific.text));
  assert.ok(first.frame.scientific.text.length>0 && first.frame.scientific.text.length<first.frame.scientific.full.length);
  assert.ok(first.scientific>0 && first.common===0,'Latin name renders first, in the canvas');
  assert.ok(first.frame.scientific.cursor);
  await page.waitForTimeout(80);
  assert.deepEqual(await letteringPixels(page),first,'Paused text holds its pixels and cursor');
  assert.deepEqual(await at(.31),first,'Characters change in discrete typing steps');
  const later=await at(.48);
  assert.ok(later.frame.scientific.text.length>first.frame.scientific.text.length);
  assert.deepEqual(later.frame.bounds,first.frame.bounds,'Names do not shift during typing');
  const second=await at(.18+first.frame.scientific.full.length*.055+.32);
  assert.equal(second.frame.scientific.text,second.frame.scientific.full);
  assert.equal(second.frame.scientific.cursor,false);
  assert.ok(second.frame.common.text.length>0 && second.frame.common.text.length<second.frame.common.full.length);
  assert.ok(second.common>0,'The common name renders on its own line afterwards');
  assert.notEqual(second.frame.common.font,second.frame.scientific.font);
  const full=await at(6);
  assert.equal(full.frame.common.text,full.frame.common.full);
  assert.equal(full.frame.common.cursor,false);
  assert.deepEqual(await letteringPixels(page,true),full,'PNG contains exactly the rendered species lettering');
}
async function edgePixels(page, time) {
  // Compare GPU output with and without its actual indexed-line draw call.
  // This detects stray permanent edges as well as a missing moving crest.
  return page.evaluate(async time=>{
    const api=window.dotmodels, canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2');
    const next=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    api.state.reveal.paused=true; api.state.reveal.elapsed=time; api.render();await next();
    const read=()=>{const a=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    const withEdges=read(), original=gl.drawElements;
    let count=0,minX=canvas.width,maxX=-1;
    try {
      gl.drawElements=function(mode,...args){if(mode!==gl.LINES) original.call(this,mode,...args);};
      api.render();await next();const without=read();
      for(let i=0;i<withEdges.length;i+=4) {
        if(withEdges[i]+withEdges[i+1]+withEdges[i+2] > without[i]+without[i+1]+without[i+2]+6) {
          const x=(i/4)%canvas.width;count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);
        }
      }
    } finally {gl.drawElements=original;api.render();await next();}
    return {count,minX,maxX,width:canvas.width};
  },time);
}
async function checkLandmarkBirths(page) {
  const marks=await page.evaluate(()=>window.dotmodels.state.model.landmarks);
  assert.equal(marks.length,4);
  assert.equal(await page.locator('#landmarks').isChecked(),true);
  for(let i=0;i<marks.length;i++) {
    const mark=marks[i];
    assert.deepEqual(await page.evaluate(vertex=>Array.from(window.dotmodels.state.model.positions.slice(vertex*3,vertex*3+3)),mark.vertex),mark.position,'Label anchors to an actual vertex');
    await page.evaluate(t=>{window.dotmodels.state.reveal.paused=true;window.dotmodels.state.reveal.elapsed=t;window.dotmodels.render();},mark.revealAt-.02);
    await settle(page);
    assert.equal(await page.locator('.annotation').nth(i).isVisible(),false,`${mark.name} must wait for its point`);
    assert.equal(await page.locator('.annotation-label').nth(i).textContent(),'','Replay clears the old name');
    await page.evaluate(t=>{window.dotmodels.state.reveal.elapsed=t;window.dotmodels.render();},mark.revealAt+.12);
    await settle(page);
    assert.equal(await page.locator('.annotation').nth(i).isVisible(),true,`${mark.name} appears with its point`);
    const label=page.locator('.annotation-label').nth(i);
    const prefix=await label.textContent();
    assert.ok(prefix.length>0 && prefix.length<mark.name.length && mark.name.startsWith(prefix),'A terminal-style prefix appears with the point');
    assert.equal(await label.evaluate(el=>getComputedStyle(el).opacity),'1','Letters appear at full opacity');
    assert.ok(await label.evaluate(el=>el.classList.contains('typing')),'Cursor follows unfinished names');
    const box=await label.boundingBox();
    await page.waitForTimeout(80);
    assert.equal(await label.textContent(),prefix,'Pausing the wave also pauses typing');
    await page.evaluate(t=>{window.dotmodels.state.reveal.elapsed=t;window.dotmodels.render();},mark.revealAt+.13);
    await settle(page);
    assert.equal(await label.textContent(),prefix,'Characters hold between discrete typing steps');
    await page.evaluate(t=>{window.dotmodels.state.reveal.elapsed=t;window.dotmodels.render();},mark.revealAt+.30);
    await settle(page);
    assert.ok((await label.textContent()).length>prefix.length,'Later steps add whole characters');
    assert.deepEqual(await label.boundingBox(),box,'Reserved name width keeps the label and stem stable');
  }
}
async function checkCovers(page,root) {
  const folder=path.join(root,'exports/linkedin');fs.mkdirSync(folder,{recursive:true});
  const previews=path.join(root,'previews/covers');fs.mkdirSync(previews,{recursive:true});
  await page.setViewportSize({width:1800,height:800});
  await page.goto(pathToFileURL(path.join(root,'cover.html')).href);
  await page.waitForFunction(()=>window.dotmodels?.state.model && window.dotmodels.state.frames);
  await checkLettering(page);
  for(const id of ['blue','right','humpback']) {
    await page.locator(`[data-cover-species="${id}"]`).click();
    await page.waitForFunction(id=>window.dotmodels.state.model.id===id && !document.getElementById('cover-save').disabled,id);
    // Saving during the wave must export the finished composition, not a fragment.
    const downloading=page.waitForEvent('download');await page.locator('#cover-save').click();
    const download=await downloading, file=path.join(folder,download.suggestedFilename());
    assert.equal(download.suggestedFilename(),`dotmodels-linkedin-${id}-1584x396.png`);
    await download.saveAs(file);
    const png=fs.readFileSync(file);
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.equal(png.readUInt32BE(16),1584);assert.equal(png.readUInt32BE(20),396);
    assert.ok(png.length<8*1024*1024);
    const whale=await visible(page), title=await letteringPixels(page);
    assert.ok(whale.count>1000 && whale.minX>340 && whale.maxX<1530,'Whale fits the cover, away from the profile-photo area');
    assert.ok(title.scientific>100 && title.common>50);
    assert.ok(title.frame.bounds.x>340 && title.frame.bounds.y+title.frame.bounds.height<112,'Names occupy their own area above the whale');
    assert.equal(await page.evaluate(()=>window.dotmodels.state.reveal.elapsed),6);
    assert.equal(await page.locator('.annotation:visible').count(),0);
    console.log(`Cover ${id}: ${png.length} bytes, ${whale.count} whale pixels; ${file}`);
  }
  await page.screenshot({path:path.join(previews,'cover-page.png'),fullPage:true});
  await page.locator('#cover-replay').click();
  await page.waitForFunction(()=>window.dotmodels.state.reveal.elapsed>.3);
  assert.ok(await page.evaluate(()=>window.dotmodels.state.reveal.elapsed<6));
  await finish(page);
  const fullPng=await page.locator('canvas').evaluate(c=>c.toDataURL());
  await page.setViewportSize({width:390,height:844});await settle(page);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('canvas').evaluate(c=>c.toDataURL()),fullPng,'Mobile preview keeps the full-resolution cover unchanged');
  await page.screenshot({path:path.join(previews,'cover-page-mobile.png'),fullPage:true});
}
(async()=>{
  const root=path.resolve(__dirname,'..'), out=path.join(root,'previews/spacing');
  const browser=await playwright.chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try {
    const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
    const errors=[], external=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(/^https?:/.test(req.url())) external.push(req.url());});
    if(process.argv.includes('--covers-only')) {
      await checkCovers(page,root);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);return;
    }
    await page.goto(pathToFileURL(path.join(root,'whales.html')).href);
    await page.waitForFunction(()=>window.dotmodels?.state.model?.id==='blue' && window.dotmodels.state.frames>0);
    assert.equal(await page.evaluate(()=>window.dotmodels.state.level),'spaced-2');
    assert.equal(await page.evaluate(()=>window.dotmodels.state.reveal.duration),6);
    assert.equal(await page.locator('.reveal-actions>span').textContent(),'6 seconds');
    assert.equal(await page.locator('#density').count(),0);
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    // The page starts the animation on its own; pause must freeze its real clock.
    await page.waitForTimeout(450);
    assert.ok(await page.evaluate(()=>window.dotmodels.state.reveal.elapsed>0));
    await page.locator('#pause-reveal').click(); await settle(page);
    const paused=await page.evaluate(()=>({time:window.dotmodels.state.reveal.elapsed,frames:window.dotmodels.state.frames}));
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(()=>({time:window.dotmodels.state.reveal.elapsed,frames:window.dotmodels.state.frames})),paused);
    // Deterministic captures examine real GPU output at successive times.
    fs.mkdirSync(path.join(root,'previews/reveal'),{recursive:true});
    const samples=[];
    for(const t of [0,1.5,3,4.5,6]) {
      await page.evaluate(t=>{window.dotmodels.state.reveal.elapsed=t;window.dotmodels.render();},t);
      await settle(page); samples.push(await pixels(page));
      await page.locator('canvas').screenshot({path:path.join(root,'previews/reveal',`blue-${t}s.png`)});
      if(t===0) {
        assert.equal(await page.locator('.annotation:visible').count(),0);
        assert.equal((await letteringPixels(page)).count,0,'No lettering before the reveal');
      }
      if(t===3) await page.locator('#viewport').screenshot({path:path.join(root,'previews/reveal','blue-3s-details.png')});
    }
    assert.equal(samples[0].count,0,'No complete whale flashes before the wave');
    for(let i=1;i<samples.length;i++) {
      assert.equal(samples[i].error,0);
      assert.ok(samples[i].count>0,'The revealed surface is visible');
      assert.ok(samples[i].maxX>samples[i-1].maxX,'The wave travels left to right');
    }
    const full=samples.at(-1), early=samples[1];
    assert.ok(early.maxX < full.maxX-(full.maxX-full.minX)*.4,'Partial whale, not a global fade');
    const crest=await edgePixels(page,3);
    assert.ok(crest.count>100,'The wave briefly draws mesh edges without opting in');
    assert.ok(crest.maxX-crest.minX < (full.maxX-full.minX)*.2,'Only edges near the crest light up');
    assert.equal((await edgePixels(page,0)).count,0,'No edges before the reveal');
    assert.equal((await edgePixels(page,6)).count,0,'The temporary edges disappear completely');
    await page.locator('#network').check();
    assert.ok((await edgePixels(page,6)).count>100,'The inspection checkbox can still retain edges');
    await page.locator('#network').uncheck();
    await page.evaluate(()=>{window.dotmodels.state.reveal.elapsed=.30;window.dotmodels.render();});await settle(page);
    await checkLettering(page);
    // Replay runs to completion on its own and stops requesting frames.
    await page.locator('#replay').click();
    await page.waitForFunction(()=>window.dotmodels.state.reveal.elapsed>0.5);
    await page.locator('#pause-reveal').click();
    await page.locator('#pause-reveal').click();
    await page.waitForFunction(()=>!window.dotmodels.state.reveal.running,null,{timeout:12000});
    await settle(page);
    assert.equal(await page.locator('#reveal-label').textContent(),'COMPLETE');
    assert.equal(await page.locator('.typing').count(),0,'Cursors disappear when writing finishes');
    const frames=await page.evaluate(()=>window.dotmodels.state.frames);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(()=>window.dotmodels.state.frames),frames,'No permanent animation loop');
    assert.equal((await pixels(page)).count,full.count,'Full reveal returns the original appearance');
    console.log('Wave pixels:',samples.map(s=>s.count).join(' → '));
    if(process.argv.includes('--preflight')) return;
    for(const id of ['blue','right','humpback']) {
      await page.locator(`[data-species="${id}"]`).click();
      await page.waitForFunction(id=>window.dotmodels.state.model?.id===id && window.dotmodels.state.reveal.running,id);
      await checkLandmarkBirths(page);
      await finish(page); await visible(page);
      const expectedNames={blue:'Blue whale',right:'Southern right whale',humpback:'Humpback whale'};
      const title = await letteringPixels(page);
      assert.equal(title.frame.common.text,expectedNames[id]);
      assert.equal(title.frame.scientific.text,await page.evaluate(()=>window.dotmodels.state.model.scientificName));
      assert.ok(title.scientific>100 && title.common>50,'Both names are pixels in the WebGL canvas');
      assert.equal(await page.locator('#open-render').getAttribute('href'),`render.html?species=${id}`);
      assert.deepEqual(await page.locator('.annotation-label').allTextContents(),['Rostrum','Blowholes','Thorax','Caudal peduncle']);
      const labels=await page.locator('.annotation').evaluateAll(els=>els.map(el=>({height:el.getBoundingClientRect().height,background:getComputedStyle(el).backgroundColor,labelBackground:getComputedStyle(el.firstElementChild).backgroundColor})));
      assert.ok(labels.every(el=>el.height>=64 && el.background==='rgba(0, 0, 0, 0)' && el.labelBackground==='rgba(0, 0, 0, 0)'),'Tall transparent landmark labels');
      await page.locator('canvas').screenshot({path:path.join(out,`${id}-spaced-2.png`)});
      for(const ext of ['ply','glb']) {
        const href=await page.locator('#export-'+ext).getAttribute('href');
        assert.equal(href,`models/variants/spaced-2/${id}.${ext}`);assert.ok(fs.existsSync(path.join(root,href)));
      }
      if(process.argv.includes('--anatomy')) {
        for(const view of ['perspective','side','top','head','front','bottom']) {
          await page.evaluate(v=>window.dotmodels.setView(v),view);
          for(const faces of [false,true]) {
            await page.locator('#faces').setChecked(faces);await settle(page);
            await page.locator('canvas').screenshot({path:path.join(root,'previews/anatomy',`${id}-${view}-${faces?'solid':'dots'}.png`)});
          }
          await page.locator('#faces').uncheck();
        }
      }
    }
    for(const view of ['perspective','side','top','bottom','head','front','tail']) {
      await page.evaluate(v=>window.dotmodels.setView(v),view);await visible(page);
      await page.locator('canvas').screenshot({path:path.join(out,`humpback-spaced-2-${view}.png`)});
    }
    await page.evaluate(()=>window.dotmodels.setView('perspective'));
    await page.locator('#network').check();await visible(page);
    await page.locator('canvas').screenshot({path:path.join(out,'humpback-edges.png')});
    await page.locator('#faces').check();await visible(page);
    await page.locator('canvas').screenshot({path:path.join(out,'humpback-faces.png')});
    await page.locator('#xray').check();assert.equal(await page.locator('#faces').isChecked(),false);
    await page.locator('#faces').check();assert.equal(await page.locator('#xray').isChecked(),false);
    await page.locator('#faces').uncheck();await page.locator('#network').uncheck();
    await page.locator('#landmarks').uncheck();await settle(page);
    assert.equal(await page.locator('.annotation:visible').count(),0);
    await page.locator('#landmarks').check();await settle(page);
    assert.equal(await page.locator('.annotation:visible').count(),4);
    await page.locator('canvas').focus();await page.keyboard.press('+');await page.keyboard.press('ArrowLeft');
    assert.ok(await page.evaluate(()=>window.dotmodels.state.zoom>1 && window.dotmodels.state.view==='free'));
    await page.locator('#reset').click();
    const downloading=page.waitForEvent('download');await page.locator('#export-png').click();
    assert.equal((await downloading).suggestedFilename(),'dotmodels-humpback-spaced-2-perspective.png');
    await page.screenshot({path:path.join(out,'viewer.png'),fullPage:true});
    // Fast selection must leave only the last selected model and one reveal.
    await page.evaluate(async()=>{await Promise.all([window.dotmodels.select('blue'),window.dotmodels.select('right'),window.dotmodels.select('humpback')]);});
    assert.equal(await page.evaluate(()=>window.dotmodels.state.model.id),'humpback');
    await page.evaluate(()=>{window.dotmodels.state.reveal.paused=true;window.dotmodels.state.reveal.elapsed=0;window.dotmodels.render();});await settle(page);
    assert.equal(await page.locator('.annotation:visible').count(),0,'A new reveal hides the previous labels');
    await page.locator('#finish-reveal').click();await visible(page);
    await page.setViewportSize({width:390,height:844});await settle(page);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const mobileLabels=await page.locator('.annotation-label').evaluateAll(els=>els.filter(el=>!el.parentElement.hidden).map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};}));
    assert.ok(mobileLabels.every(r=>r.left>=0 && r.right<=390),'Mobile landmark names stay inside the viewport');
    for(let i=0;i<mobileLabels.length;i++) for(let j=i+1;j<mobileLabels.length;j++) {
      const a=mobileLabels[i],b=mobileLabels[j];
      assert.ok(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top,'Mobile names do not overlap');
    }
    await visible(page);await page.screenshot({path:path.join(out,'mobile.png'),fullPage:true});
    await page.locator('.reference-link').click();await page.waitForLoadState('load');
    assert.equal(await page.locator('.card').count(),3);
    for(const src of await page.locator('img').evaluateAll(images=>images.map(img=>img.getAttribute('src')))) assert.ok(fs.existsSync(path.resolve(root,'docs',src)));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.setViewportSize({width:1600,height:1000});
    await page.screenshot({path:path.join(out,'comparison-page.png'),fullPage:true});
    await page.locator('a.card[href*="species=humpback"]').click();
    await page.waitForFunction(()=>window.dotmodels?.state.model?.id==='humpback' && window.dotmodels.state.reveal.running);
    // The final composition runs without a single viewer control in its DOM.
    for(const id of ['blue','right','humpback']) {
      await page.goto(pathToFileURL(path.join(root,'render.html')).href+'?species='+id);
      await page.waitForFunction(id=>window.dotmodels?.state.model?.id===id && window.dotmodels.state.frames>0,id);
      assert.equal(await page.locator('button,aside,header,nav').count(),0);
      await checkLettering(page);
      await finish(page); await visible(page);
      await page.screenshot({path:path.join(root,'previews/reveal',`${id}-scene.png`)});
    }
    await page.setViewportSize({width:390,height:844}); await settle(page);
    const mobileTitle=await letteringPixels(page);
    assert.ok(mobileTitle.frame.bounds.x+mobileTitle.frame.bounds.width<=390,'Names fit the narrow canvas');
    assert.ok(mobileTitle.common>50 && mobileTitle.scientific>100);
    await page.screenshot({path:path.join(root,'previews/reveal','scene-mobile.png')});
    await checkCovers(page,root);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('3 retained models, transient edges, terminal typing, synchronized landmarks, reveal/replay/pause/skip, exports, camera, mobile layout and offline gallery passed.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
