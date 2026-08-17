# Multiplayer — a self-hosted shared world on Coolify

A player opens a URL, types a name, and walks around the Mission with a handful of friends,
each rendered as a named avatar moving in real time. One Node process serves the built
client, the baked city and a binary WebSocket relay; it runs as one container on the user's
Coolify instance at `https://coolify.serenidad.click` behind Traefik's TLS. Scale is
deliberately small — `NET_INSTANCE_CAP` is 30 and the target is under ten — so the whole
server is a relay with no database, no auth and no economy. Movement stays
client-authoritative exactly as `packages/shared/src/net.ts` freezes it; the only thing the
server is authoritative about is **identity** — the playerId it stamps, and the name text it
sanitises before letting it near another player's DOM.

---

## Decision record

### Transport: plain `ws`. Colyseus rejected.

`packages/shared/src/net.ts` is not a sketch — it is a frozen wire contract, and it already
decides everything a framework would want to decide for us:

- `NET_SNAPSHOT_LAYOUT` fixes the field order, the wire types and the quantisation scales.
- `NET_SNAPSHOT_BYTE_LENGTH` is **derived** from that array, not hand-written.
- `NET_SNAPSHOT_RATE_HZ` is 15, `NET_INSTANCE_CAP` is 30.
- Movement is client-authoritative: "no lag compensation, no reconciliation and no
  anti-cheat."
- The file says, verbatim: _"Never JSON on this path."_

Colyseus's actual product is `@colyseus/schema` — a state-sync system that owns the
serialisation format, plus rooms, matchmaking and reconnection tokens on top. Adopting it
means either throwing away this contract and letting a library pick the bytes, or keeping
the contract and using Colyseus as a socket wrapper — roughly 5% of it, while still paying
for its state machine, its patch encoder and its room lifecycle. The relay this contract
describes is a couple of hundred lines: accept a socket, assign an id, keep the last frame
per player, and `setInterval` a concatenated buffer at 15 Hz. The browser side needs **zero**
dependencies (native `WebSocket`, native `DataView`); the server side needs exactly one
(`ws`).

| Option    | What it actually gives                                          | Cost against this contract                                                                                    | Verdict                                                                                                                                                 |
| --------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`ws`**  | RFC 6455 sockets, `isBinary`, `maxPayload`, nothing else        | One server dependency, zero browser dependencies. ~200 lines of relay.                                        | **Chosen.**                                                                                                                                             |
| Colyseus  | Rooms, matchmaking, reconnection, `@colyseus/schema` state sync | Its schema layer duplicates and contradicts `NET_SNAPSHOT_LAYOUT`; rooms/matchmaking are unused at 1 instance | Rejected. **Revisit when** lobbies, matchmaking or session reconnection are actually wanted — then it is genuinely the right answer.                    |
| geckos.io | WebRTC unreliable/unordered datagrams — real UDP semantics      | A STUN/TURN path, UDP port ranges through Traefik, and a much harder Coolify deploy                           | Rejected. **Revisit when** measured WebSocket head-of-line blocking visibly stutters avatars — at 15 Hz over TCP on a LAN-ish RTT it will not.          |
| Nakama    | Matchmaking, social graph, storage, leaderboards, auth          | A second server, its own Postgres, and a Go binary to operate — for a handful of friends                      | Rejected. **Revisit when** accounts, friends lists and persistence are the goal rather than presence.                                                   |
| Socket.IO | Reconnection, rooms, fallbacks, an event protocol               | Frames every message in its own envelope and encourages JSON — the one thing the contract forbids             | Rejected. **Revisit when** a text event bus with reconnection matters more than bytes; the contract's own control channel already covers the text half. |
| PartyKit  | Managed rooms on Cloudflare Durable Objects, very little code   | It is not self-hosted, which is the entire point of this goal                                                 | Rejected. **Revisit when** the answer to "where does this run" stops being "the user's own VPS".                                                        |

### The frame math, verified against the file

`NET_SNAPSHOT_LAYOUT` is uint16 `playerId` (2) + 3 × int32 position (12) + 4 × int16
rotation (8) + 3 × int16 velocity (6) + 2 × uint8 `state`/`vehicleId` (2) = **30 bytes**.
The research figure checks out, and `NET_SNAPSHOT_BYTE_LENGTH` computes it rather than
asserting it, so the codec must read it rather than write `30`.

30 players × 15 Hz × 30 bytes = 13,500 B/s — the "≈ 13.5 KB/s per instance" in the file's
header comment.

