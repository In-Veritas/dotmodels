'use strict';
// Focused numerical regression; no browser and no denser hidden surface.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const assetHashes={
  'right.js':'21888bf2bd170d78012f23051378455ba9534e9a59e4395502592d845f978074',
  'right.json':'53126b1e32225e85df7663a008f80df93465c47787a4772f4fc0c077ba08b09f',
  'right.ply':'5bef9040ee89ef70af38183c1037ca2e18cd9342e79afd72f9344ca99316dfe6',
  'right.glb':'d0a0f538685786cde23c2e3eb317bcfe6cf455222fe65c54d6221f9467af2ece',
  'humpback.js':'cad51cf70ab76acf91b6dd540bc79ecbc6eafe553d47a87f4c8b1d0f4ee74f20',
  'humpback.json':'b7691ed32bc24966aa08433dc25dd62b9a3cec02112f809d99dec0a58813ef55',
  'humpback.ply':'829afdc65b1cf2281e0abc29c43d44f0d882f07f08fcae2262075342faefad92',
  'humpback.glb':'1de971c2b8ecb393d2c54eac813ad0741a80ed5c9f79ac2e718413921a5977bf'
};
const oldPoseHashes={
  right:'651f49194bc0701b61a915282d90d87b1d50e5486283691b3f92719125906622',
  humpback:'45fd1dcf5384e138bc728d613537157a202fbce3b69b66b14bb94d30bff07aef'
};
const ctx={window:{},Float32Array,Float64Array,Uint8Array,Math,NaN};vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'swim-motion.js'),'utf8'),ctx);
function load(id){
  vm.runInContext(fs.readFileSync(path.join(root,'models/variants/spaced-2',id+'.js'),'utf8'),ctx);
  const d=ctx.window.DOTMODELS[id+':spaced-2'],model={...d.meta};
  for(const key of ['positions','normals','colors','sizes','triangles','lines']){
    const b=Buffer.from(d[key],'base64'),T=['triangles','lines'].includes(key)?Uint32Array:Float32Array;
    model[key]=new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  }
  return model;
}
for(const [file,expected] of Object.entries(assetHashes))assert.equal(sha(fs.readFileSync(path.join(root,'models/variants/spaced-2',file))),expected,file+' remains byte-identical');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'models/variants/catalog.json'),'utf8'));
assert.equal(catalog.length,3);assert.ok(catalog.every(m=>m.level==='spaced-2'),'Only retained 02 level');
const preservedPoses={};
for(const id of ['right','humpback']){
  const model=load(id),rig=new ctx.window.DotmodelsSwimming(model),hash=crypto.createHash('sha256');
  assert.deepEqual(catalog.find(m=>m.id===id),JSON.parse(fs.readFileSync(path.join(root,'models/variants/spaced-2',id+'.json'),'utf8')));
  for(let frame=0;frame<=120;frame++){
    rig.update(frame/120*rig.config.period);
    hash.update(Buffer.from(rig.positions.buffer));hash.update(Buffer.from(rig.normals.buffer));
  }
  preservedPoses[id]=hash.digest('hex');assert.equal(preservedPoses[id],oldPoseHashes[id],id+' 121 position/normal poses remain exact');
}
const model=load('blue'),rig=new ctx.window.DotmodelsSwimming(model);
assert.equal(model.revision,7);assert.ok(model.pointCount>=3500&&model.pointCount<=4000);
assert.equal(model.spacing.target,.10);assert.ok(model.spacing.medianEdge>.09&&model.spacing.medianEdge<.115);
assert.equal(model.landmarks.length,4);assert.equal(model.eyes.length,2);assert.equal(rig.config.period,5.3);
assert.equal(model.positions.length,model.pointCount*3);assert.equal(model.normals.length,model.pointCount*3);
assert.equal(model.triangles.length,model.triangleCount*3);assert.equal(model.lines.length,model.edgeCount*2);
assert.equal(model.topology.pointsAreVertices,true);assert.equal(model.topology.occlusionUsesSameVertices,true);
const eyeIndices=new Set(model.eyes.map(e=>e.center));
for(const e of model.eyes){assert.equal(e.style,'single-point');assert.equal(e.lid.length,0);assert.ok(e.position.every((v,k)=>Math.abs(v-model.positions[e.center*3+k])<1e-6));}
for(let i=0;i<model.pointCount;i++)assert.ok(Math.abs(model.sizes[i]-(eyeIndices.has(i)?1.65:1))<1e-6,'Point size unchanged');
const sourceHashes=Object.fromEntries(['positions','normals','colors','sizes','triangles','lines'].map(k=>[k,sha(Buffer.from(model[k].buffer))]));
const p=model.positions,t=model.triangles,edges=new Map(),used=new Set();
let minDoubleArea=Infinity,totalVolume=0;
for(let i=0;i<t.length;i+=3){
  const [a,b,c]=[t[i],t[i+1],t[i+2]];assert.ok(a<model.pointCount&&b<model.pointCount&&c<model.pointCount);
  assert.ok(a!==b&&b!==c&&a!==c);[a,b,c].forEach(v=>used.add(v));
  const u=[0,1,2].map(k=>p[b*3+k]-p[a*3+k]),v=[0,1,2].map(k=>p[c*3+k]-p[a*3+k]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  minDoubleArea=Math.min(minDoubleArea,Math.hypot(...n));
  totalVolume+=(p[a*3]*n[0]+p[a*3+1]*n[1]+p[a*3+2]*n[2])/6;
  for(const [from,to] of [[a,b],[b,c],[c,a]]){
    const key=Math.min(from,to)+','+Math.max(from,to),edge=edges.get(key)||{count:0,direction:0};
    edge.count++;edge.direction+=from<to?1:-1;edges.set(key,edge);
  }
}
assert.equal(used.size,model.pointCount);assert.ok(minDoubleArea>1e-10);assert.ok(totalVolume>0);
for(const edge of edges.values()){assert.equal(edge.count,2,'Closed manifold surface');assert.equal(edge.direction,0,'Consistent winding');}
assert.equal(edges.size,model.edgeCount);
for(let i=0;i<model.lines.length;i+=2)assert.ok(edges.has(model.lines[i]+','+model.lines[i+1]),'Wire uses the same mesh');
let end=0;for(const part of model.parts){assert.equal(part.start,end);end+=part.count;}assert.equal(end,model.pointCount);
const tail=model.parts.find(p=>p.name==='fluke_1').start,pectoral=model.parts.find(p=>p.name==='pectoral_1');
let tip=pectoral.start;for(let i=tip;i<pectoral.start+pectoral.count;i++)if(p[i*3+2]>p[tip*3+2])tip=i;
const lengths=[];for(let i=0;i<model.lines.length;i+=2){const a=model.lines[i]*3,b=model.lines[i+1]*3;lengths.push(Math.hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2]));}
let minEdgeRatio=Infinity,maxEdgeRatio=0,headTravel=0,tailMin=Infinity,tailMax=-Infinity,tipMin=Infinity,tipMax=-Infinity,maxRadius=0,maxNormalError=0;
let first;
for(let frame=0;frame<=240;frame++){
  rig.update(frame/240*rig.config.period);const q=rig.positions;
  if(!frame)first=Float32Array.from(q);
  if(frame===240)assert.ok(q.every((v,i)=>Math.abs(v-first[i])<1e-6),'Loop closes');
  assert.ok(q.every(Number.isFinite));
  for(let i=0;i<model.pointCount;i++){
    maxRadius=Math.max(maxRadius,Math.hypot(q[i*3],q[i*3+1],q[i*3+2]));
    const error=Math.abs(Math.hypot(...rig.normals.subarray(i*3,i*3+3))-1);assert.ok(error<1e-5);maxNormalError=Math.max(maxNormalError,error);
    if(p[i*3]<-3)headTravel=Math.max(headTravel,Math.hypot(q[i*3]-p[i*3],q[i*3+1]-p[i*3+1],q[i*3+2]-p[i*3+2]));
  }
  for(let i=0;i<model.lines.length;i+=2){const a=model.lines[i]*3,b=model.lines[i+1]*3,ratio=Math.hypot(q[a]-q[b],q[a+1]-q[b+1],q[a+2]-q[b+2])/lengths[i/2];minEdgeRatio=Math.min(minEdgeRatio,ratio);maxEdgeRatio=Math.max(maxEdgeRatio,ratio);}
  tailMin=Math.min(tailMin,q[tail*3+1]);tailMax=Math.max(tailMax,q[tail*3+1]);
  tipMin=Math.min(tipMin,q[tip*3+1]);tipMax=Math.max(tipMax,q[tip*3+1]);
}
assert.ok(minEdgeRatio>.70&&maxEdgeRatio<1.30);assert.ok(headTravel<.12);assert.ok(tailMax-tailMin>1.30);assert.ok(tipMax-tipMin>.10);
// The loop must match its velocity as well as its endpoint position.
const eps=1e-3,poseAt=time=>{rig.update(time);return Float32Array.from(rig.positions);};
const left=poseAt(-eps),zero=poseAt(0),right=poseAt(eps),period=poseAt(rig.config.period),periodRight=poseAt(rig.config.period+eps);
assert.ok(zero.every((v,i)=>Math.abs(v-period[i])<1e-6));assert.ok(right.every((v,i)=>Math.abs(v-periodRight[i])<1e-6));
let velocityMismatch=0;for(let i=0;i<zero.length;i++)velocityMismatch=Math.max(velocityMismatch,Math.abs((right[i]-zero[i])/eps-(zero[i]-left[i])/eps));
assert.ok(velocityMismatch<.004,'Smooth velocity at seam');
for(const [key,hash] of Object.entries(sourceHashes))assert.equal(sha(Buffer.from(model[key].buffer)),hash,'Immutable source '+key);
// Both downloadable formats carry precisely this mesh, in meters.
const glb=fs.readFileSync(path.join(root,'models/variants/spaced-2/blue.glb')),jsonLength=glb.readUInt32LE(12),g=JSON.parse(glb.subarray(20,20+jsonLength).toString());
assert.equal(g.accessors[0].count,model.pointCount);assert.equal(g.accessors[3].count,t.length);
const binaryStart=28+jsonLength,indices=g.bufferViews[3];
assert.equal(sha(glb.subarray(binaryStart+indices.byteOffset,binaryStart+indices.byteOffset+indices.byteLength)),sourceHashes.triangles);
const ply=fs.readFileSync(path.join(root,'models/variants/spaced-2/blue.ply')),headerEnd=ply.indexOf('end_header\n')+11,header=ply.subarray(0,headerEnd).toString();
assert.ok(header.includes('element vertex '+model.pointCount+'\n'));assert.ok(header.includes('element face '+model.triangleCount+'\n'));
assert.equal(ply.length-headerEnd,model.pointCount*29+model.triangleCount*13);
for(let i=0;i<t.length;i++)assert.equal(ply.readUInt32LE(headerEnd+model.pointCount*29+Math.floor(i/3)*13+1+(i%3)*4),t[i]);
const report={model:'blue',revision:model.revision,pointCount:model.pointCount,triangleCount:model.triangleCount,edgeCount:model.edgeCount,period:rig.config.period,
  spacing:model.spacing,sourceHashes,parts:model.parts,minDoubleArea,totalVolume,frames:241,minEdgeRatio,maxEdgeRatio,headTravel,tailExcursion:tailMax-tailMin,pectoralTipExcursion:tipMax-tipMin,maxRadius,maxNormalError,velocityMismatch,
  preservedAssets:assetHashes,preservedOtherWhalePoses:{framesPerSpecies:121,hashes:preservedPoses},browser:'Not run by this test'};
const out=path.join(root,'previews/blue-refinement');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));console.log('Blue refinement numerical checks passed.');
