/** What stands on the piers from Pier 80 to Pier 96, each part put up from as far as it is seen. */

import { paint } from '../park/parts.js';
import { raiseParts, type Raised, type RaisedPart } from '../park/raised.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import { lightLevel } from '../render/light-level.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createGulls, type Flight } from '../sights/gulls.js';
import type { Building } from '../sights/scene.js';
import { layOut, type Laid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { boxBlock } from './boxes.js';
import { cargoRail } from './cargo-rail.js';
import { quay } from './cranes.js';
import {
  along,
  BLOCKS_80,
  BLOCKS_90,
  FENCE,
  KNOWN_80,
  KNOWN_90,
  KNOWN_96,
  KNOWN_RAIL,
  lengthOf,
  PIER_80,
  PIER_90,
  PIER_96,
  RAILS,
  SLAB_90,
  SLAB_96,
  TRUCKS_80,
  TRUCKS_90,
  TRUCKS_96,
  type Block,
  type Yard,
} from './port-plan.js';
import { gate, heaps, home, lorries, masts, silos, slab, type GroundAt } from './yard.js';

const TAR = [paint(0x5d5f63), paint(0x595b5f)] as const;
const GRIT = [paint(0x8f8979), paint(0x898373)] as const;
const GULLS_M = 260;
const DUSK = 0.35;
/** Round the cranes and over the quay, `y` from the sea. */
// prettier-ignore
const GULLS: readonly Flight[] = Object.freeze([
  [-20, 24, 10, 22, 7, 0], [30, 30, -6, 30, 8, 2], [60, 14, 24, 16, 6, 4], [-60, 18, 0, 26, 7.5, 1], [5, 9, -30, 14, 6, 3],
].map(([x, y, z, r, mps, turn]) => ({ x, y, z, r, mps, turn }) as Flight));

const laid = ({ x, z, yawRad }: Yard): Laid => layOut({ x, y: 0, z }, yawRad);

type Raise = (yard: Laid, b: PlaceBuilder, solids: Blocker[], groundAt: GroundAt) => Building<void>;

/** What is drawn on the axes of a yard, `midZ` of which is the middle of it. */
const inYard = (
  at: Yard,
  midZ: number,
  part: Pick<RaisedPart, 'name' | 'note' | 'seenM' | 'known'>,
  raise: Raise,
): RaisedPart => {
  const yard = laid(at);
  const [x, z] = yard.out(0, midZ);
  return {
    ...{ ...part, x, z },
    *build(host, b, solids) {
      const steps = raise(yard, b, solids, host.groundAt);
      let isDone = false;
      // The axes are turned for one piece at a time, for nothing may pause between them.
      while (!isDone) {
        b.at(at.x, 0, at.z, at.yawRad, () => {
          isDone = steps.next().done === true;
        });
        yield;
      }
    },
  };
};

const blocks = (all: readonly Block[], seed: number, mostHigh: number): Raise =>
  function* (yard, b, solids) {
    const roll = dice(seed);
    for (const block of all) {
      boxBlock(b, yard, block, roll, solids, mostHigh);
      yield;
    }
  };

const PARTS: readonly RaisedPart[] = Object.freeze([
  inYard(
    PIER_80,
    0,
    { name: 'port-quay', note: 'the cranes and the ship at Pier 80', seenM: 2600 },
    (yard, b, solids) => quay(b, yard, dice(1967), solids),
  ),
  inYard(
    PIER_80,
    -130,
    { name: 'port-boxes', note: 'the containers in Pier 80', seenM: 1300 },
    blocks(BLOCKS_80, 1956, 4),
  ),
  inYard(
    PIER_80,
    -120,
    {
      name: 'port-yard',
      note: 'lorries, lamps and the gate of Pier 80',
      seenM: 480,
      known: KNOWN_80,
    },
    function* (yard, b, solids, groundAt) {
      lorries(b, yard, groundAt, TRUCKS_80, solids);
      yield;
      masts(b, yard, groundAt, solids);
      home(b, yard, groundAt, solids);
    },
  ),
  {
    ...{ name: 'port-gate', note: 'the fence of Pier 80', x: FENCE.booth[0], z: FENCE.booth[1] },
    ...{ seenM: 380, known: KNOWN_80 },
    *build(host, b, solids) {
      gate(b, host.groundAt, solids);
      yield;
    },
  },
  inYard(
    PIER_90,
    0,
    {
      name: 'port-cement',
      note: 'silos and containers behind Pier 90',
      seenM: 480,
      known: KNOWN_90,
    },
    function* (yard, b, solids, groundAt) {
      const roll = dice(1918);
      slab(b, yard, groundAt, SLAB_90, TAR, roll);
      yield;
      silos(b, yard, groundAt, solids);
      yield* blocks(BLOCKS_90, 1919, 3)(yard, b, solids, groundAt);
      lorries(b, yard, groundAt, TRUCKS_90, solids);
    },
  ),
  inYard(
    PIER_96,
    0,
    { name: 'port-heaps', note: 'sand and gravel at Pier 94', seenM: 480, known: KNOWN_96 },
    function* (yard, b, solids, groundAt) {
      const roll = dice(1971);
      slab(b, yard, groundAt, SLAB_96, GRIT, roll);
      yield;
      heaps(b, yard, groundAt, roll, solids);
      yield;
      lorries(b, yard, groundAt, TRUCKS_96, solids);
    },
  ),
  {
    ...{ name: 'port-rail', note: 'the cargo line by Cargo Way', seenM: 480, known: KNOWN_RAIL },
    ...along(RAILS, lengthOf(RAILS) / 2),
    build: (host, b, solids) => cargoRail(b, host.groundAt, solids),
  },
]);

/** With the gulls, which fly while somebody is near enough to tell them from the sky. */
export function nearPort(host: WorldHost): Raised {
  const raised = raiseParts(host, PARTS);
  const [x, z] = laid(PIER_80).out(-10, -20);
  const gulls = createGulls(host, 'port-gulls', { x, y: 0, z }, GULLS);
  host.budget.addMergedStatic(gulls.mesh.name, gulls.mesh, 'the gulls of Pier 80');
  gulls.mesh.visible = false;
  const now = { x, z, elapsedS: 0, deltaS: 0, night: false };
  let lastMs = performance.now();
  return {
    ...raised,
    lookRound(px, pz, isInCity): void {
      [now.x, now.z] = [px, pz];
      now.night = lightLevel(host.scene) < DUSK;
      gulls.mesh.visible = isInCity && Math.hypot(px - x, pz - z) < GULLS_M;
      raised.lookRound(px, pz, isInCity);
    },
    build(untilMs): void {
      raised.build(untilMs);
      const ms = performance.now();
      now.deltaS = Math.min(0.1, (ms - lastMs) / 1000);
      now.elapsedS += now.deltaS;
      lastMs = ms;
      if (gulls.mesh.visible) gulls.step(now);
    },
    dispose(): void {
      raised.dispose();
      host.budget.remove(gulls.mesh.name);
      gulls.mesh.geometry.dispose();
    },
  };
}
