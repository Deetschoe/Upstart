/**
 * What a picture is a picture of.
 *
 * A landmark counts when it is inside the frame, large enough to be the point of it, and no house
 * or hill stands in front. That is worked out from the heights of the city and not from pixels, so
 * it costs nothing to ask while somebody is still aiming.
 */

import { Vector3, type PerspectiveCamera } from 'three';

import { LANDMARKS } from './sf-sights.js';

export interface PhotoMark {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** The highest point above its street. */
  readonly heightM: number;
  /** From its middle to its walls: what stands nearer to it than this is itself. */
  readonly reachM: number;
  /** More of it to know it by, for whoever stands too near for the top or by its other end. */
  readonly parts?: readonly PhotoPart[];
}

export interface PhotoPart {
  readonly x: number;
  readonly z: number;
  /** Above the same foot as `heightM`. */
  readonly upM: number;
}

/** The part of the picture the viewfinder shows, `-1` to `1` across and up. */
export interface PhotoFrame {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
}

export interface PhotoMarksOptions {
  readonly camera: PerspectiveCamera;
  readonly frame: PhotoFrame;
  /** Terrain or roof. */
  readonly groundAt: (x: number, z: number) => number;
  readonly marks?: readonly PhotoMark[];
}

/** How high and how wide each is. Measured on the models in `sf-landmarks.ts`. */
const SIZES: Readonly<Record<string, readonly [heightM: number, reachM: number]>> = Object.freeze({
  'city-hall': [93.7, 82],
  'salesforce-tower': [332.6, 45],
  'transamerica-pyramid': [270.6, 45],
  '555-california-street': [266, 55],
  '181-fremont': [247.6, 40],
  'ferry-building': [79, 110],
  'coit-tower': [64, 25],
  'st-marys-cathedral': [74.5, 55],
  'oracle-park': [45, 160],
  'chase-center': [38.1, 96],
});

/** Built like the landmarks, and on the map as part of a park or a square. */
const ROUND_THE_SQUARES: readonly PhotoMark[] = Object.freeze([
  { name: 'Asian Art Museum', x: 278.9, z: -151.7, heightM: 29, reachM: 64 },
  { name: 'Bill Graham Civic Auditorium', x: 161.3, z: 92.2, heightM: 32, reachM: 80 },
  { name: 'Davies Symphony Hall', x: -128.1, z: 140.4, heightM: 31.8, reachM: 78 },
  { name: 'Fairmont Hotel', x: 803, z: -1511, heightM: 99, reachM: 84 },
  { name: 'Grace Cathedral', x: 498.8, z: -1442.9, heightM: 75, reachM: 50 },
  { name: 'Pacific-Union Club', x: 683.2, z: -1484.6, heightM: 14.6, reachM: 32 },
  { name: 'Palace of Fine Arts', x: -2571, z: -2676, heightM: 49, reachM: 145 },
  { name: 'Saint Patrick Church', x: 1373.6, z: -745.1, heightM: 41, reachM: 28 },
  { name: 'Saints Peter and Paul Church', x: 787.3, z: -2528, heightM: 58.4, reachM: 30 },
  { name: 'San Francisco Main Library', x: 298.8, z: -27.2, heightM: 32, reachM: 64 },
  { name: 'San Francisco Museum of Modern Art', x: 1628, z: -782, heightM: 64.1, reachM: 60 },
  { name: 'Salesforce Transit Center', x: 1961.5, z: -1140, heightM: 28, reachM: 216 },
  { name: 'War Memorial Opera House', x: -155.4, z: 29.6, heightM: 43, reachM: 78 },
  { name: 'War Memorial Veterans Building', x: -164.1, z: -77.3, heightM: 30.4, reachM: 62 },
]);

