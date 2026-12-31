import { type Mesh, Object3D } from 'three';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { squareAt, squareName } from '../outer/ground.js';
import { LAB_GROUND, SF_LAB_SURFACE, isLabSurface } from '../render/sf-lab-shader.js';
import {
  besideQuarter,
  clearsAt,
  insetRing,
  quarterGeometry,
  quarterPlots,
  raiseQuarter,
  readQuarter,
  standOn,
} from './quarter.js';

const TEXT = `# A laboratory of 30 by 20 metres with a screen on its roof, and a hall far from it.
b w1 5 | Lab | 1 Main Street
v R d9d4c7 l 1 46 0 238 30000 10000 300 0 0 200 -300 0
v V b7bcbd n 0 30 229 265 30100 10050 80 0 0 80 -80 0
b w2 1 | |
v B 9c5a44 s 0 46 0 61 29000 20000 400 0 0 300 -400 0 / 29100 20100 0 100 100 0 0 -100
`;
/** The squares from Columbus Avenue to the water, and down to Mission Creek. */
const NORTH = /^[0-6]_-[1-7]$/;
const quarter = readQuarter(TEXT);
const all = readQuarter(
  readFileSync(new URL('../../../../content/osm/mission-bay.txt', import.meta.url), 'utf8'),
);

function topOf(mesh: Mesh): number {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox?.max.y ?? 0;
}

