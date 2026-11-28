# Dotmodels

Interactive animals and molecular illustrations, built from fine points and
rendered with WebGL. The collection explores shape, anatomy and motion: whales,
fish, corals and proteins, with a gradual reveal and concise anatomical labels.

Open `index.html` in a browser. The animal collection works directly from disk;
no build, package installation or remote assets are required. Drag to rotate,
scroll to zoom, and use the model selector to explore the collection.

- `index.html` / `collection.html`: the animated collection.
- `whales.html`: the original three whale models.
- `swim.html`: the swimming study.
- `cover.html`: LinkedIn cover compositions.
- `tools/`: geometry generation, verification and media exports.

Models and swimming are artistic interpretations informed by references, not
scans or physical simulations. The fixed protein illustrations in this collection
are separate from the generic [Protein Dotmodels viewer](https://github.com/In-Veritas/protein-dotmodels),
which reads PDB/mmCIF structures and inspects molecular contacts in the browser.

These experiments grew out of the point-rendered ocean scenes in
[Skadi](https://github.com/In-Veritas/Skadi), a terminal based on Ghostty.

See [README.txt](README.txt) for commands and formats, and [agents.md](agents.md)
for the project's development history, anatomy decisions and verification notes.
Large generated videos remain local exports; the capture scripts and small
previews are included so they can be reproduced.
