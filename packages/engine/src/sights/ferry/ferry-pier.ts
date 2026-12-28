/**
 * Behind the ferry building: a deck over the water with a railing and lamps, two gates with a
 * floating dock at each, and the boats. One lies there, the other goes and comes back.
 *
 * Drawn with x along the building and z out over the water, and laid into the world turned.
 */

import type { Mesh } from 'three';

import { PlaceBuilder, type Paint } from '../../places/place-builder.js';
import type { StagedPerson } from '../../runtime/world-layer.js';
import type { Blocker } from '../../world/blockers.js';
import { createGulls } from '../gulls.js';
import { writeInTube } from '../letters.js';
import type { Building, SightHost, Yard } from '../scene.js';
import { ball, layOut, meshesOf, meshOf, strut } from '../shapes.js';
import { isNear } from '../street-doors.js';
import { addBoat, addWake, BOAT } from './ferry-boat.js';

/** The top of the deck, over the highest of the uneven ground it covers. */
export const DECK_Y = 6.85;
const SEA = -0.7 - DECK_Y;
const DECK = Object.freeze({ x0: -27, x1: 72, z0: 28.5, z1: 47 });
/** Down to the pavement at either end. */
const RAMP_M = 7;
const LAND_Z1 = 37;
const FLOAT = Object.freeze({ y: SEA + 0.9, z0: 66, z1: 104, half: 3.2 });
const GANGWAY_HALF = 1.5;
interface Gate {
  readonly letter: string;
  readonly x: number;
  /** Where the middle of its boat lies. */
  readonly boatX: number;
}
// The quay of the next pier comes out to 4.6 at one corner, so the first dock keeps clear of it.
const GATES: readonly Gate[] = Object.freeze([
  { letter: 'B', x: 10, boatX: 10 + 3.6 + BOAT.wide / 2 },
  { letter: 'E', x: 44, boatX: 44 + 3.6 + BOAT.wide / 2 },
]);
const LIES_Z = 85;
/** The round of the boat that sails: how long at the gate, going out and coming in. */
const TIMES = Object.freeze({ lies: 40, out: 75, in: 65 });
const FAR_M = 620;
/** From farther off than this a gull is nothing. */
const GULLS_M = 180;

const BOARDS: Paint = Object.freeze({ region: 'wood', hex: 0xc9c0b2 });
const IRON: Paint = Object.freeze({ hex: 0x2f3d44 });
const WHITE: Paint = Object.freeze({ hex: 0xeef0ea });
const PILE: Paint = Object.freeze({ hex: 0x4a433c });
const BRASS: Paint = Object.freeze({ hex: 0xc99a3f });

function rail(
  b: PlaceBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0 = 0,
  y1 = 0,
): void {
  const long = Math.hypot(x1 - x0, z1 - z0);
  const posts = Math.max(1, Math.round(long / 2.6));
  for (let i = 0; i <= posts; i += 1) {
    const t = i / posts;
    const y = y0 + (y1 - y0) * t;
    b.box(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0.09, 1.08, 0.09, IRON);
  }
  strut(b, [x0, y0 + 1.1, z0], [x1, y1 + 1.1, z1], 0.1, BRASS);
  for (const up of [0.35, 0.7]) strut(b, [x0, y0 + up, z0], [x1, y1 + up, z1], 0.05, IRON);
}

function lamp(b: PlaceBuilder, x: number, z: number): void {
  b.tin(x, 0, z, 0.2, 0.13, 0.5, IRON, { sides: 8 });
  b.tin(x, 0.5, z, 0.08, 0.06, 3.3, IRON, { sides: 6, top: null });
  strut(b, [x - 0.62, 3.7, z], [x + 0.62, 3.7, z], 0.07, IRON);
  b.shining(() => {
    for (const side of [-0.62, 0.62])
      ball(b, x + side, 3.98, z, [0.24, 0.24, 0.24], { hex: 0xfff0cf }, 7, 5);
  });
}

function bench(b: PlaceBuilder, x: number, z: number): void {
  for (let i = 0; i < 3; i += 1)
    b.box(x, 0.44, z - 0.2 + i * 0.2, 2.2, 0.06, 0.16, { region: 'wood', hex: 0xd9b98c });
  for (const side of [-0.9, 0.9]) b.box(x + side, 0, z, 0.1, 0.44, 0.5, IRON);
}

