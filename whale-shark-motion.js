/* Whale shark: lateral, arc-length-preserving propulsion. Authored from
 * Meekan et al. 2015; a deterministic display rig, not CFD. */
"use strict";
(() => {
 const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const smooth=x=>{x=clamp(x,0,1);return x*x*x*(x*(x*6-15)+10);};
 window.DotmodelsWhaleSharkMotion=class {
  constructor(model){
   this.model=model;this.motion=model.motion||{};
   this.config={kind:'whale-shark',period:12,strokeCycles:4};
   this.positions=new Float32Array(model.positions);this.normals=new Float32Array(model.normals);
   this.feeding=this.motion.feeding||null;this.closedDeltas=new Float32Array(model.positions.length);
   if(this.feeding)for(let i=0,d=this.feeding.closedDeltas;i<d.length;i+=4){const k=d[i]*3;this.closedDeltas[k]=d[i+1];this.closedDeltas[k+1]=d[i+2];this.closedDeltas[k+2]=d[i+3];}
   this.parts=model.parts;this.vertexPart=new Int16Array(model.positions.length/3);this.finSpan=new Float32Array(model.positions.length/3);
   this.parts.forEach((p,j)=>{this.vertexPart.fill(j,p.start,p.start+p.count);if(p.spanParameters)this.finSpan.set(p.spanParameters,p.start);});
   this.start=this.motion.bendStart??-1.45;this.tail=this.motion.tailPivot||[3.48,0,0];
   this.samples=192;this.curveX=new Float64Array(193);this.curveZ=new Float64Array(193);this.angle=new Float64Array(193);
   this.lastTime=NaN;this.variants=[{id:'cruise',label:'Cruising and filter feeding'}];this.variant='cruise';
   let radius=0;for(let i=0;i<model.positions.length;i+=3)radius=Math.max(radius,Math.hypot(...model.positions.subarray(i,i+3)));
   this.framingRadius=radius+.5;
  }
  update(time){
   if(!Number.isFinite(time))time=0;if(time===this.lastTime)return false;this.lastTime=time;
   const water=this.waterAt(time),{phase,stroke}=water;this.waterFrame=water;
   const feeding=this.feedingAt(time),closed=1-feeding.gape;this.feedingFrame=feeding;
   // Feeding load reaches the fins and posterior body after a short lag.
   // Preserve the slow lateral stroke instead of adding a second fast flap.
   const effort=(.92+.08*Math.sin(phase-.5))*(1+.18*water.load),N=this.samples,ds=(this.tail[0]-this.start)/N;
   this.curveX[0]=this.start;this.curveZ[0]=0;
   const feather=-.25*effort*Math.cos(stroke-1.05);
   for(let i=0;i<=N;i++){
    const u=i/N,bend=.26*effort*u*u*Math.sin(stroke-1.10*u);
    this.angle[i]=bend+smooth((u-.78)/.22)*(feather-bend);
    if(i){const a=(this.angle[i-1]+this.angle[i])/2;this.curveX[i]=this.curveX[i-1]+ds*Math.cos(a);this.curveZ[i]=this.curveZ[i-1]+ds*Math.sin(a);}
   }
   const src=this.model.positions,out=this.positions,cy=Math.cos(water.yaw),sy=Math.sin(water.yaw),cr=Math.cos(water.roll),sr=Math.sin(water.roll),cp=Math.cos(water.pitch),sp=Math.sin(water.pitch);
   for(let i=0;i<this.vertexPart.length;i++){
    const k=i*3,part=this.parts[this.vertexPart[i]];let x=src[k]+this.closedDeltas[k]*closed,y=src[k+1]+this.closedDeltas[k+1]*closed,z=src[k+2]+this.closedDeltas[k+2]*closed;
    const paired=part.name.startsWith('pectoral_')||part.name.startsWith('pelvic_');
    if(paired){
     const pectoral=part.name.startsWith('pectoral'),root=part.pivot,side=z<0?-1:1;
     const w=smooth((this.finSpan[i]-.14)/.86),lag=pectoral?0:.55;
     // The bases stay seated in the body; distal membrane and trailing span
     // follow the water with a small phase delay, not a rigid hinged flap.
     const trim=.055*Math.sin(phase+.4-lag)+.030*Math.sin(stroke-.45-.55*w-lag)
       +.065*water.load+.025*water.intake+.022*water.load*Math.sin(stroke-.8-.7*w-lag)
       +side*.012*Math.sin(phase-.3);
     const a=side*w*trim*(pectoral?1:.60);
     const c=Math.cos(a),s=Math.sin(a),dy=y-root[1],dz=z-root[2];y=root[1]+dy*c-dz*s;z=root[2]+dy*s+dz*c;
     y+=w*w*(pectoral?1:.4)*(.008+.012*water.load)*Math.sin(stroke-1.35*w+side*.18-lag);
    }
    // Every embedded root uses exactly the surrounding body's bending map.
    // Distal median fins blend into the approved local rigid frame; only the
    // narrow basal transition conforms to the changing dorsal/ventral skin.
    const median=['dorsal','second_dorsal','anal'].includes(part.name),sourceX=x,sourceZ=z,at=x;
    if(at>this.start){
     const sample=clamp((at-this.start)/ds,0,N),j=Math.min(N-1,Math.floor(sample)),f=sample-j;
     const angle=this.angle[j]+(this.angle[j+1]-this.angle[j])*f,c=Math.cos(angle),s=Math.sin(angle);
     const cx=this.curveX[j]+(this.curveX[j+1]-this.curveX[j])*f,cz=this.curveZ[j]+(this.curveZ[j+1]-this.curveZ[j])*f;
     const dx=Math.max(0,x-this.tail[0]);x=cx+dx*c-z*s;z=cz+dx*s+z*c;
    }
    if(median){
     const weight=smooth((this.finSpan[i]-.14)/.40),pivot=part.pivot[0];
     const sample=clamp((pivot-this.start)/ds,0,N),j=Math.min(N-1,Math.floor(sample)),f=sample-j;
     const angle=this.angle[j]+(this.angle[j+1]-this.angle[j])*f,c=Math.cos(angle),s=Math.sin(angle);
     const cx=this.curveX[j]+(this.curveX[j+1]-this.curveX[j])*f,cz=this.curveZ[j]+(this.curveZ[j+1]-this.curveZ[j])*f;
     const dx=sourceX-pivot,rigidX=cx+dx*c-sourceZ*s,rigidZ=cz+dx*s+sourceZ*c;
     x+=(rigidX-x)*weight;z+=(rigidZ-z)*weight;
    }
    const xx=x*cy-z*sy,zz=x*sy+z*cy;
    const yy=y*cr-zz*sr;
    out[k]=xx*cp+yy*sp;out[k+1]=yy*cp-xx*sp+water.heave;out[k+2]=y*sr+zz*cr;
   }
   this.rebuildNormals();this.flowFrame=this.flowAt(time);return true;
  }
  feedingAt(time){
   const t=((time%12)+12)%12;
   if(!this.feeding)return {gape:0,stage:'cruise'};
   const open=smooth((t-1.65)/1.95),close=1-smooth((t-6.8)/2);
   // Suction/filtration is a broad gentle expansion with a quiet open dwell,
   // then gradual recovery. A tiny intake modulation avoids a frozen plateau.
   const dwell=smooth((t-3.6)/.7)*(1-smooth((t-6.1)/.7));
   const gape=open*close*(1-.055*dwell*(.5-.5*Math.cos(TAU*(t-3.6)/2.5)));
   return {gape,stage:t<1.65||t>8.8?'cruise':t<3.6?'intake':t<6.8?'filtering':'recovery'};
  }
  waterAt(time){
   const phase=((time/this.config.period)%1+1)%1*TAU,load=this.feedingAt(time-.24).gape;
   const rate=(this.feedingAt(time+.09).gape-this.feedingAt(time-.09).gape)/.18;
   const intake=smooth(rate/.9),stroke=phase*4+.12*load;
   return {phase,stroke,load,intake,
    yaw:.014*Math.sin(stroke-.7)+.010*load*Math.sin(phase-.6),
    roll:.018*Math.sin(phase+.3)+.011*load*Math.sin(stroke-1),
    pitch:.008*Math.sin(phase-.6)+.031*load+.007*intake,
    heave:.024*Math.sin(phase-.8)+.026*load*Math.sin(phase-1.2)};
  }
  flowAt(time){
   const travelSpeed=.52,cameraCenter=[-travelSpeed*time,0,0],heave=this.waterAt(time).heave;
   const vy=(this.waterAt(time+.001).heave-this.waterAt(time-.001).heave)/.002,velocity=[-travelSpeed,vy,0],speed=Math.hypot(...velocity);
   return {center:[0,heave,0],worldCenter:[cameraCenter[0],heave,0],velocity,displayVelocity:[0,vy,0],cameraVelocity:[-travelSpeed,0,0],cameraCenter,forward:velocity.map(v=>v/speed),speed,stage:this.feedingAt(time).stage};
  }
  rebuildNormals(){
   const n=this.normals,p=this.positions,t=this.model.triangles;n.fill(0);
   for(let i=0;i<t.length;i+=3){const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;for(const k of [a,b,c]){n[k]+=nx;n[k+1]+=ny;n[k+2]+=nz;}}
   for(let i=0;i<n.length;i+=3){const length=Math.hypot(n[i],n[i+1],n[i+2]);if(length>1e-12){n[i]/=length;n[i+1]/=length;n[i+2]/=length;}else{n[i]=0;n[i+1]=1;n[i+2]=0;}}
  }
 };
})();
