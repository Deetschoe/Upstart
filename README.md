# GrandFun

A browser-native San Francisco social life-sim.

**GrandEngine** is GrandFun's browser runtime layer, built on top of Three.js.

This repository is code only. The plans and prose live in `~/Documents/Games/GrandFun/`.

## Status

Scaffold. Contracts and toolchain only — there is no scene, renderer, physics, network,
city generation or game logic yet, and that is deliberate. See
[`docs/ARCHITECTURE.md` §6](docs/ARCHITECTURE.md) for what is deferred and why.

What does exist is `packages/shared`: the versioned, tested contracts every other package
will build against — coordinates, stable feature IDs, the tile manifest, the edit-delta
schema, the network snapshot layout, and asset provenance.

## Getting started

Requires Node ≥ 22.12 and pnpm 11.

```sh
pnpm install
pnpm dev          # client shell on http://localhost:5173
```

## Commands

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `pnpm typecheck`    | `tsc --noEmit` across every package                |
| `pnpm lint`         | ESLint (incl. architecture rules) + Prettier check |
| `pnpm lint:fix`     | Autofix both                                       |
| `pnpm test`         | Vitest, single run                                 |
| `pnpm build`        | Production build to `dist/`                        |
| `pnpm check:budget` | Fails if `dist/` exceeds the 8 MB payload budget   |
| `pnpm verify`       | All of the above, in the order CI runs them        |

## Layout

```
packages/shared    cross-package contracts — the only versioned package
packages/engine    GrandEngine: the Three.js-based runtime
packages/game      game systems
packages/net       wire encoding and client transport
packages/editor    in-browser city editor
packages/rules     deterministic city rule layer
pipeline/          offline OSM/DataSF -> tile baking (Node)
server/            economy API and position relay (Node)
src/, index.html   the client shell — the one build CI measures
docs/              architecture
```

Dependencies point one way and Three.js is confined to `packages/engine` and
`packages/editor`. Both are enforced by lint, not by convention. See
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Working here

Read [`CLAUDE.md`](CLAUDE.md) first — it lists the non-negotiable constraints, including
the performance budgets, which are hard acceptance criteria rather than goals.
