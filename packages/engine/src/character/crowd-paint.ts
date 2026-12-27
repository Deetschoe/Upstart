/**
 * One face texture and two materials for everybody who is not the player.
 *
 * A face is a picture, so a face each meant a material each, and eight strangers took a street
 * over the whole frame's limit of twenty. Here they share an atlas: each has a cell of it, and
 * the texture coordinates in their own geometry say which. Fading cannot be a material setting
 * either, since that would fade all of them, so it is a number carried by the geometry.
 *
 * A cell holds only the part of the face that has anything drawn on it, which is why it is as
 * sharp as the texture of its own that it replaces: the forehead under the hair and the back of
 * the head are plain skin, and are pointed at the plain skin nearest to them.
 */

import {
  BufferAttribute,
  CanvasTexture,
  DoubleSide,
  MeshLambertMaterial,
  SRGBColorSpace,
  Uint8BufferAttribute,
  type BufferGeometry,
  type Mesh,
} from 'three';

import {
  FACE_TEXTURE_HEIGHT,
  FACE_TEXTURE_WIDTH,
  FACE_WHITE_STRIP_PX,
  facePy,
} from './face-layout.js';

const ATLAS_PX = 1024;
/** Powers of two, so no mipmap that matters averages one face into its neighbour. */
const CELL_WIDTH_PX = 512;
const CELL_HEIGHT_PX = 256;
const COLUMNS = ATLAS_PX / CELL_WIDTH_PX;
export const CROWD_CELLS = COLUMNS * (ATLAS_PX / CELL_HEIGHT_PX);

/** Of the full face drawing. Half is what a crowd's faces are painted at. */
export const CROWD_FACE_SCALE = CELL_WIDTH_PX / FACE_TEXTURE_WIDTH;
/**
 * Where the cell starts in the painted face: just above a row of the crowd's head
 * (`CROWD_HEAD_ROWS` has one at 0.225), so that no triangle is half in the cell and half
 * squeezed against its edge. The brows end below that row and the chin is at the other edge.
 */
const CROP_TOP_PX = Math.floor(facePy(0.225) * CROWD_FACE_SCALE) - 3;
const MARGIN_Y_PX = 3;
/** Nothing is drawn further out than this. The free column holds the white. */
const MARGIN_X_PX = 36;
/** For whatever is coloured by vertex alone. */
const WHITE_WIDTH_PX = 10;

const FADE_ATTRIBUTE = 'crowdFade';
const SOLID = 255;

/** One person's share. */
export interface CrowdCell {
  readonly index: number;
  /** Copies a face painted at {@link CROWD_FACE_SCALE} into the atlas. */
  show(face: HTMLCanvasElement): void;
  /** Points freshly written geometry, still laid out for a texture of its own, at this cell. */
  fit(geometry: BufferGeometry): void;
  /** 1 is solid, and costs nothing. Only this mesh changes. */
  fade(mesh: Mesh, opacity: number): void;
  /** Gives the cell to whoever comes next. Safe to call twice. */
  release(): void;
}

export interface CrowdPaint {
  /** What a new character's mesh starts with. */
  readonly material: MeshLambertMaterial;
  /** For the material budget: none until somebody has been painted. */
  readonly materialCount: number;
  readonly used: number;
  /** `null` when every cell is taken. */
  claim(): CrowdCell | null;
  dispose(): void;
}

function createAtlas(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  return canvas.getContext('2d');
}