describe('the quarter that is built anew', () => {
  it('reads buildings with their name, address and blocks', () => {
    expect(quarter).toHaveLength(2);
    expect(quarter[0]).toMatchObject({
      id: 'w1',
      floors: 5,
      name: 'Lab',
      address: '1 Main Street',
      centre: { x: 3015, z: 1010 },
    });
    expect(quarter[0]!.volumes[0]).toMatchObject({
      look: 'R',
      ground: LAB_GROUND.lobby,
      toM: 23.8,
    });
    expect(() => readQuarter('b w1 5 | |\nv Q ffffff l 0 46 0 90 0 0 9 0 0 9')).toThrow(/quarter/);
  });

  it('turns every wall outwards, and every roof up', () => {
    const geometry = quarterGeometry(quarter[0]!, quarter[0]!.centre);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const surface = geometry.getAttribute('surface');
    let walls = 0;
    for (let at = 0; at < position.count; at += 1) {
      const kind = surface.getX(at);
      expect(isLabSurface(kind)).toBe(true);
      if (kind === SF_LAB_SURFACE.roof) expect(normal.getY(at)).toBeGreaterThan(0.99);
      if (kind !== SF_LAB_SURFACE.ribbon) continue;
      walls += 1;
      expect(position.getX(at) * normal.getX(at) + position.getZ(at) * normal.getZ(at)).toBeGreaterThan(0); // prettier-ignore
    }
    expect(walls).toBe(24);
  });

  it('leaves a yard open to the sky, with walls that look into it', () => {
    const geometry = quarterGeometry(quarter[1]!, { x: 2900, z: 2000 }, true);
    const [position, normal, surface] = ['position', 'normal', 'surface'].map((name) =>
      geometry.getAttribute(name),
    );
    let area = 0;
    for (let at = 0; at < position!.count; at += 3) {
      if (surface!.getX(at) !== SF_LAB_SURFACE.roof) continue;
      const [ax, az, bx, bz, cx, cz] = [0, 1, 2].flatMap((n) => [
        position!.getX(at + n),
        position!.getZ(at + n),
      ]) as [number, number, number, number, number, number];
      area += Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2;
    }
    expect(area).toBeCloseTo(40 * 30 - 10 * 10, 1);
    let inward = 0;
    for (let at = 0; at < position!.count; at += 1) {
      const [x, z] = [position!.getX(at), position!.getZ(at)];
      const isYard =
        surface!.getX(at) === SF_LAB_SURFACE.brick && x > 5 && x < 25 && z > 5 && z < 25;
      if (!isYard) continue;
      inward += 1;
      expect((15 - x) * normal!.getX(at) + (15 - z) * normal!.getZ(at)).toBeGreaterThan(0);
    }
    expect(inward).toBe(24);
  });

  it('stands on the highest ground along its walls, one mesh for a square', () => {
    const root = new Object3D();
    root.scale.set(0.79, 1, 0.79);
    root.position.set(400, 0, -400);
    root.updateMatrixWorld(true);
    const meshes = raiseQuarter(root, quarter, (x) => (x - 3000) * 0.1);
    expect(meshes.map((mesh) => mesh.userData['square'] as string)).toEqual(['6_2', '5_4']);
    const [lab] = meshes;
    expect(topOf(lab!)).toBeCloseTo(3 + 26.5 + 2.6, 1);
    expect(lab!.getWorldPosition(lab!.position.clone()).x).toBeCloseTo(3015, 3);
    expect(lab!.getWorldScale(lab!.scale.clone()).x).toBeCloseTo(1, 6);
    expect(lab!.userData['far']).toBeDefined();
  });

  it('makes room for itself and for nothing else', () => {
    const isGone = clearsAt(quarter);
    expect(isGone(3015, 1010)).toBe(true);
    expect(isGone(3040, 1010)).toBe(false);
    // The old arena goes, the sheds on the piers stay.
    expect(isGone(2794, 1225)).toBe(true);
    expect(isGone(3140, 515)).toBe(false);
    const plots = quarterPlots(quarter);
    expect(besideQuarter(plots, isGone)).toHaveLength(0);
  });

  it('has cranes and sheds in the shipyard, where the survey has homes', () => {
    const [plot] = quarterPlots(quarter.slice(0, 1));
    const home = (x: number, z: number) => ({
      ...plot!,
      use: 'home' as const,
      centre: { x, z },
      rings: [[{ x: x - 4, z: z - 4 }, { x: x + 4, z: z - 4 }, { x: x + 4, z: z + 4 }, { x: x - 4, z: z + 4 }]], // prettier-ignore
    });
    const left = besideQuarter(
      [home(2809, 1866), home(2794, 1828), home(2700, 1828)],
      clearsAt(quarter),
    );
    expect(left.map(({ use }) => use)).toEqual(['shed', 'home']);
  });

  it('sets a coping in from the edge by its own width', () => {
    const inner = insetRing([[0, 0, 5], [10, 0, 5], [10, 6, 5], [0, 6, 5]], 0.5)!; // prettier-ignore
    expect(inner.map((corner) => corner.map((part) => Number(part.toFixed(6))))).toEqual([[0.5, 0.5, 5], [9.5, 0.5, 5], [9.5, 5.5, 5], [0.5, 5.5, 5]]); // prettier-ignore
    expect(insetRing([[0, 0, 5], [0.4, 0, 5], [10, 6, 5]], 0.5)).toBeNull(); // prettier-ignore
  });

  it('has the whole of Mission Bay, each building in one square', () => {
    expect(all.length).toBeGreaterThan(110);
    for (const { volumes, centre, floors } of all) {
      expect(floors).toBeGreaterThan(0);
      expect(volumes[0]!.fromM).toBe(0);
      const isNorth = centre.z < 0;
      expect(squareName(squareAt(centre.x, centre.z))).toMatch(isNorth ? NORTH : /^[3-6]_[0-5]$/);
      for (const { toM, fromM } of volumes) expect(toM).toBeGreaterThan(fromM);
    }
  });

  it('fills the lots round the bow in Rincon Park, each as tall as it is', () => {
    const topOver = (id: string): number =>
      Math.max(...all.find((building) => building.id === id)!.volumes.map(({ toM }) => toM));
    // Hills Plaza, Hills Brothers, BayCrest, One Steuart Lane, and the clock tower by the bridge.
    expect(topOver('r12734194')).toBeCloseTo(74, -1);
    expect(topOver('r2280956')).toBeCloseTo(53, -1);
    expect(topOver('w1474571838')).toBeCloseTo(50, -1);
    expect(topOver('w667097308')).toBeCloseTo(70, -1);
    expect(topOver('r3493147')).toBeCloseTo(50, -1);
    const isGone = clearsAt(all);
    for (const [x, z] of [
      [2514, -1246],
      [2606, -1188],
      [2501, -957],
      [2413, -1417],
    ] as const) {
      expect(isGone(x, z)).toBe(true);
    }
    // The park itself and the street before it are nobody's lot.
    // The old shed of the fireboats, which is no longer there.
    expect(isGone(2714, -1284)).toBe(true);
    expect(isGone(2564, -1407)).toBe(false);
    expect(isGone(2580, -1310)).toBe(false);
  });

  it('keeps what stands under the skyway below its lower deck', () => {
    const [low] = all.filter(({ id }) => id === 'w192328863');
    expect(low!.volumes.every(({ toM }) => toM <= 16)).toBe(true);
  });

  it('stands at the top of level land, and at the foot of a hill with storeys enough to see over it', () => {
    const plaza = all.find(({ id }) => id === 'r12734194')!;
    const base = plaza.volumes[0]!;
    const flat = standOn(plaza, () => 4);
    expect(flat).toEqual({ building: plaza, footM: 4 });
    const minX = Math.min(...base.rings[0]!.map(({ x }) => x));
    const maxX = Math.max(...base.rings[0]!.map(({ x }) => x));
    const { building, footM } = standOn(plaza, (x) => 5 + ((maxX - x) / (maxX - minX)) * 21);
    expect(footM).toBeCloseTo(5, 0);
    const top = building.volumes[0]!.toM;
    expect(footM + top).toBeGreaterThanOrEqual(26 + base.storeyM - 0.5);
    // Whole storeys, and what stands on the roof goes up with it.
    expect((top - base.toM) / base.storeyM).toBeCloseTo(
      Math.round((top - base.toM) / base.storeyM),
      5,
    );
    building.volumes.slice(1).forEach(({ fromM, toM }, at) => {
      const was = plaza.volumes[at + 1]!;
      expect(fromM - was.fromM).toBeCloseTo(top - base.toM, 5);
      expect(toM - fromM).toBeCloseTo(was.toM - was.fromM, 5);
    });
  });

  it('stands a pier on its deck, however far down the water is', () => {
    const pier = all.find(({ name }) => name === 'Pier 28')!;
    const maxX = Math.max(...pier.volumes[0]!.rings[0]!.map(({ x }) => x));
    const { building, footM } = standOn(pier, (x) => (x < maxX - 100 ? 10 : 0));
    expect(footM).toBe(10);
    expect(building).toBe(pier);
  });

  it('has one hall from deck to eaves on a pier, with a lantern on its roof', () => {
    const piers = all.filter(
      ({ address }) => address.startsWith('Pier ') && address !== 'Pier 22 1/2',
    );
    expect(piers.length).toBeGreaterThan(10);
    for (const { volumes } of piers) {
      expect(volumes[0]).toMatchObject({ look: 'S', variant: 2 });
      expect(volumes[0]!.storeyM).toBeCloseTo(volumes[0]!.toM, 1);
      for (const { look, fromM } of volumes.slice(1)) {
        expect(look).toBe('S');
        expect(fromM).toBe(volumes[0]!.toM);
      }
    }
  });
});
