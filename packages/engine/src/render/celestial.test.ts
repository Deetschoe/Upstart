import { BufferAttribute, Color, Group, Mesh, Points, Vector3, type Material } from 'three';
import { describe, expect, it } from 'vitest';

import { createCelestial, type Celestial } from './celestial.js';
import { PALETTE, createMaterialRegistry } from './materials.js';

import type { SkyState } from './sky-state.js';

const DEG_TO_RAD = Math.PI / 180;

/** The origin, for the many tests that do not care where the camera is. */
const ORIGIN = new Vector3(0, 0, 0);

/** The radius the module places everything on. */
const SKY_RADIUS_M = 400;

/**
 * A `SkyState` built by hand rather than by running the real sun.
 *
 * `solar.ts` is tested against NOAA elsewhere; what matters here is that a given altitude
 * and azimuth put the disc in the right place, and a hand-built state lets a test name the
 * angle it means instead of hunting for a UTC instant that happens to produce it.
 */
function skyState(overrides: Partial<SkyState> = {}): SkyState {
  return {
    altitudeRad: 45 * DEG_TO_RAD,
    azimuthRad: 180 * DEG_TO_RAD,
    horizon: new Color(PALETTE.sky),
    sunColour: new Color(0xfff1dc),
    daylight: 1,
    ...overrides,
  };
}

/** Sun high in the south, full daylight. */
function noon(): SkyState {
  return skyState({ altitudeRad: 70 * DEG_TO_RAD, azimuthRad: 180 * DEG_TO_RAD, daylight: 1 });
}

/** Sun well under the planet, no daylight, near-black sky. */
function midnight(): SkyState {
  return skyState({
    altitudeRad: -30 * DEG_TO_RAD,
    azimuthRad: 0,
    daylight: 0,
    horizon: new Color(0x0a0f1c),
  });
}

function makeCelestial(): Celestial {
  return createCelestial({ materials: createMaterialRegistry() });
}

/** The disc, or a loud failure. Narrowing beats a cast when the shape is the contract. */
function discOf(celestial: Celestial): Mesh {
  const found = celestial.object.getObjectByName('sun-disc');
  if (!(found instanceof Mesh)) {
    throw new Error('expected a Mesh named sun-disc');
  }
  return found;
}

/** The star field, or a loud failure. */
function starsOf(celestial: Celestial): Points {
  const found = celestial.object.getObjectByName('stars');
  if (!(found instanceof Points)) {
    throw new Error('expected a Points named stars');
  }
  return found;
}

function attribute(object: Mesh | Points, name: string): BufferAttribute {
  const found = object.geometry.getAttribute(name);
  if (!(found instanceof BufferAttribute)) {
    throw new Error(`expected ${name} to be a plain BufferAttribute`);
  }
  return found;
}

/** One material per object, always. A material array here would be a second program. */
function materialOf(object: Mesh | Points): Material {
  const material = object.material;
  if (Array.isArray(material)) {
    throw new Error('expected a single material');
  }
  return material;
}

/** What the fragment shader would show: colour channels saturate at 1. */
function shown(value: number): number {
  return Math.min(value, 1);
}

describe('createCelestial', () => {
  it('builds one disc and one star field, ordered between the dome and the world', () => {
    const celestial = makeCelestial();

    expect(celestial.object).toBeInstanceOf(Group);
    // The dome is -1000. Stars land on it, the disc lands on them, the world lands on all
    // three because none of them writes depth.
    expect(starsOf(celestial).renderOrder).toBe(-999);
    expect(discOf(celestial).renderOrder).toBe(-998);

    celestial.dispose();
  });

  it('stays inside its budget: two draw calls, one small fan, a few hundred points', () => {
    const celestial = makeCelestial();

    expect(celestial.drawCalls).toBeLessThanOrEqual(2);
    expect(celestial.triangles).toBeLessThanOrEqual(200);
    // Points are not triangles and must not be counted as any.
    expect(celestial.triangles).toBe(24);
    expect(attribute(starsOf(celestial), 'position').count).toBeLessThanOrEqual(400);

    celestial.dispose();
  });

  it('takes both materials from the registry instead of constructing its own', () => {
    const materials = createMaterialRegistry();
    const celestial = createCelestial({ materials });

    expect(materialOf(discOf(celestial))).toBe(materials.get('sun-disc'));
    expect(materialOf(starsOf(celestial))).toBe(materials.get('stars'));
    // Two keys realised, not four: asking twice must not cost two programs.
    expect(materials.size).toBe(2);

    celestial.dispose();
  });
});

