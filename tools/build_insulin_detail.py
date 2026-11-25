#!/usr/bin/env python3
"""One deposited 1MSO insulin A+B molecule with neutral, source-traceable detail.

This builder owns only insulin assets. It imports geometry primitives from the
fish builder without invoking or modifying its fish/legacy insulin builders.
"""
from collections import defaultdict
from dataclasses import dataclass, asdict
from pathlib import Path
import hashlib
import json
import math

from build_new_fish_protein import Mesh, catmull, tube

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'models/experiments/insulin'
SOURCE=OUT/'source/1MSO.pdb'

# Standard heavy-atom side-chain connectivity, checked against deposited bond
# lengths below. Peptide/backbone atoms are conveyed by the C-alpha trace.
SIDECHAINS={
    'ALA':'CA-CB',
    'ARG':'CA-CB CB-CG CG-CD CD-NE NE-CZ CZ-NH1 CZ-NH2',
    'ASN':'CA-CB CB-CG CG-OD1 CG-ND2',
    'ASP':'CA-CB CB-CG CG-OD1 CG-OD2',
    'CYS':'CA-CB CB-SG',
    'GLN':'CA-CB CB-CG CG-CD CD-OE1 CD-NE2',
    'GLU':'CA-CB CB-CG CG-CD CD-OE1 CD-OE2',
    'GLY':'',
    'HIS':'CA-CB CB-CG CG-ND1 ND1-CE1 CE1-NE2 NE2-CD2 CD2-CG',
    'ILE':'CA-CB CB-CG1 CG1-CD1 CB-CG2',
    'LEU':'CA-CB CB-CG CG-CD1 CG-CD2',
    'LYS':'CA-CB CB-CG CG-CD CD-CE CE-NZ',
    'MET':'CA-CB CB-CG CG-SD SD-CE',
    'PHE':'CA-CB CB-CG CG-CD1 CG-CD2 CD1-CE1 CD2-CE2 CE1-CZ CE2-CZ',
    'PRO':'CA-CB CB-CG CG-CD CD-N',
    'SER':'CA-CB CB-OG',
    'THR':'CA-CB CB-OG1 CB-CG2',
    'TYR':'CA-CB CB-CG CG-CD1 CG-CD2 CD1-CE1 CD2-CE2 CE1-CZ CE2-CZ CZ-OH',
    'VAL':'CA-CB CB-CG1 CB-CG2',
}


@dataclass(frozen=True)
class Atom:
    serial:int
    record:str
    atom:str
    alt:str
    residue:str
    chain:str
    number:int
    insertion:str
    xyz:tuple
    occupancy:float
    bFactor:float
    element:str

    @property
    def key(self):return (self.chain,self.number,self.atom)

    @property
    def label(self):return f'{self.residue} {self.chain}{self.number} {self.atom}'


def read_atoms():
    atoms=[]
    for line in SOURCE.read_text().splitlines():
        if line[:6] not in ('ATOM  ','HETATM'):continue
        atoms.append(Atom(int(line[6:11]),line[:6].strip(),line[12:16].strip(),line[16].strip(),
            line[17:20].strip(),line[21],int(line[22:26]),line[26].strip(),
            tuple(float(line[s:s+8]) for s in (30,38,46)),float(line[54:60]),float(line[60:66]),line[76:78].strip()))
    return atoms


def select_protein(all_atoms):
    residues=defaultdict(list)
    for atom in all_atoms:
        if atom.record=='ATOM' and atom.chain in ('A','B') and atom.element not in ('H','D'):
            residues[(atom.chain,atom.number)].append(atom)
    selected=[];choices=[]
    for residue,atoms in sorted(residues.items()):
        conformers=defaultdict(list)
        for atom in atoms:
            if atom.alt:conformers[atom.alt].append(atom.occupancy)
        # One consistent conformer per residue: greatest mean occupancy, A on
        # ties. Shared blank-alt atoms belong to either conformer.
        chosen=min(conformers,key=lambda alt:(-sum(conformers[alt])/len(conformers[alt]),alt)) if conformers else ''
        selected.extend(atom for atom in atoms if not atom.alt or atom.alt==chosen)
        if conformers:choices.append(dict(chain=residue[0],residueNumber=residue[1],chosen=chosen,
            meanOccupancy={alt:sum(v)/len(v) for alt,v in conformers.items()}))
    assert len(residues)==51
    assert len(set(atom.key for atom in selected))==len(selected)
    return selected,choices


