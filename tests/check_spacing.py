#!/usr/bin/env python3
"""Verify real, progressively coarser surface topology and portable exports."""
import base64
from collections import Counter
import json
import math
from pathlib import Path
import struct
import sys
from array import array

ROOT=Path(__file__).resolve().parents[1]


def decode(data,name,code):
    a=array(code);a.frombytes(base64.b64decode(data[name]))
    if sys.byteorder!='little':a.byteswap()
    return a


def verify(key,level):
    root=ROOT/'models'/'variants'/level
    data=json.loads((root/f'{key}.js').read_text().split(']=',1)[1].strip().rstrip(';'))
    meta=data['meta'];count=meta['pointCount']
    p=decode(data,'positions','f');n=decode(data,'normals','f');colors=decode(data,'colors','f')
    indices=decode(data,'triangles','I');lines=decode(data,'lines','I')
    assert len(p)==len(n)==len(colors)==3*count
    assert all(math.isfinite(x) for x in p)
    assert all(0<=x<=1 for x in colors)
    assert all(abs(math.hypot(*n[i:i+3])-1)<1e-5 for i in range(0,len(n),3))
    assert len(indices)==3*meta['triangleCount']
    assert set(indices)==set(range(count)), 'Every point must belong to a triangle'
    edge_counts=Counter();orientation=Counter()
    for j in range(0,len(indices),3):
        a,b,c=indices[j:j+3]
        assert len({a,b,c})==3
        for u,v in ((a,b),(b,c),(c,a)):
            edge=tuple(sorted((u,v)));edge_counts[edge]+=1;orientation[edge]+=1 if u<v else -1
    assert set(edge_counts.values())=={2}, f'Closed components expected: {Counter(edge_counts.values())}'
    assert not any(orientation.values()), 'Adjacent triangles must agree in orientation'
    actual_lines={tuple(sorted(lines[j:j+2])) for j in range(0,len(lines),2)}
    assert actual_lines==set(edge_counts), 'Displayed edges must be the actual triangle edges'
    assert sum(part['count'] for part in meta['parts'])==count
    sizes=decode(data,'sizes','f')
    assert len(sizes)==count and all(.1<=size<=3 for size in sizes)
    body=next(part for part in meta['parts'] if part['name']=='body')
    assert {eye['side'] for eye in meta['eyes']}=={-1,1}, 'Both eyes must survive every spacing'
    centers={eye['center'] for eye in meta['eyes']}
    assert len(centers)==2
    assert {i for i,size in enumerate(sizes) if size!=1}==centers, 'Only the two eyes should have special point sizes'
    for eye in meta['eyes']:
        center=eye['center']
        assert eye['lid']==[] and eye['style']=='single-point', 'Each eye is one surface point, without a ring'
        assert body['start']<=center<body['start']+body['count'], 'Eye must remain part of the body mesh'
        assert 1.4<sizes[center]<2.0
        assert n[center*3+2]*eye['side']>.4, 'Eye surface must face outwards'
        assert sum(center in indices[j:j+3] for j in range(0,len(indices),3))>=3
    header,payload=(root/f'{key}.ply').read_bytes().split(b'end_header\n',1)
    assert f'element vertex {count}'.encode() in header
    assert f'element face {len(indices)//3}'.encode() in header
    assert len(payload)==count*29+len(indices)//3*13
    for j,face in enumerate(struct.iter_unpack('<B3i',payload[count*29:])):
        assert face[0]==3 and list(face[1:])==list(indices[j*3:j*3+3])
    glb=(root/f'{key}.glb').read_bytes()
    magic,version,length=struct.unpack_from('<III',glb)
    assert (magic,version,length)==(0x46546c67,2,len(glb))
    js_len,js_type=struct.unpack_from('<II',glb,12)
    doc=json.loads(glb[20:20+js_len]);primitive=doc['meshes'][0]['primitives'][0]
    assert primitive['mode']==4 and primitive['indices']==3
    assert doc['accessors'][0]['count']==count
    assert doc['accessors'][3]['count']==len(indices)
    bin_start=20+js_len+8
    view=doc['bufferViews'][3]
    assert glb[bin_start+view['byteOffset']:bin_start+view['byteOffset']+view['byteLength']]==base64.b64decode(data['triangles'])
    # Check the eye geometry in both portable formats, not only in the JS data.
    assert doc['extras']['eyes']==[{k:e[k] for k in ('side','center','lid')} for e in meta['eyes']]
    scale=meta['units']['metersPerUnit']
    for eye in meta['eyes']:
        for i in [eye['center']]+eye['lid']:
            expected=[v*scale for v in p[i*3:i*3+3]]
            ply_position=struct.unpack_from('<3f',payload,i*29)
            glb_position=struct.unpack_from('<3f',glb,bin_start+doc['bufferViews'][0]['byteOffset']+i*12)
            assert all(math.isclose(a,b,abs_tol=2e-6) for a,b in zip(expected,ply_position))
            assert ply_position==glb_position
    assert not doc.get('animations')
    assert meta['topology']['pointsAreVertices'] and meta['topology']['occlusionUsesSameVertices']
    print(f'{key:8} {level:9}: {count:6,} vertices, closed oriented components, PLY/GLB topology identical')
    return count,meta['spacing']['medianEdge']


if __name__=='__main__':
    variant_root=ROOT/'models/variants'
    assert {p.name for p in variant_root.iterdir() if p.is_dir()}=={'spaced-2'}
    assert len(json.loads((variant_root/'catalog.json').read_text()))==3
    assert not (ROOT/'original-v1').exists(), 'Discarded densities must not remain in the project'
    assert not list((ROOT/'models').glob('*.glb')), 'No obsolete dense models at the root'
    for key in ('blue','right','humpback'):
        verify(key,'spaced-2')
    print('All three retained medium meshes and portable exports agree.')
