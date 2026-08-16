# 02 — Face tracking

With the player's explicit, revocable permission, the webcam drives their avatar's face.
MediaPipe's Face Landmarker runs entirely in the browser at 15 Hz, producing 52 ARKit-style
blendshape coefficients that are mapped down to eight VRM expression channels, smoothed,
and applied to the avatar's morph targets. Eight quantised bytes at 10 Hz go to the other
players — **the video never leaves the machine, the 478 landmarks never leave the module
that computes them, and nothing about the feature is downloaded before the player says
yes.** Declining is a normal way to play.

## Depends on

- **[01 — character select](./01-character-select.md)**, all steps except 9 and 10. There
  must be a VRM with a resolved expression binding table (01 Step 7) before there is
  anything to drive.
- **`goals/multiplayer/`** — Steps 8 and 9 only. Steps 1–7 are entirely local and produce a
  visible result with no network at all.
- **[03 — voice chat](./03-voice-chat.md)** — Step 9 only, and only for the mouth. A peer's
  mouth is driven by that peer's incoming audio level, so until voice exists, remote mouths
  do not move.
- A secure context. `getUserMedia` requires one; `localhost` qualifies, the Coolify
  deployment must be HTTPS.
- `packages/engine/src/debug/overlay.ts` — the instrument. This feature adds per-frame cost
  and gets a row.

## Decision record

**MediaPipe Face Landmarker (`@mediapipe/tasks-vision`), `outputFaceBlendshapes: true`,
`VIDEO` running mode, GPU delegate.** It is the only browser option producing _continuous_
blendshape coefficients rather than a discrete emotion label. Rejected alternatives and the
reasoning are in [README.md](./README.md#decision-record): `face-api.js` (seven discrete
classes), TF.js `face-landmarks-detection` (the same models, more JavaScript), Jeeliz
(fewer outputs, thinner maintenance).

**15 Hz inference, not per frame.** A face does not change meaningfully in 16 ms, and
inference is tens-of-milliseconds work on a mobile GPU. Values are smoothed toward their
targets on every render frame, so the face looks continuous while the model runs a quarter
as often. 10 Hz was tempting and looks slightly laggy on a fast smile; 30 Hz doubles the
cost for something nobody sees.

**Assets out of `dist/`, JS measured and possibly out too.** The `.task` model
(~3–4 MB for the with-blendshapes bundle — **measure it, do not trust that number**) and
the vision WASM runtime are served from `/face/`, exactly as baked tiles are served from
`/bake/` and avatars from `/avatars/`. This is not budget laundering: the 8 MB gate is
"initial download — engine + character + car + spawn tile", i.e. time to first drive, and a
model that is fetched only after an opt-in the player has to click is by definition not
initial. Step 10 verifies that claim on a cold load rather than asserting it. The
`@mediapipe/tasks-vision` **JavaScript**, however, becomes a Vite chunk inside `dist/` even
when dynamically imported, and `check-bundle-budget.mjs` sums every file in `dist/`
regardless of whether it is fetched — so Step 2 measures that delta and names the threshold
at which the JS moves out of the bundle too.

