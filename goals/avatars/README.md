# Avatars — identity, face and voice

You type your name. You pick a character from a few anime avatars. The game asks — asks,
does not take — for your camera, and your avatar's face becomes your face. You talk, and
the other players hear you, from where you are standing.

Three goals, in this folder:

| Goal                                            | What it delivers                                    | State                                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [01-character-select](./01-character-select.md) | Name entry, a picker, and a VRM avatar in the world | Built — on the two shipped GLB bases with a tint customiser; the VRM half waits on Step 2's licence clearances (see PR notes) |
| [02-face-tracking](./02-face-tracking.md)       | Webcam → expression, locally, opt-in, on the wire   | Built — head-pose + tag badge rendering, since the GLB rigs carry no facial morphs                                            |
| [03-voice-chat](./03-voice-chat.md)             | Proximity WebRTC voice between players              | Built — Steps 7 (ICE measurement) and 10 (mesh ceiling) still need real players on real networks                              |

---

## Decision record

### Avatar format: **VRM 1.0, via `@pixiv/three-vrm`** — not plain GLB with custom morphs

Three reasons, in order of how much they matter.

1. **Licence is machine-readable.** `AssetProvenance.rightsDeclared` is typed as the
   literal `true`; an asset nobody has cleared is unrepresentable in this codebase. A VRM
   carries its terms _inside the file_ — `vrm.meta` has `avatarPermission`,
   `commercialUsage`, `modification`, `allowRedistribution`, `creditNotation`,
   `licenseUrl`, `authors`. A plain GLB carries a filename. When the gate is "prove the
   rights before it ships", a format that states its own rights is worth more than a
   format that renders the same. (VRM 0.x uses different field names, including the famous
   `commercialUssageName` / `violentUssageName` typos. Read `vrm.meta` at runtime rather
   than trusting any spelling written down here.)
2. **The expression vocabulary is standard.** `expressionManager` exposes preset names —
   `happy`, `angry`, `sad`, `relaxed`, `surprised`, `blink`, `blinkLeft`, `blinkRight`,
   `aa`/`ih`/`ou`/`ee`/`oh`, `lookUp`/`lookDown`/`lookLeft`/`lookRight`, `neutral` — and
   the artist, not us, decides which morph targets and material swaps each one drives.
   With plain GLB, every new avatar needs a hand-written table mapping "this artist called
   it `Fcl_MTH_A`" to "we mean mouth-open", and that table is where the fifth avatar dies.
3. **MToon is already the look we are allowed to have.** CLAUDE.md §4 forbids PBR, normal
   maps and >1K textures. MToon is a flat toon shader with a lit/shade colour ramp and a
   rim term. It is a good fit rather than a fight, and it is what `loader.ts`'s
   `flattenMaterials` is already doing by hand to the Mixamo GLBs.

**Rejected — plain GLB with custom morph targets.** Zero new dependencies, which is real:
the browser bundle currently has exactly one runtime dependency (Three.js) and this adds a
second. But it costs a per-avatar expression mapping table, a per-avatar licence document
kept somewhere other than the asset, and it throws away the toon material the artist
authored. If `@pixiv/three-vrm` measures fat (Step 6 of 01 measures it), the fallback is
**not** "hand-write GLB mappings" — it is "keep VRM as the authoring format and bake it to
GLB + a generated binding table in the pipeline", which is the same decision with the cost
moved offline.

**Rejected — Ready Player Me.** ARKit-named blendshapes out of the box and a hosted
avatar creator, but it is a third-party service on the critical path of the first thing a
player sees, the art is not anime, and the licence position of a generated avatar is
somebody else's terms of service rather than a file we can hold.

**Rejected — VRoid SDK.** Unity. Not a browser runtime.

### Face tracking: **MediaPipe Face Landmarker (`@mediapipe/tasks-vision`)**, lazily, at 15 Hz

`FaceLandmarker` with `outputFaceBlendshapes: true` produces 52 ARKit-named coefficients
per frame, entirely in the browser, on WASM+GPU. It is the only option that gives
_continuous coefficients_ rather than a discrete emotion label, which is the difference
between a face and a mood ring.

**Rejected — `face-api.js`.** Seven discrete emotion classes, aging TF.js, no continuous
coefficients. Would give a face that snaps between seven poses.

