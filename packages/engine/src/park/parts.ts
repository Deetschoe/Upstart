/** What every place of the park is made of: how it is put up, stepped and taken down again. */

import type { BufferGeometry, Mesh } from 'three';

import {
  PlaceBuilder,
  type Bake,
  type Built,
  type Paint,
  type Point,
} from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import { ball, meshOf, strut, type Origin } from '../sights/shapes.js';
import { pictureLook } from '../ui/picture-look.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import type { Spot2 } from './park-plan.js';

/**
 * A ceiling is lit by the floor beneath it, which the light of the printed look leaves out: all it
 * has there is the violet of the shade. So the paint of one is paler and greener than it should
 * look. Leaves and eaves, which slope, are well as they are, and so is all of it in the real look.
 */
const FROM_BELOW = Object.freeze([1.6, 2.9, 1.3] as const);
const isCeiling = (up: number): boolean => up < -0.95;

const fromBelow: Bake = (_, normal, out) => {
  const [r, g, b] = isCeiling(normal[1]) ? FROM_BELOW : ([1, 1, 1] as const);
  Object.assign(out, { r, g, b });
};
export const parkBuilder = (): PlaceBuilder => new PlaceBuilder(fromBelow);

/** Takes that paint off while the picture is a photograph. `redo` is for who changes it meanwhile. */
function paintCeilings(geometry: BufferGeometry): { redo(change: () => void): void } {
  const colours = geometry.getAttribute('color');
  const normals = geometry.getAttribute('normal');
  const ceilings: number[] = [];
  for (let i = 0; i < normals.count; i += 1) if (isCeiling(normals.getY(i))) ceilings.push(i);
  const look = pictureLook();
  const [r, g, b] = FROM_BELOW;
  let isPlain = false;
  const turn = (toPlain: boolean): void => {
    if (toPlain === isPlain) return;
    isPlain = toPlain;
    for (const i of ceilings) {
      const [x, y, z] = [colours.getX(i), colours.getY(i), colours.getZ(i)];
      if (toPlain) colours.setXYZ(i, x / r, y / g, z / b);
      else colours.setXYZ(i, x * r, y * g, z * b);
    }
    colours.needsUpdate = true;
  };
  const obey = (): void => {
    turn(look.name === 'real');
  };
  if (ceilings.length > 0) {
    obey();
    geometry.addEventListener('dispose', look.onChange(obey));
  }
  return {
    redo(change): void {
      turn(false);
      change();
      if (ceilings.length > 0) obey();
    },
  };
}

/** Somewhere of the park that has been put up. */
export interface ParkPlace {
  readonly meshes: readonly Mesh[];
  readonly solids?: readonly Blocker[];
  /** What is only there for somebody on a floor of its own, high over the ground. */
  readonly above?: readonly Blocker[];
  step?(now: Readonly<Step>): void;
  offer?(now: Readonly<Step>): Spot | null;
  /** Its own floor there, for somebody whose feet are at `y` or thereabouts. */
  landAt?(x: number, z: number, y: number): number | null;
  readonly surface?: LandSurface;
  readonly inSeat?: boolean;
  leave?(): void;
}

export interface ParkSite {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** Seen from this far off. */
  readonly seenM: number;
  build(host: WorldHost, tools: ParkTools): Building<ParkPlace>;
}

export type Tossed = 'coin' | 'crumbs' | 'nut' | 'disc' | 'hay';

/** What every place may use, there being only one of each. */
export interface ParkTools {
  /** Out of the player's hand and down to somewhere, and `land` once it is there. */
  toss(what: Tossed, to: Origin, land?: () => void): void;
  /** The band plays in the shell at some hours of the day. */
  isMusic(now: Readonly<Step>): boolean;
  /** Puts him on a floor of the park's that he has not walked to. */
  moveTo(x: number, z: number, headingRad: number, y: number): void;
}

/** One draw for a whole place, with its lamps turned up at night. */
export function putUp(
  host: WorldHost,
  name: string,
  built: Built,
  at: Origin,
  castShadow = true,
): { readonly mesh: Mesh; light(boost: number): void } {
  const mesh = meshOf(host, `park-${name}`, built.body, at);
  mesh.receiveShadow = true;
  mesh.castShadow = castShadow;
  const ceilings = paintCeilings(built.body);
  let boosted = 1;
  return {
    mesh,
    light(boost): void {
      if (Math.abs(boost - boosted) < 0.04) return;
      boosted = boost;
      ceilings.redo(() => {
        built.light(boost);
      });
    },
  };
}

