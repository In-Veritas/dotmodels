#!/usr/bin/env python3
"""Two Darwin-morph ocellaris, with independent member ranges for the swim rig."""
import math
from build_new_fish_protein import Mesh, Profile, loft, fish_gray, fish_export, fish_median_fin, fish_caudal, fish_paired_fin, fish_landmark, fish_mark_eye, smooth, sample_surface

REFERENCE='https://static1.squarespace.com/static/5ebb3517f3c03f0e621e7df5/t/5efad41f9ccddd50422e892b/1724907395129/Newsletter-Dec-2018%2B-%2Bpart%2B1.pdf'


def individual(index):
    # Rebuilt from the MAGNT Darwin-pair photograph: blunt head and full trunk
    # almost to the peduncle, rather than the thin triangular first draft.
    profile=Profile([(0,0,-.12,-.12),(.018,.15,.14,-.33),(.05,.27,.35,-.48),
        (.11,.38,.63,-.65),(.20,.46,.86,-.76),(.38,.49,.98,-.88),
        (.58,.45,.96,-.89),(.73,.35,.82,-.78),(.85,.22,.47,-.46),
        (.93,.13,.21,-.20),(1,.10,.17,-.17)])
    base=loft(profile,-2.55,4.20)
    def body(u,v):
        x,y,z=base(u,v)
        if u<.12:x-=.10*math.sin(math.pi*u/.12)**2
        side=abs(math.sin(math.tau*v))**4*smooth(0,.025,u)
        gill=-1.22-.16*(y/.72)**2
        seam=math.exp(-((x-gill)/.045)**2)
        z-=math.copysign(.025*side*seam,z or 1)
        return x,y,z
    def color(u,v,p):
        x,y,z=p
        head=-1.80+.12*math.cos(y*3.0)
        middle=-.02-.13*math.exp(-((y-.40)/.40)**2)+.04*index
        widths=[.17,.31+.10*math.exp(-((y-.35)/.35)**2),.155]
        white=0.
        for center,width in zip([head,middle,1.61],widths):
            white=max(white,1-smooth(width-.03,width+.035,abs(x-center)))
        shade=.035+.018*(.5-.5*y)+.89*white
        # The mouth and eye remain small features, not cartoon-sized disks.
        lip=math.exp(-((y+.08)/.03)**2)*(1-smooth(-2.45,-2.18,x))
        return fish_gray(shade*(1-.42*lip))
    motion=dict(kind='fish',bendStart=-.15,tailRoot=1.65)
    mesh=Mesh('member',dict(motion=motion),.10)
    eye_uv=(.12,.205)
    points,faces,uv,_=sample_surface(body,mesh.step,anchors=[eye_uv,(eye_uv[0],1-eye_uv[1])],contours=(0.,.25,.5,.75))
    mesh.component('body',points,faces,[color(u,v,p) for (u,v),p in zip(uv,points)])
    # Dorsal lobes stay only a little above the full-backed trunk. The
    # second lobe is rounded, without the first draft's exaggerated bat shape.
    dorsal=[(0,-1.82,.72,.72),(.18,-1.29,.88,1.16),(.37,-.57,.92,1.17),
        (.53,.06,.87,1.13),(.72,.73,.65,1.23),(.89,1.31,.27,.89),(1,1.63,.12,.12)]
    anal=[(0,-.58,-.84,-.84),(.24,.04,-.82,-1.07),(.56,.80,-.58,-1.14),
        (.82,1.35,-.23,-.91),(1,1.64,-.12,-.12)]
    fish_median_fin(mesh,'dorsal',dorsal,color,rays=25,sweep=.025,root_fn=lambda x:profile((x+2.55)/4.2)[1]-.11)
    fish_median_fin(mesh,'anal',anal,color,rays=15,sweep=.025,root_fn=lambda x:profile((x+2.55)/4.2)[2]+.11)
    def tailcolor(u,v,p):
        x,y,z=p
        return fish_gray(.035+.015*math.cos(y*3)**2+.89*(1-smooth(1.80,1.94,x)))
    fish_caudal(mesh,[(0,-.59,2.34,2.34),(.13,-.53,1.89,2.65),(.35,-.30,1.64,2.77),
        (.5,0,1.55,2.80),(.65,.30,1.64,2.77),(.87,.53,1.89,2.65),(1,.59,2.34,2.34)],tailcolor,rays=29)
    def pectoral_fan(side,pivot):
        # A rounded lateral paddle visible from the side, with an embedded root.
        section=Profile([(0,.10,-.10),(.15,.11,-.22),(.38,.18,-.48),(.65,.13,-.60),(.85,-.02,-.52),(1,-.28,-.28)])
        def fn(u,v):
            top,bottom=section(u);theta=math.tau*v
            x=pivot[0]+.88*u
            y=pivot[1]+(top+bottom)*.5+(top-bottom)*.5*math.cos(theta)
            z=pivot[2]+side*.30*math.sin(math.pi*u*.82)+.024*(.5+.5*math.sin(math.pi*u))*(1-u)**.4*math.sin(theta)
            return x,y,z
        def ink(u,v,p):
            angle=math.atan2(p[1]-pivot[1],max(.035,p[0]-pivot[0]))
            ray=(.5+.5*math.cos(angle*28))**5
            edge=abs(math.cos(math.tau*v))
            return fish_gray(.045+.10*ray+.09*smooth(.92,.995,edge))
        mesh.sweep(f'pectoral_{side}',fn,ink,contours=(0.,.5),pivot=pivot)
    pectoral={};pelvic={}
    for side in (-1,1):
        pivot=[-1.18,-.05,side*.43];pectoral[str(side)]=pivot
        pectoral_fan(side,pivot)
        pivot=[-.91,-.63,side*.25];pelvic[str(side)]=pivot
        fish_paired_fin(mesh,'pelvic',side,pivot,.14,.35,.43,lambda u,v,p:fish_gray(.055),rays=12)
        fish_mark_eye(mesh,body,(eye_uv[0],eye_uv[1] if side==1 else 1-eye_uv[1]),side,'darwin')
    motion.update(pectoralPivots=pectoral,pelvicPivots=pelvic)
    mesh.landmarks=[fish_landmark(mesh,'eye',mesh.eyes[-1]['position'],'eye_1'),
        fish_landmark(mesh,'mouth',body(.025,.25),'body'),
        fish_landmark(mesh,'operculum',[-1.3,0,.4],'body'),
        fish_landmark(mesh,'dorsal fin',[.65,1.29,0],'dorsal'),
        fish_landmark(mesh,'anal fin',[.42,-1.15,0],'anal'),
        fish_landmark(mesh,'caudal fin',[2.65,.1,0],'caudal'),
        fish_landmark(mesh,'pectoral fin',[-.75,-.3,.7],'pectoral_1')]
    return mesh


