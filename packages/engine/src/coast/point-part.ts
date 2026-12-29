/**
 * The point: the ruin of the baths in its bowl, the rock with the tunnel, and the rocks in the sea.
 * One buffer of painted faces, the water, and a room for the tunnel.
 */

import { BufferAttribute, BufferGeometry, Mesh, type Object3D, type Scene } from 'three';

import { Steel, type Point } from '../bridge/steel.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createMirror } from '../sights/mirror.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import { BATHS, RUIN_POOLS, SEA_ROCKS, TUNNEL, VIEWER, isIn, type Box } from './coast-plan.js';
import { buildCliffHouse, cliffFloor } from './cliff-house.js';
import { buildHeadland, isInTunnel, rockY, tunnelRoom } from './headland.js';
import { boulder } from './masonry.js';
import { buildMileRock } from './mile-rock.js';
import { createObscura } from './obscura.js';
import { blend, chance, mix, shade, smooth, type CoastPart } from './part.js';
import { buildRuin, lostStairs, ruinFloor } from './ruin.js';

export const POINT_ORIGIN: Point = Object.freeze([-8330, 0, -130]);
const STONE = 0x6f6353;
const LIME = 0xe6e2d4;

/** A rock in the open sea, with ledges for birds, whiter the more of them sit on it. */
function seaRocks(steel: Steel): void {
  SEA_ROCKS.forEach(({ x, z, rx, rz, high, white }, n) => {
    const r = Math.max(rx, rz);
    const count = r > 18 ? 5 : r > 11 ? 4 : 3;
    for (let k = 0; k < count; k += 1) {
      const turn = (k / count) * Math.PI * 2 + n;
      const off = k === 0 ? 0 : 0.46;
      const tall = high * (k === 0 ? 1 : 0.35 + 0.4 * chance(n * 7 + k));
      const at: Point = [x + Math.cos(turn) * rx * off, -1, z + Math.sin(turn) * rz * off];
      const wide = Math.min(rx, rz) * (k === 0 ? 0.92 : 0.62);
      const hex = blend(STONE, LIME, white * (k === 0 ? 0.75 : 0.25));
      boulder(steel, at, wide, tall + 1, hex, n * 31 + k * 5, 0.9);
    }
  });
}

