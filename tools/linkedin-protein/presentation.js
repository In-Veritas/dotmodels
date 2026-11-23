"use strict";
(async()=>{
 await dotmodels.ready;await document.fonts.load('24px PlexMono');
 dotmodels.finishReveal();dotmodels.setSwimPlaying(false);
 Object.assign(dotmodels.state,{landmarks:false,faces:false,network:false,zoom:1.25});
 const output=document.getElementById('output'),ctx=output.getContext('2d'),scene=document.getElementById('scene');
 const duration=20,area=DOTMODELS_COMPOSITION.modelArea;
 const clamp=v=>Math.max(0,Math.min(1,v)),ease=v=>{const t=clamp(v);return t*t*(3-2*t);};
 function text(value,x,y,size,color='#e8e8e8',mono=false){ctx.fillStyle=color;ctx.font=size+'px '+(mono?'PlexMono':'Arial, sans-serif');ctx.fillText(value,x,y);}
 function nearest(partName,position){
  const model=dotmodels.state.model,part=model.parts.find(p=>p.name===partName);
  if(!part)throw new Error('Unknown molecular part: '+partName);
  let vertex=part.start,best=Infinity;
  if(!position){position=[0,0,0];for(let i=part.start;i<part.start+part.count;i++)for(let d=0;d<3;d++)position[d]+=model.positions[i*3+d]/part.count;}
  for(let i=part.start;i<part.start+part.count;i++){
   const d=position.reduce((s,v,k)=>s+(v-model.positions[i*3+k])**2,0);
   if(d<best){best=d;vertex=i;}
  }
  return vertex;
 }
 // Named PDB landmarks are mapped only within their corresponding component.
 // Leaders follow the actual deformed vertex through the renderer's camera.
 const labels=[
  {name:'Chain A',detail:'21 residues',key:'A',part:'chain_A',start:6,end:10.5,side:0,y:336},
  {name:'Chain B',detail:'30 residues',key:'B',part:'chain_B',start:6.25,end:10.5,side:1,y:414},
  {name:'Disulfide',detail:'Cys A7 — Cys B7',key:'disulfide',part:'disulfide_A7–B7',position:[2.59352,-.88503,1.76854],start:10.65,end:15,side:0,y:416},
  {name:'Zinc ion',detail:'Zn²⁺ · D501',key:'ion',part:'zinc_D501',position:[2.97030,-3.05494,.22064],start:10.9,end:15,side:1,y:690},
  {name:'Crystal water',detail:'Oxygen · B511',key:'water',part:'crystal_waters',position:[2.87378,-3.11272,.85636],start:15.15,end:19.9,side:0,y:684},
  {name:'His B10',detail:'Zinc contact',key:'ion',part:'zinc_coordination',position:[2.42077,-2.82043,.08283],start:15.4,end:19.9,side:1,y:390}
 ].map(label=>({...label,vertex:nearest(label.part,label.position)}));
 window.exportLabels=labels;
 const line=(a,b,c,fraction)=>{
  const d1=Math.hypot(b[0]-a[0],b[1]-a[1]),d2=Math.hypot(c[0]-b[0],c[1]-b[1]),length=(d1+d2)*fraction;
  ctx.beginPath();ctx.moveTo(...a);
  if(length<d1)ctx.lineTo(a[0]+(b[0]-a[0])*length/d1,a[1]+(b[1]-a[1])*length/d1);
  else{ctx.lineTo(...b);const p=Math.min(1,(length-d1)/Math.max(1,d2));ctx.lineTo(b[0]+(c[0]-b[0])*p,b[1]+(c[1]-b[1])*p);}
  ctx.stroke();
 };
 function annotation(label,t){
  const age=t-label.start,remaining=label.end-t;
  if(age<0||remaining<=0)return null;
  const anchor=dotmodels.exportProject(label.vertex),color=linkedinPalette[label.key];
  const x=label.side?814:64,edge=label.side?804:258;
  const leader=ease(age/.4)*ease(remaining/.25);
  const chars=Math.max(0,Math.min(label.name.length,Math.floor((age-.18)/.055)+1,Math.ceil((remaining-.28)/.055)));
  const detailChars=Math.max(0,Math.min(label.detail.length,Math.floor((age-.18-label.name.length*.055-.1)/.04)+1,Math.ceil((remaining-.28-label.name.length*.055)/.04)));
  ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=.58;ctx.lineWidth=1;
  line([anchor.x,anchor.y],[edge,label.y+39],[label.side?x+168:x,label.y+39],leader);
  ctx.globalAlpha=leader*.88;ctx.beginPath();ctx.arc(anchor.x,anchor.y,3.5,0,Math.PI*2);ctx.stroke();
  ctx.globalAlpha=1;text(label.name.slice(0,chars),x,label.y,23,color,true);
  text(label.detail.slice(0,detailChars),x,label.y+24,16,'#afb5bb',true);
  if(chars>0&&chars<label.name.length){ctx.fillStyle=color;ctx.font='23px PlexMono';ctx.fillRect(x+ctx.measureText(label.name.slice(0,chars)).width+3,label.y-19,8,21);}
  ctx.restore();
  return {name:label.name,vertex:label.vertex,part:label.part,anchor,chars,detailChars,leader};
 }
 window.exportFrame=t=>{
  // Full turn across twenty seconds. White hold, then a screen-space scan.
  dotmodels.state.swim.elapsed=(.18+t/duration)*28;
  const scan=clamp((t-2)/3.8);window.linkedinScan=-1.15+2.3*scan;
  dotmodels.exportDraw();
  ctx.fillStyle='#000';ctx.fillRect(0,0,1080,1080);ctx.drawImage(scene,0,0);
  text('DOTMODELS  /  BIOINFORMATICS',64,58,15,'#8c929a',true);
  text('Insulin',64,122,46,'#f1f1f1',true);
  text('1MSO · one A + B molecule',66,158,19,'#a5abb3');
  text(t<2?'STRUCTURE':t<5.8?'MAPPING COMPONENTS':'MOLECULAR COMPONENTS',744,110,13,'#7f8992',true);
  if(t>2&&t<5.8){
   const x=area.x+(linkedinScan+1)*area.width/2,alpha=ease((t-2)/.25)*ease((5.8-t)/.25);
   const gradient=ctx.createLinearGradient(x-12,0,x+4,0);gradient.addColorStop(0,'#0000');gradient.addColorStop(.8,'#dffbff30');gradient.addColorStop(1,'#0000');
   ctx.globalAlpha=alpha;ctx.fillStyle=gradient;ctx.fillRect(x-12,area.y,16,area.height);
   ctx.strokeStyle='#deffff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,area.y+4);ctx.lineTo(x,area.y+area.height-4);ctx.stroke();ctx.globalAlpha=1;
  }
  const active=labels.map(label=>annotation(label,t)).filter(Boolean);
  const legend=[['A','Chain A',64],['B','Chain B',238],['disulfide','S–S bonds',414],['water','Water O',628],['ion','Zn + contacts',806]];
  for(const [key,label,x] of legend){
   ctx.fillStyle=t<2?'#ddd':linkedinPalette[key];ctx.beginPath();ctx.arc(x+5,938,4.5,0,Math.PI*2);ctx.fill();text(label,x+20,945,17,'#c7cbd2');
  }
  text('18,337 vertices · source: RCSB PDB 1MSO',64,995,15,'#8c929a',true);
  text('Illustrative motion · not a calculated MD trajectory',64,1025,15,'#8c929a');
  text('Gabriel Vérité',851,1025,15,'#a5abb3');
  window.exportState={time:t,scan:linkedinScan,labels:active};
  return output.toDataURL('image/png');
 };
 window.exportReady=true;exportFrame(8);
 if(!new URLSearchParams(location.search).has('capture')){
  const start=performance.now();const animate=t=>{exportFrame(((t-start)/1000)%duration);requestAnimationFrame(animate);};requestAnimationFrame(animate);
 }
})();
