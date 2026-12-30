import {
  Color,
  Frustum,
  InstancedMesh,
  Matrix4,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Sphere,
  Vector3,
  type Material,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import {
  CLOUD_FIELD_SPAN_M,
  CLOUD_WIND,
  DEFAULT_CLOUD_ALTITUDE_M,
  DEFAULT_CLOUD_COUNT,
  createClouds,
  type Clouds,
} from './clouds.js';
import { createMaterialRegistry } from './materials.js';

/** `SkyState` with the readonly stripped, so one instance can be re-pointed in a hot loop. */
interface MutableSkyState {
  altitudeRad: number;
  azimuthRad: number;
  horizon: Color;
  sunColour: Color;
  daylight: number;
}

function skyState(daylight: number, sunColour = new Color(0xfff1dc)): MutableSkyState {
  return {
    altitudeRad: 0.4,
    azimuthRad: 2.1,
    horizon: new Color(0x9fb8cf),
    sunColour,
    daylight,
  };
}

/** The layer's mesh, narrowed, or a loud failure. */
function instancedMesh(object: Object3D): InstancedMesh {
  if (!(object instanceof InstancedMesh)) {
    throw new Error('expected createClouds to return an InstancedMesh');
  }
  return object;
}

function soleMaterial(mesh: InstancedMesh): Material {
  const material = mesh.material;
  if (Array.isArray(material)) {
    throw new Error('expected the cloud layer to carry exactly one material');
  }
  return material;
}

const scratch = new Matrix4();

/** Instance `index`'s position in the layer's local frame. */
function localPosition(clouds: Clouds, index: number, target: Vector3): Vector3 {
  instancedMesh(clouds.object).getMatrixAt(index, scratch);
  return target.setFromMatrixPosition(scratch);
}

/** Instance `index`'s world position — the layer's own offset plus the instance's. */
function worldPosition(clouds: Clouds, index: number, target: Vector3): Vector3 {
  return localPosition(clouds, index, target).add(clouds.object.position);
}

/** Every instance matrix, flattened, for an exact comparison between two constructions. */
function instanceMatrices(clouds: Clouds): number[] {
  const mesh = instancedMesh(clouds.object);
  const values: number[] = [];
  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getMatrixAt(index, scratch);
    values.push(...scratch.elements);
  }
  return values;
}

/** Total vertex colour in the buffer — a stand-in for how bright the layer is. */
function colourEnergy(clouds: Clouds): number {
  const attribute = instancedMesh(clouds.object).geometry.getAttribute('color');
  let total = 0;
  for (let vertex = 0; vertex < attribute.count; vertex += 1) {
    total += attribute.getX(vertex) + attribute.getY(vertex) + attribute.getZ(vertex);
  }
  return total;
}

/** The mean of the buffer's red and blue channels, for judging warmth. */
function colourWarmth(clouds: Clouds): number {
  const attribute = instancedMesh(clouds.object).geometry.getAttribute('color');
  let red = 0;
  let blue = 0;
  for (let vertex = 0; vertex < attribute.count; vertex += 1) {
    red += attribute.getX(vertex);
    blue += attribute.getZ(vertex);
  }
  return red / Math.max(blue, 1e-9);
}

function newClouds(options?: { count?: number; altitudeM?: number }): Clouds {
  const materials = createMaterialRegistry();
  return createClouds({
    materials,
    ...(options?.count === undefined ? {} : { count: options.count }),
    ...(options?.altitudeM === undefined ? {} : { altitudeM: options.altitudeM }),
  });
}

