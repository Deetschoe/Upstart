/**
 * What a tyre leaves when it is turning faster, or going another way, than the road under it:
 * smoke in the air and rubber on the ground.
 *
 * One mesh and one draw for both, and none while there is nothing to see. The marks come first
 * in the buffer, so the smoke is blended over them. Everything is allocated once.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  Vector3,
  type Material,
  type Object3D,
  type PerspectiveCamera,
} from 'three';

import { clamp, lerp } from '../core/math.js';
import type { SceneBudget } from '../render/scene-budget.js';

/** The car whose tyres are working, for one frame. */
export interface TyreSource {
  readonly root: Object3D;
  /** The driven axle, in the car's own metres. */
  readonly rearZ: number;
  readonly halfTrackM: number;
  /** `0`–`1`: how hard the tyres are spinning. */
  readonly spin: number;
  /** `0`–`1`: how far sideways they are being dragged. */
  readonly slide: number;
}

export interface TyreSmoke {
  /** `null` while nobody is driving a car. What is already in the air still drifts away. */
  update(deltaS: number, source: TyreSource | null, camera: PerspectiveCamera): void;
  /** Everything gone at once, for a change of world. */
  clear(): void;
  dispose(): void;
}

const PUFFS = 52;
const RIM = 8;
const PUFF_VERTICES = RIM + 1;
const PUFF_LIFE_S = 1.7;
const PUFFS_PER_S = 28;
const PUFF_FROM_M = 0.22;
const PUFF_TO_M = 1.35;
const PUFF_ALPHA = 0.62;
const SMOKE = 0.9;

const MARKS = 180;
const MARK_LIFE_S = 14;
const MARK_HALF_WIDTH_M = 0.1;
/** A new piece of mark this often along the ground. Shorter only draws the same line dearer. */
const MARK_STEP_M = 0.3;
/** The wheel has jumped rather than rolled: a car brought to the player, a change of car. */
const MARK_JUMP_M = 3;
const MARK_LIFT_M = 0.03;
const MARK_ALPHA = 0.55;
const RUBBER = 0.035;
/** Less slip than this and the tyre leaves nothing. */
const WORKING = 0.12;

const MARK_VERTICES = MARKS * 4;
const VERTICES = MARK_VERTICES + PUFFS * PUFF_VERTICES;

interface Puff {
  ageS: number;
  readonly at: Vector3;
  readonly drift: Vector3;
  strength: number;
}

interface Track {
  readonly last: Vector3;
  isDown: boolean;
}

function indices(): number[] {
  const out: number[] = [];
  for (let mark = 0; mark < MARKS; mark += 1) {
    const a = mark * 4;
    out.push(a, a + 2, a + 1, a, a + 3, a + 2);
  }
  for (let puff = 0; puff < PUFFS; puff += 1) {
    const centre = MARK_VERTICES + puff * PUFF_VERTICES;
    for (let rim = 0; rim < RIM; rim += 1) {
      out.push(centre, centre + 1 + rim, centre + 1 + ((rim + 1) % RIM));
    }
  }
  return out;
}

