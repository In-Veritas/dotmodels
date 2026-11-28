/* Recording annotations only. All atoms, contacts, filters and geometry come
 * from the running protein explorer. Nothing is installed into its UI. */
(() => {
  const style=document.createElement('style');style.textContent=`
    html,body{height:1080px;overflow:hidden;background:#000}
    *,*:before,*:after{transition:none!important;scroll-behavior:auto!important}
    .app-header{height:64px;padding:0 32px}.brand h1{font-size:22px}
    .app-description{font-size:16px}#about-button{font-size:15px}
    .load-bar{height:72px;min-height:72px;padding:12px 32px}
    .load-bar input,.load-bar select,.load-bar button{font-size:16px}
    .workspace{grid-template-columns:312px minmax(350px,1fr) 356px;height:820px;min-height:0}
    .panel{padding:22px 25px}.explorer{padding-top:0}
    .structure-summary h3{font-size:16px}.experimental-method{font-size:14px!important}#experimental-quality{font-size:12px!important}.contact-detail .small-note{font-size:12px}.contact-method{line-height:1.45}.structure-summary>p{line-height:1.45}.structure-summary>p{font-size:13px}
    .check-row,.field>span,.controls legend,.residue-browser>label,.contact-intro{font-size:16px}
    .check-row{margin:14px 0}.check-row small{font-size:13px}
    .explorer-tabs button{font-size:16px}.contact-detail h3{font-size:16px}
    .contact-detail p{font-size:14px}.contact-detail .contact-pair{font-size:14px}
    .contact-detail .method-tag{font-size:12px}.contact-method{font-size:13px}
    .residue-row .residue-name{font-size:15px}.residue-row .residue-meta{font-size:12px}
    .scene-caption,.scene-caption #scene-identity{font-size:15px}
    .viewer-toolbar #render-stats{font-size:13px}.viewer-toolbar button{font-size:12px}
    .color-legend{font-size:13px}.scene-footer #interaction-hint{font-size:12px}
    .molecule-annotations>div{font-size:14px!important}
    .molecule-annotations>div span:last-child{font-size:12px!important}
    #movie-footer{position:fixed;left:0;right:0;bottom:0;height:124px;padding:23px 34px;
      display:flex;align-items:center;justify-content:space-between;gap:32px;
      background:#030405;border-top:1px solid #252d36;z-index:80;pointer-events:none}
    #movie-copy{display:flex;gap:25px;align-items:center}
    #movie-number{font:20px GeistMono;color:#40d1ff;border-right:1px solid #38434f;padding-right:25px}
    #movie-title{font:400 27px/1.25 GeistMono;letter-spacing:-.035em;color:#edf3fa;margin:0 0 8px}
    #movie-detail{font:17px/1.4 Geist;color:#9eaab9;margin:0}
    #movie-credit{text-align:right;font:14px/1.8 GeistMono;color:#8797a9}
    #movie-progress{position:absolute;left:0;bottom:0;height:2px;background:#40d1ff}
    #movie-highlight{position:fixed;pointer-events:none;z-index:90;border:1.5px solid #8ae8ff;
      border-radius:5px;box-shadow:0 0 0 4px #40d1ff12}
    #movie-pointer{position:fixed;width:12px;height:12px;border-radius:50%;background:#f2f9ff;
      box-shadow:0 0 0 7px #7fdcff20;pointer-events:none;z-index:100;transform:translate(-50%,-50%)}
  `;document.head.append(style);
  const footer=document.createElement('aside');footer.id='movie-footer';footer.setAttribute('aria-hidden','true');
  footer.innerHTML='<div id="movie-copy"><span id="movie-number"></span><div><h2 id="movie-title"></h2><p id="movie-detail"></p></div></div><div id="movie-credit">Gabriel Vérité<br>In:Veritas</div><div id="movie-progress"></div>';
  document.body.append(footer);
  for(const id of ['movie-highlight','movie-pointer']){const node=document.createElement('div');node.id=id;node.setAttribute('aria-hidden','true');document.body.append(node);}
  const s=v=>{v=Math.max(0,Math.min(1,v));return v*v*v*(v*(v*6-15)+10);};
  const lerp=(a,b,t)=>a+(b-a)*t,mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  const centerOf=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,r};};
  const captions=[
    [0,'01','A structure. A binding site.','Acetylcholinesterase + donepezil · PDB 1EVE'],
    [2.5,'02','Keep the experimental context','X-ray diffraction · 2.50 Å · Rwork 0.188 / Rfree 0.228 (depositor)'],
    [5.5,'03','Explore aromatic stacking','TRP 84 ↔ donepezil · ring centers 3.88 Å · geometry-derived'],
    [9,'04','Inspect another aromatic contact','TRP 279 ↔ donepezil · 4.12 Å · angle and offset are checked'],
    [12,'05','Follow the water contacts','Donepezil ↔ water · 2.68 Å · H-bond candidate, based on distance'],
    [15,'06','Switch interaction types','Salt bridge candidate · charged side-chain proximity'],
    [17,'07','Distinguish deposited connections','Disulfide bond · explicitly recorded in this mmCIF file'],
    [19,'08','Clear the solvent. Keep the structure.','Hide 396 deposited waters with one filter'],
    [20.8,'09','Control each component','Ligands and cofactors · hide, then restore'],
    [23,'10','Change the representation','Approximate van der Waals envelope · still made of points'],
    [25,'11','Choose another structure','Ubiquitin · PDB 1D3Z · solution NMR · 10 deposited conformers'],
    [27,'12','Compare coordinate models','Model 1 → 5 → 10 · separate conformers, not a molecular-dynamics trajectory'],
    [31,'13','Protein dotmodels','Load PDB / mmCIF · explore contacts · filter components · save PNG']
  ];
  let center,initialCamera,piA,piB,water,salt,disulfide,nmrCamera,frames=0;
  const mid=c=>c.start?mix(c.start,c.end,.5):['x','y','z'].map(k=>(proteinApp.state.structure.atoms[c.a][k]+proteinApp.state.structure.atoms[c.b][k])/2);
  function checkbox(id,value){const input=document.getElementById(id);if(input.checked!==value)input.click();}
  function onlyTypes(types){for(const input of document.querySelectorAll('[name="contact-type"]'))if(input.checked!==types.includes(input.value))input.click();}
  function scrollDetail(){const e=document.getElementById('contact-detail'),panel=document.querySelector('.explorer');panel.scrollTop+=e.getBoundingClientRect().top-panel.getBoundingClientRect().top-78;}
  function inspect(c){onlyTypes([c.type]);checkbox('selected-contacts-only',false);proteinApp.selectContact(c.id);scrollDetail();}
  async function option(id,key,value){document.getElementById(id).value=value;await proteinApp.setViewOption(key,value);}
  const keyframes=[];
  window.movieScene={
    async prepare(){
      await proteinApp.loadSample('1EVE');await option('point-size','pointSize',1.8);await document.fonts.ready;
      const atoms=proteinApp.state.structure.atoms,interactions=proteinApp.state.analysis.interactions;
      const usesLigand=c=>[c.a,c.b].some(i=>atoms[i].resName==='E20');
      piA=interactions.find(c=>c.type==='pi'&&usesLigand(c)&&atoms[c.a].seq==='84');
      piB=interactions.find(c=>c.type==='pi'&&usesLigand(c)&&atoms[c.a].seq==='279');
      water=interactions.find(c=>c.type==='hydrogen'&&usesLigand(c)&&[c.a,c.b].some(i=>atoms[i].kind==='water'));
      salt=interactions.find(c=>c.type==='salt');disulfide=interactions.find(c=>c.type==='disulfide'&&c.source==='deposited');
      if(!piA||!piB||!water||!salt||!disulfide)throw Error('Required molecular features are missing');
      onlyTypes([]);__movieControl.draw(0,0);initialCamera=__movieControl.camera();center=[...initialCamera.target];
      const shot=(time,target,zoom,yaw,pitch)=>keyframes.push({time,target,zoom,yaw,pitch});
      shot(0,center,1.22,-.52,.20);shot(4.8,center,1.25,.13,.14);
      shot(7,mid(piA),5.6,.45,.40);shot(8.8,mid(piA),5.6,.69,.43);
      shot(10.2,mid(piB),5.7,.82,.30);shot(11.8,mid(piB),5.7,1.0,.29);
      shot(13.2,mid(water),5.8,1.12,.25);shot(14.7,mid(water),5.8,1.3,.25);
      shot(15.7,mid(salt),4.9,1.28,.18);shot(16.8,mid(salt),4.9,1.40,.18);
      shot(17.7,mid(disulfide),4.9,1.3,.20);shot(18.6,mid(disulfide),4.9,1.15,.20);
      shot(19.5,center,1.2,.44,.20);shot(22.8,center,1.2,.73,.15);shot(24.9,center,1.2,.95,.13);
      proteinApp.viewer.replayReveal();
      return {id:'1EVE',atoms:atoms.length,waterCount:atoms.filter(a=>a.kind==='water').length,ligandAtoms:atoms.filter(a=>a.kind==='ligand').length,
        counts:proteinApp.state.analysis.counts,metadata:proteinApp.state.structure.metadata,piA,piB,water,salt,disulfide};
    },
    async event(time){
      const app=proteinApp;
      if(time===5.5){app.setTab('contacts');inspect(piA);}
      if(time===9)inspect(piB);
      if(time===12)inspect(water);
      if(time===15)inspect(salt);
      if(time===17)inspect(disulfide);
      if(time===19){onlyTypes([]);app.selectAtom(null);app.setTab('selection');document.querySelector('.explorer').scrollTop=0;checkbox('show-water',false);}
      if(time===20.8)checkbox('show-ligands',false);
      if(time===22)checkbox('show-ligands',true);
      if(time===23){await option('representation','representation','surface');document.querySelector('.controls').scrollTop=140;}
      if(time===25){
        document.querySelector('.controls').scrollTop=0;
        await option('representation','representation','backbone');await app.loadSample('1D3Z');
        __movieControl.draw(time,0);nmrCamera=__movieControl.camera();
      }
      if(time===27)await app.selectModel('5');
      if(time===29)await app.selectModel('10');
      if(time===31){await option('color-mode','colorMode','element');await option('representation','representation','atoms');}
    },
    frame(time){
      let camera,phase=time;
      if(time<25){
        let i=keyframes.findIndex(k=>k.time>time);if(i<0)i=keyframes.length-1;
        const a=keyframes[Math.max(0,i-1)],b=keyframes[i],p=s((time-a.time)/Math.max(.001,b.time-a.time));
        camera={target:mix(a.target,b.target,p),zoom:lerp(a.zoom,b.zoom,p),yaw:lerp(a.yaw,b.yaw,p),pitch:lerp(a.pitch,b.pitch,p),distance:initialCamera.distance};
      }else{
        camera={target:nmrCamera.target,distance:nmrCamera.distance,zoom:1.6,yaw:-.35+(time-25)*.085,pitch:.18+Math.sin((time-25)*.5)*.07};
        phase=time<27?(time-25)*3:10+(time-25);
      }
      __movieControl.setCamera(camera);__movieControl.draw(time,phase);frames++;
      const chapter=captions.findLast(c=>time>=c[0]);
      document.getElementById('movie-number').textContent=chapter[1];document.getElementById('movie-title').textContent=chapter[2];
      document.getElementById('movie-detail').textContent=time>=19.5&&time<20.8?'396 deposited waters hidden · 4,352 atoms remain':chapter[3];
      document.getElementById('movie-progress').style.width=`${time/34*100}%`;
      const high=document.getElementById('movie-highlight'),pointer=document.getElementById('movie-pointer');
      let selector=null,clickAt=0;
      if(time>=1.2&&time<5){selector='#experimental-method';clickAt=2.5;}
      if(time>=5.1&&time<6.4){selector='#contacts-tab';clickAt=5.5;}
      if(time>=18.7&&time<20.6){selector='#show-water';clickAt=19;}
      if(time>=20.6&&time<22.8){selector='#show-ligands';clickAt=20.8;}
      if(time>=23&&time<24.8){selector='#representation';clickAt=23;}
      if(time>=25.7&&time<30.8){selector='#model-select';clickAt=time<28?27:29;}
      if(time>=31.5){selector='#save-image';clickAt=32;}
      if(selector){
        const {x,y,r}=centerOf(selector),row=selector.startsWith('#show-')?document.querySelector(selector).closest('label').getBoundingClientRect():r;
        Object.assign(high.style,{display:'block',left:(row.left-7)+'px',top:(row.top-6)+'px',width:(row.width+14)+'px',height:(row.height+12)+'px',opacity:'.9'});
        if(selector==='#experimental-method'||selector==='#save-image'){pointer.style.display='none';}
        else {const p=s((time-clickAt+.3)/.3),away=s((time-clickAt-.15)/.4);Object.assign(pointer.style,{display:'block',left:(lerp(x+65,x,p)+away*32)+'px',top:(lerp(y+50,y,p)+away*20)+'px',opacity:String(1-away)});}
      }else{high.style.display='none';pointer.style.display='none';}
      const d=proteinApp.viewer.debug;
      return {time,id:proteinApp.state.structure.id,model:proteinApp.state.structure.selectedModel,points:d.pointCount,visibleAtoms:d.visibleAtomCount,
        water:proteinApp.state.options.showWater,ligands:proteinApp.state.options.showLigands,representation:proteinApp.state.options.representation,contacts:d.interactionCount,
        zoom:camera.zoom,selected:proteinApp.state.selectedInteraction,method:document.getElementById('experimental-method').textContent,glError:d.error};
    }
  };
})();
