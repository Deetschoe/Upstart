# 01 — Character select

Before the world appears, the player types a name and picks one of a few anime avatars.
The chosen avatar is a VRM, loaded through `@pixiv/three-vrm` into the existing character
runtime, animated by the clip set that already ships, and carried to other players on the
join message. Nothing here touches the frozen binary snapshot layout; the name and the
avatar choice ride the relay's text control frames. The two things that decide whether
this ships are not code: whether every avatar's licence is clear, and whether the frame
budget survives ten of them on screen.

## Depends on

- **`goals/multiplayer/`** — the relay, the join handshake, and the roster text message.
  Only Steps 9 and 10 need it; Steps 1–8 are single-player and can land first.
- `packages/engine/src/character/` as it stands: `loader.ts` (GLB + rig assertion + height
  normalisation), `animator.ts`, `clips.ts` (`REQUIRED_CLIPS`), `rig.ts` (`mixamorig`
  spot-check), `controller.ts`.
- `RuntimeOptions.characterUrl` (`packages/engine/src/runtime/runtime.ts:78`, default
  `/models/character-male.glb` at line 175) — the seam that already exists for "which
  character".
- `packages/engine/src/ui/chat.ts` and `packages/engine/src/hud/hud.ts` as the precedent
  for engine-owned DOM UI.
- `packages/shared/src/provenance.ts` — `AssetProvenance`, `ASSET_LICENCES`,
  `isAssetProvenance`, `AssetOptimizationRecord`.
- A bake to stand on. Without `pipeline/out/`, `runtime.city` is `null` and you get an
  avatar on empty ground, which is fine for every step except the budget measurements.

## Decision record

