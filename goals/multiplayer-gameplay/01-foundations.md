# Part 01 — Foundations

The prerequisite seams. `src/multiplayer.ts` documents two of them itself: `RelayClient`
exposes `sample()` but not the snapshots it decodes, so the shell re-interpolates and remote
avatars run ~200 ms behind with velocity and state thrown away; and `Runtime` exposes no
local player transform, so `findLocalPlayer()` digs one out of the scene graph. Both are
named workarounds with named fixes, and this part makes them. It also makes the connection
survivable — heartbeat, reconnect, honest close-code UX, and a diagnosis of the disconnects
users report on the live Coolify deploy — and defines the **event channel** every later part
builds on.

**The channel doctrine, stated once:** the 15 Hz binary frame is lossy-in-effect state —
latest wins, every tick replaces the last, a dropped frame costs smoothness only. Events are
the opposite: discrete facts (a punch, a burst, a grant) that must arrive exactly once, in
one order, for everyone. TCP already gives reliability and ordering, so events are JSON text
frames on the existing socket with a server-assigned monotonic `seq`. State never rides
events; events never ride the snapshot. Every wire decision in Parts 02–06 is an application
of this sentence.

---

### Step 1 — Expose decoded snapshots from `RelayClient`

**Outcome:** `RelayClient.onSnapshot(cb)` hands the caller every decoded remote
`PlayerTransformSnapshot` — velocity and state intact, relay-clock timestamps intact —
killing the need for a second interpolation buffer downstream.

**Do:** In `packages/net/src/client.ts`, add
`onSnapshot(listener: (snapshot: PlayerTransformSnapshot) => void): void` to `RelayClient`.
Fire it from `handleFrame` for every decoded player except the local echo, before the
snapshot is pushed into the client's own buffer. Keep `sample()` working unchanged — the
internal buffer stays, both because tests use it and because a caller without its own buffer
still deserves one. Document on the interface that a listener receives snapshots stamped
with the **relay's** clock and must interpolate against a relay-clock timeline, and add
`serverClockOffsetMs` as a readable `clockOffsetMs` property so the caller can convert.

**Done when:** a new case in `server/src/relay-client.test.ts` connects two clients through
a real relay, has A send a snapshot with velocity `(2, 0, 0)` and state `driving`, and
asserts B's `onSnapshot` listener receives a snapshot whose velocity is within 0.5 mm/s of
that and whose state is `'driving'` — the two fields the old path lost — and that the
listener never fires for B's own `playerId`.

**Notes:** `packages/net` remains under Three.js containment and imports nothing but
`@grandfun/shared`. Do not remove `sample()`; deprecating a working API mid-goal is churn,
not progress.

---

### Step 2 — Rewire the shell onto `onSnapshot` and kill the double interpolation

**Outcome:** Remote avatars render one interpolation delay behind live (~100 ms), not two,
and their wire velocity and state reach `RemotePlayers` instead of being replaced with
zeroes and `'walking'`.

**Do:** In `src/multiplayer.ts`, delete `pumpRemotes` and the `ZERO_VELOCITY` /
fake-`serverTimeMs` machinery. On connect, register
`connected.onSnapshot((snapshot) => runtime.remotePlayers.push(snapshot))`. The engine's
buffer in `remote-players.ts` interpolates on the relay clock; the runtime currently drives
`remotePlayers.update` with `Date.now()`, which is that clock to within skew — correct the
pushed snapshots by `client.clockOffsetMs` only if the two-tab check below shows visible
stutter, and record which way it went. Delete the long "two seams" comment block's seam #2;
it is no longer true.

**Done when:** two tabs against a local relay: tab B drives the car, and tab A shows B's
avatar in the **seated `driving` pose** (state survived the wire — impossible before this
step); walking B in a straight line at a sprint, B's avatar in A visibly trails B's own
screen by roughly one interpolation delay, not two — measure by pausing both tabs on the
same wall-clock frame (screenshot both) and comparing avatar positions against the ~4.2 m/s
sprint: the offset reads ~0.4 m, not ~0.8 m.

