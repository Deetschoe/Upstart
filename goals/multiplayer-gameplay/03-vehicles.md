# Part 03 — Shared vehicles

Two players in one car. The wire has carried `vehicleId` and the `driving`/`passenger`
states since day one because the layout is frozen; nothing has ever produced or consumed
them. This part gives cars shared identity, server-arbitrated seats, a driver-authoritative
transform, and an answer for the driver who disconnects mid-ride. Requires Part 01 (events)
and Part 02 (the seated pose, and `localSnapshot` reporting the in-car transform).

**The authority shape, restated from the README:** seats are server-arbitrated because two
clients can both press `F` on the same door in the same tick and only one machine can pick;
the car's _transform_ is driver-authoritative because it is movement, and movement is the
client's — the driver's ordinary 15 Hz snapshot doubles as the car's position stream, so a
moving car costs **zero** additional steady-state bytes.

---

### Step 1 — Vehicle events and the seat table

**Outcome:** `packages/shared` defines the vehicle lifecycle and the server owns a seat
table that two clients cannot disagree with.

**Do:** Extend `GameEvent` in `packages/shared/src/net-events.ts`:
`{ kind: 'vehicle_spawn', vehicleId, x, y, z, headingRad }` (server-assigned id — the client
sends it with `vehicleId: null`-equivalent omitted; see Step 2),
`{ kind: 'vehicle_seat', vehicleId, seat: 'driver' | 'passenger', playerId }`,
`{ kind: 'vehicle_unseat', vehicleId, playerId }`,
`{ kind: 'vehicle_despawn', vehicleId }`, plus a request
`{ kind: 'vehicle_enter_request', vehicleId, seat }` that the server answers by emitting
`vehicle_seat` (grant) or a targeted `{ kind: 'vehicle_deny', vehicleId, reason }` sent only
to the requester. In `server/src/relay.ts` (a new `server/src/vehicles.ts` module wired into
the event dispatch, to keep the relay readable and the merge with Parts 04–05 clean): a
`Map<vehicleId, { ownerId, driverId | null, passengerId | null, lastPose }>`; grants are
first-come; a seat already held is denied; a player already seated anywhere is denied; ids
allocated lowest-free in `1..254` (`NET_NO_VEHICLE` is 255, and 0 is left unused as a
tripwire for an unset field).

**Done when:** `server/src/relay-vehicles.test.ts` passes: two clients request the driver
seat of one car in the same tick — exactly one `vehicle_seat` for it is broadcast and the
other client receives `vehicle_deny`; a seated player requesting another car is denied; and
commenting out the "already seated" check fails the test.

**Notes:** Interface change to `packages/shared`, review applies. `vehicle_deny` is the one
event sent to a single socket rather than broadcast — note it in `net-events.ts` so the
"sender applies on echo" default is explicitly varied here.

---

### Step 2 — `/summoncar` becomes a shared spawn

**Outcome:** A summoned car exists for every player in the instance, with one id everyone
agrees on.

**Do:** When connected, the runtime's summon path (`summonCarCommand` /
`gameplay/summon-car.ts` stays the pure placement math) sends `vehicle_spawn` with the
computed pose; the server assigns the `vehicleId`, records the owner and pose, and
broadcasts. Every client — the summoner included, on the echo — creates or moves the shared
car to that pose. Cap concurrent shared vehicles at 8 (`vehicle_deny`-style refusal in chat:
"Too many cars — remove one first"): each is a remote-driven mesh at 3 draw calls, and
8 × 3 = 24 calls is already a real bite of the 150 budget. Offline (`Playing solo`), the
command falls back to today's local car unchanged.

**Done when:** two tabs: `/car` in tab A makes a car appear in **both** tabs at the same
kerb within one event round-trip; a ninth `/car` prints the refusal; and the relay test
asserts the server-assigned id, not a client-proposed one, is what the broadcast carries —
a client claiming `vehicleId: 7` in its spawn event gets whatever the server allocates.

**Notes:** The single pre-spawned local car at `(6, 4)` should become shared too — spawn it
server-side as vehicle 1 when the first player joins, so `F` near it behaves identically to
a summoned car and there is exactly one code path.

---

### Step 3 — Render remote-driven cars from the driver's stream

**Outcome:** A car with a remote driver moves smoothly on everyone's screen, with the driver
seated in it.

**Do:** In `packages/engine` (a new `net/remote-vehicles.ts` beside `remote-players.ts`):
hold one car mesh per shared vehicle (reuse `createCarMesh` — same geometry, same three draw
calls, same materials via the registry, so eight cars add zero new materials). While a
vehicle has a remote driver, derive its pose from that driver's interpolated snapshot
stream: the driver's wire transform is the seated character's world transform (Part 02
Step 4), so the car pose is that transform minus the seat offset — export the seat offset
constant from `vehicle.ts` rather than restating it. The seated remote avatar is then
parented to the car at the seat, which is what keeps fist-to-glass alignment exact instead
of two interpolations apart. A vehicle with no driver renders at `lastPose` from the seat
table, parked.

**Done when:** two tabs: B drives, and in A the car body, its wheels' ground contact and B's
seated figure move as one rigid unit through a full-speed lap — no swimming between body and
driver, no car sliding while the driver stands; B handbrake-drifts and A sees the same arc
(the _pose_ is authoritative; the slip angle is baked into the heading the driver sends, so
drifts replay without the receiver knowing the tyre model exists).

