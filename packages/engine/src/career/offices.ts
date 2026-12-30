/** A company's floor: one of seven kinds of office, made its own by its record and its id. */

import type { CompanyRecord } from '@upstart/shared';

import { addLaptop, type RoomKit, type Spot } from '../places/room-kit.js';
import { addShell } from '../places/rooms.js';
import { dice } from '../places/sheet.js';
import { armPose, buildArm } from './lab-arm.js';
import { armSpot, benchTop, furnishLab, isLabExtra } from './lab-room.js';
import {
  layoutOffice,
  NAME_WALL_M,
  RECEPTION_M,
  type DeskPlace,
  type OfficeLayout,
} from './office-layout.js';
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
import { OFFICE_LOOKS, type OfficeExtra, type OfficeLook } from './office-templates.js';
import { addPane, addSkyline } from './office-view.js';

export interface Office extends CareerRoom {
  readonly layout: OfficeLayout;
  /** Left free, with a lamp on: where a shift is waiting when one is. */
  readonly workDesk: DeskPlace;
  /** Every other chair, nearest to the elevator first. */
  readonly seats: readonly Spot[];
}

/** Floor behind the elevator wall of a glass office, for the camera to look across. */
const BEHIND_ELEVATOR_M = 5;

/** The same number for the same company, on every machine and for good. */
export function seedOf(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  }
  return hash >>> 0;
}

export const hexOf = (colour: string): number => Number.parseInt(colour.slice(1), 16);

/** What is in every window, on every shelf and behind every leaf that nobody chose. */
const BITS: readonly number[] = Object.freeze([0xe8b04a, 0x6f9fb8, 0xb8604f, 0x7a9a62, 0x8d7bb0]);
const POTS: readonly number[] = Object.freeze([0xd9d4c8, 0x9c5a46, 0x4a5560]);

type Pick1 = <T>(list: readonly T[]) => T;

function chooser(random: () => number): Pick1 {
  return <T>(list: readonly T[]): T => {
    const one = list[Math.floor(random() * list.length)];
    if (one === undefined) throw new Error('nothing to choose from');
    return one;
  };
}

/** A chair on one leg: cheaper than a café's, because there can be forty of them. */
function deskChair(kit: RoomKit, look: OfficeLook, spot: Spot, hex: number): void {
  const { b } = kit;
  b.at(spot.x, 0, spot.z, spot.headingRad, () => {
    b.box(0, 0.42, 0, 0.44, 0.05, 0.42, { hex });
    b.box(0, 0.03, 0, 0.05, 0.4, 0.05, { hex: 0x2c2a2b });
    b.box(0, 0, 0, 0.4, 0.035, 0.4, { hex: 0x2c2a2b });
    if (look.chair === 'chair') b.box(0, 0.6, -0.2, 0.4, 0.34, 0.04, { hex });
  });
}

function desk(
  kit: RoomKit,
  look: OfficeLook,
  place: DeskPlace,
  how: { readonly accent: number; readonly mine: boolean; readonly random: () => number },
): void {
  const { b } = kit;
  const { w, d } = look.deskM;
  const { random } = how;
  kit.solid(
    place.deskX - w / 2,
    place.deskZ - d / 2,
    place.deskX + w / 2,
    place.deskZ + d / 2,
    0.76,
  );
  // Seen by whoever sits at it: local +z is away from him.
  b.at(place.deskX, 0, place.deskZ, place.headingRad, () => {
    b.box(0, 0.71, 0, w - 0.02, 0.045, d - 0.02, { hex: look.deskTop });
    for (const side of [-1, 1]) {
      b.box(side * (w / 2 - 0.05), 0, 0, 0.05, 0.71, d * 0.8, { hex: look.trim });
    }
    // The one a visitor may take: a mat in the company's colour and the lamp left on.
    if (how.mine) {
      b.box(0, 0.755, -0.08, 0.62, 0.008, 0.36, { hex: how.accent });
      b.box(w / 2 - 0.17, 0.755, 0.12, 0.13, 0.02, 0.13, { hex: 0x2c2a2b });
      b.box(w / 2 - 0.17, 0.77, 0.12, 0.02, 0.36, 0.02, { hex: 0x2c2a2b });
      b.box(w / 2 - 0.24, 1.1, 0.08, 0.2, 0.06, 0.12, { hex: 0xffe3a0, glow: 1.25 });
    }
    if (look.screen === 'bench') {
      benchTop(b, look, { accent: how.accent, mine: how.mine, random });
      return;
    }
    if (look.screen === 'laptop' || how.mine) {
      b.at(0, 0.765, 0.02, Math.PI, () => {
        addLaptop(b, 0xc9d0d4, true);
      });
    } else {
      b.box(0, 0.755, 0.14, 0.2, 0.015, 0.14, { hex: 0x2c2a2b });
      b.box(0, 0.77, 0.16, 0.04, 0.14, 0.03, { hex: 0x2c2a2b });
      b.box(0, 0.88, 0.15, 0.56, 0.34, 0.03, { hex: 0x2c2a2b });
      const on = random() > 0.3;
      b.at(0, 0.9, 0.13, Math.PI, () => {
        b.panel(0, 0, 0, 0.52, 0.3, on ? { hex: 0x263247, glow: 1 } : { hex: 0x14161b });
        for (let line = 0; on && line < 3; line += 1) {
          const long = 0.14 + random() * 0.24;
          b.panel(long / 2 - 0.22, 0.05 + line * 0.08, 0.002, long, 0.025, {
            hex: line === 1 ? how.accent : 0xdfe6f0,
            glow: 1,
          });
        }
      });
      b.box(0, 0.755, -0.12, 0.36, 0.015, 0.13, { hex: 0xd9dcdf });
    }
    if (random() > 0.55) {
      const side = random() > 0.5 ? 1 : -1;
      b.box(side * -(w / 2 - 0.2), 0.755, -0.1, 0.18, 0.02 + random() * 0.09, 0.24, {
        hex: BITS[Math.floor(random() * BITS.length)] ?? 0xe8b04a,
      });
    }
  });
}

