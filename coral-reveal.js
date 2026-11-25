/* Local pigment blooms along coral anatomy; independent of the protein scan.
 * No extra particles or off-mesh glow: the same surface vertices gain color. */
"use strict";
window.DotmodelsCoralReveal = class {
  static delay=.65;
  static duration=8.6;
  constructor(){this.model=null;}
  reset(model){
    this.model=['coral','xenia'].includes(model?.motion?.kind)?model:null;
    this.colors=this.model?new Float32Array(model.colors):new Float32Array(model.pointCount*3).fill(1);
    this.order=new Float32Array(model.pointCount);
    if(!this.model)return;
    if(model.colorOrder?.length===model.pointCount)this.order.set(model.colorOrder);
    else{
      const low=model.bounds[0][1],span=Math.max(.001,model.bounds[1][1]-low);
      for(let i=0;i<model.pointCount;i++)this.order[i]=Math.max(0,Math.min(1,(model.positions[i*3+1]-low)/span));
    }
  }
  progress(time){return Math.max(0,Math.min(1,(time-window.DotmodelsCoralReveal.delay)/window.DotmodelsCoralReveal.duration));}
  mixAt(vertex,time){
    const t=Math.max(0,Math.min(1,(this.progress(time)*1.26-this.order[vertex])/.26));
    return t*t*t*(t*(t*6-15)+10);
  }
};
