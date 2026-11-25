#!/usr/bin/env python3
"""Eight isolated Dragon Soul form studies, built from indexed coral surfaces."""
from pathlib import Path
import hashlib
import json
import math
import random
from build_corals import CoralMesh, add, sub, mul, mix, unit, frame, bezier, smooth, lerp, dot, encode

ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'models/studies/euphyllia'
CONFIGS=[
    dict(code='01',name='Close forks',group='colony',heads=[6,5,4],buds=1,spread=.82,rise=1.65,radius=.53,rosette=1.00,tentacles=28,length=2.55,rings=24,sides=6,flex=1.02,flutter=1.05,description='Three upright forks, sixteen heads and a closer, layered crown.'),
    dict(code='02',name='Five-branch colony',group='colony',heads=[4,4,4,4,4],buds=2,spread=.92,rise=1.80,radius=.50,rosette=.84,tentacles=28,length=2.65,rings=23,sides=6,flex=1.06,flutter=1.08,description='Five main branches, twenty-two heads and a dense three-dimensional canopy.'),
    dict(code='03',name='Larger crowns',group='colony',heads=[7,5],buds=1,spread=1.32,rise=1.50,radius=.73,rosette=1.32,tentacles=40,length=2.85,rings=25,sides=6,flex=1.04,flutter=1.06,description='Thirteen broader heads on two forks; larger fleshy crowns with more tentacles.'),
    dict(code='04',name='Upright thicket',group='colony',heads=[3,3,3,3,3,3],buds=2,spread=.66,rise=2.05,radius=.48,rosette=.79,tentacles=26,length=2.80,rings=24,sides=6,flex=1.10,flutter=1.12,description='Six tightly angled branches and twenty staggered heads form a tall, compact colony.'),
    dict(code='05',name='Full dome',group='colony',heads=[5,5,5,5],buds=1,spread=.98,rise=1.85,radius=.66,rosette=1.20,tentacles=32,length=2.80,rings=24,sides=6,flex=1.08,flutter=1.12,description='Four upright branches, twenty-one large heads and a full, rounded crown.'),
    dict(code='06',name='Single / flowing crown',group='single',heads=[1],buds=0,spread=0,rise=1.1,radius=1.05,rosette=0,tentacles=64,length=3.9,rings=44,sides=8,flex=1.12,flutter=1.25,description='One stout branch and one large head: 64 long tentacles with independent trailing motion.'),
    dict(code='07',name='Single / long veil',group='single',heads=[1],buds=0,spread=0,rise=1.1,radius=1.30,rosette=0,tentacles=96,length=4.75,rings=56,sides=8,flex=1.22,flutter=1.36,description='One broad head with 96 longer tentacles, finer surface sampling and a stronger flowing current.'),
    dict(code='08',name='Single / living plume',group='single',heads=[1],buds=0,spread=0,rise=1.1,radius=1.60,rosette=0,tentacles=128,length=5.6,rings=68,sides=8,flex=1.30,flutter=1.45,description='One oversized head with 128 sweeping tentacles, the finest detail and the most pronounced movement.'),
]


