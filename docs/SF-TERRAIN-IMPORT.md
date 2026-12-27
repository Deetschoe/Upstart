# SF terrain import — implementation plan

**Status:** a plan that was overtaken. The calibration (§2) is built and stored, and the city is in the
game, but not by the route proposed from §3 onward: nothing goes through `pipeline/` and there are no
250 m tiles of it. Instead `scripts/optimise-sf.mjs` cuts the export into 500 m squares, each with a
simpler copy for far away, and writes `content/sf/city.bin` (19.0 MB) and `content/sf/ground.bin`
(2.6 MB). `packages/engine/src/world/sf-preview.ts` loads them for `/sf`, free roam and the airport.
The Mission is still the baked tiles. See _City data_ in `ARCHITECTURE.md`.
**Still true below:** the measurements of the file, the calibration and the licence. §3 and §8
describe the plan, not the game.
**Input:** `san_francisco_california_usa.glb`, 84 MB, at the repo root and **tracked in
git-lfs** (see `.gitattributes`). The script reads it and never changes it. The fit is
`scripts/fit-sf-georef.mjs`, writing `content/georef/san_francisco_california_usa.json`.

Every measurement below
was taken from the file itself; none of it is inferred from the filename or from the source
listing.

---

## 1. What the file actually is

| Property                      | Value                                         |
| ----------------------------- | --------------------------------------------- |
| Size                          | 84 MB                                         |
| Scene / nodes / meshes        | 1 / 55 / 47                                   |
| Vertices                      | 2,864,100                                     |
| Triangles                     | **1,589,738**                                 |
| Materials / textures / images | 2 / **0** / **0**                             |
| Animations, skins, cameras    | 0                                             |
| `extensionsUsed`              | `[]`                                          |
| Author / licence              | `jack.simmons` — **CC-BY-4.0**, via Sketchfab |
| Generator                     | `Sketchfab-16.29.0`                           |

Node transforms multiply out to **net scale 1.0, Y-up, metres** — already the engine's axis
convention, so no basis change is needed. Only the scale is wrong (§2).

It is not one mesh. It is five semantically named node groups, which is the single most
useful fact in this document — the texturing work in §5 does not have to infer what anything
is, because the exporter already labelled it:

| glTF node             | Triangles | Primitives | What it is                        |
| --------------------- | --------- | ---------- | --------------------------------- |
| `EXPORT_ESRI_TOPO_WM` | 16,896    | 1          | terrain / DEM surface             |
| `Areas:building`      | 1,109,575 | 30         | building footprints, extruded     |
| `Ways:highway`        | 459,180   | 14         | road centrelines, extruded        |
| `Ways:natural`        | 4,004     | 1          | the bay shore, as a standing bar  |
| `Areas:highway`       | 83        | 1          | road _areas_ (plazas, forecourts) |

> `GLTFLoader` strips `:` and `.` from node names, so in a three.js scene graph these appear
> as `Areasbuilding`, `Wayshighway`, `Waysnatural`, `Areashighway`. Match on the sanitised
> form, not the glTF form. Getting this wrong silently matches nothing.

**Vertex attributes differ by layer, and this constrains §5:**

- `EXPORT_ESRI_TOPO_WM` — `NORMAL, POSITION, TEXCOORD_0, TEXCOORD_1` (has UVs)
- every other layer — `NORMAL, POSITION` only (**no UVs at all**)

---

## 2. Georeference: yes, calibration is required — and here is the calibration

The file carries **no georeference whatsoever**. `gltf.extras` is null, scene extras are null,
and there is no CESIUM_RTC, no RTC_CENTER, no EPSG, no `crs`. Nothing in the asset says where
the origin is or what a unit means. That alone forces a calibration step: the runtime cannot
discover this, so it has to be recorded.

It is worse than a missing origin, though. The node name says `WM` — Web Mercator — and that
is true, and it is the part that would have quietly ruined the map if it had been imported at
face value.

