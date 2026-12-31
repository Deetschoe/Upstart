/** The ground floor of every building with companies in it. Invented, and the same for all. */

import type { CompanyBuilding } from '@upstart/shared';

import { addLaptop, WARM, type Spot } from '../places/room-kit.js';
import { addShell } from '../places/rooms.js';
import { dice } from '../places/sheet.js';
import {
  addElevator,
  createKit,
  finishRoom,
  lampGrid,
  plainWalls,
  type CareerRoom,
  type Origin,
} from './office-room.js';
import { shapeOf } from './office-signs.js';
import { seedOf } from './offices.js';
import { addPane } from './office-view.js';

const SIZE = Object.freeze({ width: 9, depth: 7.6, height: 3.5 });
const STONES: readonly number[] = Object.freeze([0xd6cfc2, 0xc9ced0, 0xd9c9b2, 0xc6cbbf]);
const FLOORS: readonly number[] = Object.freeze([0x7c7f84, 0x8a7f72, 0x6f7a78]);
const TRIM = 0x3b4149;
/** On the back wall, on the entrant's right. */
const ELEVATOR_X = -2.3;
const DESK = Object.freeze({ x: 2.7, z: 4.2 });

/** Out of the elevator, looking at the street. */
export const LOBBY_ARRIVAL: Spot = Object.freeze({
  x: ELEVATOR_X,
  z: SIZE.depth - 1.05,
  headingRad: Math.PI,
});
/** Where the button for it is reached from. */
export const LOBBY_ELEVATOR = Object.freeze({ x: ELEVATOR_X, z: SIZE.depth - 0.7 });
export const LOBBY_PORTER: Spot = Object.freeze({
  x: DESK.x,
  z: DESK.z + 0.75,
  headingRad: Math.PI,
});

/** A pair of glass doors with daylight in them, and the frame round them. On the front wall. */
export function addStreetDoor(
  kit: ReturnType<typeof createKit>,
  night: boolean,
  hex: number,
): void {
  const { b } = kit;
  b.panel(0, 0, 0.012, 1.3, 2.3, { hex: night ? 0x2a2f47 : 0xc4dbe6, glow: 1 });
  b.panel(0, 0, 0.014, 1.3, 0.5, { hex: night ? 0x3a3d4a : 0xb5b1a7, glow: 1 });
  for (const x of [-0.68, 0, 0.68]) b.box(x, 0, 0.05, 0.07, 2.36, 0.07, { hex });
  b.box(0, 2.3, 0.05, 1.43, 0.08, 0.08, { hex });
  b.box(0, 0, 0.7, 1.5, 0.015, 1, { hex: 0x4a4038 });
}

/** In the colour of whoever the building is known for, if it is known for anybody. */
export function buildLobby(
  building: CompanyBuilding,
  origin: Origin,
  night: boolean,
  colour?: number,
): CareerRoom {
  const random = dice(seedOf(building.id));
  const choose = (list: readonly number[]): number =>
    list[Math.floor(random() * list.length)] ?? 0xffffff;
  const lamp = { power: 0.55, reachM: 3.2, tint: WARM };
  const kit = createKit(
    building.id,
    SIZE,
    { ambient: [0.6, 0.58, 0.54], lamps: lampGrid(SIZE, lamp) },
    origin,
    night,
  );
  const { b } = kit;
  const stone = choose(STONES);
  const plain = choose([0x3f6f6a, 0x8a4b3c, 0x4a5a86, 0x7a6a3a]);
  const accent = colour ?? plain;
  addShell(b, SIZE.depth / 2);
  plainWalls(kit, { hex: stone }, ['back', 'front', 'west', 'east']);
  kit.onWall('front', () => {
    addStreetDoor(kit, night, TRIM);
    for (const side of [-1, 1]) {
      addPane(b, { x: side * 2.7, y: 0.5, w: 2.4, h: 2.1 }, { night, trim: TRIM, random });
    }
  });
  kit.onWall('back', () => {
    // Seen from inside, x runs the other way.
    addElevator(b, -ELEVATOR_X, TRIM);
    b.panel(0, 2.72, 0.012, SIZE.width, 0.1, { hex: accent });
  });

  b.at(DESK.x, 0, DESK.z, Math.PI, () => {
    kit.counter(2, 0.6, 1.02, { hex: accent }, 0xd8c9ae);
    b.at(0.55, 1.03, 0.05, 0, () => {
      addLaptop(b, 0xc9d0d4, true);
    });
  });
  kit.solid(DESK.x - 1, DESK.z - 0.3, DESK.x + 1, DESK.z + 0.3, 1.05);

  // Two chairs nobody has ever waited in for long.
  for (const z of [2.2, 3.5]) kit.armchair(-3.9, z, Math.PI / 2, TRIM, accent);
  kit.plant(-3.95, 0.6, 1.3, 0x4a5560);
  kit.plant(3.95, 0.6, 1.1, 0x4a5560);
  kit.plant(3.95, SIZE.depth - 0.5, 1.2, 0x4a5560);
  b.box(0, 0, 3.2, 1.9, 0.012, 3.4, { hex: accent });
  kit.ceiling(0xe8e4da);
  kit.floor(1, { hex: choose(FLOORS) });

  // On the back wall straight ahead of the door, at the height of a face.
  const w = 2.15;
  const signs = [
    {
      name: 'directory',
      x: 0.35,
      y: 0.46,
      z: SIZE.depth - 0.05,
      yaw: Math.PI,
      w,
    },
  ] as const;
  b.at(0.35, 0.42, SIZE.depth, Math.PI, () => {
    b.box(0, 0, 0.02, w + 0.1, w / shapeOf('directory') + 0.08, 0.04, { hex: TRIM });
  });
  return finishRoom(kit, signs);
}
