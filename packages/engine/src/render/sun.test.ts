import { Color, DirectionalLight, FogExp2, Scene, type WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PALETTE } from './materials.js';
import { solarPosition } from './solar.js';
import { createSky } from './sun.js';

/** Solar noon over San Francisco on the 2026 summer solstice: the sun at its highest. */
const SUMMER_NOON_UTC = Date.UTC(2026, 5, 21, 20, 12);
/** Solar midnight the same night — twelve hours round the other side. */
const SUMMER_MIDNIGHT_UTC = Date.UTC(2026, 5, 21, 8, 12);
/** Mid-morning, sun in the east and climbing. */
const SUMMER_MORNING_UTC = Date.UTC(2026, 5, 21, 15, 0);
/** A few minutes after sunset: below the horizon, sky still lit. */
const SUMMER_DUSK_UTC = Date.UTC(2026, 5, 22, 3, 45);

/**
 * A renderer stand-in. `WebGLRenderer` needs a real GL context, which Node has not got,
 * and the only surface `createSky` touches on it is `shadowMap`.
 */
function stubRenderer(): WebGLRenderer & { shadowMap: { enabled: boolean } } {
  return {
    shadowMap: { enabled: false, type: 0, needsUpdate: false },
  } as unknown as WebGLRenderer & { shadowMap: { enabled: boolean } };
}

/** Every directional light in the scene. The budget says this list is never longer than 1. */
function directionalLights(scene: Scene): DirectionalLight[] {
  const found: DirectionalLight[] = [];
  scene.traverse((object) => {
    if (object instanceof DirectionalLight) {
      found.push(object);
    }
  });
  return found;
}

/** The scene's background, narrowed to a `Color` or a loud failure. */
function backgroundColour(scene: Scene): Color {
  const background = scene.background;
  if (!(background instanceof Color)) {
    throw new Error('expected the sky to have installed a Color background');
  }
  return background;
}

/** The scene's fog, narrowed to `FogExp2` or a loud failure. */
function exponentialFog(scene: Scene): FogExp2 {
  const fog = scene.fog;
  if (!(fog instanceof FogExp2)) {
    throw new Error('expected the sky to have installed FogExp2');
  }
  return fog;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('createSky', () => {
  it('installs exactly one directional light, a background and fog', () => {
    const scene = new Scene();
    const sky = createSky(scene);

    expect(directionalLights(scene)).toHaveLength(1);
    expect(directionalLights(scene)[0]).toBe(sky.sun);
    expect(sky.sun.name).toBe('sun');
    expect(sky.fill.name).toBe('sky-fill');
    expect(scene.background).toBeInstanceOf(Color);
    expect(exponentialFog(scene).density).toBeCloseTo(0.0009, 6);

    sky.dispose();
  });

  it('honours a custom fog density, because fog density is the draw distance', () => {
    const scene = new Scene();
    const sky = createSky(scene, { fogDensity: 0.002 });
    expect(exponentialFog(scene).density).toBeCloseTo(0.002, 6);
    sky.dispose();
  });

  it('starts on the real San Francisco sun rather than on a hardcoded afternoon', () => {
    vi.useFakeTimers();
    vi.setSystemTime(SUMMER_MORNING_UTC);

    const scene = new Scene();
    const sky = createSky(scene);
    const expected = solarPosition(SUMMER_MORNING_UTC);

    expect(sky.timeMs).toBe(SUMMER_MORNING_UTC);
    expect(sky.altitudeRad).toBeCloseTo(expected.altitudeRad, 9);
    expect(sky.azimuthRad).toBeCloseTo(expected.azimuthRad, 9);

    sky.dispose();
  });

  it('never grows a second directional light, however many times it updates', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    for (let hour = 0; hour < 24; hour += 1) {
      sky.update(SUMMER_NOON_UTC + hour * 3_600_000);
    }
    expect(directionalLights(scene)).toHaveLength(1);
    sky.dispose();
  });
});

