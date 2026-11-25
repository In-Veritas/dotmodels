#!/usr/bin/env python3
"""Source-preserving point meshes for four deposited protein structures.

No inference of missing residues, molecular design, or dynamics simulation.
The approved insulin builder/assets are imported for geometry helpers only.
"""
from collections import defaultdict
from dataclasses import asdict
from pathlib import Path
import argparse
import hashlib
import json
import math

from build_new_fish_protein import Mesh, catmull, tube
from build_insulin_detail import Atom, SIDECHAINS, sphere, group

# Insulin has no tryptophan. Extend a private copy, never the approved helper.
SIDECHAINS={**SIDECHAINS,'TRP':'CA-CB CB-CG CG-CD1 CD1-NE1 NE1-CE2 CE2-CD2 CD2-CG CD2-CE3 CE3-CZ3 CZ3-CH2 CH2-CZ2 CZ2-CE2'}

ROOT=Path(__file__).resolve().parents[1]
SPECS={
    'human-myoglobin':dict(pdb='3RGK',uniprot='P02144',name='Human myoglobin · K45R/C110A',scientificName='Homo sapiens · myoglobin',
        organism='Homo sapiens',resolution=1.65,mutations=['K45R','C110A'],
        note='Experimental recombinant human variant; not wild-type. PDB numbering excludes the initiator methionine.',
        doi='10.1016/S0022-2836(05)80181-0'),
    'whale-myoglobin':dict(pdb='1A6M',uniprot='P02185',name='Sperm whale myoglobin',scientificName='Physeter macrocephalus · myoglobin',
        organism='Physeter macrocephalus',resolution=1.00,mutations=[],
        note='Oxygenated sperm whale myoglobin; historical PDB organism synonym Physeter catodon.',
        doi='10.1016/S0006-3495(99)77056-6'),
    'rvfv-nucleoprotein':dict(pdb='3LYF',uniprot='D3K5I7',name='Rift Valley fever virus · nucleoprotein',scientificName='Rift Valley fever virus · N',
        organism='Rift Valley fever virus',resolution=1.93,mutations=[],
        note='One RNA-free chain A extracted from the deposited crystal; not a complete nucleocapsid or the author-assigned dimer.',
        doi='10.1073/pnas.1001760107'),
    'hantaan-gn':dict(pdb='5OPG',uniprot='A0A077D153',name='Hantaan virus · Gn ectodomain',scientificName='Hantaan virus · Gn',
        organism='Orthohantavirus hantanense',resolution=2.15,mutations=[],
        note='The deposited soluble Gn ectodomain, one chain A, not full-length Gn or a complete viral envelope spike. NAG is only a deposited glycan remnant.',
        doi='10.1128/JVI.00378-17'),
}
METALS={'FE','ZN','MG','CA','MN','CU','NI','CO','CD','NA','K'}


def parse_atoms(path):
    atoms=[]
    for line in path.read_text().splitlines():
        if line.startswith('ENDMDL'):break
        if line[:6] not in ('ATOM  ','HETATM'):continue
        element=line[76:78].strip() or line[12:16].strip()[0]
        if element in ('H','D'):continue
        atoms.append(Atom(int(line[6:11]),line[:6].strip(),line[12:16].strip(),line[16].strip(),line[17:20].strip(),
            line[21],int(line[22:26]),line[26].strip(),tuple(float(line[s:s+8]) for s in (30,38,46)),
            float(line[54:60]),float(line[60:66]),element))
    return atoms


def residue_key(atom):return atom.chain,atom.number,atom.insertion,atom.residue
def atom_key(atom):return atom.chain,atom.number,atom.insertion,atom.atom


def conformers(atoms):
    residues=defaultdict(list)
    for atom in atoms:residues[residue_key(atom)].append(atom)
    chosen=[];decisions=[]
    for key,items in sorted(residues.items()):
        alternatives=defaultdict(list)
        for atom in items:
            if atom.alt:alternatives[atom.alt].append(atom.occupancy)
        alt=min(alternatives,key=lambda k:(-sum(alternatives[k])/len(alternatives[k]),k)) if alternatives else ''
        chosen.extend(a for a in items if not a.alt or a.alt==alt)
        if alternatives:decisions.append(dict(residue=list(key),selected=alt,meanOccupancies={k:sum(v)/len(v) for k,v in alternatives.items()}))
    assert len({atom_key(a) for a in chosen})==len(chosen)
    return chosen,decisions


