/* Source-backed protein inspection. Small deterministic collective fluctuations
 * are graphic illustrations, not calculated molecular dynamics or physical time.
 * This helper is isolated from the approved insulin motion implementation. */
"use strict";
(() => {
  const TAU=Math.PI*2;
  window.DotmodelsProteinMotion=class {
    constructor(model){
      this.model=model;this.motion=model.motion || model.meta?.motion || {};
      this.config={kind:'protein',period:this.motion.period || 28};
      this.positions=new Float32Array(model.positions);this.normals=new Float32Array(model.normals || model.positions.length);
      this.molecularFluctuations=true;this.lastTime=NaN;this.variants=[{id:'inspection',label:'Molecular inspection'}];this.variant='inspection';
      const scale=1/(model.units?.angstromPerUnit || 4);
      this.amplitudes=(this.motion.collectiveAmplitudesAngstrom || [.075,.032,.012]).map(a=>a*scale);
      this.waterAmplitude=(this.motion.waterAmplitudeAngstrom || .055)*scale;
      this.waterSites=this.motion.waterSites || [];this.waterBySerial=new Map(this.waterSites.map(s=>[s.sourceSerial,s]));
      this.waterVertex=new Int16Array(model.positions.length/3).fill(-1);
      this.waterSites.forEach((s,i)=>{if(!s.coordinated)this.waterVertex.fill(i,s.start,s.start+s.count);});
      this.modes=new Float32Array(model.positions.length*3);
      let radius=0;
      for(let i=0;i<model.positions.length;i+=3){const p=model.positions.subarray(i,i+3);this.modes.set(this.coefficients(p),i*3);radius=Math.max(radius,Math.hypot(...p));}
      this.framingRadius=radius+.15;
    }
    coefficients(p){
      const[x,y,z]=p,[a,b,c]=this.amplitudes;
      return [a*Math.sin(.35*y+.16*z),a*Math.sin(.31*z+.15*x),a*Math.sin(.33*x-.12*y),
        b*Math.sin(.65*y-.21*z),b*Math.sin(.62*z+.18*x),b*Math.sin(.60*x-.16*y),
        c*Math.sin(1.12*y+.30*z),c*Math.sin(1.05*z-.23*x),c*Math.sin(1.08*x+.28*y)];
    }
    waterOffset(serial,phase){
      const s=serial*.61803398875,a=this.waterAmplitude;
      return[a*Math.sin(11*phase+s),a*Math.sin(17*phase+s*1.7),a*Math.sin(19*phase+s*2.3)];
    }
    setMolecularFluctuations(enabled){
      const value=Boolean(enabled);if(value===this.molecularFluctuations)return false;
      this.molecularFluctuations=value;this.lastTime=NaN;return true;
    }
    sampleMolecularPosition(position,time,sourceSerial=null){
      const phase=((time/this.config.period)%1+1)%1*TAU,weights=[Math.sin(3*phase+.4),Math.sin(7*phase+1.7),Math.sin(13*phase+.8)];
      const p=Array.from(position);
      if(this.molecularFluctuations){
        const m=this.coefficients(position);
        for(let k=0;k<3;k++)p[k]+=m[k]*weights[0]+m[3+k]*weights[1]+m[6+k]*weights[2];
        const site=this.waterBySerial.get(sourceSerial);
        if(site&&!site.coordinated){const offset=this.waterOffset(sourceSerial,phase);for(let k=0;k<3;k++)p[k]+=offset[k];}
      }
      const co=Math.cos(phase),si=Math.sin(phase);return[p[0]*co-p[2]*si,p[1],p[0]*si+p[2]*co];
    }
    update(time){
      if(!Number.isFinite(time))time=0;if(time===this.lastTime)return false;this.lastTime=time;
      const phase=((time/this.config.period)%1+1)%1*TAU,co=Math.cos(phase),si=Math.sin(phase),weights=[Math.sin(3*phase+.4),Math.sin(7*phase+1.7),Math.sin(13*phase+.8)];
      const src=this.model.positions,p=this.positions,m=this.modes,water=this.waterSites.map(s=>s.coordinated?[0,0,0]:this.waterOffset(s.sourceSerial,phase));
      for(let i=0;i<src.length;i+=3){
        let x=src[i],y=src[i+1],z=src[i+2];
        if(this.molecularFluctuations){
          const j=i*3;x+=m[j]*weights[0]+m[j+3]*weights[1]+m[j+6]*weights[2];y+=m[j+1]*weights[0]+m[j+4]*weights[1]+m[j+7]*weights[2];z+=m[j+2]*weights[0]+m[j+5]*weights[1]+m[j+8]*weights[2];
          const w=this.waterVertex[i/3];if(w>=0){x+=water[w][0];y+=water[w][1];z+=water[w][2];}
        }
        p[i]=x*co-z*si;p[i+1]=y;p[i+2]=x*si+z*co;
      }
      const n=this.normals,t=this.model.triangles;n.fill(0);
      for(let i=0;i<t.length;i+=3){
        const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        for(const v of [a,b,c]){n[v]+=nx;n[v+1]+=ny;n[v+2]+=nz;}
      }
      for(let i=0;i<n.length;i+=3){const length=Math.hypot(n[i],n[i+1],n[i+2]);if(length>1e-12){n[i]/=length;n[i+1]/=length;n[i+2]/=length;}else{n[i]=0;n[i+1]=1;n[i+2]=0;}}
      return true;
    }
  };
})();