def build(config):
    c=config;rng=random.Random(28100+int(c['code']));single=c['group']=='single'
    key='euphyllia-study-'+c['code']
    spec=dict(name=c['code']+' · '+c['name']+' · Dragon Soul',scientificName='Euphyllia glabrescens',speciesId='euphyllia-glabrescens',
              referenceLengthM=.36,referenceLabel='Dragon Soul · authored form study',description=c['description'],
              features=['Attached rigid skeleton','Separate fleshy heads','Independent rooted tentacles','Violet, gold and lime Dragon Soul palette'],
              study=c,referenceNotes='Procedural visual variations of the existing model, not measured colony morphometrics or hydrodynamics.')
    mesh=CoralMesh(key,spec)
    base=(0,-1.72,0);split=(.03,-1.05,.02)
    basepart=mesh.surface('skeletal_base',lambda t:bezier([base,(.02,-1.38,.01),split],t),lambda t:.40+.08*math.sin(math.pi*t),12,14,lambda t,p:(.27,.25,.21),lambda t,p:.04+.08*t,category='skeleton',polypId=-1)
    branches=[];heads=[];branch_angles=[]
    for k,n in enumerate(c['heads']):
        theta=math.tau*k/len(c['heads'])+.31
        center=c['clusterCenters'][k] if 'clusterCenters' in c else (math.cos(theta)*c['spread'],split[1]+c['rise']+.14*math.sin(k*2.1),math.sin(theta)*c['spread'])
        end=sub(center,(0,.38,0));delta=sub(end,split)
        controls=[split,add(split,(delta[0]*.25,delta[1]*.55,delta[2]*.25)),end]
        if not single:
            mesh.surface(f'branch_{k}',lambda t,controls=controls:bezier(controls,t),lambda t:.30-.055*t,20,12,lambda t,p:(.27,.25,.21),lambda t,p:.10+.13*t,category='skeleton',branchId=k,polypId=-1)
        branches.append(controls)
        branch_angles.append(math.degrees(math.atan2(math.hypot(delta[0],delta[2]),delta[1])))
        for j in range(n):
            radius=c['radius']*(.86+.28*rng.random())
            a=math.tau*j/max(1,n-1)+k*.71
            ring=0 if j==n-1 and n>3 else c['rosette']*(.90+.12*rng.random())
            center_head=add(center,(math.cos(a)*ring,.10*math.sin(j*2.7+k)+( .38 if ring==0 and n>1 else 0),math.sin(a)*ring))
            if 'headOffsets' in c:center_head=add(center,c['headOffsets'][k][j])
            # Separate oblate mouths in depth/height while keeping branch forks close.
            attempts=0
            while any(math.sqrt(((center_head[0]-p[0])/(radius+r))**2+((center_head[1]-p[1])/.42)**2+((center_head[2]-p[2])/((radius+r)*.92))**2)<1.10 for p,r,*_ in heads):
                center_head=add(center_head,(.025*math.cos(a),.15,.025*math.sin(a)));attempts+=1
                if attempts>30:raise RuntimeError('Head packing did not converge')
            heads.append((center_head,radius,k,j,False,end))
    for b in range(c['buds']):
        parent=c.get('budParent',b%len(branches));attachment=bezier(branches[parent],c.get('budAttachment',.56))
        if 'budHeadParent' in c:
            h=c['budHeadParent'];pc,pr,parent,_,_,proot=heads[h]
            pa=unit((.08*math.sin(h*2.1),1,.08*math.cos(h*1.3)))
            expansion=c.get('headExpansion',[1.]*sum(c['heads']))[h]
            depth=.17*max(.85,min(1.8,pr/.53))*(.65+.35*expansion)
            tip=sub(pc,mul(pa,depth*.90))
            path=[proot,add(mix(proot,tip,.6),(.035*math.sin(h),0,.035*math.cos(h))),tip]
            q=c.get('budAttachment',.62);basal=.27*max(.9,min(1.8,pr/.53))
            radius=lerp(basal,pr*.91,smooth((q-.42)/.58))
            # Start just inside the adjacent outer corallite's surface. This
            # makes a short attached bud, rather than a long detached-looking arm.
            outward=unit((c['budOffset'][0],0,c['budOffset'][2]))
            attachment=add(bezier(path,q),mul(outward,radius*.72))
        side=-1 if b%2==0 else 1
        center=add(attachment,c.get('budOffset',(side*(c['spread']+.72),.10,.55+side*.15)))
        heads.append((center,c['radius']*.46,parent,b,True,attachment))

    tentacle_count=0;head_specs=[];first_disc=None
    for h,(center,radius,branch,j,bud,root) in enumerate(heads):
        expansion=c.get('budExpansion',.94) if bud and 'headExpansion' in c else c['headExpansion'][h] if 'headExpansion' in c else 1.
        axis=unit((.08*math.sin(h*2.1),1,.08*math.cos(h*1.3))) if not bud else unit(c.get('budAxis',(-.15,1,.10)))
        u,v=frame(axis);scale=radius/.53
        depth=(.15 if bud else .17)*max(.85,min(1.8,scale));cup_depth=.40*max(.6,scale)
        depth*=.65+.35*expansion
        stalk_base=split if single else root
        basal=(.19 if bud else .27)*max(.9,min(1.8,scale))
        tip_base=sub(center,mul(axis,depth*.90))
        control=[stalk_base,add(mix(stalk_base,tip_base,.6),(.035*math.sin(h),0,.035*math.cos(h))),tip_base]
        part_meta=dict(polypId=h,clusterId=branch,developmentalStage='bud' if bud else 'adult',headCenter=list(center),headRadius=radius,cupDepth=cup_depth,basalRadius=basal)
        if 'headExpansion' in c:part_meta['polypExpansion']=expansion
        if bud and 'budHeadParent' in c:part_meta['skeletalParent']='corallite_'+str(c['budHeadParent'])
        stalk=mesh.surface(f'corallite_{h}',lambda t,control=control:bezier(control,t),lambda t,basal=basal,radius=radius:lerp(basal,radius*.91,smooth((t-.42)/.58)),max(10,round(math.dist(stalk_base,tip_base)*15)),16 if single else 12,lambda t,p:(.27,.25,.21),lambda t,p:.15+.15*t,category='skeleton',**part_meta)
        arrival=.24+.10*(h/max(1,len(heads)-1))
        disc=mesh.ellipsoid(f'oral_disc_{h}',center,(u,v,axis),(radius,radius*.92,depth),lambda t,p:(.25,.09,.36),lambda t,p,a=arrival:a-.02,rings=12 if single else 8,sides=32 if single else 16,category='polyp',root=list(sub(center,mul(axis,depth))),axis=list(axis),length=depth*2,phase=h*.91,**part_meta)
        mouth=mesh.ellipsoid(f'mouth_{h}',add(center,mul(axis,depth*.93)),(u,v,axis),(.14*scale,.045*scale,.024*scale),lambda t,p:(.12,.045,.18),lambda t,p,a=arrival:a-.04,rings=9 if single else 7,sides=20 if single else 14,category='mouth',root=list(center),axis=list(axis),length=depth*2,phase=h*.91,**part_meta)
        first_disc=first_disc or disc
        n=max(12,round(c['tentacles']*.44)) if bud else c['tentacles']
        for t in range(n):
            # Phyllotaxis spreads the attachment sites across the fleshy disc.
            theta=t*2.399963229728653+h*.61+rng.uniform(-.04,.04)
            radial=add(mul(u,math.cos(theta)),mul(v,math.sin(theta)))
            radial_fraction=(.24+.66*math.sqrt((t+.5)/n))*(1+.25*(expansion-1))
            start=add(center,add(mul(radial,radius*radial_fraction),mul(axis,depth*.70)))
            length=c['length']*(.78+.38*rng.random())*(c.get('budLengthScale',.38) if bud else 1)*expansion
            spread=(.42+.58*radial_fraction)*(.80+.35*rng.random())*(.42 if bud else 1)*(1.30 if single else 1)*expansion**1.3
            drift=(.16*length,0,.065*length)
            end=add(start,add(add(mul(axis,length*(.90-.10*radial_fraction)),mul(radial,spread)),drift))
            controls=[start,add(start,mul(axis,length*.31)),add(end,add(mul(axis,-length*.17),mul(radial,-.12))),end]
            thickness=(.059+.017*rng.random())*(.55 if bud else 1)*(1.10 if single else 1)
            thickness*=.80+.20*expansion
            def profile(s,r=thickness):
                bulb=r*.34*math.exp(-((s-.91)/.05)**2)
                cap=math.sqrt(max(0,1-((s-.94)/.06)**2)) if s>.94 else 1
                return (r*(1-.18*s)+bulb)*cap
            def color(s,p,controls=controls,radial=radial,t=t,h=h):
                side=dot(sub(p,bezier(controls,s)),radial)
                violet=mix((.24,.075,.36),(.43,.18,.43),smooth(s))
                flank=.70+.22*math.tanh(side/.045)
                shaft=mix(violet,(.99,.67+.055*math.sin(t*.9+h),.14),smooth((s-.10)/.66)*flank)
                return mix(shaft,c.get('tipColor',(.56,1.,.15)),smooth((s-.83)/.12))
            rings=max(12,round(c['rings']*.45)) if bud else c['rings']
            tentacle=mesh.surface(f'tentacle_{h}_{t}',lambda s,controls=controls:bezier(controls,s),profile,rings,c['sides'],color,lambda s,p,a=arrival:a+.55*s,
                category='tentacle',root=list(start),axis=list(axis),length=length,phase=h*.91+t*1.827,tipStart=.83,**part_meta)
            if h==0 and t==n//3:mesh.mark('Fluorescent terminal tip',tentacle,end)
            if h==0 and t==n//2:mesh.mark('Long flowing tentacle',tentacle,bezier(controls,.50))
            tentacle_count+=1
        head_specs.append({'center':list(center),'radius':radius,'branch':branch,'bud':bud,'tentacles':n,**({'expansion':expansion} if 'headExpansion' in c else {})})
    mesh.mark('Fleshy oral disc',first_disc,heads[0][0])
    mesh.mark('Compact branching skeleton' if not single else 'Single stony branch',basepart,(0,-1.4,0))
    # Stable central framing, including the single long-tentacle studies.
    center=tuple((min(p[k] for p in mesh.positions)+max(p[k] for p in mesh.positions))/2 for k in range(3))
    mesh.positions=[sub(p,center) for p in mesh.positions]
    for part in mesh.parts:
        for field in ['root','headCenter']:
            if field in part:part[field]=list(sub(part[field],center))
        part['spine']=[v-center[i%3] for i,v in enumerate(part['spine'])]
    for mark in mesh.landmarks:mark['position']=list(sub(mark['position'],center))
    for head in head_specs:head['center']=list(sub(head['center'],center))
    mesh.spec.update(colony=dict(headCount=len(heads),adultHeadCount=sum(c['heads']),budCount=c['buds'],mainBranchCount=len(c['heads']),tentacleCount=tentacle_count,headsPerAdultCluster=c['heads'],tradeMorph='Dragon Soul'),
                     studyMeasurements=dict(branchAnglesFromVertical=branch_angles,heads=head_specs))
    return mesh.finish()