describe('createClouds', () => {
  it('is one instanced draw call inside the sky budget', () => {
    const clouds = newClouds();
    const mesh = instancedMesh(clouds.object);

    expect(clouds.drawCalls).toBe(1);
    expect(mesh.count).toBe(DEFAULT_CLOUD_COUNT);
    // 288 triangles a puff: eight blobs of a thirty-six-triangle three-ring lump.
    expect(clouds.triangles).toBe(288 * DEFAULT_CLOUD_COUNT);
    // The sky's whole share is 15,000 of the 350,000 in ENGINE.md — under 5%, and the ceiling
    // on how much the fluff is allowed to cost before the count has to come down instead.
    expect(clouds.triangles).toBeLessThanOrEqual(15_000);
    expect(DEFAULT_CLOUD_COUNT).toBeLessThanOrEqual(60);

    clouds.dispose();
  });

  it('takes the shared clouds material, blended and unlit', () => {
    const materials = createMaterialRegistry();
    const clouds = createClouds({ materials });
    const material = soleMaterial(instancedMesh(clouds.object));

    expect(material).toBe(materials.get('clouds'));
    // Blended, which is what buys the soft edge — an opaque low-poly cloud is a solid with a
    // hard silhouette. The sorting objection does not bite: the whole layer is one
    // `InstancedMesh`, so there is nothing for Three.js to order it against.
    expect(material.transparent).toBe(true);
    expect(material.opacity).toBeLessThan(1);
    // Off, so the eight blobs inside a puff accumulate through each other rather than the
    // nearest one masking the rest. That accumulation is the density gradient.
    expect(material.depthWrite).toBe(false);

    clouds.dispose();
    materials.dispose();
  });

  it('builds the identical field on every load', () => {
    const first = newClouds();
    const second = newClouds();
    const state = skyState(1);
    const camera = new Vector3(120, 4, -60);

    first.update(state, 1 / 60, camera);
    second.update(state, 1 / 60, camera);

    // Exact, not approximate. The field comes from a seeded stream, so two loads of the
    // same build must place every puff on the same millimetre.
    expect(instanceMatrices(second)).toEqual(instanceMatrices(first));

    first.dispose();
    second.dispose();
  });

  it('spreads the puffs over the whole field instead of stacking them', () => {
    const clouds = newClouds();
    clouds.update(skyState(1), 0, new Vector3());

    const seen = new Vector3();
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let index = 0; index < DEFAULT_CLOUD_COUNT; index += 1) {
      localPosition(clouds, index, seen);
      minX = Math.min(minX, seen.x);
      maxX = Math.max(maxX, seen.x);
      minZ = Math.min(minZ, seen.z);
      maxZ = Math.max(maxZ, seen.z);
      // The scatter is peak to peak, so no puff strays more than half of it from the base.
      expect(Math.abs(seen.y - DEFAULT_CLOUD_ALTITUDE_M)).toBeLessThanOrEqual(75);
    }

    // A 7x7 lattice covers the field to within a cell of each edge.
    expect(maxX - minX).toBeGreaterThan(CLOUD_FIELD_SPAN_M * 0.75);
    expect(maxZ - minZ).toBeGreaterThan(CLOUD_FIELD_SPAN_M * 0.75);

    clouds.dispose();
  });

  it('builds a chunky flat-bottomed puff and sizes it in real metres', () => {
    const clouds = newClouds();
    const mesh = instancedMesh(clouds.object);
    const geometry = mesh.geometry;

    // Eight blobs of a thirty-six-triangle three-ring lump, non-indexed.
    expect(geometry.getAttribute('position').count).toBe(864);
    expect(geometry.getIndex()).toBeNull();

    // Flat underside on `y = 0`, which is what a cumulus has and what the player sees most
    // of. The whole puff is authored inside a unit box so the scale below can be metres.
    const box = geometry.boundingBox;
    if (box === null) {
      throw new Error('expected the cloud geometry to carry a bounding box');
    }
    expect(box.min.y).toBe(0);
    expect(box.max.y).toBeCloseTo(1, 6);
    // Wider than it is deep: a cumulus is a slab, not a ball.
    expect(box.max.x - box.min.x).toBeGreaterThan(box.max.z - box.min.z);

    // Faceted, not smoothed: every normal is a unit face normal.
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    for (let vertex = 0; vertex < normals.count; vertex += 1) {
      const normal = new Vector3(normals.getX(vertex), normals.getY(vertex), normals.getZ(vertex));
      expect(normal.length()).toBeCloseTo(1, 5);
    }

    // The anti-saucer assertion, and the reason it is about heights rather than about the
    // silhouette: a blob's roundness is entirely a question of how many levels its profile
    // has. A bipyramid has three — bottom apex, one hard equator, top apex — and eight of
    // them share at most 24 distinct heights. Anything above that is a blob with shoulders.
    const heights = new Set<number>();
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      heights.add(Math.round(positions.getY(vertex) * 1e6));
    }
    expect(heights.size).toBeGreaterThan(24);

    // Every blob is wound outward, checked by signed volume: sum `(a x b) . c / 6` over a
    // closed surface and you get its volume, positive only if the faces face out. Measured
    // per blob rather than over the whole puff — the blobs overlap, so a puff-wide total
    // could stay positive while one blob was inside out.
    //
    // A single inverted band would be nearly invisible on an opaque cloud and glaring on a
    // blended one, where the exposed backface is a facet lit from inside the cloud.
    const facesPerBlob = positions.count / 3 / 8;
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    for (let blob = 0; blob < 8; blob += 1) {
      let volume = 0;
      for (let face = 0; face < facesPerBlob; face += 1) {
        const first = (blob * facesPerBlob + face) * 3;
        a.fromBufferAttribute(positions, first);
        b.fromBufferAttribute(positions, first + 1);
        c.fromBufferAttribute(positions, first + 2);
        volume += a.cross(b).dot(c) / 6;
      }
      expect(volume).toBeGreaterThan(0);
    }

    // The instance scale carries the geometry's real extent divided out, so a puff really
    // is the number of metres the constants ask for rather than 3% short of it.
    const size = box.getSize(new Vector3());
    const scale = new Vector3();
    for (let index = 0; index < DEFAULT_CLOUD_COUNT; index += 1) {
      mesh.getMatrixAt(index, scratch);
      scratch.decompose(new Vector3(), new Quaternion(), scale);
      const widthM = scale.x * size.x;
      const heightM = scale.y * size.y;
      const depthM = scale.z * size.z;
      expect(widthM).toBeGreaterThanOrEqual(200);
      expect(widthM).toBeLessThanOrEqual(470);
      // Depth and height are both fractions of this puff's own width, never of the widest
      // possible one — which is what stops a wide roll and a flat roll ever meeting.
      expect(depthM / widthM).toBeGreaterThanOrEqual(0.62);
      expect(depthM / widthM).toBeLessThanOrEqual(0.95);
      expect(heightM / widthM).toBeGreaterThanOrEqual(0.45);
      expect(heightM / widthM).toBeLessThanOrEqual(0.72);
      // The saucer guard. 3:1 is where a cumulus stops being a cumulus; the ranges above put
      // every puff between 1.4:1 and 2.2:1, and this fails the moment either one drifts.
      expect(widthM / heightM).toBeLessThan(3);
    }

    clouds.dispose();
  });

  it('honours a custom altitude and count', () => {
    const clouds = newClouds({ count: 12, altitudeM: 900 });
    clouds.update(skyState(1), 0, new Vector3());

    expect(instancedMesh(clouds.object).count).toBe(12);
    const seen = new Vector3();
    for (let index = 0; index < 12; index += 1) {
      localPosition(clouds, index, seen);
      expect(Math.abs(seen.y - 900)).toBeLessThanOrEqual(75);
    }

    clouds.dispose();
  });
});