function furnish(
  kit: RoomKit,
  extra: OfficeExtra,
  how: {
    readonly look: OfficeLook;
    readonly layout: OfficeLayout;
    readonly accent: number;
    readonly random: () => number;
  },
): void {
  const { b } = kit;
  const { look, layout, accent, random } = how;
  const { width, depth, height } = layout.size;
  const choose = chooser(random);
  if (isLabExtra(extra)) {
    furnishLab(kit, extra, how);
    return;
  }
  switch (extra) {
    case 'lockers':
      for (let i = 0; i < 8; i += 1) {
        const hex = random() > 0.65 ? accent : 0xcfcabd;
        const x = (i - 3.5) * 0.52;
        b.box(x, 0, depth - 0.24, 0.5, 1.5, 0.44, { hex });
        b.box(x + 0.16, 0.8, depth - 0.47, 0.03, 0.12, 0.03, { hex: 0x4a4e57 });
      }
      kit.solid(-2.1, depth - 0.48, 2.1, depth);
      return;
    case 'beams':
      for (let z = 1.5; z < depth; z += 3) {
        b.box(0, height - 0.34, z, width, 0.3, 0.24, { hex: 0x4a3729 });
      }
      return;
    case 'rug':
      b.box(layout.loungeTable.x, 0, 2.4, 3, 0.012, 2.6, { hex: accent });
      b.box(layout.loungeTable.x, 0.012, 2.4, 2.6, 0.004, 2.2, { hex: 0xe5ddcc });
      return;
    case 'pendants':
      kit.pendant(layout.loungeTable.x, layout.loungeTable.z, height - 0.95, accent);
      for (let z = 7; z < depth - 1; z += 4) kit.pendant(0, z, height - 0.8, look.trim);
      return;
    case 'whiteboard': {
      const x = layout.side * 1.9;
      b.box(x, 0.75, depth - 0.3, 2.2, 1.2, 0.05, { hex: 0xf7f8f8 });
      for (const side of [-1, 1]) {
        b.box(x + side * 1.05, 0.04, depth - 0.3, 0.05, 1.9, 0.05, { hex: look.trim });
        b.box(x + side * 1.05, 0, depth - 0.3, 0.06, 0.05, 0.5, { hex: look.trim });
      }
      for (let i = 0; i < 9; i += 1) {
        const at = x - 0.85 + (i % 5) * 0.36 + random() * 0.1;
        const up = i < 5 ? 1.5 : 1.05;
        b.box(at, up, depth - 0.335, 0.15, 0.15, 0.012, {
          hex: i % 3 === 0 ? accent : choose(BITS),
        });
      }
      kit.solid(x - 1.15, depth - 0.56, x + 1.15, depth);
      return;
    }
    case 'beanbags':
      for (const i of [0, 1, 2]) {
        const x = -layout.side * (1.6 + i * 0.95);
        const hex = i === 1 ? accent : choose(BITS);
        b.tin(x, 0, depth - 0.5, 0.36, 0.3, 0.26, { hex }, { sides: 9, top: null });
        b.tin(x, 0.26, depth - 0.5, 0.3, 0.12, 0.2, { hex }, { sides: 9 });
        kit.solid(x - 0.34, depth - 0.84, x + 0.34, depth - 0.16, 0.46);
      }
      return;
    case 'stripe':
      for (const wall of ['back', 'west', 'east'] as const) {
        const across = wall === 'back' ? width : depth;
        kit.onWall(wall, () => {
          b.panel(0, 2.62, 0.012, across, 0.16, { hex: accent });
        });
      }
      return;
    case 'shelves':
      for (const side of [-1, 1]) {
        const x = side * 2.4;
        for (const up of [0.12, 0.62, 1.12, 1.62]) {
          b.box(x, up, depth - 0.24, 2.4, 0.04, 0.42, { hex: look.trim });
          for (let i = 0; up < 1.6 && i < 5; i += 1) {
            if (random() < 0.2) continue;
            const hex = random() > 0.6 ? accent : choose(BITS);
            b.box(x - 0.95 + i * 0.47, up + 0.04, depth - 0.24, 0.36, 0.2 + random() * 0.16, 0.34, {
              hex,
            });
          }
        }
        for (const end of [-1, 1]) {
          b.box(x + end * 1.19, 0, depth - 0.24, 0.04, 1.66, 0.42, { hex: look.trim });
        }
        kit.solid(x - 1.22, depth - 0.46, x + 1.22, depth);
      }
      return;
    case 'robots': {
      // An arm on a post in the middle of the back wall, stopped halfway through a wave.
      const lean = 0.25 + random() * 0.4;
      b.at(0, 0, depth - 0.5, Math.PI, () => {
        b.tin(0, 0, 0, 0.3, 0.26, 0.5, { hex: look.trim }, { sides: 10 });
        b.tin(0, 0.5, 0, 0.12, 0.1, 0.6, { hex: accent }, { sides: 8 });
        b.box(0.22, 1.02, 0, 0.6, 0.14, 0.14, { hex: accent });
        b.box(0.5, 1.08, 0, 0.12, 0.3 + lean, 0.12, { hex: 0xe8ecee });
        b.box(0.5, 1.38 + lean, 0.08, 0.2, 0.05, 0.2, { hex: 0x2c2a2b });
        for (const side of [-1, 1]) {
          b.box(0.5 + side * 0.08, 1.43 + lean, 0.1, 0.03, 0.14, 0.06, { hex: 0x2c2a2b });
        }
      });
      kit.solid(-0.4, depth - 0.85, 0.7, depth);
      return;
    }
  }
}