**Notes:** This is risk #2 in the README. If avatars jitter after the change, the bug is a
clock mixed between `performance.now()` and relay time — do not "fix" it by re-adding the
second buffer.

---

### Step 3 — `Runtime.localSnapshot()`

**Outcome:** The engine answers "where is the player and what are they doing" through one
accessor, and `findLocalPlayer()` is deleted.

**Do:** In `packages/engine/src/runtime/runtime.ts`, add
`localSnapshot(): LocalPlayerSnapshot | null` to the `Runtime` interface (null until the
character has loaded). Populate it from what the runtime already owns: the character group's
position and quaternion, the **controller's real velocity** (not a frame-difference), and
`state` from the mode (`driving` when driving; `passenger` arrives in Part 03). Export the
`LocalPlayerSnapshot` type need from `@grandfun/net` — the engine is allowed that import. In
`src/multiplayer.ts`, replace `findLocalPlayer`, the differentiation block and `sendLocal`'s
hand-rolled reads with `runtime.localSnapshot()`.

**Done when:** `grep -rn "findLocalPlayer" src/ packages/` returns nothing; `pnpm typecheck`
and `pnpm test` pass; and in a two-tab check, tab B jumping shows a vertical velocity on the
wire — assert it via a temporary `onSnapshot` log in tab A showing `velocity.y` swing
through negative on the way down, which the old frame-differencing already did but the
controller's velocity now provides without a divide-by-delta hazard.

**Notes:** This is a `packages/engine` public-interface addition — Claude Code's package, no
cross-owner review needed, but keep the accessor allocation-free (reuse one object) since it
is called every frame.

---

### Step 4 — Heartbeat: ws ping/pong and dead-peer reaping

**Outcome:** The relay detects and drops dead sockets within ~45 s, and keeps intermediary
proxies convinced the connection is alive — with zero client JavaScript, because browsers
answer protocol-level pings automatically, even in backgrounded tabs whose frame loop (and
therefore snapshot cadence) has stopped.

**Do:** In `server/src/relay.ts`, ping every socket every 20 s (`socket.ping()`), mark
`alive = false` before each ping and `true` on `pong`; a socket that misses two consecutive
pongs is `terminate()`d, which fires the existing `close` path (leave + roster). 20 s is
chosen to sit under common proxy idle timeouts (60 s is the usual floor; Step 5 measures the
actual one) with margin for one lost ping.

**Done when:** `server/src/relay-heartbeat.test.ts` passes: (a) with an injected/shortened
interval, a client whose `pong` is suppressed (drop the socket's automatic pong by
terminating its TCP half without closing — or stub `ping` handling via a raw `net` socket
that completes the upgrade and then goes silent) is removed from `size()` and a `leave` is
broadcast within two intervals; (b) a healthy client survives ten intervals with no `leave`.

**Notes:** `ws` exposes `pong` events and `ping()` natively; no library, no application
message, zero bytes on the JSON path. Test with a fake timer or a 50 ms interval injected
through an options parameter — a 40 s real-time test is not a test anyone runs.

---

### Step 5 — Diagnose the live Coolify/Traefik disconnects

**Outcome:** The reported "Multiplayer disconnected" drops on the live deploy have a
measured cause and a verified fix, recorded in this file.

**Do:** Instrument both ends first: client logs every close with `event.code`,
`event.reason`, `wasClean` and seconds-since-connect (a `console.info`, plus the Step 6
banner); server logs close code and connection age per socket. Reproduce: open two tabs on
the live URL, one active and one backgrounded, and leave them 30+ minutes. Then check the
proxy: Coolify's Traefik configuration for `respondingTimeouts` (`readTimeout` /
`writeTimeout` / `idleTimeout`) on the entrypoint — a WebSocket that outlives a non-zero
`readTimeout` is closed with 1006 at a suspiciously round connection age, which is the
signature to look for. Deploy Step 4's heartbeat and repeat the soak. Record in this file: a
table of observed close codes, connection ages, the proxy timeout values found, and which
change stopped the drops.

