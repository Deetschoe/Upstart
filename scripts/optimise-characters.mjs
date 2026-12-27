#!/usr/bin/env node
/**
 * Makes the character files the game downloads out of the ones the converter exports.
 *
 * Blender writes a key for every bone on every frame, moving or not, as 32-bit floats, and a
 * paragraph of JSON for each. This keeps the keys a clip cannot be drawn without and drops what
 * nothing reads:
 *
 *   - clips the loader has no name for, or already has under that name (`clips.ts` decides)
 *   - tracks that hold a bone where it rests anyway, and tracks of bones that move no skin
 *   - texture coordinates, since there are no textures
 *
 * Rotations become 16-bit, which every glTF loader reads, so the engine needs no decoder. Skeleton,
 * bone names, clip names, clip lengths and the triangles are as they were.
 *
 * Afterwards it poses the skin with both files, on every frame of every clip and halfway between,
 * and writes nothing if any vertex is more than `LIMIT_MM` from where it was.
 *
 *   node scripts/optimise-characters.mjs                 from the exports kept in git
 *   node scripts/optimise-characters.mjs --from <folder> from files the converter just wrote
 *   node scripts/optimise-characters.mjs --check         are the files on disk what this writes?
 *   node scripts/optimise-characters.mjs --out <folder>  somewhere other than public/models
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { Logger, NodeIO, PropertyType } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { runnerImport } from 'vite';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILES = ['character-male.glb', 'character-female.glb', 'clips-drunk.glb'];
/** The commit that holds the converter's own output. What is in the tree now has been through here. */
const EXPORTS = '84b7372';
const GENERATOR = 'scripts/optimise-characters.mjs';

/** How far one bone's own error may carry the skin furthest from it. A chain of them adds up. */
const BONE_TOLERANCE_M = 0.00015;
/** What a whole chain may add up to: a third of a pixel for a body as tall as a 1080p screen. */
const LIMIT_MM = 0.5;
/** Hats and hair are built further out than the skin in the file. */
const REACH_MARGIN = 1.25;
/** Roughly what one more set of key times costs in JSON. Only decides who shares one. */
const TIMES_OVERHEAD_BYTES = 130;

const { values: args } = parseArgs({
  options: {
    from: { type: 'string' },
    out: { type: 'string', default: join(ROOT, 'public/models') },
    check: { type: 'boolean', default: false },
  },
});

const { module: vocabulary } = await runnerImport(
  join(ROOT, 'packages/engine/src/character/clips.ts'),
);
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions([KHRMeshQuantization]);

