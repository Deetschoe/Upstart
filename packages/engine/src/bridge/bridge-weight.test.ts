import { existsSync, readFileSync } from 'node:fs';

import { BufferAttribute, BufferGeometry, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import type { Building } from '../sights/scene.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { withSfSea } from '../world/sf-sea.js';
import { placeAt, ROAD_S } from './bridge-plan.js';
import { cityView } from './city-view.js';
import { deck } from './deck.js';
import { createDistantCars } from './distant-cars.js';
import { farBridge, nearLines } from './far-bridge.js';
import { createMovers } from './movers.js';
import { TRIM_M } from './near-bridge.js';
import { createRails } from './rails.js';
import { site } from './site.js';
import { southHeight, southHill } from './south-hill.js';
import { Steel } from './steel.js';
import { stretchOf } from './stretch.js';
import { towers } from './towers.js';
import { createWisps } from './wisps.js';

const GROUND = new URL('../../../../content/sf/ground.bin', import.meta.url);
const ORIGIN = [-5225, 0, -4550] as const;

function run<T>(building: Building<T>): T {
  for (;;) {
    const { done, value } = building.next();
    if (done === true) return value;
  }
}
const trianglesOf = ({ geometry }: { readonly geometry: BufferGeometry }): number =>
  (geometry.index?.count ?? 0) / 3;

describe('one stretch of the small parts', () => {
  it('is all of what stands near and nothing of what does not', () => {
    // A triangle every five metres along the bridge, in no order.
    const places = Array.from({ length: 200 }, (_, n) => ((n * 73) % 200) * 5);
    const at = new Float32Array(
      places.flatMap((s) => [0, 1, 2].flatMap(() => [0, 0, placeAt(s, 0)[1]])),
    );
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(at, 3));
    geometry.setIndex(places.flatMap((_, n) => [n * 3, n * 3 + 1, n * 3 + 2]));
    stretchOf(geometry, 0, 100).step(500);
    const { start, count } = geometry.drawRange;
    const drawn = Array.from(
      { length: count / 3 },
      (_, n) => places[(geometry.index?.getX(start + n * 3) ?? 0) / 3] ?? -1,
    ).sort((a, b) => a - b);
    expect(drawn[0]).toBeGreaterThanOrEqual(395);
    expect(drawn[0]).toBeLessThanOrEqual(405);
    expect(drawn[drawn.length - 1]).toBeGreaterThanOrEqual(595);
    expect(drawn[drawn.length - 1]).toBeLessThanOrEqual(605);
    expect(drawn.length).toBeGreaterThanOrEqual(39);
  });
});

describe.skipIf(!existsSync(GROUND))('the triangles of the bridge', async () => {
  const file = readFileSync(GROUND);
  const sf = await decodeSfGround(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  );
  const field = withSfSea(sf.heightfield, sf.isRoad);
  const groundAt = (x: number, z: number): number => Math.max(0, field.heightAt(x, z));
  const city = run(cityView(groundAt));

  it('are no more than there is room for, close up and from the city', () => {
    const steel = new Steel(ORIGIN);
    const small = new Steel(ORIGIN);
    run(deck(steel, small, () => 20));
    run(towers(steel));
    const shores = new Steel(ORIGIN);
    // With all of the rocks along the water.
    run(site(shores, (x, z) => southHeight(x, z) ?? 20));
    const trim = small.build().geometry;
    const stretch = stretchOf(trim, ORIGIN[2], TRIM_M);
    let window = 0;
    for (let s = ROAD_S.from; s < ROAD_S.to; s += 20) {
      stretch.step(s);
      window = Math.max(window, trim.drawRange.count / 3);
    }
    const paint = new MeshBasicMaterial();
    const rails = createRails(paint).mesh;
    // Only there for as long as the city has no ground of its own at the plaza.
    const hill = new Steel(ORIGIN);
    run(southHill(hill));
    const near =
      steel.triangles +
      window +
      shores.triangles +
      hill.triangles +
      nearLines().triangles +
      city.triangles +
      createDistantCars(paint).triangles +
      createMovers(paint, ORIGIN).triangles +
      trianglesOf(createWisps(paint).mesh) +
      trianglesOf(rails) * rails.instanceMatrix.count;
    expect(near).toBeGreaterThan(40_000);
    expect(near).toBeLessThan(60_000);
    expect(farBridge().triangles).toBeLessThan(6000);
  });

  it('has every house of the city across the water on its own ground', () => {
    const at = city.geometry(false).getAttribute('position');
    let top = 0;
    for (let i = 0; i < at.count; i += 1) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      top = Math.max(top, y);
      // The tallest needle there is stands well under this over the street it is in.
      expect(y - groundAt(x, z)).toBeLessThan(330);
      expect(y).toBeGreaterThanOrEqual(-20);
    }
    expect(top).toBeGreaterThan(200);
  });
});
