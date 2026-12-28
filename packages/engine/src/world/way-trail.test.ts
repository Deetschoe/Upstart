import { Scene, type BufferAttribute, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { markerOpacity } from '../hud/target-marker.js';
import { SceneBudget } from '../render/scene-budget.js';
import type { Way } from './route.js';
import { asideOf, createWayTrail, type TrailFrame } from './way-trail.js';
import { formatAway } from './waypoint.js';

/** 200 m due east along the middle of a street. */
const EAST: Way = Object.freeze({
  xz: [0, 0, 200, 0],
  alongM: [0, 200],
  sideM: [3, 3],
  lengthM: 200,
  turns: [],
});

const frame = (over: Partial<TrailFrame> = {}): TrailFrame => ({
  way: EAST,
  atM: 10,
  x: 10,
  z: 6,
  byCar: false,
  leftM: 190,
  groundAt: () => 5,
  ...over,
});

function trail(): {
  update: (over?: Partial<TrailFrame>) => void;
  mesh: Mesh;
  seen: () => number[][];
} {
  const scene = new Scene();
  const made = createWayTrail(new SceneBudget(scene));
  const mesh = scene.children[0] as Mesh;
  return {
    mesh,
    update: (over) => {
      made.update(frame(over));
    },
    /** The middle of every arrow head that can be seen: `x, y, z`. */
    seen: () => {
      const position = mesh.geometry.getAttribute('position') as BufferAttribute;
      const colour = mesh.geometry.getAttribute('color') as BufferAttribute;
      const found: number[][] = [];
      for (let at = 0; at < position.count; at += 8) {
        if (colour.getW(at) > 0)
          found.push([position.getX(at), position.getY(at), position.getZ(at)]);
      }
      return found.sort((a, b) => a[0]! - b[0]!);
    },
  };
}

describe('chalk along the way', () => {
  it('lies ahead, on the ground, on the side of the street somebody walks on', () => {
    const { update, mesh, seen } = trail();
    for (let i = 0; i < 20; i += 1) update();
    expect(mesh.visible).toBe(true);
    const heads = seen();
    expect(heads.length).toBeGreaterThan(10);
    for (const [x, y, z] of heads) {
      expect(x).toBeGreaterThan(12);
      expect(x).toBeLessThan(80);
      expect(y).toBeGreaterThan(5);
      expect(y).toBeLessThan(5.2);
      expect(z).toBeCloseTo(6);
    }
  });

  it('stays where it was laid while they walk over it', () => {
    const { update, seen } = trail();
    for (let i = 0; i < 20; i += 1) update();
    const before = seen().map(([x]) => x!.toFixed(2));
    for (let i = 0; i < 20; i += 1) update({ atM: 22, x: 22 });
    const after = seen().map(([x]) => x!.toFixed(2));
    expect(before.filter((x) => after.includes(x)).length).toBeGreaterThan(8);
    expect(Math.min(...after.map(Number))).toBeGreaterThan(24);
  });

  it('asks for no more than a few heights a frame', () => {
    const { update } = trail();
    let asked = 0;
    update({ groundAt: () => (asked += 1) * 0 });
    expect(asked).toBeLessThanOrEqual(4);
  });

  it('is gone when there is no way', () => {
    const { update, mesh } = trail();
    update();
    update({ way: null });
    expect(mesh.visible).toBe(false);
  });

  it('knows right from left', () => {
    expect(asideOf(EAST, 50, 50, 4)).toBeCloseTo(4);
    expect(asideOf(EAST, 50, 50, -4)).toBeCloseTo(-4);
  });
});

describe('the sign over the place', () => {
  it('gives way to the beam', () => {
    expect(markerOpacity(300)).toBe(1);
    expect(markerOpacity(42)).toBeCloseTo(0.5);
    expect(markerOpacity(10)).toBe(0);
  });
});

describe('how far it still is', () => {
  it('is whole tens, then tenths of a kilometre', () => {
    expect(formatAway(3)).toBe('10 m');
    expect(formatAway(344)).toBe('340 m');
    expect(formatAway(1449)).toBe('1.4 km');
  });
});
