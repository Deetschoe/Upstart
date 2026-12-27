# @upstart/engine — UpstartEngine

The browser runtime layer for Upstart, built **on top of Three.js**.

UpstartEngine is not a renderer and will never become one. Three.js owns the WebGL context,
materials, geometry, the scene graph and the draw loop. UpstartEngine owns everything above
that: how geometry is grouped so it stays inside a draw-call budget, how tiles become
resident, how the camera and the vehicle move, and the instrument that proves the whole
thing still fits in a frame.

If you find yourself writing a shader compiler, a render graph, or a `WebGLProgram`, you
are in the wrong repository.

---

## Running it

From the repository root:

```bash
pnpm install
pnpm dev
```

| URL                                           | What runs                                                      |
| --------------------------------------------- | -------------------------------------------------------------- |
| `http://localhost:5173/`                      | Character runtime — WASD, pointer-lock follow camera           |
| `http://localhost:5173/?scene=phase0`         | **Phase 0 proving ground**, free drive                         |
| `http://localhost:5173/?scene=phase0&bench=1` | **Benchmark mode** — scripted route, canvas pinned to 1440×900 |

Controls in the proving ground: `W`/`S` throttle and brake, `A`/`D` steer, `Space`
handbrake, `C` swaps between the chase camera and the orbit camera, `R` resets the car,
`F3` toggles the debug overlay.

Extra query parameters, which exist so a failing budget can be bisected without a rebuild:

- `?props=2500` — change the instanced prop count (default 10,000).
- `?shadows=1` — enable the single shadow-casting sun (default off; see below).

### The headless benchmark

Benchmark the **production build**, not the dev server — dev mode serves hundreds of
unbundled modules and ships an HMR client, neither of which is what players run:

```bash
pnpm build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4821 --strictPort
node tools/bench-runner.mjs --url 'http://127.0.0.1:4821/?scene=phase0&bench=1'
```

> **Bind the server to `127.0.0.1` explicitly.** Vite's default `localhost` binding
> resolves to IPv6 `::1` only. A runner pointed at `127.0.0.1` then either gets
> connection-refused, or — if any other process holds the IPv4 wildcard on that port —
> silently benchmarks **someone else's application** and reports plausible numbers for it.
> That failure has already cost one debugging session; `--host 127.0.0.1 --strictPort`
> makes it impossible.

The runner launches Chrome with remote debugging, drives the benchmark URL, polls
`window.__UPSTART_BENCH__` until the report appears, prints it, and exits **0** if every
budget passed and **1** if any failed. An exit code of **2** means the measurement never
happened — no Chrome, a timeout, a page crash — which is deliberately not the same thing
as a failure.

Useful flags: `--out report.json`, `--no-headless`, `--chrome <path>`, `--timeout <ms>`.

`--uncapped` adds `--disable-gpu-vsync --disable-frame-rate-limit`. On a 120 Hz panel every
capped run reports a median of exactly 8.30 ms whether the scene costs 8 ms or 2 ms, so the
capped median proves the budget is met and says nothing about by how much. Uncapped, the
median becomes the scene's real cost — but **it is not a frame-rate claim**, and its
worst-frame and p99 figures are meaningless: a renderer free of vsync schedules
pathologically, and the run truncates at `MAX_SAMPLES` (14,400 frames) before 30 s. Read
uncapped runs for the median, capped runs for the tail.

> **Read the `renderer` line in the output before trusting the numbers.** Headless Chrome
> will silently fall back to SwiftShader on some machines, and a frame time measured on a
> software rasteriser is not a result. The runner reports the unmasked GPU string for
> exactly this reason, and the report adds its own caveat when it detects one.

---

## Architecture

### The three-bucket rule

> Every visual element declares which of three buckets it lives in **before** it is
> implemented. There is no fourth path.

| Bucket            | Class                                   | Use it when                                                                                                          | Cost                                          |
| ----------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Merged static** | `Mesh` with one merged `BufferGeometry` | Geometry that never changes topology. It may still move — the car body is bucket 1.                                  | 1 draw call                                   |
| **Instanced**     | `InstancedMesh`                         | Many copies of one geometry: lamps, hydrants, trees, wheels.                                                         | 1 draw call                                   |
| **Batched**       | `BatchedMesh`                           | Many _different_ geometries that must stay individually addressable — the editor needs to raycast a single building. | 1 draw call _where `WEBGL_multi_draw` exists_ |

This is enforced, not documented. `SceneBudget` (`src/render/scene-budget.ts`) is the only
supported way to put something in a Phase 0 scene, and `SceneBudget.audit()` walks the
finished scene graph looking for renderables that arrived by another route. A `GridHelper`
someone added for a screenshot shows up in the audit with a path.