describe('Clouds.update — wind', () => {
  it('drifts the field downwind at the prevailing speed', () => {
    const clouds = newClouds();
    const state = skyState(1);
    const camera = new Vector3();

    clouds.update(state, 0, camera);
    const before = new Vector3();
    const after = new Vector3();
    worldPosition(clouds, 0, before);

    const elapsedS = 60;
    clouds.update(state, elapsedS, camera);
    worldPosition(clouds, 0, after);

    expect(after.x - before.x).toBeCloseTo(CLOUD_WIND.east * CLOUD_WIND.speedMps * elapsedS, 3);
    // +x is East and +z is SOUTH: a wind out of the west-north-west carries both positive.
    expect(after.z - before.z).toBeCloseTo(CLOUD_WIND.south * CLOUD_WIND.speedMps * elapsedS, 3);
    expect(after.y).toBeCloseTo(before.y, 6);

    clouds.dispose();
  });

  it('does not move the field when no time passes', () => {
    const clouds = newClouds();
    const state = skyState(1);
    const camera = new Vector3(500, 0, 500);

    clouds.update(state, 1 / 60, camera);
    const first = instanceMatrices(clouds);
    clouds.update(state, 0, camera);

    expect(instanceMatrices(clouds)).toEqual(first);

    clouds.dispose();
  });
});

