/**
 * The second look: the same city, lit and photographed instead of printed.
 *
 * This is all of it that is not a shader: the targets, the order of the passes, and what is set
 * differently in the scene while the world is drawn. Whatever it sets it puts back before it
 * returns, so the rest of the game never finds out, and leaving the look out again is a matter of
 * not calling it. `look-switch.ts` is the only thing that does.
 *
 * It is a deliberate exception to two rules of docs/ARCHITECTURE.md, for as long as it is on:
 * a pass that reads the depth of the picture, and reflections of the sky.
 */

import {
  AdditiveBlending,
  Color,
  DepthTexture,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  Mesh,
  NearestFilter,
  NormalBlending,
  RGBAFormat,
  RGBFormat,
  RGFormat,
  RedFormat,
  type ShaderMaterial,
  UnsignedByteType,
  UnsignedInt101111Type,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type IUniform,
  type Material,
  type Object3D,
  type PerspectiveCamera,
  type PixelFormat,
  type Scene,
  type Texture,
  type TextureDataType,
  type WebGLRenderer,
} from 'three';

import { damp } from '../../core/math.js';
import { CITY_UNIFORMS } from '../city-shader.js';
import type { FilmLook } from '../film.js';
import { CLEAR_AIR } from '../clear-air.js';
import { deviceProfile } from '../device-profile.js';
import type { Sky } from '../sun.js';
import { SKY_INK } from '../sky-paint.js';
import { SLOW_LOOK } from '../slow-look.js';
import { UNDERGROUND } from '../underground.js';
import { createAirOfDay, setAirOfDay } from './air-of-day.js';
import { createHeightField } from './height-field.js';
import { createNoiseTexture } from './noise.js';
import {
  AIR,
  AIR_SMOOTH,
  BRIGHT,
  CORNERS,
  DEVELOP,
  DISTANCES,
  METER,
  MIRROR,
  SMEAR,
  SMOOTH,
  SPREAD,
} from './passes.js';
import { createScreenPass, screenMaterial } from './screen-pass.js';
import { createSkyMaterial } from './sky-material.js';
import { createStreetLights } from './street-lights.js';
import { createSurfaces, type Surfaces } from './surfaces.js';

/** What there is to give up before the picture gets softer: the mirror, the corners, fine air. */
export const REAL_PARTS = 3;
/**
 * How much of a fine screen's sharpness the world is photographed at. A lens is never as sharp as a
 * print, the grain over it is still as fine as the screen, and a third of the pixels is saved.
 */
const LENS_SHARPNESS = 0.82;
/** How long a part takes to come and go. A step in the picture is worse than a slow frame. */
const EASE_S = 0.18;
const OPENS_S = 0.7;
const MIN_ALTITUDE = (2 * Math.PI) / 180;
/**
 * The rooms are far under their houses, see `places-layer.ts`, and light themselves. Nothing of the
 * street belongs in one: not its hour, its fog or its shade, and least of all its wet asphalt.
 */
const ROOMS_BELOW_M = -60;
/** New materials turn up when a place is loaded. Looking for them is a walk through the scene. */
const ADOPT_EVERY_MS = 1500;
/** Drawn by the other look only. The stars are kept. */
const HIDDEN = Object.freeze(['clouds', 'sun-disc']);

export interface RealLook extends FilmLook {
  readonly surfaces: Surfaces;
  /** Asks for the programs of `prepare` ahead of it. Linked as they are drawn, each is a long frame. */
  ask(): void;
  /** Draws the passes over the picture once and fills the maps, a frame's worth at a time. */
  prepare(scene: Scene, camera: Camera): Iterable<void>;
  /** Gives the memory of its pictures back until it is drawn again. */
  rest(): void;
  dispose(): void;
}

