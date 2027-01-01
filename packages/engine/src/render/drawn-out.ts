import type { WebGLRenderer } from 'three';

const PIXEL = new Uint8Array(4);

/**
 * Waits for what has just been drawn, for a copy of the canvas to have it. Safari now and then
 * copies an empty canvas otherwise: 4 portraits of 270 in the creator. Reading a pixel is the
 * one way to wait that no browser skips. It holds the frame up, so only before a copy.
 */
export function drawnOut(renderer: Pick<WebGLRenderer, 'getContext'>): void {
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PIXEL);
}
