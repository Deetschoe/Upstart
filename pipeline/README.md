# @upstart/pipeline

The offline bake for the **Mission 16th/Valencia test area** — a 3 × 3 block of 250 m tiles,
750 m square, centred on the 16th and Valencia junction node. Source data is fetched from a
910 m box: an 80 m pad on every side, because a building centred just inside the edge still
needs its far wall. It turns five public datasets into a directory of static files that
UpstartEngine can stream over plain HTTP.

It is not a city bake. It is one neighbourhood, baked properly, so that the seam between the
pipeline and the runtime is exercised end to end before the area grows.

```
pnpm --filter @upstart/pipeline bake:fetch     # download and pin the sources (network)
pnpm --filter @upstart/pipeline bake           # bake tiles from the pinned cache (offline)
pnpm --filter @upstart/pipeline bake:validate  # check the output, then load it over HTTP
pnpm --filter @upstart/pipeline bake:serve     # serve pipeline/out/mission16th/bake
```

`bake:fetch` is the only command that touches the network, and it never runs as part of a
bake. Everything after it reads `pipeline/.cache/mission16th/` and fails if a file is
missing or its digest has moved.

## The three commands in order

### `bake:fetch [--relock]`

Downloads all five requests, canonicalises them, and writes `pipeline/sources.lock.json`
with a SHA-256, a byte length, a dataset version string and the verbatim request for each
source. Re-running it without `--relock` is a **verification pass**: it downloads again and
fails if upstream no longer matches. That is the check that catches "the bake broke and
nobody changed anything". The cache is updated so the difference is inspectable, but the
lock is not — moving a pin is an explicit decision, so it needs `--relock`.

Both upstreams fail in ways that look like success. Overpass answers an overloaded
dispatcher or an out-of-memory query with HTTP 200 and a `remark`; an ArcGIS ImageServer
under maintenance answers with a JSON error document carrying an `image/tiff` content type.
So validation runs _inside_ the retry loop: a payload that parses but is not data becomes
another attempt, not nine empty tiles.

### `bake [--base-uri <uri>] [--allow-over-budget]`

Reads the pinned cache, builds the scene, writes tiles and `report.md` to
`pipeline/out/mission16th/bake/`. Deterministic: same pin in, same bytes out. Exits non-zero
on a budget overrun unless `--allow-over-budget`, which reports the overruns and exits zero.

`--base-uri` sets `TileSetManifest.baseUri`, the only absolute URI in the system. Every
other path in a bake is relative to it.

### `bake:validate [dir]`

Two passes, deliberately separate. First a structural check of every file against the
`packages/shared` guards — digests, byte lengths, triangle counts, bucket assignments,
tile-id grammar. Then a **load test**: it starts a real HTTP server on loopback and walks
the bake the way `TileSource` does — `tileset.json`, then per-tile manifests, then geometry
— verifying each asset byte for byte against its declared digest and confirming that tiles
outside the LOD rings are never fetched.

Contract violations stop the run. Budget overruns do not: "too expensive" and "broken" are
different questions, and the second has to stay answerable while the first is still true.

## Sources

| id                     | dataset                                                                   | licence       |
| ---------------------- | ------------------------------------------------------------------------- | ------------- |
| `osm-overpass`         | OpenStreetMap ways and nodes via Overpass, attic query pinned to a date   | ODbL-1.0      |
| `datasf-buildings`     | DataSF building footprints with LiDAR-derived heights                     | public domain |
| `datasf-neighborhoods` | DataSF analysis neighborhood boundaries                                   | public domain |
| `datasf-street-trees`  | DataSF street tree inventory                                              | public domain |
| `usgs-3dep`            | USGS 3DEP bare-earth elevation, ArcGIS ImageServer                        | public domain |
| `census-tiger`         | US Census TIGER/Line shore lines and main roads round the bay, on the map | public domain |

`scripts/bay-round.mjs` uses the elevation, TIGER/Line and the parks of OpenStreetMap for the land round the city.
The line of the Golden Gate Bridge (`packages/engine/src/bridge/bridge-plan.ts`) is from OpenStreetMap and the hills
at its ends (`land-data.ts` there) are from the elevation.

No photogrammetry, no scraped imagery, no Google data, no textures of any provenance. The
only colour in the bake is per-vertex bytes chosen from `src/config/palette.ts`.

The Overpass query uses an **attic snapshot** (`[date:"…"]`) rather than the live database.
Without it the same query returns different data every day and nothing downstream could be
called reproducible.

### The vertical-datum note

`usgs-3dep` returns bare-earth elevation in metres above **NAVD88**, the North American
Vertical Datum of 1988 — a geoid-referenced orthometric height, not an ellipsoidal one.