**Rejected — TF.js `face-landmarks-detection`.** Wraps the same MediaPipe models with more
JavaScript on top and a slower update cadence.

**Rejected — Jeeliz.** Smaller model, far fewer outputs, and thinner maintenance for
something we would be putting a camera permission behind.

The cost is size and frame time, and both are handled explicitly:

- The `.task` model and the `.wasm` runtime are **served from `/face/`, outside `dist/`**,
  exactly the way baked city tiles are served from `/bake/` and are not part of the 8 MB
  bundle. Nothing about the feature is fetched before the player opts in. 02 Step 2
  measures this and 02 Step 10 verifies it on a cold load.
- Inference runs at **15 Hz, not per frame**, decoupled from the render loop, with the
  result smoothed toward over the intervening frames. 02 Step 3 puts the measured
  inference cost on the F3 overlay as its own row, because a periodic 6 ms spike every
  fourth frame is a p95 problem that a mean frame time hides.

### Voice: **WebRTC peer-to-peer mesh, proximity-gated**, signalled over the existing relay socket

The relay is already a WebSocket that carries text control frames beside binary snapshots.
SDP offers, answers and ICE candidates are text. So voice needs **no new server** — the
signalling rides the socket that already exists, and the audio never touches our box at
all. DTLS-SRTP is mandatory in WebRTC, so voice is encrypted end-to-end by construction
and the relay operator cannot listen to it. That is a privacy property we get for free and
should not give up lightly.

A mesh is O(n²) connections across the instance and O(n) per client. The ceiling:

| Peers in one mesh       | Connections per client | Uplink at ~32 kbit/s Opus | Verdict                        |
| ----------------------- | ---------------------- | ------------------------- | ------------------------------ |
| 4                       | 3                      | ~96 kbit/s                | Comfortable                    |
| 8                       | 7                      | ~224 kbit/s               | **The practical ceiling**      |
| 12                      | 11                     | ~352 kbit/s               | Works on good connections only |
| 16                      | 15                     | ~480 kbit/s               | Do not                         |
| 30 (`NET_INSTANCE_CAP`) | 29                     | ~928 kbit/s               | Impossible                     |

`NET_INSTANCE_CAP` is 30, so a full-instance mesh is off the table. What makes the mesh
viable anyway is that **this is a city**: you can only hear people near you. 03 Step 4 caps
the mesh at the **8 nearest peers within 30 m**, which bounds the degree regardless of how
many players are in the instance. Thirty players spread across the Mission produce a
sparse graph, not a clique.

**When the mesh stops being the answer:** when the 8-peer cap is being hit routinely — a
crowd standing on one corner — and players report dropouts rather than just not hearing
the ninth person. That is the trigger for an **SFU**, and it should be pulled reluctantly.
LiveKit is the easiest of the three (Go, a Docker image, a decent client SDK); mediasoup
is a Node library you assemble a server out of; Janus is a C daemon with a configuration
file per plugin. All three want a **UDP port range published directly on the host**, which
a Coolify reverse proxy does not do for you, plus their own TLS, their own tokens, their
own metrics and their own restart-at-3am. On a small self-hosted box an SFU is not a
library swap; it is a second production service. Do not build it on a hunch. 03 Step 10
defines the measurement that would justify it.

**STUN and TURN.** STUN is required — without a reflexive candidate, two clients behind
NAT never find each other. Start with a public STUN server, accept that it is a
third-party dependency, and move it to a self-hosted `coturn` when that bothers you.
**TURN is needed for symmetric NAT and restrictive corporate/mobile networks**, where no
hole-punch succeeds and the media has to be relayed. A commonly quoted figure is that on
the order of one in ten connections needs TURN; treat that as a prior, not a fact, and
measure it (03 Step 7). The good news is that relaying voice is cheap — 30 peers at 32
kbit/s in and out is under 2 Mbit/s — so `coturn` on the same box is affordable. The bad
news is that it needs ports 3478/5349 published directly, which is the same Coolify
problem the SFU has, in miniature.

### Expression on the wire: **8 uint8 channels at 10 Hz, change-gated**

52 float32 coefficients at 30 Hz is 210 bytes per player per frame. Against a movement
snapshot of 30 bytes at 15 Hz, that is not a feature, it is a different game's budget.

