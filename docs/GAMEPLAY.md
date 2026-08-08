# GrandFun — gameplay spec

The mechanics an agent needs in order to implement anything player-facing. This is the
code repository's copy; the prose rationale lives in `~/Documents/Games/GrandFun/GAME.md`
and `ENGINE.md`. Where they disagree, they are both wrong and someone needs to reconcile
them.

Most of this is still the target rather than a description. Locomotion, jumping, punching,
health and driving exist; trash, food, inventory, chat, drunk and builder mode do not.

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
| `F`           | **Enter / exit** the nearest vehicle                       |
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

- **100 HP**. The HUD bar is not built yet; `runtime.health` is the value it will read.
- Damage plays `ribHit`. Reaching 0 plays `death`.
- The only damage source that exists is **being run over**: the car, above 4 m/s, overlapping
  a 1.9 × 4.4 m box, costs 18 HP with a 1.2 s cooldown so one pass is one hit rather than
  one hit per frame. It is a real trigger rather than a debug key, and it is testable today.
- This is not a combat game. Health exists so the food loop has stakes and so the drunk
  state has a real cost.

## Combat

One button, no combos to learn, no blocking, no weapons. Adding any of those is a separate
decision and not a natural extension.

| Input                 | Clip         |
| --------------------- | ------------ |
| `Q` tapped once       | `punch`      |
| `Q` tapped repeatedly | `punchCombo` |
| Taking damage         | `ribHit`     |
| 0 HP                  | `death`      |

The combo is driven by **input cadence, not a state machine the player has to learn** — a
second `Q` within 1.2 s continues into `punchCombo`; a gap starts a fresh jab. The window is
sized off the clip: `punch` runs 1.03 s, so anything shorter would make the combo
unreachable without interrupting the jab you just threw.

There is nothing to punch yet — no trash bags, no NPCs — so a punch currently connects with
nothing. The clips play; the hit test does not exist.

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

## Driving

One car spawns at `(6, 4)` so driving is reachable without a spawn system. `F` enters when
within 3.5 m and exits on the driver's side. While driving, `W`/`S` are throttle and brake,
`A`/`D` steer, and `Shift` is the handbrake — Shift because it is the only key already bound
to _hold_, and a car has no use for a sprint.

The seated character is **posed, not simulated**: the animator is pinned to the `driving`
clip via `hold()`, because anything that picks a clip from ground speed gets 20 m/s and
chooses a sprint. The seat is at car-local `(0.35, 0.2, -0.15)` — the cabin runs 0.82 m to
1.44 m and the seated pose is 1.07 m from root to crown, so the root has to drop to 0.2 m
for the head to clear the roof.

**`enteringCar` and `exitingCar` are not played yet.** Both carry ~13.3 m of baked root
translation: they are walk-up-to-the-door animations, not sit-downs, so playing them slides
the character across the street. Using them needs the translation stripped from the hips
track in the converter first. Entering and exiting snap for now.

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

All previously-missing clips have arrived. The male export carries 30 clips, including
`fightingIdle`, `enteringCar`, `exitingCar`, `driving` and the two in-place loops below.

### Tier 2 — polish, cheap

Turn-in-place (`leftTurn`, `rightTurn`, and 90° variants), `jump`, `jumpingUp`,
`hardLanding`, `fallingToRoll`, strafe walk left/right.

Strafe clips exist, so a 2D blend space is possible. Prefer turn-to-face for normal
locomotion anyway; reserve strafing for combat stance, where sidestepping reads correctly.

`jump` is wired to the controller's **takeoff edge**, not to the Space key: pressing Space
mid-air is refused by the controller, and driving the clip off the key would animate a jump
that never happened. `hardLanding` is deliberately **not** fired on touchdown, because
`jump` already contains its own landing; it is reserved for falls the jump clip does not
cover.

The clip is 1.87 s against 0.56 s of airtime, and — measured — it bottoms out of its crouch
at 0.56 s and peaks at 1.07 s. So it is played from `startS = 0.56` at `rate = 1.8`: Mixamo
authors a complete action, anticipation included, and starting from zero spends half the
airtime crouching _on the way up_, which is why the jump used to look like nothing was
happening. Trimming the anticipation puts the clip's apex on the physical apex.

### In-place loops

`loopedInPlaceWalking` and `loopedInPlaceRunning` are Mixamo's "In Place" exports and are
the **preferred** sustained locomotion clips; `walking` and `running` are the fallback for
packs that lack them, which is currently the female one.

Playback rate is actual speed over **authored** speed, and the authored speeds are measured
rather than assumed — see `AUTHORED_SPEED_MPS` in `animator.ts`. The clips animate in place,
so the number cannot be read off root translation; it comes from stride, `2 * step /
duration`, where a step is a foot's excursion relative to the hips. This matters more than
it sounds: `running` was assumed to be 4.2 m/s when it is really 2.80, so at full run speed
it played at rate 1.0 while the character outran the animation by 1.4 m/s. That gap is the
foot-slide, and no amount of blending hides it.

Gait thresholds are **hysteretic** (enter running at 3.1 m/s, leave it at 2.5). A single
threshold changes state every time speed crosses it, and speed hovers on a threshold
constantly.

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
