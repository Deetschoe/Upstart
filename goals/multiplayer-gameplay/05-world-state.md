# Part 05 — Shared world state

The trash loop — punch a bag, food falls out, walk over it — is the game's first real loop,
and today every player is playing it alone in the same street: fourteen private bags, private
pickups, private `/trash` spawns. This part gives world objects one server-sequenced
identity, makes pickups exclusive, and hands late joiners the world as it _is_. Requires
Part 01 only, and can run in parallel with Part 02 — this is server plus `gameplay/`, that
is animation plus `net/remote-players.ts`; no shared files.

The mechanics themselves do not change: `gameplay/trash.ts` keeps the reach, the arc, the
shrink-per-hit, the 60/40 drop, `PICKUP_RADIUS_M`, and its meshes; `gameplay/inventory.ts`
keeps the twenty slots and the refusal when full. What moves to the server is _bookkeeping_:
which objects exist, how many hits a bag has left, and who got the sandwich. Extension, not
fork — the steps below name the exact seams.

---

### Step 1 — World objects in the contract, and the server registry

**Outcome:** Every shared object has an id, a kind and a position that all clients and the
server agree on, plus the events that change it.

**Do:** Extend `packages/shared/src/net-events.ts`:
`{ kind: 'object_spawn', objectId, objectKind: 'trash' | 'food' | 'drink', x, y, z }`,
`{ kind: 'object_hit', objectId }` (C→S claim),
`{ kind: 'object_shrink', objectId }` and `{ kind: 'object_burst', objectId }` (S→C facts),
`{ kind: 'pickup_request', objectId }` (C→S) and
`{ kind: 'object_removed', objectId, takenBy: PlayerId | null }` (S→C — `takenBy` null for
expiry), plus a control message `{ type: 'world', seq, objects: [...] }` for Step 5's
catch-up. `objectId` is a server-assigned positive integer, never reused within a process
lifetime (plain counter; JSON has no uint16 to run out of). New `server/src/world.ts` in the
event dispatch: `Map<objectId, { objectKind, x, y, z, hitsLeft }>`, capped at
`MAX_WORLD_OBJECTS = 256` with the oldest expiring first — a bounded world is what keeps
the relay's memory flat against the ~0 MB/min budget.

**Done when:** guard tests cover every shape; `server/src/relay-world.test.ts` boots and
asserts spawn → registry → broadcast for one object, and that the 257th spawn expires the
oldest (an `object_removed` with `takenBy: null` for object 1).

**Notes:** Interface change, review applies. Bag _hit counts_ live only on the server —
clients never learn `hitsLeft`, they see shrinks and a burst, which is all the eye got
locally anyway.

---

### Step 2 — The server seeds the trash field

**Outcome:** Everyone sees the same fourteen bags in the same places, spawned once per
instance rather than once per tab.

**Do:** Extract the ring-placement math from `trash.ts`'s field construction (evenly spaced
angles with jitter, 8–34 m) into a pure, seed-taking function it exports — the server calls
it (allowed: `server/` may import `shared`, so move the pure placement into
`packages/shared` or duplicate the 20 lines into `server/src/world.ts` with a comment naming
the source; **do not** import `engine` from `server`, the lint forbids it and the rule is
right). The server seeds the field around the instance spawn point when the first player
joins, entering each bag into the registry and broadcasting spawns. Client-side, when
connected, `TrashField` stops self-scattering and instead materialises objects from
`object_spawn`/`world` — same spheres, same materials, same `settle` pass to seat them on
streamed ground (`y` from the server is advisory; the client's probe wins locally, exactly
as `/trash` height already works). Offline, the field self-scatters exactly as today.

**Done when:** two tabs joined to one relay show bags at identical street positions
(screenshot both from the same `/tp` spot and overlay), and a `pnpm test` case asserts the
extracted placement function is deterministic under a fixed seed.

**Notes:** The duplicated-20-lines option is the lazier and better call if extraction turns
into a `packages/shared` bikeshed — placement jitter is not a contract, positions on the
wire are.

---

### Step 3 — Punching a bag bursts it for everyone

**Outcome:** One player's punch shrinks or bursts the bag on every screen, and the drop is
a shared object.

**Do:** The runtime's contact-frame path (Part 04 Step 2's nearest-candidate logic): when
the nearest qualifying target is a shared bag, send `object_hit` — and apply **no local
change**; the shrink arrives on the echo, ~an RTT later, which at friends-scale latency is
inside the punch clip's own contact-to-visible window. Server, on a valid `object_hit`
(object exists, sender within the same generous range bound Part 04 uses): decrement
`hitsLeft` (rolled 2–4 server-side at spawn), broadcast `object_shrink`, or on zero remove
the bag and spawn the drop — 60/40 food/drink rolled server-side — as a new registry object,
broadcasting `object_burst` plus the drop's `object_spawn`. Clients apply shrink (the 12%
scale step `trash.ts` already does), burst (mesh removal + the existing burst sound), and
drop materialisation through the same `TrashField` seams.

