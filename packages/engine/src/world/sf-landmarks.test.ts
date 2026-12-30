import { BoxGeometry, BufferGeometry, Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { SF_LAB_SURFACE } from '../render/sf-lab-shader.js';
import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../render/sf-shader.js';
import {
  SF_LANDMARKS,
  SF_LANDMARK_PREFIX,
  landmarkGeometry,
  raiseLandmarks,
  type SfLandmark,
} from './sf-landmarks.js';

const NAMES = SF_LANDMARKS.map(({ name }) => name);

function landmark(name: string): SfLandmark {
  const found = SF_LANDMARKS.find((one) => one.name === name);
  if (found === undefined) {
    throw new Error(`no ${name}`);
  }
  return found;
}

const triangles = (geometry: BufferGeometry): number => geometry.getAttribute('position').count / 3;

function cornersOf(geometry: BufferGeometry): Vector3[] {
  const position = geometry.getAttribute('position');
  return Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i),
  );
}

/** How far the outline reaches from the middle between two heights. */
function widthAt(geometry: BufferGeometry, from: number, to: number): number {
  return Math.max(
    ...cornersOf(geometry)
      .filter(({ y }) => y >= from && y <= to)
      .map(({ x, z }) => Math.hypot(x, z)),
  );
}

/** A tower as the model has it: a box, in the layer of houses, with its foot below `footM`. */
function box(x: number, z: number, topM: number, footM: number, wide = 40): BufferGeometry {
  return new BoxGeometry(wide, topM - footM, wide).translate(x, (topM + footM) / 2, z);
}

/** The model's own units: its node is scaled, so nothing in here may take metres for granted. */
const SCALE = 1.25;

function cityOf(...boxes: BufferGeometry[]): Group {
  const root = new Group();
  root.scale.setScalar(SCALE);
  for (const geometry of boxes) {
    const layer = new Mesh(geometry.scale(1 / SCALE, 1 / SCALE, 1 / SCALE));
    layer.name = 'Areas:building';
    root.add(layer);
  }
  root.updateMatrixWorld(true);
  return root;
}

/** Level land round the middle of the map, as the model names it. */
function land(wide: number, footM: number): Mesh<BufferGeometry> {
  const side = wide / SCALE;
  const mesh = new Mesh<BufferGeometry>(
    new BoxGeometry(side, 1 / SCALE, side).translate(0, (footM - 0.5) / SCALE, 0),
  );
  mesh.name = 'EXPORT_GOOGLE_SAT_WM:topo';
  return mesh;
}