**VRM 1.0 via `@pixiv/three-vrm`, not plain GLB with custom morph targets.** The full
argument and the rejected alternatives are in [README.md](./README.md#decision-record).
The short version: a VRM states its own licence in `vrm.meta`, and it names its own
expressions, so the fifth avatar costs the same as the first.

**Five avatars, curated and cleared, not an uploader.** Five is enough to feel like a
choice and few enough that every remote player in a 30-player instance is wearing one of
five VRMs the client has already downloaded. That is the property that makes the memory
work: five geometries and five material sets on the GPU, not thirty.

**Avatar binaries are served from `/avatars/`, outside `dist/`.** `public/models/` is
already 4.3 MB of Mixamo GLBs and every byte of it counts against the 8 MB gate, because
`scripts/check-bundle-budget.mjs` sums _every file in `dist/`_. Five VRMs at 1.5 MB each
would be an instant CI failure. Baked city tiles solved this first — they are fetched from
`/bake/` and are deliberately not part of the bundle — and avatars follow the same rule.
Only the picker's thumbnails (five WebP stills, ~30 KB each) go in the bundle.

**Rejected — put the VRMs in `public/` and raise the budget.** The budget is the feature.

**Rejected — one VRM and recolour it.** Recolouring is free but "pick your character" from
five palette swaps is not a choice, and the picker screen is the first thing the player
sees.

**Remote players are `SkeletonUtils.clone`s driven by a pre-resolved morph binding table,
not a `VRM` object each.** `@pixiv/three-vrm`'s `VRM` wraps a humanoid and an expression
manager bound to particular loaded nodes; there is no supported clone. Re-parsing the
ArrayBuffer per player is 30 parses of identical bytes. Instead: parse each distinct VRM
**once**, ask its `expressionManager` which morph targets each of the expressions we care
about drives, freeze that into a `(mesh name, morph index, weight)[]` table, and then give
each remote player a skeleton clone plus that table. Step 7 ends in a measured number
precisely because this is the least certain decision in the document.

**Springbones are off for remote players and off by default for your own.** Hair and skirt
physics is per-frame CPU per bone chain, times up to ten avatars. It is the first thing to
switch on if there is headroom and the first thing to switch off when there is not.

**Rejected — retarget the clips offline in the pipeline instead of at load.** It would be
cleaner and `pipeline/src/characters/convert-character.py` already exists. But `pipeline/`
is owned by Codex #1 and this needs no contract change to do at runtime, where it is a
name-mapping pass over `AnimationClip` tracks. Revisit if Step 7 measures badly.

## Steps

### Step 1 — Write down the frame budget as it is today, before adding anything

**Outcome:** A recorded before-number for draw calls, triangles, materials and p95 frame
time with the current single GLB character in the Mission bake, so every later measurement
has something to be compared against.

**Do:** Run `pnpm --filter @grandfun/pipeline bake` if `pipeline/out/` is absent, then
`pnpm dev`, load `/`, walk to the middle of the bake, press F3 and record the `draws`,
`tris`, `materials`, `programs`, `textures`, `frame` and `p95` rows. Cross-check against
`pipeline/out/mission16th/report.md`, which already reports **197 projected resident draw
calls (per-tile instancing) / 143 (amortised) and 356,961 projected resident triangles**,
both marked FAIL. Write the observed numbers into a new
`docs/benchmarks/avatars-baseline-<date>.md` next to the existing
`phase0-2026-08-08.md`, including the GPU string and the canvas size, in the same shape
the Phase 0 report uses.

**Done when:** `docs/benchmarks/avatars-baseline-<date>.md` exists and contains measured
values for all seven rows plus the machine and canvas size, and the draw-call and triangle
numbers in it are reconciled with `report.md` — either they agree, or the document says
why they differ.

**Notes:** This is not ceremony. The city is already over two budgets; without a recorded
baseline, the first F3 red row after avatars land will be blamed on avatars, and half a
day will go into the wrong file. `SceneBudget` predicts from geometry and `renderer.info`
measures; when the two disagree, something is culling or double-drawing, and that
disagreement is itself the signal (`packages/engine/src/render/scene-budget.ts`).

### Step 2 — Clear every avatar's licence and commit its provenance record, before any binary exists

**Outcome:** Five `AssetProvenance` records that pass `isAssetProvenance`, committed, each
naming a real source, a licence from `ASSET_LICENCES`, and an attribution line where one
is required — and zero avatars that do not have one.

**Do:** Source five VRMs whose licence is genuinely one of `CC0-1.0`, `CC-BY-4.0`,
`CC-BY-SA-4.0`, `public-domain`, or `original-work` (commissioned, with the artist's
written licence to the project). For each, load the file once in a scratch script and read
`vrm.meta` — VRM 1.0 exposes `licenseUrl`, `authors`, `avatarPermission`,
`commercialUsage`, `modification`, `allowRedistribution`, `creditNotation`; VRM 0.x uses
`allowedUserName`, `commercialUssageName`, `violentUssageName`, `licenseName`,
`otherLicenseUrl`. Record what the file actually says, not what the download page said.
Then write `content/avatars/<avatarId>.provenance.json` for each, committed to git the way
`content/deltas/` is, with the VRM binaries themselves gitignored. Add
`packages/shared/src/provenance.test.ts` coverage — or a new
`content/avatars/provenance.test.ts` — that reads every `*.provenance.json` in the folder,
asserts `isAssetProvenance` on each, and asserts that the set of provenance files exactly
matches the set of avatars in the manifest from Step 4.

**Done when:** `pnpm test` passes with that test in place, and deleting one
`*.provenance.json` or setting one `licence` to a string not in `ASSET_LICENCES` makes it
fail. Verified by actually doing both and seeing red twice.

**Notes:** Expect this step to reject most of what you find. VRoid Hub's default terms are
not a CC licence, and `ASSET_LICENCES` has no `"unknown"` and no `"custom"` by design —
`provenance.ts` says so in its header. If the five avatars you want are under a licence
that is not on the list, that is a **`packages/shared` interface change**: a new entry in
`ASSET_LICENCES`, a `PROVENANCE_SCHEMA_VERSION` decision, review by the owners of every
consuming package, and a business answer about commercial use and modification rights.
Do not smuggle it in as `original-work`. `original-work` means _the submitter made it_.

### Step 3 — Decimate, resize and record the optimisation for each avatar

**Outcome:** Five VRMs that each fit the per-avatar budget, with an
`AssetOptimizationRecord` in their provenance file proving it.

**Do:** Run each VRM through `gltf-transform` (the tool `AssetOptimizationRecord.tool`
expects to name) to a per-avatar ceiling of **≤6,000 triangles, ≤2 materials, ≤1024 px on
the longest texture edge, ≤1.5 MB on disk**. Simplify with weld + simplify, resize textures
to 1024 or below, and drop any normal, metalness/roughness, occlusion or emissive map —
CLAUDE.md §4 forbids them, and MToon does not want them. Keep every morph target the
expressions in Step 7 need; a naive `prune` will delete unused morphs and take the face
with it. Fill `optimization` in each provenance file with the real
`triangleCountBefore`/`After`, `byteLengthBefore`/`After`, and `maxTextureDimensionPx`.

**Done when:** For all five avatars, `optimization.triangleCountAfter <= 6000`,
`optimization.maxTextureDimensionPx <= 1024`, and `optimization.byteLengthAfter <=
1_572_864`; the Step 2 test is extended to assert exactly those three inequalities and
passes; and each file still opens in a VRM viewer with its expressions intact.

**Notes:** 6,000 triangles is not arbitrary: ten visible avatars × 6,000 = 60,000, which is
the allocation in the README's budget table, and 60,000 is what is left over only if the
city comes down from 356,961. If an avatar cannot reach 6,000 without falling apart, that
is an avatar that does not ship — the same rule `provenance.ts` states for props that
cannot be simplified under budget.

### Step 4 — Put `AvatarId`, the avatar manifest and the name rules in `packages/shared`

**Outcome:** One reviewed contract that names the five avatars, and one hand-written
validator for player names, usable by the engine, the relay and the tests alike.

**Do:** Add `packages/shared/src/avatar.ts` with `AvatarId` (a branded string id in the
style of `packages/shared/src/ids.ts`), an `AvatarManifest` entry type
(`{ id, displayName, uri, thumbnailUri, format: 'vrm' }` with `uri` a **relative** URI
reference checked by the existing `isRelativeUriReference`, for the same vendor-neutrality
reason `TileManifest` uses one), `AVATAR_IDS` as a frozen tuple of the five, and
`isAvatarId` / `isAvatarManifest` guards written by hand with no schema library, matching
house style. In the same file add `NET_MAX_NAME_LENGTH = 16`, `isPlayerName` (non-empty
after trim, ≤16 code points, no control characters, no newlines), and export it from
`packages/shared/src/index.ts`. Bump `CONTRACT_VERSION` as a minor; no schema version
changes, because nothing binary moves.

**Done when:** `pnpm typecheck && pnpm test` passes, and a new
`packages/shared/src/avatar.test.ts` covers: a valid manifest, an absolute `uri` rejected,
an unknown `AvatarId` rejected, a 17-character name rejected, a name of only whitespace
rejected, and a name containing `\n` or `�` rejected.

**Notes:** The name is user input arriving from another player over a socket. It is a
trust boundary, so it is validated on receipt as well as on entry, and it is rendered with
`textContent` — never `innerHTML` — everywhere it appears. That is not lint pedantry; a
name field relayed to thirty other clients is the single most obvious XSS surface this
game will ever have.

### Step 5 — Serve the avatar binaries outside the bundle

**Outcome:** The five VRMs are fetchable at `/avatars/…` in development and in production,
and none of them is in `dist/`.

**Do:** Add a read-only `GET /avatars/…` middleware to `scripts/dev-server.ts` alongside
the existing `/bake/…` handler, serving a gitignored `content/avatars/bin/` directory
through the same `resolveWithin` confinement, `apply: 'serve'`, anything but `GET`
answered `405` — copy the `/bake/` handler's shape exactly rather than inventing a second
one. Gitignore `content/avatars/bin/` and add a `content/avatars/README.md` explaining
where the binaries come from, the way `content/models/` does. For production, the Coolify
deployment serves the same directory as a static path next to the bake. Add the five
picker thumbnails to `public/avatars/thumbs/` — those _are_ in the bundle, on purpose,
because the picker must render before anything is downloaded.

**Done when:** `curl -sI http://localhost:5173/avatars/<id>.vrm` returns `200` with a
non-zero `content-length`; `curl -X PUT http://localhost:5173/avatars/<id>.vrm` returns
`405`; `curl -sI 'http://localhost:5173/avatars/../../.ssh/id_rsa'` returns `400`; and
after `pnpm build && pnpm check:budget`, the reported total is within 200 KB of the
pre-avatar total and no `.vrm` appears in the top-ten file list the script prints.

### Step 6 — Load a VRM in `packages/engine`, and measure what the dependency costs

**Outcome:** `loadAvatar()` returns a VRM in the scene, toon-shaded, at the right height,
and the measured bundle cost of `@pixiv/three-vrm` is written down.

**Do:** Add `@pixiv/three-vrm` to `packages/engine/package.json` only — it imports `three`,
so it belongs where `three` is allowed. Extend the `THREE_ONLY_IN_ENGINE` rule in
`eslint.config.js` so its `group` also covers `@pixiv/three-vrm` and `@pixiv/three-vrm/*`;
the current pattern is `['three', 'three/*']` and would not catch it, which would let the
containment rule rot the first time someone imports it from `packages/game`. Write
`packages/engine/src/character/vrm-loader.ts` next to `loader.ts`: a `GLTFLoader` with
`loader.register((parser) => new VRMLoaderPlugin(parser))`, returning
`gltf.userData.vrm`. Reuse `loader.ts`'s discipline verbatim — measure the height with a
`Box3` and reject anything outside `CHARACTER_HEIGHT_M ± HEIGHT_TOLERANCE_M`, set
`castShadow` on the meshes and `receiveShadow` false, since exactly one shadow caster is
budgeted and the player is it. Do **not** run VRM meshes through `flattenMaterials`:
MToon is already the flat look, and converting it to `MeshLambertMaterial` throws away the
shade ramp. Register only the loader plugins needed — core and MToon — and leave springbone
out, so hair physics costs nothing until someone asks for it.

**Done when:** `pnpm dev`, `/?avatar=<id>` renders that avatar standing on the Mission
ground with visible toon shading and no console errors; the F3 `materials` row increases by
no more than 2; and `pnpm build && pnpm check:budget` prints a new total whose delta from
Step 1's total is recorded in `docs/benchmarks/avatars-baseline-<date>.md` as the measured
cost of `@pixiv/three-vrm`.

**Notes:** If that delta is large enough to threaten the 8 MB gate on its own, the fix is
a dynamic `import('@pixiv/three-vrm')` inside `loadAvatar` — the same trick
`src/main.ts:103` uses to keep the editor out of a cold load. Measure first; the editor
was worth splitting and this may not be. Also verify that `@pixiv/three-vrm`'s peer range
actually accepts the pinned `three@^0.185.1`; three-vrm tracks three closely and a
mismatch shows up as a runtime `undefined` deep inside the loader rather than as an
install error.

### Step 7 — Bind the existing clip set and the expression set to the VRM

**Outcome:** A VRM avatar walks, runs, idles and punches using the clips already in
`public/models/`, and eight named expressions can be set on it by name.

**Do:** Two mappings, in one file, `packages/engine/src/character/vrm-bind.ts`.

_Skeleton._ The shipped clips bind by `mixamorig…` node name (`rig.ts`); a VRM's bones are
named by the artist and addressed through `vrm.humanoid`. Build a
`Map<mixamorigName, vrmNodeName>` from `CORE_BONES` plus the rest of the humanoid set via
`vrm.humanoid.getNormalizedBoneNode(name)`, then produce retargeted clips by cloning each
`AnimationClip` and rewriting each track's node prefix. Retarget onto the **normalized**
humanoid rig, not the raw one — normalized bones have identity rest rotations, which is
the whole reason `@pixiv/three-vrm` exposes them, and it is what makes a Mixamo rotation
track land in roughly the right place. Feed the rewritten clips to `createAnimator`
unchanged; the animator's speed hysteresis, `AUTHORED_SPEED_MPS` and drunk-set merge all
still apply. Remember `vrm.update(deltaS)` in the frame loop, after the mixer.

_Expressions._ Ask `vrm.expressionManager` for each of `happy`, `angry`, `sad`,
`surprised`, `relaxed`, `blink`, `lookUp`/`lookDown`, `lookLeft`/`lookRight` and resolve
each to a frozen `(meshName, morphIndex, weight)[]` binding table. Expose
`applyExpressions(root, table, values)` that writes `morphTargetInfluences` directly, so
that a remote player can be a `SkeletonUtils.clone` of the same scene with no `VRM`
wrapper of its own.

**Done when:** the avatar's feet do not slide at walk and run speed (the same visual check
`measure-stride.mjs` exists for); `punch` plays and returns to locomotion; a temporary
debug key ramping `happy` from 0 to 1 visibly changes the face; and a unit test in
`vrm-bind.test.ts` asserts that retargeting a clip whose tracks are named `mixamorigHips.…`
produces tracks named for the VRM's actual node, with the same number of tracks and the
same key times.