def annotate_selected_full_dome(mesh):
    """Four real surface anchors; keep the approved colony geometry untouched."""
    parts={part['name']:part for part in mesh.parts}
    old={mark['partName']:mark for mark in mesh.landmarks}
    tentacle=old['tentacle_0_16'];tip=old['tentacle_0_10']
    mesh.landmarks=[]
    mesh.mark('Flowing tentacles',parts[tentacle['partName']],tentacle['position'])
    skeleton=parts['skeletal_base'];spine=skeleton['spine']
    station=(len(spine)//3//2)*3
    mesh.mark('Stony skeleton',skeleton,add(spine[station:station+3],(.12,.04,.45)))
    mesh.mark('Turquoise tips',parts[tip['partName']],tip['position'])
    # The attached lateral bud exposes its oral surface from the approved view.
    # Anchor to the mouth's upper cap, not the surrounding oral disc.
    mouth=parts['mouth_20']
    mesh.mark('Polyp mouth',mouth,mouth['spine'][-3:])
    mesh.spec['landmarkRevision']=1
    return mesh


def build_selected_full_dome():
    """The selected dome, with clustered crowns and a compact attached bud."""
    c={**CONFIGS[4], 'length':3.65, 'rings':32, 'flex':1.27, 'flutter':1.24,
       'tipColor':(.34,.97,.94), 'budParent':2, 'budHeadParent':10, 'budAttachment':.62,
       'budOffset':(-.70,-.20,.52), 'budAxis':(-.62,.72,.33), 'budLengthScale':.34,
       'clusterCenters':[(1.02,.70,.10),(-.16,1.08,1.04),(-1.08,.20,-.12),(.08,.87,-1.12)],
       'headOffsets':[
           [(-.54,.30,.41),(.63,-.18,.34),(.34,.22,-.73),(-.52,-.30,-.67),(.08,.72,-.09)],
           [(-.71,-.16,.38),(-.14,.34,.72),(.61,-.22,.40),(.49,.39,-.46),(-.44,.63,-.16)],
           [(-.68,.12,.43),(-.74,.67,-.49),(.09,-.20,-.63),(.44,.28,.33),(-.11,.88,.07)],
           [(-.58,-.24,.18),(.58,.16,.46),(.66,-.12,-.63),(-.47,.50,-.63),(.02,.83,-.10)]],
       'headExpansion':[.91,1.08,.98,1.03,1.12,1.06,.90,1.01,.95,1.10,.96,1.04,.88,1.08,.99,1.11,.94,1.03,.92,1.06]}
    mesh=build(c);mesh.key='euphyllia-glabrescens'
    mesh.spec.update(name='Dragon Soul torch coral',revision=7,
        referenceLabel='Clustered Full dome Dragon Soul colony with a compact lateral bud',
        description='Twenty adult heads form irregular groups at different heights, with subtly different polyp expansion and a short attached lateral bud. Long violet-gold tentacles flow independently and end in pale turquoise tips.',
        features=['Irregular clusters and smaller groups of heads','Compact lateral developing head attached to a nearby corallite','Slightly varied polyp expansion and independent tentacle flow','Violet-gold shafts and pale turquoise tips'],
        referenceNotes='Authored variation of the selected Full dome study, not a measured colony or a hydrodynamic simulation.',
        viewReference=dict(yaw=-.34,pitch=.38,source='previews/euphyllia-studies/05.png'),
        motion=dict(flexScale=c['flex'],flutterScale=c['flutter'],framingPadding=1.25),
        derivation=dict(study='euphyllia-study-05',nominalLengthBefore=2.8,nominalLengthAfter=3.65,tentacleLengthScale=3.65/2.8))
    mesh.spec['colony']['palette']=['violet','gold-amber','turquoise']
    return annotate_selected_full_dome(mesh)


def export(mesh,config):
    bounds=[[min(p[k] for p in mesh.positions) for k in range(3)],[max(p[k] for p in mesh.positions) for k in range(3)]]
    meta=dict(mesh.spec,id=mesh.key,revision=1,level='spaced-2',levelLabel='Form study',pointCount=len(mesh.positions),triangleCount=len(mesh.triangles),edgeCount=len(mesh.edges),parts=mesh.parts,landmarks=mesh.landmarks,bounds=bounds,eyes=[],
              motion=dict(kind='coral',period=24,flexScale=config['flex'],flutterScale=config['flutter'],framingPadding=.95,reference='Illustrative rooted, length-preserving tentacles in a shared variable current.'),
              topology=dict(type='indexed-triangle-mesh',pointsAreVertices=True,occlusionUsesSameVertices=True))
    arrays=dict(positions=('f',[v for p in mesh.positions for v in p]),normals=('f',[v for p in mesh.normals for v in p]),colors=('f',[v for p in mesh.colors for v in p]),sizes=('f',mesh.sizes),triangles=('I',[v for p in mesh.triangles for v in p]),lines=('I',[v for p in mesh.edges for v in p]),colorOrder=('f',mesh.order))
    payload=dict(meta=meta,**{k:encode(kind,values) for k,(kind,values) in arrays.items()})
    file=OUTPUT/(mesh.key+'.js')
    file.write_text('window.DOTMODELS=window.DOTMODELS||{};window.DOTMODELS['+json.dumps(mesh.key+':spaced-2')+']='+json.dumps(payload,separators=(',',':'))+';\n')
    row={**config,'id':mesh.key,'asset':str(file.relative_to(ROOT).with_suffix('')),'points':meta['pointCount'],'triangles':meta['triangleCount'],**meta['colony'],'branchAnglesFromVertical':meta['studyMeasurements']['branchAnglesFromVertical'],'sha256':hashlib.sha256(file.read_bytes()).hexdigest()}
    print(f'{config["code"]}: {row["mainBranchCount"]} branches / {row["headCount"]} heads / {row["tentacleCount"]} tentacles / {row["points"]:,} points',flush=True)
    return row


if __name__=='__main__':
    OUTPUT.mkdir(parents=True,exist_ok=True)
    rows=[export(build(config),config) for config in CONFIGS]
    data={'title':'Euphyllia · Dragon Soul','models':rows}
    (OUTPUT/'catalog.json').write_text(json.dumps(data,indent=2)+'\n')
    (OUTPUT/'catalog.js').write_text('window.DOTMODELS_STUDY='+json.dumps(data,separators=(',',':'))+';\n')
