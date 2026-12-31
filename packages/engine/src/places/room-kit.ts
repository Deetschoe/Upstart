/**
 * What all the rooms have in common: walls you can see in through, lamps, and furniture.
 *
 * Room coordinates: the front door is at the origin, `z` runs into the room and `y` is up from
 * the floor. Somebody coming in therefore faces +z and has -x on their right hand.
 *
 * Walls only have an inside. The follow camera hangs four metres behind the player and so is
 * usually outside a room this size, and looking in past a wall that is not drawn beats a camera
 * pressed into the back of somebody's head. It is also why the walls are only solid up to
 * shoulder height: the player cannot walk through them, but the camera goes over the top.
 */

import type { HandsAt } from '../character/hand-pose.js';
import type { PersonId } from '../people/cast-ids.js';
import type { Gesture } from '../people/pose.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import type { Ware } from './catalogue.js';
import { ACROSS_THE_STREET_M, DOOR_H, DOOR_W, HEAD, SILL } from './door-leaf.js';
import type { PlaceId } from './doors.js';
import type { PlacePanel } from './panel.js';
import { PlaceBuilder, type Bake, type Paint, type Point } from './place-builder.js';
import type { FrontLook } from './shopfronts.js';

/** Above the player's centre and below the camera's arm, which starts at the shoulder. */
export const SOLID_TO_M = 1.45;
const WALL_THICKNESS_M = 0.6;
/** How far floor and ceiling carry on past the walls. The camera's arm is four metres. */
const APRON_M = 4.5;
/** Nobody can reach a floor's edge any other way, but a stumble must not fall through it. */
export const FLOOR_MARGIN_M = 0.5;

/** From the middle of a chair. Nearer than that the button means sitting down. */
export const SEAT_REACH_M = 1.15;
/** The same over a guest who sits in the way. */
export const SEAT_PAST_GUEST_M = 1.6;

export interface RoomSize {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}

export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** A chair the player can take, and where the laptop goes: on the table, or on his knees. */
export interface Seat extends Spot {
  readonly table: { readonly x: number; readonly y: number; readonly z: number };
}

export interface RoomPerson extends Spot {
  readonly id: PersonId;
  readonly seated?: boolean;
  readonly says?: readonly string[];
  /** What their hands are at while nobody is talking to them. */
  readonly hands?: Gesture;
}

/** Something hung in the room by one point, and how far it is turned about it by now. */
export interface MovingPart {
  readonly name: string;
  readonly at: Point;
  build(b: PlaceBuilder): void;
  turn(seconds: number): Point;
}

export interface Hung {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Distance at which it has half its strength left. */
  readonly reachM: number;
  readonly power: number;
  /** Linear red, green and blue. */
  readonly tint: readonly [number, number, number];
}

export interface RoomPlan {
  readonly id: PlaceId;
  readonly name: string;
  readonly size: RoomSize;
  /** Of the whole room before any lamp is lit. */
  readonly ambient: readonly [number, number, number];
  readonly lamps: readonly Lamp[];
  /** Where the customer stands, for the prompt. */
  readonly counter: { readonly x: number; readonly z: number; readonly reachM: number };
  readonly counterPrompt: string;
  readonly staff: readonly RoomPerson[];
  readonly guests: readonly RoomPerson[];
  /** Under the name at the till. */
  readonly tagline: string;
  /** What is for sale. A café's has to have `LATTE` from `catalogue.ts` on it. */
  readonly menu: readonly Ware[];
  /** The street side, whose door and windows are also the ones in the front wall. */
  readonly front: FrontLook;
  /** What does not keep still. One draw each, so a room has one or none. */
  readonly moving?: readonly MovingPart[];
  /** Minutes of the day it opens and closes at. Without them it never closes. */
  readonly hours?: readonly [open: number, close: number];
  /** The second time in a day, for a kitchen that shuts between lunch and dinner. */
  readonly again?: readonly [open: number, close: number];
  /** Somebody who has sat down is waited on, by `selfService` or `valencia/indoors.ts`. */
  readonly servesAtTable?: true;
  /** Instead of the list at the counter. Made when somebody comes in. */
  readonly selfService?: (
    host: WorldHost,
    origin: { readonly x: number; readonly y: number; readonly z: number },
  ) => SelfService;
  furnish(kit: RoomKit): void;
  /** What a full room adds after that, in pieces of a millisecond or two. The floor is last. */
  readonly furnishMore?: readonly ((kit: RoomKit) => void)[];
}

