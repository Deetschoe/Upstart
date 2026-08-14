# Bake report — mission16th

- Generator: `grandfun-pipeline 0.1.0`
- Bake revision: `107261721` (derived from the pinned digests)
- Source date: `2026-08-08T19:07:47.754Z` (newest source retrieval, not a clock reading)
- Output: 3.81 MB across 9 tiles

## Sources

| Source | Version | Retrieved | Licence | Bytes | SHA-256 (first 16) |
| --- | --- | --- | --- | ---: | --- |
| OpenStreetMap — Mission District streets, buildings and street furniture | attic 2026-08-01T00:00:00Z, 2267 ways, 5 nodes | 2026-08-08 | ODbL-1.0 | 1,096,376 | `b6fa548cd2b8f24d` |
| DataSF — Building Footprints (ynuv-fyni) | 1569 footprints, data_as_of 2023-09-11, median height 9.36 m | 2026-08-08 | public-domain | 3,130,394 | `79ce7859e7b721f8` |
| DataSF — Analysis Neighborhoods (ajp5-b2md) | 1 boundaries: Mission | 2026-08-08 | public-domain | 14,062 | `ce3916f429afc028` |
| DataSF — Street Tree List (tkzw-k3nq) | 2656 rows, 2652 of plant type Tree, 161 species, median dbh 7.0 in | 2026-08-08 | public-domain | 393,223 | `405b0c5ee26ceaed` |
| USGS 3D Elevation Program — bare-earth DEM | 455×455 float32, 2.00 m/px, elevation 4.44–36.38 m NAVD88 | 2026-08-08 | public-domain | 1,049,530 | `884ddfaea2d92e8c` |

## Scene

- OSM ways read: 2,267
- Roads classified: 517 (21 highway ways dropped as unrendered classes)
- Road centreline before tiling: 39,220 m
- Buildings accepted: 1,015, of which 995 carry a surveyed height
  - height source: datasf-lidar 964, osm-height 30, osm-levels 1, default-storeys 20
- DEM: 33,489 lattice nodes, 4.47–34.29 m, 16 despiked as holes
- Prop placements: 1,825

## Per tile

| Tile | Neighbourhood | Bldg | Road m | Props | LOD0 tris | LOD1 tris | LOD0 calls | Bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `sf_m002_p005` | Mission | 108 | 3,349 | 203 | 5,620 | 1,384 | 2 | 447.0 KB |
| `sf_m002_p006` | Mission | 133 | 2,614 | 219 | 5,719 | 1,481 | 2 | 473.6 KB |
| `sf_m002_p007` | Mission | 150 | 3,356 | 206 | 6,917 | 1,921 | 2 | 570.1 KB |
| `sf_m001_p005` | Mission | 64 | 3,398 | 237 | 3,599 | 943 | 2 | 290.5 KB |
| `sf_m001_p006` | Mission | 108 | 3,875 | 234 | 5,077 | 1,335 | 2 | 416.6 KB |
| `sf_m001_p007` | Mission | 130 | 4,295 | 268 | 6,237 | 1,514 | 2 | 501.6 KB |
| `sf_p000_p005` | Mission | 145 | 3,072 | 183 | 5,856 | 1,632 | 2 | 495.2 KB |
| `sf_p000_p006` | Mission | 70 | 3,496 | 118 | 3,797 | 965 | 2 | 303.8 KB |
| `sf_p000_p007` | Mission | 106 | 2,930 | 157 | 4,651 | 1,275 | 2 | 388.6 KB |

Totals: 5,760 terrain, 13,782 road and 40,381 building triangles across both rings; 3.73 MB of geometry, 35.6 KB of instance buffers, 36.7 KB of manifests.

## Budgets

| Check | Measured | Limit | Result |
| --- | ---: | ---: | --- |
| worst tile, ring 0 triangles | 6,917 triangles | 5,500 | **FAIL** |
| worst tile, ring 1 triangles | 1,921 triangles | 1,400 | **FAIL** |
| worst tile, draw calls | 2 calls | 2 | pass |
| worst tile, materials | 1 materials | 2 | pass |
| worst tile, payload | 583,796 bytes | 409,600 | **FAIL** |
| projected resident triangles (worst case) | 356,961 triangles | 280,000 | **FAIL** |
| projected resident draw calls (amortised instancing) | 143 calls | 150 | pass |
| projected resident draw calls (per-tile instancing) | 197 calls | 150 | **FAIL** |

The two residency rows extrapolate this bake's measured per-tile figures to a full 1.5 km streaming disc: 28 tiles at ring 0 and 85 at ring 1. This bake contains 9 tiles, so those two rows are arithmetic over measured numbers, not measurements.

### 15 violations

- `sf_m002_p005`: ring 0 triangles — 5,620 triangles against a limit of 5,500
- `sf_m002_p005`: payload — 457,767 bytes against a limit of 409,600
- `sf_m002_p006`: ring 0 triangles — 5,719 triangles against a limit of 5,500
- `sf_m002_p006`: ring 1 triangles — 1,481 triangles against a limit of 1,400
- `sf_m002_p006`: payload — 484,939 bytes against a limit of 409,600
- `sf_m002_p007`: ring 0 triangles — 6,917 triangles against a limit of 5,500
- `sf_m002_p007`: ring 1 triangles — 1,921 triangles against a limit of 1,400
- `sf_m002_p007`: payload — 583,796 bytes against a limit of 409,600
- `sf_m001_p006`: payload — 426,567 bytes against a limit of 409,600
- `sf_m001_p007`: ring 0 triangles — 6,237 triangles against a limit of 5,500
- `sf_m001_p007`: ring 1 triangles — 1,514 triangles against a limit of 1,400
- `sf_m001_p007`: payload — 513,655 bytes against a limit of 409,600
- `sf_p000_p005`: ring 0 triangles — 5,856 triangles against a limit of 5,500
- `sf_p000_p005`: ring 1 triangles — 1,632 triangles against a limit of 1,400
- `sf_p000_p005`: payload — 507,062 bytes against a limit of 409,600

## Triangle split, per ring, mean per tile

| Ring | Terrain | Roads | Buildings | Total | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 | 512 | 1,414 | 3,349 | 5,275 | 349.7 KB |
| 1 | 128 | 117 | 1,138 | 1,383 | 74.1 KB |

Across the whole bake, both rings together:

- terrain:      5,760  (9.6 %)
- roads:       13,782  (23.0 %)
- buildings:   40,381  (67.4 %)

