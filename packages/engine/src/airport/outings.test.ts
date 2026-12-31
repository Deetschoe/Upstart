import { Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import type { WorldFrame, WorldHost, WorldPose } from '../runtime/world-layer.js';

import { countersOf } from './counters.js';
import type { Figures } from './figures.js';
import { SOLID } from './hall-plan.js';
import { HEIGHTS } from './heights.js';
import { createOutings, hallOf, LIFT_SPOT, type OutingsHere } from './outings.js';
import { pigAt, type Pig } from './pig.js';
import { FLOOR_Y, type TerminalId } from './site.js';
import {
  insideTerminal,
  localA,
  localB,
  terminalOf,
  TERMINALS,
  worldX,
  worldZ,
} from './terminals.js';
import { createTrain, GUIDE_Y, STATIONS } from './train.js';

const noFigures = (): Figures => ({
  mesh: new Mesh(),
  count: 0,
  clear: () => undefined,
  put: () => undefined,
  show: () => undefined,
});
const noPig: Pig = {
  prompt: '',
  update: () => undefined,
  isNear: () => false,
  pet: () => undefined,
  dispose: () => undefined,
};

function bench(dollars = 100, slots: (string | null)[] = [null, null]) {
  let money = dollars;
  let meals = 0;
  const notes: string[] = [];
  const player = { x: 0, y: FLOOR_Y, z: 0, alive: true, mode: 'onFoot', flying: false };
  const quiet = { play: () => undefined, doorChime: () => undefined, cue: () => true };
  const move = ({ x, z }: WorldPose, y = FLOOR_Y): void => {
    Object.assign(player, { x, y, z });
  };
  const host = {
    mixer: quiet,
    budget: { addMergedStatic: () => undefined, remove: () => undefined },
    haptics: quiet,
    note: (text: string) => notes.push(text),
    eat: () => {
      meals += 1;
    },
    movePlayer: move,
    whisk: (pose: WorldPose, y: number, onThere: () => void) => {
      onThere();
      move(pose, y);
    },
    wallet: {
      spend(amount: number) {
        if (amount > money) return false;
        money -= amount;
        return true;
      },
    },
    inventory: {
      get full() {
        return !slots.includes(null);
      },
      add(kind: string) {
        slots[slots.indexOf(null)] = kind;
        return true;
      },
    },
  };
  const train = createTrain();
  const outings = createOutings(host as unknown as WorldHost, train, noPig, noFigures);
  const here: OutingsHere = { terminal: 't2', isInside: true, isBusy: false, from: null };
  const camera = new Object3D();
  const step = (more: Partial<OutingsHere> = {}, deltaS = 0.02): void => {
    train.update(deltaS);
    const frame = { deltaS, elapsedS: 0, world: 'city', camera, player: { ...player } };
    outings.update(frame as unknown as WorldFrame, { ...here, ...more });
  };
  const stand = (id: TerminalId, a: number, b: number, more: Partial<OutingsHere> = {}): void => {
    const t = terminalOf(id);
    move({ x: worldX(t, a, b), z: worldZ(t, a, b), headingRad: 0 });
    step({ terminal: id, ...more });
  };
  return {
    outings, player, notes, slots, step, stand,
    get money() { return money; },
    get meals() { return meals; },
  }; // prettier-ignore
}

describe('the counters', () => {
  it('can be stood at in every terminal', () => {
    for (const t of TERMINALS) {
      const walls = SOLID.find(({ terminal }) => terminal.id === t.id)?.blockers ?? [];
      for (const { id, a, b } of [...countersOf(t), { id: 'lift', ...LIFT_SPOT }]) {
        const [x, z] = [worldX(t, a, b), worldZ(t, a, b)];
        expect(insideTerminal(t, a, b), `${t.id} ${id}`).toBe(true);
        const isShut = walls.some(
          (w) => x > w.minX - 0.1 && x < w.maxX + 0.1 && z > w.minZ - 0.1 && z < w.maxZ + 0.1,
        );
        expect(isShut, `${t.id} ${id}`).toBe(false);
      }
    }
  });

  it('takes the money and says something else the second time', () => {
    const b = bench(30);
    const news = countersOf(terminalOf('t2')).find(({ gives }) => gives === 'meal');
    if (news === undefined) throw new Error('nothing to eat');
    b.stand('t2', news.a, news.b);
    expect(b.outings.prompt()).toBe(news.prompt);
    expect(b.outings.interact()).toBe(true);
    expect(b.money).toBe(30 - news.cost);
    expect(b.meals).toBe(1);
    b.outings.interact();
    expect(b.notes[0]).not.toBe(b.notes[1]);
  });

  it('sells nothing to an empty wallet or a full bag', () => {
    const coffee = countersOf(terminalOf('t2')).find(({ gives }) => gives === 'coffee');
    if (coffee === undefined) throw new Error('no coffee');
    const poor = bench(2);
    poor.stand('t2', coffee.a, coffee.b);
    poor.outings.interact();
    expect([poor.money, poor.slots[0]]).toEqual([2, null]);
    const full = bench(50, ['drink', 'drink']);
    full.stand('t2', coffee.a, coffee.b);
    full.outings.interact();
    expect(full.money).toBe(50);
  });

  it('waits while there is something to do for the flight', () => {
    const b = bench();
    const [one] = countersOf(terminalOf('t2'));
    b.stand('t2', one?.a ?? 0, one?.b ?? 0, { isBusy: true });
    expect(b.outings.prompt()).toBeNull();
  });
});

describe('the AirTrain', () => {
  it('goes from one hall round to the next', () => {
    const b = bench();
    b.stand('t2', LIFT_SPOT.a, LIFT_SPOT.b);
    expect(b.outings.prompt()).toBe('to take the AirTrain');
    b.outings.interact();
    expect(b.outings.inSeat).toBe(true);
    expect(b.player.y).toBe(GUIDE_Y);
    b.step({ isInside: false });
    expect(b.outings.prompt()).toBe('to get off at Terminal 2');
    const seen = new Set<string>();
    for (let n = 0; n < 60 * 150; n += 1) {
      b.step({ isInside: false }, 1 / 60);
      const prompt = b.outings.prompt();
      if (prompt !== null) seen.add(prompt);
      if (prompt === 'to get off at Terminal 1') break;
    }
    expect(seen.has('to get off at Terminal 1')).toBe(true);
    b.outings.interact();
    expect(b.outings.inSeat).toBe(false);
    const t1 = terminalOf('t1');
    const [a, across] = [localA(t1, b.player.x, b.player.z), localB(t1, b.player.x, b.player.z)];
    expect(insideTerminal(t1, a, across)).toBe(true);
    expect(b.player.y).toBe(FLOOR_Y);
  });

  it('stops for every station in one round', () => {
    const train = createTrain();
    const stops = new Set<string>();
    for (let n = 0; n < 60 * 240; n += 1) {
      train.update(1 / 60);
      if (train.stop !== null) {
        stops.add(train.stop.name);
        expect(train.bound).toBe(train.stop);
      }
      expect(train.bound).not.toBeNull();
    }
    expect(stops.size).toBe(STATIONS.length);
  });

  it('lets somebody with a pass out at the half their gate is in', () => {
    expect(hallOf('INTERNATIONAL', 'intlG').id).toBe('intlG');
    expect(hallOf('INTERNATIONAL', 't2').international).toBe(true);
    expect(hallOf('TERMINAL 3', 't2').id).toBe('t3');
  });

  it('ends for whoever is moved away from it', () => {
    const b = bench();
    b.stand('t2', LIFT_SPOT.a, LIFT_SPOT.b);
    b.outings.interact();
    b.step({ isInside: false });
    b.player.x += 400;
    b.step({ isInside: false });
    expect(b.outings.inSeat).toBe(false);
  });
});

describe('the terrace and the tower', () => {
  it('are gone up to and come down from', () => {
    for (const { id, foot, up, down, y } of HEIGHTS) {
      const b = bench();
      Object.assign(b.player, { x: foot.x, z: foot.z });
      const isInside = id === 'terrace';
      b.step({ isInside });
      expect(b.outings.prompt()).toBe(up);
      b.outings.interact();
      b.step({ isInside: false });
      expect(b.outings.height).toBe(id);
      expect(b.outings.room?.floorAt(b.player.x, b.player.z)).toBe(y);
      const { top } = HEIGHTS.find((one) => one.id === id) ?? { top: foot };
      Object.assign(b.player, { x: top.x, z: top.z });
      b.step({ isInside: false });
      expect(b.outings.prompt()).toBe(down);
      b.outings.interact();
      expect(b.player.y).toBe(FLOOR_Y);
      b.step({ isInside });
      expect(b.outings.room).toBeNull();
    }
  });

  it('put nobody into a wall, nor out over the rail', () => {
    for (const { room, arrive, top, y } of HEIGHTS) {
      for (const { x, z } of [arrive, top]) {
        const isShut = room.blockers.some(
          (w) => x > w.minX - 0.3 && x < w.maxX + 0.3 && z > w.minZ - 0.3 && z < w.maxZ + 0.3,
        );
        expect(isShut).toBe(false);
      }
      // Out from the middle in every direction there is something in the way before the floor ends.
      for (let n = 0; n < 72; n += 1) {
        const angle = (n / 72) * Math.PI * 2;
        let isHeld = false;
        for (let m = 0; m < 60 && !isHeld; m += 0.1) {
          const [x, z] = [arrive.x + Math.sin(angle) * m, arrive.z + Math.cos(angle) * m];
          if (room.floorAt(x, z) === null) break;
          isHeld = room.blockers.some(
            (w) => x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ && w.maxY > y + 3,
          );
        }
        expect(isHeld, `${room.id} ${String(n)}`).toBe(true);
      }
    }
  });
});

describe('the pig', () => {
  it('walks without a jump, and rests', () => {
    let last = pigAt(0);
    let rests = 0;
    for (let s = 0.1; s < 400; s += 0.1) {
      const now = pigAt(s);
      expect(Math.abs(now.b - last.b)).toBeLessThan(0.1);
      expect(Math.abs(Math.sin((now.heading - last.heading) / 2))).toBeLessThan(0.2);
      if (now.walkedM === null) rests += 1;
      last = now;
    }
    expect(rests).toBeGreaterThan(400);
  });
});