**Measurement.** Two landmarks were identified in top-down orthographic renders of the file:
the Palace of Fine Arts rotunda (unmistakable — colonnade arc, rotunda, lagoon) and the
Randall Museum building inside Corona Heights. Their separation in model units versus their
true ground separation:

| Axis  | True ground | Model units    | Ratio      |
| ----- | ----------- | -------------- | ---------- |
| East  | 888.6 m     | 1112.9         | **1.2524** |
| South | 4178.6 m    | 5425.2         | **1.2983** |
|       |             | sec(37.784°) = | **1.2653** |

Both ratios bracket the Web Mercator scale factor at San Francisco's latitude. True metres
would give 1.000. The spread between 1.2524 and 1.2983 is landmark-picking error (roughly
±130 m of absolute accuracy), not a property of the file.

**The horizontal is Web Mercator metres. The vertical is true metres.** The terrain layer
spans 247.5 m in Y and tops out at 167.4 m, against Buena Vista Park's real 175 m summit —
consistent with true metres lightly smoothed by DEM resolution, and inconsistent with the
221 m an inflated vertical would give. This is the standard Blender-GIS / ESRI export
mismatch.

Imported raw, the city would be **26.5% too large horizontally** while the hills stayed the
right height — so every street is too long, every block is too big, and every hill in the
city the user specifically wants (Potrero Hill, Buena Vista, Corona Heights) is **21% too
shallow**. It would look subtly, unfixably wrong and nobody would be able to say why.

### 2.1 The transform to apply, once, in the pipeline

Fitted offset from the two landmarks, EPSG:3857 metres:

```
X0 = -13627035.5
Y0 =   4548870.3
```

For a model-space vertex `(mx, my, mz)`:

```
X_3857 = X0 + mx
Y_3857 = Y0 - mz          // model +z is South, Mercator +Y is North
(lat, lon) = inverseWebMercator(X_3857, Y_3857)
enu = geodeticToLocal({ latitudeDeg: lat, longitudeDeg: lon, ellipsoidHeightM: my })
```

`geodeticToLocal` is already in `@grandfun/shared` and is exact ECEF→ENU, so it fixes the
26.5% by construction — there is no correction factor to hand-apply. Pass `my` straight
through as the ellipsoid height; it is already true metres. **This runs in the pipeline
only.** No lat/lon may reach a browser package; ESLint enforces that.

### 2.2 Resulting coverage

|                                      |                                  |
| ------------------------------------ | -------------------------------- |
| Latitude                             | 37.76246 .. 37.80588             |
| Longitude                            | -122.45377 .. -122.37686         |
| ENU (engine frame, origin City Hall) | x −3036 .. 3740, z −2950 .. 1868 |
| True ground                          | **6775 m E-W × 4819 m N-S**      |

Note the model's stated 8562 × 6116 units become 6775 × 4819 m — that difference _is_ the
Mercator error, made concrete.

### 2.3 The calibration must be a stored artefact, not a constant in a function

`X0`/`Y0` above are fitted to **this** download, to ±130 m. A different Sketchfab export, a
different bbox, or a re-download will not share them. So:

- Write a `content/georef/<asset>.json` next to each imported asset recording: source CRS
  (`EPSG:3857`), the offset, the vertical CRS and datum, the fit residual, and the landmark
  pairs the fit came from. Hand-written validator next to the type, per house style.
- Provide a **two-point calibration tool**: the operator clicks a point in the imported mesh
  and enters (or picks) its real coordinate, twice; the tool solves offset + scale and writes
  the file. Two points is enough because the rotation is known to be zero and the scale is
  isotropic. Show the residual — an operator who picks two bad points must see that they did.
- Re-fitting must never silently change an existing bake. Changing a georef invalidates every
  delta anchored to it, exactly like `SF_LOCAL_ORIGIN` does.

**Do not skip the tool and hard-code the constants.** The user's actual request is that
in-game coordinates match the real location; a constant fitted by eye to ±130 m does not
survive the next asset, and the failure mode is a city that is silently 130 m from where it
claims to be.

### 2.4 What was built, and the one deliberate departure