describe('Sky.update', () => {
  it('puts the noon sun to the south and high, in the ENU frame', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    sky.setTimeOverride(SUMMER_NOON_UTC);

    // Azimuth 180° is due south, and +z is South, so the light sits at positive z with
    // effectively no east/west offset.
    expect((sky.azimuthRad * 180) / Math.PI).toBeCloseTo(180, 0);
    expect(sky.sun.position.z).toBeGreaterThan(0);
    expect(Math.abs(sky.sun.position.x)).toBeLessThan(20);
    expect(sky.sun.position.y).toBeGreaterThan(0);
    // 75.7° up: the sun is nearly overhead, so the vertical dominates the horizontal.
    expect(sky.sun.position.y).toBeGreaterThan(Math.abs(sky.sun.position.z) * 3);

    sky.dispose();
  });

  it('puts the morning sun in the east', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    sky.setTimeOverride(SUMMER_MORNING_UTC);

    // +x is East. Morning azimuth is between north-east and south-east.
    expect(sky.sun.position.x).toBeGreaterThan(0);
    expect((sky.azimuthRad * 180) / Math.PI).toBeGreaterThan(45);
    expect((sky.azimuthRad * 180) / Math.PI).toBeLessThan(135);

    sky.dispose();
  });

  it('runs the sun from full intensity at noon to exactly zero at night', () => {
    const scene = new Scene();
    const sky = createSky(scene);

    sky.setTimeOverride(SUMMER_NOON_UTC);
    expect(sky.sun.intensity).toBeCloseTo(2.2, 5);

    sky.setTimeOverride(SUMMER_DUSK_UTC);
    // Just below the horizon: dim, warm, and still contributing something.
    expect(sky.sun.intensity).toBeGreaterThan(0);
    expect(sky.sun.intensity).toBeLessThan(2.2);

    sky.setTimeOverride(SUMMER_MIDNIGHT_UTC);
    // A set sun is off, not merely faint. Nothing should be lit from below the ground.
    expect(sky.sun.intensity).toBe(0);

    sky.dispose();
  });

  it('never points the sun from below the horizon', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    for (let minute = 0; minute < 1440; minute += 7) {
      sky.update(SUMMER_MIDNIGHT_UTC + minute * 60_000);
      expect(sky.sun.position.y).toBeGreaterThan(0);
    }
    sky.dispose();
  });

  it('warms the sun towards the horizon and neutralises it towards noon', () => {
    const scene = new Scene();
    const sky = createSky(scene);

    sky.setTimeOverride(SUMMER_NOON_UTC);
    // High sun settles on the near-white afternoon colour the palette was built around.
    expect(sky.sun.color.getHex()).toBe(0xfff1dc);
    const noon = sky.sun.color.clone();

    sky.setTimeOverride(SUMMER_DUSK_UTC);
    const dusk = sky.sun.color.clone();

    // Warmth is red pulling away from blue, and low sun has crossed far more atmosphere.
    expect(dusk.r - dusk.b).toBeGreaterThan((noon.r - noon.b) * 3);

    sky.dispose();
  });

  it('ramps the sky from day blue through sunset to night, and takes the fog with it', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    const background = backgroundColour(scene);
    const fog = exponentialFog(scene);

    sky.setTimeOverride(SUMMER_NOON_UTC);
    expect(background.getHex()).toBe(new Color(PALETTE.sky).getHex());
    const noonLuminance = background.r + background.g + background.b;

    sky.setTimeOverride(SUMMER_DUSK_UTC);
    // Dusk is warm: red leads blue, which it never does in the daytime sky.
    expect(background.r).toBeGreaterThan(background.b);

    sky.setTimeOverride(SUMMER_MIDNIGHT_UTC);
    const nightLuminance = background.r + background.g + background.b;
    expect(nightLuminance).toBeLessThan(noonLuminance * 0.1);

    // Fog and the sky half of the fill track the background exactly, at every hour: a
    // tile that dissolves into a colour other than the sky behind it announces the LOD.
    for (let hour = 0; hour < 24; hour += 1) {
      sky.setTimeOverride(SUMMER_MIDNIGHT_UTC + hour * 3_600_000);
      expect(fog.color.getHex()).toBe(background.getHex());
      expect(sky.fill.color.getHex()).toBe(background.getHex());
    }

    sky.dispose();
  });

  it('drops the fill at night without turning it off, so night is dark, not blind', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    const brightness = (): number =>
      sky.fill.intensity * (sky.fill.color.r + sky.fill.color.g + sky.fill.color.b);

    sky.setTimeOverride(SUMMER_NOON_UTC);
    expect(sky.fill.intensity).toBeCloseTo(1.15, 5);
    const byDay = brightness();

    sky.setTimeOverride(SUMMER_MIDNIGHT_UTC);
    // The intensity goes *up*, against a night sky a hundredth as bright. What has to fall is the
    // light that arrives, which is the product of the two.
    expect(sky.fill.intensity).toBeCloseTo(4.5, 5);
    expect(brightness()).toBeLessThan(byDay * 0.2);
    expect(brightness()).toBeGreaterThan(0);

    sky.dispose();
  });

  it('lights whoever is in the street at night, and shaded walls a little by day', () => {
    const scene = new Scene();
    const sky = createSky(scene);

    sky.setTimeOverride(SUMMER_NOON_UTC);
    expect(sky.street.intensity).toBeGreaterThan(0);
    expect(sky.street.intensity).toBeLessThan(sky.sun.intensity * 0.25);
    // What comes off the ground has to be warm, or shade is lit by blue sky alone.
    expect(sky.fill.groundColor.r).toBeGreaterThan(sky.fill.groundColor.b);
    expect(sky.street.parent).toBe(scene);
    expect(sky.street.visible).toBe(true);

    sky.setTimeOverride(SUMMER_MIDNIGHT_UTC);
    expect(sky.street.intensity).toBeGreaterThan(0.5);
    // Less than the daytime fill on its own, which has the sun on top of it.
    expect(sky.street.intensity).toBeLessThan(1.1);
    expect(sky.street.castShadow).toBe(false);

    sky.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('reports isNight from the sun being below the horizon', () => {
    const scene = new Scene();
    const sky = createSky(scene);

    sky.setTimeOverride(SUMMER_NOON_UTC);
    expect(sky.isNight).toBe(false);
    expect(sky.altitudeRad).toBeGreaterThan(0);

    sky.setTimeOverride(SUMMER_MIDNIGHT_UTC);
    expect(sky.isNight).toBe(true);
    expect(sky.altitudeRad).toBeLessThan(0);

    sky.dispose();
  });

  it('follows the real clock when no time is given', () => {
    vi.useFakeTimers();
    vi.setSystemTime(SUMMER_NOON_UTC);

    const scene = new Scene();
    const sky = createSky(scene);
    expect(sky.timeMs).toBe(SUMMER_NOON_UTC);

    vi.setSystemTime(SUMMER_NOON_UTC + 6 * 3_600_000);
    sky.update();
    expect(sky.timeMs).toBe(SUMMER_NOON_UTC + 6 * 3_600_000);
    // Six hours on from solar noon the sun has crossed into the west and dropped.
    expect((sky.azimuthRad * 180) / Math.PI).toBeGreaterThan(180);
    expect(sky.altitudeRad).toBeLessThan(solarPosition(SUMMER_NOON_UTC).altitudeRad);

    sky.dispose();
  });

  it('mutates the colours in place instead of allocating new ones each frame', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    const background = backgroundColour(scene);
    const fogColour = exponentialFog(scene).color;
    const sunColour = sky.sun.color;

    for (let minute = 0; minute < 1440; minute += 60) {
      sky.update(SUMMER_MIDNIGHT_UTC + minute * 60_000);
    }

    // Identity, not equality. A per-frame `new Color` is exactly the heap growth
    // ENGINE.md budgets at ~0 MB/min.
    expect(scene.background).toBe(background);
    expect(exponentialFog(scene).color).toBe(fogColour);
    expect(sky.sun.color).toBe(sunColour);

    sky.dispose();
  });
});

