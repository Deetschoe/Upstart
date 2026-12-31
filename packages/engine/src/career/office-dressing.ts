/** Puts what the company's trade calls for along the walls, under the ceiling and by the sofas. */

import type { RoomKit, Spot } from '../places/room-kit.js';
import type { Gesture } from '../people/pose.js';
import { hangArt } from './office-art.js';
import { NAME_WALL_M, type OfficeLayout } from './office-layout.js';
import { PROPS, type Prop, type PropHow, type PropName } from './office-props.js';
import type { OfficeLook } from './office-templates.js';
import type { Style } from './office-themes.js';

/** Somewhere for one of the staff that is not a desk. */
export interface Post {
  readonly spot: Spot;
  readonly seated: boolean;
  readonly hands: Gesture;
}

export interface Dressing {
  readonly kit: RoomKit;
  readonly style: Style;
  readonly look: OfficeLook;
  readonly layout: OfficeLayout;
  readonly how: PropHow;
}

/** From a corner to the last thing on the back wall: a plant stands there. */
const CORNER_M = 0.75;
/** Between two things, for a shoulder. */
const APART_M = 0.2;
const LOUNGE_X = 3.45;
const STRIP_M = 0.07;

const prop = (name: PropName): Prop => PROPS[name];

/** Stands `name` on the floor, its back to `z` and its front to the elevator. */
function stand({ kit, how }: Dressing, name: PropName, x: number, z: number): Prop {
  const { b } = kit;
  const one = prop(name);
  b.at(x, 0, z, Math.PI, () => {
    one.build(b, how);
  });
  const whole = [-one.w / 2, 0, one.w / 2, one.d, one.tallM ?? 2] as const;
  for (const [x0, z0, x1, z1, toM] of one.solids ?? [whole]) {
    // Turned about: what is on its left is on the right of the room.
    kit.solid(x - x1, z - z1, x - x0, z - z0, toM);
  }
  return one;
}

/** Along the back wall: the one thing to look at, and what fits on either side of it. */
export function furnishBack(room: Dressing): readonly Post[] {
  const { style, layout, kit, how, look } = room;
  // A laboratory has its hoods and its freezers there.
  if (look.screen === 'bench') return [];
  const { width, depth, height } = layout.size;
  const hero = prop(style.hero);
  if (look.glass) {
    // A piece of wall for it to stand against, or it would float in front of the skyline.
    kit.b.box(0, 0, depth - 0.06, hero.w + 0.3, height, 0.1, { hex: style.palette.feature });
  }
  const back = look.glass ? depth - 0.12 : depth;
  stand(room, style.hero, 0, back);
  let next = 0;
  for (const side of [layout.side, -layout.side]) {
    let x = hero.w / 2 + APART_M;
    for (let tries = 0; tries < style.sides.length; tries += 1) {
      const name = style.sides[next % style.sides.length];
      next += 1;
      if (name === undefined || name === style.hero) continue;
      const { w } = prop(name);
      if (x + w > width / 2 - CORNER_M) continue;
      stand(room, name, side * (x + w / 2), back);
      x += w + APART_M + how.random() * 0.4;
    }
  }
  const { posts = [{ x: layout.side * 0.7, z: hero.d + 0.45, looks: 'at' }] } = hero;
  return posts.map(({ x, z, looks, seated = false }) => ({
    spot: { x: -x, z: back - z, headingRad: looks === 'at' ? 0 : Math.PI },
    seated,
    hands: seated ? 'lap' : style.post,
  }));
}

export function furnishLounge(room: Dressing): void {
  const { style, layout, look } = room;
  const fits = style.lounge.find((name) => prop(name).d <= (look.screen === 'bench' ? 0.6 : 0.85));
  if (fits === undefined) return;
  const deep = prop(fits).d;
  const half = Math.max(LOUNGE_X, prop(fits).w / 2 + 2.3);
  const x = Math.min(half, layout.size.width / 2 - prop(fits).w / 2 - 0.1);
  // Its back to the desks, and never in the way of the first of them.
  stand(room, fits, -layout.side * x, Math.min(4.5, 3.95 + deep));
}

export function hangPictures(room: Dressing): void {
  const { kit, style, layout, look, how } = room;
  const { b } = kit;
  const { width, depth, height } = layout.size;
  const frame = { frame: look.trim };
  let next = 0;
  const picture = () => {
    next += 1;
    return style.art[next % style.art.length] ?? 'picture';
  };
  if (!look.glass) {
    const panes = Math.max(1, Math.floor(depth / 4.5));
    for (const which of ['west', 'east'] as const) {
      kit.onWall(which, () => {
        for (let i = 1; i < panes; i += 1) {
          const at = { x: (i / panes - 0.5) * depth, y: 1.15, w: 1.5, h: 1.1 };
          hangArt(b, picture(), at, how, frame);
        }
      });
    }
  }
  kit.onWall('front', () => {
    for (const side of [-1, 1]) {
      const x = side * Math.min(3, width / 2 - 1.3);
      hangArt(b, picture(), { x, y: 1.05, w: 2, h: 1.35 }, how, frame);
    }
  });
  // What the desks see of the wall with the name on it.
  const { x } = layout.receptionDesk;
  b.at(x, 0, NAME_WALL_M.z + 0.06, 0, () => {
    const art = style.screens[0] ?? 'chart';
    const at = { x: 0, y: 0.85, w: 2.5, h: Math.min(1.5, height - 1.2) };
    hangArt(b, art, at, how, { frame: 0x23252b, glow: 1 });
  });
}

