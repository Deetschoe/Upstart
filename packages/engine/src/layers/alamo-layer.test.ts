import { MeshBasicMaterial, PerspectiveCamera } from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import { inWorld } from '../alamo/plots.js';
import { MANSION_ID, Stoops } from '../alamo/stoops.js';
import { VICTORIAN_UNIFORMS } from '../render/victorian-shader.js';
import type { StagedPerson, WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { createAlamoLayer } from './alamo-layer.js';

const mansion = new Stoops().all.find(({ plot }) => plot.id === MANSION_ID)!;
const { plot, entry } = mansion;
const door = inWorld(plot, (entry.u0 + entry.u1) / 2, entry.headW - 0.3);

const paint = new MeshBasicMaterial();

function town(): {
  layer: ReturnType<typeof createAlamoLayer>;
  tunes: number[];
  staged: () => readonly StagedPerson[];
  stand: (at: { x: number; z: number }, y?: number, more?: Partial<WorldFrame>) => void;
} {
  const tunes: number[] = [];
  let staged: readonly StagedPerson[] = [];
  const layer = createAlamoLayer({
    streetAt: () => 70,
    materials: { get: () => paint },
    budget: { addMergedStatic: () => undefined },
    haptics: { play: () => undefined },
    mixer: { musicBox: (notes: readonly unknown[]) => tunes.push(notes.length) },
    stage: (_: string, people: readonly StagedPerson[]) => {
      staged = people;
    },
  } as unknown as WorldHost);
  return {
    layer,
    tunes,
    staged: () => staged,
    stand: ({ x, z }, y = 0, more = {}): void => {
      layer.update({
        world: 'city',
        deltaS: 1 / 60,
        elapsedS: 1,
        camera: new PerspectiveCamera(),
        ride: null,
        player: { x, y, z, alive: true, flying: false },
        ...more,
      } as unknown as WorldFrame);
    },
  };
}

afterEach(() => {
  VICTORIAN_UNIFORMS.show.value.y = 0;
});

describe('Alamo Square to walk about in', () => {
  it('rings the bell at the door of the mansion once, and again after the tune', () => {
    const { layer, tunes, stand } = town();
    stand(door, entry.floorY);
    expect(layer.prompt?.()).toBe('to ring the bell');
    expect(layer.interact?.()).toBe(true);
    expect(tunes).toEqual([12]);
    stand(door, entry.floorY);
    expect(layer.prompt?.()).toBeNull();
    expect(layer.interact?.()).toBe(false);
    for (let i = 0; i < 60 * 6; i += 1) stand(door, entry.floorY);
    expect(layer.prompt?.()).toBe('to ring the bell');
  });

  it('has no bell for who is in the street, in a car, in the air or in the other world', () => {
    const { layer, stand } = town();
    stand(inWorld(plot, 3, entry.footW + 3), entry.floorY);
    expect(layer.prompt?.()).toBeNull();
    stand(door, entry.floorY, { ride: {} } as never);
    expect(layer.prompt?.()).toBeNull();
    stand(door, entry.floorY + 20);
    expect(layer.prompt?.()).toBeNull();
    stand(door, entry.floorY, { world: 'mission' });
    expect(layer.prompt?.()).toBeNull();
    expect(layer.landAt?.(door.x, door.z)).toBeNull();
  });

  it('carries whoever is on the stairs, and has walls beside them', () => {
    const { layer, stand } = town();
    stand(door);
    expect(layer.landAt?.(door.x, door.z)).toBeCloseTo(entry.floorY, 4);
    expect(layer.surfaceAt?.(door.x, door.z)).toBe('pavement');
    const out: Blocker[] = [];
    layer.collectBlockers?.(door.x, door.z, 2, out);
    expect(out.length).toBeGreaterThan(2);
  });

  it('puts people on the hill while the player is there, and nobody else has to wait for them', () => {
    const { staged, stand } = town();
    stand({ x: -1262, z: 322 });
    expect(staged().map(({ id }) => id)).toContain('tourist');
    stand({ x: 2000, z: 2000 });
    expect(staged()).toEqual([]);
  });
});
