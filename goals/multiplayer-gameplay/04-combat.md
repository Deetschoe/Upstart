# Part 04 — PvP combat

Punching another player hurts them, killing them shows a death, and dying means respawning.
Requires Part 01 (events, server scoreboard) and Part 02 (a punch you cannot see thrown is a
punch nobody believes). `docs/GAMEPLAY.md` stays the spec: `Q`'s timing machine
(`character/combat.ts`), commitment, the guard stance, `ribHit`, `death`, and 100 HP through
`applyDamage` are all reused, never forked — this part adds _targets_ and an _arbiter_, not
a second combat system.

**Who decides a hit, argued once.** The attacker's client is the only machine that saw the
swing land: it renders the victim at the interpolated position the attacker actually aimed
at, so judging the hit anywhere else re-introduces the lag compensation the movement
doctrine explicitly refuses. Server-judged hits would need the server to keep a positional
history and rewind it — a real anti-cheat architecture, disproportionate for a friends-scale
game with "no anti-cheat" in its contract. Victim-judged hits let the victim's client deny
everything, which is worse. So: **attacker-authoritative, with server sanity bounds** —
range (both parties' last relayed snapshots within a generous radius), rate (no faster than
the jab clip allows), and state (target alive, neither party creative-invulnerable). The
bounds do not stop a modified client from punching perfectly; they stop it from killing the
whole roster from across the city in one tick, which is the difference between a curiosity
and a griefing tool. Health itself is **server-tracked**, because it is the one number worth
lying about.

**Drop-on-death: no.** Dying keeps your inventory. Dropping it needs Part 05's world-item
machinery plus a death/pickup interaction nobody has asked for, and a corpse-looting loop is
a design decision, not a checkbox. One line in the respawn step keeps the door open.

---

### Step 1 — The hit and damage events, and the server scoreboard

**Outcome:** The wire and the arbiter exist: a `hit` claim goes up, a validated `damage`
fact comes down, and the server owns every player's HP.

**Do:** Extend `GameEvent`: `{ kind: 'hit', targetId: PlayerId }` (~50 B, ≤ ~1/s per
attacker sustained — contact frames cannot outpace the jab), and server-emitted
`{ kind: 'damage', targetId, attackerId, hp }`, `{ kind: 'death', targetId, attackerId }`,
`{ kind: 'respawn', playerId, x, y, z }`. In a new `server/src/combat.ts` wired into the
event dispatch: per-member `hp` (100 at join), and on `hit`: validate — attacker joined and
alive; target exists and alive; neither flagged creative (Step 6); horizontal distance
between the two members' last relayed snapshots ≤ `PVP_RANGE_M = 6` (PUNCH_REACH_M is 1.9;
the slack covers two interpolation delays plus a sprint's worth of drift — generosity is
deliberate, false rejects feel like packet loss); attacker's previous accepted hit ≥ 0.9 s
ago (just under the 1.03 s jab, the interval `createCombat` enforces between contacts).
Valid: hp −= `PVP_PUNCH_DAMAGE = 10`, broadcast `damage`; at 0, broadcast `death`, schedule
the respawn (Step 5). Invalid: drop silently — a cheater gets no oracle.

**Done when:** `server/src/relay-combat.test.ts` passes: ten valid hits kill (10 × 10 HP);
an 80 m-apart hit is dropped; the 2nd hit 0.3 s after the 1st is dropped; a hit on a dead
target is dropped; and **commenting out any one bound makes its case fail** — the removable-
rule discipline, applied to all three bounds.

**Notes:** Interface change (`net-events.ts`), review applies. 10 HP per punch is a new
number — GAMEPLAY.md defines no player-vs-player damage — sized against its own scale: ten
jabs ≈ twelve committed seconds to kill a still target, against the car's 18 HP per pass;
brawls are decisive but escapable. Record retunes here.

---

### Step 2 — Aiming a punch at a player

**Outcome:** The attacker's contact frames test remote players with exactly the reach-and-
arc rule trash bags already use, and one swing hits at most one thing.

