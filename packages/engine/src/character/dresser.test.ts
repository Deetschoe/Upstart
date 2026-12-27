import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { SkinnedMesh, type BufferAttribute, type Group, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';

import { dressCharacter } from './dresser.js';
import type { LoadedCharacter } from './loader.js';
import {
  BOTTOMS,
  DEFAULT_LOOK,
  EXTRAS,
  EYEWEAR,
  FACIAL_HAIR,
  HAIR_STYLES,
  HATS,
  strangerLook,
  TOPS,
  type CharacterLook,
} from './look.js';

/** The shipped file rather than a fixture: the clothes are cut to this skeleton and no other. */
const MODEL = fileURLToPath(
  new URL('../../../../public/models/character-male.glb', import.meta.url),
);

let character: LoadedCharacter;

beforeAll(async () => {
  const file = readFileSync(MODEL);
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene } = await new GLTFLoader().parseAsync(buffer, '');
  character = {
    root: scene,
    clips: new Map(),
    rig: {} as LoadedCharacter['rig'],
    heightM: 1.8,
    unrecognised: [],
  };
});

function drawn(root: Object3D): SkinnedMesh[] {
  const meshes: SkinnedMesh[] = [];
  root.traverse((node) => {
    if (node instanceof SkinnedMesh && node.visible) meshes.push(node);
  });
  return meshes;
}

/** What one player may cost, whatever they have chosen to wear. */
const MAX_TRIANGLES = 5000;

const noPictures = (): null => null;

/** Every option of every list at least once, over looks that vary everything else. */
function everyOption(): CharacterLook[] {
  const lists: readonly (readonly [keyof CharacterLook, readonly string[]])[] = [
    ['hair', HAIR_STYLES],
    ['facialHair', FACIAL_HAIR],
    ['hat', HATS],
    ['eyewear', EYEWEAR],
    ['extra', EXTRAS],
    ['top', TOPS],
    ['bottom', BOTTOMS],
  ];
  return lists.flatMap(([key, options]) =>
    options.map((option, index): CharacterLook => ({ ...strangerLook(index), [key]: option })),
  );
}

function withRoot(run: (root: Group) => void): void {
  run(character.root);
  // Everything dressCharacter hid must be back, or the next test starts from a ghost.
  expect(drawn(character.root).length).toBe(5);
}

describe('dressCharacter', () => {
  it('replaces the five drawn parts of the model with two, inside the triangle budget', () => {
    withRoot((root) => {
      expect(drawn(root)).toHaveLength(5);
      const dressed = dressCharacter(character, DEFAULT_LOOK, noPictures);
      expect(drawn(root)).toHaveLength(2);
      expect(dressed.triangles).toBeGreaterThan(3000);
      expect(dressed.triangles).toBeLessThan(5000);
      for (const look of everyOption()) {
        dressed.apply(look);
        expect(dressed.triangles).toBeLessThanOrEqual(MAX_TRIANGLES);
      }
      dressed.dispose();
    });
  });

  it('stays inside the budget wearing the heaviest of everything at once', () => {
    withRoot((root) => {
      const heaviest: CharacterLook = {
        ...DEFAULT_LOOK,
        hair: 'mohawk',
        hat: 'bucket',
        eyewear: 'shades',
        facialHair: 'beard',
        extra: 'backpack',
        top: 'vest',
        bottom: 'joggers',
      };
      const dressed = dressCharacter({ ...character, root }, heaviest, noPictures);
      // Head and clothes are built apart, so sweeping each against the heaviest of the other
      // reaches the worst case without trying every pairing of the two.
      const looks = [
        ...HAIR_STYLES.flatMap((hair) => HATS.map((hat) => ({ ...heaviest, hair, hat }))),
        ...FACIAL_HAIR.map((facialHair) => ({ ...heaviest, facialHair })),
        ...EYEWEAR.map((eyewear) => ({ ...heaviest, eyewear })),
        ...EXTRAS.map((extra) => ({ ...heaviest, extra })),
        ...TOPS.flatMap((top) => BOTTOMS.map((bottom) => ({ ...heaviest, top, bottom }))),
      ];
      const counts = looks.map((look) => {
        dressed.apply(look);
        return dressed.triangles;
      });
      expect(Math.max(...counts)).toBeLessThanOrEqual(MAX_TRIANGLES);
      dressed.dispose();
    });
  });

  it('draws one of a crowd in a single call and about half the triangles', () => {
    withRoot((root) => {
      const dressed = dressCharacter(character, DEFAULT_LOOK, noPictures, { crowd: true });
      expect(drawn(root)).toHaveLength(1);
      for (let seed = 0; seed < 100; seed++) {
        dressed.apply(strangerLook(seed));
        expect(dressed.triangles).toBeLessThan(3000);
      }
      dressed.dispose();
    });
  });

  it('ties every vertex fully to bones that exist, in every garment', () => {
    withRoot((root) => {
      const dressed = dressCharacter(character, DEFAULT_LOOK, noPictures);
      for (const look of everyOption()) {
        dressed.apply(look);
        for (const mesh of drawn(root)) {
          const weights = mesh.geometry.getAttribute('skinWeight') as BufferAttribute;
          const bones = mesh.geometry.getAttribute('skinIndex') as BufferAttribute;
          const positions = mesh.geometry.getAttribute('position') as BufferAttribute;
          let worst = 0;
          let highest = 0;
          let broken = 0;
          for (let index = 0; index < weights.count; index++) {
            let sum = 0;
            for (let slot = 0; slot < 4; slot++) {
              sum += weights.getComponent(index, slot);
              highest = Math.max(highest, bones.getComponent(index, slot));
              if (slot < 3 && !Number.isFinite(positions.getComponent(index, slot))) broken++;
            }
            worst = Math.max(worst, Math.abs(sum - 1));
          }
          expect(worst).toBeLessThan(0.01);
          expect(highest).toBeLessThan(mesh.skeleton.bones.length);
          expect(broken).toBe(0);
        }
      }
      dressed.dispose();
    });
  });

  it('reuses its buffers while a slider is dragged', () => {
    withRoot((root) => {
      const dressed = dressCharacter(character, DEFAULT_LOOK, noPictures);
      const [body] = drawn(root);
      const buffer = body?.geometry.getAttribute('position').array;
      dressed.apply({ ...DEFAULT_LOOK, jaw: 0.9, skin: '#5b3a26' });
      // The same array: dragging a slider must not allocate a new upload per event.
      expect(drawn(root)[0]?.geometry.getAttribute('position').array).toBe(buffer);
      dressed.dispose();
    });
  });

  it('fades and comes back solid, and lives through ten seconds of frames', () => {
    withRoot((root) => {
      const dressed = dressCharacter(character, DEFAULT_LOOK, noPictures);
      dressed.setOpacity(0.4);
      for (const mesh of drawn(root)) expect(mesh.material).toMatchObject({ transparent: true });
      dressed.setOpacity(1);
      for (const mesh of drawn(root)) expect(mesh.material).toMatchObject({ transparent: false });
      expect(() => {
        for (let frame = 0; frame < 600; frame++) dressed.update(1 / 60, 0.2, 0.1);
      }).not.toThrow();
      dressed.dispose();
    });
  });
});
