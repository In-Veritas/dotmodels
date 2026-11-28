PROTEIN DOTMODELS — LINKEDIN DEMO v02

protein-viewer-linkedin-1080p60.mp4
34 seconds · 1920 × 1080 · 60 fps · H.264/yuv420p · silent · 55.3 MB
Validated: 2,040 frames and complete ffmpeg decode with zero errors.

Real WebGL and DOM capture of the generic browser viewer. Recording-only
clock/camera/reveal timing and chapter captions. No modified atom coordinates.
1EVE: acetylcholinesterase with donepezil; X-ray diffraction, 2.50 Å; depositor
Rwork 0.188 / Rfree 0.228. Aromatic ring-centroid contacts TRP84/E20 3.88168 Å
and TRP279/E20 4.11551 Å. They are geometry-derived candidates using CCD
aromatic flags, angle and offset tests, not a PLIP result. Hydrogen/salt
contacts are distance candidates; the disulfide shown is deposited.
396 resolved water molecules can be hidden; these are not simulated bulk solvent.
1D3Z: solution NMR, 10 deposited conformers; selects models 1, 5 and 10.
Camera orbit and conformer selection are not a molecular-dynamics trajectory.

Sources:
https://www.rcsb.org/structure/1EVE
https://www.rcsb.org/structure/1D3Z
https://github.com/pharmai/plip/blob/master/plip/basic/config.py

Reproduce from dotmodels:
PROTEIN_SOURCE=/path/to/viewer PROTEIN_URL=http://127.0.0.1:8082/ node tools/export-protein-viewer-v02.cjs
Add --preview for the storyboard. Requires local Playwright and ffmpeg.
Source hashes and states are in verification.json. A later viewer revision adds
B-factor colors, a grey backbone trace and a pocket filter; these extra controls
were added after this video capture. The older myoglobin video is preserved.
