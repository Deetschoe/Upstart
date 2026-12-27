/**
 * Water and dust: the column out of a broken hydrant, what falls back out of it, the wet street
 * round it, and the puff of dust where something is knocked off its bolts.
 *
 * One mesh and one draw for all of it, on the material tyre smoke has, and none while there is
 * nothing to see. The puddles come first in the buffer, so the water is blended over them.
 * Everything is allocated once.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  Vector3,
  type PerspectiveCamera,
} from 'three';

import { clamp, lerp } from '../core/math.js';
import {
  DRY_S,
  JET_S,
  jetHeightM,
  jetPressure,
  jetSpeedMps,
  puddleM,
  wetness,
} from '../gameplay/hydrant.js';
import type { WorldHost } from '../runtime/world-layer.js';

const JETS = 3;
/** The wet patch: rings of a disc laid over the street, longer down the hill. */
const PUDDLE_RIM = 18;
/** Close together, so that it lies in the gutter and on the pavement, not across the kerb. */
const PUDDLE_RINGS = [0.15, 0.3, 0.45, 0.6, 0.76, 0.93, 1] as const;
const SHEEN_RINGS = 4;
const PUDDLE_VERTICES = 1 + PUDDLE_RIM * PUDDLE_RINGS.length;
const PUDDLE_LIFT_M = 0.05;
const PUDDLE_EVERY_S = 0.4;
/** The column: two ribbons that face the camera, a wide thin one round a narrow bright one. */
const RIBBON_STEPS = 9;
const RIBBON_VERTICES = (RIBBON_STEPS + 1) * 3;
const RIBBONS = 2;
const DROPS = 300;
const PUFFS = 64;
const RIM = 7;
const PUFF_VERTICES = RIM + 1;
const GRAVITY = 9.81;
/** Directions round a hydrant in which the way to the next wall is known. */
const WAYS = 16;
const FAR_M = 6;

const PUDDLES_AT = 0;
const RIBBONS_AT = JETS * PUDDLE_VERTICES;
const PUFFS_AT = RIBBONS_AT + JETS * RIBBONS * RIBBON_VERTICES;
const DROPS_AT = PUFFS_AT + PUFFS * PUFF_VERTICES;
const VERTICES = DROPS_AT + DROPS * 4;

interface Jet {
  readonly at: Vector3;
  ageS: number;
  isOn: boolean;
  owed: number;
  mistS: number;
  puddleS: number;
  downX: number;
  downZ: number;
  /** How far water may go each way before there is a wall. */
  readonly clearM: Float32Array;
}
interface Drop {
  readonly at: Vector3;
  readonly speed: Vector3;
  size: number;
  floorY: number;
  jet: Jet | null;
}
interface Puff {
  readonly at: Vector3;
  readonly drift: Vector3;
  ageS: number;
  lifeS: number;
  fromM: number;
  toM: number;
  alpha: number;
  falls: number;
}

export interface StreetSpray {
  /** A hydrant comes off here. The longest running one stops where there is no room for another. */
  gush(x: number, y: number, z: number): void;
  /** Dust, `size` 1 for a litter bin, in a colour. */
  dust(at: Vector3, size: number, r: number, g: number, b: number, vx?: number, vz?: number): void;
  update(deltaS: number, camera: PerspectiveCamera): void;
  /** How hard the nearest running one is going, and where, for the sound of it. */
  nearest(
    x: number,
    z: number,
  ): { readonly x: number; readonly z: number; readonly pressure: number } | null;
  clear(): void;
  dispose(): void;
}

