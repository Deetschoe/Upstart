import {
  Color,
  type Material,
  MeshLambertMaterial,
  ShaderLib,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { describe, expect, it } from 'vitest';

import { createTrafficShapes } from '../traffic/vehicle-shapes.js';
import { FINISH, PRINTED_COAT, PRINTED_GLASS, wearOf, wornColour } from './car-finish.js';
import { createMaterialRegistry, type MaterialKey } from './materials.js';
import { realFragment, stuffOf } from './real/surfaces.js';

function written(material: Material): WebGLProgramParametersWithUniforms {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as never);
  return shader;
}

const KEYS: readonly MaterialKey[] = ['car-body', 'car-glass'];

describe('the finish of a car', () => {
  const materials = createMaterialRegistry();

  it.each(KEYS)('mirrors the sky in %s once, in either look', (key) => {
    const material = materials.get(key);
    const coat = key === 'car-body' ? PRINTED_COAT : PRINTED_GLASS;
    const { fragmentShader, uniforms } = written(material);
    expect(fragmentShader).toContain(coat);
    expect(uniforms).toHaveProperty('inkHorizon');
    expect(uniforms).toHaveProperty('cityNight');

    const stuff = stuffOf(material.customProgramCacheKey());
    expect(stuff).toBe('paint');
    const real = realFragment(fragmentShader, stuff);
    expect(real).not.toContain(coat);
    expect(real).toContain('realMirror(');
    expect(real.includes('carCrown(inverse')).toBe(key === 'car-body');
  });

  it('thins the shade under a car out over the road, and nothing else that is glass', () => {
    const { vertexShader, fragmentShader } = written(materials.get('car-glass'));
    expect(vertexShader).toContain('vUnder = vec4(transformed.xz * size, size * 0.5);');
    // Which corner belongs to it is told by its colour, which has to be known by then.
    expect(vertexShader.indexOf('#include <color_vertex>')).toBeLessThan(
      vertexShader.indexOf('vUnder = vec4(0.0);'),
    );
    expect(fragmentShader).toContain('if (vUnder.z > 0.0) {');
  });

  it.each(KEYS)('spends no texture unit on %s', (key) => {
    const samplers = (text: string): number => text.split('sampler2D').length;
    const { fragmentShader } = written(materials.get(key));
    expect(samplers(fragmentShader)).toBe(samplers(ShaderLib.lambert.fragmentShader));
  });

  it('declares each uniform of the lacquer once', () => {
    const { fragmentShader } = written(materials.get('car-body'));
    expect(fragmentShader.match(/uniform float cityNight;/g)).toHaveLength(1);
    expect(fragmentShader.indexOf('uniform float cityNight;')).toBeLessThan(
      fragmentShader.indexOf('vec3 carMirror('),
    );
  });

  it('is not mixed up with a plain material that needs another program', () => {
    const keys = KEYS.map((key) => materials.get(key).customProgramCacheKey());
    expect(new Set(keys).size).toBe(2);
    expect(keys).not.toContain(new MeshLambertMaterial().customProgramCacheKey());
  });
});

describe('the age of a car', () => {
  it('belongs to the car, and most are looked after', () => {
    const ages = Array.from({ length: 900 }, (_, look) => wearOf(look));
    expect(ages).toEqual(Array.from({ length: 900 }, (_, look) => wearOf(look)));
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ages)).toBeLessThan(1);
    expect(ages.filter((age) => age < 0.3).length / ages.length).toBeGreaterThan(0.6);
    expect(ages.filter((age) => age > 0.5).length / ages.length).toBeGreaterThan(0.1);
  });

  it('travels where the opacity would, and leaves the colour alone', () => {
    const red = new Color(0.8, 0.1, 0.1);
    expect(wornColour(red, 0.25, new Vector4()).toArray()).toEqual([0.8, 0.1, 0.1, 0.75]);
  });
});

describe('what a car is made of', () => {
  const shapes = createTrafficShapes();
  const made = (shape: {
    build(hasFinish: boolean): { getAttribute(name: string): unknown };
  }): Set<number> =>
    new Set((shape.build(true).getAttribute('finish') as { array: Float32Array }).array);

  it('is lacquer, lamp glass and rubber where it should be', () => {
    const { paint, trim } = shapes.vehicles.sedan;
    expect(made(paint)).toEqual(new Set([FINISH.none, FINISH.paint]));
    for (const finish of [FINISH.chrome, FINISH.lens, FINISH.prisms, FINISH.grille, FINISH.plastic])
      expect(made(trim)).toContain(finish);
    expect(made(shapes.wheel)).toEqual(new Set([FINISH.tyre, FINISH.brake, FINISH.chrome]));
  });

  it('is nothing at all for whoever rides along', () => {
    for (const shape of [
      ...shapes.drivers.calm,
      ...shapes.drivers.police,
      ...shapes.drivers.riders,
    ])
      expect(made(shape)).toEqual(new Set([FINISH.none]));
  });

  it('is only told to those who ask', () => {
    expect(shapes.vehicles.sedan.paint.build().getAttribute('finish')).toBeUndefined();
  });
});