**Do:** Extract the reach/arc test from `gameplay/trash.ts` (1.9 m, ±69° cosine arc) into a
shared pure helper — `gameplay/melee.ts`, `withinPunchArc(origin, facing, target)` — and
re-point `trash.ts` at it, so the two rules cannot drift. In the runtime, on each contact
frame `createCombat` reports (the same frames that already test bags): gather candidates —
qualifying bags _and_ visible remote players (positions from `remotePlayers.positions()`) —
and hit only the **nearest** qualifying one; a player hit sends the `hit` event, a bag hit
stays Part 05's path. Play the punch-impact sound variant on a player hit exactly as on a
bag hit.

**Done when:** `packages/engine/src/gameplay/melee.test.ts` asserts the arc/reach math
(behind-you rejected, 1.89 m accepted, 1.91 m rejected) and nearest-wins with a bag at
1.5 m and a player at 1.0 m choosing the player — pure Node, no scene; and `trash.ts`'s
existing tests still pass against the extracted helper.

**Notes:** "One swing, one victim" mirrors the one-bag rule and is what keeps a crowd from
being an area attack. Hidden-but-tracked players (beyond the 8-avatar render cap) are
excluded as targets — you cannot aim at what is not drawn — but **can** hit _you_, see
Step 7.

---

### Step 3 — Taking the damage

**Outcome:** The victim reacts, everyone's numbers agree with the server, and death arrives
only from the server.

**Do:** On the victim's client, a `damage` event naming it calls the existing
`applyDamage(amount, true)` path for the reaction (`ribHit`, HUD bar) but then **reconciles
`health` to the event's `hp`** — the server's number wins, so drift between local drains
(drunkenness) and server bookkeeping cannot accumulate; the server must therefore also be
told about self-damage it cannot see (drunk drain, car hits) — send a
`{ kind: 'self_damage', amount }` event (guarded, capped at 25/event and rate-limited
server-side) so the scoreboard tracks the same 100 HP the HUD shows. On `death` naming the
local player: force health to 0 through the existing path (the death clip, "You died", input
lock all already hang off it). On `damage`/`death` naming a remote player: flash their
health bar (Step 4) and play `ribHit`/`death` on their avatar via the Part 02 one-shot path.

**Done when:** the relay-combat test asserts a `self_damage` stream plus hits produce the
same `hp` the victim would compute locally; and a two-tab check: ten punches in A kill B —
B's tab shows the existing death sequence, A's tab shows B's avatar play `death` and stay
down, and both HUDs agreed on B's bar the whole way (spot-check at 50 HP: same half-bar in
both tabs).

**Notes:** `self_damage` is the honest price of server-tracked health without server-side
simulation of drunkenness — the client reports what its own mechanics did. Yes, a hostile
client can _not_ report it; it can also not drink. Bounds, not anti-cheat.

---

### Step 4 — Health bars over avatars

**Outcome:** Every visible remote player carries a readable health bar, at zero rendering
budget.

**Do:** DOM, not sprites — the same argument that put name tags in DOM: a sprite bar is a
material and a draw call per player against budgets of 20 and 150, a `<div>` is neither. In
`src/multiplayer.ts`'s tag system, add a 40 × 4 px bar element under each name tag (a
nested `div` with a width-percentage fill, colour stepped green/amber/red), fed from a
`Map<PlayerId, hp>` maintained off `damage`/`death`/`respawn` events, defaulting to 100.
Show it only when hp < 100 **or** within 5 s of that player dealing or taking damage — a
street of full green bars is noise; a brawl is where the bar earns its pixels.

**Done when:** two-tab check: B at full health shows no bar in A; one punch shows a 90%
bar that fades 5 s later; and `grep -rn "innerHTML" src/` still returns nothing — the bar
is styled elements, no markup strings.

---

### Step 5 — Death and respawn

**Outcome:** Death is a sequenced event with an end: five seconds down, then back at a
spawn point with a grace window.