describe('Celestial.update — the disc', () => {
  it('puts the disc where the sun actually is, with north at negative z', () => {
    const celestial = makeCelestial();
    const disc = discOf(celestial);
    const world = new Vector3();

    // Due east on the horizon. +x is East.
    celestial.update(skyState({ azimuthRad: 90 * DEG_TO_RAD, altitudeRad: 0 }), 1 / 60, ORIGIN);
    disc.getWorldPosition(world);
    expect(world.x).toBeCloseTo(SKY_RADIUS_M, 3);
    expect(Math.abs(world.z)).toBeLessThan(1);
    expect(Math.abs(world.y)).toBeLessThan(1);

    // Due north on the horizon. Azimuth is clockwise from north and +z is SOUTH, so north
    // is a *negative* z. That sign is the single most likely bug in anything placed in the
    // sky, and it fails silently — the sun just spends the day in the wrong half.
    celestial.update(skyState({ azimuthRad: 0, altitudeRad: 0 }), 1 / 60, ORIGIN);
    disc.getWorldPosition(world);
    expect(world.z).toBeCloseTo(-SKY_RADIUS_M, 3);
    expect(Math.abs(world.x)).toBeLessThan(1);

    // Due south, the other half of the same sign.
    celestial.update(skyState({ azimuthRad: Math.PI, altitudeRad: 0 }), 1 / 60, ORIGIN);
    disc.getWorldPosition(world);
    expect(world.z).toBeCloseTo(SKY_RADIUS_M, 3);

    // Due west.
    celestial.update(skyState({ azimuthRad: 270 * DEG_TO_RAD, altitudeRad: 0 }), 1 / 60, ORIGIN);
    disc.getWorldPosition(world);
    expect(world.x).toBeCloseTo(-SKY_RADIUS_M, 3);

    // Nearly overhead: the vertical dominates everything else.
    celestial.update(
      skyState({ azimuthRad: Math.PI, altitudeRad: 80 * DEG_TO_RAD }),
      1 / 60,
      ORIGIN,
    );
    disc.getWorldPosition(world);
    expect(world.y).toBeGreaterThan(Math.hypot(world.x, world.z) * 3);

    celestial.dispose();
  });

  it('keeps the disc on a fixed sphere whatever the sun is doing', () => {
    const celestial = makeCelestial();
    const disc = discOf(celestial);
    const world = new Vector3();

    for (let azimuthDeg = 0; azimuthDeg < 360; azimuthDeg += 15) {
      celestial.update(
        skyState({ azimuthRad: azimuthDeg * DEG_TO_RAD, altitudeRad: 20 * DEG_TO_RAD }),
        1 / 60,
        ORIGIN,
      );
      disc.getWorldPosition(world);
      expect(world.length()).toBeCloseTo(SKY_RADIUS_M, 3);
    }

    celestial.dispose();
  });

  it('turns the disc to face the camera, so front-face culling never eats the sun', () => {
    const celestial = makeCelestial();
    const disc = discOf(celestial);
    const camera = new Vector3(120, 3, -40);
    celestial.update(
      skyState({ azimuthRad: 135 * DEG_TO_RAD, altitudeRad: 25 * DEG_TO_RAD }),
      1 / 60,
      camera,
    );

    // A circle's +z must end up pointing back at the camera. Point it the other way and
    // FrontSide culling makes the sun vanish rather than look wrong, which is worse.
    const normal = new Vector3(0, 0, 1).applyQuaternion(disc.quaternion).normalize();
    const towardCamera = disc.getWorldPosition(new Vector3()).sub(camera).normalize().negate();
    expect(normal.dot(towardCamera)).toBeCloseTo(1, 6);

    celestial.dispose();
  });

  it('hides the disc once the sun has set, rather than dimming it', () => {
    const celestial = makeCelestial();
    const disc = discOf(celestial);

    celestial.update(noon(), 1 / 60, ORIGIN);
    expect(disc.visible).toBe(true);

    celestial.update(skyState({ altitudeRad: 5 * DEG_TO_RAD, daylight: 0.6 }), 1 / 60, ORIGIN);
    expect(disc.visible).toBe(true);

    // Nothing in this pass is depth-tested, so a merely faint disc below the horizon would
    // still draw on top of the sky *under* the skyline. It has to be off.
    celestial.update(skyState({ altitudeRad: -3 * DEG_TO_RAD, daylight: 0.2 }), 1 / 60, ORIGIN);
    expect(disc.visible).toBe(false);

    celestial.update(midnight(), 1 / 60, ORIGIN);
    expect(disc.visible).toBe(false);

    celestial.dispose();
  });

  it('goes deep and warm on the horizon and pale near noon', () => {
    const celestial = makeCelestial();
    const colour = attribute(discOf(celestial), 'color');
    const horizonSun = new Color(0xff9a4e);

    celestial.update(
      skyState({ altitudeRad: 0, daylight: 0.4, sunColour: horizonSun }),
      1 / 60,
      ORIGIN,
    );
    const horizonSpread = shown(colour.getX(0)) - shown(colour.getZ(0));
    const horizonGreen = colour.getY(0);

    celestial.update(
      skyState({ altitudeRad: 70 * DEG_TO_RAD, daylight: 1, sunColour: new Color(0xfff1dc) }),
      1 / 60,
      ORIGIN,
    );
    const noonSpread = shown(colour.getX(0)) - shown(colour.getZ(0));

    // Warmth is red pulling away from blue; the low disc has crossed far more atmosphere.
    expect(horizonSpread).toBeGreaterThan(0.5);
    // The high disc saturates every channel — a white core, not a tinted one.
    expect(noonSpread).toBeLessThan(0.05);
    expect(colour.getX(0)).toBe(1);
    expect(colour.getZ(0)).toBe(1);
    // And the disc is brighter than the light the sun casts: this is the source, not the
    // light that is left after the atmosphere has taken a bite out of it.
    expect(horizonGreen).toBeGreaterThan(horizonSun.g);

    celestial.dispose();
  });

  it('colours every vertex of the fan alike, so the disc has no gradient in it', () => {
    const celestial = makeCelestial();
    const colour = attribute(discOf(celestial), 'color');
    celestial.update(
      skyState({ altitudeRad: 10 * DEG_TO_RAD, sunColour: new Color(0xff9a4e) }),
      1 / 60,
      ORIGIN,
    );

    for (let index = 1; index < colour.count; index += 1) {
      expect(colour.getX(index)).toBe(colour.getX(0));
      expect(colour.getY(index)).toBe(colour.getY(0));
      expect(colour.getZ(index)).toBe(colour.getZ(0));
    }

    celestial.dispose();
  });
});

