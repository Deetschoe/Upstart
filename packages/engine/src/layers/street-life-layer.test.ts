import { type BatchedMesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DRY_S, JET_S } from '../gameplay/hydrant.js';
import { SceneBudget } from '../render/scene-budget.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import {
  decodeFurniture,
  encodeFurniture,
  SF_FURNITURE,
  type FurnitureItem,
} from '../world/sf-furniture.js';
import { planKerbside } from '../world/kerbside.js';
import { isAway, isDown, reportFurniture, streetFurniture } from '../world/street-standing.js';
import { createStreetLifeLayer } from './street-life-layer.js';

const S = 1 / 60;
const NORTH = Math.PI;
/** Place of the first of the five in the batch, after the furniture and the bits. */
const FIRST_PIGEON = 20;

function dice(): () => number {
  let seed = 7;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

interface Town {
  readonly layer: WorldLayer;
  readonly scene: Scene;
  readonly cues: string[];
  readonly slowed: number[];
  readonly felt: string[];
  /** What the runtime would say: a room the player is in, a bag in reach, how high they are. */
  readonly says: { room: object | null; bagM: number | null; playerY: number; rideY: number };
  stand(x: number, z: number, seconds?: number, world?: WorldFrame['world']): void;
  /** Drives north from `z` until `untilZ`. */
  drive(x: number, z: number, untilZ: number, speedMps: number): void;
  solid(x: number, z: number): readonly Blocker[];
}

/** Flat ground: pavement west of `x = 4`, road east of it, and a wall if there is to be one. */
async function town(items: readonly FurnitureItem[], wallZ = -Infinity): Promise<Town> {
  reportFurniture(await decodeFurniture(new Uint8Array(await encodeFurniture(items)).buffer));
  const scene = new Scene();
  const material = new MeshBasicMaterial();
  const cues: string[] = [];
  const slowed: number[] = [];
  const felt: string[] = [];
  const says: Town['says'] = { room: null, bagM: null, playerY: 0, rideY: 0 };
  const host = {
    scene,
    budget: new SceneBudget(scene),
    materials: { get: () => material },
    groundAt: (_: number, z: number) => (z < wallZ ? 20 : 0),
    streetAt: () => 0,
    isRoad: (x: number) => x > 4,
    footprintsNear: () => [],
    mixer: {
      cue: (name: string) => cues.push(name),
      cueLoop: (name: string) => {
        cues.push(name);
        return { setGain: vi.fn(), setRate: vi.fn(), setAt: vi.fn(), stop: () => cues.push('off') };
      },
    },
    haptics: { play: (name: string) => felt.push(name) },
    slowRide: (kept: number) => slowed.push(kept),
    room: () => says.room,
    bagWithinM: () => says.bagM,
  };
  const layer = createStreetLifeLayer(host as unknown as WorldHost, dice());
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 4000);
  const step = (
    x: number,
    z: number,
    ride: WorldFrame['ride'],
    world: WorldFrame['world'] = 'city',
  ): void => {
    camera.position.set(x, 2, z + 5);
    camera.updateMatrixWorld();
    layer.update({
      deltaS: S,
      elapsedS: 0,
      world,
      held: false,
      detached: false,
      lookBack: false,
      camera,
      forwardX: 0,
      forwardZ: -1,
      ride,
      car: null,
      player: {
        x,
        y: says.playerY,
        z,
        headingRad: NORTH,
        speedMps: 0,
        alive: true,
        mode: 'onFoot',
      },
    } as unknown as WorldFrame);
  };
  return {
    layer,
    scene,
    cues,
    slowed,
    felt,
    says,
    stand(x, z, seconds = S, world = 'city') {
      for (let s = 0; s < seconds - 1e-6; s += S) step(x, z, null, world);
    },
    drive(x, z, untilZ, speedMps) {
      for (let at = z; at > untilZ; at -= speedMps * S) {
        step(x, at, { kind: 'car', x, y: says.rideY, z: at, headingRad: NORTH, speedMps });
      }
    },
    solid(x, z) {
      const out: Blocker[] = [];
      layer.collectBlockers?.(x, z, 1.5, out);
      return out;
    },
  };
}

const thing = (kind: FurnitureItem['kind'], x = 0, z = 0): FurnitureItem => ({
  kind,
  x,
  y: 0,
  z,
  headingRad: 0,
});

