/* Reproducible still renderer for the actual indexed point models.
 * Uniform orthographic fits; no raster cutouts, invented particles or surfaces.
 * Separate point/surface programs preserve the Zen-safe depth-pass contract. */
'use strict';
(() => {
 const canvas=document.getElementById('scene');
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
 if(!gl)throw new Error('WebGL 2 is required for the cover exporter.');
 const vertex=`#version 300 es
 precision highp float;
 layout(location=0) in vec3 position;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec3 color;
 layout(location=3) in float radius;
 layout(location=4) in vec3 componentColor;
 uniform mat4 matrix;
 uniform vec3 cameraDirection, tint;
 uniform float pointPass,pointDiameter,mode;
 out vec3 ink;
 out float facing;
 void main(){
   gl_Position=matrix*vec4(position,1.);
   gl_Position.z-=pointPass*.00014;
   gl_PointSize=clamp(pointDiameter*radius,.8,16.);
   vec3 n=normalize(normal);
   facing=dot(n,cameraDirection);
   float light=.65+.35*max(dot(n,normalize(vec3(-.3,.8,1.))),0.);
   float rim=pow(1.-abs(facing),2.5);
   float tone=dot(color,vec3(.2126,.7152,.0722));
   ink=vec3(.14+pow(tone,.9)*light*.82+.04*rim);
   if(mode>.5&&mode<1.5)ink*=componentColor;
   else if(mode>1.5)ink=componentColor*(.83+.13*light);
   else ink*=tint;
   // A still cover is viewed much smaller than the interactive inspector.
   // Modest exposure only; no glow, blur, replacement pigment or extra points.
   ink=min(vec3(1.),ink*1.20);
 }`;
 const pointFragment=`#version 300 es
 precision highp float;
 in vec3 ink;in float facing;out vec4 fragColor;
 void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.||facing<-.02)discard;
 fragColor=vec4(ink,.90*(1.-smoothstep(.56,1.,r)));}`;
 const surfaceFragment=`#version 300 es
 precision highp float;out vec4 fragColor;
 void main(){fragColor=vec4(0.,0.,0.,1.);}`;
 function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
 function program(fragment){const p=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vertex),f=shader(gl.FRAGMENT_SHADER,fragment);
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  gl.deleteShader(v);gl.deleteShader(f);return {program:p,uniforms:Object.fromEntries(['matrix','cameraDirection','tint','pointPass','pointDiameter','mode'].map(k=>[k,gl.getUniformLocation(p,k)]))};}
 const points=program(pointFragment),surface=program(surfaceFragment),cache=new Map();
 const palette={A:'#00deff',B:'#ff4fa3',backbone:'#00deff',sidechain:'#ff4fa3',disulfide:'#ffd23f',water:'#91f55b',ion:'#b68aff',cofactor:'#ffad55',ligand:'#ff718d'};
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=a=>{const len=Math.hypot(...a);return a.map(v=>v/len);};
 function decode(str,Type){const s=atob(str),bytes=new Uint8Array(s.length);for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);return new Type(bytes.buffer);}
 async function load(id){
  if(cache.has(id))return cache.get(id);
  await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=`models/${id}.js`;s.onload=resolve;s.onerror=()=>reject(new Error('Missing snapshot '+id));document.head.append(s);});
  const source=window.DOTMODELS[id+':spaced-2'],m={...source.meta};
  for(const key of ['positions','normals','colors','sizes','triangles','lines'])m[key]=decode(source[key],['triangles','lines'].includes(key)?Uint32Array:Float32Array);
  const molecular=m.id==='insulin'||m.motion?.kind==='protein',coral=['coral','xenia'].includes(m.motion?.kind);
  const component=new Float32Array(m.colors.length).fill(1);
  if(coral)component.set(m.colors);
  else if(molecular)for(const part of m.parts){
   const key=part.category==='coordination'?'ion':m.id==='insulin'&&['backbone','sidechain'].includes(part.category)?part.chain:part.category;
   const color=rgb(palette[key]||'#eeeeee'),strength=m.id==='insulin'&&part.category==='sidechain'?.78:1;
   for(let i=part.start;i<part.start+part.count;i++)for(let k=0;k<3;k++)component[i*3+k]=color[k]*strength;
  }
  let rig;
  if(['blue','right','humpback'].includes(id))rig=new window.DotmodelsSwimming(m);
  else if(m.motion?.kind==='protein')rig=new window.DotmodelsProteinMotion(m);
  else if(m.motion?.kind==='whale-shark')rig=new window.DotmodelsWhaleSharkMotion(m);
  else if(m.motion?.kind==='coral')rig=new window.DotmodelsCoralMotion(m);
  else if(m.motion?.kind==='xenia')rig=new window.DotmodelsXeniaMotion(m);
  else rig=new window.DotmodelsNewMotion(m);
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buffers=[];
  for(const [location,data,size]of [[0,m.positions,3],[1,m.normals,3],[2,m.colors,3],[3,m.sizes,1],[4,component,3]]){
   const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,location<2?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,0,0);
  }
  const triangles=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.triangles,gl.STATIC_DRAW);
  const data={model:m,rig,vao,buffers,triangles,mode:coral?2:molecular?1:0};cache.set(id,data);return data;
 }
 function fit(positions,definition,width,height,scale){
  const {yaw,pitch}=definition,dir=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=unit(cross([0,1,0],dir)),up=cross(dir,right),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<positions.length;i+=3){const p=positions.subarray(i,i+3),q=[dot(p,right),dot(p,up),dot(p,dir)];for(let j=0;j<3;j++){min[j]=Math.min(min[j],q[j]);max[j]=Math.max(max[j],q[j]);}}
  const mid=min.map((v,i)=>(v+max[i])/2),r=definition.rect.map(v=>v*scale);
  const zoom=.93*Math.min(r[2]/(max[0]-min[0]),r[3]/(max[1]-min[1]));
  // All specimens share one depth scale in projected pixel units, permitting
  // a single scene-wide depth prepass even when their cover scales differ.
  const sx=2*zoom/width,sy=2*zoom/height,sz=-2*zoom/(4000*scale);
  const cx=r[0]+r[2]/2,cy=r[1]+r[3]/2;
  const matrix=new Float32Array([right[0]*sx,up[0]*sy,dir[0]*sz,0,right[1]*sx,up[1]*sy,dir[1]*sz,0,right[2]*sx,up[2]*sy,dir[2]*sz,0,
   cx*2/width-1-mid[0]*sx,1-cy*2/height-mid[1]*sy,-mid[2]*sz,1]);
  return {matrix,dir,zoom,bounds:[cx-(max[0]-min[0])*zoom/2,cy-(max[1]-min[1])*zoom/2,cx+(max[0]-min[0])*zoom/2,cy+(max[1]-min[1])*zoom/2]};
 }
 function use(binding,camera,pointDiameter,mode,tint,pointPass){const {program,uniforms:u}=binding;gl.useProgram(program);gl.uniformMatrix4fv(u.matrix,false,camera.matrix);gl.uniform3fv(u.cameraDirection,camera.dir);gl.uniform3fv(u.tint,tint);gl.uniform1f(u.pointDiameter,pointDiameter);gl.uniform1f(u.mode,mode);gl.uniform1f(u.pointPass,pointPass);}
 function probe(background){
  const p=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,p);
  const bg=background.map(v=>Math.round(v*255));let visible=0,leftSafe=0,colored=0,minX=canvas.width,minY=canvas.height,maxX=-1,maxY=-1;const ratio=canvas.width/1584;
  for(let i=0;i<p.length;i+=4)if(Math.max(Math.abs(p[i]-bg[0]),Math.abs(p[i+1]-bg[1]),Math.abs(p[i+2]-bg[2]))>12){
   const x=i/4%canvas.width,y=canvas.height-1-Math.floor(i/4/canvas.width);visible++;if(x<300*ratio&&y>160*ratio)leftSafe++;
   if(Math.max(p[i],p[i+1],p[i+2])-Math.min(p[i],p[i+1],p[i+2])>12)colored++;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  return {visible,colored,leftSafe,bounds:[minX,minY,maxX,maxY],webglError:gl.getError()};
 }
 window.renderCover=async(cover,definitions,scale=1,diagnostic={})=>{
  canvas.width=1584*scale;canvas.height=396*scale;gl.viewport(0,0,canvas.width,canvas.height);
  const bg=cover.background==='navy'?[.0078431373,.0196078431,.0352941176]:[0,0,0];
  gl.colorMask(true,true,true,true);gl.depthMask(true);gl.clearColor(...bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const records=[],prepared=[];
  for(const item of cover.items){
   const definition={...definitions.find(m=>m.id===item.id),...item},data=await load(item.id),{model:m,rig}=data;rig.update(definition.time);
   const pos=rig.positions,norm=rig.normals,camera=fit(pos,definition,canvas.width,canvas.height,scale);
   gl.bindVertexArray(data.vao);for(const [i,arr]of [[0,pos],[1,norm]]){gl.bindBuffer(gl.ARRAY_BUFFER,data.buffers[i]);gl.bufferSubData(gl.ARRAY_BUFFER,0,arr);}
   // High-resolution output doubles the point footprint and canvas together.
   // Per-vertex size multipliers remain exactly those of the approved asset.
   const multi=cover.kind==='composition';
   const diameter=(data.mode===0?(multi?2.45:3.1):data.mode===1?(multi?1.7:2.0):(multi?1.9:2.1))*scale;
   const tint=cover.background==='navy'?[.78,.90,1]:[1,1,1];
   prepared.push({data,camera,diameter,tint});
   records.push({id:m.id,points:m.pointCount,triangles:m.triangles.length/3,time:definition.time,yaw:definition.yaw,pitch:definition.pitch,pointDiameter:diameter/scale,bounds:camera.bounds.map(v=>v/scale),mode:data.mode});
  }
  gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);
  if(!diagnostic.xray){
   gl.colorMask(false,false,false,false);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);
   for(const {data,camera,diameter,tint} of prepared){gl.bindVertexArray(data.vao);use(surface,camera,diameter,data.mode,tint,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,data.triangles);gl.drawElements(gl.TRIANGLES,data.model.triangles.length,gl.UNSIGNED_INT,0);}
   gl.disable(gl.POLYGON_OFFSET_FILL);gl.colorMask(true,true,true,true);
  }else gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  for(const {data,camera,diameter,tint} of prepared){gl.bindVertexArray(data.vao);use(points,camera,diameter,data.mode,tint,1);gl.drawArrays(gl.POINTS,0,data.model.pointCount);}
  gl.depthMask(true);gl.finish();const stats=probe(bg);
  return {dataURL:canvas.toDataURL('image/png'),records,stats,width:canvas.width,height:canvas.height,background:bg};
 };
 window.coverRendererReady=true;
})();
