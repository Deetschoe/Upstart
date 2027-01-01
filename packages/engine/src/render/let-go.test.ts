import { BatchedMesh, BufferAttribute, BufferGeometry, CanvasTexture, InterleavedBuffer, InterleavedBufferAttribute, Sphere } from 'three'; // prettier-ignore
import { describe, expect, it } from 'vitest';

import { forgetBatch, forgetOnceSent, forgetPainting } from './let-go.js';

/** What three calls once the card has the numbers. */
const send = (held: { onUploadCallback: () => void }): void => {
  held.onUploadCallback();
};

function shape(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  geometry.setAttribute('color', new BufferAttribute(new Uint8Array(12), 4, true));
  return geometry;
}

describe('forgetOnceSent', () => {
  it('lets go of the numbers when they were sent, not before, and keeps their count', () => {
    const geometry = shape();
    const color = geometry.getAttribute('color') as BufferAttribute;
    forgetOnceSent(geometry, undefined, true);
    expect(color.array).toHaveLength(12);
    send(color);
    expect(color.array).toHaveLength(0);
    expect(color.array).toBeInstanceOf(Uint8Array);
    expect(color.count).toBe(3);
  });

  it('keeps what is still asked for', () => {
    const geometry = shape();
    const position = geometry.getAttribute('position') as BufferAttribute;
    forgetOnceSent(geometry, undefined, true);
    send(position);
    expect(position.array).toHaveLength(9);
  });

  it('lets go of numbers that two attributes share', () => {
    const geometry = shape();
    const both = new InterleavedBuffer(new Int16Array(12), 4);
    geometry.setAttribute('normal', new InterleavedBufferAttribute(both, 3, 0));
    forgetOnceSent(geometry, undefined, true);
    send(both);
    expect(both.array).toHaveLength(0);
  });

  it('leaves a neighbour in the same piece of memory as it is', () => {
    const memory = new ArrayBuffer(48);
    const geometry = new BufferGeometry();
    const position = new BufferAttribute(new Float32Array(memory, 0, 9), 3);
    const color = new BufferAttribute(new Uint8Array(memory, 36, 12), 4, true);
    geometry.setAttribute('position', position);
    geometry.setAttribute('color', color);
    forgetOnceSent(geometry, undefined, true);
    send(color);
    expect(color.array).toHaveLength(0);
    expect(position.array).toHaveLength(9);
  });

  it('leaves everything alone on a computer', () => {
    const geometry = shape();
    const color = geometry.getAttribute('color') as BufferAttribute;
    forgetOnceSent(geometry, undefined, false);
    send(color);
    expect(color.array).toHaveLength(12);
  });
});

describe('forgetBatch', () => {
  const batch = (): BatchedMesh => {
    const mesh = new BatchedMesh(1, 6, 6);
    for (const x of [1, 5]) {
      const one = new BufferGeometry();
      one.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, x, 0, 0, 0, x, 0]), 3)); // prettier-ignore
      one.setIndex([0, 1, 2]);
      mesh.addGeometry(one);
    }
    return mesh;
  };

  it('lets go of everything and still knows how large each shape is', () => {
    const mesh = batch();
    const whole = [0, 1].map((id) => batch().getBoundingSphereAt(id, new Sphere()));
    forgetBatch(mesh, true);
    const position = mesh.geometry.getAttribute('position') as BufferAttribute;
    const index = mesh.geometry.getIndex();
    send(position);
    if (index !== null) send(index);
    expect(position.array).toHaveLength(0);
    expect(index?.array).toHaveLength(0);
    expect(index?.count).toBe(6);
    expect([0, 1].map((id) => mesh.getBoundingSphereAt(id, new Sphere()))).toEqual(whole);
  });

  it('leaves it on a computer', () => {
    const mesh = batch();
    forgetBatch(mesh, false);
    const position = mesh.geometry.getAttribute('position') as BufferAttribute;
    send(position);
    expect(position.array).toHaveLength(18);
  });
});

describe('forgetPainting', () => {
  it('empties the canvas after the picture went to the card, once', () => {
    const canvas = { width: 512, height: 256 };
    const texture = new CanvasTexture(canvas as unknown as HTMLCanvasElement);
    forgetPainting(texture, true);
    expect(canvas.width).toBe(512);
    texture.onUpdate?.(texture);
    expect(canvas).toEqual({ width: 0, height: 0 });
    expect(texture.onUpdate).toBeNull();
  });

  it('leaves it on a computer', () => {
    const texture = new CanvasTexture({ width: 8, height: 8 } as unknown as HTMLCanvasElement);
    forgetPainting(texture, false);
    expect(texture.onUpdate).toBeNull();
  });
});