**Notes:** This is the step most likely to go wrong and the one to timebox. Mixamo rest
poses and VRM normalized rest poses are both nominally T-pose but not identically so, and
the failure mode is subtle — shoulders slightly rolled, wrists twisted — not obviously
broken. If it cannot be made to look right in a day, the fallback is to author the clip
set against a VRM humanoid rig instead (VRMA, `@pixiv/three-vrm-animation`) and keep the
Mixamo set for the existing GLB characters. That is a bigger asset job, so try the
retarget first, but do not spend a week on it. Also: expression names are **presets**, and
an artist may simply not have authored `relaxed`; the binding table must tolerate a
missing expression by resolving to an empty list rather than throwing, the same way
`animator.ts` degrades when the female pack lacks a clip.

### Step 8 — Build the name-and-pick screen

**Outcome:** A first-run screen that takes a name, shows the five avatars, and starts the
world with the chosen one — with no camera, no microphone and no network in sight.

**Do:** Add `packages/engine/src/ui/character-select.ts` next to `chat.ts`, following the
same pattern: engine-owned DOM over the canvas, disposed with the runtime. One text input
validated live with `isPlayerName` from Step 4 (submit disabled and the reason shown when
invalid), five thumbnail buttons from `public/avatars/thumbs/`, keyboard-navigable with
arrow keys and Enter, each button labelled for screen readers. On submit, persist
`{ name, avatarId }` to `localStorage`, then start the runtime with that avatar. On a
later visit, pre-fill from `localStorage` and offer a one-key skip. Wire the choice through
the seam that already exists — `RuntimeOptions.characterUrl` becomes, or is joined by, an
avatar option resolved through the Step 4 manifest, with `/models/character-male.glb` kept
as the fallback when the manifest is unreachable or the VRM fails to load.