/** The sheets of still water, seen from above. `share` of the mirror is in the colour. */
export function waterOf(pools: readonly Box[], origin: Point, clear: number): BufferGeometry {
  const at: number[] = [];
  const ink: number[] = [];
  const index: number[] = [];
  for (const { x0, z0, x1, z1 } of pools) {
    const first = at.length / 3;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as const) {
      at.push(x - origin[0], BATHS.waterY - origin[1], z - origin[2]);
      ink.push(clear, clear, clear);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  } // prettier-ignore
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(ink), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(at.map((_, n) => (n % 3 === 1 ? 1 : 0))), 3)); // prettier-ignore
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Timber let into the slope where the way down is steep, a post and a rope beside it. */
const WAYS: readonly (readonly Point[])[] = Object.freeze([
  [[-8253, 0, -33], [-8243, 0, -51], [-8225, 0, -65], [-8207, 0, -79], [-8202, 0, -104], [-8215, 0, -139], [-8242, 0, -161], [-8272, 0, -183], [-8287, 0, -188]],
  [[-8172, 0, -196], [-8203, 0, -180], [-8234, 0, -159]],
]); // prettier-ignore
const TIMBER = 0x7b6a52;
const TREAD = 0xa5875a;
function* pathDown(steel: Steel, groundAt: (x: number, z: number) => number): Building<void> {
  for (const way of WAYS) {
    for (let n = 1; n < way.length; n += 1) {
      const [a, b] = [way[n - 1]!, way[n]!];
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const [ux, uz] = [(b[0] - a[0]) / long, (b[2] - a[2]) / long];
      let rope: Point | null = null;
      for (let s = 0; s < long; s += 1.4) {
        const [x, z] = [a[0] + ux * s, a[2] + uz * s];
        const y = groundAt(x, z);
        const [px, pz] = [-uz * 1.35, ux * 1.35];
        const [l, r] = [groundAt(x + px, z + pz), groundAt(x - px, z - pz)];
        const ahead = groundAt(x + ux * 1.4, z + uz * 1.4);
        const isSteep = Math.abs(ahead - y) > 0.2;
        if (isSteep) {
          // One beam across, and the earth it holds.
          steel.bar([x + px, l + 0.03, z + pz], [x - px, r + 0.03, z - pz], 0.2, shade(TIMBER, 0.8 + chance(s + n) * 0.4), 4); // prettier-ignore
          const [ex, ez] = [ux * 1.3, uz * 1.3];
          const [fl, fr] = [groundAt(x + px + ex, z + pz + ez), groundAt(x - px + ex, z - pz + ez)];
          steel.quad([x + px, l + 0.06, z + pz], [x + px + ex, fl + 0.06, z + pz + ez], [x - px + ex, fr + 0.06, z - pz + ez], [x - px, r + 0.06, z - pz], shade(TREAD, 0.9 + chance(s * 3) * 0.2)); // prettier-ignore
        }
        if (Math.round(s / 1.4) % 3 !== 0) continue;
        const [qx, qz] = [x - px * 1.25, z - pz * 1.25];
        const foot = groundAt(qx, qz);
        steel.bar([qx, foot - 0.2, qz], [qx, foot + 1.05, qz], 0.13, TIMBER, 4);
        const top: Point = [qx, foot + 0.98, qz];
        if (rope !== null) {
          const mid: Point = [(rope[0] + top[0]) / 2, (rope[1] + top[1]) / 2 - 0.13, (rope[2] + top[2]) / 2]; // prettier-ignore
          steel.bar(rope, mid, 0.035, 0x8c8a80);
          steel.bar(mid, top, 0.035, 0x8c8a80);
        }
        rope = top;
      }
      yield;
    }
  }
}

/** Low scrub on the slopes of the bowl, and earth where nothing holds. */
function scrub(steel: Steel, groundAt: (x: number, z: number) => number): void {
  const isWay = (x: number, z: number): boolean =>
    WAYS.some((way) =>
      way.some((b, n) => {
        const a = way[n - 1];
        if (a === undefined) return false;
        const [ux, uz] = [b[0] - a[0], b[2] - a[2]];
        const t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz))); // prettier-ignore
        return Math.hypot(x - a[0] - ux * t, z - a[2] - uz * t) < 4.4;
      }),
    );
  for (let n = 0; n < 190; n += 1) {
    const [x, z] = [mix(-8286, -8206, chance(n + 0.5)), mix(-206, -62, chance(n + 60.5))];
    const y = groundAt(x, z);
    if (y < 5.4 || isWay(x, z) || Math.hypot(x - VIEWER.x, z - VIEWER.z) < 9) continue;
    const r = 0.9 + chance(n + 7) * 1.9;
    const ink = blend(0x55652f, 0x8a8148, chance(n + 11));
    boulder(steel, [x, y - 0.5, z], r, r * 0.75 + 0.3, ink, n * 13);
  }
}

/** A cypress the wind has killed, over the path. */
function deadTree(steel: Steel, [x, y, z]: Point): void {
  const grow = (
    from: Point,
    dir: Point,
    long: number,
    thick: number,
    left: number,
    seed: number,
  ): void => {
    // prettier-ignore
    const to: Point = [from[0] + dir[0] * long, from[1] + dir[1] * long, from[2] + dir[2] * long];
    steel.bar(from, to, thick, shade(0x8f8371, 0.85 + 0.3 * chance(seed)), thick > 0.12 ? 5 : 3);
    if (left === 0) return;
    const many = left > 2 ? 3 : 2;
    for (let n = 0; n < many; n += 1) {
      const turn = chance(seed + n * 3) * 6.3;
      // All of it leans away from the ocean.
      const next: Point = [dir[0] * 0.6 + Math.cos(turn) * 0.55 + 0.28, dir[1] * 0.55 + 0.3 * chance(seed + n), dir[2] * 0.6 + Math.sin(turn) * 0.55]; // prettier-ignore
      const by = Math.hypot(...next);
      grow(to, [next[0] / by, next[1] / by, next[2] / by], long * mix(0.6, 0.82, chance(seed + n * 7)), thick * 0.6, left - 1, seed * 1.7 + n * 5); // prettier-ignore
    }
  };
  grow([x, y - 0.3, z], [0.12, 0.98, 0.1], 2.6, 0.42, 4, 3);
}

