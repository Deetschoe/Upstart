/**
 * From a packed city to squares that can stand in the scene: `city.bin`, and the squares round it
 * that `outer/` fetches one at a time.
 */
import { Mesh, MeshLambertMaterial, Object3D, type BufferGeometry, type Material } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { deviceProfile } from '../render/device-profile.js';
import { giveBack } from '../render/give-back.js';
import { forgetOnceSent } from '../render/let-go.js';
import { withSfDetail, type SfAway } from '../render/sf-shader.js';
import { isAskedFor } from './sf-asked.js';
import { CitySquare } from './sf-facing.js';
import { keepPacked, stayOpen, type PackedFile } from './sf-packed.js';
import { SF_PARTS, sortByPart } from './sf-parts.js';

/**
 * How far off the middle of a square is when each of its copies takes over, engine metres: the
 * true one, then those of `SF_LODS`. The nearest house in it is then 430 m away, or 1150 m, and
 * what the copy leaves out is about two pixels wide.
 */
export const AWAY_M: readonly number[] = Object.freeze([0, 780, 1500]);
/** How much closer it must come before the true one is back, so that pacing does not flicker. */
export const FAR_SLACK = 0.06;
/** What each of them is drawn as. */
const COPY_FOR: readonly SfAway[] = Object.freeze(['close', 'middle', 'far']);
/** Which copy a mesh is, which its name ends in. See `scripts/optimise-sf.mjs`. */
export const levelOf = (name: string): number => Number(/-(\d+)$/.exec(name)?.[1] ?? 0);
/** Whether it is the copy that `sf-skyline.ts` draws together with those round it. */
export const isFarthest = ({ name }: { readonly name: string }): boolean =>
  levelOf(name) === AWAY_M.length - 1;

/** From how far off it is drawn on this device. */
export function awayOf(name: string): number {
  const level = levelOf(name);
  const { farCopyM } = deviceProfile();
  return level === AWAY_M.length - 1 && farCopyM !== null ? farCopyM : (AWAY_M[level] ?? 0);
}

interface Opened {
  readonly body?: ArrayBuffer;
}

interface Listed {
  readonly nodes?: { readonly name?: string; readonly mesh?: number; children?: number[] }[];
  readonly meshes?: { readonly name?: string }[];
}

/** Takes the copies in between out of the list of a file, so that they are never unpacked. */
export function withoutMiddle({ nodes = [], meshes = [] }: Listed): void {
  for (const node of nodes) {
    if (node.children === undefined) continue;
    node.children = node.children.filter((child) => {
      const { name, mesh } = nodes[child] ?? {};
      return mesh === undefined || levelOf(name ?? meshes[mesh]?.name ?? '') !== 1;
    });
  }
}

/**
 * @param keeps Whether a true copy may be packed again when it is far off. See `sf-packed.ts`.
 * @returns What `scripts/sf-pack.mjs` put in: a node a square, with a mesh for each copy.
 */
export function unpackCity(packed: ArrayBuffer, keeps = false): Promise<Object3D> {
  // Two functions, so that nothing holds on to the packed one while the other is worked on.
  return unpackStream(
    new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')),
    keeps,
  );
}

async function unpackStream(
  unpacked: ReadableStream<Uint8Array>,
  keeps: boolean,
): Promise<Object3D> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (deviceProfile().farCopyM !== null) {
    loader.register(({ json }) => {
      withoutMiddle(json as Listed);
      return { name: 'without-middle' };
    });
  }
  const file = await new Response(unpacked).arrayBuffer();
  const gltf = await loader.parseAsync(file, '');
  giveBack(file);
  // The loader's own copy of what is in it. Every shape has been written out of that by now.
  const { extensions, associations, json } = gltf.parser;
  const { body } = (extensions as Partial<Record<string, Opened>>)['KHR_binary_glTF'] ?? {};
  if (keeps && body !== undefined) {
    keepPacked(gltf.scene, json as PackedFile, body, (mesh) =>
      levelOf(mesh.name) === 0 ? associations.get(mesh)?.meshes : undefined,
    );
  }
  giveBack(body);
  gltf.scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const geometry = node.geometry as BufferGeometry;
    // glTF writes what is not its own with an underscore, and three keeps it.
    for (const name of ['surface', 'facade']) {
      if (!geometry.hasAttribute(`_${name}`)) continue;
      geometry.setAttribute(name, geometry.getAttribute(`_${name}`));
      geometry.deleteAttribute(`_${name}`);
    }
  });
  return gltf.scene;
}

/** Each square of the file as one object that picks its own copy by how far off the camera is. */
export function inSquares(file: Object3D): Object3D {
  const root = new Object3D();
  for (const square of [...file.children]) {
    const lod = new CitySquare();
    lod.name = square.name;
    lod.position.copy(square.position);
    lod.scale.copy(square.scale);
    for (const mesh of [...square.children]) {
      if (mesh instanceof Mesh) {
        lod.addLevel(mesh, awayOf(mesh.name), FAR_SLACK);
      }
    }
    root.add(lod);
  }
  return root;
}

export function disposeOf(root: Object3D): void {
  root.removeFromParent();
  root.traverse((node) => {
    if (node instanceof CitySquare) {
      node.dispose();
    } else if (node instanceof Mesh) {
      node.geometry.dispose();
    }
  });
}

/**
 * The materials the city is drawn with.
 *
 * One Lambert material for each of the {@link SF_PARTS}, with the colours in the vertices:
 * `CLAUDE.md` rules out PBR, and the windows and lane markings are drawn inside it. See `paintLayer` and {@link withSfDetail}.
 * They are owned by the city and disposed with it, and deliberately *not* taken from the shared
 * `MaterialRegistry`, whose few keys are budgeted for the streamed Mission.
 */
export function cityMaterials(): Material[] {
  return SF_PARTS.map((part) =>
    withSfDetail(new MeshLambertMaterial({ vertexColors: true }), part),
  );
}

/** Puts them on every mesh, and frees whatever the file had on them. */
export function restyle(root: Object3D, flat: Material[]): void {
  const spent = new Set<Material>();
  root.traverse((node) => {
    // Nothing here ever moves.
    node.updateMatrix();
    node.matrixAutoUpdate = false;
    if (!(node instanceof Mesh)) {
      return;
    }
    for (const material of [node.material].flat()) {
      spent.add(material);
    }
    node.material = flat;
    sortByPart(node.geometry, COPY_FOR[levelOf(node.name)]);
    // Exactly one realtime shadow caster is budgeted for the whole game and it is the player.
    node.castShadow = false;
    node.receiveShadow = true;
  });
  for (const material of spent) {
    material.dispose();
  }
}

/** A phone lets go of what its graphics card has, but for squares that somebody asks about later. */
export function forgetSquare(mesh: Mesh): void {
  if (!deviceProfile().forgets) return;
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox?.clone().applyMatrix4(mesh.matrixWorld);
  if (box !== undefined && !isAskedFor(box)) forgetOnceSent(mesh.geometry);
  else stayOpen(mesh.geometry);
}
