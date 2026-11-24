'use strict';
// Numerical contract and geometry checks; browser coverage lives in the
// collection viewer's tests. Run after the seven experiment assets exist.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const context={window:{},Float32Array,Float64Array,Uint32Array,Int32Array,Uint8Array,Math,Map,NaN};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'new-model-motion.js'),'utf8'),context);
const ids=process.argv.slice(2).length?process.argv.slice(2):['vaquita','orca','emperor-juvenile','emperor-adult','pike','insulin','clownfish-darwin-pair'];
const results=[];
const bytes=array=>Buffer.from(array.buffer,array.byteOffset,array.byteLength).toString('base64');
const distance=(p,a,b)=>Math.hypot(p[a*3]-p[b*3],p[a*3+1]-p[b*3+1],p[a*3+2]-p[b*3+2]);
for(const id of ids) {
  const candidates=[`models/experiments/${id}.js`,`models/experiments/${id}/${id}.js`,`models/experiments/${id}/model.js`];
  const file=candidates.find(file=>fs.existsSync(path.join(root,file)));
  assert.ok(file,`Missing ${id} model script`);
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context);
  const all=context.window.DOTMODELS || context.window.DOTMODELS_NEW || {};
  const data=all[id+':experiment'] || all[id+':experimental'] || all[id] || Object.values(all).find(data=>data.meta?.id===id);
  assert.ok(data,`Missing ${id} model global`);
  const model={...data.meta,id};
  for(const key of ['positions','normals','triangles','lines']) {
    const type=['triangles','lines'].includes(key)?Uint32Array:Float32Array;
    if(typeof data[key]==='string') {const buffer=Buffer.from(data[key],'base64');model[key]=new type(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));}
    else model[key]=new type(data[key]);
  }
  model.pointCount=model.positions.length/3;
  const rest=bytes(model.positions),restNormals=bytes(model.normals),triangles=bytes(model.triangles),rig=new context.window.DotmodelsNewMotion(model);
  const molecular=rig.config.kind==='molecule';
  const manifest=molecular?JSON.parse(fs.readFileSync(path.join(root,'models/experiments/insulin/source/insulin-detail-selection.json'))):null;
  const molecularAtoms=manifest?[...manifest.proteinAtoms,...manifest.contextAtoms]:[];
  const bySerial=new Map(molecularAtoms.map(atom=>[atom.serial,atom]));
  assert.ok(rig.config.period>0);
  assert.equal(rig.positions.length,model.positions.length);assert.equal(rig.normals.length,model.normals.length);
  const edges=[];
  if(model.lines.length)for(let i=0;i<model.lines.length;i+=2)edges.push([model.lines[i],model.lines[i+1]]);
  else for(let i=0;i<model.triangles.length;i+=3)for(let k=0;k<3;k++)edges.push([model.triangles[i+k],model.triangles[i+(k+1)%3]]);
  const lengths=edges.map(([a,b])=>distance(model.positions,a,b));
  let initial,minRatio=Infinity,maxRatio=0,maxTravel=0;
  let maxBondRelativeError=0,maxCoordinationError=0,maxDisulfideError=0,maxAtomDisplacement=0,nonRigidSignal=0;
  for(let frame=0;frame<=80;frame++) {
    const time=frame/80*rig.config.period;
    assert.equal(rig.update(time),true);assert.equal(rig.update(time),false);
    assert.ok(rig.positions.every(Number.isFinite),`${id} finite coordinates`);
    if(frame===0)initial=new Float32Array(rig.positions);
    for(let i=0;i<rig.positions.length;i++)maxTravel=Math.max(maxTravel,Math.abs(rig.positions[i]-initial[i]));
    if(frame===80)assert.ok(rig.positions.every((v,i)=>Math.abs(v-initial[i])<1e-5),`${id} cycle closes`);
    for(let i=0;i<rig.normals.length;i+=3)assert.ok(Math.abs(Math.hypot(rig.normals[i],rig.normals[i+1],rig.normals[i+2])-1)<.001,`${id} unit normals`);
    for(let i=0;i<edges.length;i++)if(lengths[i]>1e-7) {
      const [a,b]=edges[i],ratio=distance(rig.positions,a,b)/lengths[i];
      minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);
    }
    if(rig.config.kind==='fish')for(let i=1;i<rig.positions.length;i+=3){
      const part=rig.parts[rig.vertexPart[(i-1)/3]],feedingJaw=id==='pike' && (rig.motion.jawParts || []).includes(part?.name);
      const feedingSkull=id==='pike'&&model.positions[i-1]<-2.3&&['body','teeth_upper','eye_-1','eye_1'].includes(part?.name);
      assert.ok(Math.abs(rig.positions[i]-model.positions[i])<(feedingJaw?.95:feedingSkull?.28:.20),`${id} keeps swimming vertical motion small while the feeding jaw/skull articulate`);
    }
    if(molecular) {
      const positions=new Map(molecularAtoms.map(atom=>[atom.serial,rig.sampleMolecularPosition(atom.viewerPosition,time,atom.serial)]));
      const sourceDistance=(a,b)=>Math.hypot(...positions.get(a).map((v,k)=>v-positions.get(b)[k]))*model.units.angstromPerUnit;
      for(const bond of manifest.covalentBonds) {
        const length=sourceDistance(...bond.serials),error=Math.abs(length-bond.distanceAngstrom);
        maxBondRelativeError=Math.max(maxBondRelativeError,error/bond.distanceAngstrom);
        nonRigidSignal=Math.max(nonRigidSignal,error);
        if(bond.type==='disulfide')maxDisulfideError=Math.max(maxDisulfideError,error);
      }
      for(const contact of manifest.coordinationContacts)maxCoordinationError=Math.max(maxCoordinationError,Math.abs(sourceDistance(contact.atomSerial,contact.zincSerial)-contact.distanceAngstrom));
      const phase=time/rig.config.period*Math.PI*2,co=Math.cos(phase),si=Math.sin(phase);
      for(const atom of molecularAtoms) {
        const [x,y,z]=atom.viewerPosition,rigid=[x*co-z*si,y,x*si+z*co];
        const displacement=Math.hypot(...positions.get(atom.serial).map((v,k)=>v-rigid[k]))*model.units.angstromPerUnit;
        maxAtomDisplacement=Math.max(maxAtomDisplacement,displacement);
      }
    }
  }
  assert.equal(bytes(model.positions),rest,'Rest vertices untouched');assert.equal(bytes(model.normals),restNormals,'Rest normals untouched');assert.equal(bytes(model.triangles),triangles,'Topology untouched');
  assert.ok(maxTravel>.03,`${id} has visible geometric motion`);
  const rigid=rig.config.kind==='rigid';
  assert.ok(minRatio>(rigid?.999:molecular?.94:.70) && maxRatio<(rigid?1.001:molecular?1.06:1.30),`${id} edge distortion ${minRatio}..${maxRatio}`);
  if(molecular) {
    assert.ok(maxBondRelativeError<.06,'Covalent distances stay within6%');
    assert.ok(maxCoordinationError<.10,'Deposited Zn contacts stay within0.10Å');
    assert.ok(maxDisulfideError<.10,'S–S distances stay within0.10Å');
    assert.ok(maxAtomDisplacement<.5,'Sub-angstrom thermal illustration');
    assert.ok(nonRigidSignal>.002,'Fluctuations add real internal movement');
    const time=.317*rig.config.period;rig.update(time);const fluctuating=new Float32Array(rig.positions);
    assert.equal(rig.setMolecularFluctuations(false),true);assert.equal(rig.update(time),true,'Toggle invalidates paused pose');
    assert.ok(rig.positions.some((v,i)=>Math.abs(v-fluctuating[i])>.001));
    for(let i=0;i<edges.length;i++)if(lengths[i]>1e-7){const [a,b]=edges[i];assert.ok(Math.abs(distance(rig.positions,a,b)/lengths[i]-1)<.001,'Fluctuations off restores rigid inspection');}
    assert.equal(rig.setMolecularFluctuations(true),true);rig.update(time);
    assert.ok(rig.positions.every((v,i)=>v===fluctuating[i]),'Deterministic pose after toggle');
  }
  results.push({id,kind:rig.config.kind,period:rig.config.period,points:model.pointCount,minEdgeRatio:minRatio,maxEdgeRatio:maxRatio,maxCoordinateTravel:maxTravel,...(molecular?{maxBondRelativeError,maxCoordinationErrorAngstrom:maxCoordinationError,maxDisulfideErrorAngstrom:maxDisulfideError,maxAtomDisplacementAngstrom:maxAtomDisplacement}:{})});
}
fs.mkdirSync(path.join(root,'previews/new-model-motion'),{recursive:true});
fs.writeFileSync(path.join(root,'previews/new-model-motion/verification.json'),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results,null,2));
console.log('New collection motion checks passed.');
