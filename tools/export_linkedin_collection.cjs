'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=path.join(root,'exports/linkedin-collection'),source=path.join(out,'source');
const catalog=require('./linkedin-collection/catalog.cjs');
const arg=name=>process.argv.find(v=>v.startsWith(`--${name}=`))?.slice(name.length+3);
const selected=arg('only')?.split(',');
let covers=selected?catalog.covers.filter(c=>selected.includes(c.id)):catalog.covers;
assert.ok(covers.length,'No matching cover IDs');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
fs.mkdirSync(path.join(source,'models'),{recursive:true});fs.mkdirSync(path.join(source,'motion'),{recursive:true});
const used=new Set(covers.flatMap(c=>c.items.map(i=>i.id)));
let definitions=catalog.models.filter(m=>used.has(m.id));
const snapshots=[];
function copy(file,destination){const from=path.join(root,file),to=path.join(source,destination);assert.ok(fs.existsSync(from),'Missing final source '+file);const digest=hash(from);fs.copyFileSync(from,to);snapshots.push({file,snapshot:path.relative(out,to),sha256:digest,bytes:fs.statSync(from).size});}
if(!process.argv.includes('--reuse-source')){
 for(const m of definitions)copy(m.asset,`models/${m.id}.js`);
 for(const file of catalog.helpers){if(file==='xenia-motion.js'&&!used.has('pumping-xenia'))continue;copy(file,`motion/${file}`);}
 copy('tools/linkedin-collection/renderer.js','renderer.js');
 fs.writeFileSync(path.join(source,'input-manifest.json'),JSON.stringify({definitions,covers,snapshots},null,2)+'\n');
}else{
 const saved=JSON.parse(fs.readFileSync(path.join(source,'input-manifest.json')));
 covers=selected?saved.covers.filter(c=>selected.includes(c.id)):saved.covers;
 definitions=saved.definitions;
 for(const m of definitions)assert.ok(saved.definitions.some(d=>d.id===m.id),'Snapshot missing '+m.id);
 snapshots.push(...saved.snapshots);
 for(const s of snapshots)assert.equal(hash(path.join(out,s.snapshot)),s.sha256,'Snapshot changed '+s.snapshot);
}
const availableHelpers=catalog.helpers.filter(h=>fs.existsSync(path.join(source,'motion',h)));
fs.writeFileSync(path.join(source,'render.html'),`<!doctype html><html><head><meta charset="utf-8"><title>dotmodels cover export</title><style>html,body{margin:0;background:#000}canvas{display:block;width:1584px;height:396px}</style>${availableHelpers.map(h=>`<script src="motion/${h}" defer></script>`).join('')}<script src="renderer.js" defer></script></head><body><canvas id="scene" width="1584" height="396"></canvas></body></html>`);
if(process.argv.includes('--prepare-only')){console.log(`Prepared ${definitions.length} model snapshots for ${covers.length} covers. No browser launched.`);process.exit(0);}

