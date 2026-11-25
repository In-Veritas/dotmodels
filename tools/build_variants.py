#!/usr/bin/env python3
"""Generate the retained 02 / medium anatomical vertex meshes.

Every displayed point is a mesh vertex. Faces, normals and wire edges use the
same vertices at that level; no denser occlusion shell or decorative point layer.
Python standard library only; preserves the approved revision 6 surfaces.
"""
from __future__ import annotations
import base64
import argparse
import json
import math
from pathlib import Path
import struct
import sys
from array import array

from anatomy import Profile, SPECIES, mix, smooth, clamp, cross, sub, unit, foil_section
from forms import BlueWhale, humpback_pectoral
from sampling import sample_surface

ROOT = Path(__file__).resolve().parents[1]
PI, TAU = math.pi, math.tau
PALE = (.74,.89,.90)
TEAL = (.28,.61,.66)
DARK = (.16,.34,.42)
LEVELS = {
    'spaced-2': dict(label='02 · Espaçamento médio', step=.125),
}


def angle_distance(a,b):
    return math.atan2(math.sin(a-b),math.cos(a-b))


def gaussian(u, theta, center_u, center_theta, longitudinal, angular):
    x=(u-center_u)/longitudinal
    if abs(x)>3.5:
        return 0.
    y=angle_distance(theta,center_theta)/angular
    return math.exp(-x*x-y*y) if abs(y)<3.5 else 0.


