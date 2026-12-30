import {
  MeshLambertMaterial,
  OneFactor,
  ShaderLib,
  ZeroFactor,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { describe, expect, it } from 'vitest';

import {
  CITY_UNIFORMS,
  MAX_LAMPS,
  PRINTED_LEAVES,
  PRINTED_STREET_TREES,
  PRINTED_UNDERFOOT,
  setStreetLamps,
  withCarLamps,
  withCityDetail,
  withFoliage,
  withStreetLight,
} from './city-shader.js';
import { realFragment, realVertex } from './real/surfaces.js';
import { withSfDetail } from './sf-shader.js';

/** Runs a patch over three's own Lambert source, as the renderer would. */
function patched(material: MeshLambertMaterial): { vertex: string; fragment: string } {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as never);
  return { vertex: shader.vertexShader, fragment: shader.fragmentShader };
}

describe('city shader patches', () => {
  it('finds every hook it replaces in the installed version of three', () => {
    // `String.replace` on a chunk three has renamed does nothing and says nothing: the city
    // would quietly go back to plain boxes on an upgrade.
    const city = patched(withCityDetail(new MeshLambertMaterial()));
    expect(city.vertex).toContain('attribute vec4 surfaceA');
    expect(city.vertex).toContain('vSurfaceA = surfaceA');
    expect(city.fragment).toContain('void cityWall');
    expect(city.fragment).toContain('cityWall(diffuseColor.rgb');
    expect(city.fragment).toContain('totalEmissiveRadiance += cityGlow');
    expect(city.fragment).toContain('reflectedLight.indirectDiffuse *=');

    const leaves = patched(withFoliage(new MeshLambertMaterial()));
    expect(leaves.vertex).toContain('attribute float sway');
    expect(leaves.vertex).toContain('vSway = sway');
    expect(leaves.vertex).toContain('vColor.rgb *=');
    expect(leaves.fragment).toContain('normal + 0.75');
    expect(leaves.fragment).toContain('discard');

    expect(leaves.fragment).toContain('diffuseColor.a = vShown');
    expect(leaves.vertex).toContain('treeShown((modelMatrix * instanceMatrix[3]).xyz');

    const car = patched(withCarLamps(new MeshLambertMaterial()));
    expect(car.vertex).toContain('vLamp = lamp');
    expect(car.fragment).toContain('vLamp * cityNight');

    expect(patched(withStreetLight(new MeshLambertMaterial())).fragment).toContain(
      'cityNight * (1.0 - cityUp)',
    );
    const props = patched(withStreetLight(new MeshLambertMaterial()));
    expect(props.vertex).toContain('attribute float slim');
    expect(props.vertex).toContain('vShown = uprightShown(');
    expect(props.fragment).toContain('diffuseColor.a = vShown');
    for (const material of [withCityDetail, withStreetLight]) {
      const lamplit = patched(material(new MeshLambertMaterial()));
      expect(lamplit.vertex).toContain('vCityWorld = cameraPosition');
      expect(lamplit.fragment).toContain('float cityLamplight()');
    }
  });

  it('rounds the crowns of the printed look, and leaves the other its own', () => {
    const leaves = patched(withFoliage(new MeshLambertMaterial()));
    expect(leaves.vertex).toContain('vLeaf = mat3(instanceMatrix) * vLeaf');
    expect(leaves.fragment).toContain(PRINTED_LEAVES);
    // After the flat normal is there, and before the light from above is let through.
    expect(leaves.fragment.indexOf(PRINTED_LEAVES)).toBeLessThan(
      leaves.fragment.indexOf('normal + 0.75'),
    );
    expect(realFragment(leaves.fragment, 'leaves')).not.toContain(PRINTED_LEAVES);
    expect(realVertex(leaves.vertex, 'leaves')).toContain('vRealLeaf');
  });

  it('gives the trees in the houses their leaves in the printed look only', () => {
    const { fragment } = patched(withCityDetail(new MeshLambertMaterial()));
    expect(fragment).toContain(PRINTED_STREET_TREES);
    const real = realFragment(fragment, 'plain');
    expect(real).not.toContain(PRINTED_STREET_TREES);
    expect(real).not.toContain('cityTuft');
  });

  it.each(['streets', 'land', 'places'] as const)(
    'stands whoever is followed on the %s',
    (part) => {
      const shader = {
        uniforms: {} as Record<string, unknown>,
        vertexShader: ShaderLib.lambert.vertexShader,
        fragmentShader: ShaderLib.lambert.fragmentShader,
      } as unknown as WebGLProgramParametersWithUniforms;
      withSfDetail(new MeshLambertMaterial(), part).onBeforeCompile(shader, undefined as never);
      expect(shader.fragmentShader).toContain(PRINTED_UNDERFOOT);
      expect(realFragment(shader.fragmentShader, 'street')).not.toContain(PRINTED_UNDERFOOT);
      expect(shader.uniforms['cityFollowed']).toBe(CITY_UNIFORMS.followed);
    },
  );

  it('lights only the lamps that stand, and puts out those that went', () => {
    const lit = (): number => CITY_UNIFORMS.lamps.value.filter((lamp) => lamp.w === 1).length;
    setStreetLamps([{ x: 1, y: 7, z: 2 }]);
    expect(lit()).toBe(1);
    expect(CITY_UNIFORMS.lamps.value[0]?.toArray()).toEqual([1, 7, 2, 1]);
    setStreetLamps(Array.from({ length: MAX_LAMPS + 3 }, () => ({ x: 0, y: 7, z: 0 })));
    expect(lit()).toBe(MAX_LAMPS);
    setStreetLamps([]);
    expect(lit()).toBe(0);
  });

  it.each([
    ['trees', withFoliage],
    ['poles', withStreetLight],
  ])('fades %s through the multisample mask without holes in the canvas', (_what, patch) => {
    const material = patch(new MeshLambertMaterial());
    expect(material.alphaToCoverage).toBe(true);
    // Opaque: a transparent tree would have to be sorted against every other one.
    expect(material.transparent).toBe(false);
    // The canvas keeps its own alpha, or the page behind it shows through half a tree.
    expect(material.blendSrcAlpha).toBe(ZeroFactor);
    expect(material.blendDstAlpha).toBe(OneFactor);
  });

  it('gives each patch a program of its own', () => {
    const keys = [
      withCityDetail(new MeshLambertMaterial()),
      withFoliage(new MeshLambertMaterial()),
      withCarLamps(new MeshLambertMaterial()),
      withStreetLight(new MeshLambertMaterial()),
    ].map((material) => material.customProgramCacheKey());
    expect(new Set(keys).size).toBe(4);
  });
});
