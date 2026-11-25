#!/usr/bin/env python3
"""Two authored coral surface-point meshes; no external image is embedded.

Indexed anatomical surfaces, soft-tissue part metadata and per-vertex colour
arrival order. Coordinates are illustrative, not scans or colony measurements.
"""
from array import array
from pathlib import Path
import argparse
import base64
import json
import math
import random
import sys

ROOT=Path(__file__).resolve().parents[1]
TAU=math.tau

def add(a,b):return tuple(x+y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def mul(a,s):return tuple(x*s for x in a)
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def norm(a):return math.sqrt(dot(a,a))
def unit(a):return mul(a,1/max(1e-12,norm(a)))
def mix(a,b,t):return tuple(x*(1-t)+y*t for x,y in zip(a,b))
def smooth(x):x=max(0,min(1,x));return x*x*(3-2*x)
def lerp(a,b,t):return a*(1-t)+b*t
def bezier(p,t):
    q=list(p)
    while len(q)>1:q=[mix(q[i],q[i+1],t) for i in range(len(q)-1)]
    return q[0]
def frame(axis):
    axis=unit(axis);reference=(0,0,1) if abs(axis[2])<.88 else (0,1,0)
    x=unit(cross(reference,axis));return x,unit(cross(axis,x))
def encode(kind,values):
    a=array(kind,values)
    if sys.byteorder!='little':a.byteswap()
    return base64.b64encode(a.tobytes()).decode()


class CoralMesh:
    def __init__(self,key,spec):
        self.key,self.spec=key,spec
        self.positions=[];self.colors=[];self.triangles=[];self.parts=[];self.order=[];self.sizes=[];self.landmarks=[]

    def surface(self,name,path,radius,rings,sides,color,order,**meta):
        """Closed tube using sampled centerline and a low-density surface grid."""
        start=len(self.positions);vertices=[];tris=[];params=[];spine=[];station_params=[]
        # Arc length reparameterization avoids crowding at curved controls.
        samples=[path(i/300) for i in range(301)];lengths=[0.]
        for a,b in zip(samples,samples[1:]):lengths.append(lengths[-1]+math.dist(a,b))
        def center(s):
            target=s*lengths[-1];lo,hi=0,300
            while hi-lo>1:
                mid=(lo+hi)//2
                if lengths[mid]<target:lo=mid
                else:hi=mid
            t=(target-lengths[lo])/max(1e-12,lengths[hi]-lengths[lo])
            return mix(samples[lo],samples[hi],t)
        vertices.append(center(0));params.append(0.);spine.append(center(0));station_params.append(0.)
        for j in range(rings):
            s=(j+.5)/rings;c=center(s);axis=unit(sub(center(min(1,s+.005)),center(max(0,s-.005))))
            u,v=frame(axis);r=radius(s);spine.append(c);station_params.append(s)
            for k in range(sides):
                angle=TAU*k/sides
                # Subtle half-cell stagger reduces long vertical bead columns.
                angle+=.22*math.sin(j*.77)
                vertices.append(add(c,mul(add(mul(u,math.cos(angle)),mul(v,math.sin(angle))),r)))
                params.append(s)
        end=len(vertices);vertices.append(center(1));params.append(1.);spine.append(center(1));station_params.append(1.)
        for k in range(sides):
            tris.append((0,1+(k+1)%sides,1+k))
            for j in range(rings-1):
                a=1+j*sides+k;b=1+j*sides+(k+1)%sides;c=1+(j+1)*sides+k;d=1+(j+1)*sides+(k+1)%sides
                tris.extend(((a,b,c),(b,d,c)))
            tris.append((1+(rings-1)*sides+k,1+(rings-1)*sides+(k+1)%sides,end))
        # Ensure outward winding for every overlapping closed component.
        volume=sum(dot(vertices[a],cross(vertices[b],vertices[c])) for a,b,c in tris)/6
        if volume<0:tris=[(a,c,b) for a,b,c in tris]
        self.positions.extend(vertices);self.triangles.extend(tuple(start+i for i in tri) for tri in tris)
        self.colors.extend(color(s,p) for s,p in zip(params,vertices));self.order.extend(order(s,p) for s,p in zip(params,vertices));self.sizes.extend([1.]*len(vertices))
        self.parts.append(dict(name=name,start=start,count=len(vertices),rings=rings,sides=sides,
            spine=[v for p in spine for v in p],stationParameters=station_params,**meta))
        return self.parts[-1]

    def ellipsoid(self,name,center,axes,radii,color,order,rings=7,sides=14,**meta):
        # Closed oblate/radial oral disk; one mesh, not a floating decoration.
        u,v,n=axes;r1,r2,r3=radii
        path=lambda s:add(center,mul(n,(2*s-1)*r3))
        # surface() has a circular local frame; scale radial directions after.
        part=self.surface(name,path,lambda s:r1*math.sqrt(max(0,1-(2*s-1)**2)),rings,sides,color,order,**meta)
        for i in range(part['start'],part['start']+part['count']):
            d=sub(self.positions[i],center);ax=dot(d,u);ay=dot(d,v);az=dot(d,n)
            self.positions[i]=add(center,add(add(mul(u,ax),mul(v,ay*r2/r1)),mul(n,az)))
        return part

    def mark(self,name,part,point):
        index=min(range(part['start'],part['start']+part['count']),key=lambda i:math.dist(self.positions[i],point))
        self.landmarks.append(dict(name=name,partName=part['name'],vertex=index,position=self.positions[index]))

    def finish(self):
        normals=[[0.,0.,0.] for _ in self.positions];edges={}
        for tri in self.triangles:
            a,b,c=tri;n=cross(sub(self.positions[b],self.positions[a]),sub(self.positions[c],self.positions[a]))
            assert norm(n)>1e-12,('degenerate',tri)
            for idx in tri:
                for k in range(3):normals[idx][k]+=n[k]
            for a,b in zip(tri,tri[1:]+tri[:1]):edges.setdefault(tuple(sorted((a,b))),[]).append((a,b))
        assert all(len(v)==2 and v[0]==v[1][::-1] for v in edges.values()),'Closed oriented components'
        self.normals=[unit(n) for n in normals];self.edges=sorted(edges)
        assert all(norm(n)>.999 for n in self.normals)
        assert len(self.landmarks)==4
        assert all(math.isfinite(v) for p in self.positions for v in p)
        assert all(0<=v<=1 for c in self.colors for v in c)
        assert all(0<=v<=1 for v in self.order)
        return self

    def export(self):
        bounds=[[min(p[k] for p in self.positions) for k in range(3)],[max(p[k] for p in self.positions) for k in range(3)]]
        edge_lengths=sorted(math.dist(self.positions[a],self.positions[b]) for a,b in self.edges)
        max_extent=max(b-a for a,b in zip(*bounds))
        meta=dict(self.spec,id=self.key,level='spaced-2',levelLabel='02 · Medium',revision=self.spec.get('revision',3 if self.key=='corallium-rubrum' else 5),static=True,
            pointCount=len(self.positions),triangleCount=len(self.triangles),edgeCount=len(self.edges),
            parts=self.parts,landmarks=self.landmarks,bounds=bounds,eyes=[],
            units=dict(viewer='normalized',metersPerUnit=self.spec['referenceLengthM']/max_extent),
            motion=dict(kind='coral',type='coral',period=24.,flowDirection=[1,0,.32],rig='hierarchical-inextensible-spines',reference='Independent, rooted soft tissues in a coherent variable current; kinematic approximation, not CFD or measured trajectories.',**self.spec.get('motion',{})),
            colorPresentation=dict(kind='colony-growth',duration=8.5,source='colorOrder',note='Illustrative appearance transition, not pigment growth or a bioluminescent signal.'),
            topology=dict(type='indexed-triangle-mesh',pointsAreVertices=True,occlusionUsesSameVertices=True,note='Closed anatomical components intersect at their tissue attachments.'),
            spacing=dict(method='arc-length tube surfaces',target=.095,medianEdge=edge_lengths[len(edge_lengths)//2]))
        arrays=dict(positions=('f',[v for p in self.positions for v in p]),normals=('f',[v for n in self.normals for v in n]),colors=('f',[v for c in self.colors for v in c]),sizes=('f',self.sizes),triangles=('I',[v for t in self.triangles for v in t]),lines=('I',[v for e in self.edges for v in e]),colorOrder=('f',self.order))
        output=ROOT/'models/experiments'/self.key;output.mkdir(parents=True,exist_ok=True)
        payload=dict(meta=meta,**{k:encode(kind,values) for k,(kind,values) in arrays.items()})
        (output/(self.key+'.js')).write_text('window.DOTMODELS=window.DOTMODELS||{};window.DOTMODELS['+json.dumps(self.key+':spaced-2')+']='+json.dumps(payload,separators=(',',':'))+';\n')
        (output/(self.key+'.json')).write_text(json.dumps(dict(meta=meta,**{k:values for k,(_,values) in arrays.items()}),separators=(',',':'))+'\n')
        print(f'{self.key}: {meta["pointCount"]} points / {meta["triangleCount"]} triangles, {len(self.parts)} parts',flush=True)


def build_torch():
    from build_euphyllia_studies import build_selected_full_dome
    return build_selected_full_dome()


def build_torch_legacy():
    spec=dict(name='Dragon Soul torch coral',scientificName='Euphyllia glabrescens',referenceLengthM=.36,
        referenceLabel='Illustrative two-cluster Dragon Soul colony with a lateral bud',
        description='A seven-head cluster and a five-head cluster sit close to a short, robust branching base, with a smaller developing head on the side. Corallites vary in height, cup depth and thickness. Long tubular tentacles carry the Dragon Soul commercial violet-gold-lime appearance; the trade morph is not a separate species.',
        colony=dict(headCount=13,adultHeadCount=12,budCount=1,clusterCount=2,headsPerAdultCluster=[7,5],clusterCenters=[[-1.70,-.12,.14],[1.70,.32,-.34]],tentaclesPerAdultHead=26,tentaclesPerBud=14,tradeMorph='Dragon Soul',palette=['violet','gold-amber','lime-green']),
        features=['Phaceloid hard skeleton with separate corallites','Fleshy oral discs and central mouths','Long unbranched tubular tentacles','Rounded fluorescent tentacle tips'],
        references=['https://museum.wa.gov.au/online-collections/names/Euphyllia-glabrescens/','https://www.coralsoftheworld.org/species_factsheets/species_factsheet_summary/euphyllia-glabrescens/','https://researchers.westernsydney.edu.au/en/studentTheses/investigation-of-the-effect-of-gfp-type-proteins-on-photoinduced/','https://bbcorals.com/products/dragon-soul-torch','https://pacificeastaquaculture.com/products/dragon-soul-torch'],
        referenceNotes='Authored Dragon Soul trade-morph interpretation informed by inspected aquaculture photographs; commercial lighting and colour vary. Tentacle bending is an artistic flow response, not measured dynamics.')
    m=CoralMesh('euphyllia-glabrescens',spec);rng=random.Random(6919)
    clusters=[(-1.70,-.12,.14),(1.70,.32,-.34)]
    patterns=[
        [((-.91,-.22,.46),.59),((-.12,.12,1.04),.46),((.86,-.12,.60),.53),
         ((.96,.26,-.39),.47),((.06,-.04,-1.08),.58),((-.93,.30,-.55),.49),((-.03,.70,.03),.44)],
        [((-.80,-.20,.16),.62),((.57,-.04,-.36),.48),((.10,.14,.72),.56),
         ((-.50,.26,-.65),.47),((.88,-.25,.53),.52)]]
    heads=[(add(center,offset),r,k,local,False) for k,center in enumerate(clusters) for local,(offset,r) in enumerate(patterns[k])]
    heads.append(((-3.10,-.90,.62),.255,0,7,True))
    # Shorten the rigid support, not the crowns or their long soft tentacles.
    # Keep the twelve adult heads in their approved positions and preserve girth.
    base=(0,-2.05,0);split=(0,-1.50,.05)
    base_part=m.surface('skeletal_base',lambda s:bezier([base,(.08,-1.77,.02),split],s),lambda s:(.25+.09*math.sin(math.pi*s))*1.65,10,12,lambda s,p:(.26,.24,.21),lambda s,p:.04+.10*s,category='skeleton',polypId=-1)
    branch_paths=[[split,(c[0]*.66,-1.28,c[2]*.60),add(c,(0,-.58,0))] for c in clusters]
    for k,controls in enumerate(branch_paths):
        m.surface(f'cluster_branch_{k}',lambda s,controls=controls:bezier(controls,s),lambda s:(.25-.055*s)*1.70,16,12,lambda s,p:(.27,.25,.21),lambda s,p,k=k:.10+k*.035+.10*s,category='skeleton',polypId=-1,clusterId=k)
    for h,(c,r,cluster,local,bud) in enumerate(heads):
        axis=unit((-.22,.98,.12) if bud else ((c[0]-clusters[cluster][0])*.09,1,c[2]*.07));u,v=frame(axis)
        stalk_root=bezier(branch_paths[0],.70) if bud else add(clusters[cluster],(0,-.58,0))
        arrival=.34 if bud else .23+cluster*.10+local*.022
        tissue_scale=.50 if bud else 1.;disc_depth=.19*tissue_scale
        # Different ages/heights give different stout stalks and cup depths.
        # The mouth stays inside its own cup; dimensions are artistic, not a
        # claimed growth series. No per-frame scaling is introduced.
        basal_radius=.15 if bud else [.31,.245,.28,.255,.33,.27,.235,.32,.25,.29,.24,.275][h]
        cup_depth=.19 if bud else [.53,.34,.46,.39,.59,.42,.31,.57,.36,.49,.33,.44][h]
        rim_radius=r*(.88+.025*math.sin(h*1.7))
        tip_base=sub(c,mul(axis,.15*tissue_scale))
        stalk_controls=[stalk_root,add(mix(stalk_root,c,.57),(.07*math.sin(h*1.4),.035,.06*math.cos(h*1.1))),tip_base]
        collar_start=max(.25,min(.77,1-cup_depth/max(.1,math.dist(stalk_root,tip_base))))
        part_meta=dict(polypId=h,clusterId=cluster,developmentalStage='bud' if bud else 'adult',headCenter=list(c),headRadius=r,cupDepth=cup_depth,basalRadius=basal_radius)
        def stalk_radius(s,base=basal_radius,rim=rim_radius,start=collar_start):
            shaft=base*(1-.10*s)
            return lerp(shaft,rim,smooth((s-start)/(1-start)))
        old_root=(-1.48,-1.66,.20) if bud else add(clusters[cluster],(0,-.88,0))
        rings=max(6,round(14*math.dist(stalk_root,tip_base)/math.dist(old_root,tip_base)))
        stalk=m.surface(f'corallite_{h}',lambda s,controls=stalk_controls:bezier(controls,s),stalk_radius,rings,12,lambda s,p:(.27,.25,.21),lambda s,p,a=arrival:a-.12+.09*s,category='skeleton',**part_meta)
        disc=m.ellipsoid(f'oral_disc_{h}',c,(u,v,axis),(r,r*.92,disc_depth),lambda s,p:(.25,.09,.36),lambda s,p,a=arrival:a-.02,category='polyp',root=list(sub(c,mul(axis,disc_depth))),axis=list(axis),length=.40*tissue_scale,phase=h*.91,**part_meta)
        mouth=m.ellipsoid(f'mouth_{h}',add(c,mul(axis,.18*tissue_scale)),(u,v,axis),(.14*tissue_scale,.045*tissue_scale,.024*tissue_scale),lambda s,p:(.12,.045,.18),lambda s,p,a=arrival:a-.04,category='mouth',root=list(c),axis=list(axis),length=.38*tissue_scale,phase=h*.91,**part_meta)
        inner,outer=(5,9) if bud else (10,16)
        for j in range(inner+outer):
            ring=0 if j<inner else 1;index=j if ring==0 else j-inner;n=inner if ring==0 else outer
            theta=TAU*(index+.13*h)/n+rng.uniform(-.075,.075)
            radial=add(mul(u,math.cos(theta)),mul(v,math.sin(theta)))
            root=add(c,add(mul(radial,r*(.38 if ring==0 else .80)),mul(axis,.14*tissue_scale)))
            length=((1.90 if ring==0 else 2.20)+rng.random()*(.60 if ring==0 else .70))*(.36 if bud else 1.)
            spread=((.43 if ring==0 else .80)+rng.random()*.30)*(.39 if bud else 1.)
            drift=mul((.27,0,.10),.36 if bud else 1.)
            tip=add(root,add(add(mul(axis,length*(.94 if ring==0 else .82)),mul(radial,spread)),drift))
            controls=[root,add(root,mul(axis,length*.36)),add(tip,add(mul(axis,-.40*(.36 if bud else 1.)),mul(radial,-.18*(.39 if bud else 1.)))),tip]
            thickness=(.060+rng.random()*.017)*(.53 if bud else 1.)
            def radius(s,r=thickness):
                shaft=r*(1-.19*s)
                bulb=r*.36*math.exp(-((s-.90)/.065)**2)
                cap=math.sqrt(max(0,1-((s-.91)/.09)**2)) if s>.91 else 1
                return (shaft+bulb)*cap
            def color(s,p,h=h,j=j,controls=controls,radial=radial):
                # A broad longitudinal gold flank over violet tissue, not a
                # uniformly yellow cylinder. Pale green is limited to the knob.
                center=bezier(controls,s);side=dot(sub(p,center),radial)
                flank=.70+.22*math.tanh(side/.045)
                violet=mix((.24,.075,.36),(.43,.18,.43),smooth(s))
                gold=(.99,.67+.055*math.sin(j*.9+h),.14)
                shaft=mix(violet,gold,smooth((s-.10)/.66)*flank)
                return mix(shaft,(.56,1.,.15),smooth((s-.83)/.12))
            tentacle=m.surface(f'tentacle_{h}_{j}',lambda s,controls=controls:bezier(controls,s),radius,12 if bud else 24,6,color,lambda s,p,a=arrival:a+.55*s,category='tentacle',root=list(root),axis=list(axis),length=length,phase=h*.91+j*1.827,tipStart=.83,**part_meta)
            if h==0 and j==15:m.mark('Rounded fluorescent tips',tentacle,tip)
            if h==1 and j==7:m.mark('Flexible tentacles',tentacle,bezier(controls,.55))
        if bud:m.mark('Developing lateral polyp',disc,add(c,mul(axis,disc_depth)))
    m.mark('Compact stony skeleton',base_part,(0,-1.77,0))
    return m.finish()


def build_red():
    spec=dict(name='Mediterranean red coral',scientificName='Corallium rubrum',referenceLengthM=.20,
        referenceLabel='Illustrative branching colony',
        colony=dict(branchCount=18,polypCount=29),
        description='A rigid red calcified branching axis supports separate white feeding polyps. Each polyp has eight tentacles bearing bilateral pinnules. Only the living soft tissue responds visibly to the surrounding current.',
        features=['Rigid red calcified branching axis','White retractile feeding polyps','Eight pinnate tentacles per polyp','Mouth within each tentacle crown'],
        references=['https://www.fao.org/fishery/docs/CDrom/ARTFIMED/ArtFiWeb/descript/Species/CORCORUB.HTML','https://images.cnrs.fr/photo/20110001_0654','https://doi.org/10.7717/peerj.7076'],
        referenceNotes='Study-informed kinematic illustration. The red colour belongs to the colonial axis/tissue, not symbiotic green algae. No whole-colony pulsing or branching-axis flex is simulated.')
    m=CoralMesh('corallium-rubrum',spec);rng=random.Random(3921)
    # Irregular three-dimensional arborescent colony, not a flat fan.
    branches=[([(0,-2.70,0),(-.12,-1.60,0),(.12,-.35,.06),(.18,1.05,.06)],.30,.17),
        ([(-.02,-1.50,.02),(-.67,-.93,.10),(-1.37,-.35,.22),(-1.85,.70,.22)],.23,.095),
        ([(-.70,-.75,.12),(-1.25,-.35,-.04),(-2.02,-.13,-.12),(-2.44,.18,-.14)],.15,.066),
        ([(-1.42,.05,.20),(-1.45,.59,.18),(-1.39,1.31,.11),(-1.66,1.83,.15)],.11,.052),
        ([(.06,-.84,.04),(.78,-.37,-.08),(1.43,.32,-.22),(1.73,1.30,-.16)],.20,.075),
        ([(1.12,.13,-.18),(1.58,.55,-.02),(2.15,.68,.10),(2.49,1.15,.16)],.13,.055),
        ([(.13,.11,.06),(.24,.91,.02),(.63,1.65,-.16),(.39,2.25,-.22)],.15,.06),
        ([(.13,.68,.06),(-.25,1.11,.18),(-.64,1.61,.29),(-.59,2.17,.30)],.13,.057),
        ([(.02,-.83,.04),(.03,-.24,.75),(.35,.45,1.05),(.23,1.21,1.19)],.15,.06),
        ([(-.04,-1.28,.03),(-.31,-.80,-.63),(-.64,-.10,-.88),(-.52,.54,-.98)],.16,.07)]
    # Short secondary forks use real points on existing branches as their
    # roots. Depth offsets retain an irregular bush instead of a flat red fan.
    forks=[(1,.57,(-2.15,1.18,.60)),(2,.62,(-2.50,.73,-.34)),
        (3,.58,(-2.03,2.05,.34)),(4,.57,(1.15,1.54,.38)),
        (5,.66,(2.38,1.83,-.18)),(6,.60,(.94,2.10,-.48)),
        (8,.62,(.87,1.61,1.12)),(9,.62,(-1.18,.92,-.85))]
    for parent,s,tip in forks:
        root=bezier(branches[parent][0],s);delta=sub(tip,root)
        controls=[root,add(root,add(mul(delta,.30),(0,.07,0))),add(root,add(mul(delta,.72),(0,-.03,.025))),tip]
        branches.append((controls,.088,.038))
    for b,(controls,r0,r1) in enumerate(branches):
        order=lambda s,p:max(0,min(.83,(p[1]+2.7)/5.2*.80))
        radius=lambda s,r0=r0,r1=r1:(lerp(r0,r1,s)*(1+.035*math.sin(s*21)))* (math.sqrt(max(0,1-((s-.94)/.06)**2)) if s>.94 else 1)
        # Dense enough to keep the red axis legible beside the tiny white
        # pinnules; this does not enlarge the points in the shared renderer.
        branch=m.surface(f'red_axis_{b}',lambda s,c=controls:bezier(c,s),radius,48 if b==0 else 36 if b<10 else 24,12 if b<10 else 10,lambda s,p:(.83+.06*math.sin(p[1]*2),.045,.035),order,category='skeleton',branchId=b,polypId=-1)
        if b==0:m.mark('Rigid red axis',branch,(.02,-1.8,0))
    polyp_count=0
    for b,(controls,r0,r1) in enumerate(branches):
        # 2-3 crowns per branch: legible feathered structure rather than white fuzz.
        for j,s in enumerate([.64] if b>=10 else [.38,.70] if b else [.22,.55,.86]):
            c=bezier(controls,s);tangent=unit(sub(bezier(controls,min(1,s+.01)),bezier(controls,max(0,s-.01))))
            ex,ey=frame(tangent);theta=(polyp_count*2.39996)+.30
            # Most crowns face outwards and slightly forward, others give depth.
            outward=unit(add(mul(ex,math.cos(theta)),mul(ey,math.sin(theta))))
            if outward[2]<-.5:outward=unit((outward[0],outward[1],-.25))
            root=add(c,mul(outward,lerp(r0,r1,s)*.84));axis=unit(add(outward,(0,.22,.23)));u,v=frame(axis)
            length=.31+rng.random()*.10;body_top=add(root,mul(axis,length*.60));phase=polyp_count*1.371
            colony_order=max(0,min(.82,(c[1]+2.7)/5.2*.80))
            part_meta=dict(polypId=polyp_count,root=list(root),axis=list(axis),length=length,phase=phase)
            body=m.surface(f'polyp_{polyp_count}',lambda a,root=root,axis=axis,length=length:add(root,mul(axis,a*length*.65)),lambda a:.065+.012*math.sin(math.pi*a),8,8,lambda a,p:(.83,.81,.76),lambda a,p,o=colony_order:min(.96,o+.08+a*.04),category='polyp',**part_meta)
            mouth=m.ellipsoid(f'mouth_{polyp_count}',body_top,(u,v,axis),(.065,.065,.025),lambda a,p:(.40,.38,.33),lambda a,p,o=colony_order:min(.98,o+.12),category='mouth',motionParent=f'polyp_{polyp_count}',**part_meta)
            for arm in range(8):
                angle=TAU*arm/8;radial=add(mul(u,math.cos(angle)),mul(v,math.sin(angle)));side=unit(cross(axis,radial))
                arm_root=add(body_top,mul(radial,.045));reach=.25+rng.random()*.040
                arm_end=add(body_top,add(mul(radial,reach),mul(axis,length*.32)))
                controls_arm=[arm_root,add(body_top,add(mul(radial,reach*.36),mul(axis,.16))),add(arm_end,mul(axis,.07)),arm_end]
                ap=m.surface(f'tentacle_{polyp_count}_{arm}',lambda a,c=controls_arm:bezier(c,a),lambda a:.024*(1-.55*a),8,4,lambda a,p:(.91,.90,.86),lambda a,p,o=colony_order:min(.99,o+.12+.06*a),category='tentacle',motionParent=f'polyp_{polyp_count}',motionSeed=phase+arm*1.827,**part_meta)
                # Bilateral pinnules remain small actual surface components.
                for n,q in enumerate([.28,.51,.73]):
                    pc=bezier(controls_arm,q);plen=(.065+.030*math.sin(math.pi*q))
                    for sign in (-1,1):
                        tip=add(pc,add(mul(side,sign*plen),mul(radial,.03)))
                        m.surface(f'pinnule_{polyp_count}_{arm}_{n}_{sign}',lambda a,pc=pc,tip=tip:mix(pc,tip,a),lambda a:.012*(1-.82*a),2,3,lambda a,p:(.88,.88,.84),lambda a,p,o=colony_order,q=q:min(1.,o+.14+.06*q),category='pinnule',motionParent=f'tentacle_{polyp_count}_{arm}',motionSeed=phase+arm*1.827+n*.79+sign*.31,**part_meta)
                if polyp_count==8 and arm==2:m.mark('Eight pinnate tentacles',ap,bezier(controls_arm,.65))
            if polyp_count==2:m.mark('Retractile white polyps',body,body_top)
            if polyp_count==10:m.mark('Central polyp mouth',mouth,body_top)
            polyp_count+=1
    return m.finish()


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('species',nargs='*',choices=['euphyllia-glabrescens','corallium-rubrum']);args=parser.parse_args()
    for key in args.species or ['euphyllia-glabrescens','corallium-rubrum']:
        (build_torch() if key=='euphyllia-glabrescens' else build_red()).export()
