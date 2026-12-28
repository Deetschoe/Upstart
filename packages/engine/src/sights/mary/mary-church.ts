/** St Mary's from inside, put together: what moves in it, what sounds, and what there is to do. */

import { BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { PlaceBuilder } from '../../places/place-builder.js';
import { dice } from '../../places/sheet.js';
import type { Blocker } from '../../world/blockers.js';
import type { Building, Hall, SightHost, Spot, Step } from '../scene.js';
import { armThrough, layOut, meshesOf, meshOf, solid, type Origin } from '../shapes.js';
import { createEcho, createMurmur, playSound } from '../sounds.js';
import {
  bakeFor,
  candleAt,
  candleStand,
  CANDLES,
  crossOfGlass,
  DESK,
  FONT,
  font,
  MIDDLE,
  ORGAN,
  organ,
  PEW_BLOCKS,
  PEW_STEP,
  pews,
  piers,
  PLATFORM,
  rods,
  roofSide,
  sanctuary,
  SHIMMER,
  STAND,
  walls,
} from './mary-hall.js';
import { createFloorLight, createGlints } from './mary-light.js';
import { MARY, isInChurch } from './mary-plan.js';
import { chord, CHORDS, match } from './mary-sounds.js';

/** Candles that others have lit before him. */
const LIT_BEFORE = 11;
const CHORD_EVERY_S = 1.15;
const PIPES = 13;

/** The front row of pipes, each with a stripe of light that runs up it while it speaks. */
interface Voices {
  readonly mesh: Mesh;
  sound(which: number): void;
  step(deltaS: number): void;
}

/** From anywhere round the bench, which is in the way of standing at the keys. */
const ORGAN_REACH_M = 2.3;

function createVoices(host: SightHost['host'], at: Origin): Voices {
  const b = new PlaceBuilder();
  for (let i = 0; i < PIPES; i += 1) {
    b.panel((i - (PIPES - 1) / 2) * 0.3, 0, 0, 0.07, 1, { hex: 0xffe3a0, glow: 2 });
  }
  const geometry = b.build();
  const place = geometry.getAttribute('position');
  if (place instanceof BufferAttribute) place.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(place.array);
  const [s, c] = [Math.sin(ORGAN.yaw), Math.cos(ORGAN.yaw)];
  const out = 1.5 + 0.17;
  const mesh = meshOf(host, 'sight-mary-voices', geometry, {
    x: at.x + ORGAN.x + s * out,
    y: at.y + 3.95,
    z: at.z + ORGAN.z + c * out,
  });
  mesh.rotation.y = ORGAN.yaw;
  mesh.visible = false;
  const loud = new Float32Array(PIPES);
  return {
    mesh,
    sound(which): void {
      loud.fill(0);
      (CHORDS[which] ?? []).forEach((hz) => {
        // Low to the middle, high to the sides, as they stand.
        const step = Math.round(Math.log2(hz / 73.42) * 4);
        loud[6 + (step % 2 === 0 ? 1 : -1) * Math.min(6, Math.ceil(step / 2))] = 1;
      });
      mesh.visible = true;
    },
    step(deltaS): void {
      if (!mesh.visible) return;
      let most = 0;
      for (let i = 0; i < PIPES; i += 1) {
        loud[i] = Math.max(0, (loud[i] ?? 0) - deltaS * 0.45);
        most = Math.max(most, loud[i] ?? 0);
      }
      for (let k = 0; k < place.count; k += 1) {
        const pipe = Math.floor((k / place.count) * PIPES);
        const share = Math.abs(pipe - 6) / 6;
        const high = 3 * (1 - share * 0.42);
        const now = loud[pipe] ?? 0;
        place.array[k * 3 + 1] = (flat[k * 3 + 1] ?? 0) * high * Math.min(1, now * 1.5);
      }
      place.needsUpdate = true;
      if (most === 0) mesh.visible = false;
    },
  };
}

interface Flames {
  readonly mesh: Mesh;
  readonly isFull: boolean;
  light(): void;
  step(now: Readonly<Step>): void;
}

function createFlames(host: SightHost['host'], at: Origin): Flames {
  const all = STAND.across * STAND.rows;
  const roll = dice(17);
  const order = Array.from({ length: all }, (_, i) => i).sort(() => roll() - 0.5);
  const b = new PlaceBuilder();
  for (const i of order) {
    const [x, y, z] = candleAt(i);
    b.tin(x, y + 0.09, z, 0.02, 0, 0.085, { hex: 0xffc863, glow: 2.4 }, { sides: 4, top: null });
    b.box(x, y + 0.092, z, 0.075, 0.004, 0.075, { hex: 0xffa24a, glow: 1.9 });
  }
  const mesh = meshOf(host, 'sight-mary-flames', b.build(), {
    x: at.x + CANDLES.x,
    y: at.y,
    z: at.z + CANDLES.z,
  });
  mesh.rotation.y = CANDLES.yaw;
  const each = mesh.geometry.getAttribute('position').count / all;
  let lit = LIT_BEFORE;
  mesh.geometry.setDrawRange(0, lit * each);
  return {
    mesh,
    get isFull() {
      return lit >= all;
    },
    light(): void {
      lit = Math.min(all, lit + 1);
      mesh.geometry.setDrawRange(0, lit * each);
    },
    step(now): void {
      const t = now.elapsedS;
      mesh.position.x = at.x + CANDLES.x + Math.sin(t * 9) * Math.sin(t * 2.3) * 0.003;
      mesh.position.y = at.y + Math.sin(t * 13 + 1) * Math.sin(t * 1.7) * 0.004;
    },
  };
}

/** What his feet are on, from the door of the church. */
function floorOf(x: number, z: number): number {
  let up = 0;
  for (let i = 0; i < PLATFORM.steps; i += 1) {
    const inset = i * PLATFORM.tread;
    if (Math.abs(x) < PLATFORM.w - inset && Math.abs(z - PLATFORM.z) < PLATFORM.d - inset) {
      up = (i + 1) * PLATFORM.rise;
    }
  }
  return up;
}

function solidsOf(at: Origin): readonly Blocker[] {
  const { half, reach } = MARY;
  const deck = PLATFORM.steps * PLATFORM.rise;
  const out: Blocker[] = [
    solid(at, 0, -0.5, half * 2 + 2, 1),
    solid(at, 0, half * 2 + 0.5, half * 2 + 2, 1),
    solid(at, -half - 0.5, MIDDLE, 1, half * 2),
    solid(at, half + 0.5, MIDDLE, 1, half * 2),
    solid(at, 0, FONT.z, FONT.r * 1.7, FONT.r * 1.7, 0.98),
    solid(at, 0, PLATFORM.z - 1.2, 3.7, 1.5, deck + 1.1),
    solid(at, 0, PLATFORM.z + 1.6, 0.6, 0.6, deck + 4),
    solid(at, 0, PLATFORM.z + 4.6, 10, 1.3, deck + 4),
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) out.push(solid(at, sx * reach, MIDDLE + sz * reach, 3.6, 3.6));
    out.push(solid(at, sx * 3.1, PLATFORM.z - 1.2, 1.6, 0.4, deck + 1.6));
  }
  for (const { x, z, yaw, long, rows } of PEW_BLOCKS) {
    const deep = ((rows - 1) / 2) * PEW_STEP + 0.3;
    out.push(
      layOut({ x: at.x + x, y: at.y, z: at.z + z }, yaw).solid(
        -long / 2,
        -deep,
        long / 2,
        deep,
        0.97,
      ),
    );
  }
  const organAt = layOut({ x: at.x + ORGAN.x, y: at.y, z: at.z + ORGAN.z }, ORGAN.yaw);
  out.push(organAt.solid(-1, -1, 1, 1, 12));
  out.push(organAt.solid(-1, DESK.z - 0.65, 1, DESK.z + 0.45, 1.9));
  const candlesAt = layOut({ x: at.x + CANDLES.x, y: at.y, z: at.z + CANDLES.z }, CANDLES.yaw);
  out.push(candlesAt.solid(-0.95, -0.5, 1.35, 0.4, 1.3));
  return out;
}

