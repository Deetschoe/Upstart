import {
  Color,
  MeshBasicMaterial,
  ShaderChunk,
  ShaderLib,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';

import { SKY_INK, mixInks, withPaintedSky, withPaperClouds } from './sky-paint.js';
import type { SkyState } from './sky-state.js';

const DEG_TO_RAD = Math.PI / 180;

function at(altitudeDeg: number, horizon: number): SkyState {
  return {
    altitudeRad: altitudeDeg * DEG_TO_RAD,
    azimuthRad: Math.PI * 1.5,
    daylight: altitudeDeg > 10 ? 1 : 0,
    horizon: new Color(horizon),
    sunColour: new Color(0xff9a4e),
  } as SkyState;
}

function compile(material: MeshBasicMaterial): WebGLProgramParametersWithUniforms {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.basic.vertexShader,
    fragmentShader: ShaderLib.basic.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as unknown as WebGLRenderer);
  return shader;
}

describe('mixInks', () => {
  it('keeps the horizon exactly the colour the fog has', () => {
    for (const horizon of [0xc6e6dd, 0xf2a184, 0xa8587c, 0x122a48]) {
      mixInks(at(5, horizon));
      expect(SKY_INK.horizon.value.getHex()).toBe(horizon);
    }
  });

  it('is teal by day, violet at sunset and navy at night, and darker overhead each time', () => {
    const light = (c: Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    for (const [altitude, horizon] of [
      [45, 0xc6e6dd],
      [0, 0xf2a184],
      [-20, 0x122a48],
    ] as const) {
      mixInks(at(altitude, horizon));
      expect(light(SKY_INK.middle.value)).toBeLessThan(light(SKY_INK.horizon.value));
      expect(light(SKY_INK.zenith.value)).toBeLessThan(light(SKY_INK.middle.value));
      const { r, g, b } = SKY_INK.middle.value;
      expect(b).toBeGreaterThan(horizon === 0xf2a184 ? g : r);
      expect(r > g).toBe(horizon === 0xf2a184);
    }
  });

  it('puts the rings out with the sun', () => {
    mixInks(at(2, 0xf2a184));
    expect(SKY_INK.rings.value).toBeGreaterThan(0.5);
    mixInks(at(-5, 0xa8587c));
    expect(SKY_INK.rings.value).toBe(0);
  });
});

describe('the painted materials', () => {
  it('find every place in three’s shader they write to', () => {
    // A chunk that three renames would leave the plain sky in place, and say nothing.
    expect(ShaderChunk.color_fragment).toBeDefined();
    const sky = compile(withPaintedSky(new MeshBasicMaterial()));
    expect(sky.vertexShader).toContain('vSky = position;');
    expect(sky.fragmentShader).toContain('uniform sampler2D inkBrush;');
    expect(sky.fragmentShader).toContain('diffuseColor.rgb = ink;');
    expect(sky.uniforms['inkHaze']).toBe(SKY_INK.haze);
    const cloud = compile(withPaperClouds(new MeshBasicMaterial()));
    expect(cloud.vertexShader).toContain('vLit = position.y');
    expect(cloud.fragmentShader).toContain('mix(inkShade, inkLit');
  });

  it('never share a program with the plain material', () => {
    const keys = [
      new MeshBasicMaterial(),
      withPaintedSky(new MeshBasicMaterial()),
      withPaperClouds(new MeshBasicMaterial()),
    ].map((material) => material.customProgramCacheKey());
    expect(new Set(keys).size).toBe(3);
  });
});