function gate(b: PlaceBuilder, { letter, x }: Gate): void {
  const z = DECK.z1 - 1.2;
  for (const side of [-1, 1]) {
    b.box(x + side * 2.3, 0, z, 0.45, 4.6, 0.6, WHITE);
    b.box(x + side * 2.3, 0, z, 0.55, 0.5, 0.7, IRON);
  }
  b.box(x, 4.6, z, 6.2, 0.9, 0.9, { hex: 0x1f4f86 });
  b.box(x, 5.5, z, 6.6, 0.14, 1.3, WHITE);
  b.box(x, 5.62, z, 1.7, 1.5, 0.5, { hex: 0x1f4f86 });
  b.shining(() => {
    for (const [dz, yaw] of [
      [-0.42, Math.PI],
      [0.42, 0],
    ] as const) {
      b.at(x, 5.74, z + dz, yaw, () => {
        writeInTube(b, letter, 1.2, 0.18, { hex: 0xffd98a });
      });
      b.at(x, 4.86, z + dz * 1.12, yaw, () => {
        b.panel(0, 0, 0.03, 5, 0.32, { hex: 0xf3f0e2 });
      });
    }
  });
  // The gangway, with a rail on both sides, and what it leads down to.
  const [z0, z1] = [DECK.z1, FLOAT.z0 + 1];
  const [h, y1] = [GANGWAY_HALF, FLOAT.y];
  b.quad([x - h, y1, z1], [x + h, y1, z1], [x + h, 0, z0], [x - h, 0, z0], {
    region: 'wood',
    hex: 0xb4b9ba,
  });
  b.quad(
    [x - h, -0.25, z0],
    [x + h, -0.25, z0],
    [x + h, y1 - 0.25, z1],
    [x - h, y1 - 0.25, z1],
    IRON,
  );
  for (const side of [-1, 1]) {
    rail(b, x + side * h, z0, x + side * h, z1, 0, y1);
    strut(b, [x + side * h, -0.1, z0], [x + side * h, y1 - 0.1, z1], 0.3, WHITE);
  }
  const { y, half } = FLOAT;
  const deep = FLOAT.z1 - FLOAT.z0;
  b.tiledFloor(x, y, (FLOAT.z0 + FLOAT.z1) / 2, half * 2, deep, 2.4, {
    region: 'wood',
    hex: 0xaeb4b4,
  });
  b.box(x, SEA - 0.6, (FLOAT.z0 + FLOAT.z1) / 2, half * 2, y - SEA + 0.59, deep, { hex: 0x5d666b });
  rail(b, x - half, FLOAT.z0, x - half, FLOAT.z1, y, y);
  rail(b, x - half, FLOAT.z1, x + half, FLOAT.z1, y, y);
  rail(b, x - half, FLOAT.z0, x - h, FLOAT.z0, y, y);
  rail(b, x + h, FLOAT.z0, x + half, FLOAT.z0, y, y);
  rail(b, x + half, FLOAT.z0, x + half, LIES_Z - 2, y, y);
  rail(b, x + half, LIES_Z + 2, x + half, FLOAT.z1, y, y);
  // Tall piles that the dock slides up and down on.
  for (const [px, pz] of [
    [x - half - 0.5, FLOAT.z0 + 3],
    [x - half - 0.5, FLOAT.z1 - 3],
  ] as const) {
    b.tin(px, SEA - 1, pz, 0.42, 0.42, 6.4, PILE, { sides: 9, top: WHITE });
  }
  b.shining(() => {
    for (const pz of [FLOAT.z0 + 0.6, FLOAT.z1 - 0.6])
      b.box(x - half + 0.3, y + 1.15, pz, 0.24, 0.24, 0.24, { hex: 0xffe2a6 });
  });
}

