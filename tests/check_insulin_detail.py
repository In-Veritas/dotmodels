#!/usr/bin/env python3
"""Source, layer and geometry invariants for the detailed 1MSO subset."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import math
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from build_insulin_detail import read_atoms, select_protein

directory=ROOT/'models/experiments/insulin'
data=json.loads((directory/'insulin.json').read_text())
manifest=json.loads((directory/'source/insulin-detail-selection.json').read_text())
meta=data['meta'];p=data['positions'];triangles=data['triangles'];colors=data['colors']
source=(directory/'source/1MSO.pdb').read_bytes()
assert hashlib.sha256(source).hexdigest()==manifest['sourceSHA256']==meta['molecule']['sourceSHA256']
deposited={atom.serial:atom for atom in read_atoms()}
protein,_=select_protein(list(deposited.values()))
assert set(atom.serial for atom in protein)==set(atom['serial'] for atom in manifest['proteinAtoms'])
assert {atom['chain'] for atom in manifest['proteinAtoms']}=={'A','B'}
assert len({(atom['chain'],atom['number']) for atom in manifest['proteinAtoms']})==51
assert not manifest['generatedHydrogens'] and not manifest['generatedSymmetryCopies']
selected=manifest['proteinAtoms']+manifest['contextAtoms']
for atom in selected:
    original=deposited[atom['serial']]
    assert tuple(atom['xyz'])==original.xyz
    assert atom['element'] not in ('H','D')
    assert atom['occupancy']==original.occupancy
    assert atom['bFactor']==original.bFactor
waters=[atom for atom in manifest['contextAtoms'] if atom['residue']=='HOH']
ions=[atom for atom in manifest['contextAtoms'] if atom['residue']=='ZN']
assert len(waters)==29 and len(ions)==1
assert (ions[0]['chain'],ions[0]['number'],ions[0]['occupancy'])==('D',501,.33)
assert all(atom['occupancy']>=.99 and atom['bFactor']<=25 for atom in waters)
for contact in manifest['waterNearestPolarContacts']:
    water,protein_atom=(deposited[contact[k]] for k in ('waterSerial','nearestProteinSerial'))
    assert protein_atom.element in ('N','O','S')
    assert math.dist(water.xyz,protein_atom.xyz)<=3.4
    assert abs(math.dist(water.xyz,protein_atom.xyz)-contact['distanceAngstrom'])<1e-10

# Verify every shown metal contact is present in the deposited identity-unit
# CONECT records; no donor/symmetry partner is generated to fill an octahedron.
conect=set()
for line in source.decode().splitlines():
    if line.startswith('CONECT'):
        indices=[int(line[k:k+5]) for k in range(6,len(line),5) if line[k:k+5].strip()]
        for serial in indices[1:]:conect.add(tuple(sorted((indices[0],serial))))
for contact in manifest['coordinationContacts']:
    assert tuple(sorted((contact['atomSerial'],contact['zincSerial']))) in conect
assert len(manifest['coordinationContacts'])==2
for bond in manifest['covalentBonds']:
    a,b=(deposited[serial] for serial in bond['serials'])
    assert abs(math.dist(a.xyz,b.xyz)-bond['distanceAngstrom'])<1e-10
    if bond['type']=='disulfide':assert tuple(sorted(bond['serials'])) in conect

# All source coordinates share the same rigid orientation + uniform scale.
angstrom_per_unit=meta['units']['angstromPerUnit']
for i in range(0,len(selected),7):
    for j in range(i+1,len(selected),31):
        a,b=selected[i],selected[j]
        assert abs(math.dist(a['viewerPosition'],b['viewerPosition'])*angstrom_per_unit-math.dist(a['xyz'],b['xyz']))<1e-10
assert all(colors[i]==colors[i+1]==colors[i+2] for i in range(0,len(colors),3))
assert all(math.isfinite(v) for key in ('positions','normals','colors') for v in data[key])
assert len(p)//3==meta['pointCount']==18337
assert len(triangles)//3==meta['triangleCount']==35248
assert set(part['category'] for part in meta['parts'])=={'backbone','sidechain','disulfide','water','ion','coordination'}
offset=0
for part in meta['parts']:
    assert part['start']==offset and part['count']>0
    offset+=part['count']
assert offset==meta['pointCount']
edges=Counter();used=set()
for i in range(0,len(triangles),3):
    a,b,c=triangles[i:i+3]
    assert len({a,b,c})==3
    used.update((a,b,c))
    for edge in ((a,b),(b,c),(c,a)):edges[tuple(sorted(edge))]+=1
assert all(count==2 for count in edges.values())
assert len(used)==meta['pointCount']

# Every displayed water is a closed surface at its deposited oxygen center.
for site in meta['motion']['waterSites']:
    vertices=[p[i*3:i*3+3] for i in range(site['start'],site['start']+site['count'])]
    centroid=[sum(v[k] for v in vertices)/len(vertices) for k in range(3)]
    assert math.dist(centroid,site['position'])<1e-10
    assert site['coordinated']==(site['sourceSerial']==1757)

report=dict(pdb='1MSO',sourceSHA256=manifest['sourceSHA256'],proteinChains=['A','B'],residues=51,
    selectedHeavyProteinAtoms=len(protein),waterOxygens=len(waters),zincIons=len(ions),organicLigands=0,
    vertices=meta['pointCount'],triangles=meta['triangleCount'],layers=len(meta['parts']),neutralRGB=True,
    identityCoordinationContacts=manifest['coordinationContacts'],sourceCoordinatesPreserved=True,
    closedIndexedComponents=True,noGeneratedHydrogens=True,noGeneratedSymmetryCopies=True)
preview=ROOT/'previews/insulin-detail';preview.mkdir(parents=True,exist_ok=True)
(preview/'source-verification.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
print('Insulin source and geometry checks passed.')
