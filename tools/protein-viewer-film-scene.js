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
    .workspace{grid-template-columns:300px minmax(350px,1fr) 350px;height:820px;min-height:0}
    .panel{padding:22px 25px}.explorer{padding-top:0}
    .structure-summary h3{font-size:16px}.structure-summary>p{font-size:13px}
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
    [0,'01','From PDB to points','Sperm whale myoglobin · PDB 1A6M'],
    [8.8,'02','Rotate. Zoom. Explore.','Inspect the heme cofactor in three dimensions'],
    [13,'03','Inspect molecular contacts','HIS 93 ↔ heme iron · 2.06 Å · deposited connection'],
    [18.5,'04','Follow a water contact','Heme ↔ deposited water · 2.47 Å · distance-derived candidate'],
    [23,'05','Remove the solvent waters','One filter. Keep the protein and its cofactors in view.'],
    [27.5,'06','Choose what stays visible','Toggle ligands and cofactors independently'],
    [31,'07','Protein dotmodels','Interactive structures, in the browser · PDB / mmCIF']
  ];
  let startCamera,center,heme,iron,metal,waterContact,selectedWater;
  function checkbox(id,value){const input=document.getElementById(id);if(input.checked!==value)input.click();}
  function contactType(type,value){const input=document.querySelector(`[name="contact-type"][value="${type}"]`);if(input.checked!==value)input.click();}
  function scrollContact(){const e=document.getElementById('contact-detail'),panel=document.querySelector('.explorer');panel.scrollTop+=e.getBoundingClientRect().top-panel.getBoundingClientRect().top-90;}
  window.movieScene={
    async prepare(){
      const app=proteinApp;await app.loadSample('1A6M');await app.setViewOption('pointSize',1.8);
      checkbox('auto-rotate',true);await new Promise(resolve=>setTimeout(resolve,100));
      await document.fonts.ready;
      const atoms=app.state.structure.atoms;
      iron=atoms.find(a=>a.resName==='HEM'&&a.name==='FE');
      const hemeAtoms=atoms.filter(a=>a.resName==='HEM');heme=hemeAtoms.reduce((v,a)=>v.map((x,i)=>x+[a.x,a.y,a.z][i]/hemeAtoms.length),[0,0,0]);
      metal=app.state.analysis.interactions.find(c=>c.type==='metal'&&c.source==='deposited'&&[c.a,c.b].some(i=>atoms[i].resName==='HIS'&&atoms[i].seq==='93'));
      waterContact=app.state.analysis.interactions.find(c=>c.type==='hydrogen'&&[c.a,c.b].some(i=>atoms[i].resName==='HEM')&&[c.a,c.b].some(i=>atoms[i].kind==='water'));
      if(!iron||!metal||!waterContact)throw Error('Required deposited heme contact / water candidate absent');
      selectedWater=atoms[[waterContact.a,waterContact.b].find(i=>atoms[i].kind==='water')];
      __movieControl.draw(0);startCamera=__movieControl.camera();center=[...startCamera.target];
      app.viewer.replayReveal();
      return {atoms:atoms.length,waterCount:atoms.filter(a=>a.kind==='water').length,
        ligandAtoms:atoms.filter(a=>a.kind==='ligand').length,metal,waterContact,iron:iron.index,camera:startCamera};
    },
    async event(time){
      const app=proteinApp;
      if(time===8.8){app.selectAtom(iron.index);const input=document.getElementById('residue-search');input.value='HEM';input.dispatchEvent(new Event('input',{bubbles:true}));}
      if(time===13){app.setTab('contacts');contactType('disulfide',false);contactType('metal',true);app.selectContact(metal.id);scrollContact();}
      if(time===18.5){contactType('hydrogen',true);contactType('metal',false);app.selectContact(waterContact.id);checkbox('selected-contacts-only',true);scrollContact();}
      if(time===23){contactType('hydrogen',false);app.selectAtom(null);app.setTab('selection');document.querySelector('.explorer').scrollTop=0;}
      if(time===24.5)checkbox('show-water',false);
      if(time===28.5)checkbox('show-ligands',false);
      if(time===29.8)checkbox('show-ligands',true);
    },
    frame(time){
      const elapsed=time,yaw=-.35+Math.min(time,11)*.035;
      let target=[...center],zoom=1.06,pose=yaw,pitch=.20;
      if(time>=8.8&&time<13){const p=s((time-8.8)/3.1);target=mix(center,heme,p*.55);zoom=lerp(1.06,1.55,p);pose=.035+Math.sin((time-8.8)*.35)*.07;}
      if(time>=13&&time<18.5){const p=s((time-13)/1.5);target=mix(mix(center,heme,.55),[iron.x,iron.y,iron.z],p);zoom=lerp(1.55,2.2,p);pose=.10+Math.sin((time-13)*.28)*.07;}
      if(time>=18.5&&time<23){const p=s((time-18.5)/1.5),a=proteinApp.state.structure.atoms[waterContact.a],b=proteinApp.state.structure.atoms[waterContact.b],mid=[(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2];target=mix([iron.x,iron.y,iron.z],mid,p);zoom=lerp(2.2,1.9,p);pose=.17;}
      if(time>=23){const a=proteinApp.state.structure.atoms[waterContact.a],b=proteinApp.state.structure.atoms[waterContact.b],mid=[(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2],p=s((time-23)/1.05);target=mix(mid,center,p);zoom=lerp(1.9,1.16,p);pose=.17;}
      if(time>=31){const p=s((time-31)/2);zoom=lerp(1.16,1.08,p);pose=.17+(time-31)*.06;}
      __movieControl.setCamera({target,zoom,yaw:pose,pitch});__movieControl.draw(elapsed);
      const chapter=captions.findLast(c=>time>=c[0]);
      document.getElementById('movie-number').textContent=chapter[1];
      document.getElementById('movie-title').textContent=chapter[2];
      document.getElementById('movie-detail').textContent=time>=24.5&&time<27.5?'186 deposited waters hidden · 1,259 atoms remain':chapter[3];
      document.getElementById('movie-progress').style.width=`${time/36*100}%`;
      const high=document.getElementById('movie-highlight'),pointer=document.getElementById('movie-pointer');
      let selector=null,start=0,clickAt=0;
      if(time>=12.2&&time<14){selector='#contacts-tab';start=12.2;clickAt=13;}
      if(time>=23.6&&time<26.5){selector='#show-water';start=23.6;clickAt=24.5;}
      if(time>=27.5&&time<30.8){selector='#show-ligands';start=27.5;clickAt=28.5;}
      if(selector){
        const {x,y,r}=centerOf(selector),isCheck=selector!=='#contacts-tab',row=isCheck?document.querySelector(selector).closest('label').getBoundingClientRect():r;
        Object.assign(high.style,{display:'block',left:(row.left-8)+'px',top:(row.top-7)+'px',width:(row.width+16)+'px',height:(row.height+14)+'px',opacity:String(.55+.22*Math.cos(time*3))});
        const p=s((time-start)/.7),away=s((time-clickAt-.2)/.55);Object.assign(pointer.style,{display:'block',left:(lerp(x+100,x,p)+away*42)+'px',top:(lerp(y+90,y,p)+away*20)+'px',opacity:String(1-away)});
        pointer.style.transform=`translate(-50%,-50%) scale(${time>=clickAt&&time<clickAt+.22?.7:1})`;
      }else{high.style.display='none';pointer.style.display='none';}
      return {time,points:proteinApp.viewer.debug.pointCount,visibleAtoms:proteinApp.viewer.debug.visibleAtomCount,water:proteinApp.state.options.showWater,ligands:proteinApp.state.options.showLigands,contacts:proteinApp.viewer.debug.interactionCount,zoom,selected:proteinApp.state.selectedInteraction,glError:proteinApp.viewer.debug.error};
    }
  };
})();
