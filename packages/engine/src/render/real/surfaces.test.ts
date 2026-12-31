import {
  Mesh,
  MeshLambertMaterial,
  Scene,
  ShaderLib,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { describe, expect, it } from 'vitest';

import { SF_PARTS } from '../../world/sf-parts.js';
import { withCoast } from '../coast-shader.js';
import { withSfDetail } from '../sf-shader.js';
import { createSurfaces, realFragment, realVertex, stuffOf } from './surfaces.js';

function written(material: MeshLambertMaterial): WebGLProgramParametersWithUniforms {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as never);
  return shader;
}

describe('realFragment', () => {
  it.each(SF_PARTS)('finds the lines it replaces: %s', (part) => {
    const material = new MeshLambertMaterial();
    withSfDetail(material, part);
    const { vertexShader, fragmentShader } = written(material);
    const stuff = stuffOf(material.customProgramCacheKey());
    const text = realFragment(fragmentShader, stuff);
    expect(realVertex(vertexShader, stuff)).toContain('vRealRay = ');
    expect(text).toContain('vec3 realPane()');
    // The angle of the glass is counted once, by the pane that knows the houses across the street.
    expect(text).toContain('realPane() * realShare(pick)');
    expect(text).not.toContain('* cityPaneTall()');
    expect(text).toContain('realFace = across / size;');
    expect(text).toContain('streetLight(at.xz)');
    expect(text).not.toContain('fogColor * vec3(0.6, 0.72, 0.98)');
    expect(text).not.toContain('vec3(0.12, 0.118, 0.13)');
    expect(text).not.toContain('bayWater(bare');
    if (stuff !== 'far') expect(text).toContain('realRough = ');
    if (stuff === 'street') {
      expect(text).toContain('smoothstep(90.0, 124.0, length(vRealRay))');
      expect(text).toContain('0.2 * crack + 0.3 * bead');
      expect(text).toContain('0.05 * near * crack');
      expect(text).toContain('glow += seen * mirror * wet * 0.35;');
    }
  });
});

describe('the meadows', () => {
  it.each(['city-detail', 'sf-distant', 'sf-land'])(
    'are grown and not printed, whoever draws them: %s',
    (key) => {
      const text = realFragment(ShaderLib.lambert.fragmentShader, stuffOf(key));
      expect(text).toContain('float lawn = ');
      // Quietened after they are grown, by all three, or two of them would meet in a line.
      expect(text.lastIndexOf('vec3(dot(diffuseColor.rgb')).toBeGreaterThan(
        text.indexOf('float lawn = '),
      );
    },
  );
});

describe('the coast', () => {
  it('has its turf coloured like the lawns, and nothing else of the landmarks', () => {
    const material = withCoast(new MeshLambertMaterial());
    const stuff = stuffOf(material.customProgramCacheKey());
    expect(stuff).toBe('coast');
    const text = realFragment(written(material).fragmentShader, stuff);
    const lawn = text.indexOf('float lawn = ');
    expect(lawn).toBeGreaterThan(0);
    expect(text.lastIndexOf('#ifdef USE_COLOR_ALPHA', lawn)).toBeGreaterThan(
      text.lastIndexOf('#endif', lawn),
    );
  });
});

describe('createSurfaces', () => {
  it('lets go of a material that is thrown away', () => {
    const material = new MeshLambertMaterial();
    const { onBeforeCompile } = material;
    const mesh = new Mesh(undefined, material);
    const surfaces = createSurfaces({});
    surfaces.adopt(mesh);
    expect(surfaces.has(mesh)).toBe(true);
    material.dispose();
    expect(surfaces.has(mesh)).toBe(false);
    expect(material.onBeforeCompile).toBe(onBeforeCompile);
  });

  it('leaves the other look its programs to the letter, and gives everything back', () => {
    const material = new MeshLambertMaterial();
    withSfDetail(material, 'houses');
    const before = written(material).fragmentShader;
    const key = material.customProgramCacheKey();
    const { onBeforeCompile } = material;
    const scene = new Scene();
    const mesh = new Mesh(undefined, material);
    scene.add(mesh);

    const surfaces = createSurfaces({ realNight: { value: 0 } });
    expect(surfaces.adopt(scene)).toBe(1);
    expect(surfaces.adopt(scene)).toBe(0);
    expect(written(material).fragmentShader).toBe(before);
    expect(material.customProgramCacheKey()).toBe(key);

    surfaces.withOther(mesh, () => {
      expect(material.customProgramCacheKey()).not.toBe(key);
      expect(written(material).fragmentShader).not.toBe(before);
    });
    expect(material.customProgramCacheKey()).toBe(key);

    surfaces.setReal(true);
    expect(written(material).fragmentShader).not.toBe(before);
    surfaces.dispose();
    expect(material.onBeforeCompile).toBe(onBeforeCompile);
    expect(material.customProgramCacheKey()).toBe(key);
  });
});