describe('Celestial.update — the stars', () => {
  it('places every star above the horizon, on the sphere', () => {
    const celestial = makeCelestial();
    const positions = attribute(starsOf(celestial), 'position');

    for (let index = 0; index < positions.count; index += 1) {
      const x = positions.getX(index);
      const y = positions.getY(index);
      const z = positions.getZ(index);
      // Under the player's feet the ground draws over them; in the last few degrees above
      // the horizon the fog band and the skyline do. Neither is worth a point.
      expect(y).toBeGreaterThan(0);
      expect(Math.hypot(x, y, z)).toBeCloseTo(SKY_RADIUS_M, 3);
    }

    celestial.dispose();
  });

  it('generates the same sky on every construction', () => {
    const first = attribute(starsOf(makeCelestial()), 'position');
    const second = attribute(starsOf(makeCelestial()), 'position');

    expect(second.count).toBe(first.count);
    for (let index = 0; index < first.count; index += 1) {
      // Identical, not close: this is a seeded generator, so any drift is a real change of
      // content and a screenshot taken yesterday should still match.
      expect(second.getX(index)).toBe(first.getX(index));
      expect(second.getY(index)).toBe(first.getY(index));
      expect(second.getZ(index)).toBe(first.getZ(index));
    }
  });

  it('spreads the field over the whole hemisphere rather than round the zenith', () => {
    const celestial = makeCelestial();
    const positions = attribute(starsOf(celestial), 'position');

    // Equal bands of sin(altitude) cover equal area, so an even field puts roughly half
    // its stars below 30° — the half of the sky a player standing in a street can see.
    let low = 0;
    for (let index = 0; index < positions.count; index += 1) {
      if (positions.getY(index) < SKY_RADIUS_M * 0.5) {
        low += 1;
      }
    }
    expect(low / positions.count).toBeGreaterThan(0.4);
    expect(low / positions.count).toBeLessThan(0.6);

    celestial.dispose();
  });

  it('varies brightness across the field instead of drawing a dot grid', () => {
    const celestial = makeCelestial();
    const colour = attribute(starsOf(celestial), 'color');
    celestial.update(midnight(), 1 / 60, ORIGIN);

    let dimmest = Number.POSITIVE_INFINITY;
    let brightest = 0;
    for (let index = 0; index < colour.count; index += 1) {
      const value = colour.getY(index);
      dimmest = Math.min(dimmest, value);
      brightest = Math.max(brightest, value);
    }
    expect(brightest).toBeGreaterThan(dimmest * 2);

    celestial.dispose();
  });

  it('shows the field at night and washes it into the sky by day', () => {
    const celestial = makeCelestial();
    const stars = starsOf(celestial);
    const colour = attribute(stars, 'color');

    const night = midnight();
    celestial.update(night, 1 / 60, ORIGIN);
    expect(stars.visible).toBe(true);
    // Distinct from the sky behind them, which is the whole point of a star.
    expect(colour.getY(0)).toBeGreaterThan(night.horizon.g * 2);

    // Through the dawn ramp they walk toward the sky colour rather than out of existence.
    const sky = new Color(PALETTE.sky);
    celestial.update(skyState({ altitudeRad: -4 * DEG_TO_RAD, daylight: 0.05 }), 1 / 60, ORIGIN);
    const early = Math.abs(colour.getY(0) - sky.g);
    celestial.update(skyState({ altitudeRad: -1 * DEG_TO_RAD, daylight: 0.3 }), 1 / 60, ORIGIN);
    const late = Math.abs(colour.getY(0) - sky.g);
    expect(stars.visible).toBe(true);
    expect(late).toBeLessThan(early * 0.5);

    // And by day they are not drawn at all — a field indistinguishable from the sky is a
    // wasted draw call.
    celestial.update(noon(), 1 / 60, ORIGIN);
    expect(stars.visible).toBe(false);

    celestial.dispose();
  });

  it('fades toward the sky colour rather than toward transparency', () => {
    const celestial = makeCelestial();
    const stars = starsOf(celestial);
    celestial.update(skyState({ daylight: 0.2 }), 1 / 60, ORIGIN);

    // The material is opaque on purpose: `car-glass` is the only transparent material in
    // the game, and a transparent field would leave the opaque pass to be sorted for
    // nothing. Nobody may reach in and change that to make a fade work.
    const material = materialOf(stars);
    expect(material.transparent).toBe(false);
    expect(material.opacity).toBe(1);

    celestial.dispose();
  });
});