describe('Sky.setTimeOverride', () => {
  it('freezes the sky at the given instant, ignoring both the clock and update()', () => {
    vi.useFakeTimers();
    vi.setSystemTime(SUMMER_MIDNIGHT_UTC);

    const scene = new Scene();
    const sky = createSky(scene);
    sky.setTimeOverride(SUMMER_NOON_UTC);

    expect(sky.timeOverrideMs).toBe(SUMMER_NOON_UTC);
    sky.update();
    expect(sky.timeMs).toBe(SUMMER_NOON_UTC);
    // An explicit argument loses to the override too: the override is the whole point.
    sky.update(SUMMER_DUSK_UTC);
    expect(sky.timeMs).toBe(SUMMER_NOON_UTC);
    expect(sky.isNight).toBe(false);

    sky.dispose();
  });

  it('hands the sky back to the real clock on null', () => {
    vi.useFakeTimers();
    vi.setSystemTime(SUMMER_MIDNIGHT_UTC);

    const scene = new Scene();
    const sky = createSky(scene);
    sky.setTimeOverride(SUMMER_NOON_UTC);
    sky.setTimeOverride(null);

    expect(sky.timeOverrideMs).toBeNull();
    expect(sky.timeMs).toBe(SUMMER_MIDNIGHT_UTC);
    expect(sky.isNight).toBe(true);

    sky.dispose();
  });
});

