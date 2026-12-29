/**
 * The Music Concourse: a sunken floor of gravel under rows of trees that are cut to the knuckle
 * every winter, three fountains, benches, and at its western end the sandstone shell of 1900 in
 * which a brass band plays.
 */

import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { archedWall, ball, lathe, layOut, solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import type { Post } from './folk.js';
import { createPlayer, tuneOf } from './music.js';
import { BANDSHELL, BOWL, CONCOURSE, holds, outOf, type Spot2 } from './park-plan.js';
import {
  parkBuilder,
  bench,
  DARK_STONE,
  GRAVEL,
  lampPost,
  paint,
  PALE_STONE,
  putUp,
  round,
  sheetOf,
  STONE,
  WATER,
  type ParkPlace,
  type ParkSite,
  type ParkTools,
} from './parts.js';
import { pollard } from './plants.js';
import { createSpray, type Jet } from './spray.js';

const FOUNTAINS = Object.freeze([
  { x: -4215, z: 884, r: 4 },
  { x: -4251, z: 917, r: 10.5 },
  { x: -4287.5, z: 949, r: 4.5 },
]);
const STAGE_Y = 1.5;
/** Rows of trees on the long axis of the place, and what is left open round the fountains. */
const ROW_M = 8.2;
const FLOOR = 0.07;

/** Where the trees stand: in rows, but not on the walks that cross them. */
export function pollards(): readonly Spot2[] {
  const out: Spot2[] = [];
  for (let row = -4; row <= 4; row += 1) {
    if (row === 0) continue;
    for (let k = -6; k <= 11; k += 1) {
      const [x, z] = [(row + (row > 0 ? 0.35 : -0.35)) * ROW_M, k * ROW_M + 4];
      if (Math.abs(z) < 5 || Math.abs(x) > 38 || z > 88) continue;
      const at = outOf(CONCOURSE, x, z);
      if (!holds(BOWL, at[0], at[1])) continue;
      if (FOUNTAINS.some((one) => Math.hypot(one.x - at[0], one.z - at[1]) < one.r + 3)) continue;
      out.push(at);
    }
  }
  return out;
}

/** On the axes of the place, and not in one of its basins. */
function isDry(x: number, z: number): boolean {
  const at = outOf(CONCOURSE, x, z);
  return FOUNTAINS.every((one) => Math.hypot(one.x - at[0], one.z - at[1]) > one.r + 1.8);
}

const SEATS: readonly (readonly [x: number, z: number, yaw: number])[] = Object.freeze(
  [-1, 1]
    .flatMap((s) =>
      Array.from({ length: 9 }, (_, i) => [s * 6.6, -40 + i * 13.4, (-s * Math.PI) / 2] as const),
    )
    .filter(([x, z]) => isDry(x, z)),
);
const inShell = (x: number, z: number): Spot2 => outOf(BANDSHELL, x, z);

export const CONCOURSE_POSTS: readonly Post[] = Object.freeze([
  ...SEATS.filter((_, i) => i % 4 !== 3).map(([x, z, yaw], i): Post => {
    const [wx, wz] = outOf(CONCOURSE, x + (i % 2 === 0 ? 0.4 : -0.1), z);
    return { x: wx, z: wz, yaw: yaw + CONCOURSE.yawRad, doing: 'sit', when: 'day' };
  }),
  // The band, in two rows, and the one who beats time.
  ...Array.from({ length: 9 }, (_, i): Post => {
    const [x, z] = inShell(-4.8 + (i % 5) * 2.2 + (i > 4 ? 1.1 : 0), i > 4 ? 0.6 : 2.6);
    return { x, z, y: BANDSHELL.y + STAGE_Y, yaw: BANDSHELL.yawRad, doing: 'play', when: 'music' };
  }),
  ((): Post => {
    const [x, z] = inShell(-0.4, 5.2);
    return { x, z, y: BANDSHELL.y + STAGE_Y, yaw: BANDSHELL.yawRad + Math.PI, doing: 'dance', when: 'music' }; // prettier-ignore
  })(),
  ...Array.from({ length: 10 }, (_, i): Post => {
    const [x, z] = inShell(-9 + (i % 5) * 4.4, 18 + Math.floor(i / 5) * 3 + (i % 3));
    const isDancing = i === 3 || i === 8;
    return { x, z, yaw: BANDSHELL.yawRad + Math.PI, doing: isDancing ? 'dance' : 'look', when: 'music' }; // prettier-ignore
  }),
  ...[
    [-4237, 906, 2.4],
    [-4262, 930, -0.8],
    [-4246, 931, 0.2],
    [-4210, 890, -2.2],
    [-4281, 951, 1.8],
  ].map(([x, z, yaw]): Post => ({ x: x!, z: z!, yaw: yaw!, doing: 'stand', when: 'day' })),
]);

/** The band shell, its front to +z. */
function shell(b: PlaceBuilder): void {
  const [cream, dark] = [paint(0xd9c39a), paint(0xb79c70)];
  const deep = 7;
  // The platform, with steps up to it from both sides of the middle.
  b.box(0, 0, 0.5, 50, STAGE_Y, 12, PALE_STONE);
  for (let i = 0; i < 5; i += 1)
    for (const s of [1, -1]) b.box(s * 15, 0, 6.5 + (4 - i) * 0.35, 5, STAGE_Y - 0.28 * (i + 0.5), 0.7 + i * 0.01, STONE); // prettier-ignore
  b.at(0, STAGE_Y, 0, 0, () => {
    // The arch, with the niche of coffers behind it.
    b.at(0, 0, 4, 0, () => {
      archedWall(b, { wall: 17, top: 11.4, wide: 11.6, spring: 3.4, rise: 5.6, deep: 1, steps: 14 }, cream, dark, { paint: PALE_STONE, wide: 0.5, out: 0.22 }); // prettier-ignore
      for (const s of [1, -1]) {
        for (const x of [6.6, 8]) {
          b.box(s * x, 0, 0.35, 0.95, 0.7, 0.8, PALE_STONE);
          b.tin(s * x, 0.7, 0.35, 0.34, 0.28, 6.9, PALE_STONE, { sides: 8, top: null });
          b.box(s * x, 7.6, 0.35, 0.9, 0.55, 0.8, dark);
        }
        b.box(s * 8.45, 0, -3.6, 0.3, 11.4, 7.2, cream);
      }
      b.box(0, 8.2, 0.2, 17.6, 0.16, 0.5, PALE_STONE);
      b.box(0, 9.7, 0.15, 17.4, 0.3, 0.7, PALE_STONE);
      b.box(0, 11.4, -3.4, 18, 0.5, 8, PALE_STONE);
      b.box(0, 11.9, -3.2, 15.6, 0.9, 6.6, cream);
    });
    b.at(0, 0, 3, 0, () => {
      const rows = 7;
      const sides = 12;
      const at = (row: number, side: number, r = 1): Point => {
        const a = -Math.PI / 2 + (side / sides) * Math.PI;
        if (row <= 2) return [Math.sin(a) * 5.8 * r, row * 1.7, -Math.cos(a) * deep * 0.8 * r];
        const up = ((row - 2) / (rows - 2)) * (Math.PI / 2);
        return [Math.sin(a) * 5.8 * Math.cos(up) * r, 3.4 + Math.sin(up) * 5.6 * r, -Math.cos(a) * deep * 0.8 * Math.cos(up) * r]; // prettier-ignore
      };
      for (let row = 0; row < rows; row += 1)
        for (let side = 0; side < sides; side += 1) {
          const wears =
            row < 2 ? cream : (row + side) % 2 === 0 ? paint(0xe6d3ac) : paint(0xc6ab7c);
          b.quad(at(row, side), at(row, side + 1), at(row + 1, side + 1), at(row + 1, side), wears);
        }
    });
    // The colonnades to the left and the right of it, a balustrade over their columns.
    for (const s of [1, -1]) {
      for (let i = 0; i < 6; i += 1)
        for (const z of [4, 0.4]) {
          const x = s * (10.4 + i * 2.7);
          b.tin(x, 0, z, 0.36, 0.3, 4.6, PALE_STONE, { sides: 8, top: null });
        }
      b.box(s * 17.1, 4.6, 2.2, 16, 0.9, 5, cream);
      b.box(s * 17.1, 5.5, 4.4, 16, 0.12, 0.5, PALE_STONE);
      for (let i = 0; i < 20; i += 1)
        b.box(s * (9.5 + i * 0.8), 5.6, 4.4, 0.22, 0.62, 0.22, PALE_STONE);
      b.box(s * 17.1, 6.2, 4.4, 16, 0.18, 0.4, PALE_STONE);
      b.box(s * 24.2, 0, 2.2, 1.5, 6.6, 5.4, cream);
      b.box(s * 17.1, 0, -0.6, 15.6, 4.6, 0.3, dark);
    }
    b.shining(() => {
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 8) * Math.PI;
        ball(b, Math.cos(a) * 5.5, 3.5 + Math.sin(a) * 5.2, 3.2, [0.12, 0.12, 0.12], paint(0xffe6b4), 5, 3); // prettier-ignore
      }
    });
    // Chairs and stands for the band.
    for (let i = 0; i < 5; i += 1) {
      strut(b, [-4.4 + i * 2.2, 0, 3.3], [-4.4 + i * 2.2, 1.05, 3.3], 0.04, paint(0x2b2b2b), 3);
      b.box(-4.4 + i * 2.2, 1.05, 3.35, 0.5, 0.3, 0.03, paint(0xf2efe6));
    }
  });
}

