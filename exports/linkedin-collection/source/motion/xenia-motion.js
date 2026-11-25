/* Xenia umbellata: coordinated tentacle pulses, independently phased polyps.
 * Rooted transported frames keep crowns and pinnules attached and preserve
 * centerline lengths. Authored kinematics, not calibrated biomechanics. */
"use strict";
(() => {
  const TAU=Math.PI*2,PERIOD=36,clamp=x=>Math.max(0,Math.min(1,x));
  const hash=x=>{const n=Math.sin(x*12.9898+78.233)*43758.5453;return n-Math.floor(n);};
  const normalize=v=>{const n=Math.hypot(...v)||1;return Array.from(v,x=>x/n);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const rotate=(v,q)=>{
    const[x,y,z]=v,[a,b,c,w]=q,tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x);
    return[x+w*tx+b*tz-c*ty,y+w*ty+c*tx-a*tz,z+w*tz+a*ty-b*tx];
  };

  const ease=x=>{x=clamp(x);return x*x*x*(x*(x*6-15)+10);};
  function pulse(time,part,delay=0){
    const slow=time/PERIOD*TAU;
    const cycle=time/PERIOD*part.pulseCycles+part.phase+.028*Math.sin(slow+part.phase*TAU)+.008*Math.sin(2*slow-part.phase*TAU)-delay;
    const t=((cycle%1)+1)%1;
    // Smooth contraction, a brief closed dwell, slower return, open dwell.
    return ease((t-.09)/.36)*(1-ease((t-.50)/.44));
  }
  // Ambient water is secondary to muscular pulsing and repeats at t=36.
  function current(time,point){
    const p=time/PERIOD*TAU,space=.16*point[0]-.05*point[1]+.11*point[2];
    return[
      .08+.17*Math.sin(2*p+space)+.055*Math.sin(3*p-.71+space*.6),
      .012*Math.sin(3*p+space+.6),
      .11*Math.sin(p+space*.8+.4)+.04*Math.sin(4*p+1.1)];
  }

  class Spine {
    constructor(part,model){
      this.part=part;this.rest=new Float64Array(part.spine);
      this.centers=new Float64Array(this.rest);this.parameters=part.stationParameters;
      this.count=this.parameters.length;this.quaternions=new Float64Array(this.count*4);
      for(let i=0;i<this.count;i++)this.quaternions[i*4+3]=1;
      this.seed=part.polypId*.71+(part.armId||0)*.47;this.delay=.06+.14*hash(this.seed+.73);
      this.flexibility=.88+.24*hash(this.seed+3.47);
      this.category=part.category;this.axis=part.axis||[0,1,0];
      const end=this.rest.length-3;
      this.direction=normalize([this.rest[end]-this.rest[0],this.rest[end+1]-this.rest[1],this.rest[end+2]-this.rest[2]]);
      this.curlAxis=part.curlAxis||normalize(cross(this.direction,this.axis));
      this.parent=null;this.attachment=null;
      // Each surface ring is carried by one real centerline station. The same
      // vertices continue to provide both dots and occluding triangles.
      this.offsets=new Float32Array(part.count*3);this.stations=new Uint16Array(part.count);
      for(let j=0;j<part.count;j++){
        const station=j===0?0:j===part.count-1?this.count-1:1+Math.floor((j-1)/part.sides);
        this.stations[j]=station;
        for(let k=0;k<3;k++)this.offsets[j*3+k]=model.positions[(part.start+j)*3+k]-this.rest[station*3+k];
      }
    }

    // Bind once in the undeformed parent. The same transform can later be
    // sampled by tests and child rigs; roots cannot drift away from the arm.
    bind(point){
      let best=Infinity,result;
      for(let j=0;j<this.count-1;j++){
        const k=j*3,d=[0,1,2].map(a=>this.rest[k+3+a]-this.rest[k+a]);
        const diff=[0,1,2].map(a=>point[a]-this.rest[k+a]);
        const t=clamp((diff[0]*d[0]+diff[1]*d[1]+diff[2]*d[2])/(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]));
        const offset=diff.map((v,a)=>v-t*d[a]),distance=offset[0]**2+offset[1]**2+offset[2]**2;
        if(distance<best){best=distance;result={segment:j,t,offset,frame:{rotation:new Float64Array(4),position:new Float64Array(3)}};}
      }
      return result;
    }

    sample(binding){
      const j=binding.segment,k=j*3,t=binding.t,q=binding.frame.rotation,qs=this.quaternions;
      let length=0;
      for(let a=0;a<4;a++){q[a]=qs[j*4+a]*(1-t)+qs[j*4+4+a]*t;length+=q[a]*q[a];}
      length=1/Math.sqrt(length);for(let a=0;a<4;a++)q[a]*=length;
      const[x,y,z]=binding.offset,a=q[0],b=q[1],c=q[2],w=q[3];
      const tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x),p=binding.frame.position;
      p[0]=this.centers[k]*(1-t)+this.centers[k+3]*t+x+w*tx+b*tz-c*ty;
      p[1]=this.centers[k+1]*(1-t)+this.centers[k+4]*t+y+w*ty+c*tx-a*tz;
      p[2]=this.centers[k+2]*(1-t)+this.centers[k+5]*t+z+w*tz+a*ty-b*tx;
      return binding.frame;
    }

    update(time,output){
      const parent=this.parent?this.parent.sample(this.attachment):{rotation:[0,0,0,1],position:Array.from(this.rest.subarray(0,3))};
      const inverse=[-parent.rotation[0],-parent.rotation[1],-parent.rotation[2],parent.rotation[3]];
      const flow=current(time-this.delay,parent.position),localFlow=rotate(flow,inverse);
      const torque=cross(this.direction,localFlow),phase=(time-this.delay)/PERIOD*TAU;
      const stem=this.category==='stalk',pedicel=this.category==='pedicel',pinnule=this.category==='pinnule',tentacle=this.category==='tentacle',rigid=this.category==='disc';
      const gain=stem?.30:pedicel?.42:pinnule?.09:.13;
      const closed=this.part.polypId>=0?pulse(time,this.part):0;
      const pa=parent.rotation[0],pb=parent.rotation[1],pc=parent.rotation[2],pw=parent.rotation[3],qs=this.quaternions;
      for(let j=0;j<this.count;j++){
        const s=this.parameters[j],rootWeight=s*s*(3-2*s);
        // Distal response lags the base. Every arm has its own compliance,
        // phase and small flutter in addition to the coherent bulk current.
        const delayed=phase-.11*s;
        const flutter=(pinnule?.007:.005)*s*s*Math.sin(5*delayed+this.seed-1.7*s);
        const curl=tentacle?pulse(time,this.part,.020*s)*(.48+1.75*rootWeight):pinnule?.32*closed*rootWeight:0;
        const bending=gain*this.flexibility*rootWeight;
        const bx=rigid?0:torque[0]*bending+this.curlAxis[0]*curl+flutter*.37;
        const by=rigid?0:torque[1]*bending+this.curlAxis[1]*curl+flutter*.23;
        const bz=rigid?0:torque[2]*bending+this.curlAxis[2]*curl-flutter*.61;
        const angle=Math.sqrt(bx*bx+by*by+bz*bz),scale=angle<1e-9?.5:Math.sin(angle*.5)/angle;
        const a=bx*scale,b=by*scale,c=bz*scale,w=Math.cos(angle*.5),k=j*4;
        qs[k]=pw*a+pa*w+pb*c-pc*b;qs[k+1]=pw*b-pa*c+pb*w+pc*a;
        qs[k+2]=pw*c+pa*b-pb*a+pc*w;qs[k+3]=pw*w-pa*a-pb*b-pc*c;
      }
      this.centers.set(parent.position,0);
      for(let j=1;j<this.count;j++){
        const k=j*3,q=j*4,x=this.rest[k]-this.rest[k-3],y=this.rest[k+1]-this.rest[k-2],z=this.rest[k+2]-this.rest[k-1];
        let a=qs[q-4]+qs[q],b=qs[q-3]+qs[q+1],c=qs[q-2]+qs[q+2],w=qs[q-1]+qs[q+3];
        const length=1/Math.sqrt(a*a+b*b+c*c+w*w);a*=length;b*=length;c*=length;w*=length;
        const tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x);
        this.centers[k]=this.centers[k-3]+x+w*tx+b*tz-c*ty;
        this.centers[k+1]=this.centers[k-2]+y+w*ty+c*tx-a*tz;
        this.centers[k+2]=this.centers[k-1]+z+w*tz+a*ty-b*tx;
      }
      const part=this.part;
      for(let j=0;j<part.count;j++){
        const s=this.stations[j],c=s*3,k=s*4,a=this.quaternions[k],b=this.quaternions[k+1],cQ=this.quaternions[k+2],w=this.quaternions[k+3];
        const x=this.offsets[j*3],y=this.offsets[j*3+1],z=this.offsets[j*3+2];
        const tx=2*(b*z-cQ*y),ty=2*(cQ*x-a*z),tz=2*(a*y-b*x),i=(part.start+j)*3;
        output[i]=this.centers[c]+x+w*tx+b*tz-cQ*ty;
        output[i+1]=this.centers[c+1]+y+w*ty+cQ*tx-a*tz;
        output[i+2]=this.centers[c+2]+z+w*tz+a*ty-b*tx;
      }
    }
  }

  window.DotmodelsXeniaMotion=class {
    constructor(model){
      this.model=model;this.positions=new Float32Array(model.positions);this.normals=new Float32Array(model.normals);
      this.parts=model.parts;this.motion=model.motion||{};this.config={kind:'xenia',period:PERIOD};this.time=NaN;
      this.spines=[];this.spinesByName=new Map();this.polyps=new Map();
      let maxRadius=0;
      for(let k=0;k<model.positions.length;k+=3)maxRadius=Math.max(maxRadius,Math.hypot(model.positions[k],model.positions[k+1],model.positions[k+2]));
      this.framingRadius=maxRadius+.9;
      for(const part of this.parts){
        if(part.category==='base')continue;
        const spine=new Spine(part,model);
        if(part.category==='pedicel')this.polyps.set(part.polypId,part);
        if(part.motionParent){
          spine.parent=this.spinesByName.get(part.motionParent);
          if(!spine.parent)throw new Error('Missing Xenia attachment: '+part.motionParent);
          spine.attachment=spine.parent.bind(spine.rest.subarray(0,3));
        }
        this.spines.push(spine);this.spinesByName.set(part.name,spine);
      }
    }

    currentAt(time,point=[0,0,0]){return current(time,point);}
    pulseAt(time,polypId){const part=this.polyps.get(polypId);return part?pulse(time,part):0;}

    update(time){
      if(!Number.isFinite(time))time=0;if(time===this.time)return false;this.time=time;
      const phaseTime=((time%PERIOD)+PERIOD)%PERIOD;
      this.positions.set(this.model.positions);
      for(const spine of this.spines)spine.update(phaseTime,this.positions);
      this.rebuildNormals();return true;
    }

    rebuildNormals(){
      const p=this.positions,n=this.normals,t=this.model.triangles;n.fill(0);
      for(let i=0;i<t.length;i+=3){
        const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
        const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
      }
      for(let i=0;i<n.length;i+=3){const length=Math.hypot(n[i],n[i+1],n[i+2]);if(length>1e-12){n[i]/=length;n[i+1]/=length;n[i+2]/=length;}else{n[i]=this.model.normals[i];n[i+1]=this.model.normals[i+1];n[i+2]=this.model.normals[i+2];}}
    }
  };
})();
