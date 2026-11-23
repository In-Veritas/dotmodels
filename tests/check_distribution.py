#!/usr/bin/env python3
"""Catch visible density bands between the head, chest and tapered body.

Measure actual nearest neighbors on the same side of the surface, rather than
trusting the sampler's nominal step or counting rows. Separate longitudinal
bands may not abruptly halve their spacing. The tiny closing nose/peduncle
are excluded because their circumference is smaller than the target spacing.
"""
from array import array
import base64
from collections import defaultdict
import json
import math
from pathlib import Path
import statistics
import sys

ROOT=Path(__file__).resolve().parents[1]


def check(key,level):
    source=(ROOT/'models/variants'/level/f'{key}.js').read_text()
    data=json.loads(source.split(']=',1)[1].rstrip(';\n'))
    meta=data['meta'];step=meta['spacing']['target']
    body=next(p for p in meta['parts'] if p['name']=='body')
    def decode(name):
        values=array('f');values.frombytes(base64.b64decode(data[name]))
        if sys.byteorder!='little':values.byteswap()
        return [tuple(values[3*i:3*i+3]) for i in range(body['start'],body['start']+body['count'])]
    positions,normals=decode('positions'),decode('normals')
    lo=min(p[0] for p in positions);length=max(p[0] for p in positions)-lo
    cells=defaultdict(list);bands=defaultdict(list)
    for i,p in enumerate(positions):cells[tuple(math.floor(x/step) for x in p)].append(i)
    for i,p in enumerate(positions):
        u=(p[0]-lo)/length
        if not .03<u<.85:continue
        cell=tuple(math.floor(x/step) for x in p);distances=[]
        for dx in (-1,0,1):
            for dy in (-1,0,1):
                for dz in (-1,0,1):
                    for j in cells.get((cell[0]+dx,cell[1]+dy,cell[2]+dz),()):
                        if i!=j and sum(a*b for a,b in zip(normals[i],normals[j]))>.5:
                            distances.append(math.dist(p,positions[j]))
        assert distances,f'{key}/{level}: isolated body vertex'
        bands[int(u/.1)].append(min(distances)/step)
    medians=[statistics.median(bands[b]) for b in sorted(bands)]
    assert len(medians)==9
    assert all(.75<m<1.12 for m in medians),f'{key}/{level}: dense or sparse band {medians}'
    assert max(medians)/min(medians)<1.25,f'{key}/{level}: visible density transition {medians}'
    for values in bands.values():
        values.sort()
        assert values[len(values)//10]>.52,f'{key}/{level}: crowded points within a band'
    print(f'{key:8} {level:10} band medians {min(medians):.2f}–{max(medians):.2f} × target spacing')


if __name__=='__main__':
    for key in ('blue','right','humpback'):
        for level in ('spaced-2',):check(key,level)
    print('No abrupt head/body density bands in any of the three retained meshes.')
