DOTMODELS — REVISION 29
======================
Open index.html in Zen Browser: all seventeen models share one inspector.
collection.html opens the same library. Both work directly from disk.
A six-second wave reveals each model while it moves, with temporary edges
and up to four anatomical or molecular labels. Animals finish rendering first,
then show one anatomical label at a time: typing, a reading pause, erasure and
a slow fade. Hover repeats the sequence; dragging hides it. Scientific and common names
appear after the wave. Swimming animals are white/gray on black. After the reveal, proteins gradually gain
component colors, followed by paired animated labels. Corals gain their own
pigments by a slower local bloom along branches and tentacles.

Replay wave repeats the entrance. Pause motion stops the pose; Inspect the
cycle selects a phase and shows the full model. Show all completes the wave.
Pike keeps steady cruise with a brief forward feeding burst every 15.5 seconds; the first attack starts after 8.2 seconds. The Darwin clownfish pair exchanges
places with short independent bursts. Anatomical labels can be hidden.
collection-render.html?species=<id> shows any model without the inspector.

EUPHYLLIA COMPARISON
Open euphyllia-study.html for eight live Dragon Soul form studies.
01–05 compare branching angles, colony density and larger heads; 06–08 have
a single branch/head with 64, 96 and 128 longer, more detailed tentacles.
Select Skeleton to compare the branches, or inspect color and motion from
three views. Drag/zoom and a 24-second phase slider are available.
The selected Full dome (05) now supplies the Home model, with longer tentacles,
stronger flow, pale turquoise tips and a short attached lateral bud. Heads
now form irregular clusters at varied heights with subtle expansion differences. The eight original
comparison assets remain available as references.
ZeroTier: http://10.147.19.205:8080/euphyllia-study.html
Reproduction, measurements and checks: docs/euphyllia-studies.txt.

whales.html preserves the static viewer for the original three whales.
render.html and cover.html preserve their standalone scene and cover exports.
The 02 · Medium level remains. Blue was refined at the user’s request in revision 25; the right/humpback geometries are unchanged.

SWIMMING STUDY
Open swim.html for the experimental cruising animations of all three whales.
Pause or play, scrub the stroke and adjust playback speed. The main viewer
links to it as Swimming study. It uses the current retained meshes and still
supports orbit, zoom, faces, edges and PNG capture. PLY/GLB remain rest poses.
See docs/swimming.txt for movement choices, primary sources and limitations.
The user approved swimming for In:Veritas. This separate study now has
more active pectorals for the southern right whale and humpback (revision 15).

NEW MODELS AND MOTION
Open index.html (or collection.html) for seventeen point studies in one viewer: vaquita, orca,
blue/right/humpback whales, an emperor group (three juveniles + one adult), northern pike,
a Darwin clownfish pair, insulin and four additional proteins, a whale shark,
Euphyllia glabrescens, Corallium rubrum and pulsing Xenia umbellata
Each has motion, phase/speed controls, orbit, faces/edges, PNG and JSON export.
collection-render.html shows the same scene without the inspector; use
?species=blue, right, humpback, vaquita, orca, emperor-family, pike,
clownfish-darwin-pair, insulin, human-myoglobin, whale-myoglobin,
rvfv-nucleoprotein, hantaan-gn, whale-shark, euphyllia-glabrescens, corallium-rubrum or pumping-xenia. Both pages work offline in Zen, directly from disk.
Insulin uses PDB 1MSO chains A+B, side chains, three disulfide links, zinc
and 29 nearby crystal waters. It rotates with subtle molecular fluctuations;
these are illustrative motions rather than a calculated MD trajectory.
Animals are anatomical art studies with articulated motion.
The original whale inspector is preserved. The personal site receives verified
copies of the same collection and motion helpers.
See docs/new-collection.txt for sources, files and checks.

MONOCHROME DISPLAY
Initial reveals use white/gray tones on black, including the wave,
anatomical labels, specimen lettering and interface. Original whale model
files retain their approved geometry; their shader uses neutral luminance.
Swimming animal/protein exports store neutral RGB values directly. Proteins
and corals gain their own colors after the initial reveal.
Insulin has controls for molecular fluctuations, side chains, crystal waters,
and zinc/coordination. Layer selection affects points, faces and occlusion.
Source selections and limits: docs/insulin-detail.txt.

LINKEDIN COLLECTION COVERS
Open exports/linkedin-collection/index.html for the complete gallery: one cover
per current model and four multi-model compositions, each in 1584 x 396 and
3168 x 792. These are direct geometry renders with room for the profile photo.

