/**
 * Cuts the city of `content/sf/city.bin` into pieces a phone can start with.
 *
 * That file is 26 MB, and a phone that has just opened the page needs under a quarter of it: every
 * square as it looks from afar, and from close by only the few round the player. So there is one
 * file to start from, and one for each square that `world/sf-close.ts` fetches as somebody comes
 * near. A phone leaves out the copies in between anyway (`farCopyM` in `render/device-profile.ts`).
 *
 * Nothing is measured, thinned or rounded again: the packed corners are taken over byte for byte, and
 * only the list of triangles, which all squares share in the big file, is packed anew. The pieces
 * are made by `build-static.mjs` from the city it publishes, so they cannot fall behind it, and they
 * are not in git. A server without them is no trouble: the phone then takes `city.bin`.
 *
 *   node scripts/sf-phone-city.mjs FOLDER     writes them somewhere, to look at or to try
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

/** Of a phone's first download. `PHONE_CITY_URL` in `world/sf-files.ts` names it too. */
export const START = 'start.bin';
/**
 * Complete in the first download: the houses round Alamo Square take the place of the model's, which
 * is done once, behind the loading screen (`alamo/victorians.ts`). `world/sf-phone-city.test.ts` compares
 * them with what they are in the whole city.
 */
export const WHOLE = ['-4_0', '-4_1', '-3_-1', '-3_0', '-3_1', '-2_0'];

const PACKING = 'KHR_meshopt_compression';
const CLOSE = 0;
const FAR = 2;
/** A GLB: header, then a length and a kind in front of either part. */
const [HEAD, PART] = [12, 8];
const [GLTF, JSON_PART, BIN_PART] = [0x46546c67, 0x4e4f534a, 0x004e4942];

const padded = (length) => (length + 3) & ~3;

function read(packed) {
  const file = gunzipSync(packed);
  const end = HEAD + PART + file.readUInt32LE(HEAD);
  return { json: JSON.parse(file.toString('utf8', HEAD + PART, end)), body: file.subarray(end + PART) }; // prettier-ignore
}

/** The list of triangles of every mesh, out of the one the file has. */
function corners({ json, body }) {
  const lists = new Map();
  return (at) => {
    const { bufferView, byteOffset = 0, count, componentType } = json.accessors[at];
    const view = json.bufferViews[bufferView].extensions[PACKING];
    if (view.byteStride !== 2 || componentType !== 5123) throw new Error('Corners of two bytes.');
    let list = lists.get(bufferView);
    if (list === undefined) {
      list = new Uint8Array(view.count * view.byteStride);
      const bytes = body.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
      MeshoptDecoder.decodeGltfBuffer(list, view.count, view.byteStride, bytes, view.mode);
      lists.set(bufferView, list);
    }
    return list.subarray(byteOffset, byteOffset + count * 2);
  };
}

