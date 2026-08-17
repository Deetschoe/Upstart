# Part 02 — Animation sync

Remote avatars currently walk, run and (after Part 01) sit, driven by the interpolated path
and the three-value `state` byte. This part makes everything else a body does visible to
other players: punches, the drunk stagger, being airborne, seated poses that are actually
correct, and emotes if a clip already exists to carry them. Requires Part 01 — punches ride
the event channel, and drunk/airborne flags are worthless while the shell throws `state`
away.

**What rides where.** The sorting rule from the README: continuous state (drunk, airborne,
movement mode) rides the snapshot, because a late joiner or a lossy tick must converge on it
from any single frame. Discrete actions (a punch thrown, an emote) ride events, because they
happen once and replaying the latest state cannot reconstruct them. The snapshot has no
spare bytes — but the `state` uint8 spends 8 bits encoding three values, so the flags fit in
the byte that already exists, at zero wire cost, for the price of one batched schema bump.

---

### Step 1 — Redefine the `state` byte as a bitfield, and bump the schema once

**Outcome:** The 30-byte snapshot carries movement mode, drunk and airborne in its existing
`state` byte; `NET_SCHEMA_VERSION` is 2; and this is the goal's only bump.

**Do:** First, audit: read Parts 03–05 of this goal and confirm no other snapshot-layout
change is wanted (Part 03 uses the existing `vehicleId` byte; Parts 04–05 are pure events).
Record the audit's outcome in this file. Then in `packages/shared/src/net.ts`: keep
`NET_SNAPSHOT_LAYOUT` byte-identical, and redefine the `state` field's encoding — bits 0–1
are the movement state (`walking` 0, `driving` 1, `passenger` 2, exactly the old codes so
the bits happen to be wire-compatible for old values), bit 2 `drunk`, bit 3 `airborne`, bits
4–7 reserved-zero and rejected non-zero by the decoder. Extend `PlayerTransformSnapshot`
with `readonly drunk: boolean` and `readonly airborne: boolean`, update the guard, and add
`encodePlayerStateByte` / `decodePlayerStateByte` helpers beside
`PLAYER_MOVEMENT_STATE_CODES`. Bump `NET_SCHEMA_VERSION` to 2 in
`packages/shared/src/version.ts` — a field changed meaning, which is exactly the rule's bump
case. Update `packages/net/src/codec.ts` to use the helpers, and populate the flags from
`Runtime.localSnapshot()` (drunk: the same flag that drives `animator.setDrunk`; airborne:
the controller's grounded state, true also while flying).

> **Audit outcome (recorded at implementation):** confirmed. Part 03 rides the existing
> `vehicleId` uint8 and the `driving`/`passenger` codes already in bits 0–1; Parts 04 and 05
> are pure events (hit/damage/death/respawn, object hit/burst/pickup) plus a `world`
> catch-up on the control path. No other part claims a snapshot bit, so bits 4–7 are
> reserved-zero and this bump (1 → 2) is the goal's only one.

**Done when:** `packages/net/src/codec.test.ts` round-trips all 3 × 2 × 2 state
combinations plus a reserved-bits-set byte decoding to `null`;
`packages/shared/src/net.test.ts` (or the guard tests' existing home) asserts the helpers
are inverse; `NET_SNAPSHOT_BYTE_LENGTH` is asserted **unchanged at 30** so the ledger's
+0 B/s claim cannot drift; and a client at version 1 against the new relay is closed with
`4001` and the reload message (existing relay test re-run, version literal updated).

**Notes:** Interface change, review required, and risk #1 in the README — coordinate the
deploy so server and client ship in the same image, which the Dockerfile already guarantees.

---

### Step 2 — Drive remote drunk and airborne from the wire

**Outcome:** A drunk player staggers on everyone's screen, and a jumping or flying player
stops running in mid-air.

**Do:** In `packages/engine/src/net/remote-players.ts`, read `drunk` and `airborne` off the
`latest` snapshot per avatar. Drunk: call `avatar.animator.setDrunk(flag)` on change — the
animator already re-resolves the whole gait table off that flag, so the stagger, the drunk
idle and the drunk run thresholds all come along for free; the drunk clip set loads lazily
via the existing `addClips` path, shared once across the pool exactly as the base GLB is
(extend the loader wiring so remote animators receive the drunk clips when they arrive —
one fetch, ever). Airborne while `walking`: hold the `flying` clip via
`animator.hold('flying')` when airborne persists beyond ~0.4 s (a jump arc should stay the
jump-free gait, not flash the superman pose), release the hold on landing.

**Done when:** two tabs: tab B drinks twice (`/drink`, walk over, `F`) and tab A shows B's
avatar in the drunk shuffle within one snapshot of the gait flipping locally in B; B enters
creative and flies, and A shows the held flying pose while B is airborne, returning to
locomotion on landing; and `packages/engine/src/net/remote-players.test.ts` gains a case
asserting `setDrunk`/`hold` calls from pushed snapshots with the flags set, using the
existing GLB-free test rig.

**Notes:** The 0.4 s airborne debounce is client-side and needs no wire support; a jump's
0.56 s airtime will briefly hold flying near the apex, which reads fine and costs nothing.

---

### Step 3 — Punches on the event channel

**Outcome:** A remote player visibly throws the same punch, at the same spot, that their
owner threw.

**Do:** Extend `GameEvent` in `packages/shared/src/net-events.ts` with
`{ kind: 'swing', clip: 'punch' | 'punchCombo' }` (guard included; ~60 B, at most ~1/s per
player sustained — a swing boundary cannot come faster than the jab clip). Emit it from the
runtime wherever `createCombat`'s `step()` returns a `started` swing — one event per swing
_start_, never per contact; the combo's repeated contacts are the receiver's job to infer,
exactly as the local animator infers them from one clip. In `remote-players.ts`, expose
`playSwing(playerId, clip)`; the shell routes `onEvent` swings to it; the avatar plays the
clip through the same `animator.play` path the local player uses, falling back combo → jab
exactly as `createCombat.begin` does for packs without a combo. Set `setFighting(true)` with
the same 3 s tail so remote brawlers hold the guard stance.

**Done when:** two tabs: mashing `Q` in B shows jab-after-jab on B's avatar in A with no
wind-up restarts (events arrive per swing boundary, not per press), holding `Q` shows the
combo, and B standing still just after a punch shows the guard idle in A; the engine test
asserts `playSwing` plays `punch` when `punchCombo` is absent from the rig.

**Notes:** ±1 tick of transform skew (README risk #5) means the remote fist may land ~7 cm
from where the attacker saw it; nothing in this step depends on contact position — damage is
Part 04's problem and is judged by the attacker, not by the animation.

---

### Step 4 — Correct seated poses, and the passenger state

**Outcome:** `driving` and `passenger` render as a body seated at a plausible height, not a
body held in the driving clip at street level, and the `passenger` code finally has a
producer and a consumer.

**Do:** In `remote-players.ts`, when state is `driving` or `passenger`, keep the existing
`hold('driving')` (the pack has no separate passenger clip; the same seated pose is right
for both) — but stop planting the avatar's root at the wire position's ground orientation
alone: the wire transform of a seated player is authored by the sender as their in-car
transform, so render it as-is and trust the sender's seat math. In
`Runtime.localSnapshot()`, while driving, report the _seated character's_ world transform
(the car-attached pose the local renderer already computes), state `driving`, and — once
Part 03 exists — the shared `vehicleId`; until then `vehicleId` stays `null` and remote
cars are not drawn (unchanged from today).

**Done when:** two tabs: B drives past A and A sees a seated figure gliding at car height
and car heading — no walk cycle, no standing pose, no feet at street level under a floating
torso; stepping out returns B's avatar to locomotion within one snapshot.

**Notes:** Rendering the _car_ around the seated figure is Part 03 Step 3; until then a
seated ghost gliding down Mission Street is the honest intermediate state and worth seeing
in a tab, not skipping past.

---

### Step 5 — Emotes, only if a clip already carries them

**Outcome:** `/wave`-style emotes exist exactly if the shipped GLBs already contain a usable
clip; no new asset, no new download.

**Do:** Inventory the 31 male clips (`animator.ts`'s clip table / the GLB's clip names) for
one-shot social clips — a wave, a bow, anything non-locomotion and in place. If none exists,
write "none shipped; skipped" here and stop — an emote is not worth a new asset against the
8 MB budget. If one exists: `{ kind: 'emote', clip }` event (guarded against an allowlist of
clip names, never an arbitrary string), a chat command per emote, played locally and on the
remote avatar via the same one-shot `play` path as swings, refused while swinging or seated.

**Done when:** either the "skipped" line exists in this file, or: `/wave` in tab B plays the
clip on B's own body and on B's avatar in tab A, and sending a forged emote event naming
`death` is rejected by the guard in a `net-events` test — clip names from the network are an
allowlist, not a passthrough to the animator.

> **Inventory outcome (recorded at implementation):** none shipped; skipped. The clip
> vocabulary (`packages/engine/src/character/clips.ts`) carries locomotion, jumps, combat,
> car and drunk clips only — no wave, bow or any in-place social one-shot — and an emote is
> not worth a new asset against the 8 MB budget. The allowlist principle still landed with
> the swing event: `isSwingEvent` rejects any clip outside `punch`/`punchCombo`, with a
> `net-events` test proving a forged `death` is refused.

**Notes:** The allowlist is the security-relevant detail: `animator.play` can play `death`,
and a network-driven animator without an allowlist lets any client puppet fake deaths.

---

### Step 6 — Two-tab animation soak

**Outcome:** One scripted browser check demonstrates every claim in this part in a single
run.

**Do:** Script (a written checklist is fine; automate if the existing browser-test harness
reaches it cheaply): seed names in both tabs; B sprints a loop (gait), jumps (airborne
flash), drinks twice (stagger), punches thrice and holds a combo (swings + guard idle),
boards the car and laps the block (seated glide), exits, `/wave` if Step 5 shipped. A
observes each with the expected on-screen outcome from the steps above; then swap roles.

**Done when:** the checklist is committed at the end of this file with every line marked
observed, and the F3 overlay in the observing tab shows draws/tris unchanged from Part 01's
baseline within noise — this part adds zero geometry, zero materials and zero draw calls,
and the overlay is where that claim is checked rather than asserted.

---

## Test inventory

| File                                                        | Kind    | Covers                                       |
| ----------------------------------------------------------- | ------- | -------------------------------------------- |
| `packages/net/src/codec.test.ts` (extended)                 | Node    | bitfield round-trip, reserved bits, 30 bytes |
| `packages/shared` guard tests (extended)                    | Node    | state-byte helpers, swing/emote guards       |
| `packages/engine/src/net/remote-players.test.ts` (extended) | Node    | setDrunk/hold from flags, playSwing fallback |
| `server/src/relay.test.ts` (updated)                        | Node    | version-2 handshake, old client → 4001       |
| two-tab soak (Step 6)                                       | Browser | every visible claim, budget unchanged        |

---

## Step 6 checklist — two-tab animation soak

Seed `localStorage['grandfun.playerName']` in both tabs on `localhost:5173` against a local
relay. B acts, A observes; then swap roles. Mark each line when observed.

- [ ] **Gait:** B sprints a loop — A shows idle → walk → run transitions matching B's
      speed, feet not skating.
- [ ] **Airborne:** B jumps — A shows the gait held through the arc (at most a brief
      flying flash near the apex); B enters creative (`/gamemode creative`, double-tap
      Space) and flies — A shows the held flying pose while airborne, locomotion on landing.
- [ ] **Stagger:** B drinks twice (`/drink`, walk over, `F`, twice) — A shows B's avatar in
      the drunk shuffle within one snapshot of B's own gait flipping.
- [ ] **Swings:** B taps `Q` thrice — A shows jab-after-jab with no wind-up restarts; B
      holds `Q` — A shows the combo; B stands still just after — A shows the guard idle
      for ~3 s.
- [ ] **Seated:** B boards the car (`F`) and laps the block — A sees a seated figure
      gliding at car height and heading, no walk cycle, no feet at street level; B exits —
      locomotion within one snapshot. (The car itself is invisible to A until Part 03.)
- [ ] **Emote:** skipped — no social clip shipped (Step 5).
- [ ] **Budget:** F3 in the observing tab — draws/tris unchanged from Part 01's baseline
      within noise; this part adds zero geometry, zero materials, zero draw calls.
- [ ] Roles swapped, all of the above observed in the other direction.