**Eight channels, uint8, 10 Hz, change-gated on the wire.** Full math in
[README.md](./README.md#expression-on-the-wire-8-uint8-channels-at-10-hz-change-gated):
3.0 KB/s per instance worst case against movement's 13.5 KB/s, versus 189 KB/s for the
naive 52 × float32 at 30 Hz.

**No mouth channel.** Mouth openness is derived from the peer's incoming audio level on the
receiving client. Zero bytes, and correct by construction — the mouth is in sync with the
audio you are actually hearing rather than with a separate stream that arrived over a
different path. The cost is that camera-on-microphone-off means a still mouth, which is
stated in the UI.

**Rejected — send the raw 52 coefficients and let each client decide.** Flexible, and 14×
the movement budget. Also a worse privacy story: 52 ARKit coefficients are a much finer
description of a face than eight smoothed emotion weights.

**Rejected — send landmarks and do the mapping server-side.** Landmarks are biometric-ish
data about a person's face. They are computed locally and are never transmitted, full stop.
Step 10 verifies this by construction and by inspection.

**Main thread first, worker if p95 says so.** A Web Worker with `OffscreenCanvas` is the
right end state, but it is more moving parts and the GPU delegate's behaviour in a worker
needs verifying. Build it on the main thread, measure p95, and move it only if the number
demands it — with the number in hand, the move is a half-day and obviously justified.

## Steps

### Step 1 — Build the consent gate before building anything that needs consent

**Outcome:** A panel that explains what the camera is for, what leaves the machine and what
does not, and two separate opt-ins — and a game that runs perfectly with both declined.

**Do:** Add `packages/engine/src/ui/media-consent.ts` beside `character-select.ts`. It
renders _after_ the world is running, never during the character picker, and never
automatically on the first session — it is reachable from a HUD affordance and offered once
with a "not now" that is as prominent as the yes. It states, in plain words: the camera
drives your avatar's face; video and face landmarks stay on this computer and are never
uploaded; other players receive eight numbers describing an expression; you can turn it off
with one key at any time. **Camera and microphone are two separate toggles** — 03 owns the
microphone; declining one must not touch the other. `getUserMedia` is called only from the
click handler, never on load, both because it is the honest design and because browsers
require a user gesture. Persist the choice in `localStorage` and re-request on each session
(a stored "yes" is a preference, not a permission — the browser still owns the permission).

**Done when:** with a clean profile, loading `/`, picking a character and walking around
triggers **zero** permission prompts and the OS camera indicator never lights; the panel
appears only after the HUD affordance is clicked; clicking "not now" dismisses it and the
game continues with a fully playable avatar; and `chrome://settings/content/camera` shows
no entry for the origin until the yes is clicked.

### Step 2 — Serve MediaPipe's model and runtime outside the bundle, and measure the JS

**Outcome:** The model and WASM are fetchable at `/face/`, none of it is in `dist/`, and the
bundle cost of the `@mediapipe/tasks-vision` JavaScript is a recorded number.

**Do:** Vendor `face_landmarker_v2_with_blendshapes.task` and the `wasm/` directory from
`@mediapipe/tasks-vision` into a gitignored `content/face/`, with a committed
`content/face/README.md` naming the versions and the upstream URLs, and an
`AssetProvenance` record for the model in `content/face/model.provenance.json` — a
downloaded ML model is an asset and `rightsDeclared` is typed as literal `true` for
everything, not only for meshes. Add a read-only `GET /face/…` middleware to
`scripts/dev-server.ts`, copying the `/bake/` handler's shape and its `resolveWithin`
confinement. Add `@mediapipe/tasks-vision` to `packages/engine/package.json` and import it
**dynamically**, inside the consent handler only. Point `FilesetResolver.forVisionTasks` at
`/face/wasm` and `baseOptions.modelAssetPath` at `/face/face_landmarker.task`.

**Done when:** `curl -sI http://localhost:5173/face/face_landmarker.task` returns `200`;
`pnpm build && pnpm check:budget` passes and the printed total's delta from the 01 Step 6
total is recorded in `docs/benchmarks/avatars-baseline-<date>.md`; no `.task` or `.wasm`
file appears in the top-ten file list the budget script prints; and the built chunk
containing MediaPipe's JS is named in the report with its size.

**Notes:** If that JS delta pushes the projected total past ~7 MB, move the JS out of the
bundle too — load it as a runtime URL import from `/face/` rather than a bundled dynamic
import — and record the switch and the reason. Do not raise the budget. Also note the
model is licensed by Google under its own terms; that is what the provenance record is for,
and if its licence is not one of `ASSET_LICENCES`, that is the same
`PROVENANCE_SCHEMA_VERSION` conversation 01 Step 2 describes, surfaced early rather than at
release.

### Step 3 — Run the landmarker at 15 Hz and put its cost on the F3 overlay

**Outcome:** Blendshape coefficients arriving at a measured, capped rate, with the frame
cost visible.

**Do:** Add `packages/engine/src/face/face-tracker.ts`. Acquire the stream with narrow
constraints — `{ video: { width: 320, height: 240, frameRate: 15 }, audio: false }` —
because a 320×240 frame is plenty for a face at arm's length and costs a quarter of what
640×480 does. Attach it to an off-screen `<video>`, and drive inference from
`requestVideoFrameCallback` where available with a `setTimeout` fallback, throttled to a
minimum 66 ms interval, calling `faceLandmarker.detectForVideo(video, timestampMs)`.
Never call it from the render loop. Add a `face` row to
`packages/engine/src/debug/overlay.ts` showing measured inference milliseconds (median and
p95) and the achieved detection rate, alongside the existing `frame` and `p95` rows.

**Done when:** the F3 `face` row shows a non-zero inference time and a rate of 15 ± 1 Hz;
`frame` and `p95` at 10 avatars are re-measured with tracking on and appended to
`docs/benchmarks/avatars-baseline-<date>.md`; and p95 frame time with tracking on is inside
16.67 ms **or** the report states the overrun and Step 3's notes are acted on.

**Notes:** Inference on the main thread is a periodic spike, not a steady tax — at 15 Hz on
a 60 fps loop it lands on roughly every fourth frame. That is a p95 problem that a median
hides entirely, which is why the overlay already has a `p95` row and why this step reads
it. If p95 goes over: move the landmarker into a Web Worker with `OffscreenCanvas`, keep
the same 15 Hz cadence, and post only the eight mapped channels back to the main thread —
which is also a stronger privacy boundary, since the landmarks then never exist in the
window's own heap. Verify the GPU delegate actually works in a worker on the target
browsers before committing to it; fall back to the CPU delegate at 10 Hz if not, and record
which one is in use.

### Step 4 — Map 52 ARKit coefficients to eight VRM channels, and drive your own avatar

**Outcome:** Your avatar's face moves like your face, on your screen, with nothing on the
wire.

**Do:** Add `packages/engine/src/face/expression-map.ts`: a pure function from the
landmarker's 52 named categories to the eight channels, with no Three.js and no DOM so it
is unit-testable in Node. A workable starting mapping —

| Channel     | Derived from                                                           |
| ----------- | ---------------------------------------------------------------------- |
| `happy`     | mean of `mouthSmileLeft`/`Right`, boosted by `cheekSquintLeft`/`Right` |
| `sad`       | mean of `mouthFrownLeft`/`Right` with `browInnerUp`                    |
| `angry`     | mean of `browDownLeft`/`Right` with `noseSneerLeft`/`Right`            |
| `surprised` | mean of `browOuterUpLeft`/`Right` with `eyeWideLeft`/`Right`           |
| `relaxed`   | the complement of the other four, so a neutral face is not a dead face |
| `blink`     | mean of `eyeBlinkLeft`/`Right`                                         |
| `lookX`     | `eyeLookOutLeft` − `eyeLookInLeft`, signed, centred                    |
| `lookY`     | `eyeLookUpLeft` − `eyeLookDownLeft`, signed, centred                   |

— with a per-channel dead zone (below ~0.15 is noise, not an expression), a gain, and
one-euro or exponential smoothing at the render rate. Feed the result to
`applyExpressions` from 01 Step 7. Keep the mapping constants in one frozen object with a
comment saying why each number is that number, per house style.

**Done when:** `pnpm test` passes a `expression-map.test.ts` that asserts: an all-zero input
yields a neutral face with `relaxed` dominant; a synthetic full smile yields `happy` near 1
and `sad` near 0; a synthetic full blink yields `blink` near 1; a centred gaze yields
`lookX`/`lookY` at their centre value; and every output is finite and within range. And,
on screen: smiling makes your avatar smile within about a fifth of a second, and blinking
blinks it.

**Notes:** The dead zone matters more than the gain. Raw coefficients jitter constantly,
and without a dead zone a still face twitches — which reads as broken, not as alive.

### Step 5 — One key for the camera, one key for the microphone, and an indicator that cannot be missed

**Outcome:** The player can turn the camera off in a single keystroke and can always see,
without looking away from the game, whether it is on.

**Do:** Bind `B` to camera and `V` to microphone in `packages/engine/src/input/keyboard.ts`,
both ignored while the chat line has focus (`chat.open` already gates input in
`runtime.ts`). Camera off must call `track.stop()` on the video track, not merely
`track.enabled = false` — stopping is what extinguishes the hardware indicator light, and a
player who pressed the off key and still sees a green light has been lied to. Microphone
mute is the opposite: `track.enabled = false`, because resuming must be instant and
re-acquisition is not (03 Step 6). Turning the camera back on re-acquires the stream, which
may re-prompt; say so in the panel. Add two always-on HUD pills in `packages/engine/src/hud/hud.ts`
— `CAM` and `MIC` — rendered whenever the corresponding track is live, in a colour that
does not blend into the city, and never hidden by the F3 overlay toggle.

**Done when:** pressing `B` makes the macOS camera indicator go out within one second and
the `CAM` pill disappear in the same frame; pressing `B` again restores both; pressing `B`
while typing in the chat line types a `b`; and the pills are visible against the brightest
and darkest parts of the Mission bake at noon and at midnight (`/time` sets the clock).

### Step 6 — Make declining a first-class way to play

**Outcome:** A player who says no, or whose camera is broken, or who is on a machine with
no camera at all, gets a good-looking avatar and no nagging.

**Do:** Handle every `getUserMedia` rejection by name — `NotAllowedError` (declined),
`NotFoundError` (no device), `NotReadableError` (another app has it), `OverconstrainedError`
(the 320×240 constraint failed) — and render a specific, one-line, dismissible HUD message
for each, because the fix is different for each and "camera unavailable" costs an hour.
Then fall through to a **procedural idle face**: a randomised blink every 3–7 seconds and a
slow drift on `lookX`/`lookY`, driven by the same `applyExpressions` path so there is one
code path for faces and not two. Never re-prompt automatically; the HUD affordance from
Step 1 stays available.

**Done when:** with the camera blocked in site settings, `/` loads, the picker works, the
avatar spawns, it blinks on its own, one specific line appears in the HUD once and is
dismissible, and nothing further is prompted for the rest of the session; and with the
camera permitted but physically covered, the avatar's face holds a neutral pose rather than
snapping between extremes.

### Step 7 — Quantise, gate on change, and prove the encoder in a test

**Outcome:** A pure encoder producing a 10-byte frame, and a measured typical send rate,
with no network involved yet.

**Do:** Add the layout to `packages/shared/src/net.ts` beside `NET_SNAPSHOT_LAYOUT`, in the
same style — a frozen `NET_EXPRESSION_LAYOUT` array of `NetFieldSpec`, with
`NET_EXPRESSION_BYTE_LENGTH` and `NET_EXPRESSION_OFFSETS` **derived** from it, never
hand-maintained, exactly as the movement layout does it. Fields: `playerId` (`uint16`),
then `happy`, `angry`, `sad`, `surprised`, `relaxed`, `blink`, `lookX`, `lookY`, all
`uint8` with the emotion channels scaled 0..1 → 0..255 and the two look axes centred on 128. Add `NET_EXPRESSION_RATE_HZ = 10`. Encode in `packages/net` when it exists, or behind
a pure function in `packages/engine/src/face/` until then. Gate sending: transmit only when
some channel has moved by more than 8/255 since the last send, with a 1 Hz keepalive so a
newly-arrived player is not looking at a blank face.

**Done when:** `NET_EXPRESSION_BYTE_LENGTH` evaluates to `10`; a test asserts round-trip
encode/decode within 1/255 on every channel and asserts the derived byte length rather than
a literal; a test asserts the change gate suppresses an identical second frame and does not
suppress a 10/255 change; and a local instrumentation run of a normal minute of playing
reports a mean send rate that is recorded in the benchmark document (expected well under
10 Hz).

**Notes:** 30 players × 10 bytes × 10 Hz = 3,000 B/s = **3.0 KB/s**, against movement's
13,500 B/s = 13.5 KB/s. Total 16.5 KB/s per instance, +22%. The change gate should bring
the typical case to roughly a fifth of that; the budget is the worst case and the worst
case is what is quoted.

### Step 8 — Put expression on the wire, and make the `NET_SCHEMA_VERSION` call explicitly

**Outcome:** Expression frames relayed to the instance, with the versioning decision made
in the open rather than discovered in production.

**Do:** Expression is a **second binary frame type on the same socket**, not a field added
to `NET_SNAPSHOT_LAYOUT` — the two run at different rates, and packing them together forces
one to the other's cadence and pays 15 Hz for a face that changes at 2 Hz. That requires a
leading frame-type discriminator byte on binary frames.

- **Ask `goals/multiplayer/` to ship the discriminator in version 1.** If it does,
  expression is purely additive: a new type code, no bump, `NET_SCHEMA_VERSION` stays `1`.
- **If it does not**, adding one changes how every binary frame is parsed, which is a
  binary-layout change by any reading of `docs/ARCHITECTURE.md` §5. Then:
  `NET_SCHEMA_VERSION` 1 → 2, review by the owners of `packages/net`, `server/` and
  `packages/engine`, and **client and relay ship together or not at all**.

Whichever it is, write the decision and its date into `packages/shared/src/net.ts` as a
comment next to the new layout. The relay forwards expression frames unmodified to the
instance and validates only length and player id — it has no reason to interpret a face.

**Done when:** `packages/shared/src/version.ts` states the resulting `NET_SCHEMA_VERSION`
with a comment naming this change; two connected clients exchange expression frames; and a
DevTools WebSocket inspection of a live session shows **every** binary frame is either a
snapshot frame or a 10-byte-per-player expression frame, and nothing larger — which is also
the observable proof that no landmarks are being sent.

### Step 9 — Apply remote expressions, and drive remote mouths from remote audio

**Outcome:** Other players' faces move on your screen, and their mouths move when they
speak.

**Do:** Interpolate incoming expression channels toward their targets over
`NET_INTERPOLATION_DELAY_MS` (100 ms), reusing whatever buffer the movement interpolation
already uses so a face and a body do not arrive at the same pose at different times. Apply
via `applyExpressions` and the binding table from 01 Step 7 — remote players are skeleton
clones with no `VRM` wrapper. For the mouth, take the RMS level of that peer's incoming
WebRTC audio (03) with a `AnalyserNode`, smooth it, and map it onto the avatar's `aa`
expression. Beyond the 40 m label distance, stop applying expressions entirely — nobody can
see a face at 40 m and ten idle morph updates a frame is ten too many.

**Done when:** in a two-window session, smiling in window A visibly changes the avatar's
face in window B within ~200 ms; speaking in window A moves that avatar's mouth in window
B, in time with the audio; walking 50 m away stops both, and walking back restarts them;
and the F3 `avatar` row's triangle and draw numbers are unchanged by expressions being
applied, since morph influences are uniforms and not geometry.

**Notes:** Without 03, the mouth stays shut. That is the documented consequence of not
putting a mouth channel on the wire, and it is the right trade — see the decision record.

### Step 10 — Verify the privacy claims instead of asserting them

**Outcome:** Each promise made in Step 1's panel is checked by something that would fail if
it stopped being true.

**Do:** Five checks, all of which must be repeatable:

1. `grep -rn "MediaRecorder\|canvas.toDataURL\|canvas.toBlob\|captureStream" packages/ src/ scripts/`
   returns nothing. There is no code path that can encode or upload a video frame.
2. A module-boundary test: `packages/engine/src/face/index.ts` exports only the eight
   channels and the tracker's lifecycle. The 478 landmarks and the 52 raw coefficients are
   not exported from the face module at all, so no other module _can_ forward them.
3. A cold-load network check: open `/` with an empty cache and DevTools' network panel
   filtered to `face`, and confirm **zero** requests before the opt-in is clicked.
4. A live WebSocket frame inspection: every binary frame is 30 bytes per player or 10 bytes
   per player. Nothing else is ever sent.
5. A deployment check: the production origin is `https://`, the relay URL is `wss://`, and
   loading the page over plain `http://` (other than `localhost`) shows the camera
   affordance disabled with a stated reason rather than a silent failure.

Record all five in `content/face/README.md` next to the model provenance, as the procedure
to re-run before any release that touches this feature.

**Done when:** all five checks pass, and check 1 and check 2 are wired into `pnpm test` so
they fail the build rather than relying on somebody remembering to run a grep.

**Notes:** Check 2 is the one that actually holds. Checks 1, 3 and 4 verify today's code;
check 2 makes the leak _unrepresentable_ from anywhere else in the codebase, which is the
same argument `provenance.ts` makes about `rightsDeclared: true` and is a stronger
guarantee than a review.

## Out of scope

- **Body tracking, hand tracking, full-body pose.** MediaPipe has tasks for all three. They
  cost more inference and fight the locomotion clips for control of the same skeleton.
- **Lip sync from phonemes.** Real viseme extraction from audio (`aa`/`ih`/`ou`/`ee`/`oh`
  driven by formants) is a better mouth than an RMS envelope. It is also a signal-processing
  project. The envelope is 20 lines and is convincing at conversational distance.
- **Recording, replay, screenshots of other players' faces.** No `MediaRecorder`, and
  Step 10 check 1 enforces it.
- **Emotion analytics.** The eight channels are rendered and discarded. Nothing counts how
  often anyone smiles, and nothing should.
- **Face tracking for NPCs.** There are no NPCs.
- **iOS Safari as a first-class target.** `requestVideoFrameCallback` support and GPU
  delegate behaviour differ, and the Android 30 fps floor is the mobile budget that is
  actually written down. Test it, note what happens, do not block on it.