`scripts/fit-sf-georef.mjs` reads the GLB's own JSON chunk, derives the scene bounds from the
accessor min/max, and least-squares fits **one shared horizontal scale plus a per-axis
offset** over a 9 × 9 grid of §2.1's exact reprojection. `--write` stores the result — source
CRS, landmarks, accuracy, the transform, the residual, and both bounding boxes — at
`content/georef/san_francisco_california_usa.json`. It reproduces §2.2's measurements
independently: 8561.8 × 6115.5 units, scale 1/1.2655, engine bounds x −3032..3734,
z −2957..1875.

The departure is that the runtime applies a **similarity transform** rather than §2.1's exact
per-vertex reprojection. Mercator→ENU is not linear, so this is an approximation — and it is
worth naming its size: **9.2 m worst case** across the whole bbox, against the ±130 m the
landmark fit is already uncertain by. It buys the thing that makes the viewer possible at
all: no geodesy in the browser, no per-vertex pass over 2.86 million vertices, and three
numbers crossing the package boundary instead of a coordinate system.

**The tiling pipeline should still use §2.1 per-vertex.** It runs offline, it is exact, and
9.2 m of skew baked into 540 tiles is not the same trade as 9.2 m in a thing you fly over.

Two tests hold this together: `scripts/fit-sf-georef.test.ts` checks the script's duplicated
geodesy against `@grandfun/shared`'s to 1e-6 m — plain Node cannot import this repo's
TypeScript, so the duplication is real and only acceptable while it is checked — and that the
stored artefact's three blocks still agree with each other.

---

## 3. The budget problem — this asset cannot ship as-is

| Budget (CLAUDE.md) | Limit     | This file     |
| ------------------ | --------- | ------------- |
| Initial download   | ≤ 8 MB    | **84 MB**     |
| Triangles          | ≤ 350,000 | **1,589,738** |
| Per-tile payload   | ≤ 400 KB  | n/a — untiled |

It is 10.5× the download budget and 4.5× the triangle budget as a single object. It is a
_source asset_, not a shippable one, and it must go through `pipeline/` like every other
source. Concretely:

1. **Reproject** per §2.1.
2. **Tile** into the existing 250 m × 250 m grid via `tileOriginLocal`, emitting the
   `TileManifest` / `TileSetManifest` the runtime already consumes. The coverage in §2.2 is
   roughly 27 × 20 tiles ≈ 540 tiles, of which the water ones are empty and must be **absent
   from the index**, not empty — `TileSource.entry` returning `null` for open water is
   already the contract.
3. **Decimate per LOD ring.** The building layer is 70% of the triangles and is extruded
   footprints, which decimate extremely well; the terrain is only 16,896 triangles for the
   whole city and is the layer that must _not_ be decimated hard, because it is the hills.
4. **Budget-check per tile**, ≤ 400 KB.

Only after tiling does the 8 MB budget become meaningful — it applies to the initial
download, and streaming is the entire reason the tile system exists.

### 3.1 The terrain is coarse

16,896 triangles across 6.8 × 4.8 km is roughly one vertex per 55 m. That is enough for the
_shape_ of Potrero Hill but not for its streets: at that resolution the road surface will
float above or sink into the ground on steep blocks, which in San Francisco is most of them.
Expect to either subdivide the terrain against the road network, or drape roads onto the DEM
and accept the roads as the authoritative ground height where they exist. Decide this
explicitly; do not let it emerge.

---

## 4. Coverage gap: the requested spawn is outside the file

The user asked to spawn at **37.761825, -122.405172** (Potrero Hill). In the engine frame:

```
ENU  x = 1244.9   y = -0.4   z = 1939.5
```

The GLB's southern edge is at **z = 1868**. The spawn is **≈71 m beyond it**, and the fit's
own accuracy is ±130 m — so the requested spawn sits _on_ the boundary, and the southern half
of that neighbourhood is not in the download at all. Rendering the predicted location confirms
it: the geometry stops mid-frame.

