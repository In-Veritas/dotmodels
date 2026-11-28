Protein Dotmodels — LinkedIn walkthrough
Created 28 November 2026 for Gabriel Vérité.

DELIVERABLE
protein-viewer-linkedin-1080p60.mp4
36 seconds, 1920 x 1080, 60 fps, H.264, yuv420p, fast-start MP4.
Silent, with English captions. No upload or publication to LinkedIn.
poster.png is a still from the interaction demonstration.

SEQUENCE
00:00–00:09  White dot reveal, followed by component colors.
00:09–00:13  Select the heme and smoothly zoom in.
00:13–00:19  Inspect the deposited HIS 93 NE2 / heme Fe connection (2.06 Å).
00:19–00:23  Inspect a water contact candidate derived from distance (2.47 Å).
00:23–00:28  Pull back and hide the 186 deposited solvent waters.
00:28–00:31  Hide and restore ligands and cofactors.
00:31–00:36  Rotate the filtered structure and closing title.

SCIENTIFIC CONTEXT
The actual new browser viewer loads the bundled PDB entry 1A6M, oxy-myoglobin
from sperm whale. It contains 1,445 heavy atoms in the selected coordinate
model. Hiding the waters leaves 1,259 atoms; hiding ligands removes 55 more.
Water molecules are the resolved waters in the coordinate file, not a simulated
bulk solvent. A short N/O contact is explicitly labeled as a distance-derived
candidate, rather than evidence of a proven hydrogen bond. The metal connection
is taken from deposited mmCIF struct_conn data. Camera rotation is not molecular
dynamics. Original deposited coordinates are preserved.
PDB source: https://www.rcsb.org/structure/1A6M

CAPTURE AND VERIFICATION
This is a deterministic recording of the real WebGL renderer and DOM interface,
not an invented UI. All filters and contact selections use the application.
Recording-only hooks control the clock/camera, adjust the layout for 1080p,
and add chapter captions and click cues. The application files are unchanged.
Every video frame is separately rendered at a 1/60-second timeline step.
verification.json checks filtering, selected interactions, WebGL errors and
unchanged source hashes. video-metadata.json records the encoded stream.
The numbered PNGs are inspection frames at the important transitions.

REPRODUCE FROM /home/veritas/dotmodels
node tools/export-protein-viewer-video.cjs
node tools/export-protein-viewer-video.cjs --preview

Requirements: Node.js, Playwright Chromium and ffmpeg/ffprobe.
The protein viewer must be served over HTTP. Defaults:
PROTEIN_SOURCE=/home/veritas/protein-dotmodels
PROTEIN_URL=http://127.0.0.1:8082/
PLAYWRIGHT_MODULE can override the local Playwright installation path.
The output directory is exports/linkedin-viewer/.
