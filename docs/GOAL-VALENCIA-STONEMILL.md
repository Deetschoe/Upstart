# Goal — The Stonemill Block: Valencia St, 16th → 17th

**One sentence:** Stand on the sidewalk outside Stonemill Matcha (561 Valencia St), do a
full 360° turn, and believe you are there — every building, trash can, bike rack, tree,
lamp, and road marking present and recognizable — rendered GTA-stylized, inside every
GrandFun performance budget, with all bespoke 3D content generated through the Meshy AI
API on a $20 credit budget.

This goal is the template for how every future SF block gets authored. The pipeline,
tests, and budget discipline built here are reused; the models are not one-offs, they are
the first entries in the city prop library.

---

## Ground rules (inherited, not negotiable)

1. **"Exact parity" means recognizability parity, not photorealism.** CLAUDE.md bans PBR,
   normal maps, and textures above 1K — on purpose. The acceptance standard is: a person
   who knows this block identifies every feature instantly from the render. Proportions,
   placement, silhouette, signage, and palette are exact; surface response is stylized.
2. **All budgets from CLAUDE.md apply to this block specifically**: ≤ 150 draw calls,
   ≤ 350k triangles, ≤ 20 materials, exactly 1 shadow caster, ≤ 400 KB per tile payload,
   60 fps on M1 Air. The block ships inside those numbers or it does not ship.
3. **Reference imagery must be user-captured photos.** Google Street View imagery may not
   be scraped, downloaded, or fed to Meshy as image input — that violates Google's ToS and
   taints the asset chain. Thomas photographs the block (or sources CC0/owned photos);
   those photos are the ground truth for both generation and parity review.
