# 03 — Voice chat

Players hear each other talk, from where the other player is standing. Voice is WebRTC
peer-to-peer: the audio never passes through our server, it is DTLS-SRTP encrypted between
the two browsers by construction, and the only thing the relay carries is the signalling —
SDP offers, answers and ICE candidates, as text frames on the socket that already exists.
The mesh is bounded by proximity rather than by instance size, which is what makes a
peer-to-peer design survive a 30-player cap. The microphone is opt-in, separately from the
camera, mutable in one keystroke, and visibly indicated whenever it is live.

## Depends on

- **`goals/multiplayer/`** — the relay, the socket, the roster, and the ability to send a
  text control message addressed to one other `PlayerId`. This is a hard dependency; there
  is no voice without signalling.
- **[01 — character select](./01-character-select.md)** — for a body to attach the sound to
  and a name to put on the speaking indicator. Voice would technically work without it;
  positional audio from an invisible source would not.
- The media-consent panel from **[02 Step 1](./02-face-tracking.md)** — the microphone is
  the second toggle on the same panel. Build whichever comes first; the panel is shared.
- A secure context. `RTCPeerConnection` and `getUserMedia` both require one. `localhost` is
  fine for development; **the Coolify deployment must be HTTPS, and the relay must be
  `wss://`** — a `ws://` socket from an `https://` page is blocked as mixed content, and
  the symptom is "multiplayer stopped working", not "certificate".
- `packages/engine/src/hud/hud.ts` for the indicators, `input/keyboard.ts` for the key.

## Decision record

