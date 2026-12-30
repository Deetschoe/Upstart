import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { resolveSfDrive } from './sf-arrival.js';
import {
  SF_STEP_M,
  bakeSfHeightfield,
  bakeSfRoads,
  resolveSfWalk,
  withLaidGround,
} from './sf-heightfield.js';
import { withSfSea } from './sf-sea.js';

/**
 * A flat quad at height `y`, spanning `[x0, x1] x [z0, z1]`.
 *
 * Built from raw triangles rather than `PlaneGeometry` so the fixtures read as the shapes
 * they are — a slab of ground, a building on top of it — in the same coordinate frame the
 * assertions use.
 */
function slab(x0: number, x1: number, z0: number, z1: number, y: number): Mesh {
  const geometry = new BufferGeometry();
  // prettier-ignore
  const positions = new Float32Array([
    x0, y, z0,  x1, y, z0,  x1, y, z1,
    x0, y, z0,  x1, y, z1,  x0, y, z1,
  ]);
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  return new Mesh(geometry);
}

/** 100 m of ground at zero, with a 12 m building occupying the middle 20 m. */
function city(): Group {
  const group = new Group();
  group.add(slab(0, 100, 0, 100, 0));
  group.add(slab(40, 60, 40, 60, 12));
  return group;
}

describe('bakeSfHeightfield', () => {
  it('keeps the street under a landmark that says which part of it stands', () => {
    const group = city();
    const hall = slab(10, 38, 10, 38, 20);
    hall.userData['standing'] = slab(10, 22, 10, 38, 20).geometry;
    group.add(hall);
    const field = bakeSfHeightfield(group);
    expect(field.heightAt(16, 25)).toBeCloseTo(20, 1);
    expect(field.heightAt(32, 25)).toBeCloseTo(0, 1);
  });

  it('reports the highest surface in a cell, not the lowest', () => {
    // A roof counts as ground: walk onto a building and you are on it. Sampling the lowest
    // surface would put the character inside the building he is standing on.
    const field = bakeSfHeightfield(city(), 4);

    expect(field.heightAt(50, 50)).toBe(12);
    expect(field.heightAt(10, 10)).toBe(0);
  });

  it('covers the middle of a triangle, not only its corners', () => {
    // Terrain triangles in the real export run to tens of metres. Splatting at the vertices
    // alone leaves a hole in the middle of every hillside, which is a hole in the floor.
    const single = new Group();
    single.add(slab(0, 200, 0, 200, 25));
    const field = bakeSfHeightfield(single, 4);

    expect(field.heightAt(100, 100)).toBe(25);
    expect(field.heightAt(37, 163)).toBe(25);
  });

  it('holds the edge height rather than dropping off the grid', () => {
    // Flying out past the last mesh and having the floor vanish is the failure this module
    // exists to prevent. Off the edge the answer is the edge, not a sentinel.
    const field = bakeSfHeightfield(city(), 4);

    expect(field.heightAt(-500, 50)).toBe(0);
    expect(field.heightAt(5000, 5000)).toBe(0);
  });

  it('fills a cell no triangle reached from its neighbours', () => {
    // About 0.1% of the real grid is missed because a triangle can be smaller than a cell.
    // Left unfilled those cells read as -Infinity, which is a pit that swallows the player.
    const holed = new Group();
    holed.add(slab(0, 40, 0, 100, 30));
    // A deliberate 4 m gap in x, narrower than one cell of the 8 m grid used here.
    holed.add(slab(44, 100, 0, 100, 30));
    const field = bakeSfHeightfield(holed, 8);

    for (let x = 0; x <= 100; x += 2) {
      expect(field.heightAt(x, 50)).toBeGreaterThan(0);
    }
  });

  it('looks a cell up where the bake wrote it', () => {
    // The lookup rounded while the bake floored, which put every query half a cell — two
    // metres — from the cell it was answering about. The collision world was shifted bodily
    // off the world you could see, which is what dropped a character off a roof edge he was
    // visibly standing on and then shoved him out of the building he fell into.
    const stepped = new Group();
    stepped.add(slab(0, 100, 0, 100, 0));
    stepped.add(slab(50, 100, 0, 100, 12));
    const field = bakeSfHeightfield(stepped, 4);

    // 4 m clear of the step in a 4 m grid: one cell of inflation is the most this may cost.
    expect(field.heightAt(46, 50)).toBe(0);
    expect(field.heightAt(52, 50)).toBe(12);
  });

  it('never reads below a surface it can see, anywhere on it', () => {
    // The cell holds the highest surface *anywhere within it*, so a roof grows by up to a cell
    // rather than shrinking by one. Shrunk, a character standing near an edge falls through a
    // roof he is visibly on and ends up inside the building — the failure this is here to end.
    const platform = new Group();
    platform.add(slab(0, 100, 0, 100, 0));
    platform.add(slab(30, 51, 30, 51, 9));
    const field = bakeSfHeightfield(platform, 4);

    for (let x = 30; x <= 51; x += 0.5) {
      for (let z = 30; z <= 51; z += 0.5) {
        expect(field.heightAt(x, z)).toBe(9);
      }
    }
  });

  it('skips a wall, which has nothing to say about the ground', () => {
    // A vertical triangle is edge-on from above. Rasterising it smears the height of whatever
    // it reaches up to across the street at its foot, one cell wide, for no gain: the roof
    // polygon already covers the footprint.
    const wall = new Group();
    wall.add(slab(0, 100, 0, 100, 0));
    const upright = new BufferGeometry();
    // prettier-ignore
    upright.setAttribute('position', new BufferAttribute(new Float32Array([
      50, 0, 20,  50, 40, 20,  50, 40, 80,
    ]), 3));
    wall.add(new Mesh(upright));
    const field = bakeSfHeightfield(wall, 4);

    expect(field.heightAt(50, 50)).toBe(0);
  });

  it('reports what it cost, for the overlay', () => {
    const field = bakeSfHeightfield(city(), 4);

    expect(field.bytes).toBe(field.cols * field.rows * 4);
  });
});

