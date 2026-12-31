/**
 * The houses round the squares of downtown, North Beach and the waterfront, held against the ground
 * at their feet, as both are drawn.
 *
 * Six out of ten walls on the hills once stood in the slope up to their windows, and others ended
 * in the air on the low side. Pictures from the street show one of them at a time; this looks along
 * all of them. It reads `content/sf/city.bin`, so it fails when that was baked with older rules.
 */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

import { Mesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';

import { SF_LAB_SURFACE } from '../render/sf-lab-shader.js';
import { SF_SURFACE } from '../render/sf-shader.js';
import { COIT, DRAVES, HUNTINGTON, PATRICIA, PORTSMOUTH, SOUTH_PARK, SYDNEY, UNION, WASHINGTON, type Spot2 } from './squares-plan.js'; // prettier-ignore

const CITY = new URL('../../../../content/sf/city.bin', import.meta.url);
/** Round the middle of each, park and neighbours. Not over the water, where quays stand on piles. */
const REACH_M = 170;
const PARKS: readonly (readonly [name: string, at: Spot2])[] = [
  ['Union Square', [UNION.x, UNION.z]],
  ['Washington Square', WASHINGTON.flag],
  ['Huntington Park', HUNTINGTON.tortoises],
  ['Portsmouth Square', PORTSMOUTH.goddess],
  ['Yerba Buena Gardens', [1478, -633]],
  ['Salesforce Park', [1961, -1140]],
  ['South Park', [SOUTH_PARK.x, SOUTH_PARK.z]],
  ['Patricia’s Green', [PATRICIA.x, PATRICIA.z]],
  ['Sydney Walton Square', SYDNEY.fountain],
  ['Victoria Manalo Draves Park', DRAVES.playground],
  ['Pioneer Park', COIT.pedestal],
  ['Civic Center Plaza', [141, -21]],
  ['Jefferson Square', [-527, -244]],
];
const CELL_M = 0.5;
const COLS = Math.ceil((REACH_M * 2) / CELL_M);
/** Out from a wall, on either side. */
const OUT_M = 1.2;

interface Wall {
  readonly a: Spot2;
  readonly b: Spot2;
  /** The bottom edge, and where the shader puts the floor its shop windows stand on. */
  foot: number;
  readonly floorY: number;
}

/** What is drawn round one park: how high the ground is, and where the houses are over it. */
class Plot {
  readonly walls = new Map<string, Wall>();
  private readonly ground = new Float32Array(COLS * COLS).fill(-Infinity);
  private readonly roofed = new Uint8Array(COLS * COLS);

  constructor(private readonly at: Spot2) {}

  reaches(x: number, z: number): boolean {
    return Math.abs(x - this.at[0]) < REACH_M && Math.abs(z - this.at[1]) < REACH_M;
  }

  /** A piece of ground may be larger than all of this, with no corner in it. */
  meets(corners: readonly Vector3[]): boolean {
    const [x, z] = [corners.map((corner) => corner.x), corners.map((corner) => corner.z)];
    const isOver = (at: readonly number[], middle: number): boolean =>
      Math.max(...at) > middle - REACH_M && Math.min(...at) < middle + REACH_M;
    return isOver(x, this.at[0]) && isOver(z, this.at[1]);
  }

  /** The ground at a place out of doors, or `null`. */
  outdoors(x: number, z: number): number | null {
    const cell = this.row(z, 1) * COLS + this.row(x, 0);
    const y = this.ground[cell] ?? -Infinity;
    return !this.reaches(x, z) || this.roofed[cell] === 1 || y === -Infinity ? null : y;
  }

  paint([a, b, c]: readonly [Vector3, Vector3, Vector3], isGround: boolean): void {
    const [ax, bx, cx] = [a, b, c].map(({ x }) => this.col(x, 0)) as [number, number, number];
    const [az, bz, cz] = [a, b, c].map(({ z }) => this.col(z, 1)) as [number, number, number];
    const area2 = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area2) < 1e-4) return;
    const last = (...at: number[]): number => Math.min(COLS - 1, Math.floor(Math.max(...at)));
    const first = (...at: number[]): number => Math.max(0, Math.ceil(Math.min(...at)));
    for (let row = first(az, bz, cz); row <= last(az, bz, cz); row += 1) {
      for (let col = first(ax, bx, cx); col <= last(ax, bx, cx); col += 1) {
        const s = ((col - ax) * (cz - az) - (cx - ax) * (row - az)) / area2;
        const u = ((bx - ax) * (row - az) - (col - ax) * (bz - az)) / area2;
        if (s < 0 || u < 0 || s + u > 1) continue;
        const cell = row * COLS + col;
        if (!isGround) this.roofed[cell] = 1;
        else
          this.ground[cell] = Math.max(this.ground[cell]!, a.y + (b.y - a.y) * s + (c.y - a.y) * u);
      }
    }
  }

  private col(value: number, axis: 0 | 1): number {
    return (value - this.at[axis] + REACH_M) / CELL_M - 0.5;
  }

  private row(value: number, axis: 0 | 1): number {
    return Math.floor((value - this.at[axis] + REACH_M) / CELL_M);
  }
}