**Done when:** With a clean `localStorage`, loading `/` shows the picker and **no** 3D
world; entering a name and clicking an avatar spawns that avatar in the Mission; reloading
skips straight past the picker; entering a 17-character name or an empty one leaves the
submit disabled with a visible reason; and blocking `/avatars/` in DevTools still spawns
the fallback GLB character with an error line rather than a blank screen.

**Notes:** The picker is the first thing anyone sees, so it is also the first thing to
measure against "time to first drive < 5 s". Thumbnails are in the bundle for exactly this
reason; the VRM download begins on click, not on page load, and 1.5 MB is roughly a second
on a normal connection.

### Step 9 — Put ten avatars on screen and re-measure the budget

**Outcome:** A measured answer to "do avatars fit", with an F3 row of their own.

**Do:** Add a debug spawn (`?avatars=10`, in the spirit of Phase 0's `?props=`) that
places ten cloned avatars around the spawn point, spread across the five VRMs. Add an
`avatar` row to `packages/engine/src/debug/overlay.ts` showing avatar count, avatar draw
calls, avatar triangles and avatar materials against their own ceilings — the precedent is
the `edit-mat` row, which exists so that imported art's budget is visible separately from
the city's rather than silently spending the city's 20. Record `draws`, `tris`,
`materials`, `frame` and `p95` at 1, 5 and 10 avatars, with and without springbones,
appending to `docs/benchmarks/avatars-baseline-<date>.md`.

**Done when:** the report contains a table of those five metrics at 1, 5 and 10 avatars;
the avatar contribution at 10 is **≤20 draw calls and ≤60,000 triangles**; and the p95
frame time at 10 avatars is recorded against the 16.67 ms budget with a pass/fail verdict
stated in words. If it fails, the report names which of the three levers it fails on —
triangles, draws, or skinning/morph CPU — because the fix is different for each.

**Notes:** Do not expect the _total_ to pass. The city is 197 draws and 356,961 triangles
before any of this. What this step must establish is the **avatar contribution in
isolation**, so the conversation with whoever fixes the bake is about a number and not a
feeling. `SceneBudget.audit` will also object to skinned meshes that were not added through
the three-bucket registry — decide deliberately whether avatars become a fourth bucket or
an explicitly declared exception, and write the reason next to it.

### Step 10 — Carry the name and the avatar to the other players

**Outcome:** Every player in the instance sees every other player's chosen avatar and name,
with no change to the binary snapshot layout.

**Do:** Extend the relay's **text** control messages — the join message carries
`{ name, avatarId }`, and the roster message carries `playerId → { name, avatarId }` for
everyone present. Validate both with `isPlayerName` and `isAvatarId` on receipt in the
relay _and_ again on receipt in the client, and drop the connection rather than the field
on failure. On the client, resolve `avatarId` through the Step 4 manifest, fetch each
distinct VRM at most once, and give each remote player a `SkeletonUtils.clone` plus the
binding table from Step 7. Render the name as a billboard label above the avatar using
`textContent`, fading out beyond ~40 m so a crowded street is not a wall of text.

**Done when:** two browser windows joined to the same relay each render the other's chosen
avatar and typed name; the DevTools network panel shows each distinct `.vrm` fetched
exactly once even with four players wearing two avatars between them; a client that sends
`avatarId: "../../etc/passwd"` or a 200-character name is disconnected by the relay and
logged; and `NET_SCHEMA_VERSION` is still `1`, because nothing binary changed.

**Notes:** This is where the multiplayer goal and this one meet, and the meeting point is
deliberately the text channel. If a later feature wants the avatar id in the binary
snapshot for some reason, the answer is still no — it never changes during a session, and
paying 1 byte × 15 Hz × 30 players for a constant is 450 bytes a second of nothing.

## Out of scope

- **Face tracking and voice.** [02](./02-face-tracking.md) and [03](./03-voice-chat.md).
  Nothing in this document opens a camera or a microphone, and the picker must not mention
  either — the permission conversation belongs where the permission is used.
- **Avatar uploads or community avatars.** Five curated, cleared files. An uploader is a
  provenance-review workflow, a moderation problem and an optimiser pipeline, and it is a
  goal of its own.
- **Outfits, colour customisation, body sliders.** Pick one of five.
- **Persisting the name to a server.** There is no login and no server-side persistence
  (`docs/ARCHITECTURE.md` §6). `localStorage` and a re-send on join is the whole story, and
  two players may pick the same name; `PlayerId` is what is unique, not the name.
- **Fixing the city's budget overrun.** Step 1 and Step 9 measure it and name it. The bake
  is `pipeline/`, owned by Codex #1, and reducing 356,961 triangles is that owner's work.
- **Retargeting in the pipeline.** Considered and deferred in the decision record above.
- **NPC avatars.** `packages/game` has no owner and there are no NPCs
  (`docs/ARCHITECTURE.md` §6). Everything here is about players.