function glassWalls(kit: RoomKit, look: OfficeLook, wall: number): void {
  const { width, depth, height } = kit.plan.size;
  const { b } = kit;
  const [low, high] = [0.35, height - 0.4];
  for (const which of ['back', 'west', 'east'] as const) {
    const across = which === 'back' ? width : depth;
    kit.onWall(which, () => {
      b.tiledPanel(0, 0, 0, across, low, 1, { hex: wall });
      b.tiledPanel(0, high, 0, across, height - high, 1, { hex: wall });
      b.box(0, low - 0.04, 0.08, across, 0.05, 0.18, { hex: look.trim });
      const bays = Math.round(across / 2.2);
      for (let post = 0; post <= bays; post += 1) {
        const x = (post / bays - 0.5) * across;
        b.box(x, low, 0.03, 0.08, high - low, 0.08, { hex: look.trim });
      }
    });
  }
}

export function buildOffice(company: CompanyRecord, origin: Origin, night: boolean): Office {
  const random = dice(seedOf(company.id));
  const choose = chooser(random);
  const look = OFFICE_LOOKS[company.template];
  const layout = layoutOffice(look, company.desks, random);
  const { size, side, receptionDesk, loungeTable } = layout;
  const accent = hexOf(company.colour);
  const wall = choose(look.walls);
  const kit = createKit(
    company.id,
    size,
    { ambient: look.ambient, lamps: lampGrid(size, look.lamp) },
    origin,
    night,
  );
  const { b } = kit;

  if (look.glass) {
    glassWalls(kit, look, wall);
    // Its own dice: it throws more of them at night, and the chairs would change colour.
    addSkyline(b, size, {
      floor: company.floor,
      night,
      random: dice(seedOf(`${company.id} view`)),
    });
  } else {
    addShell(b, size.depth / 2);
    plainWalls(kit, { hex: wall }, ['back', 'west', 'east']);
    const panes = Math.max(1, Math.floor(size.depth / 4.5));
    for (const which of ['west', 'east'] as const) {
      kit.onWall(which, () => {
        for (let i = 0; i < panes; i += 1) {
          const x = ((i + 0.5) / panes - 0.5) * size.depth;
          addPane(b, { x, y: 0.95, w: 1.9, h: 1.5 }, { night, trim: look.trim, random });
        }
      });
    }
  }
  plainWalls(kit, { hex: wall }, ['front']);
  kit.onWall('front', () => {
    addElevator(b, 0, look.trim);
  });

  // Reception, in front of a wall of its own with the name on it.
  b.at(receptionDesk.x, 0, receptionDesk.z, Math.PI, () => {
    kit.counter(RECEPTION_M.w, RECEPTION_M.d, 1.02, { hex: accent }, look.deskTop);
    b.at(0.5, 1.03, 0.05, 0, () => {
      addLaptop(b, 0xc9d0d4, true);
    });
  });
  const halfDesk = RECEPTION_M.w / 2;
  kit.solid(receptionDesk.x - halfDesk, 1.95, receptionDesk.x + halfDesk, 2.55, 1.05);
  b.box(receptionDesk.x, 0, NAME_WALL_M.z, NAME_WALL_M.w, 2.7, 0.12, { hex: wall });
  b.box(receptionDesk.x, 2.7, NAME_WALL_M.z, NAME_WALL_M.w + 0.06, 0.05, 0.18, { hex: accent });
  const halfWall = NAME_WALL_M.w / 2;
  kit.solid(
    receptionDesk.x - halfWall,
    NAME_WALL_M.z - 0.06,
    receptionDesk.x + halfWall,
    NAME_WALL_M.z + 0.06,
    2.7,
  );

  // Somewhere to wait.
  const cushion = choose(BITS);
  for (const { x, z, headingRad, seated } of layout.lounge) {
    if (seated) kit.armchair(x, z, headingRad, look.trim, cushion);
  }
  kit.table(loungeTable.x, loungeTable.z, { w: 0.6, d: 0.6, hex: look.deskTop });
  kit.cup(loungeTable.x + 0.1, 0.755, loungeTable.z - 0.1);

  const nearest = [...layout.desks].sort((a, c) => Math.hypot(a.x, a.z) - Math.hypot(c.x, c.z));
  const workDesk = nearest[0];
  if (workDesk === undefined) throw new Error(`${company.id} has no desks`);
  const chairHex = random() > 0.4 ? look.trim : accent;
  for (const place of layout.desks) {
    desk(kit, look, place, { accent, mine: place === workDesk, random });
    deskChair(kit, look, place, chairHex);
  }

  for (const extra of look.extras) furnish(kit, extra, { look, layout, accent, random });
  const pot = choose(POTS);
  const cornerX = size.width / 2 - 0.4;
  kit.plant(-side * cornerX, 0.5, 0.9 + random() * 0.5, pot);
  kit.plant((random() > 0.5 ? 1 : -1) * cornerX, size.depth - 0.4, 0.8 + random() * 0.7, pot);

  const floor = { hex: choose(look.floors) };
  if (look.glass) {
    // The kit's own run on under all the walls, where behind glass there is a street. These do so
    // only behind the elevator: the camera stands there when somebody steps out of it.
    const { width, height } = size;
    const deep = size.depth + BEHIND_ELEVATOR_M;
    const middle = (size.depth - BEHIND_ELEVATOR_M) / 2;
    b.tiledFloor(0, height, middle, width, deep, 1, { hex: look.ceiling }, 'down');
    b.tiledFloor(0, 0, middle, width, deep, 0.5, floor);
  } else {
    kit.ceiling(look.ceiling);
    kit.floor(1, floor);
  }

  const signW = NAME_WALL_M.w - 0.16;
  const signs = [
    {
      name: 'office',
      x: receptionDesk.x,
      y: 2.62 - signW / shapeOf('office'),
      z: NAME_WALL_M.z - 0.075,
      yaw: Math.PI,
      w: signW,
    },
  ] as const;
  return {
    ...finishRoom(kit, signs),
    ...(look.extras.includes('robot-bench')
      ? { moving: { geometry: buildArm(accent), at: armSpot(size.depth), pose: armPose } }
      : {}),
    layout,
    workDesk,
    seats: nearest.slice(1),
  };
}
