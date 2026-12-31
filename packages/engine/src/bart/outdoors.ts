/**
 * The city as seen from below it: not at all, down in the hall, and as ever through the hole at
 * the top of the stairs. It also keeps the light of the lamps down there the same day and night.
 */

import type { DirectionalLight, HemisphereLight, Light, Object3D, PerspectiveCamera, Scene } from 'three'; // prettier-ignore

import { UNDERGROUND } from '../render/underground.js';
import type { WorldFrame } from '../runtime/world-layer.js';

import { PI } from './numbers.js'; // prettier-ignore

/** What is up there. Everything else is people, the player, or a part of the station. */
const OUTDOORS =
  /^(sf[-_]|airport-|car-|traffic|trash|sun-disc|sky-dome|celestial|clouds|stars|placed-|street-(life|signs|spray)|coast|water|way|sea|bay-|crossing|district|bridge|valencia|hills|missionbay|squares|greens|park|alamo|freeway|highway|outer-|far-|sight|civic|places|police|names|people-far)/;
const UNSEEN = 31;
const LOOK_FRAMES = 20;
/** From one end of the tunnels to the other, with something to spare. */
const FAR_M = 330;
const WARM = Object.freeze({ r: 1, g: 0.985, b: 0.96 });
/** What {@link Outdoors.level} comes to with the light set down there. */
export const LEVEL_BELOW = 0.87;

export interface Outdoors {
  /** Every frame while somebody is about, before anything is drawn. */
  step(frame: WorldFrame | null, isHidden: boolean): void;
  /** How bright a white wall is just now. */
  level(): number;
}

export function createOutdoors(scene: Scene): Outdoors {
  const unseen: Object3D[] = [];
  let isHidden = false;
  let frames = 0;
  let streetBefore: number | null = null;
  let farBefore: { readonly camera: PerspectiveCamera; readonly far: number } | null = null;

  const levelOf = (name: string): number => {
    const light = scene.getObjectByName(name) as Light | undefined;
    if (light === undefined) return 0;
    return (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * PI);
  };

  function show(): void {
    for (const thing of unseen) thing.layers.set(0);
    unseen.length = 0;
    isHidden = false;
    UNDERGROUND.is = false;
    const street = scene.getObjectByName('street-light') as Light | undefined;
    if (streetBefore !== null && street !== undefined) street.intensity = streetBefore;
    streetBefore = null;
    if (farBefore !== null && farBefore.camera.far === FAR_M) {
      farBefore.camera.far = farBefore.far;
      farBefore.camera.updateProjectionMatrix();
    }
    farBefore = null;
  }

  function hide(): void {
    for (const thing of scene.children) {
      if (!OUTDOORS.test(thing.name)) continue;
      thing.traverse((part) => {
        if (!part.layers.isEnabled(0)) return;
        part.layers.set(UNSEEN);
        unseen.push(part);
      });
    }
  }

  return {
    level: () => levelOf('sky-fill') + levelOf('street-light') + levelOf('sun') * 0.35,
    step(frame, shouldHide): void {
      if (frame === null || !shouldHide) {
        if (isHidden) show();
        return;
      }
      if (!isHidden) frames = 0;
      isHidden = true;
      UNDERGROUND.is = true;
      // What is fetched meanwhile hangs itself into the scene without asking.
      if (frames % LOOK_FRAMES === 0) hide();
      frames += 1;
      const sun = scene.getObjectByName('sun') as DirectionalLight | undefined;
      const sky = scene.getObjectByName('sky-fill') as HemisphereLight | undefined;
      const street = scene.getObjectByName('street-light') as Light | undefined;
      if (sky !== undefined) {
        sky.intensity = 2.5;
        sky.color.setRGB(WARM.r, WARM.g, WARM.b);
        sky.groundColor.setRGB(0.8, 0.77, 0.74);
      }
      if (sun !== undefined) {
        sun.intensity = 0.7;
        sun.color.setRGB(WARM.r, WARM.g, WARM.b);
      }
      if (street !== undefined) {
        streetBefore ??= street.intensity;
        street.intensity = 0;
      }
      const { camera } = frame;
      if (!frame.detached && camera.far !== FAR_M) {
        farBefore = { camera, far: camera.far };
        camera.far = FAR_M;
        camera.updateProjectionMatrix();
      }
    },
  };
}