describe('Celestial.update — the camera', () => {
  it('recentres everything on the camera, so the sky never gets nearer', () => {
    const celestial = makeCelestial();
    const disc = discOf(celestial);
    const camera = new Vector3(1200, 40, -3400);
    const state = skyState({ azimuthRad: 90 * DEG_TO_RAD, altitudeRad: 30 * DEG_TO_RAD });

    celestial.update(state, 1 / 60, camera);
    expect(celestial.object.position.x).toBe(camera.x);
    expect(celestial.object.position.y).toBe(camera.y);
    expect(celestial.object.position.z).toBe(camera.z);
    const stars = starsOf(celestial);
    expect(stars.getWorldPosition(new Vector3()).distanceTo(camera)).toBeCloseTo(0, 6);

    // Driving four kilometres must not change where the sun appears to be.
    const first = disc.getWorldPosition(new Vector3()).sub(camera);
    const moved = new Vector3(-2000, 0, 900);
    celestial.update(state, 1 / 60, moved);
    const second = disc.getWorldPosition(new Vector3()).sub(moved);
    expect(second.distanceTo(first)).toBeCloseTo(0, 6);

    celestial.dispose();
  });

  it('does not hold on to the camera vector it was handed', () => {
    const celestial = makeCelestial();
    const camera = new Vector3(10, 2, 30);
    celestial.update(noon(), 1 / 60, camera);

    // A caller's scratch vector is a caller's scratch vector. Copy it, never keep it.
    expect(celestial.object.position).not.toBe(camera);
    camera.set(999, 999, 999);
    expect(celestial.object.position.x).toBe(10);

    celestial.dispose();
  });
});

