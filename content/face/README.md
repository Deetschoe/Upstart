# Face-tracking assets

The MediaPipe Face Landmarker model and the tasks-vision WASM runtime, served at
`/face/…` — by `scripts/dev-server.ts` in development and by `server/src/http.ts`
(`FACE_DIR`) in production. Fetched **only after the camera opt-in** in the Face & voice
panel, which is why they live here and not in `public/`: the 8 MB gate measures the
initial download, and an asset behind an opt-in click is by definition not initial.

## What goes here

| File                        | From                                                          |
| --------------------------- | ------------------------------------------------------------- |
| `face_landmarker.task`      | Google's MediaPipe model bundle (with blendshapes), see below |
| `wasm/`                     | `@mediapipe/tasks-vision@1.0.1` npm package's `wasm/` dir     |

## To re-vendor

```sh
cp node_modules/.pnpm/@mediapipe+tasks-vision@1.0.1/node_modules/@mediapipe/tasks-vision/wasm/* content/face/wasm/
curl -sfL -o content/face/face_landmarker.task \
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
```

Pinned versions: `@mediapipe/tasks-vision` **1.0.1**; model `face_landmarker/float16/1`,
SHA-256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` (3,758,596
bytes). The model is a downloaded asset like any other, so `model.provenance.json` sits
beside this file and `content/avatars-provenance.test.ts`-style checks apply. Licence:
Apache-2.0 (Google), added to `ASSET_LICENCES` for exactly this file.

## The privacy procedure, re-run before any release touching this feature

1. `pnpm test` runs `packages/engine/src/face/face-privacy.test.ts`: no shipped source
   contains `MediaRecorder`, `toDataURL`, `toBlob` or `captureStream`, and the face
   module exports only the eight channels and the lifecycle.
2. Cold load with DevTools network filtered to `face`: zero requests before the opt-in.
3. Live WebSocket inspection: every binary frame is a 30-byte snapshot, a `10+30n`
   instance frame, or an 11-byte expression frame. Nothing else is ever sent.
4. The production origin is `https://`, the relay `wss://`; over plain `http://` the
   panel disables both toggles and says why.
