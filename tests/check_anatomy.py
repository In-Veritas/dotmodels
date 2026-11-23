#!/usr/bin/env python3
"""Check anatomical distinctions of the retained medium meshes.

These broad, source-informed ratio bounds catch accidental generic/torpedo
shapes, lost dorsal fins or broken flipper tips. They do not certify biological
accuracy; the side/top/head renders are also inspected visually.
"""
from array import array
import base64
import json
import math
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
LEVELS=('spaced-2',)

def load(key,level):
    s=(ROOT/'models/variants'/level/f'{key}.js').read_text()
    obj=json.loads(s.split(']=',1)[1].strip().rstrip(';'))
    a=array('f');a.frombytes(base64.b64decode(obj['positions']))
    if sys.byteorder!='little':a.byteswap()
    vertices=[tuple(a[i:i+3]) for i in range(0,len(a),3)]
    parts={p['name']:vertices[p['start']:p['start']+p['count']] for p in obj['meta']['parts']}
    return obj['meta'],parts

def extent(points,axis):
    return max(p[axis] for p in points)-min(p[axis] for p in points)

def top_at(body,u,window=.012):
    lo=min(p[0] for p in body);length=extent(body,0)
    x=lo+u*length
    return max(p[1] for p in body if abs(p[0]-x)<length*window)

if __name__=='__main__':
    metrics={}
    for key in ('blue','right','humpback'):
        for level in LEVELS:
            meta,parts=load(key,level)
            length=meta['bounds'][1][0]-meta['bounds'][0][0]
            body=parts['body'];flipper=parts['pectoral_1']
            # Landmark insertion must not pull several ordinary rings away
            # from the snout and leave a large blank band in the dot silhouette.
            axial=sorted({p[0] for p in body})
            max_gap=max(b-a for a,b in zip(axial,axial[1:]))
            assert max_gap<1.65*meta['spacing']['target'], f'{key}/{level}: missing axial samples ({max_gap:.3f})'
            depth=extent(body,1)/length
            breadth=extent(body,2)/length
            flipper_length=max(math.dist(a,b) for a in flipper for b in flipper)/length
            tail_width=extent(parts['fluke_1']+parts['fluke_-1'],2)/length
            depth_range={'blue':(.11,.17),'right':(.20,.27),'humpback':(.16,.22)}[key]
            fin_range={'blue':(.11,.18),'right':(.13,.22),'humpback':(.28,.35)}[key]
            tail_range=(.23,.29) if key=='blue' else (.33,.42)
            for value,bounds,name in ((depth,depth_range,'body depth'),(flipper_length,fin_range,'flipper length'),(tail_width,tail_range,'fluke span')):
                assert bounds[0]<value<bounds[1],f'{key}/{level}: {name} ratio {value:.3f} outside {bounds}'
            # Both flipper tips must close to a point, without a vertical spur.
            for side in (-1,1):
                peck=parts[f'pectoral_{side}']
                tip=max(abs(p[2]) for p in peck)
                tip_points=[p for p in peck if abs(abs(p[2])-tip)<1e-5]
                assert len(tip_points)==1,f'{key}/{level}: open or elongated flipper tip'
            if key=='right':
                assert all(top_at(body,a)>top_at(body,b) for a,b in ((.60,.70),(.70,.80),(.80,.90))), 'Right-whale back should taper without a dorsal fin'
            else:
                if key=='blue':
                    dorsal=parts['dorsal']
                    assert extent(dorsal,1)>.24, f'{key}/{level}: dorsal height lost'
                    assert min(p[1] for p in dorsal)<top_at(body,.81), 'Dorsal root must intersect the back'
                else:
                    u=.728
                    base=(top_at(body,u-.05)+top_at(body,u+.05))*.5
                    assert top_at(body,u)-base>.14, f'{key}/{level}: dorsal lost at coarse spacing'
            metrics[key,level]=(depth,breadth,flipper_length,tail_width)
            print(f'{key:8} {level:10} depth {depth:.3f} / flipper {flipper_length:.3f} / flukes {tail_width:.3f}')
    for level in LEVELS:
        assert metrics['right',level][1]>metrics['humpback',level][1]>metrics['blue',level][1]
    print('Species proportions, closed tips and silhouette landmarks passed.')
