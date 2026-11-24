#!/usr/bin/env python3
"""Geometry/format contract for the revised fish assets, including the pair."""
from pathlib import Path
from collections import Counter
import base64
import json
import math
import struct

ROOT=Path(__file__).resolve().parents[1]
IDS=['emperor-juvenile','emperor-adult','pike','clownfish-darwin-pair','emperor-family']
results=[]
eye_profiles={}
for key in IDS:
    folder=ROOT/'models/experiments'/key
    data=json.loads((folder/f'{key}.json').read_text())
    script=(folder/f'{key}.js').read_text()
    packed=json.loads(script.split(']=',1)[1].rstrip(';\n'))
    meta=data['meta'];positions=data['positions'];normals=data['normals'];colors=data['colors'];triangles=data['triangles']
    count=len(positions)//3
    assert count==meta['pointCount'] and len(triangles)//3==meta['triangleCount']
    assert all(math.isfinite(v) for a in (positions,normals,colors,data['sizes']) for v in a)
    assert all(colors[i]==colors[i+1]==colors[i+2] for i in range(0,len(colors),3))
    assert all(abs(math.hypot(*normals[i:i+3])-1)<1e-8 for i in range(0,len(normals),3))
    assert all(0<=v<count for v in triangles)
    for field in ['positions','normals','colors','sizes','triangles','lines']:
        values=data[field];kind='I' if field in ('triangles','lines') else 'f'
        expected=struct.pack('<'+kind*len(values),*values)
        assert base64.b64decode(packed[field])==expected,(key,field,'JS/JSON mismatch')
    edges=Counter()
    for i in range(0,len(triangles),3):
        a,b,c=triangles[i:i+3]
        for x,y in [(a,b),(b,c),(c,a)]:edges[tuple(sorted((x,y)))]+=1
    assert all(v==2 for v in edges.values()),(key,'unclosed edge')
    cursor=0
    for part in meta['parts']:
        assert part['start']==cursor and part['count']>0
        cursor+=part['count']
        if part['name'].startswith('teeth_'):
            assert all(v==.55 for v in data['sizes'][part['start']:cursor])
    assert cursor==count
    for landmark in meta['landmarks']:
        i=landmark['vertex']
        assert positions[3*i:3*i+3]==landmark['position']
    for eye in meta['eyes']:
        assert eye['style']=='reduced-species-eye' and eye['lid']==[]
        i=eye['center'];assert positions[3*i:3*i+3]==eye['position']
        assert data['sizes'][i]==.82
        body=next(part for part in meta['parts'] if part['name']==
            (f"member_{eye['member']}/body" if 'member' in eye else 'body'))
        assert body['start']<=eye['sourceVertex']<body['start']+body['count']
        assert 9<=len(eye['visibleVertices'])<=16
        assert eye['reference'].startswith('https://')
        for j in eye['visibleVertices']:
            assert .02<=colors[3*j]<=.45,(key,'excessive eye contrast')
            assert normals[3*j+2]*eye['side']>.02,(key,'eye normal faces away')
        tones=tuple(round(colors[3*j],5) for j in eye['irisVertices'])
        assert len(set(tones))>=4,(key,'uniform bright eye ring')
        eye_profiles[eye['shape']]=(tuple(eye['radii']),tones,len(eye['visibleVertices']))
    if 'members' in meta:
        assert len(meta['members'])==(4 if key=='emperor-family' else 2)
        cursor=0
        for member in meta['members']:
            assert member['start']==cursor and member['scale']>0
            cursor+=member['count']
            parts=[part for part in meta['parts'] if part['name'].startswith(member['partPrefix'])]
            assert sum(part['count'] for part in parts)==member['count']
            assert all(member['start']<=part['start']<cursor for part in parts)
        assert cursor==count
    results.append(dict(id=key,points=count,triangles=len(triangles)//3,closed=True,neutralRGB=True,
        finite=True,unitNormals=True,jsJsonMatch=True,landmarks=len(meta['landmarks']),
        eyes=len(meta['eyes']),eyeStyle='reduced-species-eye',visibleEyeVertices=len(meta['eyes'][0]['visibleVertices']),
        eyeToneRange=[min(colors[3*j] for j in meta['eyes'][0]['visibleVertices']),max(colors[3*j] for j in meta['eyes'][0]['visibleVertices'])],
        members=len(meta.get('members',[]))))

assert len(eye_profiles)==4 and len(set(eye_profiles.values()))==4,'Species eye profiles must differ'
out=ROOT/'previews/new-fish-protein';out.mkdir(parents=True,exist_ok=True)
(out/'geometry-r3.json').write_text(json.dumps(results,indent=2)+'\n')
print(json.dumps(results,indent=2))
