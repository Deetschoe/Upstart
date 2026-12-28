/**
 * The ground of the whole city at once, model and all, for the bakes that go on from it and for the
 * tests. The game never holds more than a few squares of it: see `height-tiles.ts`.
 */
import type { SfGround } from '../world/sf-ground.js';
import { decodeSfGround } from '../world/sf-ground.js';
import type { OuterIndex } from './city.js';
import { createHeightTiles, type HeightTiles } from './height-tiles.js';

/** @param read The bytes of a file in `content/sf/outer/`. */
export async function wholeGround(
  model: SfGround,
  read: (name: string) => ArrayBuffer | Promise<ArrayBuffer>,
): Promise<HeightTiles> {
  const index = JSON.parse(new TextDecoder().decode(await read('index.json'))) as OuterIndex;
  const packed = new Blob([await read('coarse.bin')]).stream();
  const heights = new Int16Array(
    await new Response(packed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  );
  const names = Object.keys(index.squares);
  const tiles = createHeightTiles(model, { ...index.coarse, heights }, names.length);
  for (const name of names) tiles.put(name, await decodeSfGround(await read(`${name}.ground`)));
  return tiles;
}
