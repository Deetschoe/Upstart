/**
 * The street lamp, generated.
 *
 * The packed `street-lamp.glb` cannot be used: its positions are 16-bit normalised with no scale
 * in the node, so everything past a metre was clipped when it was written and a 7.5 m lamp is a
 * stump lying across the pavement. This stands in its place at the height the manifest gives.
 */

import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export const LAMP_POST_MODEL_ID = 'mdl_blockstreetlamp';

const POLE_HEIGHT_M = 6.9;
const ARM_REACH_M = 1.7;
const SIDES = 6;

/** The middle of the lantern in the model's own frame. The arm reaches out over the road. */
export const LAMP_HEAD_OFFSET: Readonly<Vector3> = Object.freeze(
  new Vector3(0, POLE_HEIGHT_M - 0.1, ARM_REACH_M),
);

/** A point on the props atlas. */
export type AtlasPoint = readonly [u: number, v: number];

/** Builds the lamp. It shares the props' textured material, so a colour is a place on the atlas. */
export function buildLampPost(metal: AtlasPoint, lantern: AtlasPoint): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const face = new Vector3();
  const edge = new Vector3();

  const quad = (corners: readonly (readonly [number, number, number])[], at: AtlasPoint): void => {
    for (const [i, j, k] of [
      [0, 1, 2],
      [0, 2, 3],
    ] as const) {
      const triangle = [corners[i], corners[j], corners[k]];
      a.fromArray(triangle[0] ?? [0, 0, 0]);
      b.fromArray(triangle[1] ?? [0, 0, 0]);
      c.fromArray(triangle[2] ?? [0, 0, 0]);
      face.subVectors(b, a).cross(edge.subVectors(c, a)).normalize();
      for (const corner of [a, b, c]) {
        position.push(corner.x, corner.y, corner.z);
        normal.push(face.x, face.y, face.z);
        uv.push(at[0], at[1]);
      }
    }
  };

  const drum = (low: number, high: number, wide: number, narrow: number): void => {
    for (let side = 0; side < SIDES; side += 1) {
      const from = (side / SIDES) * Math.PI * 2;
      const to = ((side + 1) / SIDES) * Math.PI * 2;
      quad(
        [
          [Math.sin(from) * wide, low, Math.cos(from) * wide],
          [Math.sin(to) * wide, low, Math.cos(to) * wide],
          [Math.sin(to) * narrow, high, Math.cos(to) * narrow],
          [Math.sin(from) * narrow, high, Math.cos(from) * narrow],
        ],
        metal,
      );
    }
  };
  /** `under` colours the bottom face, which on the lantern is the glass. */
  const block = (
    half: number,
    low: number,
    high: number,
    near: number,
    far: number,
    under: AtlasPoint,
  ): void => {
    const l = -half;
    const r = half;
    quad(
      [
        [l, low, far],
        [r, low, far],
        [r, high, far],
        [l, high, far],
      ],
      metal,
    );
    quad(
      [
        [r, low, near],
        [l, low, near],
        [l, high, near],
        [r, high, near],
      ],
      metal,
    );
    quad(
      [
        [r, low, far],
        [r, low, near],
        [r, high, near],
        [r, high, far],
      ],
      metal,
    );
    quad(
      [
        [l, low, near],
        [l, low, far],
        [l, high, far],
        [l, high, near],
      ],
      metal,
    );
    quad(
      [
        [l, high, far],
        [r, high, far],
        [r, high, near],
        [l, high, near],
      ],
      metal,
    );
    quad(
      [
        [l, low, near],
        [r, low, near],
        [r, low, far],
        [l, low, far],
      ],
      under,
    );
  };

  drum(0, 0.5, 0.13, 0.11);
  drum(0.5, POLE_HEIGHT_M, 0.07, 0.045);
  block(0.045, POLE_HEIGHT_M - 0.06, POLE_HEIGHT_M + 0.04, 0, ARM_REACH_M - 0.3, metal);
  block(
    0.17,
    POLE_HEIGHT_M - 0.1,
    POLE_HEIGHT_M + 0.1,
    ARM_REACH_M - 0.4,
    ARM_REACH_M + 0.4,
    lantern,
  );

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
