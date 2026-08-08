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

| Package               | Owner          | Owns                                                                                           |
| --------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| `packages/shared`     | **Shared**     | Cross-package contracts: coordinates, IDs, tile manifest, deltas, net snapshot, provenance     |
| `packages/engine`     | Claude Code    | GrandEngine: the Three.js-based runtime — scene graph, streaming, camera, input, debug overlay |
| `packages/game`       | **Unassigned** | Game systems: player state, driving, activities, progression, NPC behaviour                    |
| `packages/net`        | Codex #2       | Wire encoding/decoding, client transport, interpolation                                        |
| `packages/editor`     | Claude Code    | In-browser city editor; produces edit deltas                                                   |
| `packages/rules`      | Codex #1       | Deterministic rule layer applied on top of generated geometry                                  |
| `pipeline/`           | Codex #1       | Offline OSM/DataSF → tile baking                                                               |
| `server/`             | Codex #2       | Economy API, position relay, weather poll, geocoding                                           |
| `src/` + `index.html` | Shared         | The client shell — the single Vite entry point that CI builds and measures                     |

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

- No collision. The vehicle and the character move through geometry, not against it —
  Phase 0 forbids a physics engine, and nothing yet substitutes for one.
- No asset streaming and no LOD switching. `packages/engine/src/stream/tile-source.ts`
  defines the contract GrandCity Pipeline will satisfy, but nothing decodes glTF, so no
  tile is ever fetched. `tile-residency.ts` does the ring bookkeeping over a _generated_
  world; the accounting is real, the downloading is not there yet.
- No imposters for ring 2, no weather, no time of day. Fog is the whole LOD story so far.
- No multiplayer, no login, no persistence.

Built in Phase 0, and therefore no longer deferred: the renderer wiring, the scene, the
orbit and chase cameras, keyboard input, the three-bucket scene registry, the capped
material registry, one directional sun with an optional shadow pass, a hand-rolled arcade
vehicle, and the F3 overlay with the scripted benchmark behind it. See
`packages/engine/README.md` and `docs/benchmarks/`.

**Game**

- No player state, no activities, no economy, no progression, no NPCs, no AI.

**City**

- No city generation. `pipeline/` is a scaffold: no OSM ingest, no DataSF ingest, no
  geometry baking, no texture atlasing. `packages/rules` contains no rules.

**Network and server**

- No transport, no encoding implementation. `packages/net` defines the wire _layout_
  (`NET_SNAPSHOT_LAYOUT`, 30 bytes/player at 15 Hz, 30 players/instance) but encodes
  nothing.
- No HTTP, no WebSocket, no database, no auth. `server/` is a scaffold.

**Editor**

- No editor UI, no picking, no gizmos, no delta authoring. `packages/editor` is a
  scaffold; the delta _schema_ it will emit is already fixed in `packages/shared`.

**Tooling**

- No per-package build step. Packages are consumed as TypeScript source ("internal
  packages"); Vite and Vitest compile them. There is exactly one build, at the repo root.
- No E2E tests, no visual regression, no performance-regression harness in CI. CI enforces
  the payload budget only; the frame-time budgets are enforced by the F3 overlay and by
  hand until there is something to measure.

### Open questions

1. **`packages/game` has no owner.** Every other package has one. Game systems are the
   largest surface in `GAME.md` and currently nobody's job.
2. **TypeScript is pinned to 6.x.** TypeScript 7.0 is current and typechecks this
   repository cleanly, but `typescript-eslint` (8.66.0, latest) refuses to load under it;
   TS 7 support is tracked at `typescript-eslint#10940`. Unpin when that lands.
3. **Instance-set binary layout is fixed at one variant** (`f32-xyz-yaw-scale`, 20-byte
   stride). If trees and parked cars need per-instance colour or variant indices, that is
   a second layout and a `TILE_SCHEMA_VERSION` bump.
4. **`InstanceId` is a `number` with a cap of 30 players.** Instance _discovery_ — how a
   client learns which instance to join — is unspecified and belongs to `server/`.
5. **Tile vertical bounds are per-tile (`minY`/`maxY`)**, which is right for streaming but
   means the pipeline must compute them before the manifest is written. Twin Peaks and the
   Marina will differ by a hundred metres.
