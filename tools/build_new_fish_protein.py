#!/usr/bin/env python3
"""Experimental fish and a real insulin backbone; never rewrites whale assets.

Every rendered point belongs to the indexed surface used for depth and edges.
Fish forms are artistic interpretations; insulin traces PDB 1MSO chains A+B.
Run from any directory with Python 3 (standard library only).
"""
from array import array
from collections import Counter
from pathlib import Path
import argparse
import base64
import hashlib
import json
import math
import sys

from anatomy import Profile, clamp, cross, mix, smooth, sub, unit
from sampling import sample_surface

ROOT = Path(__file__).resolve().parents[1]
TAU = math.tau


class Mesh:
    def __init__(self, key, meta, step=.145):
        self.key, self.meta, self.step = key, meta, step
        self.positions, self.colors, self.triangles, self.parts = [], [], [], []
        self.eyes, self.landmarks = [], []

    def component(self, name, points, faces, colors, **extra):
        unique, remap, p, c = {}, {}, [], []
        for i, point in enumerate(points):
            key=tuple(round(x,8) for x in point)
            if key not in unique:
                unique[key]=len(p);p.append(point);c.append(colors[i])
            remap[i]=unique[key]
        f=[]
        for tri in faces:
            tri=tuple(remap[i] for i in tri)
            if len(set(tri))<3:continue
            a,b,d=(p[i] for i in tri)
            if math.hypot(*cross(sub(b,a),sub(d,a)))>1e-12:f.append(tri)
        volume=sum(sum(p[a][k]*cross(p[b],p[c])[k] for k in range(3)) for a,b,c in f)/6
        if volume<0:f=[(a,c,b) for a,b,c in f]
        start=len(self.positions)
        self.positions.extend(p);self.colors.extend(c)
        self.triangles.extend(tuple(start+i for i in tri) for tri in f)
        self.parts.append(dict(name=name,start=start,count=len(p),**extra))

    def sweep(self, name, fn, color, contours=(0.,.25,.5,.75), **extra):
        p,f,uv,_=sample_surface(fn,self.step,contours=contours)
        self.component(name,p,f,[color(u,v,p) for (u,v),p in zip(uv,p)],**extra)

    def eye(self, target, side):
        part=next(p for p in self.parts if p['name']=='body')
        i=min(range(part['start'],part['start']+part['count']),key=lambda i:math.dist(self.positions[i],target))
        self.colors[i]=(.96,.94,.76)
        self.eyes.append(dict(center=i,side=side,lid=[],style='single-point',position=self.positions[i]))

    def export(self):
        p=self.positions;n=[[0.,0.,0.] for _ in p];edges=Counter()
        for a,b,c in self.triangles:
            normal=cross(sub(p[b],p[a]),sub(p[c],p[a]))
            for i in (a,b,c):
                for k in range(3):n[i][k]+=normal[k]
            for a,b in ((a,b),(b,c),(c,a)):edges[tuple(sorted((a,b)))]+=1
        assert all(v==2 for v in edges.values()), f'{self.key}: unclosed surface {Counter(edges.values())}'
        n=[unit(v) for v in n];lines=sorted(edges)
        sizes=[1.]*len(p)
        for part in self.parts:
            if 'pointSize' in part:
                sizes[part['start']:part['start']+part['count']]=[part['pointSize']]*part['count']
        for e in self.eyes:sizes[e['center']]=e.get('size',1.7)
        bounds=[[min(v[k] for v in p) for k in range(3)],[max(v[k] for v in p) for k in range(3)]]
        metadata=dict(self.meta,id=self.key,revision=1,level='spaced-2',levelLabel='02 · Medium',
                      static=True,pointCount=len(p),triangleCount=len(self.triangles),edgeCount=len(lines),
                      bounds=bounds,parts=self.parts,eyes=self.eyes,landmarks=self.landmarks,
                      topology=dict(type='indexed-triangle-mesh',pointsAreVertices=True,occlusionUsesSameVertices=True,
                                    note='Closed components share the exact point vertices; roots overlap naturally.'),
                      spacing=dict(target=self.step,method='surface-arc-length-with-tangent-relaxation'))
        flat=lambda rows:[v for row in rows for v in row]
        arrays=dict(positions=flat(p),normals=flat(n),colors=flat(self.colors),sizes=sizes,
                    triangles=flat(self.triangles),lines=flat(lines))
        data=dict(meta=metadata)
        for key,values in arrays.items():
            a=array('I' if key in ('triangles','lines') else 'f',values)
            if sys.byteorder!='little':a.byteswap()
            data[key]=base64.b64encode(a.tobytes()).decode()
        out=ROOT/'models/experiments'/self.key;out.mkdir(parents=True,exist_ok=True)
        (out/f'{self.key}.js').write_text('window.DOTMODELS=window.DOTMODELS||{};window.DOTMODELS['+json.dumps(self.key+':spaced-2')+']='+json.dumps(data,separators=(',',':'))+';\n')
        (out/f'{self.key}.json').write_text(json.dumps(dict(meta=metadata,**arrays),separators=(',',':'))+'\n')
        print(f'{self.key}: {len(p)} vertices, {len(self.triangles)} triangles, closed components',flush=True)
        return metadata