### Server → client binary frame

```
offset 0    float64  serverTimeMs    epoch ms, the relay clock
offset 8    uint8    instanceId      DEFAULT_INSTANCE_ID is 1
offset 9    uint8    playerCount     ≤ NET_INSTANCE_CAP (30)
offset 10   playerCount × NET_SNAPSHOT_BYTE_LENGTH
```

This is exactly the binary encoding of `InstanceSnapshot` — `instanceId`, `serverTimeMs`,
`players[]` — which is why the header carries those two and nothing else.
`PlayerTransformSnapshot.serverTimeMs` is per-player in the decoded type but identical across
one frame, so it is carried once and stamped onto each snapshot by the decoder. Byte math:
`10 + 30 × 30 = 910` bytes per frame, × 15 Hz = **13,650 B/s = 13.65 KB/s** downstream per
client. That is the budgeted 13.5 KB/s plus a 1.1% header, which is the price of a clock and
a count, and is the right trade — without a server clock the interpolation buffer has nothing
to schedule against.

Two consequences worth stating up front:

- **Server egress is 30× that.** Each of 30 clients receives its own 13.65 KB/s, so a full
  instance costs the VPS ~410 KB/s ≈ 3.3 Mbit/s out. The contract's "per instance" figure is
  the _client's_ bill. At the actual target of under ten players this is under 1 Mbit/s.
- **`float64` at offset 0 is deliberately unaligned with what follows.** `DataView` has no
  alignment requirement, and every read in this codec is an explicit `getInt32(offset, true)`,
  so there is no cost. Do not "fix" it by padding — that would break the 910-byte figure and
  the contract's little-endian, no-padding rule.

### Where `schemaVersion` goes — a correction

`PlayerTransformSnapshot` carries `schemaVersion: NET_SCHEMA_VERSION`, but there is **no
version field anywhere in `NET_SNAPSHOT_LAYOUT`**. Spending a byte per frame on a constant
would be silly. The connection is long-lived, so the version belongs in the **join
handshake**: the client sends `NET_SCHEMA_VERSION` in its JSON `join`, the server compares,
and a mismatch is closed with a distinct code and a human-readable reason. The decoder then
stamps `NET_SCHEMA_VERSION` onto every snapshot it produces, which is what makes
`isPlayerTransformSnapshot` pass. A stale browser tab after a deploy is the common case here,
and "your client is out of date, reload" is the message it must produce.

### Ownership

`packages/net` and `server/` are listed under **Codex #2** in the CLAUDE.md ownership table.
Everything in this plan that touches those two directories, plus the `packages/shared`
additions in Step 4, is an interface change that needs that owner's review before it lands.
Noting it once, factually; the plan does not otherwise route around it.

---

## Gaps this goal must close

### Gap 1 — the wire contract has no name

`NET_SNAPSHOT_LAYOUT` carries a `uint16 playerId` and nothing else identifying. There is no
name, no colour, no avatar id anywhere in `packages/shared/src/net.ts`. Verified: the whole
layout is transform state.

Names are low-frequency (once per join, never again) and variable-length, so they do not
belong in a fixed-stride binary frame. WebSocket natively distinguishes TEXT from BINARY
frames and `ws` surfaces that as `isBinary` on the `message` event, so **binary = snapshot,
text = JSON control message**. No envelope byte, no discriminator field, no second socket. The
control channel carries `join`, `ack`, `roster` and `leave`; it is the one place JSON is
allowed, and the contract's "never JSON on this path" refers to the snapshot path, which this
is not.

Adding these message shapes to `packages/shared` is an interface change. It does **not**
require bumping `NET_SCHEMA_VERSION` under the rules in `packages/shared/src/version.ts` —
nothing existing changes meaning and no required field is added to an existing type — but the
new types must be versioned by the same constant so client and relay can reject each other,
and that decision needs the owner's sign-off rather than a unilateral choice.

### Gap 2 — nothing serves the baked city in production

Verified in `scripts/dev-server.ts`: every middleware is registered under `apply: 'serve'`,
and the header says so outright — "Nothing here ships." `/bake/` therefore does not exist in a
production build, and `DEFAULT_CITY_BASE_URI` in
`packages/engine/src/runtime/runtime.ts:177` is `'/bake/'`. A deployed client would fetch
`/bake/tileset.json`, get the SPA's index.html or a 404, and render empty ground.

