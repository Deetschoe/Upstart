# Part 06 — Polish and scale

The last mile: the things that make the instance feel inhabited rather than merely
populated, plus the honest re-measurement that the budgets survived all of it. Runs last —
chat wants the event channel (01), toasts want the roster flow, spawn spreading wants the
respawn helper (04), and the re-check is meaningless before the features it measures exist.

---

### Step 1 — Chat travels

**Outcome:** The chat box that already exists (`T`, `ui/chat.ts`) sends non-command lines to
everyone, rendered as `name: text` with the same trust discipline as name tags.

**Do:** Extend `GameEvent` with `{ kind: 'chat', text }` (client) — the server sanitises
(reuse the shape of `sanitisePlayerName` in a `sanitiseChatText`: NFC, strip `\p{C}`, cap at
`NET_MAX_CHAT_LENGTH = 256` code points, reject empty), stamps `senderId` as always, and
rate-limits chat specifically at 3 messages per 5 s (drop, with a targeted "slow down" back
to the sender — chat is the one place silence reads as a bug). The shell routes non-command,
non-`//`-escaped lines to `sendEvent` when connected (local echo stays for offline), and
prints inbound chat through the existing `Chat.print` as `` `${name}: ${text}` `` — resolved
from the roster by `senderId`, written by `textContent` like every line already is. `/help`
gains a line saying plain text is heard by everyone now.

**Done when:** `server/src/relay-chat.test.ts` passes: a `<img src=x onerror=alert(1)>`
message arrives at the other client as that literal text; a 300-code-point message is
rejected; the 4th message in 5 s is dropped with the targeted notice; and a two-tab check
shows B's message in A's log with B's name, and `grep -rn "innerHTML" src/ packages/engine/src/ui/`
returns nothing.

**Notes:** Interface change (`net-events.ts`), review applies. Chat re-uses the eight-line,
six-second log — no new UI. A mute list is deliberately absent at friends scale; note it
here if it is ever missed.

---

### Step 2 — Join and leave toasts

**Outcome:** Arrivals and departures are announced, so the roster panel is not the only
evidence the world changed.

**Do:** In `src/multiplayer.ts`, diff consecutive rosters: a new `playerId` prints
"_name_ joined" and a vanished one "_name_ left" through `Chat.print` (system tone) — the
chat log **is** the toast surface; a second stacking-toast widget would be a parallel UI for
the same eight lines. Suppress the initial roster (joining yourself is not news) and
suppress during reconnect teardown so a heal does not announce ten departures.

**Done when:** a two-tab check: opening tab B prints "B joined" in A within a second;
closing it prints "B left"; and restarting the relay with both tabs open (Part 01 reconnect)
produces no spurious join/leave storm in either log.

---

### Step 3 — Ping on F3

**Outcome:** The debug overlay answers "is it the network" with a number.

**Do:** Part 01 Step 8 exposed `rttMs` on the client. Add a `ping` row to
`debug/overlay.ts`'s table — fed through the same runtime debug-stats path the other rows
use, `—` when not connected — coloured against 100 ms (amber) and 250 ms
(red, the extrapolation ceiling: past this remotes are visibly guessing).

**Done when:** F3 with a local relay shows a single-digit ping; adding
`tc`-style artificial delay (or simply a phone-hotspot join to the live deploy) shows the
number move and the colour change; disconnected shows `—`.

**Notes:** Overlay is engine (Claude Code), `rttMs` is net (Codex #2) — the seam is one
number on `Runtime`'s existing stats plumbing, agreed once.

---

### Step 4 — Interest management at the render edge

**Outcome:** The 8-avatar cap stops flickering at its boundary and the hidden 22 stop
costing tag DOM — without any server-side filtering, which the arithmetic does not justify.

**Do:** First, write the justification down here: at cap, full fan-out is 13.65 KB/s per
client — server-side interest filtering would save bytes nobody is short of while adding
per-client frames (30 encodes instead of 1). The real costs are client-side, so fix those:
add hysteresis to `remote-players.ts`'s nearest-8 selection (a tracked player must beat an
incumbent by 15% distance to displace it) so two players orbiting the boundary do not swap
avatars every frame — extend `remote-players.test.ts` with an oscillating-distance case
asserting no swap under 15%; and in the shell, create tag/health-bar elements only for
players present in `positions()` (already the tag behaviour — assert it stays true at 30
tracked / 8 drawn using `/remotes`-style synthetic pressure plus real clients).

