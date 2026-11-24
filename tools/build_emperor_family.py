#!/usr/bin/env python3
"""Assemble three juveniles and one adult from the current emperor meshes."""
from pathlib import Path
import copy
import json
import math

from build_new_fish_protein import Mesh, fish_export

ROOT=Path(__file__).resolve().parents[1]


def build_family():
    meta=dict(name='Emperor angelfish group',scientificName='Pomacanthus imperator',
        referenceLengthM=.35,referenceLabel='Three juveniles and one adult · comparative life-stage study',
        description='Three smaller juveniles with pale concentric circles weave above, below and alongside one larger striped adult.',
        features=['Three juvenile members and one adult with separate fin rhythms',
            'Juvenile pale concentric circles versus adult horizontal stripes',
            'Stage-specific forehead, compressed trunk, operculum and fin silhouettes',
            'Four comparison labels attached to real moving surface vertices'],
        references=['https://reeflife.org/species/pomacanthus-imperator/',
            'https://ciesm.org/atlas/fishes_2nd_edition/Pomacanthus_imperator.pdf'],
        referenceNotes='The coordinated group is an illustrative comparison requested by the user; it is not a claim of a typical mixed-age family school in nature.',
        anatomyRevision=4,motion=dict(kind='school',period=32),members=[])
    mesh=Mesh('emperor-family',meta,.116)
    # Depth-separated lanes and unequal juvenile sizes keep the complete fins
    # clear of their neighbors, including during the local swimming strokes.
    layout=[('emperor-adult',[-1.05,-.65,.20],.72,12,.50),
        ('emperor-juvenile',[2.10,1.18,2.05],.34,16,2.10),
        ('emperor-juvenile',[2.45,-1.42,-1.65],.30,18,4.20),
        ('emperor-juvenile',[-.65,2.02,-1.62],.27,17,1.30)]
    sources={}
    for index,(source_id,center,scale,strokes,phase) in enumerate(layout):
        if source_id not in sources:
            sources[source_id]=json.loads((ROOT/f'models/experiments/{source_id}/{source_id}.json').read_text())
        source=sources[source_id];sm=source['meta'];offset=len(mesh.positions);prefix=f'member_{index}/'
        transform=lambda p:[center[k]+scale*p[k] for k in range(3)]
        mesh.positions.extend(transform(source['positions'][i:i+3]) for i in range(0,len(source['positions']),3))
        mesh.colors.extend(tuple(source['colors'][i:i+3]) for i in range(0,len(source['colors']),3))
        mesh.triangles.extend(tuple(offset+j for j in source['triangles'][i:i+3]) for i in range(0,len(source['triangles']),3))
        for part in sm['parts']:
            copied=dict(part,name=prefix+part['name'],start=offset+part['start'],member=index)
            if 'pivot' in copied:copied['pivot']=transform(copied['pivot'])
            mesh.parts.append(copied)
        for eye in sm['eyes']:
            copied=copy.deepcopy(eye)
            for name in ['center','sourceVertex']:
                if name in copied:copied[name]+=offset
            for name in ['visibleVertices','irisVertices','lid']:
                if name in copied:copied[name]=[i+offset for i in copied[name]]
            copied.update(position=transform(eye['position']),member=index)
            mesh.eyes.append(copied)
        meta['members'].append(dict(id=f'member_{index}',sourceId=source_id,stage='adult' if index==0 else 'juvenile',
            start=offset,count=sm['pointCount'],center=center,scale=scale,partPrefix=prefix,
            strokeCycles=strokes,phaseOffset=phase,motion=copy.deepcopy(sm['motion'])))
    meta['motion']['members']=meta['members']
    def mark(name,member_index,target,bright=False):
        member=meta['members'][member_index]
        part=next(p for p in mesh.parts if p['name']==member['partPrefix']+'body')
        world=[member['center'][k]+member['scale']*target[k] for k in range(3)]
        candidates=range(part['start'],part['start']+part['count'])
        if bright:candidates=[i for i in candidates if mesh.colors[i][0]>.65]
        i=min(candidates,key=lambda i:math.dist(mesh.positions[i],world))
        return dict(name=name,position=mesh.positions[i],vertex=i,member=member_index,category='life-stage')
    mesh.landmarks=[mark('Juvenile',1,[-2.6,.55,.40]),mark('Adult',0,[-3.2,.7,.45]),
        mark('Juvenile white circles',3,[1.1,.68,.28],True),mark('Adult stripes',0,[.10,.55,.60],True)]
    return fish_export(mesh)


if __name__=='__main__':build_family()