**Notes:** Do not interpolate the car and the driver separately from two streams — that is
the double-interpolation bug wearing a seatbelt. One stream (the driver's), one derived
rigid assembly.

---

### Step 4 — Enter and exit against the seat table

**Outcome:** `F` on a shared car requests a seat, boards on the grant, and cannot
double-book.

**Do:** In the runtime's `F`-resolution (the reach test against `VEHICLE_ENTER_REACH_M`
already picks boarding over consuming), when the nearest car is shared: send
`vehicle_enter_request` — driver seat if empty, else passenger — and board only on the
`vehicle_seat` echo; show "seat taken" in chat on `vehicle_deny`. Exiting sends
`vehicle_unseat` and steps out immediately (leaving needs no arbitration — nobody else can
occupy _you_). While waiting for a grant (~an RTT), `F` is spent and re-pressable; do not
freeze the character. Outgoing snapshots while seated carry the shared `vehicleId` and
`driving`/`passenger` accordingly — the byte finally means something.

**Done when:** the relay-vehicles test drives the full sequence — request, grant, unseat,
re-grant to the other client — over real sockets; and a two-tab check: A boards as driver,
B's `F` on the same car puts B in the **passenger** seat of the car A is driving, both
visible to both; B's `F` again exits onto the street beside the moving car's last position.

**Notes:** GAMEPLAY.md's `F` semantics (edge spent on exit, boarding wins within reach) are
the spec; extend the existing runtime resolution, do not fork a second `F` handler for the
shared case.

---

### Step 5 — Riding as a passenger

**Outcome:** A passenger is attached to the driver's car: camera, body and name tag all ride
along, and the passenger's own machine renders the trip smoothly.

**Do:** On the passenger's client, while seated: the local character is parented to the
remote-driven car at the passenger seat (mirror of the driver seat offset across the
centreline), the follow camera targets the car, and local movement input is ignored except
`F` (exit). The passenger's outgoing snapshots report their seated world transform, state
`passenger`, and the `vehicleId` — which is what lets _third_ parties draw them without any
extra machinery: `remote-players.ts` already parents any seated remote whose `vehicleId`
matches a shared car (Step 3's assembly), so a car with two occupants is one stream plus two
seat offsets.

**Done when:** three tabs: A drives, B rides passenger, C stands on the kerb — C sees one
car with two seated figures moving as a unit; B's own screen shows a smooth ride with the
camera following the car (not B's dead input); B's name tag in C tracks the passenger seat,
not a street position 100 ms behind the car.

**Notes:** The passenger's ride smoothness on their _own_ screen is bounded by the driver's
snapshot stream plus interpolation delay — the passenger watches the car ~100 ms in the
past, which at 20 m/s is 2 m of trailing the driver's truth. Acceptable at this scale; note
it in the checklist rather than engineering prediction for it.

---

### Step 6 — Driver disconnects mid-ride

**Outcome:** A vanished driver never leaves a passenger sealed inside a frozen car.

**Do:** In the server's seat table, on any `leave` (including heartbeat reaps): unseat the
leaver everywhere and broadcast the `vehicle_unseat`; if the leaver drove a car with a
passenger, promote the passenger — broadcast `vehicle_seat { seat: 'driver' }` for them.
The promoted client, on seeing its own promotion, detaches from the remote stream, takes
local control of the car at its last interpolated pose, zeroes its velocity (`Vehicle.park`
semantics — a car inheriting phantom speed drives off by itself), and carries on as an
ordinary driver. If there was no passenger, the car parks at `lastPose` (the server keeps
the last driver-reported pose from that driver's final snapshot).

**Done when:** the relay-vehicles test kills the driver's socket and asserts the unseat and
promotion events arrive in that order; and a three-tab check: A drives with B aboard, A's
tab is force-closed mid-motion, and within ~2 s B is the driver of a stationary, drivable
car exactly where it was — C sees the same car, never a duplicate, never one frozen
mid-street with B trapped in it.

**Notes:** README risk #3. The promotion handoff crosses authority at runtime; the test for
"never two drivers" is the seat table's own invariant test from Step 1, re-asserted after
the disconnect path.

---

### Step 7 — Ownership and despawn

**Outcome:** Cars have a lifetime: they outlive their summoner only while someone is using
them, and the world does not silt up with abandoned sedans.

**Do:** Server-side: when a vehicle's owner leaves, keep the car if occupied (ownership
transfers to the promoted driver), else despawn it after a 60 s grace (`vehicle_despawn`),
so a rejoining player (Part 01 reconnect) finds their car where they left it. `/car` while
your owned shared car exists moves it (the summon re-park path today) rather than minting a
second id.

**Done when:** the relay-vehicles test advances an injected clock past the grace and asserts
the despawn broadcast for an unoccupied orphan and its absence for an occupied one; two-tab
check: A summons, A closes the tab, B watches the car sit for the grace period and vanish.

---

## Test inventory

| File                                              | Kind    | Covers                                                               |
| ------------------------------------------------- | ------- | -------------------------------------------------------------------- |
| `server/src/relay-vehicles.test.ts`               | Node    | seat races, deny, id assignment, disconnect promotion, despawn grace |
| `packages/engine/src/net/remote-vehicles.test.ts` | Node    | pose derivation from driver stream, seat parenting (GLB-free rig)    |
| three-tab browser script (Steps 3–6)              | Browser | rigid assembly, passenger ride, promotion handoff                    |