export function* maryChurch(sight: SightHost, at: Origin, night: boolean): Building<Hall> {
  const { host } = sight;
  const { mixer } = host;
  const bake = bakeFor(night);
  const meshes: Mesh[] = [];

  const roof = new PlaceBuilder(bake);
  for (let arm = 0; arm < 4; arm += 1) {
    yield* roofSide(roof, arm);
    yield;
  }
  piers(roof);
  yield;
  crossOfGlass(roof, night);
  yield;
  meshes.push(...meshesOf(host, 'sight-mary-roof', roof.finish(), at));
  yield;
  const floor = new PlaceBuilder(bake);
  walls(floor, night);
  yield;
  pews(floor);
  yield;
  sanctuary(floor);
  font(floor);
  yield;
  organ(floor);
  candleStand(floor);
  yield;
  meshes.push(...meshesOf(host, 'sight-mary-floor', floor.finish(), at));
  yield;

  const above = { x: at.x, y: at.y, z: at.z + SHIMMER.z };
  const hung = new PlaceBuilder();
  const flecks = rods(hung);
  yield;
  const shimmer = meshOf(host, 'sight-mary-rods', hung.build(), above);
  const glints = createGlints(flecks);
  const sparks = meshOf(host, 'sight-mary-glints', glints.geometry, above);
  sparks.frustumCulled = false;
  const light = createFloorLight(MIDDLE);
  const coloured = meshOf(host, 'sight-mary-light', light.geometry, at);
  coloured.frustumCulled = false;
  coloured.visible = !night;
  const flames = createFlames(host, at);
  const voices = createVoices(host, at);
  meshes.push(shimmer, sparks, coloured, flames.mesh, voices.mesh);
  yield;
  for (let i = 0; i < CHORDS.length; i += 1) {
    chord(i);
    yield;
  }

  const echo = createEcho(mixer, 0.5, 0.34);
  const hush = createMurmur(mixer, [['ambTerminal', 0.1]]);
  const organAt = layOut({ x: at.x + ORGAN.x, y: at.y, z: at.z + ORGAN.z }, ORGAN.yaw);
  const candlesAt = layOut({ x: at.x + CANDLES.x, y: at.y, z: at.z + CANDLES.z }, CANDLES.yaw);
  const [deskX, deskZ] = organAt.out(0, DESK.z + 1.3);
  const [standX, standZ] = candlesAt.out(0, 1.05);
  let next = 0;
  let sinceS = CHORD_EVERY_S;
  let stir = 0;
  let strikeS = -1;
  const play: Spot = {
    prompt: 'to play a chord',
    run(): void {
      playSound(mixer, chord(next), 0.5, -0.25);
      voices.sound(next);
      next = (next + 1) % CHORDS.length;
      sinceS = 0;
      stir = 1;
    },
  };
  const candle: Spot = {
    prompt: 'to light a candle',
    run(): void {
      playSound(mixer, match(), 0.4);
      strikeS = 0;
    },
  };
  const pew = PEW_BLOCKS[1];
  const pewZ = (pew?.z ?? 0) + PEW_STEP * 2;
  return {
    meshes,
    people: [
      {
        id: 'optimist',
        at: { x: at.x + 4.2, z: at.z + pewZ, headingRad: 0 },
        y: at.y,
        seated: true,
        says: ['I only come for the quiet.'],
      },
      {
        id: 'newcomer',
        at: { x: at.x + 10.6, z: at.z + 41.8, headingRad: 0.7 },
        y: at.y,
        says: ['There is always one free.'],
      },
      {
        id: 'tourist',
        at: { x: at.x - 1.6, z: at.z + 13.4, headingRad: 0 },
        y: at.y,
        says: ['Look straight up.'],
      },
    ],
    light: { sky: 2.5, sun: 0.6 },
    farM: 130,
    room: {
      id: 'st-marys',
      floorAt: (x, z) => at.y + floorOf(x - at.x, z - at.z),
      blockers: solidsOf(at),
      armClear: (from, to) =>
        armThrough(from, to, (x, y, z) => isInChurch(x - at.x, y - at.y, z - at.z - MIDDLE)),
    },
    exits: [{ x: at.x, z: at.z, headingRad: Math.PI, door: 0 }],
    step(now): void {
      hush.start();
      echo(now);
      sinceS += now.deltaS;
      stir = Math.max(0, stir - now.deltaS * 0.3);
      if (coloured.visible) light.lay(now.skyMs);
      glints.step(now.elapsedS, stir);
      // All of it hangs on wires, and the big pipes can be felt.
      shimmer.rotation.y = Math.sin(now.elapsedS * 0.21) * 0.035;
      shimmer.rotation.z = Math.sin(now.elapsedS * 21) * 0.0022 * stir;
      sparks.rotation.copy(shimmer.rotation);
      voices.step(now.deltaS);
      flames.step(now);
      if (strikeS < 0) return;
      strikeS += now.deltaS;
      if (strikeS < 0.25) return;
      strikeS = -1;
      flames.light();
    },
    offer(now): Spot | null {
      if (Math.hypot(deskX - now.x, deskZ - now.z) < ORGAN_REACH_M) {
        return sinceS < CHORD_EVERY_S ? null : play;
      }
      return strikeS < 0 && !flames.isFull && Math.hypot(standX - now.x, standZ - now.z) < 1.6
        ? candle
        : null;
    },
    leave(): void {
      hush.stop();
      stir = 0;
      strikeS = -1;
    },
  };
}