function createFadingMaterial(map: CanvasTexture | null): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    name: 'crowd-body-fading',
    vertexColors: true,
    map,
    side: DoubleSide,
    transparent: true,
    // Two passes for a two-sided surface would show the back of the head through the face.
    forceSinglePass: true,
  });
  // An attribute and not a uniform: three uploads a built-in material's uniforms once for a run
  // of meshes that share it, so the second person fading would get the first one's opacity.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float ${FADE_ATTRIBUTE};\nvarying float vCrowdFade;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvCrowdFade = ${FADE_ATTRIBUTE};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCrowdFade;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a *= vCrowdFade;',
      );
  };
  return material;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function createCrowdPaint(): CrowdPaint {
  const atlas = createAtlas();
  const map = atlas === null ? null : new CanvasTexture(atlas.canvas);
  if (map !== null) {
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
  }
  const solid = new MeshLambertMaterial({
    name: 'crowd-body',
    vertexColors: true,
    map,
    side: DoubleSide,
  });
  const fading = createFadingMaterial(map);
  const taken: boolean[] = Array.from({ length: CROWD_CELLS }, () => false);
  let painted = false;

  const createCell = (index: number): CrowdCell => {
    const left = (index % COLUMNS) * CELL_WIDTH_PX;
    const top = Math.floor(index / COLUMNS) * CELL_HEIGHT_PX;
    let held = true;
    /** 0..255, as the attribute stores it. */
    let level = SOLID;
    return {
      index,
      show(face) {
        if (atlas === null || map === null || !held) return;
        atlas.drawImage(
          face,
          0,
          CROP_TOP_PX,
          CELL_WIDTH_PX,
          CELL_HEIGHT_PX,
          left,
          top,
          CELL_WIDTH_PX,
          CELL_HEIGHT_PX,
        );
        atlas.fillStyle = '#ffffff';
        atlas.fillRect(left, top, WHITE_WIDTH_PX, CELL_HEIGHT_PX);
        // Several faces moving in one frame are still one upload.
        map.needsUpdate = true;
      },
      fit(geometry) {
        const uv = geometry.getAttribute('uv');
        const white = FACE_WHITE_STRIP_PX / FACE_TEXTURE_HEIGHT;
        for (let vertex = 0; vertex < uv.count; vertex += 1) {
          const u = uv.getX(vertex);
          const v = uv.getY(vertex);
          const plain = v < white;
          const x = plain
            ? WHITE_WIDTH_PX / 2
            : clamp(u * CELL_WIDTH_PX, MARGIN_X_PX, CELL_WIDTH_PX - MARGIN_X_PX);
          const y = plain
            ? CELL_HEIGHT_PX / 2
            : clamp(
                (1 - v) * FACE_TEXTURE_HEIGHT * CROWD_FACE_SCALE - CROP_TOP_PX,
                MARGIN_Y_PX,
                CELL_HEIGHT_PX - MARGIN_Y_PX,
              );
          uv.setXY(vertex, (left + x) / ATLAS_PX, 1 - (top + y) / ATLAS_PX);
        }
        uv.needsUpdate = true;
        const fade = geometry.getAttribute(FADE_ATTRIBUTE);
        if (fade === undefined || fade.count !== uv.count) {
          // The builder has just freed the buffers of a geometry whose size changed, this one's
          // among them, so replacing it strands nothing on the graphics card.
          const levels = new Uint8Array(uv.count).fill(level);
          geometry.setAttribute(FADE_ATTRIBUTE, new Uint8BufferAttribute(levels, 1, true));
        }
      },
      fade(mesh, opacity) {
        const next = Math.round(clamp(opacity, 0, 1) * SOLID);
        if (next === level) return;
        level = next;
        mesh.material = level === SOLID ? solid : fading;
        const attribute = mesh.geometry.getAttribute(FADE_ATTRIBUTE);
        if (!(attribute instanceof BufferAttribute)) return;
        attribute.array.fill(level);
        attribute.needsUpdate = true;
      },
      release() {
        if (!held) return;
        held = false;
        taken[index] = false;
      },
    };
  };

  return {
    material: solid,
    get materialCount(): number {
      return painted ? 2 : 0;
    },
    get used(): number {
      return taken.filter(Boolean).length;
    },
    claim() {
      const index = taken.indexOf(false);
      if (index < 0) return null;
      taken[index] = true;
      painted = true;
      return createCell(index);
    },
    dispose() {
      solid.dispose();
      fading.dispose();
      map?.dispose();
    },
  };
}