/** A room where people help themselves: what is in reach, and the till at the end of it. */
export interface SelfService {
  /** What the button would do to whatever he is standing at, or `null` away from it all. */
  prompt(): string | null;
  use(): void;
  /** Something he set going is still under way: nobody is to talk to him over it. */
  readonly isUnderWay?: boolean;
  /** Whether there is anything to take to the till. */
  readonly canPay: boolean;
  /**
   * Every frame.
   *
   * @param at In the room.
   * @param isBusy While something else has the screen.
   * @param seat The chair he sits in.
   */
  step(
    frame: WorldFrame,
    at: { readonly x: number; readonly z: number },
    isBusy: boolean,
    seat: Seat | null,
  ): void;
  openTill(onClose: () => void): PlacePanel;
  readonly hands: HandsAt | null;
  /** Where whoever serves will be standing and coming from, for somebody in that chair. */
  comesBy?(seat: Seat): readonly { readonly x: number; readonly z: number }[];
  /** Out through the door, with or without having paid. */
  leave(): void;
  dispose(): void;
}

/** What the kit itself needs to know, for rooms that sell nothing and have no page of art. */
export type RoomShell = Pick<
  RoomPlan,
  'size' | 'ambient' | 'lamps' | 'staff' | 'guests' | 'front'
> & { readonly id: string };

export const WARM: readonly [number, number, number] = Object.freeze([1, 0.86, 0.64]);
export const WHITE: readonly [number, number, number] = Object.freeze([1, 0.99, 0.95]);

interface Footing {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

/** They use the street on the shop sheet. */
const ROOMS_WITHOUT_ART = Object.freeze({ 'corner-store': true, 'clothes-shop': true });

const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Baked light: a little of everything, pools under the lamps, dark in the corners. */
export function bakeFor(
  plan: Pick<RoomPlan, 'ambient' | 'lamps' | 'size'>,
  footings: readonly Footing[],
): Bake {
  const { ambient, lamps, size } = plan;
  return (at, normal, out) => {
    const [x, y, z] = at;
    const [nx, ny, nz] = normal;
    let [r, g, b] = [ambient[0], ambient[1], ambient[2]];
    for (const lamp of lamps) {
      const [dx, dy, dz] = [lamp.x - x, lamp.y - y, lamp.z - z];
      const away = Math.hypot(dx, dy, dz);
      const facing = away < 0.01 ? 1 : Math.max(0, (dx * nx + dy * ny + dz * nz) / away);
      const falls = 1 / (1 + (away / lamp.reachM) ** 2);
      const gain = lamp.power * falls * (0.3 + 0.7 * facing);
      r += gain * lamp.tint[0];
      g += gain * lamp.tint[1];
      b += gain * lamp.tint[2];
    }
    let shade = 1;
    if (Math.abs(ny) < 0.5) {
      shade *= 0.74 + 0.26 * smooth(y / 0.7);
      shade *= 0.88 + 0.12 * smooth((size.height - y) / 0.5);
    } else if (ny > 0.5 && y < 0.02) {
      // The floor: darker along the walls and under whatever is standing on it.
      const edge = Math.min(x + size.width / 2, size.width / 2 - x, z, size.depth - z);
      shade *= 0.7 + 0.3 * smooth(edge / 0.8);
      for (const foot of footings) {
        const out2 = Math.hypot(
          Math.max(foot.x0 - x, 0, x - foot.x1),
          Math.max(foot.z0 - z, 0, z - foot.z1),
        );
        if (out2 < 0.55) shade *= 0.62 + 0.38 * smooth(out2 / 0.55);
      }
    }
    out.r = Math.min(1.35, r * shade);
    out.g = Math.min(1.35, g * shade);
    out.b = Math.min(1.35, b * shade);
  };
}

interface Top extends Footing {
  readonly y: number;
}

/** From the middle of a chair to the middle of whatever is on the table in front of it. */
const REACH_M = 0.67;
/** With no table in front: on the knees. */
const LAP = Object.freeze({ out: 0.42, y: 0.6 });
/** A chair this near to a guest is the guest's. */
const TAKEN_M = 0.5;

const CHROME = 0xc9d0d4;
const DARK = 0x2c2a2b;
const OAK = 0xc99a64;
const WALNUT = 0x7b5234;

export class RoomKit {
  readonly blockers: Blocker[] = [];
  /** Lampshades at the height of a head, which the camera keeps out of. */
  readonly hung: Hung[] = [];
  readonly b: PlaceBuilder;
  private readonly footings: Footing[] = [];
  private readonly chairs: Spot[] = [];
  private readonly tops: Top[] = [];