| Path                                         | Bytes/player/frame | Rate               | Players | Bytes/s per instance    | KB/s (decimal) |
| -------------------------------------------- | ------------------ | ------------------ | ------- | ----------------------- | -------------- |
| Movement (frozen `NET_SNAPSHOT_LAYOUT`)      | 30                 | 15 Hz              | 30      | 13,500                  | **13.5**       |
| Expression, naive (id + 52 × float32)        | 210                | 30 Hz              | 30      | 189,000                 | 189.0          |
| Expression, **proposed** (id + 8 × uint8)    | 10                 | 10 Hz              | 30      | 3,000                   | **3.0**        |
| Expression, proposed, change-gated (typical) | 10                 | ~2 Hz              | 30      | ~600                    | ~0.6           |
| Voice signalling (SDP/ICE, text)             | ~2–4 KB            | once per peer pair | —       | one-off                 | ~0             |
| Voice media (WebRTC, peer-to-peer)           | —                  | —                  | —       | **0 through the relay** | 0              |

**Worst case total: 16.5 KB/s per instance, +22% over movement alone.** The naive layout
would have been +1,400%.

The eight channels are `happy`, `angry`, `sad`, `surprised`, `relaxed`, `blink`, `lookX`,
`lookY`. uint8 gives 1/255 resolution on a value that is smoothed and then blended into a
mesh; nobody has ever seen the 256th of a smile. The two look axes use 128 as centre.

**There is deliberately no mouth channel.** Mouth openness is derived on the _receiving_
client from the peer's incoming WebRTC audio level. This is not only 0 bytes — it is more
correct, because voice and snapshots arrive over different paths with different latency,
and a mouth driven by the audio you are actually hearing is in sync with it by
construction, where a mouth driven by a separate 10 Hz channel is in sync with it by
luck. The consequence is stated plainly in 02: camera on but microphone off means an
expressive face with a still mouth.

**This is a `packages/shared` interface change and needs a `NET_SCHEMA_VERSION` decision.**
`NET_SNAPSHOT_LAYOUT` has no field for a name, an avatar or a face, and it must not grow
one — expression runs at a different rate than movement and packing them together would
force one to the other's cadence. The right shape is a **second binary frame type**, which
means the socket's binary framing needs a leading discriminator byte it does not have
today. Introducing a discriminator _is_ a change to the binary layout in effect, so:

> **Ask the multiplayer goal to ship the frame-type discriminator byte in version 1.** If
> `goals/multiplayer/` lands its framing with a type byte from day one, avatars are purely
> additive — a new frame type, no bump. If it lands without one, adding expression is
> `NET_SCHEMA_VERSION` 1 → 2, and client and relay ship together or not at all.

Name and avatar choice need no binary change at all: they ride the join/roster **text**
messages. They still need `AvatarId`, an avatar manifest type and a name validator in
`packages/shared`, which is review-gated.

---

## Dependency graph

```
              goals/multiplayer  (relay, socket, join/roster text frames,
                     │            binary frame-type discriminator)
        ┌────────────┼─────────────────────────┐
        │            │                         │
        ▼            ▼                         ▼
  01 character   02 Step 8              03 voice chat
     select      (expression              (SDP/ICE over
        │         on the wire)             the same socket)
        │            ▲                         │
        │            │                         │
        └────────────┴─────────────────────────┘
             02 Steps 1–7 need only 01
             (local face → own avatar, nothing on the wire)

  03 ──► 02 Step 9: a peer's mouth is driven by that peer's audio level,
         so remote mouths only move once voice exists.
```

Recommended build order — **01 → 02 (Steps 1–7) → 03 → 02 (Steps 8–10)**. Face tracking is
worth building and looking at with no network involved; it is the half most likely to be
cut, and it is much cheaper to find that out before it has a wire format.

01 is the only hard prerequisite for everything else, and its own hard prerequisite is
**licence clearance** (01 Step 2), which is deliberately the second step and not the ninth.

---

## Biggest risks