**Done when:** the findings table exists in this section with real numbers, and a two-tab
soak on the live deploy — one tab backgrounded — holds a single connection for 60 minutes
with zero unrequested closes, verified from the client log.

**Notes:** Do not skip straight to "the heartbeat fixed it". If the drops predate any idle —
e.g. they happen at high message rate — the cause is different (the 4029 rate limiter meets
a resumed tab's burst; `maybeSend`'s resync already guards this, but verify from the close
_codes_, which is what they are for).

---

### Step 6 — Close-code surfacing and the disconnected banner

**Outcome:** Every way the relay drops a player produces one honest sentence on screen, not
a silent freeze of every other avatar.

**Do:** In `src/multiplayer.ts`, extend the `onError` handler: map the known codes —
`4001` schema ("A new version is live — reload the page"), `4002` name, `4003` full,
`4029` rate, `1006`/others ("Connection lost — reconnecting…") — preferring the relay's own
`error` prose when present, since the relay always sends it first. Show it in the existing
`notice` line, styled distinctly from the "Playing solo" case. On any disconnect, clear all
remote avatars (`runtime.remotePlayers.setRoster([])`) so the street does not hold frozen
ghosts of a session that ended.

**Done when:** killing the local relay process while two tabs are connected makes both tabs
show the disconnected banner within 2 s and fade every remote avatar out rather than
freezing it mid-stride; and joining a relay pinned to `NET_SCHEMA_VERSION + 1` (temporarily
patched) shows the reload message verbatim.

---

### Step 7 — Auto-reconnect with rejoin

**Outcome:** A dropped connection heals itself: the client reconnects with backoff, rejoins
under the same name, and the world repopulates — without duplicated avatars and without
retrying the unretryable.

**Do:** Wrap the connection in `src/multiplayer.ts` in a reconnect loop: on an unrequested
close with a retryable code (`1006`, `1001`, `1011`, `4003`), schedule `connectRelay` again
at 1, 2, 4, 8… seconds capped at 30, with the banner counting down. Codes `4001` and `4002`
never retry — reloading or renaming is the fix, and a retry loop against a schema mismatch
is a busy-wait. On success: the `playerId` may differ (ids are reused), so tear down cleanly
first — `remotePlayers.setRoster([])`, drop old listeners — then wire the new client exactly
as the first connect did. `dispose()` cancels any pending retry.

**Done when:** `server/src/relay-reconnect.test.ts` (or a shell-level test if the loop lives
above `packages/net` — put the test where the code lands, not across the boundary) boots a
relay, connects, kills the relay, restarts it on the same port, and asserts the client is
rejoined with the same name within 10 s; and a two-tab browser check — restart the relay
mid-walk — shows both tabs' banners resolve to a repopulated roster with exactly one avatar
per player, none duplicated, none frozen.

**Notes:** The old client comment "a closed socket is an error, not a retry" was written to
avoid hiding schema mismatches behind a spinner — the never-retry list is how that intent
survives reconnection. Keep the reconnect policy in the shell, not in `packages/net`: the
client stays a single-connection object, which is what keeps its tests simple.

---

### Step 8 — Clock sync hardening

**Outcome:** The relay-clock offset is measured from round trips rather than assumed from
one ack, so interpolation timing no longer inherits the join's one-way latency or drifts
over a long session.