**Done when:** the relay-world test asserts a scripted 3-hit bag yields exactly two shrinks,
one burst and one drop spawn on **both** connected clients in identical `seq` order; and a
two-tab check: A punches a bag while B watches — B sees every shrink and the burst, and the
dropped cube appears for both.

**Notes:** Randomness (hit count, drop kind) moving server-side is what makes the world
converge; a client rolling its own dice is two worlds again.

---

### Step 4 — Exclusive pickups

**Outcome:** Two players walking over one sandwich resolves to exactly one sandwich in
exactly one inventory.

**Do:** The client walk-over test (`PICKUP_RADIUS_M`, free-slot check) sends
`pickup_request` instead of collecting — and does not collect locally until the
`object_removed` naming it as `takenBy` arrives, at which point `inventory.add` runs
(re-checking fullness; a bag that filled in the meantime forfeits the grant — server is told
nothing, the item is simply gone, which at 100 ms windows is invisible). The server grants
the **first** valid request per object and drops the rest; the loser sees the same
`object_removed` and the cube vanish underfoot, which is its whole UX. Rate-limit pickup
requests per member (5/s) so a full-inventory client circling a cube does not spam.

**Done when:** the relay-world test fires two `pickup_request`s for one object from two
sockets in the same tick and asserts exactly one `object_removed` with exactly one
`takenBy`, and that commenting out the first-wins guard (granting both) fails it; a two-tab
check: A and B sprint at one cube — one HUD gains the item, the other sees it vanish, and
neither tab errors.

**Notes:** The ~RTT pickup delay is the one place this part trades feel for correctness;
walk-over pickup has no animation to hide it behind, so if it reads badly, the fix is a
0.1 s shrink-into-player tween on the cube, not local prediction.

---

### Step 5 — Late joiners see the world as it is

**Outcome:** A player joining mid-session receives every live object — half-punched bags at
their shrunken size included — and never a replay of history.

**Do:** On join (after `ack`, before the roster settles is fine — order with `seq`), the
server sends the `world` control message: every registry object with its kind and position,
plus the current event `seq`, and for bags their _shrink count_ (not `hitsLeft` — the
visual, not the secret). The client materialises the lot, applies shrinks, and ignores any
event with `seq` ≤ the catch-up's — the staleness check `seq` was built for. Shared
vehicles from Part 03 join the same message (the seat table serialised alongside), so one
catch-up covers the whole world; if Part 03 has not landed yet, leave a named TODO-free
seam: the message shape includes an empty `vehicles: []` from day one.

**Done when:** the relay-world test scripts: client A bursts one bag and half-punches
another, client B then connects and its `world` message lists the drop, the intact bags and
one bag with a shrink count of 2 — and B's registry view after catch-up deep-equals A's;
a three-tab check: C joins after A and B have rearranged the street and sees shrunken bags,
missing bags and standing drops exactly as A and B do.

**Notes:** ~40 B/object × ≤ 256 objects ≈ 10 KB worst case, once, at join — the ledger's
"~2 KB once" is the realistic fourteen-bags-plus-drops case; both are noise next to the
4 MB bake the same join downloads.

---

### Step 6 — `/trash`, `/food`, `/drink` go shared, and lifetimes

**Outcome:** Spawn commands create objects everyone sees, and dropped items do not
accumulate forever.

**Do:** When connected, the three spawn commands send an `object_spawn` request (the server
assigns the id and re-broadcasts; position is client-proposed from the existing
`gameplay/spawn-item.ts` math — placement is movement-adjacent and stays client-authored).
Offline they stay local, unchanged. Server lifetimes: dropped/spawned `food`/`drink` expire
after 5 minutes (`object_removed`, `takenBy: null`); bags persist until burst — a street
that stays punched-out is Part 06's spawn-spreading problem, not a leak. The expiry sweep
runs on the existing tick, no second timer.

**Done when:** the relay-world test advances an injected clock 5 minutes past a drop's
spawn and asserts its removal broadcast while a bag the same age survives; a two-tab check:
`/food` in A puts a cube in front of A that B can walk over and steal — the exclusivity
test, now with a straight face.

---

## Test inventory

| File                                     | Kind    | Covers                                                                       |
| ---------------------------------------- | ------- | ---------------------------------------------------------------------------- |
| `server/src/relay-world.test.ts`         | Node    | registry, hit→shrink→burst→drop, pickup race, catch-up equality, expiry, cap |
| `packages/shared` guard tests (extended) | Node    | object/world message guards, deterministic placement                         |
| `packages/engine` trash tests (updated)  | Node    | `TrashField` remote-materialise seams, offline fallback intact               |
| two/three-tab browser script (Steps 2–6) | Browser | identical fields, shared bursts, one-winner pickups, late join               |
