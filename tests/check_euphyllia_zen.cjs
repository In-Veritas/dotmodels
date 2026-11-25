'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=path.join(root,'previews/euphyllia-studies'),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'euphyllia-zen-'));let child,ws,send;const errors=[];
 try{
  child=spawn('/home/veritas/.tarball-installations/zen/zen',['--no-remote','--profile',profile,'--headless','--remote-debugging-port','0','about:blank'],{stdio:['ignore','pipe','pipe']});
  const endpoint=await new Promise((resolve,reject)=>{let log='';const timeout=setTimeout(()=>reject(Error('Zen startup timed out')),20000);const read=data=>{log=(log+data).slice(-10000);const match=log.match(/WebDriver BiDi listening on (ws:\/\/127\.0\.0\.1:\d+)/);if(match){clearTimeout(timeout);resolve(match[1]+'/session');}};child.stdout.on('data',read);child.stderr.on('data',read);child.once('error',reject);child.once('exit',code=>{clearTimeout(timeout);reject(Error('Zen exit '+code+' '+log));});});
  ws=new WebSocket(endpoint);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});let serial=0;const pending=new Map();
  ws.onmessage=event=>{const message=JSON.parse(event.data),p=pending.get(message.id);if(p){clearTimeout(p.timeout);pending.delete(message.id);message.type==='error'?p.reject(Error(JSON.stringify(message))):p.resolve(message.result);}else if(message.method==='log.entryAdded'&&message.params.level==='error')errors.push(message.params.text);};
  send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timeout=setTimeout(()=>{pending.delete(id);reject(Error('Timeout '+method));},20000);pending.set(id,{resolve,reject,timeout});ws.send(JSON.stringify({id,method,params}));});
  const session=await send('session.new',{capabilities:{alwaysMatch:{}}});await send('session.subscribe',{events:['log.entryAdded']});const {context}=await send('browsingContext.create',{type:'tab'});
  await send('browsingContext.setViewport',{context,viewport:{width:1440,height:1080},devicePixelRatio:1});
  const evaluate=async expression=>{const result=await send('script.evaluate',{expression:`(async()=>JSON.stringify(await (${expression})))()`,target:{context},awaitPromise:true});assert.equal(result.type,'success',JSON.stringify(result));return JSON.parse(result.result.value);};
  await send('browsingContext.navigate',{context,url:pathToFileURL(path.join(root,'euphyllia-study.html')).href,wait:'complete'});
  for(let i=0;i<100;i++){if(await evaluate('Boolean(window.euphylliaStudy&&dotmodels.state.model)'))break;await pause(100);}
  const models=await evaluate('DOTMODELS_STUDY.models.map(m=>m.id)'),report={browser:session.capabilities.browserName,version:session.capabilities.browserVersion,models:{}};assert.equal(models.length,8);
  const pixels=`(()=>{const c=document.getElementById('scene'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);let visible=0,color=0;for(let i=0;i<p.length;i+=4){if(Math.max(p[i],p[i+1],p[i+2])>25)visible++;if(Math.max(p[i],p[i+1],p[i+2])-Math.min(p[i],p[i+1],p[i+2])>12)color++;}return{visible,color,error:g.getError(),appError:dotmodels.error};})()`;
  for(const id of models){
   await evaluate(`(async()=>{await euphylliaStudy.select(${JSON.stringify(id)});dotmodels.setSwimPlaying(false);dotmodels.finishReveal();dotmodels.state.swim.elapsed=4.4;dotmodels.render();return true;})()`);await pause(130);
   const stats=await evaluate(pixels);assert.ok(stats.visible>1000&&stats.color>500);assert.equal(stats.error,0);assert.equal(stats.appError,null);
   const before=await evaluate("document.getElementById('scene').toDataURL()");await evaluate('(dotmodels.state.swim.elapsed=8.2,dotmodels.render(),true)');await pause(130);assert.notEqual(await evaluate("document.getElementById('scene').toDataURL()"),before);
   await evaluate('(document.getElementById("study-skeleton").click(),true)');await pause(100);assert.equal(await evaluate('dotmodels.state.molecular.tentacle'),false);assert.equal((await evaluate(pixels)).color,0);await evaluate('(document.getElementById("study-skeleton").click(),true)');report.models[id]=stats;
  }
  const shot=await send('browsingContext.captureScreenshot',{context});fs.writeFileSync(path.join(out,'zen-study-08.png'),Buffer.from(shot.data,'base64'));
  await send('browsingContext.setViewport',{context,viewport:{width:390,height:844},devicePixelRatio:1});await pause(150);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
  assert.deepEqual(errors,[]);report.errors=errors;report.passed=true;fs.writeFileSync(path.join(out,'zen-verification.json'),JSON.stringify(report,null,2)+'\n');console.log('Zen: eight live studies, independent motion, neutral skeleton mode and mobile layout passed.');
 }finally{try{if(send)await send('session.end');}catch{}if(ws)ws.close();if(child)child.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
