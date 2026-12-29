/** The two bridges to Strawberry Hill: the rough one of boulders, and the smooth one. */

import { type Paint, PlaceBuilder, type Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { ball, layOut } from '../sights/shapes.js';
import { LAKE_BRIDGES, LAKE_Y, type Site } from './park-plan.js';
import { DARK_STONE, ease, GRAVEL, paint, PALE_STONE, putUp, STONE, type ParkPlace, type ParkSite } from './parts.js'; // prettier-ignore

interface Look {
  /** Middles of the arches along the bridge, as shares of it, and half of what each is wide. */
  readonly arches: readonly number[];
  readonly halfArch: number;
  readonly crown: number;
  readonly rise: number;
  readonly wall: readonly Paint[];
  readonly ring: Paint;
  readonly isRough: boolean;
}

const LOOKS: Readonly<Record<string, Look>> = Object.freeze({
  rustic: {
    arches: [0.3, 0.62],
    halfArch: 0.12,
    crown: 2.5,
    rise: 1.5,
    wall: [0x8a6a58, 0x9a8272, 0x7a7068, 0x94766a, 0x6d5c52, 0xa08c7c].map(paint),
    ring: paint(0xbcae98),
    isRough: true,
  },
  roman: {
    arches: [0.5],
    halfArch: 0.27,
    crown: 3,
    rise: 1.6,
    wall: [0xcfc4ac, 0xc7bba2, 0xd6ccb6].map(paint),
    ring: paint(0xe2dac6),
    isRough: false,
  },
});

const SLICES = 30;

function siteOf({ name, from, to, wide }: (typeof LAKE_BRIDGES)[number]): ParkSite {
  const look = LOOKS[name]!;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
  const at: Site = { x: from[0], y: LAKE_Y, z: from[1], yawRad: yaw };
  const laid = layOut(at, yaw);

  function* build(host: WorldHost): Building<ParkPlace> {
    const roll = dice(name.length * 97);
    const b = new PlaceBuilder();
    const half = wide / 2;
    const ground = (x: number, z: number): number => host.groundAt(...laid.out(x, z)) - at.y;
    const [first, last] = [ground(0, -0.6) + 0.05, ground(0, long + 0.6) + 0.05];
    const crest = Math.max(first, last, look.crown + 0.6);
    const deck = (z: number): number => {
      const t = Math.min(1, Math.max(0, z / long));
      const straight = first + (last - first) * t;
      const lift = Math.max(look.rise * 0.6, crest - (first + last) / 2);
      return straight + lift * (1 - (t * 2 - 1) ** 2);
    };
    /** The underside of the arch there, `null` where there is wall down to the ground. */
    const arch = (z: number): number | null => {
      for (const middle of look.arches) {
        const u = (z / long - middle) / look.halfArch;
        if (Math.abs(u) < 1)
          return (Math.min(look.crown, deck(z) - 0.55) + 0.7) * Math.sqrt(1 - u * u) - 0.7;
      }
      return null;
    };
    const shade = (): Paint => look.wall[Math.floor(roll() * look.wall.length)]!;
    for (let i = 0; i < SLICES; i += 1) {
      const [z0, z1] = [(i / SLICES) * long, ((i + 1) / SLICES) * long];
      const [d0, d1] = [deck(z0), deck(z1)];
      b.quad([-half, d0, z0], [half, d0, z0], [half, d1, z1], [-half, d1, z1], GRAVEL);
      b.quad([half, d0, z0], [-half, d0, z0], [-half, d1, z1], [half, d1, z1], GRAVEL);
      const [u0, u1] = [arch(z0), arch(z1)];
      const foot = Math.min(-0.8, ground(half, z0) - 0.4, ground(-half, z0) - 0.4);
      const [low0, low1] = [u0 ?? (u1 === null ? foot : -0.7), u1 ?? (u0 === null ? foot : -0.7)];
      const out = half + 0.4;
      const [top0, top1] = [d0 + 0.95, d1 + 0.95];
      for (const s of [1, -1]) {
        const rows = look.isRough ? 4 : 2;
        for (let k = 0; k < rows; k += 1) {
          const [p, q] = [k / rows, (k + 1) / rows];
          const bulge = look.isRough ? (roll() - 0.3) * 0.16 : 0;
          const corner = (z: number, low: number, top: number, t: number): Point => [s * (out + bulge), low + (top - low) * t, z]; // prettier-ignore
          const [a, c, d, e] = [corner(z0, low0, top0, p), corner(z1, low1, top1, p), corner(z1, low1, top1, q), corner(z0, low0, top0, q)]; // prettier-ignore
          if (s > 0) b.quad(c, a, e, d, shade());
          else b.quad(a, c, d, e, shade());
        }
        // The parapet from the inside, and what lies on it.
        const inner = s * half;
        const [a, c, d, e]: readonly Point[] = [[inner, d0, z0], [inner, d1, z1], [inner, top1, z1], [inner, top0, z0]]; // prettier-ignore
        if (s > 0) b.quad(a!, c!, d!, e!, shade());
        else b.quad(c!, a!, e!, d!, shade());
        const [w0, w1] = [half - 0.05, out + 0.1];
        if (look.isRough) {
          const r = 0.36 + roll() * 0.12;
          ball(b, s * (half + 0.2), (top0 + top1) / 2, (z0 + z1) / 2, [r, 0.22 + roll() * 0.14, 0.6], shade(), 5, 3); // prettier-ignore
        } else {
          const cap: readonly Point[] = [[s * w0, top0 + 0.12, z0], [s * w0, top1 + 0.12, z1], [s * w1, top1 + 0.12, z1], [s * w1, top0 + 0.12, z0]]; // prettier-ignore
          if (s > 0) b.quad(cap[0]!, cap[1]!, cap[2]!, cap[3]!, look.ring);
          else b.quad(cap[3]!, cap[2]!, cap[1]!, cap[0]!, look.ring);
          const lip: readonly Point[] = [[s * w1, top0 - 0.1, z0], [s * w1, top1 - 0.1, z1], [s * w1, top1 + 0.12, z1], [s * w1, top0 + 0.12, z0]]; // prettier-ignore
          if (s > 0) b.quad(lip[1]!, lip[0]!, lip[3]!, lip[2]!, look.ring);
          else b.quad(lip[0]!, lip[1]!, lip[2]!, lip[3]!, look.ring);
        }
        // The stones of the arch stand a little proud of the wall.
        if (u0 !== null || u1 !== null) {
          const x = s * (out + 0.12);
          const rim: readonly Point[] = [[x, low0, z0], [x, low1, z1], [x, low1 + 0.5, z1], [x, low0 + 0.5, z0]]; // prettier-ignore
          if (s > 0) b.quad(rim[1]!, rim[0]!, rim[3]!, rim[2]!, i % 2 === 0 ? look.ring : STONE);
          else b.quad(rim[0]!, rim[1]!, rim[2]!, rim[3]!, i % 2 === 0 ? look.ring : STONE);
        }
      }
      if (u0 !== null || u1 !== null)
        b.quad([out, low0, z0], [-out, low0, z0], [-out, low1, z1], [out, low1, z1], DARK_STONE);
      if (i % 6 === 5) yield;
    }
    // Piers and boulders where it comes out of the water and out of the bank.
    for (const z of [0, long])
      for (const s of [1, -1]) {
        const y = deck(z);
        if (look.isRough)
          for (let i = 0; i < 4; i += 1) ball(b, s * (half + 0.5 + roll()), y - 0.1 + roll() * 0.5, z + (roll() - 0.5) * 2, [0.8, 0.7, 0.75], shade(), 6, 4); // prettier-ignore
        else {
          b.box(s * (half + 0.2), y - 1.5, z, 0.95, 2.75, 0.95, PALE_STONE);
          b.box(s * (half + 0.2), y + 1.25, z, 1.15, 0.16, 1.15, look.ring);
          ball(b, s * (half + 0.2), y + 1.7, z, [0.34, 0.34, 0.34], look.ring, 8, 5);
        }
      }
    yield;
    const body = putUp(host, `${name}-bridge`, b.finish(), at);
    body.mesh.rotation.y = yaw;
    let glow = 1;
    const rails = [1, -1].map((s) => {
      const x = s * (half + 0.12);
      return laid.fence(x, 0, x, long, crest + 4, 0.3);
    });
    return {
      meshes: [body.mesh],
      above: rails,
      surface: 'pavement',
      landAt(x, z, y): number | null {
        const [lx, lz] = laid.into(x, z);
        if (Math.abs(lx) > half + 0.3 || lz < -0.1 || lz > long + 0.1) return null;
        const floor = at.y + deck(lz);
        // Whoever wades or goes by in a boat is under it.
        return y > floor - 1.3 ? floor : null;
      },
      step(now): void {
        glow = ease(glow, now.night ? Math.min(now.boost, 1.6) : 1.2, 2, now.deltaS);
        body.light(glow);
      },
    };
  }
  return Object.freeze({
    name: `${name}-bridge`,
    x: (from[0] + to[0]) / 2,
    z: (from[1] + to[1]) / 2,
    seenM: 210,
    build,
  });
}

export const LAKE_BRIDGE_SITES: readonly ParkSite[] = Object.freeze(LAKE_BRIDGES.map(siteOf));
