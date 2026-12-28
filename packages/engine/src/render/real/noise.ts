/**
 * One small picture of noise that every part of the realistic look reads: clouds, mist, tar, stucco.
 *
 * Made here and not downloaded: 256 by 256 pixels take a few milliseconds, and it tiles. A tap of it
 * costs a fraction of the same noise worked out from a hash, and it has mip levels, so whatever is
 * finer than a pixel goes grey by itself instead of crawling.
 */

import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three';

const SIZE = 256;

/** The same number for the same corner, 0 to 1. */
function chance(x: number, y: number, salt: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise that repeats after `cells`. */
function smooth(u: number, v: number, cells: number, salt: number): number {
  const x = u * cells;
  const y = v * cells;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number): number =>
    chance((x0 + i + cells) % cells, (y0 + j + cells) % cells, salt);
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * sx;
  const low = at(0, 1) + (at(1, 1) - at(0, 1)) * sx;
  return top + (low - top) * sy;
}

function layers(u: number, v: number, first: number, count: number, salt: number): number {
  let sum = 0;
  let whole = 0;
  for (let i = 0, cells = first, share = 1; i < count; i += 1, cells *= 2, share *= 0.55) {
    sum += share * smooth(u, v, cells, salt + i);
    whole += share;
  }
  return sum / whole;
}

/** Red: broad, in many layers. Green: fine. Blue: billows. Alpha: broad again, elsewhere. */
export function noisePixels(size = SIZE): Uint8Array {
  const pixels = new Uint8Array(size * size * 4);
  const byte = (value: number): number => Math.max(0, Math.min(255, Math.round(value * 255)));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const at = (y * size + x) * 4;
      let billow = 0;
      for (let i = 0, cells = 6, share = 0.5; i < 4; i += 1, cells *= 2, share *= 0.5) {
        billow += share * (1 - Math.abs(2 * smooth(u, v, cells, 40 + i) - 1));
      }
      pixels[at] = byte((layers(u, v, 4, 6, 1) - 0.5) * 1.7 + 0.5);
      pixels[at + 1] = byte(layers(u, v, 32, 3, 20));
      pixels[at + 2] = byte(billow);
      pixels[at + 3] = byte((layers(u, v, 3, 5, 60) - 0.5) * 1.7 + 0.5);
    }
  }
  return pixels;
}

export function createNoiseTexture(): DataTexture {
  const texture = new DataTexture(noisePixels(), SIZE, SIZE, RGBAFormat, UnsignedByteType);
  texture.name = 'real-noise';
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