class VertexMesh:
    def __init__(self, key, level):
        self.key, self.level = key, level
        # Blue revision 7 resolves the same approved surfaces more finely.
        # It remains the single 02 level; the other whales keep their sampling.
        self.step = .10 if key == 'blue' else LEVELS[level]['step']
        self.spec = SPECIES[key]
        self.positions = []; self.colors = []; self.triangles = []; self.parts = []
        self.eyes = []
        # u, half breadth, dorsal contour, ventral contour, mouth/side contour.
        # Independent dorsal and ventral contours, not radii around a straight
        # cylinder. The head sits high above the throat; the peduncle is laterally
        # compressed. Ratios are artist-fitted from the cited plates and photos.
        profiles = {
            'right': [
                (0,.10,.48,.34,.42),(.01,.19,.55,.26,.43),
                (.035,.30,.71,.06,.61),(.075,.44,.92,-.23,.81),
                (.13,.55,1.06,-.49,.94),(.18,.66,1.07,-.71,.90),
                (.225,.79,1.00,-.87,.67),(.265,.89,1.05,-1.00,.18),
                (.31,.98,1.12,-1.10,-.05),(.39,1.04,1.11,-1.16,-.025),
                (.49,1.00,1.00,-1.13,-.065),(.60,.84,.78,-.96,-.09),
                (.71,.58,.52,-.67,-.075),(.82,.28,.29,-.34,-.025),
                (.92,.12,.20,-.20,0),(1,.075,.135,-.105,.015)],
            'humpback': [
                (0,0,.30,.30,.30),(.003,.14,.435,.16,.30),
                (.010,.24,.52,.055,.30),(.025,.32,.55,.015,.32),
                (.06,.42,.585,-.085,.36),(.12,.52,.64,-.25,.355),
                (.18,.60,.695,-.48,.22),
                (.225,.66,.70,-.62,-.015),(.285,.73,.76,-.88,-.12),
                (.36,.79,.79,-1.02,-.115),(.45,.77,.76,-1.04,-.14),
                (.54,.66,.66,-.92,-.13),(.64,.51,.55,-.70,-.075),
                (.73,.32,.36,-.43,-.035),(.83,.16,.23,-.21,.01),
                (.93,.085,.17,-.13,.02),(1,.06,.115,-.075,.02)]
        }
        self.blue = BlueWhale() if key == 'blue' else None
        self.profile = self.blue.profile if self.blue else Profile(profiles[key])
        self.length = 9.38 if self.blue else 9.35
        self.eye_u = dict(blue=.245, right=.275, humpback=.245)[key]
        self.eye_theta = 1.46  # Just above the mouth corner, ahead of the flipper.
        self.blow_u = dict(blue=.235, right=.29, humpback=.23)[key]
        self.head_end = dict(blue=.27, right=.29, humpback=.255)[key]
        self.head_knobs = []
        if key == 'humpback':
            # Low fleshy tubercles in three rostral rows and along the lower jaw.
            for row in (-1,0,1):
                for j in range(6 if row else 7):
                    u = .025+j*.028+(row!=0)*.012
                    self.head_knobs.append((u,row*.83,.012,.22,.027+.009*math.sin(j*2.1)**2))
            for side in (-1,1):
                for j in range(6):
                    self.head_knobs.append((.028+j*.029,side*1.76,.011,.16,.026))
        self.callosities = [(.027,0,.018,.45,.075),(.092,0,.023,.26,.065),
            (.175,0,.018,.23,.055),(.245,1.45,.019,.22,.060),
            (.245,-1.45,.019,.22,.060),(.024,PI,.02,.50,.055)]
        for side in (-1,1):
            for i in range(5):
                self.callosities.append((.05+i*.037,side*2.0,.009,.14,.035))
        self.dorsal = Profile([(0,0),(.63,0),(.665,.06),(.695,.15),
            (.718,.285),(.728,.30),(.737,.23),(.746,.075),(.775,0),(1,0)])

    def relief(self, u, theta):
        if self.key=='humpback':
            return sum(h*gaussian(u,theta,cu,ct,du,dt) for cu,ct,du,dt,h in self.head_knobs)
        if self.key=='right':
            rough=.86+.14*math.sin(u*450+theta*23)*math.sin(theta*31-u*260)
            return rough*sum(h*gaussian(u,theta,cu,ct,du,dt) for cu,ct,du,dt,h in self.callosities)
        return 0.

    def body(self, u, v):
        if self.blue:
            return self.blue.body(u,v)
        theta=TAU*v; ct,st=math.cos(theta),math.sin(theta)
        w,top,bottom,jaw=self.profile(u)
        if self.key!='right' and u<.01:
            # A small elliptical nose cap prevents even the first segment from
            # being a cone. Blend into the measured-style head loft smoothly.
            rw,rt,rb,rj=self.profile(.01);cy=self.profile(0)[3]
            radius=math.sqrt(max(0,1-(1-u/.01)**2))
            w,top,bottom,jaw=mix((rw*radius,cy+(rt-cy)*radius,
                                  cy+(rb-cy)*radius,cy+(rj-cy)*radius),
                                 (w,top,bottom,jaw),smooth(.004,.01,u))
        head=1-smooth(self.head_end-.015,self.head_end+.065,u)
        seam=jaw*head+(top+bottom)*.5*(1-head)
        power=1-(.20 if self.key!='right' else 0)*head
        y=seam+(top-seam)*max(ct,0)**power-(seam-bottom)*max(-ct,0)
        z=w*st
        if self.key=='right':
            # A narrow arched maxilla above broad, deep mandibular walls.
            z*=1-.24*max(ct,0)*head
        else:
            # Broad flat upper rostrum, gently flared lower jaw.
            z*=1+.045*math.exp(-((abs(theta if theta<=PI else theta-TAU)-1.84)/.27)**2)*head
        d=abs(angle_distance(theta,0))-PI/2
        mouth=math.exp(-(d/.055)**2)*head*smooth(0,.015,u)
        lip=math.exp(-((d-.115)/.10)**2)*head*smooth(0,.02,u)
        z+=st*(-.028*mouth+.025*lip)
        y+=ct*(-.012*mouth+.016*lip)
        relief=self.relief(u,theta)
        y+=ct*relief; z+=st*relief
        if self.key!='right':
            # Median rostral ridge and paired blowhole platform.
            y+=.045*math.exp(-(angle_distance(theta,0)/.16)**2)*smooth(.02,.045,u)*(1-smooth(.18,.24,u))
            y+=.034*gaussian(u,theta,self.blow_u,0,.024,.35)
            # Anatomical grooves deform existing vertices only; sparse meshes
            # deliberately do not try to carry a denser decorative point layer.
            vent=angle_distance(theta,PI)
            env=smooth(.025,.08,u)*(1-smooth(.51,.58,u))*(1-smooth(1.14,1.42,abs(vent)))
            grooves=(.5+.5*math.cos(vent*(18 if self.key=='humpback' else 32)))**5
            depth=.012*env*grooves
            y-=ct*depth;z-=st*depth
            y+=self.dorsal(u)[0]*math.exp(-(angle_distance(theta,0)/.19)**2)
            if self.key=='humpback':
                y+=.045*math.exp(-((u-.65)/.05)**2)*max(ct,0)**8
                for ku in (.78,.815,.85):
                    y+=.027*gaussian(u,theta,ku,0,.009,.23)
        for side in (-1,1):
            y-=.025*gaussian(u,theta,self.blow_u,side*.16,.009,.055)
        return (-5+self.length*u,y,z)

    def body_color(self, u, v, p):
        if self.blue:
            return self.blue.color(u,v,p)
        theta=TAU*v; ct=math.cos(theta)
        noise=(math.sin(u*33+math.sin(theta*4))*math.sin(theta*7-u*17)
               +.34*math.sin(u*113+theta*13))
        if self.key=='right':
            color=mix((.21,.36,.41),(.32,.49,.53),.5+.13*noise)
            callus=smooth(.008,.045,self.relief(u,theta))
            color=mix(color,(.78,.85,.80),callus*.92)
            white=smooth(.83,.96,-ct+.1*math.sin(u*75+theta*5))
            color=mix(color,PALE,white*smooth(.31,.37,u)*(1-smooth(.56,.60,u))*.75)
        else:
            color=mix((.23,.40,.46),(.34,.54,.59),.46+.13*noise)
            white=smooth(.42,.79,-ct+.12*math.sin(u*31+theta*3)+.075*math.sin(u*91-theta*9))
            color=mix(color,PALE,white*(.85+.1*math.sin(u*27)**2))
            color=mix(color,PALE,smooth(.012,.044,self.relief(u,theta))*.52)
        if u<self.head_end:
            # One row belongs to the actual jaw crease, not a floating line.
            seam=math.exp(-((abs(angle_distance(theta,0))-PI/2)/.075)**2)
            color=mix(color,(.58,.73,.74),seam*.7)
        for side in (-1,1):
            nostril=gaussian(u,theta,self.blow_u,side*.16,.01,.055)
            color=mix(color,(.04,.10,.12),nostril*.95)
        return color

    def sweep(self,name,fn,color,length):
        """Use a single distance-based sampler for every anatomical region."""
        anchors=[]
        if name=='body':
            anchors=[(self.eye_u,(side*self.eye_theta/TAU)%1) for side in (-1,1)]
            if self.key=='humpback':anchors.append((.728,0.))
        contours=(0.,.25,.5,.75) if name=='body' else (0.,.5)
        points,faces,uvs,intervals=sample_surface(fn,self.step,anchors,contours)
        colors=[color(u,v,p) for (u,v),p in zip(uvs,points)]
        # Unify coincident tips and remove degenerate faces, retaining real topology.
        remap={};unique={};clean_p=[];clean_c=[];clean_uv=[]
        for i,p in enumerate(points):
            key=tuple(round(x,8) for x in p)
            if key not in unique:unique[key]=len(clean_p);clean_p.append(p);clean_c.append(colors[i]);clean_uv.append(uvs[i])
            remap[i]=unique[key]
        clean_f=[]
        for tri in faces:
            tri=tuple(remap[i] for i in tri)
            if len(set(tri))<3:continue
            a,b,c=(clean_p[i] for i in tri)
            if math.hypot(*cross(sub(b,a),sub(c,a)))>1e-12:clean_f.append(tri)
        used=sorted(set(i for t in clean_f for i in t))
        compact={old:i for i,old in enumerate(used)}
        p=[clean_p[i] for i in used];c=[clean_c[i] for i in used]
        f=[tuple(compact[i] for i in t) for t in clean_f]
        # All closed components get consistent outward orientation via signed volume.
        volume=sum(sum(p[a][k]*cross(p[b],p[c])[k] for k in range(3)) for a,b,c in f)/6
        if volume<0:f=[(a,c,b) for a,b,c in f]
        start=len(self.positions)
        self.positions.extend(p);self.colors.extend(c)
        self.triangles.extend(tuple(i+start for i in t) for t in f)
        self.parts.append(dict(name=name,start=start,count=len(p),axialIntervals=intervals))
        if name=='body':
            self.body_uv=[clean_uv[i] for i in used]
            self.add_eyes()

    def add_eyes(self):
        """Mark one existing surface vertex per eye, without a decorative ring."""
        for side in (-1,1):
            eu,ev=self.eye_u,(side*self.eye_theta/TAU)%1
            center=min(range(len(self.body_uv)),key=lambda i:math.dist(self.body_uv[i],(eu,ev)))
            # A modest lift of the local blue-grey, keeping the same hue.
            self.colors[center]=tuple(min(.90,c*1.22) for c in self.colors[center])
            self.eyes.append(dict(side=side,center=center,lid=[],style='single-point',
                                  position=self.positions[center]))

    def build(self):
        self.sweep('body',self.body,self.body_color,self.length)
        if self.blue:
            for side in (-1,1):
                self.sweep(f'pectoral_{side}',self.blue.pectoral(side),
                    lambda u,v,p: mix((.30,.48,.55),(.56,.72,.76),.45+.12*math.sin(u*12+v*7)),1.7)
                self.sweep(f'fluke_{side}',self.blue.fluke(side),
                    lambda u,v,p: mix((.28,.46,.53),(.47,.64,.69),.5+.1*math.sin(u*17+v*9)),1.36)
            self.sweep('dorsal',self.blue.dorsal,lambda u,v,p:(.35,.53,.60),.35)
            self.finish()
            return self
        # u, leading edge X, trailing edge X, Y, lateral distance, half thickness.
        # Independent edges capture the shoulder, paddle and narrowing tip.
        peck=Profile([(0,-2.29,-1.78,-.48,.72,.12),(.16,-2.32,-1.48,-.62,.97,.12),
            (.40,-2.17,-1.12,-.86,1.30,.10),(.68,-1.90,-.85,-1.06,1.57,.07),
            (.86,-1.61,-.78,-1.17,1.73,.045),(.96,-1.24,-.81,-1.21,1.82,.02),
            (1,-.96,-.96,-1.22,1.84,0)])
        def rounded_edges(profile,u,start):
            """Elliptic distal cap: finite-radius contour instead of a spear tip."""
            values=list(profile(u))
            if u>start:
                ref=profile(start);t=(u-start)/(1-start)
                half=(ref[1]-ref[0])*.5*math.sqrt(max(0,1-t*t))
                middle=(values[0]+values[1])*.5
                blend=smooth(start,min(start+.035,1),u)
                values[0]+=(middle-half-values[0])*blend
                values[1]+=(middle+half-values[1])*blend
            return values
        def hydrofoil(ca,sa):
            t=(1-ca)*.5
            # NACA-like asymmetrical chord thickness; closed leading/trailing edges.
            h=(.2969*math.sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1036*t**4)/.05
            return max(0,h)*(1 if sa>=0 else -1)
        for side in (-1,1):
            def pectoral(u,v):
                lead,trail,y,z,thick=rounded_edges(peck,u,.88)
                ca,sa=foil_section(v)
                x=lead+(trail-lead)*(1-ca)*.5
                y+=.06*math.sin(PI*u)*(1-ca*ca)+.07*u*math.sqrt(1-u)*ca
                return (x,y+thick*hydrofoil(ca,sa),side*z)
            if self.key=='humpback':
                pectoral=humpback_pectoral(side)
            def pectoral_color(u,v,p):
                if self.key=='humpback':
                    ca,_=foil_section(v)
                    rim=1-smooth(.78,.97,abs(ca)+.06*math.sin(u*75))
                    white=(.72+.20*rim)*smooth(.03,.27,u)
                    return mix((.24,.43,.49),(.81,.90,.90),white)
                return mix((.23,.39,.44),(.39,.55,.58),.5+.16*math.sin(u*13))
            self.sweep(f'pectoral_{side}',pectoral,pectoral_color,3.15 if self.key=='humpback' else 1.65)
        # Planform loft: broad shoulder, narrowing swept tips, concave trailing
        # margin and central notch. The two lobes meet around the caudal stock.
        spans=dict(right=1.90,humpback=1.90)
        flukes={
            'right':[(0,4.07,4.76,.015),(.08,3.97,5.02,.02),(.26,3.99,5.12,.04),
                (.51,4.16,5.12,.08),(.76,4.46,5.13,.12),(.92,4.82,5.15,.15),
                (1,5.16,5.16,.18)],
            'humpback':[(0,4.09,4.72,.015),(.08,3.98,5.02,.02),(.28,4.00,5.12,.035),
                (.52,4.18,5.10,.065),(.75,4.49,5.09,.105),(.91,4.83,5.14,.13),
                (1,5.20,5.20,.15)]
        }
        fluke_profile=Profile(flukes[self.key])
        span=spans[self.key]
        for side in (-1,1):
            def fluke(u,v):
                ca,sa=foil_section(v)
                lead,trail,y=rounded_edges(fluke_profile,u,.91)
                if self.key=='humpback':
                    trail+=(.018*math.sin(u*PI*19)+.009*math.sin(u*PI*33+side))*math.sin(PI*u)**.5*(1-smooth(.88,.97,u))
                thick=.076*(1-u)**.72
                x=lead+(trail-lead)*(1-ca)*.5
                y+=.025*math.sin(PI*u)*(1-ca*ca)
                return (x,y+thick*hydrofoil(ca,sa),side*u*span)
            def fluke_color(u,v,p):
                if self.key=='humpback' and v>.5:
                    patch=math.sin(u*17+side*2)+.55*math.cos(v*17+u*9)+.20*math.sin(u*51)
                    return mix((.24,.43,.48),PALE,smooth(-.65,-.10,patch))
                return mix((.27,.46,.52),(.44,.63,.66),.5+.12*math.sin(u*21+v*9))
            self.sweep(f'fluke_{side}',fluke,fluke_color,span)
        self.finish()
        return self

    def finish(self):
        self.normals=[[0.,0.,0.] for _ in self.positions]
        edges=set()
        for a,b,c in self.triangles:
            n=cross(sub(self.positions[b],self.positions[a]),sub(self.positions[c],self.positions[a]))
            for i in (a,b,c):
                for k in range(3):self.normals[i][k]+=n[k]
            for edge in ((a,b),(b,c),(c,a)):edges.add(tuple(sorted(edge)))
        self.normals=[unit(n) for n in self.normals]
        self.edges=sorted(edges)

    def export(self):
        return export(self)


