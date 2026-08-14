# GrandFun

A browser-native San Francisco social life-sim.

**GrandEngine** is GrandFun's browser runtime layer, built on top of Three.js.

This repository is code only. The plans and prose live in `~/Documents/Games/GrandFun/`.

## Status

Playable, and small. Nine tiles of the Mission stream in around a character who walks,
runs, jumps, punches, eats, drinks, gets drunk and drives one car. There is no network yet
and no economy — `packages/net` and `server/` are still contracts.

The bake, the character and the animations are **committed**, so a fresh clone runs without
a pipeline run or a network fetch. See [`docs/GAMEPLAY.md`](docs/GAMEPLAY.md) for what is
actually implemented and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for how it fits
together.

## Getting started

Requires Node ≥ 22.12, pnpm 11, and [git-lfs](https://git-lfs.com).

```sh
git lfs install && git lfs pull   # once — the 84 MB terrain export is stored in LFS
pnpm install
pnpm dev                          # client shell on http://localhost:5173
```

Without git-lfs everything still runs; only `/sf` fails, and it says why.

### First run

`WASD` to move, `Shift` to sprint, `Space` to jump. `Q` punches — hit a trash bag, walk
over what falls out, `1`–`5` to select and `E` to eat it. Walk up to the car and press
`Space` (or `F`) to drive. `M` opens a top-down map with you on it. `F3` turns on the debug
overlay, `F4` opens the settings panel.

The sky starts in daylight so a first load is never a dark city. `Live time` in that panel
hands it to San Francisco's real clock, and the slider freezes it wherever you like.

Once you are flying, `Space` rises and `Shift` drops. **Double-tap `W` for a 5× boost** — it
latches, so holding `W` keeps it and letting go drops it. You want it: the city is 6.8 km
across.

`T` opens the chat line, and the commands are where the rest of it lives:

| Command              | What it does                                                |
| -------------------- | ----------------------------------------------------------- |
| `/help`              | Every command there is, including the ones a host added     |
| `/gamemode creative` | No damage, and double-tap `Space` to fly                    |
| `/sf`                | Spawn into the whole of San Francisco. `/sf off` comes back |
| `/car`               | Park the car in front of you, facing your way               |
| `/trash`             | Drop a bag to punch. `/food` and `/drink` drop those        |
| `/tp <x> <z>`        | Move, in local metres. `/tp spawn` goes home                |
| `/build`             | Detach the camera and edit the city                         |
| `/time 18:30`        | Scrub the sky. `/time now` hands it back                    |

`/sf` is the one to try first: it loads an 84 MB terrain export of the real city, correctly
scaled and placed, and puts you 250 m above it — already flying, whatever mode you are in, so
you can pick a neighbourhood, come down and walk around it. The buildings are solid when you
get there — the city has no baked footprints, so walls are read off a heightfield baked from
the model itself at load. `/car` brings the car to you when you arrive. It breaks every
performance budget in the game on purpose and puts them back when you leave — see
[_San Francisco_](docs/GAMEPLAY.md).

## Scripts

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
