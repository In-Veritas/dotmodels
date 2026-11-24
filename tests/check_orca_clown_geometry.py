#!/usr/bin/env python3
"""Stored mesh integrity and approved Darwin-body preservation; no browser."""
from pathlib import Path
from collections import defaultdict
import base64
import hashlib
import json
import math
import struct

ROOT=Path(__file__).resolve().parents[1]
BODY_HASHES=['0f87ffdb71756a06895fe161754fc328756848d2c6a7adf27e2d54907c4f76b4',
             '37b817afd247575466bbfcd61be95aeffcb998afa062ffef1c219b8b5c864db3']


def packed(values,code='f'):
    return struct.pack('<'+code*len(values),*values)


def verify(key):
    folder=ROOT/'models/experiments'/key
    data=json.loads((folder/(key+'.json')).read_text())
    script=(folder/(key+'.js')).read_text()
    # Both exporters use this exact browser global assignment as their contract.
    encoded=json.loads(script[script.index(']=')+2:].strip().removesuffix(';'))
    assert encoded['meta']==data['meta'],f'{key} metadata round trip'
    for name in ('positions','normals','colors','sizes','triangles','lines'):
        code='I' if name in ('triangles','lines') else 'f'
        assert base64.b64decode(encoded[name])==packed(data[name],code),f'{key}/{name} JS/JSON mismatch'
    meta=data['meta'];count=meta['pointCount'];positions=data['positions']
    assert len(positions)==len(data['normals'])==len(data['colors'])==3*count
    assert len(data['sizes'])==count and len(data['triangles'])==3*meta['triangleCount']
    assert len(set(data['triangles']))==count,'Every displayed point belongs to the surface'
    assert all(math.isfinite(v) for field in ('positions','normals','colors','sizes') for v in data[field])
    assert all(data['colors'][i]==data['colors'][i+1]==data['colors'][i+2] for i in range(0,3*count,3))
    assert all(0<=v<=1 for v in data['colors'])
    assert all(abs(math.hypot(*data['normals'][i:i+3])-1)<1e-6 for i in range(0,3*count,3))
    incidences=defaultdict(list)
    for i in range(0,len(data['triangles']),3):
        tri=data['triangles'][i:i+3];assert len(set(tri))==3 and all(0<=v<count for v in tri)
        for a,b in zip(tri,tri[1:]+tri[:1]):incidences[tuple(sorted((a,b)))].append((a,b))
    assert all(len(v)==2 and v[0]==v[1][::-1] for v in incidences.values()),'Closed oriented surface components'
    end=0
    for part in meta['parts']:
        assert part['start']==end and part['count']>0;end+=part['count']
    assert end==count
    assert len({e['center'] for e in meta['eyes']})==(2 if key=='orca' else 4)
    if key=='clownfish-darwin-pair':
        for member,expected in enumerate(BODY_HASHES):
            part=next(p for p in meta['parts'] if p['name']==f'member_{member}/body')
            body=positions[part['start']*3:(part['start']+part['count'])*3]
            assert hashlib.sha256(packed(body)).hexdigest()==expected,'Approved body changed'
            assert meta['members'][member]['center']==[[-.80,-.72,.50],[1.12,.85,-.40]][member]
            assert meta['members'][member]['scale']==[1,.78][member]
    return dict(points=count,triangles=meta['triangleCount'],parts=len(meta['parts']),
        allPointsAreSurfaceVertices=True,closedOrientedComponents=True,monochrome=True,
        matchingJSandJSON=True,**({'approvedDarwinBodiesPreserved':True} if key=='clownfish-darwin-pair' else {}),
        assets={str((folder/(key+ext)).relative_to(ROOT)):hashlib.sha256((folder/(key+ext)).read_bytes()).hexdigest() for ext in ('.js','.json')})


if __name__=='__main__':
    report={key:verify(key) for key in ('orca','clownfish-darwin-pair')}
    out=ROOT/'previews/new-mammals';out.mkdir(parents=True,exist_ok=True)
    (out/'orca-clown-r4-geometry.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2))
