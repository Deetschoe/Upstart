import { Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { createConfetti } from './confetti.js';
import { buildSection, SECTIONS } from './hall-build.js';
import { DESK } from './hall-plan.js';
import { createStamp, type StampMoment } from './stamp.js';

const MOST_TRIANGLES = 70_000;

describe('the stone of the hall', () => {
  it.each([false, true])('is whole, and not too much of it (night: %s)', (isNight) => {
    let triangles = 0;
    SECTIONS.forEach((_, index) => {
      const work = buildSection(index, isNight);
      let step = work.next();
      while (step.done !== true) step = work.next();
      const geometry = step.value;
      const position = geometry.getAttribute('position');
      triangles += (geometry.index?.count ?? position.count) / 3;
      for (const name of Object.keys(geometry.attributes)) {
        const { array } = geometry.getAttribute(name);
        expect(array.every(Number.isFinite), `${String(index)} ${name}`).toBe(true);
      }
    });
    expect(triangles).toBeGreaterThan(20_000);
    expect(triangles).toBeLessThan(MOST_TRIANGLES);
  });
});

describe('confetti', () => {
  it('flies, comes down on the floor, and is gone after a while', () => {
    const confetti = createConfetti(new MeshBasicMaterial(), () => 0);
    confetti.update(0.016);
    expect(confetti.mesh.visible).toBe(false);
    confetti.throw(0, 1.4, 0, 0, 4);
    confetti.update(0.016);
    expect(confetti.mesh.visible).toBe(true);
    for (let i = 0; i < 120; i += 1) confetti.update(1 / 30);
    const { array } = confetti.mesh.geometry.getAttribute('position');
    expect(array.every(Number.isFinite)).toBe(true);
    for (let i = 1; i < array.length; i += 3) expect(array[i] ?? 0).toBeGreaterThan(-0.2);
    for (let i = 0; i < 3000; i += 1) confetti.update(1 / 30);
    expect(confetti.mesh.visible).toBe(false);
  });
});

describe('the stamp', () => {
  it('comes down once, hands the paper over, and is ready for the next', () => {
    const stamp = createStamp(new MeshBasicMaterial(), { x: 0, y: 0, z: 0 });
    expect(stamp.meshes.every((mesh) => mesh instanceof Mesh)).toBe(true);
    const moments: StampMoment[] = [];
    const hand = { x: DESK.x - 1.2, y: 1, z: 0 };
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 60) stamp.update(1 / 60, hand, (m) => moments.push(m));
    };
    run(1);
    expect(moments).toEqual([]);
    stamp.press();
    expect(stamp.isBusy).toBe(true);
    // Pressing again meanwhile is not a second paper.
    stamp.press();
    run(12);
    expect(moments).toEqual(['hit', 'taken', 'next']);
    expect(stamp.isBusy).toBe(false);
  });
});
