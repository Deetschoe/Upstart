/**
 * One batch for everything the street layer draws: what stands on the kerb, what has been knocked
 * over, what flew off it, and the birds. One draw call, and one more for the shadows.
 */

import { BatchedMesh, Color, type BufferGeometry, type Matrix4 } from 'three';

import type { KnockKind } from '../gameplay/knock.js';
import type { WorldHost } from '../runtime/world-layer.js';
import {
  bench,
  bird,
  BIRD_POSES,
  brokenShelter,
  busShelter,
  hydrant,
  litterBin,
  newspaperBox,
  parkingMeter,
  piece,
  PIECES,
  planter,
  streetLamp,
  type BirdKind,
  type BirdPose,
  type Piece,
} from './street-shapes.js';

export type StreetShape =
  | Exclude<KnockKind, 'hydrant' | 'newsbox'>
  | 'lampOut'
  | 'shelterBroken'
  | `hydrant${0 | 1 | 2}`
  | `newsbox${0 | 1 | 2}`
  | Piece
  | `${BirdKind}-${BirdPose}`;

/** Most of what the city has is on the low-pressure main, and has a plain white one. */
const CAPS = [0xe6e2d6, 0x2f62a8, 0xb53a2e] as const;
const PAINT = [0xc0392b, 0x2f6db0, 0xd9a62b] as const;

export interface StreetBatch {
  /** A place in the batch, or `-1` when they are all taken. White, and shown. */
  take(shape: StreetShape): number;
  reshape(slot: number, shape: StreetShape): void;
  place(slot: number, matrix: Matrix4): void;
  paint(slot: number, colour: Color): void;
  show(slot: number, isShown: boolean): void;
  give(slot: number): void;
  /** Nothing at all is drawn, or whatever there is. */
  setVisible(isVisible: boolean): void;
  readonly used: number;
  dispose(): void;
}

/** Everything the street layer can want at once: 56 standing, 20 hit, 84 bits and 42 birds. */
export const STREET_SLOTS = 204;
/** A guess at the most in one picture, for the ledger: a few dozen of the bigger, and bits. */
const MOST_TRIANGLES = 14_000;

export function createStreetBatch(host: Pick<WorldHost, 'budget' | 'materials'>): StreetBatch {
  const shapes = new Map<StreetShape, BufferGeometry>([
    ['lamp', streetLamp()],
    ['lampOut', streetLamp(true)],
    ['bench', bench()],
    ['bin', litterBin()],
    ['shelter', busShelter()],
    ['shelterBroken', brokenShelter()],
    ['planter', planter()],
    ['meter', parkingMeter()],
  ]);
  for (const i of [0, 1, 2] as const) {
    shapes.set(`hydrant${i}`, hydrant(CAPS[i]));
    shapes.set(`newsbox${i}`, newspaperBox(PAINT[i]));
  }
  for (const kind of PIECES) shapes.set(kind, piece(kind));
  for (const kind of ['pigeon', 'gull'] as const) {
    for (const pose of BIRD_POSES) shapes.set(`${kind}-${pose}`, bird(kind, pose));
  }

  let corners = 0;
  for (const shape of shapes.values()) corners += shape.getAttribute('position').count;
  const mesh = new BatchedMesh(STREET_SLOTS, corners, 0, host.materials.get('car-body'));
  const ids = new Map<StreetShape, number>();
  for (const [name, shape] of shapes) {
    ids.set(name, mesh.addGeometry(shape));
    shape.dispose();
  }
  const white = new Color(0xffffff);
  const free: number[] = [];
  for (let i = 0; i < STREET_SLOTS; i += 1) {
    const slot = mesh.addInstance(0);
    mesh.setColorAt(slot, white);
    mesh.setVisibleAt(slot, false);
    free.push(slot);
  }
  free.reverse();
  mesh.name = 'street-life';
  mesh.sortObjects = false;
  mesh.perObjectFrustumCulled = true;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = false;
  host.budget.addBatched(
    'street-life',
    mesh,
    { triangles: MOST_TRIANGLES, instances: STREET_SLOTS },
    'Hydrants, meters and newspaper boxes, whatever has been knocked over, and birds',
  );

  return {
    take(shape): number {
      const slot = free.pop();
      if (slot === undefined) return -1;
      mesh.setGeometryIdAt(slot, ids.get(shape)!);
      mesh.setColorAt(slot, white);
      mesh.setVisibleAt(slot, true);
      return slot;
    },
    reshape(slot, shape): void {
      const id = ids.get(shape)!;
      if (mesh.getGeometryIdAt(slot) !== id) mesh.setGeometryIdAt(slot, id);
    },
    place(slot, matrix): void {
      mesh.setMatrixAt(slot, matrix);
    },
    paint(slot, colour): void {
      mesh.setColorAt(slot, colour);
    },
    show(slot, isShown): void {
      mesh.setVisibleAt(slot, isShown);
    },
    give(slot): void {
      mesh.setVisibleAt(slot, false);
      free.push(slot);
    },
    setVisible(isVisible): void {
      mesh.visible = isVisible && free.length < STREET_SLOTS;
    },
    get used() {
      return STREET_SLOTS - free.length;
    },
    dispose(): void {
      host.budget.remove('street-life');
      mesh.dispose();
    },
  };
}

/** Which of its three sorts a hydrant or a newspaper box is, by where it stands. */
export function shapeOf(kind: KnockKind, chance: number): StreetShape {
  if (kind === 'hydrant') return chance < 0.5 ? 'hydrant0' : chance < 0.8 ? 'hydrant1' : 'hydrant2';
  if (kind === 'newsbox') {
    return chance < 0.34 ? 'newsbox0' : chance < 0.67 ? 'newsbox1' : 'newsbox2';
  }
  return kind;
}
