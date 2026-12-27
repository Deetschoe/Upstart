import {
  type BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from 'three';
import { describe, expect, it } from 'vitest';

import {
  createTileSurfaceProbe,
  isWalkable,
  judgeSite,
  kerbHeading,
  siteCandidate,
  streetNear,
  surfaceFromColour,
  wallHeading,
} from './trash-site.js';

describe('surfaceFromColour', () => {
  it('tells the three ground colours of the bake apart', () => {
    expect(surfaceFromColour(0.22, 0.22, 0.23)).toBe('road');
    expect(surfaceFromColour(0.5, 0.49, 0.47)).toBe('pavement');
    expect(surfaceFromColour(0.38, 0.4, 0.34)).toBe('yard');
  });

  it('and the three that the city is repainted in', () => {
    expect(surfaceFromColour(0.09, 0.1, 0.11)).toBe('road');
    expect(surfaceFromColour(0.45, 0.44, 0.39)).toBe('pavement');
    expect(surfaceFromColour(0.26, 0.3, 0.16)).toBe('yard');
  });
});

describe('createTileSurfaceProbe', () => {
  function slab(level: number): Mesh<BufferGeometry> {
    const geometry = new PlaneGeometry(10, 10).rotateX(-Math.PI / 2);
    geometry.setAttribute(
      'color',
      new Float32BufferAttribute(new Array<number>(12).fill(level), 3),
    );
    return new Mesh(geometry, new MeshBasicMaterial());
  }

  it('reads the painted ground, and admits what it cannot see', () => {
    const probe = createTileSurfaceProbe((x) => (x > 100 ? null : [slab(0.22)]));
    expect(probe(0, 0)).toBe('road');
    expect(probe(50, 0)).toBe('unknown');
    expect(probe(200, 0)).toBe('unknown');
  });
});

describe('judgeSite', () => {
  const anywhere = (): boolean => true;
  const step = (x: number): number => (x > 3 ? 9 : 0);

  it('refuses walls, roofs and yards, and the road, and takes pavement', () => {
    const flat = (): number => 0;
    expect(judgeSite(0, 5, flat, () => 'pavement', anywhere)).toBe('good');
    expect(judgeSite(0, 5, flat, () => 'road', anywhere)).toBe('refused');
    expect(judgeSite(0, 5, flat, () => 'yard', anywhere)).toBe('refused');
    expect(judgeSite(0, 5, flat, () => 'building', anywhere)).toBe('refused');
    // Against the wall: half the cart would be inside it.
    expect(judgeSite(2.8, 0, step, () => 'pavement', anywhere)).toBe('refused');
  });

  it('falls back to whether anybody could walk there', () => {
    const walk = (x: number, z: number): boolean => isWalkable(0, 0, x, z, step);
    // The foot of the wall is the pavement; the open is as likely as not a road.
    expect(judgeSite(1, 0, step, null, walk)).toBe('good');
    expect(judgeSite(-6, 0, step, null, walk)).toBe('fallback');
    expect(judgeSite(8, 0, step, null, walk)).toBe('refused');
    expect(isWalkable(0, 0, 10, 0, (x) => x * 0.3)).toBe(true);
  });
});

describe('streetNear', () => {
  it('is the player, unless he is up on a roof', () => {
    const roof = (x: number): number => (x > 3 ? 9 : 0);
    expect(streetNear(-5, 0, roof)).toEqual({ x: -5, z: 0 });
    expect(roof(streetNear(12, 0, roof).x)).toBe(0);
    // A steep street is not a roof.
    expect(streetNear(0, 0, (x) => x * 0.3)).toEqual({ x: 0, z: 0 });
  });
});

describe('placing', () => {
  it('starts at the spot asked for and stays within reach of it', () => {
    expect(siteCandidate(5, 6, 0)).toEqual({ x: 5, z: 6 });
    for (let attempt = 0; attempt < 36; attempt += 1) {
      const spot = siteCandidate(0, 0, attempt);
      expect(Math.hypot(spot.x, spot.z)).toBeLessThan(12);
    }
  });

  it('turns a cart to the road, and leaves it alone where there is none', () => {
    expect(kerbHeading(0, 0, (x) => (x > 1 ? 'road' : 'pavement'))).toBeCloseTo(Math.PI / 2);
    expect(kerbHeading(0, 0, () => 'pavement')).toBeNull();
    // Due east is the first wall met, so the cart looks west.
    expect(wallHeading(0, 0, (x) => (x > 1.2 ? 9 : 0))).toBeCloseTo(Math.PI * 1.5);
    expect(wallHeading(0, 0, () => 0)).toBeNull();
  });
});