def raw(code,values):
    a=array(code,values)
    if sys.byteorder!='little':a.byteswap()
    return a.tobytes()


def export(mesh):
    out=ROOT/'models'/'variants'/mesh.level;out.mkdir(parents=True,exist_ok=True)
    p,n,c=mesh.positions,mesh.normals,mesh.colors
    bounds=[[min(p[i][k] for i in range(len(p))) for k in range(3)],[max(p[i][k] for i in range(len(p))) for k in range(3)]]
    scale=mesh.spec['referenceLengthM']/(bounds[1][0]-bounds[0][0])
    lengths=sorted(math.dist(p[a],p[b]) for a,b in mesh.edges)
    meta={k:v for k,v in mesh.spec.items() if k not in ('profile','pectoral')}
    descriptions={
        'blue': ('Reconstruída com rostro amplo e achatado, mandíbula baixa, tronco alongado e afunilamento contínuo até o pedúnculo; peitorais estreitas e dorsal pequena.',
            ['Cabeça larga em U, com ponta arredondada e mandíbula definida','Garganta, ombros e tórax com volumes próprios; pedúnculo estreito','Peitorais estreitas, curvadas e inclinadas','Cauda com pontas suavizadas e recorte central']),
        'right': ('Cabeça alta e volumosa, maxila arqueada e mandíbula profunda; corpo robusto, dorso contínuo e peitorais arredondadas.',
            ['Arco da boca e lábios esculpidos no corpo','Calosidades no rostro, queixo e acima dos olhos','Peitorais largas em remo e cauda ampla','Sem dorsal e sem pregas na garganta']),
        'humpback': ('Rostro baixo com tubérculos, mandíbula que desce para uma garganta profunda, corcova e peitorais muito longas.',
            ['Rostro arredondado, garganta profunda e tubérculos baixos','Peitorais reconstruídas como remos longos: base larga, arco discreto e ponta arredondada','Corcova, dorsal recurvada e relevos no pedúnculo','Lobos caudais largos com borda posterior irregular'])}
    meta['description'],meta['features']=descriptions[mesh.key]
    meta['features']=meta['features']+['Cada olho é um único ponto maior e discretamente mais claro']
    meta.update(id=mesh.key,level=mesh.level,levelLabel=LEVELS[mesh.level]['label'],static=True,
        revision=7 if mesh.key=='blue' else 6,pointCount=len(p),triangleCount=len(mesh.triangles),edgeCount=len(mesh.edges),eyes=mesh.eyes,
        parts=mesh.parts,bounds=bounds,units=dict(viewer='normalized',exports='meters',metersPerUnit=scale),
        topology=dict(type='indexed-triangle-mesh',pointsAreVertices=True,occlusionUsesSameVertices=True,
            note='Closed anatomical components; appendage roots intersect the body rather than being boolean-unioned.'),
        spacing=dict(method='surface-arc-length-with-tangent-relaxation',target=mesh.step,medianEdge=lengths[len(lengths)//2],percentBodyLength=100*lengths[len(lengths)//2]/(bounds[1][0]-bounds[0][0])),
        landmarks=[dict(name=label,position=mesh.body(u,v)) for label,u,v in [('Rostro',.07,0),('Respiradouros',mesh.blow_u,0),('Tórax',.39,.18),('Pedúnculo',.9,0)]])
    data=dict(meta=meta)
    sizes=[1.]*len(p)
    for eye in mesh.eyes:
        sizes[eye['center']]=1.65
    arrays={'positions':('f',[x for row in p for x in row]),'normals':('f',[x for row in n for x in row]),'colors':('f',[x for row in c for x in row]),'sizes':('f',sizes),
        'triangles':('I',[x for tri in mesh.triangles for x in tri]),'lines':('I',[x for edge in mesh.edges for x in edge])}
    for key,(code,values) in arrays.items():data[key]=base64.b64encode(raw(code,values)).decode()
    cache_key=f'{mesh.key}:{mesh.level}'
    (out/f'{mesh.key}.js').write_text('window.DOTMODELS=window.DOTMODELS||{};window.DOTMODELS['+json.dumps(cache_key)+']='+json.dumps(data,separators=(',',':'),ensure_ascii=False)+';\n')
    (out/f'{mesh.key}.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')
    header=('ply\nformat binary_little_endian 1.0\ncomment dotmodels mesh vertices; meters\n'
        f'element vertex {len(p)}\nproperty float x\nproperty float y\nproperty float z\nproperty float nx\nproperty float ny\nproperty float nz\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nproperty ushort part_id\n'
        f'element face {len(mesh.triangles)}\nproperty list uchar int vertex_indices\nend_header\n')
    with (out/f'{mesh.key}.ply').open('wb') as f:
        f.write(header.encode())
        for pid,part in enumerate(mesh.parts):
            for i in range(part['start'],part['start']+part['count']):f.write(struct.pack('<6f3BH',*[x*scale for x in p[i]],*n[i],*[round(x*255) for x in c[i]],pid))
        for tri in mesh.triangles:f.write(struct.pack('<B3i',3,*tri))
    blobs=[raw('f',[x*scale for row in p for x in row]),raw('f',[x for row in n for x in row]),raw('f',[x for row in c for x in row]),raw('I',[x for tri in mesh.triangles for x in tri])]
    views=[];accessors=[];offset=0
    for i,blob in enumerate(blobs):
        views.append(dict(buffer=0,byteOffset=offset,byteLength=len(blob),target=34963 if i==3 else 34962));offset+=len(blob)
        acc=dict(bufferView=i,componentType=5125 if i==3 else 5126,count=len(mesh.triangles)*3 if i==3 else len(p),type='SCALAR' if i==3 else 'VEC3')
        if i==0:acc.update(min=[v*scale for v in bounds[0]],max=[v*scale for v in bounds[1]])
        accessors.append(acc)
    doc=dict(asset=dict(version='2.0',generator=f'dotmodels vertex meshes / revision {meta["revision"]}'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name=mesh.spec['scientificName'])],
        meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,COLOR_0=2),indices=3,mode=4)])],buffers=[dict(byteLength=offset)],bufferViews=views,accessors=accessors,
        extras=dict(units='meters',level=mesh.level,pointsAreVertices=True,static=True,
            eyes=[dict(side=e['side'],center=e['center'],lid=e['lid']) for e in mesh.eyes]))
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4)
    binary=b''.join(blobs)
    glb=struct.pack('<III',0x46546c67,2,12+8+len(js)+8+len(binary))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary
    (out/f'{mesh.key}.glb').write_bytes(glb)
    print(f'{mesh.key:8} {mesh.level:9} {len(p):6,} vertices / {len(mesh.triangles):6,} faces / median edge {meta["spacing"]["medianEdge"]:.4f}',flush=True)
    return meta


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--species',choices=tuple(SPECIES),help='Rebuild only this species; preserve other catalog entries and files.')
    args=parser.parse_args()
    catalog_path=ROOT/'models'/'variants'/'catalog.json'
    catalog=json.loads(catalog_path.read_text()) if args.species and catalog_path.exists() else []
    for key in (args.species,) if args.species else SPECIES:
        for level in LEVELS:
            meta=VertexMesh(key,level).build().export()
            previous=next((i for i,item in enumerate(catalog) if item['id']==key and item['level']==level),None)
            if previous is None:catalog.append(meta)
            else:catalog[previous]=meta
    catalog_path.write_text(json.dumps(catalog,indent=2,ensure_ascii=False)+'\n')