export const paint = (hex: number): Paint => Object.freeze({ hex });
export const WHITE = paint(0xf3f1ea);
export const STONE = paint(0xc9b996);
export const PALE_STONE = paint(0xded3b8);
export const DARK_STONE = paint(0x9c8f76);
export const WOOD = paint(0x7a5638);
export const DARK_WOOD = paint(0x4a3324);
export const GRAVEL = paint(0xc2b394);
export const WATER = paint(0x4f8088);
export const DEEP_WATER = paint(0x2f5a5a);
export const IRON = paint(0x2f3a38);
export const LAMP = paint(0xffe2a6);

/** A level shape seen from above, fanned out from its middle. */
export function sheetOf(
  b: PlaceBuilder,
  ring: readonly (readonly [x: number, z: number])[],
  y: number,
  wears: Paint,
): void {
  const middle = ring.reduce(
    ([a, c], [x, z]) => [a + x / ring.length, c + z / ring.length],
    [0, 0],
  );
  const area = ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length]!;
    return sum + x * nz - nx * z;
  }, 0);
  ring.forEach(([x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length]!;
    const m: Point = [middle[0]!, y, middle[1]!];
    if (area > 0) b.triangle(m, [nx, y, nz], [x, y, z], wears);
    else b.triangle(m, [x, y, z], [nx, y, nz], wears);
  });
}

/** A wall of panels of several shades from one corner to another, seen from its right hand. */
export function panels(
  b: PlaceBuilder,
  from: Spot2,
  to: Spot2,
  y0: number,
  y1: number,
  across: number,
  up: number,
  wears: readonly Paint[],
  roll: () => number,
): void {
  const at = (i: number, k: number): Point => [
    from[0] + ((to[0] - from[0]) * i) / across,
    y0 + ((y1 - y0) * k) / up,
    from[1] + ((to[1] - from[1]) * i) / across,
  ];
  for (let i = 0; i < across; i += 1)
    for (let k = 0; k < up; k += 1)
      b.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), wears[Math.floor(roll() * wears.length)] ?? WHITE); // prettier-ignore
}

/** Everything round a middle, `count` times. */
export function round(
  count: number,
  radius: number,
  each: (x: number, z: number, turnRad: number, i: number) => void,
  from = 0,
): void {
  for (let i = 0; i < count; i += 1) {
    const turn = ((i + from) / count) * Math.PI * 2;
    each(Math.sin(turn) * radius, Math.cos(turn) * radius, turn, i);
  }
}

/** A park bench of slats, its front to +z. */
export function bench(b: PlaceBuilder, x: number, y: number, z: number, yawRad: number): void {
  b.at(x, y, z, yawRad, () => {
    for (const s of [-0.8, 0.8]) b.box(s, 0, 0, 0.08, 0.42, 0.44, IRON);
    b.box(0, 0.42, 0.02, 1.9, 0.05, 0.46, WOOD);
    b.box(0, 0.62, -0.22, 1.9, 0.3, 0.05, WOOD);
  });
}

export function lampPost(b: PlaceBuilder, x: number, y: number, z: number, high = 3.6): void {
  b.tin(x, y, z, 0.13, 0.07, high, IRON, { sides: 6, top: null });
  b.shining(() => {
    ball(b, x, y + high + 0.16, z, [0.2, 0.24, 0.2], LAMP, 6, 4);
  });
}

/** A railing of posts with a bar over them, along a line. */
export function railing(
  b: PlaceBuilder,
  points: readonly Point[],
  high: number,
  wears: Paint,
  everyM = 1.6,
): void {
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [from, to] = [points[i]!, points[i + 1]!];
    const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const posts = Math.max(1, Math.round(long / everyM));
    for (let k = 0; k < posts; k += 1) {
      const t = k / posts;
      const at: Point = [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ];
      strut(b, at, [at[0], at[1] + high, at[2]], 0.09, wears, 3);
    }
    for (const up of [high, high * 0.5])
      strut(b, [from[0], from[1] + up, from[2]], [to[0], to[1] + up, to[2]], 0.08, wears, 3);
  }
}

/** Eases a number to where it should be, the same at any frame rate. */
export const ease = (from: number, to: number, rate: number, deltaS: number): number =>
  from + (to - from) * (1 - Math.exp(-rate * deltaS));

export const turnBetween = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));