def sphere(mesh,name,center,radius,gray,subdivisions=0,**meta):
    phi=(1+math.sqrt(5))/2
    vertices=[(-1,phi,0),(1,phi,0),(-1,-phi,0),(1,-phi,0),(0,-1,phi),(0,1,phi),(0,-1,-phi),(0,1,-phi),(phi,0,-1),(phi,0,1),(-phi,0,-1),(-phi,0,1)]
    normalize=lambda p:tuple(v/math.hypot(*p) for v in p)
    vertices=[normalize(p) for p in vertices]
    faces=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
    for _ in range(subdivisions):
        mids={};new=[]
        def middle(a,b):
            key=tuple(sorted((a,b)))
            if key not in mids:
                mids[key]=len(vertices);vertices.append(normalize(tuple((v+w)/2 for v,w in zip(vertices[a],vertices[b]))))
            return mids[key]
        for a,b,c in faces:
            ab,bc,ca=middle(a,b),middle(b,c),middle(c,a)
            new.extend(((a,ab,ca),(b,bc,ab),(c,ca,bc),(ab,bc,ca)))
        faces=new
    vertices=[tuple(center[k]+radius*p[k] for k in range(3)) for p in vertices]
    mesh.component(name,vertices,faces,[(gray,gray,gray)]*len(vertices),**meta)


def group(mesh,name,category,fn,**meta):
    """Merge many closed atom/bond components into a single contiguous layer."""
    temp=Mesh('insulin-detail-layer',{},mesh.step)
    fn(temp)
    mesh.component(name,temp.positions,temp.triangles,temp.colors,category=category,
        closedComponentCount=len(temp.parts),**meta)