The fix: keep the ~4 MB bake on a **Coolify persistent volume** mounted into the container and
served as static files by the same Node process. Re-baking the world then means writing new
files to a volume, not redeploying code — which matters because the bake is gitignored
(`pipeline/out/`) and regenerating it requires network access to Overpass and a USGS
elevation endpoint that, per commit c55a687's own message, "returns 500 often enough to
matter."

The contract anticipates this. `packages/shared/src/tile.ts:13` — "The only absolute location
in the entire contract is `TileSetManifest.baseUri`" — and line 505, "`baseUri` is the single
point where a hosting decision enters the system. Everything else is relative, so moving from
one object store to another is a one-field change." Verified: `TileSetEntry` and every asset
reference are documented as relative, and `isBaseUri` guards the one absolute. So the volume
is the cheap first host and Coolify's S3-compatible object storage is the scale path, and
moving between them is one field plus one `cityBaseUri` option.

### Gap 3 — the runtime assets are not on this branch

Verified: commit `c55a687` "Track the assets a fresh clone needs to run" exists only on
`remotes/origin/master`. It adds `public/models/character-female.glb` (1,098,684 B),
`public/models/character-male.glb` (2,516,524 B) and `public/models/clips-drunk.glb`
(854,948 B) — **4,470,156 bytes ≈ 4.3 MB**, not the ~5.5 MB in the research note. Branch
`feat/sf-build-system` does not contain that commit, and its `.gitignore` still lists
`public/models/`. The files happen to be present in the working copy as untracked bytes,
which is why `pnpm dev` works locally and why a Docker build would silently produce a client
with no character at all.

That same commit also introduces git-lfs for an 84 MB terrain export, so a naive
`git checkout master -- public/models` on a machine without `git lfs install` is a partial
answer. This must be resolved before any container image is built, and it is Step 11.

### Also found while verifying

- **`@grandfun/net` is not a dependency of anything that ships.** Root `package.json` depends
  on `@grandfun/editor`, `@grandfun/engine`, `@grandfun/game`, `@grandfun/shared` — no `net`.
  `packages/engine/package.json` depends on `shared` and `three` only. Both need the
  dependency added or the imports will not resolve.
- **The engine _is_ allowed to import `@grandfun/net`.** `eslint.config.js:110` forbids engine
  from importing `game`, `editor` and `rules` — `net` is deliberately absent from that list, so
  remote-avatar rendering can consume decoded snapshots directly. `packages/editor` is
  forbidden from importing `net`, which is also correct.
- **`packages/net` is in the Three.js containment list** (`eslint.config.js:135`), so the codec
  and the interpolation buffer cannot touch `three`. They are plain numbers, which is what
  makes them testable in Node — and is why they are Steps 1–3.
- **Velocity overflows are reachable.** `NET_VELOCITY_SCALE` is 1000 into an int16, i.e.
  ±32.767 m/s. `packages/engine/src/character/flight.ts` and the arcade vehicle can exceed
  that. The encoder must **clamp**, not wrap; a wrapped int16 sends a car north at 32 m/s
  instead of south.

---

## Wire format

**Binary frames (server → client only).** As specified above. Clients never send binary
frames of that shape — a client sends its own single 30-byte snapshot with the same per-player
layout and no header, and the server ignores the `playerId` field in it entirely (see Step 5).

**Text frames (JSON, both directions).** Every message is `{ "type": ... }`.

| Direction | `type`   | Payload                                                                                                                                  |
| --------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| C → S     | `join`   | `{ name: string, schemaVersion: number }`                                                                                                |
| S → C     | `ack`    | `{ playerId, instanceId, serverTimeMs, name }` — `name` is the _sanitised_ name, echoed back so the client shows what everyone else sees |
| S → C     | `roster` | `{ players: [{ playerId, name }] }` — sent on join and on every join/leave                                                               |
| S → C     | `leave`  | `{ playerId }`                                                                                                                           |
| S → C     | `error`  | `{ reason }` sent immediately before a close                                                                                             |

Rules that are not negotiable:

1. The server **stamps** `playerId` into every relayed snapshot from the socket it arrived on.
   The client's `playerId` field on an inbound snapshot is overwritten unconditionally, never
   compared. Trusting it makes impersonation a one-line client edit.
2. Names are validated **server-side**: NFC-normalised, control characters and newlines
   stripped, non-printable rejected, length capped (32 code points is generous), empty after
   sanitising → rejected. A name is attacker-controlled text.