function indices(): number[] {
  const out: number[] = [];
  for (let jet = 0; jet < JETS; jet += 1) {
    const centre = PUDDLES_AT + jet * PUDDLE_VERTICES;
    for (let side = 0; side < PUDDLE_RIM; side += 1) {
      const next = (side + 1) % PUDDLE_RIM;
      out.push(centre, centre + 1 + side, centre + 1 + next);
      for (let ring = 1; ring < PUDDLE_RINGS.length; ring += 1) {
        const inner = centre + 1 + (ring - 1) * PUDDLE_RIM;
        const outer = inner + PUDDLE_RIM;
        out.push(
          inner + side,
          outer + side,
          outer + next,
          inner + side,
          outer + next,
          inner + next,
        );
      }
    }
  }
  for (let ribbon = 0; ribbon < JETS * RIBBONS; ribbon += 1) {
    const first = RIBBONS_AT + ribbon * RIBBON_VERTICES;
    for (let row = 0; row < RIBBON_STEPS; row += 1) {
      for (const side of [0, 1]) {
        const a = first + row * 3 + side;
        out.push(a, a + 1, a + 4, a, a + 4, a + 3);
      }
    }
  }
  for (let puff = 0; puff < PUFFS; puff += 1) {
    const centre = PUFFS_AT + puff * PUFF_VERTICES;
    for (let rim = 0; rim < RIM; rim += 1) {
      out.push(centre, centre + 1 + rim, centre + 1 + ((rim + 1) % RIM));
    }
  }
  for (let drop = 0; drop < DROPS; drop += 1) {
    const a = DROPS_AT + drop * 4;
    out.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  return out;
}

export function createStreetSpray(
  host: Pick<WorldHost, 'budget' | 'materials' | 'groundAt' | 'streetAt' | 'wheelAt'>,
  rng: () => number,
): StreetSpray {
  const positions = new Float32Array(VERTICES * 3);
  const colours = new Float32Array(VERTICES * 4);
  const normals = new Float32Array(VERTICES * 3);
  for (let vertex = 0; vertex < VERTICES; vertex += 1) {
    // Lit as the road is, so it dims with the evening by itself.
    normals[vertex * 3 + 1] = 1;
    const isPuddle = vertex < RIBBONS_AT;
    // Standing water in the middle has the sky in it; the edge is only wet, so darker.
    const inPuddle = vertex % PUDDLE_VERTICES;
    const isSheen = isPuddle && inPuddle <= PUDDLE_RIM * SHEEN_RINGS;
    colours[vertex * 4] = isSheen ? 0.2 : isPuddle ? 0.03 : 0.86;
    colours[vertex * 4 + 1] = isSheen ? 0.31 : isPuddle ? 0.04 : 0.93;
    colours[vertex * 4 + 2] = isSheen ? 0.42 : isPuddle ? 0.055 : 0.98;
  }
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const colour = new BufferAttribute(colours, 4).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', colour);
  geometry.setIndex(indices());
  const mesh = new Mesh(geometry, host.materials.get('tyre-smoke'));
  mesh.name = 'street-spray';
  mesh.frustumCulled = false;
  mesh.visible = false;
  host.budget.addMergedStatic('street-spray', mesh, 'water from broken hydrants, and dust');

  const jets: Jet[] = Array.from({ length: JETS }, () => ({
    at: new Vector3(),
    ageS: 0,
    isOn: false,
    owed: 0,
    mistS: 0,
    puddleS: 0,
    downX: 0,
    downZ: 0,
    clearM: new Float32Array(WAYS),
  }));
  const drops: Drop[] = Array.from({ length: DROPS }, () => ({
    at: new Vector3(),
    speed: new Vector3(),
    size: 0,
    floorY: 0,
    jet: null,
  }));
  const puffs: Puff[] = Array.from({ length: PUFFS }, () => ({
    at: new Vector3(),
    drift: new Vector3(),
    ageS: 1,
    lifeS: 0,
    fromM: 0,
    toM: 0,
    alpha: 0,
    falls: 0,
  }));
  let nextDrop = 0;
  let nextPuff = 0;
  const right = new Vector3();
  const up = new Vector3();
  const eye = new Vector3();
  const side = new Vector3();
  const look = new Vector3();
  const heard = { x: 0, z: 0, pressure: 0 };

  const surfaceAt = (x: number, z: number): number => host.wheelAt?.(x, z) ?? host.streetAt(x, z);

  function clearWay(jet: Jet, x: number, z: number): number {
    const turn = Math.atan2(x - jet.at.x, z - jet.at.z) / (Math.PI * 2);
    return jet.clearM[Math.floor((turn + 1) * WAYS + 0.5) % WAYS]!;
  }

  function puff(
    x: number,
    y: number,
    z: number,
    fromM: number,
    toM: number,
    lifeS: number,
    alpha: number,
    falls: number,
    r: number,
    g: number,
    b: number,
  ): Puff {
    const index = nextPuff;
    const one = puffs[index]!;
    nextPuff = (nextPuff + 1) % PUFFS;
    one.at.set(x, y, z);
    one.drift.set((rng() - 0.5) * 1.2, 0, (rng() - 0.5) * 1.2);
    one.ageS = 0;
    one.lifeS = lifeS;
    one.fromM = fromM;
    one.toM = toM;
    one.alpha = alpha;
    one.falls = falls;
    for (let i = 0; i < PUFF_VERTICES; i += 1) {
      colour.setXYZ(PUFFS_AT + index * PUFF_VERTICES + i, r, g, b);
    }
    return one;
  }

  function drip(jet: Jet, pressure: number): void {
    const drop = drops[nextDrop]!;
    nextDrop = (nextDrop + 1) % DROPS;
    const out = rng() * Math.PI * 2;
    const wide = 0.25 + rng() * 1.15;
    drop.jet = jet;
    drop.at.copy(jet.at);
    drop.at.y += 0.1;
    drop.speed.set(
      Math.sin(out) * wide,
      jetSpeedMps(pressure) * (0.8 + rng() * 0.22),
      Math.cos(out) * wide,
    );
    drop.size = 0.014 + rng() * 0.022;
    drop.floorY = jet.at.y;
    // Part of the way up already, so that they do not leave in rows.
    const s = rng() * 0.03;
    drop.at.addScaledVector(drop.speed, s);
  }

  function runJet(jet: Jet, s: number): void {
    const pressure = jetPressure(jet.ageS);
    if (pressure <= 0) return;
    jet.owed += 125 * s * Math.min(1, 0.25 + pressure);
    for (; jet.owed >= 1; jet.owed -= 1) drip(jet, pressure);
    jet.mistS -= s;
    if (jet.mistS > 0) return;
    jet.mistS = 0.085;
    const high = jetHeightM(pressure);
    const out = rng() * Math.PI * 2;
    if (rng() < 0.55) {
      // Off the top, coming down as a veil.
      const far = rng() * 0.5;
      const y = jet.at.y + high * (0.72 + rng() * 0.26);
      const one = puff(
        jet.at.x + Math.sin(out) * far,
        y,
        jet.at.z + Math.cos(out) * far,
        0.35,
        1.5,
        1.5,
        0.34,
        3.2,
        0.9,
        0.95,
        0.98,
      );
      one.drift.set(Math.sin(out) * 0.8, 0.8, Math.cos(out) * 0.8);
    } else {
      // Where it lands.
      const far = Math.min(
        clearWay(jet, jet.at.x + Math.sin(out), jet.at.z + Math.cos(out)),
        0.5 + rng() * 1.9,
      );
      const x = jet.at.x + Math.sin(out) * far;
      const z = jet.at.z + Math.cos(out) * far;
      const one = puff(x, surfaceAt(x, z) + 0.12, z, 0.18, 0.75, 0.7, 0.42, 0, 0.88, 0.94, 0.97);
      one.drift.y = 0.5;
    }
  }

  function layPuddle(jet: Jet, index: number): void {
    const first = PUDDLES_AT + index * PUDDLE_VERTICES;
    const wide = puddleM(jet.ageS);
    const alpha = 0.72 * wetness(jet.ageS);
    position.setXYZ(first, jet.at.x, surfaceAt(jet.at.x, jet.at.z) + PUDDLE_LIFT_M, jet.at.z);
    colour.setW(first, alpha);
    PUDDLE_RINGS.forEach((share, ring) => {
      for (let i = 0; i < PUDDLE_RIM; i += 1) {
        const turn = (i / PUDDLE_RIM) * Math.PI * 2;
        const sin = Math.sin(turn);
        const cos = Math.cos(turn);
        // It runs away downhill, and has no even edge.
        const down = Math.max(0, sin * jet.downX + cos * jet.downZ);
        const edge = 1 + 0.17 * Math.sin(turn * 3 + jet.at.x) + 0.1 * Math.sin(turn * 5 + jet.at.z);
        const far = Math.min(
          wide * edge * (0.8 + down * 9) * share,
          clearWay(jet, jet.at.x + sin, jet.at.z + cos) + (down > 0.02 ? 5 : 0),
        );
        const x = jet.at.x + sin * far;
        const z = jet.at.z + cos * far;
        const vertex = first + 1 + ring * PUDDLE_RIM + i;
        position.setXYZ(vertex, x, surfaceAt(x, z) + PUDDLE_LIFT_M, z);
        colour.setW(
          vertex,
          ring === PUDDLE_RINGS.length - 1 ? 0 : alpha * (ring < SHEEN_RINGS ? 0.85 : 1),
        );
      }
    });
  }

  function hideRange(first: number, count: number): void {
    for (let vertex = first; vertex < first + count; vertex += 1) {
      position.setXYZ(vertex, 0, 0, 0);
      colour.setW(vertex, 0);
    }
  }

  function drawColumn(jet: Jet, index: number): void {
    const pressure = jetPressure(jet.ageS);
    const high = jetHeightM(pressure);
    look.set(jet.at.x - eye.x, 0, jet.at.z - eye.z).normalize();
    for (let ribbon = 0; ribbon < RIBBONS; ribbon += 1) {
      const first = RIBBONS_AT + (index * RIBBONS + ribbon) * RIBBON_VERTICES;
      const isCore = ribbon === 1;
      for (let row = 0; row <= RIBBON_STEPS; row += 1) {
        const t = row / RIBBON_STEPS;
        // Slower towards the top, so there is more of it there.
        const y = jet.at.y + 0.04 + high * (isCore ? 0.82 : 0.98) * t;
        const swell = 0.14 + 0.5 * t * t + 0.07 * Math.sin(jet.ageS * 21 - t * 13 + ribbon * 2);
        const wide = swell * (isCore ? 0.62 : 1.45) * (0.45 + 0.55 * Math.min(1, pressure));
        const lean = 0.09 * t * Math.sin(jet.ageS * 7 - t * 6 + index);
        const x = jet.at.x + lean;
        const z = jet.at.z + lean * 0.6;
        const alpha =
          (isCore ? 0.92 : 0.5) * (1 - Math.pow(t, isCore ? 2.4 : 1.7)) * Math.min(1, pressure * 3);
        const vertex = first + row * 3;
        position.setXYZ(vertex, x + look.z * wide, y, z - look.x * wide);
        position.setXYZ(vertex + 1, x, y, z);
        position.setXYZ(vertex + 2, x - look.z * wide, y, z + look.x * wide);
        colour.setW(vertex, 0);
        colour.setW(vertex + 1, alpha);
        colour.setW(vertex + 2, 0);
      }
    }
  }

  function moveDrops(s: number): void {
    for (let index = 0; index < DROPS; index += 1) {
      const drop = drops[index]!;
      const first = DROPS_AT + index * 4;
      const { jet, at, speed } = drop;
      if (jet === null) continue;
      speed.y -= GRAVITY * s;
      at.addScaledVector(speed, s);
      const dx = at.x - jet.at.x;
      const dz = at.z - jet.at.z;
      if (Math.hypot(dx, dz) > clearWay(jet, at.x, at.z)) {
        // Runs down the wall it met.
        at.x -= speed.x * s;
        at.z -= speed.z * s;
        speed.x = 0;
        speed.z = 0;
      }
      if (speed.y < 0 && at.y < drop.floorY + 0.5) {
        drop.floorY = surfaceAt(at.x, at.z);
        if (at.y < drop.floorY) {
          drop.jet = null;
          hideRange(first, 4);
          continue;
        }
      }
      // A streak as long as it is fast, turned to the camera.
      look.subVectors(at, eye);
      side.crossVectors(speed, look).normalize().multiplyScalar(drop.size);
      const long = 0.032;
      const tx = speed.x * long;
      const ty = speed.y * long;
      const tz = speed.z * long;
      position.setXYZ(first, at.x - side.x, at.y - side.y, at.z - side.z);
      position.setXYZ(first + 1, at.x + side.x, at.y + side.y, at.z + side.z);
      position.setXYZ(first + 2, at.x - tx + side.x * 0.4, at.y - ty, at.z - tz + side.z * 0.4);
      position.setXYZ(first + 3, at.x - tx - side.x * 0.4, at.y - ty, at.z - tz - side.z * 0.4);
      colour.setW(first, 0.85);
      colour.setW(first + 1, 0.85);
      colour.setW(first + 2, 0.12);
      colour.setW(first + 3, 0.12);
    }
  }

  function movePuffs(s: number): boolean {
    let any = false;
    for (let index = 0; index < PUFFS; index += 1) {
      const one = puffs[index]!;
      const base = PUFFS_AT + index * PUFF_VERTICES;
      if (one.lifeS === 0) continue;
      one.ageS += s;
      const done = one.ageS / one.lifeS;
      if (done >= 1) {
        one.lifeS = 0;
        hideRange(base, PUFF_VERTICES);
        continue;
      }
      any = true;
      const drag = Math.exp(-s * 1.6);
      one.drift.x *= drag;
      one.drift.z *= drag;
      one.drift.y -= one.falls * s;
      one.at.addScaledVector(one.drift, s);
      const radius = lerp(one.fromM, one.toM, Math.sqrt(done));
      const alpha = one.alpha * Math.min(1, one.ageS * 14) * (1 - done);
      position.setXYZ(base, one.at.x, one.at.y, one.at.z);
      colour.setW(base, alpha);
      for (let rim = 0; rim < RIM; rim += 1) {
        const angle = (rim / RIM) * Math.PI * 2 + index;
        const c = Math.cos(angle) * radius;
        const v = Math.sin(angle) * radius;
        position.setXYZ(
          base + 1 + rim,
          one.at.x + right.x * c + up.x * v,
          one.at.y + right.y * c + up.y * v,
          one.at.z + right.z * c + up.z * v,
        );
        colour.setW(base + 1 + rim, 0);
      }
    }
    return any;
  }

  return {
    gush(x, y, z): void {
      let jet = jets[0]!;
      for (const one of jets) {
        if (!one.isOn) {
          jet = one;
          break;
        }
        if (one.ageS > jet.ageS) jet = one;
      }
      jet.at.set(x, y, z);
      jet.ageS = 0;
      jet.isOn = true;
      jet.owed = 0;
      jet.mistS = 0;
      jet.puddleS = 0;
      jet.downX = -(surfaceAt(x + 2, z) - surfaceAt(x - 2, z)) / 4;
      jet.downZ = -(surfaceAt(x, z + 2) - surfaceAt(x, z - 2)) / 4;
      for (let way = 0; way < WAYS; way += 1) {
        const turn = (way / WAYS) * Math.PI * 2;
        let far = 0.5;
        while (far < FAR_M) {
          const wx = x + Math.sin(turn) * far;
          const wz = z + Math.cos(turn) * far;
          if (host.groundAt(wx, wz) > surfaceAt(wx, wz) + 1.4) break;
          far += 0.4;
        }
        jet.clearM[way] = Math.max(0.2, far - 0.4);
      }
    },
    dust(at, size, r, g, b, vx = 0, vz = 0): void {
      const count = Math.min(9, Math.ceil(3 * size) + 1);
      for (let i = 0; i < count; i += 1) {
        const one = puff(
          at.x + (rng() - 0.5) * size * 0.7,
          at.y + 0.15 + rng() * 0.25,
          at.z + (rng() - 0.5) * size * 0.7,
          0.16,
          0.5 + 0.55 * size,
          0.7 + rng() * 0.6,
          0.5,
          -0.25,
          r,
          g,
          b,
        );
        one.drift.x += vx * 0.22 + (rng() - 0.5) * 1.5;
        one.drift.y = 0.3 + rng() * 0.8;
        one.drift.z += vz * 0.22 + (rng() - 0.5) * 1.5;
      }
    },
    update(deltaS, camera): void {
      const s = clamp(deltaS, 0, 0.05);
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      eye.setFromMatrixPosition(camera.matrixWorld);
      let any = false;
      for (let index = 0; index < JETS; index += 1) {
        const jet = jets[index]!;
        if (!jet.isOn) continue;
        jet.ageS += s;
        if (jet.ageS > DRY_S) {
          jet.isOn = false;
          hideRange(PUDDLES_AT + index * PUDDLE_VERTICES, PUDDLE_VERTICES);
          continue;
        }
        any = true;
        jet.puddleS -= s;
        if (jet.puddleS <= 0) {
          jet.puddleS = PUDDLE_EVERY_S;
          layPuddle(jet, index);
        }
        if (jet.ageS < JET_S) {
          runJet(jet, s);
          drawColumn(jet, index);
        } else {
          hideRange(RIBBONS_AT + index * RIBBONS * RIBBON_VERTICES, RIBBONS * RIBBON_VERTICES);
        }
      }
      any = movePuffs(s) || any;
      if (any) moveDrops(s);
      mesh.visible = any;
      if (!any) return;
      position.needsUpdate = true;
      colour.needsUpdate = true;
    },
    nearest(x, z) {
      let least = Infinity;
      for (const jet of jets) {
        if (!jet.isOn || jet.ageS >= JET_S) continue;
        const away = Math.hypot(jet.at.x - x, jet.at.z - z);
        if (away >= least) continue;
        least = away;
        heard.x = jet.at.x;
        heard.z = jet.at.z;
        heard.pressure = jetPressure(jet.ageS);
      }
      return least < Infinity ? heard : null;
    },
    clear(): void {
      for (const jet of jets) jet.isOn = false;
      for (const drop of drops) drop.jet = null;
      for (const one of puffs) one.lifeS = 0;
      hideRange(0, VERTICES);
      mesh.visible = false;
    },
    dispose(): void {
      host.budget.remove('street-spray');
      geometry.dispose();
    },
  };
}
