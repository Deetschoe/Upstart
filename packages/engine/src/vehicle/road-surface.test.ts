import { Float32BufferAttribute, BufferGeometry, Group, LOD, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { CitySquare } from '../world/sf-facing.js';
import { createRoadSurface } from './road-surface.js';

/** A square 40 m across, facing up, at `heightAt` its corners. */
function plate(heightAt: (x: number, z: number) => number): Mesh {
  const at = (x: number, z: number): number[] => [x, heightAt(x, z), z];
  const corners = [
    ...[at(-20, -20), at(-20, 20), at(20, 20)],
    ...[at(-20, -20), at(20, 20), at(20, -20)],
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners.flat(), 3));
  return new Mesh(geometry);
}

describe('the road as drawn', () => {
  it('is as high as the slope is there, not as its highest corner', () => {
    const city = new Group().add(plate((x) => 10 + x * 0.1));
    const surface = createRoadSurface(() => city);
    expect(surface.heightAt(5, 3, 10.6)).toBeCloseTo(10.5);
    expect(surface.heightAt(-17, -11, 8.5)).toBeCloseTo(8.3);
  });

  it('is nothing past the edge, and nothing before there is a city', () => {
    const city = new Group().add(plate(() => 0));
    expect(createRoadSurface(() => city).heightAt(30, 0, 0)).toBeNull();
    expect(createRoadSurface(() => null).heightAt(0, 0, 0)).toBeNull();
  });

  it('is the street and not the deck over it', () => {
    const city = new Group().add(
      plate(() => 0),
      plate(() => 6),
    );
    const surface = createRoadSurface(() => city);
    expect(surface.heightAt(0, 0, 0.2)).toBeCloseTo(0);
    expect(surface.heightAt(0, 0, 6.2)).toBeCloseTo(6);
  });

  it('asks the full detail, whatever distance the square is drawn at', () => {
    const lod = new LOD();
    lod.addLevel(
      plate(() => 1),
      0,
    );
    lod.addLevel(
      plate(() => 1.3),
      500,
    );
    const surface = createRoadSurface(() => new Group().add(lod));
    expect(surface.heightAt(0, 0, 1.2)).toBeCloseTo(1);
  });

  it('follows a square that is drawn from other ground', () => {
    const mesh = plate(() => 1);
    const square = new CitySquare();
    square.addLevel(mesh, 0);
    square.settle([mesh], mesh);
    const city = new Group().add(square);
    const surface = createRoadSurface(() => city);
    expect(surface.heightAt(0, 0, 1)).toBeCloseTo(1);
    const old = square.replace(mesh, plate(() => 1.5).geometry);
    expect(surface.heightAt(0, 0, 1.5)).toBeCloseTo(1.5);
    square.replace(mesh, old);
    expect(surface.heightAt(0, 0, 1)).toBeCloseTo(1);
  });

  it('has the street of a square that is drawn without it', () => {
    const mesh = plate(() => 1);
    const square = new CitySquare();
    square.addLevel(mesh, 0);
    square.updateMatrixWorld(true);
    square.settle([mesh]);
    // From far down the hill the street faces away, and the player is about to arrive on it.
    const camera = new PerspectiveCamera();
    camera.position.set(900, -150, 0);
    camera.updateMatrixWorld(true);
    square.update(camera);
    expect(mesh.geometry.getIndex()?.count).toBe(0);
    const surface = createRoadSurface(() => new Group().add(square));
    expect(surface.heightAt(0, 0, 1.2)).toBeCloseTo(1);
  });

  it('gets the squares around ready one at a time, and leaves the far ones', () => {
    const near = plate(() => 1);
    const next = plate(() => 2);
    next.position.set(100, 0, 0);
    const far = plate(() => 3);
    far.position.set(2000, 0, 0);
    const surface = createRoadSurface(() => new Group());
    expect(surface.prepare(0, 0)).toBe(false);
    const city = new Group().add(far, next, near);
    const roads = createRoadSurface(() => city);
    expect([1, 2, 3].map(() => roads.prepare(0, 0))).toEqual([true, true, false]);
    expect(roads.heightAt(100, 0, 2)).toBeCloseTo(2);
    // One it was not ready for is still there, only later.
    expect(roads.heightAt(2000, 0, 3)).toBeCloseTo(3);
  });

  it('follows the city it is given', () => {
    let city = new Group().add(plate(() => 1));
    const surface = createRoadSurface(() => city);
    expect(surface.heightAt(0, 0, 1)).toBeCloseTo(1);
    city = new Group().add(plate(() => 2));
    expect(surface.heightAt(0, 0, 2)).toBeCloseTo(2);
  });
});