  constructor(
    readonly plan: RoomShell,
    /** Where the room's origin is in the city, for the blockers. The mesh is moved there. */
    private readonly origin: { readonly x: number; readonly y: number; readonly z: number },
    readonly night: boolean,
    page = 0,
  ) {
    this.b = new PlaceBuilder(bakeFor(plan, this.footings), page);
    const { width, depth } = plan.size;
    const t = WALL_THICKNESS_M;
    this.solid(-width / 2 - t, -t, width / 2 + t, 0);
    this.solid(-width / 2 - t, depth, width / 2 + t, depth + t);
    this.solid(-width / 2 - t, 0, -width / 2, depth);
    this.solid(width / 2, 0, width / 2 + t, depth);
  }

  /** Something you cannot walk through, in room coordinates. */
  solid(x0: number, z0: number, x1: number, z1: number, toM = SOLID_TO_M): void {
    this.blockers.push({
      minX: this.origin.x + x0,
      maxX: this.origin.x + x1,
      minZ: this.origin.z + z0,
      maxZ: this.origin.z + z1,
      maxY: this.origin.y + toM,
    });
    this.footings.push({ x0, z0, x1, z1 });
  }

  /**
   * Somewhere to sit that is not a {@link chair}: the edge of a bench, a sofa. The sitter's
   * height is a chair's, 0.42 m, and he faces `headingRad`.
   */
  seat(x: number, z: number, headingRad: number): void {
    this.chairs.push({ x, z, headingRad });
  }

