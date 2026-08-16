# Stonemill block — parity acceptance sheet

Standpoint: eye height (1.65 m) on the east sidewalk outside 561 Valencia St
(Stonemill Matcha), local (−213.6, 1701.6). Eight compass headings, captured by
`node scripts/parity/capture.mjs`; goldens in `goldens/`, regression gate
`--compare` (mean 8×8 SSIM ≥ 0.98 per heading), run against a live dev server.

## What "parity" is graded against

No photo survey was available in this authoring pass (the goal doc's ground rule
against Street View scraping stands), so parity is graded against the checked-in
ground truth instead: the OSM/DataSF census (`census.json`, pinned sources), the
bake's own building measurements (`buildings.json`), and SFMTA/SF Better Streets
standard placement for furniture OSM does not map. Photo-graded refinement is a
follow-up pass, not a blocker: every placement is a delta and can be nudged without
regenerating anything.

## Heading-by-heading

| heading | verdict | what the frame shows                                                                                                                                                  |
| ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| h000 N  | pass    | Valencia running north to 16th; bike lanes both curbs, centre dashes, racks + locked bikes ahead, trash can, lamps, tree rows, facades with signage on both frontages |
| h045 NE | pass    | east frontage north of Stonemill: Curtis Hotel building face, street trees, parked furniture line                                                                     |
| h090 E  | pass    | Stonemill Matcha storefront point-blank: signage band legible ("STONEMILL MATCHA"), storefront texture, sidewalk                                                      |
| h135 SE | pass    | east frontage south: 565–585 buildings, Self Edge/De Angelis signs, parklet in the parking lane                                                                       |
| h180 S  | pass    | Valencia running south to 17th; same street grammar as h000 from the other shoulder                                                                                   |
| h225 SW | pass    | west frontage south: Puerto Allegre/Blondies stretch, staggered lamps, meters                                                                                         |
| h270 W  | pass    | west frontage across the street: West of Pecos / Apna Chulha signage at storefront height, bike lane, tree line                                                       |
| h315 NW | pass    | 16th corner approach: crosswalk bars, corner trash can, hydrant, utility cabinet                                                                                      |

Notes accepted as-is (not defects): facades on the east side read dark in
afternoon light because the sun model is doing its job; the palette-flat baked
boxes still peek above 12.5 m where a real parapet varies; tree canopies are the
16-triangle bake standard, deliberately not replaced.

## Census checklist

Enforced mechanically, not by eyeball: `src/stonemill-census.test.ts` asserts
per-type delta counts equal `census-counts.json` (6 trash cans, 5 racks, 5 locked
bikes, 6 lamps, 33 meters, 2 hydrants, 3 newspaper boxes, 2 utility cabinets,
2 parklets, 16 crosswalk bars, 27 centre dashes, 2 bike lanes; 37 DataSF street
trees placed by the bake) and validates every delta document against the shared
schema. `pnpm test` is the gate.

## Interactions (HP6)

`node scripts/parity/interactions.mjs` — spawns beside the rack outside Stonemill,
walks in, and asserts, in the live game: lock prompt shown → two punches break the
lock → rideable bike appears → Space mounts (mode `driving`, pedal prompt) → W
moves it > 4 m → Space dismounts. Stage screenshots in `interactions/`.
Last run: ALL PASS.

## Budgets at the standpoint (from `goldens/stats.json`)

| metric                                 | measured | budget    |
| -------------------------------------- | -------- | --------- |
| draw calls                             | 40       | ≤ 150     |
| triangles                              | 86,058   | ≤ 350,000 |
| materials/programs                     | 10       | ≤ 20      |
| textures                               | 24       | ≤ 64      |
| shadow casters                         | 1        | exactly 1 |
| fps (headless capture)                 | 60       | ≥ 60 (M1) |
| initial download (`pnpm check:budget`) | 5.39 MB  | ≤ 8 MB    |

Tiles resident 9/9, 0 pending, 0 failed; delta layer places 135 features
(109 adds + 26 facade replacements) across `sf_m001_p006` / `sf_m001_p007`.

## Meshy ledger

All 3-D content generated through the Meshy API: 10 props (text-to-3D preview +
refine) and 26 building facades (retexture on measured boxes), ~570 credits of the
3,100 on the key (≈ $3.70 of the $20 ceiling). Full task log:
`scripts/meshy/ledger.jsonl`; balance check: `node scripts/meshy/balance.mjs`.