def loft(profile, start, length):
    def fn(u,v):
        width,top,bottom=profile(u);theta=TAU*v
        return (start+length*u,(top+bottom)*.5+(top-bottom)*.5*math.cos(theta),width*math.sin(theta))
    return fn


def median_fin(mesh,name,rows,color,thickness=.055):
    # X, base Y, free Y, half thickness; a thin closed foil along the back/belly.
    profile=Profile(rows)
    def fn(u,v):
        x,base,tip=profile(u);theta=TAU*v
        return (x,(base+tip)*.5+(tip-base)*.5*math.cos(theta),thickness*math.sin(math.pi*u)**.6*math.sin(theta))
    mesh.sweep(name,fn,color,pivot=[rows[0][1],rows[0][2],0])


def caudal(mesh,rows,color):
    # A vertical fan, with a rounded margin or the shallow pike fork.
    profile=Profile(rows)
    def fn(u,v):
        y,lead,trail=profile(u);theta=TAU*v
        return ((lead+trail)*.5+(trail-lead)*.5*math.cos(theta),y,.055*math.sin(math.pi*u)**.6*math.sin(theta))
    mesh.sweep('caudal',fn,color,contours=(0.,.5),pivot=[mesh.meta['motion']['tailRoot'],0,0])


def paired_fin(mesh,name,side,pivot,span,drop,chord,color):
    profile=Profile([(0,-.15,.15),(.2,-.20,.48),(.55,.12,.87),(.82,.55,.99),(1,.88,.88)])
    def fn(u,v):
        lead,trail=profile(u);theta=TAU*v
        x=pivot[0]+chord*((lead+trail)*.5+(trail-lead)*.5*math.cos(theta))
        y=pivot[1]-drop*u+.045*math.sin(theta)*(1-u)**.4
        z=pivot[2]+side*span*u
        return x,y,z
    mesh.sweep(f'{name}_{side}',fn,color,contours=(0.,.5),pivot=pivot)


def fish_gray(value):
    value=clamp(value,.02,1.)
    return value,value,value


def fish_export(mesh):
    # The eye helper is shared with the older protein builder; neutralize here.
    mesh.colors=[fish_gray(sum(c)/3) for c in mesh.colors]
    mesh.meta.setdefault('anatomyRevision',2)
    mesh.meta['palette']='neutral grayscale; R=G=B in exported geometry'
    return mesh.export()


FISH_EYES = {
    # Angles run from the posterior edge toward the dorsal edge. These sparse
    # samples reduce the inspected photographs, without copying their glints.
    'emperor-juvenile':dict(radii=(.145,.154),angles=(0,42,94,148,198,247,310),
        tones=(.23,.14,.065,.20,.24,.17,.075),pupil=(0,89,182,275),pupilScale=(.62,.70),
        pupilTone=.025,size=.96,description='Narrow broken side crescents around a dark juvenile eye',
        reference='https://images.reeflife.org/0/species_da_57bd4cbd5f29a.w1000.h666.jpg'),
    'emperor-adult':dict(radii=(.128,.116),angles=(0,48,111,176,238,302),
        tones=(.095,.060,.045,.090,.16,.125),pupil=(0,124,244),pupilScale=(.71,.72),
        pupilTone=.035,size=.90,description='Low-contrast oval seated inside the adult dark eye mask',
        reference='https://images.reeflife.org/0/species_07_5743aa11d2262.w1000.h666.jpg'),
    'pike':dict(radii=(.132,.135),angles=(0,35,73,109,147,184,220,256,293,329),
        tones=(.34,.28,.21,.20,.25,.34,.43,.45,.41,.36),pupil=(0,72,144,216,288),pupilScale=(.61,.69),
        pupilTone=.035,size=1.02,description='Broad subdued circular iris, darker above, around a large pupil',
        reference='https://www.fws.gov/media/pike-close'),
    'darwin':dict(radii=(.133,.119),angles=(0,56,122,182,239,305),
        tones=(.13,.085,.065,.095,.17,.15),pupil=(0,87,177,271),pupilScale=(.69,.72),
        pupilTone=.025,size=.94,description='Small dark oval with a subdued lower iris before the first white bar',
        reference='https://www.seaandreefaquaculture.com/images/stories/virtuemart/product/s&r-darwin-ocellaris-clownfish.jpg'),
}