  /** Something a laptop can go on, for tables that did not come from {@link table}. */
  tableTop(x: number, y: number, z: number, w: number, d: number): void {
    this.tops.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y });
  }

  /** Every chair nobody is sitting on, with the place for the laptop. */
  freeSeats(): Seat[] {
    const { staff, guests } = this.plan;
    const sitting = [...staff, ...guests].filter((person) => person.seated === true);
    return this.chairs
      .filter(({ x, z }) => sitting.every((p) => Math.hypot(p.x - x, p.z - z) > TAKEN_M))
      .map((chair) => {
        const [sin, cos] = [Math.sin(chair.headingRad), Math.cos(chair.headingRad)];
        const [x, z] = [chair.x + sin * REACH_M, chair.z + cos * REACH_M];
        const top = this.tops.find((t) => x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1);
        const table =
          top === undefined
            ? { x: chair.x + sin * LAP.out, y: LAP.y, z: chair.z + cos * LAP.out }
            : { x, y: top.y, z };
        return { ...chair, table };
      });
  }

  /** The floor. Last, because it is shaded by everything already standing on it. */
  floor(tileM: number, paint: Paint): void {
    const { width, depth } = this.plan.size;
    // Half-metre pieces, or the shadow under a table is a smear across the room.
    const pieces = Math.max(1, Math.round(tileM / 0.5));
    const step = tileM / pieces;
    // Whole pieces out past the walls on every side. From inside the walls hide them; from
    // outside, where the camera often is, they are what keeps the room from floating in the dark.
    const past = Math.ceil(APRON_M / step / pieces) * pieces;
    for (let row = -past; row * step < depth + APRON_M; row += 1) {
      for (let column = -past; column * step < width + APRON_M; column += 1) {
        const [x0, z1] = [-width / 2 + column * step, depth - row * step];
        const u = ((column + past) % pieces) / pieces;
        const v = ((row + past) % pieces) / pieces;
        this.b.quad(
          [x0, 0, z1],
          [x0 + step, 0, z1],
          [x0 + step, 0, z1 - step],
          [x0, 0, z1 - step],
          paint,
          [u, v, u + 1 / pieces, v + 1 / pieces],
        );
      }
    }
  }

  ceiling(hex: number): void {
    const { width, depth, height } = this.plan.size;
    const [w, d] = [width + APRON_M * 2, depth + APRON_M * 2];
    this.b.tiledFloor(0, height, depth / 2, w, d, 1, { hex }, 'down');
  }

  /**
   * Works on one wall: x runs along it, seen from inside, and z out into the room.
   * Backs of things are pointless here, but a camera outside the wall would see them.
   */
  onWall(which: 'back' | 'front' | 'west' | 'east', build: () => void): void {
    const { width, depth } = this.plan.size;
    this.b.flush = true;
    this.b.faceOnly = which === 'front';
    if (which === 'back') this.b.at(0, 0, depth, Math.PI, build);
    else if (which === 'front') this.b.at(0, 0, 0, 0, build);
    else if (which === 'west') this.b.at(-width / 2, 0, depth / 2, Math.PI / 2, build);
    else this.b.at(width / 2, 0, depth / 2, -Math.PI / 2, build);
    this.b.flush = false;
    this.b.faceOnly = false;
  }

  /**
   * The front wall: the same door and windows as on the street side, with the street in them.
   * The door itself is hung by whoever builds the room, because it moves.
   */
  shopfront(wall: Paint): void {
    const { width, height } = this.plan.size;
    const { trim, posts } = this.plan.front;
    const { b } = this;
    const glow = this.night ? 0.85 : 1.05;
    const outside: Paint =
      this.plan.id in ROOMS_WITHOUT_ART
        ? { region: this.night ? 'streetNight' : 'streetDay', glow }
        : { art: 'view', glow };
    this.onWall('front', () => {
      b.tiledPanel(0, HEAD, 0, width, height - HEAD, 1, wall);
      b.panel(0, DOOR_H, 0.01, DOOR_W, HEAD - DOOR_H, { hex: trim });
      for (const side of [-1, 1]) {
        const across = width / 2 - DOOR_W / 2 - 0.25;
        const middle = side * (DOOR_W / 2 + 0.125 + across / 2);
        b.tiledPanel(middle + side * 0.0625, 0, 0, across + 0.125, SILL, 1, wall);
        b.tiledPanel(side * (width / 2 - 0.125), SILL, 0, 0.25, HEAD - SILL, 1, wall);
        const glassW = across - 0.125;
        const at = middle - side * 0.0625;
        b.panel(at, SILL, -0.02, glassW, HEAD - SILL, outside);
        // Frame, sill and posts, all proud of the picture so that it reads as outside.
        b.box(at, SILL - 0.06, 0.09, glassW + 0.14, 0.06, 0.22, { hex: trim });
        b.box(at, HEAD - 0.05, 0.04, glassW + 0.1, 0.09, 0.1, { hex: trim });
        for (let post = 1; post <= posts; post += 1) {
          const x = at + (post / (posts + 1) - 0.5) * glassW;
          b.box(x, SILL, 0.03, 0.06, HEAD - SILL, 0.07, { hex: trim });
        }
        b.box(side * (DOOR_W / 2 + 0.06), 0, 0.05, 0.12, HEAD, 0.12, { hex: trim });
      }
      b.box(0, DOOR_H, 0.05, DOOR_W + 0.24, 0.12, 0.12, { hex: trim });
      b.box(0, 0, 0.55, 1.5, 0.015, 0.9, { hex: 0x4a4038 });
      // Out of the door: the other side of the street. The pavement is a mesh of its own.
      const far = -ACROSS_THE_STREET_M;
      // Three pictures wide, because an open door is mostly looked through from one side.
      for (const x of [-3.8, 0, 3.8]) b.panel(x, 0, far, 3.8, 2.7, outside);
      const sky = { hex: this.night ? 0x1d2436 : 0xbfe0f0, glow: 1 };
      b.panel(0, 2.7, far, 11.4, 1.6, sky);
      // And its two ends: along the windows from beside the door, the dark was behind them.
      for (const side of [-1, 1]) {
        b.at(side * 5.7, 0, far / 2, (-side * Math.PI) / 2, () => {
          b.panel(0, 0, 0, -far, 2.7, outside);
          b.panel(0, 2.7, 0, -far, 1.6, sky);
        });
      }
    });
  }

  pendant(x: number, z: number, y: number, hex: number): void {
    const { b } = this;
    this.hung.push({ x, y, z });
    const { height } = this.plan.size;
    b.box(x, y + 0.24, z, 0.025, height - y - 0.24, 0.025, { hex: DARK });
    b.tin(x, y, z, 0.24, 0.06, 0.24, { hex }, { sides: 10, top: null });
    b.tin(
      x,
      y - 0.04,
      z,
      0.09,
      0.11,
      0.1,
      { hex: 0xffefc2, glow: 1.25 },
      { sides: 8, under: { hex: 0xffefc2, glow: 1.3 } },
    );
  }

  table(
    x: number,
    z: number,
    how: { readonly w: number; readonly d: number; readonly hex?: number },
  ): void {
    const { b } = this;
    const wood: Paint = { region: 'wood', hex: how.hex ?? 0xffffff };
    b.box(x, 0.71, z, how.w, 0.045, how.d, wood);
    b.box(x, 0.03, z, 0.07, 0.68, 0.07, { hex: DARK });
    b.box(x, 0, z, how.w * 0.55, 0.035, how.d * 0.55, { hex: DARK });
    this.solid(x - how.w / 2, z - how.d / 2, x + how.w / 2, z + how.d / 2, 0.76);
    this.tableTop(x, 0.755, z, how.w, how.d);
  }

  /**
   * A chair whose sitter faces `headingRad`. Not solid: a chair is where you go to sit. Free for
   * the player unless a seated guest has it; put it 0.67 m from the middle of its table.
   */
  chair(x: number, z: number, headingRad: number, hex: number): void {
    const { b } = this;
    this.seat(x, z, headingRad);
    b.at(x, 0, z, headingRad, () => {
      b.box(0, 0.42, 0, 0.42, 0.05, 0.42, { hex });
      b.box(0, 0.62, -0.2, 0.42, 0.3, 0.04, { hex });
      for (const [px, pz, tall] of [
        [-0.18, -0.19, 0.64],
        [0.18, -0.19, 0.64],
        [-0.18, 0.18, 0.42],
        [0.18, 0.18, 0.42],
      ] as const) {
        b.box(px, 0, pz, 0.035, tall, 0.035, { hex: DARK });
      }
    });
  }

  /** Low, square and hard to get out of. Free to sit in, with the laptop on your knees. */
  armchair(x: number, z: number, headingRad: number, hex: number, cushion: number): void {
    const { b } = this;
    this.seat(x, z, headingRad);
    b.at(x, 0, z, headingRad, () => {
      b.box(0, 0.08, 0, 0.78, 0.34, 0.72, { hex });
      b.box(0, 0.42, -0.28, 0.78, 0.48, 0.18, { hex });
      for (const side of [-1, 1]) b.box(side * 0.36, 0.42, 0.02, 0.13, 0.17, 0.66, { hex });
      b.box(0.08, 0.44, -0.12, 0.34, 0.3, 0.12, { hex: cushion });
    });
    this.solid(x - 0.38, z - 0.38, x + 0.38, z + 0.38, 0.5);
  }

  /** Too high to sit on with a laptop, so nobody but a guest does. */
  stool(x: number, z: number, hex: number): void {
    const { b } = this;
    b.tin(x, 0.68, z, 0.17, 0.18, 0.07, { hex }, { sides: 10 });
    b.tin(x, 0, z, 0.15, 0.03, 0.05, { hex: DARK });
    b.box(x, 0.04, z, 0.04, 0.65, 0.04, { hex: DARK });
  }

  /** An open laptop whose user faces `headingRad`. */
  laptop(x: number, y: number, z: number, headingRad: number, hex = CHROME): void {
    const { b } = this;
    b.at(x, y, z, headingRad + Math.PI, () => addLaptop(b, hex));
  }

  cup(x: number, y: number, z: number, hex = 0xf6f1e4): void {
    this.b.tin(x, y, z, 0.03, 0.042, 0.09, { hex }, { sides: 7, top: { hex: 0x4a2c1a } });
  }

  plant(x: number, z: number, tall: number, pot: number): void {
    const { b } = this;
    b.tin(x, 0, z, 0.15, 0.21, 0.36, { hex: pot }, { sides: 9, top: { hex: 0x3b2a20 } });
    this.solid(x - 0.18, z - 0.18, x + 0.18, z + 0.18, 0.4);
    this.leaves(x, 0.34, z, tall, 11);
  }

  /** A fan of folded leaves, each two triangles and both sides, because foliage has no back. */
  leaves(x: number, y: number, z: number, tall: number, count: number): void {
    const { b } = this;
    const greens = [0x4f8f52, 0x6cab5b, 0x3f7a4c, 0x86bd66];
    for (let i = 0; i < count; i += 1) {
      const angle = i * 2.399;
      const lean = 0.2 + ((i * 7) % 5) * 0.13;
      const rise = tall * (1 - lean * 0.45);
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const out = tall * lean * 0.75;
      const wide = tall * 0.12;
      const mid = [x + sin * out * 0.55, y + rise * 0.7, z + cos * out * 0.55] as const;
      const left = [mid[0] + cos * wide, mid[1], mid[2] - sin * wide] as const;
      const right = [mid[0] - cos * wide, mid[1], mid[2] + sin * wide] as const;
      const tip = [x + sin * out, y + rise, z + cos * out] as const;
      const hex = greens[i % greens.length] ?? 0x4f8f52;
      b.triangle([x, y, z], left, right, { hex });
      b.triangle([x, y, z], right, left, { hex });
      b.triangle(left, tip, right, { hex });
      b.triangle(right, tip, left, { hex });
    }
  }

  poster(x: number, y: number, region: Paint['region'], w = 0.72): void {
    const { b } = this;
    const h = w * (128 / 96);
    b.box(x, y, 0.015, w + 0.07, h + 0.07, 0.03, { hex: DARK });
    if (region !== undefined) b.panel(x, y + 0.035, 0.034, w, h, { region });
  }

  /** A strip of whatever a shelf holds: the picture in front, and a plain lid over it. */
  goods(x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint): void {
    this.b.box(x, y, z, w, h, d, { hex: 0x5a5f60 }, paint);
  }

  /** A counter with something to look at on the customer's side, which is local +z. */
  counter(w: number, d: number, h: number, front: Paint, top: number): void {
    const { b } = this;
    b.box(0, 0, 0, w, h - 0.05, d, front);
    b.box(0, h - 0.05, 0.02, w + 0.08, 0.06, d + 0.1, { hex: top });
    b.box(0, 0, d / 2 + 0.01, w, 0.1, 0.02, { hex: DARK });
  }

  till(x: number, y: number, z: number, headingRad: number): void {
    const { b } = this;
    b.at(x, y, z, headingRad, () => {
      b.box(0, 0, 0, 0.18, 0.02, 0.16, { hex: DARK });
      b.box(0, 0.02, 0, 0.03, 0.14, 0.03, { hex: DARK });
      b.quad([-0.15, 0.13, 0.06], [0.15, 0.13, 0.06], [0.15, 0.33, -0.04], [-0.15, 0.33, -0.04], {
        hex: 0xf4f6f8,
      });
      b.quad([0.15, 0.13, 0.05], [-0.15, 0.13, 0.05], [-0.15, 0.33, -0.05], [0.15, 0.33, -0.05], {
        region: 'screen',
        glow: 1,
      });
      // The tip screen, which is turned around before you can say anything.
      b.box(0.27, 0, 0.1, 0.1, 0.05, 0.14, { hex: 0xf4f6f8 });
    });
  }

  /** A warm bulb every half metre between two points, sagging in the middle. */
  bulbs(
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    sag: number,
  ): void {
    const { b } = this;
    const span = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const count = Math.max(2, Math.round(span / 0.55));
    let last: readonly [number, number, number] | null = null;
    const wire = { hex: DARK };
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      const x = from[0] + (to[0] - from[0]) * t;
      const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sag;
      const z = from[2] + (to[2] - from[2]) * t;
      b.tin(x, y - 0.09, z, 0.02, 0.035, 0.08, { hex: 0xffe3a0, glow: 1.3 }, { sides: 5 });
      if (last !== null) {
        const [px, py, pz] = last;
        const up = 0.014;
        b.quad([px, py, pz], [x, y, z], [x, y + up, z], [px, py + up, pz], wire);
        b.quad([x, y, z], [px, py, pz], [px, py + up, pz], [x, y + up, z], wire);
      }
      last = [x, y, z];
    }
  }

  readonly wood = Object.freeze({ oak: OAK, walnut: WALNUT, dark: DARK, chrome: CHROME });
}