export function* pointPart(host: WorldHost, scene: Scene): Building<CoastPart> {
  const groundAt = (x: number, z: number): number => host.groundAt(x, z);
  const steel = new Steel(POINT_ORIGIN);
  const solids: Blocker[] = [...buildHeadland(steel)];
  yield;
  seaRocks(steel);
  buildMileRock(steel);
  yield;
  solids.push(...buildCliffHouse(steel));
  yield* pathDown(steel, groundAt);
  scrub(steel, groundAt);
  deadTree(steel, [-8213, groundAt(-8213, -92), -92]);
  yield;
  const old = new Steel(POINT_ORIGIN);
  const ruinSolids = buildRuin(old);
  yield;
  const stand = (mesh: Mesh): Mesh => {
    mesh.position.set(...POINT_ORIGIN);
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    return mesh;
  };
  const paint = host.materials.get('landmarks');
  const rockWork = steel.build();
  const rock = stand(new Mesh(rockWork.geometry, paint));
  rock.name = 'coast-rock';
  yield;
  const ruin = stand(new Mesh(old.build().geometry, paint));
  ruin.name = 'coast-ruin';
  yield;
  const mirror = createMirror(host, 'coast-water', waterOf(RUIN_POOLS, POINT_ORIGIN, 0.92), BATHS.waterY); // prettier-ignore
  stand(mirror.mesh);
  const seen: Object3D[] = [rock, ruin];
  const obscura = createObscura(host);
  let glow = 0;
  const tunnel = tunnelRoom();
  let isInside = false;
  const isRuin = true;
  return {
    meshes: [rock, ruin, mirror.mesh, ...obscura.meshes],
    get solids() {
      return isRuin ? [...solids, ...ruinSolids] : solids;
    },
    get room() {
      return isInside ? tunnel : obscura.isIn ? obscura.room : null;
    },
    step(now): void {
      isInside = now.onFoot && isInTunnel(now.x, now.z) && now.y < TUNNEL.floorY + 2.5;
      obscura.step(now);
      mirror.mesh.visible = !obscura.isIn;
      if (!obscura.isIn) mirror.step(now.elapsedS, scene, seen);
      const lit = now.boost * smooth(0.15, 0.7, CITY_UNIFORMS.night.value);
      if (Math.abs(lit - glow) > 0.04) {
        glow = lit;
        rockWork.light(glow);
      }
    },
    floorAt(x, z, y): number | null {
      if (isInTunnel(x, z) && y < TUNNEL.floorY + 2.6) return TUNNEL.floorY;
      const top = rockY(x, z);
      if (top !== null) return top;
      const stone = cliffFloor(x, z);
      if (stone !== null) return Math.max(stone, groundAt(x, z));
      if (!isRuin) return null;
      const floor = lostStairs(x, z) ?? ruinFloor(x, z);
      if (floor === null) return null;
      const ground = groundAt(x, z);
      return ground > floor ? null : floor;
    },
    surfaceAt(x, z): LandSurface | null {
      if (rockY(x, z) !== null) return 'yard';
      if (cliffFloor(x, z) !== null) return 'pavement';
      if (!isRuin || ruinFloor(x, z) === null) return null;
      return RUIN_POOLS.some((pool) => isIn(pool, x, z)) &&
        (ruinFloor(x, z) ?? 9) < BATHS.waterY - 0.3
        ? 'sea'
        : 'pavement';
    },
    setShown(isShown): void {
      rock.visible = isShown;
      ruin.visible = isShown && isRuin;
      mirror.mesh.visible = isShown;
      if (!isShown) obscura.leave();
    },
    dispose(): void {
      mirror.dispose();
      obscura.dispose();
    },
  };
}