function fountain(b: PlaceBuilder, x: number, z: number, r: number): void {
  const isBig = r > 8;
  lathe(b, x, 0, z, [[r + 0.5, 0], [r + 0.5, 0.42], [r + 0.55, 0.55], [r, 0.55], [r, 0.2]], (ring) => (ring === 0 ? STONE : ring > 1 ? PALE_STONE : DARK_STONE), 28); // prettier-ignore
  const ring = Array.from({ length: 28 }, (_, i): [number, number] => {
    const a = (i / 28) * Math.PI * 2;
    return [x + Math.sin(a) * r, z + Math.cos(a) * r];
  });
  sheetOf(b, ring, 0.36, WATER);
  if (isBig) {
    lathe(b, x, 0.2, z, [[1.5, 0], [1.3, 0.9], [0.5, 1.2], [0.45, 2.1], [1.9, 2.6], [2, 2.75], [0, 2.7]], (part) => (part > 4 ? WATER : PALE_STONE), 14); // prettier-ignore
    lathe(
      b,
      x,
      2.8,
      z,
      [
        [0.4, 0],
        [0.3, 0.8],
        [0.9, 1.1],
        [0.95, 1.2],
        [0, 1.2],
      ],
      PALE_STONE,
      10,
    );
  } else
    lathe(
      b,
      x,
      0.2,
      z,
      [
        [0.7, 0],
        [0.4, 0.5],
        [0.35, 0.8],
        [0, 0.8],
      ],
      PALE_STONE,
      10,
    );
}