def fish_mark_eye(mesh,body,uv,side,kind):
    """A shallow, species-specific reduction of the inspected eye photographs."""
    spec=FISH_EYES[kind]
    part=next(p for p in mesh.parts if p['name']=='body')
    target=body(*uv)
    body_vertex=min(range(part['start'],part['start']+part['count']),
        key=lambda i:math.dist(mesh.positions[i],target))
    # Keep the body mesh/color baseline, including its earlier marked vertex.
    mesh.colors[body_vertex]=tuple(min(.90,c*1.22) for c in mesh.colors[body_vertex])
    u,v=uv;epsilon=.0001
    dot=lambda a,b:sum(x*y for x,y in zip(a,b))
    def frame(uu,vv):
        du=tuple(x/(2*epsilon) for x in sub(body(uu+epsilon,vv),body(uu-epsilon,vv)))
        dv=tuple(x/(2*epsilon) for x in sub(body(uu,vv+epsilon),body(uu,vv-epsilon)))
        n=unit(cross(du,dv))
        if n[2]*side<0:n=tuple(-x for x in n)
        return du,dv,n
    du,dv,normal=frame(u,v)
    tangent=unit(du);vertical=unit(cross(normal,tangent))
    if vertical[1]<0:vertical=tuple(-x for x in vertical)
    e,f,g=dot(du,du),dot(du,dv),dot(dv,dv);det=e*g-f*f
    def surface_point(angle,scales,offset):
        phi=math.radians(angle)
        delta=tuple(spec['radii'][0]*scales[0]*tangent[k]*math.cos(phi)+
            spec['radii'][1]*scales[1]*vertical[k]*math.sin(phi) for k in range(3))
        h1,h2=dot(delta,du),dot(delta,dv)
        uu=u+(g*h1-f*h2)/det;vv=v+(e*h2-f*h1)/det
        p=body(uu,vv);n=frame(uu,vv)[2]
        return tuple(p[k]+n[k]*offset for k in range(3))
    outer=spec['angles'];inner=spec['pupil'];n=len(outer);m=len(inner)
    points=[tuple(target[k]+normal[k]*.021 for k in range(3))]
    points += [surface_point(a,spec['pupilScale'],.021) for a in inner]
    points += [surface_point(a,(1,1),.015) for a in outer]
    points += [surface_point(a,(1,1),-.002) for a in outer]
    points += [tuple(target[k]-normal[k]*.002 for k in range(3))]
    pupil_start=1;outer_start=1+m;rear_start=1+m+n;back=len(points)-1
    tones=[spec['pupilTone']]*(1+m)+list(spec['tones'])+[.04]*n+[.025]
    faces=[(0,pupil_start+j,pupil_start+(j+1)%m) for j in range(m)]
    # Join rings with different, deliberately irregular sample angles.
    i=j=0
    while i<n or j<m:
        a=outer_start+i%n;b=pupil_start+j%m
        next_outer=(outer[(i+1)%n]+(360 if i+1>=n else 0)) if i<n else math.inf
        next_inner=(inner[(j+1)%m]+(360 if j+1>=m else 0)) if j<m else math.inf
        if next_outer<=next_inner:
            faces.append((a,outer_start+(i+1)%n,b));i+=1
        else:
            faces.append((a,pupil_start+(j+1)%m,b));j+=1
    for j in range(n):
        a=outer_start+j;b=outer_start+(j+1)%n;c=rear_start+j;d=rear_start+(j+1)%n
        faces.extend(((a,c,b),(b,c,d),(back,d,c)))
    start=len(mesh.positions)
    mesh.component(f'eye_{side}',points,faces,[fish_gray(t) for t in tones],pointSize=spec['size'])
    mesh.eyes.append(dict(center=start,side=side,lid=[],style='reduced-species-eye',size=.82,
        shape=kind,position=mesh.positions[start],bodyUV=list(uv),sourceVertex=body_vertex,
        visibleVertices=list(range(start,start+1+m+n)),irisVertices=list(range(start+outer_start,start+outer_start+n)),
        radii=list(spec['radii']),description=spec['description'],reference=spec['reference']))


def fish_median_fin(mesh,name,rows,color,rays=24,sweep=.14,root_fn=None):
    if root_fn:
        rows=[tuple([row[0],row[1],root_fn(row[1]),root_fn(row[1]) if i in (0,len(rows)-1) else row[3]]) for i,row in enumerate(rows)]
    profile=Profile(rows)
    samples=[profile(i/64) for i in range(65)] if root_fn else [row[1:] for row in rows]
    mesh.meta.setdefault('motion',{}).setdefault('finProfiles',{})[name]=[[x,root_fn(x) if root_fn else base,tip] for x,base,tip in samples]
    def fn(u,v):
        x,base,tip=profile(u);theta=TAU*v
        if root_fn:base=root_fn(x)
        h=(1+math.cos(theta))*.5
        rib=(.5+.5*math.cos(TAU*rays*u))**6
        thickness=(.022+.018*rib)*math.sin(math.pi*u)**.55
        # Ray corrugations belong to the actual membrane surface.
        return x+sweep*h*math.sin(math.pi*u),base+(tip-base)*h,thickness*math.sin(theta)
    def ink(u,v,p):
        c=sum(color(u,v,p))/3
        rib=(.5+.5*math.cos(TAU*rays*u))**5
        return fish_gray(.82*c+.16*rib)
    mesh.sweep(name,fn,ink,pivot=[rows[0][1],rows[0][2],0])


def fish_caudal(mesh,rows,color,rays=15):
    profile=Profile(rows);root=mesh.meta['motion']['tailRoot']
    def phase(p):return math.atan2(p[1],max(.08,p[0]-root))*rays
    def fn(u,v):
        y,lead,trail=profile(u);theta=TAU*v
        x=(lead+trail)*.5+(trail-lead)*.5*math.cos(theta)
        rib=(.5+.5*math.cos(phase((x,y))))**6
        thickness=(.024+.020*rib)*math.sin(math.pi*u)**.55
        return x,y,thickness*math.sin(theta)
    def ink(u,v,p):
        c=sum(color(u,v,p))/3
        rib=(.5+.5*math.cos(phase(p)))**5
        return fish_gray(c*.78+.20*rib)
    mesh.sweep('caudal',fn,ink,contours=(0.,.5),pivot=[root,0,0])


