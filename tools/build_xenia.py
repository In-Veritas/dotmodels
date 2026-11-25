#!/usr/bin/env python3
"""Authored pink/lilac Xenia umbellata; all points are surface vertices."""
import json
import math
from pathlib import Path
from build_corals import CoralMesh, add, sub, mul, dot, unit, cross, mix, bezier, frame, smooth, encode

ROOT=Path(__file__).resolve().parents[1]
TAU=math.tau


def lighter_pastel(color):
    """Nine percent more weighted RGB brightness, without channel clipping.

    Moving each colour toward white preserves its hue (all channel
    differences scale together) while gently softening its saturation.
    """
    luminance=dot(color,(.2126,.7152,.0722))
    amount=min(1.,.09*luminance/max(1e-9,1-luminance))
    return mix(color,(1.,1.,1.),amount)


class XeniaMesh(CoralMesh):
    def export(self):
        bounds=[[min(p[k] for p in self.positions) for k in range(3)],[max(p[k] for p in self.positions) for k in range(3)]]
        lengths=sorted(math.dist(self.positions[a],self.positions[b]) for a,b in self.edges)
        meta=dict(self.spec,id=self.key,level='spaced-2',levelLabel='02 · Medium',revision=3,static=True,
            pointCount=len(self.positions),triangleCount=len(self.triangles),edgeCount=len(self.edges),parts=self.parts,
            landmarks=self.landmarks,eyes=[],bounds=bounds,
            units=dict(viewer='normalized',metersPerUnit=.18/max(b-a for a,b in zip(*bounds))),
            motion=dict(kind='xenia',period=36,polypCount=25,rig='rooted-pinnate-pulse',
                reference='Authored rhythmic polyp closure plus secondary ambient current; not CFD or species-specific measured kinematics.'),
            colorPresentation=dict(kind='colony-growth',duration=8.6,source='colorOrder',note='Illustrative pigment reveal, not actual growth or luminescence.'),
            topology=dict(type='indexed-triangle-mesh',pointsAreVertices=True,occlusionUsesSameVertices=True,
                note='Closed overlapping tissue components with hierarchical attachments.'),
            spacing=dict(method='arc-length tube surfaces',target=.07,medianEdge=lengths[len(lengths)//2]))
        arrays=dict(positions=('f',[v for p in self.positions for v in p]),normals=('f',[v for p in self.normals for v in p]),
            colors=('f',[v for p in self.colors for v in p]),sizes=('f',self.sizes),triangles=('I',[v for p in self.triangles for v in p]),
            lines=('I',[v for p in self.edges for v in p]),colorOrder=('f',self.order))
        target=ROOT/'models/experiments'/self.key;target.mkdir(parents=True,exist_ok=True)
        payload=dict(meta=meta,**{name:encode(kind,values) for name,(kind,values) in arrays.items()})
        (target/(self.key+'.js')).write_text('window.DOTMODELS=window.DOTMODELS||{};window.DOTMODELS['+json.dumps(self.key+':spaced-2')+']='+json.dumps(payload,separators=(',',':'))+';\n')
        (target/(self.key+'.json')).write_text(json.dumps(dict(meta=meta,**{name:values for name,(_,values) in arrays.items()}),separators=(',',':'))+'\n')
        print(f'{self.key}: {meta["pointCount"]} points / {meta["triangleCount"]} triangles / {len(self.parts)} components')


def build():
    m=XeniaMesh('pumping-xenia',dict(name='Pulsing xenia',scientificName='Xenia umbellata',referenceLengthM=.18,
        referenceLabel='Artistic interpretation of Xenia umbellata; pink/lilac colony',
        description='A broad, layered soft-coral colony with five flexible branches, twenty-five oral crowns and eight feathered tentacles per polyp. Each crown contracts and reopens slowly in its own phase while the attached colony sways gently in a coherent current. Light pink and lavender are an illustrative palette, not species-diagnostic fluorescence.',
        colony=dict(polypCount=25,branchCount=5,tentaclesPerPolyp=8,pinnulePairsPerTentacle=5,palette=['light pink','lilac']),
        features=['Rooted coenenchyme and five soft branches','Twenty-five independently phased pulsing polyps','Eight pinnate tentacles per polyp','Bilateral pinnules and central oral discs'],
        references=['https://doi.org/10.1073/pnas.2500611122','https://doi.org/10.1073/pnas.1301826110',
            'https://mediateca.educa.madrid.org/video/p3hxjdqh17a5xh43'],
        referenceNotes='Artistic interpretation of Xenia umbellata informed by primary pulsation studies and examined frames of Fernando Herranz Martin’s EducaMadrid video. Not a scan, diagnostic reconstruction or identification of a specimen. See docs/xenia-motion.txt.'))
    up=(0,1,0);base=(0,-2.22,0)
    basal=m.ellipsoid('basal_coenenchyme',base,((1,0,0),(0,0,1),up),(.88,.67,.17),
        lambda s,p:(.48,.30,.49),lambda s,p:.025,category='base',polypId=-1)
    branches=[[(-.50,-2.21,-.22),(-.75,-1.65,-.30),(-1.26,-1.06,-.43),(-1.60,-.45,-.55)],
        [(.45,-2.20,-.24),(.75,-1.60,-.34),(1.15,-.95,-.49),(1.44,-.39,-.64)],
        [(.00,-2.19,.05),(-.02,-1.55,.14),(.01,-.88,.25),(.03,-.10,.32)],
        [(-.48,-2.20,.29),(-.80,-1.65,.55),(-1.15,-1.04,.82),(-1.49,-.61,1.08)],
        [(.44,-2.20,.30),(.75,-1.59,.53),(1.15,-1.02,.80),(1.45,-.55,1.08)]]
    for i,c in enumerate(branches):
        m.surface(f'stalk_{i}',lambda s,c=c:bezier(c,s),lambda s:.205-.052*s+ .018*math.sin(math.pi*s),25,10,
            lambda s,p:mix((.56,.33,.55),(.72,.44,.68),s),lambda s,p:.05+.22*s,category='stalk',polypId=-1,phase=i*.77)
    # Staggered crowns occupy several depth/height layers, avoiding a flat
    # geometric grid and leaving gaps through which their pedicels can be seen.
    heads=[(0,(-2.60,.78,-.55)),(0,(-2.00,1.70,-1.45)),(0,(-.85,1.96,-1.90)),(0,(-1.45,.67,-.25)),(0,(-2.95,.38,.55)),
        (1,(.60,1.64,-1.78)),(1,(1.90,1.94,-1.55)),(1,(2.83,1.13,-.60)),(1,(1.22,.77,-.45)),(1,(3.00,.38,.65)),
        (2,(-.25,2.45,-.70)),(2,(.30,1.75,.70)),(2,(-.68,1.28,.48)),(2,(.85,1.00,1.48)),(2,(-.10,.50,1.60)),
        (3,(-2.00,.40,1.55)),(3,(-1.30,1.02,1.68)),(3,(-2.65,1.25,.68)),(3,(-.95,-.15,2.48)),(3,(-.05,-.35,2.70)),
        (4,(1.75,1.35,.80)),(4,(2.45,.38,1.65)),(4,(1.65,-.15,2.38)),(4,(.85,.46,2.48)),(4,(1.22,2.50,-.15))]
    for h,(b,c) in enumerate(heads):
        c=tuple(c);root=bezier(branches[b],.62+.075*(h%5));axis=unit((c[0]*.085,1,c[2]*.08));u,v=frame(axis)
        control=[root,add(root,(.06*math.sin(h*1.4),.39,.04*math.cos(h))),sub(c,mul(axis,.36)),c]
        phase=(h*.381966+.027*math.sin(h*1.73))%1;cycles=11+h%3
        meta=dict(polypId=h,phase=phase,pulseCycles=cycles,axis=list(axis))
        pink=(.94,.63,.78);lavender=(.77,.60,.93);tone=mix(pink,lavender,(.5+.5*math.sin(h*1.9))*.8)
        pedicel=m.surface(f'pedicel_{h}',lambda s,c=control:bezier(c,s),lambda s:.09-.023*s,18,8,
            lambda s,p,t=tone:mix((.64,.40,.63),t,.24+.29*s),lambda s,p,h=h:.23+h*.007+.17*s,
            category='pedicel',motionParent=f'stalk_{b}',**meta)
        disc=m.ellipsoid(f'oral_disc_{h}',c,(u,v,axis),(.145,.145,.043),
            lambda s,p,c=c,t=tone:mix((.41,.22,.43),t,smooth((math.dist(p,c)-.04)/.09)),
            lambda s,p,h=h:.42+h*.007,category='disc',motionParent=f'pedicel_{h}',**meta)
        for arm in range(8):
            theta=TAU*(arm/8+.018*math.sin(h*1.3));radial=add(mul(u,math.cos(theta)),mul(v,math.sin(theta)));side=unit(cross(axis,radial))
            reach=.66+.085*(.5+.5*math.sin(h*2.3+arm*1.9));armroot=add(c,add(mul(radial,.102),mul(axis,.028)))
            controls=[armroot,add(c,add(mul(radial,.25),mul(axis,.19))),
                add(c,add(mul(radial,reach*.77),mul(axis,.22))),add(c,add(mul(radial,reach),mul(axis,.085)))]
            curl_axis=unit(cross(radial,axis))
            tentacle=m.surface(f'tentacle_{h}_{arm}',lambda s,c=controls:bezier(c,s),lambda s:.033*(1-.62*s),12,5,
                lambda s,p,t=tone:mix(t,(.98,.79,.95),.30*s),lambda s,p,h=h:.43+h*.007+.22*s,
                category='tentacle',motionParent=f'pedicel_{h}',curlAxis=list(curl_axis),armId=arm,**meta)
            for pair,q in enumerate((.20,.34,.49,.64,.79)):
                center=bezier(controls,q);tangent=unit(sub(bezier(controls,q+.005),bezier(controls,q-.005)))
                length=.11+.046*math.sin(math.pi*q)
                for sign in (-1,1):
                    direction=unit(add(mul(side,sign),mul(radial,.28)))
                    tip=add(center,add(mul(direction,length),mul(axis,.025)))
                    pinnule=m.surface(f'pinnule_{h}_{arm}_{pair}_{sign}',lambda s,c=center,t=tip:mix(c,t,s),
                        lambda s:.0145*(1-.83*s),3,3,lambda s,p,t=tone:mix(t,(.98,.82,.97),.32+.30*s),
                        lambda s,p,h=h,q=q:.46+h*.007+.22*q+.025*s,category='pinnule',
                        motionParent=f'tentacle_{h}_{arm}',curlAxis=list(unit(cross(direction,tangent))),armId=arm,**meta)
                    if h==18 and arm==2 and pair==3 and sign==1:m.mark('Feather-like pinnules',pinnule,tip)
            if h==20 and arm==4:m.mark('Eight pulsing tentacles',tentacle,bezier(controls,.58))
        if h==14:m.mark('Central oral disc',disc,c)
    m.mark('Attached soft colony',basal,base)
    m.colors=[lighter_pastel(color) for color in m.colors]
    return m.finish()


if __name__=='__main__':build().export()
