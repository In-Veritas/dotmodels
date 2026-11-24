#!/usr/bin/env python3
"""Verify deposited selections, uniform coordinates and indexed point meshes."""
from pathlib import Path
from collections import Counter
import hashlib,json,math,sys
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_protein_collection import SPECS,parse_atoms

report=[]
for key,spec in SPECS.items():
    folder=ROOT/'models/experiments'/key;data=json.loads((folder/(key+'.json')).read_text());meta=data['meta']
    selection=json.loads((folder/'source/selection.json').read_text());source=folder/'source'/f"{spec['pdb']}.pdb"
    atoms={a.serial:a for a in parse_atoms(source)}
    assert meta['molecular'] and meta['motion']['kind']=='protein' and meta['molecule']['chains']==['A']
    assert meta['molecule']['sourceSHA256']==hashlib.sha256(source.read_bytes()).hexdigest()
    assert meta['molecule']['organism']==spec['organism'] and meta['molecule']['depositedVariant']==spec['mutations']
    assert not selection['generatedHydrogens'] and not selection['generatedSymmetryCopies']
    transform=meta['molecule']['uniformTransform'];axes=transform['rotationRows'];scale=transform['scale'];center=transform['centerAngstrom']
    for i in range(3):
        for j in range(3):assert abs(sum(a*b for a,b in zip(axes[i],axes[j]))-(1 if i==j else 0))<1e-12
    max_error=0
    for a in selection['proteinAtoms']+selection['contextAtoms']:
        actual=atoms[a['serial']];assert list(actual.xyz)==a['xyz'];assert a['element'] not in ('H','D')
        position=[sum((a['xyz'][k]-center[k])*axis[k] for k in range(3))*scale for axis in axes]
        max_error=max(max_error,math.dist(position,a['viewerPosition']))
    assert max_error<1e-12
    assert len([a for a in selection['proteinAtoms'] if a['atom']=='CA'])==meta['molecule']['residueCount']
    assert all(a['chain']=='A' for a in selection['proteinAtoms'])
    selected={a['serial']:a for a in selection['proteinAtoms']+selection['contextAtoms']}
    for bond in selection['covalentBonds']+selection['coordinationContacts']:
        a,b=(selected[i] for i in bond['serials']);assert abs(math.dist(a['xyz'],b['xyz'])-bond['distanceAngstrom'])<1e-12
    assert len([a for a in selection['contextAtoms'] if a['residue']=='HOH'])==meta['molecule']['waterCount']
    n=meta['pointCount'];assert 15000<n<30000 and len(data['positions'])==len(data['normals'])==len(data['colors'])==n*3
    assert all(math.isfinite(v) for name in ('positions','normals','colors','sizes') for v in data[name])
    assert all(data['colors'][i]==data['colors'][i+1]==data['colors'][i+2] for i in range(0,n*3,3))
    assert len(data['triangles'])==meta['triangleCount']*3
    edges=Counter()
    for i in range(0,len(data['triangles']),3):
        a,b,c=data['triangles'][i:i+3];assert 0<=min(a,b,c) and max(a,b,c)<n and len({a,b,c})==3
        for u,v in ((a,b),(b,c),(c,a)):edges[tuple(sorted((u,v)))]+=1
    assert set(edges.values())=={2},'Each point belongs to the same closed indexed surface'
    assert all(abs(math.hypot(*data['normals'][i:i+3])-1)<1e-6 for i in range(0,n*3,3))
    assert sum(p['count'] for p in meta['parts'])==n
    assert all(a['start']+a['count']==b['start'] for a,b in zip(meta['parts'],meta['parts'][1:]))
    assert len(meta['landmarks'])==4
    for mark in meta['landmarks']:
        assert len(mark['position'])==3 and mark['name']
        assert any(p['name']==mark.get('partName') or p.get('category')==mark.get('category') for p in meta['parts'])
    report.append(dict(id=key,pdb=spec['pdb'],points=n,triangles=meta['triangleCount'],residues=meta['molecule']['residueCount'],
        waterOxygens=meta['molecule']['waterCount'],disulfides=meta['molecule']['disulfideCount'],ligands=meta['molecule']['includedLigands'],
        omittedGaps=meta['molecule']['gapsNotReconstructed'],maxCoordinateTransformError=max_error,closed=True,neutralRGB=True))
out=ROOT/'previews/protein-collection';out.mkdir(parents=True,exist_ok=True)
(out/'source-geometry-verification.json').write_text(json.dumps(dict(passed=True,models=report),indent=2)+'\n')
print(json.dumps(report,indent=2));print('Source selection and geometry checks passed.')