def build_insulin():
    all_atoms=read_atoms()
    protein,choices=select_protein(all_atoms)
    atoms={atom.key:atom for atom in protein}
    cas={chain:[atoms[chain,n,'CA'].xyz for n in range(1,length+1)] for chain,length in [('A',21),('B',30)]}
    ca=cas['A']+cas['B'];center=[sum(p[k] for p in ca)/len(ca) for k in range(3)]
    scale=8/max(max(p[k] for p in ca)-min(p[k] for p in ca) for k in range(3))
    # Preserve the original inspection orientation and one uniform source scale.
    def transform(p):
        x,y,z=[(p[k]-center[k])*scale for k in range(3)]
        x,z=x*math.cos(.45)+z*math.sin(.45),-x*math.sin(.45)+z*math.cos(.45)
        y,z=y*math.cos(-.25)-z*math.sin(-.25),y*math.sin(-.25)+z*math.cos(-.25)
        return (x,y,z)

    polar=[a for a in protein if a.element in ('N','O','S')]
    waters=[];water_contacts=[]
    for atom in all_atoms:
        if atom.record!='HETATM' or atom.residue!='HOH' or atom.occupancy<.99 or atom.bFactor>25:continue
        nearest=min(polar,key=lambda other:math.dist(atom.xyz,other.xyz))
        distance=math.dist(atom.xyz,nearest.xyz)
        if distance<=3.4:
            waters.append(atom);water_contacts.append(dict(waterSerial=atom.serial,nearestProteinSerial=nearest.serial,
                distanceAngstrom=distance,interpretation='Proximity only; hydrogen-bond geometry is not asserted'))
    # The atom is assigned auth chain D in the file, but its direct LINK is to
    # His B10 of the selected molecule. D502 is 8.4 A away and is excluded.
    zinc=next(a for a in all_atoms if a.residue=='ZN' and a.chain=='D' and a.number==501)
    bound_water=next(a for a in waters if a.chain=='B' and a.number==511)
    histidine=atoms['B',10,'NE2']
    coordination=[dict(atomSerial=histidine.serial,zincSerial=zinc.serial,distanceAngstrom=math.dist(histidine.xyz,zinc.xyz),
                       source='PDB LINK/CONECT; identity symmetry 1555'),
                  dict(atomSerial=bound_water.serial,zincSerial=zinc.serial,distanceAngstrom=math.dist(bound_water.xyz,zinc.xyz),
                       source='PDB LINK/CONECT; identity symmetry 1555')]
    assert 2.08<coordination[0]['distanceAngstrom']<2.10
    assert 2.18<coordination[1]['distanceAngstrom']<2.22
    assert all((a.residue in ('HOH','ZN')) for a in all_atoms if a.record=='HETATM')

    meta=dict(name='Insulin',subtitle='UniProt P01308 · PDB 1MSO',scientificName='Insulin · chains A + B',referenceLengthM=None,
        referenceLabel=f'PDB 1MSO · 51 residues · Zn²⁺ + {len(waters)} crystal waters',
        description='One human insulin molecule with amino-acid side chains, three disulfide bridges, one deposited zinc ion and nearby crystallographic water oxygens.',
        features=['One insulin molecule: chain A (21 residues) + chain B (30 residues)',
            'Side chains and three disulfide bridges from experimental coordinates',
            f'Zn D501 and {len(waters)} ordered nearby water oxygens; no added hydrogens',
            'Partial crystal context: one His–Zn contact and one Zn–water contact, not a complete hexamer site'],
        units=dict(viewer='normalized',source='angstrom',angstromPerUnit=1/scale),
        motion=dict(kind='molecule',center=[0,0,0],
            molecularFluctuations=dict(method='Deterministic small collective modes plus free-water jitter; illustrative, not a computed MD trajectory',
                collectiveAmplitudesAngstrom=[.09,.045,.018],freeWaterAmplitudeAngstrom=.11,
                coordinationWaterIndependentJitter=False)),monochrome=True,
        layerCategories=['backbone','sidechain','disulfide','water','ion','coordination'],
        molecule=dict(pdb='1MSO',uniprot='P01308',source='https://www.rcsb.org/structure/1MSO',chains=['A','B'],residueCount=51,
            representation='C-alpha trace + measured heavy-atom side chains, disulfides, Zn and selected water oxygen meshes',
            method='X-ray diffraction',resolutionAngstrom=1.0,sourceSHA256=hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            sourceManifest='source/insulin-detail-selection.json',conformerRule='One highest mean-occupancy conformer per residue; alphabetical tie break',
            proteinHeavyAtomCount=len(protein),waterCount=len(waters),ionCount=1,organicLigandCount=0,
            waterSelection=dict(maxPolarDistanceAngstrom=3.4,minOccupancy=.99,maxBFactorAngstromSquared=25,
                representation='Oxygen positions only; no water hydrogens generated'),
            zinc=dict(sourceSerial=zinc.serial,authChain='D',authResidueNumber=501,occupancy=zinc.occupancy,
                interpretation='Deposited special-position occupancy retained; one geometric ion, not fractional atom copies',
                fullCoordinationShown=False,coordination=coordination),
            uniformTransform=dict(centerAngstrom=center,scale=scale,rotateYConventionRadians=.45,rotateXRadians=-.25),
            excluded=['protein chains C/D','other insulin molecules','Zn D502','unselected/alternative solvent sites',
                      'non-selected protein alternate conformers','deposited protein hydrogens','crystallographic symmetry copies'],
            caveats=['No organic small-molecule ligand is present in this entry',
                     'The complete zinc coordination belongs to the crystal hexamer; other histidines/waters from symmetry copies are intentionally not generated',
                     'Waters are selected from deposited crystal solvent, not a complete hydration shell or solution simulation']),
        references=['https://www.rcsb.org/structure/1MSO','https://doi.org/10.1107/S0907444902023685'])
    mesh=Mesh('insulin',meta,.075)
    for chain,gray in [('A',.90),('B',.76)]:
        tube(mesh,'chain_'+chain,catmull([transform(p) for p in cas[chain]],steps=12),.105,(gray,gray,gray),
             step=.075,sides=10,category='backbone',chain=chain)

    bonds=[];rendered=set()
    def add_bond(target,a,b,name,gray=.48,radius=.031,kind='sidechain'):
        length=math.dist(a.xyz,b.xyz)
        assert .9<length<2.25,(a.label,b.label,length)
        tube(target,name,[transform(a.xyz),transform(b.xyz)],radius,(gray,gray,gray),step=.10,sides=6)
        bonds.append(dict(serials=[a.serial,b.serial],distanceAngstrom=length,type=kind));rendered.update((a.serial,b.serial))

    def sidechain(target,chain,number,special=False):
        residue=[a for a in protein if a.chain==chain and a.number==number]
        name=residue[0].residue
        pairs=[pair.split('-') for pair in SIDECHAINS[name].split()]
        for index,(a,b) in enumerate(pairs):
            add_bond(target,atoms[chain,number,a],atoms[chain,number,b],f'{chain}{number}_bond{index}',
                gray=.82 if special else .46,radius=.038 if special else .029)
        for atom in residue:
            if atom.atom in ('N','CA','C','O','OXT'):continue
            gray=.82 if special else .64 if atom.element in ('N','O') else .49
            sphere(target,f'{chain}{number}_{atom.atom}',transform(atom.xyz),.070 if special else .058,
                   gray,subdivisions=0)
            rendered.add(atom.serial)

    for chain,length in [('A',21),('B',30)]:
        def make_sidechains(target):
            for number in range(1,length+1):
                if atoms[chain,number,'CA'].residue=='CYS' or (chain,number)==('B',10):continue
                sidechain(target,chain,number)
        group(mesh,'sidechains_'+chain,'sidechain',make_sidechains,chain=chain)

    disulfides=[]
    for a,b in [(('A',6),('A',11)),(('A',7),('B',7)),(('A',20),('B',19))]:
        label=f'{a[0]}{a[1]}–{b[0]}{b[1]}'
        pairs=[(atoms[*a,'CA'],atoms[*a,'CB']),(atoms[*a,'CB'],atoms[*a,'SG']),
               (atoms[*a,'SG'],atoms[*b,'SG']),(atoms[*b,'SG'],atoms[*b,'CB']),(atoms[*b,'CB'],atoms[*b,'CA'])]
        def make_bridge(target):
            for i,(u,v) in enumerate(pairs):add_bond(target,u,v,f'bond{i}',gray=.90,radius=.048,kind='disulfide' if i==2 else 'cysteine-sidechain')
            for residue in (a,b):
                atom=atoms[*residue,'SG'];sphere(target,atom.label,transform(atom.xyz),.10,.96,subdivisions=1)
        group(mesh,'disulfide_'+label,'disulfide',make_bridge,residues=[list(a),list(b)])
        disulfides.append(dict(residues=[list(a),list(b)],sulfurDistanceAngstrom=math.dist(atoms[*a,'SG'].xyz,atoms[*b,'SG'].xyz)))
        mesh.landmarks.append(dict(name='S–S '+label,position=transform(tuple((u+v)/2 for u,v in zip(atoms[*a,'SG'].xyz,atoms[*b,'SG'].xyz)))))
    meta['molecule']['disulfides']=disulfides

    water_ranges=[]
    def make_waters(target):
        for atom in waters:
            sphere(target,atom.label,transform(atom.xyz),.084,.67,subdivisions=1)
            part=target.parts[-1]
            water_ranges.append(dict(start=part['start'],count=part['count'],sourceSerial=atom.serial,
                position=transform(atom.xyz),coordinated=atom.serial==bound_water.serial))
    group(mesh,'crystal_waters','water',make_waters,sourceSerials=[a.serial for a in waters],oxygenCount=len(waters))
    water_part=mesh.parts[-1]
    assert water_part['count']==sum(site['count'] for site in water_ranges)
    meta['motion']['waterSites']=[dict(site,start=site['start']+water_part['start']) for site in water_ranges]
    sphere(mesh,'zinc_D501',transform(zinc.xyz),.205,1.,subdivisions=2,category='ion',
           sourceSerial=zinc.serial,element='ZN',occupancy=zinc.occupancy)

    def make_coordination(target):
        sidechain(target,'B',10,special=True)
        # Dashed connectors denote deposited metal coordination, not covalent
        # bonds. Do not invent the other symmetry-generated donor contacts.
        for index,atom in enumerate((histidine,bound_water)):
            a,b=transform(atom.xyz),transform(zinc.xyz)
            for j in range(4):
                low=(j+.14)/4;high=(j+.70)/4
                points=[tuple(a[k]+(b[k]-a[k])*t for k in range(3)) for t in (low,high)]
                tube(target,f'coord{index}_{j}',points,.025,(.72,.72,.72),step=.07,sides=6)
    group(mesh,'zinc_coordination','coordination',make_coordination,source='PDB LINK/CONECT identity operators',contacts=coordination)
    mesh.landmarks.extend([dict(name='His B10 · Zn coordination',position=transform(histidine.xyz)),
        dict(name='Zn²⁺ · D501',position=transform(zinc.xyz)),
        dict(name='Water O · B511',position=transform(bound_water.xyz))])

    assert all(r==g==b for r,g,b in mesh.colors),'All exported RGB must be neutral'
    selected_context=waters+[zinc]
    manifest=dict(pdb='1MSO',sourceURL='https://files.rcsb.org/download/1MSO.pdb',
        sourceSHA256=meta['molecule']['sourceSHA256'],selection=meta['molecule'],
        conformerChoices=choices,proteinAtoms=[dict(asdict(a),viewerPosition=transform(a.xyz),
            renderedAsSidechain=a.serial in rendered) for a in protein],
        contextAtoms=[dict(asdict(a),viewerPosition=transform(a.xyz)) for a in selected_context],
        waterNearestPolarContacts=water_contacts,covalentBonds=bonds,coordinationContacts=coordination,
        generatedSymmetryCopies=False,generatedHydrogens=False)
    (OUT/'source/insulin-detail-selection.json').write_text(json.dumps(manifest,indent=2)+'\n')
    metadata=mesh.export()
    print(f"Insulin context: {len(protein)} heavy protein atoms, {len(waters)} water oxygens, Zn D501; {len(mesh.parts)} layer ranges")
    return metadata


if __name__=='__main__':build_insulin()