describe('Clouds.update — the wrapping field', () => {
  it('wraps a departing puff to the far side, never into the near view', () => {
    const clouds = newClouds();
    const state = skyState(1);
    const camera = new Vector3();
    const half = CLOUD_FIELD_SPAN_M / 2;

    // 10 s a step moves the field 60 m, so a puff caught in the frame it wraps is at most
    // 60 m inside the field's edge — which is what makes the assertion below tight.
    const stepS = 10;
    const previous = new Vector3();
    const current = new Vector3();
    let wraps = 0;

    clouds.update(state, 0, camera);
    for (let step = 0; step < 400; step += 1) {
      // Snapshot the whole field, advance one step, then compare.
      const beforeStep: number[] = [];
      for (let index = 0; index < DEFAULT_CLOUD_COUNT; index += 1) {
        localPosition(clouds, index, previous);
        beforeStep.push(previous.x, previous.z);
      }

      clouds.update(state, stepS, camera);

      for (let index = 0; index < DEFAULT_CLOUD_COUNT; index += 1) {
        localPosition(clouds, index, current);
        // The fold keeps every puff inside the torus at all times.
        expect(Math.abs(current.x)).toBeLessThanOrEqual(half + 1e-6);
        expect(Math.abs(current.z)).toBeLessThanOrEqual(half + 1e-6);

        const jumpedX = Math.abs(current.x - (beforeStep[index * 2] ?? 0)) > half;
        const jumpedZ = Math.abs(current.z - (beforeStep[index * 2 + 1] ?? 0)) > half;
        if (!jumpedX && !jumpedZ) {
          continue;
        }
        wraps += 1;
        // A wrap moves a puff by a whole span, so it can only happen at the far edge and
        // it lands at the far edge. 2,940 m from the camera is over the horizon haze, not
        // in front of anybody.
        const distance = Math.hypot(current.x, current.z);
        expect(distance).toBeGreaterThan(half - stepS * CLOUD_WIND.speedMps);
      }
    }

    // Four thousand seconds of a 6 m/s wind is four kilometres: most of the field has
    // crossed an edge, so this is exercising the wrap rather than hoping for it.
    expect(wraps).toBeGreaterThan(DEFAULT_CLOUD_COUNT / 2);

    clouds.dispose();
  });

  it('keeps the layer centred on the camera across kilometres of travel', () => {
    const clouds = newClouds();
    const state = skyState(1);
    const camera = new Vector3();
    const seen = new Vector3();
    const half = CLOUD_FIELD_SPAN_M / 2;

    for (let step = 0; step < 60; step += 1) {
      // ~55 m/s: faster than the car, about right for the fly-over.
      camera.set(step * 800, 40, -step * 620);
      clouds.update(state, 1 / 60, camera);

      expect(clouds.object.position.x).toBe(camera.x);
      expect(clouds.object.position.z).toBe(camera.z);
      // The layer follows in the horizontal plane only — the clouds stay at their altitude
      // whether the player is on the street or above them.
      expect(clouds.object.position.y).toBe(0);

      for (let index = 0; index < DEFAULT_CLOUD_COUNT; index += 1) {
        localPosition(clouds, index, seen);
        expect(Math.abs(seen.x)).toBeLessThanOrEqual(half + 1e-6);
        expect(Math.abs(seen.z)).toBeLessThanOrEqual(half + 1e-6);
      }
    }

    // 48 km out from City Hall and the sky is still overhead, not a dot on the horizon.
    expect(camera.x).toBeGreaterThan(40_000);

    clouds.dispose();
  });
});

