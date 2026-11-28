PROTEIN DOTMODELS — CLEAN LINKEDIN FILM v03

protein-viewer-linkedin-square60.mp4
30 seconds · 1080 × 1080 · 60 fps · H.264/yuv420p · silent
1,800 real WebGL frames; complete ffmpeg decode and stream checks passed.

This version replaces the panel-heavy v02 as the current social video.
Only the molecule, short typewriter feature captions, a small experimental
identifier and brief contact labels are visible. The application itself keeps
all its controls; hiding panels is a recording-only change.

Sequence:
  0.0  White point reveal, then a component color wave — 1EVE.
  3.6  Filtering molecules: hide 396 deposited waters, hide/restore ligands.
  7.0  Explore the donepezil pocket with a smooth camera move.
 10.0  Showing interactions: aromatic contacts to TRP84 and TRP279.
 14.8  A ligand–water H-bond candidate.
 17.4  Per-residue B-factor colors on the point surface, with a grey trace.
 21.0  Backbone representation.
 24.0  1D3Z solution NMR: coordinate models 1, 5 and 10.
 28.0  Protein dotmodels.

Scientific context:
1EVE is acetylcholinesterase/donepezil from Tetronarce californica, determined
by X-ray diffraction at 2.50 Å. Depositor Rwork 0.188, Rfree 0.228.
The π contacts are geometry-derived candidates using aromatic bonds from the
mmCIF chemical-component data, complete rings, centroids, plane angles and
offsets. Ring-center distances are 3.88168 Å (TRP84) and 4.11551 Å (TRP279).
The ligand–water contact is 2.68207 Å and distance-derived, not a confirmed
hydrogen bond. B-factors represent displacement/disorder, not calculated RMSF.
1D3Z is the 10-conformer solution-NMR ensemble of human ubiquitin. Switching
conformers and rotating the camera is not a molecular-dynamics trajectory.
Pocket proximity alone does not prove that a water or ion is catalytic.

Sources:
https://www.rcsb.org/structure/1EVE
https://www.rcsb.org/structure/1D3Z
https://github.com/pharmai/plip/blob/master/plip/basic/config.py
(The thresholds were informed by PLIP; this application does not run PLIP.)

Reproduce from this repository:
PROTEIN_SOURCE=/path/to/protein-dotmodels PROTEIN_URL=http://127.0.0.1:8082/ node tools/export-protein-viewer-v03.cjs
Add --preview to capture the storyboard first. Requires Playwright and ffmpeg.
The exported MP4 is a local deliverable, not tracked in Git. Source hashes,
filter counts, selected contacts and model IDs are saved in verification.json.
