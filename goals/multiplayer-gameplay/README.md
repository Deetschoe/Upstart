# Multiplayer gameplay — a shared world you can actually play in

The successor to [`goals/multiplayer/`](../multiplayer/README.md), which is implemented and
deployed: presence, name tags, and remote avatars walking the Mission. That goal ends with
other players you can see. This one ends with other players you can play with: their
animations are real, you ride in one car together, a punch lands and costs health, dying
means respawning, a burst trash bag bursts for everyone, and a dropped item can only be
picked up once.

Everything the previous goal decided stays decided. Plain `ws`, binary 30-byte snapshots on
the state path, JSON text on the control path, `NET_INSTANCE_CAP` 30 with a real target of
under ten, one instance, no database. None of that is relitigated here.

The plan is six parts, ordered by dependency:

| Part                                            | Delivers                                                                         |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| [01-foundations](./01-foundations.md)           | `onSnapshot`, `Runtime.localSnapshot()`, reconnect, heartbeat, the event channel |
| [02-animation-sync](./02-animation-sync.md)     | Remote punches, drunk stagger, seated poses, real gait                           |
| [03-vehicles](./03-vehicles.md)                 | Shared cars: seats, driver authority, passengers, disconnects                    |
| [04-combat](./04-combat.md)                     | PvP: hits, health bars, death, respawn, kill feed                                |
| [05-world-state](./05-world-state.md)           | Shared trash, exclusive pickups, late-joiner catch-up                            |
| [06-polish-and-scale](./06-polish-and-scale.md) | Chat, toasts, ping, spawn spreading, AFK, measured re-check                      |

---

## The authority model

This is the key design decision of the whole goal, so it is stated once, here, and every
part conforms to it. The doctrine from `packages/shared/src/net.ts` — "no lag compensation,
no reconciliation and no anti-cheat" on movement — is about movement, where there is nothing
to win. Gameplay adds things there _is_ something to win, and each gets the cheapest
authority that closes the actual hole:

| Domain                       | Authority                                   | Why                                                                                                                                                                                                                                                                                        |
| ---------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Movement, animation state    | **Client** (frozen doctrine)                | Nothing to win by teleporting; a cheater is a curiosity.                                                                                                                                                                                                                                   |
| Identity, names              | **Server** (built)                          | The `playerId` stamp and `sanitisePlayerName` already exist in `server/src/relay.ts`.                                                                                                                                                                                                      |
| Punch hits                   | **Attacker, server bounds-checked**         | The attacker's client is the only machine that saw the swing against interpolated targets. The server refuses hits that are physically absurd — out of range, faster than the jab clip allows, against the dead — which caps what a hostile client can do without simulating combat twice. |
| Health, death, respawn       | **Server**                                  | Health is the one number worth lying about. The relay keeps 100 HP per member, applies validated damage, and sequences death and respawn, so no client can refuse to die.                                                                                                                  |
| Pickups, world objects       | **Server-arbitrated**                       | Exclusivity needs a tiebreaker: two players grabbing one sandwich is a race only one machine can settle. First valid request wins; the server's event order is the truth.                                                                                                                  |
| Car seats, vehicle lifecycle | **Server-arbitrated**; transform **driver** | Two people cannot both be the driver, so seats are granted. Once seated, the driver's own client-authoritative snapshot _is_ the car's transform — the movement doctrine, extended to the vehicle.                                                                                         |
| Chat text                    | **Server-sanitised, server-sequenced**      | Same trust boundary as names: attacker-controlled text bound for other players' DOM.                                                                                                                                                                                                       |
| Money, progression           | Server over HTTP — **out of scope**         | `server/src/index.ts` header; still deferred, still not needed to play together.                                                                                                                                                                                                           |

This is consistent, not contradictory: the server never simulates the world, it only
_arbitrates_ the handful of interactions where two clients can disagree about something that
matters. It stays a relay with a small scoreboard, not a game server.

## Two channels, one socket

The 15 Hz binary frame is **state**: latest-wins, resent every tick, dropping one costs a
tick of smoothness and nothing else. Gameplay needs the other kind of message — **events**:
a punch, a burst bag, a granted pickup, each of which must arrive exactly once and in the
same order for everyone. WebSocket over TCP is already reliable and ordered, so the event
channel is not a new transport: it is JSON text frames on the existing socket, sequenced by
the server (`seq`, monotonic per instance), defined in Part 01 and used by everything after.
The contract's "never JSON on this path" governs the snapshot path; events are the other
path, exactly as the control channel already is. This distinction — continuous state rides
the snapshot, discrete facts ride events — is the sorting rule every later wire decision
uses.

## Wire-budget ledger

Baseline from the previous goal, per client downstream at a full 30-player instance:
`10 + 30 × 30 = 910` bytes × 15 Hz = **13,650 B/s ≈ 13.65 KB/s**. Every part accounts for
what it adds. Steady state means nobody is doing anything; worst case is everybody doing the
new thing at once.

| Part | New traffic                                              | Rides on                        | Steady, per client      | Worst case, per client                               | Schema bump |
| ---- | -------------------------------------------------------- | ------------------------------- | ----------------------- | ---------------------------------------------------- | ----------- |
| 01   | ws ping/pong, clock `ping` every 5 s                     | protocol + text                 | ~25 B/s _(measured)_    | ~25 B/s _(measured)_                                 | no          |
| 02   | `state` byte becomes a bitfield; punch/emote events      | snapshot (reused byte) + events | +0 B/s _(measured)_     | ~2.2 KB/s _(measured — corrected up from ~1.8)_      | **yes → 2** |
| 03   | vehicle spawn/enter/exit/seat events                     | events                          | ~0 _(measured)_         | ~0.3 KB/s _(estimate; boarding storms not scripted)_ | no          |
| 04   | hit → damage/death/respawn events                        | events                          | ~0 _(measured)_         | ~2.1 KB/s _(estimate; bots swing, never connect)_    | no          |
| 05   | object hit/burst/pickup events; `world` catch-up on join | events + control                | ~0 _(measured)_         | ~2 KB once per join _(measured)_                     | no          |
| 06   | chat, toasts (roster-derived), F3 ping                   | events + control                | human-rate _(measured)_ | ~0.5 KB/s _(measured under)_                         | no          |