**Done when:** the hysteresis test passes; and a live check with 9+ connected clients (the
Step 7 bot script provides them) walking the boundary shows no avatar popping in/out per
frame at the F3 level — `draws` stays flat instead of oscillating by 5.

**Notes:** This is the honest scope. If a real session at 30 players ever hurts, the next
tool is snapshot-rate reduction for distant players (server-side, per-client send skip),
and it goes through the ledger like everything else.

---

### Step 5 — Spawn-point spreading

**Outcome:** Two players joining in the same minute no longer spawn inside each other on the
same square metre.

**Do:** Part 04 Step 5 already put `spawnPointFor(playerId)` in `packages/shared`: a ring of
positions around the instance spawn — 3 m radius, `NET_INSTANCE_CAP` evenly spaced slots
indexed by `playerId`, deterministic so client and server agree without a message. Use it in
two places: the server's respawn events (done in 04), and the client's initial placement —
after `ack` delivers the `playerId`, the shell offsets the character to its slot via the
`/tp` machinery before the first snapshot is sent. Offline players stay at the default
spawn, unchanged.

**Done when:** a `packages/shared` test asserts all 30 slots are distinct and ≥ 1 m apart;
and a three-tab check: three fresh joins stand in a visible arc, no avatar intersecting
another, each tab seeing the same arrangement.

**Notes:** Deriving the slot from `playerId` costs zero wire bytes and survives reconnects
(a new id is a new slot, which is fine — you moved).

---

### Step 6 — AFK timeout

**Outcome:** An abandoned tab stops holding a seat in a 30-cap instance.

**Do:** Server-side: a member whose relayed position has moved less than 2 m in 10 minutes
(track a reference position + timestamp per member; update the reference on any move beyond
2 m) is closed with a new code `4008` and prose "Disconnected for inactivity — reload to
rejoin." The client's Step 6 (Part 01) code map treats `4008` as non-retryable —
auto-reconnecting an AFK player defeats the point — and shows the message with a rejoin
button (the reload).

**Done when:** `server/src/relay.test.ts` gains a case with an injected clock: a member
sending identical snapshots for 10 minutes is closed with `4008` and leaves the roster; a
member drifting 3 m every few minutes survives; and a browser check with the timeout
temporarily set to 30 s shows the banner and a working rejoin.

**Notes:** Position, not message flow, is the AFK signal — the client sends 15 Hz forever,
so socket liveness proves nothing about the human.

---

### Step 7 — Instance-full UX, and the bots to test it

**Outcome:** Player 31 gets a door, not an error — and the project gains a load-generation
script every scale test in this part reuses.

**Do:** Write `scripts/net-bots.mjs` (Node, global `WebSocket`, no browser): connect N
clients that join with generated names and stream plausible walking snapshots at 15 Hz —
the tool for this step, Step 4's boundary test, and Step 8's measurement. Then the UX: on
close `4003`, the shell shows "This instance is full (30/30) — retrying…" and retries every
30 s (Part 01's reconnect loop already classifies `4003` retryable; this step gives it the
specific banner and a manual "try now" affordance in the notice line).

**Done when:** `node scripts/net-bots.mjs --count 30` against a local relay fills it
(server log confirms 30); a 31st browser tab shows the full banner; killing one bot gets
the tab in on the next retry without a reload.

---

### Step 8 — The measured re-check

**Outcome:** Every budget claim this goal has made is replaced by a measured number,
recorded here.

**Do:** With the local relay plus `net-bots.mjs --count 29` and one real tab: record the F3
table — `frame`, `draws`, `tris`, memory — at bot counts 0, 8, 16, 29, with a brawl running
(bots cycling punch events if the script grew them, else two real tabs brawling amid 27
bots). Record server egress (the relay logs bytes-per-second per socket for the run — add a
temporary counter) against the ledger's 13.68 KB/s steady / ~18 KB/s worst claims. Record
heap over 10 minutes idle-at-cap for the ~0 MB/min budget. Then `pnpm verify` and
`pnpm check:budget` — the event channel and shared-world code ship in the client bundle and
the 8 MB gate is the arbiter of whether that was free. Write every number into a table in
this section, with the date.