export function createTyreSmoke(
  budget: SceneBudget,
  material: Material,
  random: () => number = Math.random,
): TyreSmoke {
  const positions = new Float32Array(VERTICES * 3);
  const colours = new Float32Array(VERTICES * 4);
  const normals = new Float32Array(VERTICES * 3);
  for (let vertex = 0; vertex < VERTICES; vertex += 1) {
    // Lit as the road is, so it dims with the evening by itself.
    normals[vertex * 3 + 1] = 1;
    const shade = vertex < MARK_VERTICES ? RUBBER : SMOKE;
    colours[vertex * 4] = shade;
    colours[vertex * 4 + 1] = shade;
    colours[vertex * 4 + 2] = shade;
  }
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const colour = new BufferAttribute(colours, 4).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', colour);
  geometry.setIndex(indices());

  const mesh = new Mesh(geometry, material);
  mesh.name = 'tyre-smoke';
  mesh.frustumCulled = false;
  mesh.visible = false;
  budget.addMergedStatic('tyre-smoke', mesh, 'smoke and rubber behind the driven car');

  const puffs: Puff[] = Array.from({ length: PUFFS }, () => ({
    ageS: Infinity,
    at: new Vector3(),
    drift: new Vector3(),
    strength: 0,
  }));
  const markAgeS = new Float32Array(MARKS).fill(Infinity);
  const markStrength = new Float32Array(MARKS);
  const tracks: readonly Track[] = [
    { last: new Vector3(), isDown: false },
    { last: new Vector3(), isDown: false },
  ];
  let nextPuff = 0;
  let nextMark = 0;
  let owed = 0;
  const wheel = new Vector3();
  const across = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const ahead = new Vector3();

  function puffAt(source: TyreSource, strength: number): void {
    const puff = puffs[nextPuff];
    if (puff === undefined) return;
    nextPuff = (nextPuff + 1) % PUFFS;
    puff.ageS = 0;
    puff.strength = strength;
    puff.at.copy(wheel);
    puff.at.x += (random() - 0.5) * 0.25;
    puff.at.y += PUFF_FROM_M * 0.7;
    puff.at.z += (random() - 0.5) * 0.25;
    // Off the back of the tyre, as the tread throws it, and then up.
    ahead.set(0, 0, 1).transformDirection(source.root.matrixWorld);
    puff.drift.copy(ahead).multiplyScalar(-1.1 - random() * 0.9);
    puff.drift.x += (random() - 0.5) * 0.9;
    puff.drift.y += 0.45 + random() * 0.5;
    puff.drift.z += (random() - 0.5) * 0.9;
  }

  function markFrom(track: Track, strength: number): void {
    const lengthM = track.last.distanceTo(wheel);
    if (track.isDown && lengthM < MARK_STEP_M) return;
    if (track.isDown && lengthM < MARK_JUMP_M) {
      const dx = (wheel.x - track.last.x) / lengthM;
      const dz = (wheel.z - track.last.z) / lengthM;
      across.set(dz * MARK_HALF_WIDTH_M, MARK_LIFT_M, -dx * MARK_HALF_WIDTH_M);
      const base = nextMark * 4;
      const { last } = track;
      position.setXYZ(base, last.x - across.x, last.y + across.y, last.z - across.z);
      position.setXYZ(base + 1, last.x + across.x, last.y + across.y, last.z + across.z);
      position.setXYZ(base + 2, wheel.x + across.x, wheel.y + across.y, wheel.z + across.z);
      position.setXYZ(base + 3, wheel.x - across.x, wheel.y + across.y, wheel.z - across.z);
      markAgeS[nextMark] = 0;
      markStrength[nextMark] = strength;
      nextMark = (nextMark + 1) % MARKS;
    }
    track.last.copy(wheel);
    track.isDown = true;
  }

  function emit(deltaS: number, source: TyreSource | null): void {
    const effort = source === null ? 0 : clamp(Math.max(source.spin, source.slide), 0, 1);
    if (source === null || effort < WORKING) {
      for (const track of tracks) track.isDown = false;
      owed = 0;
      return;
    }
    source.root.updateMatrixWorld();
    owed = Math.min(owed + effort * PUFFS_PER_S * deltaS, 4);
    tracks.forEach((track, side) => {
      wheel
        .set(side === 0 ? source.halfTrackM : -source.halfTrackM, 0, source.rearZ)
        .applyMatrix4(source.root.matrixWorld);
      markFrom(track, effort);
      if (owed >= 1 && nextPuff % 2 === side) {
        owed -= 1;
        puffAt(source, effort);
      }
    });
  }

  function drawMarks(deltaS: number): boolean {
    let any = false;
    for (let mark = 0; mark < MARKS; mark += 1) {
      const ageS = (markAgeS[mark] ?? Infinity) + deltaS;
      const wasThere = (markStrength[mark] ?? 0) > 0;
      if (!wasThere) continue;
      markAgeS[mark] = ageS;
      const left = clamp((MARK_LIFE_S - ageS) / (MARK_LIFE_S * 0.4), 0, 1);
      if (left === 0) markStrength[mark] = 0;
      else any = true;
      const alpha = MARK_ALPHA * left * (markStrength[mark] ?? 0);
      for (let corner = 0; corner < 4; corner += 1) colour.setW(mark * 4 + corner, alpha);
    }
    return any;
  }

  function drawPuffs(deltaS: number, camera: PerspectiveCamera): boolean {
    let any = false;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    puffs.forEach((puff, index) => {
      const base = MARK_VERTICES + index * PUFF_VERTICES;
      puff.ageS += deltaS;
      const done = puff.ageS / PUFF_LIFE_S;
      if (done >= 1) {
        // Folded to a point rather than left out: the buffer is always the same length.
        for (let vertex = 0; vertex < PUFF_VERTICES; vertex += 1) {
          position.setXYZ(base + vertex, 0, 0, 0);
          colour.setW(base + vertex, 0);
        }
        return;
      }
      any = true;
      puff.drift.multiplyScalar(Math.exp(-deltaS * 1.3));
      puff.at.addScaledVector(puff.drift, deltaS);
      const radius = lerp(PUFF_FROM_M, PUFF_TO_M, Math.sqrt(done));
      const alpha = PUFF_ALPHA * puff.strength * Math.min(1, puff.ageS * 12) * (1 - done);
      position.setXYZ(base, puff.at.x, puff.at.y, puff.at.z);
      colour.setW(base, alpha);
      for (let rim = 0; rim < RIM; rim += 1) {
        const angle = (rim / RIM) * Math.PI * 2 + index;
        const c = Math.cos(angle) * radius;
        const s = Math.sin(angle) * radius;
        position.setXYZ(
          base + 1 + rim,
          puff.at.x + right.x * c + up.x * s,
          puff.at.y + right.y * c + up.y * s,
          puff.at.z + right.z * c + up.z * s,
        );
        colour.setW(base + 1 + rim, 0);
      }
    });
    return any;
  }

  return {
    update(deltaS, source, camera): void {
      emit(deltaS, source);
      if (!mesh.visible && tracks.every((track) => !track.isDown)) return;
      const hasMarks = drawMarks(deltaS);
      const hasPuffs = drawPuffs(deltaS, camera);
      mesh.visible = hasMarks || hasPuffs;
      position.needsUpdate = true;
      colour.needsUpdate = true;
    },
    clear(): void {
      markStrength.fill(0);
      for (const puff of puffs) puff.ageS = Infinity;
      for (const track of tracks) track.isDown = false;
      mesh.visible = false;
    },
    dispose(): void {
      budget.remove('tyre-smoke');
      geometry.dispose();
    },
  };
}
