/**
 * Civic Center while somebody is near: its clipped trees, its flags, and everything else that stands
 * there in one mesh. Built a little every frame on the way there and thrown away on the way out,
 * with materials the game has already.
 */

import {
  type BufferGeometry,
  Float32BufferAttribute,
  BufferGeometry as Geometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from 'three';

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { chanceAt } from '../world/sf-furniture.js';
import { type FlagSpot, type Flags, sewFlags } from './flags.js';
import {
  AXIS_RAD,
  HEDGES,
  KIOSKS,
  LANTERNS,
  LINCOLN,
  MONUMENT,
  onAxis,
  PILLARS,
  type Place,
  PLAYGROUNDS,
  POLES,
  POLLARDS,
  RIDER,
  STALLS,
  toAxis,
} from './plaza-plan.js';
import {
  flagpole,
  hedge,
  hillAt,
  HILLS,
  kiosk,
  lantern,
  lincoln,
  monument,
  MONUMENT_STEPS,
  pillarOfLight,
  playground,
  POLLARD_LEAVES,
  pollardTree,
  rider,
  stall,
} from './plaza-things.js';

const NEAR_M = 430;
const GONE_M = 520;
/** Between the plaza and UN Plaza, and as far as anything of this is from there. */
const MIDDLE = onAxis(150, 0);
/** Inside this the flags move. Further off a fold is less than a dot. */
const WAVES_M = 230;
const STEP_MS = 1.6;
/** The west wind that comes up Fulton Street. */
const WIND_RAD = 1.45;
const NOTE = 'the trees, flags and lamps of Civic Center';
/** A box of a hedge, short enough that its corners stay near the hedge, which is off the grid. */
const HEDGE_BOX_M = 1.6;

/** One thing, in the frame of the plan. */
interface Stood {
  readonly shape: BufferGeometry;
  readonly at: Place;
  /** From the axis, on top of its turn. */
  readonly turnRad?: number;
  /** Too thin for the shadow map, which has a dot for every 0.7 m of the city. */
  readonly isThin?: boolean;
}

/** Something solid: a square of ground, and how high it goes up. */
interface Solid {
  readonly x: number;
  readonly z: number;
  readonly half: number;
  readonly highM: number;
}

export interface Plaza {
  update(frame: WorldFrame, isShown: boolean): void;
  landAt(x: number, z: number): number | null;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

const solid = ([along, across]: Place, half: number, highM: number): Solid => ({
  ...onAxis(along, across),
  half,
  highM,
});

/** Everything here that nobody walks through, as squares along the axes of the world. */
export function plazaSolids(): readonly Solid[] {
  const off = ([along, across]: Place, x: number, z: number): Place => [along + x, across - z];
  return [
    ...POLLARDS.flat().map((at) => solid(at, 0.17, 3)),
    ...POLES.map(({ at, highM }) => solid(at, 0.16, highM)),
    ...LANTERNS.map((at) => solid(at, 0.22, 5)),
    ...PILLARS.map((at) => solid(at, 0.42, 6)),
    ...HEDGES.flatMap(([[from, across], [to]]) =>
      Array.from({ length: Math.ceil((to - from) / HEDGE_BOX_M) }, (_, i) =>
        solid([from + (i + 0.5) * HEDGE_BOX_M, across], HEDGE_BOX_M / 2 - 0.3, 0.95),
      ),
    ),
    solid(MONUMENT, 1.9, 14),
    ...[
      [4, 0],
      [-4, 0],
      [0, 4],
      [0, -4],
    ].map(([x = 0, z = 0]) => solid(off(MONUMENT, x, z), 0.92, 4)),
    ...[-0.7, 0.7].map((x) => solid(off(RIDER, x, 0), 0.85, 6)),
    solid(LINCOLN, 1.02, 4),
    ...PLAYGROUNDS.flatMap((middle) =>
      (
        [
          [-1.5, -10.5, 0.14],
          [-1, -0.5, 0.12],
          [1, -0.5, 0.12],
          [-1, 1.5, 0.12],
          [1, 1.5, 0.12],
          [0, 3.4, 0.4],
          [-2.4, 9.5, 0.3],
          [2.4, 9.5, 0.3],
        ] as const
      ).map(([x, z, half]) => solid(off(middle, x, z), half, 3)),
    ),
    ...KIOSKS.flatMap(([middle, [halfLong, halfDeep]]) => {
      const count = Math.ceil(halfLong / halfDeep);
      const step = (halfLong * 2 - halfDeep * 2) / Math.max(1, count - 1);
      return Array.from({ length: count }, (_, i) =>
        solid(off(middle, -halfLong + halfDeep + i * step, 0), halfDeep * 1.02, 3),
      );
    }),
    ...STALLS.flatMap(({ at, faces }) =>
      [-0.9, 0, 0.9].map((x) => solid(off(at, x, faces * -0.75), 0.42, 1)),
    ),
  ];
}

function allThings(): readonly Stood[] {
  const things: Stood[] = [];
  const poles = new Map<number, BufferGeometry>();
  for (const { at, highM } of POLES) {
    const shape = poles.get(highM) ?? flagpole(highM);
    poles.set(highM, shape);
    things.push({ shape, at, isThin: true });
  }
  const lamp = lantern();
  for (const at of LANTERNS) things.push({ shape: lamp, at, isThin: true });
  const pillar = pillarOfLight();
  for (const at of PILLARS) things.push({ shape: pillar, at, isThin: true });
  // In pieces, so that a hedge keeps to the ground.
  const piece = hedge(4);
  for (const [[from, across], [to]] of HEDGES) {
    for (let along = from; along < to - 2; along += 4) {
      things.push({ shape: piece, at: [along, across] });
    }
  }
  things.push({ shape: monument(), at: MONUMENT });
  things.push({ shape: rider(), at: RIDER });
  // He looks at the plaza.
  things.push({ shape: lincoln(), at: LINCOLN });
  const play = playground();
  for (const at of PLAYGROUNDS) things.push({ shape: play, at });
  for (const [at, half] of KIOSKS) things.push({ shape: kiosk(half), at });
  STALLS.forEach(({ at, faces }, i) => {
    things.push({ shape: stall(i), at, turnRad: faces === 1 ? Math.PI : 0 });
  });
  return things.sort((a, b) => Number(a.isThin ?? false) - Number(b.isThin ?? false));
}

/** Puts one shape after another where it stands, into the arrays of one geometry. */
class Merged {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colours: Float32Array;
  readonly lamps: Float32Array;
  private count = 0;

  constructor(corners: number) {
    this.positions = new Float32Array(corners * 3);
    this.normals = new Float32Array(corners * 3);
    this.colours = new Float32Array(corners * 3);
    this.lamps = new Float32Array(corners);
  }

  add(shape: BufferGeometry, matrix: Matrix4): void {
    const start = this.count;
    const corners = shape.getAttribute('position').count;
    const from = new Vector3();
    for (const [name, into] of [
      ['position', this.positions],
      ['normal', this.normals],
    ] as const) {
      const attribute = shape.getAttribute(name);
      for (let i = 0; i < corners; i += 1) {
        from.fromBufferAttribute(attribute, i);
        if (name === 'position') from.applyMatrix4(matrix);
        else from.transformDirection(matrix);
        from.toArray(into, (start + i) * 3);
      }
    }
    this.colours.set(shape.getAttribute('color').array, start * 3);
    this.lamps.set(shape.getAttribute('lamp').array, start);
    this.count += corners;
  }

  geometry(): BufferGeometry {
    const geometry = new Geometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    geometry.setAttribute('lamp', new Float32BufferAttribute(this.lamps, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const UP = new Vector3(0, 1, 0);

/** Only the first `corners` of a mesh go into the shadow map: the rest would not leave a dot in it. */
function castFirst(mesh: Mesh, corners: number): void {
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => {
    mesh.geometry.setDrawRange(0, corners);
  };
  mesh.onAfterShadow = () => {
    mesh.geometry.setDrawRange(0, Infinity);
  };
}

interface Built {
  readonly things: BufferGeometry;
  /** Of the corners of `things`, those that cast a shadow. They come first. */
  readonly casting: number;
  readonly flags: Flags;
}

/** @param streetAt The ground, 0 where it is not there yet. */
export function* buildPlaza(
  streetAt: (x: number, z: number) => number,
): Generator<undefined, Built> {
  const things = allThings();
  yield;
  const shapes = new Set(things.map(({ shape }) => shape));
  const cornersOf = (some: readonly Stood[]): number =>
    some.reduce((sum, { shape }) => sum + shape.getAttribute('position').count, 0);
  const casting = cornersOf(things.filter(({ isThin }) => isThin !== true));
  const merged = new Merged(cornersOf(things));
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const one = new Vector3(1, 1, 1);
  for (const { shape, at, turnRad = 0 } of things) {
    const { x, z } = onAxis(...at);
    // `x` of a shape goes along the axis, which is a quarter turn back from where it looks.
    turn.setFromAxisAngle(UP, AXIS_RAD - Math.PI / 2 + turnRad);
    matrix.compose(new Vector3(x, streetAt(x, z), z), turn, one);
    merged.add(shape, matrix);
    yield;
  }
  for (const shape of shapes) shape.dispose();
  const spots = POLES.map(({ at, highM, flag }): FlagSpot => {
    const { x, z } = onAxis(...at);
    const longM = highM * 0.16 + 0.6;
    return { x, y: streetAt(x, z) + highM - 0.25, z, longM, highM: longM * 0.62, flag };
  });
  return { things: merged.geometry(), casting, flags: sewFlags(spots, WIND_RAD) };
}

export function createPlaza(host: WorldHost): Plaza {
  const { budget, materials } = host;
  const solids = plazaSolids();
  let meshes: Mesh[] = [];
  let flags: Flags | null = null;
  let building: ReturnType<typeof buildPlaza> | null = null;
  let boxes: readonly Blocker[] = [];
  /** The ground at the monument and at each playground, from before anything was put on it. */
  let monumentY = 0;
  let playgroundsY: readonly number[] = [];
  let isNear = false;
  let timeS = 0;

  function takeDown(): void {
    building = null;
    flags = null;
    boxes = [];
    for (const mesh of meshes) {
      budget.remove(mesh.name);
      mesh.geometry.dispose();
      if (mesh instanceof InstancedMesh) mesh.dispose();
    }
    meshes = [];
  }

  function plantTrees(): void {
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const places = POLLARDS.flat();
    const trees = new InstancedMesh(pollardTree(), materials.get('props'), places.length);
    places.forEach(([along, across], tree) => {
      const { x, z } = onAxis(along, across);
      const size = 0.92 + 0.2 * chanceAt(x, z, 31);
      turn.setFromAxisAngle(UP, chanceAt(x, z, 32) * Math.PI * 2);
      matrix.compose(new Vector3(x, host.streetAt(x, z), z), turn, new Vector3(size, size, size));
      trees.setMatrixAt(tree, matrix);
    });
    trees.name = 'civic-trees';
    castFirst(trees, POLLARD_LEAVES);
    trees.receiveShadow = true;
    trees.computeBoundingSphere();
    budget.addInstanced(trees.name, trees, NOTE);
    meshes.push(trees);
  }

  function add(name: string, geometry: BufferGeometry, casting: number): void {
    const mesh = new Mesh(geometry, materials.get('car-body'));
    mesh.name = name;
    if (casting > 0) castFirst(mesh, casting);
    mesh.receiveShadow = true;
    budget.addMergedStatic(name, mesh, NOTE);
    meshes.push(mesh);
  }

  /** Not begun while the ground at either end of it is still on its way. */
  const hasGround = (): boolean =>
    [onAxis(90, -80), onAxis(470, 0), onAxis(-180, 0)].every(
      ({ x, z }) => host.streetAt(x, z) !== 0,
    );

  function build(): void {
    if (building === null) {
      if (!hasGround()) return;
      building = buildPlaza((x, z) => host.streetAt(x, z));
    }
    const until = performance.now() + STEP_MS;
    while (performance.now() < until) {
      const next = building.next();
      if (next.done !== true) continue;
      building = null;
      flags = next.value.flags;
      add('civic-plaza', next.value.things, next.value.casting);
      add('civic-flags', flags.geometry, 0);
      plantTrees();
      const groundAt = (at: Place): number => {
        const { x, z } = onAxis(...at);
        return host.streetAt(x, z);
      };
      monumentY = groundAt(MONUMENT);
      playgroundsY = PLAYGROUNDS.map(groundAt);
      boxes = solids.map(({ x, z, half, highM }) => ({
        minX: x - half,
        maxX: x + half,
        minZ: z - half,
        maxZ: z + half,
        maxY: host.streetAt(x, z) + highM,
      }));
      return;
    }
  }

  return {
    update(frame, isShown): void {
      const { player } = frame;
      const awayM = Math.hypot(player.x - MIDDLE.x, player.z - MIDDLE.z);
      isNear = frame.world === 'city' && awayM < (isNear ? GONE_M : NEAR_M);
      if (!isNear) {
        if (meshes.length > 0 || building !== null) takeDown();
        return;
      }
      // In a room the city is away, and this with it.
      for (const mesh of meshes) mesh.visible = isShown;
      if (!isShown) return;
      if (meshes.length === 0) build();
      timeS += frame.held ? 0 : frame.deltaS;
      if (awayM < WAVES_M + 200) flags?.wave(timeS);
    },

    landAt(x, z): number | null {
      if (boxes.length === 0) return null;
      const { along, across } = toAxis(x, z);
      const [monumentAlong, monumentAcross] = MONUMENT;
      const out = Math.max(Math.abs(along - monumentAlong), Math.abs(across - monumentAcross));
      if (out < MONUMENT_STEPS[0].half) {
        let top = 0;
        for (const { half, topM } of MONUMENT_STEPS) if (out < half) top = topM;
        return monumentY + top;
      }
      for (const [i, [middleAlong, middleAcross]] of PLAYGROUNDS.entries()) {
        const [px, pz] = [along - middleAlong, middleAcross - across];
        if (px < 4 || px > 9.5 || Math.abs(pz) > 7) continue;
        for (const hill of HILLS) {
          const high = hillAt(hill.r, Math.hypot(px - hill.x, pz - hill.z));
          if (high > 0) return (playgroundsY[i] ?? 0) + high;
        }
      }
      return null;
    },

    collectBlockers(x, z, radiusM, out): void {
      if (!isNear) return;
      for (const box of boxes) {
        if (
          box.minX < x + radiusM &&
          box.maxX > x - radiusM &&
          box.minZ < z + radiusM &&
          box.maxZ > z - radiusM
        ) {
          out.push(box);
        }
      }
    },

    dispose: takeDown,
  };
}