describe('Clouds.update — the sun', () => {
  it('is white by day and dark by night', () => {
    const clouds = newClouds();
    const camera = new Vector3();

    clouds.update(skyState(1), 1 / 60, camera);
    const day = colourEnergy(clouds);

    clouds.update(skyState(0), 1 / 60, camera);
    const night = colourEnergy(clouds);

    expect(night).toBeLessThan(day * 0.5);
    // Not off, either: the layer still has to read as cloud against a `0x0a0f1c` sky.
    expect(night).toBeGreaterThan(0);

    clouds.dispose();
  });

  it('stays white by day, with only a gentle cool underside', () => {
    const clouds = newClouds();
    clouds.update(skyState(1), 1 / 60, new Vector3());
    const colour = instancedMesh(clouds.object).geometry.getAttribute('color');

    let white = 0;
    for (let vertex = 0; vertex < colour.count; vertex += 1) {
      const red = colour.getX(vertex);
      const blue = colour.getZ(vertex);
      // Linear light: 0.6 is a pale grey on screen. Below it a facet reads as rock.
      expect(red).toBeGreaterThan(0.6);
      expect(blue).toBeGreaterThanOrEqual(red - 1e-6);
      white += red > 0.95 ? 1 : 0;
    }
    expect(white / colour.count).toBeGreaterThanOrEqual(0.5);

    clouds.dispose();
  });

  it('warms the layer towards the sun colour while the sun is on the horizon', () => {
    const clouds = newClouds();
    const camera = new Vector3();
    const sunset = new Color(0xff9a4e);

    clouds.update(skyState(1, sunset), 1 / 60, camera);
    const noon = colourWarmth(clouds);

    // daylight 0.5 is where `sun.ts`'s ramp puts the sun on the horizon.
    clouds.update(skyState(0.5, sunset), 1 / 60, camera);
    const horizon = colourWarmth(clouds);

    expect(horizon).toBeGreaterThan(noon);

    clouds.dispose();
  });

  it('is unaffected by the time of day beyond colour', () => {
    const clouds = newClouds();
    const camera = new Vector3(300, 0, 300);

    clouds.update(skyState(1), 1 / 60, camera);
    const litPlacement = instanceMatrices(clouds);

    clouds.update(skyState(0), 0, camera);

    expect(instanceMatrices(clouds)).toEqual(litPlacement);

    clouds.dispose();
  });
});

/**
 * The allocation guard.
 *
 * ENGINE.md budgets ~0 MB/min of heap growth and `update` runs sixty times a second, so a
 * single object built per frame is 3,600 a minute. There is no honest way to measure that
 * churn from inside the process — V8's escape analysis deletes a synthetic `new Vector3`
 * outright, so a probe built to catch it passes whether the code allocates or not, and
 * `process` is not available here anyway: `tsconfig.base.json` sets `"types": []` because
 * this package is browser-first. What is measurable, and what actually fails, is identity:
 * every buffer, vector and colour `update` touches must be the one built at construction.
 * This is the same shape of test `sun.test.ts` uses for the same reason.
 */
