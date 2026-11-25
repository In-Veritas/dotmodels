/* Optional motion studies for the new collection. X points aft, Y up, Z lateral.
 * Artistic gaits, not dynamics simulations. Rest assets stay immutable.
 * See docs/new-model-motion.txt for the metadata contract and limitations. */
"use strict";
(() => {
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = x => { const t = clamp(x, 0, 1); return t*t*t*(t*(t*6-15)+10); };
  const smoothRate = x => x<=0 || x>=1 ? 0 : 30*x*x*(1-x)*(1-x);
  const feedingPulse=(time,start,peak,end)=>{
    if(time<=start||time>=end)return 0;
    const u=(time-start)/(end-start),mode=(peak-start)/(end-start),a=3,b=a*(1-mode)/mode;
    return (u/mode)**a*((1-u)/(1-mode))**b;
  };
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = a => { const n=Math.hypot(...a)||1; return a.map(v=>v/n); };
  const presets = {
    vaquita: {kind:'cetacean',period:10.8,strokeCycles:4,bank:.055,bend:.61,feather:.39,lag:.53,trim:.022,flipper:.065,bendStart:-.6,tailPivot:[3.15,0,0],root:[-2.10,-.42,.58]},
    orca: {kind:'cetacean',period:15.2,strokeCycles:4,bank:.040,bend:.58,feather:.40,lag:.48,trim:.020,flipper:.060,bendStart:-.45,tailPivot:[3.45,0,0],root:[-2.05,-.53,.77]},
    'emperor-juvenile': {kind:'fish',period:2.3,bend:.15,feather:.18,lag:.85,trim:.008,flipper:.34,pelvic:.045,finWave:.16,sway:.035,bendStart:.6,tailPivot:[3.0,0,0]},
    'emperor-adult': {kind:'fish',period:2.8,bend:.17,feather:.20,lag:.85,trim:.008,flipper:.32,pelvic:.045,finWave:.16,sway:.035,bendStart:.6,tailPivot:[3.0,0,0]},
    'emperor-family': {kind:'school',period:32},
    pike: {kind:'fish',period:3.1,bend:.29,feather:.27,lag:1.05,trim:.009,flipper:.085,pelvic:.040,finWave:.10,sway:.018,bendStart:-1.1,tailPivot:[3.5,0,0]},
    'clownfish-darwin': {kind:'fish',period:2.4,bend:.18,feather:.23,lag:.85,trim:.012,flipper:.21,pelvic:.035,pectoralRate:2,bendStart:.2,tailPivot:[2.8,0,0]},
    'clownfish-darwin-pair': {kind:'pair',period:14.4},
    insulin: {kind:'molecule',period:28}
  };

  window.DotmodelsNewMotion = class {
    static presets = presets;
    constructor(model) {
      this.model=model;
      this.motion=model.motion || model.meta?.motion || {};
      const base=presets[model.id] || {kind:'static',period:12};
      this.config={...base};
      const kind=this.motion.kind || this.motion.type;
      if(kind && ['cetacean','fish','pair','school','rigid','molecule','static'].includes(kind))this.config.kind=kind;
      if(model.id==='insulin')this.config.kind='molecule';
      this.variant=model.id==='pike'?'sequence':'cruise';
      this.variants=model.id==='pike'?[{id:'sequence',label:'Steady cruise + feeding burst'},{id:'cruise',label:'Steady cruise'}]:[{id:'cruise',label:'Default motion'}];
      this.cruisePeriod=this.config.period;
      // One extra complete cruise stroke lets the six-second reveal finish
      // before feeding. The capture itself keeps its approved timing/shape.
      this.feedingDelay=3.1;this.sequencePeriod=15.5;
      if(model.id==='pike')this.config.period=this.sequencePeriod;
      this.framingRadius=null;
      this.positions=new Float32Array(model.positions);
      this.normals=new Float32Array(model.normals || model.positions.length);
      this.count=model.positions.length/3;
      this.parts=model.parts || model.meta?.parts || [];
      this.partByName=new Map(this.parts.map(part=>[part.name,part]));
      this.dorsalAnchors=this.parts.map(part=>{
        if(this.config.kind!=='cetacean' || part.name!=='dorsal')return NaN;
        if(part.pivot)return part.pivot[0];
        let low=Infinity,high=-Infinity;
        for(let i=part.start;i<part.start+part.count;i++){low=Math.min(low,model.positions[i*3]);high=Math.max(high,model.positions[i*3]);}
        return (low+high)/2;
      });
      this.vertexPart=new Int32Array(this.count).fill(-1);
      this.parts.forEach((part,index)=>this.vertexPart.fill(index,part.start,part.start+part.count));
      this.finWeight=new Float32Array(this.count);this.finBase=new Float32Array(this.count);this.finPhase=new Float32Array(this.count);
      this.pairedSpans=this.parts.map(part=>{
        const side=part.name.endsWith('-1')?-1:1;
        const roots=part.name.startsWith('pectoral')?(this.motion.pectoralRoots || this.motion.pectoralPivots):this.motion.pelvicPivots;
        const pivot=part.pivot || roots?.[String(side)];
        if(!pivot)return 1;
        let span=0;for(let i=part.start;i<part.start+part.count;i++)span=Math.max(span,Math.hypot(model.positions[i*3]-pivot[0],model.positions[i*3+1]-pivot[1],model.positions[i*3+2]-pivot[2]));
        return span || 1;
      });
      for(const part of this.parts) {
        const profile=this.motion.finProfiles?.[part.name];
        if(!profile || profile.length<2)continue;
        const rows=profile.slice().sort((a,b)=>a[0]-b[0]);
        const freeSpan=Math.max(...rows.map(row=>Math.abs(row[2]-row[1])));
        for(let i=part.start;i<part.start+part.count;i++) {
          const x=model.positions[i*3],y=model.positions[i*3+1];
          let j=0;while(j<rows.length-2 && x>rows[j+1][0])j++;
          const a=rows[j],b=rows[j+1],f=clamp((x-a[0])/(b[0]-a[0]),0,1);
          const base=a[1]+(b[1]-a[1])*f,tip=a[2]+(b[2]-a[2])*f;
          this.finBase[i]=base;
          this.finWeight[i]=(part.name==='anal'?-1:1)*smooth((Math.abs(y-base)-.065)/Math.max(.01,freeSpan*.72));
          this.finPhase[i]=clamp((x-rows[0][0])/(rows[rows.length-1][0]-rows[0][0]),0,1);
        }
      }
      this.lastTime=NaN;
      this.molecularFluctuations=true;
      if(this.config.kind==='molecule') {
        const scale=1/(model.units?.angstromPerUnit || 4);
        const settings=this.motion.molecularFluctuations || {};
        this.molecularAmplitudes=(settings.collectiveAmplitudesAngstrom || [.09,.045,.018]).map(a=>a*scale);
        this.waterAmplitude=(settings.freeWaterAmplitudeAngstrom ?? .11)*scale;
        this.molecularModes=new Float32Array(this.count*9);
        for(let i=0;i<this.count;i++)this.molecularModes.set(this.molecularCoefficients(model.positions.subarray(i*3,i*3+3)),i*9);
        this.waterSites=this.motion.waterSites || [];
        this.waterBySerial=new Map(this.waterSites.map(site=>[site.sourceSerial,site]));
        this.waterVertex=new Int16Array(this.count).fill(-1);
        this.waterSites.forEach((site,index)=>{if(!site.coordinated)this.waterVertex.fill(index,site.start,site.start+site.count);});
        this.waterOffsets=new Float64Array(this.waterSites.length*3);
      }
      this.samples=192;
      this.curveX=new Float64Array(this.samples+1);
      this.curveY=new Float64Array(this.samples+1);
      this.curveAngle=new Float64Array(this.samples+1);
      this.start=this.motion.bendStart ?? this.config.bendStart ?? 0;
      const tail=this.motion.tailPivot ?? this.motion.tailRoot ?? this.config.tailPivot ?? [3.5,0,0];
      this.tail=typeof tail==='number'?[tail,0,0]:tail;
      this.members=[];
      if(this.config.kind==='pair' || this.config.kind==='school') {
        for(const [index,member] of (model.members || this.motion.members || []).entries()) {
          const localPositions=model.positions.slice(member.start*3,(member.start+member.count)*3);
          for(let i=0;i<localPositions.length;i++)localPositions[i]=(localPositions[i]-member.center[i%3])/member.scale;
          const triangles=[];
          for(let i=0;i<model.triangles.length;i+=3) {
            const face=[model.triangles[i],model.triangles[i+1],model.triangles[i+2]];
            if(face.every(v=>v>=member.start && v<member.start+member.count))triangles.push(...face.map(v=>v-member.start));
          }
          const parts=this.parts.filter(part=>part.name.startsWith(member.partPrefix)).map(part=>({
            ...part,name:part.name.slice(member.partPrefix.length),start:part.start-member.start,pivot:undefined}));
          const localModel={id:member.sourceId || 'clownfish-darwin',positions:localPositions,normals:model.normals.slice(member.start*3,(member.start+member.count)*3),
            triangles:new Uint32Array(triangles),pointCount:member.count,parts,motion:member.motion};
          const rig=new window.DotmodelsNewMotion(localModel);
          rig.config.period=this.config.kind==='school'?this.config.period/member.strokeCycles:index===0?2.4:1.8;
          this.members.push({...member,rig,phaseOffset:member.phaseOffset ?? (index===0?.25:1.65),burstOffset:index===0?0:1.1});
        }
        // Fixed complete-orbit framing, independent of the instantaneous pose.
        this.framingRadius=this.config.kind==='school'?5.4:4.8;
      }
      if(this.config.kind==='pair'){
        for(const member of this.members){member.rig.start=-1.12;member.rig.turnBend=-.18;}
        this.buildPairStrokeClocks();
      }
      if(this.config.kind==='school')this.buildSchoolPaths();
      // Use precisely the cruise camera fit. Its existing side margin already
      // contains this short feeding displacement; a radius override shrinks it.
      if(model.id==='pike')this.framingExtra=.46;
    }

    update(time) {
      if(!Number.isFinite(time))time=0;
      if(time===this.lastTime)return false;
      this.lastTime=time;
      // Reduce phase before trigonometry: stable after long viewing sessions.
      const phase=((time/this.config.period)%1+1)%1*TAU;
      const kind=this.config.kind;
      if(kind==='cetacean' || kind==='fish')this.aquatic(phase,kind==='fish');
      else if(kind==='pair')this.pair(time,phase);
      else if(kind==='school')this.school(time,phase);
      else if(kind==='molecule')this.molecule(phase);
      else if(kind==='rigid')this.rigid(phase);
      else this.positions.set(this.model.positions);
      this.rebuildNormals();
      if(this.model.id==='pike' || kind==='pair' || kind==='school')this.flowFrame=this.flowAt(time);
      return true;
    }

    setVariant(id) {
      if(id==='darting')id='sequence';
      if(!this.variants.some(item=>item.id===id))return false;
      if(this.variant===id)return false;
      this.variant=id;this.config.period=id==='sequence'?this.sequencePeriod:this.cruisePeriod;
      this.framingRadius=null;
      if(this.model.id==='pike')this.framingExtra=id==='sequence'?.46:0;
      this.lastTime=NaN;
      return true;
    }

    pairKinematics(index,time) {
      const phase=((time/this.config.period)%1+1)%1*TAU;
      const member=this.members[index],offset=member.burstOffset;
      const pulseIntegral=p=>.4*(56/70*Math.sin(2*p+offset)+28/140*Math.sin(4*p+2*offset)+8/210*Math.sin(6*p+3*offset)+1/280*Math.sin(8*p+4*offset));
      const travel=phase+pulseIntegral(phase)-pulseIntegral(0);
      const theta=2.45+index*Math.PI+travel,co=Math.cos(theta),si=Math.sin(theta);
      const rate=.6+(128*.4/35)*((1+Math.cos(2*phase+offset))/2)**4,thetaRate=rate*TAU/this.config.period;
      // Restore the complete tilted circle. The fish faces its actual tangent;
      // stronger body waves and distance-driven strokes supply the propulsion.
      const center=[.16+2.2*co,.065+.75*co,.05+2.2*si];
      const velocity=[-2.2*si*thetaRate,-.75*si*thetaRate,2.2*co*thetaRate];
      const speed=Math.hypot(...velocity),forward=velocity.map(v=>v/speed),aft=forward.map(v=>-v);
      const lateral=unit(cross(aft,[0,1,0])),up=cross(lateral,aft),pitch=Math.asin(forward[1]);
      return {center,worldCenter:center.slice(),velocity,displayVelocity:velocity.slice(),cameraVelocity:[0,0,0],cameraCenter:[0,0,0],forward,speed,aft,up,lateral,travel,rate,theta,pitch};
    }

    buildPairStrokeClocks() {
      const n=2048,dt=this.config.period/n;
      this.members.forEach((member,index)=>{
        const distance=new Float64Array(n+1),velocity=new Float64Array(n+1);
        for(let i=0;i<=n;i++)velocity[i]=this.pairKinematics(index,i*dt).speed;
        for(let i=1;i<=n;i++)distance[i]=distance[i-1]+(velocity[i-1]+4*this.pairKinematics(index,(i-.5)*dt).speed+velocity[i])*dt/6;
        member.strokeClock={distance,velocity,dt,total:distance[n],samples:n};
        member.strokeCycles=index===0?14:18;
      });
    }

    pairFrame(index,phase) {
      const time=phase/TAU*this.config.period,frame=this.pairKinematics(index,time),member=this.members[index],clock=member.strokeClock;
      const q=((phase/TAU)%1+1)%1,s=q*clock.samples,j=Math.min(clock.samples-1,Math.floor(s)),f=s-j;
      const f2=f*f,f3=f2*f;
      const distance=clock.distance[j]*(2*f3-3*f2+1)+clock.distance[j+1]*(-2*f3+3*f2)+clock.dt*(clock.velocity[j]*(f3-2*f2+f)+clock.velocity[j+1]*(f3-f2));
      frame.strokeProgress=distance/clock.total;
      frame.strokeRate=member.strokeCycles*frame.speed/clock.total;
      frame.strokePhase=TAU*member.strokeCycles*frame.strokeProgress+member.phaseOffset;
      return frame;
    }

    pair(time,phase) {
      for(const [index,member] of this.members.entries()) {
        const frame=this.pairFrame(index,phase);
        // Arc distance, not orbit angle, drives propulsion. More travelled
        // distance always gives proportionally more tail strokes.
        const effort=clamp((frame.rate-.6)/1.46,0,1);
        Object.assign(member.rig.config,{bend:.32+.12*effort,feather:.40+.15*effort,flipper:.30+.12*effort,finWave:.13,trim:.018});
        member.rig.update(frame.strokeProgress*member.strokeCycles*member.rig.config.period+member.phaseOffset*member.rig.config.period/TAU);
        member.frame=frame;
        const pose=member.rig.positions;
        for(let i=0;i<member.count;i++) {
          const local=i*3,k=(member.start+i)*3,x=pose[local]*member.scale,y=pose[local+1]*member.scale,z=pose[local+2]*member.scale;
          for(let d=0;d<3;d++)this.positions[k+d]=frame.center[d]+x*frame.aft[d]+y*frame.up[d]+z*frame.lateral[d];
        }
      }
    }

    schoolTargets(time) {
      const p=time/this.config.period*TAU;
      const adult=[-.15+.18*Math.sin(p),-.08+.12*Math.sin(2*p),.10*Math.sin(p+.6)];
      return [adult,...this.members.slice(1).map((member,j)=>{
        const offset=j*TAU/3,angle=p+offset+.20*Math.sin(2*p+offset*1.3);
        return [adult[0]+1.60*Math.sin(p+offset*.7)+.35*Math.sin(3*p+offset)+.30*(j-1),
          adult[1]+(3.22+.12*Math.sin(p+offset))*Math.cos(angle),
          adult[2]+(2.32+.12*Math.sin(2*p+offset))*Math.sin(angle)];
      })];
    }

    schoolCenters(time) {
      const centers=this.schoolTargets(time),future=this.schoolTargets(time+.65);
      // Anticipate a neighbour's path, instead of attaching four fixed lanes
      // to one transform. Juveniles yield more; the larger adult only trims.
      const response=centers.map(()=>[0,0,0]);
      for(let a=0;a<centers.length;a++)for(let b=a+1;b<centers.length;b++){
        const radii=a===0?[4.5,3.1,1.65]:[2.7,2.15,1.15];
        const delta=future[a].map((v,k)=>v-future[b][k]);
        const distance=Math.hypot(...delta.map((v,k)=>v/radii[k]));
        const near=smooth((1.65-distance)/.9),n=unit(delta.map((v,k)=>v/(radii[k]*radii[k])));
        const drift=future[b].map((v,k)=>(v-centers[b][k])-(future[a][k]-centers[a][k]));
        for(let k=0;k<3;k++){
          const steer=.26*near*n[k]-.10*near*drift[k];
          response[a][k]+=(a===0?.14:.5)*steer;
          response[b][k]-=(a===0?.86:.5)*steer;
        }
      }
      for(let i=0;i<centers.length;i++)for(let k=0;k<3;k++)centers[i][k]+=response[i][k];
      // Smooth rounded exclusion volumes protect body/fin clearance. This is
      // a display steering model, not a claim about wild mixed-age schooling.
      for(let pass=0;pass<3;pass++)for(let a=0;a<centers.length;a++)for(let b=a+1;b<centers.length;b++){
        const radii=a===0?[4.6,3.15,1.70]:[2.7,2.2,1.2];
        const delta=centers[a].map((v,k)=>v-centers[b][k]);
        const distance=Math.pow(delta.reduce((sum,v,k)=>sum+Math.pow(Math.abs(v)/radii[k],8),0),1/8);
        const shift=.18*smooth((1.18-distance)/.28)/Math.max(.01,distance);
        for(let k=0;k<3;k++){
          centers[a][k]+=(a===0?.04:.5)*delta[k]*shift;
          centers[b][k]-=(a===0?.96:.5)*delta[k]*shift;
        }
      }
      return centers;
    }

    buildSchoolPaths() {
      const n=768,dt=this.config.period/n;
      this.schoolSpeed=1.55;
      this.schoolPaths=this.members.map(()=>({positions:new Float64Array(n*3),tangents:new Float64Array(n*3),n,dt}));
      for(let j=0;j<n;j++)this.schoolCenters(j*dt).forEach((center,i)=>this.schoolPaths[i].positions.set(center,j*3));
      for(const path of this.schoolPaths)for(let j=0;j<n;j++)for(let k=0;k<3;k++)path.tangents[j*3+k]=(path.positions[((j+1)%n)*3+k]-path.positions[((j+n-1)%n)*3+k])/(2*dt);
      this.members.forEach((member,i)=>{
        const distance=new Float64Array(n+1),velocity=new Float64Array(n+1);
        member.strokeCycles=[12,16,18,17][i];
        for(let j=0;j<=n;j++)velocity[j]=this.schoolKinematics(i,j*dt).speed;
        for(let j=1;j<=n;j++)distance[j]=distance[j-1]+dt*(velocity[j-1]+4*this.schoolKinematics(i,(j-.5)*dt).speed+velocity[j])/6;
        member.strokeClock={distance,velocity,dt,total:distance[n],samples:n};
      });
    }

    schoolKinematics(index,time) {
      const path=this.schoolPaths[index],q=((time/this.config.period)%1+1)%1*path.n,j=Math.floor(q),next=(j+1)%path.n,f=q-j,f2=f*f,f3=f2*f;
      const center=[],displayVelocity=[];
      for(let k=0;k<3;k++){
        const a=path.positions[j*3+k],b=path.positions[next*3+k],u=path.tangents[j*3+k],v=path.tangents[next*3+k];
        center[k]=(2*f3-3*f2+1)*a+(-2*f3+3*f2)*b+path.dt*((f3-2*f2+f)*u+(f3-f2)*v);
        displayVelocity[k]=((6*f2-6*f)*a+(-6*f2+6*f)*b)/path.dt+(3*f2-4*f+1)*u+(3*f2-2*f)*v;
      }
      const cameraVelocity=[-this.schoolSpeed,0,0],cameraCenter=cameraVelocity.map(v=>v*time),velocity=displayVelocity.map((v,k)=>v+cameraVelocity[k]);
      const speed=Math.hypot(...velocity),forward=velocity.map(v=>v/speed),aft=forward.map(v=>-v),lateral=unit(cross(aft,[0,1,0])),up=cross(lateral,aft);
      return {center,displayVelocity,velocity,worldCenter:center.map((v,k)=>v+cameraCenter[k]),cameraCenter,cameraVelocity,speed,forward,aft,up,lateral,pitch:Math.asin(forward[1])};
    }

    school(time,phase) {
      this.frame={aft:[1,0,0],up:[0,1,0],lateral:[0,0,1],center:[0,0,0]};
      for(const [index,member] of this.members.entries()){
        const frame=this.schoolKinematics(index,time),clock=member.strokeClock,s=(phase/TAU)*clock.samples,j=Math.min(clock.samples-1,Math.floor(s)),f=s-j,f2=f*f,f3=f2*f;
        const distance=clock.distance[j]*(2*f3-3*f2+1)+clock.distance[j+1]*(-2*f3+3*f2)+clock.dt*(clock.velocity[j]*(f3-2*f2+f)+clock.velocity[j+1]*(f3-f2));
        frame.strokeProgress=distance/clock.total;frame.strokeRate=member.strokeCycles*frame.speed/clock.total;
        const effort=clamp(frame.speed/(clock.total/this.config.period)-1,-.45,.65);
        Object.assign(member.rig.config,{bend:.16*(1+.6*effort),feather:.20*(1+.5*effort),flipper:.34*(1+.5*effort),finWave:.17+.035*Math.max(0,effort)});
        const left=this.schoolKinematics(index,time-.04),right=this.schoolKinematics(index,time+.04);
        const turn=(right.forward[2]-left.forward[2])/.08;
        member.rig.turnBend=clamp(-.16*turn,-.10,.10);
        member.rig.update(frame.strokeProgress*member.strokeCycles*member.rig.config.period+member.phaseOffset*member.rig.config.period/TAU);
        member.frame={...frame,localCenter:frame.center.slice(),avoidance:Math.hypot(...frame.center.map((v,k)=>v-this.schoolTargets(time)[index][k]))};
        const pose=member.rig.positions;
        for(let i=0;i<member.count;i++){
          const local=i*3,k=(member.start+i)*3,x=pose[local]*member.scale,y=pose[local+1]*member.scale,z=pose[local+2]*member.scale;
          for(let d=0;d<3;d++)this.positions[k+d]=frame.center[d]+x*frame.aft[d]+y*frame.up[d]+z*frame.lateral[d];
        }
      }
    }

    dartFrame(phase,absoluteTime=phase/TAU*this.sequencePeriod) {
      const t=((phase/TAU)%1+1)%1*this.sequencePeriod-this.feedingDelay,u=(t-5.15)/.72,v=(t-6.5)/3.2;
      const progress=smooth(u),returnProgress=smooth(v);
      const x=-.46*progress+.46*returnProgress;
      const displaySpeed=-.46/.72*smoothRate(u)+.46/3.2*smoothRate(v);
      const cruisePhase=((absoluteTime/this.cruisePeriod)%1+1)%1*TAU,extra=smooth((t-5.15)/.9);
      const strokePhase=extra>0&&extra<1?cruisePhase+TAU*extra:cruisePhase;
      const rise=(t-5.05)/.16,fall=(t-5.95)/.48;
      const boost=smooth(rise)*(1-smooth(fall));
      const boostRate=smoothRate(rise)/.16*(1-smooth(fall))-smooth(rise)*smoothRate(fall)/.48;
      const lateralPhase=TAU*(t-5.05)/1.12;
      const z=.11*boost*Math.sin(lateralPhase),lateralSpeed=.11*(boostRate*Math.sin(lateralPhase)+boost*Math.cos(lateralPhase)*TAU/1.12);
      const yaw=.035*boost*Math.sin(lateralPhase-.6);
      // Capture expands from the oral aperture towards the gill chamber.
      // Stagger peaks and relaxation: never hold a rigid hinged mouth open.
      // Times are deliberately slowed for this illustrative cruise/burst loop.
      const pulse=(start,peak,end)=>feedingPulse(t,start,peak,end);
      const jawAngle=.365*pulse(5.20,5.49,6.06);
      const cranialElevation=.085*pulse(5.23,5.53,6.11);
      const buccalExpansion=pulse(5.29,5.58,6.18);
      const hyoidDepression=pulse(5.28,5.60,6.22);
      const opercularExpansion=pulse(5.38,5.84,6.36);
      const gularExpansion=pulse(5.30,5.64,6.34);
      const stage=boost>0?'strike':t>=5.87&&t<9.7?'recenter':'cruise';
      return {time:t,x,z,yaw,stage,progress,speed:Math.hypot(.42-displaySpeed,lateralSpeed),displaySpeed,lateralSpeed,strokePhase,boost,jawAngle,cranialElevation,buccalExpansion,hyoidDepression,opercularExpansion,gularExpansion};
    }

    buildDartCurve(phase) {
      const frame=this.dartFrame(phase,this.lastTime),N=this.samples,c=this.config,ds=(this.tail[0]-this.start)/N;
      this.frame=frame;
      this.curveX[0]=this.start;this.curveY[0]=0;
      for(let i=0;i<=N;i++) {
        const u=i/N,stroke=frame.strokePhase;
        const bend=(c.bend+.36*frame.boost)*u*u*Math.sin(stroke-(c.lag+.8*frame.boost)*u)
          +.20*frame.boost*Math.sin(Math.PI*u)*Math.sin(stroke-2.2*u+.5);
        const tailAngle=-(c.feather+.31*frame.boost)*Math.cos(stroke-c.lag-.35*frame.boost);
        this.curveAngle[i]=bend+smooth((u-.76)/.24)*(tailAngle-bend);
        if(i){const angle=(this.curveAngle[i-1]+this.curveAngle[i])/2;this.curveX[i]=this.curveX[i-1]+ds*Math.cos(angle);this.curveY[i]=this.curveY[i-1]+ds*Math.sin(angle);}
      }
      this.ds=ds;
    }

    // Absolute-time transport for water/particles. It is independent of update
    // order, frame rate, replay and scrub. Display coordinates travel with a
    // camera frame; world velocity includes that frame's steady translation.
    flowAt(time) {
      if(!Number.isFinite(time))time=0;
      if(this.model.id==='pike') {
        const phase=((time/this.sequencePeriod)%1+1)%1*TAU;
        const frame=this.variant==='sequence'?this.dartFrame(phase,time):{x:0,z:0,displaySpeed:0,lateralSpeed:0,jawAngle:0,stage:'cruise'};
        const center=[frame.x,0,frame.z],displayVelocity=[frame.displaySpeed,0,frame.lateralSpeed],cameraVelocity=[-.42,0,0];
        const cameraCenter=cameraVelocity.map(v=>v*time),worldCenter=center.map((v,k)=>v+cameraCenter[k]);
        const velocity=[-.42+frame.displaySpeed,0,frame.lateralSpeed],speed=Math.hypot(...velocity);
        return {center,worldCenter,velocity,displayVelocity,cameraVelocity,cameraCenter,forward:velocity.map(v=>v/speed),speed,stage:frame.stage,jawAngle:frame.jawAngle};
      }
      if(this.config.kind==='school'){
        const members=this.members.map((member,index)=>({...this.schoolKinematics(index,time),index,start:member.start,count:member.count}));
        const cameraVelocity=[-this.schoolSpeed,0,0],cameraCenter=cameraVelocity.map(v=>v*time);
        return {center:[0,0,0],worldCenter:cameraCenter,velocity:cameraVelocity,displayVelocity:[0,0,0],cameraVelocity,cameraCenter,forward:[-1,0,0],speed:this.schoolSpeed,members,stage:'school'};
      }
      if(this.config.kind==='pair') {
        const members=this.members.map((member,index)=>({...this.pairKinematics(index,time),index,start:member.start,count:member.count}));
        const mean=key=>[0,1,2].map(k=>members.reduce((sum,member)=>sum+member[key][k],0)/members.length);
        const velocity=mean('velocity'),speed=Math.hypot(...velocity);
        return {center:mean('center'),worldCenter:mean('worldCenter'),velocity,displayVelocity:mean('displayVelocity'),cameraVelocity:[0,0,0],cameraCenter:[0,0,0],forward:speed>1e-8?velocity.map(v=>v/speed):[-1,0,0],speed,members,orbital:true};
      }
      return null;
    }

    setMolecularFluctuations(enabled) {
      const value=Boolean(enabled);
      if(this.molecularFluctuations===value)return false;
      this.molecularFluctuations=value;
      // A paused viewer must recompute the same time after toggling detail.
      this.lastTime=NaN;
      return true;
    }

    molecularCoefficients(point) {
      const [x,y,z]=point,[a,b,c]=this.molecularAmplitudes;
      // Smooth, approximately volume-preserving collective fields. The same
      // field acts on adjacent atoms/bonds; no disconnected atom shaking.
      return [a*Math.sin(.52*y+.28*z),a*Math.sin(.47*z+.21*x),a*Math.sin(.45*x-.20*y),
        b*Math.sin(.8*y-.4*z),b*Math.sin(.9*z+.2*x),b*Math.sin(.75*x-.3*y),
        c*Math.sin(1.5*y+.5*z),c*Math.sin(1.6*z-.4*x),c*Math.sin(1.4*x+.6*y)];
    }

    waterOffset(serial,phase) {
      const seed=serial*.61803398875,amplitude=this.waterAmplitude;
      return [amplitude*Math.sin(13*phase+seed),amplitude*Math.sin(19*phase+seed*1.7),amplitude*Math.sin(23*phase+seed*2.3)];
    }

    molecule(phase) {
      if(!this.molecularFluctuations){this.rigid(phase);return;}
      const modes=this.molecularModes,src=this.model.positions,out=this.positions;
      const weights=[Math.sin(3*phase+.4),Math.sin(7*phase+1.7),Math.sin(17*phase+.8)];
      const co=Math.cos(phase),si=Math.sin(phase),center=this.motion.center || [0,0,0];
      this.waterSites.forEach((site,index)=>this.waterOffsets.set(site.coordinated?[0,0,0]:this.waterOffset(site.sourceSerial,phase),index*3));
      for(let i=0;i<this.count;i++) {
        const k=i*3,m=i*9,w=this.waterVertex[i];
        let x=src[k]+modes[m]*weights[0]+modes[m+3]*weights[1]+modes[m+6]*weights[2];
        let y=src[k+1]+modes[m+1]*weights[0]+modes[m+4]*weights[1]+modes[m+7]*weights[2];
        let z=src[k+2]+modes[m+2]*weights[0]+modes[m+5]*weights[1]+modes[m+8]*weights[2];
        if(w>=0){x+=this.waterOffsets[w*3];y+=this.waterOffsets[w*3+1];z+=this.waterOffsets[w*3+2];}
        x-=center[0];z-=center[2];
        out[k]=center[0]+x*co-z*si;out[k+1]=y;out[k+2]=center[2]+x*si+z*co;
      }
    }

    // Source-derived atom positions for contact verification and inspection.
    // The caller passes a rest position in viewer units, never source Å.
    sampleMolecularPosition(position,time,sourceSerial=null) {
      const phase=((time/this.config.period)%1+1)%1*TAU;
      let [x,y,z]=position;
      if(this.molecularFluctuations) {
        const m=this.molecularCoefficients(position),weights=[Math.sin(3*phase+.4),Math.sin(7*phase+1.7),Math.sin(17*phase+.8)];
        x+=m[0]*weights[0]+m[3]*weights[1]+m[6]*weights[2];
        y+=m[1]*weights[0]+m[4]*weights[1]+m[7]*weights[2];
        z+=m[2]*weights[0]+m[5]*weights[1]+m[8]*weights[2];
        const site=this.waterBySerial.get(sourceSerial);
        if(site && !site.coordinated){const offset=this.waterOffset(sourceSerial,phase);x+=offset[0];y+=offset[1];z+=offset[2];}
      }
      const center=this.motion.center || [0,0,0],co=Math.cos(phase),si=Math.sin(phase);
      x-=center[0];z-=center[2];
      return [center[0]+x*co-z*si,y,center[2]+x*si+z*co];
    }

    buildCurve(phase) {
      if(this.variant==='sequence'){this.buildDartCurve(phase);return;}
      const c=this.config,N=this.samples,ds=(this.tail[0]-this.start)/N;
      const tailAngle=-c.feather*Math.cos(phase-c.lag);
      this.curveX[0]=this.start;this.curveY[0]=0;
      for(let i=0;i<=N;i++) {
        const u=i/N,bend=c.bend*u*u*Math.sin(phase-c.lag*u);
        const blendStart=c.kind==='cetacean'?.64:.76;
        let angle=bend+smooth((u-blendStart)/(1-blendStart))*(tailAngle-bend);
        if(this.turnBend)angle+=this.turnBend*smooth(u);
        this.curveAngle[i]=angle;
        if(i) {
          const mean=(this.curveAngle[i-1]+angle)/2;
          this.curveX[i]=this.curveX[i-1]+ds*Math.cos(mean);
          this.curveY[i]=this.curveY[i-1]+ds*Math.sin(mean);
        }
      }
      this.ds=ds;
    }

    aquatic(phase,fish) {
      const cyclePhase=phase;
      if(!fish)phase*=this.config.strokeCycles || 1;
      this.buildCurve(phase);
      if(this.variant==='sequence')phase=this.frame.strokePhase;
      const c=this.config,src=this.model.positions,out=this.positions,N=this.samples;
      const trim=-c.trim*Math.sin(phase-c.lag*.6),ct=Math.cos(trim),st=Math.sin(trim);
      const heave=fish?0:-.018*Math.sin(phase-c.lag*.6);
      const transforms=this.parts.map(part=>{
        const match=part.name.match(/^(pectoral|pelvic)_([+-]?1)$/);
        if(!match)return null;
        const side=Number(match[2]),pectoral=match[1]==='pectoral';
        const roots=pectoral?(this.motion.pectoralRoots || this.motion.pectoralPivots):this.motion.pelvicPivots;
        const fallback=c.root?[c.root[0],c.root[1],side*c.root[2]]:[-1,-.4,side*.4];
        const pivot=part.pivot || roots?.[String(side)] || fallback;
        const amp=pectoral?c.flipper:(c.pelvic||0);
        // In angelfishes, two pectoral strokes per subtle caudal cycle.
        const hz=c.pectoralRate || (fish && this.model.id.startsWith('emperor-')?2:1);
        const controlPhase=fish?phase:cyclePhase;
        const angle=side*amp*(.88*Math.sin(hz*controlPhase+.65)+.12*Math.sin(hz*controlPhase*2+.3));
        return {pivot,cos:Math.cos(angle),sin:Math.sin(angle)};
      });
      for(let i=0;i<this.count;i++) {
        const k=i*3,pi=this.vertexPart[i],part=this.parts[pi];
        let x=src[k],y=src[k+1],z=src[k+2];
        if(this.model.id==='pike' && this.variant==='sequence') {
          const f=this.frame,lower=(this.motion.jawParts || ['jaw']).includes(part?.name);
          const head=part?.name==='body'||part?.name==='teeth_upper'||part?.name?.startsWith('eye_');
          if(lower && this.motion.jawPivot) {
            const pivot=this.motion.jawPivot,dx=x-pivot[0],dy=y-pivot[1],co=Math.cos(f.jawAngle),si=Math.sin(f.jawAngle);
            // Keep the dentary and its teeth rigid; the hinge follows a
            // small ventral displacement while soft throat tissue expands.
            x=pivot[0]+dx*co-dy*si;
            x+=.014*f.gularExpansion;
            y=pivot[1]+dx*si+dy*co-.020*f.hyoidDepression;
          }else if(head){
            const skull=1-smooth((x+2.9)/1.05);
            const angle=-f.cranialElevation*skull,co=Math.cos(angle),si=Math.sin(angle),dx=x+2.30,dy=y-.08;
            x=-2.30+dx*co-dy*si;y=.08+dx*si+dy*co;
            if(part.name==='body'){
              // Suspensorial cheeks widen before the more posterior opercula.
              // Eyes/upper teeth follow the skull; no telescoping upper jaw.
              const cheek=smooth((src[k]+3.50)/.55)*(1-smooth((src[k]+2.45)/.62));
              const gill=smooth((src[k]+2.95)/.40)*(1-smooth((src[k]+2.05)/.48));
              const lateral=1-smooth((src[k+1]-.10)/.50),floor=1-smooth((src[k+1]+.60)/1.15);
              z*=1+lateral*(.14*f.buccalExpansion*cheek+.09*f.opercularExpansion*gill);
              y-=.10*f.hyoidDepression*cheek*floor+.020*f.opercularExpansion*gill*floor;
              if(cheek>0&&f.gularExpansion>0){
                // A small local pressure bulge travels backwards through the
                // gular floor. Left/right timing differs by only a few ms;
                // the bony jaws remain rigid and the snout never telescopes.
                const along=clamp((src[k]+3.50)/1.65,0,1),side=Math.tanh(src[k+2]*3);
                const pressure=f.gularExpansion*feedingPulse(f.time-.10*along-.012*side,5.30,5.60,6.21);
                z*=1+.020*pressure*cheek*lateral;
                y-=.018*pressure*cheek*floor;
                x+=.009*pressure*cheek*floor;
              }
            }
          }
        }
        const tr=transforms[pi];
        if(tr) {
          const [px,py,pz]=tr.pivot;
          if(fish) {
            const dx=x-px,dz=z-pz;x=px+dx*tr.cos-dz*tr.sin;z=pz+dx*tr.sin+dz*tr.cos;
            if(c.finWave) {
              const fraction=clamp(Math.hypot(x-px,y-py,z-pz)/this.pairedSpans[pi],0,1);
              const angle=c.finWave*.4*smooth(fraction)*Math.sin(phase*3-1.4*fraction),co=Math.cos(angle),si=Math.sin(angle),dy=y-py,zz=z-pz;
              y=py+dy*co-zz*si;z=pz+dy*si+zz*co;
            }
          }
          else {const dy=y-py,dz=z-pz;y=py+dy*tr.cos-dz*tr.sin;z=pz+dy*tr.sin+dz*tr.cos;}
        }
        if(fish && c.finWave && this.finWeight[i]) {
          const weight=this.finWeight[i],u=this.finPhase[i],base=this.finBase[i];
          const angle=c.finWave*weight*(.72*Math.sin(phase*2-2.6*u)+.28*Math.sin(phase*3-4.2*u+.5));
          const co=Math.cos(angle),si=Math.sin(angle),dy=y-base;
          y=base+dy*co-z*si;z=dy*si+z*co;
        }
        const fluke=part && (fish?part.name==='caudal' || part.name==='tail':part.name.startsWith('fluke'));
        const dorsalAnchor=this.dorsalAnchors[pi],rigidDorsal=Number.isFinite(dorsalAnchor);
        // The caudal foil is rigid at its base. Other cross-sections follow an
        // arc-length-preserving centerline, in XY for cetaceans, XZ for fish.
        if(fluke || rigidDorsal || x>this.start) {
          const sample=fluke?N:clamp(((rigidDorsal?dorsalAnchor:x)-this.start)/this.ds,0,N);
          const j=Math.min(N-1,Math.floor(sample)),f=sample-j;
          const a=this.curveAngle[j]+(this.curveAngle[j+1]-this.curveAngle[j])*f;
          const xx=this.curveX[j]+(this.curveX[j+1]-this.curveX[j])*f;
          const yy=this.curveY[j]+(this.curveY[j+1]-this.curveY[j])*f;
          const dx=fluke?x-this.tail[0]:rigidDorsal?x-Math.max(this.start,dorsalAnchor):Math.max(0,x-this.tail[0]);
          const transverse=fish?z:y,co=Math.cos(a),si=Math.sin(a);
          x=xx+dx*co-transverse*si;
          if(fish)z=yy+dx*si+transverse*co;else y=yy+dx*si+transverse*co;
        }
        if(fish) {
          const zz=x*st+z*ct,roll=(c.sway||0)*.4*Math.sin(phase+.3),co=Math.cos(roll),si=Math.sin(roll);
          out[k]=x*ct-z*st;out[k+1]=y*co-zz*si+(c.sway||0)*Math.sin(phase*2+.4);out[k+2]=y*si+zz*co;
        }
        else {
          const yy=x*st+y*ct+heave,bank=(c.bank || 0)*Math.sin(cyclePhase+.4),co=Math.cos(bank),si=Math.sin(bank);
          out[k]=x*ct-y*st;out[k+1]=yy*co-z*si;out[k+2]=yy*si+z*co;
        }
      }
      if(this.variant==='sequence') {
        const frame=this.frame,co=Math.cos(frame.yaw),si=Math.sin(frame.yaw);
        this.frame=frame;
        for(let i=0;i<this.count;i++) {
          const k=i*3,x=out[k],z=out[k+2];
          out[k]=frame.x+x*co-z*si;out[k+2]=frame.z+x*si+z*co;
        }
      }
    }

    rigid(phase) {
      const src=this.model.positions,out=this.positions,co=Math.cos(phase),si=Math.sin(phase);
      const center=this.motion.center || [0,0,0];
      for(let i=0;i<this.count;i++) {
        const k=i*3,x=src[k]-center[0],z=src[k+2]-center[2];
        out[k]=center[0]+x*co-z*si;out[k+1]=src[k+1];out[k+2]=center[2]+x*si+z*co;
      }
    }

    rebuildNormals() {
      const n=this.normals,p=this.positions,t=this.model.triangles;
      n.fill(0);
      for(let i=0;i<t.length;i+=3) {
        const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
        const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
        const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
      }
      for(let i=0;i<n.length;i+=3) {
        const len=Math.hypot(n[i],n[i+1],n[i+2]);
        if(len>1e-12){n[i]/=len;n[i+1]/=len;n[i+2]/=len;}
        else {n[i]=0;n[i+1]=1;n[i+2]=0;}
      }
    }
  };
})();
