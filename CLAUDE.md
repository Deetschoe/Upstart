# GrandFun — agent instructions

**GrandFun** is the game: a browser-native San Francisco social life-sim.
**GrandEngine** is GrandFun's browser runtime layer, built **on top of Three.js**.

Read `docs/ARCHITECTURE.md` before changing anything. For anything player-facing — input,
health, combat, inventory, animation — read `docs/GAMEPLAY.md`; it is the spec, and it is
in this repository precisely so you do not have to be told about it.

The prose plans and their rationale live in `~/Documents/Games/GrandFun/` (`GAME.md`,
`ENGINE.md`, `CITY-PIPELINE.md`, `POPULATION.md`, `ROADMAP.md`). They are **not** loaded
automatically. Read them when you need the reasoning behind a decision; `docs/` here is
the operative copy.

---

## Non-negotiable

These are not preferences. A change that violates one of them is wrong even if it works,
and most of them are enforced by `pnpm lint` or `pnpm check:budget` rather than by trust.

### 1. GrandEngine is built on Three.js. Do not write a custom renderer.

Three.js owns low-level rendering: WebGL contexts, shader compilation, draw-call
submission, the render loop's GPU side. GrandEngine is the layer above it — scene
composition, tile streaming, LOD policy, camera, input, budgets, the debug overlay.

Do not write a custom WebGL renderer, a custom shader pipeline, or a second abstraction
that duplicates what `three` already does. If Three.js cannot do something, the answer is
a targeted `three` API used from inside `packages/engine`, not a parallel renderer.

**Only `packages/engine` and `packages/editor` may `import 'three'`.** Lint enforces this.

### 2. Browser-first.

GrandFun runs in a browser tab, with no install, no launcher, and no download screen. A
change that only works in Node, only works in Chrome, or only works after a build step the
player cannot see, is not done.

Node code exists only in `pipeline/`, `server/` and `scripts/`. Those must never import
`packages/engine`, `packages/game` or `packages/editor`.

### 3. Strict TypeScript. No exceptions, no `any`, no silent escapes.

`tsconfig.base.json` enables `strict`, plus `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`,
`isolatedModules`, `noUnusedLocals` and `noUnusedParameters`.

- `any` is a lint error. Use `unknown` and narrow it.
- Do not add `@ts-ignore`, `@ts-expect-error` or `eslint-disable` to make something pass.
  If a rule is wrong, change the rule in review — do not route around it in a file.
- Do not loosen a flag in `tsconfig.base.json` to unblock yourself.

### 4. No PBR, no normal maps, no 4K textures. By default and on purpose.

GrandFun's look is flat, readable, stylised colour — not physical realism. Default to
unlit or cheaply-lit materials, vertex colour or small palette atlases, and **exactly one
realtime shadow caster**.

Do not add: PBR metalness/roughness workflows, normal maps, ambient occlusion maps,
environment maps, screen-space reflections, or textures above 1K. A single realistic
material costs more frame time than an entire block of stylised ones, and it will look
worse next to everything around it.

### 5. Performance budgets are hard acceptance criteria, not aspirations.

From `ENGINE.md`:

| Budget                  | Limit                                     |
| ----------------------- | ----------------------------------------- |
| Frame rate              | 60 fps on M1 Air; 30 fps floor on Android |
| Time to first drive     | < 5 s                                     |
| Initial download        | ≤ 8 MB                                    |
| Memory                  | ≤ 1.2 GB                                  |
| Draw calls              | ≤ 150                                     |
| Triangles               | ≤ 350,000                                 |
| Materials               | ≤ 20                                      |
| Realtime shadow casters | exactly 1                                 |
| Heap growth             | ~0 MB/min                                 |
| Per-tile payload        | ≤ 400 KB                                  |

A build over 8 MB **fails CI** (`pnpm check:budget`). A feature that costs 20 fps is not a
feature that needs optimising later; it is a feature that is not shipping in that form.
Measure before claiming, and report the number.

**The first substantial commit to `packages/engine` is the F3 debug overlay** — frame
time, draw calls, triangles, memory, tiles resident. Build the instrument before the thing
it measures.

### 6. Do not edit a package you do not own.

| Package           | Owner                    |
| ----------------- | ------------------------ |
| `packages/engine` | Claude Code              |
| `packages/editor` | Claude Code              |
| `packages/rules`  | Codex #1                 |
| `pipeline/`       | Codex #1                 |
| `packages/net`    | Codex #2                 |
| `server/`         | Codex #2                 |
| `packages/game`   | **unassigned**           |
| `desktop/`        | Claude Code              |
| `packages/shared` | shared — review required |

If your work needs something from another package, that is an **interface change**:
propose it in `packages/shared`, bump the affected schema version in
`src/version.ts`, get it reviewed, then adapt consumers. Do not reach across a package
boundary and "just add a field". The whole point of the shared contract is that it changes
deliberately.

---

## Coordinates

Runtime code uses a **local ENU frame in metres**, origin at SF City Hall. `+x` East,
`+y` Up, `+z` South.

**Raw lat/lon must never appear in runtime rendering code.** Conversion happens once, in
the pipeline, via `geodeticToLocal` from `@grandfun/shared`. ESLint bans the identifiers
`lat`, `lon`, `lng`, `latitude` and `longitude` in browser packages.

## Content composition

`final tile = generated_base + rules + ordered human deltas`. Deltas beat rules; rules beat
generation. A feature a human has edited is **pinned** and is never regenerated. Deltas are
append-only and attributed — never rewrite delta history to fix a bake.

---

## Commands

```sh
pnpm install         # link the workspace
pnpm dev             # client shell on :5173
pnpm typecheck       # tsc --noEmit across every package
pnpm lint            # eslint (architecture rules) + prettier --check
pnpm lint:fix        # autofix both
pnpm test            # vitest, single run
pnpm build           # production build to dist/
pnpm check:budget    # fail if dist/ exceeds 8 MB
pnpm verify          # all of the above, in CI order
```

Run `pnpm verify` before saying you are done. CI runs exactly these steps.

## House style

- Match the surrounding code: explicit named exports, no default exports, `.js` extensions
  on relative imports, `Object.freeze` on exported constants.
- Validators are hand-written, dependency-free, and live next to the type they guard. No
  runtime schema library ships to the browser — it costs payload we have budgeted elsewhere.
- Comments explain _why_, especially why a number is that number. Do not narrate the code.
- No placeholder functions, no `TODO: implement`, no functions that throw
  `new Error('not implemented')` in `packages/shared`. If it is exported, it works.

## Terminology

- **GrandFun** — the game.
- **GrandEngine** — GrandFun's browser runtime layer, on top of Three.js.
- "Ultracode" is a workflow, not a thing in this codebase. It is never a class, package,
  brand, module, or identifier in source.