def vecsub(a,b):return tuple(x-y for x,y in zip(a,b))
def unit(a):
    length=math.hypot(*a)
    return tuple(v/length for v in a)
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def dot(a,b):return sum(x*y for x,y in zip(a,b))


def make_transform(cas,context):
    center=tuple(sum(a.xyz[k] for a in cas)/len(cas) for k in range(3))
    hem={a.atom:a for a in context if a.residue=='HEM'}
    if all(name in hem for name in ('NA','NB','NC','ND')):
        x=unit(vecsub(hem['NC'].xyz,hem['NA'].xyz));z=unit(cross(x,vecsub(hem['ND'].xyz,hem['NB'].xyz)));y=cross(z,x)
        axes=[x,y,z]
    else:
        # One fixed rigid orientation; never distort coordinates to fit a view.
        cy,sy,cx,sx=math.cos(.45),math.sin(.45),math.cos(-.25),math.sin(-.25)
        axes=[(cy,0,sy),(sx*sy,cx,-sx*cy),(-cx*sy,sx,cx*cy)]
    projected=[tuple(dot(vecsub(a.xyz,center),axis) for axis in axes) for a in cas]
    scale=8/max(max(p[k] for p in projected)-min(p[k] for p in projected) for k in range(3))
    def transform(p):return tuple(dot(vecsub(p,center),axis)*scale for axis in axes)
    return transform,dict(centerAngstrom=center,rotationRows=axes,scale=scale)


