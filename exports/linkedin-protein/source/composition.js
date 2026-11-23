"use strict";
window.DOTMODELS_COMPOSITION={width:1080,height:1080,pointSize:2.4,hideLettering:true,modelArea:{x:54,y:180,width:972,height:720},camera:{yaw:-.34,pitch:.27}};
window.linkedinPalette={A:'#00deff',B:'#ff4fa3',disulfide:'#ffd23f',water:'#91f55b',ion:'#b68aff'};
window.linkedinColors=model=>{
 const colors=new Float32Array(model.colors.length);
 for(const part of model.parts){
  const key=part.category==='backbone'||part.category==='sidechain'?part.chain:part.category==='coordination'?'ion':part.category;
  const hex=linkedinPalette[key]||'#eeeeee',rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const strength=part.category==='sidechain'?.78:1;
  for(let i=part.start;i<part.start+part.count;i++)for(let d=0;d<3;d++)colors[i*3+d]=rgb[d]*strength;
 }
 return colors;
};
window.linkedinScan=-1.2;