async function exported(name) {
  if (args.from !== undefined) return readFile(join(args.from, name));
  try {
    return execFileSync('git', ['show', `${EXPORTS}:public/models/${name}`], {
      cwd: ROOT,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    throw new Error(
      `Commit ${EXPORTS} is not in this clone. Run \`git fetch --unshallow\`, or convert the ` +
        `FBX files again and pass --from.`,
    );
  }
}

// --- Curves -------------------------------------------------------------------------------

function slerp(a, b, t) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  dot = Math.min(1, dot * sign);
  const angle = Math.acos(dot);
  const sine = Math.sin(angle);
  const from = sine < 1e-6 ? 1 - t : Math.sin((1 - t) * angle) / sine;
  const to = (sine < 1e-6 ? t : Math.sin(t * angle) / sine) * sign;
  return a.map((value, i) => value * from + b[i] * to);
}
const lerp = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
const apart = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
/** Two spellings of a rotation, q and -q, are the same rotation. */
const turned = (a, b) =>
  4 *
  Math.asin(
    Math.min(
      1,
      Math.min(
        apart(a, b),
        apart(
          a,
          b.map((value) => -value),
        ),
      ) / 2,
    ),
  );

function readTrack(channel) {
  const sampler = channel.getSampler();
  const input = sampler.getInput();
  const output = sampler.getOutput();
  const count = input.getCount();
  return {
    channel,
    path: channel.getTargetPath(),
    node: channel.getTargetNode(),
    isStep: sampler.getInterpolation() === 'STEP',
    times: Array.from({ length: count }, (_, i) => input.getScalar(i)),
    values: Array.from({ length: count }, (_, i) => output.getElement(i, [])),
  };
}

function sample(track, time) {
  const { times, values } = track;
  let next = times.findIndex((at) => at > time);
  if (next === -1) next = times.length;
  if (next === 0) return values[0];
  if (next === times.length || track.isStep) return values[next - 1];
  const t = (time - times[next - 1]) / (times[next] - times[next - 1]);
  return (track.path === 'rotation' ? slerp : lerp)(values[next - 1], values[next], t);
}

/** Splits at the worst frame until every frame between two keys is where the curve puts it. */
function keysNeeded(track, tolerance) {
  const { times, values, path } = track;
  const [between, distance] = path === 'rotation' ? [slerp, turned] : [lerp, apart];
  const kept = new Set([0, times.length - 1]);
  const spans = [[0, times.length - 1]];
  for (let span = spans.pop(); span !== undefined; span = spans.pop()) {
    const [from, to] = span;
    let worst = tolerance;
    let split = -1;
    for (let i = from + 1; i < to; i += 1) {
      const t = (times[i] - times[from]) / (times[to] - times[from]);
      const error = distance(values[i], between(values[from], values[to], t));
      if (error > worst) [worst, split] = [error, i];
    }
    if (split === -1) continue;
    kept.add(split);
    spans.push([from, split], [split, to]);
  }
  return new Set([...kept].map((i) => times[i]));
}

/**
 * Lets bones share key times where that is smaller than each having its own: a key somebody did
 * not need costs 8 bytes, a list of times costs 4 a key and its JSON. Never costs accuracy.
 */
function shareTimes(needs) {
  const costOf = (times, tracks) =>
    TIMES_OVERHEAD_BYTES +
    4 * times.size +
    tracks.reduce((sum, { path }) => sum + times.size * (path === 'rotation' ? 8 : 12), 0);
  const groups = needs.map(({ times, track }) => ({
    times,
    tracks: [track],
    cost: costOf(times, [track]),
  }));
  for (;;) {
    let best = null;
    for (let a = 0; a < groups.length; a += 1) {
      for (let b = a + 1; b < groups.length; b += 1) {
        const times = new Set([...groups[a].times, ...groups[b].times]);
        const tracks = [...groups[a].tracks, ...groups[b].tracks];
        const cost = costOf(times, tracks);
        const saved = groups[a].cost + groups[b].cost - cost;
        if (saved > (best?.saved ?? 0)) best = { a, b, saved, merged: { times, tracks, cost } };
      }
    }
    if (best === null) return groups;
    groups.splice(best.b, 1);
    groups[best.a] = best.merged;
  }
}

// --- Skin ---------------------------------------------------------------------------------

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a, b) {
  const out = new Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

function compose([x, y, z], [i, j, k, w], [sx, sy, sz]) {
  return [
    (1 - 2 * (j * j + k * k)) * sx,
    2 * (i * j + k * w) * sx,
    2 * (i * k - j * w) * sx,
    0,
    2 * (i * j - k * w) * sy,
    (1 - 2 * (i * i + k * k)) * sy,
    2 * (j * k + i * w) * sy,
    0,
    2 * (i * k + j * w) * sz,
    2 * (j * k - i * w) * sz,
    (1 - 2 * (i * i + j * j)) * sz,
    0,
    x,
    y,
    z,
    1,
  ];
}

function readSkin(document) {
  const root = document.getRoot();
  const skin = root.listSkins()[0];
  const joints = skin.listJoints();
  const inverses = joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, []));
  const vertices = [];
  for (const primitive of root.listMeshes().flatMap((mesh) => mesh.listPrimitives())) {
    const [position, joint, weight] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((name) =>
      primitive.getAttribute(name),
    );
    for (let i = 0; i < position.getCount(); i += 1) {
      const which = joint.getElement(i, []);
      const share = weight.getElement(i, []);
      const total = share.reduce((sum, value) => sum + value, 0);
      vertices.push({
        at: position.getElement(i, []),
        pulls: which.map((bone, k) => [bone, share[k] / total]).filter(([, pull]) => pull > 0),
      });
    }
  }
  return { joints, inverses, vertices };
}

/** Where every vertex is at `time`, in metres. */
function pose(skin, tracks, time, out) {
  const moved = new Map();
  for (const track of tracks) {
    const at = moved.get(track.node.getName()) ?? {};
    at[track.path] = sample(track, time);
    moved.set(track.node.getName(), at);
  }
  const worlds = new Map();
  const worldOf = (node) => {
    const known = worlds.get(node);
    if (known !== undefined) return known;
    const at = moved.get(node.getName()) ?? {};
    const local = compose(
      at.translation ?? node.getTranslation(),
      at.rotation ?? node.getRotation(),
      at.scale ?? node.getScale(),
    );
    const parent = node.getParentNode();
    const world = multiply(parent === null ? IDENTITY : worldOf(parent), local);
    worlds.set(node, world);
    return world;
  };
  const bones = skin.joints.map((joint, i) => multiply(worldOf(joint), skin.inverses[i]));
  skin.vertices.forEach(({ at: [x, y, z], pulls }, i) => {
    const sum = [0, 0, 0];
    for (const [bone, pull] of pulls) {
      const m = bones[bone];
      for (let axis = 0; axis < 3; axis += 1) {
        sum[axis] += pull * (m[axis] * x + m[4 + axis] * y + m[8 + axis] * z + m[12 + axis]);
      }
    }
    out.set(sum, i * 3);
  });
}

