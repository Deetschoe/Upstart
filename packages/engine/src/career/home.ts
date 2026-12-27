/** The player's own room: a street door, a bed, and as much else as the rent has paid for. */

import type { WallFoot } from '../places/doors.js';
import { WARM, type Spot } from '../places/room-kit.js';
import { addShell } from '../places/rooms.js';
import { dice } from '../places/sheet.js';
import { addStreetDoor } from './lobby.js';
import {
  createKit,
  finishRoom,
  lampGrid,
  plainWalls,
  type CareerRoom,
  type Origin,
} from './office-room.js';
import { addPane } from './office-view.js';

/**
 * A flat wall on level pavement, a few minutes' walk from where a visit begins. Found with the
 * rules of `scripts/places/place-cafes.mjs`, and to be looked for again whenever its cafés are.
 */
export const CAREER_HOME: WallFoot = Object.freeze({
  x: 454.139,
  z: -1900.318,
  headingRad: -2.9753,
});

export type BedKind = 'good' | 'plain' | 'bad';

interface Dressing {
  readonly wall: number;
  readonly floor: number;
  readonly blanket: number;
  readonly pillow: number;
  readonly bedM: { readonly w: number; readonly d: number; readonly h: number };
  readonly power: number;
}

const SIZE = Object.freeze({ width: 5.6, depth: 5.8, height: 2.9 });
const LOOKS: Readonly<Record<BedKind, Dressing>> = Object.freeze({
  good: {
    wall: 0xe4dccb,
    floor: 0xa87c52,
    blanket: 0x3f6f6a,
    pillow: 0xf5f2ea,
    bedM: { w: 1.7, d: 2.1, h: 0.42 },
    power: 0.62,
  },
  plain: {
    wall: 0xd9d6cc,
    floor: 0x97836a,
    blanket: 0x5f7396,
    pillow: 0xe8e6df,
    bedM: { w: 1.05, d: 2, h: 0.4 },
    power: 0.5,
  },
  bad: {
    wall: 0xb9b4a4,
    floor: 0x7a7468,
    blanket: 0x7d7364,
    pillow: 0xc9c5b8,
    bedM: { w: 0.95, d: 1.9, h: 0.16 },
    power: 0.36,
  },
});

export interface HomeRoom extends CareerRoom {
  /** Beside the bed, where the prompt is and where the morning begins. */
  readonly bedside: Spot;
}