ORIGINAL WHALE COVER EDITOR
Open cover.html to preview the panoramic composition, select a species,
replay the wave or save a finished PNG. The export is always 1584 x 396 px,
even on a small screen or a high-DPI display. Saving during the wave finishes
the reveal before exporting. Upload the PNG as your personal profile cover.

Ready-to-upload images are in exports/linkedin/:
  dotmodels-linkedin-blue-1584x396.png
  dotmodels-linkedin-right-1584x396.png
  dotmodels-linkedin-humpback-1584x396.png

The cover leaves the left side empty for the profile photo. It retains the
Latin scientific name in an italic serif and the English common name in a
monospace font. Anatomical callouts are omitted in this composition. Camera
fitting includes every vertex so the flippers and tail stay inside the frame.
The retained geometry and the regular viewer/scene remain available.

LinkedIn recommends JPG/PNG, under 8 MB, at 1584 x 396 px for personal profiles:
https://www.linkedin.com/help/linkedin/answer/a568217
Checked 13 November 2026. LinkedIn can crop the cover differently across screens.

RETAINED COLLECTION
Only 02 · Medium (spaced-2), with target spacing 0.1000 for blue and
0.1250 for right/humpback in normalized units:
  Blue whale            Balaenoptera musculus      3,546 vertices
  Southern right whale  Eubalaena australis        3,996 vertices
  Humpback whale        Megaptera novaeangliae     3,305 vertices
Versions 02.5 and 03 were removed. The approved anatomical functions remain; blue has finer sampling and
more expressive swimming in revision 25. See docs/blue-refinement.txt. The generator only produces the retained level.

Every point is a surface vertex. Faces, edges, normals and occlusion use
those same vertices. Each eye is a single point, 65% larger and slightly
brighter. Sampling uses surface arc length and tangential relaxation,
without extra dense bands on the head. The collection and inspection views
are in docs/espacamentos.html; anatomical sources are in docs/referencias.html.

CONTROLS AND EXPORTS
  Drag: rotate. Scroll: zoom. Shift + drag: pan.
  Arrow keys: rotate. + / -: zoom. R: reset camera.
  Keep edges: retain the connections after the wave.
  Inspect faces: inspect the volume of the same point mesh.
  Anatomical landmarks: show or hide the synchronized labels.
  Show internal points: disable far-side occlusion.
  Save this view: export the current canvas as PNG, including species
    lettering and a paused wave.
  PLY / GLB: complete geometry in meters, without embedded animation.
Reference lengths: blue whale 27 m, southern right whale 16 m, humpback 15 m.
These are artistic interpretations, not scans of individual animals.
Components are closed, but their roots intersect the body; they are not
boolean-unioned for 3D printing.

FILES
  index.html / viewer.js / style.css   Offline viewer and wave reveal.
  render.html                         Scene alone, without viewer controls.
  cover.html / cover.js / cover.css    LinkedIn cover preview and PNG download.
  exports/linkedin/                   Three PNG covers ready to upload.
  scene-lettering.js                  Scientific/common names drawn into WebGL.
  content.en.js                       Shared English species and landmark text.
  models/variants/spaced-2/            JS, JSON, PLY and GLB for three species.
  models/variants/catalog.json        Retained mesh catalog.
  previews/reveal/                    Frames at 0, 1.5, 3, 4.5 and 6 seconds.
  previews/spacing/                   Complete models, gallery and interface.
  previews/anatomy/                   Approved anatomical inspection views.
  tools/                             Geometry, sampling and generators.
  tests/                             Geometry, exports, reveal and browser QA.

REGENERATE AND CHECK
  python3 tools/build_variants.py      Only when geometry regeneration is needed.
  python3 tools/build_gallery.py
  python3 tests/check_spacing.py
  python3 tests/check_anatomy.py
  python3 tests/check_distribution.py
  node tests/check_spacing_browser.cjs
  node tests/check_zen_browser.cjs
  node tests/check_spacing_browser.cjs --covers-only   Check/export covers only.
Add --anatomy to the Chromium test to refresh anatomical previews.
Python uses only the standard library. Chromium uses Playwright (optional
PLAYWRIGHT_MODULE). Zen uses Node 22+ and WebDriver BiDi with an isolated
temporary profile (optional ZEN_BINARY). Both tests open the page by file://.