export function createRealLook(renderer: WebGLRenderer, sky: Sky): RealLook {
  const air = createAirOfDay();
  const noise = createNoiseTexture();
  const screen = createScreenPass(renderer);
  const heights = createHeightField(renderer, screen);
  const lights = createStreetLights(renderer);

  const size = new Vector2();
  /** What the pictures are made for at the moment. */
  let wide = 0;
  let high = 0;
  const target = (
    format: PixelFormat,
    type: TextureDataType,
    more: { samples?: number; depthBuffer?: boolean } = {},
  ): WebGLRenderTarget =>
    new WebGLRenderTarget(1, 1, {
      format,
      type,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      ...more,
    });
  // Eleven bits of float a colour: as many bytes as the other look's picture, and a lamp in it is
  // brighter than a white wall.
  const picture = target(RGBFormat, UnsignedInt101111Type, {
    samples: deviceProfile().samples,
    depthBuffer: true,
  });
  picture.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
  const distances = target(RedFormat, FloatType);
  distances.texture.minFilter = NearestFilter;
  distances.texture.magFilter = NearestFilter;
  const corners = [target(RGFormat, HalfFloatType), target(RGFormat, HalfFloatType)] as const;
  const airs = [target(RGBAFormat, HalfFloatType), target(RGBAFormat, HalfFloatType)] as const;
  const mirrors = [target(RGBAFormat, HalfFloatType), target(RGBAFormat, HalfFloatType)] as const;
  const glows = [4, 8, 16].map((by) => ({ by, to: target(RGBFormat, UnsignedInt101111Type) }));

  const opening = target(RGBAFormat, HalfFloatType);
  const follow = { value: 1 };

  const targets = [
    picture,
    distances,
    opening,
    ...corners,
    ...airs,
    ...mirrors,
    ...glows.map(({ to }) => to),
  ];

  const timeS = { value: 0 };
  let clockMs = 0;
  const night = { value: 0 };
  const depth: IUniform<Texture | null> = { value: picture.depthTexture };
  const seen: IUniform<Texture | null> = { value: picture.texture };
  const lens = { value: new Vector4() };
  const toWorld = { value: new Matrix3() };
  const eye = { value: air.sunward.clone() };
  /** Where the sun is seen. What it lights is lit as if it never sank below `MIN_ALTITUDE`. */
  const disc = new Vector3(0, 1, 0);
  const source: IUniform<Texture | null> = { value: null };
  const along = { value: new Vector2() };
  const texel = { value: new Vector2() };
  const wet = { value: 0 };
  const mist = { value: 0 };
  const exposure = { value: 1 };
  const airTexel = { value: new Vector2() };
  const parts = { value: new Vector4(1, 1, 1, 1) };

  const skyUniforms = {
    realNoise: { value: noise },
    realZenith: { value: air.zenith },
    realHorizon: { value: air.horizon },
    realSunward: { value: air.sunward },
    realGround: SKY_INK.ground,
    realSun: { value: air.sun },
    realDisc: { value: disc },
    realTimeS: timeS,
    realNight: night,
  };
  const shared = {
    ...skyUniforms,
    shadeField: heights.shade,
    openField: heights.open,
    fieldAt: heights.at,
    lightField: lights.field,
    lightAt: lights.at,
  };
  const place = { lens, toWorld, eye, distances: { value: distances.texture } };

  const distancesOf = screenMaterial('real-distances', DISTANCES, { ...place, depth });
  const cornersOf = screenMaterial('real-corners', CORNERS, { ...place, texel });
  const smooth = screenMaterial('real-smooth', SMOOTH, { source, along });
  const airOf = screenMaterial('real-air', AIR, {
    ...place,
    ...shared,
    mist,
    realAbove: { value: air.above },
  });
  const airSmooth = screenMaterial('real-air-smooth', AIR_SMOOTH, { ...place, source, along });
  const mirrorOf = screenMaterial('real-mirror', MIRROR, {
    ...place,
    picture: seen,
    realNoise: skyUniforms.realNoise,
    texel,
    wet,
  });
  const smear = screenMaterial('real-smear', SMEAR, { source, along });
  const bright = screenMaterial('real-bright', BRIGHT, { source, along, realNight: night });
  const spread = screenMaterial('real-spread', SPREAD, { source, along });
  const meter = screenMaterial('real-meter', METER, { picture: seen, realNight: night, follow });
  meter.blending = NormalBlending;
  meter.transparent = true;
  const develop = screenMaterial('real-develop', DEVELOP, {
    ...place,
    depth,
    picture: seen,
    corners: { value: corners[0].texture },
    air: { value: airs[0].texture },
    mirror: { value: mirrors[0].texture },
    glow: { value: glows[0]?.to.texture ?? null },
    airTexel,
    meter: { value: opening.texture },
    exposure,
    realNight: night,
    parts,
    slow: SLOW_LOOK.slow,
  });
  const gather = screenMaterial('real-gather', SPREAD, { source, along });
  gather.blending = AdditiveBlending;
  /** The canvas's own format in small, to link the last pass without showing it. */
  const developed = target(RGBAFormat, UnsignedByteType);
  targets.push(developed);
  const skyMaterial = createSkyMaterial(skyUniforms);
  const surfaces = createSurfaces(shared);

  const found = new Map<string, Object3D>();
  let spared = 0;
  let lastMs = 0;
  let adoptedMs = -Infinity;
  /** 4 or 8: the air at an eighth is what is left of it when it has to be cheap. */
  let airBy = 4;
  /** Nothing has been photographed yet. */
  let isDark = true;
  let isRoom = false;
  /** While the programs of the passes are only asked for, see `ask`. */
  let isAsking = false;

  function fit(across: number, up: number): void {
    // Never less than a pixel to a point, where every step down is seen.
    const least = renderer.getSize(size).x / Math.max(1, across);
    const sharp = Math.min(1, Math.max(LENS_SHARPNESS, least));
    const width = Math.round(across * sharp);
    const height = Math.round(up * sharp);
    const by = spared > 2 ? 8 : 4;
    if (wide === width && high === height && by === airBy) return;
    wide = width;
    high = height;
    airBy = by;
    const at = (to: WebGLRenderTarget, share: number): void => {
      to.setSize(Math.max(1, Math.ceil(width / share)), Math.max(1, Math.ceil(height / share)));
    };
    at(picture, 1);
    for (const to of [distances, ...corners]) at(to, 2);
    for (const to of mirrors) at(to, 3);
    for (const to of airs) at(to, airBy);
    for (const { by: share, to } of glows) at(to, share);
    airTexel.value.set(1 / airs[0].width, 1 / airs[0].height);
  }

  /** By its name, and only now and then: that is a walk through everything there is. */
  function named(scene: Scene, name: string): Object3D | null {
    const known = found.get(name);
    if (known?.parent != null) return known;
    const object = scene.getObjectByName(name) ?? null;
    if (object !== null) found.set(name, object);
    return object;
  }

  /** What is the look's own while the world is drawn. @returns What puts it back. */
  function dress(scene: Scene): () => void {
    const undo: (() => void)[] = [];
    if (isRoom) {
      // The maps are of the street overhead. They are as good as before once he is up there again.
      const { w } = heights.at.value;
      heights.at.value.w = 0;
      return () => (heights.at.value.w = w);
    }
    const lit = [sky.sun, sky.fill, sky.street] as const;
    for (const light of lit) {
      const { intensity } = light;
      const colour = light.color.clone();
      undo.push(() => {
        light.intensity = intensity;
        light.color.copy(colour);
      });
    }
    const below = sky.fill.groundColor.clone();
    undo.push(() => sky.fill.groundColor.copy(below));
    sky.sun.color.copy(air.sun);
    sky.sun.intensity = 1;
    sky.fill.color.copy(air.above);
    sky.fill.groundColor.copy(air.below);
    sky.fill.intensity = 1;
    sky.street.intensity = 0;
    const { fog, background } = scene;
    for (const colour of [fog?.color, background]) {
      if (!(colour instanceof Color)) continue;
      const was = colour.clone();
      undo.push(() => colour.copy(was));
      colour.copy(air.horizon);
    }
    // The hills across the Bay are lit by nothing but these three.
    const { horizon, mist: pale, ground } = SKY_INK;
    for (const ink of [horizon, pale, ground]) {
      const was = ink.value.clone();
      undo.push(() => ink.value.copy(was));
    }
    horizon.value.copy(air.horizon);
    pale.value.copy(air.horizon);
    ground.value
      .copy(air.sun)
      .multiplyScalar(Math.max(air.sunward.y, 0))
      .add(air.above)
      .multiplyScalar(1 / Math.PI);
    for (const name of HIDDEN) {
      const object = named(scene, name);
      if (object === null) continue;
      const { visible } = object;
      undo.push(() => (object.visible = visible));
      object.visible = false;
    }
    const dome = named(scene, 'sky-dome');
    if (dome instanceof Mesh) {
      const was = dome.material as Material;
      undo.push(() => (dome.material = was));
      dome.material = skyMaterial;
    }
    return () => {
      for (const step of undo) step();
    };
  }

  function hour(): void {
    const { altitudeRad, azimuthRad } = sky;
    setAirOfDay(air, altitudeRad, azimuthRad);
    const up = Math.max(altitudeRad, MIN_ALTITUDE);
    air.sunward.set(
      Math.sin(azimuthRad) * Math.cos(up),
      Math.sin(up),
      -Math.cos(azimuthRad) * Math.cos(up),
    );
    disc.set(
      Math.sin(azimuthRad) * Math.cos(altitudeRad),
      Math.sin(altitudeRad),
      -Math.cos(azimuthRad) * Math.cos(altitudeRad),
    );
    night.value = air.night;
    mist.value = air.mist * (1 - CLEAR_AIR.share);
    exposure.value = air.exposure;
    wet.value = CITY_UNIFORMS.wet.value;
    // An hour is a whole number of the noise's own turns at none of the speeds, but nobody looks
    // at one cloud for an hour, and a float that counts from page load loses its small steps.
    // Slowed time holds the clouds as well.
    const hourMs = performance.now();
    timeS.value = (timeS.value + ((hourMs - clockMs) / 1000) * SLOW_LOOK.pace) % 3600;
    clockMs = hourMs;
    if (!isRoom) return;
    night.value = 0;
    mist.value = 0;
    exposure.value = 1;
    wet.value = 0;
  }

  function look(camera: Camera): void {
    const { near, far, projectionMatrix } = camera as PerspectiveCamera;
    const across = projectionMatrix.elements[0];
    const up = projectionMatrix.elements[5];
    lens.value.set(near, far, 1 / (across || 1), 1 / (up || 1));
    toWorld.value.setFromMatrix4(camera.matrixWorld);
    eye.value.setFromMatrixPosition(camera.matrixWorld);
    const wasRoom = isRoom;
    isRoom = UNDERGROUND.is || eye.value.y < ROOMS_BELOW_M;
    // Through the door the lens opens in the dark of the fade, not afterwards.
    if (isRoom !== wasRoom) isDark = true;
  }

  function draw(
    material: ShaderMaterial,
    from: WebGLRenderTarget | null,
    to: WebGLRenderTarget | null,
    x = 1,
    y = 1,
  ): void {
    if (from !== null) {
      source.value = from.texture;
      along.value.set(x / from.width, y / from.height);
    }
    if (isAsking) screen.ask(material, to);
    else screen.draw(material, to);
  }

  function drawDistances(): void {
    draw(distancesOf, null, distances);
  }

  function drawCorners(): void {
    texel.value.set(1 / corners[0].width, 1 / corners[0].height);
    draw(cornersOf, null, corners[0]);
    draw(smooth, corners[0], corners[1], 1, 0);
    draw(smooth, corners[1], corners[0], 0, 1);
  }

  function drawAir(): void {
    draw(airOf, null, airs[0]);
    draw(airSmooth, airs[0], airs[1], 1, 0);
    draw(airSmooth, airs[1], airs[0], 0, 1);
  }

  function drawMirror(): void {
    // Its neighbours are those of the distances, or the ground would be flattened over six pixels.
    texel.value.set(1 / distances.width, 1 / distances.height);
    draw(mirrorOf, null, mirrors[1]);
    draw(smear, mirrors[1], mirrors[0], 0, 1.1);
  }

  function drawGlow(): void {
    let from = picture;
    glows.forEach(({ to }, index) => {
      draw(index === 0 ? bright : spread, from, to);
      from = to;
    });
    // Up again by adding: the wide ones lie under the tight one, as in a lens.
    for (let index = glows.length - 2; index >= 0; index -= 1) {
      const to = glows[index]?.to;
      if (to === undefined) continue;
      draw(gather, from, to);
      from = to;
    }
  }

  /** The first look at a place is the right one at once. After that the lens takes a moment. */
  function drawMeter(deltaS: number): void {
    follow.value = isDark ? 1 : 1 - Math.exp(-deltaS / OPENS_S);
    isDark = false;
    draw(meter, null, opening);
  }

  /** Draws every pass once, one a frame, wherever nobody looks. */
  function* linked(): Generator<void> {
    for (const step of [
      drawDistances,
      drawCorners,
      drawAir,
      drawMirror,
      drawGlow,
      (): void => {
        drawMeter(0);
        isDark = true;
      },
      (): void => {
        draw(develop, null, developed);
      },
    ]) {
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      step();
      renderer.autoClear = clears;
      renderer.setRenderTarget(null);
      yield;
    }
  }

  function world(scene: Scene, camera: Camera): void {
    look(camera);
    hour();
    const undress = dress(scene);
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    undress();
  }

  function render(
    scene: Scene,
    camera: Camera,
    width: number,
    height: number,
    isRich: boolean,
  ): void {
    const nowMs = performance.now();
    const deltaS = Math.min((nowMs - lastMs) / 1000, 0.1);
    lastMs = nowMs;
    fit(width, height);
    if (nowMs - adoptedMs > ADOPT_EVERY_MS) {
      adoptedMs = nowMs;
      surfaces.adopt(scene);
    }
    camera.updateMatrixWorld();
    look(camera);
    hour();
    if (!isRoom) {
      heights.update(scene, eye.value, air.sunward, false);
      lights.update(scene, eye.value, air.night);
    }
    world(scene, camera);
    const toward = (now: number, on: boolean): number => {
      const next = damp(now, on ? 1 : 0, EASE_S, deltaS);
      return Math.abs(next - (on ? 1 : 0)) < 0.01 ? (on ? 1 : 0) : next;
    };
    const { value } = parts;
    value.set(
      toward(value.x, isRich && spared < 2),
      1,
      wet.value > 0.01 ? toward(value.z, isRich && spared < 1) : 0,
      toward(value.w, isRich),
    );
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    drawDistances();
    if (value.x > 0) drawCorners();
    drawAir();
    if (value.z > 0) drawMirror();
    if (value.w > 0) drawGlow();
    drawMeter(deltaS);
    draw(develop, null, null);
    renderer.autoClear = clears;
  }

  return {
    surfaces,
    parts: REAL_PARTS,
    get spared(): number {
      return spared;
    },
    set spared(next: number) {
      spared = next;
    },
    target: picture,
    render,
    world,
    ask(): void {
      heights.ask();
      lights.ask();
      isAsking = true;
      for (const step of linked()) void step;
      isAsking = false;
      renderer.setRenderTarget(null);
    },
    *prepare(scene, camera): Generator<void> {
      camera.updateMatrixWorld();
      look(camera);
      hour();
      renderer.getDrawingBufferSize(size);
      fit(size.x, size.y);
      // Before a pass reads its depth: three would make that texture at the size it had before, and
      // then has no way to make it larger.
      renderer.initRenderTarget(picture);
      lights.update(scene, eye.value, 1);
      yield;
      while (heights.update(scene, eye.value, air.sunward, false)) yield;
      yield* linked();
    },
    rest(): void {
      heights.rest();
      isDark = true;
      for (const to of targets) to.dispose();
    },
    dispose(): void {
      surfaces.dispose();
      heights.dispose();
      lights.dispose();
      screen.dispose();
      noise.dispose();
      picture.depthTexture?.dispose();
      for (const to of targets) to.dispose();
      for (const material of [
        distancesOf,
        cornersOf,
        smooth,
        airOf,
        airSmooth,
        mirrorOf,
        smear,
        bright,
        spread,
        gather,
        meter,
        develop,
        skyMaterial,
      ]) {
        material.dispose();
      }
    },
  };
}
