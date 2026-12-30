import { describe, expect, it } from 'vitest';

import { dice } from '../places/sheet.js';
import { createHerd, type Act, type Herd, type Noise } from './lion-mind.js';
import { WATER_Y } from './wharf-plan.js';

const RAIL = [692, -3548] as const;
const STEP_S = 1 / 30;

function herdOf(seed: number): { herd: Herd; heard: Map<Noise, number> } {
  const heard = new Map<Noise, number>();
  const herd = createHerd(
    dice(seed),
    RAIL,
    (x, z) => Math.hypot(x - 670, z + 3534) > 48,
    (noise) => heard.set(noise, (heard.get(noise) ?? 0) + 1),
  );
  return { herd, heard };
}

function live(herd: Herd, seconds: number, each: (t: number) => void = () => undefined): void {
  for (let t = 0; t < seconds; t += STEP_S) {
    herd.step(STEP_S, null, 0, t);
    each(t);
  }
}

describe('the sea lions of K-Dock', () => {
  it('are between thirty and sixty, of every kind', () => {
    const { herd } = herdOf(1);
    expect(herd.lions.length).toBeGreaterThanOrEqual(30);
    expect(herd.lions.length).toBeLessThanOrEqual(60);
    expect(new Set(herd.lions.map(({ kind }) => kind)).size).toBe(4);
  });

  it('do everything a sea lion does within five minutes, and make a noise about it', () => {
    const { herd, heard } = herdOf(2);
    const seen = new Set<Act>();
    live(herd, 300, () => {
      for (const { act } of herd.lions) seen.add(act);
    });
    for (const act of [
      'sleep',
      'side',
      'sit',
      'bark',
      'scratch',
      'stretch',
      'fight',
      'shake',
      'slide',
      'climb',
      'swim',
      'leap',
    ] as const)
      expect(seen, act).toContain(act);
    expect(heard.get('bark') ?? 0).toBeGreaterThan(30);
    expect((heard.get('splash') ?? 0) + (heard.get('plop') ?? 0)).toBeGreaterThan(3);
  });

  it('are never all in the water, and never lost, however long it goes on', () => {
    const { herd } = herdOf(3);
    let fewest = herd.lions.length;
    live(herd, 900, (t) => {
      if (t < 5) return;
      fewest = Math.min(fewest, herd.lions.filter(({ raft }) => raft >= 0).length);
    });
    expect(fewest).toBeGreaterThan(herd.lions.length * 0.4);
    for (const lion of herd.lions) {
      expect(Number.isFinite(lion.x + lion.y + lion.z + lion.yaw)).toBe(true);
      expect(Math.hypot(lion.x - RAIL[0], lion.z - RAIL[1])).toBeLessThan(140);
      if (lion.raft >= 0 && lion.act !== 'climb' && lion.act !== 'slide')
        expect(lion.y).toBeGreaterThan(WATER_Y - 0.1);
    }
  });

  it('are never twice the same', () => {
    const [a, b] = [herdOf(4).herd, herdOf(5).herd];
    live(a, 60);
    live(b, 60);
    const acts = (herd: Herd): string => herd.lions.map(({ act }) => act).join();
    expect(acts(a)).not.toBe(acts(b));
  });

  it('take to the water when somebody lands among them, and come back once left alone', () => {
    const { herd } = herdOf(6);
    live(herd, 5);
    const crews = herd.rafts.map((_, i) => herd.lions.filter(({ raft }) => raft === i).length);
    const busiest = crews.indexOf(Math.max(...crews));
    const raft = herd.rafts[busiest];
    if (raft === undefined) throw new Error('no float');
    const on = (): number => herd.lions.filter((one) => one.raft === busiest).length;
    const before = on();
    expect(before).toBeGreaterThan(3);
    for (let t = 0; t < 12; t += STEP_S)
      herd.step(STEP_S, { x: raft.x, y: 0.5, z: raft.z }, 0, 5 + t);
    expect(on()).toBeLessThan(before / 3);
    let most = 0;
    live(herd, 420, () => {
      most = Math.max(most, on());
    });
    expect(most).toBeGreaterThan(before / 3);
  });

  it('lift their heads at a horn on the street, and some of them answer it', () => {
    const { herd } = herdOf(5);
    live(herd, 20);
    const asleep = herd.lions.filter(({ act, raft }) => raft >= 0 && act === 'sleep');
    expect(asleep.length).toBeGreaterThan(3);
    herd.startle(RAIL[0], RAIL[1], 2);
    expect(asleep.every(({ act }) => act === 'sleep')).toBe(true);
    herd.startle(RAIL[0], RAIL[1], 120);
    expect(asleep.every(({ act }) => act === 'sit')).toBe(true);
    herd.startle(RAIL[0], RAIL[1], 120);
    expect(herd.lions.some(({ act }) => act === 'bark')).toBe(true);
  });
});