`SceneBudget` also tracks the **predicted** cost of the scene — triangles and draw calls
derived from the geometry itself — deliberately independent of `renderer.info`, which
reports what the GPU was actually asked to do. When the two disagree, something is culling
or something is drawing twice, and the disagreement is the signal worth chasing.

### Materials are issued, not constructed

`createMaterialRegistry()` hands out shared materials by key and **throws** on the
twenty-first distinct key. The budget is 20 for the entire game. Materials are never
constructed at a call site, so "just one more for this prop type" is a deliberate edit to
one file rather than an accident spread across twelve.

Every material is `MeshLambertMaterial` with `vertexColors` and `flatShading`. That is the
GTA III decision restated as code: no PBR, no metalness/roughness, no normal maps, no
environment maps, no textures at all in Phase 0. Colour lives in the vertex buffer, which
costs no texture memory, no sampler and no atlas lookup — and it is precisely what lets a
whole block of buildings merge into one geometry.

### Lighting

Exactly **one** realtime directional light. A `HemisphereLight` fill is also present; it
is a constant ambient term with no shadow map and no meaningful per-fragment cost, and
calling it a second sun would be pedantry. The shadow-casting sun is **off by default**,
because a shadow map is a second pass over every caster. Phase 0 measures without it and
reports both states rather than quietly picking the flattering one — measured, that pass
costs **+3 draw calls, +4 programs and +0.30 ms** (see `docs/benchmarks/`).

`Sky.setShadowsEnabled` owns **both** switches — `sun.castShadow` and
`renderer.shadowMap.enabled` — which is why `createSky` takes the renderer. Setting only
the first renders nothing at all, and a toggle that reports success while changing nothing
is worse than one that is missing. That is not hypothetical: it is the bug the first
shadow measurement found, caught only because the two runs' draw counts matched exactly.

The 10,000 lamps are deliberately not casters. At the 2048² map's ~0.68 m per texel a
150 mm pole is a fifth of a texel, so they would buy shimmer and 320,000 extra depth-pass
triangles. Buildings and landmarks cast; terrain receives.

Distance fog (`FogExp2`) is not atmosphere, it is **the LOD system**. It is what makes it
acceptable for ring 2 to be imposter billboards.

### Vehicle

A kinematic bicycle model with a grip ceiling, in `src/vehicle/vehicle-math.ts`. No Rapier,
no Cannon, no Ammo — Phase 0 explicitly forbids a physics engine, and an arcade car does
not want one anyway. What it has:

- Engine force that tapers to zero at top speed, quadratic drag, rolling resistance.
- Speed-sensitive steering: full lock at rest, tapering to a narrow limit above ~34 m/s.
- A steer-rate limit, so the wheels turn at a believable speed rather than teleporting.
- A **lateral-acceleration ceiling**. Above it the car understeers instead of pivoting on
  the spot, which is the single change that makes a bicycle model feel like a car.
- A zero-crossing guard in `integrateSpeed`: braking can reach exactly zero and stop, and
  cannot tunnel through into reverse in one large timestep.

The whole file is pure — no Three.js, no DOM — so all of it is unit-tested in Node.

**Sign convention**, stated once and honoured everywhere: forward for heading θ is
`(sin θ, cos θ)`. Because the local frame has **+z pointing South**, a positive steer input
(right) produces a _negative_ yaw rate. That minus sign lives in exactly one place,
`yawRateRadPerS`, and every other module mirrors it rather than reintroducing it.

### Determinism

World generation draws from `createRng(PHASE0_WORLD_SEED)` (mulberry32), never
`Math.random()`. Benchmark input comes from `BENCHMARK_ROUTE`, a pure function of simulated
time. Two runs at the same seed render identical geometry and drive an identical line, so a
change in the numbers is a change in the code.

---

## Performance assumptions

The budgets are acceptance criteria, not aspirations. They live in one place —
`src/debug/budgets.ts` — and the overlay, the benchmark report and CI all read them from
there.

| Budget            | Limit    | Why                                                                  |
| ----------------- | -------- | -------------------------------------------------------------------- |
| Frame time        | 16.67 ms | 60 fps on the target machine.                                        |
| Draw calls        | 150      | Per-call CPU overhead is the first thing that kills a browser scene. |
| Visible triangles | 350,000  | Comfortable for integrated GPUs at 1440×900.                         |
| Unique materials  | 20       | Each is a program and a pipeline state change.                       |
| Textures          | 64       | Phase 0 uses 2, both `BatchedMesh` internals. No art asset.          |
| Shadow casters    | 1        | A second one is a second scene pass.                                 |
| JS heap           | 1,200 MB | Headroom below the tab limit, and growth should be ~0/min.           |

