import { MeshLambertMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import {
  BUILDING_KINDS,
  MAX_BUILDING_SCALE,
  MAX_PLACED_BUILDINGS,
  MIN_BUILDING_SCALE,
  buildingBlocker,
  buildingKind,
  createPlacedBuildings,
} from './placed-buildings.js';

function field(): ReturnType<typeof createPlacedBuildings> {
  return createPlacedBuildings(new MeshLambertMaterial({ vertexColors: true }));
}

describe('the building catalogue', () => {
  it('has a unique id for every kind, because a slot stores the id and not the index', () => {
    const ids = new Set(BUILDING_KINDS.map((kind) => kind.id));
    expect(ids.size).toBe(BUILDING_KINDS.length);
  });

  it('keeps every roof inside its own building', () => {
    // `roofM` is carved out of `heightM` rather than added on top of it. A kind that got
    // that backwards would paint the whole building the roof colour.
    for (const kind of BUILDING_KINDS) {
      expect(kind.roofM).toBeGreaterThan(0);
      expect(kind.roofM).toBeLessThan(kind.heightM);
    }
  });

  it('returns null for an id it does not have, rather than throwing', () => {
    expect(buildingKind('house')?.label).toBe('House');
    expect(buildingKind('cathedral')).toBeNull();
  });
});

describe('room for another', () => {
  it('is not where one stands already, and is right beside it', () => {
    const placed = field();
    const width = buildingKind('house')?.widthM ?? 0;
    expect(placed.isTaken('house', 0, 0, 0)).toBe(false);
    placed.place('house', 0, 0, 0, 0);
    expect(placed.isTaken('house', width / 2, 0, 0)).toBe(true);
    expect(placed.isTaken('house', width, 0, 0)).toBe(false);
    placed.remove(0);
    expect(placed.isTaken('house', 0, 0, 0)).toBe(false);
  });
});

describe('drawing', () => {
  it('is never culled as a whole, because it is measured while still empty', () => {
    expect(field().mesh.frustumCulled).toBe(false);
  });
});

describe('a placed building footprint', () => {
  const kind = {
    id: 'test',
    label: 'Test',
    widthM: 10,
    depthM: 4,
    heightM: 8,
    roofM: 1,
    wallColour: 0xffffff,
    roofColour: 0x000000,
  };

  it('is the unrotated rectangle when the building is unrotated', () => {
    const blocker = buildingBlocker(kind, {
      kindId: 'test',
      x: 100,
      y: 5,
      z: -50,
      yawRad: 0,
      scale: 1,
    });
    expect(blocker.minX).toBeCloseTo(95, 6);
    expect(blocker.maxX).toBeCloseTo(105, 6);
    expect(blocker.minZ).toBeCloseTo(-52, 6);
    expect(blocker.maxZ).toBeCloseTo(-48, 6);
    // Roof height is measured from the ground the building was placed on, not from zero.
    expect(blocker.maxY).toBeCloseTo(13, 6);
  });

  it('swaps its extents at a quarter turn', () => {
    const blocker = buildingBlocker(kind, {
      kindId: 'test',
      x: 0,
      y: 0,
      z: 0,
      yawRad: Math.PI / 2,
      scale: 1,
    });
    expect(blocker.maxX).toBeCloseTo(2, 6);
    expect(blocker.maxZ).toBeCloseTo(5, 6);
  });

  it('grows at 45°, where using the unrotated width would let a player through the corner', () => {
    // The whole reason this is a projection rather than a copy of width and depth. A 10x4
    // rectangle turned 45° spans (10+4)/2 * cos45 ~= 4.95 on both axes.
    const blocker = buildingBlocker(kind, {
      kindId: 'test',
      x: 0,
      y: 0,
      z: 0,
      yawRad: Math.PI / 4,
      scale: 1,
    });
    expect(blocker.maxX).toBeCloseTo(4.9497, 3);
    expect(blocker.maxZ).toBeCloseTo(4.9497, 3);
  });

  it('scales the footprint and the roof together', () => {
    const blocker = buildingBlocker(kind, {
      kindId: 'test',
      x: 0,
      y: 0,
      z: 0,
      yawRad: 0,
      scale: 2,
    });
    expect(blocker.maxX).toBeCloseTo(10, 6);
    expect(blocker.maxZ).toBeCloseTo(4, 6);
    expect(blocker.maxY).toBeCloseTo(16, 6);
  });
});

describe('the placed building field', () => {
  it('places a building and gives it a footprint in the same call', () => {
    const placed = field();
    const building = placed.place('house', 10, 2, -4, 0);
    expect(building?.kindId).toBe('house');
    expect(placed.items).toHaveLength(1);
    expect(placed.blockers).toHaveLength(1);
    expect(placed.blockers[0]?.maxY).toBeCloseTo(2 + 6.5, 6);
    placed.dispose();
  });

  it('refuses an unknown kind without touching the batch', () => {
    const placed = field();
    expect(placed.place('cathedral', 0, 0, 0, 0)).toBeNull();
    expect(placed.items).toHaveLength(0);
    expect(placed.blockers).toHaveLength(0);
    placed.dispose();
  });

  it('bumps the revision on every change, because the blocker caches watch it', () => {
    // A building placed under a stationary player has to invalidate the cache, and distance
    // cannot see that. This counter is the only signal that it happened.
    const placed = field();
    const before = placed.revision;
    placed.place('shed', 0, 0, 0, 0);
    const afterPlace = placed.revision;
    placed.adjust(0, { yawRad: 0.5 });
    const afterAdjust = placed.revision;
    placed.remove(0);

    expect(afterPlace).toBeGreaterThan(before);
    expect(afterAdjust).toBeGreaterThan(afterPlace);
    expect(placed.revision).toBeGreaterThan(afterAdjust);
    placed.dispose();
  });

  it('keeps items, footprints and instances in step when one is removed from the middle', () => {
    // Three parallel arrays and a splice. If they ever drift, a player walks into an
    // invisible wall where a deleted building used to be — so this is worth an assertion.
    const placed = field();
    placed.place('shed', 0, 0, 0, 0);
    placed.place('house', 40, 0, 0, 0);
    placed.place('tower', 80, 0, 0, 0);

    placed.remove(1);

    expect(placed.items.map((item) => item.kindId)).toEqual(['shed', 'tower']);
    expect(placed.blockers).toHaveLength(2);
    expect(placed.blockers[1]?.minX).toBeCloseTo(80 - 6, 6);
    placed.dispose();
  });

  it('adjusts a building in place and moves its footprint with it', () => {
    const placed = field();
    placed.place('store', 0, 0, 0, 0);
    placed.adjust(0, { yawRad: Math.PI / 2, y: 3, scale: 1 });

    const item = placed.items[0];
    expect(item?.scale).toBe(2);
    expect(item?.y).toBe(3);
    // Rotated a quarter turn, so the 12 m width now spans z and the 10 m depth spans x,
    // both doubled by the scale.
    expect(placed.blockers[0]?.maxX).toBeCloseTo(10, 6);
    expect(placed.blockers[0]?.maxZ).toBeCloseTo(12, 6);
    placed.dispose();
  });

  it('clamps scale at both ends rather than letting it invert', () => {
    const placed = field();
    placed.place('shed', 0, 0, 0, 0);
    for (let step = 0; step < 40; step += 1) {
      placed.adjust(0, { scale: -1 });
    }
    expect(placed.items[0]?.scale).toBe(MIN_BUILDING_SCALE);
    for (let step = 0; step < 80; step += 1) {
      placed.adjust(0, { scale: 1 });
    }
    expect(placed.items[0]?.scale).toBe(MAX_BUILDING_SCALE);
    placed.dispose();
  });

  it('ignores an adjustment or a removal aimed at nothing', () => {
    const placed = field();
    placed.place('shed', 0, 0, 0, 0);
    placed.adjust(9, { scale: 1 });
    placed.adjust(-1, { scale: 1 });
    placed.remove(9);
    expect(placed.items).toHaveLength(1);
    expect(placed.items[0]?.scale).toBe(1);
    placed.dispose();
  });

  it('finds the nearest building, and nothing at all past the radius', () => {
    const placed = field();
    placed.place('shed', 0, 0, 0, 0);
    placed.place('house', 30, 0, 0, 0);

    expect(placed.nearest(28, 0, 10)).toBe(1);
    expect(placed.nearest(2, 0, 10)).toBe(0);
    expect(placed.nearest(200, 200, 10)).toBe(-1);
    placed.dispose();
  });

  it('stops at the batch capacity instead of growing a buffer mid-frame', () => {
    const placed = field();
    for (let index = 0; index < MAX_PLACED_BUILDINGS; index += 1) {
      expect(placed.place('shed', index * 6, 0, 0, 0)).not.toBeNull();
    }
    expect(placed.place('shed', 0, 0, 90, 0)).toBeNull();
    expect(placed.items).toHaveLength(MAX_PLACED_BUILDINGS);
    placed.dispose();
  });
});
