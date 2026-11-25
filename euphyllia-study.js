/* One live WebGL scene; eight real model previews for comparison. */
"use strict";
(() => {
  const $=id=>document.getElementById(id),catalog=window.DOTMODELS_STUDY.models,api=window.dotmodels;
  const capture=new URLSearchParams(location.search).has('capture');
  let skeleton=false,colored=true,selecting=false;
  const progress=api.coral.progress.bind(api.coral);api.coral.progress=time=>colored&&!skeleton?progress(time):0;
  for(const group of ['colony','single']){
    const heading=document.createElement('h3');heading.textContent=group==='colony'?'COLONY / 01–05':'SINGLE BRANCH / 06–08';$('study-list').append(heading);
    for(const model of catalog.filter(m=>m.group===group)){
      for(const overview of [false,true]){
        const button=document.createElement('button');button.className=overview?'contact-card':'study-choice';button.dataset.study=model.id;button.setAttribute('aria-pressed','false');
        const img=document.createElement('img');img.alt='';img.width=600;img.height=500;if(!capture)img.src=`previews/euphyllia-studies/${model.code}.png`;
        const text=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=(overview?model.code+' · ':'')+model.name;
        small.textContent=`${model.mainBranchCount} ${model.mainBranchCount===1?'branch':'branches'} · ${model.headCount} ${model.headCount===1?'head':'heads'}${overview?' · '+model.tentacleCount+' tentacles':''}`;
        if(!overview){const code=document.createElement('span');code.className='code';code.textContent=model.code;text.append(code);}
        text.append(strong,small);button.append(img,text);button.addEventListener('click',()=>select(model.id,overview));$(overview?'contact-grid':'study-list').append(button);
      }
    }
  }
  function sync(){
    const m=catalog.find(m=>m.id===api.state.model?.id);if(!m)return;
    $('study-name').textContent=m.code+' / '+m.name;
    $('study-description').textContent=m.description;
    $('study-stats').textContent=`${m.headCount} ${m.headCount===1?'head':'heads'} · ${m.tentacleCount} tentacles · ${m.points.toLocaleString('en-US')} points`;
    document.title=m.code+' / '+m.name+' · Euphyllia studies';
    for(const button of document.querySelectorAll('[data-study]'))button.setAttribute('aria-pressed',String(button.dataset.study===m.id));
    for(const part of ['tentacle','polyp','mouth'])api.setMolecularLayer(part,!skeleton);
    $('study-pause').textContent=api.state.swim.playing?'Pause':'Play';$('study-pause').setAttribute('aria-pressed',String(!api.state.swim.playing));
    for(const button of document.querySelectorAll('[data-camera]'))button.setAttribute('aria-pressed',String(button.dataset.camera===api.state.view));
  }
  async function select(id,scroll=false){
    if(selecting)return;selecting=true;
    try{await api.select(id);sync();const url=new URL(location.href);url.searchParams.set('species',id);history.replaceState(null,'',url);if(scroll)$('viewport').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});}finally{selecting=false;}
  }
  $('scene').addEventListener('dotmodels:ready',sync);
  $('study-reveal').addEventListener('click',()=>{api.replay();api.setSwimPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches);sync();});
  $('study-complete').addEventListener('click',()=>api.finishReveal());
  $('study-pause').addEventListener('click',()=>{api.setSwimPlaying(!api.state.swim.playing);api.state.reveal.paused=!api.state.swim.playing;sync();});
  $('study-skeleton').addEventListener('click',()=>{skeleton=!skeleton;$('study-skeleton').setAttribute('aria-pressed',String(skeleton));sync();});
  $('study-color').addEventListener('click',()=>{colored=!colored;$('study-color').setAttribute('aria-pressed',String(colored));api.render();});
  for(const button of document.querySelectorAll('[data-camera]'))button.addEventListener('click',()=>{api.setView(button.dataset.camera);sync();});
  $('study-phase').addEventListener('input',()=>{api.setSwimPhase(Number($('study-phase').value)/24);sync();});
  let last=0;function tick(time){if(time-last>100){last=time;$('study-time').textContent=(api.state.swim.elapsed%24).toFixed(1)+' s';if(document.activeElement!==$('study-phase'))$('study-phase').value=api.state.swim.elapsed%24;}requestAnimationFrame(tick);}requestAnimationFrame(tick);
  window.euphylliaStudy={select,catalog,get skeleton(){return skeleton;},get colored(){return colored;},sync};
  api.ready.then(sync);
})();
