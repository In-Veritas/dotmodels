#!/usr/bin/env python3
"""Two Darwin-morph ocellaris, with independent member ranges for the swim rig."""
import math
from build_new_fish_protein import Mesh, Profile, loft, fish_gray, fish_export, fish_median_fin, fish_caudal, fish_paired_fin, fish_landmark, fish_mark_eye, smooth, sample_surface

REFERENCE='https://static1.squarespace.com/static/5ebb3517f3c03f0e621e7df5/t/5efad41f9ccddd50422e892b/1724907395129/Newsletter-Dec-2018%2B-%2Bpart%2B1.pdf'
SPECIES_REFERENCE='https://fishesofaustralia.net.au/home/species/1275'
FIN_REFERENCE='https://doi.org/10.1002/dvdy.46'
BAR_REFERENCE='https://pmc.ncbi.nlm.nih.gov/articles/PMC6483885/'


def ocellaris_median_fin(mesh,name,rows,color,profile):
    """A continuous membrane with distinct spinous and soft-rayed regions."""
    dorsal=name=='dorsal'
    def root(x):return profile((x+2.55)/4.2)[1 if dorsal else 2]+(-.095 if dorsal else .095)
    rows=[(r[0],r[1],root(r[1]),root(r[1]) if i in (0,len(rows)-1) else r[3]) for i,r in enumerate(rows)]
    section=Profile(rows)
    mesh.meta['motion'].setdefault('finProfiles',{})[name]=[[x,root(x),tip] for x,base,tip in (section(i/64) for i in range(65))]
    def ray_phase(u):
        # Ocellaris normally has 11 dorsal spines plus 13–17 soft rays;
        # the anal membrane has two leading spines and 11–13 soft rays.
        split=.49 if dorsal else .16
        first,second=(11,15) if dorsal else (2,12)
        return first*u/split if u<split else first+second*(u-split)/(1-split)
    def fn(u,v):
        x,base,tip=section(u);theta=math.tau*v;h=(1+math.cos(theta))*.5
        phase=ray_phase(u);rib=(.5+.5*math.cos(math.tau*phase))**6
        scallop=.018*(1-rib)*math.sin(math.pi*u)**.8
        tip-=scallop*(1 if dorsal else -1)
        thick=(.017+.010*rib)*math.sin(math.pi*u)**.55
        return x+.025*h*math.sin(math.pi*u),root(x)+(tip-root(x))*h,thick*math.sin(theta)
    def ink(u,v,p):
        tone=sum(color(u,v,p))/3;rib=(.5+.5*math.cos(math.tau*ray_phase(u)))**5
        # Dark Darwin membranes: rays remain subdued, not a luminous comb.
        return fish_gray(.92*tone+.055*rib)
    mesh.sweep(name,fn,ink,pivot=[rows[0][1],rows[0][2],0])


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
        # Three anatomical bars, not three straight painted rings. The head
        # bar curves behind the cheek; the middle bar projects forward on the
        # upper flank and continues through the dorsal notch/anal membrane.
        head=-1.75+.16*math.exp(-((y+.02)/.46)**2)
        middle=-.02-.22*math.exp(-((y-.28)/.46)**2)+.035*index
        widths=[.185+.035*math.exp(-((y+.38)/.30)**2),
            .285+.075*math.exp(-((y-.75)/.30)**2),.16]
        white=0.
        for center,width in zip([head,middle,1.68+.025*y],widths):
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
    # Observed in both the MAGNT Darwin photograph and the museum's ocellaris
    # photograph: a raised spinous lobe, shallow notch, broad rounded soft lobe.
    dorsal=[(0,-1.82,.72,.72),(.09,-1.58,.80,1.27),(.19,-1.22,.89,1.43),
        (.31,-.83,.95,1.39),(.43,-.41,.98,1.17),(.49,-.18,.98,1.12),
        (.60,.20,.95,1.38),(.73,.69,.86,1.51),(.84,1.08,.63,1.43),
        (.94,1.44,.32,.95),(1,1.63,.12,.12)]
    anal=[(0,-.57,-.84,-.84),(.13,-.27,-.88,-1.10),(.34,.22,-.86,-1.30),
        (.59,.77,-.60,-1.34),(.77,1.16,-.38,-1.22),(.92,1.48,-.21,-.77),
        (1,1.64,-.12,-.12)]
    ocellaris_median_fin(mesh,'dorsal',dorsal,color,profile)
    ocellaris_median_fin(mesh,'anal',anal,color,profile)
    def tailcolor(u,v,p):
        x,y,z=p
        return fish_gray(.04+.012*math.cos(y*3)**2+.89*(1-smooth(1.80+.025*y,1.88+.025*y,x)))
    fish_caudal(mesh,[(0,-.66,2.26,2.26),(.10,-.60,1.96,2.59),(.27,-.42,1.72,2.72),
        (.5,0,1.55,2.80),(.73,.42,1.72,2.72),(.90,.60,1.96,2.59),(1,.66,2.26,2.26)],tailcolor,rays=17)
    def pectoral_fan(side,pivot):
        # A rounded lateral paddle visible from the side, with an embedded root.
        section=Profile([(0,.10,-.10),(.15,.12,-.23),(.38,.20,-.49),(.65,.16,-.61),(.85,-.01,-.53),(1,-.27,-.27)])
        def fn(u,v):
            top,bottom=section(u);theta=math.tau*v
            x=pivot[0]+.88*u
            y=pivot[1]+(top+bottom)*.5+(top-bottom)*.5*math.cos(theta)
            z=pivot[2]+side*.30*math.sin(math.pi*u*.82)+.024*(.5+.5*math.sin(math.pi*u))*(1-u)**.4*math.sin(theta)
            return x,y,z
        def ink(u,v,p):
            angle=math.atan2(p[1]-pivot[1],max(.035,p[0]-pivot[0]))
            ray=(.5+.5*math.cos(angle*34))**5
            edge=abs(math.cos(math.tau*v))
            return fish_gray(.055+.055*ray+.045*smooth(.92,.995,edge))
        mesh.sweep(f'pectoral_{side}',fn,ink,contours=(0.,.5),pivot=pivot)
    pectoral={};pelvic={}
    for side in (-1,1):
        pivot=[-1.18,-.05,side*.43];pectoral[str(side)]=pivot
        pectoral_fan(side,pivot)
        pivot=[-.91,-.63,side*.25];pelvic[str(side)]=pivot
        fish_paired_fin(mesh,'pelvic',side,pivot,.19,.56,.56,lambda u,v,p:fish_gray(.055),rays=6)
        fish_mark_eye(mesh,body,(eye_uv[0],eye_uv[1] if side==1 else 1-eye_uv[1]),side,'darwin')
    motion.update(pectoralPivots=pectoral,pelvicPivots=pelvic)
    # Four informative anchors across the pair; target only existing surface
    # vertices in the named component, without changing geometry or pigment.
    if index==0:
        labels=[('Spinous dorsal fin',[-1.22,1.40,0],'dorsal',
            'Anterior dorsal lobe supported by spines; soft rays support the posterior lobe.',FIN_REFERENCE),
            ('Pectoral fin',[-.75,-.3,.7],'pectoral_1',
            'One of the paired lateral fins, just behind the gill cover.',FIN_REFERENCE)]
    else:
        labels=[('White body bar',[-.20,.20,.48],'body',
            'The middle of three pale bars; reflective iridophores produce the white colour.',BAR_REFERENCE),
            ('Rounded caudal fin',[2.65,.10,0],'caudal',
            'The rounded tail fin, supported by soft rays.',FIN_REFERENCE)]
    mesh.landmarks=[dict(fish_landmark(mesh,name,target,part),partName=part,
        detail=detail,reference=reference) for name,target,part,detail,reference in labels]
    return mesh


