DOTMODELS — LINKEDIN PROFILE COVERS

Open index.html locally to browse 21 covers and download PNGs.
17 individuals and four compositions are produced by the complete export.
Upload size: 1584 x 396. Directly rendered 2x masters: 3168 x 792.
All PNGs are smaller than 8 MB. Official LinkedIn guidance checked 2026-11-25:
https://www.linkedin.com/help/linkedin/answer/a568217

The empty lower-left region is a conservative composition choice, not a fixed
LinkedIn crop guarantee. Preview the selected cover on your profile. The gallery
provides an approximate profile-photo overlay; it is never baked into PNGs.
No promotional text, logos, decorative point clouds or AI-generated imagery.

These are the project's actual surface-vertex dot models, including their
approved pigment, size and triangle arrays. Existing swimming/illustrative
molecular/coral rigs supply fixed poses; these are not physical simulations.
Every point participates in the real indexed occluding surface. The fixture
uses separate surface-depth and point-sprite programs, with the original light
formula and neutral/blue animal tints. Protein component colors come from the
existing presentation palette; coral color comes from its own asset. The 2x
masters are new geometry renders, not resized PNGs or square image cutouts.

Compositions are artistic comparisons at independent scales, not a claim of
natural co-occurrence or parental behaviour. Protein sources and variants are
listed in the gallery; full deposited-structure metadata is in each snapshot.

Reproduce from the project root (requires Node and Playwright Chromium):
  node tools/export_linkedin_collection.cjs
Use PLAYWRIGHT_MODULE to select an installed Playwright package. This copies
current model/helper snapshots into source/, then renders all covers.
  node tools/export_linkedin_collection.cjs --reuse-source
The latter preserves archived input assets/helpers; their SHA-256 hashes are
checked. Layouts live in tools/linkedin-collection/catalog.cjs. The rendering
implementation lives in tools/linkedin-collection/renderer.js.
  node tools/export_linkedin_collection.cjs --prepare-only
This prepares snapshots without launching a browser.
  python3 tests/check_linkedin_collection.py
The offline verifier checks all images, dimensions, hashes, safe area,
nonempty output, geometry provenance and the complete 17+4 coverage.

manifest.json records cameras, rig times, point sizes, sources and pixels.
Existing exports/linkedin/ and exports/linkedin-protein/ are untouched.
No publishing or account access is performed.
