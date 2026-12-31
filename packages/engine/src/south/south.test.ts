import { Material, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import type { Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import { panelsOf } from './alleys.js';
import { brushOn, MURALS, TAGS } from './murals.js';
import { SOUTH } from './near-south.js';
import { ALLEYS, SOUTH_PLACES, TILED } from './south-plan.js';

const GROUND_Y = 11;
const HILL_M = 34;

/** A hill only where the tiled steps are: they cannot be climbed on the flat. */
function groundAt(x: number, z: number): number {
  const [foot, head] = [TILED.foot, TILED.head];
  if (Math.abs(z - foot[1]) > 30) return GROUND_Y;
  const share = (x - foot[0]) / (head[0] - foot[0]);
  return GROUND_Y + Math.min(1, Math.max(0, share)) * HILL_M;
}

function bench() {
  const at = { x: 0, y: GROUND_Y, z: 0 };
  const heard: string[] = [];
  const meshes = new Map<string, Mesh>();
  const host = {
    materials: { get: () => new Material() },
    mixer: {
      speech: () => undefined,
      play: (name: string) => heard.push(name),
      doorChime: () => undefined,
      horn: () => undefined,
      musicBox: () => heard.push('musicBox'),
      cue: (name: string) => heard.push(name),
    },
    note: () => undefined,
    groundAt,
    streetAt: groundAt,
  } as unknown as WorldHost;
  const tools: SquareTools = {
    host,
    moveTo: (x, z, _headingRad, y) => {
      Object.assign(at, { x, y, z });
    },
    hang(name, _note, { body }) {
      const mesh = new Mesh(body);
      meshes.set(name, mesh);
      return mesh;
    },
  };
  return { at, heard, host, meshes, tools };
}

function finish<T>(job: Building<T>): T {
  for (;;) {
    const piece = job.next();
    if (piece.done === true) return piece.value;
  }
}

function built(square: Square) {
  const it = bench();
  const site: Site = { b: parkBuilder(), ground: groundAt, solids: [], roll: dice(1849) };
  const life = finish(square.build(site, it.tools)) as SquareLife | undefined;
  return { ...it, site, life, geometry: site.b.finish().body };
}

const step = (x: number, y: number, z: number): Step => ({
  deltaS: 0.1, elapsedS: 0, held: false, x, y, z, headingRad: 0, speedMps: 1, onFoot: true,
  steerX: 0, steerZ: 0, night: false, boost: 1, skyMs: 0, camera: new PerspectiveCamera(),
}); // prettier-ignore

const named = (name: string): Square => SOUTH.find((square) => square.name === name)!;

describe('the places of the south', () => {
  it.each(SOUTH.map((square) => [square.name, square] as const))(
    'builds %s of few, finite triangles, near where it is said to be',
    (_name, square) => {
      const { geometry, site } = built(square);
      const position = geometry.getAttribute('position');
      const triangles = (geometry.getIndex()?.count ?? position.count) / 3;
      expect(triangles).toBeGreaterThan(20);
      expect([square.name, triangles, triangles < 15_500]).toEqual([square.name, triangles, true]);
      for (let i = 0; i < position.count; i += 1) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        expect(Math.hypot(x - square.x, z - square.z)).toBeLessThan(120);
        expect(y).toBeGreaterThanOrEqual(GROUND_Y - 3);
      }
      for (const { minX, maxX } of site.solids) {
        expect(minX).toBeLessThan(maxX);
        expect(Math.abs(minX - square.x)).toBeLessThan(120);
      }
    },
  );

  it('puts visitors down on the ground, not inside of anything', () => {
    const solids = SOUTH.flatMap((square) => built(square).site.solids);
    for (const { stand } of SOUTH_PLACES)
      for (const { minX, maxX, minZ, maxZ } of solids)
        expect(stand.x > minX && stand.x < maxX && stand.z > minZ && stand.z < maxZ).toBe(false);
  });
});

describe('panelsOf', () => {
  it('puts a picture on both sides, looking at the alley, and cuts long walls up', () => {
    const alley = {
      ...ALLEYS[0]!,
      from: [0, 0] as const,
      to: [30, 0] as const,
      walls: [
        [1, 2, 22, 4, 6, 3.7],
        [-1, 5, 11, 3, 3, 0],
      ] as const,
    };
    const panels = panelsOf({ ground: groundAt }, alley);
    expect(panels.map(({ fence }) => fence)).toEqual([false, false, false, true]);
    for (const { x, z, yaw, wide } of panels.slice(0, 3)) {
      expect(z).toBeCloseTo(4 + (x - 2) / 10, 3);
      // Straight at the alley would be a half turn; this wall is turned a tenth.
      expect(Math.tan(yaw)).toBeCloseTo(-0.1, 3);
      expect(Math.cos(yaw)).toBeLessThan(0);
      expect(wide).toBeLessThan(7.6);
    }
    expect(panels[3]).toMatchObject({ x: 8, z: -3, wide: 6 });
    expect(Math.cos(panels[3]!.yaw)).toBeCloseTo(1, 5);
  });
});

describe('the murals', () => {
  it.each([...MURALS, ...TAGS].map((mural, i) => [i, mural] as const))(
    'keeps picture %i on its wall, whatever the wall is like',
    (_i, mural) => {
      for (const [w, h] of [
        [2.4, 3.7],
        [6.2, 2],
        [6.2, 3.7],
      ] as const) {
        const b = parkBuilder();
        mural(brushOn(b, w, h), dice(3));
        expect(b.triangles).toBeGreaterThan(2);
        expect(b.triangles).toBeLessThan(900);
        const position = b.finish().body.getAttribute('position');
        for (let i = 0; i < position.count; i += 1) {
          expect(Math.abs(position.getX(i))).toBeLessThan(w / 2 + 0.6);
          expect(position.getY(i)).toBeGreaterThan(-0.05);
          expect(position.getY(i)).toBeLessThan(h + 0.3);
        }
      }
    },
  );

  it('hang along both alleys, and one wall is free to spray on', () => {
    for (const alley of ALLEYS) {
      const { life, meshes, site } = built(named(alley.id));
      expect(panelsOf(site, alley).length).toBeGreaterThan(12);
      const sprayed = meshes.get(`${alley.id}-tags`)!.geometry;
      expect(sprayed.drawRange.count).toBe(0);
      let offer = null;
      for (const { x, z, yaw } of panelsOf(site, alley))
        offer ??= life!.offer(step(x + Math.sin(yaw), GROUND_Y, z + Math.cos(yaw)));
      expect(offer?.prompt).toBe('Spray');
      const before = sprayed.drawRange.count;
      offer!.run();
      expect(sprayed.drawRange.count).toBeGreaterThan(before);
    }
  });
});

describe('the tiled steps', () => {
  it('carry whoever walks on them, higher and higher', () => {
    const { life, heard } = built(named('tiled-steps'));
    let last = -Infinity;
    for (let share = 0.02; share < 1; share += 0.01) {
      const x = TILED.foot[0] + (TILED.head[0] - TILED.foot[0]) * share;
      const z = TILED.foot[1] + (TILED.head[1] - TILED.foot[1]) * share;
      const y = life!.landAt(x, z, { x, y: groundAt(x, z), z } as never);
      const height = typeof y === 'number' ? y : (y as { y?: number } | null)?.y;
      if (height === undefined) continue;
      expect(height).toBeGreaterThanOrEqual(last);
      last = height;
      life!.step(step(x, height, z));
    }
    expect(last).toBeGreaterThan(GROUND_Y + HILL_M * 0.9);
    expect(heard.length).toBeGreaterThan(5);
  });
});
