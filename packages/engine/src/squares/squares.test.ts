import { existsSync, readFileSync } from 'node:fs';

import { Material, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { isOnTerminal, TERMINAL } from '../world/landmarks/terminal-plan.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { court, type Site } from './kit.js';
import {
  nearSquares,
  SQUARES,
  type Square,
  type SquareLife,
  type SquareTools,
} from './near-squares.js';
import { isWithin, PLANTED_PARKS } from './planted.js';

const GROUND_Y = 11;
const quiet = {
  speech: () => undefined,
  play: () => undefined,
  doorChime: () => undefined,
  cue: () => true,
};

/** The solid middle of the terminal, which the height grid of the city has a roof on. */
const isInHall = (x: number, z: number): boolean =>
  isOnTerminal([[x, z]]) && Math.abs(x - TERMINAL.x + z - TERMINAL.z) * Math.SQRT1_2 < 14;

function bench() {
  const at = { x: 0, y: GROUND_Y, z: 0 };
  const meshes = new Map<string, Mesh>();
  const host = {
    materials: { get: () => new Material() },
    budget: {
      addMergedStatic: (name: string, mesh: Mesh) => meshes.set(name, mesh),
      remove: (name: string) => meshes.delete(name),
    },
    mixer: quiet,
    groundAt: (x: number, z: number) => GROUND_Y + (isInHall(x, z) ? TERMINAL.roof : 0),
  } as unknown as WorldHost;
  const moveTo = (x: number, z: number, _headingRad: number, y: number): void => {
    Object.assign(at, { x, y, z });
  };
  const hang: SquareTools['hang'] = (_name, _note, { body }) => new Mesh(body);
  return { at, host, meshes, moveTo, hang };
}

function finish<T>(job: Building<T>): T {
  for (;;) {
    const piece = job.next();
    if (piece.done === true) return piece.value;
  }
}

function built(square: Square): { site: Site; triangles: number; highest: number } {
  const { host, moveTo, hang } = bench();
  const site: Site = { b: parkBuilder(), ground: host.groundAt, solids: [], roll: dice(1849) };
  finish(square.build(site, { host, moveTo, hang, bring: () => undefined }));
  const { body } = site.b.finish();
  const position = body.getAttribute('position');
  let highest = -Infinity;
  for (const value of position.array) expect(Number.isFinite(value)).toBe(true);
  for (let i = 0; i < position.count; i += 1) highest = Math.max(highest, position.getY(i));
  return { site, triangles: (body.getIndex()?.count ?? position.count) / 3, highest };
}

const isIn = ({ minX, maxX, minZ, maxZ }: Blocker, x: number, z: number): boolean =>
  x > minX && x < maxX && z > minZ && z < maxZ;

describe.each(SQUARES.map((square) => [square.name, square] as const))('%s', (_name, square) => {
  const { site, triangles, highest } = built(square);

  it('is there, and no dearer than a square may be', () => {
    expect(triangles).toBeGreaterThan(50);
    expect(triangles).toBeLessThan(45_000);
    expect(highest).toBeLessThan(GROUND_Y + 48);
  });

  it('stands in the way only where it is, near its own middle', () => {
    for (const { minX, maxX, minZ, maxZ, outline } of site.solids) {
      expect(maxX).toBeGreaterThan(minX);
      expect(maxZ).toBeGreaterThan(minZ);
      expect(maxX - minX).toBeLessThan(60);
      expect(maxZ - minZ).toBeLessThan(60);
      expect(Math.hypot((minX + maxX) / 2 - square.x, (minZ + maxZ) / 2 - square.z)).toBeLessThan(
        260,
      );
      if (outline !== undefined) expect(outline.length % 2).toBe(0);
    }
  });
});

const GROUND = new URL('../../../../content/sf/ground.bin', import.meta.url);
describe.skipIf(!existsSync(GROUND))('the squares in the city', () => {
  it('have nothing standing on a road', async () => {
    const file = new Uint8Array(readFileSync(GROUND)).buffer;
    const { isRoad } = await decodeSfGround(file);
    // The mask is in cells of two metres, so a kerb may be in one. The carriageway is in many.
    const isInRoad = (x: number, z: number): boolean =>
      [-2, 0, 2].every((dx) => [-2, 0, 2].every((dz) => isRoad(x + dx, z + dz)));
    const inRoad = SQUARES.flatMap((square) =>
      built(square)
        .site.solids.map((s) => [(s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2] as const)
        .filter(([x, z]) => isInRoad(x, z))
        .map(([x, z]) => `${square.name} ${x.toFixed(0)},${z.toFixed(0)}`),
    );
    expect(inRoad).toEqual([]);
  });
});

describe('what is planted in the squares', () => {
  it('stands within the park it belongs to', () => {
    for (const { items, has } of PLANTED_PARKS) {
      const out = items.filter(({ x, z }) => !has(x, z));
      // A lamp or a bin beside the outermost bench may be a step over the line.
      expect(out.length).toBeLessThanOrEqual(items.length * 0.12);
    }
  });

  it('knows inside from outside', () => {
    const ring = [[0, 0], [10, 0], [10, 10], [5, 4], [0, 10]] as const; // prettier-ignore
    expect(isWithin(ring, 2, 3)).toBe(true);
    expect(isWithin(ring, 5, 8)).toBe(false);
    expect(isWithin(ring, 11, 3)).toBe(false);
  });
});

describe('a painted court', () => {
  it('is one sheet, with the last colour on top', () => {
    const b = parkBuilder();
    const [green, red] = [{ hex: 0x00ff00 }, { hex: 0xff0000 }];
    const site: Site = { b, ground: () => 0, solids: [], roll: dice(1) };
    court(site, [0, 0], 0, [[[0, 0, 10, 6], green], [[2, 1, 4, 5], red]], 0.03); // prettier-ignore
    const { body } = b.finish();
    const position = body.getAttribute('position');
    const index = body.getIndex();
    let area = 0;
    for (let i = 0; i < (index ?? position).count; i += 3) {
      const [p, q, r] = [i, i + 1, i + 2].map((k) => index?.getX(k) ?? k) as [
        number,
        number,
        number,
      ];
      const [ax, az] = [position.getX(p), position.getZ(p)];
      area +=
        Math.abs(
          (position.getX(q) - ax) * (position.getZ(r) - az) -
            (position.getX(r) - ax) * (position.getZ(q) - az),
        ) / 2;
    }
    // Were the red laid over the green, it would be eight more.
    expect(area).toBeCloseTo(60, 1);
  });
});

describe('Salesforce Park', () => {
  const { at, host, moveTo, hang } = bench();
  const square = SQUARES.find(({ name }) => name === 'salesforce-park')!;
  const site: Site = { b: parkBuilder(), ground: host.groundAt, solids: [], roll: dice(1849) };
  const life = finish(
    square.build(site, { host, moveTo, hang, bring: () => undefined }),
  ) as SquareLife;
  const camera = new PerspectiveCamera();
  const now = (deltaS = 0): Step => ({
    deltaS, elapsedS: 0, held: false, ...at, headingRad: 0, speedMps: 0, onFoot: true,
    steerX: 0, steerZ: 0, night: false, boost: 1, skyMs: 0, camera,
  }); // prettier-ignore
  const roofY = GROUND_Y + TERMINAL.roof;

  it('is floor for whoever is up there, and the streets keep theirs', () => {
    const [x, z] = [TERMINAL.x, TERMINAL.z];
    expect(life.landAt(x, z, { x, y: GROUND_Y, z })).toBeNull();
    expect(life.landAt(x, z, { x, y: roofY + 6, z })).toBeGreaterThan(GROUND_Y + 15);
    // Somebody else is down there, in the street that goes through.
    expect(life.landAt(x, z, { x: x + 40, y: roofY + 6, z })).toBeNull();
  });

  it('has its beds and its parapet in the way only up there', () => {
    expect(life.above.solids.length).toBeGreaterThan(20);
    expect(life.above.fromY).toBeGreaterThan(GROUND_Y + TERMINAL.ceiling);
    for (const { minX, maxX } of life.above.solids) expect(maxX).toBeGreaterThan(minX);
  });

  it('takes him up and down again, by the gondola and by the escalators', () => {
    const ways = ['gondola', 'escalators'].map((way) => {
      const starts: [number, number][] = [];
      for (let x = TERMINAL.x - 160; x < TERMINAL.x + 160; x += 2)
        for (let z = TERMINAL.z - 160; z < TERMINAL.z + 160; z += 2) {
          Object.assign(at, { x, y: GROUND_Y, z });
          if (life.offer(now())?.prompt.includes(way) === true) starts.push([x, z]);
        }
      return { way, start: starts[Math.floor(starts.length / 2)]! };
    });
    for (const { way, start } of ways) {
      Object.assign(at, { x: start[0], y: GROUND_Y, z: start[1] });
      for (const [word, isUp] of [
        ['up', true],
        ['down', false],
      ] as const) {
        // prettier-ignore
        const offer = life.offer(now());
        expect(offer?.prompt).toContain(`${way} ${word}`);
        offer?.run();
        expect(life.inSeat).toBe(true);
        expect(life.offer(now())).toBeNull();
        for (let s = 0; s < 12; s += 0.1) life.step(now(0.1));
        expect(life.inSeat).toBe(false);
        expect(at.y > GROUND_Y + 15).toBe(isUp);
        const inTheWay = isUp ? life.above.solids : site.solids;
        expect(inTheWay.some((solid) => solid.outline === undefined && isIn(solid, at.x, at.z))).toBe(false); // prettier-ignore
      }
    }
  });
});

describe('nearSquares', () => {
  it('puts a square up on the way there and takes it down behind him', () => {
    const { host, meshes, moveTo } = bench();
    const near = nearSquares(host, moveTo);
    const square = SQUARES.find(({ name }) => name === 'south-park')!;
    const lookFrom = (x: number, isInCity = true): void => {
      for (let i = 0; i < SQUARES.length; i += 1) {
        near.lookRound(x, square.z, isInCity);
        near.build(Infinity);
      }
    };
    lookFrom(square.x);
    expect([...meshes.keys()]).toContain('park-south-park');
    const solids: Blocker[] = [];
    near.collectBlockers(square.x, GROUND_Y, square.z, 100, solids);
    expect(solids.length).toBeGreaterThan(0);
    lookFrom(square.x + 3000);
    expect(meshes.size).toBe(0);
    lookFrom(square.x);
    lookFrom(square.x, false);
    expect(meshes.size).toBe(0);
  });
});
