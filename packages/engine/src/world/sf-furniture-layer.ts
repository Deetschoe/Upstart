/**
 * Trees, street lamps, benches, bins, bus shelters and planters in the San Francisco model.
 *
 * `scripts/sf-furniture.mjs` has worked out where each of them stands; this fetches that once the
 * player is in the city and draws the few thousand round them. It costs six draw calls: the two
 * sorts of tree up close, each again for its shadow, one for every tree further off, and one for
 * all that is not a tree. What is drawn is chosen again when the camera has moved or turned enough
 * for it to matter, and not every frame.
 *
 * What is knocked over is left out, and drawn by `layers/street-life-layer.ts` instead. A car that
 * is fast enough to go through a thing is not stopped by it either.
 *
 * The Mission has furniture of its own, out of the bake. There this draws nothing and is not solid.
 */

import {
  BatchedMesh,
  Color,
  DynamicDrawUsage,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';

import { trimAt } from '../alamo/trees.js';
import { BIKE_KG, CAR_KG, givesWay } from '../gameplay/knock.js';
import { grownAt } from '../park/park-plan.js';
import { triangleCount } from '../render/scene-budget.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Blocker } from './blockers.js';
import { fetchBytes, FURNITURE_URL, OUTER_FURNITURE_URL } from './sf-files.js';
import {
  createPicker,
  kindOf,
  MOST_FAR_TREES,
  MOST_FITTINGS,
  MOST_NEAR_TREES,
  MOST_PALMS,
} from './sf-furniture-pick.js';
import {
  bench,
  broadTree,
  busShelter,
  cypressTree,
  palmTree,
  distantTree,
  litterBin,
  planter,
  streetLamp,
} from './sf-furniture-shapes.js';
import {
  chanceAt,
  decodeFurniture,
  isSfFurniture,
  joinFurniture,
  SF_FURNITURE,
  slotOf,
  type SfFurniture,
} from './sf-furniture.js';
import { BREAKABLE, isAway, isDown, reportFurniture, standingVersion } from './street-standing.js';

/** The camera has to do one of these before anything is chosen again. */
const MOVED_M = 4;
const TURNED_RAD = 0.07;
/** What is chosen reaches this much past the edge of the picture, for the turning in between. */
const SPARE = 0.12;

/** How many times 7 m each tree grows to, at the least and at the most. */
const GROWN: readonly (readonly [number, number])[] = [
  [0.78, 1.12],
  [1.05, 1.75],
  [1.25, 2.3],
  [1.2, 1.5],
];
/** What a tree far away is painted, by kind. */
const DISTANT_COLOURS: readonly number[] = [0x5f7440, 0x5c713c, 0x394f33];

/**
 * What cannot be walked through, by kind: how far along from the middle its posts are, how thick
 * one is, how far behind the middle they stand and how high. A row of small boxes, because a box
 * lies along the axes and a bench along its street.
 */
interface Solid {
  readonly along: readonly number[];
  readonly halfM: number;
  readonly outM: number;
  readonly highM: number;
}
const SOLID: Readonly<Record<number, Solid>> = Object.freeze({
  [SF_FURNITURE.lamp]: { along: [0], halfM: 0.11, outM: 0, highM: 6.6 },
  [SF_FURNITURE.bench]: { along: [-0.6, 0, 0.6], halfM: 0.25, outM: -0.05, highM: 0.85 },
  [SF_FURNITURE.bin]: { along: [0], halfM: 0.28, outM: 0, highM: 1.05 },
  [SF_FURNITURE.shelter]: {
    along: [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8],
    halfM: 0.3,
    outM: -0.5,
    highM: 2.5,
  },
  [SF_FURNITURE.planter]: { along: [-0.4, 0.4], halfM: 0.42, outM: 0, highM: 1.1 },
});
/** The furthest a part of anything reaches from the middle of it. */
const WIDEST_M = 2.5;

export type FurnitureLoader = (signal: AbortSignal) => Promise<ArrayBuffer | null>;

/** The model's first, which the world opens with, and then what stands round it. */
const DOWNLOADS: readonly FurnitureLoader[] = [FURNITURE_URL, OUTER_FURNITURE_URL].map(
  (url) => (signal) => fetchBytes(url, signal, () => undefined),
);

function sizeOf(kind: number, x: number, z: number): number {
  const [least, most] = GROWN[kind] ?? [1, 1];
  return (least + (most - least) * chanceAt(x, z, 2)) * trimAt(x, z);
}

/** Everything that is drawn. Made when the file has come, and gone with the layer. */
interface Stand {
  /** Chooses again if the camera has moved, and clears lamps out of the view. */
  update(frame: WorldFrame): void;
  hide(): void;
  dispose(): void;
}

function createStand(host: WorldHost, furniture: SfFurniture): Stand {
  const { x, y, z, headingRad } = furniture;
  const picker = createPicker(furniture);
  const foliage = host.materials.get('props');

  const trees = (id: string, shape: BufferGeometry, most: number, note: string): InstancedMesh => {
    const mesh = new InstancedMesh(shape, foliage, most);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // Chosen by what can be seen already, and three would only measure it once.
    mesh.frustumCulled = false;
    host.budget.addInstanced(id, mesh, note);
    mesh.count = 0;
    mesh.visible = false;
    return mesh;
  };
  const broad = trees('sf-trees', broadTree(), MOST_NEAR_TREES, 'Trees near the player');
  const cypresses = trees('sf-cypresses', cypressTree(), MOST_NEAR_TREES, 'Cypresses near by');
  const palms = trees('sf-palms', palmTree(), MOST_PALMS, 'The palms of the Embarcadero');
  broad.castShadow = true;
  cypresses.castShadow = true;
  palms.castShadow = true;
  const distant = trees('sf-far-trees', distantTree(), MOST_FAR_TREES, 'Every tree further off');
  const colours = new InstancedBufferAttribute(new Float32Array(MOST_FAR_TREES * 3), 3);
  colours.setUsage(DynamicDrawUsage);
  distant.instanceColor = colours;
  const paint = DISTANT_COLOURS.map((hex) => new Color(hex));

  const shapes = [streetLamp(), bench(), litterBin(), busShelter(), planter()];
  const corners = shapes.reduce((sum, shape) => sum + shape.getAttribute('position').count, 0);
  // The cars' material, because it is the one whose lamps come on at night.
  const fittings = new BatchedMesh(MOST_FITTINGS, corners, 0, host.materials.get('car-body'));
  const shapeIds = shapes.map((shape) => fittings.addGeometry(shape));
  const slots = Array.from({ length: MOST_FITTINGS }, () => fittings.addInstance(shapeIds[0]!));
  // White, and said so: the traffic is a batch on this material too, with a colour for each car, and
  // a batch that has none of its own is drawn in those.
  const white = new Color(0xffffff);
  for (const slot of slots) {
    fittings.setColorAt(slot, white);
    fittings.setVisibleAt(slot, false);
  }
  fittings.frustumCulled = false;
  fittings.perObjectFrustumCulled = false;
  fittings.sortObjects = false;
  fittings.visible = false;
  fittings.receiveShadow = true;
  // At the most a few of those in reach are shelters. Counted as if all of them were lamps.
  host.budget.addBatched(
    'sf-fittings',
    fittings,
    { triangles: triangleCount(shapes[0]!) * MOST_FITTINGS, instances: MOST_FITTINGS },
    'Lamps, benches, bins, shelters and planters',
  );
  for (const shape of shapes) shape.dispose();

  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const up = new Vector3(0, 1, 0);
  const frustum = new Frustum();
  const view = new Matrix4();
  const eye = new Vector3(Infinity, 0, 0);
  const facing = new Quaternion();
  let lens = 0;
  let seenVersion = standingVersion();
  let shown: readonly number[] = [];
  let hidden = new Set<number>();

  const placed = (index: number, scale: number, highScale = scale): Matrix4 =>
    matrix.compose(
      at.set(x[index]!, y[index]!, z[index]!),
      turn.setFromAxisAngle(up, headingRad[index]!),
      size.set(scale, highScale, scale),
    );
  /** The trees of the great park are old and tall: see `park/park-plan.ts`. */
  const planted = (index: number, kind: number, share: number): Matrix4 => {
    const [px, pz] = [x[index]!, z[index]!];
    const scale = sizeOf(kind, px, pz) * share;
    const [wide, high] = grownAt(px, pz, kind === SF_FURNITURE.cypress);
    return placed(index, scale * wide, scale * high);
  };

  function send(mesh: InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = count > 0;
  }

  function isInView(px: number, py: number, pz: number, slackM: number): boolean {
    at.set(px, py, pz);
    const spareM = slackM + at.distanceTo(eye) * SPARE;
    // The sides, the top and the bottom. The far plane is further off than anything reaches.
    for (let side = 0; side < 4; side += 1) {
      if (frustum.planes[side]!.distanceToPoint(at) < -spareM) return false;
    }
    return true;
  }

  function choose(): void {
    const picked = picker.pick(eye, isInView);
    let broadCount = 0;
    let cypressCount = 0;
    for (const index of picked.near) {
      if (isAway(index)) continue;
      const kind = kindOf(furniture, index);
      planted(index, kind, 1);
      if (kind === SF_FURNITURE.cypress) cypresses.setMatrixAt(cypressCount++, matrix);
      else broad.setMatrixAt(broadCount++, matrix);
    }
    send(broad, broadCount);
    send(cypresses, cypressCount);

    picked.palms.forEach((index, i) => {
      planted(index, SF_FURNITURE.palm, isAway(index) ? 0 : picked.palmSize[i]!);
      palms.setMatrixAt(i, matrix);
    });
    send(palms, picked.palms.length);

    picked.far.forEach((index, i) => {
      const kind = kindOf(furniture, index);
      planted(index, kind, isAway(index) ? 0 : picked.farSize[i]!);
      distant.setMatrixAt(i, matrix);
      const { r, g, b } = paint[kind]!;
      colours.setXYZ(i, r, g, b);
    });
    send(distant, picked.far.length);
    colours.clearUpdateRanges();
    colours.addUpdateRange(0, picked.far.length * 3);
    colours.needsUpdate = picked.far.length > 0;

    slots.forEach((slot, i) => {
      const index = picked.fittings[i];
      const isDrawn = index !== undefined && !isAway(index);
      fittings.setVisibleAt(slot, isDrawn);
      if (!isDrawn) return;
      fittings.setGeometryIdAt(slot, shapeIds[kindOf(furniture, index) - SF_FURNITURE.lamp]!);
      fittings.setMatrixAt(slot, placed(index, 1));
    });
    fittings.visible = picked.fittings.length > 0;
    shown = picked.fittings;
    hidden = new Set();
  }

  /**
   * Whatever stands between the camera and the player is left out. Trees have this from their
   * material; what is batched has no root for the shader to judge it by.
   */
  function clearView({ camera, player }: WorldFrame): void {
    const dx = player.x - camera.position.x;
    const dz = player.z - camera.position.z;
    const long = dx * dx + dz * dz;
    // From further off than this it is not the player's own camera, and nothing is in its way.
    if (long > 400) return;
    shown.forEach((index, i) => {
      const kind = kindOf(furniture, index);
      const px = x[index]! - camera.position.x;
      const pz = z[index]! - camera.position.z;
      const t = Math.min(0.95, Math.max(0, (px * dx + pz * dz) / Math.max(long, 0.01)));
      const wideM = kind === SF_FURNITURE.shelter ? 2.1 : 0.45;
      const isInWay = Math.hypot(px - dx * t, pz - dz * t) < wideM || isAway(index);
      if (isInWay === hidden.has(index)) return;
      fittings.setVisibleAt(slots[i]!, !isInWay);
      if (isInWay) hidden.add(index);
      else hidden.delete(index);
    });
  }

  return {
    update(frame): void {
      const { camera } = frame;
      camera.updateMatrixWorld();
      const zoom = camera.projectionMatrix.elements[0]!;
      if (
        eye.distanceTo(camera.position) > MOVED_M ||
        facing.angleTo(camera.quaternion) > TURNED_RAD ||
        Math.abs(zoom - lens) > 0.03 * lens ||
        seenVersion !== standingVersion()
      ) {
        seenVersion = standingVersion();
        eye.copy(camera.position);
        facing.copy(camera.quaternion);
        lens = zoom;
        view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(view);
        choose();
      }
      clearView(frame);
    },
    hide(): void {
      for (const mesh of [broad, cypresses, palms, distant, fittings]) mesh.visible = false;
      eye.set(Infinity, 0, 0);
    },
    dispose(): void {
      for (const id of ['sf-trees', 'sf-cypresses', 'sf-palms', 'sf-far-trees', 'sf-fittings']) {
        host.budget.remove(id);
      }
      for (const mesh of [broad, cypresses, palms, distant]) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      fittings.dispose();
    },
  };
}

const always = (): boolean => true;

/** Adds what is solid of everything within `radiusM`, but for what `isSolid` says is not. */
export function collectSolid(
  furniture: SfFurniture,
  atX: number,
  atZ: number,
  radiusM: number,
  out: Blocker[],
  isSolid: (index: number, kind: number) => boolean = always,
): void {
  const { squareM, minX, minZ, cols, rows, first, x, y, z, headingRad } = furniture;
  const reachM = radiusM + WIDEST_M;
  const toCol = Math.min(cols - 1, Math.floor((atX + reachM - minX) / squareM));
  const toRow = Math.min(rows - 1, Math.floor((atZ + reachM - minZ) / squareM));
  for (let kind = 0; kind <= SF_FURNITURE.planter; kind += 1) {
    for (
      let row = Math.max(0, Math.floor((atZ - reachM - minZ) / squareM));
      row <= toRow;
      row += 1
    ) {
      for (
        let col = Math.max(0, Math.floor((atX - reachM - minX) / squareM));
        col <= toCol;
        col += 1
      ) {
        const slot = slotOf(furniture, kind, col, row);
        for (let i = first[slot]!; i < first[slot + 1]!; i += 1) {
          if (Math.hypot(x[i]! - atX, z[i]! - atZ) > reachM) continue;
          if (!isSolid(i, kind)) continue;
          const [wide, high] = grownAt(x[i]!, z[i]!, kind === SF_FURNITURE.cypress);
          const solid = SOLID[kind] ?? {
            along: [0],
            halfM: (kind === SF_FURNITURE.palm ? 0.26 : 0.17) * wide * sizeOf(kind, x[i]!, z[i]!),
            outM: 0,
            highM: 3 * high * sizeOf(kind, x[i]!, z[i]!),
          };
          const [sin, cos] = [Math.sin(headingRad[i]!), Math.cos(headingRad[i]!)];
          for (const along of solid.along) {
            const px = x[i]! + cos * along + sin * solid.outM;
            const pz = z[i]! - sin * along + cos * solid.outM;
            out.push({
              minX: px - solid.halfM,
              maxX: px + solid.halfM,
              minZ: pz - solid.halfM,
              maxZ: pz + solid.halfM,
              maxY: y[i]! + solid.highM,
            });
          }
        }
      }
    }
  }
}

/** Asked every frame, and what is asked for hardly moves. */
const ASKED_AGAIN_M = 3;

/** What was solid the last time somebody asked. A car and a walker each ask for their own circle. */
interface Asked {
  readonly radiusM: number;
  x: number;
  z: number;
  version: number;
  openTo: number;
  readonly list: Blocker[];
}

export function createSfFurnitureLayer(
  host: WorldHost,
  loads: readonly FurnitureLoader[] = DOWNLOADS,
): WorldLayer {
  const abort = new AbortController();
  let furniture: SfFurniture | null = null;
  let stand: Stand | null = null;
  /** How many of the files have been asked for. */
  let askedFor = 0;
  let isFetching = false;
  let inCity = false;
  const asked: Asked[] = [];
  /** A bit for each kind that whatever is being driven would go straight through. */
  let openTo = 0;
  const isSolid = (index: number, kind: number): boolean =>
    (openTo & (1 << kind)) === 0 && !isDown(index);

  function opened(ride: WorldFrame['ride'] | undefined): number {
    if (ride == null) return 0;
    let bits = 0;
    for (let kind = SF_FURNITURE.lamp; kind <= SF_FURNITURE.planter; kind += 1) {
      const breakable = BREAKABLE[kind];
      if (breakable === undefined) continue;
      if (givesWay(breakable, ride.speedMps, ride.kind === 'bike' ? BIKE_KG : CAR_KG)) {
        bits |= 1 << kind;
      }
    }
    return bits;
  }

  async function fetchFurniture(load: FurnitureLoader): Promise<void> {
    const file = await load(abort.signal);
    // A city without its furniture is still a city: a server may answer with a page instead.
    if (file === null || !isSfFurniture(file)) {
      console.warn(
        '[upstart] Street furniture missing: run scripts/sf-furniture.mjs, scripts/outer/furniture.mjs',
      );
      return;
    }
    const decoded = await decodeFurniture(file);
    if (abort.signal.aborted) return;
    furniture = furniture === null ? decoded : joinFurniture(furniture, decoded);
    // A thing is known by its place in the list, and in the joined one that is another.
    stand?.dispose();
    stand = null;
    for (const one of asked) one.x = Infinity;
    reportFurniture(furniture);
  }

  /** One file after the other, and only the first of them while somebody waits for the world. */
  function fetchNext(isHeld: boolean): void {
    const load = loads[askedFor];
    if (load === undefined || isFetching || (isHeld && askedFor > 0)) return;
    askedFor += 1;
    isFetching = true;
    fetchFurniture(load)
      .catch((error: unknown) => {
        if (!abort.signal.aborted) console.error('[upstart] The street furniture:', error);
      })
      .finally(() => {
        isFetching = false;
      });
  }

  return {
    id: 'sf-furniture',
    update(frame): void {
      inCity = frame.world === 'city';
      openTo = opened(frame.ride);
      if (!inCity) {
        stand?.hide();
        return;
      }
      fetchNext(frame.held);
      if (furniture === null) return;
      stand ??= createStand(host, furniture);
      stand.update(frame);
    },
    collectBlockers(x, z, radiusM, out): void {
      if (!inCity || furniture === null) return;
      let last: Asked | undefined;
      for (const one of asked) if (one.radiusM === radiusM) last = one;
      if (last === undefined) {
        last = { radiusM, x: Infinity, z: Infinity, version: -1, openTo: 0, list: [] };
        asked.push(last);
      }
      const hasMoved = Math.hypot(x - last.x, z - last.z) > ASKED_AGAIN_M;
      if (hasMoved || last.version !== standingVersion() || last.openTo !== openTo) {
        Object.assign(last, { x, z, version: standingVersion(), openTo });
        last.list.length = 0;
        collectSolid(furniture, x, z, radiusM + ASKED_AGAIN_M, last.list, isSolid);
      }
      for (const blocker of last.list) out.push(blocker);
    },
    dispose(): void {
      abort.abort();
      stand?.dispose();
      stand = null;
      if (furniture !== null) reportFurniture(null);
      furniture = null;
      inCity = false;
    },
  };
}
