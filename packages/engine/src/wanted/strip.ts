/**
 * What stops a car at four stars: a strip of spikes across the road, laid where nobody is looking.
 *
 * It is drawn the way the street's own things are, as a batch in the material of the cars, so
 * that the graphics card has met it before the first chase.
 */

import { BatchedMesh, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import { Shape } from '../traffic/shape.js';

export const STRIP_HALF_M = 3.4;
const TEETH = 13;

export interface Strip {
  readonly isOut: boolean;
  readonly x: number;
  readonly z: number;
  lay(x: number, z: number, headingRad: number, heightAt: (x: number, z: number) => number): void;
  lift(): void;
  /** Whether something this wide went over it between two moments. */
  isCrossed(from: Point, to: Point, halfWidthM: number): boolean;
  dispose(): void;
}

interface Point {
  readonly x: number;
  readonly z: number;
}

/** @param along How far down the road a point is from the strip, and `across` along the strip. */
export function crossesStrip(
  before: { readonly along: number; readonly across: number },
  after: { readonly along: number; readonly across: number },
  halfWidthM: number,
): boolean {
  const { along: a } = before;
  const { along: b } = after;
  if (a === b || a * b > 0) return false;
  const across = before.across + (after.across - before.across) * (a / (a - b));
  return Math.abs(across) < STRIP_HALF_M + halfWidthM;
}

function stripShape(): Shape {
  const shape = new Shape();
  const rubber = new Color(0x1c1e22);
  const steel = new Color(0xd9dde2);
  const warn = new Color(0xf0b429);
  shape.box([0, 0.025, 0], [STRIP_HALF_M * 2, 0.05, 0.42], rubber);
  for (const side of [-1, 1]) {
    shape.box([side * (STRIP_HALF_M + 0.16), 0.05, 0], [0.32, 0.1, 0.5], warn);
  }
  for (let i = 0; i < TEETH; i += 1) {
    const x = -STRIP_HALF_M + 0.28 + (i * (STRIP_HALF_M * 2 - 0.56)) / (TEETH - 1);
    shape.box([x, 0.095, i % 2 === 0 ? 0.1 : -0.1], [0.09, 0.1, 0.09], steel, 0, 0.1);
  }
  return shape;
}

export function createStrip(host: Pick<WorldHost, 'budget' | 'materials'>): Strip {
  const geometry = stripShape().build();
  const corners = geometry.getAttribute('position').count;
  const mesh = new BatchedMesh(1, corners, 0, host.materials.get('car-body'));
  const slot = mesh.addInstance(mesh.addGeometry(geometry));
  geometry.dispose();
  mesh.setColorAt(slot, new Color(0xffffff));
  mesh.name = 'spike-strip';
  mesh.sortObjects = false;
  mesh.perObjectFrustumCulled = true;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  host.budget.addBatched(
    'spike-strip',
    mesh,
    { triangles: corners / 3, instances: 1 },
    'What the police lay across the road at four stars',
  );
  const place = new Matrix4();
  const at = { x: 0, z: 0, headingRad: 0 };
  let isOut = false;

  const seenFrom = ({ x, z }: Point): { along: number; across: number } => {
    const sin = Math.sin(at.headingRad);
    const cos = Math.cos(at.headingRad);
    const dx = x - at.x;
    const dz = z - at.z;
    return { along: dx * sin + dz * cos, across: dx * cos - dz * sin };
  };

  return {
    get isOut() {
      return isOut;
    },
    get x() {
      return at.x;
    },
    get z() {
      return at.z;
    },
    lay(x, z, headingRad, heightAt): void {
      Object.assign(at, { x, z, headingRad });
      const sin = Math.sin(headingRad);
      const cos = Math.cos(headingRad);
      const rise = heightAt(x + sin, z + cos) - heightAt(x - sin, z - cos);
      const bank = heightAt(x + cos * 2, z - sin * 2) - heightAt(x - cos * 2, z + sin * 2);
      const turn = new Euler(-Math.atan(rise / 2), headingRad, Math.atan(bank / 4), 'YXZ');
      place.compose(
        new Vector3(x, heightAt(x, z) + 0.02, z),
        new Quaternion().setFromEuler(turn),
        new Vector3(1, 1, 1),
      );
      mesh.setMatrixAt(slot, place);
      mesh.visible = true;
      isOut = true;
    },
    lift(): void {
      isOut = false;
      mesh.visible = false;
    },
    isCrossed: (from, to, halfWidthM) =>
      isOut && crossesStrip(seenFrom(from), seenFrom(to), halfWidthM),
    dispose(): void {
      host.budget.remove('spike-strip');
      mesh.dispose();
    },
  };
}
