# Model drop folder

Drop `.glb`, `.gltf`, `.fbx` or `.obj` files in here. They appear in the editor's model
palette the next time it refreshes, and can be dragged into the world from there.

Put a model's textures beside it, or in a folder next to it. `.obj` files that reference an
`.mtl` sidecar pick it up automatically when it sits alongside them under the same base
name. A model that arrives with textures missing still loads — the palette says so plainly
rather than rendering it silently untextured, and you can reassign maps per material slot
from the inspector once it is placed.

## What happens to a model on drop

It is normalised on load, which is the step that catches people out: scaled to real-world
metres, rotated Y-up, and re-origined to the base centre. Every free asset pack uses
different units and a different idea of which way is up, so a model that arrives 100×
too large reads as a bug in the editor rather than a property of the file.

## What is tracked here, and what is not

The packaged runtime folders — `block/`, `block-facades*/`, `facade-src/`, `meshy/` and
`generated/` — **are** committed: they are what the game serves, and a fresh clone that
renders an empty city is worse than the git objects. The raw download folders
`meshy-raw/` and `facade-raw/` are gitignored, because they are ~70 MB and re-fetchable
from the task ids in `scripts/meshy/ledger.jsonl`.

**Nothing here has an `AssetProvenance` record**, tracked or not, so the licence gate
described in `CITY-PIPELINE.md` does not run on it. This is still the local half of the
editor. Anything that is ever going to be published, shared, or baked into a tile needs to
go through the real intake path first — licence declaration, optimisation, budget assertion
and a thumbnail — and that path does not exist yet.

## `generated/`

Where `/api/texture` writes the images it draws for a building — see §4a of
`docs/ARCHITECTURE.md`. They are 1024×1024 webp base-colour maps and nothing else, they are
named from the prompt by the server rather than by the caller, and they show up in every
material slot's texture picker like any other dropped file. An authored texture is source,
so they are committed; the _assignment_ of one to a building is not, and lives in
`localStorage` (`material-storage.ts`).

## Budget

Files here are served straight from disk by the dev server and are **not** copied into
`dist/`, so they do not count against the 8 MB bundle gate. They do count against frame
time and the material budget once placed, which the F3 overlay reports on its own row for
editor-imported materials.