def build_pair():
    meta=dict(name='Darwin clownfish pair',scientificName='Amphiprion ocellaris',referenceLengthM=.09,
        referenceLabel='Darwin black-and-white morph · pair · 9 / 7 cm reference',
        description='Two black-and-white Darwin ocellaris with a small size difference, three pale bars and separate swimming clocks.',
        features=['Two complete fish with separate geometry and fin pivots','Three white bars on dark neutral-gray bodies',
            'Rounded caudal fins, continuous notched dorsals and paired fin fans','Subdued small eyes based on black Darwin fish',
            'Offset depth and size; independent swimming periods and phases'],
        anatomyRevision=3,landmarkRevision=1,motion=dict(kind='fish-pair'),members=[],
        references=[REFERENCE,SPECIES_REFERENCE,'https://nas.er.usgs.gov/queries/FactSheet.aspx?SpeciesID=3243',
            FIN_REFERENCE,BAR_REFERENCE],
        referenceNotes='Body and member placements preserved. Fin contours and curved bars revised after visual inspection of M. Hammer, MAGNT, Darwin pair (ASFB48(2), December2018, p42) and Mark Rosenstein ocellaris photograph hosted by Museums Victoria. Museum meristics inform simplified ray regions; pigment differs among real individuals. No reference image is redistributed.')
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
            pair.landmarks.append(dict(landmark,partName=prefix+landmark['partName'],
                position=transform(landmark['position']),vertex=landmark['vertex']+offset,member=index))
    meta['motion']['members']=meta['members']
    return fish_export(pair)


if __name__=='__main__':build_pair()