function* build(host: WorldHost, tools: ParkTools): Building<ParkPlace> {
  const at = CONCOURSE;
  const laid = layOut(at, at.yawRad);
  const roll = dice(1900);
  const b = parkBuilder();
  const solids: Blocker[] = [];
  // The floor, a little lighter down the middle.
  b.at(0, 0, 0, at.yawRad, () => {
    sheetOf(b, [[-43, -56], [43, -56], [43, 100], [-43, 100]], FLOOR - 0.02, GRAVEL); // prettier-ignore
    sheetOf(b, [[-5.6, -56], [5.6, -56], [5.6, 100], [-5.6, 100]], FLOOR, paint(0xcfc2a4)); // prettier-ignore
    for (const [x, z, yaw] of SEATS) {
      bench(b, x, FLOOR, z, yaw);
      solids.push(laid.solid(x - 0.3, z - 0.95, x + 0.3, z + 0.95, 0.9));
    }
    for (const s of [1, -1]) for (let z = -46; z < 96; z += 23) if (isDry(s * 8.4, z)) lampPost(b, s * 8.4, FLOOR, z); // prettier-ignore
  });
  yield;
  for (const [x, z] of pollards()) {
    pollard(b, x - at.x, FLOOR, z - at.z, roll);
    solids.push(solid({ x: 0, y: at.y, z: 0 }, x, z, 0.5, 0.5, 3));
    yield;
  }
  const jets: Jet[] = [];
  for (const { x, z, r } of FOUNTAINS) {
    fountain(b, x - at.x, z - at.z, r);
    solids.push(solid({ x: 0, y: at.y, z: 0 }, x, z, r * 1.75, r * 1.75, 1.2));
    const [fx, fz] = [x - at.x, z - at.z];
    const isBig = r > 8;
    jets.push({ from: [fx, isBig ? 4 : 1, fz], mps: [0, isBig ? 6.5 : 4, 0], lastsS: isBig ? 1.45 : 0.9, drops: isBig ? 60 : 30, size: 0.09, loose: 0.7 }); // prettier-ignore
    round(isBig ? 14 : 7, r * 0.78, (jx, jz) => {
      jets.push({ from: [fx + jx, 0.4, fz + jz], mps: [-jx / r * 1.9, 4.4, -jz / r * 1.9], lastsS: 0.9, drops: 10, size: 0.07, loose: 0.16 }); // prettier-ignore
    });
  }
  yield;
  const shellAt = layOut(BANDSHELL, BANDSHELL.yawRad);
  b.at(BANDSHELL.x - at.x, BANDSHELL.y - at.y, BANDSHELL.z - at.z, BANDSHELL.yawRad, () => {
    shell(b);
  });
  for (const s of [1, -1]) {
    solids.push(shellAt.solid(Math.min(s * 5.9, s * 8.6), -4, Math.max(s * 5.9, s * 8.6), 4.6, 12));
    solids.push(shellAt.solid(Math.min(s * 9, s * 25), -1.2, Math.max(s * 9, s * 25), 0.6, 6));
  }
  solids.push(shellAt.solid(-9, -5, 9, -1.6, 12));
  yield;
  const body = putUp(host, 'concourse', b.finish(), at);
  // Before the shell the ground rises out of the floor, to the height the shell stands at.
  const risen = new Set<string>();
  const cellOf = (x: number, z: number): string => `${Math.floor(x / 3)} ${Math.floor(z / 3)}`;
  for (let dx = -48; dx <= 48; dx += 3)
    for (let dz = -48; dz <= 48; dz += 3) {
      const [x, z] = [BANDSHELL.x + dx, BANDSHELL.z + dz];
      if (host.groundAt(x, z) > at.y + FLOOR) risen.add(cellOf(x, z));
    }
  yield;
  const water = createSpray(host, 'concourse-water', at, jets, 170);
  yield;
  const tune = yield* tuneOf('band');
  const band = createPlayer(host, tune, BANDSHELL.x, BANDSHELL.z, 150, 0.5);
  let gurgleS = 0;

  return {
    meshes: [body.mesh, water.mesh],
    solids,
    surface: 'pavement',
    landAt(x, z): number | null {
      const [sx, sz] = shellAt.into(x, z);
      if (Math.abs(sx) < 25 && sz > -5.5 && sz < 6.5) return BANDSHELL.y + STAGE_Y;
      if (Math.abs(Math.abs(sx) - 15) < 2.5 && sz >= 6.5 && sz < 8.3)
        return BANDSHELL.y + STAGE_Y * (1 - (sz - 6.5) / 1.8);
      if (holds(BOWL, x, z) && !risen.has(cellOf(x, z))) return at.y + FLOOR;
      return null;
    },
    step(now): void {
      body.light(now.boost);
      water.step(now);
      band.step(now, tools.isMusic(now));
      gurgleS -= now.deltaS;
      if (gurgleS > 0) return;
      gurgleS = 1.6;
      const near = Math.min(...FOUNTAINS.map((one) => Math.hypot(one.x - now.x, one.z - now.z) - one.r)); // prettier-ignore
      if (near < 22) host.mixer.cue('wade', { strength: 0.16 * (1 - near / 22), rate: 1.25 });
    },
    leave: () => {
      band.stop();
    },
  };
}

export const CONCOURSE_SITE: ParkSite = Object.freeze({
  name: 'concourse',
  x: CONCOURSE.x,
  z: CONCOURSE.z,
  seenM: 215,
  build,
});