def build_pair():
    meta=dict(name='Darwin clownfish pair',scientificName='Amphiprion ocellaris',referenceLengthM=.09,
        referenceLabel='Darwin black-and-white morph · pair · 9 / 7 cm reference',
        description='Two black-and-white Darwin ocellaris with a small size difference, three pale bars and separate swimming clocks.',
        features=['Two complete fish with separate geometry and fin pivots','Three white bars on dark neutral-gray bodies',
            'Rounded caudal fins, continuous notched dorsals and paired fin fans','Subdued small eyes based on black Darwin fish',
            'Offset depth and size; independent swimming periods and phases'],
        anatomyRevision=2,motion=dict(kind='fish-pair'),members=[],
        references=[REFERENCE],referenceNotes='M. Hammer, MAGNT: Darwin pair photograph, ASFB Lateral Lines vol.48(2), December2018, page42. Examined visually; not redistributed.')
    pair=Mesh('clownfish-darwin-pair',meta,.10)
    placements=[([-.80,-.72,.50],1.),([1.12,.85,-.40],.78)]
    for index,(center,scale) in enumerate(placements):
        source=individual(index);offset=len(pair.positions);prefix=f'member_{index}/'
        transform=lambda p:[center[k]+scale*p[k] for k in range(3)]
        pair.positions.extend(transform(p) for p in source.positions)
        pair.colors.extend(source.colors)
        pair.triangles.extend(tuple(i+offset for i in tri) for tri in source.triangles)
        for part in source.parts:
            copied=dict(part,name=prefix+part['name'],start=part['start']+offset,member=index)
            if 'pivot' in copied:copied['pivot']=transform(copied['pivot'])
            pair.parts.append(copied)
        for eye in source.eyes:
            pair.eyes.append(dict(eye,center=eye['center']+offset,sourceVertex=eye['sourceVertex']+offset,
                visibleVertices=[i+offset for i in eye['visibleVertices']],
                irisVertices=[i+offset for i in eye['irisVertices']],position=transform(eye['position']),member=index))
        member=dict(id=f'member_{index}',start=offset,count=len(source.positions),center=center,scale=scale,
            partPrefix=prefix,motion=source.meta['motion'],referenceLengthM=.09*scale)
        meta['members'].append(member)
        for landmark in source.landmarks:
            pair.landmarks.append(dict(landmark,name=('Larger ' if index==0 else 'Smaller ')+landmark['name'],
                position=transform(landmark['position']),vertex=landmark['vertex']+offset,member=index))
    meta['motion']['members']=meta['members']
    return fish_export(pair)


if __name__=='__main__':build_pair()
