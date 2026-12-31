/** The block of Lombard Street with eight bends: red brick, hydrangeas, and five miles an hour. */

import { IRON, paint, WHITE } from '../../park/parts.js';
import { PlaceBuilder, type Point } from '../../places/place-builder.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import type { Building } from '../../sights/scene.js';
import { ball, facingOut, lathe, meshOf, outlined, strut } from '../../sights/shapes.js';
import { CONCRETE, pillar, turned, type Ground, type Site } from '../kit.js';
import type { SquareLife, SquareTools } from '../near-squares.js';
import { isWithin } from '../planted.js';
import type { Spot2 } from '../squares-plan.js';
import { along, figures, handrail, HEDGE, LEAF, livesOn, shrub, treads } from './parts.js';
import { LOMBARD } from './plan.js'; // prettier-ignore

const HALF_M = 2.35;
/** How far the bricks lie over the model's own street, which is there still and not quite as level. */
const LIES_M = 0.22;
const BLOOMS = [
  [paint(0xe58fb0), paint(0xf0b2c8)], [paint(0x7f8fd6), paint(0xa3aee6)], [paint(0xf4efe4), paint(0xe9dff0)], [paint(0xc4699b), paint(0xe58fb0)],
] as const; // prettier-ignore
const BRICKS = [paint(0x9c5a49), paint(0x8b4e41), paint(0xa96f5d)] as const;
const YELLOW = paint(0xf2c230);
const MPH = 2.237;

/** The road does not climb the houses beside it, where the height grid already has their roofs. */
const WALL_M = 1.5;
const ON_ROAD = ((): readonly Spot2[] => {
  const spots: Spot2[] = [];
  along(LOMBARD.road, 0.95, (x, z) => spots.push([x, z]));
  return spots;
})();
const bricksOver =
  (ground: Ground) =>
  (x: number, z: number): number => {
    let [near, middle] = [Infinity, ON_ROAD[0]!];
    for (const spot of ON_ROAD) {
      const far = Math.hypot(spot[0] - x, spot[1] - z);
      if (far < near) [near, middle] = [far, spot];
    }
    const [there, here] = [ground(...middle), ground(x, z)];
    return (Math.abs(here - there) > WALL_M ? there : here) + LIES_M;
  };

/** Its bricks, in rows across the way, up to `HALF_M` on either side of its middle. */
function roadway({ b, ground, roll }: Site): void {
  const points = ON_ROAD;
  const over = bricksOver(ground);
  const across = 4;
  const row = (i: number): readonly Point[] => {
    const [x, z] = points[i]!;
    const [px, pz] = points[Math.max(0, i - 1)]!;
    const [nx, nz] = points[Math.min(points.length - 1, i + 1)]!;
    const yaw = Math.atan2(nx - px, nz - pz);
    return Array.from({ length: across + 1 }, (_, k) => {
      const [qx, qz] = turned([x, z], yaw, ((k / across) * 2 - 1) * HALF_M, 0);
      return [qx, over(qx, qz), qz] as const;
    });
  };
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [from, to] = [row(i), row(i + 1)];
    for (let k = 0; k < across; k += 1) {
      const wears = BRICKS[Math.floor(roll() * BRICKS.length)] ?? BRICKS[0];
      b.quad(to[k]!, to[k + 1]!, from[k + 1]!, from[k]!, wears);
    }
    // Its kerbs, so that nothing is seen under it.
    for (const [k, l] of [[0, 0], [across, across]] as const) {
      const [p, q] = k === 0 ? [to[k]!, from[l]!] : [from[k]!, to[l]!];
      b.quad([p[0], p[1] - 0.4, p[2]], p, q, [q[0], q[1] - 0.4, q[2]], CONCRETE);
    }
  }
} // prettier-ignore

/** Whether a spot is on the bricks. */
export function isOnBricks(x: number, z: number): boolean {
  if (x < -43 || x > 104 || z < -2601 || z > -2569) return false;
  return LOMBARD.road.some((to, i) => {
    const from = LOMBARD.road[i - 1] ?? to;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const gone = ((x - from[0]) * dx + (z - from[1]) * dz) / (dx * dx + dz * dz || 1);
    const t = Math.min(1, Math.max(0, gone));
    return Math.hypot(x - from[0] - dx * t, z - from[1] - dz * t) < HALF_M;
  });
}