**Do:** Server: 5 s after a `death`, broadcast `respawn` with a spawn position — the
instance spawn plus a per-player ring offset (the Part 06 Step 5 spreader; land its
`spawnPointFor(playerId)` helper here first, in `packages/shared`, so both steps share it)
— reset hp to 100, and mark the player invulnerable for `RESPAWN_GRACE_S = 3` (hits dropped
by the Step 1 validator, tagged so the attacker-side silence is deliberate). Victim client,
on its own `respawn`: teleport there (the `/tp` machinery), restore health, resume input —
the inventory untouched (the no-drop decision above). Remote clients: stand the avatar up
at the spawn point (release the held death pose, snap the buffer via the existing
`forget`-and-repush so nobody watches a corpse slide across the Mission). Kill feed: a
chat-log line "A knocked out B" on every client from the `death` event, via the existing
`Chat.print` — no new UI surface.

**Done when:** relay-combat test: a hit 1 s after respawn is dropped, a hit 4 s after is
applied; two-tab check: B dies, both tabs show the kill-feed line, B's tab counts ~5 s and
returns B alive at a spawn point visibly offset from A's, and punching B during the first
3 s does nothing while at 4 s it hurts.

**Notes:** Respawn position is server-chosen, which quietly makes it the one movement the
server ever dictates — acceptable because a respawn is not movement, it is re-entry, and
the client teleporting itself on the event keeps the doctrine's letter: the client still
writes its own position.

---

### Step 6 — Game modes and PvP

**Outcome:** Creative players neither take nor deal PvP damage, matching GAMEPLAY.md's
"damage(): ignored" row without inventing a parallel rule.

**Do:** Add `{ kind: 'gamemode', mode: 'survival' | 'creative' }`, sent by the client on
join and on every `/gamemode` switch; the server flags the member and the Step 1 validator
refuses hits **to or from** a creative player — "to" is the spec's invulnerability; "from"
is new but forced, because a 3×-speed flying puncher who cannot be hit back is not a game
mode, it is a griefing kit. Surface refusal to the attacker as a one-time chat line
("They're in creative") rather than silence, since this rejection is policy, not cheating.

**Done when:** relay-combat test covers all four mode pairings (only survival→survival
lands); two-tab check: creative B shrugs off A's punches with the chat line shown once in
A, and B's own punches at A do nothing.

**Notes:** The mode is client-reported — a lie here is a player making themselves
unhittable _and_ harmless, which is self-balancing and within the doctrine.

---

### Step 7 — Degrading past the avatar cap

**Outcome:** Combat stays coherent when more than `MAX_VISIBLE_REMOTE_PLAYERS` (8) are
around, rather than silently changing rules.

**Do:** Codify the asymmetry: you cannot _target_ an undrawn player (Step 2 already limits
candidates to rendered positions), but an undrawn player's hits on you are valid — the
server's range check knows nothing of your draw distance, correctly. Make the receipt
legible: a `damage` event from an invisible attacker still plays `ribHit`, still moves the
bar, and prints the attacker's _name_ in the kill feed on death, so being beaten by someone
you cannot see is at least attributed. Health-bar map entries for undrawn players cost
nothing (no tag element exists to attach to — guard the tag lookup).

**Done when:** a three-tab check with `/remotes 8` synthetic avatars filling the pool in
tab C: B (undrawn in C, verified by C's roster showing B with no avatar) punches C — C's
health drops with the reaction playing and no exception in the console; C cannot land a
punch on the undrawn B (no candidate), verified by B's bar not moving.

**Notes:** This is the honest cheap answer. The alternative — reserving pool slots for
combatants — is real interest management and lands in Part 06 only if this check feels bad
in practice; write down which.

---

## Test inventory

| File                                         | Kind    | Covers                                                                           |
| -------------------------------------------- | ------- | -------------------------------------------------------------------------------- |
| `server/src/relay-combat.test.ts`            | Node    | bounds (range/rate/dead/creative/grace), scoreboard, self_damage, respawn timing |
| `packages/engine/src/gameplay/melee.test.ts` | Node    | arc/reach extraction, nearest-target-wins                                        |
| `packages/shared` guard tests (extended)     | Node    | hit/damage/death/respawn/gamemode guards, spawnPointFor                          |
| two/three-tab browser script (Steps 3–7)     | Browser | full kill/respawn loop, bars, feed, cap asymmetry                                |