describe('bakeSfRoads', () => {
  /** A slab that climbs `rise` metres for each one east. */
  const slope = (z0: number, z1: number, rise: number, lift: number): Mesh => {
    const mesh = slab(0, 100, z0, z1, 0);
    const position = mesh.geometry.getAttribute('position');
    for (let at = 0; at < position.count; at++) {
      position.setY(at, position.getX(at) * rise + lift);
    }
    return mesh;
  };

  it('knows a road on the steepest street there is, and what is beside or over it', () => {
    const group = new Group();
    const road = slope(40, 60, 0.4, 0.14);
    road.name = 'Wayshighway__0';
    group.add(slope(0, 100, 0.4, 0), road, slab(70, 80, 40, 60, 60));
    const isRoad = bakeSfRoads(group, bakeSfHeightfield(group, 2));
    for (let x = 5; x < 65; x += 2) {
      expect(isRoad(x, 51)).toBe(true);
      expect(isRoad(x, 31)).toBe(false);
    }
    expect(isRoad(75, 51)).toBe(false);
    expect(isRoad(-50, 51)).toBe(false);
  });
});

describe('withLaidGround', () => {
  // A wall 85 m tall from x = 40 on, and a doorstep laid over the first metres of it.
  const flat = bakeSfHeightfield(city(), 4);
  const field = { ...flat, heightAt: (x: number): number => (x < 40 ? 0 : 85) };
  const onStep = (x: number, z: number): boolean => x > 39 && x < 43 && Math.abs(z - 50) <= 1.6;
  const laid = withLaidGround(field, (x, z) => (onStep(x, z) ? 0.1 : null));
  const from = { x: 41.8, z: 51.59 };

  it('has nobody walk off the side of a doorstep and onto the roof', () => {
    const past = { x: 41.75, z: 51.63 };
    const walked = resolveSfWalk(laid, from, past, 0.1, 0.35);
    expect(laid.heightAt(walked.x, walked.z)).toBeLessThan(1);
    // Along the edge, and not stuck to it.
    expect(walked.x).toBe(past.x);
    expect(resolveSfWalk(laid, from, { x: 41.8, z: 51.5 }, 0.1, 0.35).z).toBe(51.5);
  });

  it('has nobody ride up there either', () => {
    const pose = { x: 41.75, z: 51.63, headingRad: 0, speedMps: 3 };
    const ridden = resolveSfDrive(laid, from, pose, 0.5);
    expect(laid.heightAt(ridden.x, ridden.z)).toBeLessThan(1);
  });

  it('has a car go on over the last line of the grid where a layer goes on with the land', () => {
    const maxZ = flat.minZ + flat.rows * flat.cellM;
    const sea = withSfSea({ ...flat, heightAt: () => 5 }, () => false);
    const road = withLaidGround(sea, (x, z) => (x < 40 && z >= maxZ ? 5.1 : null));
    const over = (x: number): number => {
      const pose = { x, z: maxZ - 1.5, headingRad: 0, speedMps: 20 };
      return resolveSfDrive(road, { x, z: maxZ - 2.5 }, pose, 2.1).z;
    };
    expect(over(20)).toBe(maxZ - 1.5);
    // Beside it there is only water.
    expect(over(60)).toBe(maxZ - 2.5);
  });
});