function gallery(manifest){
 const linkedSubtitle=text=>escape(text)
  .replace(/PDB ([A-Z0-9]{4})\b/g,(_,code)=>`<a href="https://www.rcsb.org/structure/${code}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;text-underline-offset:3px">PDB ${code}</a>`)
  .replace(/UniProt ([A-Z0-9]{6,10})\b/g,(_,code)=>`<a href="https://www.uniprot.org/uniprotkb/${code}/entry" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;text-underline-offset:3px">UniProt ${code}</a>`);
 const cards=manifest.covers.map(c=>`<article data-kind="${c.kind}" id="${c.id}"><a class="image" href="${c.files[1].file}" target="_blank" rel="noopener"><img src="${c.files[0].file}" width="1584" height="396" alt="${escape(c.name)} — dotmodels LinkedIn cover" loading="lazy"></a><div class="info"><div><h2>${escape(c.name)}</h2><p>${linkedSubtitle(c.subtitle)}</p></div><div class="downloads"><a download href="${c.files[0].file}">PNG · 1584 × 396</a><a download href="${c.files[1].file}">PNG · 3168 × 792</a></div></div></article>`).join('\n');
 return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>dotmodels · LinkedIn covers</title><style>
 :root{color-scheme:dark;font-family:ui-monospace,'Cascadia Code',monospace;background:#080b10;color:#e7edf5}*{box-sizing:border-box}body{margin:0}main{max-width:1320px;margin:auto;padding:54px 26px 80px}header{margin-bottom:34px}h1{font-size:clamp(25px,3vw,38px);font-weight:500;letter-spacing:-.06em;margin:0 0 15px}header p{max-width:770px;line-height:1.7;color:#a3aebc;font-size:13px}a{color:inherit;text-decoration:none}nav{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0}button{font:inherit;font-size:12px;background:#101722;border:1px solid #2a3545;color:#c8d7e9;border-radius:5px;padding:9px 15px;cursor:pointer}button[aria-pressed=true]{background:#d4e6ff;color:#0a1020}article{margin:0 0 32px;background:#0d121a;border:1px solid #202b3a;border-radius:8px;overflow:hidden}article[hidden]{display:none}.image{display:block;background:#000;position:relative}.image img{display:block;width:100%;height:auto}.safe .image:after{content:'profile photo';display:flex;align-items:center;justify-content:center;position:absolute;left:2.3%;bottom:-8%;width:16%;aspect-ratio:1;border:1px dashed #a8bad6;border-radius:50%;background:#101722bb;color:#b6c5d9;font-size:11px;pointer-events:none}.info{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:18px 21px}h2{font-size:16px;font-weight:500;margin:0 0 8px}.info p{color:#8996aa;font-size:11px;margin:0;line-height:1.7}.downloads{display:flex;gap:16px;white-space:nowrap;font-size:11px;color:#b2d5ff}.downloads a:hover,footer a:hover{text-decoration:underline}footer{font-size:11px;color:#8390a3;line-height:1.8}@media(max-width:650px){main{padding:30px 14px}.info{display:block;padding:14px}.downloads{margin-top:15px;gap:18px}.info p{font-size:10px}.safe .image:after{font-size:7px}}
 </style></head><body><main><header><h1>dotmodels / covers</h1><p>${manifest.covers.length} capas feitas com os modelos 3D do projeto. Clique numa imagem para abrir a versão maior. Os PNGs têm espaço livre à esquerda para a foto do perfil; o recorte final pode variar conforme a tela.</p><p><a href="contact-sheet.png" target="_blank" rel="noopener">Ver todas em uma imagem ↗</a></p><nav aria-label="Filtrar capas"><button data-filter="all" aria-pressed="true">Todas</button><button data-filter="individual" aria-pressed="false">Individuais</button><button data-filter="composition" aria-pressed="false">Composições</button><button id="safe" aria-pressed="false">Simular foto do perfil</button></nav></header>${cards}<footer><a href="README.txt">Notas e reprodução</a> · <a href="manifest.json">Manifesto e fontes dos modelos</a><br>1584 × 396 para upload · 3168 × 792 como master. Sem texto incorporado; proteínas e corais conservam a paleta por componente do projeto.</footer></main><script>document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-filter]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));document.querySelectorAll('article').forEach(a=>a.hidden=b.dataset.filter!=='all'&&a.dataset.kind!==b.dataset.filter)}));document.getElementById('safe').addEventListener('click',e=>{const on=document.body.classList.toggle('safe');e.currentTarget.setAttribute('aria-pressed',String(on))});</script></body></html>`;
}
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization']});
 const page=await browser.newPage({viewport:{width:1584,height:396},deviceScaleFactor:1});const errors=[],completed=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(pathToFileURL(path.join(source,'render.html')).href);await page.waitForFunction(()=>window.coverRendererReady);
  for(const cover of covers){const files=[];let records;
   for(const scale of [1,2]){
    const result=await page.evaluate(async({cover,definitions,scale})=>renderCover(cover,definitions,scale),{cover,definitions,scale});
    assert.equal(result.stats.webglError,0,cover.id+' WebGL error');assert.ok(result.stats.visible>300,cover.id+' blank render');assert.equal(result.stats.leftSafe,0,cover.id+' occupies profile-photo safe region');
    const b=result.stats.bounds;assert.ok(b[0]>12*scale&&b[1]>8*scale&&b[2]<1584*scale-12*scale&&b[3]<396*scale-8*scale,cover.id+' cropped: '+b);
    const filename=`${cover.id}-${result.width}x${result.height}.png`,file=path.join(out,filename),bytes=Buffer.from(result.dataURL.split(',')[1],'base64');fs.writeFileSync(file,bytes);assert.ok(bytes.length<8e6,'LinkedIn file size '+filename);
    files.push({file:filename,width:result.width,height:result.height,bytes:bytes.length,sha256:hash(file),pixels:result.stats});records=result.records;
   }
   completed.push({...cover,models:records,files});console.log(`${completed.length}/${covers.length} ${cover.id}`);
  }
  assert.deepEqual(errors,[]);
  // A depth-pass control demonstrates that real triangles remove internal dots.
  const diagnosticCover=covers.find(c=>c.items.some(i=>i.id==='insulin'))||covers[0];
  const depth=await page.evaluate(async({cover,definitions})=>{const a=await renderCover(cover,definitions,1),b=await renderCover(cover,definitions,1,{xray:true});return {occluded:a.stats.visible,withoutDepth:b.stats.visible,different:a.dataURL!==b.dataURL};},{cover:diagnosticCover,definitions});
  assert.ok(depth.different,'Depth prepass has no effect');
  if(!process.argv.includes('--reuse-source'))for(const s of snapshots)assert.equal(hash(path.join(root,s.file)),s.sha256,'Source changed during export: '+s.file);
  const manifest={version:1,createdAt:new Date().toISOString(),dimensions:{upload:[1584,396],master:[3168,792]},format:'PNG',officialSpecification:'https://www.linkedin.com/help/linkedin/answer/a568217',profileSafeRegion:{x:0,y:160,width:300,height:236,kind:'Conservative design choice; actual LinkedIn overlap/crop varies.'},renderer:{kind:'WebGL 2 indexed geometry and points',projection:'Uniform orthographic camera fit per specimen',occlusion:'Same indexed triangle vertices as the visible dots; separate depth program',text:false,generatedImages:false,depthControl:depth},sourceSnapshots:snapshots,covers:completed,errors};
  const sheetInputs=completed.map(c=>({name:c.name,subtitle:c.subtitle,
   preview:'data:image/png;base64,'+fs.readFileSync(path.join(out,c.files[0].file)).toString('base64')}));
  const sheet=await page.evaluate(async covers=>{
   const cols=3,cellWidth=512,margin=22,gap=18,imageHeight=128,labelHeight=52,top=78,rows=Math.ceil(covers.length/cols);
   const c=document.createElement('canvas');c.width=margin*2+cols*cellWidth+(cols-1)*gap;c.height=top+rows*(imageHeight+labelHeight+gap)+margin;
   const ctx=c.getContext('2d');ctx.fillStyle='#0a0e14';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#e4edf7';ctx.font='24px monospace';ctx.fillText('dotmodels / LinkedIn covers',margin,36);
   ctx.fillStyle='#8b9bb0';ctx.font='12px monospace';ctx.fillText(`${covers.length} designs · 1584 × 396 + 3168 × 792 · overview only`,margin,58);
   for(const [index,cover]of covers.entries()){
    const image=new Image();image.src=cover.preview;await image.decode();
    const x=margin+(index%cols)*(cellWidth+gap),y=top+Math.floor(index/cols)*(imageHeight+labelHeight+gap);
    ctx.drawImage(image,x,y,cellWidth,imageHeight);ctx.fillStyle='#111925';ctx.fillRect(x,y+imageHeight,cellWidth,labelHeight);
    ctx.fillStyle='#e4edf7';ctx.font='15px monospace';ctx.fillText(String(index+1).padStart(2,'0')+'  '+cover.name,x+12,y+imageHeight+22,cellWidth-24);
    ctx.fillStyle='#8b9bb0';ctx.font='10px monospace';ctx.fillText(cover.subtitle,x+12,y+imageHeight+40,cellWidth-24);
   }
   return {data:c.toDataURL('image/png'),width:c.width,height:c.height,columns:cols,rows};
  },sheetInputs);
  const sheetFile=path.join(out,'contact-sheet.png');fs.writeFileSync(sheetFile,Buffer.from(sheet.data.split(',')[1],'base64'));
  manifest.contactSheet={file:'contact-sheet.png',sha256:hash(sheetFile),width:sheet.width,height:sheet.height,columns:sheet.columns,rows:sheet.rows,covers:completed.map(c=>c.id)};
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');fs.writeFileSync(path.join(out,'index.html'),gallery(manifest));
  fs.writeFileSync(path.join(out,'README.txt'),`DOTMODELS — LINKEDIN PROFILE COVERS\n\nOpen index.html locally to browse ${completed.length} covers and download PNGs.\n17 individuals and four compositions are produced by the complete export.\nUpload size: 1584 x 396. Directly rendered 2x masters: 3168 x 792.\nAll PNGs are smaller than 8 MB. Official LinkedIn guidance checked 2026-11-25:\nhttps://www.linkedin.com/help/linkedin/answer/a568217\n\nThe empty lower-left region is a conservative composition choice, not a fixed\nLinkedIn crop guarantee. Preview the selected cover on your profile. The gallery\nprovides an approximate profile-photo overlay; it is never baked into PNGs.\nNo promotional text, logos, decorative point clouds or AI-generated imagery.\n\nThese are the project's actual surface-vertex dot models, including their\napproved pigment, size and triangle arrays. Existing swimming/illustrative\nmolecular/coral rigs supply fixed poses; these are not physical simulations.\nEvery point participates in the real indexed occluding surface. The fixture\nuses separate surface-depth and point-sprite programs, with the original light\nformula and neutral/blue animal tints. Protein component colors come from the\nexisting presentation palette; coral color comes from its own asset. The 2x\nmasters are new geometry renders, not resized PNGs or square image cutouts.\n\nCompositions are artistic comparisons at independent scales, not a claim of\nnatural co-occurrence or parental behaviour. Protein sources and variants are\nlisted in the gallery; full deposited-structure metadata is in each snapshot.\n\nReproduce from the project root (requires Node and Playwright Chromium):\n  node tools/export_linkedin_collection.cjs\nUse PLAYWRIGHT_MODULE to select an installed Playwright package. This copies\ncurrent model/helper snapshots into source/, then renders all covers.\n  node tools/export_linkedin_collection.cjs --reuse-source\nThe latter preserves archived input assets/helpers; their SHA-256 hashes are\nchecked. Layouts live in tools/linkedin-collection/catalog.cjs. The rendering\nimplementation lives in tools/linkedin-collection/renderer.js.\n  node tools/export_linkedin_collection.cjs --prepare-only\nThis prepares snapshots without launching a browser.\n  python3 tests/check_linkedin_collection.py\nThe offline verifier checks all images, dimensions, hashes, safe area,\nnonempty output, geometry provenance and the complete 17+4 coverage.\n\nmanifest.json records cameras, rig times, point sizes, sources and pixels.\nExisting exports/linkedin/ and exports/linkedin-protein/ are untouched.\nNo publishing or account access is performed.\n`);
  // The gallery is itself an offline deliverable, so check its actual controls
  // and layout before returning rather than only checking generated HTML.
  await page.setViewportSize({width:1280,height:900});
  await page.goto(pathToFileURL(path.join(out,'index.html')).href);
  assert.equal(await page.locator('article').count(),completed.length);
  await page.locator('[data-filter="composition"]').click();
  assert.equal(await page.locator('article:visible').count(),completed.filter(c=>c.kind==='composition').length);
  await page.locator('[data-filter="individual"]').click();
  assert.equal(await page.locator('article:visible').count(),completed.filter(c=>c.kind==='individual').length);
  await page.locator('[data-filter="all"]').click();
  await page.locator('#safe').click();assert.equal(await page.locator('body').getAttribute('class'),'safe');
  await page.locator('#safe').click();
  await page.locator('article img').first().evaluate(image=>image.decode());
  await page.screenshot({path:path.join(out,'gallery-preview.png')});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile gallery overflows');
  assert.equal(await page.locator('a[download]').count(),completed.length*2);
  assert.deepEqual(errors,[]);
  manifest.galleryValidation={filters:true,profileOverlay:true,mobileWidth:390,noHorizontalOverflow:true,downloadLinks:completed.length*2};
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(`Gallery: ${path.join(out,'index.html')}`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