**WebRTC peer-to-peer mesh, not an SFU — for now, and with a stated trigger.** For a
handful of nearby players, a mesh needs no new server, no new port, no new deployment and
no new thing to page anyone at 3am. Signalling is text on the existing socket. The full
comparison, the per-peer bandwidth table and the SFU options (LiveKit, mediasoup, Janus)
are in [README.md](./README.md#voice-webrtc-peer-to-peer-mesh-proximity-gated-signalled-over-the-existing-relay-socket).
The summary: **8 peers is the practical ceiling, 12 is the hard one, and
`NET_INSTANCE_CAP` is 30**, so a full-instance mesh is impossible and something has to
bound the degree.

**Proximity is what bounds it.** Connect only to peers within **30 m**, capped at the **8
nearest**. This is not a workaround; it is what a city sim wants anyway — you hear the
people on your corner, not the people in Twin Peaks. A 30-player instance spread across
nine tiles is a sparse graph. A crowd of twelve on one corner is where it starts to bite,
and Step 10 defines what "bites" means numerically.

**Rejected — an SFU from the start.** A UDP port range published directly on the host
(which a Coolify reverse proxy will not do for you), its own TLS, its own tokens, its own
metrics, its own restarts. On a small self-hosted box that is a second production service,
not a library choice. It is the right answer when the measurement in Step 10 says so and
not before.

**Rejected — routing audio through the existing WebSocket relay.** It would work, and it
would put every byte of everyone's voice through our box, add a hop of latency, require
encoding audio ourselves, and throw away the end-to-end encryption WebRTC gives for free.
The relay operator being unable to listen is a property worth keeping.

**Push-to-talk is the default; open mic is opt-in.** Hold `V` to talk. An open microphone
in a game is how a housemate's phone call ends up in a stranger's headphones. A toggle for
open mic exists for people who want it, and the `MIC` indicator makes the state
unambiguous either way.

**STUN first, TURN when measured.** Ship with a STUN server and instrument the ICE
connection state. TURN is genuinely needed for symmetric NAT and restrictive networks; the
usual prior is on the order of one connection in ten, and relaying voice is cheap enough
(30 peers × 32 kbit/s each way is under 2 Mbit/s) that `coturn` on the same box is
affordable. It is deferred only because it needs ports 3478/5349 published directly, which
is the same Coolify problem the SFU has in miniature — so it should be pulled by a number,
not a hunch.

**Opus, mono, ~32 kbit/s, with the browser's own voice processing on.**
`echoCancellation`, `noiseSuppression` and `autoGainControl` are three constraints on
`getUserMedia` and are worth more than any DSP we would write. Opus at 32 kbit/s mono is
comfortably better than a phone call.

**Positional audio through Three.js `PositionalAudio`.** The engine already owns a scene
graph in metres with the player at a known position; spatialising a voice is attaching an
audio node to an `Object3D`. Do not build a panner rig by hand.

## Steps

### Step 1 — Add the microphone toggle to the consent panel, separately from the camera

**Outcome:** A microphone opt-in that is its own decision, with its own explanation, and no
prompt until it is clicked.

**Do:** Extend `packages/engine/src/ui/media-consent.ts` (02 Step 1) with a second, wholly
independent toggle. Its text says: your microphone is sent directly to nearby players, not
through our server; it is encrypted between browsers; hold `V` to talk; you can turn it off
at any time. Call `getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true,
autoGainControl: true }, video: false })` from the click handler only. Camera and
microphone are acquired in **separate** `getUserMedia` calls so that declining one does not
deny the other — a single combined call that is denied denies both, and there is no way to
tell afterwards which the user objected to.

**Done when:** with a clean profile, accepting the camera prompts for the camera only and
leaves the microphone with no permission entry for the origin; accepting the microphone
prompts for the microphone only; declining either leaves the other working; and declining
both leaves a fully playable game with no further prompts for the session.

### Step 2 — Signal over the relay socket

**Outcome:** Two clients can exchange SDP and ICE through the relay, addressed by
`PlayerId`, on the socket that already exists.

**Do:** Add three **text** control message types to the relay protocol — `voice-offer`,
`voice-answer`, `voice-ice` — each carrying `{ from: PlayerId, to: PlayerId, payload }`.
The relay's only job is to forward a message to the addressed player in the same instance:
it validates that `from` matches the authenticated socket (a client must not be able to
forge an offer from someone else), that `to` is present in the same instance, and that the
payload is under a size cap; it never parses SDP. No binary layout changes, so
`NET_SCHEMA_VERSION` is untouched by this step. Guard the message shapes with hand-written
validators in `packages/shared`, in the style of `isPlayerTransformSnapshot`.

**Done when:** with two browser windows joined, a relay log line shows an offer forwarded
from one `PlayerId` to the other and an answer forwarded back; a hand-crafted message with
a `from` that is not the sender's own id is rejected and logged; and a message addressed to
a `PlayerId` in another instance is dropped.

**Notes:** Glare — both peers offering simultaneously — is real and is what "perfect
negotiation" exists for. The simplest correct tiebreak here is that **the lower `PlayerId`
is always the offerer**; ids are relay-assigned and unique within an instance, so the rule
needs no extra state and no negotiation about who negotiates.

### Step 3 — Establish one peer connection and hear a voice

**Outcome:** Two players, one connection, audible speech.

**Do:** Add `packages/engine/src/voice/peer.ts`. One `RTCPeerConnection` per peer, one
audio track added from the local stream, `RTCRtpSender.setParameters` capping
`maxBitrate` around 32,000. Wire `onicecandidate` to the Step 2 messages and `ontrack` to
an audio sink. Handle `connectionstatechange`: `failed` tears the connection down and
retries once with an ICE restart; `disconnected` waits a few seconds before doing anything,
because it recovers on its own more often than not.

**Done when:** two windows on the same machine (headphones on, to keep the feedback loop
out of it) hear each other; `chrome://webrtc-internals` shows one connected
`RTCPeerConnection` per side with a live audio track and a bitrate at or under ~32 kbit/s;
and killing one window leaves the other with a cleaned-up connection and no console errors.

### Step 4 — Gate the mesh on proximity and cap its degree

**Outcome:** Connections form and tear down as players walk toward and away from each
other, and no client ever holds more than eight.

**Do:** Add `packages/engine/src/voice/mesh.ts`, driven by the same interpolated player
positions the renderer already has. Connect to a peer when it comes within **30 m** and
stay connected until it passes **40 m** — a hysteresis band, for the same reason
`animator.ts` uses one on gait: a single threshold flickers whenever a value sits on it,
and here flickering means renegotiating a peer connection several times a second. Cap at
the **8 nearest**; when a ninth comes closer than an existing peer, drop the farthest.
Keep the policy in a **pure function** — positions in, the set of peer ids that should be
connected out — with no `RTCPeerConnection` in sight, exactly the way
`stream/tile-residency.ts` is pure and `stream/tile-loader.ts` owns the I/O. That split is
what lets Node test the interesting half without a network, a GPU or a clock.

**Done when:** `pnpm test` passes a `mesh.test.ts` covering: nobody in range → no peers;
one peer at 29 m → connected; that peer drifting to 35 m → still connected (hysteresis);
to 41 m → dropped; twelve peers within 30 m → exactly the 8 nearest; and a ninth peer
closer than an existing one → swapped, exactly one connect and one disconnect. And, on
screen: walking away from another player audibly drops them at ~40 m and walking back
reconnects them within a couple of seconds.

### Step 5 — Spatialise the voice

**Outcome:** A voice comes from the direction and distance of the player who is speaking.

**Do:** One `AudioListener` on the camera, one `PositionalAudio` per peer attached to that
peer's avatar `Object3D`, with `setRefDistance` around 3 m and a rolloff tuned so a voice
at 30 m is faint and at 3 m is conversational. Feed it with
`audioContext.createMediaStreamSource(stream)`.

**Done when:** with two windows, walking around the other player makes the voice pan left
and right and get quieter with distance; the sound comes from the avatar's position, not
the centre of the screen; and the F3 `frame` and `p95` rows are unchanged within noise by
eight positional sources.

**Notes:** There is a long-standing Chromium bug where a `MediaStreamAudioSourceNode`
produces silence unless the same `MediaStream` is also attached to an `<audio>` element
kept alive somewhere. The workaround is to create a muted, hidden `<audio>` with
`srcObject = stream` and keep a reference to it for the lifetime of the peer. **Verify
whether this still reproduces on the target Chrome version before writing the workaround
in** — but if the audio is silent while `webrtc-internals` shows bytes arriving, this is
almost certainly why, and it is worth an hour of nobody's life to know that in advance.

### Step 6 — Push-to-talk, mute, and a speaking indicator

**Outcome:** The microphone is off unless the player is holding a key, and everyone can see
who is talking.

**Do:** Hold `V` to transmit: `track.enabled = true` on keydown, `false` on keyup. Never
`stop()` the track for a mute — re-acquisition takes hundreds of milliseconds and would
clip the first syllable of every sentence. (This is the deliberate opposite of the camera,
which _is_ stopped on toggle-off so the hardware indicator light goes out — 02 Step 5.)
Add an open-mic toggle in the consent panel for players who want it. The `MIC` HUD pill
from 02 Step 5 shows three states — off, live-and-muted, live-and-transmitting — and is
never hidden by the F3 toggle. For remote players, run an `AnalyserNode` on the incoming
stream and show a small indicator over the speaking avatar's name label above an RMS
threshold, with a short hold so it does not strobe between syllables.

**Done when:** releasing `V` stops audio reaching the other window within ~100 ms, verified
by watching bytes stop in `chrome://webrtc-internals`; holding `V` while the chat line has
focus types a `v` and does not transmit; the `MIC` pill shows all three states correctly;
and the speaking indicator appears over the right avatar in a three-window session.

### Step 7 — Configure STUN, measure the ICE failure rate, and set the TURN trigger

**Outcome:** A number that says whether TURN is needed, instead of an argument about it.

**Do:** Configure `iceServers` with a STUN server, from a build-time environment variable
rather than a hard-coded host, so moving to a self-hosted `coturn` is a config change.
Instrument every peer connection: log `iceConnectionState` transitions, the selected
candidate pair type (`host` / `srflx` / `relay`), and time-to-connected, and surface the
aggregate on the F3 overlay as a `voice` row (peers connected / peers failed / median
connect ms). Define the trigger before collecting the data: **if more than 5% of attempted
connections never reach `connected`, deploy `coturn`.**

**Done when:** the F3 `voice` row shows peer counts and a median connect time in a real
session; the STUN host is read from configuration and changing it changes behaviour without
a code edit; and the failure rate over at least one multi-player session is recorded in
`docs/benchmarks/` with a stated verdict against the 5% trigger.

**Notes:** Two machines on the same Wi-Fi will connect on `host` candidates and tell you
nothing. This measurement is only meaningful across real, different networks — a phone on
cellular is the cheapest way to get a hostile NAT. When `coturn` does land: ports 3478
UDP/TCP and 5349 TLS published **directly on the host**, not through Coolify's HTTP
reverse proxy, with a shared-secret (`use-auth-secret`) credential scheme so short-lived
credentials can be minted per session rather than shipping a static password to every
client.

### Step 8 — Deploy it: HTTPS, `wss://`, and the things that only break in production

**Outcome:** Voice works on the deployed Coolify instance, not only on `localhost`.

**Do:** Confirm the Coolify service terminates TLS on a real certificate and that the
client builds its relay URL as `wss://` whenever `location.protocol === 'https:'`. Check
that the reverse proxy in front of the relay does not idle-timeout the WebSocket (a
signalling socket can sit quiet for minutes between negotiations) and that it forwards the
`Upgrade` and `Connection` headers. Verify that WebRTC's UDP traffic is unaffected by the
proxy, because it does not go through it at all — the only thing the proxy touches is the
signalling socket. Add a startup check in the client: if the page is not a secure context,
disable the camera and microphone affordances and say why on the panel rather than letting
`getUserMedia` reject with something opaque.

**Done when:** two people on two different networks, both on the deployed HTTPS URL, hear
each other; the browser console shows no mixed-content or insecure-context warnings; the
signalling socket survives five minutes of silence without being closed by the proxy; and
loading the deployment over plain `http://` shows the disabled affordances with the stated
reason.

### Step 9 — Drive the mouth from the audio

**Outcome:** A speaking avatar's mouth moves in time with the voice you are hearing.

**Do:** Reuse the `AnalyserNode` from Step 6. Take the RMS of the incoming stream, smooth
it with a fast attack and a slower release so consonants do not chatter, map it onto the
avatar's `aa` expression through `applyExpressions` (01 Step 7), and clamp it. This is
[02](./02-face-tracking.md)'s deliberately absent mouth channel: it costs zero wire bytes
and it is in sync with the audio by construction, because it is derived from the audio.

**Done when:** in a two-window session, the remote avatar's mouth opens while that player
speaks and closes within ~150 ms of silence, and the movement is visibly in time with the
sound rather than leading or trailing it; muting with `V` closes the mouth; and a player
with the camera on but the microphone off shows an expressive face and a still mouth, which
is the documented trade.

### Step 10 — Measure the mesh's actual ceiling and write down the SFU trigger

**Outcome:** A measured number of concurrent nearby peers this design supports, and a
written condition under which it is replaced.

**Do:** Get 8–12 clients into one 30 m radius — real machines if possible, otherwise
multiple tabs across a couple of machines, noting that tabs share a CPU and understate the
result. Record, at 4, 8 and 12 peers: uplink bandwidth (`webrtc-internals` outbound
bitrate summed), CPU, F3 `frame` and `p95`, audible quality, and the number of connections
that failed to establish. Append it to `docs/benchmarks/` as the voice section. Then write
the SFU trigger into this document as an amendment: the condition should be about
_sustained_ crowding and _audible_ failure — for example, more than 8 peers inside the
radius for more than a few minutes in normal play, with measured packet loss or dropouts,
observed more than once. Wanting more than eight people in a room once is not the trigger.

**Done when:** the benchmark document contains that table with real numbers at 4, 8 and 12
peers; this document has an amendment stating the SFU trigger in measurable terms; and the
proximity cap in Step 4 is either confirmed at 8 or changed to whatever the measurement
actually supports, with the number in the code commented to point at the measurement.

**Notes:** Be honest in the write-up about what the test did not cover. Twelve tabs on two
laptops on one Wi-Fi network is not twelve players on twelve home connections, and the
thing that fails first in the real world is uplink, which a LAN test cannot see.

## Out of scope

- **An SFU.** Named, costed and triggered above. Not built.
- **TURN / `coturn`.** Deferred behind Step 7's measurement, with the deployment shape
  written down so it is a day's work when the number arrives.
- **Recording, transcription, moderation tooling.** Peer-to-peer audio the server cannot
  hear is a feature, and it also means server-side moderation is architecturally impossible
  without an SFU. That is a real trade and it is being made deliberately; a mute-this-player
  control is client-side and belongs to whoever builds the roster UI.
- **Voice channels, radio, phone calls, party chat.** Proximity only. Non-proximity voice
  removes the very thing that bounds the mesh.
- **Voice activity detection driving transmission.** Push-to-talk plus an optional open mic.
  Automatic VAD is a tuning problem that ends with people being cut off mid-sentence.
- **Text chat.** `packages/engine/src/ui/chat.ts` is a command line, not a chat channel.
- **Audio effects — occlusion, reverb, muffling through walls.** There is no collision in
  this engine (`docs/ARCHITECTURE.md` §6), so there is nothing to ask whether a wall is in
  the way.