3. Name tags are rendered with `textContent`, **never** `innerHTML`. A name that survives
   sanitising and reaches the DOM through `innerHTML` is stored XSS against every other player
   in the instance.

---

## Steps

### Step 1 — Write the per-player snapshot codec in `packages/net`

**Outcome:** A `DataView` encoder and decoder for one player, derived from
`NET_SNAPSHOT_LAYOUT` rather than from hard-coded offsets.

**Do:** Create `packages/net/src/codec.ts` exporting `encodeSnapshot(view, byteOffset, snapshot)`
and `decodeSnapshot(view, byteOffset, serverTimeMs)`. Build the read/write functions by
iterating `NET_SNAPSHOT_LAYOUT` and switching on `field.type`, using `NET_SNAPSHOT_OFFSETS` for
positions and `field.scale` for quantisation — the contract comment at
`packages/shared/src/net.ts:98` requires exactly this. Little-endian on every call. Map
`state` through `PLAYER_MOVEMENT_STATE_CODES` and `vehicleId: null` through `NET_NO_VEHICLE`.
Clamp every quantised value into its wire type's range before writing. Write
`packages/net/src/codec.test.ts` with a round-trip test over ~1,000 pseudo-random snapshots
(fixed seed, no `Math.random`), plus explicit cases: velocity ±100 m/s, rotation at exactly
±1.0, `vehicleId` null and 254, and every `PlayerMovementState`.

**Done when:** `pnpm test` passes and the round-trip test asserts position within 0.5 mm,
rotation within 3.1e-5 per component and velocity within 0.5 mm/s of the input; the ±100 m/s
velocity case decodes to ±32.767 m/s (clamped) rather than a sign-flipped value; and
`grep -n "30" packages/net/src/codec.ts` finds no literal byte length — the file reads
`NET_SNAPSHOT_BYTE_LENGTH`.

**Notes:** `packages/net` is under Three.js containment (`eslint.config.js:135`) and must
import nothing but `@grandfun/shared`. Rotation tolerance is 1/32767 ≈ 3.05e-5; leave a little
slack for the round-trip.

---

### Step 2 — Encode and decode the whole instance frame

**Outcome:** A 910-byte frame for 30 players round-trips through `InstanceSnapshot`.

**Do:** Add `encodeInstanceFrame(snapshot): ArrayBuffer` and
`decodeInstanceFrame(buffer): InstanceSnapshot` to `packages/net/src/codec.ts`, laying out
`float64 serverTimeMs` / `uint8 instanceId` / `uint8 playerCount` and then `playerCount ×
NET_SNAPSHOT_BYTE_LENGTH`. Export `NET_FRAME_HEADER_BYTES = 10`. The decoder must reject a
buffer whose `byteLength !== 10 + playerCount * NET_SNAPSHOT_BYTE_LENGTH` and a `playerCount`
above `NET_INSTANCE_CAP` by returning `null`, not by throwing. Extend the test file with a
full-instance round trip and truncated/oversized/garbage-buffer cases.

**Done when:** a test asserts `encodeInstanceFrame` of 30 players produces
`byteLength === 910`; `910 * NET_SNAPSHOT_RATE_HZ === 13650` is asserted as a literal budget
test so the number in this document cannot silently drift; and every malformed buffer case
returns `null` with no exception escaping.

**Notes:** Decoding must survive hostile bytes — this function runs on data from a socket
before anything else has vetted it.

---

### Step 3 — Build the interpolation buffer

**Outcome:** Remote players render 100 ms in the past, extrapolate for at most 250 ms, and
then report themselves as stale.

**Do:** Create `packages/net/src/interpolation.ts`. A per-player ring of recent
`PlayerTransformSnapshot`s; `sample(playerId, nowMs)` returns position and rotation at
`nowMs - NET_INTERPOLATION_DELAY_MS`, lerping position and slerping rotation (write the slerp
by hand — `three` is banned here) between the two bracketing samples. Past the newest sample,
extrapolate along `velocity` up to `NET_MAX_EXTRAPOLATION_MS`; beyond that return a `fade`
factor ramping to 0 so the caller can dissolve the avatar instead of letting it drift somewhere
absurd. Drop samples older than one second. Test with an injected clock and a hand-built
sample sequence — no timers, no sleeps.

**Done when:** `pnpm test` shows a straight-line walker at 2 m/s sampled at 60 Hz against
15 Hz input reproducing position within 2 cm across the whole path; a fed-then-starved player
extrapolating for 250 ms and returning `fade === 0` at 251 ms; and out-of-order arrival
(t=100 delivered after t=200) producing the same output as in-order arrival.

