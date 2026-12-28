import { existsSync, readFileSync } from 'node:fs';

import { type BufferGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { createTrashField } from '../gameplay/trash.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { SF_STEP_M } from '../world/sf-heightfield.js';
import { stairsAt } from './entry.js';
import { buildCopy, COPIES, entryOf } from './houses.js';
import { groundOf, inWorld, onPlot, PLOTS } from './plots.js';
import { solid, stairSpots, Stoops, wayEnd } from './stoops.js';
import { inPark, isMapped, PLANTED } from './trees.js';
import { plotFinder } from './victorians.js';

const GROUND = new URL('../../../../content/sf/ground.bin', import.meta.url);

const plotOf = (id: string): (typeof PLOTS)[number] => {
  const plot = PLOTS.find((one) => one.id === id);
  if (plot === undefined) throw new Error(`no plot ${id}`);
  return plot;
};

const LADIES = [710, 712, 714, 716, 718, 720].map((number) => `steiner-${String(number)}`);

const trianglesOf = (geometry: BufferGeometry): number => (geometry.getIndex()?.count ?? 0) / 3;

describe('the houses round Alamo Square', () => {
  it('has the painted ones side by side, each further down the hill than the last', () => {
    const row = [...LADIES, 'steiner-722'].map(plotOf);
    for (let i = 1; i < row.length; i += 1) {
      const [a, b] = [row[i - 1]!, row[i]!];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(13);
      expect(b.ground[0]).toBeLessThan(a.ground[0]);
      // They look over Steiner Street at the park, which is west of them.
      expect(Math.sin(a.headingRad)).toBeLessThan(-0.95);
      expect(b.top).toBeLessThan(a.top + 0.2);
    }
  });

  it('puts the mansion on the corner of Steiner Street and Golden Gate Avenue', () => {
    const mansion = plotOf('steiner-1057');
    expect(mansion.corner).not.toBe(0);
    // It looks east over Steiner Street, a block and a half north of the park.
    expect(Math.sin(mansion.headingRad)).toBeGreaterThan(0.95);
    expect(mansion.z).toBeLessThan(0);
    expect(mansion.top - mansion.foot).toBeGreaterThan(12);
  });

  it('is there and back again between a plot and the world', () => {
    for (const plot of PLOTS.slice(0, 40)) {
      const { x, z } = inWorld(plot, 3.2, -1.4);
      const { u, w } = onPlot(plot, x, z);
      expect(u).toBeCloseTo(3.2, 6);
      expect(w).toBeCloseTo(-1.4, 6);
    }
  });

  it('shows its front door to whoever stands at the top of its stairs', () => {
    const hidden = PLOTS.filter((plot) => {
      const entry = entryOf(plot);
      const middle = (entry.u0 + entry.u1) / 2;
      const [eye, door] = [entry.headW - 0.1, entry.doorW].map((w) => {
        const { x, z } = inWorld(plot, middle, w);
        return new Vector3(x, entry.floorY + 1.5, z);
      });
      const way = door!.clone().sub(eye!);
      const far = way.length() - 0.2;
      const house = new Mesh(buildCopy(plot, 'near').geometry());
      return new Raycaster(eye!, way.normalize(), 0, far).intersectObject(house).length > 0;
    });
    expect(hidden.map(({ id }) => id)).toEqual([]);
  });

  it('builds each on its own plot, as high as it was, and simpler from further off', () => {
    const sums = COPIES.map(() => 0);
    for (const plot of PLOTS) {
      const built = COPIES.map((copy) => buildCopy(plot, copy).geometry());
      const [near, middle, far] = built.map(trianglesOf);
      expect(near, plot.id).toBeGreaterThan(middle!);
      expect(middle, plot.id).toBeGreaterThan(far!);
      built.forEach((geometry, i) => {
        sums[i]! += trianglesOf(geometry);
        geometry.computeBoundingBox();
        const box = geometry.boundingBox!;
        const at = inWorld(plot, plot.widthM / 2, -5);
        expect(box.containsPoint({ x: at.x, y: plot.foot + 2, z: at.z } as never), plot.id).toBe(
          true,
        );
        // A tower may stand over its roof, but nothing is on stilts or as high as a church.
        expect(box.max.y, plot.id).toBeGreaterThan(plot.top - 3);
        expect(box.max.y, plot.id).toBeLessThan(plot.top + 7);
        expect(box.min.y, plot.id).toBeLessThan(Math.max(...plot.ground) + 0.02);
        for (const value of geometry.getAttribute('position').array) {
          if (!Number.isFinite(value)) throw new Error(`${plot.id} has a corner nowhere`);
        }
        geometry.dispose();
      });
    }
    expect(sums[0]! / PLOTS.length).toBeLessThan(1100);
    expect(sums[1]! / PLOTS.length).toBeLessThan(260);
    expect(sums[2]! / PLOTS.length).toBeLessThan(70);
  }, 30_000);

  it('finds the plot under a spot, and none in the street', () => {
    const find = plotFinder(PLOTS);
    const mansion = plotOf('steiner-1057');
    const inside = inWorld(mansion, mansion.widthM / 2, -4);
    const outside = inWorld(mansion, mansion.widthM / 2, mansion.roadM + 3);
    expect(find(inside.x, inside.z)).toBe(mansion);
    expect(find(outside.x, outside.z)).toBeNull();
  });
});

describe('the stairs up to them', () => {
  it('goes up in steps a foot can take, to a door that is not in the ground', () => {
    for (const plot of PLOTS) {
      const entry = entryOf(plot);
      const middle = (entry.u0 + entry.u1) / 2;
      expect(entry.u1 - entry.u0, plot.id).toBeGreaterThan(0.85);
      for (const u of [entry.u0, entry.u1]) {
        expect(entry.floorY, plot.id).toBeGreaterThan(groundOf(plot, u, 0));
      }
      let last = groundOf(plot, middle, entry.footW + 0.02);
      const rises: number[] = [];
      for (let w = entry.footW - 0.01; w > entry.doorW; w -= 0.05) {
        const height = stairsAt(plot, entry, middle, w) ?? Number.NaN;
        rises.push(height - last);
        last = height;
      }
      // A gap in them would be no number, and those are the least and the most of any row.
      expect(Math.max(...rises), plot.id).toBeLessThan(0.32);
      expect(Math.min(...rises), plot.id).toBeGreaterThan(-0.12);
      expect(last).toBeCloseTo(entry.floorY, 5);
    }
  });

  it('leaves the pavement free to walk along', () => {
    for (const plot of PLOTS) {
      const { footW } = entryOf(plot);
      // One house in the model has the road right at its wall, and one step into it.
      if (plot.roadM === 0) continue;
      expect(plot.roadM - footW, plot.id).toBeGreaterThan(1.4);
    }
  });

  it('is found from anywhere on it, with a wall on either side', () => {
    const stoops = new Stoops();
    for (const { plot, entry } of stoops.all) {
      const middle = (entry.u0 + entry.u1) / 2;
      const on = inWorld(plot, middle, entry.headW - 0.1);
      expect(stoops.heightAt(on.x, on.z), plot.id).toBeCloseTo(entry.floorY, 4);
      const off = inWorld(plot, middle, wayEnd(plot, entry.footW) + 0.5);
      expect(stoops.heightAt(off.x, off.z), plot.id).toBeNull();
      const walls: Parameters<Stoops['collect']>[3] = [];
      stoops.collect(on.x, on.z, 1.5, walls);
      expect(walls.length, plot.id).toBeGreaterThanOrEqual(3);
    }
    expect(stoops.heightAt(0, 0)).toBeNull();
  });

  it('has no bin put on it, however close somebody arrives', () => {
    const stoops = new Stoops();
    const { x, z, plot } = stoops.all.find((stoop) => stoop.plot.id === 'steiner-1057')!;
    const heightAt = (atX: number, atZ: number): number => {
      const { u, w } = onPlot(plot, atX, atZ);
      return stoops.heightAt(atX, atZ) ?? (w < 0 ? plot.top : groundOf(plot, u, w));
    };
    const binsOnStairs = (keepFree: ReturnType<typeof stairSpots>): number => {
      const field = createTrashField({
        count: 40,
        innerRadiusM: 0,
        outerRadiusM: 9,
        centreX: x,
        centreZ: z,
        surfaceAt: () => 'unknown',
        keepFree,
      });
      field.settle(heightAt);
      for (let frame = 0; frame < 3000; frame += 1) field.update(0.05, frame * 0.05);
      const on = field.carts.filter((cart) => {
        const height = stoops.heightAt(cart.x, cart.z);
        const { u, w } = onPlot(plot, cart.x, cart.z);
        return height !== null && height > groundOf(plot, u, w) + 0.1;
      }).length;
      field.dispose();
      return on;
    };
    expect(binsOnStairs([])).toBeGreaterThan(0);
    expect(binsOnStairs(stairSpots())).toBe(0);
  });

  it('keeps every step of every house within reach of the spots that are kept free', () => {
    const spots = stairSpots();
    PLOTS.forEach((plot, i) => {
      const { u0, u1, doorW, footW } = entryOf(plot);
      for (const u of [u0, u1]) {
        for (let w = doorW; w <= footW; w += 0.1) {
          const { x, z } = inWorld(plot, u, w);
          const near = spots.slice(i * 3, i * 3 + 3).map((a) => Math.hypot(a.x - x, a.z - z));
          expect(Math.min(...near), plot.id).toBeLessThan(2.8);
        }
      }
    });
  });

  it('makes walls whose lines close', () => {
    const { outline, minX, maxX } = solid(plotOf('steiner-710'), [0, 2], [-1, 0], 9);
    expect(outline).toHaveLength(16);
    expect(maxX).toBeGreaterThan(minX);
    expect([outline![0], outline![1]]).toEqual([outline![14], outline![15]]);
  });
});

describe('the trees of the park', () => {
  it('stands none in a house or on its stairs', () => {
    const find = plotFinder(PLOTS);
    const stoops = new Stoops();
    for (const { sort, x, z } of PLANTED) {
      expect(find(x, z), `${sort} at ${String(x)}, ${String(z)}`).toBeNull();
      expect(stoops.has(x, z, 0)).toBe(false);
    }
  });

  it('knows the inside of the park from the street', () => {
    expect(inPark(-1366, 281)).toBe(true);
    expect(inPark(-1200, 290)).toBe(false);
    expect(isMapped(-1366, 281)).toBe(true);
    expect(isMapped(0, 0)).toBe(false);
  });
});

describe.skipIf(!existsSync(GROUND))('against the ground of the city', () => {
  it('leads from the pavement that is there to every flight of stairs', async () => {
    const { heightfield } = await decodeSfGround(new Uint8Array(readFileSync(GROUND)).buffer);
    const shut: string[] = [];
    const off = PLOTS.map((plot) => {
      const { u0, u1, footW } = entryOf(plot);
      const w = wayEnd(plot, footW) + 0.05;
      const away = [u0 + 0.2, (u0 + u1) / 2, u1 - 0.2].map((u) => {
        const { x, z } = inWorld(plot, u, w);
        return Math.abs(heightfield.heightAt(x, z) - groundOf(plot, u, w));
      });
      const least = Math.min(...away);
      if (least > SF_STEP_M) shut.push(`${plot.id} ${least.toFixed(1)}`);
      return least;
    }).sort((a, b) => a - b);
    expect(off[Math.floor(off.length / 2)]).toBeLessThan(0.25);
    // Behind one of them a tower of flats reaches into the squares before its door.
    expect(shut.length).toBeLessThan(2);
  });
});
