/**
 * Memory that is held twice: once for the graphics card, and once for a processor that is done
 * with it. Three keeps the second one so that it could send it again after the browser has taken
 * the picture away. On a phone the game starts over then (see `src/lost-picture.ts`), so it is let go.
 */

import { InterleavedBufferAttribute, Sphere, type BatchedMesh, type BufferGeometry, type CanvasTexture, type TypedArray } from 'three'; // prettier-ignore

import { deviceProfile } from './device-profile.js';
import { giveBack } from './give-back.js';

interface Sent {
  array: TypedArray;
  onUpload(done: () => void): unknown;
}

/** Of the same kind, because what a shader is made for is told by it. */
const emptied = (array: TypedArray): TypedArray =>
  new (array.constructor as new (length: number) => TypedArray)(0);

/**
 * Lets go of the corners of a shape as soon as the card has them, but for what is still asked for.
 * The shape must stay as it is, and once disposed it cannot be drawn again.
 */
export function forgetOnceSent(
  geometry: BufferGeometry,
  keep: readonly string[] = ['position'],
  isWanted = deviceProfile().forgets,
): void {
  if (!isWanted) return;
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (keep.includes(name)) continue;
    emptyOnceSent(attribute instanceof InterleavedBufferAttribute ? attribute.data : attribute);
  }
}

function emptyOnceSent(held: Sent): void {
  held.onUpload(() => {
    const { array } = held;
    held.array = emptied(array);
    // Shapes out of one file can lie side by side in one piece of memory.
    if (array.byteLength === array.buffer.byteLength) giveBack(array.buffer);
  });
}

/**
 * The same for many shapes in one draw, all of it: nothing may be added to them afterwards, and
 * no ray be sent at them.
 */
export function forgetBatch(
  mesh: Pick<BatchedMesh, 'geometry' | 'getBoundingSphereAt'>,
  isWanted = deviceProfile().forgets,
): void {
  if (!isWanted) return;
  // Three works out how large a shape is when it is first shown, from the corners.
  const sphere = new Sphere();
  for (let id = 0; mesh.getBoundingSphereAt(id, sphere) !== null; id += 1);
  forgetOnceSent(mesh.geometry, [], isWanted);
  const index = mesh.geometry.getIndex();
  if (index !== null) emptyOnceSent(index);
}

/** The same for a canvas that is painted once, ahead of the first time it is seen. */
export function forgetPainting(texture: CanvasTexture, isWanted = deviceProfile().forgets): void {
  if (!isWanted) return;
  texture.onUpdate = () => {
    const canvas = texture.image as { width: number; height: number };
    canvas.width = canvas.height = 0;
    texture.onUpdate = null;
  };
}