**Done when:** the table exists here with real numbers for all four bot counts; the ledger
in the goal README is annotated _measured_ next to each estimated row, corrected where
wrong; `pnpm verify` passes; and any budget the numbers breach has a named owner and a
follow-up line here rather than a shrug — the F3-overlay-first doctrine, closing the loop
it opened.

#### Measured, 2026-08-16

Setup: production build (`pnpm build` + `pnpm build:server`), one-process relay on
`:3001` serving `dist/` and the Mission bake; `scripts/net-bots.mjs` for load; the real
client in system Chrome (headless=new, ANGLE-on-Metal — Apple GPU, not SwiftShader) at
1600×913, driven over CDP the way `tools/bench-runner.mjs` does. F3 table read off the
live panel, last sample after ≥ 10 s at each count.

| Bots         | frame (median) | fps | draws | tris   | heap  | ping |
| ------------ | -------------- | --- | ----- | ------ | ----- | ---- |
| 0            | 16.7 ms        | 60  | 29    | 49,834 | 19 MB | 1 ms |
| 8            | 16.7 ms        | 60  | 46    | 51,736 | 29 MB | 1 ms |
| 16           | 16.7 ms        | 60  | 48    | 52,074 | 23 MB | 1 ms |
| 29           | 16.7 ms        | 60  | 60    | 56,175 | 32 MB | 1 ms |
| 29, brawling | 16.7 ms        | 60  | 60    | 56,175 | 28 MB | 1 ms |

Frame time is vsync-pinned at every count — the avatar cap is doing its job; draws top
out at 60 of 150 (the 8-avatar pool at 5 calls each, frustum-culled, over the 29-draw
baseline) and stay flat while bots orbit the boundary. Triangles at cap are +6,341 over
the empty-instance baseline, against a +8,304 worst-case prediction.

Server egress, per socket, measured at the bots' own receive counters
(`net-bots.mjs --stats`): **12.7 KiB/s** at 29 clients steady, **13.2 KiB/s** at the full
30 (≈ 13.5 kB/s decimal — the ledger's 13.68 kB/s estimate, confirmed), **13.8 KiB/s**
at 29 with ~15 swings/s of brawl (+1.1 KiB/s). Whole-instance egress at cap ≈ 400 kB/s
≈ 3.2 Mbit/s, inside the ledger's 4.5 Mbit/s worst-case claim. The 31st connection was
refused with `4003` and the full-instance prose while 30 bots held the seats.

Heap over 10 minutes idle-at-cap (29 bots, one real tab, 128 five-second samples): a GC
sawtooth between 20 and 46 MB, first-minute mean 26 MB, last-minute mean 31 MB — no
monotonic growth, **~0 MB/min** within GC noise, budget held. The run ended with a bonus
Step 6 confirmation under production config: the idle measuring tab was closed `4008` at
the 10-minute mark while all 29 moving bots kept their seats, and the ping row read `—`
after the drop.

`pnpm verify` passes end to end; `pnpm check:budget` reads **6.78 MB of 8.00 MB (84.7%)**
after the chat/toast/ping/spawn code shipped — the event channel additions were free at
the gate. No budget breached; no follow-up owed.

**Notes:** The city was already over its triangle budget before multiplayer existed
(`goals/multiplayer/README.md` Step 9); the pass/fail here is _delta from that baseline_,
same as it was for avatars.

---

## Test inventory

| File                                                        | Kind    | Covers                                              |
| ----------------------------------------------------------- | ------- | --------------------------------------------------- |
| `server/src/relay-chat.test.ts`                             | Node    | sanitising, length, rate limit, literal-text XSS    |
| `server/src/relay.test.ts` (extended)                       | Node    | AFK close `4008`, drifting survivor                 |
| `packages/shared` tests (extended)                          | Node    | spawn slot distinctness and spacing                 |
| `packages/engine/src/net/remote-players.test.ts` (extended) | Node    | selection hysteresis                                |
| `scripts/net-bots.mjs`                                      | Tool    | load generation for Steps 4, 7, 8                   |
| browser checks (Steps 1–3, 5–8)                             | Browser | chat, toasts, ping row, spawn arc, full-instance UX |