describe('Celestial.update — allocation', () => {
  it('mutates in place across a whole day instead of allocating per frame', () => {
    const celestial = makeCelestial();
    const disc = discOf(celestial);
    const stars = starsOf(celestial);
    const discPosition = disc.position;
    const discColour = attribute(disc, 'color').array;
    const starColour = attribute(stars, 'color').array;
    const groupPosition = celestial.object.position;
    const camera = new Vector3();

    for (let minute = 0; minute < 1440; minute += 1) {
      const dayFraction = minute / 1440;
      const height = Math.sin(dayFraction * Math.PI * 2);
      celestial.update(
        skyState({
          altitudeRad: height * 70 * DEG_TO_RAD,
          azimuthRad: dayFraction * Math.PI * 2,
          daylight: Math.max(0, height),
        }),
        1 / 60,
        camera.set(minute, 0, -minute),
      );
    }

    // Identity, not equality. A per-frame `new Vector3` or a rebuilt buffer is exactly the
    // heap growth ENGINE.md budgets at ~0 MB/min.
    expect(disc.position).toBe(discPosition);
    expect(celestial.object.position).toBe(groupPosition);
    expect(attribute(disc, 'color').array).toBe(discColour);
    expect(attribute(stars, 'color').array).toBe(starColour);

    celestial.dispose();
  });

  it('re-uploads the star colours only when they have actually changed', () => {
    const celestial = makeCelestial();
    const colour = attribute(starsOf(celestial), 'color');
    const state = midnight();

    celestial.update(state, 1 / 60, ORIGIN);
    // `needsUpdate` is a write-only setter that bumps `version`, and `version` is what the
    // renderer compares to decide whether to re-upload the buffer.
    const uploaded = colour.version;

    // Deep night: the sky colour is pinned and the fade is 0, so the next ten frames have
    // nothing to say and must not hand the driver 3.8 KB each to prove it.
    for (let frame = 0; frame < 10; frame += 1) {
      celestial.update(state, 1 / 60, ORIGIN);
    }
    expect(colour.version).toBe(uploaded);

    celestial.update(skyState({ altitudeRad: -2 * DEG_TO_RAD, daylight: 0.2 }), 1 / 60, ORIGIN);
    expect(colour.version).toBeGreaterThan(uploaded);

    celestial.dispose();
  });
});

describe('Celestial.dispose', () => {
  it("releases its own geometry and leaves the registry's materials alone", () => {
    const materials = createMaterialRegistry();
    const celestial = createCelestial({ materials });
    const disc = discOf(celestial);
    const stars = starsOf(celestial);

    let geometriesDisposed = 0;
    let materialsDisposed = 0;
    disc.geometry.addEventListener('dispose', () => {
      geometriesDisposed += 1;
    });
    stars.geometry.addEventListener('dispose', () => {
      geometriesDisposed += 1;
    });
    materials.get('sun-disc').addEventListener('dispose', () => {
      materialsDisposed += 1;
    });
    materials.get('stars').addEventListener('dispose', () => {
      materialsDisposed += 1;
    });

    celestial.dispose();

    expect(geometriesDisposed).toBe(2);
    // The registry owns them and every other key shares their lifetime; disposing one here
    // would take the rest of the sky down with it.
    expect(materialsDisposed).toBe(0);
    expect(celestial.object.children).toHaveLength(0);
  });

  it('detaches itself from whatever scene it was added to', () => {
    const celestial = makeCelestial();
    const parent = new Group();
    parent.add(celestial.object);

    celestial.dispose();

    expect(parent.children).toHaveLength(0);
    expect(celestial.object.parent).toBeNull();
  });
});
