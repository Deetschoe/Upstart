# GrandFun — Architecture

GrandFun is a browser-native San Francisco social life-sim. GrandEngine is GrandFun's
browser runtime layer, built **on top of Three.js**.

This document describes the repository as it exists: package ownership, which package may
depend on which, the coordinate rules every package obeys, how a tile's final contents are
composed, and what is deliberately not built yet.

The prose plans (`README.md`, `ENGINE.md`, `CITY-PIPELINE.md`, `GAME.md`, `ROADMAP.md`)
live in `~/Documents/Games/GrandFun/`. Nothing in this repository is a plan; nothing in
that repository is code.

---

## 1. Packages and ownership

| Package               | Owner          | Owns                                                                                                                                                |
| --------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared`     | **Shared**     | Cross-package contracts: coordinates, IDs, tile manifest, deltas, net snapshot, provenance                                                          |
| `packages/engine`     | Claude Code    | GrandEngine: the Three.js-based runtime — scene graph, streaming, camera, input, debug overlay                                                      |
| `packages/game`       | **Unassigned** | Game systems: player state, driving, activities, progression, NPC behaviour                                                                         |
| `packages/net`        | Codex #2       | Wire encoding/decoding, client transport, interpolation                                                                                             |
| `packages/editor`     | Claude Code    | In-browser city editor; produces edit deltas                                                                                                        |
| `packages/rules`      | Codex #1       | Deterministic rule layer applied on top of generated geometry                                                                                       |
| `pipeline/`           | Codex #1       | Offline OSM/DataSF → tile baking                                                                                                                    |
| `server/`             | Codex #2       | Economy API, position relay, weather poll, geocoding                                                                                                |
| `src/` + `index.html` | Shared         | The client shell — the single Vite entry point that CI builds and measures                                                                          |
| `desktop/`            | Claude Code    | Tauri wrapper: a native window onto the deployed site. Rust and config only — no TypeScript, no `@grandfun/*` import, nothing in the browser bundle |

`packages/shared` is owned by nobody and changed by everybody, which is exactly why it is
the one package with a version number, a full test suite, and a review requirement.

> **`packages/game` has no owner.** The agent-assignment table in `ROADMAP.md` covers
> engine, editor, pipeline, rules, web, server and QA, but never names an owner for game
> systems. This is a real gap, not an oversight in this scaffold. See §6.

### Ownership rule

An agent may not edit a package it does not own. Changing another package requires an
**interface change**: propose the contract change in `packages/shared`, get it reviewed,
bump the relevant schema version, and only then adapt the consumers. "I needed one field"
is how a shared contract becomes nobody's contract.

---

## 2. Dependency direction

Dependencies point one way. There are no cycles, and the direction is enforced by ESLint
(`no-restricted-imports` in `eslint.config.js`), not merely documented.

```
                    ┌───────────────────┐
                    │ @grandfun/shared  │   contracts only; imports nothing
                    └───────────────────┘
                              ▲
        ┌──────────┬──────────┼──────────┬──────────┬──────────┐
        │          │          │          │          │          │
   ┌────┴────┐ ┌───┴───┐ ┌────┴────┐ ┌───┴────┐ ┌───┴────┐ ┌───┴────┐
   │ engine  │ │  net  │ │  rules  │ │pipeline│ │ server │ │ editor │
   │ (three) │ │       │ │         │ │        │ │        │ │(three) │
   └────┬────┘ └───┬───┘ └────┬────┘ └────────┘ └────────┘ └────────┘
        │          │          │
        │          │          └──────────► pipeline, server
        │          └─────────────────────► server, client shell
        └────────────────────────────────► game, editor, client shell
                              │
                    ┌─────────┴─────────┐
                    │  @grandfun/game   │
                    └───────────────────┘
```

Concretely:

- **`shared` imports nothing.** Not another `@grandfun/*` package, not Three.js. It is
  types, constants, pure functions and validators. This is what makes it safe for the
  pipeline (Node) and the client (browser) to share it.
- **`engine` depends on `shared` and Three.js.** It may not import `game`, `editor` or
  `rules` — the engine does not know what a game is.
- **`game` depends on `shared` and `engine`.** It expresses gameplay in terms of the
  GrandEngine surface.
- **`net` and `rules` depend on `shared` only.** Both are consumed by Node and by the
  browser, so neither may reach into the runtime.
- **`editor` depends on `shared` and `engine`.** It emits deltas; it never talks to the
  network directly.
- **`pipeline` depends on `shared` and `rules`.** It is Node-only and must never import
  the runtime.
- **`server` depends on `shared`, `net` and `rules`.**

### Three.js containment

**Only `packages/engine` and `packages/editor` may `import 'three'`.** Everything else
reaches rendering through the GrandEngine surface. This is enforced by lint.

The point is not purity. It is that when the frame budget is blown, there is exactly one
package to look in — and that GrandFun never accidentally grows a second, competing
renderer. **GrandEngine is a layer on top of Three.js. It is not a custom WebGL renderer,
and one must not be written.**

---

## 3. Coordinate rules

GrandFun renders in a **local ENU tangent plane, in metres**, with its origin at San
Francisco City Hall:

```
SF_LOCAL_ORIGIN = { latitudeDeg: 37.7793, longitudeDeg: -122.4193, ellipsoidHeightM: 0 }
```

The axis mapping is Three.js-native, Y-up, right-handed:

| Axis | Direction                |
| ---- | ------------------------ |
| `+x` | East                     |
| `+y` | Up                       |
| `+z` | **South** (`z = -north`) |

`packages/shared/src/coords.ts` is the only place this conversion exists:

```ts
geodeticToLocal(coordinate, origin?) -> LocalPosition   // WGS84 -> ECEF -> ENU
localToGeodetic(position, origin?)   -> GeodeticCoordinate
```

The round trip is accurate to sub-millimetre across the whole city.

### The hard rule

**Raw lat/lon must never reach runtime rendering code.** Geographic coordinates are a
stage-1 pipeline concern. They are converted to the local frame during baking, and
everything downstream — tile manifests, deltas, network snapshots, the scene graph —
speaks metres.

This is enforced mechanically: ESLint bans the identifiers `lat`, `lon`, `lng`,
`latitude` and `longitude` in `packages/engine`, `packages/game`, `packages/editor`,
`packages/net` and `src/`. If you find yourself wanting one, you want
`geodeticToLocal` in the pipeline instead.

`GeodeticCoordinate` deliberately uses the long names `latitudeDeg` / `longitudeDeg`, so
the type itself remains usable in the pipeline and at the conversion boundary while the
short forms stay banned in the browser.

### Tiles

The city is a flat grid of **250 m × 250 m** tiles in the local frame, addressed by
`TileId` (`sf_p012_m003`, where `p`/`m` are plus/minus). SF's ~121 km² is roughly 1,936
tiles. `tileCoordFromLocal` floors, so tile boundaries are half-open and every position
belongs to exactly one tile.

---

## 4. How a tile's contents are composed

A tile is not authored. It is **composed**, in a fixed order, from three layers:

```
final tile = generated_base  +  rules  +  ordered human deltas
```

1. **Generated base** — the pipeline bakes OSM and DataSF footprints into geometry. Every
   feature carries a stable `SourceFeatureId` (`osm:way/12345`), which is what makes the
   later layers addressable at all.

2. **Rules** — deterministic, city-wide passes in `packages/rules`: paint this district's
   buildings in this palette, add bay windows to Victorians, place street furniture at
   these intervals. Rules are a function of the generated base, so a re-bake reproduces
   them exactly.

3. **Human deltas** — an append-only, attributed, timestamped log of manual edits from the
   in-browser editor, with five operations: `add`, `move`, `delete`, `replace`,
   `setHeight`. Deltas are ordered by `(ts, deltaId)` — `sortDeltas` is deterministic and
   non-mutating.

### Precedence

`CONTENT_PRECEDENCE = ['generated', 'rules', 'deltas']` — later beats earlier. Deltas beat
rules; rules beat generation.

### Pinning

`pinnedFeatureIds(deltas)` returns every feature a human has touched. **A pinned feature
is never regenerated or re-ruled.** This is the property that makes the pipeline safe to
re-run: a fresh bake of new OSM data cannot silently undo somebody's afternoon of hand
work. Each delta records `baseBakeRevision`, so a delta applied against a stale base is
detectable rather than silently wrong.

### Delivery

A baked tile is delivered as **optimized glTF/GLB plus a JSON manifest**
(`TileManifest`), with LOD rings 0/1/2, an optional KTX2 atlas, and instance sets that
may be inline JSON or a packed binary buffer (20-byte stride: `f32` xyz + yaw + scale).

**Vendor neutrality:** every asset URI inside a manifest is a _relative_ reference, and
`isRelativeUriReference` rejects anything absolute. Exactly one absolute URI exists in the
whole contract — `TileSetManifest.baseUri` — so moving the city from one CDN, bucket or
local directory to another is a one-line change and nothing about the format assumes a
particular cloud vendor.

---

## 4a. The authoring loop

Editing the city needs four things a browser tab cannot do for itself: read a bake that is
gitignored, write edits back into the working copy, list a folder of dropped models, and
reach an LLM with a key that must never be handed to the client. All four are dev-only
Vite middleware in `scripts/dev-server.ts`, mounted with `apply: 'serve'` so **none of it
exists in a production build**.

| Route                  | Method      | Purpose                                                     |
| ---------------------- | ----------- | ----------------------------------------------------------- |
| `/bake/…`              | `GET`       | Serves `pipeline/out/…`. Read-only; anything else is `405`. |
| `/api/deltas/<tileId>` | `GET`/`PUT` | Reads and writes `content/deltas/<tileId>.json`.            |
| `/api/models`          | `GET`       | Lists the `content/models/` drop folder.                    |
| `/content/models/…`    | `GET`       | Serves a dropped model or texture.                          |
| `/api/script`          | `POST`      | Proxies one prompt to the Anthropic Messages API.           |

Three rules hold this together:

- **The API key never reaches the browser.** `ANTHROPIC_API_KEY` is read from the shell
  the dev server was started in. It is deliberately not a `VITE_`-prefixed variable,
  because that would inline it into the bundle. A missing key is a `503` with that
  instruction in the body, and upstream errors are passed through with their real status —
  a bad key, a bad model name and an exhausted balance have three different fixes and
  flattening them to "request failed" costs an hour each time.
- **There is no upload endpoint.** Dropping a file into `content/models/` _is_ the
  workflow. An upload form would be an unauthenticated write path for arbitrary binaries
  on a server whose whole security model is "it is bound to localhost".
- **Every path is resolved and confined.** `resolveWithin` rejects anything that escapes
  its root, so `../../.ssh/id_rsa` is a `400` rather than a file.

### What is written, and what is not

`content/deltas/` is committed. It is the one artefact in the repository that cannot be
regenerated — a bake can always be rebuilt from source data, a hand-placed building cannot.
`content/models/` is gitignored for the same reason `assets/` is: binary, large, and
nothing in it has an `AssetProvenance` record yet.

**Local object scripts.** The editor can attach a small prompt-generated script to an
object: transform, visibility, a per-frame tick, interact and enter callbacks, and a chat
line. `POPULATION.md` locks executable scripts out of world content; this is a narrow,
deliberate override, and it holds only because scripts are **local-only**. A script is
never serialised into an `EditDelta` and never written to `content/deltas/` — it lives in
this browser's `localStorage`, not a file in the working tree, because a file is one
`git add .` away from being shared and that would break the invariant the override rests
on. That is what keeps the delta stream pure data and keeps the re-bake test meaningful:
re-baking a tile from `generated_base + rules + deltas` reproduces it exactly, with no
script needed to explain the result. The generation call is proxied by the dev server,
which holds `ANTHROPIC_API_KEY`; the key never reaches the browser. The compiled-function
mechanism shadows the globals a generated script reaches for by reflex — it is a footgun
guard, not a security sandbox, and is dev-only for that reason.

#### Not everything the editor can do can be saved

`EditDelta` is a **closed union of five operations** — `add`, `move`, `delete`, `replace`,
`setHeight`. So `/save` writes placements, moves, duplicates and deletions, and cannot
write anything else. Concretely:

| Edit                           | Undo/redo | Survives reload |
| ------------------------------ | --------- | --------------- |
| Place, move, duplicate, delete | yes       | **yes**         |
| Opacity                        | yes       | **no**          |
| Texture reassignment           | yes       | **no**          |
| Script prompt                  | yes       | no — by design  |

`createSetPropertyCommand` is therefore `persists: false` and its `toDeltas()` returns
nothing. That is stated in the code rather than papered over by smuggling a material
override into a `replace`, which would put data in a field the pipeline and the server
both read and neither expects.

Closing the first two rows is an **interface change, not an editor change**: a
`setMaterial` op on the union, an arm in `isEditDelta`, `DELTA_SCHEMA_VERSION` 1 → 2, and
a persisting command to emit it. `packages/shared` is review-gated precisely so that a
version every other package decodes does not move because one package found it convenient.
The editor side is already built and round-trip tested against it —
`collectMaterialOverrides` / `restoreMaterialOverrides` in `editor-materials.ts` produce
and replay exactly the payload such an op would carry.

### Who wires the editor up

Nobody in `packages/`. §2's dependency direction forbids `packages/engine` from importing
`@grandfun/editor`, and the reason is a budget one: a player who never types `/build` must
not download an editor, and `packages/editor` pulls in three's FBX, OBJ and MTL loaders.

So the engine publishes seams and the **client shell** (`src/main.ts`) is the only module
that knows about both halves:

| Seam                             | What the shell does with it                                      |
| -------------------------------- | ---------------------------------------------------------------- |
| `Runtime.onBuilderChange`        | `await import('@grandfun/editor')` on the first `/build`         |
| `Runtime.onFrame`                | Ticks the overlay before the draw, so a drag lands on that frame |
| `Runtime.setEditorMaterialStats` | Puts imported art's budget on the F3 overlay, in its own row     |
| `RuntimeOptions.commands`        | Hands `/save` down, since the chat line is the engine's          |

The dynamic import is load-bearing, not stylistic: it is what keeps the editor out of every
chunk the cold load fetches. Imported models get a **separate** material budget
(`MAX_EDITOR_MATERIALS`) rather than spending the city's 20 — hence the second F3 row and
not a bigger first one.

---

## 5. Contract versioning

`packages/shared/src/version.ts` carries one package-level version and four independent
schema versions:

```ts
CONTRACT_VERSION = '0.1.0';
TILE_SCHEMA_VERSION = 1;
DELTA_SCHEMA_VERSION = 1;
NET_SCHEMA_VERSION = 1;
PROVENANCE_SCHEMA_VERSION = 1;
```

Adding an optional field is a minor bump. Removing a field, changing a field's meaning,
or changing the binary net layout is a schema-version bump and requires review by the
owners of every affected package — for the net layout, that means client and server ship
together or not at all.

### Provenance is not optional

`AssetProvenance.rightsDeclared` is typed as the literal `true`. There is no `false` and
no "unknown" licence in `ASSET_LICENCES`. An asset whose rights nobody has declared is
**unrepresentable in the type system**, which is a stronger guarantee than a code review.
`isAssetProvenance` additionally enforces that any licence requiring attribution actually
carries one.

---

## 6. Explicitly deferred

None of the following exists yet, and none of it should be added as a side effect of some
other change:

**Runtime**

- No physics engine, and no general collision. Buildings are the one exception:
  `world/blockers.ts` pushes the car and the character out of the axis-aligned footprints
  the tile builder emits alongside the geometry. Nothing else in the world collides —
  props, trash, trees and the car itself are all passable, and there is no solver, no
  contact manifold and no restitution behind the part that does work.
- No imposters for ring 2. Fog and the ring policy are the whole LOD story.
- No weather. The clouds drift and take the sun's colour, and that is all they do: there is
  no rain, no wind that anything else feels, no overcast state and no forecast. A cloud is
  scenery at altitude, not a system.
- No multiplayer, no login, no server-side persistence. Editor deltas are written into the
  working copy by dev middleware and committed by hand; that is authoring, not persistence.

Built since Phase 0, and therefore no longer deferred:

- **Tile streaming.** `stream/tile-decode.ts` → `tile-mesh.ts` → `tile-scene.ts` →
  `tile-loader.ts` fetch, decode (off the main thread, via `tile-decode-worker.ts`), build
  and evict real baked glTF against the ring policy in `tile-residency.ts`. LOD switching
  is live. `Runtime` streams the nine-tile Mission bake and spawns on `sf_m001_p006`.
- **Time of day, and a drawn sky.** `render/solar.ts` computes the sun from San Francisco's
  real wall clock; `render/sun.ts` drives sky colour, fog and the one shadow caster from it,
  and publishes the one `SkyState` that `render/sky-dome.ts` (gradient + baked sun glow),
  `render/celestial.ts` (sun disc + stars) and `render/clouds.ts` (drifting instanced
  geometry) all read. Four draw calls and 15,576 triangles, measured, against budgets of 150
  and 350,000 — 14,112 of those triangles are the clouds, which is what it costs for a puff
  to read as vapour rather than as a faceted object. All three are opt-in: `createSky` draws none of them unless it is handed the
  material registry, which is how the bench still measures a world with no sky in it.
- **Building collision.** `stream/tile-mesh.ts` emits one footprint per building and
  `world/blockers.ts` pushes movers out of them. `Runtime`'s `groundHeightAt` remains a
  _height_ query — it raycasts the resident tile so the player stands on the Mission's real
  terrain rather than at `y = 0`, which the DEM puts ten metres underground — and it counts
  a rooftop on purpose, which is exactly why the wall test has to run before it.

Built in Phase 0, and therefore no longer deferred: the renderer wiring, the scene, the
orbit and chase cameras, keyboard input, the three-bucket scene registry, the capped
material registry, one directional sun with an optional shadow pass, a hand-rolled arcade
vehicle, and the F3 overlay with the scripted benchmark behind it. See
`packages/engine/README.md` and `docs/benchmarks/`.

**Game**

- No player state, no activities, no economy, no progression, no NPCs, no AI.

**City**

- `packages/rules` contains no rules, so nothing populates a block that the source data
  does not already describe.
- No texture atlasing. Tiles ship vertex colour only, which is what the flat look wants
  and what keeps a tile inside its 400 KB payload.
- Coverage is nine tiles of the Mission, not 49 square miles. `pipeline/` bakes what it is
  pointed at; pointing it at the rest of the city is a running cost, not a missing feature.

**Network and server**

- No transport, no encoding implementation. `packages/net` defines the wire _layout_
  (`NET_SNAPSHOT_LAYOUT`, 30 bytes/player at 15 Hz, 30 players/instance) but encodes
  nothing.
- No HTTP, no WebSocket, no database, no auth. `server/` is a scaffold.

**Editor**

- No multi-user editing, no conflict resolution, no review flow. The delta log is
  append-only and attributed, which is what makes those buildable later; nothing merges two
  authors' logs today.
- No terrain editing, no road or parcel authoring. The editor places, moves, retextures and
  deletes _objects_; the shape of the city itself comes from the bake.
- No baking of authored objects back into a tile. A delta is replayed over the base at load
  time, every time; it is never folded into the glTF.

Built since, and therefore no longer deferred: picking, selection, both transform gizmos, the
undo/redo command stack, the model palette and importer, the per-slot material inspector,
prompt-authored object scripts and the delta publisher. See §4a.

"Both" is deliberate. `gizmo.ts` is arithmetic — ray/plane intersection, the ENU grid and yaw
quantisers, the drag session that turns a start pose plus a ray into a `move` command. It
owns no handle and touches no scene, and it backs the modal `G`/`R` holds and the ground hit
a palette drop needs before any handle exists. `transform-controls.ts` wraps three's
`TransformControls` addon: the visible, draggable handles, and the only path to **scale**. It
is imported lazily inside `createTransformGizmo`, so the addon downloads on the first
`/build` and never on a cold load. Neither one is a custom renderer and neither duplicates
the other; both commit through `createMoveCommand`, so the stack and the publisher see one
kind of edit.

**Tooling**

- No per-package build step. Packages are consumed as TypeScript source ("internal
  packages"); Vite and Vitest compile them. There is exactly one build, at the repo root.
- No E2E tests, no visual regression, no performance-regression harness in CI. CI enforces
  the payload budget only; the frame-time budgets are enforced by the F3 overlay and by
  hand until there is something to measure.

### Open questions

1. **`packages/game` has no owner.** Every other package has one. Game systems are the
   largest surface in `GAME.md` and currently nobody's job.
2. **The bake drops per-feature height provenance, and the editor needs it.** _(For the
   owner of `pipeline/`.)_ `pipeline/src/model/buildings.ts` computes `heightM` and
   `heightSource` (`'datasf-lidar' | 'osm-height' | 'osm-levels' | 'default-storeys'`), but
   `pipeline/src/bake/tile.ts` writes only `extras.grandfunFeatureId` and
   `extras.grandfunBucket`, so both are lost at bake time. The editor's feature inspector
   can therefore show a building's id and its tile's licence, but reports its height as
   unknown — and an author correcting a height wants most to know whether they are
   overriding LiDAR or a three-storey guess.

   The fix is additive (two more `extras` keys) but it is **not** a change the editor may
   make: `pipeline/` is owned by Codex #1, and `featureIdEncoding: 'gltf-node-extras'`
   makes the extras payload part of the tile contract, so it needs a `TILE_SCHEMA_VERSION`
   decision alongside it. Licence is unaffected — it is per-tile in
   `TileManifest.dataSources` and already reaches the editor.

3. **TypeScript is pinned to 6.x.** TypeScript 7.0 is current and typechecks this
   repository cleanly, but `typescript-eslint` (8.66.0, latest) refuses to load under it;
   TS 7 support is tracked at `typescript-eslint#10940`. Unpin when that lands.
4. **Instance-set binary layout is fixed at one variant** (`f32-xyz-yaw-scale`, 20-byte
   stride). If trees and parked cars need per-instance colour or variant indices, that is
   a second layout and a `TILE_SCHEMA_VERSION` bump.
5. **`InstanceId` is a `number` with a cap of 30 players.** Instance _discovery_ — how a
   client learns which instance to join — is unspecified and belongs to `server/`.
6. **Tile vertical bounds are per-tile (`minY`/`maxY`)**, which is right for streaming but
   means the pipeline must compute them before the manifest is written. Twin Peaks and the
   Marina will differ by a hundred metres.
