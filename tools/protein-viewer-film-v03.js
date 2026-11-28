/* A clean, square film of the actual viewer. Presentation only: camera, timing,
 * hidden controls and short typed captions. Source coordinates are untouched. */
(() => {
  const style=document.createElement('style');style.textContent=`
    html,body{width:1080px;height:1080px;overflow:hidden!important;background:#000!important}
    *,*:before,*:after{transition:none!important;scroll-behavior:auto!important}
    .app-header,.load-bar,.controls,.explorer,.scene-caption,.scene-footer,.viewer-toolbar,
    #notice,.skip-link,#labels-layer,#loading-state,#empty-view,#drop-overlay{display:none!important}
    .workspace,.viewer{position:fixed!important;inset:0!important;width:1080px!important;height:1080px!important;
      min-height:0!important;max-height:none!important;display:block!important;border:0!important;padding:0!important;background:#000!important}
    #structure-canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;outline:0}
    #film-caption{position:fixed;left:60px;top:56px;margin:0;font:400 36px/1.3 GeistMono,monospace;
      letter-spacing:-.04em;color:#f4f5f7;z-index:80;white-space:nowrap;pointer-events:none}
    #film-cursor{display:inline-block;width:2px;height:34px;vertical-align:-5px;margin-left:5px;background:#e5f3ff}
    #film-source{position:fixed;left:60px;bottom:43px;font:15px/1.5 GeistMono,monospace;color:#788790;z-index:80}
    #film-credit{position:fixed;right:60px;bottom:43px;font:15px/1.5 GeistMono,monospace;color:#8a969f;z-index:80}
    #film-label{position:fixed;font:20px/1.4 GeistMono,monospace;color:#ff80c3;z-index:80;white-space:nowrap;pointer-events:none}
    #film-leader{position:fixed;inset:0;width:1080px;height:1080px;z-index:79;pointer-events:none}
  `;document.head.append(style);
  const title=document.createElement('div');title.id='film-caption';title.innerHTML='<span id="film-typed"></span><span id="film-cursor"></span>';document.body.append(title);
  for(const id of ['film-source','film-credit','film-label']){const el=document.createElement('div');el.id=id;document.body.append(el);}
  document.getElementById('film-credit').textContent='In:Veritas';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id='film-leader';svg.setAttribute('viewBox','0 0 1080 1080');
  const line=document.createElementNS(svg.namespaceURI,'path');line.setAttribute('fill','none');line.setAttribute('stroke-width','1');svg.append(line);document.body.append(svg);
  const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*v*(v*(v*6-15)+10);};
  const lerp=(a,b,t)=>a+(b-a)*t,mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  const chapters=[
    [0,3.6,'Protein dotmodels'],[3.6,7,'Filtering molecules'],[7,10,'Exploring the pocket'],
    [10,14.8,'Showing interactions'],[14.8,17.4,'Water contacts'],[17.4,21,'Mapping B-factors'],
    [21,24,'Revealing the backbone'],[24,28,'Switching models'],[28,30,'Protein dotmodels']
  ];
  let initialCamera,center,nmrCamera,piA,piB,water,ligand,pocketCenter;
  const keyframes=[];
  const mid=c=>c.start?mix(c.start,c.end,.5):['x','y','z'].map(k=>(proteinApp.state.structure.atoms[c.a][k]+proteinApp.state.structure.atoms[c.b][k])/2);
  function onlyTypes(types){for(const input of document.querySelectorAll('[name="contact-type"]'))if(input.checked!==types.includes(input.value))input.click();}
  function inspect(contact){proteinApp.selectAtom(null);onlyTypes([contact.type]);proteinApp.selectContact(contact.id);}
  const option=(key,value)=>proteinApp.setViewOption(key,value);
  const waitBuild=async()=>{while(proteinApp.state.busy||proteinApp.viewer.debug.building)await new Promise(r=>setTimeout(r,20));};
  window.movieScene={
    async prepare(){
      await proteinApp.loadSample('1EVE');await option('quality','fine');await option('pointSize',2.4);await document.fonts.ready;
      const atoms=proteinApp.state.structure.atoms,contacts=proteinApp.state.analysis.interactions;
      const usesLigand=c=>[c.a,c.b].some(i=>atoms[i].resName==='E20');
      piA=contacts.find(c=>c.type==='pi'&&usesLigand(c)&&atoms[c.a].seq==='84');
      piB=contacts.find(c=>c.type==='pi'&&usesLigand(c)&&atoms[c.a].seq==='279');
      water=contacts.find(c=>c.type==='hydrogen'&&usesLigand(c)&&[c.a,c.b].some(i=>atoms[i].kind==='water'));
      ligand=atoms.find(a=>a.resName==='E20');
      if(!piA||!piB||!water||!ligand)throw Error('Required ligand and contacts are missing');
      onlyTypes([]);proteinApp.viewer.resetView();__movieControl.draw(0,0);initialCamera=__movieControl.camera();center=[...initialCamera.target];pocketCenter=mix(mid(piA),mid(piB),.5);
      const shot=(time,target,zoom,yaw,pitch)=>keyframes.push({time,target,zoom,yaw,pitch});
      shot(0,center,1.05,-.60,.24);shot(3.6,center,1.06,-.16,.16);shot(6.8,center,1.10,.24,.20);
      shot(7.2,center,1.10,.29,.22);shot(8.8,pocketCenter,3.25,.65,.32);shot(9.7,pocketCenter,3.45,.75,.38);
      shot(10.8,mid(piA),4.4,.80,.42);shot(12.15,mid(piA),4.4,1.05,.50);
      shot(13.1,mid(piB),4.5,1.12,.30);shot(14.55,mid(piB),4.5,1.40,.40);
      shot(15.5,mid(water),4.4,1.55,.25);shot(16.45,mid(water),4.4,1.80,.25);
      shot(17.35,center,1.08,1.95,.20);shot(20.7,center,1.08,2.38,.17);shot(23.9,center,1.14,2.80,.30);
      proteinApp.viewer.replayReveal();
      return {id:'1EVE',atoms:atoms.length,waterCount:atoms.filter(a=>a.kind==='water').length,
        ligandAtoms:atoms.filter(a=>a.kind==='ligand').length,counts:proteinApp.state.analysis.counts,
        metadata:proteinApp.state.structure.metadata,piA,piB,water,initialCamera};
    },
    async event(time){
      const app=proteinApp;
      if(time===4.3)await option('showWater',false);
      if(time===5.3)await option('showLigands',false);
      if(time===6.2)await option('showLigands',true);
      if(time===7){await option('representation','atoms');await option('showWater',true);}
      if(time===7.4){app.selectAtom(ligand.index);document.getElementById('isolate-pocket').click();await waitBuild();app.selectAtom(null);}
      if(time===10)inspect(piA);
      if(time===12.3)inspect(piB);
      if(time===14.8)inspect(water);
      if(time===17.4){onlyTypes([]);app.selectAtom(null);document.getElementById('clear-pocket').click();await waitBuild();await option('showWater',false);await option('representation','surface');await option('colorMode','bfactor');}
      if(time===21)await option('representation','backbone');
      if(time===24){await option('colorMode','component');await app.loadSample('1D3Z');__movieControl.draw(time,0);nmrCamera=__movieControl.camera();}
      if(time===25.2)await app.selectModel('5');
      if(time===26.4)await app.selectModel('10');
    },
    frame(time){
      let camera,phase=time;
      if(time<24){
        let i=keyframes.findIndex(k=>k.time>time);if(i<0)i=keyframes.length-1;
        const a=keyframes[Math.max(0,i-1)],b=keyframes[i],p=smooth((time-a.time)/Math.max(.001,b.time-a.time));
        camera={target:mix(a.target,b.target,p),zoom:lerp(a.zoom,b.zoom,p),yaw:lerp(a.yaw,b.yaw,p),pitch:lerp(a.pitch,b.pitch,p),distance:initialCamera.distance};
        if(time>=17.4&&time<21)phase=2.4+(time-17.4)*1.5;
      }else{
        camera={target:nmrCamera.target,distance:nmrCamera.distance,zoom:1.12,yaw:-.45+(time-24)*.16,pitch:.18+Math.sin((time-24)*.65)*.09};
        phase=time<25.2?(time-24)*4:100;
      }
      __movieControl.setCamera(camera);__movieControl.draw(time,phase);
      const [start,end,copy]=chapters.find(c=>time>=c[0]&&time<c[1])||chapters.at(-1),age=time-start;
      const erasing=time>end-.32&&end<30,chars=erasing?Math.max(0,Math.floor(copy.length*(end-time)/.32)):Math.min(copy.length,Math.max(0,Math.floor((age-.1)/.042)));
      document.getElementById('film-typed').textContent=copy.slice(0,chars);
      document.getElementById('film-cursor').style.opacity=chars<copy.length||Math.floor(time*2.4)%2===0?'1':'0';
      document.getElementById('film-source').textContent=time<24?'1EVE · X-ray · 2.50 Å':`1D3Z · NMR · model ${proteinApp.state.structure.selectedModel} / 10`;
      let contact=null,label='';
      if(time>=10.35&&time<14.65){contact=time<12.3?piA:piB;label='π-stacking · candidate';}
      if(time>=15.2&&time<16.7){contact=water;label='H-bond candidate';}
      const node=document.getElementById('film-label');node.style.display=contact?'block':'none';svg.style.display=contact?'block':'none';
      if(contact){
        const anchor=__movieControl.project(mid(contact)),begin=time<12.3?10.35:time<14.65?12.3:15.2,progress=smooth((time-begin)/.45);
        const x=Math.min(1080-310,Math.max(54,anchor.x+100)),y=Math.max(150,anchor.y-135),color=contact===water?'#62ffbf':'#ff80c3';
        node.textContent=label.slice(0,Math.max(0,Math.floor((time-begin-.08)/.035)));Object.assign(node.style,{left:x+'px',top:y+'px',color});
        line.setAttribute('stroke',color);line.setAttribute('opacity',String(.6*progress));
        line.setAttribute('d',`M${anchor.x},${anchor.y} L${lerp(anchor.x,x-14,progress)},${lerp(anchor.y,y+17,progress)}`);
      }
      const d=proteinApp.viewer.debug;
      return {time,id:proteinApp.state.structure.id,model:proteinApp.state.structure.selectedModel,points:d.pointCount,
        visibleAtoms:d.visibleAtomCount,water:proteinApp.state.options.showWater,ligands:proteinApp.state.options.showLigands,
        representation:proteinApp.state.options.representation,colorMode:proteinApp.state.options.colorMode,pocket:Boolean(proteinApp.state.pocket),
        contacts:d.interactionCount,selected:proteinApp.state.selectedInteraction,zoom:camera.zoom,caption:copy,typed:copy.slice(0,chars),
        panelsVisible:[...document.querySelectorAll('.app-header,.load-bar,.controls,.explorer,.viewer-toolbar')].some(n=>n.getBoundingClientRect().width>0),
        glError:d.error};
    }
  };
})();
