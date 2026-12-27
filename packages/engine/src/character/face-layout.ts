/**
 * Where the face is, in metres, and where that is in the face texture.
 *
 * Shared by the geometry that carries the features and the canvas that draws them: a nose and
 * the shadow under it have to agree about where the nose is. Heights are above the chin and
 * sideways is towards the character's own left, both before the head is scaled.
 */

import type { CharacterLook } from './look.js';
import { slide, type Uv } from './mesh-builder.js';

export const FACE_TEXTURE_WIDTH = 1024;
export const FACE_TEXTURE_HEIGHT = 768;
/** Wide enough to reach behind the ears, so the edge of the drawing is plain skin all round. */
export const FACE_PX_PER_M = 2200;
/** The strip under the face that stays white, for everything coloured by vertex alone. */
export const FACE_WHITE_STRIP_PX = 64;

/** Chin to crown. */
export const HEAD_HEIGHT_M = 0.3;
const TOP_MARGIN_PX = 22;

export function facePx(x: number): number {
  return FACE_TEXTURE_WIDTH / 2 + x * FACE_PX_PER_M;
}
export function facePy(y: number): number {
  return TOP_MARGIN_PX + (HEAD_HEIGHT_M - y) * FACE_PX_PER_M;
}
export function faceUv(x: number, y: number): Uv {
  return [facePx(x) / FACE_TEXTURE_WIDTH, 1 - facePy(y) / FACE_TEXTURE_HEIGHT];
}

/** Bare skin, well away from anything drawn. */
export const SKIN_UV: Uv = Object.freeze([0.012, 1 - facePy(0.2) / FACE_TEXTURE_HEIGHT]);
export const WHITE_UV: Uv = Object.freeze([0.5, FACE_WHITE_STRIP_PX / 2 / FACE_TEXTURE_HEIGHT]);

export interface FaceMeasures {
  /** Centre of an eye from the middle of the face. */
  readonly eyeX: number;
  readonly eyeY: number;
  readonly eyeHalfWidth: number;
  readonly eyeHalfHeight: number;
  readonly browY: number;
  readonly noseY: number;
  readonly mouthY: number;
}

const EYE_ASPECTS: Readonly<Record<CharacterLook['eyeShape'], readonly [number, number]>> =
  Object.freeze({
    round: [0.0235, 0.0232],
    almond: [0.0272, 0.0182],
    sleepy: [0.0248, 0.0212],
    wide: [0.0252, 0.0278],
  });

export function measureFace(look: CharacterLook): FaceMeasures {
  const size = slide(look.eyeSize, 0.74, 1, 1.24);
  const [halfWidth, halfHeight] = EYE_ASPECTS[look.eyeShape];
  const eyeHalfWidth = halfWidth * size;
  const eyeHalfHeight = halfHeight * size;
  const eyeY = 0.142;
  return {
    // Never closer than a nose's width, or the biggest eyes on the narrowest spacing touch.
    eyeX: Math.max(slide(look.eyeSpacing, 0.036, 0.0435, 0.053), eyeHalfWidth + 0.0075),
    eyeY,
    eyeHalfWidth,
    eyeHalfHeight,
    browY: eyeY + Math.max(0.03, eyeHalfHeight + 0.0125),
    noseY: 0.1,
    mouthY: 0.056,
  };
}