The reveal adapts introWaterVisibility from ../Mary/extras/mary/overrides/
shaders/ocean-dots.glsl. It advances continuously across 24 px columns with
a vertical stagger. Points and label stems use a smooth 500 ms fade. Names
appear in discrete typing steps at full opacity, sharing the same pause and
replay clock. The full name width is reserved to keep the stems stable. Edge
brightness is evaluated continuously along each line. Reveal order stays
fixed during each pass, including while rotating or resizing the view.
Points and surfaces use separate shader programs for Gecko compatibility.
The lettering uses local system fonts and a transparent texture, updated
only when characters or size change. It shares the mesh reveal clock and
reserves space below the animal. render.html uses the same scene engine
without constructing hidden viewer controls. The scene API remains available
through window.dotmodels (select, replay, finishReveal, render, state).
The Mary repository is unchanged.

Revision 17: one main viewer, six-second wave while moving, names after the
wave, and no more than four anatomical/molecular labels. Anteater removed at
the user’s request. Pike offers Cruise / Predatory dart; Darwin pair exchanges
places with independent short bursts. The static whales remain in whales.html.

REVISION 18
Orca rebuilt, clownfish fins/stripes refined, emperor group animated together,
and pike cruise/burst sequence now default. Four experimental proteins added:
human myoglobin (deposited K45R/C110A variant), sperm-whale myoglobin,
RVFV nucleoprotein N and Hantaan Gn ectodomain. These are selected observed
structures, with illustrative motion and four labels per model.
See docs/protein-collection.txt and docs/fish-school-motion.txt.
Additional checks: tests/check_fish_groups.cjs, check_orca_clown_geometry.py,
check_protein_collection.py, check_protein_motion.cjs, check_collection_zen.cjs.

REVISION 19
Pike keeps the original Steady cruise pose/camera and adds only a short forward
burst and mouth opening. The clownfish pair exchanges slowly in a moving frame;
head direction, tail strokes and world-space water now share its velocity.
Proteins gain component colors after the initial reveal, in a broad diagonal
4.4-second pass. Labels follow animated points, type and erase in pairs like
the LinkedIn video. Pause/replay/reduced motion apply to the whole presentation.
Animal palettes and all geometry remain unchanged.

Revision 20: vaquita exposed dorsal reduced 12%; pike keeps steady cruise with
more lateral propulsion and a clearer feeding gape; Darwin pair circles again
with stronger body strokes. Protein components acquire color over 7.2 seconds,
with short nearby callouts. See docs/refinement-r20.txt. The personal site adds
unclipped zoom behind its transparent masthead and names close to the models.

Revisão 21: orca com anatomia refinada para a escala maior; demais modelos e rigs
preservados. No site In:Veritas, nomes de animais abrem a Wikipedia e códigos
PDB abrem a estrutura fonte. Referências: docs/references-r21.txt.

MARINE ADDITIONS — REVISION 22
The whale shark has a broad terminal mouth, five gill slits per side, paired
fins and a vertical heterocercal tail with lateral swimming. Euphyllia uses
long fluorescent green tentacles with lagged water-driven bending. Corallium
has rigid red branches and small white octocoral polyps. Their pigments spread
through local anatomy after the point wave, independently of the protein scan.
The pike now expands its mouth cavity in staggered stages during capture.
See docs/pike-feeding-r22.txt, docs/whale-shark.txt and docs/coral-motion.txt.

REFINED WATER AND BEHAVIOUR — REVISION23
Coral tentacles/polyps bend independently in variable currents. Whale shark
feeding opens a true oral cavity and its white spots are clearer. Emperor
juveniles weave around the adult with neighbour steering; pike capture has
a softer local expansion. Ocellaris labels now identify fins and a body bar.
See docs/behavior-r23.txt for implementation, references and limitations.

REVISION 24 / SITE 18
Juvenile emperor dots are more openly spaced; approved swimming is unchanged.
Whale-shark fins and body respond more clearly during mouth opening. Dragon
Soul torch coral has five heads and longer tentacles; red coral has eighteen
branches. Colour reveals and independent currents remain. See docs/ and the
latest refinement previews for sources, measurements and verification.

REVISION 25
Seventeen models, including Xenia umbellata with 25 slowly pulsing crowns.
Dragon Soul torch coral has a stronger skeleton, clusters of seven and five
adults, varied corallites and a lateral bud. Red coral retains the smaller
18-branch/29-polyp form. Protein UniProt/PDB IDs are typed in subtitles.
The site draws random models without repetition and has full-screen water.
See docs/home-collection-r25.txt and docs/xenia-motion.txt.

ZEROTIER ACCESS
Dotmodels: http://10.147.19.205:8080/
In:Veritas: http://10.147.19.205:8081/
The second network uses 172.22.140.16 on the same ports.
See docs/zerotier-serving.txt for the background service and restart command.