describe('Sky.setShadowsEnabled', () => {
  it('defaults to off, so the shadow pass is a reported line item and not the baseline', () => {
    const scene = new Scene();
    const renderer = stubRenderer();
    const sky = createSky(scene, { renderer });

    expect(sky.shadowCasters).toBe(0);
    expect(sky.sun.castShadow).toBe(false);
    expect(renderer.shadowMap.enabled).toBe(false);

    sky.dispose();
  });

  it('writes both switches together — castShadow alone renders nothing', () => {
    const scene = new Scene();
    const renderer = stubRenderer();
    const sky = createSky(scene, { renderer });

    sky.setShadowsEnabled(true);
    expect(sky.sun.castShadow).toBe(true);
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(sky.shadowCasters).toBe(1);

    sky.setShadowsEnabled(false);
    expect(sky.sun.castShadow).toBe(false);
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(sky.shadowCasters).toBe(0);

    sky.dispose();
  });

  it('leaves the shadow switches alone when the time of day changes', () => {
    const scene = new Scene();
    const renderer = stubRenderer();
    const sky = createSky(scene, { renderer });
    sky.setShadowsEnabled(true);

    // Moving the sun must not be a back door into the shadow budget in either direction.
    for (let hour = 0; hour < 24; hour += 1) {
      sky.update(SUMMER_MIDNIGHT_UTC + hour * 3_600_000);
      expect(sky.sun.castShadow).toBe(true);
      expect(renderer.shadowMap.enabled).toBe(true);
      expect(sky.shadowCasters).toBe(1);
    }

    sky.dispose();
  });

  it('sizes the shadow frustum to the proving ground and keeps it there overnight', () => {
    const scene = new Scene();
    const sky = createSky(scene, { renderer: stubRenderer() });
    sky.setShadowsEnabled(true);

    expect(sky.sun.shadow.camera.right).toBe(700);
    expect(sky.sun.shadow.camera.left).toBe(-700);
    expect(sky.sun.shadow.mapSize.width).toBe(2048);

    sky.update(SUMMER_MIDNIGHT_UTC);
    expect(sky.sun.shadow.camera.far).toBe(1800);

    sky.dispose();
  });
});

describe('Sky.dispose', () => {
  it('takes back everything it put on the scene', () => {
    const scene = new Scene();
    const sky = createSky(scene);
    sky.dispose();

    expect(directionalLights(scene)).toHaveLength(0);
    expect(scene.background).toBeNull();
    expect(scene.fog).toBeNull();
  });
});
