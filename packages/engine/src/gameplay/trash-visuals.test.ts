import { BatchedMesh, Box3, Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import {
  CART_DAMAGE_STAGES,
  CART_KINDS,
  cartBodyGeometry,
  cartLidGeometry,
  cartMarkGeometry,
  cartTapeGeometry,
  pickupGeometry,
  pickupRingGeometry,
  scrapGeometries,
  tiedBagGeometry,
} from './trash-geometry.js';
import { HUSK_LINGER_S, createTrashVisuals, type TrashVisuals } from './trash-visuals.js';

/** Size of the scrap pool, which takes the first instance ids. */
const SCRAPS = 60;

function run(visuals: TrashVisuals, seconds: number): void {
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    visuals.update(1 / 60);
  }
}

function cartsBatch(visuals: TrashVisuals): BatchedMesh {
  const batch = visuals.group.children[0];
  if (!(batch instanceof BatchedMesh)) throw new Error('expected a batch');
  return batch;
}

describe('trash geometry', () => {
  it('builds finite, non-empty shapes with matching attributes', () => {
    const shapes = [
      ...CART_KINDS.flatMap((kind) => [
        cartBodyGeometry(kind, 0, false),
        cartBodyGeometry(kind, CART_DAMAGE_STAGES - 1, true),
        cartLidGeometry(kind),
        cartMarkGeometry(kind, 1),
        cartTapeGeometry(kind),
      ]),
      tiedBagGeometry(),
      ...scrapGeometries(),
      pickupGeometry('food'),
      pickupGeometry('drink'),
      pickupGeometry('building'),
      pickupRingGeometry(),
    ];
    for (const shape of shapes) {
      const count = shape.getAttribute('position').count;
      expect(count).toBeGreaterThan(0);
      expect(shape.getAttribute('normal').count).toBe(count);
      expect(shape.getAttribute('color').count).toBe(count);
      expect(Array.from(shape.getAttribute('position').array).every(Number.isFinite)).toBe(true);
      expect(Array.from(shape.getAttribute('color').array).every((c) => c >= 0)).toBe(true);
    }
  });

  it('is about a metre of cart, standing on the ground, and cheap', () => {
    for (const kind of CART_KINDS) {
      const body = cartBodyGeometry(kind, 0, false);
      const box = body.boundingBox ?? new Box3();
      expect(box.min.y).toBeCloseTo(0, 1);
      expect(box.max.y).toBeGreaterThan(0.9);
      expect(box.max.y).toBeLessThan(1.1);
      expect(body.getAttribute('position').count / 3).toBeLessThan(420);
    }
  });
});

describe('trash motion', () => {
  it('rocks away from the blow, never through the pavement, and settles still', () => {
    const visuals = createTrashVisuals();
    const cart = visuals.addCart(0, 0, 5, 'recycling', 0, 0);
    run(visuals, 1);
    const batch = cartsBatch(visuals);
    // The scrap pool is allocated first, so the cart's body is the next instance.
    const body = SCRAPS;
    const pose = new Matrix4();
    visuals.hit(cart, 0, 1);
    let furthest = 0;
    for (let frame = 0; frame < 240; frame += 1) {
      visuals.update(1 / 60);
      batch.getMatrixAt(body, pose);
      const { elements } = pose;
      // The y axis of the cart, leaning along +z.
      furthest = Math.max(furthest, elements[6] ?? 0);
      expect(elements[13]).toBeGreaterThanOrEqual(5 - 1e-6);
    }
    expect(furthest).toBeGreaterThan(0.12);
    batch.getMatrixAt(body, pose);
    expect(Math.abs(pose.elements[6] ?? 1)).toBeLessThan(0.01);
  });

  it('leaves a husk for a while, then gives every instance back', () => {
    const visuals = createTrashVisuals();
    const batch = cartsBatch(visuals);
    const before = batch.instanceCount;
    const cart = visuals.addCart(0, 0, 0, 'compost', 0, 0);
    let landed = 0;
    visuals.onLanded = () => {
      landed += 1;
    };
    visuals.burst(cart, 0, 1, null, 3, true);
    run(visuals, HUSK_LINGER_S - 1);
    expect(visuals.husks).toBe(1);
    expect(landed).toBe(1);
    run(visuals, 4);
    expect(visuals.husks).toBe(0);
    expect(batch.instanceCount).toBe(before);
  });

  it('survives a frame that took a second', () => {
    const visuals = createTrashVisuals();
    const cart = visuals.addCart(0, 0, 0, 'landfill', 0, 0);
    visuals.hit(cart, 1, 0);
    for (let frame = 0; frame < 20; frame += 1) {
      visuals.update(1);
    }
    const pose = new Matrix4();
    cartsBatch(visuals).getMatrixAt(SCRAPS, pose);
    expect(pose.elements.every(Number.isFinite)).toBe(true);
  });

  it('grows past its first capacity instead of throwing', () => {
    const visuals = createTrashVisuals();
    for (let index = 0; index < 300; index += 1) {
      visuals.addCart(index * 2, 0, 0, 'landfill', 0, 0);
      visuals.addPickup('food');
    }
    run(visuals, 0.1);
    visuals.clear();
    visuals.dispose();
  });
});
