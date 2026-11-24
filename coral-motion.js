/* Rooted coral colonies: rigid skeleton, compliant soft tissues in current.
 * Artist-authored kinematics informed by polyp/flow studies; not CFD. */
"use strict";
(() => {
  const TAU=Math.PI*2,clamp=x=>Math.max(0,Math.min(1,x));
  window.DotmodelsCoralMotion=class {
    constructor(model){
      this.model=model;this.positions=new Float32Array(model.positions);this.normals=new Float32Array(model.normals);
      this.parts=model.parts;this.motion=model.motion||{};this.config={kind:'coral',period:24};this.time=NaN;
      this.torch=model.id==='euphyllia-glabrescens';
      this.weights=new Float32Array(model.pointCount);this.vertexPart=new Int32Array(model.pointCount);
      let maxRadius=0;
      for(let k=0;k<model.positions.length;k+=3)maxRadius=Math.max(maxRadius,Math.hypot(model.positions[k],model.positions[k+1],model.positions[k+2]));
      this.framingRadius=maxRadius+(this.torch?.52:.18);
      for(let n=0;n<this.parts.length;n++){
        const p=this.parts[n],root=p.root||[0,0,0],axis=p.axis||[0,1,0];
        let furthest=.001;
        for(let i=p.start;i<p.start+p.count;i++){
          this.vertexPart[i]=n;
          const k=i*3,h=(model.positions[k]-root[0])*axis[0]+(model.positions[k+1]-root[1])*axis[1]+(model.positions[k+2]-root[2])*axis[2];
          furthest=Math.max(furthest,h);
        }
        const height=this.torch&&p.category==='tentacle'?furthest:(p.length||1);
        for(let i=p.start;i<p.start+p.count;i++){
          const k=i*3,h=(model.positions[k]-root[0])*axis[0]+(model.positions[k+1]-root[1])*axis[1]+(model.positions[k+2]-root[2])*axis[2];
          this.weights[i]=clamp(h/height);
        }
      }
    }

    update(time){
      if(time===this.time)return false;this.time=time;
      const phase=((time%24)+24)%24/24*TAU,src=this.model.positions,out=this.positions;
      out.set(src);
      for(const part of this.parts){
        if(part.category==='skeleton')continue;
        const root=part.root,axis=part.axis,offset=part.phase||0;
        if(this.torch){
          if(part.category!=='tentacle')continue; // oral disc stays attached to its cup
          for(let i=part.start;i<part.start+part.count;i++){
            const k=i*3,s=this.weights[i],w=s*s;
            const current=3*phase-.78*s+root[0]*.13+root[2]*.10;
            const flutter=5*phase+offset-1.65*s;
            const envelope=.87+.13*Math.sin(phase+offset*.14);
            const dx=.24*w*envelope*(Math.sin(current)+.20*Math.sin(flutter));
            const dz=.11*w*(Math.sin(current+.62)+.22*Math.cos(flutter+.9));
            // A small vertical shortening keeps the soft tube from stretching
            // like rubber as its tip drifts laterally. No rigid crown rotation.
            const dy=-.025*w*(.5+.5*Math.sin(current))+.020*w*Math.sin(2*phase+offset-s);
            out[k]=src[k]+dx;out[k+1]=src[k+1]+dy;out[k+2]=src[k+2]+dz;
          }
        }else{
          // All surfaces of a given polyp share this continuous local mapping,
          // keeping each tiny pinnule attached to its eight-arm crown.
          const sway=.035*Math.sin(3*phase+root[1]*.2)+.012*Math.sin(5*phase+offset);
          const crossflow=.022*Math.sin(3*phase+.9+root[0]*.2);
          const opening=1+.045*Math.sin(phase+offset*.6);
          for(let i=part.start;i<part.start+part.count;i++){
            const k=i*3,s=this.weights[i],w=s*s,dx=src[k]-root[0],dy=src[k+1]-root[1],dz=src[k+2]-root[2];
            const axial=dx*axis[0]+dy*axis[1]+dz*axis[2];
            const expand=(opening-1)*s;
            out[k]=src[k]+(dx-axial*axis[0])*expand+sway*w;
            out[k+1]=src[k+1]+(dy-axial*axis[1])*expand-.008*w*Math.sin(3*phase+offset*.2);
            out[k+2]=src[k+2]+(dz-axial*axis[2])*expand+crossflow*w;
          }
        }
      }
      this.rebuildNormals();return true;
    }

    rebuildNormals(){
      const p=this.positions,n=this.normals,t=this.model.triangles;n.fill(0);
      for(let i=0;i<t.length;i+=3){
        const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
        const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
        n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
        n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
      }
      for(let i=0;i<n.length;i+=3){const length=Math.hypot(n[i],n[i+1],n[i+2]);if(length>1e-12){n[i]/=length;n[i+1]/=length;n[i+2]/=length;}else{n[i]=this.model.normals[i];n[i+1]=this.model.normals[i+1];n[i+2]=this.model.normals[i+2];}}
    }
  };
})();