This is not a bug to work around. Either re-export the source with a bbox extended ~1 km south,
or accept a spawn ~150 m north of the requested point. **Ask before choosing** — "spawn where
I live" was the requirement, and quietly moving it is exactly the kind of silent relocation
that has already caused trouble in this project.

---

## 5. Texturing — the layers make this tractable

The user wants road surfaces between buildings and green ground before them. Because the
exporter labelled the layers (§1), this is a lookup, not an inference: `Ways:highway` /
`Areas:highway` _are_ the roads, `Areas:building` _is_ the buildings. (`Ways:natural` was taken for
the green here; it is the shoreline, and is not used.) Use the real OSM geometry.

**Constraint that decides the approach:** every layer except the terrain has **no UVs**. So:

- **Do not** unwrap. Generate coordinates procedurally. World-space **triplanar** for terrain
  and ground, and **planar-from-above** for roads, whose geometry is flat ribbons where a
  top-down projection is already the right parameterisation.
- Stay inside the look rules: flat readable colour, vertex colour or a small palette atlas,
  no PBR, no normal maps, nothing above 1K, exactly one realtime shadow caster. A road does
  not need a texture so much as it needs a _material_ — asphalt tone, plus lane markings from
  the road centreline, which the pipeline has exactly.
- Cheapest correct version first: **bake a palette index into vertex colour per layer** during
  tiling. Zero extra download, zero extra materials, and it delivers "roads are road-coloured,
  parks are green" immediately. Add the atlas afterwards if it still looks flat.
- Imported models get a **separate editor material budget**, outside the 20-key registry.
  That is already agreed; keep the two registries genuinely separate so a bad import cannot
  eat the runtime's material budget.

---

## 6. `setMaterial` delta op — blocks creative-mode texturing

The user wants to customise and texture the map in creative mode and have it persist. Today
material edits undo in-session and vanish on reload, because `EditDelta` is a closed five-op
union — `add`, `move`, `delete`, `replace`, `setHeight` — with nothing that expresses "this
surface now uses that material".

Adding `setMaterial` means:

1. Extend the union in `packages/shared`, with a hand-written validator beside the type.
2. Bump `DELTA_SCHEMA_VERSION` 1 → 2 in `src/version.ts`.
3. Get it reviewed — `packages/shared` is shared, and this is an interface change, not a field.
4. Adapt consumers.

Deltas remain append-only and attributed. A material change is a new delta, never an edit of
an old one.

Related, already noted elsewhere: the bake currently drops `heightM` / `heightSource`.

---

## 7. Licence — non-optional

The asset is **CC-BY-4.0** by `jack.simmons`. Attribution is a legal condition of shipping it,
not a courtesy. Before this geometry reaches a build:

- Add an `ATTRIBUTION.md` (or a credits panel reachable from the game) naming the author, the
  title, the source, and the licence with a link.
- Record the same in the georef sidecar from §2.3, so provenance travels with the asset rather
  than living only in a file someone can forget to update.
- Note that derived, decimated, retextured tiles are still derivative works and still carry
  the obligation.

The 84 MB source is currently **untracked at the repo root**. Decide deliberately whether it
belongs in the repo, in Git LFS, or in a fetched-source manifest like the other sources — but
do not let it get committed by accident.

---

## 8. Acceptance criteria

1. `geodeticToLocal(37.761825, -122.405172)` lands on visible ground, or the coverage gap in
   §4 is resolved with the user.
2. A known landmark — Palace of Fine Arts rotunda is the one used to fit this — is within
   **10 m** of its true coordinate in-game. This is the calibration test, and it should be an
   automated one.
3. Block dimensions measure correct: a downtown block is its real length, not 1.265× it.
4. `pnpm check:budget` passes; per-tile payload ≤ 400 KB; triangles ≤ 350,000 resident.
5. 60 fps on an M1 Air standing on Potrero Hill looking north at downtown — the worst view in
   the city, and therefore the one to measure.
6. Attribution present in the shipped build.
7. `pnpm verify` green.