def fish_paired_fin(mesh,name,side,pivot,span,drop,chord,color,rays=12):
    profile=Profile([(0,-.10,.10),(.14,-.14,.40),(.42,-.04,.86),(.72,.35,1.),(.90,.70,.96),(1,.88,.88)])
    def rib_at(x,y,z):
        spread=math.hypot(y-pivot[1],z-pivot[2])
        angle=math.atan2(x-pivot[0],max(.04,spread))
        return (.5+.5*math.cos(rays*angle))**6
    def fn(u,v):
        lead,trail=profile(u);theta=TAU*v
        x=pivot[0]+chord*((lead+trail)*.5+(trail-lead)*.5*math.cos(theta))
        y=pivot[1]-drop*u;z=pivot[2]+side*span*u
        thickness=(.025+.018*rib_at(x,y,z))*(1-u)**.45
        return x,y+thickness*math.sin(theta),z
    def ink(u,v,p):
        return fish_gray(.82*sum(color(u,v,p))/3+.16*rib_at(*p))
    mesh.sweep(f'{name}_{side}',fn,ink,contours=(0.,.5),pivot=pivot)


def emperor(juvenile=False):
    key='emperor-juvenile' if juvenile else 'emperor-adult'
    # Stage-specific profiles from RLS photographs and the CIESM specimen plate.
    # Juveniles are deeper discs with long rounded posterior membranes.
    if juvenile:
        start,length,tailroot=-3.60,6.0,2.40
        profile=Profile([(0,0,-.10,-.10),(.014,.12,.16,-.30),(.05,.24,.72,-.72),
            (.11,.37,1.31,-1.19),(.20,.47,1.87,-1.65),(.34,.51,2.08,-1.91),
            (.52,.48,2.10,-1.92),(.70,.37,1.72,-1.54),(.84,.21,.84,-.78),
            (.95,.11,.21,-.21),(1,.08,.14,-.14)])
        eye_uv=(.105,.205)
    else:
        start,length,tailroot=-4.18,6.78,2.60
        profile=Profile([(0,0,.12,.12),(.014,.15,.32,-.065),(.05,.28,.74,-.47),
            (.10,.42,1.22,-.87),(.17,.55,1.68,-1.32),(.30,.67,1.99,-1.73),
            (.47,.67,2.03,-1.89),(.65,.54,1.79,-1.69),(.79,.32,1.14,-1.12),
            (.91,.14,.30,-.30),(1,.09,.17,-.17)])
        eye_uv=(.115,.205)
    base=loft(profile,start,length)
    def gill_x(y):return (-1.82 if juvenile else -1.90)-.18*(y/1.2)**2
    def mouth_y(x):return (-.10 if juvenile else .12)-.12*(x-start)
    def body(u,v):
        x,y,z=base(u,v)
        side=math.sin(TAU*v);lateral=abs(side)**4*smooth(0,.02,u)
        g=math.exp(-((x-gill_x(y))/.075)**2)*(1-smooth(1.25,1.65,abs(y)))
        rim=math.exp(-((x-gill_x(y)+.085)/.065)**2)*(1-smooth(1.25,1.65,abs(y)))
        mouth=math.exp(-((y-mouth_y(x))/.035)**2)*(1-smooth(-3.50,-2.95,x))
        # Recessed opercular seam and lip split; cheek rim in the same mesh.
        z+=math.copysign(lateral*(.028*rim-.055*g-.035*mouth),z or 1)
        return x,y,z
    def color(u,v,p):
        x,y,z=p
        if juvenile:
            # An elongated posterior ring, surrounded by partial bands.
            r=math.hypot((x-1.24)*.92,y*.83)
            phase=(r/.83)%1
            stripe=1-smooth(.065,.125,abs(phase-.35))
            secondary=1-smooth(.035,.085,abs(phase-.69))
            shade=.045+.87*stripe+.16*secondary
        else:
            # A slightly wider period survives the reduced group view without
            # replacing the horizontal bands by an almost uniform gray field.
            stripe=1-smooth(.14,.23,abs(((y+.105*x+.025*x*x)/.46)%1-.5))
            shade=.030+.89*stripe
            if x<-1.55:
                shade=.82
                mask=abs(x+3.40+.20*(y-.40)**2)
                if mask<.26:shade=.025+.48*smooth(.17,.26,mask)
                wedge=abs(x+1.99+.11*y)
                if wedge<.30 and y<1.1:shade=.035+.35*smooth(.21,.30,wedge)
        groove=math.exp(-((x-gill_x(y))/.07)**2)*(1-smooth(1.18,1.65,abs(y)))
        lip=math.exp(-((y-mouth_y(x))/.045)**2)*(1-smooth(-3.45,-2.97,x))
        cheek=.07*math.exp(-((x+2.7)/.6)**2-((y+.4)/.6)**2)
        shade=shade*(1-.58*groove)*(1-.6*lip)+cheek
        return fish_gray(shade)
    meta=dict(name='Juvenile emperor angelfish' if juvenile else 'Adult emperor angelfish',scientificName='Pomacanthus imperator',
        referenceLengthM=.10 if juvenile else .35,referenceLabel='Juvenile · 10 cm reference' if juvenile else 'Adult · 35 cm reference',
        description='A compressed juvenile reef angelfish with concentric pale bands, a low mouth, curved gill cover and fin rays.' if juvenile else 'A deep reef angelfish with fine pale bands, a curved eye mask, rounded forehead and radiating fin membranes.',
        features=['Low projecting mouth with a recessed lip seam','Rounded forehead and modeled opercular rim',
            'Posterior concentric rings in grayscale' if juvenile else 'Narrow pale bands and a curved eye mask in grayscale',
            'Continuous dorsal and anal membranes with raised rays','Rounded caudal fan; swept paired fins','Reduced eye structure specific to this life stage'],
        motion=dict(kind='fish',bendStart=-.4,tailRoot=tailroot),
        references=['https://reeflife.org/species/pomacanthus-imperator/','https://ciesm.org/atlas/fishes_2nd_edition/Pomacanthus_imperator.pdf','https://www.kahaku.go.jp/research/db/zoology/Fishes_of_Andaman_Sea/contents/pomacanthidae/06.html'])
    meta['anatomyRevision']=4
    meta['description']=('A deep juvenile disc with a small head, thin caudal fan and long rounded dorsal/anal membranes.' if juvenile else
        'An oval adult angelfish with a small protractile mouth, shallow forehead concavity, extended soft dorsal fin and tapered pelvic rays.')
    meta['features'][:2]=['Stage-specific steep forehead, full cheek and compressed trunk','A projecting mouth, preopercular spine and anatomically placed eyes']
    # Juveniles are displayed at less than half the adult's linear size.
    # Retaining the adult sampling density merges their dots into solid rings.
    # Sample the same analytic anatomy more openly; all dots remain vertices.
    if juvenile:
        meta['anatomyRevision']=5
        meta['samplingNotes']='Open surface sampling for the smaller juvenile display; unchanged analytic anatomy.'
    mesh=Mesh(key,meta,.18 if juvenile else .116)
    anchors=[eye_uv,(eye_uv[0],1-eye_uv[1])]
    points,faces,uv,_=sample_surface(body,mesh.step,anchors=anchors,contours=(0.,.25,.5,.75))
    mesh.component('body',points,faces,[color(u,v,p) for (u,v),p in zip(uv,points)])
    if juvenile:
        dorsal=[(0,-2.56,1.40,1.40),(.16,-1.90,1.76,2.23),(.36,-.90,2.04,2.52),
            (.56,.25,1.98,2.58),(.75,1.25,1.0,2.49),(.88,1.94,.25,2.13),
            (.96,2.29,.11,1.20),(1,2.39,.10,.10)]
        anal=[(0,-2.07,-1.59,-1.59),(.2,-1.26,-1.84,-2.22),(.43,-.02,-1.83,-2.48),
            (.66,1.13,-1.04,-2.49),(.84,1.96,-.23,-2.06),(.96,2.29,-.11,-1.0),(1,2.39,-.10,-.10)]
        tail=[(0,-.76,2.98,2.98),(.15,-.65,2.48,3.42),(.5,0,2.29,3.56),(.85,.65,2.48,3.42),(1,.76,2.98,2.98)]
        tailcolor=lambda u,v,p:fish_gray(.39+.10*math.cos(v*TAU)**2)
    else:
        dorsal=[(0,-3.02,1.39,1.39),(.16,-2.14,1.77,2.13),(.35,-.91,1.99,2.30),
            (.55,.36,1.68,2.31),(.73,1.42,.65,2.10),(.87,2.14,.18,1.63),
            (.95,2.47,.11,1.18),(1,2.59,.10,.10)]
        anal=[(0,-1.87,-1.64,-1.64),(.19,-.94,-1.86,-2.08),(.43,.27,-1.60,-2.30),
            (.66,1.35,-.80,-2.22),(.84,2.06,-.20,-1.72),(.95,2.46,-.11,-.70),(1,2.59,-.10,-.10)]
        tail=[(0,-.80,3.42,3.42),(.15,-.69,2.78,3.86),(.5,0,2.49,4.01),(.85,.69,2.78,3.86),(1,.80,3.42,3.42)]
        tailcolor=lambda u,v,p:fish_gray(.84)
    fish_median_fin(mesh,'dorsal',dorsal,color,rays=33,sweep=.06,root_fn=lambda x:profile((x-start)/length)[1]-.13)
    fish_median_fin(mesh,'anal',anal,color,rays=22,sweep=.06,root_fn=lambda x:profile((x-start)/length)[2]+.13)
    fish_caudal(mesh,tail,tailcolor,rays=28)
    pivots={};pelvic={}
    for side in (-1,1):
        pivot=[-1.75,-.10,side*(.43 if juvenile else .55)];pivots[str(side)]=pivot
        fish_paired_fin(mesh,'pectoral',side,pivot,.63,.58,1.12,lambda u,v,p:fish_gray(.55),rays=20)
        pivot=[-1.31,-1.62,side*.25];pelvic[str(side)]=pivot
        fish_paired_fin(mesh,'pelvic',side,pivot,.11,.52 if juvenile else .92,.58,color,rays=12)
        # A small posteriorly directed preopercular spine, characteristic of
        # angelfishes; its root overlaps the cheek, not an ornamental dot line.
        target=(gill_x(-.55),-.55,side*.45)
        bodypart=mesh.parts[0]
        root=min(mesh.positions[:bodypart['count']],key=lambda p:math.dist(p,target))
        points=[(root[0]-.035,root[1]-.04,root[2]-.015*side),
            (root[0]-.035,root[1]+.045,root[2]-.015*side),
            (root[0]-.035,root[1],root[2]+.025*side),
            (root[0]+.24,root[1]-.12,root[2]+.035*side)]
        mesh.component(f'opercular_spine_{side}',points,[(0,1,2),(0,3,1),(1,3,2),(2,3,0)],
            [fish_gray(.28)]*4,pointSize=.72)
        fish_mark_eye(mesh,body,(eye_uv[0],eye_uv[1] if side==1 else 1-eye_uv[1]),side,key)
    meta['motion'].update(pectoralPivots=pivots,pelvicPivots=pelvic)
    dorsal_mid=dorsal[len(dorsal)//2];anal_mid=anal[len(anal)//2]
    mesh.landmarks=[fish_landmark(mesh,'Eye',mesh.eyes[-1]['position'],'eye_1'),
        fish_landmark(mesh,'Mouth',body(.018,.25),'body'),
        fish_landmark(mesh,'Operculum',[gill_x(0),0,.5],'body'),
        fish_landmark(mesh,'Dorsal fin',[dorsal_mid[1],dorsal_mid[3],0],'dorsal'),
        fish_landmark(mesh,'Anal fin',[anal_mid[1],anal_mid[3],0],'anal'),
        fish_landmark(mesh,'Caudal fin',[tail[-3][3],0,0],'caudal'),
        fish_landmark(mesh,'Pectoral fin',[-1.1,-.4,1.0],'pectoral_1'),
        fish_landmark(mesh,'Pelvic fin',[-.7,-2.3,.4],'pelvic_1'),
        fish_landmark(mesh,'Caudal peduncle',body(.96,0),'body')]
    return fish_export(mesh)


def fish_landmark(mesh,name,target,part=None):
    ranges=[p for p in mesh.parts if part is None or p['name']==part]
    indices=(i for p in ranges for i in range(p['start'],p['start']+p['count']))
    index=min(indices,key=lambda i:math.dist(target,mesh.positions[i]))
    return dict(name=name,position=mesh.positions[index],vertex=index)


def fish_teeth(mesh,name,teeth):
    # Sparse low-poly closed canines, rooted inside the oral surfaces.
    points=[];faces=[]
    for root,height,side in teeth:
        offset=len(points);sides=6
        for t,radius in [(0,.011),(.58,.005)]:
            for j in range(sides):
                theta=TAU*j/sides
                points.append((root[0]+.022*t+radius*math.cos(theta),root[1]+height*t,
                    root[2]-side*.007*t+radius*math.sin(theta)))
        tip=len(points);points.append((root[0]+.022,root[1]+height,root[2]-side*.007))
        cap=len(points);points.append(root)
        for j in range(sides):
            a=offset+j;b=offset+(j+1)%sides;c=offset+sides+j;d=offset+sides+(j+1)%sides
            faces.extend([(a,b,c),(b,d,c),(c,d,tip),(cap,b,a)])
    mesh.component(name,points,faces,[fish_gray(.88)]*len(points),pointSize=.55)


def pike():
    # Reference proportions: flattened snout, eye midway along the head,
    # long near-cylindrical trunk and a caudal fan only modestly taller than it.
    profile=Profile([(0,0,.10,.10),(.012,.18,.13,.035),(.07,.29,.19,-.035),
        (.14,.34,.34,-.22),(.22,.43,.51,-.47),(.29,.49,.61,-.59),
        (.42,.48,.65,-.63),(.58,.43,.61,-.58),(.73,.34,.48,-.46),
        (.87,.23,.27,-.26),(.94,.15,.18,-.18),(1,.10,.16,-.16)])
    base=loft(profile,-4.95,8.62)
    def gill_x(y):return -2.48-.30*((y+.03)/.58)**2
    def body(u,v):
        x,y,z=base(u,v);lateral=abs(math.sin(TAU*v))**4*smooth(0,.02,u)
        groove=math.exp(-((x-gill_x(y))/.065)**2)
        rim=math.exp(-((x-gill_x(y)+.08)/.065)**2)
        z+=math.copysign(lateral*(.035*rim-.052*groove),z or 1)
        # Dorsolateral brow and nasal ridge are low relief, not extra dots.
        brow=math.exp(-((x+3.65)/.34)**2-((y-.30)/.16)**2)
        z+=math.copysign(.018*brow*smooth(0,.02,u),z or 1)
        return x,y,z
    spots=[]
    for row,cy in enumerate([-.45,-.25,-.03,.18,.38,.52]):
        for column in range(14):
            h=math.sin(column*2.67+row*4.13)
            cx=-2.27+column*.405+(row%2)*.19+.045*h
            spots.append((cx,cy+.024*math.sin(column*1.9+row),.13+.027*h,
                .055+.012*math.cos(column*1.73-row),.14*math.sin(column+row*2)))
    def color(u,v,p):
        x,y,z=p
        ct=clamp(y/.7,-1,1)
        shade=.18-.06*ct+.18*smooth(.1,.75,-ct)
        # Irregular bean-shaped patches, rather than a repeating diamond grid.
        spot=0.
        for cx,cy,rx,ry,tilt in spots:
            dx=x-cx;dy=y-cy
            if abs(dx)>.23 or abs(dy)>.13:continue
            qx=dx/rx;qy=(dy-tilt*dx)/ry+.18*math.cos(qx*math.pi)
            spot=max(spot,1-smooth(.62,1.08,math.hypot(qx,qy)))
        shade+=.67*spot*smooth(-2.70,-2.0,x)*(1-smooth(.53,.95,ct))
        lateral=.14*math.exp(-((y-(.12-.015*x))/.035)**2)*smooth(-2.6,-1.7,x)
        shade+=lateral
        groove=math.exp(-((x-gill_x(y))/.065)**2)
        shade*=1-.63*groove
        if x<-2.8:shade+=.14*smooth(.25,-.3,y)
        # Cheek scalation suggested in relief-sized shades, not a noisy layer.
        cheek=math.exp(-((x+2.98)/.42)**2-((y+.05)/.38)**2)
        shade+=.04*cheek*math.cos(x*35+y*21)**2
        return fish_gray(shade)
    def fincolor(u,v,p):
        x,y,z=p
        shade=.66+.12*math.cos(x*15+y*5)*math.cos(y*16-x*4)
        return fish_gray(shade)
    meta=dict(name='Northern pike',scientificName='Esox lucius',referenceLengthM=.80,referenceLabel='80 cm reference',
        description='A long freshwater predator with a shallow open duckbill, separate lower jaw, curved operculum and rear-set ray fins.',
        features=['Flattened upper snout and separately modeled lower jaw','Recessed gill-cover seam and low brow relief',
            'Pale flank spots and a subtle lateral line','Rear-set dorsal and anal fins with visible membrane rays',
            'Shallow forked caudal fin scaled to the body','All point colors are neutral grayscale'],
        anatomyRevision=3,motion=dict(kind='fish',bendStart=-1.,tailRoot=3.67,jawPivot=[-2.60,-.28,0],jawParts=['jaw','teeth_lower']),
        references=['https://portal.ct.gov/deep/fishing/freshwater/freshwater-fishes-of-connecticut/northern-pike',
            'https://www.dnr.state.mn.us/minnaqua/speciesprofile/northern_pike.html',
            'https://www.dfo-mpo.gc.ca/species-especes/profiles-profils/northernpike-grandbrochet-eng.html'])
    meta['features'].extend(['Irregular bean-shaped flank markings','Small upper teeth and larger recurved lower canines inside the mouth'])
    meta['references'].extend(['https://www.fws.gov/media/pike-close','https://dnr.maryland.gov/fisheries/Pages/fish-facts.aspx?fishname=Northern+Pike','https://commons.wikimedia.org/wiki/File:Northern_pike_(Esox_lucius)_in_Austria.webm'])
    mesh=Mesh('pike',meta,.084);mesh.sweep('body',body,color)
    jawprofile=Profile([(0,0,-.19,-.19),(.025,.14,-.14,-.27),(.15,.23,-.17,-.34),
        (.38,.29,-.20,-.42),(.63,.35,-.24,-.51),(.83,.35,-.30,-.52),(1,0,-.38,-.38)])
    jaw=loft(jawprofile,-5.02,2.65)
    def jawcolor(u,v,p):
        lip=.20*math.exp(-((v%1-.0)/.08)**2)
        return fish_gray(.73+lip-.12*smooth(.2,.85,u))
    mesh.sweep('jaw',jaw,jawcolor)
    lower=[];upper=[]
    for side in (-1,1):
        for i in range(11):
            x=-4.70+i*.147
            root=jaw((x+5.02)/2.65,.15 if side==1 else .85)
            lower.append((root,.034+.022*(.5+.5*math.sin(i*2.1)),side))
        for i in range(12):
            x=-4.70+i*.125
            root=body((x+4.95)/8.62,.40 if side==1 else .60)
            upper.append((root,-(.022+.012*(.5+.5*math.sin(i*1.7))),side))
    fish_teeth(mesh,'teeth_lower',lower);fish_teeth(mesh,'teeth_upper',upper)
    meta['dentition']=dict(lowerCanines=22,upperTeeth=24,representation='Reduced artistic sample of recurved jaw teeth; not an exact tooth census')
    fish_median_fin(mesh,'dorsal',[(0,1.65,.39,.39),(.16,1.98,.36,.77),(.40,2.49,.25,1.04),
        (.65,2.98,.16,.97),(.86,3.30,.13,.62),(1,3.53,.13,.13)],fincolor,rays=20,sweep=.16)
    fish_median_fin(mesh,'anal',[(0,1.9,-.35,-.35),(.2,2.18,-.29,-.72),(.5,2.72,-.17,-.89),
        (.8,3.2,-.12,-.80),(1,3.52,-.13,-.13)],fincolor,rays=17,sweep=.14)
    fish_caudal(mesh,[(0,-.84,4.90,4.90),(.11,-.73,4.20,5.00),(.31,-.38,3.73,4.70),
        (.5,0,3.52,4.40),(.69,.38,3.73,4.70),(.89,.73,4.20,5.00),(1,.84,4.90,4.90)],fincolor,rays=31)
    pivots={};pelvic={}
    for side in (-1,1):
        pivot=[-2.29,-.40,side*.38];pivots[str(side)]=pivot
        fish_paired_fin(mesh,'pectoral',side,pivot,.34,.16,.96,fincolor,rays=22)
        pivot=[.31,-.45,side*.27];pelvic[str(side)]=pivot
        fish_paired_fin(mesh,'pelvic',side,pivot,.32,.41,.62,fincolor,rays=16)
        fish_mark_eye(mesh,body,(.15,.16 if side==1 else .84),side,'pike')
    meta['motion'].update(pectoralPivots=pivots,pelvicPivots=pelvic)
    mesh.landmarks=[fish_landmark(mesh,'Eye',mesh.eyes[-1]['position'],'eye_1'),
        fish_landmark(mesh,'Upper jaw',body(.06,.25),'body'),
        fish_landmark(mesh,'Lower jaw',jaw(.2,.25),'jaw'),
        fish_landmark(mesh,'Canine teeth',[-4.12,-.15,.22],'teeth_lower'),
        fish_landmark(mesh,'Operculum',[gill_x(0),0,.45],'body'),
        fish_landmark(mesh,'Lateral line',[.05,.12,.44],'body'),
        fish_landmark(mesh,'Dorsal fin',[2.5,1.04,0],'dorsal'),
        fish_landmark(mesh,'Anal fin',[2.72,-.89,0],'anal'),
        fish_landmark(mesh,'Caudal fin',[4.7,.4,0],'caudal'),
        fish_landmark(mesh,'Pectoral fin',[-1.6,-.52,.55],'pectoral_1'),
        fish_landmark(mesh,'Pelvic fin',[.8,-.75,.5],'pelvic_1'),
        fish_landmark(mesh,'Caudal peduncle',body(.96,0),'body')]
    return fish_export(mesh)


def catmull(points,steps=8):
    result=[]
    for i in range(len(points)-1):
        a,b,c,d=[points[max(0,min(len(points)-1,j))] for j in (i-1,i,i+1,i+2)]
        for j in range(steps):
            t=j/steps
            result.append(tuple(.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in range(3)))
    return result+[points[-1]]


def tube(mesh,name,path,radius,color,step=.11,sides=8,**extra):
    # Resample by arc length, with a parallel-transport frame to avoid twists.
    lengths=[0.]
    for a,b in zip(path,path[1:]):lengths.append(lengths[-1]+math.dist(a,b))
    count=max(2,round(lengths[-1]/step));centers=[];j=1
    for i in range(count+1):
        d=lengths[-1]*i/count
        while j<len(lengths)-1 and lengths[j]<d:j+=1
        t=(d-lengths[j-1])/max(1e-12,lengths[j]-lengths[j-1])
        centers.append(tuple(a+(b-a)*t for a,b in zip(path[j-1],path[j])))
    p=[];f=[];previous=(0,0,1)
    for i,c in enumerate(centers):
        tangent=unit(sub(centers[min(i+1,count)],centers[max(0,i-1)]))
        normal=unit(sub(previous,tuple(tangent[k]*sum(previous[a]*tangent[a] for a in range(3)) for k in range(3))))
        if abs(sum(normal[k]*tangent[k] for k in range(3)))>.01:normal=unit(cross(tangent,(0,1,0)))
        binormal=unit(cross(tangent,normal));previous=normal
        for j in range(sides):
            a=TAU*j/sides
            p.append(tuple(c[k]+radius*(math.cos(a)*normal[k]+math.sin(a)*binormal[k]) for k in range(3)))
        if i:
            for j in range(sides):
                a=(i-1)*sides+j;b=(i-1)*sides+(j+1)%sides;cidx=i*sides+j;d=i*sides+(j+1)%sides
                f.extend(((a,b,cidx),(b,d,cidx)))
    for row,reverse in ((0,True),(count,False)):
        idx=len(p);p.append(centers[row])
        for j in range(sides):
            tri=(idx,row*sides+j,row*sides+(j+1)%sides)
            f.append(tuple(reversed(tri)) if reverse else tri)
    mesh.component(name,p,f,[color]*len(p),**extra)


def insulin():
    # Keep the historical batch command pointing at the detailed source-backed build.
    from build_insulin_detail import build_insulin
    return build_insulin()


if __name__=='__main__':
    builders={'emperor-juvenile':lambda:emperor(True),'emperor-adult':emperor,'pike':pike,'insulin':insulin}
    parser=argparse.ArgumentParser();parser.add_argument('models',nargs='*',metavar='MODEL',help='Any of: '+', '.join(builders));args=parser.parse_args()
    for key in args.models:
        if key not in builders:parser.error('Unknown model: '+key)
    for key in args.models or builders:builders[key]()
