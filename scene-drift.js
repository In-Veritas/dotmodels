/* Sparse water motes in world space. The camera follows a whale heading -X,
 * so suspended particles pass toward +X, with real perspective and occlusion. */
"use strict";
window.DotmodelsDrift = class {
  constructor(gl,options={}) {
    this.gl=gl;this.fullViewport=Boolean(options.fullViewport);
    this.slots=[
      {delay:1.4,period:25,life:10,y:-1.8,z:2.2,radius:.032,alpha:.34},
      {delay:8.7,period:32,life:12,y:1.3,z:-2.8,radius:.026,alpha:.24},
      {delay:17.9,period:37,life:11,y:-.2,z:.8,radius:.028,alpha:.28},
      {delay:4.6,period:29,life:10.5,y:.55,z:1.55,radius:.022,alpha:.22},
      {delay:12.2,period:34,life:11,y:-1.0,z:-1.4,radius:.024,alpha:.23}
    ];
    // Home has a camera-relative volume spanning the entire viewport. This
    // remains separate from the original sparse, world-space viewer tracks.
    this.ambientSlots=Array.from({length:16},(_,id)=>{
      const depth=.56+((id*7)%16)/15*.88,life=16+depth*10;
      return {id,depth,life,period:life+8+(id%4)*2,delay:id*.86-12,
        y:-.94+(id+.5)/16*1.88,size:.85+((id*11)%16)/15*2.8};
    });
    this.frame=[];
    const sources=[`#version 300 es
      layout(location=0) in vec3 position;
      layout(location=1) in float radius;
      layout(location=2) in float opacity;
      uniform mat4 view, projection;
      uniform float pixelScale, dpr;
      out float alpha;
      void main(){
        vec4 p=view*vec4(position,1.);
        gl_Position=projection*p;
        gl_PointSize=clamp(pixelScale*radius/max(2.,-p.z),.8,${this.fullViewport?'4.2':'3.2'})*dpr;
        alpha=opacity;
      }`, `#version 300 es
      precision highp float;
      in float alpha;
      uniform vec3 themePoint;
      out vec4 fragColor;
      void main(){
        float r=length(gl_PointCoord*2.-1.);
        if(r>1.)discard;
        float edge=max(fwidth(r),.1);
        fragColor=vec4(themePoint,alpha*(1.-smoothstep(1.-edge,1.,r)));
      }`];
    this.program=gl.createProgram();
    sources.forEach((source,i)=>{
      const shader=gl.createShader(i===0?gl.VERTEX_SHADER:gl.FRAGMENT_SHADER);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(this.program,shader);gl.deleteShader(shader);
    });
    gl.linkProgram(this.program);
    if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(this.program));
    this.uniforms=Object.fromEntries(['view','projection','pixelScale','dpr','themePoint'].map(n=>[n,gl.getUniformLocation(this.program,n)]));
    this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    this.data=new Float32Array((this.fullViewport?this.ambientSlots.length:this.slots.length)*5);
    gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.DYNAMIC_DRAW);
    for(const [index,size,offset] of [[0,3,0],[1,1,12],[2,1,16]]){
      gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,size,gl.FLOAT,false,20,offset);
    }
  }
  sample(time,transport=null) {
    if(time<=0)return [];
    if(this.fullViewport&&this.camera)return this.sampleAmbient(time,this.camera);
    const points=[],smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    for(const [id,s] of this.slots.entries()){
      const elapsed=time-s.delay;
      if(elapsed<0)continue;
      const cycle=Math.floor(elapsed/s.period),age=elapsed-cycle*s.period;
      if(age>=s.life)continue;
      const variation=Math.sin((cycle+1)*(id+3)*2.17);
      const fade=smooth(age/1.2)*smooth((s.life-age)/1.5);
      let x=-7+14*age/s.life,y=s.y+variation*.45,z=s.z+variation*.35;
      if(transport?.rig?.flowAt){
        // Suspended water stays in world space. Only the travelling camera
        // changes its apparent position; no rotation glued to either fish.
        const current=transport.rig.flowAt(transport.motionTime),born=transport.rig.flowAt(transport.motionTime-age);
        if(current&&born){
          const delta=current.cameraCenter.map((v,k)=>v-born.cameraCenter[k]);
          x=(current.orbital?variation*3.2:-4.8)-delta[0];y-=delta[1];z-=delta[2];
        }
      }
      points.push({id,x,y,z,radius:s.radius,alpha:s.alpha*fade});
    }
    return points;
  }
  sampleAmbient(time,camera){
    const points=[],p=camera.projection,v=camera.view;
    const distance=Math.max(3,Math.hypot(v[12],v[13],v[14]));
    const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    for(const s of this.ambientSlots){
      const elapsed=time-s.delay;if(elapsed<0)continue;
      const cycle=Math.floor(elapsed/s.period),age=elapsed-cycle*s.period;
      if(age>=s.life)continue;
      const variation=Math.sin((cycle+1)*(s.id+3)*2.17);
      const nx=-1.18+2.36*age/s.life;
      const ny=s.y+variation*.055+.025*Math.sin(age*.31+s.id);
      const depth=distance*s.depth*(1+.025*Math.sin(age*.13+s.id));
      const z=-depth,w=p[11]*z+p[15];
      // Unproject the full-frame track into the same view volume as the model.
      // Its depth therefore participates in real mesh occlusion.
      const cx=(nx*w-p[8]*z-p[12])/p[0],cy=(ny*w-p[9]*z-p[13])/p[5];
      const dx=cx-v[12],dy=cy-v[13],dz=z-v[14];
      const x=v[0]*dx+v[1]*dy+v[2]*dz,y=v[4]*dx+v[5]*dy+v[6]*dz;
      const worldZ=v[8]*dx+v[9]*dy+v[10]*dz;
      const fade=smooth(age/1.5)*smooth((s.life-age)/2);
      const pixelSize=s.size*(1+.04*Math.sin(age*.2+s.id));
      const radius=pixelSize*depth/Math.max(1,this.pixelScale);
      points.push({id:s.id,x,y,z:worldZ,radius,alpha:(.22+.18*(1.44-s.depth)/.88)*fade,
        screen:[nx,ny],depth,pixelSize});
    }
    return points;
  }
  draw(camera,dpr,viewportHeight,time,transport=null) {
    this.camera=camera;this.pixelScale=viewportHeight*camera.projection[5]*.5;
    this.frame=this.sample(time,transport);
    if(!this.frame.length)return;
    const gl=this.gl,u=this.uniforms;
    this.frame.forEach((p,i)=>this.data.set([p.x,p.y,p.z,p.radius,p.alpha],i*5));
    gl.useProgram(this.program);gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data);
    gl.uniformMatrix4fv(u.view,false,camera.view);gl.uniformMatrix4fv(u.projection,false,camera.projection);
    gl.uniform1f(u.pixelScale,viewportHeight*camera.projection[5]*.5);gl.uniform1f(u.dpr,dpr);
    gl.uniform3fv(u.themePoint,window.inVeritasTheme?.palette.point || [1,1,1]);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS,0,this.frame.length);
    gl.depthMask(true);
  }
};