4. **Ownership:** engine/editor work is Claude Code's. The Meshy client is offline Node
   tooling and lives in `scripts/meshy/` (Node code is only allowed in `pipeline/`,
   `server/`, `scripts/`; `pipeline/` belongs to Codex #1, so we stay out of it). Placement
   ships as append-only deltas in `content/deltas/`; generated assets land in
   `content/models/`. New interactions get specced in `docs/GAMEPLAY.md` before they get
   built. Anything needing a `packages/shared` contract change goes through review.
5. **Meshy budget: $20, hard.** Verify the real credit balance via the API before the
   first paid task. Maintain `scripts/meshy/ledger.json` (task id, prompt, credits, output
   path) appended after every task. Stop all generation at 80% spend until remaining needs
   are re-planned; never exceed 100%.

---

## Part 1 — Ground truth: the block census

**Objective:** a checked-in, photo-backed inventory of everything on the block, so
"every trash can" is a countable claim, not a vibe.

Deliverables:

- `docs/stonemill-block/reference/` — user-captured photos: each facade straight-on, each
  corner, 8 compass headings from the spawn point on the sidewalk outside 561 Valencia,
  and close-ups of every prop type.
- `docs/stonemill-block/CENSUS.md` — one row per physical feature: id, type (building /
  prop / surface / marking), count, position (measured or estimated ENU metres from the
  City Hall origin via the existing pipeline conversion), dimensions, photo reference,
  and which Meshy asset will represent it. Buildings reference the existing authored
  boxes by feature id — footprints and heights are already correct and are **pinned**;
  nothing regenerates them.
- Prop taxonomy with expected entries (verified against photos, not memory): SF green
  public trash cans, inverted-U bike racks, locked bikes, street trees + basins, street
  lamps, parking meters/pay stations, fire hydrants, crosswalks, bike-lane markings, curb
  paint, parklets, awnings, storefront signage, newspaper boxes, utility poles/boxes.

**Hit point HP1:** CENSUS.md exists, every row has a photo reference, and the two of us
have agreed the list is complete. No Meshy credit spent before HP1. **Blocked on Thomas
supplying photos** — everything after Part 2 waits on this.

---## Part 2 — The Meshy pipeline: `scripts/meshy/`

**Objective:** a small Node CLI that turns a census row into a budget-compliant GLB, with
the credit ledger built in. Built against the Meshy REST API (text-to-3D, image-to-3D,
retexture endpoints) with the token in `MESHY_API_KEY` (env var, never committed).

Deliverables:

- `scripts/meshy/generate.ts` — submit task (text-to-3D preview → refine, or image-to-3D
  from a census photo), poll to completion, download GLB. Always request the lowest
  polycount option Meshy offers.
- `scripts/meshy/optimize.ts` — post-process every download: decimate to the asset's tri
  budget (gltfpack/meshoptimizer), strip normal/metal/rough maps (rule #4), resize
  textures to ≤ 512px for props / ≤ 1K for facades, re-encode, and **fail loudly** if the
  result exceeds its budget row. No hand-tuned one-offs; if a model needs manual fixing,
  the optimizer gets the fix.
- `scripts/meshy/ledger.json` + a `balance` subcommand that prints remaining credits from
  the API.
- Per-asset budget table checked in next to the census: e.g. trash can ≤ 800 tris,
  bike ≤ 1,500, bike rack ≤ 300, tree ≤ 1,200 (or reuse the engine's existing trees),
  lamp ≤ 600, hydrant ≤ 500, parklet ≤ 2,500. Totals must leave headroom: the whole block
  target is ≤ 250k tris so the player, car, and neighbors fit under 350k.

Spend plan (assume ~1,000 credits for $20; verify via API): props ≈ 15 credits each
refined → ~20 unique props ≈ 300 credits; facade texture passes ≈ 15–20 each → ~12
buildings ≈ 220 credits; retries/rejects reserve ≈ 200; **unspent floor ≈ 200**. One
preview-quality test asset first to validate the whole pipe before batch spend.

**Hit point HP2:** one throwaway prop (SF trash can) goes prompt → Meshy → optimizer →
GLB in `content/models/` → visible in the running game via a delta, ledger updated,
under its tri budget. Total spend so far ≤ 30 credits.

---

## Part 3 — Props: every object on the block

**Objective:** every census prop generated, optimized, instanced, and placed.

- One GLB per prop **type**, instanced per occurrence (InstancedMesh / merged static
  geometry — 8 trash cans is 1 draw call, not 8). Placement is authored in the existing
  editor and saved as deltas; every placed feature is pinned and attributed.
- Palette discipline: after optimization, prop textures merge into at most 2 shared
  atlases so the block's material count stays ≤ 20 alongside buildings and roads.
- Reuse before generate: trees, and anything the engine already renders acceptably, do
  not get Meshy credits.

**Hit point HP3:** standing at spawn, every prop row in CENSUS.md is present at its
position with correct scale. Automated check: a vitest that loads the block's deltas and
asserts per-type instance counts equal the census counts. Draw-call and tri numbers from
the F3 overlay recorded in the PR.

---

## Part 4 — Buildings: the boxes get faces

**Objective:** each existing building box on the block segment becomes its real building —
exact dimensions preserved, storefronts recognizable, Stonemill itself detailed enough to
be the hero.

- Geometry: keep the authored box footprint/height (pinned). Add only cheap silhouette
  geometry where the real building demands it — bay windows, cornices, awnings — as low-
  poly extrusions, ≤ 3k extra tris per building.
- Texture: Meshy retexture/texture endpoints (photo-prompted from Part 1 references)
  produce one ≤ 1K stylized facade texture per building; ground floors (storefront glass,
  signage, door) get the texel density, upper floors share it. Baked into ≤ 2 facade
  atlases.
- Signage must be legible and correct — "Stonemill Matcha" reads as itself. If Meshy
  can't produce clean type, signage becomes small authored textures composited onto the
  facade texture in the optimizer step; do not burn retry credits chasing generated text.
- Stonemill hero treatment: its storefront gets its own material slot, a door, interior-
  facing window backdrop (a single textured plane — no modeled interior), and warm
  emissive window glow for evening.

**Hit point HP4:** the 8-heading turn shows every building on the block wearing its real
facade at real proportions; side-by-side photo/render sheet reviewed and each building
individually signed off. Still ≤ 20 materials total, per-tile payload ≤ 400 KB
(`pnpm check:budget` green).

---

## Part 5 — The street itself

**Objective:** road, sidewalk, and markings match the block: asphalt tone, crosswalks at
both corners, bike lanes and their markings as they exist today (per the photos, not per
memory — Valencia's lane layout has changed repeatedly), curb paint, tree basins,
sidewalk scoring.

- Surfaces are flat geometry with tileable ≤ 1K textures + decal quads for markings — no
  Meshy meshes for the ground; credits go where geometry matters.
- Textures may come from Meshy's texture generation or be hand-authored, whichever hits
  the look in fewer credits.

**Hit point HP5:** ground plane at spawn is indistinguishable-in-kind from the reference
photos (same markings, same layout), ≤ 3 materials for all street surfaces.

---

## Part 6 — Interaction: the block is alive

**Objective:** the block is a place you _do_ things, not a diorama. Specced in
`docs/GAMEPLAY.md` first (it is the spec), then built.

Scope, in priority order:

1. **Bike jacking.** Locked bikes at the racks; interact to break the lock (reuses the
   punch), bike becomes rideable — riding reuses the vehicle mount/board flow the car
   already has, with bike-appropriate speed/turn numbers. This is the headline
   interaction; it ships.
2. **Trash cans** join the existing trash-punch-eat loop (they are already a gameplay
   noun — the block's cans must be punchable and yield the existing loot).
3. **Ambient life, cheap:** Stonemill door opens on interact with a chime + coffee-shop
   ambience inside a small audio radius; parking meters and newspaper boxes are punchable
   with a hit reaction. No NPCs in this goal (population is its own roadmap item).

**Hit point HP6:** a player can walk up, punch a lock, steal a bike, ride it down the
block at 60 fps, ditch it, and punch a trash can — all captured in one continuous
recorded clip attached to the PR.

---

## Part 7 — Verification: parity you can rerun

**Objective:** "it matches" is a command, not an opinion.

Two layers:

1. **Parity acceptance sheet (human-graded, one-time per milestone).**
   `docs/stonemill-block/PARITY.md`: for each of the 8 compass headings, reference photo
   beside engine render at matched position/FOV, plus one checklist row per census
   feature (present / positioned / proportioned / colored). 100% of rows pass or the gap
   is listed with a fix task. Honesty rule: pixel-diffing a stylized render against a
   photograph is meaningless, so nobody pretends otherwise — humans grade parity once.
2. **Golden-image regression (automated, forever).** Once a heading passes the sheet, its
   render is frozen as a golden. `scripts/parity-shots.ts` boots the game headless
   (Playwright, deterministic camera + fixed time-of-day + seeded anything), captures the
   8 headings, and compares SSIM ≥ 0.98 against goldens. Runs in CI; a regression that
   moves a trash can or breaks a facade texture fails the build. The census-count vitest
   from HP3 also lives here.

Plus the standing gates: `pnpm verify` green, `check:budget` green, F3 numbers (frame
time, draws, tris, memory, tiles) recorded on M1 Air and pasted into the PR — measured,
not asserted.

**Hit point HP7 (goal complete):** PARITY.md fully signed off, golden tests green in CI,
all budget numbers in-limit and recorded, HP6 clip captured, Meshy ledger total ≤ 100% of
$20 with the final balance printed. The 360° turn feels like Valencia Street.

---

## Sequencing and dependencies

```
HP1 census (needs Thomas's photos)
 └─ HP2 meshy pipeline proven (1 test asset)
     ├─ HP3 props            ─┐
     ├─ HP4 building facades ─┼─ HP6 interactions (needs HP3 bikes/cans)
     └─ HP5 street surfaces  ─┘
         └────────────────────── HP7 parity + perf sign-off
```

HP3/HP4/HP5 are parallelizable once HP2 lands. Credit spend is front-loaded into
HP2–HP4; HP5–HP7 are mostly zero-credit engineering.

## Out of scope (deliberately)

- Adjacent blocks, NPCs/pedestrians, traffic, interior spaces beyond window backdrops,
  time-of-day systems beyond what exists, and any renderer feature the non-negotiables
  ban. Each is either its own roadmap item or permanently out.
