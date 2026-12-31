import { FrontSide, Material, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'; // prettier-ignore
import { describe, expect, it } from 'vitest';

import { parkBuilder } from '../../park/parts.js';
import { dice } from '../../places/sheet.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import type { Step } from '../../sights/scene.js';
import { SQUARES, type SquareLife, type SquareTools } from '../near-squares.js';
import { isWithin } from '../planted.js';
import type { Spot2 } from '../squares-plan.js';
import { onBridge } from './fogbridge.js';
import { isOnBricks } from './lombard.js';
import { along, lengthOf } from './parts.js';
import { FILBERT, FOG, LOMBARD, LYON, PEACE, POWELL, REDWOODS } from './plan.js';

/** A place built on level ground, and somebody who can be sent about in it. */
function visit(name: string, groundAt: (x: number, z: number) => number = () => 3) {
  const heard: string[] = [];
  const meshes = new Map<string, Mesh>();
  const host = {
    materials: { get: () => new Material() },
    budget: {
      addMergedStatic: (id: string, mesh: Mesh) => {
        meshes.set(id, mesh);
        return mesh;
      },
      remove: (id: string) => meshes.delete(id),
    },
    mixer: {
      speech: () => undefined,
      play: () => undefined,
      doorChime: () => undefined,
      cue: (cue: string) => heard.push(cue) > 0,
    },
    groundAt: () => 3,
  } as unknown as WorldHost;
  const square = SQUARES.find((one) => one.name === name);
  if (square === undefined) throw new Error(`no ${name}`);
  // The ground of the city asks the places for their floors: one that asks back never ends.
  let isBuilt = false;
  const ground = (x: number, z: number): number => {
    if (isBuilt) throw new Error('asked for the ground after it was built');
    return groundAt(x, z);
  };
  const site = { b: parkBuilder(), ground, solids: [], roll: dice(1849) };
  const hang: SquareTools['hang'] = (_name, _note, { body }) => new Mesh(body);
  const job = square.build(site, { host, moveTo: () => undefined, hang, bring: () => undefined });
  let life: SquareLife | undefined;
  while (life === undefined) {
    const piece = job.next();
    if (piece.done === true) life = piece.value as SquareLife;
  }
  isBuilt = true;
  let elapsedS = 0;
  const at = { x: square.x, y: 3, z: square.z, speedMps: 0, onFoot: true };
  const now = (deltaS = 0): Step => ({
    deltaS, elapsedS, held: false, ...at, headingRad: 0, steerX: 0, steerZ: 0,
    night: false, boost: 1, skyMs: 0, camera: new PerspectiveCamera(),
  }); // prettier-ignore
  return {
    life,
    site,
    heard,
    meshes,
    at,
    offer: () => life.offer(now()),
    pass(seconds: number): void {
      for (let s = 0; s < seconds; s += 0.1) {
        elapsedS += 0.1;
        life.step(now(0.1));
      }
    },
  };
}

type Visit = ReturnType<typeof visit>;

/** Walks round until the button does something, and says what. */
function look(there: Visit, x: number, z: number, reachM: number): string | undefined {
  for (let r = 0; r <= reachM; r += 0.5)
    for (let turn = 0; turn < 6.28; turn += 0.4) {
      Object.assign(there.at, { x: x + Math.sin(turn) * r, z: z + Math.cos(turn) * r });
      const found = there.offer();
      if (found !== null) return found.prompt;
    }
  return undefined;
}

describe('lines that places are laid along', () => {
  it('are as long as their pieces, and are gone along at an even pace', () => {
    const line = [[0, 0], [3, 4], [3, 14]] as const; // prettier-ignore
    expect(lengthOf(line)).toBeCloseTo(15);
    const spots: number[][] = [];
    along(line, 1, (x, z, _yaw, i) => spots.push([x, z, i]));
    expect(spots).toHaveLength(15);
    expect(spots.map(([, , i]) => i)).toEqual(spots.map((_, i) => i));
  });
});

describe('the plans', () => {
  it('have their things within their own outlines', () => {
    for (const at of [PEACE.pagoda, PEACE.drum, ...PEACE.lamps, ...PEACE.cherries])
      expect(isWithin(PEACE.plaza, ...at)).toBe(true);
    for (const [x, z] of REDWOODS.trees) expect(isWithin(REDWOODS.outline, x, z)).toBe(true);
  });

  it('are as long as the real ones', () => {
    // 180 m of road for a block of 125, and 288 steps from Broadway to Green Street.
    expect(lengthOf(LOMBARD.road)).toBeGreaterThan(165);
    expect(lengthOf(LOMBARD.road)).toBeLessThan(200);
    expect(lengthOf([...LYON.upper, ...LYON.lower])).toBeGreaterThan(110);
    expect(lengthOf(FILBERT.wooden)).toBeGreaterThan(70);
  });
});

describe('the Fog Bridge', () => {
  it('is measured from its far end', () => {
    const [head, foot] = [FOG.bridge[0]!, FOG.bridge.at(-1)!];
    expect(onBridge(...head)).toEqual([0, 0]);
    const [gone, off] = onBridge(...foot);
    expect(gone).toBeCloseTo(Math.hypot(foot[0] - head[0], foot[1] - head[1]));
    expect(off).toBeCloseTo(0);
  });

  it('is floor only for who is up on it, and its wheel lets the fog out once at a time', () => {
    const there = visit('fog-bridge');
    const [x, z] = FOG.bridge[2]!;
    expect(there.life.landAt(x, z, { x, y: 3, z })).toBeCloseTo(3.06, 1);
    expect(there.life.landAt(x, z, { x, y: 30, z })).toBeNull();
    expect(there.life.landAt(x + 20, z, { x: x + 20, y: 3, z })).toBeNull();
    expect(look(there, ...FOG.bridge.at(-1)!, 6)).toBe('to let the fog out');
    there.offer()?.run();
    there.pass(1);
    expect(there.offer()).toBeNull();
    there.life.leave();
    expect(there.meshes.size).toBe(0);
  });
});

describe('the turntable', () => {
  it('goes half round when pushed, with room to push while it does', () => {
    const there = visit('powell-turntable');
    there.pass(0.2);
    expect(look(there, POWELL.x, POWELL.z, 8)).toBe('to push the cable car round');
    const yaw = (): number => [...there.meshes.values()][0]!.rotation.y;
    const [before, inTheWay] = [yaw(), there.life.above.solids.at(-1)!];
    there.offer()?.run();
    there.pass(1);
    expect(there.offer()).toBeNull();
    const room = there.life.above.solids.at(-1)!;
    expect(room.maxZ - room.minZ).toBeLessThan(inTheWay.maxZ - inTheWay.minZ);
    there.pass(20);
    expect(Math.abs(yaw() - before)).toBeCloseTo(Math.PI, 2);
    expect(there.heard).toContain('cableCarBell');
  });
});

describe('the Lyon Street Steps', () => {
  it('time a run from the foot to the top, and remember the best', () => {
    const there = visit('lyon-steps');
    const run = (seconds: number): string | undefined => {
      Object.assign(there.at, { x: LYON.foot[0], z: LYON.foot[1] });
      expect(there.offer()?.prompt).toContain('against the clock');
      there.offer()?.run();
      there.pass(seconds);
      Object.assign(there.at, { x: LYON.top[0], z: LYON.top[1] });
      there.pass(0.1);
      return there.offer()?.prompt;
    };
    expect(run(20)).toContain('the best yet');
    expect(run(25)).toContain('the best is 20');
  });
});

describe('Lombard Street', () => {
  it('claps for who drives all the way down it, and not for who walks', () => {
    const there = visit('lombard-bends');
    const down = (onFoot: boolean): void => {
      for (const [x, z] of LOMBARD.road) {
        Object.assign(there.at, { x, z, onFoot, speedMps: 4 });
        there.pass(0.2);
      }
    };
    down(true);
    expect(there.heard).toEqual([]);
    down(false);
    expect(there.heard).toContain('applause');
  });
});

describe('the quieter places', () => {
  it.each([
    ['redwood-park', REDWOODS.dogs, 'pat the dogs'],
    ['filbert-steps', FILBERT.roost, 'parrots'],
    ['japantown-peace', PEACE.drum, 'drum'],
  ] as const)('%s has something for the button', (name, [x, z], word) => {
    const there = visit(name);
    there.pass(5);
    expect(look(there, x, z, 9)).toContain(word);
    there.offer()?.run();
    there.pass(1);
    there.life.leave();
    expect(there.meshes.size).toBe(0);
  });
});

describe('the bricks of Lombard Street', () => {
  it('carry whoever is on them, over the street of the model', () => {
    const { life } = visit('lombard-bends');
    along(LOMBARD.road, 2, (x, z) => {
      expect(isOnBricks(x, z)).toBe(true);
      expect(life.landAt(x, z, { x, y: 3, z })).toBeCloseTo(3.22);
    });
  });

  it('are to be seen from above', () => {
    const { site } = visit('lombard-bends');
    const model = new Mesh(site.b.build(), new MeshBasicMaterial({ side: FrontSide }));
    let missed = 0;
    along(LOMBARD.road, 3, (x, z) => {
      const look = new Raycaster(new Vector3(x, 60, z), new Vector3(0, -1, 0));
      if (!look.intersectObject(model).some(({ point }) => Math.abs(point.y - 3.22) < 0.05)) missed += 1; // prettier-ignore
    });
    expect(missed).toBeLessThan(3);
  });

  it('do not climb the houses that stand close to them', () => {
    const [mx, mz] = LOMBARD.road[Math.floor(LOMBARD.road.length / 2)]!;
    const { life } = visit('lombard-bends', (x, z) => (Math.hypot(x - mx - 1.9, z - mz) < 1 ? 20 : 3)); // prettier-ignore
    along(LOMBARD.road, 1, (x, z) => {
      for (const off of [-2, 0, 2]) expect(life.landAt(x + off, z, { x, y: 3, z }) ?? 3).toBeLessThan(4); // prettier-ignore
    });
  });

  it('end at their kerbs', () => {
    const beside: readonly Spot2[] = [[-60, -2572], [32, -2560], [25, -2587], [120, -2597]]; // prettier-ignore
    for (const [x, z] of beside) expect(isOnBricks(x, z)).toBe(false);
  });
});
