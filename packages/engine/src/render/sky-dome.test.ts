import { BufferAttribute, Color, Group, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { PALETTE, createMaterialRegistry } from './materials.js';
import { SKY_DOME_RADIAL_SEGMENTS, SKY_DOME_ROWS, createSkyDome } from './sky-dome.js';
import { sunDirection } from './sky-state.js';

import type { MaterialRegistry } from './materials.js';
import type { SkyDome } from './sky-dome.js';
import type { SkyState } from './sky-state.js';

const DEG_TO_RAD = Math.PI / 180;
const HALF_PI = Math.PI / 2;

/**
 * `SkyState` is produced by `sun.ts` from a real solar position. These are hand-built so a
 * test can put the sun somewhere specific without also asserting anything about solar
 * mechanics, which `solar.test.ts` already owns.
 */
function skyState(overrides: Partial<SkyState>): SkyState {
  return {
    altitudeRad: 60 * DEG_TO_RAD,
    azimuthRad: Math.PI,
    horizon: new Color(PALETTE.sky),
    sunColour: new Color(0xfff1dc),
    daylight: 1,
    ...overrides,
  };
}

/** Noon: sun high in the south, full daylight, the palette's clear-afternoon horizon. */
function noonState(): SkyState {
  return skyState({});
}

/** Sunset: the sun exactly on the horizon, warm and low, with the twilight sky behind it. */
function sunsetState(): SkyState {
  return skyState({
    altitudeRad: 0,
    azimuthRad: 270 * DEG_TO_RAD,
    horizon: new Color(0xc2764e),
    sunColour: new Color(0xff9a4e),
    daylight: 0,
  });
}

/** Deep night: sun well below the horizon, near-black sky, no glow left. */
function nightState(): SkyState {
  return skyState({
    altitudeRad: -40 * DEG_TO_RAD,
    azimuthRad: 0,
    horizon: new Color(0x0a0f1c),
    sunColour: new Color(0xff9a4e),
    daylight: 0,
  });
}

function domeMesh(dome: SkyDome): Mesh {
  const object = dome.object;
  if (!(object instanceof Mesh)) {
    throw new Error('expected the sky dome to be a Mesh');
  }
  return object;
}

/**
 * The colour attribute, narrowed. `version` — the counter Three bumps on `needsUpdate` and
 * reads to decide whether to re-upload the buffer — only exists on the standalone form.
 */
function colourAttribute(dome: SkyDome): BufferAttribute {
  const attribute = domeMesh(dome).geometry.getAttribute('color');
  if (!(attribute instanceof BufferAttribute)) {
    throw new Error('expected a standalone colour BufferAttribute');
  }
  return attribute;
}

interface Vertex {
  readonly index: number;
  readonly direction: Vector3;
  readonly colour: Color;
}

/** Every vertex of the dome, as directions and colours, read back out of the buffers. */
function vertices(dome: SkyDome): Vertex[] {
  const geometry = domeMesh(dome).geometry;
  const position = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color');
  const found: Vertex[] = [];
  for (let index = 0; index < position.count; index += 1) {
    found.push({
      index,
      direction: new Vector3(
        position.getX(index),
        position.getY(index),
        position.getZ(index),
      ).normalize(),
      colour: new Color(colour.getX(index), colour.getY(index), colour.getZ(index)),
    });
  }
  return found;
}

/** The bottom ring — the band that has to match the fog exactly. */
function horizonRing(dome: SkyDome): Vertex[] {
  return vertices(dome).filter((vertex) => Math.abs(vertex.direction.y) < 1e-6);
}

/**
 * Asserts a vertex carries `expected` with nothing added to it.
 *
 * The comparison is against `Math.fround` of each channel because the colour attribute is
 * a `Float32Array`: the value that reaches the GPU is the single-precision one, and the
 * fog colour it has to match is uploaded as a single-precision uniform beside it. Rounding
 * both the same way is the exactness that matters — `toBeCloseTo` would let a real
 * arithmetic drift through.
 */
function expectExactly(vertex: Vertex, expected: Color): void {
  expect(vertex.colour.r).toBe(Math.fround(expected.r));
  expect(vertex.colour.g).toBe(Math.fround(expected.g));
  expect(vertex.colour.b).toBe(Math.fround(expected.b));
}

function luminance(colour: Color): number {
  return 0.2126 * colour.r + 0.7152 * colour.g + 0.0722 * colour.b;
}

/** The vertex whose direction is closest to `target`. */
function nearest(dome: SkyDome, target: Vector3): Vertex {
  let best: Vertex | undefined;
  let bestDot = -Infinity;
  for (const vertex of vertices(dome)) {
    const dot = vertex.direction.dot(target);
    if (dot > bestDot) {
      bestDot = dot;
      best = vertex;
    }
  }
  if (best === undefined) {
    throw new Error('the dome has no vertices');
  }
  return best;
}

interface GlowProfile {
  /** How far from the sun the glow still reads, in degrees. */
  readonly radiusDeg: number;
  /** The largest colour lift the glow applies anywhere on the dome. */
  readonly peak: number;
}

/**
 * Measures the glow by differencing the dome against itself with the sun switched off.
 *
 * Pointing the sun at the nadir zeroes the glow term without touching the horizon, the
 * daylight or the zenith, so what is left is the vertical gradient alone — an exact
 * baseline rather than an approximated one. Comparing a vertex with its opposite number
 * across the dome would be cheaper and wrong: a high sun lights both.
 */
function glowProfile(dome: SkyDome, state: SkyState): GlowProfile {
  dome.update({ ...state, altitudeRad: -HALF_PI }, 1 / 60, ORIGIN);
  const baseline = vertices(dome).map((vertex) => vertex.colour);

  dome.update(state, 1 / 60, ORIGIN);
  const sunwards = sunDirection(state.azimuthRad, state.altitudeRad, new Vector3());

  let radiusRad = 0;
  let peak = 0;
  for (const vertex of vertices(dome)) {
    const before = baseline[vertex.index];
    if (before === undefined) {
      throw new Error('the baseline is missing a vertex');
    }
    const lift = Math.max(
      Math.abs(vertex.colour.r - before.r),
      Math.abs(vertex.colour.g - before.g),
      Math.abs(vertex.colour.b - before.b),
    );
    if (lift > 0.005) {
      radiusRad = Math.max(radiusRad, vertex.direction.angleTo(sunwards));
    }
    peak = Math.max(peak, lift);
  }
  return { radiusDeg: radiusRad / DEG_TO_RAD, peak };
}

function build(): { dome: SkyDome; materials: MaterialRegistry } {
  const materials = createMaterialRegistry();
  return { dome: createSkyDome({ materials }), materials };
}

const ORIGIN = new Vector3();

describe('createSkyDome', () => {
  it('is one draw call and stays inside the triangle budget', () => {
    const { dome, materials } = build();

    expect(dome.drawCalls).toBe(1);
    // 40 segments x 2 triangles x 18 rows: 17 quad bands, a zenith fan and a nadir fan.
    expect(dome.triangles).toBe(SKY_DOME_RADIAL_SEGMENTS * 2 * SKY_DOME_ROWS);
    expect(dome.triangles).toBe(1440);
    expect(dome.triangles).toBeLessThanOrEqual(1500);

    const index = domeMesh(dome).geometry.getIndex();
    expect(index).not.toBeNull();
    expect(index?.count).toBe(dome.triangles * 3);

    dome.dispose();
    materials.dispose();
  });

  it('takes its material from the registry instead of building a twenty-first program', () => {
    const { dome, materials } = build();

    expect(domeMesh(dome).material).toBe(materials.get('sky-dome'));
    expect(materials.size).toBe(1);

    dome.dispose();
    materials.dispose();
  });

  it('draws as a background pass rather than as geometry in the world', () => {
    const { dome, materials } = build();
    const mesh = domeMesh(dome);

    expect(mesh.renderOrder).toBe(-1000);
    // Always centred on the camera, so a frustum test can only ever say yes.
    expect(mesh.frustumCulled).toBe(false);

    dome.dispose();
    materials.dispose();
  });

  it('sits inside the camera frustum at a few metres, not at the far plane', () => {
    const { dome, materials } = build();
    const sphere = domeMesh(dome).geometry.boundingSphere;

    expect(sphere).not.toBeNull();
    // Clear of the 0.25 m near plane and nowhere near the 2,500 m far plane.
    expect(sphere?.radius).toBeGreaterThan(1);
    expect(sphere?.radius).toBeLessThan(20);

    dome.dispose();
    materials.dispose();
  });

  it('honours a custom radius', () => {
    const materials = createMaterialRegistry();
    const dome = createSkyDome({ materials, radiusM: 9 });

    expect(domeMesh(dome).geometry.boundingSphere?.radius).toBeCloseTo(9, 5);

    dome.dispose();
    materials.dispose();
  });

  it('is not clickable — a picking ray must pass straight through the sky', () => {
    const { dome, materials } = build();
    dome.update(noonState(), 1 / 60, ORIGIN);
    domeMesh(dome).updateMatrixWorld(true);

    // Three's default `Mesh.raycast` would report a hit four metres from the camera, in
    // front of every building in the city.
    const raycaster = new Raycaster(new Vector3(0, 1.6, 0), new Vector3(0, 0, -1));
    expect(raycaster.intersectObject(dome.object, true)).toHaveLength(0);

    dome.dispose();
    materials.dispose();
  });
});

describe('SkyDome.update', () => {
  it('lands the horizon ring exactly on the fog colour', () => {
    const { dome, materials } = build();
    const state = noonState();
    dome.update(state, 1 / 60, ORIGIN);

    const ring = horizonRing(dome);
    expect(ring).toHaveLength(SKY_DOME_RADIAL_SEGMENTS);
    for (const vertex of ring) {
      // Exactly, not approximately. The fog is the LOD system, and a horizon ring one
      // percent off the fog colour is a bright band drawn all the way round the world.
      expectExactly(vertex, state.horizon);
    }

    dome.dispose();
    materials.dispose();
  });

  it('keeps the horizon exact at sunset, with the sun sitting on the ring', () => {
    const { dome, materials } = build();
    const state = sunsetState();
    dome.update(state, 1 / 60, ORIGIN);

    // The hardest case: maximum glow strength, widest radius, and the sun's direction
    // lying in the plane of the ring itself.
    for (const vertex of horizonRing(dome)) {
      expectExactly(vertex, state.horizon);
    }

    dome.dispose();
    materials.dispose();
  });

  it('keeps the horizon exact through a whole day of sun altitudes', () => {
    const { dome, materials } = build();

    for (let altitudeDeg = -90; altitudeDeg <= 90; altitudeDeg += 5) {
      const state = skyState({
        altitudeRad: altitudeDeg * DEG_TO_RAD,
        azimuthRad: (altitudeDeg + 180) * DEG_TO_RAD,
        daylight: Math.max(0, Math.min(1, altitudeDeg / 8)),
      });
      dome.update(state, 1 / 60, ORIGIN);
      for (const vertex of horizonRing(dome)) {
        expect(vertex.colour.getHex()).toBe(state.horizon.getHex());
      }
    }

    dome.dispose();
    materials.dispose();
  });

  it('paints everything below the horizon in the fog colour too', () => {
    const { dome, materials } = build();
    const state = noonState();
    dome.update(state, 1 / 60, ORIGIN);

    // The lower fan exists so that looking downhill never finds a hole; it must dissolve
    // into the fog exactly like the terrain that normally covers it.
    const nadir = nearest(dome, new Vector3(0, -1, 0));
    expect(nadir.direction.y).toBeCloseTo(-1, 6);
    expect(nadir.colour.getHex()).toBe(state.horizon.getHex());

    dome.dispose();
    materials.dispose();
  });

  it('deepens towards the zenith instead of repeating the horizon', () => {
    const { dome, materials } = build();
    const state = noonState();
    dome.update(state, 1 / 60, ORIGIN);

    const zenith = nearest(dome, new Vector3(0, 1, 0));
    expect(zenith.colour.getHex()).not.toBe(state.horizon.getHex());
    // Darker overhead, and bluer: less air along a vertical path means less of the blue
    // has been scattered away.
    expect(luminance(zenith.colour)).toBeLessThan(luminance(state.horizon));
    expect(zenith.colour.b / zenith.colour.r).toBeGreaterThan(state.horizon.b / state.horizon.r);

    dome.dispose();
    materials.dispose();
  });

  it('follows the horizon rather than a second palette of its own', () => {
    const { dome, materials } = build();

    dome.update(noonState(), 1 / 60, ORIGIN);
    const beforeZenith = nearest(dome, new Vector3(0, 1, 0)).colour.clone();

    // A different horizon must move the zenith with it. If it does not, `sun.ts` and this
    // module have two palettes and they will drift.
    dome.update(skyState({ horizon: new Color(0x3f6f4f) }), 1 / 60, ORIGIN);
    const afterZenith = nearest(dome, new Vector3(0, 1, 0)).colour;
    expect(afterZenith.getHex()).not.toBe(beforeZenith.getHex());

    dome.dispose();
    materials.dispose();
  });

  it('is far darker at night than at noon, right up to the zenith', () => {
    const { dome, materials } = build();
    const up = new Vector3(0, 1, 0);

    dome.update(noonState(), 1 / 60, ORIGIN);
    const day = luminance(nearest(dome, up).colour);

    dome.update(nightState(), 1 / 60, ORIGIN);
    const night = luminance(nearest(dome, up).colour);

    expect(night).toBeLessThan(day * 0.1);
    // Near-black, but never a hole: the dome is what the world is silhouetted against.
    expect(night).toBeGreaterThan(0);

    dome.dispose();
    materials.dispose();
  });

  it('brightens the vertices near the sun and leaves the rest of the sky alone', () => {
    const { dome, materials } = build();
    const state = skyState({ altitudeRad: 30 * DEG_TO_RAD, azimuthRad: 90 * DEG_TO_RAD });
    dome.update(state, 1 / 60, ORIGIN);

    const sunwards = sunDirection(state.azimuthRad, state.altitudeRad, new Vector3());
    const nearSun = nearest(dome, sunwards);
    const awayFromSun = nearest(dome, sunwards.clone().negate().setY(Math.abs(sunwards.y)));

    expect(luminance(nearSun.colour)).toBeGreaterThan(luminance(awayFromSun.colour));

    dome.dispose();
    materials.dispose();
  });

  it('is wide and warm at sunset and tight and pale at noon', () => {
    const { dome, materials } = build();

    const low = glowProfile(dome, skyState({ altitudeRad: 3 * DEG_TO_RAD, daylight: 0.1 }));
    const high = glowProfile(dome, skyState({ altitudeRad: 70 * DEG_TO_RAD, daylight: 1 }));

    // A low sun scatters across a quarter of the sky; a high one lights a tight disc.
    expect(low.radiusDeg).toBeGreaterThan(40);
    expect(high.radiusDeg).toBeLessThan(22);
    expect(low.radiusDeg).toBeGreaterThan(high.radiusDeg * 2);
    // And it is a pale wash at noon rather than a second sun.
    expect(high.peak).toBeLessThan(low.peak * 0.5);

    // Warmth arrives with `state.sunColour`, which is orange on the horizon: the sky
    // beside a setting sun leads red by more than the horizon it sits against.
    const warm = sunsetState();
    dome.update(warm, 1 / 60, ORIGIN);
    const sunwards = sunDirection(warm.azimuthRad, warm.altitudeRad, new Vector3());
    const glowing = nearest(dome, sunwards.clone().setY(0.4).normalize());
    expect(glowing.colour.r - glowing.colour.b).toBeGreaterThan(warm.horizon.r - warm.horizon.b);

    dome.dispose();
    materials.dispose();
  });

  it('puts the glow out once the sun is well below the horizon', () => {
    const { dome, materials } = build();

    expect(glowProfile(dome, sunsetState()).peak).toBeGreaterThan(0.05);

    // -12 degrees is nautical twilight, where `sun.ts` stops changing the sky colour.
    const gone = glowProfile(
      dome,
      skyState({
        altitudeRad: -12 * DEG_TO_RAD,
        azimuthRad: 270 * DEG_TO_RAD,
        horizon: new Color(0x0a0f1c),
        sunColour: new Color(0xff9a4e),
        daylight: 0,
      }),
    );
    expect(gone.peak).toBe(0);

    dome.dispose();
    materials.dispose();
  });

  it('recentres on the camera so the camera is always at the dome centre', () => {
    const { dome, materials } = build();
    const mesh = domeMesh(dome);

    dome.update(noonState(), 1 / 60, new Vector3(120, 8, -640));
    expect(mesh.position.x).toBe(120);
    expect(mesh.position.y).toBe(8);
    expect(mesh.position.z).toBe(-640);

    dome.update(noonState(), 1 / 60, new Vector3(-3, 1.5, 4));
    expect(mesh.position.x).toBe(-3);
    expect(mesh.position.z).toBe(4);

    dome.dispose();
    materials.dispose();
  });

  it('allocates nothing per frame — the buffers and the transform are reused', () => {
    const { dome, materials } = build();
    const mesh = domeMesh(dome);
    const colour = mesh.geometry.getAttribute('color');
    const array = colour.array;
    const position = mesh.position;
    const camera = new Vector3();

    for (let frame = 0; frame < 240; frame += 1) {
      camera.set(frame, 2, -frame);
      dome.update(
        skyState({ altitudeRad: (frame / 240) * Math.PI - HALF_PI, daylight: frame / 240 }),
        1 / 60,
        camera,
      );
    }

    // Identity, not equality. A per-frame `new Float32Array` of 722 vertices is exactly
    // the heap growth ENGINE.md budgets at ~0 MB/min.
    expect(mesh.geometry.getAttribute('color')).toBe(colour);
    expect(mesh.geometry.getAttribute('color').array).toBe(array);
    expect(mesh.position).toBe(position);

    dome.dispose();
    materials.dispose();
  });

  it('re-uploads the colour buffer only when the sky has actually changed', () => {
    const { dome, materials } = build();
    const colour = colourAttribute(dome);
    const state = noonState();

    dome.update(state, 1 / 60, ORIGIN);
    const afterFirst = colour.version;

    // Sixty frames of a sky that has not moved must not be sixty buffer uploads.
    for (let frame = 0; frame < 60; frame += 1) {
      dome.update(state, 1 / 60, new Vector3(frame, 0, 0));
    }
    expect(colour.version).toBe(afterFirst);

    // The horizon colour is mutated in place by `sun.ts`, so the check has to compare
    // values rather than object identity.
    state.horizon.setRGB(0.2, 0.3, 0.4);
    dome.update(state, 1 / 60, ORIGIN);
    expect(colour.version).toBeGreaterThan(afterFirst);

    dome.dispose();
    materials.dispose();
  });
});

describe('SkyDome.dispose', () => {
  it('releases its geometry and leaves the registry material alone', () => {
    const { dome, materials } = build();
    const mesh = domeMesh(dome);
    const geometryDispose = vi.spyOn(mesh.geometry, 'dispose');
    const materialDispose = vi.spyOn(materials.get('sky-dome'), 'dispose');

    dome.dispose();

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    // The registry owns the material and hands the same object to every caller.
    expect(materialDispose).not.toHaveBeenCalled();

    materials.dispose();
  });

  it('takes itself off the scene graph', () => {
    const { dome, materials } = build();
    const parent = new Group();
    parent.add(dome.object);
    expect(parent.children).toHaveLength(1);

    dome.dispose();
    expect(parent.children).toHaveLength(0);

    materials.dispose();
  });
});
