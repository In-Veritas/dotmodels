/* Experimental cruise gait. The approved rest mesh is never modified.
 * X is longitudinal (head negative), Y dorsal, Z lateral.
 * See docs/swimming.txt for sources and limits of this artistic rig. */
"use strict";
window.DotmodelsSwimming = class {
  static presets = {
    blue: {period:5.3,bend:.70,feather:.50,lag:.50,trim:.022,flipper:.075,root:[-2.14,-.35,.50]},
    right: {period:5.8,bend:.54,feather:.42,lag:.40,trim:.022,flipper:.090,root:[-2.04,-.48,.72]},
    humpback: {period:4.4,bend:.66,feather:.49,lag:.55,trim:.035,flipper:.140,root:[-2.13,-.43,.58]}
  };
  constructor(model) {
    this.model=model;this.config=window.DotmodelsSwimming.presets[model.id];
    this.positions=new Float32Array(model.positions.length);
    this.normals=new Float32Array(model.normals.length);
    this.parts=new Uint8Array(model.pointCount);
    for(const part of model.parts) {
      const code=part.name.startsWith('fluke')?1:part.name==='pectoral_-1'?2:part.name==='pectoral_1'?3:0;
      this.parts.fill(code,part.start,part.start+part.count);
    }
    this.samples=256;this.start=-1.25;this.tail=4.18;
    this.cx=new Float64Array(this.samples+1);this.cy=new Float64Array(this.samples+1);this.angle=new Float64Array(this.samples+1);
    this.lastTime=NaN;
  }
  update(time) {
    if(time===this.lastTime)return false;
    this.lastTime=time;
    const c=this.config, phase=time*Math.PI*2/c.period, N=this.samples, ds=(this.tail-this.start)/N;
    // Feathering leads the heave by a quarter cycle. X points aft, so an
    // upstroke lowers the trailing edge instead of presenting a flat paddle.
    const tailAngle=-c.feather*Math.cos(phase-c.lag);
    const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*t*(t*(t*6-15)+10);};
    this.cx[0]=this.start;this.cy[0]=0;
    // Integrating a unit tangent preserves centerline arc length. Transverse
    // sections rotate with it, instead of stretching a vertical sine offset.
    for(let i=0;i<=N;i++) {
      const u=i/N;
      const bend=c.bend*u*u*Math.sin(phase-c.lag*u);
      this.angle[i]=bend+smooth(.73,1,u)*(tailAngle-bend);
      if(i) {
        const theta=(this.angle[i-1]+this.angle[i])*.5;
        this.cx[i]=this.cx[i-1]+ds*Math.cos(theta);
        this.cy[i]=this.cy[i-1]+ds*Math.sin(theta);
      }
    }
    const bodyTrim=-c.trim*Math.sin(phase-c.lag*.6), ct=Math.cos(bodyTrim),st=Math.sin(bodyTrim);
    const heave=-.035*Math.sin(phase-c.lag*.6);
    const source=this.model.positions, output=this.positions;
    const tailCos=Math.cos(tailAngle), tailSin=Math.sin(tailAngle);
    for(let i=0;i<this.model.pointCount;i++) {
      let x=source[i*3],y=source[i*3+1],z=source[i*3+2];
      const part=this.parts[i];
      if(part===2 || part===3) {
        const side=part===2?-1:1, root=c.root;
        // Shoulder trim: blue r7 has a larger but still restrained excursion.
        // Its reduced whole-body trim keeps the head relatively stable.
        // The long humpback paddles stay almost rigid, with no rubber tips.
        const flap=side*c.flipper*(.82*Math.sin(phase+.65)+.18*Math.sin(phase*2+.3));
        const dy=y-root[1],dz=z-side*root[2];
        y=root[1]+dy*Math.cos(flap)-dz*Math.sin(flap);
        z=side*root[2]+dy*Math.sin(flap)+dz*Math.cos(flap);
      }
      if(part===1) {
        const dx=x-this.tail;
        x=this.cx[N]+dx*tailCos-y*tailSin;
        y=this.cy[N]+dx*tailSin+y*tailCos;
      } else if(x>this.start) {
        const s=Math.min(N,(x-this.start)/ds), j=Math.min(N-1,Math.floor(s)), f=s-j;
        const a=this.angle[j]+(this.angle[j+1]-this.angle[j])*f;
        const xx=this.cx[j]+(this.cx[j+1]-this.cx[j])*f;
        const yy=this.cy[j]+(this.cy[j+1]-this.cy[j])*f;
        const beyond=Math.max(0,x-this.tail);
        x=xx+beyond*Math.cos(a)-y*Math.sin(a);
        y=yy+beyond*Math.sin(a)+y*Math.cos(a);
      }
      output[i*3]=x*ct-y*st;
      output[i*3+1]=x*st+y*ct+heave;
      output[i*3+2]=z;
    }
    // Rebuild normals from the same deformed triangles used for occlusion.
    // Separate anatomical components retain their original topology.
    const normals=this.normals,triangles=this.model.triangles;
    normals.fill(0);
    for(let i=0;i<triangles.length;i+=3) {
      const a=triangles[i]*3,b=triangles[i+1]*3,d=triangles[i+2]*3;
      const ux=output[b]-output[a],uy=output[b+1]-output[a+1],uz=output[b+2]-output[a+2];
      const vx=output[d]-output[a],vy=output[d+1]-output[a+1],vz=output[d+2]-output[a+2];
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      for(const k of [a,b,d]){normals[k]+=nx;normals[k+1]+=ny;normals[k+2]+=nz;}
    }
    for(let i=0;i<normals.length;i+=3) {
      const length=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;
      normals[i]/=length;normals[i+1]/=length;normals[i+2]/=length;
    }
    return true;
  }
};