def build(key):
    spec=SPECS[key];out=ROOT/'models/experiments'/key;source=out/'source'/f"{spec['pdb']}.pdb"
    raw=parse_atoms(source);all_atoms,choices=conformers(raw)
    protein=[a for a in all_atoms if a.record=='ATOM' and a.chain=='A']
    assert protein and all(a.residue in SIDECHAINS for a in protein)
    residues=defaultdict(dict)
    for a in protein:residues[residue_key(a)][a.atom]=a
    cas=sorted((a for a in protein if a.atom=='CA'),key=lambda a:(a.number,a.insertion))
    hetero=defaultdict(list)
    for a in all_atoms:
        if a.record=='HETATM' and a.residue!='HOH':hetero[residue_key(a)].append(a)
    ligand_residues={k:v for k,v in hetero.items() if k[0]=='A' and min(math.dist(a.xyz,b.xyz) for a in v for b in protein)<=4.5}
    ligands=[a for values in ligand_residues.values() for a in values]
    polar=[a for a in protein+ligands if a.element in ('N','O','S') or a.element in METALS]
    water_candidates=[]
    for a in all_atoms:
        if a.record!='HETATM' or a.residue!='HOH' or a.element!='O' or a.occupancy<.99 or a.bFactor>40:continue
        b=min(polar,key=lambda p:math.dist(a.xyz,p.xyz));distance=math.dist(a.xyz,b.xyz)
        if distance<=3.35:water_candidates.append((a,b,distance))
    # A documented ordered subset avoids turning a compact protein into a cloud.
    water_candidates.sort(key=lambda item:(item[0].bFactor,item[2],item[0].serial))
    water_candidates=water_candidates[:64]
    waters=[a for a,_,_ in water_candidates]
    selected=protein+ligands+waters;by_key={atom_key(a):a for a in selected};by_serial={a.serial:a for a in selected}
    links=[];disulfides=[];conect=set()
    for line in source.read_text().splitlines():
        if line.startswith('LINK  '):
            a=(line[21],int(line[22:26]),line[26].strip(),line[12:16].strip());b=(line[51],int(line[52:56]),line[56].strip(),line[42:46].strip())
            if line[59:65].strip() not in ('','1555') or line[66:72].strip() not in ('','1555'):continue
            if a in by_key and b in by_key:links.append((by_key[a],by_key[b]))
        if line.startswith('SSBOND'):
            a=(line[15],int(line[17:21]),line[21].strip(),'SG');b=(line[29],int(line[31:35]),line[35].strip(),'SG')
            if a in by_key and b in by_key:disulfides.append((by_key[a],by_key[b]))
        if line.startswith('CONECT'):
            numbers=[int(line[i:i+5]) for i in range(6,len(line.rstrip()),5) if line[i:i+5].strip()]
            for n in numbers[1:]:
                if numbers[0] in by_serial and n in by_serial:conect.add(tuple(sorted((numbers[0],n))))
    # Retain any explicitly linked axial water even if the clarity cap omitted it.
    # Re-scan LINK against all atoms; no symmetry-generated solvent is invented.
    all_by_key={atom_key(a):a for a in all_atoms}
    for line in source.read_text().splitlines():
        if not line.startswith('LINK  ') or line[59:65].strip() not in ('','1555') or line[66:72].strip() not in ('','1555'):continue
        keys=[(line[21],int(line[22:26]),line[26].strip(),line[12:16].strip()),(line[51],int(line[52:56]),line[56].strip(),line[42:46].strip())]
        if not all(k in all_by_key for k in keys):continue
        a,b=(all_by_key[k] for k in keys)
        for water,other in ((a,b),(b,a)):
            if water.residue=='HOH' and other.serial in by_serial and water.serial not in by_serial:
                waters.append(water);selected.append(water);by_serial[water.serial]=water;by_key[atom_key(water)]=water
                water_candidates.append((water,other,math.dist(water.xyz,other.xyz)))
        if a.serial in by_serial and b.serial in by_serial and (a,b) not in links:links.append((a,b))
    transform,uniform=make_transform(cas,ligands);scale=uniform['scale']
    complete_residues={residue_key(a) for a in protein if any(math.dist(a.xyz,b.xyz)<4.5 for b in ligands)}
    ss_residues={residue_key(a) for pair in disulfides for a in pair}
    complete_residues|=ss_residues
    gaps=[];segments=[];segment=[]
    for ca in cas:
        if segment and (ca.number!=segment[-1].number+1 or math.dist(ca.xyz,segment[-1].xyz)>4.5):
            gaps.append(dict(after=segment[-1].number,before=ca.number,distanceAngstrom=math.dist(ca.xyz,segment[-1].xyz)));segments.append(segment);segment=[]
        segment.append(ca)
    if segment:segments.append(segment)
    subtitle=("/".join(spec['mutations'])+" · " if spec['mutations'] else "")+f"UniProt {spec['uniprot']} · PDB {spec['pdb']}"
    meta=dict(name=spec['name'],subtitle=subtitle,scientificName=spec['scientificName'],referenceLengthM=None,molecular=True,monochrome=True,
        referenceLabel=f"PDB {spec['pdb']} · chain A · {len(cas)} observed residues",
        description=spec['note'],features=[f"Experimental X-ray coordinates, {spec['resolution']:.2f} Å",'C-alpha trace and selected side-chain detail',
            'Deposited cofactors, ligands and ordered water oxygens only','Illustrative motion, not a computed molecular-dynamics trajectory'],
        units=dict(viewer='normalized',source='angstrom',angstromPerUnit=1/scale),
        motion=dict(kind='protein',center=[0,0,0],period=28,collectiveAmplitudesAngstrom=[.075,.032,.012],waterAmplitudeAngstrom=.055),
        layerCategories=['backbone','sidechain','disulfide','cofactor','ligand','water','ion','coordination'],
        molecule=dict(pdb=spec['pdb'],uniprot=spec['uniprot'],source='https://www.rcsb.org/structure/'+spec['pdb'],chains=['A'],organism=spec['organism'],
            residueCount=len(cas),proteinHeavyAtomCount=len(protein),sourceSHA256=hashlib.sha256(source.read_bytes()).hexdigest(),
            sourceManifest='source/selection.json',method='X-ray diffraction',resolutionAngstrom=spec['resolution'],
            depositedVariant=spec['mutations'],isDomain=key=='hantaan-gn',contextNote=spec['note'],uniformTransform=uniform,
            representation='C-alpha tube; C-alpha/C-beta stubs; complete observed side chains within 4.5 Å of included ligands and at disulfides',
            observedChainSegments=[[a.number for a in s] for s in segments],gapsNotReconstructed=gaps,
            waterCount=len(waters),waterSelection=dict(minOccupancy=.99,maxBFactor=40,maxPolarDistanceAngstrom=3.35,
                clarityCap=64,capOrder='Lowest B factor, then polar distance, then source serial; explicit identity LINK waters always retained'),
            excluded=['other protein chains','missing residues and atoms','unselected alternate conformers','hydrogens','symmetry copies','unselected crystal solvent'],
            generatedHydrogens=False,generatedSymmetryCopies=False),
        references=['https://www.rcsb.org/structure/'+spec['pdb'],'https://doi.org/'+spec['doi']])
    mesh=Mesh(key,meta,.11);bonds=[];rendered=set()
    def bond(target,a,b,name,gray=.55,radius=.025,kind='covalent'):
        length=math.dist(a.xyz,b.xyz)
        assert .8<length<3.2,(key,a.label,b.label,length)
        tube(target,name,[transform(a.xyz),transform(b.xyz)],radius,(gray,)*3,step=.14,sides=6)
        bonds.append(dict(serials=[a.serial,b.serial],distanceAngstrom=length,type=kind));rendered.update((a.serial,b.serial))
    def backbone(target):
        for i,seg in enumerate(segments):
            if len(seg)>1:tube(target,'segment_'+str(i),catmull([transform(a.xyz) for a in seg],8),max(.065,.40*scale),(.88,)*3,step=.11,sides=8)
            else:sphere(target,'isolated_CA',transform(seg[0].xyz),.08,.88)
    group(mesh,'backbone_A','backbone',backbone,chain='A',residueCount=len(cas))
    def sidechains(target):
        for rk,atoms in residues.items():
            if rk in ss_residues:continue
            full=rk in complete_residues
            pairs=SIDECHAINS[rk[3]].split() if full else ['CA-CB']
            for pair in pairs:
                a,b=pair.split('-')
                if a in atoms and b in atoms:bond(target,atoms[a],atoms[b],f'{rk[1]}_{pair}',gray=.61 if full else .33,radius=.027 if full else .020)
            if full:
                for a in atoms.values():
                    if a.atom in ('N','CA','C','O','OXT'):continue
                    sphere(target,a.label,transform(a.xyz),.052,.66 if a.element in ('N','O','S') else .49);rendered.add(a.serial)
    group(mesh,'sidechains_A','sidechain',sidechains,chain='A',completeResidues=[list(k) for k in sorted(complete_residues-ss_residues)])
    if disulfides:
        def bridges(target):
            for j,(a,b) in enumerate(disulfides):
                bond(target,a,b,f'SS_{j}',gray=.95,radius=.043,kind='disulfide')
                for sulfur in (a,b):
                    atoms=residues[residue_key(sulfur)]
                    for first,last in [('CA','CB'),('CB','SG')]:bond(target,atoms[first],atoms[last],f'SS_{j}_{sulfur.number}_{first}',gray=.82,radius=.030)
                    sphere(target,sulfur.label,transform(sulfur.xyz),.085,.95,subdivisions=1)
        group(mesh,'disulfides','disulfide',bridges,bridges=[[a.number,b.number] for a,b in disulfides])
    for rk,atoms in ligand_residues.items():
        category='cofactor' if rk[3]=='HEM' else 'ligand';name=f'{rk[3]}_{rk[0]}{rk[1]}'
        def ligand(target):
            serials={a.serial for a in atoms}
            for a in atoms:
                if a.element not in METALS:sphere(target,a.label,transform(a.xyz),.066,.90 if category=='cofactor' else .76)
            for first,last in sorted(conect):
                if first not in serials or last not in serials:continue
                a,b=by_serial[first],by_serial[last]
                if a.element in METALS or b.element in METALS:continue
                bond(target,a,b,f'{first}_{last}',gray=.90 if category=='cofactor' else .73,radius=.035,kind='deposited-ligand-CONECT')
            for a,b in links:
                if a.element not in METALS and b.element not in METALS and ((a.serial in serials) != (b.serial in serials)):
                    bond(target,a,b,'LINK_'+str(a.serial),gray=.85,radius=.033,kind='deposited-covalent-LINK')
        group(mesh,name,category,ligand,residue=list(rk),sourceSerials=[a.serial for a in atoms])
    metals=[a for a in ligands if a.element in METALS]
    if metals:
        group(mesh,'metal_sites','ion',lambda target:[sphere(target,a.label,transform(a.xyz),.15,.98,subdivisions=1) for a in metals],sourceSerials=[a.serial for a in metals])
    water_ranges=[]
    coordinated={a.serial for pair in links for a in pair if a.residue=='HOH'}
    def make_waters(target):
        for a in waters:
            sphere(target,a.label,transform(a.xyz),.068,.49,subdivisions=1)
            part=target.parts[-1];water_ranges.append(dict(start=part['start'],count=part['count'],sourceSerial=a.serial,position=transform(a.xyz),coordinated=a.serial in coordinated))
    if waters:
        group(mesh,'crystal_waters','water',make_waters,oxygenCount=len(waters),pointSize=.88)
        offset=mesh.parts[-1]['start'];meta['motion']['waterSites']=[dict(site,start=site['start']+offset) for site in water_ranges]
    coordination={tuple(sorted((a.serial,b.serial))) for a,b in links if a.element in METALS or b.element in METALS}
    for a,b in conect:
        if (by_serial[a].element in METALS or by_serial[b].element in METALS) and math.dist(by_serial[a].xyz,by_serial[b].xyz)<3.0:coordination.add((a,b))
    if coordination:
        def connectors(target):
            for j,(a,b) in enumerate(sorted(coordination)):
                p,q=transform(by_serial[a].xyz),transform(by_serial[b].xyz)
                for i in range(3):
                    points=[tuple(p[k]+(q[k]-p[k])*v for k in range(3)) for v in ((i+.12)/3,(i+.67)/3)]
                    tube(target,f'contact{j}_{i}',points,.020,(.75,)*3,step=.10,sides=6)
        group(mesh,'metal_contacts','coordination',connectors,source='PDB LINK/CONECT, identity coordinates only')
    def mark(name,atom,category=None,part=None):
        item=dict(name=name,position=transform(atom.xyz))
        if category:item['category']=category
        if part:item['partName']=part
        mesh.landmarks.append(item)
    if 'myoglobin' in key:
        mark('Globin fold',max(cas,key=lambda a:transform(a.xyz)[1]),part='backbone_A')
        mark('Heme iron',next(a for a in metals if a.element=='FE'),category='ion')
        mark('Proximal His93',next(a for a in protein if a.number==93 and a.atom=='NE2'),category='sidechain')
        if key=='whale-myoglobin':mark('Bound oxygen · O2',next(a for a in ligands if a.residue=='OXY'),category='ligand')
        else:mark('Axial crystal water',next(a for a in waters if a.serial in coordinated),category='water')
    elif key=='rvfv-nucleoprotein':
        mark('N-terminal helical region',cas[20],part='backbone_A');mark('C-terminal helical region',cas[-30],part='backbone_A')
        mark('Crystal glycerol',next(a for a in ligands if a.residue=='GOL'),category='ligand')
        mark('Ordered water · oxygen',min(waters,key=lambda a:a.bFactor),category='water')
    else:
        mark('Gn ectodomain fold',max(cas,key=lambda a:transform(a.xyz)[1]),part='backbone_A')
        mark('NAG · deposited glycan',next(a for a in ligands if a.residue=='NAG' and a.atom=='C1'),category='ligand')
        mark('Disulfide bridge',disulfides[0][0],category='disulfide')
        mark('Ordered water · oxygen',min(waters,key=lambda a:a.bFactor),category='water')
    meta['molecule']['includedLigands']=[dict(residue=list(k),heavyAtoms=len(v),minimumProteinDistanceAngstrom=min(math.dist(a.xyz,b.xyz) for a in v for b in protein)) for k,v in ligand_residues.items()]
    meta['molecule']['disulfideCount']=len(disulfides);meta['molecule']['metalCount']=len(metals)
    meta['molecule']['visibleSidechainResidueCount']=len(complete_residues)
    manifest=dict(pdb=spec['pdb'],sourceURL=f"https://files.rcsb.org/download/{spec['pdb']}.pdb",selection=meta['molecule'],conformerChoices=choices,
        proteinAtoms=[dict(asdict(a),viewerPosition=transform(a.xyz),renderedAsSidechain=a.serial in rendered) for a in protein],
        contextAtoms=[dict(asdict(a),viewerPosition=transform(a.xyz)) for a in ligands+waters],
        covalentBonds=bonds,coordinationContacts=[dict(serials=[a,b],distanceAngstrom=math.dist(by_serial[a].xyz,by_serial[b].xyz)) for a,b in sorted(coordination)],
        waterNearestPolarContacts=[dict(waterSerial=a.serial,nearestSerial=b.serial,distanceAngstrom=d) for a,b,d in water_candidates],
        generatedHydrogens=False,generatedSymmetryCopies=False)
    (out/'source/selection.json').write_text(json.dumps(manifest,indent=2)+'\n')
    assert len(mesh.landmarks)==4 and all(r==g==b for r,g,b in mesh.colors)
    result=mesh.export();print(key,'residues',len(cas),'water O',len(waters),'ligands',list(ligand_residues),'gaps',gaps,flush=True)
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('models',nargs='*',choices=list(SPECS));args=parser.parse_args()
    for key in args.models or SPECS:build(key)
