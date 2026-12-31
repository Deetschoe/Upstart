import { IDENTITY_QUATERNION, ZERO_VEC3 } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import type { LocalPlayerSnapshot } from './client.js';
import { createQuietSender } from './quiet.js';

const standing = (x = 0): LocalPlayerSnapshot => ({
  position: { x, y: 0, z: 0 },
  rotation: IDENTITY_QUATERNION,
  velocity: ZERO_VEC3,
  state: 'walking',
  vehicleId: null,
});
const walking = (x: number): LocalPlayerSnapshot => ({
  ...standing(x),
  velocity: { x: 1.5, y: 0, z: 0 },
});

/** Sixty frames a second for `seconds`, and how many of them went out. */
function sent(
  sender: ReturnType<typeof createQuietSender>,
  seconds: number,
  startMs: number,
  at: (second: number) => LocalPlayerSnapshot,
): LocalPlayerSnapshot[] {
  const out: LocalPlayerSnapshot[] = [];
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    const next = sender.next(at(frame / 60), startMs + (frame * 1000) / 60);
    if (next !== null) out.push(next);
  }
  return out;
}

describe('what is worth a message to friends', () => {
  it('is nothing at all while nobody is there', () => {
    const sender = createQuietSender({ company: () => 0, nearestM: () => null });
    expect(sent(sender, 10, 0, (s) => walking(s * 1.5))).toHaveLength(0);
  });

  it('is fifteen a second for somebody walking', () => {
    const sender = createQuietSender({ company: () => 1, nearestM: () => 5 });
    const count = sent(sender, 10, 0, (s) => walking(s * 1.5)).length;
    expect(count).toBeGreaterThan(145);
    expect(count).toBeLessThan(153);
  });

  it('is a third of that from the other end of town', () => {
    const sender = createQuietSender({ company: () => 1, nearestM: () => 900 });
    expect(sent(sender, 10, 0, (s) => walking(s * 1.5)).length).toBeLessThan(53);
  });

  it('is one a second for somebody along for the ride, and at once when they get out', () => {
    const sender = createQuietSender({ company: () => 1, nearestM: () => 1 });
    const riding = (s: number): LocalPlayerSnapshot => ({
      ...standing(s * 20),
      state: 'passenger',
    });
    expect(sent(sender, 10, 0, riding).length).toBeLessThan(12);
    const out = sent(sender, 1, 10_050, (s) => walking(200 + s));
    expect(out.length).toBeGreaterThan(13);
    expect(out[0]?.position.x).toBeCloseTo(200);
  });

  it('is a last word and then silence for somebody who stands', () => {
    const sender = createQuietSender({ company: () => 1, nearestM: () => 5 });
    sent(sender, 1, 0, (s) => walking(s * 1.5));
    const out = sent(sender, 60, 1000, () => standing(1.5));
    expect(out.length).toBeLessThan(4);
    expect(out.at(-1)?.velocity).toEqual(ZERO_VEC3);
    expect(sent(sender, 0.2, 61_000, (s) => walking(1.6 + s * 1.5)).length).toBeGreaterThan(1);
  });

  it('is said again to whoever has just come', () => {
    const sender = createQuietSender({ company: () => 1, nearestM: () => 5 });
    sent(sender, 2, 0, () => standing());
    expect(sent(sender, 2, 2000, () => standing())).toHaveLength(0);
    sender.greet();
    expect(sent(sender, 2, 4000, () => standing()).length).toBeGreaterThan(0);
  });
});
