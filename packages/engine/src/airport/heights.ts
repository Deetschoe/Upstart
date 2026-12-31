/**
 * The two places at the airport to look down from: the terrace on the roof of Terminal 2, and the
 * room at the top of the control tower. A lift goes to each, and each is a room of its own.
 */

import type { Room, WorldPose } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

import type { Counter } from './counters.js';
import { ROOF_LIFT_A } from './hall-plan.js';
import { FLOOR_Y, TOWER } from './site.js';
import { box, HALL, terminalOf, toBlocker, worldX, worldZ, type Box } from './terminals.js';

const HOME = terminalOf('t2');
/** Nobody goes over a rail, however well they jump. */
const RAIL_M = 4;

export interface Height {
  readonly id: 'terrace' | 'tower';
  readonly y: number;
  readonly room: Room;
  /** Where the lift is boarded down below, and what for. */
  readonly foot: { readonly x: number; readonly z: number; readonly reachM: number };
  readonly up: string;
  readonly down: string;
  /** Out of the lift at the top, and out of it at the bottom. */
  readonly arrive: WorldPose;
  readonly back: WorldPose;
  /** Where the lift is boarded up there. */
  readonly top: { readonly x: number; readonly z: number; readonly reachM: number };
}

// --- The terrace, in the plan of Terminal 2 --------------------------------------------------------

export const TERRACE = box(50, 84, -78, -37, 0);
/** Above the terminal's floor: the roof of the wing, and planks on it. */
export const TERRACE_UP = 10.12;
export const LIFT_HOUSE = box(50.4, 54.6, -60.5, -54.5, 3.1);
export const PLANTERS: readonly Box[] = Object.freeze([
  box(57, 61, -38.6, -37.4, 0.7),
  box(65, 69, -38.6, -37.4, 0.7),
  box(73, 77, -38.6, -37.4, 0.7),
  box(57, 61, -77.6, -76.4, 0.7),
  box(73, 77, -77.6, -76.4, 0.7),
  box(50.4, 51.6, -51, -47, 0.7),
  box(50.4, 51.6, -68, -64, 0.7),
]);
/** Turned to the aprons, where the planes are. */
export const DECK_BENCHES: readonly Box[] = Object.freeze([
  box(77.4, 78, -73, -69, 0.5),
  box(77.4, 78, -60, -56, 0.5),
  box(77.4, 78, -47, -43, 0.5),
]);
export const TELESCOPES: readonly (readonly [a: number, b: number])[] = Object.freeze([
  [82.9, -66],
  [82.9, -51.5],
]);
/** What stood here before, one board to an age. */
export const EXHIBITS: readonly (readonly [a: number, b: number])[] = Object.freeze([
  [62, -64],
  [62, -57.5],
  [62, -51],
]);
export const PERGOLA = box(65, 74, -69, -46, 3);

function terrace(): Height {
  const { a0, a1, b0, b1 } = TERRACE;
  const solid = [
    box(a0 - 1, a0, b0 - 1, b1 + 1, 0),
    box(a1, a1 + 1, b0 - 1, b1 + 1, 0),
    box(a0 - 1, a1 + 1, b0 - 1, b0, 0),
    box(a0 - 1, a1 + 1, b1, b1 + 1, 0),
  ].map((one) => ({ ...one, high: TERRACE_UP + RAIL_M }));
  const small = [
    LIFT_HOUSE,
    ...PLANTERS,
    ...DECK_BENCHES,
    ...TELESCOPES.map(([a, b]) => box(a - 0.25, a + 0.25, b - 0.25, b + 0.25, 1.4)),
    ...EXHIBITS.map(([a, b]) => box(a - 0.15, a + 0.15, b - 1.7, b + 1.7, 2.3)),
    ...[PERGOLA.a0, PERGOLA.a1].flatMap((a) =>
      [PERGOLA.b0, PERGOLA.b1].map((b) => box(a - 0.15, a + 0.15, b - 0.15, b + 0.15, 3)),
    ),
  ].map((one) => ({ ...one, high: TERRACE_UP + one.high }));
  const at = (a: number, b: number): { x: number; z: number } => ({
    x: worldX(HOME, a, b),
    z: worldZ(HOME, a, b),
  });
  return Object.freeze({
    id: 'terrace',
    y: FLOOR_Y + TERRACE_UP,
    room: Object.freeze({
      id: 'airport-terrace',
      floorAt(x: number, z: number) {
        const [low, high] = [at(a0, b0), at(a1, b1)];
        const isOn = x > low.x - 0.3 && x < high.x + 0.3 && z > low.z - 0.3 && z < high.z + 0.3;
        return isOn ? FLOOR_Y + TERRACE_UP : null;
      },
      blockers: Object.freeze([...solid, ...small].map((one) => toBlocker(HOME, one))),
    }),
    foot: Object.freeze({ ...at(ROOF_LIFT_A, -HALL.half + 1.6), reachM: 1.8 }),
    up: 'to go up to the SkyTerrace',
    down: 'to go down to the hall',
    arrive: Object.freeze({ ...at(LIFT_HOUSE.a1 + 1.8, -57.5), headingRad: Math.PI / 2 }),
    back: Object.freeze({ ...at(ROOF_LIFT_A, -HALL.half + 2.4), headingRad: 0 }),
    top: Object.freeze({ ...at(LIFT_HOUSE.a1 + 0.9, -57.5), reachM: 1.7 }),
  });
}

