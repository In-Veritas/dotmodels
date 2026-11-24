#!/usr/bin/env python3
"""Authored whale-shark point mesh; see docs/whale-shark.txt for sources.

One vertex set supplies the points, surface, edges and depth occlusion. The
mouth, gill grooves and longitudinal keels are actual relief, not decals.
"""
import math
from anatomy import Profile, smooth, mix, foil_section
from forms import paddle, foil
from build_new_mammals import Mesh, grey, validate

TAU=math.tau


class WhaleShark:
    def __init__(self):
        self.x0,self.x1=-5.0,3.60
        # Broad, depressed head; the shoulders are deeper but never wider than
        # the head. The caudal peduncle is a thin, keeled stock.
        self.profile=Profile([(0,0,-.02,-.02),(.006,.72,.15,-.22),
            (.025,1.08,.28,-.34),(.065,1.21,.36,-.39),
            (.13,1.22,.43,-.46),(.22,1.14,.60,-.57),
            (.31,1.03,.75,-.65),(.42,.87,.79,-.62),
            (.54,.70,.70,-.50),(.67,.51,.56,-.34),
            (.79,.32,.39,-.21),(.90,.17,.24,-.12),
            (1,.07,.12,-.07)])
        self.gills=[-3.56+j*.245 for j in range(5)]
        self.first=Profile([(0,-.65,1.05,.56,.14),(.16,-.50,.92,.91,.12),
            (.37,-.18,.82,1.24,.09),(.62,.20,.80,1.60,.06),
            (.84,.55,.82,1.84,.032),(.96,.74,.85,1.91,.014),(1,.83,.83,1.93,0)])
        self.second=Profile([(0,2.02,2.94,.23,.085),(.25,2.15,2.91,.49,.065),
            (.55,2.42,2.91,.72,.045),(.84,2.68,2.93,.84,.018),(1,2.90,2.90,.86,0)])
        self.upper=Profile([(0,3.43,4.14,.0,.105),(.14,3.44,4.20,.36,.085),
            (.34,3.70,4.35,.86,.067),(.58,4.11,4.66,1.40,.045),
            (.80,4.61,5.02,1.88,.025),(.95,5.04,5.23,2.17,.012),(1,5.24,5.24,2.27,0)])
        self.lower=Profile([(0,3.43,4.14,0,.105),(.16,3.53,4.20,-.34,.077),
            (.40,3.80,4.40,-.72,.057),(.65,4.16,4.68,-1.11,.037),
            (.86,4.53,4.86,-1.41,.019),(.96,4.75,4.91,-1.54,.009),(1,4.90,4.90,-1.58,0)])
        self.anal=Profile([(0,2.22,2.95,-.11,.065),(.25,2.36,2.92,-.29,.05),
            (.58,2.58,2.94,-.46,.027),(.88,2.82,2.96,-.52,.01),(1,2.93,2.93,-.53,0)])

    def body(self,u,v):
        w,top,bottom=self.profile(u);a=TAU*v;ca,sa=math.cos(a),math.sin(a)
        x=self.x0+(self.x1-self.x0)*u
        if u<.025:
            # Very short elliptic cap: broad transverse snout rather than a
            # pointed shark rostrum. The terminal mouth crosses the front.
            r=math.sqrt(max(0,1-(1-u/.025)**2));w=1.08*r
            top=-.02+.30*r;bottom=-.02-.32*r
        middle=(top+bottom)*.5;head=1-smooth(.13,.32,u)
        y=middle+(top-middle)*max(ca,0)**(1-.40*head)-(middle-bottom)*max(-ca,0)**(1-.12*head)
        z=w*sa
        angle=abs(math.atan2(sa,ca))
        keel=sum(math.exp(-((angle-k)/.055)**2) for k in (.56,1.03,1.48))
        keel*=.035*smooth(.26,.34,u)*(1-smooth(.91,1,u))
        y+=keel*ca;z+=keel*sa
        gill_gate=smooth(.67,.88,angle)*(1-smooth(2.10,2.38,angle))
        grooves=sum(math.exp(-((x-g-.055*(angle-1.48)**2)/.030)**2) for g in self.gills)
        z-=sa*.030*grooves*gill_gate
        mouth=math.exp(-((y+.065)/.029)**2)*(1-smooth(.025,.085,u))
        x+=.027*mouth
        # The lower caudal ridge becomes a lateral keel at the narrow stock.
        z+=math.copysign(.035*smooth(.79,.91,u)*(1-smooth(.98,1,u))*abs(sa)**12,sa)
        return x,y,z

    @staticmethod
    def spots(a,b,spacing=.31):
        row=round(b/spacing);offset=.075*math.sin(row*1.7)
        col=round((a+offset)/spacing)
        da=(a+offset-col*spacing)/(.078+.010*math.sin(row*2.1+col*.8))
        db=(b-row*spacing)/.080
        return 1-smooth(.60,1.25,da*da+db*db)

    def color(self,u,v,p):
        x,y,z=p;a=abs(math.atan2(math.sin(TAU*v),math.cos(TAU*v)))
        belly=smooth(1.91,2.28,a)
        # Small spots are arranged between subdued longitudinal and transverse
        # bars; the spots remain ordinary skin vertices of identical size.
        cross=a*(.78 if u>.20 else 1.05)
        spots=self.spots(x+.025*math.sin(8*a),cross,.29 if u<.2 else .33)
        crossbar=math.exp(-(math.sin((x+3.2)*math.pi/.67)/.16)**2)
        longbar=math.exp(-(math.sin(cross*math.pi/.67)/.19)**2)
        pigment=.32+.42*spots+.060*max(crossbar,longbar)*smooth(.19,.29,u)
        c=mix(grey(pigment),grey(.76),belly)
        gg=smooth(.67,.88,a)*(1-smooth(2.10,2.38,a))
        groove=max(math.exp(-((x-g-.055*(a-1.48)**2)/.035)**2) for g in self.gills)
        c=mix(c,grey(.16),groove*gg*.85)
        mouth=math.exp(-((y+.065)/.040)**2)*(1-smooth(.027,.085,u))
        return mix(c,grey(.12),mouth*.96)

    def fin(self,profile):
        def surface(u,v):
            lead,trail,y,thick=profile(u);ca,sa=foil_section(v)
            if u>.96:
                a,b,_,_=profile(.96);half=(b-a)*.5*math.sqrt(max(0,1-((u-.96)/.04)**2))
                center=(lead+trail)*.5;lead,trail=center-half,center+half
            return lead+(trail-lead)*(1-ca)/2,y,thick*foil(ca,sa)
        return surface

    def paired(self,side,pelvic=False):
        if pelvic:
            root=(1.15,-.24,side*.54)
            controls=[root,(1.36,-.28,side*.76),(1.69,-.35,side*.96),(2.02,-.32,side*1.15)]
            widths=[(0,.66),(.17,.74),(.38,.66),(.64,.45),(.84,.23),(.95,.09),(1,0)]
            thick=.065
        else:
            root=(-2.43,-.33,side*.96)
            controls=[root,(-2.28,-.47,side*1.45),(-1.68,-.61,side*2.06),(-.77,-.64,side*2.57)]
            widths=[(0,1.10),(.14,1.34),(.32,1.23),(.53,.94),(.75,.58),(.91,.25),(.97,.10),(1,0)]
            thick=.095
        return paddle(controls,widths,thick,side),root

    def fin_color(self,u,v,p,paired=False):
        x,y,z=p;spotted=self.spots(x,z if paired else y,.30)
        tone=.33+.38*spotted
        if paired and math.sin(TAU*v)<0:tone=.70
        return grey(tone)

    def build(self):
        spec=dict(name='Whale shark',scientificName='Rhincodon typus',referenceLengthM=10.0,
            referenceLabel='Illustrative large whale shark: 10 m',
            description='A broad, flat-headed filter-feeding shark with a transverse terminal mouth, five gill slits on each side, three lateral ridges, subdued light spots and bars, two dorsal fins and a vertical heterocercal tail. The larger caudal lobe is dorsal; this is not a whale fluke.',
            features=['Broad flattened head and transverse mouth','Five gill slits and three longitudinal ridges per side','Light spot-and-bar pattern on the skin vertices','Two dorsal fins, falcate pectorals and heterocercal caudal fin'],
            references=['https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/whale-shark/',
                'https://www.agriculture.gov.au/sites/default/files/documents/id-rhincodon-typus.pdf',
                'https://doi.org/10.3389/fmars.2015.00064'],
            referenceNotes='Florida Museum photograph by Keri Wilk and FAO lateral drawing examined visually. Large-animal interpretation, not a measured individual or a hydrodynamic simulation.')
        mesh=Mesh('whale-shark',spec,.098);mesh.revision=1
        eye_u=.055;eye_angle=1.58
        anchors=[(eye_u,(s*eye_angle/TAU)%1) for s in (-1,1)]
        anchors.extend(((g-self.x0)/(self.x1-self.x0),(s*a/TAU)%1) for g in self.gills for s in (-1,1) for a in (1.0,1.25,1.5,1.75,2.0))
        mesh.sweep('body',self.body,self.color,anchors,(0,.25,.5,.75))
        for side in (-1,1):
            mesh.mark_eye(self.body(eye_u,(side*eye_angle/TAU)%1),side)
            eye=mesh.eyes[-1];eye['size']=1.25;mesh.colors[eye['center']]=grey(.52)
            for pelvic in (False,True):
                surface,root=self.paired(side,pelvic)
                mesh.sweep(('pelvic_' if pelvic else 'pectoral_')+str(side),surface,lambda u,v,p:self.fin_color(u,v,p,True))
                mesh.parts[-1]['pivot']=list(root)
        for name,profile in [('dorsal',self.first),('second_dorsal',self.second),('anal',self.anal),('caudal_upper',self.upper),('caudal_lower',self.lower)]:
            mesh.sweep(name,self.fin(profile),self.fin_color)
            mesh.parts[-1]['pivot']=[3.48,0,0] if name.startswith('caudal') else [(profile(0)[0]+profile(0)[1])/2,profile(0)[2],0]
        mesh.landmarks=[dict(name='Terminal filtering mouth',position=self.body(.005,.25)),
            dict(name='Five gill slits',position=self.body((self.gills[2]-self.x0)/(self.x1-self.x0),1.4/TAU)),
            dict(name='First dorsal fin',position=self.fin(self.first)(.66,0)),
            dict(name='Heterocercal tail',position=self.fin(self.upper)(.60,.15))]
        mesh.motion=dict(kind='whale-shark',bendStart=-1.45,tailPivot=[3.48,0,0],period=12,strokeCycles=4)
        return mesh.finish()


if __name__=='__main__':
    model=WhaleShark().build();validate(model);model.export()