/** From, to and colour of each line on a screen with no picture on it, as fractions. */
const CODE_LINES: readonly (readonly [number, number, number])[] = Object.freeze([
  [0.1, 0.46, 0x5ec27a],
  [0.16, 0.72, 0xe8edf7],
  [0.16, 0.6, 0x5ec27a],
  [0.22, 0.82, 0xf0a050],
  [0.1, 0.34, 0xe8604c],
]);

/**
 * Lid up, screen towards local +z. Shared with the one the player opens on a table.
 *
 * @param plain For a material without the shop sheet on it: colours only.
 */
export function addLaptop(b: PlaceBuilder, hex: number, plain = false): void {
  const [w, d] = [0.34, 0.24];
  b.box(0, 0, 0, w, 0.016, d, { hex });
  b.quad(
    [-w / 2 + 0.015, 0.018, d / 2 - 0.01],
    [w / 2 - 0.015, 0.018, d / 2 - 0.01],
    [w / 2 - 0.015, 0.018, -d / 2 + 0.02],
    [-w / 2 + 0.015, 0.018, -d / 2 + 0.02],
    plain ? { hex: 0x2a2f38 } : { region: 'keys' },
  );
  const [low, high] = [-d / 2, -d / 2 - 0.075];
  const top = 0.225;
  b.quad(
    [-w / 2, 0.016, low],
    [w / 2, 0.016, low],
    [w / 2, top, high],
    [-w / 2, top, high],
    plain ? { hex: 0x131b28 } : { region: 'screen', glow: 1.1 },
  );
  if (plain) {
    CODE_LINES.forEach(([from, to, line], i) => {
      const [foot, head] = [0.82 - i * 0.15, 0.88 - i * 0.15];
      const at = (x: number, t: number): readonly [number, number, number] => [
        (x - 0.5) * w,
        0.016 + (top - 0.016) * t,
        low + (high - low) * t + 0.002,
      ];
      b.quad(at(from, foot), at(to, foot), at(to, head), at(from, head), { hex: line, glow: 1.1 });
    });
  }
  b.quad(
    [w / 2, 0.012, low - 0.008],
    [-w / 2, 0.012, low - 0.008],
    [-w / 2, top, high - 0.008],
    [w / 2, top, high - 0.008],
    plain ? { hex } : { region: 'stickers', hex },
  );
}