/** The furthest any vertex is from where the original file puts it, over a whole clip. */
function worstErrorMm(before, after) {
  const { times } = before.tracks.reduce((a, b) => (b.times.length > a.times.length ? b : a));
  const was = new Float64Array(before.skin.vertices.length * 3);
  const is = new Float64Array(was.length);
  let worst = 0;
  for (const time of times.flatMap((at, i) => (i === 0 ? [at] : [(at + times[i - 1]) / 2, at]))) {
    pose(before.skin, before.tracks, time, was);
    pose(after.skin, after.tracks, time, is);
    for (let i = 0; i < was.length; i += 3) {
      worst = Math.max(
        worst,
        Math.hypot(was[i] - is[i], was[i + 1] - is[i + 1], was[i + 2] - is[i + 2]),
      );
    }
  }
  return worst * 1000;
}

/** How far the skin reaches from each bone that carries any, in metres. */
function reaches(skin) {
  const carried = new Map();
  skin.joints.forEach((joint, bone) => {
    // The inverse bind matrix takes a vertex into the bone's own space, which is not in metres.
    const m = skin.inverses[bone];
    const scale = Math.hypot(m[0], m[1], m[2]);
    const below = new Set();
    joint.traverse((node) => below.add(skin.joints.indexOf(node)));
    let reach = 0;
    for (const {
      at: [x, y, z],
      pulls,
    } of skin.vertices) {
      if (!pulls.some(([by]) => below.has(by))) continue;
      const local = [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
      reach = Math.max(reach, Math.hypot(...local) / scale);
    }
    if (reach > 0) carried.set(joint.getName(), reach * REACH_MARGIN);
  });
  return carried;
}

// --- The file -----------------------------------------------------------------------------

/** A clip does not take its keys with it when it goes: they would stay in the file, unread. */
function emptyClip(clip) {
  for (const part of [...clip.listChannels(), ...clip.listSamplers()]) part.dispose();
}

function thinClip(document, clip, reachOf, unitsPerM) {
  const wanted = [];
  for (const channel of clip.listChannels()) {
    const track = readTrack(channel);
    const { node, path } = track;
    const reach = reachOf.get(node.getName());
    const rest = path === 'scale' ? node.getScale() : node.getTranslation();
    const tolerance = path === 'rotation' ? BONE_TOLERANCE_M / reach : BONE_TOLERANCE_M * unitsPerM;
    const isAtRest =
      path !== 'rotation' && track.values.every((value) => apart(value, rest) < tolerance / 4);
    if (reach !== undefined && !isAtRest) wanted.push({ ...track, tolerance });
  }
  const buffer = document.getRoot().listBuffers()[0];
  const groups = shareTimes(
    wanted.map((track) => ({ times: keysNeeded(track, track.tolerance), track })),
  );
  emptyClip(clip);
  for (const group of groups) {
    const times = [...group.times].sort((a, b) => a - b);
    const input = document
      .createAccessor()
      .setType('SCALAR')
      .setArray(Float32Array.from(times))
      .setBuffer(buffer);
    for (const track of group.tracks) {
      const { node, path } = track;
      const isRotation = path === 'rotation';
      const flat = times.flatMap((time) => sample(track, time));
      const output = document
        .createAccessor()
        .setType(isRotation ? 'VEC4' : 'VEC3')
        .setNormalized(isRotation)
        .setArray(
          isRotation
            ? Int16Array.from(flat, (value) => Math.round(value * 32_767))
            : Float32Array.from(flat),
        )
        .setBuffer(buffer);
      const sampler = document.createAnimationSampler().setInput(input).setOutput(output);
      const channel = document
        .createAnimationChannel()
        .setSampler(sampler)
        .setTargetNode(node)
        .setTargetPath(path);
      clip.addSampler(sampler).addChannel(channel);
    }
  }
}

/**
 * 16-bit weights that add up to exactly one, so that no vertex is pulled off its bones. 8 bits
 * would save 9 kB a body and move the skin more than all the dropped keys together.
 */
function wholeWeights(share) {
  const total = share.reduce((sum, value) => sum + value, 0);
  const whole = share.map((value) => Math.round((value / total) * 65_535));
  whole[whole.indexOf(Math.max(...whole))] += 65_535 - whole.reduce((sum, value) => sum + value, 0);
  return whole;
}

function thinMesh(document) {
  for (const primitive of document
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())) {
    const elements = (accessor) =>
      Array.from({ length: accessor.getCount() }, (_, i) => accessor.getElement(i, []));
    const normal = primitive.getAttribute('NORMAL');
    const weights = primitive.getAttribute('WEIGHTS_0');
    primitive.setAttribute('TEXCOORD_0', null);
    normal
      .setArray(Int8Array.from(elements(normal).flat(), (value) => Math.round(value * 127)))
      .setNormalized(true);
    weights.setArray(Uint16Array.from(elements(weights).flatMap(wholeWeights))).setNormalized(true);
  }
}