describe.each(NAMES)('%s', (name) => {
  const near = landmarkGeometry(name);
  const far = landmarkGeometry(name, true);
  const { heightM, doors, x, z, reachM } = landmark(name);

  it('costs little, and less from far away', () => {
    expect(triangles(near)).toBeLessThanOrEqual(6000);
    expect(triangles(far)).toBeLessThanOrEqual(800);
    expect(triangles(far)).toBeLessThan(triangles(near));
  });

  it('has the vertices the rest of the city has', () => {
    for (const geometry of [near, far]) {
      const { count } = geometry.getAttribute('position');
      expect(Object.keys(geometry.attributes).sort()).toEqual(
        ['color', 'facade', 'normal', 'position', 'surface'].sort(),
      );
      expect(geometry.getAttribute('facade').array).toBeInstanceOf(Uint16Array);
      expect(geometry.getAttribute('facade').itemSize).toBe(4);
      expect(geometry.getAttribute('facade').count).toBe(count);
      expect(geometry.getAttribute('surface').array).toBeInstanceOf(Uint8Array);
      expect(geometry.getAttribute('surface').itemSize).toBe(4);
      expect(geometry.getAttribute('color').normalized).toBe(true);
      expect([...geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    }
  });

  it('is only made of surfaces the shader knows', () => {
    const known = new Set<number>([
      ...Object.values(SF_LANDMARK_SURFACE),
      ...Object.values(SF_LAB_SURFACE),
      SF_SURFACE.roof,
    ]);
    const surface = near.getAttribute('surface');
    for (let i = 0; i < surface.count; i++) {
      expect(known.has(surface.getX(i))).toBe(true);
    }
  });

  it('stands as tall as it says at either distance, and goes on into a sloping street', () => {
    for (const geometry of [near, far]) {
      const heights = cornersOf(geometry).map(({ y }) => y);
      expect(Math.max(...heights)).toBeCloseTo(heightM, 0);
      expect(Math.min(...heights)).toBeLessThanOrEqual(-5);
    }
  });

  it('turns the light the way its faces are wound', () => {
    for (const geometry of [near, far]) {
      const corners = cornersOf(geometry);
      const normal = geometry.getAttribute('normal');
      for (let i = 0; i < corners.length; i += 3) {
        const [a, b, c] = corners.slice(i, i + 3) as [Vector3, Vector3, Vector3];
        const wound = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        const lit = new Vector3().fromBufferAttribute(normal, i);
        expect(lit.length()).toBeCloseTo(1, 3);
        expect(wound.dot(lit)).toBeGreaterThan(0.5);
      }
    }
  });

  it('covers its height up in a facade that ends where the wall does', () => {
    const facade = near.getAttribute('facade');
    const corners = cornersOf(near);
    corners.forEach(({ y }, i) => {
      // Below the pavement is the one place it cannot say more than how tall it is.
      const up = (facade.getW(i) - facade.getZ(i)) / 100;
      if (facade.getZ(i) > 0) {
        expect(up).toBeCloseTo(y, 1);
      }
    });
  });

  it('has a level stretch of ground-floor wall behind every door, facing out', () => {
    expect(doors.length).toBeGreaterThan(0);
    const corners = cornersOf(near);
    for (const door of doors) {
      const out = new Vector3(Math.sin(door.headingRad), 0, Math.cos(door.headingRad));
      const along = new Vector3(out.z, 0, -out.x);
      const at = new Vector3(door.x - x, 0, door.z - z);
      expect(at.dot(out)).toBeGreaterThan(0);
      expect(at.length()).toBeLessThan(reachM);
      let [left, right] = [Infinity, -Infinity];
      for (let i = 0; i < corners.length; i += 3) {
        const wall = corners.slice(i, i + 3);
        const isIn = wall.every((corner) => Math.abs(corner.clone().sub(at).dot(out)) < 0.05);
        const heights = wall.map(({ y }) => y);
        if (isIn && Math.min(...heights) < 0 && Math.max(...heights) > 3) {
          for (const corner of wall) {
            const side = corner.clone().sub(at).dot(along);
            left = Math.min(left, side);
            right = Math.max(right, side);
          }
        }
      }
      expect(left).toBeLessThanOrEqual(-door.widthM / 2 + 0.1);
      expect(right).toBeGreaterThanOrEqual(door.widthM / 2 - 0.1);
    }
  });
});

describe('the outlines', () => {
  it('keeps the Salesforce Tower upright a third of the way and then closes it in smoothly', () => {
    const tower = landmarkGeometry('Salesforce Tower', true);
    const widths = [0, 125, 195, 250, 295, 330].map((up) => widthAt(tower, up - 7, up + 1));
    const steps = widths.slice(1).map((width, i) => (widths[i] ?? 0) - width);
    expect(steps[0]).toBeLessThan(0.5);
    expect(Math.min(...steps.slice(1))).toBeGreaterThan(0);
    const share = (widths[5] ?? 0) / (widths[0] ?? 1);
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.7);
  });

  it('brings the Pyramid to a point', () => {
    const pyramid = landmarkGeometry('Transamerica Pyramid');
    expect(widthAt(pyramid, 270, 271)).toBeLessThan(1);
    expect(widthAt(pyramid, 0, 1)).toBeGreaterThan(30);
  });

  it('gives the Ferry Building a low hall and a slender tower', () => {
    const ferry = landmarkGeometry('Ferry Building');
    expect(widthAt(ferry, 0, 14)).toBeGreaterThan(90);
    expect(widthAt(ferry, 23, 80)).toBeLessThan(35);
  });

  it('knows no other name', () => {
    expect(() => landmarkGeometry('Eiffel Tower')).toThrow(/Eiffel Tower/);
  });
});

describe('raiseLandmarks', () => {
  const tower = landmark('Salesforce Tower');
  const [top = 0] = tower.oldTopsM;
  const meshes = (root: Group): Mesh<BufferGeometry>[] =>
    root.children.filter(
      (child): child is Mesh<BufferGeometry> => child instanceof Mesh && child.name !== '',
    );

  it('takes the box out and leaves the neighbours alone', () => {
    const neighbour = box(tower.x + 70, tower.z, 120, 5);
    // As tall to the centimetre, but another building.
    const twin = box(tower.x + 200, tower.z, top, 5);
    const root = cityOf(box(tower.x, tower.z, top, 8), neighbour, twin);
    const [raised, ...others] = raiseLandmarks(root);
    expect(others).toEqual([]);
    expect(raised?.name).toBe('Salesforce Tower');
    // A box has two triangles on each side; the floor of this one is not under its roof line.
    expect(raised?.removed).toBe(10);
    const counts = meshes(root)
      .filter(({ name }) => name === 'Areas:building')
      .map(({ geometry }) => (geometry.getIndex()?.count ?? 0) / 3);
    expect(counts).toEqual([2, 12, 12]);
  });

  it('stands the tower on the pavement, in metres, whatever the model is scaled by', () => {
    const root = cityOf(box(tower.x, tower.z, top, 8));
    const [raised] = raiseLandmarks(root);
    expect(raised?.footM).toBeCloseTo(8, 2);
    const mesh = meshes(root).find(({ name }) => name.startsWith(SF_LANDMARK_PREFIX));
    expect(mesh).toBeDefined();
    const at = new Vector3();
    const scale = new Vector3();
    mesh?.getWorldPosition(at);
    mesh?.getWorldScale(scale);
    expect(at.distanceTo(new Vector3(tower.x, 8, tower.z))).toBeLessThan(0.01);
    expect(scale.distanceTo(new Vector3(1, 1, 1))).toBeLessThan(1e-6);
  });

  it('brings a copy for the distance, and a name no layer of the city answers to', () => {
    const root = cityOf(
      ...SF_LANDMARKS.flatMap(({ x, z, oldTopsM: [old] }) =>
        old === undefined ? [] : [box(x, z, old, 4, 12)],
      ),
    );
    root.add(land(8000, 6));
    root.updateMatrixWorld(true);
    const raised = raiseLandmarks(root);
    expect(raised.map(({ name }) => name)).toEqual(NAMES);
    const added = meshes(root).filter(({ name }) => name.startsWith(SF_LANDMARK_PREFIX));
    expect(added).toHaveLength(NAMES.length);
    added.forEach((mesh, i) => {
      expect(mesh.name).not.toMatch(/building|topo|natural|highway|footway/i);
      const far: unknown = mesh.userData['far'];
      expect(far).toBeInstanceOf(BufferGeometry);
      expect(triangles(far as BufferGeometry)).toBe(raised[i]?.far);
      expect(triangles(mesh.geometry)).toBe(raised[i]?.near);
    });
  });

  it('stands one the model has no box for on the ground, and nowhere without any', () => {
    const boxless = SF_LANDMARKS.filter(({ oldTopsM }) => oldTopsM.length === 0);
    expect(boxless.length).toBeGreaterThan(0);
    const root = cityOf();
    root.add(land(8000, 21));
    root.updateMatrixWorld(true);
    const raised = raiseLandmarks(root);
    expect(raised.map(({ name }) => name)).toEqual(boxless.map(({ name }) => name));
    for (const { footM, removed } of raised) {
      expect(footM).toBeCloseTo(21, 2);
      expect(removed).toBe(0);
    }
    expect(raiseLandmarks(cityOf())).toEqual([]);
  });

  it('leaves out a landmark whose box the model does not have', () => {
    const root = cityOf(box(0, 0, 50, 0));
    expect(raiseLandmarks(root)).toEqual([]);
    expect(root.children).toHaveLength(1);
  });
});
