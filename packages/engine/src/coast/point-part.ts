/**
 * The point: the ruin of the baths in its bowl, the rock with the tunnel, and the rocks in the sea.
 * One buffer of painted faces, the water, and a room for the tunnel.
 */

import { BufferAttribute, BufferGeometry, Mesh, type Object3D, type Scene } from 'three';

import { Steel, type Point } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createMirror } from '../sights/mirror.js';
import { createGulls, type Flight } from '../sights/gulls.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import { BATHS, RUIN_POOLS, SEA_ROCKS, TUNNEL, VIEWER, isIn, type Box } from './coast-plan.js';
import { buildCliffHouse, cliffFloor } from './cliff-house.js';
import { buildHeadland, isInTunnel, rockY, tunnelRoom } from './headland.js';
import { bench, eyepiece } from './lookout.js';
import { block, boulder } from './masonry.js';
import { buildMileRock } from './mile-rock.js';
import { TANKS, isTank } from './baths-plan.js';
import { oldBaths } from './old-baths.js';
import { createObscura } from './obscura.js';
import { blend, chance, mix, smooth, type CoastPart } from './part.js';
import { deadTree } from './cypress.js';
import { pathDown } from './trail.js';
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
      steel.of(coastCode(COAST_SURFACE.rock), () => {
        boulder(steel, at, wide, tall + 1, hex, n * 31 + k * 5, 0.9);
      });
    }
    // Cormorants stand along the top with their backs to the wind, and gulls among them.
    if (n > 4) return;
    for (let k = 0; k < 16; k += 1) {
      const [a, off] = [k * 2.4 + n, 0.08 + 0.3 * chance(n * 9 + k)];
      const [bx, bz] = [x + Math.cos(a) * rx * off, z + Math.sin(a) * rz * off];
      const y = high * (1 - off * 0.55);
      const isGull = k % 3 === 0;
      steel.bar([bx, y - 0.6, bz], [bx + 0.12, y + (isGull ? 0.4 : 0.75), bz], isGull ? 0.34 : 0.28, isGull ? 0xf2f2ea : 0x23262a, 4); // prettier-ignore
    }
  });
}

const GULLS_AT = Object.freeze({ x: -8411, y: 0, z: -86 });
/** Round the rocks, and some over the pools. */
function birds(): Flight[] {
  const out: Flight[] = [];
  const fly = (x: number, y: number, z: number, r: number, turn: number): void => {
    out.push({ x: x - GULLS_AT.x, y, z: z - GULLS_AT.z, r, mps: 8, turn });
  };
  SEA_ROCKS.slice(0, 5).forEach(({ x, z, high }, n) => {
    for (let k = 0; k < 2; k += 1) fly(x, high + 5 + k * 4, z, 16 + k * 9, k * 2 + n);
  });
  for (let k = 0; k < 4; k += 1) fly(-8345 + k * 9, 11 + k * 3, -100 - k * 14, 14 + k * 5, k * 1.9);
  return out;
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

/** The ways down into the bowl. */
const WAYS: readonly (readonly Point[])[] = Object.freeze([
  [[-8253, 0, -33], [-8243, 0, -51], [-8225, 0, -65], [-8207, 0, -79], [-8202, 0, -104], [-8215, 0, -139], [-8242, 0, -161], [-8272, 0, -183], [-8287, 0, -188]],
  [[-8172, 0, -196], [-8203, 0, -180], [-8234, 0, -159]],
]); // prettier-ignore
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
    const r = 0.5 + chance(n + 7) * 1.1;
    const ink = blend(0x55652f, 0x8a8148, chance(n + 11));
    steel.of(coastCode(COAST_SURFACE.scrub, chance(n + 17)), () => {
      boulder(steel, [x, y - 0.3, z], r, r * 0.65 + 0.3, ink, n * 13);
    });
  }
}