describe('resolveSfWalk', () => {
  const field = bakeSfHeightfield(city(), 4);
  const RADIUS = 0.35;

  it('lets a character walk across flat ground', () => {
    const to = { x: 20, z: 10 };

    expect(resolveSfWalk(field, { x: 10, z: 10 }, to, 0, RADIUS)).toEqual(to);
  });

  it('stops a character at a building wall', () => {
    // The whole point: San Francisco has no baked footprints, so the only thing that knows a
    // wall is there is the fact that the ground ahead is twelve metres higher.
    const from = { x: 30, z: 50 };
    const resolved = resolveSfWalk(field, from, { x: 50, z: 50 }, 0, RADIUS);

    expect(resolved.x).toBeLessThan(40);
  });

  it('slides along a wall instead of stopping dead', () => {
    // Walking into a building at an angle has to keep the component that is still legal.
    // Refusing the whole move is what makes a wall feel like glue.
    const from = { x: 30, z: 50 };
    const resolved = resolveSfWalk(field, from, { x: 50, z: 56 }, 0, RADIUS);

    expect(resolved.z).toBe(56);
    expect(resolved.x).toBe(30);
  });

  it('lets a character out of a wall his shoulder is already in', () => {
    // Put down 10 cm from it: a frame's step away still leaves the shoulder inside.
    const wall = { ...field, heightAt: (x: number): number => (x < 40 ? 0 : 10) };
    const from = { x: 39.9, z: 50 };
    const away = { x: 39.82, z: 50 };
    expect(resolveSfWalk(wall, from, away, 0, RADIUS)).toEqual(away);
    // And no farther in.
    expect(resolveSfWalk(wall, from, { x: 40.2, z: 50 }, 0, RADIUS).x).toBeLessThan(40);
  });

  it('lets a character walk across the roof he is standing on', () => {
    // `feetY`, not the height at `from`. A character on the roof is level with it, so the
    // roof is not a wall to him — and stepping off the far side is a drop, not a block.
    const from = { x: 45, z: 50 };
    const to = { x: 55, z: 50 };

    expect(resolveSfWalk(field, from, to, 12, RADIUS)).toEqual(to);
  });

  it('allows a kerb and refuses a storey', () => {
    const stepped = new Group();
    stepped.add(slab(0, 100, 0, 100, 0));
    stepped.add(slab(50, 100, 0, 100, SF_STEP_M - 0.2));
    const kerb = bakeSfHeightfield(stepped, 4);

    expect(resolveSfWalk(kerb, { x: 40, z: 50 }, { x: 60, z: 50 }, 0, RADIUS).x).toBe(60);

    const storey = new Group();
    storey.add(slab(0, 100, 0, 100, 0));
    storey.add(slab(50, 100, 0, 100, 3));

    expect(
      resolveSfWalk(bakeSfHeightfield(storey, 4), { x: 40, z: 50 }, { x: 60, z: 50 }, 0, RADIUS).x,
    ).toBe(40);
  });

  it('keeps the body out of the wall, not just the navel', () => {
    // Sampling the centre alone lets a character stand with half of himself inside a
    // building before the cell under his middle finally reads as tall.
    const from = { x: 30, z: 50 };
    const resolved = resolveSfWalk(field, from, { x: 39.9, z: 50 }, 0, 2);

    expect(resolved).toEqual(from);
  });
});
