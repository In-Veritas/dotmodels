#!/usr/bin/env python3
"""New experimental mammal dot meshes. Does not touch the approved whales.

All visible points, triangle surfaces and depth occlusion share the same vertices.
Coordinates are normalized: head -X, dorsal +Y, left/right Z. Anatomical shapes
are authored from primary visual references; these are not measured animal scans.
"""
from __future__ import annotations
from array import array
import argparse
import base64
import json
import math
from pathlib import Path
import sys

from anatomy import Profile, smooth, mix, cross, sub, unit, foil_section
from forms import paddle, foil
from sampling import sample_surface

ROOT=Path(__file__).resolve().parents[1]
TAU=math.tau


def grey(value):
    return (value,value,value)


def raw(code,values):
    a=array(code,values)
    if sys.byteorder!='little':a.byteswap()
    return a.tobytes()


class Mesh:
    def __init__(self,key,spec,step=.15):
        self.key=key;self.spec=spec;self.step=step
        self.positions=[];self.colors=[];self.triangles=[];self.parts=[];self.eyes=[]
        self.landmarks=[];self.motion={}

    def sweep(self,name,fn,color,anchors=(),contours=(0.,.5)):
        points,faces,uvs,intervals=sample_surface(fn,self.step,anchors,contours)
        colors=[color(u,v,p) for (u,v),p in zip(uvs,points)]
        remap={};unique={};clean_p=[];clean_c=[]
        for i,p in enumerate(points):
            key=tuple(round(x,8) for x in p)
            if key not in unique:
                unique[key]=len(clean_p);clean_p.append(p);clean_c.append(colors[i])
            remap[i]=unique[key]
        clean_f=[]
        for tri in faces:
            tri=tuple(remap[i] for i in tri)
            if len(set(tri))<3:continue
            a,b,c=(clean_p[i] for i in tri)
            if math.hypot(*cross(sub(b,a),sub(c,a)))>1e-12:clean_f.append(tri)
        used=sorted(set(i for t in clean_f for i in t));compact={old:i for i,old in enumerate(used)}
        p=[clean_p[i] for i in used];c=[clean_c[i] for i in used]
        f=[tuple(compact[i] for i in t) for t in clean_f]
        volume=sum(sum(p[a][k]*cross(p[b],p[c])[k] for k in range(3)) for a,b,c in f)/6
        if volume<0:f=[(a,c,b) for a,b,c in f]
        start=len(self.positions)
        self.positions.extend(p);self.colors.extend(c);self.triangles.extend(tuple(i+start for i in t) for t in f)
        self.parts.append(dict(name=name,start=start,count=len(p),axialIntervals=intervals))
        return start,len(p)

    def mark_eye(self,position,side,part='body'):
        component=next(p for p in self.parts if p['name']==part)
        candidates=range(component['start'],component['start']+component['count'])
        idx=min(candidates,key=lambda i:math.dist(position,self.positions[i]))
        self.eyes.append(dict(side=side,center=idx,lid=[],style='single-point',position=self.positions[idx]))
        # Pigment surrounds a small single-vertex eye; no decorative eye rings.
        self.colors[idx]=grey(.93)

    def finish(self):
        normals=[[0.,0.,0.] for _ in self.positions];edges=set()
        for a,b,c in self.triangles:
            n=cross(sub(self.positions[b],self.positions[a]),sub(self.positions[c],self.positions[a]))
            for i in (a,b,c):
                for k in range(3):normals[i][k]+=n[k]
            for edge in ((a,b),(b,c),(c,a)):edges.add(tuple(sorted(edge)))
        self.normals=[unit(n) for n in normals];self.edges=sorted(edges)
        return self

    def export(self):
        out=ROOT/'models/experiments'/self.key;out.mkdir(parents=True,exist_ok=True)
        bounds=[[min(p[k] for p in self.positions) for k in range(3)],[max(p[k] for p in self.positions) for k in range(3)]]
        lengths=sorted(math.dist(self.positions[a],self.positions[b]) for a,b in self.edges)
        sizes=[1.]*len(self.positions)
        for e in self.eyes:sizes[e['center']]=e.get('size',1.65)
        meta=dict(self.spec,id=self.key,level='spaced-2',levelLabel='02 · Medium',revision=getattr(self,'revision',2),static=True,
            pointCount=len(self.positions),triangleCount=len(self.triangles),edgeCount=len(self.edges),
            eyes=self.eyes,parts=self.parts,bounds=bounds,landmarks=self.landmarks,motion=self.motion,
            units=dict(viewer='normalized',metersPerUnit=self.spec['referenceLengthM']/(bounds[1][0]-bounds[0][0])),
            topology=dict(type='indexed-triangle-mesh',pointsAreVertices=True,occlusionUsesSameVertices=True,
                note='Closed overlapping anatomical components; not boolean-unioned for fabrication.'),
            spacing=dict(method='surface-arc-length-with-tangent-relaxation',target=self.step,medianEdge=lengths[len(lengths)//2]))
        arrays=dict(positions=('f',[x for p in self.positions for x in p]),normals=('f',[x for p in self.normals for x in p]),
            colors=('f',[x for c in self.colors for x in c]),sizes=('f',sizes),
            triangles=('I',[x for t in self.triangles for x in t]),lines=('I',[x for e in self.edges for x in e]))
        payload=dict(meta=meta,**{name:base64.b64encode(raw(code,values)).decode() for name,(code,values) in arrays.items()})
        (out/(self.key+'.js')).write_text('window.DOTMODELS=window.DOTMODELS||{};window.DOTMODELS['+json.dumps(self.key+':spaced-2')+']='+json.dumps(payload,separators=(',',':'))+';\n')
        # The JSON carries uncompressed arrays as well as metadata for inspection
        # and third-party rigging; the offline viewer loads the compact script.
        (out/(self.key+'.json')).write_text(json.dumps(dict(meta=meta,**{name:values for name,(_,values) in arrays.items()}),separators=(',',':'))+'\n')
        print(f'{self.key}: {len(self.positions)} vertices / {len(self.triangles)} triangles / median edge {meta["spacing"]["medianEdge"]:.4f}',flush=True)
        return meta


class Cetacean:
    def __init__(self,key):
        self.key=key;self.orca=key=='orca'
        if self.orca:
            self.x0,self.x1=-4.50,3.55;self.root=(-2.42,-.48,.61)
            # A short broad rostrum below the steep melon, then a shoulder-led
            # trunk and a vertically deep, laterally narrow caudal peduncle.
            self.rows=[(0,0,-.22,-.22),(.012,.17,-.015,-.35),(.035,.35,.25,-.47),
                (.07,.54,.60,-.57),(.12,.70,.84,-.68),(.21,.86,.99,-.87),
                (.33,.91,1.04,-.98),(.45,.85,.99,-.94),(.57,.70,.83,-.79),
                (.69,.49,.61,-.58),(.80,.29,.42,-.39),(.90,.13,.27,-.26),
                (.97,.075,.18,-.17),(1,.06,.13,-.12)]
            self.eye_u=.115;self.eye_angle=1.61
            self.fin_profile=Profile([(0,-.92,.99,.34,.18),(.16,-.80,.75,1.00,.14),
                (.38,-.55,.45,1.65,.10),(.65,-.36,.12,2.30,.065),
                (.85,-.26,-.02,2.78,.032),(.97,-.20,-.08,2.96,.012),(1,-.14,-.14,3.00,0)])
        else:
            self.x0,self.x1=-4.10,3.25;self.root=(-2.37,-.43,.56)
            self.rows=[(0,0,-.19,-.19),(.012,.14,.01,-.28),(.035,.31,.35,-.38),
                (.075,.48,.62,-.49),(.14,.62,.80,-.67),(.24,.73,.91,-.83),
                (.35,.76,.94,-.90),(.46,.71,.90,-.84),(.59,.56,.73,-.65),
                (.73,.33,.48,-.39),(.85,.16,.31,-.26),(.94,.075,.21,-.18),(1,.05,.14,-.12)]
            self.eye_u=.105;self.eye_angle=1.57
            self.fin_profile=Profile([(0,-.73,1.10,.32,.12),(.18,-.58,.96,.87,.10),
                (.44,-.25,.73,1.26,.071),(.70,.12,.61,1.60,.042),
                (.90,.35,.55,1.78,.020),(.98,.45,.51,1.83,.008),(1,.49,.49,1.84,0)])
        self.profile=Profile(self.rows)

    def mouth_angle(self,u):
        return 1.80+.49*smooth(.02,.17,u) if self.orca else 1.80+.40*smooth(.015,.16,u)

    def body(self,u,v):
        theta=TAU*v;ct,st=math.cos(theta),math.sin(theta)
        w,top,bottom=self.profile(u)
        if u<.012:
            # Rounded melon, not the pointed beak of a dolphin.
            a,b,c=self.profile(.012);cy=self.rows[0][2]
            r=math.sqrt(max(0,1-(1-u/.012)**2))
            w=a*r;top=cy+(b-cy)*r;bottom=cy+(c-cy)*r
        center=(top+bottom)*.5
        angle=abs(math.atan2(st,ct));x=self.x0+(self.x1-self.x0)*u
        # A recessed closed mouth and a modest lower mandibular lip are in the
        # actual sampled surface; they are not a line drawn over a smooth egg.
        gate=smooth(.004,.018,u)*(1-smooth(.17,.22,u))
        jaw=math.exp(-((angle-self.mouth_angle(u))/.075)**2)*gate
        lip=math.exp(-((angle-self.mouth_angle(u)-.17)/.13)**2)*gate
        cheek=.035*math.exp(-((u-.15)/.07)**2)*math.exp(-((angle-1.62)/.60)**2)*smooth(.01,.035,u)
        z=(w*(1-.047*jaw+.018*lip)+cheek)*st
        y=center+(top-bottom)*.5*ct-.017*lip
        # Shallow blowhole depression and nuchal transition, not a raised dot.
        blow=math.exp(-((u-(.19 if self.orca else .17))/.014)**2)*math.exp(-(angle/.17)**2)
        y-=.038*blow
        return (x,y,z)

    def color(self,u,v,p):
        x,y,z=p;ct=math.cos(TAU*v);angle=abs(math.atan2(math.sin(TAU*v),ct))
        if self.orca:
            c=grey(.47)
            # Continuous white underside with an upward flank sweep aft.
            belly_edge=2.03+.66*math.exp(-((u-.28)/.09)**2)-.65*math.exp(-((u-.65)/.087)**2)
            belly=smooth(belly_edge-.045,belly_edge+.045,angle)*(1-smooth(.82,.90,u))
            c=mix(c,grey(.94),belly)
            patch=((u-.169)/.055)**2+((angle-1.26-.55*(u-.169))/.20)**2
            c=mix(c,grey(.94),1-smooth(.82,1.08,patch))
            saddle=math.exp(-((u-.62)/.065)**2)*math.exp(-((angle-.48)/.45)**2)
            c=mix(c,grey(.76),saddle*.85)
        else:
            # Stronger gray countershading without raising the whole animal's
            # brightness: darker back/flippers, pale belly, soft transitions.
            c=mix(grey(.31),grey(.86),smooth(-.75,.65,-ct))
            # The dark periorbital patch is conspicuous in the NOAA photographs;
            # it is pigmentation of the existing skin vertices, not an eye ring.
            du=(u-self.eye_u)/.041;dv=(angle-self.eye_angle+.025)/.35
            a=math.atan2(dv,du)
            mask=(du*du+dv*dv)/(1+.13*math.cos(2*a+.5)+.06*math.sin(3*a))
            c=mix(c,grey(.035),1-smooth(.76,1.17,mask))
        lip=math.exp(-((angle-self.mouth_angle(u))/.09)**2)*(1-smooth(.17,.22,u))
        c=mix(c,grey(.30 if self.orca else .22),lip*.85)
        blow=math.exp(-((u-(.19 if self.orca else .17))/.015)**2)*math.exp(-(angle/.18)**2)
        c=mix(c,grey(.35),blow*.9)
        return c

    def pectoral(self,side):
        x,y,z=self.root
        if self.orca:
            points=[(x,y,side*z),(x-.10,y-.28,side*1.02),(x+.10,y-.68,side*1.61),(x+.43,y-.85,side*2.05)]
            widths=[(0,.73),(.12,1.01),(.33,1.13),(.55,1.05),(.74,.85),(.89,.53),(.97,.22),(1,0)]
            return paddle(points,widths,.105,side)
        points=[(x,y,side*z),(x+.13,y-.18,side*.90),(x+.62,y-.40,side*1.35),(x+1.01,y-.47,side*1.57)]
        widths=[(0,.40),(.16,.57),(.37,.56),(.61,.43),(.81,.25),(.95,.105),(1,0)]
        return paddle(points,widths,.060,side)

    def dorsal(self,u,v):
        lead,trail,y,thick=self.fin_profile(u);ca,sa=foil_section(v)
        x=lead+(trail-lead)*(1-ca)*.5
        if not self.orca:
            # Keep the embedded root; reduce only the exposed fin by 12%.
            # Compare against the local back, not the shoulder's highest point.
            back=self.profile((x-self.x0)/(self.x1-self.x0))[1]
            if y>back:y=back+(y-back)*.88
        return (x,y,thick*foil(ca,sa))

    def fluke(self,side):
        pivot=3.45 if self.orca else 3.15;span=1.82 if self.orca else 1.35
        # Curved leading edge, a shallow central notch and swept rounded tips.
        prof=Profile([(0,pivot-.15,pivot+.52,.0),(.13,pivot-.30,pivot+.77,.015),
            (.38,pivot-.23,pivot+.80,.033),(.65,pivot+.04,pivot+.85,.052),
            (.86,pivot+.38,pivot+.91,.075),(1,pivot+.98,pivot+.98,.09)])
        def surface(u,v):
            lead,trail,y=prof(u);ca,sa=foil_section(v)
            if u>.92:
                a,b,_=prof(.92);half=(b-a)*.5*math.sqrt(max(0,1-((u-.92)/.08)**2))
                midpoint=(lead+trail)*.5;lead,trail=midpoint-half,midpoint+half
            return (lead+(trail-lead)*(1-ca)*.5,y+.09*(1-u)**.65*foil(ca,sa),side*span*u)
        return surface

    def build(self):
        spec=dict(name='Orca' if self.orca else 'Vaquita',scientificName='Orcinus orca' if self.orca else 'Phocoena sinus',
            referenceLengthM=7.5 if self.orca else 1.5,referenceLabel='Illustrative adult: 7.5 m' if self.orca else 'Illustrative adult: 1.5 m',
            description='An adult-male orca with a short rostrum below a steep melon, a defined closed jaw, broad pectoral paddles and a tall, slender dorsal fin. Surface pigmentation is interpreted in neutral gray and white.' if self.orca else 'A compact porpoise with a beakless melon, defined closed jaw, swept flippers and broad triangular dorsal fin. Small almond-shaped eyes sit within larger irregular dark facial patches; subdued lid values suggest their shape without a bright ring.',
            features=['Short rostrum, melon and recessed jaw margin','Broad rounded pectoral paddles','Slender male dorsal fin with a rounded tip','Caudal peduncle, swept flukes and central notch'] if self.orca else ['Beakless melon and recessed closed mouth','Small almond eyes within larger dark facial patches','Swept flippers and broad triangular dorsal fin','Compressed caudal stock and notched horizontal flukes'],
            references=['https://www.fisheries.noaa.gov/species/killer-whale','https://www.fisheries.noaa.gov/s3/dam-migration/agendaitemb3adhochealthbodycondition.pdf','https://www.fisheries.noaa.gov/s3/2024-03/KillerWhaleComparison-Infographic-SWFSC-MMTD-Milstein.pdf'] if self.orca else ['https://www.fisheries.noaa.gov/species/vaquita','https://repository.library.noaa.gov/view/noaa/5054/noaa_5054_DS1.pdf'])
        mesh=Mesh(self.key,spec,.118 if self.orca else .108)
        anchors=[(self.eye_u,(side*self.eye_angle/TAU)%1) for side in (-1,1)]
        anchors.extend((u,(side*self.mouth_angle(u)/TAU)%1) for u in (.025,.045,.065,.09,.115,.14,.17) for side in (-1,1))
        anchors.append((.19 if self.orca else .17,0.))
        mesh.sweep('body',self.body,self.color,anchors,(0.,.25,.5,.75))
        for side in (-1,1):
            self.add_eye(mesh,side)
            mesh.sweep(f'pectoral_{side}',self.pectoral(side),lambda u,v,p:grey(.51 if self.orca else .30))
            mesh.sweep(f'fluke_{side}',self.fluke(side),lambda u,v,p:grey(.88 if self.orca and math.sin(TAU*v)<0 else .51 if self.orca else .33))
        mesh.sweep('dorsal',self.dorsal,lambda u,v,p:grey(.48 if self.orca else .29))
        mesh.landmarks=[dict(name='Melon',position=self.body(.07,0)),
            dict(name='Eye and dark facial patch',position=self.body(self.eye_u,self.eye_angle/TAU)),
            dict(name='Closed mouth',position=self.body(.06,self.mouth_angle(.06)/TAU)),
            dict(name='Blowhole',position=self.body(.17,0)),
            dict(name='Pectoral flipper',position=self.pectoral(1)(.53,0)),
            dict(name='Dorsal fin',position=self.dorsal(.86,0)),
            dict(name='Caudal peduncle',position=self.body(.91,0)),
            dict(name='Tail flukes',position=self.fluke(1)(.64,0))]
        mesh.revision=3
        mesh.motion=dict(type='cetacean',bendStart=-.45 if self.orca else -.6,tailPivot=[3.45 if self.orca else 3.15,0,0],
            pectoralRoots={str(side):[self.root[0],self.root[1],side*self.root[2]] for side in (-1,1)})
        return mesh.finish()

    def add_eye(self,mesh,side):
        # NOAA close photographs: the dark horizontal opening is smaller than
        # the pigmented patch, with a modest upper lid rather than a light ring.
        u=self.eye_u;v=(side*self.eye_angle/TAU)%1;c=self.body(u,v)
        a=sub(self.body(u+.0001,v),self.body(u-.0001,v))
        b=sub(self.body(u,v+.0001),self.body(u,v-.0001))
        n=unit(cross(a,b));n=tuple(q*(1 if n[2]*side>0 else -1) for q in n)
        dot=n[0];tx=unit((1-dot*n[0],-dot*n[1],-dot*n[2]))
        ty=unit(cross(n,tx));ty=tuple(q*(1 if ty[1]>0 else -1) for q in ty)
        # CCW in the outward frame. Color follows anatomical upper/lower lids,
        # not angular alternation, so left/right eyes have the same treatment.
        xy=[(-.073,0),(-.035,-.022),(.035,-.019),(.073,0),(.035,.031),(-.035,.030)]
        def p(depth,x=0.,y=0.):return tuple(c[k]+n[k]*depth+tx[k]*x+ty[k]*y for k in range(3))
        vertices=[p(.027)]+[p(.018,x,y) for x,y in xy]+[p(-.023,x*1.14,y*1.25) for x,y in xy]+[p(-.040)]
        faces=[]
        for i in range(6):
            a=1+i;b=1+(i+1)%6;aa=7+i;bb=7+(i+1)%6
            faces.extend([(0,a,b),(a,aa,bb),(a,bb,b),(13,bb,aa)])
        # The local Y-up frame reverses winding on the opposite side.
        if sum(cross(tx,ty)[k]*n[k] for k in range(3))<0:faces=[(a,c,b) for a,b,c in faces]
        start=len(mesh.positions);part=f'eye_{side}'
        mesh.positions.extend(vertices)
        mesh.colors.extend([grey(.14)]+[grey(q) for q in (.23,.18,.18,.23,.35,.33)]+[grey(.09)]*7)
        mesh.triangles.extend(tuple(start+i for i in t) for t in faces)
        mesh.parts.append(dict(name=part,start=start,count=14,axialIntervals=3))
        mesh.mark_eye(vertices[0],side,part)
        mesh.eyes[-1].update(style='reduced-almond',size=1.0,contour=list(range(start+1,start+7)))
        mesh.colors[start]=grey(.14)


class OrcaRebuild:
    """Revision five: refined adult-female silhouette and appendages.

    Independent dorsal/ventral/breadth curves are based on observed underwater
    frames, not inherited from the porpoise or the rejected male reconstruction.
    Coordinates express proportions, not measurements of an identified whale.
    """
    def __init__(self):
        self.x0,self.x1=-4.50,3.70
        self.root=(-2.70,-.49,.58)
        self.tail_pivot=(3.58,0.,0.)
        # x, half breadth, back, lower jaw/belly, jaw margin. The long caudal
        # stock and modest abdominal depth replace the previous egg-like trunk.
        stations=[(-4.50,0,-.08,-.08,-.08),(-4.47,.18,.14,-.19,-.075),
            (-4.40,.33,.23,-.31,-.08),(-4.24,.46,.41,-.39,-.10),
            (-4.05,.54,.63,-.44,-.12),(-3.75,.63,.78,-.50,-.15),
            (-3.25,.71,.90,-.59,-.20),(-2.50,.77,.99,-.73,-.27),
            (-1.50,.81,1.00,-.84,-.25),(-.30,.75,.91,-.79,-.13),
            (.70,.61,.77,-.62,-.03),(1.60,.42,.58,-.40,.03),
            (2.40,.235,.40,-.235,.035),(3.20,.105,.24,-.15,.03),
            (3.70,.065,.15,-.105,.02)]
        self.profile=Profile([((x-self.x0)/(self.x1-self.x0),w,t,b,m) for x,w,t,b,m in stations])
        # A moderate falcate female dorsal: broad insertion, convex anterior
        # edge and concave posterior edge. It is not a scaled male triangle.
        self.fin=Profile([(0,-1.15,1.03,.61,.155),(.14,-1.02,.88,.91,.12),
            (.32,-.80,.65,1.26,.09),(.52,-.48,.57,1.61,.06),
            (.70,-.11,.58,1.89,.039),(.85,.24,.63,2.085,.023),
            (.95,.46,.66,2.15,.011),(1,.59,.59,2.17,0.)])
        self.tail=Profile([(0,3.40,3.94,0.),(.10,3.25,4.13,.012),
            (.29,3.13,4.30,.025),(.52,3.22,4.35,.043),
            (.73,3.46,4.34,.062),(.88,3.77,4.28,.078),
            (.97,4.05,4.21,.087),(1,4.16,4.16,.09)])
        self.eye_u=.105;self.eye_v=1.36/TAU

    def body(self,u,v):
        w,top,bottom,mouth=self.profile(u);theta=TAU*v
        ct,st=math.cos(theta),math.sin(theta)
        # A short rounded rostral pad; the forehead joins the back through the
        # authored stations without a separate bulge or a spherical melon.
        cap=.0122
        if u<cap:
            rw,rt,rb,rm=self.profile(cap);r=math.sqrt(max(0,1-(1-u/cap)**2))
            w=rw*r;top=-.08+(rt+.08)*r;bottom=-.08+(rb+.08)*r
        if u<.23:
            # A single continuous forecranial arc avoids visible station
            # corners while retaining the independently drawn lower jaw.
            forehead=-.08+1.01*math.sqrt(max(0,1-((u-.19)/.19)**2))
            t=smooth(.15,.23,u);top=forehead*(1-t)+top*t
        head=1-smooth(.17,.31,u)
        seam=mouth*head+(top+bottom)*.5*(1-head)
        y=seam+(top-seam)*max(ct,0)**(1-.13*head)-(seam-bottom)*max(-ct,0)**(1+.21*head)
        z=w*st*(1+.025*head*max(-ct,0))
        angle=abs(math.atan2(st,ct));jaw=smooth(.004,.018,u)*(1-smooth(.20,.24,u))
        crease=math.exp(-((angle-math.pi/2)/.052)**2)*jaw
        z-=st*.023*crease
        # A shallow mandibular margin and blowhole are actual mesh relief.
        # Keep the jaw readable at the larger Home scale without a separate lip.
        z+=st*.014*math.exp(-((angle-1.73)/.12)**2)*jaw
        blow=math.exp(-((u-.195)/.012)**2-(angle/.14)**2)
        y-=.026*blow
        y+=math.copysign(.013*smooth(.73,.89,u)*(1-smooth(.98,1,u))*abs(ct)**8,ct)
        return self.x0+(self.x1-self.x0)*u,y,z

    def color(self,u,v,p):
        angle=abs(math.atan2(math.sin(TAU*v),math.cos(TAU*v)))
        # The white chin follows the closed mouth, narrowing to a belly ribbon;
        # the flank tongue rises behind the dorsal, not in the middle of the ribcage.
        border=1.58+1.02*smooth(.16,.33,u)-.93*math.exp(-((u-.715)/.074)**2)
        white=smooth(border-.025,border+.025,angle)*(1-smooth(.87,.97,u))
        c=mix(grey(.28),grey(.92),white)
        x,y,z=p;dx=(x+3.04)/.65
        patch=dx*dx+((y-(.34+.045*dx))/.215)**2
        c=mix(c,grey(.94),(1-smooth(.60,1.26,patch))*smooth(.32,.51,abs(z)))
        saddle=((u-.635)/.071)**2+((angle-.54)/.43)**2
        c=mix(c,grey(.56),(1-smooth(.65,1.14,saddle))*smooth(.55,.59,u))
        jaw=math.exp(-((angle-math.pi/2)/.06)**2)*(1-smooth(.20,.24,u))
        c=mix(c,grey(.13),jaw*.75)
        blow=math.exp(-((u-.195)/.012)**2-(angle/.16)**2)
        return mix(c,grey(.12),blow*.8)

    def pectoral(self,side):
        x,y,z=self.root
        # A fleshy root followed by an elongated rounded paddle. Chord stays
        # broad proximally, then decreases; no circular hanging plate.
        controls=[(x,y,side*z),(x-.035,y-.25,side*1.00),
            (x+.28,y-.70,side*1.57),(x+.66,y-.82,side*1.86)]
        widths=[(0,.64),(.13,.90),(.30,1.01),(.49,.99),
            (.67,.87),(.82,.66),(.93,.39),(1,0)]
        return paddle(controls,widths,.105,side)

    def dorsal(self,u,v):
        lead,trail,y,t=self.fin(u);ca,sa=foil_section(v)
        if u>.94:
            a,b,_,_=self.fin(.94)
            half=(b-a)*.5*math.sqrt(max(0,1-((u-.94)/.06)**2))
            mid=(lead+trail)*.5;lead,trail=mid-half,mid+half
        return lead+(trail-lead)*(1-ca)*.5,y,t*foil(ca,sa)

    def fluke(self,side):
        def surface(u,v):
            lead,trail,y=self.tail(u);ca,sa=foil_section(v)
            if u>.955:
                a,b,_=self.tail(.955);half=(b-a)*.5*math.sqrt(max(0,1-((u-.955)/.045)**2))
                mid=(lead+trail)*.5;lead,trail=mid-half,mid+half
            camber=.015*math.sin(math.pi*u)*(1-ca*ca)
            return lead+(trail-lead)*(1-ca)*.5,y+camber+.080*(1-u)**.75*foil(ca,sa),side*1.68*u
        return surface

    def build(self):
        spec=dict(name='Orca',scientificName='Orcinus orca',referenceLengthM=5.8,
            referenceLabel='Representative adult female: 5.8 m',
            description='An adult-female interpretation with a continuous forehead, broad rounded rostrum and a defined closed jaw. Fleshy paddle-shaped pectorals, a rounded falcate dorsal tip and broad notched flukes join a compressed caudal stock. The small subdued eye remains separate from the pale postocular patch.',
            features=['Continuous forehead, broad rostral pad and closed jaw','Moderate falcate female dorsal with an embedded root',
                'Elongated rounded pectorals and narrow caudal stock','Curved flukes with a shallow central notch',
                'Postocular, chin, ventral and saddle markings in neutral gray'],
            references=['https://www.fisheries.noaa.gov/species/killer-whale',
                'https://www.fisheries.noaa.gov/s3/dam-migration/killer_whale_ecotypes_poster_final.pdf',
                'https://commons.wikimedia.org/wiki/File:Killer_whales_swimming_in_the_wild.webm',
                'https://photocontest.smithsonianmag.com/photocontest/detail/family-ties-2/'],
            referenceNotes='Author-observed real underwater footage: Fair Projects / Steve Hathaway / Orca Research Trust, New Zealand (2012), frames14-19s. Female photographs: Brittany Ilardi, Baja2024, Family Ties. Proportions are authored and not measured scans; no ecotype or identified individual is claimed.')
        mesh=Mesh('orca',spec,.095);mesh.revision=5
        anchors=[(self.eye_u,(side*self.eye_v)%1) for side in (-1,1)]
        anchors.extend((u,v) for u in (.025,.05,.08,.11,.14,.18,.21) for v in (.25,.75))
        anchors.append((.195,0.))
        mesh.sweep('body',self.body,self.color,anchors,(0.,.25,.5,.75))
        for side in (-1,1):
            mesh.mark_eye(self.body(self.eye_u,(side*self.eye_v)%1),side)
            mesh.eyes[-1]['size']=1.25;mesh.colors[mesh.eyes[-1]['center']]=grey(.45)
            mesh.sweep(f'pectoral_{side}',self.pectoral(side),lambda u,v,p:grey(.30))
            mesh.parts[-1]['pivot']=[self.root[0],self.root[1],side*self.root[2]]
            mesh.sweep(f'fluke_{side}',self.fluke(side),lambda u,v,p:grey(.86 if math.sin(TAU*v)<0 else .30))
        mesh.sweep('dorsal',self.dorsal,lambda u,v,p:grey(.28))
        mesh.parts[-1]['pivot']=[-.06,.88,0.]
        mesh.landmarks=[dict(name='Forehead and rostrum',position=self.body(.065,0)),
            dict(name='Eye',position=self.body(self.eye_u,self.eye_v)),
            dict(name='Closed jaw',position=self.body(.08,.25)),
            dict(name='Blowhole',position=self.body(.195,0)),
            dict(name='Pectoral flipper',position=self.pectoral(1)(.55,0)),
            dict(name='Dorsal fin',position=self.dorsal(.78,0)),
            dict(name='Saddle patch',position=self.body(.64,.09)),
            dict(name='Caudal peduncle',position=self.body(.90,0)),
            dict(name='Tail flukes',position=self.fluke(1)(.61,0))]
        mesh.motion=dict(type='cetacean',bendStart=-.2,tailPivot=list(self.tail_pivot),
            pectoralRoots={str(side):[self.root[0],self.root[1],side*self.root[2]] for side in (-1,1)})
        return mesh.finish()


def validate(mesh):
    assert all(math.isfinite(v) for p in mesh.positions for v in p)
    assert all(c[0]==c[1]==c[2] for c in mesh.colors),'Every exported vertex must be monochrome'
    assert all(abs(math.hypot(*n)-1)<1e-7 for n in mesh.normals)
    edge_faces={}
    for tri in mesh.triangles:
        assert len(set(tri))==3
        for a,b in zip(tri,tri[1:]+tri[:1]):edge_faces.setdefault(tuple(sorted((a,b))),[]).append((a,b))
    assert all(len(faces)==2 and faces[0]==tuple(reversed(faces[1])) for faces in edge_faces.values()),'Closed, oriented components required'
    assert sum(part['count'] for part in mesh.parts)==len(mesh.positions)
    assert len(mesh.eyes)==2 and len(set(e['center'] for e in mesh.eyes))==2


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('species',nargs='*',choices=['vaquita','orca']);args=parser.parse_args()
    for key in args.species or ['vaquita','orca']:
        mesh=OrcaRebuild().build() if key=='orca' else Cetacean(key).build()
        validate(mesh);mesh.export()