1. **The frame budget is already broken and avatars make it worse.** The Mission bake
   measures **197 draw calls and 356,961 triangles** against limits of 150 and 350,000
   (`pipeline/out/mission16th/report.md` — both marked FAIL). Every VRM is a skinned mesh
   with morph targets that cannot be merged into the three-bucket registry the way static
   city geometry can. Avatars are not being added to a budget with headroom; they are
   being added to a budget that is 47 draws and 6,961 triangles in the red before anyone
   picks a character. 01 Steps 1 and 9 make this a measurement rather than a hope, and the
   proposed allocation is below. **If the city does not come down, avatars do not ship.**

   | Consumer                                        | Draw calls | Triangles   | Materials     |
   | ----------------------------------------------- | ---------- | ----------- | ------------- |
   | Budget (`packages/engine/src/debug/budgets.ts`) | 150        | 350,000     | 20            |
   | City bake, measured, per-tile instancing        | **197**    | **356,961** | ≤1/tile       |
   | City bake, measured, amortised instancing       | 143        | 356,961     |               |
   | Proposed avatar allocation (10 visible)         | 20         | 60,000      | 8, own F3 row |
   | Required city ceiling for both to fit           | ≤130       | ≤290,000    | ≤12           |

2. **`@pixiv/three-vrm` has no clean multi-instance story.** A `VRM` object wraps a
   humanoid and an expression manager bound to specific loaded nodes; it is not a thing
   you clone. Re-parsing the same ArrayBuffer for each of 30 remote players is 30 CPU
   parses and 30 GPU uploads of geometry that is byte-identical. The plan (01 Step 7)
   resolves each expression name **once** into a list of `(mesh name, morph index,
weight)` bindings and then drives remote players as plain `SkeletonUtils.clone`d
   objects with a shared geometry and material, no VRM wrapper per player. **I am not
   certain the clone preserves morph attributes usefully across every VRM in the wild**,
   which is why that step ends in a measured GPU-memory number and not an assertion.

3. **Most anime avatars on the internet cannot legally ship here, and the type system will
   say so.** `ASSET_LICENCES` is a closed list: `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`,
   `ODbL-1.0`, `public-domain`, `original-work`. VRoid Hub models are typically under
   VRoid Hub's own terms or a custom per-model licence, which is **none of those**, so
   `isAssetProvenance` will reject them and no amount of wanting will make the record
   valid. The path is to commission or curate CC0/CC-BY avatars, or to make adding a
   licence to that list a deliberate `packages/shared` change with a
   `PROVENANCE_SCHEMA_VERSION` decision and a business answer about commercial use. 01
   Step 2 handles this **before** any binary lands, because retrofitting is exactly what
   `provenance.ts` was written to prevent.

4. **Camera and microphone are the two permissions a player will quit over.** Not because
   the code is wrong but because the _sequencing_ is: one badly-placed `getUserMedia` at
   boot, before any explanation, and the feature is dead and so is the trust. Every step
   in 02 and 03 that touches a permission is gated behind an explicit, separate, revocable
   opt-in, and declining is a first-class path that is verified by actually declining.

5. **TURN, symmetric NAT, and the fact that WebRTC works on your laptop.** Mesh voice will
   work perfectly between two machines on the same Wi-Fi and then fail for the one player
   on a corporate VPN, with no error the game can usefully render. 03 Step 7 makes the
   ICE failure rate a measured number rather than a support ticket.

6. **MediaPipe's JavaScript, not its model, may be what breaks the payload gate.**
   Serving the `.task` and `.wasm` out of `dist/` is straightforward. The
   `@mediapipe/tasks-vision` **JS module**, dynamically imported, still becomes a Vite
   chunk inside `dist/`, and `check-bundle-budget.mjs` sums every file in `dist/`
   regardless of whether it is ever fetched. 02 Step 2 measures the delta and names the
   threshold at which the JS moves out of the bundle too.

7. **HTTPS is not optional.** `getUserMedia` and `RTCPeerConnection` require a secure
   context. `localhost` is one, so development is fine, but the Coolify deployment must
   terminate TLS and the relay must be `wss://` — a `ws://` socket from an `https://` page
   is blocked as mixed content, and the failure looks like "multiplayer is broken", not
   "you forgot a certificate".

---

## What is not decided here

- **Whether avatars are cosmetic or persistent.** There is no login and no server-side
  persistence (`docs/ARCHITECTURE.md` §6), so the name and the avatar live in
  `localStorage` and are re-sent on every join. Making them an account is a different goal.
- **Body customisation, outfits, or an avatar uploader.** Five curated, cleared avatars.
  A community uploader is where `AssetProvenance` gets its real workout and it is out of
  scope for all three documents.
- **Text chat.** `packages/engine/src/ui/chat.ts` exists and is a command line, not a chat
  channel. Turning it into one is the multiplayer goal's business.