/** A city of some squares, each with some of its copies. */
function pieceOf({ json, body }, cornersOf, chosen) {
  const views = [];
  const accessors = [];
  const meshes = [];
  const nodes = [];
  const parts = [];
  let packedLength = 0;
  let openLength = 0;
  const put = (bytes, { mode, byteStride, count, filter }, view) => {
    views.push({
      ...view,
      buffer: 1,
      byteOffset: openLength,
      byteLength: count * byteStride,
      extensions: {
        [PACKING]: {
          buffer: 0,
          byteOffset: packedLength,
          byteLength: bytes.length,
          mode,
          byteStride,
          count,
          filter,
        },
      },
    });
    parts.push(bytes, Buffer.alloc(padded(bytes.length) - bytes.length));
    packedLength += padded(bytes.length);
    openLength += padded(count * byteStride);
    return views.length - 1;
  };
  const attribute = (at) => {
    const { bufferView, ...accessor } = json.accessors[at];
    const view = json.bufferViews[bufferView];
    const packing = view.extensions[PACKING];
    const from = packing.byteOffset ?? 0;
    const bytes = body.subarray(from, from + packing.byteLength);
    accessors.push({ ...accessor, bufferView: put(bytes, packing, view) });
    return accessors.length - 1;
  };
  const indices = (at) => {
    const accessor = json.accessors[at];
    const { bufferView, count } = accessor;
    const bytes = MeshoptEncoder.encodeGltfBuffer(cornersOf(at), count, 2, 'TRIANGLES', 1);
    const packing = { mode: 'TRIANGLES', byteStride: 2, count };
    const { target } = json.bufferViews[bufferView];
    accessors.push({
      ...accessor,
      byteOffset: 0,
      bufferView: put(Buffer.from(bytes), packing, { target }),
    });
    return accessors.length - 1;
  };
  const squares = chosen.map(({ node, copies }) => {
    const children = copies.map((copy) => {
      const mesh = json.meshes[copy.mesh];
      meshes.push({
        ...mesh,
        primitives: mesh.primitives.map((primitive) => ({
          ...primitive,
          attributes: Object.fromEntries(
            Object.entries(primitive.attributes).map(([name, at]) => [name, attribute(at)]),
          ),
          indices: indices(primitive.indices),
        })),
      });
      nodes.push({ ...copy, mesh: meshes.length - 1 });
      return nodes.length - 1;
    });
    nodes.push({ ...node, children });
    return nodes.length - 1;
  });
  const made = {
    ...json,
    scenes: [{ ...json.scenes[0], nodes: squares }],
    nodes,
    meshes,
    accessors,
    bufferViews: views,
    buffers: [
      { byteLength: packedLength },
      { byteLength: openLength, extensions: { [PACKING]: { fallback: true } } },
    ],
  };
  const text = Buffer.from(JSON.stringify(made));
  const head = Buffer.alloc(HEAD + PART);
  const between = Buffer.alloc(PART);
  const long = padded(text.length);
  head.writeUInt32LE(GLTF, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(HEAD + 2 * PART + long + packedLength, 8);
  head.writeUInt32LE(long, HEAD);
  head.writeUInt32LE(JSON_PART, HEAD + 4);
  between.writeUInt32LE(packedLength, 0);
  between.writeUInt32LE(BIN_PART, 4);
  const file = [head, text, Buffer.alloc(long - text.length, ' '), between, ...parts];
  return gzipSync(Buffer.concat(file), { level: 9 });
}

/**
 * @param packed `content/sf/city.bin`.
 * @returns The files by name: {@link START}, and `COL_ROW.bin` for every square that is not whole in it.
 */
export function phoneCity(packed) {
  const city = read(packed);
  const { nodes, scenes } = city.json;
  const cornersOf = corners(city);
  const squares = scenes[0].nodes.map((at) => {
    const node = nodes[at];
    const copies = new Map(
      node.children.map((child) => [Number(nodes[child].name.at(-1)), nodes[child]]),
    );
    return { name: node.name.replace(/^sf-/, ''), node, copies };
  });
  const isWhole = ({ name, copies }) => WHOLE.includes(name) || !copies.has(FAR);
  const pieces = new Map();
  pieces.set(
    START,
    pieceOf(
      city,
      cornersOf,
      squares.map((square) => ({
        node: square.node,
        copies: (isWhole(square) ? [CLOSE, FAR] : [FAR]).flatMap(
          (level) => square.copies.get(level) ?? [],
        ),
      })),
    ),
  );
  for (const square of squares) {
    const close = square.copies.get(CLOSE);
    if (isWhole(square) || close === undefined) continue;
    pieces.set(`${square.name}.bin`, pieceOf(city, cornersOf, [{ node: square.node, copies: [close] }])); // prettier-ignore
  }
  return pieces;
}

/** Writes them into a folder. @returns How many bytes each has. */
export async function writePhoneCity(packed, folder) {
  await mkdir(folder, { recursive: true });
  const sizes = new Map();
  for (const [name, bytes] of phoneCity(packed)) {
    await writeFile(join(folder, name), bytes);
    sizes.set(name, bytes.length);
  }
  return sizes;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [folder] = process.argv.slice(2);
  if (folder === undefined) throw new Error('Where to? node scripts/sf-phone-city.mjs FOLDER');
  const city = await readFile(new URL('../content/sf/city.bin', import.meta.url));
  const sizes = await writePhoneCity(city, folder);
  const all = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  const mb = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
  console.log(`${sizes.size} files, ${mb(all)}, of which ${START} ${mb(sizes.get(START) ?? 0)}`);
}