**Total steady state: ≈ 13.68 KB/s per client (+0.2%) — measured 13.5 kB/s at the full 30,
2026-08-16 (Part 06 Step 8). Absolute worst case: ≈ 18 KB/s.** Server egress at full
instance stays under 4.5 Mbit/s worst case (measured 3.2 Mbit/s steady at cap), under
1 Mbit/s at the real target of ten players. The Part 02 worst case measured ~74 B per
swing event on the wire — ~2.2 KB/s at 30 players swinging once a second, a little over
the original ~1.8 estimate and still noise next to the snapshot stream.

The one `NET_SCHEMA_VERSION` bump (1 → 2) happens in Part 02, once, and carries every
snapshot-layout change any part needs — Part 02 Step 1 audits Parts 03–05 for wire needs
before touching `net.ts`, so the bump is batched, never dribbled. A bump means a stale tab
gets "reload" from the existing handshake gate, which is the designed failure.

## Dependency graph and parallelism

```
01 ──┬── 02 ──┬── 03
     │        └── 04
     ├── 05
     └────────── 06 (last, needs all of the above)
```

- **01 unblocks everything** — nothing else starts before it lands.
- **02 needs 01** (events for punches; `onSnapshot` for state fidelity).
- **03 needs 02** (the seated pose and the state bitfield) and 01.
- **04 needs 01 + 02** (events; punch visibility before punch damage).
- **05 needs only 01** and can run **in parallel with 02** — 02 is engine-heavy
  (`packages/engine/src/character/`, `net/remote-players.ts`), 05 is server-heavy
  (`server/src/relay.ts`, `gameplay/trash.ts`); they share no files.
- **06 is last.**

Ownership (CLAUDE.md table): `packages/net` and `server/` are **Codex #2**; `packages/engine`
is **Claude Code**; `packages/shared` is shared and review-gated; `src/` (the shell) follows
the shell's existing owner. Every part therefore has two halves that different agents can
build, but Parts 03, 04 and 05 all extend `server/src/relay.ts` and the event registry —
those server edits must be serialized through Codex #2 (or land as three separate event
modules with one small dispatch point), not merged blind. The `packages/shared` additions
(`net-events.ts`, the bitfield, ack extensions) are interface changes and take the review
the ownership table describes, every time.

## Risk list

1. **The Part 02 schema bump.** Redefining the `state` byte's meaning invalidates every
   deployed client at once. Mitigated by batching (one bump), by the handshake's designed
   "reload" path, and by deploying server and client in one image — but a half-deployed
   moment exists and must be short.
2. **Killing the double interpolation (01, Steps 1–2).** The shell's re-interpolation is
   wrong but _stable_. Replacing it moves remote avatars 100 ms closer to live; a bug here
   makes every avatar jitter, which is worse than the latency it fixes. The two-clock
   discipline (relay clock in, relay clock through) is where the bug will hide.
3. **Driver disconnect mid-ride (03, Step 6).** A passenger attached to a car whose
   authoritative stream just died is the one place this plan hands authority from one client
   to another at runtime. The failure mode is a car frozen in the street with a player glued
   inside it.
4. **The live Traefik disconnects (01, Step 5).** Diagnosis on someone else's proxy config;
   until the cause is measured, every later two-tab soak test is on sand.
5. **Event/snapshot ordering.** A punch event can arrive a tick before or after the
   transform it was thrown from. Everything consuming events must tolerate ±1 tick of
   transform skew; nothing may assume they interleave deterministically.

## Test strategy

Tests are the point, and they come in exactly two shapes, both already established:

- **Pure Node tests** for every codec, guard, arbiter and state machine — the style of
  `packages/net/src/codec.test.ts` and `server/src/relay.test.ts`: real relay on an
  ephemeral port, Node's global `WebSocket`, injected clocks, no browser, no sleeps where an
  event can be awaited. Every server-side authority rule (rate, range, exclusivity, seats)
  gets a test that fails when the rule is commented out — the Step 6 discipline from the
  previous goal, applied to every new rule.
- **Scripted multi-tab browser checks** for every visual claim: two or three tabs on
  `localhost:5173` against a local relay, `localStorage['grandfun.playerName']` seeded to
  skip the name overlay, a written script of actions and expected observations. Each part
  ends with one, and each names its expected on-screen outcomes so "it works" never appears.

Each part lists its test files by name. `pnpm verify` gates every part's completion.

## Out of scope

- **Voice** — `goals/avatars/03-voice-chat.md`, another goal.
- **Avatar customisation** — `goals/avatars/`, another goal.
- **Economy, money, Postgres** — deferred per `server/src/index.ts`; nothing here needs it.
- **Sharding beyond one instance** — `instanceId` stays a parameter; player 31 is refused.
- **Full anti-cheat** — bounds-checking is not cheat-proofing. A modified client can still
  punch precisely at the rate cap from maximum range; among friends, that is a curiosity.
- **Collision physics between players/cars** — remote players and cars remain non-solid to
  each other; a shared physics world is a different contract.
- **Shared building placement** — `docs/GAMEPLAY.md` is explicit that placed buildings are
  session-local and that sharing them is a delta-schema interface change; not this goal.
