# GrandFun — gameplay spec

The mechanics an agent needs in order to implement anything player-facing. This is the
code repository's copy; the prose rationale lives in `~/Documents/Games/GrandFun/GAME.md`
and `ENGINE.md`. Where they disagree, they are both wrong and someone needs to reconcile
them.

Nothing here is built yet. This is the target.

---

## Input map

| Input         | Action                                                     |
| ------------- | ---------------------------------------------------------- |
| `W A S D`     | Move. Camera-relative; the character turns to face travel  |
| `Shift`       | Sprint. Held, not toggled. Drains stamina                  |
| `Space`       | Jump                                                       |
| `Q`           | **Punch.** Tap once → single punch. Tap repeatedly → combo |
| `E`           | **Consume** the selected inventory item                    |
| `T`           | **Chat.** Opens the public channel input, bottom-left      |
| `1`–`5`       | Select inventory slot                                      |
| `F3`          | Debug overlay                                              |
| _(undecided)_ | Toggle builder mode                                        |

Movement steers a **heading plus a speed scalar**, not a velocity vector. Lerping a
vector's components makes its magnitude dip whenever direction changes, so a hard turn at
a sprint passes through near-zero speed — the character stalls mid-stride and the animator
flickers across its walk/run thresholds. Steering a heading keeps speed flat through the
turn, so a sprint curves instead of stopping. Below 0.6 m/s the heading snaps rather than
turns: arcing out of a standstill reads as indecision.

**There is no walk-backwards.** Pressing `S` turns the character around and swings the
camera rather than reversing. This is a deliberate simplification: it removes a clip, and
turn-to-face already handles every other direction, so backwards is the only case that
would need special handling.

**While chat is open, movement keys go to the text field only.** The classic bug is `W`
typing a letter _and_ stepping the character into traffic.

---

## Health

- **100 HP**, shown as a bar on the HUD.
- Damage plays `hitReaction`. Reaching 0 plays `death`.
- This is not a combat game. Health exists so the food loop has stakes and so the drunk
  state has a real cost.

## Combat

One button, no combos to learn, no blocking, no weapons. Adding any of those is a separate
decision and not a natural extension.

| Input                 | Clip          |
| --------------------- | ------------- |
| `Q` tapped once       | `punch`       |
| `Q` tapped repeatedly | `punchCombo`  |
| Taking damage         | `hitReaction` |
| 0 HP                  | `death`       |

The combo is driven by **input cadence, not a state machine the player has to learn** —
repeated taps inside the combo window continue `punchCombo`; a gap drops back to `idle`.

## Trash bags and food

The first thing to do in the city that is not driving, and it works before any economy
exists.

- Trash bags spawn as ambient objects around the city.
- **Placeholder is a sphere.** Nothing in the mechanic depends on the art.
- **2–4 hits** to break, randomised so it does not feel like a metronome.
- Breaking one spawns **food**, picked up into inventory.

## Inventory

- **Exactly 5 slots.** Not a grid, no weight, no crafting.
- `1`–`5` selects, `E` consumes.
- Renders as a strip along the bottom of the HUD.

## Consuming

**Eating and drinking are the same action for now.** One `consume` verb, one animation
path. Food restores health. The distinction only matters once drinks make you drunk, and
splitting the verb before then buys nothing.

The loop: low health → find trash → punch it → eat → keep going.

## Drunk state

Drinking makes you drunk, and being drunk is **bad for you** — that is the point, not a
punishment bolted on afterwards.

- The drunk clip set replaces normal locomotion: the walk wanders, turns overshoot, the
  idle sways.
- It should cost health over time and make driving genuinely harder, not merely wobbly on
  screen.
- **Load the drunk set lazily**, on first drink. Most sessions never touch it and it must
  not cost anything against the 5 s time-to-first-drive budget.

---

## Modes

The player is either **in the city** or **editing it**. Builder mode is not a separate
application or URL. `ROADMAP.md` puts editor mode before the game deliberately: the
fastest loop is standing on a corner, switching to builder, fixing the corner, switching
back.

The toggle key is undecided. `B` is too close to typing reflexes; `Tab` is spoken for by
the browser.

---

## Animation set

All packs share one **41-bone `mixamorig:` skeleton**, verified identical across the male,
female and drunk exports. One clip set therefore drives every body mesh, and a clip
exported from the female rig plays correctly on the male mesh — which is why the combat
clips below are sourced from the female pack and used by both.

**Priority: the male character is the reference.** The female set is deliberately
half-complete for now and should degrade gracefully — fall back to the shared clip rather
than blocking on a missing female-specific one.

### Tier 1 — required

`idle`, `walking`, `running`, `punch`, `punchCombo`, `ribHit`, `death`. Enforced at load:
a character GLB missing any of these throws rather than rendering a T-pose.

All previously-missing clips have arrived. The male export now carries 28 clips including
`fightingIdle`, `enteringCar`, `exitingCar` and `driving`, so nothing blocks driving except
the vehicle itself.

### Tier 2 — polish, cheap

Turn-in-place (`leftTurn`, `rightTurn`, and 90° variants), `jump`, `jumpingUp`,
`hardLanding`, `fallingToRoll`, strafe walk left/right.

Strafe clips exist, so a 2D blend space is possible. Prefer turn-to-face for normal
locomotion anyway; reserve strafing for combat stance, where sidestepping reads correctly.

`jump` is wired to the controller's **takeoff edge**, not to the Space key: pressing Space
mid-air is refused by the controller, and driving the clip off the key would animate a
jump that never happened. The clip runs 1.87 s against 0.56 s of airtime — Mixamo authors
a complete action, anticipation and recovery included — so it plays at 2×. `hardLanding`
is deliberately **not** fired on touchdown, because `jump` already contains its own
landing; it is reserved for falls the jump clip does not cover.

### Tier 3 — drunk, lazy-loaded

Fourteen clips. Not loaded until the player drinks. `drunk walk backwards` is **excluded**
along with the other reverse clips, per the no-walk-backwards rule above.

### Rig notes

- **41 bones against a 20-bone budget.** Dropping the finger chains (index + thumb, 16
  bones) reaches 25 and is invisible at 1,500 tris. Treat 25 as the working number.
- Animation FBX should export **without skin**. The locomotion clips do; the combat clips
  (`Punch`, `Punch Combo`, `Rib Hit`, `Death`) were exported _with_ skin and carry a
  redundant mesh. The converter strips it, but re-exporting would make them ~4× smaller.
- Bone names use the `mixamorig:` prefix **with the colon** in the GLB. Three.js strips it
  on load — `PropertyBinding.sanitizeNodeName` removes the reserved `.:/[]` — so the bone
  arrives as `mixamorigHips`. That is harmless, because the loader applies the same
  transform to track names. **Assert on the loaded spelling, not the authored one**, or
  validation rejects a perfectly good rig. A `mixamorig_Hips` (underscore, from a bad FBX
  export) is the genuinely broken case and is what `assertRig` exists to catch.
- The source models are authored at **3.83 m**, roughly twice human size. The converter
  normalises to 1.8 m. The runtime asserts the loaded height and refuses anything outside
  ±0.35 m, because a unit mistake is always off by 100× or 2× and never by a little.
- Source FBX is **not rigged** in `Malebasemodel.fbx` / `Femalebasemodel.fbx`. The rigged,
  skinned bodies are the `untitled.fbx` in each pack.