// --- The tower, in world metres round its middle ---------------------------------------------------

/** Where the glass begins, over the floor of the terminals. */
export const CAB_UP = 43.62;
/** To the front of the desks, all the way round. */
export const CAB_REACH = 4.2;
const RING_BOXES = 24;
/** The stairs down, through a hole in the floor. */
export const HATCH = Object.freeze({ x: -2.9, z: 0, half: 0.75 });

function tower(): Height {
  const ring: Blocker[] = Array.from({ length: RING_BOXES }, (_, n) => {
    const angle = (n / RING_BOXES) * Math.PI * 2;
    const [x, z] = [Math.sin(angle), Math.cos(angle)].map((s) => s * (CAB_REACH + 0.7)) as [number, number]; // prettier-ignore
    return Object.freeze({
      minX: TOWER.x + x - 0.7,
      maxX: TOWER.x + x + 0.7,
      minZ: TOWER.z + z - 0.7,
      maxZ: TOWER.z + z + 0.7,
      maxY: FLOOR_Y + CAB_UP + RAIL_M,
    });
  });
  const y = FLOOR_Y + CAB_UP;
  return Object.freeze({
    id: 'tower',
    y,
    room: Object.freeze({
      id: 'airport-tower',
      nearM: 0.15,
      floorAt: (x: number, z: number) =>
        Math.hypot(x - TOWER.x, z - TOWER.z) < CAB_REACH + 0.6 ? y : null,
      blockers: Object.freeze(ring),
    }),
    foot: Object.freeze({ x: TOWER.x - 7, z: TOWER.z, reachM: 2.2 }),
    up: 'to go up the tower',
    down: 'to go back down',
    arrive: Object.freeze({ x: TOWER.x - 0.6, z: TOWER.z, headingRad: Math.PI / 2 }),
    back: Object.freeze({ x: TOWER.x - 7.6, z: TOWER.z, headingRad: -Math.PI / 2 }),
    top: Object.freeze({ x: TOWER.x + HATCH.x, z: TOWER.z, reachM: 1.5 }),
  });
}

export const HEIGHTS: readonly Height[] = Object.freeze([terrace(), tower()]);

/** Up there, in the plan of Terminal 2. A coin buys a look, and not at what one hoped for. */
export const SCOPES: readonly Counter[] = Object.freeze(
  TELESCOPES.map(([a, b], n) =>
    Object.freeze({
      id: `scope-${String(n)}`,
      a: a - 1,
      b,
      reachM: 1.6,
      prompt: 'to look through the telescope, $1',
      cost: 1,
      gives: 'word' as const,
      says: Object.freeze([
        'A very large eye. You clean the lens.',
        'You can see your gate. It has moved.',
        'A gull, in detail.',
        'The city, seventeen kilometres off, looks affordable.',
      ]),
    }),
  ),
);

/** Who is up there all day: people with time, and people with headsets. */
export const LOOKERS: readonly {
  readonly at: readonly [a: number, b: number];
  readonly yaw: number;
  readonly isChild?: boolean;
}[] = Object.freeze([
  { at: [83, -62.4], yaw: Math.PI / 2 },
  { at: [83, -61.5], yaw: Math.PI / 2, isChild: true },
  { at: [83.1, -46], yaw: Math.PI / 2 },
  { at: [69, -77.1], yaw: Math.PI },
  { at: [63.4, -57], yaw: -Math.PI / 2 },
]);
export const CONTROLLERS = Object.freeze(
  [0.15, 0.5, 0.88].map((share) => {
    const yaw = share * Math.PI * 2;
    const reach = CAB_REACH - 0.15;
    return Object.freeze({
      x: TOWER.x + Math.sin(yaw) * reach,
      z: TOWER.z + Math.cos(yaw) * reach,
      yaw,
    });
  }),
);
