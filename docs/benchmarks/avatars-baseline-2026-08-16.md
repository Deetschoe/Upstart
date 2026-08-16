# Avatars, face and voice — measurements, 2026-08-16

Recorded for `goals/avatars/` (01 Steps 1/6/9, 02 Steps 2/7, 03 Step 4) on branch
`feat/characters`. Machine: Apple Silicon Mac (Darwin 25.4.0), **headless Chrome via
Playwright at 1440×900** — not the M1 Air reference machine, so frame times here are
comparative, not the budget verdict. The bundle numbers are exact; `pnpm check:budget`
is the same arithmetic CI runs.

## Bundle cost (01 Step 6, 02 Step 2)

`pnpm build && pnpm check:budget` on this branch:

| Item                                       | Size                                                   |
| ------------------------------------------ | ------------------------------------------------------ |
| **dist/ total**                            | **6.94 MB** of 8.00 MB (86.7%)                         |
| `assets/vision_bundle-*.js` (MediaPipe JS) | 150.0 KB — a lazy chunk, fetched only on camera opt-in |
| `assets/src-*.js` (app incl. picker/voice) | 534.0 KB                                               |
| `models/character-male.glb`                | 2.40 MB (pre-existing)                                 |
| `models/character-female.glb`              | 1.05 MB (pre-existing)                                 |

Outside `dist/`, behind the opt-in, served from `/face/`:

| Asset                            | Size                             |
| -------------------------------- | -------------------------------- |
| `face_landmarker.task`           | 3,758,596 B (sha256 `64184e22…`) |
| `wasm/vision_wasm_internal.wasm` | 11.76 MB                         |
| `wasm/vision_wasm_internal.js`   | 323 KB                           |

No `.task` or `.wasm` appears in the budget script's top-ten list. The MediaPipe JS at
150 KB is well under the ~7 MB threshold 02 Step 2 names for moving the JS out of the
bundle too.

## Wire budgets (02 Step 7) — derived and tested, not asserted

- `NET_EXPRESSION_BYTE_LENGTH` = **11** (derived from the layout;
  `net-expression.test.ts`).
- Worst case: 30 players × 10 Hz × 11 B = **3.3 KB/s** per instance, against movement's
  13.65 KB/s. Change gate + 1 Hz keepalive puts a still face at 11 B/s.
- Live audit (Playwright run, two players, camera + voice on): every binary frame on the
  socket was **sent {30}**, **received {10, 11, 40, 70}** — i.e. snapshot, expression, and
  `10 + 30n` instance frames. Nothing else ever crossed, which is privacy check 4.

## F3 with remotes (01 Step 9 / multiplayer Step 9 shape)

One real remote player (custom tints) + 8 synthetic remotes (`/remotes 8`) + face
tracking live, Mission bake resident (9 tiles), screenshot
`goals/avatars/screenshots/09-f3-eight-remotes.png`:

| Row       | Reading  | Budget                                        |
| --------- | -------- | --------------------------------------------- |
| fps       | 60       | 30 floor                                      |
| frame     | 16.70 ms | 16.67 ms — marginally over, headless renderer |
| p95       | 17.60 ms | 16.67 ms — same caveat                        |
| draws     | 51       | 150                                           |
| tris      | 52,302   | 350,000                                       |
| materials | 14       | 20                                            |
| heap      | 57 MB    | 1,200 MB                                      |

The avatar contribution is bounded by construction: `MAX_VISIBLE_REMOTE_PLAYERS` is 8, at
5 draw calls / 1,038 triangles per body (measured in `remote-players.test.ts`), so the
ceiling is 40 draws / 8,304 triangles — the same arithmetic recorded on the constant.
Tinted players add at most one 5-material set per distinct appearance, hard-capped by the
20-material check in `remote-players.ts` (falls back to base colours rather than
overspending; `remote-players-appearance.test.ts`).

Note the frame/p95 rows are red by ~0.03–0.93 ms **in headless Chrome with software-ish
scheduling**; re-measure on the M1 Air reference before treating it as a regression. The
draws/tris/materials rows — the levers this branch could actually move — are all under
half budget.

## Voice (03 Step 4/7 partial)

Mesh policy is pure and tested (`mesh.test.ts`): 30 m connect / 40 m hold / 8-peer cap.
In the two-window run the peer connection established on host candidates and the
speaking indicator lit from the incoming stream's analyser (screenshot
`08-speaking-indicator.png`) — which is only possible if RTP audio actually flowed.
STUN is `stun:stun.l.google.com:19302` by default, `VITE_STUN_URL` to override; the ICE
failure-rate measurement (Step 7) needs real, different networks and is still to run.