export function buildHome(kind: BedKind, origin: Origin, night: boolean): HomeRoom {
  const look = LOOKS[kind];
  const random = dice(41);
  const lamp = { power: look.power, reachM: 2.8, tint: WARM };
  const kit = createKit(
    'home',
    SIZE,
    {
      ambient: kind === 'bad' ? [0.46, 0.45, 0.43] : [0.56, 0.53, 0.48],
      lamps: lampGrid(SIZE, lamp),
    },
    origin,
    night,
  );
  const { b } = kit;
  const trim = 0x4a4038;
  addShell(b, SIZE.depth / 2);
  plainWalls(kit, { hex: look.wall }, ['back', 'front', 'west', 'east']);
  kit.onWall('front', () => {
    addStreetDoor(kit, night, trim);
  });
  kit.onWall('east', () => {
    addPane(b, { x: 0.4, y: 0.95, w: 1.5, h: 1.2 }, { night, trim, random });
  });

  // The bed: head against the back wall, in the corner on the entrant's left.
  const { w, d, h } = look.bedM;
  const bedX = SIZE.width / 2 - w / 2 - 0.12;
  const bedZ = SIZE.depth - d / 2 - 0.08;
  if (kind !== 'bad') b.box(bedX, 0, bedZ, w, h - 0.18, d, { hex: 0x7b5234 });
  b.box(bedX, Math.max(0, h - 0.18), bedZ, w - 0.04, 0.18, d - 0.04, { hex: 0xeeeae0 });
  b.box(bedX, h, bedZ - 0.28, w + 0.03, 0.06, d - 0.62, { hex: look.blanket });
  const pillows = kind === 'good' ? [-0.4, 0.4] : [0];
  for (const x of pillows) {
    b.box(bedX + x, h, bedZ + d / 2 - 0.32, 0.6, 0.12, 0.38, { hex: look.pillow });
  }
  kit.solid(bedX - w / 2, bedZ - d / 2, bedX + w / 2, bedZ + d / 2, Math.max(0.3, h));

  // Beside it: a table with a lamp, or the box the kettle came in.
  const sideX = bedX - w / 2 - 0.3;
  const sideZ = SIZE.depth - 0.32;
  const table = kind === 'bad' ? 0xb08a5a : 0x7b5234;
  b.box(sideX, 0, sideZ, 0.42, 0.46, 0.42, { hex: table });
  b.box(sideX, 0.46, sideZ, 0.12, 0.02, 0.12, { hex: 0x2c2a2b });
  b.box(sideX, 0.48, sideZ, 0.02, 0.2, 0.02, { hex: 0x2c2a2b });
  b.tin(sideX, 0.66, sideZ, 0.13, 0.08, 0.16, { hex: 0xffe3a0, glow: kind === 'bad' ? 0.9 : 1.2 });
  kit.solid(sideX - 0.21, sideZ - 0.21, sideX + 0.21, sideZ + 0.21, 0.5);

  // The kitchen, which is a counter.
  b.at(-SIZE.width / 2 + 0.33, 0, 3.6, Math.PI / 2, () => {
    kit.counter(1.7, 0.6, 0.92, { hex: kind === 'good' ? 0x5f7f78 : 0xcfcabd }, 0xe0d8c6);
    b.box(-0.45, 0.93, 0.02, 0.44, 0.02, 0.36, { hex: 0x2c2a2b });
    b.tin(-0.45, 0.95, 0.02, 0.1, 0.08, 0.2, { hex: 0xc9d0d4 });
    b.tin(0.5, 0.93, 0.08, 0.035, 0.045, 0.1, { hex: look.blanket });
  });
  kit.solid(-SIZE.width / 2, 2.75, -SIZE.width / 2 + 0.66, 4.45, 0.95);

  if (kind === 'bad') {
    // Not unpacked. There was no point last month and there is none now.
    for (const [x, z, tall] of [
      [-2.3, 5.3, 0.5],
      [-1.75, 5.35, 0.36],
      [-2.25, 1.7, 0.42],
    ] as const) {
      b.box(x, 0, z, 0.5, tall, 0.46, { hex: 0xb08a5a });
      b.box(x, tall, z, 0.08, 0.004, 0.46, { hex: 0xd9c9a2 });
      kit.solid(x - 0.25, z - 0.23, x + 0.25, z + 0.23, tall);
    }
    b.box(0, SIZE.height - 0.4, 3, 0.02, 0.4, 0.02, { hex: 0x2c2a2b });
    b.tin(0, SIZE.height - 0.52, 3, 0.03, 0.05, 0.12, { hex: 0xffefc2, glow: 1.25 });
  } else {
    kit.table(-1.5, 1.7, { w: 0.8, d: 0.7 });
    kit.chair(-1.5, 2.37, Math.PI, trim);
    kit.pendant(0, 3, SIZE.height - 0.7, look.blanket);
  }
  if (kind === 'good') {
    b.box(0.1, 0, 3.2, 2.2, 0.012, 1.7, { hex: 0xb8604f });
    b.box(0.1, 0.012, 3.2, 1.9, 0.004, 1.4, { hex: 0xe5ddcc });
    b.box(bedX, 0, SIZE.depth - 0.04, w + 0.1, 1.15, 0.08, { hex: 0x7b5234 });
    kit.plant(-2.35, SIZE.depth - 0.45, 1.2, 0x9c5a46);
    kit.onWall('back', () => {
      b.box(1.1, 1.3, 0.02, 0.8, 0.6, 0.04, { hex: trim });
      b.panel(1.1, 1.34, 0.045, 0.72, 0.52, { hex: 0x8fb6c4 });
      b.panel(1.1, 1.34, 0.047, 0.72, 0.2, { hex: 0x4f7f6a });
    });
  }
  kit.ceiling(kind === 'bad' ? 0xc4c0b2 : 0xeae6dc);
  kit.floor(1, { hex: look.floor });

  return {
    ...finishRoom(kit, []),
    bedside: { x: bedX - w / 2 - 0.5, z: bedZ - 0.45, headingRad: Math.PI },
  };
}