function cloud(kit: RoomKit, x: number, y: number, z: number, hex: number): void {
  const { b } = kit;
  for (const [dx, r] of [
    [-0.42, 0.24],
    [0, 0.36],
    [0.44, 0.27],
  ] as const) {
    b.tin(x + dx, y, z, r * 0.8, r, 0.12, { hex }, { sides: 9, under: { hex } });
    b.tin(x + dx, y + 0.12, z, r, r * 0.5, 0.2, { hex }, { sides: 9 });
  }
}

function paperPlane(kit: RoomKit, x: number, y: number, z: number, hex: number): void {
  const { b } = kit;
  b.box(x, y + 0.03, z, 0.008, kit.plan.size.height - y, 0.008, { hex: 0x8a8f96 });
  b.at(x, y, z, 0.6 + z, () => {
    b.box(0, 0, 0, 0.13, 0.13, 1, { hex });
    b.box(0, 0.05, 0.08, 1.15, 0.03, 0.24, { hex });
    b.box(0, 0.1, -0.44, 0.42, 0.025, 0.14, { hex });
    b.box(0, 0.1, -0.44, 0.03, 0.24, 0.14, { hex });
  });
}

/** Over the aisle, where nobody works and everybody looks up while they wait. */
export function hangOverhead({ kit, style, layout, look, how }: Dressing): void {
  const { b } = kit;
  const { width, depth, height } = layout.size;
  const { accent, second, random } = how;
  const top = height - 0.34;
  switch (style.overhead) {
    case 'none':
      return;
    case 'strips': {
      const w = width - 0.1;
      const z = depth / 2;
      for (const side of [-1, 1]) {
        const hex = side > 0 ? accent : second;
        const paint = { hex, glow: 1.3 };
        b.box(side * (w / 2 - 0.03), height - 0.16, z, STRIP_M, 0.05, depth - 0.1, paint);
        // On either side of the way through, as on a runway.
        b.box(side * 0.74, 0, (depth + 3) / 2, 0.035, 0.012, depth - 6.4, paint);
        b.box(side * 1.1, height - 0.1, z, STRIP_M, 0.05, depth - 1.5, paint);
      }
      kit.onWall('back', () => {
        b.panel(0, height - 0.16, 0.02, w, 0.05, { hex: accent, glow: 1.3 });
      });
      return;
    }
    case 'flags':
      for (let z = 5.5; z < depth - 1; z += 3) {
        const count = Math.floor(width / 0.62);
        for (let i = 0; i < count; i += 1) {
          const x = (i - (count - 1) / 2) * 0.62;
          const y = top - 0.12 * Math.cos((x / width) * Math.PI);
          const hex = [accent, second, 0xf1efe8][i % 3] ?? accent;
          for (const way of [0, Math.PI]) {
            b.at(x, y, z, way, () => {
              b.triangle([-0.2, 0, 0], [0, -0.34, 0], [0.2, 0, 0], { hex });
            });
          }
        }
      }
      return;
    case 'planes':
      for (let i = 0; i < 4; i += 1) {
        const z = 5 + i * ((depth - 6.5) / 3);
        const x = (i % 2 === 0 ? 1 : -1) * (0.5 + random() * 0.6);
        paperPlane(kit, x, height - 0.75 - random() * 0.2, z, i % 2 === 0 ? accent : 0xf1efe8);
      }
      return;
    case 'clouds':
      for (let z = 5; z < depth - 1; z += 3.2) {
        const x = (random() - 0.5) * 1.6;
        cloud(kit, x, height - 0.72, z, 0xfafcff);
        b.box(x, height - 0.42, z, 0.008, 0.42, 0.008, { hex: 0x8a8f96 });
      }
      return;
    case 'baskets':
      for (let z = 6; z < depth - 1; z += 2.6) {
        b.box(0, height - 0.5, z, 0.01, 0.5, 0.01, { hex: 0x5a4632 });
        b.tin(
          0,
          height - 0.72,
          z,
          0.16,
          0.26,
          0.22,
          { hex: 0xb98650 },
          { sides: 9, under: { hex: 0xb98650 } },
        );
        kit.leaves(0, height - 0.52, z, 0.34, 7);
      }
      return;
    case 'bulbs': {
      const y = height - (look.heightM > 3.6 ? 0.7 : 0.3);
      for (let z = 5.5; z < depth - 0.6; z += 3.4) {
        kit.bulbs([-width / 2 + 0.2, y, z], [width / 2 - 0.2, y, z], 0.18);
      }
      return;
    }
  }
}