/** The houses of the quarter, whose kinds come after those of the ground. */
const QUARTER = new Set<number>(Object.values(SF_LAB_SURFACE));
const near = (value: number): string => value.toFixed(1);

/** Two triangles make a wall: they share its line and its top, and the lower foot is the wall's. */
function addWall(plot: Plot, corners: readonly [Vector3, Vector3, Vector3], highCm: number): void {
  const [a, b, c] = corners;
  const far = (p: Vector3, q: Vector3): number => Math.hypot(p.x - q.x, p.z - q.z);
  const [from, to] = ([[a, b], [b, c], [a, c]] as const).reduce((best, pair) => far(...pair) > far(...best) ? pair : best); // prettier-ignore
  if (far(from, to) < 1.5) return;
  const top = Math.max(a.y, b.y, c.y);
  const foot = Math.min(a.y, b.y, c.y);
  const ends = [from, to].map(({ x, z }) => `${near(x)} ${near(z)}`).sort();
  const key = `${ends.join(' ')} ${near(top)}`;
  const known = plot.walls.get(key);
  if (known !== undefined) known.foot = Math.min(known.foot, foot);
  else
    plot.walls.set(key, {
      a: [from.x, from.z],
      b: [to.x, to.z],
      foot,
      floorY: top - highCm / 100,
    });
}

/** Every square of the city that comes near a park, as it is up close. */
async function drawnRound(plots: readonly Plot[]): Promise<void> {
  const file = gunzipSync(readFileSync(CITY));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(new Uint8Array(file).buffer, '');
  scene.updateMatrixWorld(true);
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || !node.name.endsWith('-0')) return;
    const { geometry } = node;
    const [position, surface, facade] = ['position', '_surface', '_facade'].map((name) =>
      geometry.getAttribute(name),
    );
    const index = geometry.getIndex()!;
    for (let at = 0; at < index.count; at += 3) {
      corners.forEach((corner, k) => {
        corner.fromBufferAttribute(position!, index.getX(at + k)).applyMatrix4(node.matrixWorld);
      });
      const first = index.getX(at);
      const kind = surface!.getX(first);
      const isGround =
        kind === SF_SURFACE.ground ||
        kind === SF_SURFACE.road ||
        (kind >= SF_SURFACE.grass && !QUARTER.has(kind));
      for (const plot of plots) {
        if (!plot.meets(corners)) continue;
        if (kind === SF_SURFACE.home || kind === SF_SURFACE.shop)
          addWall(plot, corners, facade!.getW(first));
        plot.paint(corners, isGround);
      }
    }
  });
}

/** How far the ground is over the floor of a wall, and how far its foot is over the ground. */
function againstGround(plot: Plot, { a, b, foot, floorY }: Wall): readonly [number, number] {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.max(1, Math.round(long / 4));
  const [nx, nz] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
  let [sunk, floats] = [0, 0];
  for (let i = 0; i < steps; i += 1) {
    const share = (i + 0.5) / steps;
    const [x, z] = [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
    for (const out of [OUT_M, -OUT_M]) {
      const y = plot.outdoors(x + nx * out, z + nz * out);
      if (y === null) continue;
      sunk = Math.max(sunk, y - floorY);
      floats = Math.max(floats, foot - y);
    }
  }
  return [sunk, floats];
}

describe.skipIf(!existsSync(CITY))('the houses round the squares', () => {
  const plots = PARKS.map(([name, at]) => [name, new Plot(at)] as const);
  beforeAll(async () => {
    await drawnRound(plots.map(([, plot]) => plot));
  }, 60_000);

  it.each(plots)('at %s stand on the ground, and not in it', (_name, plot) => {
    const walls = [...plot.walls.values()];
    const all = walls.map((wall) => againstGround(plot, wall));
    const share = (count: number): number => count / walls.length;
    expect(walls.length).toBeGreaterThan(50);
    // Up to the knees in a steep pavement is how a house in this city stands.
    expect(share(all.filter(([sunk]) => sunk > 1).length)).toBeLessThan(0.02);
    expect(all.filter(([sunk]) => sunk > 2.5)).toEqual([]);
    expect(share(all.filter(([, floats]) => floats > 0.5).length)).toBeLessThan(0.01);
    expect(all.filter(([, floats]) => floats > 1.5)).toEqual([]);
  });
});
