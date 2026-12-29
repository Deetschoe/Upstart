import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { marksInShot, PHOTO_MARKS, type PhotoMark } from './photo-marks.js';
import { SF_LANDMARKS } from './sf-landmarks.js';

const WHOLE = { left: -1, right: 1, bottom: -1, top: 1 };
const TOWER: PhotoMark = { name: 'Tower', x: 0, z: -400, heightM: 200, reachM: 20 };

function cameraAt(x: number, z: number, look: PhotoMark, zoom = 1): PerspectiveCamera {
  const camera = new PerspectiveCamera(60, 1.5, 0.5, 9000);
  camera.zoom = zoom;
  camera.position.set(x, 2, z);
  camera.lookAt(look.x, look.heightM / 2, look.z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}
const namesOf = (
  camera: PerspectiveCamera,
  groundAt: (x: number, z: number) => number = () => 0,
  frame = WHOLE,
): readonly string[] =>
  marksInShot({ camera, frame, groundAt, marks: [TOWER] }).map(({ name }) => name);

describe('what is in the picture', () => {
  it('knows every landmark there is, at the height it was built', () => {
    // The bridge is laid by numbers of its own and held against them in `bridge/bridge-plan.test.ts`.
    const stood = PHOTO_MARKS.filter(({ name }) => name !== 'Golden Gate Bridge');
    expect(PHOTO_MARKS.length - stood.length).toBe(1);
    expect(stood.map(({ name }) => name).sort()).toEqual(
      SF_LANDMARKS.map(({ name }) => name).sort(),
    );
    for (const { name, x, z, heightM } of stood) {
      const built = SF_LANDMARKS.find((one) => one.name === name);
      expect(built?.heightM).toBe(heightM);
      expect(Math.hypot((built?.x ?? 0) - x, (built?.z ?? 0) - z)).toBeLessThan(60);
    }
  });

  it('sees a tower it is pointed at and not one behind its back', () => {
    expect(namesOf(cameraAt(0, 0, TOWER))).toEqual(['Tower']);
    expect(namesOf(cameraAt(0, 0, { ...TOWER, z: 400 }))).toEqual([]);
  });

  it('wants it inside the viewfinder, which is less than the window', () => {
    const camera = cameraAt(0, 0, TOWER);
    expect(namesOf(camera, () => 0, { ...WHOLE, left: 0.2 })).toEqual([]);
  });

  it('does not count what is a speck, until it is zoomed in on', () => {
    expect(namesOf(cameraAt(0, 4000, TOWER))).toEqual([]);
    expect(namesOf(cameraAt(0, 4000, TOWER, 4))).toEqual(['Tower']);
  });

  it('is not fooled by a house in front of it, nor by its own roof', () => {
    const camera = cameraAt(0, 0, TOWER);
    expect(namesOf(camera, (_, z) => (z < -60 && z > -80 ? 60 : 0))).toEqual([]);
    expect(namesOf(camera, (x, z) => (Math.hypot(x, z + 400) < 20 ? 200 : 0))).toEqual(['Tower']);
  });
});