let made: Town | null = null;
beforeEach(() => vi.spyOn(console, 'error').mockReturnValue());
afterEach(() => {
  made?.layer.dispose();
  made = null;
  reportFurniture(null);
  vi.restoreAllMocks();
});

describe('the street layer', () => {
  it('sends a bin flying before a car, which drives on a little slower', async () => {
    made = await town([thing(SF_FURNITURE.bin)]);
    made.drive(0, 12, -1, 12);
    expect(isDown(0)).toBe(true);
    expect(made.slowed).toHaveLength(1);
    expect(made.slowed[0]).toBeGreaterThan(0.8);
    expect(made.slowed[0]).toBeLessThan(1);
    expect(made.felt).toContain('binBurst');
    expect(made.cues.some((cue) => cue.startsWith('crash'))).toBe(true);
    expect(made.scene.getObjectByName('street-life')?.visible).toBe(true);
  });

  it('leaves alone what the car goes past', async () => {
    made = await town([thing(SF_FURNITURE.bin, 2.5)]);
    made.drive(0, 12, -12, 12);
    expect(isAway(0)).toBe(false);
    expect(made.slowed).toEqual([]);
  });

  it('puts it back only once it is behind the player or far off', async () => {
    made = await town([thing(SF_FURNITURE.bin)]);
    made.drive(0, 12, -1, 12);
    made.stand(0, 20, 6);
    expect(isDown(0)).toBe(true);
    // Far enough off, but still in the picture.
    made.stand(0, 100, 2);
    expect(isDown(0)).toBe(true);
    // Walked past it and on, with it at their back.
    made.stand(0, -160, 2);
    expect(isAway(0)).toBe(false);
  });

  it('rocks under the first punches, and goes over in the end', async () => {
    made = await town([thing(SF_FURNITURE.bin)]);
    made.stand(0, 1);
    expect(made.layer.punch?.(0, 1, NORTH)).toBe(true);
    made.stand(0, 1);
    expect(isAway(0)).toBe(true);
    expect(isDown(0)).toBe(false);
    for (let i = 0; i < 8 && !isDown(0); i += 1) {
      made.stand(0, 1, 0.6);
      made.layer.punch?.(0, 1, NORTH);
    }
    expect(isDown(0)).toBe(true);
    expect(made.layer.punch?.(30, 30, NORTH)).toBe(false);
  });

  it('never breaks a street lamp with a fist, or a tree with anything', async () => {
    made = await town([thing(SF_FURNITURE.lamp), thing(SF_FURNITURE.streetTree, 20)]);
    made.stand(0, 1);
    for (let i = 0; i < 12; i += 1) {
      made.layer.punch?.(0, 1, NORTH);
      made.stand(0, 1, 0.5);
    }
    expect(isDown(0)).toBe(false);
    made.drive(20, 12, -3, 20);
    expect(made.slowed).toEqual([]);
  });

  it('runs a broken hydrant for half a minute, with sound, and stops it', async () => {
    // Lamps in a row down a kerb, which is where the city plan puts its hydrants.
    const lamps = Array.from({ length: 24 }, (_, i) => thing(SF_FURNITURE.lamp, 0, i * -25));
    made = await town(lamps);
    const { x, z } = planKerbside(streetFurniture()!).items.find((i) => i.kind === 'hydrant')!;
    for (let i = 0; i < 6; i += 1) {
      made.stand(x, z + 1, 0.6);
      made.layer.punch?.(x, z + 1, NORTH);
    }
    expect(made.cues).toContain('splash');
    made.stand(x, z + 1, 3);
    expect(made.scene.getObjectByName('street-spray')?.visible).toBe(true);
    expect(made.cues).toContain('ambWater');
    expect(made.cues).not.toContain('off');
    made.stand(x, z + 1, JET_S - 2);
    expect(made.cues).toContain('off');
    made.stand(x, z + 1, DRY_S - JET_S + 1);
    expect(made.scene.getObjectByName('street-spray')?.visible).toBe(false);
  });

  it('keeps a hydrant away until its water has dried, however far off the player goes', async () => {
    const lamps = Array.from({ length: 24 }, (_, i) => thing(SF_FURNITURE.lamp, 0, i * -25));
    made = await town(lamps);
    const { x, z } = planKerbside(streetFurniture()!).items.find((i) => i.kind === 'hydrant')!;
    const isSolid = (): boolean =>
      made!.solid(x, z).some((b) => Math.abs((b.minX + b.maxX) / 2 - x) < 0.01);
    made.stand(x, z + 1);
    expect(isSolid()).toBe(true);
    for (let i = 0; i < 6; i += 1) {
      made.stand(x, z + 1, 0.6);
      made.layer.punch?.(x, z + 1, NORTH);
    }
    made.stand(x, z - 300, 5);
    made.stand(x, z + 1);
    expect(isSolid()).toBe(false);
    made.stand(x, z - 300, DRY_S);
    made.stand(x, z + 1);
    expect(isSolid()).toBe(true);
  });

  it('is out of reach from a room, which lies at the same place on the map', async () => {
    made = await town([thing(SF_FURNITURE.bin)]);
    made.stand(0, 1);
    made.says.room = {};
    expect(made.layer.punch?.(0, 1, NORTH)).toBe(false);
    made.says.room = null;
    expect(made.layer.punch?.(0, 1, NORTH)).toBe(true);
  });

  it('is out of reach from a roof and from a bridge', async () => {
    made = await town([thing(SF_FURNITURE.bin)]);
    made.says.playerY = 8;
    made.stand(0, 1);
    expect(made.layer.punch?.(0, 1, NORTH)).toBe(false);
    made.says.rideY = 8;
    made.drive(0, 12, -12, 12);
    expect(isAway(0)).toBe(false);
    expect(made.slowed).toEqual([]);
  });

  it('leaves a punch to a rubbish bag that is nearer', async () => {
    made = await town([thing(SF_FURNITURE.bin)]);
    made.stand(0, 1);
    made.says.bagM = 0.2;
    expect(made.layer.punch?.(0, 1, NORTH)).toBe(false);
    made.says.bagM = 1.3;
    expect(made.layer.punch?.(0, 1, NORTH)).toBe(true);
  });

  it('does not lose pigeons in mid-air when they make for somewhere far off', async () => {
    made = await town([thing(SF_FURNITURE.bench, -10, 0), thing(SF_FURNITURE.bench, -10, 70)]);
    const mesh = (): BatchedMesh => made!.scene.getObjectByName('street-life') as BatchedMesh;
    const pigeons = (): number => {
      let count = 0;
      for (let i = 0; i < mesh().instanceCount; i += 1) {
        const shape = mesh().getGeometryIdAt(i);
        if (mesh().getVisibleAt(i) && shape >= FIRST_PIGEON && shape < FIRST_PIGEON + 5) count += 1;
      }
      return count;
    };
    // The first bench is behind the camera here, and the other too far off to be chosen.
    made.stand(-10, -30, 4);
    expect(pigeons()).toBe(12);
    // Through them and on: the bench they fly to is soon far off, and they are not.
    made.drive(-7, 20, -52, 25);
    expect(made.cues).toContain('flyStart');
    expect(pigeons()).toBe(12);
    made.stand(-10, -260, 1);
    expect(pigeons()).toBe(0);
  });

  it('is gone from the picture in the Mission, with everything put back', async () => {
    made = await town([thing(SF_FURNITURE.bench)]);
    made.drive(0, 12, -1, 12);
    expect(isDown(0)).toBe(true);
    made.stand(0, 0, S, 'mission');
    expect(isAway(0)).toBe(false);
    expect((made.scene.getObjectByName('street-life') as BatchedMesh).visible).toBe(false);
    expect(made.layer.punch?.(0, 1, NORTH)).toBe(false);
  });

  it('keeps what it knocks at a wall on this side of it', async () => {
    made = await town([thing(SF_FURNITURE.bin)], -6);
    made.drive(0, 12, -1, 15);
    made.stand(0, 8, 8);
    const mesh = made.scene.getObjectByName('street-life') as BatchedMesh;
    const at = new PerspectiveCamera().matrixWorld.clone();
    for (let i = 0; i < mesh.instanceCount; i += 1) {
      if (!mesh.getVisibleAt(i) || mesh.getGeometryIdAt(i) !== 2) continue;
      mesh.getMatrixAt(i, at);
      expect(at.elements[14]).toBeGreaterThan(-7);
    }
    expect(isDown(0)).toBe(true);
    expect(console.error).not.toHaveBeenCalled();
  });
});
