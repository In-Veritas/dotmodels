#!/usr/bin/env python3
"""Offline cover verification: completeness, PNG pixels, hashes and provenance."""
from pathlib import Path
import hashlib
import json
import sys
from PIL import Image, ImageChops, ImageStat

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'exports/linkedin-collection'
EXPECTED={'blue','right','humpback','vaquita','orca','emperor-family','pike',
    'clownfish-darwin-pair','insulin','human-myoglobin','whale-myoglobin',
    'rvfv-nucleoprotein','hantaan-gn','whale-shark','euphyllia-glabrescens',
    'corallium-rubrum','pumping-xenia'}
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()

def main():
    manifest=json.loads((OUT/'manifest.json').read_text())
    covers=manifest['covers']
    singles=[c for c in covers if c['kind']=='individual']
    multi=[c for c in covers if c['kind']=='composition']
    partial='--partial' in sys.argv
    if partial:
        assert singles and {c['items'][0]['id'] for c in singles}<=EXPECTED
    else:
        assert len(singles)==17 and len(multi)==4
        assert {c['items'][0]['id'] for c in singles}==EXPECTED
    assert all(len(c['items'])>=3 for c in multi)
    assert manifest['errors']==[] and manifest['renderer']['depthControl']['different']
    report=[]
    for source in manifest['sourceSnapshots']:
        assert sha(OUT/source['snapshot'])==source['sha256'],source['snapshot']
    for cover in covers:
        assert len(cover['files'])==2
        for record in cover['files']:
            p=OUT/record['file']
            assert sha(p)==record['sha256'] and p.stat().st_size==record['bytes']
            assert p.stat().st_size<8_000_000
            with Image.open(p) as src:
                assert src.format=='PNG'
                assert src.size in [(1584,396),(3168,792)]
                assert src.size==(record['width'],record['height'])
                image=src.convert('RGB');scale=src.width//1584
                background=image.getpixel((0,0))
                diff=ImageChops.difference(image,Image.new('RGB',image.size,background))
                box=diff.getbbox();assert box and box[0]>12*scale and box[1]>8*scale
                assert box[2]<src.width-12*scale and box[3]<src.height-8*scale
                safe=diff.crop((0,160*scale,300*scale,src.height))
                assert not safe.getbbox(),record['file']+' profile overlap'
                assert max(ImageStat.Stat(image).stddev)>3,record['file']+' empty contrast'
            assert record['pixels']['webglError']==0 and record['pixels']['visible']>300
            report.append({'file':record['file'],'size':record['bytes'],'bounds':box})
    html=(OUT/'index.html').read_text()
    for cover in covers:
        for file in cover['files']:assert file['file'] in html
    if not partial:
        sheet=manifest['contactSheet'];assert sheet['covers']==[c['id'] for c in covers]
        assert sha(OUT/sheet['file'])==sheet['sha256'] and sheet['file'] in html
        with Image.open(OUT/sheet['file']) as image:assert image.size==(sheet['width'],sheet['height'])
        assert manifest['galleryValidation']['downloadLinks']==42
        assert manifest['galleryValidation']['filters'] and manifest['galleryValidation']['noHorizontalOverflow']
    result={'passed':True,'partial':partial,'individuals':len(singles),'compositions':len(multi),'pngs':len(report),
            'sourceSnapshotsVerified':len(manifest['sourceSnapshots']),'files':report}
    (OUT/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({k:v for k,v in result.items() if k!='files'},indent=2))

if __name__=='__main__':main()
