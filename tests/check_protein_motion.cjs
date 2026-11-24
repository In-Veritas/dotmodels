'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),ctx={window:{},Float32Array,Float64Array,Int16Array,Map,Math};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'protein-motion.js'),'utf8'),ctx);
const ids=['human-myoglobin','whale-myoglobin','rvfv-nucleoprotein','hantaan-gn'],results=[];
for(const id of ids){
 const dir=path.join(root,'models/experiments',id),data=JSON.parse(fs.readFileSync(path.join(dir,id+'.json'))),manifest=JSON.parse(fs.readFileSync(path.join(dir,'source/selection.json')));
 const model={...data.meta};for(const name of ['positions','normals','triangles','lines'])model[name]=new (['triangles','lines'].includes(name)?Uint32Array:Float32Array)(data[name]);
 const rig=new ctx.window.DotmodelsProteinMotion(model),rest=model.positions.slice(),normals=model.normals.slice(),triangles=model.triangles.slice(),atoms=[...manifest.proteinAtoms,...manifest.contextAtoms];
 let first,minRatio=1,maxRatio=1,maxBondError=0,maxContactError=0,maxAtomDisplacement=0,maxRadius=0,signal=0;
 const edges=[];for(let i=0;i<model.lines.length;i+=2){const a=model.lines[i]*3,b=model.lines[i+1]*3;edges.push([a,b,Math.hypot(rest[a]-rest[b],rest[a+1]-rest[b+1],rest[a+2]-rest[b+2])]);}
 for(let f=0;f<=80;f++){
  const time=f/80*28;assert.equal(rig.update(time),true);assert.equal(rig.update(time),false);if(!f)first=rig.positions.slice();
  assert.ok(rig.positions.every(Number.isFinite));for(let i=0;i<rig.normals.length;i+=3)assert.ok(Math.abs(Math.hypot(...rig.normals.subarray(i,i+3))-1)<.001);
  for(const[a,b,length]of edges){const ratio=Math.hypot(rig.positions[a]-rig.positions[b],rig.positions[a+1]-rig.positions[b+1],rig.positions[a+2]-rig.positions[b+2])/length;minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);}
  const moved=new Map(atoms.map(a=>[a.serial,rig.sampleMolecularPosition(a.viewerPosition,time,a.serial)]));
  const distance=(a,b)=>Math.hypot(...moved.get(a).map((v,d)=>v-moved.get(b)[d]))*model.units.angstromPerUnit;
  for(const bond of manifest.covalentBonds){const error=Math.abs(distance(...bond.serials)-bond.distanceAngstrom);maxBondError=Math.max(maxBondError,error/bond.distanceAngstrom);signal=Math.max(signal,error);}
  for(const bond of manifest.coordinationContacts)maxContactError=Math.max(maxContactError,Math.abs(distance(...bond.serials)-bond.distanceAngstrom));
  const angle=time/28*Math.PI*2,co=Math.cos(angle),si=Math.sin(angle);
  for(const a of atoms){const[x,y,z]=a.viewerPosition,rigid=[x*co-z*si,y,x*si+z*co];maxAtomDisplacement=Math.max(maxAtomDisplacement,Math.hypot(...moved.get(a.serial).map((v,d)=>v-rigid[d]))*model.units.angstromPerUnit);}
  for(let i=0;i<rig.positions.length;i+=3)maxRadius=Math.max(maxRadius,Math.hypot(...rig.positions.subarray(i,i+3)));
 }
 assert.ok(rig.positions.every((v,i)=>Math.abs(v-first[i])<1e-5),'Closed28s loop');assert.ok(model.positions.every((v,i)=>v===rest[i]));assert.ok(model.normals.every((v,i)=>v===normals[i]));assert.ok(model.triangles.every((v,i)=>v===triangles[i]));
 assert.ok(minRatio>.95&&maxRatio<1.05,`${id} edge ratios ${minRatio}..${maxRatio}`);assert.ok(maxBondError<.04);assert.ok(maxContactError<.08);assert.ok(maxAtomDisplacement<.35);assert.ok(signal>.001);assert.ok(maxRadius<rig.framingRadius);
 const time=7.123;rig.update(time);const on=rig.positions.slice();assert.equal(rig.setMolecularFluctuations(false),true);assert.equal(rig.update(time),true);assert.ok(rig.positions.some((v,i)=>Math.abs(v-on[i])>.001));
 for(const[a,b,length]of edges)assert.ok(Math.abs(Math.hypot(rig.positions[a]-rig.positions[b],rig.positions[a+1]-rig.positions[b+1],rig.positions[a+2]-rig.positions[b+2])/length-1)<.001);
 rig.setMolecularFluctuations(true);rig.update(time);assert.ok(rig.positions.every((v,i)=>v===on[i]));
 results.push({id,phases:81,period:28,minEdgeRatio:minRatio,maxEdgeRatio:maxRatio,maxBondRelativeError:maxBondError,maxMetalContactErrorAngstrom:maxContactError,maxAtomDisplacementAngstrom:maxAtomDisplacement,maxRadius,framingRadius:rig.framingRadius});console.log(id,'passed');
}
fs.mkdirSync(path.join(root,'previews/protein-collection'),{recursive:true});fs.writeFileSync(path.join(root,'previews/protein-collection/motion-verification.json'),JSON.stringify({passed:true,models:results},null,2)+'\n');console.log(JSON.stringify(results,null,2));
