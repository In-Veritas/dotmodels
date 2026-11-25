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
  annotationColorAt(vertex,time){
    const source=Array.from(this.colors.subarray(vertex*3,vertex*3+3));
    const scale=Math.max(1,.72/Math.max(...source,.001)),tint=source.map(v=>v*scale);
    // The dark violet oral tissue needs a lighter label on the black canvas.
    // Lift only the annotation; retain the approved surface pigment and glow.
    if(this.model?.id==='euphyllia-glabrescens'){
      const brightness=tint[0]*.2126+tint[1]*.7152+tint[2]*.0722;
      const lift=Math.max(0,(.64-brightness)/Math.max(.001,1-brightness));
      for(let i=0;i<3;i++)tint[i]+=(1-tint[i])*lift;
    }
    const mix=this.mixAt(vertex,time);
    return tint.map(v=>Math.round(255*(1-mix+mix*v)));
  }
};
