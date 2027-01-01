import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, PerspectiveCamera } from 'three'; // prettier-ignore
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { oneOfEach, showOnly } from '../render/warm-up.js';
import { CitySquare } from './sf-facing.js';
import { keepPacked, OPEN_MS, openPacked, shutPacked, stayOpen } from './sf-packed.js';

const CORNERS = 300;
/** Three numbers and one to fill up, as the file has them. */
const places = Int16Array.from({ length: CORNERS * 4 }, (_, i) =>
  i % 4 === 3 ? 0 : (i * 37) % 900,
);
const kinds = Uint8Array.from({ length: CORNERS * 4 }, (_, i) => (i >> 2) % 7);

beforeAll(() => Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]));
afterEach(() => vi.restoreAllMocks());

/** A mesh as the loader makes it, and the file it came in. */
function unpacked(): Mesh<BufferGeometry> {
  const geometry = new BufferGeometry();
  const beside = new InterleavedBuffer(places.slice(), 4);
  geometry.setAttribute('position', new InterleavedBufferAttribute(beside, 3, 0));
  geometry.setAttribute('surface', new BufferAttribute(kinds.slice(), 4));
  geometry.setIndex([...Array(CORNERS).keys()]);
  const mesh = new Mesh(geometry);

  const parts = [
    MeshoptEncoder.encodeGltfBuffer(new Uint8Array(places.buffer), CORNERS, 8, 'ATTRIBUTES'),
    MeshoptEncoder.encodeGltfBuffer(kinds, CORNERS, 4, 'ATTRIBUTES'),
  ];
  const body = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  const bufferViews = parts.map((part, n) => {
    body.set(part, at);
    const view = { buffer: 0, byteOffset: at, byteLength: part.length, byteStride: n === 0 ? 8 : 4, count: CORNERS, mode: 'ATTRIBUTES' }; // prettier-ignore
    at += part.length;
    return { extensions: { KHR_meshopt_compression: view } };
  });
  const file = {
    meshes: [{ primitives: [{ attributes: { POSITION: 0, _SURFACE: 1 } }] }],
    accessors: [{ bufferView: 0 }, { bufferView: 1 }],
    bufferViews,
  };
  keepPacked(mesh, file, body.buffer, () => 0);
  // As `unpackStream` does once all have been taken out.
  body.fill(0);
  return mesh;
}

const arrays = (geometry: BufferGeometry): readonly unknown[] => [
  (geometry.getAttribute('position') as InterleavedBufferAttribute).data.array,
  geometry.getAttribute('surface').array,
];

describe('the corners of a square far off', () => {
  it('are gone while it is shut, and the same as ever once it is open', () => {
    const { geometry } = unpacked();
    shutPacked(geometry);
    expect(arrays(geometry)).toEqual([new Int16Array(0), new Uint8Array(0)]);
    expect(geometry.getIndex()?.count).toBe(CORNERS);
    openPacked(geometry);
    expect(arrays(geometry)).toEqual([places, kinds]);
  });

  it('are taken back from the graphics card, whichever shape was drawn', () => {
    const { geometry } = unpacked();
    const drawn = new BufferGeometry().setAttribute('position', geometry.getAttribute('position'));
    const freed: string[] = [];
    // Three frees what a shape has at that moment.
    drawn.addEventListener('dispose', () => freed.push(...Object.keys(drawn.attributes)));
    geometry.addEventListener('dispose', () => freed.push(...Object.keys(geometry.attributes)));
    shutPacked(geometry, drawn);
    expect(freed).toEqual(['position', 'position', 'surface']);
  });

  it('leave nothing empty on the graphics card, should they be drawn while shut', () => {
    const { geometry } = unpacked();
    shutPacked(geometry);
    const bytes: number[] = [];
    geometry.addEventListener('dispose', () => {
      bytes.push(geometry.getAttribute('surface').array.byteLength);
    });
    openPacked(geometry);
    expect(bytes).toEqual([0]);
    openPacked(geometry);
    expect(bytes).toHaveLength(1);
  });

  it('are there when the warm-up draws the square', () => {
    const mesh = unpacked();
    shutPacked(mesh.geometry);
    const root = new Group().add(mesh);
    const restore = showOnly(root, oneOfEach(root));
    expect(arrays(mesh.geometry)).toEqual([places, kinds]);
    restore();
  });

  it('stay for a while after they were used', () => {
    const { geometry } = unpacked();
    openPacked(geometry, 1000);
    shutPacked(geometry, null, 1000 + OPEN_MS - 1);
    expect(arrays(geometry)).toEqual([places, kinds]);
    shutPacked(geometry, null, 1000 + OPEN_MS);
    expect(geometry.getAttribute('surface').array).toHaveLength(0);
  });

  it('stay for good where somebody reads them, and in a shape that came otherwise', () => {
    const { geometry } = unpacked();
    shutPacked(geometry);
    stayOpen(geometry);
    shutPacked(geometry);
    expect(arrays(geometry)).toEqual([places, kinds]);

    const other = new BufferGeometry().setAttribute('position', new BufferAttribute(places, 4));
    shutPacked(other);
    expect(other.getAttribute('position').array).toBe(places);
  });

  it('come back in the frame the square is close in, and go when it has been left', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(50_000);
    const close = unpacked();
    const far = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3))); // prettier-ignore
    const square = new CitySquare();
    square.addLevel(close, 0);
    square.addLevel(far, 5000);
    square.updateMatrixWorld(true);
    square.settle([close, far], close);
    const whole = close.geometry;
    const camera = new PerspectiveCamera();
    const lookFrom = (z: number): void => {
      camera.position.set(0, 0, z);
      camera.updateMatrixWorld(true);
      square.update(camera);
    };
    square.rest();
    lookFrom(9000);
    expect(whole.getAttribute('surface').array).toHaveLength(0);
    lookFrom(100);
    expect(arrays(whole)).toEqual([places, kinds]);
    // Only this one was ever drawn, so it is what the graphics card's corners are freed by.
    const drawn = close.geometry;
    const freed: string[] = [];
    drawn.addEventListener('dispose', () => freed.push(...Object.keys(drawn.attributes)));
    expect(drawn).not.toBe(whole);
    lookFrom(9000);
    expect(arrays(whole)).toEqual([places, kinds]);
    clock.mockReturnValue(50_000 + OPEN_MS);
    lookFrom(9000);
    expect(whole.getAttribute('surface').array).toHaveLength(0);
    expect(close.geometry).toBe(whole);
    expect(freed).toEqual(['position', 'surface']);
  });
});