/** Leaves out of the JSON what glTF assumes anyway, and digits a 32-bit float does not have. */
function compactJson(glb) {
  const file = Buffer.from(glb);
  const end = 20 + file.readUInt32LE(12);
  const short = (value) => {
    if (typeof value !== 'number' || Number.isInteger(value)) return value;
    for (let digits = 1; ; digits += 1) {
      const candidate = Number(value.toPrecision(digits));
      if (Math.fround(candidate) === Math.fround(value) || digits === 17) return candidate;
    }
  };
  const json = JSON.parse(file.toString('utf8', 20, end), (_, value) => short(value));
  for (const { samplers } of json.animations ?? []) {
    for (const sampler of samplers)
      if (sampler.interpolation === 'LINEAR') delete sampler.interpolation;
  }
  for (const part of [...json.accessors, ...json.bufferViews]) {
    if (part.byteOffset === 0) delete part.byteOffset;
    if (part.normalized === false) delete part.normalized;
  }
  const text = Buffer.from(JSON.stringify(json));
  const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
  const out = Buffer.concat([file.subarray(0, 20), padded, file.subarray(end)]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(padded.length, 12);
  return out;
}

async function optimise(name, body) {
  const source = await exported(name);
  const original = await io.readBinary(source);
  const document = await io.readBinary(source);
  const root = document.getRoot();
  if (root.getAsset().generator === GENERATOR) {
    throw new Error(`${name} has been through here already. Start from the converter's own file.`);
  }
  // The drunk set has no skin of its own, so it is judged on the body that will wear it.
  const bodySkin = readSkin(body);
  const reachOf = reaches(bodySkin);
  const armature = root.listNodes().find((node) => node.getName() === 'Armature');
  const unitsPerM = 1 / armature.getScale()[0];

  const taken = new Set();
  const dropped = [];
  for (const clip of root.listAnimations()) {
    const known = vocabulary.canonicalClipName(clip.getName());
    if (known === null || taken.has(known)) {
      dropped.push(clip.getName());
      emptyClip(clip);
      clip.dispose();
      continue;
    }
    taken.add(known);
    thinClip(document, clip, reachOf, unitsPerM);
  }
  if (root.listMeshes().length > 0) {
    document.createExtension(KHRMeshQuantization).setRequired(true);
    thinMesh(document);
  }
  await document.transform(
    prune({ propertyTypes: [PropertyType.ACCESSOR], keepLeaves: true, keepAttributes: true }),
  );
  root.getAsset().generator = GENERATOR;
  const glb = compactJson(await io.writeBinary(document));

  // Judged on the bytes that will be shipped, not on what was meant to go into them.
  const written = await io.readBinary(glb);
  const skinned = (file) => (file.getRoot().listMeshes().length > 0 ? readSkin(file) : bodySkin);
  const skins = [skinned(original), skinned(written)];
  const errors = written
    .getRoot()
    .listAnimations()
    .map((clip) => {
      const same = original
        .getRoot()
        .listAnimations()
        .find((other) => other.getName() === clip.getName());
      const [before, after] = [same, clip].map((one, i) => ({
        skin: skins[i],
        tracks: one.listChannels().map(readTrack),
      }));
      return { clip: clip.getName(), mm: worstErrorMm(before, after) };
    })
    .sort((a, b) => b.mm - a.mm);
  const [worst] = errors;
  console.log(
    `${name}: ${source.length} -> ${glb.length} bytes, ${errors.length} clips, ` +
      `furthest vertex ${worst.mm.toFixed(2)} mm off (${worst.clip})` +
      (dropped.length > 0 ? `\n  left out: ${dropped.join(', ')}` : ''),
  );
  if (worst.mm > LIMIT_MM) throw new Error(`${name}: over the ${LIMIT_MM} mm limit.`);
  return glb;
}

const body = await io.readBinary(await exported(FILES[0]));
const results = [];
for (const name of FILES) results.push([name, await optimise(name, body)]);

if (args.check) {
  for (const [name, glb] of results) {
    if (glb.equals(await readFile(join(args.out, name)))) continue;
    console.error(`${name} is not what this script writes.`);
    process.exitCode = 1;
  }
} else {
  await mkdir(args.out, { recursive: true });
  for (const [name, glb] of results) await writeFile(join(args.out, name), glb);
}
