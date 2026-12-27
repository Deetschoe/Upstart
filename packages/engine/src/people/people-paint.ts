/**
 * The one material everybody in the street wears, and the one texture their faces are on.
 *
 * The same idea as `character/crowd-paint.ts`, which was made for a party of eight and brings two
 * materials of its own. This paints on the registry's shared `people` material instead, with four
 * times the cells at half the size, because a passer-by is rarely close enough to see a pupil.
 * The party borrows it while it is there, so a party on a busy street adds no material at all.
 */

import { CanvasTexture, DoubleSide, SRGBColorSpace, type MeshLambertMaterial } from 'three';

import { CROWD_FACE_SCALE, type CrowdCell, type CrowdPaint } from '../character/crowd-paint.js';
import { FACE_TEXTURE_HEIGHT, FACE_WHITE_STRIP_PX, facePy } from '../character/face-layout.js';

const ATLAS_PX = 1024;
/** What is cut out of a painted face, and the size it is kept at. */
const SOURCE_WIDTH_PX = 512;
const SOURCE_HEIGHT_PX = 256;
const CELL_WIDTH_PX = 256;
const CELL_HEIGHT_PX = 128;
const SHRINK = CELL_WIDTH_PX / SOURCE_WIDTH_PX;
const COLUMNS = ATLAS_PX / CELL_WIDTH_PX;
const CELLS = COLUMNS * (ATLAS_PX / CELL_HEIGHT_PX);
/** The last cell is never painted, so that things that are not people have white to sit on. */
export const PEOPLE_CELLS = CELLS - 1;

/** As `crowd-paint.ts` has it: just above a row of the crowd's head, clear of the brows. */
const CROP_TOP_PX = Math.floor(facePy(0.225) * CROWD_FACE_SCALE) - 3;
const MARGIN_X_PX = 36;
const MARGIN_Y_PX = 3;
const WHITE_WIDTH_PX = 10;

/** Where on the texture is plain white, for whatever is coloured by vertex alone. */
export const WHITE_SPOT = Object.freeze({
  u: 1 - CELL_WIDTH_PX / 2 / ATLAS_PX,
  v: CELL_HEIGHT_PX / 2 / ATLAS_PX,
});

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** Takes the registry's material and puts the faces on it. Disposing takes them off again. */
export function createPeoplePaint(material: MeshLambertMaterial): CrowdPaint {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  if (canvas !== null) {
    canvas.width = ATLAS_PX;
    canvas.height = ATLAS_PX;
  }
  const atlas = canvas?.getContext('2d') ?? null;
  const map = atlas === null ? null : new CanvasTexture(atlas.canvas);
  if (map !== null && atlas !== null) {
    atlas.fillStyle = '#ffffff';
    atlas.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
  }
  material.map = map;
  // Sleeves, brims and hair are open at the ends, and are looked into.
  material.side = DoubleSide;
  material.flatShading = false;
  material.needsUpdate = true;

  const taken: boolean[] = Array.from({ length: PEOPLE_CELLS }, () => false);

  const createCell = (index: number): CrowdCell => {
    const left = (index % COLUMNS) * CELL_WIDTH_PX;
    const top = Math.floor(index / COLUMNS) * CELL_HEIGHT_PX;
    let held = true;
    return {
      index,
      show(face) {
        if (atlas === null || map === null || !held) return;
        atlas.drawImage(
          face,
          0,
          CROP_TOP_PX,
          SOURCE_WIDTH_PX,
          SOURCE_HEIGHT_PX,
          left,
          top,
          CELL_WIDTH_PX,
          CELL_HEIGHT_PX,
        );
        atlas.fillStyle = '#ffffff';
        atlas.fillRect(left, top, WHITE_WIDTH_PX * SHRINK, CELL_HEIGHT_PX);
        map.needsUpdate = true;
      },
      fit(geometry) {
        const uv = geometry.getAttribute('uv');
        const white = FACE_WHITE_STRIP_PX / FACE_TEXTURE_HEIGHT;
        for (let vertex = 0; vertex < uv.count; vertex += 1) {
          const v = uv.getY(vertex);
          const plain = v < white;
          const x = plain
            ? WHITE_WIDTH_PX / 2
            : clamp(uv.getX(vertex) * SOURCE_WIDTH_PX, MARGIN_X_PX, SOURCE_WIDTH_PX - MARGIN_X_PX);
          const y = plain
            ? SOURCE_HEIGHT_PX / 2
            : clamp(
                (1 - v) * FACE_TEXTURE_HEIGHT * CROWD_FACE_SCALE - CROP_TOP_PX,
                MARGIN_Y_PX,
                SOURCE_HEIGHT_PX - MARGIN_Y_PX,
              );
          uv.setXY(vertex, (left + x * SHRINK) / ATLAS_PX, 1 - (top + y * SHRINK) / ATLAS_PX);
        }
        uv.needsUpdate = true;
      },
      // Nobody here dissolves: they come and go where nobody is looking.
      fade: () => undefined,
      release() {
        if (!held) return;
        held = false;
        taken[index] = false;
      },
    };
  };

  return {
    material,
    get materialCount() {
      return 1;
    },
    get used() {
      return taken.filter(Boolean).length;
    },
    claim() {
      const index = taken.indexOf(false);
      if (index < 0) return null;
      taken[index] = true;
      return createCell(index);
    },
    dispose() {
      // The material is the registry's, and outlives this.
      material.map = null;
      material.needsUpdate = true;
      map?.dispose();
    },
  };
}

let shared: CrowdPaint | null = null;

/** The street's paint while there is a street, for the party to borrow. */
export function streetPaint(): CrowdPaint | null {
  return shared;
}

export function lendStreetPaint(paint: CrowdPaint | null): void {
  shared = paint;
}