The local frame uses those metres directly as its `+y` axis. So `y = 0` in a bake is
approximately mean sea level, **not** the WGS84 ellipsoid. Around San Francisco the geoid
separation is roughly **N ≈ −32 m**: the ellipsoid sits about 32 m _above_ the geoid, so
ellipsoidal height runs about 32 m _lower_ than the NAVD88 number (`h = H + N`). Nothing in
the game reads absolute altitude, so the offset is harmless — but it matters the moment
anything is compared against a GPS altitude, an ellipsoidal DEM, or another city's bake.
Two consequences worth knowing:

- Elevations in the Mission AOI run **4.47 m to 34.29 m**. Those are NAVD88 metres. The same
  ground expressed as WGS84 ellipsoidal height would run roughly −27 m to +2 m — it goes
  negative, which is a good way to notice you have mixed the two up.
- Mixing in a second elevation source without converting it would introduce a silent ~32 m
  step at the seam. Any new DEM source must state its vertical datum in `notes`, and
  `registry.ts` is the place that records it.

The horizontal datum is WGS84 throughout, converted to the local ENU frame by
`geodeticToLocal` in `packages/shared/src/coords.ts` before anything is written.

## The frame, and why no lat/lon appears in the output

Everything the runtime reads is in the **local ENU frame in metres**: `+x` East, `+y` Up,
`+z` **South**. The origin is SF City Hall. Geographic coordinates are converted once, in
`src/geo/project.ts`, and never appear in a manifest, a mesh, or an instance buffer.

The `+z` South convention has one consequence worth stating because it catches everyone: an
upward-facing polygon ring has **negative** shoelace area in the `(x, z)` plane. Winding
tests throughout `src/mesh/` assume this.

## Layout

```
src/config/     the AOI box, the LOD/triangle/byte budgets, the palette
src/sources/    the registry of five sources, the downloader, the lockfile
src/geo/        GeoJSON, Overpass and SODA readers; projection, clipping, polygon maths
src/dem/        GeoTIFF reader and the resampled heightfield
src/mesh/       terrain grid, road ribbons, footprint extrusion, triangulation
src/model/      the scene: roads, buildings, props, neighborhoods
src/gltf/       glTF document assembly and GLB packing
src/bake/       tiling, the per-tile write, the bake report
src/validate/   the structural check and the HTTP load test
src/host/       the static file server used by the load test and by bake:serve
src/core/       errors, hashing, paths, logging, JSON, rounding
```

`pipeline/` is Node-only. It may import `@upstart/shared` and `@upstart/rules`. It must
**never** import `three` or `@upstart/engine` — decoding bytes back into buckets is the
engine's job, and a pipeline that imported the decoder to test itself would be testing a
round trip through its own assumptions rather than the contract.

There are zero npm dependencies. Everything — SHA-256, the GeoTIFF reader, the polygon
triangulator, the GLB packer — is written here against Node's standard library.

## Tests and fixtures

```
pnpm vitest run pipeline
```

568 tests, no network, about 1.4 seconds. They run against `pipeline/fixtures/`, a committed
synthetic cache with its own lockfile whose titles are all prefixed `FIXTURE — ` so nobody
mistakes the bytes for a download. The fixtures are committed rather than generated in a
`beforeAll` on purpose: a lock whose digests are computed from bytes produced moments
earlier by the same process proves nothing, and the determinism test built on it would be
measuring a tautology.

`tools/make-fixtures.mjs` regenerates them. Run it only when the fixture _shape_ needs to
change, and expect the pinned expectations in `bake.test.ts` and `report.test.ts` to move
with it.

## Known limitations

These are measured, not suspected. `report.md` from a real bake carries the current numbers.

- **Budgets are exceeded.** The worst tile carries 6,917 ring-0 triangles against a 5,500
  budget and 583,796 bytes against 409,600. Projected resident cost is 356,961 triangles
  against a 280,000 allowance. See `report.md` and the final report for the corrective
  experiments.
- **Roofs are flat.** Buildings are extruded prisms with a flat cap. No LiDAR roof
  extraction until the basic geometry is right.
- **Footprint holes are dropped.** A building with a courtyard is baked as its outer ring.
- **Terrain cracks at the ring-0/ring-1 boundary.** The two grids have different densities
  and meet at a T-junction. The cheapest fix is downward skirts, which is not yet done.
- **Props are street trees plus five lamps.** OSM has almost no `street_lamp` nodes mapped
  in this AOI; the trees are real and come from the DataSF inventory.
- **The DEM is despiked.** 16 nodes in the raw raster were single-pixel outliers — a
  source-data artefact, corrected in `src/dem/heightfield.ts` and reported in the bake log
  rather than silently smoothed.