const [WEST, NORTH] = [-46, -2604];
const [WIDE, DEEP] = [154, 40];

/**
 * How high the bricks are at a spot. The ground is measured once, while they are laid: afterwards
 * it asks this very place for its floor, and would ask for ever.
 */
function brickFloor(ground: Ground): (x: number, z: number) => number | null {
  const over = bricksOver(ground);
  const high = new Float32Array(WIDE * DEEP);
  for (let i = 0; i < high.length; i += 1)
    high[i] = over(WEST + (i % WIDE), NORTH + Math.floor(i / WIDE));
  return (x, z) => {
    if (!isOnBricks(x, z)) return null;
    const [i, k] = [Math.floor(x - WEST), Math.floor(z - NORTH)];
    const [s, t] = [x - WEST - i, z - NORTH - k];
    const at = (di: number, dk: number): number => high[(k + dk) * WIDE + i + di] ?? 0;
    return (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t;
  };
}

/** A bed inside of a low hedge, full of hydrangeas. */
function bed(site: Site, ring: readonly Spot2[], i: number): void {
  const { b, ground, solids, roll } = site;
  const closed = [...ring, ring[0]!];
  along(closed, 1.1, (x, z, yaw) => {
    const y = ground(x, z);
    b.at(x, y - 0.25, z, yaw, () => {
      b.box(0, 0, 0, 0.5, 0.78, 1.16, HEDGE);
    });
  });
  const xs = ring.map(([x]) => x);
  const zs = ring.map(([, z]) => z);
  for (let x = Math.min(...xs) + 0.9; x < Math.max(...xs); x += 1.75)
    for (let z = Math.min(...zs) + 0.9; z < Math.max(...zs); z += 1.75) {
      const [px, pz] = [x + (roll() - 0.5) * 0.6, z + (roll() - 0.5) * 0.6];
      const fits = [-0.55, 0.55].every(
        (off) => isWithin(ring, px + off, pz) && isWithin(ring, px, pz + off),
      );
      if (!fits) continue;
      shrub(site, px, pz, 0.62 + roll() * 0.25, LEAF, [
        ...(BLOOMS[(i + Math.floor(roll() * 2)) % BLOOMS.length] ?? BLOOMS[0]),
        ...(roll() > 0.5 ? BLOOMS[i % BLOOMS.length]!.slice(0, 1) : []),
      ]);
    }
  const top = Math.max(...ring.map(([x, z]) => ground(x, z))) + 0.6;
  solids.push(outlined(facingOut(ring), top));
}

/** Yellow, on its corner, with the bends drawn on it, and how fast one may go below. */
function warning(site: Site, at: Spot2, yaw: number): void {
  const { b, ground } = site;
  b.at(at[0], ground(...at), at[1], yaw, () => {
    b.tin(0, -0.2, 0, 0.045, 0.045, 3.1, IRON, { sides: 6 });
    const r = 0.58;
    const y = 2.6;
    for (const [out, wears, size] of [[0.05, IRON, r + 0.05], [0.056, YELLOW, r]] as const)
      b.quad([0, y - size, out], [size, y, out], [0, y + size, out], [-size, y, out], wears);
    b.quad([0, y - r, 0.03], [-r, y, 0.03], [0, y + r, 0.03], [r, y, 0.03], CONCRETE);
    const bends: readonly Point[] = [[0, -0.36], [0, -0.22], [0.13, -0.13], [-0.13, 0.03], [0.09, 0.14], [0, 0.24], [0, 0.32]].map(([px = 0, py = 0]) => [px, y + py, 0.07]);
    bends.slice(1).forEach((to, i) => {
      strut(b, bends[i]!, to, 0.06, IRON, 3);
    });
    b.triangle([-0.11, y + 0.27, 0.075], [0.11, y + 0.27, 0.075], [0, y + 0.42, 0.075], IRON);
    b.box(0, 1.42, 0.03, 0.56, 0.46, 0.04, YELLOW);
    b.at(0, 1.65, 0.06, 0, () => {
      figures(b, 5, 0.3, IRON);
    });
  });
  pillar(site, at, 0.1, 2.6);
} // prettier-ignore

const SIGN: Spot2 = [-30.2, -2577.6];
const SIGN_YAW = -1.45;
const SIGN_Y = 1.95;

/** What stands by the road at the top and says how fast whoever comes along is going. */
function speedSign(
  host: WorldHost,
  y: number,
): { show(mph: number): void; blink(isOn: boolean): void; down(): void } {
  let shown = -1;
  let mesh: ReturnType<typeof meshOf> | null = null;
  const down = (): void => {
    if (mesh === null) return;
    host.budget.remove(mesh.name);
    mesh.geometry.dispose();
    mesh = null;
    shown = -1;
  };
  return {
    show(mph): void {
      const value = Math.min(99, Math.round(mph));
      if (value === shown) return;
      down();
      shown = value;
      const b = new PlaceBuilder();
      const isFast = value > 5;
      figures(b, value, 0.56, { hex: isFast ? 0xff5a3c : 0xffc648, glow: 1.6 });
      const [x, z] = turned(SIGN, SIGN_YAW, 0, 0.12);
      mesh = meshOf(host, 'lombard-speed', b.build(), { x, y: y + SIGN_Y, z });
      mesh.rotation.y = SIGN_YAW;
      host.budget.addMergedStatic(mesh.name, mesh, 'the speed on the sign at the top of Lombard');
    },
    blink(isOn): void {
      if (mesh !== null) mesh.visible = isOn;
    },
    down,
  };
}

export function* lombardBends(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const floorAt = brickFloor(ground);
  yield;
  roadway(site);
  yield;
  for (const [i, ring] of LOMBARD.beds.entries()) {
    bed(site, ring, i);
    yield;
  }
  const pale = [CONCRETE, paint(0xaaa598)] as const;
  for (const [i, line] of LOMBARD.steps.entries()) {
    treads(site, line, 1.5, 0.9, pale);
    handrail(site, line, i < 2 ? -0.85 : 0.85, IRON, 0.9, 3);
    yield;
  }
  const [hx, hz] = LOMBARD.hydrant;
  lathe(b, hx, ground(hx, hz), hz, [[0.17, 0], [0.13, 0.08], [0.12, 0.5], [0.16, 0.52], [0.1, 0.68], [0.02, 0.74]], WHITE, 8); // prettier-ignore
  ball(b, hx, ground(hx, hz) + 0.42, hz, [0.24, 0.07, 0.07], WHITE, 6, 4);
  pillar(site, [hx, hz], 0.2, 0.7);
  warning(site, [-33.5, -2577.4], -1.45);
  const signY = ground(...SIGN);
  b.at(SIGN[0], signY, SIGN[1], SIGN_YAW, () => {
    for (const s of [-0.5, 0.5]) b.tin(s, -0.2, 0, 0.04, 0.04, 2.6, IRON, { sides: 5 });
    b.box(0, 1.45, 0, 1.25, 1, 0.12, paint(0x23272b));
    b.box(0, 2.45, 0, 1.25, 0.28, 0.12, WHITE);
    // An eye, for those who do not read.
    ball(b, 0, 2.59, 0.06, [0.13, 0.08, 0.03], paint(0x23272b), 8, 4);
  });
  pillar(site, SIGN, 0.6, 2.7);

  const sign = speedSign(host, signY);
  /** Came in at the top and has not left the road since. */
  let isOnWay = false;
  let isFast = false;
  return livesOn({
    landAt: floorAt,
    step(now): void {
      const isInBlock = now.x > -46 && now.x < 108 && Math.abs(now.z + 2585) < 24;
      const mph = isInBlock ? now.speedMps * MPH : 5;
      sign.show(mph);
      sign.blink(mph < 5.5 || now.elapsedS % 0.5 < 0.3);
      if (!isInBlock || now.held) {
        isOnWay = isOnWay && isInBlock;
        return;
      }
      if (now.x < -34 && !now.onFoot) {
        isOnWay = true;
        isFast = false;
      }
      if (mph > 25) isFast = true;
      if (!isOnWay || now.x < 97) return;
      // Everybody at the bottom has a camera out. They have seen it done well, too.
      isOnWay = false;
      host.mixer.cue(isFast ? 'laugh' : 'applause');
    },
    leave: sign.down,
  });
}