describe('Clouds.update — allocation', () => {
  it('mutates its buffers in place rather than rebuilding them', () => {
    const clouds = newClouds();
    const mesh = instancedMesh(clouds.object);
    const geometry = mesh.geometry;
    const matrixAttribute = mesh.instanceMatrix;
    const matrixBuffer = matrixAttribute.array;
    const colourAttribute = geometry.getAttribute('color');
    const colourBuffer = colourAttribute.array;
    const positionBuffer = geometry.getAttribute('position').array;
    const layerPosition = clouds.object.position;
    const bounds = mesh.boundingSphere;
    const state = skyState(1);
    const camera = new Vector3();

    for (let step = 0; step < 2000; step += 1) {
      // The daylight is stirred so the colour re-tint runs on nearly every frame, and the
      // camera travels 24 km so the wrap runs too. A still frame would exercise neither.
      state.daylight = (step % 97) / 97;
      camera.set(step * 12, 0, step * -9);
      clouds.update(state, 1 / 60, camera);
    }

    // Identity, not equality. A reallocated buffer is a per-frame allocation the size of
    // the whole layer, and a replaced attribute re-uploads it to the GPU as well.
    expect(instancedMesh(clouds.object)).toBe(mesh);
    expect(mesh.geometry).toBe(geometry);
    expect(mesh.instanceMatrix).toBe(matrixAttribute);
    expect(mesh.instanceMatrix.array).toBe(matrixBuffer);
    expect(geometry.getAttribute('color')).toBe(colourAttribute);
    expect(geometry.getAttribute('color').array).toBe(colourBuffer);
    // Positions and normals are static; only the tint moves. If these ever changed the
    // layer would be rebuilding its geometry every frame.
    expect(geometry.getAttribute('position').array).toBe(positionBuffer);
    expect(clouds.object.position).toBe(layerPosition);
    // Set once in closed form. Three.js recomputing it would walk all 49 instance matrices
    // on the first frame after every move.
    expect(mesh.boundingSphere).toBe(bounds);

    clouds.dispose();
  });

  it('keeps the layer a single object with no per-frame children', () => {
    const clouds = newClouds();
    const state = skyState(1);
    const camera = new Vector3();

    for (let step = 0; step < 200; step += 1) {
      state.daylight = (step % 97) / 97;
      camera.set(step * 40, 0, step * 30);
      clouds.update(state, 1 / 60, camera);
    }

    // One draw call is one object. Anything parented under the layer would be a second.
    expect(clouds.object.children).toHaveLength(0);

    clouds.dispose();
  });
});

describe('Clouds.dispose', () => {
  it('releases the geometry it built and leaves the registry its material', () => {
    const materials = createMaterialRegistry();
    const clouds = createClouds({ materials });
    const mesh = instancedMesh(clouds.object);
    const material = soleMaterial(mesh);

    const parent = new Object3D();
    parent.add(clouds.object);

    const geometryDispose = vi.spyOn(mesh.geometry, 'dispose');
    const materialDispose = vi.spyOn(material, 'dispose');

    clouds.dispose();

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    // The registry owns the material and caps the game at twenty of them; disposing one
    // from here would take the shader out from under anything else that asked for it.
    expect(materialDispose).not.toHaveBeenCalled();
    expect(parent.children).toHaveLength(0);
    expect(clouds.object.parent).toBeNull();

    materials.dispose();
  });
});

describe('Clouds.update — with a lens', () => {
  it('leaves out most of the field, and nothing that is in the picture', () => {
    const [clouds, whole] = [newClouds(), newClouds()];
    const lens = new PerspectiveCamera(60, 16 / 9, 0.1, 9000);
    lens.position.set(420, 30, -1300);
    const at = new Vector3();
    let most = 0;
    for (let turn = 0; turn < 24; turn += 1) {
      for (const pitchRad of [-1.2, -0.3, 0, 0.25, 0.6, 1.4]) {
        lens.rotation.set(pitchRad, (turn * Math.PI) / 12, 0, 'YXZ');
        lens.updateMatrixWorld();
        const picture = new Frustum().setFromProjectionMatrix(
          new Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse),
        );
        clouds.update(skyState(1), 5, lens.position, lens);
        whole.update(skyState(1), 5, lens.position);
        const drawn = new Set<string>();
        const { count } = instancedMesh(clouds.object);
        for (let i = 0; i < count; i += 1) {
          drawn.add(worldPosition(clouds, i, at).toArray().map(Math.round).join());
        }
        for (let i = 0; i < DEFAULT_CLOUD_COUNT; i += 1) {
          worldPosition(whole, i, at);
          if (!picture.intersectsSphere(new Sphere(at, 300))) continue;
          expect(drawn).toContain(at.toArray().map(Math.round).join());
        }
        if (Math.abs(pitchRad) < 0.3) most = Math.max(most, count);
      }
    }
    expect(most).toBeLessThan(DEFAULT_CLOUD_COUNT * 0.6);

    clouds.dispose();
    whole.dispose();
  });
});
