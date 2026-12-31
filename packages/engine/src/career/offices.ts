/** A company's floor: one of six kinds of office, made its own by its record and its id. */

import type { CompanyRecord } from '@upstart/shared';

import { addLaptop, type RoomKit, type RoomSize, type Spot } from '../places/room-kit.js';
import { addShell } from '../places/rooms.js';
import { dice } from '../places/sheet.js';
import { armPose, buildArm } from './lab-arm.js';
import { armSpot, furnishLab, isLabExtra } from './lab-room.js';
import { deskChair, deskOf } from './office-desk.js';
import {
  furnishBack,
  furnishLounge,
  hangOverhead,
  hangPictures,
  type Dressing,
  type Post,
} from './office-dressing.js';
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
  type MovingPart,
  type Origin,
} from './office-room.js';
import { ARENA_SCREEN } from './office-props.js';
import { buildSatellite, HUNG_M, satellitePose } from './office-satellite.js';
import { shapeOf } from './office-signs.js';
import { OFFICE_LOOKS, type OfficeExtra, type OfficeLook } from './office-templates.js';
import { styleOf, type Style } from './office-themes.js';
import { addPane, addSkyline } from './office-view.js';
import type { Arena } from './rally-corner.js';

export interface Office extends CareerRoom {
  readonly layout: OfficeLayout;
  /** Left free, with a lamp on: where a shift is waiting when one is. */
  readonly workDesk: DeskPlace;
  /** Every other chair, nearest to the elevator first. */
  readonly seats: readonly Spot[];
  /** Not at a desk: on the sofa in front of the game, or next to what everybody looks at. */
  readonly posts: readonly Post[];
  readonly style: Style;
  /** Where a tournament is on. */
  readonly arena?: Arena;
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

/** `share` of the second colour in the first. */
const blend = (one: number, other: number, share: number): number =>
  [16, 8, 0].reduce((sum, shift) => {
    const [from, to] = [(one >> shift) & 255, (other >> shift) & 255];
    return sum | (Math.round(from + (to - from) * share) << shift);
  }, 0);

const POTS: readonly number[] = Object.freeze([0xd9d4c8, 0x9c5a46, 0x4a5560]);

type Pick1 = <T>(list: readonly T[]) => T;

function chooser(random: () => number): Pick1 {
  return <T>(list: readonly T[]): T => {
    const one = list[Math.floor(random() * list.length)];
    if (one === undefined) throw new Error('nothing to choose from');
    return one;
  };
}

function furnish(
  kit: RoomKit,
  extra: OfficeExtra,
  how: {
    readonly look: OfficeLook;
    readonly layout: OfficeLayout;
    readonly accent: number;
    readonly random: () => number;
    readonly neighbour: number;
  },
): void {
  const { b } = kit;
  const { look, layout, accent } = how;
  const { width, depth, height } = layout.size;
  if (isLabExtra(extra)) {
    furnishLab(kit, extra, how);
    return;
  }
  switch (extra) {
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
    case 'stripe':
      for (const wall of ['back', 'west', 'east'] as const) {
        const across = wall === 'back' ? width : depth;
        kit.onWall(wall, () => {
          b.panel(0, 2.62, 0.012, across, 0.16, { hex: accent });
        });
      }
      return;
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

/** The template, in this company's light and with whatever it does differently. */
export function lookOf(company: CompanyRecord, { palette, look }: Style): OfficeLook {
  const base = OFFICE_LOOKS[company.template];
  const { mood } = palette;
  if (mood === undefined) {
    // Half the floors have painted what hangs up there, and the other half only what it hangs from.
    const isBare = company.template === 'startup-floor' && seedOf(company.id) % 2 === 0;
    const ceiling = isBare ? blend(base.ceiling, palette.feature, 0.4) : palette.wall;
    return { ...base, ...(company.template === 'startup-floor' ? { ceiling } : {}), ...look };
  }
  const { ambient, tint, power, ceiling, trim, deskTop } = mood;
  const lamp = { ...base.lamp, tint, power };
  return { ...base, ambient, ceiling, trim, deskTop, lamp, ...look };
}

function movingIn(look: OfficeLook, { hero, palette }: Style, size: RoomSize): MovingPart | null {
  if (hero === 'earth') {
    const at = { x: 0, y: size.height - HUNG_M, z: size.depth * 0.45 };
    return { geometry: buildSatellite(palette.accent), at, pose: satellitePose };
  }
  if (!look.extras.includes('robot-bench')) return null;
  return { geometry: buildArm(palette.accent), at: armSpot(size.depth), pose: armPose };
}

/** The picture hangs where the furniture leaves a hole for it, facing the elevator. */
function arenaIn(look: OfficeLook, { hero }: Style, depth: number): Arena | null {
  if (hero !== 'arena' || look.screen === 'bench') return null;
  const back = look.glass ? depth - 0.12 : depth;
  const { w, h, y, z } = ARENA_SCREEN;
  return { screen: { x: 0, y: y + h / 2, z: back - z, w, h }, pad: { x: 0, z: back - 3.7 } };
}

/** `neighbour` counts the companies of the building, so that no two of them get the same room. */
export function buildOffice(
  company: CompanyRecord,
  origin: Origin,
  night: boolean,
  neighbour = 0,
): Office {
  const random = dice(seedOf(company.id));
  const choose = chooser(random);
  const style = styleOf(company, neighbour);
  const look = lookOf(company, style);
  const layout = layoutOffice(look, company.desks, random);
  const { size, side, receptionDesk, loungeTable } = layout;
  const { accent, second, wall, feature } = style.palette;
  const sides = { hex: look.brick === undefined ? wall : choose(look.brick) };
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
    plainWalls(kit, { hex: feature }, ['back']);
    plainWalls(kit, sides, ['west', 'east']);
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
  b.box(receptionDesk.x, 0, NAME_WALL_M.z, NAME_WALL_M.w, 2.7, 0.12, { hex: feature });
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
  const cushion = random() > 0.5 ? accent : second;
  for (const { x, z, headingRad, seated } of layout.lounge) {
    if (seated) kit.armchair(x, z, headingRad, look.trim, cushion);
  }
  kit.table(loungeTable.x, loungeTable.z, { w: 0.6, d: 0.6, hex: look.deskTop });
  kit.cup(loungeTable.x + 0.1, 0.755, loungeTable.z - 0.1);

  const nearest = [...layout.desks].sort((a, c) => Math.hypot(a.x, a.z) - Math.hypot(c.x, c.z));
  const workDesk = nearest[0];
  if (workDesk === undefined) throw new Error(`${company.id} has no desks`);
  const colours = { accent, second, random };
  const chairHex = look.chair === 'gaming' || random() > 0.6 ? accent : look.trim;
  for (const place of layout.desks) {
    const mine = place === workDesk;
    deskOf(kit, look, place, { ...colours, screens: style.screens, items: style.desk, mine });
    deskChair(kit, look, place, chairHex);
  }

  for (const extra of look.extras) {
    furnish(kit, extra, { look, layout, accent, random, neighbour });
  }
  const how = { ...colours, kit, trim: look.trim, top: look.deskTop, screens: style.screens };
  const dressing: Dressing = { kit, style, look, layout, how };
  const posts = furnishBack(dressing);
  furnishLounge(dressing);
  hangPictures(dressing);
  hangOverhead(dressing);
  const pot = choose(POTS);
  const cornerX = size.width / 2 - 0.4;
  kit.plant(-side * cornerX, 0.5, 0.9 + random() * 0.5, pot);
  kit.plant((random() > 0.5 ? 1 : -1) * cornerX, size.depth - 0.4, 0.8 + random() * 0.7, pot);

  const floor = { hex: style.palette.floor };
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

  const moving = movingIn(look, style, size);
  const arena = arenaIn(look, style, size.depth);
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
    ...(moving === null ? {} : { moving }),
    ...(arena === null ? {} : { arena }),
    layout,
    workDesk,
    seats: nearest.slice(1),
    posts,
    style,
  };
}
