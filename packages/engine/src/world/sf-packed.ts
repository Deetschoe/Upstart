/**
 * The true copies of the squares that are far off, as they came: packed, a quarter of their size.
 *
 * All of the model is downloaded at once, and a phone has no room for the corners of a hundred and
 * fifty squares of which it draws nine. Unpacking one takes a millisecond or two, so it is done
 * in the frame that needs it, and a square that was left is taken back from the graphics card.
 * The lists of triangles stay: houses have been taken out of them by then.
 */
import { InterleavedBufferAttribute, Mesh, type BufferGeometry, type Object3D, type TypedArray } from 'three'; // prettier-ignore
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

import { giveBack } from '../render/give-back.js';

/** Packed again no sooner than this after the last use, as a mirror may look from elsewhere. */
export const OPEN_MS = 2000;

interface View {
  readonly buffer: number;
  readonly byteOffset?: number;
  readonly byteLength: number;
  readonly byteStride: number;
  readonly count: number;
  readonly mode: string;
  readonly filter?: string;
}

/** What of a glTF file is looked at here. */
export interface PackedFile {
  readonly meshes?: readonly {
    readonly primitives: readonly { readonly attributes: Readonly<Record<string, number>> }[];
  }[];
  readonly accessors?: readonly { readonly bufferView?: number }[];
  readonly bufferViews?: readonly {
    readonly extensions?: Readonly<Record<string, View | undefined>>;
  }[];
}

interface Column {
  readonly name: string;
  readonly view: View;
  readonly bytes: Uint8Array;
}

interface Packed {
  readonly columns: readonly Column[];
  isShut: boolean;
  usedMs: number;
}

const known = new WeakMap<BufferGeometry, Packed>();

/** As the game calls it, see `unpackStream`. */
const nameOf = (name: string): string => name.toLowerCase().replace(/^_|_0$/g, '');

function heldBy(geometry: BufferGeometry, name: string): { array: TypedArray } | null {
  if (!geometry.hasAttribute(name)) return null;
  const attribute = geometry.getAttribute(name);
  return attribute instanceof InterleavedBufferAttribute ? attribute.data : attribute;
}

function columnsOf(file: PackedFile, mesh: number, body: ArrayBuffer): readonly Column[] | null {
  const columns: Column[] = [];
  for (const [name, at] of Object.entries(file.meshes?.[mesh]?.primitives[0]?.attributes ?? {})) {
    const { extensions } = file.bufferViews?.[file.accessors?.[at]?.bufferView ?? -1] ?? {};
    const view = extensions?.['KHR_meshopt_compression'] ?? extensions?.['EXT_meshopt_compression'];
    if (view?.buffer !== 0) return null;
    const from = view.byteOffset ?? 0;
    // A copy, because the whole file is let go of.
    const bytes = new Uint8Array(body.slice(from, from + view.byteLength));
    columns.push({ name: nameOf(name), view, bytes });
  }
  return columns.length === 0 ? null : columns;
}

/**
 * Takes from a file what is needed to unpack its meshes again.
 *
 * @param numberOf Which of the file's meshes one is, or undefined for one to leave alone.
 */
export function keepPacked(
  scene: Object3D,
  file: PackedFile,
  body: ArrayBuffer,
  numberOf: (mesh: Mesh) => number | undefined,
): void {
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const number = numberOf(node);
    const columns = number === undefined ? null : columnsOf(file, number, body);
    if (columns === null) return;
    known.set(node.geometry as BufferGeometry, { columns, isShut: false, usedMs: -Infinity });
  });
}

/** For a square that somebody reads at any time: from here on it stays as it is. */
export function stayOpen(geometry: BufferGeometry): void {
  openPacked(geometry);
  known.delete(geometry);
}

/**
 * Lets go of the corners, here and on the graphics card, unless they were used just now.
 *
 * @param drawn What shares them and may have been drawn in its place. Three knows the corners by
 * it alone then, so it must be kept until this has been done.
 * @returns Whether it is done, or there is nothing to do: false for a shape used just now.
 */
export function shutPacked(
  geometry: BufferGeometry,
  drawn: BufferGeometry | null = null,
  nowMs = performance.now(),
): boolean {
  const packed = known.get(geometry);
  if (packed === undefined || packed.isShut) return true;
  if (nowMs - packed.usedMs < OPEN_MS) return false;
  packed.isShut = true;
  // Three frees the corners of a shape it has drawn itself, and those it still has by then.
  drawn?.dispose();
  geometry.dispose();
  for (const { name } of packed.columns) {
    const held = heldBy(geometry, name);
    if (held === null) continue;
    const { array } = held;
    held.array = new (array.constructor as new (length: number) => TypedArray)(0);
    if (array.byteLength === array.buffer.byteLength) giveBack(array.buffer);
  }
  return true;
}

/** To be called before every use: has the corners there again, if they were not. */
export function openPacked(geometry: BufferGeometry, nowMs = performance.now()): void {
  const packed = known.get(geometry);
  if (packed === undefined) return;
  packed.usedMs = nowMs;
  if (!packed.isShut) return;
  packed.isShut = false;
  // Had it been drawn while it was shut, three would hold on to corners of no bytes for good.
  geometry.dispose();
  for (const { name, view, bytes } of packed.columns) {
    const held = heldBy(geometry, name);
    if (held === null) continue;
    const { count, byteStride, mode, filter } = view;
    const room = new Uint8Array(count * byteStride);
    MeshoptDecoder.decodeGltfBuffer(room, count, byteStride, bytes, mode, filter);
    held.array = new (held.array.constructor as new (bytes: ArrayBuffer) => TypedArray)(
      room.buffer,
    );
  }
}