export const PHOTO_MARKS: readonly PhotoMark[] = Object.freeze([
  ...LANDMARKS.flatMap(({ id, name, x, z }) => {
    const size = SIZES[id];
    if (size === undefined) return [];
    const [heightM, reachM] = size;
    return [Object.freeze({ name, x, z, heightM, reachM })];
  }),
  ...ROUND_THE_SQUARES,
  // Its south tower, from the water: that is the lowest ground beside it, see `footOf`.
  // On the deck it is known by the struts over the road, and by the tower at the other end.
  Object.freeze({
    name: 'Golden Gate Bridge',
    x: -5165.5,
    z: -3911,
    heightM: 227,
    reachM: 60,
    parts: Object.freeze([
      { x: -5165.5, z: -3911, upM: 100 },
      { x: -5283.8, z: -5189.5, upM: 186 },
      { x: -5283.8, z: -5189.5, upM: 100 },
    ]),
  }),
]);

/** The share of the frame's height it fills at least. */
const MIN_SHARE = 0.11;
/** What is looked at: well up, where the outline is, and clear of the roofs in between. */
const LOOK_AT = 0.82;
const STEP_M = 8;
/** However far away it is. Beyond a kilometre the steps grow longer instead. */
const MOST_STEPS = 130;
/** The wall one leans on is not in the way of the lens. */
const FIRST_M = 3;

const point = new Vector3();
const eye = new Vector3();

export function marksInShot(options: PhotoMarksOptions): readonly PhotoMark[] {
  const { camera, frame, groundAt, marks = PHOTO_MARKS } = options;
  camera.getWorldPosition(eye);
  const found: { readonly mark: PhotoMark; readonly share: number }[] = [];
  for (const mark of marks) {
    const footY = footOf(mark, groundAt);
    const { x, z, heightM, reachM, parts = [] } = mark;
    let most = 0;
    for (const at of [{ x, z, upM: heightM * LOOK_AT }, ...parts]) {
      const share = shareOf(at, footY, heightM, camera, frame);
      if (share <= most || share < MIN_SHARE) continue;
      if (isClear(at.x, footY + at.upM, at.z, reachM, groundAt)) most = share;
    }
    if (most > 0) found.push({ mark, share: most });
  }
  return found.sort((a, b) => b.share - a.share).map(({ mark }) => mark);
}

/** How much of the frame's height the whole of it would fill, `0` when `at` is outside. */
function shareOf(
  { x, z, upM }: PhotoPart,
  footY: number,
  heightM: number,
  camera: PerspectiveCamera,
  frame: PhotoFrame,
): number {
  point.set(x, footY + upM, z).applyMatrix4(camera.matrixWorldInverse);
  // Behind the lens a projection comes out the right way round again.
  if (point.z > -1) return 0;
  point.applyMatrix4(camera.projectionMatrix);
  const { x: across, y: top } = point;
  if (across < frame.left || across > frame.right) return 0;
  if (top < frame.bottom || top > frame.top) return 0;
  point.set(x, footY, z).applyMatrix4(camera.matrixWorldInverse);
  // Looking up from right under it, its foot is behind the lens: it fills the picture.
  if (point.z > -1) return 1;
  point.applyMatrix4(camera.projectionMatrix);
  return ((top - point.y) * heightM) / upM / Math.max(1e-3, frame.top - frame.bottom);
}

/** Beside it, because the height in the middle of it may be that of its own roof. */
function footOf({ x, z, reachM }: PhotoMark, groundAt: PhotoMarksOptions['groundAt']): number {
  const away = reachM + 12;
  return Math.min(
    groundAt(x + away, z),
    groundAt(x - away, z),
    groundAt(x, z + away),
    groundAt(x, z - away),
  );
}

function isClear(
  x: number,
  y: number,
  z: number,
  reachM: number,
  groundAt: PhotoMarksOptions['groundAt'],
): boolean {
  const farM = Math.hypot(x - eye.x, z - eye.z);
  const openM = farM - reachM;
  const stepM = Math.max(STEP_M, openM / MOST_STEPS);
  for (let atM = FIRST_M; atM < openM; atM += stepM) {
    const share = atM / farM;
    const ground = groundAt(eye.x + (x - eye.x) * share, eye.z + (z - eye.z) * share);
    if (ground > eye.y + (y - eye.y) * share) return false;
  }
  return true;
}