**Notes:** This is the last step that needs nothing but Node. Steps 1–3 together are the whole
of `packages/net` except the socket client.

---

### Step 4 — Add the control channel to `packages/shared`

**Outcome:** `join` / `ack` / `roster` / `leave` / `error` exist as typed, guarded shapes both
sides agree on, along with the one name sanitiser.

**Do:** Add `packages/shared/src/net-control.ts` (or a section of `net.ts` — the owner's call)
with the five interfaces from the Wire format table, a hand-written `isX` guard for each in the
style of `isPlayerTransformSnapshot`, and `sanitisePlayerName(raw: unknown): string | null`:
NFC-normalise, strip `\p{C}`, trim, collapse internal whitespace runs, reject if the result is
empty or exceeds `NET_MAX_NAME_LENGTH = 32` code points. Export it from
`packages/shared/src/index.ts`. Record in the file header that `NET_SCHEMA_VERSION` stays 1
because nothing existing changed meaning, and that the constant nonetheless gates the
handshake. Tests next to it, per house style.

**Done when:** `pnpm test` passes with cases for `"  Ada  "` → `"Ada"`, `"a�b"` → `"ab"`,
`"<script>alert(1)</script>"` surviving as literal text (sanitising is not escaping — the DOM
rule in Step 10 is what makes it safe), a 33-character name → `null`, `"‮"`-only → `null`,
and `"é"` in NFD and NFC comparing equal after normalisation.

**Notes:** This is a `packages/shared` interface change and needs the review the CLAUDE.md
ownership table describes. Validators stay hand-written and dependency-free — no schema
library reaches the browser bundle.

---

### Step 5 — Build the relay in `server/`

**Outcome:** A `ws` server that assigns ids, stamps them, and fans a 15 Hz frame out to every
socket in the instance.

**Do:** `pnpm --filter @grandfun/server add ws @types/ws`. Write `server/src/relay.ts` and
`server/src/main.ts`. On connection: check the connection count against `NET_INSTANCE_CAP` and
close the 31st with code `4003` and a reason; assign the lowest free `PlayerId`; wait for a
text `join`. On `join`: check `schemaVersion` against `NET_SCHEMA_VERSION` (mismatch → `error`

- close `4001`), run `sanitisePlayerName` (invalid → `error` + close `4002`), store, reply
  `ack`, broadcast `roster`. On binary message: `decodeSnapshot`, **overwrite `playerId` with the
  id bound to this socket**, and store as that player's latest state. A `setInterval` at
  `1000 / NET_SNAPSHOT_RATE_HZ` encodes one `InstanceSnapshot` and sends the same `ArrayBuffer`
  to every open socket. On close: free the id, broadcast `leave` and `roster`. Construct the
  server with `{ maxPayload: 1024 }` — the largest legal client message is one 30-byte snapshot
  or a short JSON join. Per-socket inbound rate limit: a token bucket of 60 messages/second,
  refilled per second; over it, close with `4029`. Serve `GET /healthz` → `200 "ok"` from the
  same `http.Server`, and read `process.env.PORT` with a `3000` fallback. Add
  `"dev:relay": "node --run"`-equivalent wiring to the root `package.json` scripts.

**Done when:** `PORT=3001 node …` starts, `curl -sf localhost:3001/healthz` prints `ok`, and a
throwaway Node script using the global `WebSocket` connects, sends `join`, and prints an `ack`
containing a `playerId` and the sanitised name.

**Notes:** `server/` is Codex #2's package per the ownership table. It may import
`@grandfun/net` and `@grandfun/shared` and is forbidden `engine`/`game`/`editor`
(`eslint.config.js:132`) — the codec being in `net` is what makes that legal.

---

### Step 6 — Attack your own relay

**Outcome:** Every trust-boundary rule in this document is a test that fails when the rule is
removed.

**Do:** Write `server/src/relay.test.ts` driving a real relay on an ephemeral port with the
global `WebSocket` (Node 22+ has it; no browser, no extra dependency). Six cases: (a) client A
sends a snapshot whose `playerId` field is B's id — assert the frame B receives attributes that
position to **A**; (b) a 64 KB binary message closes the socket rather than being buffered;
(c) 500 messages in one tick trips the rate limit and closes with `4029` while other clients
keep receiving frames; (d) the 31st connection is closed with `4003` and the first 30 are
unaffected; (e) `join` with `schemaVersion: 999` closes with `4001`; (f) `join` with
`{ name: "<img src=x onerror=alert(1)>" }` produces an `ack` whose name is that literal string
and a `roster` entry containing it as text.

**Done when:** `pnpm test` passes all six, and commenting out the `playerId` stamp in
`relay.ts` makes case (a) fail.

**Notes:** Case (f) proves the string survives the server intact — deliberately. The server's
job is to bound it, not to escape it; escaping is a rendering concern and belongs at the DOM,
where Step 10 puts it.

---

### Step 7 — Write the relay client in `packages/net` and test two clients headlessly

**Outcome:** A browser-safe client that joins, streams local snapshots at 15 Hz, and exposes
interpolated remote players — provable without a browser.

**Do:** `packages/net/src/client.ts` exporting `connectRelay({ url, name, instanceId })`
returning `{ playerId, send(snapshot), sample(nowMs), roster, onRoster, onLeave, close() }`.
Native `WebSocket` with `binaryType = 'arraybuffer'`; branch on `typeof event.data === 'string'`
for the control channel. Feed decoded frames into the Step 3 buffer, excluding the local
player's own id. Track clock skew from `ack.serverTimeMs` so `sample()` takes a local
`performance.now()`-based time. Add `@grandfun/net` to the root `package.json` dependencies.
Write `packages/net/src/client.test.ts` that boots the relay from Step 5 and connects two
clients.

**Done when:** `pnpm test` shows client B's `sample()` for A's id landing within 5 cm of the
position A sent 150 ms earlier, B's roster containing A's name, and B receiving a `leave` for
A within 100 ms of A closing.

**Notes:** The test imports `server/` from a `packages/net` test. If that trips the dependency
lint, invert it — put the two-client integration test in `server/` instead, which is allowed to
import `net`. Do not add an eslint-disable.

---

### Step 8 — Render remote avatars in the engine

**Outcome:** Other players appear as animated characters at their interpolated positions.

**Do:** `packages/engine/src/net/remote-players.ts`. Reuse `loadCharacter` from
`character/loader.ts` and `createAnimator` from `character/animator.ts` — one loaded GLB, cloned
per remote player with `SkeletonUtils.clone` so skeletons are independent while geometry and
material are shared. Drive the clip from decoded `state` plus interpolated speed, reusing the
same gait thresholds the local controller uses; apply the `fade` from Step 3 to material
opacity. Cap the pool at a constant `MAX_VISIBLE_REMOTE_PLAYERS`, sorting by distance from the
camera and hiding the rest. Add `@grandfun/net` to `packages/engine/package.json`. Expose
`Runtime.remotePlayers` and update it from the existing frame loop in `runtime.ts`.

**Done when:** with the relay running and two tabs open, an avatar visibly walks in tab A
mirroring what the player does in tab B, its walk/run animation changes with its speed, and
killing tab B's socket makes its avatar fade out over ~250 ms rather than freezing or
teleporting.

**Notes:** A skinned mesh is not one of `scene-budget.ts`'s three buckets — merged-static,
`InstancedMesh`, `BatchedMesh` — and cannot be, because its vertices change every frame. Do not
force it into a bucket; that is the honest reason the next step measures it by hand instead.

---

### Step 9 — Measure the avatar cost and set the ceiling

**Outcome:** A number for what one remote avatar costs, and a `MAX_VISIBLE_REMOTE_PLAYERS`
justified by it.

**Do:** With the Mission bake streaming, open the F3 overlay and record `draws`, `tris` and
`frame` with 0 remote players, then spawn synthetic remotes (a debug chat command driving the
same pool with scripted positions) at 1, 2, 4 and 8. Record every reading in this file as a
table. Set `MAX_VISIBLE_REMOTE_PLAYERS` to the largest count that keeps `frame` under the
budget the overlay is already colouring against, and hide the remainder.

**Done when:** the table exists here with real F3 numbers, and the chosen constant is the
number the measurement supports, stated with the per-avatar draw-call and triangle delta.

**Notes:** The city is over budget **before** any player exists —
`pipeline/README.md:157` records a projected resident cost of **356,961 triangles against a
280,000 allowance**, and the engine budgets are 150 draw calls and 350,000 triangles. This step
therefore measures a delta against an already-failing baseline; that is worth knowing and is
not this goal's problem to fix. What _is_ this goal's problem is not making it materially
worse, which is what the ceiling is for.

---

### Step 10 — Name entry, roster and name tags in the shell

**Outcome:** A player types a name before joining and can see who else is here.

**Do:** In `src/main.ts`, before `createRuntime`, show a small overlay with a text input,
defaulting from `localStorage` and writing back to it. Pass the name to `connectRelay` with
`import.meta.env.VITE_RELAY_URL ?? \`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws\``.
Render each remote player's name as a `Sprite`with a canvas texture, or as an absolutely
positioned`<div>`projected from the avatar's head — whichever, the text is written with`textContent`or`canvas.fillText`, and `innerHTML`appears nowhere on this path. Add a roster
list to the existing chat/overlay UI, also`textContent`.

**Done when:** two browser tabs on `localhost:5173` (relay on 3001) each show the other's name
above a moving avatar; joining with the name `<img src=x onerror=alert(1)>` displays that text
literally above the avatar with no dialog and no console error; and
`grep -rn "innerHTML" src/ packages/engine/src/net/` returns nothing.

**Notes:** This is the whole local milestone — two tabs, two names, two avatars. Everything
after this is deployment.

---

### Step 11 — Resolve where the runtime assets come from

**Outcome:** A build on a clean checkout of this branch produces a client with a character in
it.

**Do:** Decide one of: cherry-pick `c55a687`'s `public/models` portion onto
`feat/sf-build-system` and drop `public/models/` from `.gitignore` (4.3 MB of ordinary git
objects, the same call that commit already made and defended); or merge `origin/master`; or
publish the three GLBs to the same Coolify volume as the bake and point `characterUrl` /
`drunkClipsUrl` at it. Whichever, record the choice here. Then verify from a scratch clone.

**Done when:** `git clone` into a fresh directory, `pnpm install && pnpm build`, and
`ls dist/models/*.glb` lists three files totalling 4,470,156 bytes — or, for the volume
option, `curl -sfI $BASE/models/character-male.glb` returns `200` with
`content-length: 2516524`.

**Notes:** `c55a687` also introduces git-lfs for an 84 MB terrain export. If you merge or
cherry-pick, run `git lfs install` first or that file arrives as a 130-byte text pointer.
Nothing at runtime reads it, so it is a nuisance rather than a break — but a `pnpm build` that
tries to bundle a pointer file is a confusing failure.

---

### Step 12 — Serve the client and the bake from the relay process

**Outcome:** One Node process answers `/`, `/bake/…` and `/ws` — so there is no CORS config and
no second origin.

**Do:** Extend `server/src/main.ts`'s `http.Server`: static-serve `dist/` from
`process.env.CLIENT_DIR` with SPA fallback to `index.html`; static-serve
`process.env.BAKE_DIR` under `/bake/`; keep `/healthz`; attach the `ws` server on the `upgrade`
event at path `/ws`. Reuse the path-confinement approach from `scripts/dev-server.ts`'s
`resolveWithin` — copy it into `server/`, do not import across the boundary, since Node code
may not import `scripts/`. Set long-lived immutable `Cache-Control` on `/bake/` (tile assets
are content-addressed and digest-verified by `TileSource`) and `no-cache` on `index.html`. If
`BAKE_DIR` is unset or empty, log it plainly and serve nothing there — a null city is correct
behaviour, not a crash.

**Done when:** `CLIENT_DIR=dist BAKE_DIR=pipeline/out/mission16th/bake PORT=3001 node …` serves
the game at `http://localhost:3001`, `curl -sf localhost:3001/bake/tileset.json | head -c 40`
prints JSON, and the F3 overlay's `tiles` row shows a non-zero resident count with no dev
server running anywhere.

**Notes:** This is the deployed answer to Gap 2. `DEFAULT_CITY_BASE_URI` stays `'/bake/'` and
keeps working unchanged, which is the point of serving both from one origin. If the bake ever
moves to object storage, it becomes one `cityBaseUri` option — `TileSetManifest.baseUri` is
designed for exactly that.

---

### Step 13 — Write the Dockerfile

**Outcome:** One image builds the client and runs the relay, with no dev dependencies in the
runtime layer.

**Do:** A multi-stage `Dockerfile` at the repo root. Stage 1 on `node:24-slim`: enable corepack,
copy `pnpm-lock.yaml`, `pnpm-workspace.yaml` and every `package.json`, `pnpm install
--frozen-lockfile`, copy the source, `pnpm build`, and bundle the server with the Vite already
in the toolchain — `pnpm exec vite build --ssr server/src/main.ts --outDir dist-server` — so no
new build dependency enters the repo. Stage 2 on `node:24-slim`: copy `dist/` and
`dist-server/`, `pnpm install --prod` for `ws` only (or let the SSR bundle externalise it and
install it directly), `ENV PORT=3000 CLIENT_DIR=/app/dist BAKE_DIR=/data/bake`, `EXPOSE 3000`,
`CMD ["node", "dist-server/main.js"]`. Add a `.dockerignore` covering `node_modules`,
`pipeline/out`, `pipeline/.cache`, `Animations`, `assets`, `Thomas`.

**Done when:** `docker build -t grandfun .` succeeds, `docker run -p 3000:3000 -v
$PWD/pipeline/out/mission16th/bake:/data/bake grandfun` serves the game on
`localhost:3000`, and two browser tabs against that single container see each other's avatars.

**Notes:** Try `node server/src/main.ts` first — Node 24 strips types natively and would save
the bundling stage entirely. It will likely fail on the `@grandfun/shared` import, because type
stripping is disabled for anything resolved under `node_modules` and pnpm workspace links live
there. Spend two minutes finding out; if it works, delete the SSR stage.

---

### Step 14 — Deploy to Coolify

**Outcome:** The game is live at an HTTPS URL on the user's own instance.

**Do:** Create a Coolify application from this repository, Dockerfile build pack. Set the
domain; Coolify's Traefik terminates TLS and **proxies WebSocket over the same HTTPS route with
no extra configuration** — an `Upgrade` on `/ws` follows the same rule as any other path, which
is precisely why Step 12 put them on one origin. Set `PORT=3000`. Configure the health check
against `/healthz`. Create a persistent volume mounted at `/data`, and upload the bake into
`/data/bake` (the same `scp`/volume copy you would use for any static payload) so a re-bake
never requires a redeploy. Deploy.

**Done when:** the public URL loads the game over HTTPS; the browser devtools Network panel
shows the `/ws` request completing with status `101 Switching Protocols` over `wss:`; the F3
overlay shows a non-zero `tiles` count; and Coolify's health check reads healthy.

**Notes:** The Coolify MCP server was added at user scope this session — its tools become
available only **after a Claude Code restart**, so this step is either done through the MCP
tools in a later session or through the Coolify web UI now. Either produces the same
application.

---

### Step 15 — Verify the deployed instance with real players

**Outcome:** Several friends in one shared San Francisco, within budget.

**Do:** Send the URL to three or more people. Each types a name and joins. Walk around
together. Watch the relay's logs for close codes. Read F3 with everyone present.

**Done when:** every player sees every other player's name and avatar moving; the roster count
matches the number of tabs; the F3 `frame` row stays inside the budget colour with all of them
visible; one player force-quitting removes their avatar from the others within 100 ms; and the
31st connection is refused with close code `4003` rather than degrading the instance (test it
with a loop of headless clients, not thirty friends).

**Notes:** If the `frame` row goes red, `MAX_VISIBLE_REMOTE_PLAYERS` from Step 9 is the dial —
that is what it is for.

---

## Out of scope

- **The economy.** Money, ownership and progression are server-authoritative over HTTP against
  Postgres, per `server/src/index.ts`'s own header. None of it exists and none of it is needed
  to walk around together.
- **Auth and accounts.** A name typed into a box is not identity. Two players may pick the same
  name; the `playerId` is what is unique, and it is reused after a player leaves — the contract
  says so.
- **Persistence.** The relay is pure memory. Restarting it disconnects everyone and forgets
  every name, which is correct for a presence relay.
- **Sharding, lobbies, matchmaking, reconnection tokens.** `instanceId` is a parameter from day
  one and the alpha ships exactly one instance. When this stops being true, re-read the
  Colyseus row of the decision table.
- **Reconciliation, lag compensation, anti-cheat on movement.** Explicitly excluded by the
  contract. A player who teleports is a curiosity.
- **Shared vehicles.** `vehicleId` and the `driving`/`passenger` states ride along on the wire
  because the layout is frozen, but two players in one car is a synchronisation problem this
  goal does not solve.
- **Voice, text chat between players, emotes.** The existing chat is a local command bar.
- **Collision.** Still absent everywhere; remote avatars will walk through walls alongside you.
- **Avatar customisation** — `goals/avatars/`, another agent's.
- **Desktop packaging** — `goals/tauri/`, another agent's.
- **Editing together.** `/build` deltas are written to the local checkout by the dev server,
  which does not ship. Collaborative authoring is a different goal with a different contract.