export function* pointPart(host: WorldHost, scene: Scene): Building<CoastPart> {
  const groundAt = (x: number, z: number): number => host.groundAt(x, z);
  const steel = new Steel(POINT_ORIGIN);
  const cliffs = new Steel(POINT_ORIGIN);
  const solids: Blocker[] = [...buildHeadland(cliffs)];
  yield;
  seaRocks(cliffs);
  buildMileRock(steel);
  yield;
  solids.push(...buildCliffHouse(steel));
  yield* pathDown(steel, groundAt, WAYS);
  scrub(steel, groundAt);
  const at = groundAt(VIEWER.x, VIEWER.z);
  eyepiece(steel, VIEWER.x, at, VIEWER.z, VIEWER.headingRad, 0xc9973a);
  steel.of(coastCode(COAST_SURFACE.concrete), () => {
    block(steel, [VIEWER.x - 0.5, at - 0.6, VIEWER.z - 0.5], [VIEWER.x + 0.5, at + 0.06, VIEWER.z + 0.5], 0xa8a294); // prettier-ignore
  });
  solids.push(
    { minX: VIEWER.x - 0.2, maxX: VIEWER.x + 0.2, minZ: VIEWER.z - 0.2, maxZ: VIEWER.z + 0.2, maxY: at + 1.5 },
    bench(steel, VIEWER.x + 3.4, groundAt(VIEWER.x + 3.4, VIEWER.z + 2), VIEWER.z + 2, VIEWER.headingRad),
  ); // prettier-ignore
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
  const slope = stand(new Mesh(rockWork.geometry, paint));
  slope.name = 'coast-slope';
  yield;
  const rock = stand(new Mesh(cliffs.build().geometry, paint));
  rock.name = 'coast-rock';
  yield;
  const ruin = stand(new Mesh(old.build().geometry, paint));
  ruin.name = 'coast-ruin';
  yield;
  const mirror = createMirror(host, 'coast-water', waterOf(RUIN_POOLS, POINT_ORIGIN, 0.92), BATHS.waterY); // prettier-ignore
  stand(mirror.mesh);
  const waters = [mirror.mesh.geometry, waterOf(TANKS, POINT_ORIGIN, 0.92)] as const;
  const baths = yield* oldBaths(host, POINT_ORIGIN, groundAt(VIEWER.x, VIEWER.z), (x, z) => {
    mirror.ring(x, z);
  });
  // The house and the scrub on the slope are too high up to be in the water.
  const seen: Object3D[] = [rock, ruin];
  const obscura = createObscura(host);
  const gulls = createGulls(host, 'coast-gulls', GULLS_AT, birds());
  const withRuin = [...solids, ...ruinSolids];
  const withBaths = [...solids, ...baths.solids];
  let glow = 0;
  const tunnel = tunnelRoom();
  let isInside = false;
  let isShownNow = false;
  let isRuin = true;
  return {
    meshes: [slope, rock, ruin, mirror.mesh, gulls.mesh, ...baths.meshes, ...obscura.meshes],
    get inSeat() {
      return baths.inSeat;
    },
    get solids() {
      return isRuin ? withRuin : withBaths;
    },
    get room() {
      return isInside ? tunnel : obscura.isIn ? obscura.room : null;
    },
    step(now): void {
      isInside = now.onFoot && isInTunnel(now.x, now.z) && now.y < TUNNEL.floorY + 2.5;
      obscura.step(now);
      gulls.mesh.visible = isShownNow && !baths.isIn;
      if (gulls.mesh.visible) gulls.step(now);
      baths.step(now, isInside);
      if (baths.isUp === isRuin) {
        isRuin = !baths.isUp;
        ruin.visible = isShownNow && isRuin;
        mirror.mesh.geometry = waters[isRuin ? 0 : 1];
      }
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
      const floor = isRuin ? (lostStairs(x, z) ?? ruinFloor(x, z)) : baths.floorAt(x, z);
      if (floor === null) return null;
      const ground = groundAt(x, z);
      return ground > floor ? null : floor;
    },
    surfaceAt(x, z): LandSurface | null {
      if (rockY(x, z) !== null) return 'yard';
      if (cliffFloor(x, z) !== null) return 'pavement';
      if (!isRuin) {
        const floor = baths.floorAt(x, z);
        if (floor === null) return null;
        return isTank(x, z) && floor < BATHS.waterY - 0.3 ? 'sea' : 'pavement';
      }
      if (ruinFloor(x, z) === null) return null;
      return RUIN_POOLS.some((pool) => isIn(pool, x, z)) &&
        (ruinFloor(x, z) ?? 9) < BATHS.waterY - 0.3
        ? 'sea'
        : 'pavement';
    },
    offer: (now) => baths.offer(now),
    leave(): void {
      baths.leave();
    },
    setShown(isShown): void {
      slope.visible = rock.visible = isShown;
      ruin.visible = isShown && isRuin;
      isShownNow = isShown;
      gulls.mesh.visible = isShown;
      baths.setShown(isShown);
      mirror.mesh.visible = isShown;
      if (!isShown) obscura.leave();
    },
    dispose(): void {
      mirror.dispose();
      for (const water of waters) water.dispose();
      obscura.dispose();
    },
  };
}
