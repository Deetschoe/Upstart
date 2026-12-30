import { MeshBasicMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import type { Blocker } from '../world/blockers.js';
import { shoreAt } from './coast-plan.js';
import type { CoastNow } from './part.js';
import { RIDGES, eight, fly, wingOf, type Doing, type Wing } from './soaring.js';
import { createWings } from './wings.js';

const DAY = { sunUp: 0.7, x: 0, z: 0 };
const sand = (): number => 2;

function flown(wing: Wing, seconds: number, now = DAY, each?: (wing: Wing) => void): void {
  for (let s = 0; s < seconds; s += 0.05) {
    fly(wing, 0.05, now, sand);
    each?.(wing);
  }
}
const lander = (): Wing =>
  wingOf(
    RIDGES.find(({ landing }) => landing !== null)!,
    40,
  );

describe('the paragliders', () => {
  it('fly an eight along the ridge and turn out over the water at both ends', () => {
    for (const ridge of RIDGES) {
      const inland = (t: number): number => {
        const [x, , z] = eight(ridge, t, 40);
        return (x - ridge.x) * ridge.alongZ - (z - ridge.z) * ridge.alongX;
      };
      const bend = (t: number): number =>
        ridge.isBeach ? shoreAt(eight(ridge, t, 40)[2]) - shoreAt(ridge.z) : 0;
      for (const end of [Math.PI / 2, (Math.PI * 3) / 2]) {
        // The sea is to the west: towards less.
        const [before, after] = [inland(end - 0.3) - bend(end - 0.3), inland(end + 0.3) - bend(end + 0.3)]; // prettier-ignore
        expect(after).toBeLessThan(before);
      }
    }
  });

  it('keep off the water and the ground, lean into the turns and never jump', () => {
    for (const ridge of RIDGES) {
      const wing = wingOf(ridge, 40);
      let last = [wing.x, wing.y, wing.z] as const;
      let [left, right] = [0, 0];
      flown(wing, 200, DAY, ({ x, y, z, bankRad, doing }) => {
        expect(Math.hypot(x - last[0], y - last[1], z - last[2])).toBeLessThan(1.2);
        expect(y).toBeGreaterThan(0.5);
        if (doing === 'soar') expect(y).toBeGreaterThan(30);
        last = [x, y, z];
        [left, right] = [Math.max(left, bankRad), Math.max(right, -bankRad)];
      });
      expect(left).toBeGreaterThan(0.12);
      expect(right).toBeGreaterThan(0.12);
      expect(Math.max(left, right)).toBeLessThan(0.63);
    }
  });

  it('come down on the dry sand, stand there facing the sea, and go up again', () => {
    const wing = lander();
    const seen: Doing[] = [];
    flown(wing, 240, DAY, ({ doing, x, y, z, headingRad }) => {
      if (seen.at(-1) !== doing) seen.push(doing);
      if (doing !== 'stand' || wing.stoodS > 10) return;
      expect(y).toBe(2);
      expect(x - shoreAt(z)).toBeGreaterThan(15);
      expect(Math.sin(headingRad)).toBeLessThan(-0.99);
    });
    expect(seen.slice(0, 5)).toEqual(['soar', 'down', 'stand', 'up', 'soar']);
  });

  it('do not come down on anybody, nor when the sun is nearly gone', () => {
    const { x, z } = RIDGES.find(({ landing }) => landing !== null)!.landing!;
    for (const now of [
      { ...DAY, x: x + 3, z },
      { ...DAY, sunUp: 0.02 },
    ]) {
      const wing = lander();
      flown(wing, 200, now, ({ doing }) => {
        expect(doing).toBe('soar');
      });
    }
  });
});

describe('what is seen of them', () => {
  const host = { groundAt: sand, materials: { get: () => new MeshBasicMaterial() } } as unknown as Parameters<typeof createWings>[0]; // prettier-ignore
  const camera = new PerspectiveCamera();
  const nowAt = (sunUp: number, elapsedS: number, x = -8230, z = 700): CoastNow => {
    camera.position.set(x, 4, z);
    camera.lookAt(x, 30, z + 40);
    return { deltaS: 0.05, elapsedS, sunUp, x, y: 2, z, camera } as unknown as CoastNow;
  };

  it('is one draw of very few triangles', () => {
    const wings = createWings(host);
    expect(Array.isArray(wings.mesh.material)).toBe(false);
    expect(wings.triangles).toBeLessThan(1500);
    wings.dispose();
  });

  it('is there by day and in the last sun, and gone when it is dark', () => {
    for (const [sunUp, isThere] of [
      [0.8, true],
      [0.05, true],
      [-0.2, false],
      [-0.9, false],
    ] as const) {
      // prettier-ignore
      const wings = createWings(host);
      wings.step(nowAt(sunUp, 0));
      expect(wings.mesh.visible).toBe(isThere);
      wings.dispose();
    }
    const late = createWings(host);
    late.step(nowAt(0.1, 0));
    late.step(nowAt(-0.2, 0.05));
    expect(late.mesh.visible).toBe(false);
    late.dispose();
  });

  it('has no corner that is not a number, whichever of them is near', () => {
    const wings = createWings(host);
    for (let n = 0; n < 4000; n += 1) wings.step(nowAt(0.6, n * 0.05));
    const { array } = wings.mesh.geometry.getAttribute('position');
    expect(array.every((value) => Number.isFinite(value))).toBe(true);
    wings.dispose();
  });

  it('is in the way only with its feet on the sand', () => {
    const wings = createWings(host);
    const counts = new Set<number>();
    for (let n = 0; n < 4000; n += 1) {
      wings.step(nowAt(0.6, n * 0.05));
      const out: Blocker[] = [];
      wings.collectMovers(-8230, 700, 60, out);
      for (const { maxY } of out) expect(maxY).toBeLessThan(5);
      counts.add(out.length);
    }
    expect([...counts].sort()).toEqual([0, 1]);
    wings.dispose();
  });
});