The stated hardware target is an **M1 MacBook Air at 1440×900**. That is the machine the
budget is defined against, and any report must name the machine it actually ran on —
`BenchmarkEnvironment` carries the GPU string, the CSS size, the drawing-buffer size and
the pixel ratio for that reason. A frame rate quoted without a resolution and a GPU is not
a measurement.

### Measured, 2026-08-08

Every budget passes, on **6 draw calls, 335,504 triangles and 6 materials**, with 0 of
3,601 frames over 16.7 ms and a median frame cost of **2.10 ms** once vsync is released —
roughly **8× headroom**. Full numbers, method and caveats:
[`docs/benchmarks/phase0-2026-08-08.md`](../../docs/benchmarks/phase0-2026-08-08.md).

**This was measured on an M2 Pro, not on the M1 Air the budget names.** The resolution is
identical (1440×900 at DPR 1) but the GPU is not, so the target itself remains unverified
until someone runs the same command on an M1 Air. Triangles are the one budget close to
its limit: 98.5% of 350,000, essentially all of it the 10,000 lamps.

### Assumptions the numbers rest on

1. **Pixel ratio is pinned to 1 in benchmark mode.** "60 fps at 1440×900" is a claim about
   1,296,000 fragments. Running the same scene at DPR 2 on a Retina panel makes it a claim
   about 5,184,000, and the two are not comparable. Free-drive mode uses the real ratio,
   capped at 2.
2. **Warm-up is excluded.** The first three seconds are shader compilation, buffer upload
   and JIT warm-up. Including them makes a scene look better the bigger you build it.
3. **The median is the headline, and it is reported next to the worst frame.** 60 fps
   median with a 90 ms worst frame is not a pass, and a summary that hides that is
   dishonest by construction.
4. **`BatchedMesh` collapses to one draw call only where `WEBGL_multi_draw` exists.** Where
   it does not, Three.js falls back to one call per visible instance. `SceneBudget` records
   the optimistic figure and `multiDrawCaveat()` attaches the warning to the report rather
   than leaving the reader to discover it.
5. **Tile residency is real bookkeeping over a generated world.** Phase 0 generates where
   Phase 1 will download; the accounting is identical, the fetching is not there yet.

---

## Module map

```
src/
  bench/
    benchmark.ts       Timed controller: warm-up, sampling, publishes window.__UPSTART_BENCH__
    metrics.ts         Pure statistics — percentiles, frame summaries, heap growth
    report.ts          Budget verdicts and the plain-text report table
    route.ts           The deterministic 30 s benchmark route
    phase0-runtime.ts  Assembles the proving ground; both modes live here
  camera/
    chase-camera.ts    Vehicle third-person arm — lags heading, extends with speed
    follow-camera.ts   Character pointer-lock arm
    orbit-camera.ts    Hand-rolled orbit/dolly/pan; no three/examples dependency
  core/
    math.ts            clamp, damp, wrapAngle, frame-rate-independent approach
    rng.ts             mulberry32; the only source of randomness in world generation
  debug/
    budgets.ts         The nine budgets. One home, read by everything.
    frame-timer.ts     Ring-buffer frame timing for the overlay
    overlay.ts         The F3 panel
  render/
    materials.ts       The capped material registry and the palette
    renderer.ts        WebGLRenderer, resize, fixed benchmark size, GPU identification
    scene-budget.ts    The three-bucket registry and the scene audit
    sun.ts             One directional sun, hemisphere fill, fog-as-LOD
  stream/
    tile-residency.ts  Residency bookkeeping + the pure load-priority function
    tile-source.ts     The tile-loading contract Upstart City Pipeline targets
  vehicle/
    vehicle-math.ts    Pure arcade dynamics; fully unit-tested
    car-mesh.ts        Merged-static body + 4-instance wheels
    drive-input.ts     Held-key drive input, layout-independent
    vehicle.ts         Binds the maths to the meshes
  world/
    terrain.ts         Merged static ground with a street grid
    buildings.ts       420 buildings, one merged geometry, one draw call
    props.ts           10,000 street lamps in one InstancedMesh
    landmarks.ts       BatchedMesh with per-instance visibility
```

## Tests

```bash
pnpm test        # vitest, node environment
pnpm typecheck
pnpm verify      # typecheck + lint + test + build + budget gate
```

Tests are colocated as `*.test.ts` and run in **Node with no DOM and no WebGL**. That
constraint is a feature: it forces the parts worth testing — the vehicle dynamics, the
statistics, the priority function, the geometry maths — to be pure functions with no
renderer hiding inside them. Anything that needs a GPU is measured by the benchmark
instead, because that is the honest instrument for it.