**Do:** Add a `ping`/`pong` pair to the control types in `packages/shared/src/net-control.ts`
(`{ type: 'ping', sentAtMs }` C→S echoed as `{ type: 'pong', sentAtMs, serverTimeMs }`),
guards included; answer it in `server/src/relay.ts`. In `packages/net/src/client.ts`, send
one every 5 s; estimate offset as `serverTimeMs + rtt/2 − receivedAtMs`, keep the estimate
from the **minimum-RTT** sample over a sliding window of 12, and slew the applied offset
toward it at ≤ 2 ms per second rather than stepping it — a step moves every remote avatar in
the same frame. Expose the latest RTT on the client (`rttMs`) for Part 06's F3 row.

**Done when:** a pure-Node test `packages/net/src/clock-sync.test.ts` feeds a hand-built
sequence of pongs with asymmetric fake latencies into the estimator (extracted as a pure
function) and asserts the min-RTT sample wins, the offset converges within 1 ms of truth,
and a 30 ms step in server time is applied over ≥ 15 s of slew, never in one step; and the
relay test asserts a `ping` gets a `pong` carrying the same `sentAtMs`.

**Notes:** ~20 B/s per client; the ledger entry for this part. These are JSON control
messages, distinct from Step 4's protocol-level pings — one keeps proxies and peers honest,
the other measures time; conflating them couples liveness policy to sampling rate.

---

### Step 9 — The event channel

**Outcome:** A typed, server-sequenced, reliable event path exists in `packages/shared` and
`server/`, with client send/receive in `packages/net` — the substrate for Parts 02–05.

**Do:** Create `packages/shared/src/net-events.ts`: an envelope
`{ type: 'event', seq: number, senderId: PlayerId, event: GameEvent }` where `GameEvent` is
a discriminated union that this file _starts_ (empty but for a `kind` field contract) and
Parts 02–05 extend; hand-written guards in the house style; export from `index.ts`. Client →
server sends `{ type: 'event', event }` (no seq, no senderId — the server owns both). In
`server/src/relay.ts`, on a valid inbound event from a joined member: validate with the
guard, assign the next instance-wide `seq`, stamp `senderId` from the socket (the identity
rule, again — never trusted from the payload), and broadcast to **every** joined member,
sender included, in arrival order. The sender applying its own event on the echo is the
default consistency model; parts that need local prediction (combat) say so explicitly.
Events count against the existing 60/s rate limit; add a per-member event sub-limit of 10/s
so a chatty client cannot starve its own snapshots. In `packages/net/src/client.ts`:
`sendEvent(event)` and `onEvent(listener)`, delivering in `seq` order and dropping any
out-of-order duplicate defensively.

**Done when:** `server/src/relay-events.test.ts` passes: (a) two clients each send 50
events; every client receives all 100 with strictly increasing `seq` and identical order on
both sockets; (b) an event whose payload claims another player's `senderId` arrives stamped
with the _sender's_ id, and commenting out the stamp fails the test; (c) an unguessable
malformed event is dropped without a close; (d) the 11th event inside one second is dropped
(not a close — events are gameplay, and a close over an enthusiastic brawl is worse than a
lost punch) while snapshots keep flowing.

**Notes:** Byte cost is per-event and Parts 02–05 each declare theirs in the README ledger.
`seq` also gives late joiners a cheap staleness check in Part 05. This step adds shared
types — interface-change review applies.

---

## Test inventory

| File                                  | Kind    | Covers                                            |
| ------------------------------------- | ------- | ------------------------------------------------- |
| `server/src/relay-client.test.ts`     | Node    | `onSnapshot` fidelity (velocity, state, no echo)  |
| `server/src/relay-heartbeat.test.ts`  | Node    | dead-peer reap, healthy-peer survival             |
| `server/src/relay-reconnect.test.ts`  | Node    | backoff rejoin, same name, no duplicates          |
| `packages/net/src/clock-sync.test.ts` | Node    | min-RTT estimator, slew, convergence              |
| `server/src/relay-events.test.ts`     | Node    | ordering, seq, sender stamp, limits               |
| two-tab browser script (Steps 2, 5–7) | Browser | single-delay lag, seated state, banner, reconnect |