/** Where the boat that sails is, and whether she is under way: metres out from the gate. */
function sailing(elapsedS: number): { outM: number; turnRad: number; moves: boolean } {
  const { lies, out, in: comes } = TIMES;
  const at = elapsedS % (lies + out + comes);
  if (at < lies) return { outM: 0, turnRad: Math.PI, moves: false };
  if (at < lies + out) {
    const t = (at - lies) / out;
    // Astern off the dock, round on the spot, and away.
    const outM =
      70 * Math.min(1, t / 0.24) ** 2 * (3 - 2 * Math.min(1, t / 0.24)) +
      (FAR_M - 70) * Math.max(0, (t - 0.38) / 0.62) ** 1.8;
    const round = Math.min(1, Math.max(0, (t - 0.2) / 0.22));
    return { outM, turnRad: Math.PI * (1 - round * round * (3 - 2 * round)), moves: true };
  }
  const t = (at - lies - out) / comes;
  return { outM: FAR_M * (1 - t) ** 2, turnRad: Math.PI, moves: t < 0.97 };
}

export function* ferryPier(
  { host }: SightHost,
  plan: { readonly x: number; readonly z: number; readonly yawRad: number },
): Building<Yard> {
  const at = { x: plan.x, y: DECK_Y, z: plan.z };
  const laid = layOut(at, plan.yawRad);
  const turned = (build: (b: PlaceBuilder) => void, b: PlaceBuilder): void => {
    b.at(0, 0, 0, plan.yawRad, () => {
      build(b);
    });
  };
  const b = new PlaceBuilder();
  const { x0, x1, z0, z1 } = DECK;
  /** The city's own pavement at the far end of a ramp. */
  const groundAt = (x: number, z: number): number => {
    const [wx, wz] = laid.out(x, z);
    return host.streetAt(wx, wz) - DECK_Y + 0.02;
  };
  const ends = [x0 - RAMP_M, x1 + RAMP_M].map((x) =>
    [0, 1, 2, 3].map((i) => {
      const height = groundAt(x, z0 + ((LAND_Z1 - z0) * i) / 3);
      // Next to the building what is measured is its roof.
      return height > 0.4 ? groundAt(x, LAND_Z1 - 2) : height;
    }),
  );
  turned(() => {
    for (let x = x0; x < x1; x += 11) {
      b.tiledFloor(x + 5.5, 0, (z0 + z1) / 2, 11, z1 - z0, 2.4, BOARDS);
    }
    b.quad([x0, -9, z1], [x1, -9, z1], [x1, 0, z1], [x0, 0, z1], PILE);
    b.quad([x0, -9, LAND_Z1], [x0, -9, z1], [x0, 0, z1], [x0, 0, LAND_Z1], PILE);
    b.quad([x1, -9, z1], [x1, -9, LAND_Z1], [x1, 0, LAND_Z1], [x1, 0, z1], PILE);
    b.box((x0 + x1) / 2, -0.3, z1 + 0.1, x1 - x0, 0.42, 0.3, WHITE);
    for (let x = x0 + 4; x < x1; x += 8)
      b.tin(x, SEA - 1, z1 + 0.35, 0.36, 0.36, 7.6, { hex: 0x6a5f52 }, { sides: 7 });
    ends.forEach((heights, end) => {
      const [foot, top] = end === 0 ? [x0 - RAMP_M, x0] : [x1 + RAMP_M, x1];
      heights.slice(1).forEach((far, i) => {
        const near = heights[i] ?? 0;
        const [p, q] = [z0 + ((LAND_Z1 - z0) * i) / 3, z0 + ((LAND_Z1 - z0) * (i + 1)) / 3];
        if (end === 0) b.quad([foot, far, q], [top, 0, q], [top, 0, p], [foot, near, p], BOARDS);
        else b.quad([top, 0, q], [foot, far, q], [foot, near, p], [top, 0, p], BOARDS);
      });
      const last = heights.at(-1) ?? 0;
      if (end === 0)
        b.quad(
          [foot, last - 3, LAND_Z1],
          [top, -3, LAND_Z1],
          [top, 0, LAND_Z1],
          [foot, last, LAND_Z1],
          PILE,
        );
      else
        b.quad(
          [top, -3, LAND_Z1],
          [foot, last - 3, LAND_Z1],
          [foot, last, LAND_Z1],
          [top, 0, LAND_Z1],
          PILE,
        );
      rail(b, foot, LAND_Z1, top, LAND_Z1, last, 0);
      rail(b, top, LAND_Z1, top, z1);
    });
  }, b);
  yield;
  const gaps = GATES.flatMap(({ x }) => [x - 2.3, x + 2.3]);
  const edge = [x0, ...gaps, x1];
  turned(() => {
    for (let i = 0; i + 1 < edge.length; i += 2) rail(b, edge[i] ?? 0, z1, edge[i + 1] ?? 0, z1);
    for (let x = x0 + 6; x < x1; x += 12) {
      lamp(b, x, z1 - 1);
      if (GATES.every((one) => Math.abs(one.x - x - 5) > 5)) bench(b, x + 5, z1 - 2.2);
    }
  }, b);
  yield;
  for (const one of GATES) {
    turned(() => {
      gate(b, one);
    }, b);
    yield;
  }
  turned(() => {
    const [, second] = GATES;
    if (second !== undefined) {
      b.at(second.boatX, SEA, LIES_Z, 0, () => {
        addBoat(b);
      });
    }
    // On the roof towards the bay, the two halves of the name either side of the tower.
    for (const [text, x] of [
      ['PORT OF', -30],
      ['SAN FRANCISCO', 38],
    ] as const) {
      const [y, z] = [21.6 - DECK_Y, 21];
      b.shining(() => {
        b.at(x, y, z, 0, () => {
          writeInTube(b, text, 4.4, 0.72, { hex: 0xfff3dc });
        });
      });
      const half = text.length * 2.1;
      strut(b, [x - half, y - 0.3, z], [x + half, y - 0.3, z], 0.2, IRON);
      for (let i = 0; i <= 6; i += 1) {
        const at = x - half + (i * half) / 3;
        strut(b, [at, y - 5.6, z], [at, y - 0.3, z], 0.16, IRON);
      }
    }
  }, b);
  yield;
  const built = b.finish();
  const meshes: Mesh[] = meshesOf(host, 'sight-ferry-pier', built, at);
  yield;

  const ship = new PlaceBuilder();
  addBoat(ship);
  const still = ship.triangles * 3;
  addWake(ship);
  const boat = ship.finish();
  const boatMesh = meshOf(host, 'sight-ferry-boat', boat.body, at);
  meshes.push(boatMesh);
  const gulls = createGulls(host, 'sight-ferry-gulls', at, [
    ...[0, 1, 2, 3, 4].map((i) => {
      const [x, z] = laid.out(-6 + i * 17, 62 + (i % 3) * 14);
      return {
        x: x - at.x,
        y: 7 + i * 2.1,
        z: z - at.z,
        r: 9 + i * 2.5,
        mps: 6.5 + (i % 2),
        turn: i * 1.9,
      };
    }),
    ...[-19.4, 18.6, 30.6, 66].map((along, i) => {
      const [x, z] = laid.out(along, z1);
      return { x: x - at.x, y: 1.26, z: z - at.z, r: 1, mps: 0, turn: plan.yawRad + i * 0.8 };
    }),
  ]);
  meshes.push(gulls.mesh);
  yield;

  const solids: Blocker[] = [
    ...Array.from({ length: edge.length / 2 }, (_, i) =>
      laid.fence(edge[i * 2] ?? 0, z1, edge[i * 2 + 1] ?? 0, z1, 3),
    ),
    laid.fence(x0, LAND_Z1, x0, z1, 3),
    laid.fence(x1, LAND_Z1, x1, z1, 3),
    laid.fence(x0 - RAMP_M, LAND_Z1, x0, LAND_Z1, 3),
    laid.fence(x1, LAND_Z1, x1 + RAMP_M, LAND_Z1, 3),
    // The wall of the building, which on laid ground is nobody else's to mind.
    laid.solid(x0 - 6, 20, x1 + 10, 28.55, 14),
    ...GATES.flatMap(({ x }) => {
      const { half } = FLOAT;
      return [
        ...[-1, 1].flatMap((side) => [
          laid.solid(x + side * 2.3 - 0.4, z1 - 1.7, x + side * 2.3 + 0.4, z1 - 0.7, 5),
          laid.fence(x + side * GANGWAY_HALF, z1, x + side * GANGWAY_HALF, FLOAT.z0 + 1, 3),
          laid.fence(x + side * half, FLOAT.z0, x + side * GANGWAY_HALF, FLOAT.z0, FLOAT.y + 3),
          laid.fence(x + side * half, FLOAT.z0, x + side * half, FLOAT.z1, FLOAT.y + 3),
        ]),
        laid.fence(x - half, FLOAT.z1, x + half, FLOAT.z1, FLOAT.y + 3),
      ];
    }),
  ];
  for (let x = x0 + 6; x < x1; x += 12) {
    solids.push(laid.solid(x - 0.2, z1 - 1.2, x + 0.2, z1 - 0.8, 4));
    if (GATES.every((one) => Math.abs(one.x - x - 5) > 5))
      solids.push(laid.solid(x + 3.9, z1 - 2.5, x + 6.1, z1 - 1.9, 0.5));
  }

  const landAt = (wx: number, wz: number): number | null => {
    const [x, z] = laid.into(wx, wz);
    if (z >= z0 && z <= z1 && x >= x0 && x <= x1) return DECK_Y;
    if (z >= z0 && z <= LAND_Z1) {
      const past = x < x0 ? x0 - x : x - x1;
      if (past < RAMP_M) {
        const across = ((z - z0) / (LAND_Z1 - z0)) * 3;
        const i = Math.min(2, Math.floor(across));
        const heights = ends[x < x0 ? 0 : 1] ?? [];
        const foot = (heights[i] ?? 0) * (1 - across + i) + (heights[i + 1] ?? 0) * (across - i);
        return DECK_Y + (foot * past) / RAMP_M;
      }
    }
    if (z <= z1 || z > FLOAT.z1) return null;
    for (const one of GATES) {
      const off = Math.abs(x - one.x);
      if (off <= GANGWAY_HALF && z <= FLOAT.z0 + 1)
        return DECK_Y + (FLOAT.y * (z - z1)) / (FLOAT.z0 + 1 - z1);
      if (off <= FLOAT.half && z >= FLOAT.z0) return DECK_Y + FLOAT.y;
    }
    return null;
  };

  const people: readonly StagedPerson[] = [
    {
      id: 'vinylSeller' as const,
      x: 17,
      z: z1 - 0.75,
      turn: 0,
      says: 'The seven forty never waits.',
    },
    {
      id: 'newcomer' as const,
      x: -14,
      z: z1 - 0.8,
      turn: 0.4,
      says: 'Is that one coming or going?',
    },
  ].map(({ id, x, z, turn, says }) => {
    const [wx, wz] = laid.out(x, z);
    return { id, at: { x: wx, z: wz, headingRad: plan.yawRad + turn }, y: DECK_Y, says: [says] };
  });

  const [first] = GATES;
  let boost = 0;
  let wasMoving = false;
  let water: ReturnType<typeof host.mixer.cueLoop> | null = null;
  const hush = (): void => {
    water?.stop();
    water = null;
  };

  return {
    meshes,
    people,
    landAt,
    surfaceAt: (x, z) => (landAt(x, z) === null ? null : 'pavement'),
    collectBlockers(x, z, radiusM, out): void {
      for (const one of solids) if (isNear(one, x, z, radiusM)) out.push(one);
    },
    step(now): void {
      if (Math.abs(boost - now.boost) > 0.04) {
        boost = now.boost;
        built.light(boost);
        boat.light(boost);
      }
      gulls.mesh.visible = Math.hypot(now.x - at.x, now.z - at.z) < GULLS_M;
      if (gulls.mesh.visible) gulls.step(now);
      const { outM, turnRad, moves } = sailing(now.elapsedS);
      const [x, z] = laid.out((first?.boatX ?? 0) + (outM / FAR_M) ** 2 * 90, LIES_Z + outM);
      const roll = Math.sin(now.elapsedS * 0.9) * 0.012;
      boatMesh.position.set(x, DECK_Y + SEA + Math.sin(now.elapsedS * 0.7) * 0.08, z);
      boatMesh.rotation.set(0, plan.yawRad + turnRad, roll);
      boat.body.setDrawRange(0, moves ? Infinity : still);
      const nearM = Math.hypot(now.x - x, now.z - z);
      if (moves && !wasMoving && nearM < 160)
        host.mixer.cue('foghorn', { at: { x, z }, rate: 1.5 });
      wasMoving = moves;
      const [, out] = laid.into(now.x, now.z);
      const isBy = out > z0 && landAt(now.x, now.z) !== null;
      if (isBy) water ??= host.mixer.cueLoop('ambWater', { fadeInS: 1 });
      else hush();
    },
    leave: hush,
  };
}
