/**
 * Truffle, who works in the lounge. SFO does have a pig among the animals that calm people down
 * before they fly. It wears a waistcoat that says what to do, and takes its time.
 */

import { InstancedMesh, Object3D } from 'three';

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';

import { createFigures } from './figures.js';
import { Shape, SKIN } from './shape.js';
import { writeOn } from './signs.js';
import { DOOR_Z, FLOOR_Y, FRONT_X, type TerminalId } from './site.js';
import { terminalOf, turnOf, worldX, worldZ } from './terminals.js';

const SEEN_M = 60;
const REACH_M = 1.9;
/** Somebody this close is waited for. */
const POLITE_M = 2.6;
const MPS = 0.42;
const REST_S = 6;
const LINE_A = 68;
/** Where along the lounge it stops to be admired. */
const STOPS = [-12, -5, 1, 8] as const;
const TURN_S = 1.2;
const DELIGHT_S = 1.6;

const PINK = 0xe7a79c;
const DARK_PINK = 0xd2877f;
const HOOF = 0x5b4440;
const VEST = 0x2a6fa8;

const SAYS: readonly string[] = Object.freeze([
  'Truffle leans on you. Your flight matters less now.',
  'Truffle has flown more than you. Always priority.',
  'A snort. It is the most honest feedback you had all week.',
  'Your heart slows down. Truffle checks your pocket for snacks.',
]);

export interface PigAt {
  readonly b: number;
  /** In the plan: 0 along `b`, half a turn the other way. */
  readonly heading: number;
  readonly walkedM: number | null;
}

/** Up and down the lounge, with a rest at every stop. The same round for ever. */
export function pigAt(seconds: number): PigAt {
  const legs = [0, 1, 2, 3, 2, 1].map((n, k, all) => {
    const [from, to] = [STOPS[n] ?? 0, STOPS[all[(k + 1) % all.length] ?? 0] ?? 0];
    return { from, to, walkS: Math.abs(to - from) / MPS };
  });
  const round = legs.reduce((sum, { walkS }) => sum + REST_S + walkS, 0);
  let left = ((seconds % round) + round) % round;
  let cameFrom = -1;
  for (const { from, to, walkS } of legs) {
    const way = Math.sign(to - from);
    if (left < REST_S) {
      // It turns at the end of its rest, if it has to.
      const turned = Math.min(1, Math.max(0, (left - REST_S + TURN_S) / TURN_S));
      const was = cameFrom > 0 ? 0 : Math.PI;
      const goes = way > 0 ? 0 : Math.PI;
      return { b: from, heading: was + (goes - was) * turned, walkedM: null };
    }
    left -= REST_S;
    if (left < walkS) {
      return { b: from + way * left * MPS, heading: way > 0 ? 0 : Math.PI, walkedM: left * MPS };
    }
    left -= walkS;
    cameFrom = way;
  }
  return { b: STOPS[0], heading: 0, walkedM: null };
}

/** Two grunts through a snout. */
export function snort(rateHz: number): Float32Array {
  const samples = new Float32Array(Math.round(rateHz * 0.62));
  let [low, mid, noise] = [0, 0, 7];
  let phase = 0;
  for (let n = 0; n < samples.length; n += 1) {
    const s = n / rateHz;
    const t = s < 0.3 ? s / 0.24 : (s - 0.32) / 0.28;
    const swell = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 0.7 : 0;
    phase = (phase + (s < 0.3 ? 118 - 46 * t : 96 - 38 * t) / rateHz) % 1;
    noise = (noise * 16807) % 2147483647;
    const raw = (phase < 0.3 ? 1 : -0.35) * (0.6 + 0.8 * (noise / 2147483647));
    low += (raw - low) * 0.32;
    mid += (low - mid) * 0.06;
    samples[n] = (low - mid) * swell * 0.8;
  }
  return samples;
}

function drawBody(shape: Shape): void {
  // Rings of eight along the back, from the tail to the snout.
  const rings = [
    [-0.46, 0.42, 0.07], [-0.4, 0.42, 0.18], [-0.18, 0.41, 0.235], [0.1, 0.42, 0.24], [0.28, 0.45, 0.19],
    [0.38, 0.5, 0.175], [0.52, 0.5, 0.15], [0.6, 0.47, 0.08], [0.69, 0.46, 0.075],
  ] as const; // prettier-ignore
  const sides = 8;
  const at = (ring: number, k: number): readonly [number, number, number] => {
    const [z, y, r] = rings[ring] ?? rings[0];
    const angle = (k / sides) * Math.PI * 2;
    return [Math.sin(angle) * r, y + Math.cos(angle) * r * 0.96, z];
  };
  for (let ring = 0; ring + 1 < rings.length; ring += 1) {
    // The waistcoat is the pig, in blue.
    const hex = ring === 2 || ring === 1 ? VEST : ring > 6 ? DARK_PINK : PINK;
    for (let k = 0; k < sides; k += 1) {
      shape.quad(at(ring, k), at(ring, k + 1), at(ring + 1, k + 1), at(ring + 1, k), hex, SKIN.sign);
    }
  }
  for (const [ring, hex, out] of [[0, PINK, -1], [rings.length - 1, DARK_PINK, 1]] as const) {
    const [z, y] = rings[ring] ?? rings[0];
    for (let k = 0; k < sides; k += 1) {
      const [p, q] = out > 0 ? [k + 1, k] : [k, k + 1];
      shape.tri([0, y, z], at(ring, p), at(ring, q), hex, SKIN.sign);
    }
  }
  for (const side of [-1, 1]) {
    shape.box(side * 0.03, 0.445, 0.692, 0.022, 0.035, 0.012, HOOF, SKIN.sign);
    shape.box(side * 0.125, 0.55, 0.53, 0.03, 0.035, 0.03, 0x1d1a18, SKIN.sign);
    // Ears that fall forward.
    const [x0, x1, y] = [side * 0.05, side * 0.16, 0.64];
    const tip = [side * 0.15, y - 0.04, 0.55] as const;
    shape.tri([x0, y + 0.02, 0.4], [x1, y - 0.03, 0.4], tip, DARK_PINK, SKIN.sign);
    shape.tri([x1, y - 0.03, 0.4], [x0, y + 0.02, 0.4], tip, DARK_PINK, SKIN.sign);
    writeOn(shape, 'PET ME', side * 0.243, 0.41, -0.05, 0.07, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0xffffff, SKIN.sign, 0.014);
  }
  // The belt of the waistcoat, a handle on it, and a tail with one turn.
  shape.box(0, 0.62, -0.05, 0.07, 0.07, 0.22, 0x1f4f7a, SKIN.sign);
  shape.box(0.02, 0.46, -0.5, 0.03, 0.03, 0.08, DARK_PINK, SKIN.sign);
  shape.box(0.04, 0.49, -0.54, 0.03, 0.06, 0.03, DARK_PINK, SKIN.sign);
} // prettier-ignore

function drawLeg(shape: Shape): void {
  shape.box(0, -0.26, 0, 0.1, 0.26, 0.1, PINK, SKIN.sign);
  shape.box(0, -0.3, 0.005, 0.105, 0.06, 0.11, HOOF, SKIN.sign);
}

const LEGS = [[-0.11, 0.24], [0.11, 0.24], [-0.11, -0.27], [0.11, -0.27]] as const; // prettier-ignore
const HIP_Y = 0.3;

export interface Pig {
  readonly prompt: string;
  /** `where` is the hall it works in just now, `null` while nobody is in any. */
  update(frame: Readonly<WorldFrame>, where: TerminalId | null): void;
  isNear(x: number, z: number): boolean;
  pet(): void;
  dispose(): void;
}

export function createPig(host: WorldHost): Pig {
  const { budget, materials } = host;
  let parts: { body: InstancedMesh; legs: InstancedMesh; keeper: ReturnType<typeof createFigures> } | null = null; // prettier-ignore
  let clockS = 0;
  let delightS = 0;
  let pets = 0;
  let at: { readonly x: number; readonly z: number } | null = null;
  const pose = new Object3D();
  const joint = new Object3D();
  pose.add(joint);

  function many(id: string, draw: (shape: Shape) => void, count: number, note: string): InstancedMesh {
    const shape = new Shape(0, 0, 0);
    draw(shape);
    const mesh = new InstancedMesh(shape.geometry(), materials.get('buildings'), count);
    mesh.name = id;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    return budget.addInstanced(id, mesh, note);
  } // prettier-ignore

  function build(): NonNullable<typeof parts> {
    const keeper = createFigures(
      host,
      'airport-pig-keeper',
      { x: FRONT_X, y: FLOOR_Y, z: DOOR_Z },
      [{ wears: { skin: 0xc68a5e, top: VEST, legs: 0x3c4450, hair: 0x8d8d88, pack: VEST }, isStaff: true }],
      77,
    );
    keeper.mesh.castShadow = false;
    budget.addMergedStatic(keeper.mesh.name, keeper.mesh, 'who walks the pig');
    return {
      keeper,
      body: many('airport-pig', drawBody, 1, 'the pig in the lounge'),
      legs: many('airport-pig-legs', drawLeg, 4, 'its legs'),
    };
  }

  function show(isSeen: boolean): void {
    if (parts === null) return;
    for (const mesh of [parts.body, parts.legs, parts.keeper.mesh]) mesh.visible = isSeen;
  }

  return {
    prompt: 'to pet Truffle',
    update(frame, where) {
      const t = where === null ? null : terminalOf(where);
      const { x, z } = frame.player;
      const plan = pigAt(clockS);
      const here = t === null ? null : { x: worldX(t, LINE_A, plan.b), z: worldZ(t, LINE_A, plan.b) };
      if (t === null || here === null || Math.hypot(here.x - x, here.z - z) > SEEN_M) {
        at = null;
        show(false);
        return;
      }
      at = here;
      parts ??= build();
      show(true);
      const isWaiting = plan.walkedM === null && Math.hypot(here.x - x, here.z - z) < POLITE_M;
      const isStopped = isWaiting || delightS > 0 || Math.hypot(here.x - x, here.z - z) < POLITE_M;
      if (!frame.held && !isStopped) clockS += frame.deltaS;
      delightS = Math.max(0, delightS - frame.deltaS);

      const beat = frame.elapsedS;
      const joy = delightS / DELIGHT_S;
      const walked = isStopped ? null : plan.walkedM;
      pose.position.set(here.x, FLOOR_Y + Math.abs(Math.sin(joy * Math.PI * 3)) * 0.09 * Math.sign(joy), here.z);
      pose.rotation.set(0, plan.heading + turnOf(t) + joy * joy * (3 - 2 * joy) * Math.PI * 2, 0);
      pose.scale.set(1, 1 + Math.sin(beat * 2.1) * 0.012, 1);
      joint.position.set(0, 0, 0);
      joint.rotation.set(walked === null ? Math.sin(beat * 1.3) * 0.03 : 0, 0, walked === null ? 0 : Math.sin(walked * 14) * 0.03);
      pose.updateMatrixWorld(true);
      parts.body.setMatrixAt(0, joint.matrixWorld);
      LEGS.forEach(([lx, lz], n) => {
        joint.position.set(lx, HIP_Y, lz);
        const swing = walked === null ? 0 : Math.sin(walked * 14 + (n === 0 || n === 3 ? 0 : Math.PI)) * 0.5;
        joint.rotation.set(swing, 0, 0);
        pose.updateMatrixWorld(true);
        parts?.legs.setMatrixAt(n, joint.matrixWorld);
      });
      parts.body.instanceMatrix.needsUpdate = true;
      parts.legs.instanceMatrix.needsUpdate = true;

      // Whoever holds the lead keeps to the side of the wall.
      const way = Math.cos(plan.heading);
      const [ka, kb] = [LINE_A - 0.75, plan.b - way * 0.9];
      parts.keeper.clear();
      parts.keeper.put(0, {
        x: worldX(t, ka, kb),
        y: FLOOR_Y,
        z: worldZ(t, ka, kb),
        yaw: plan.heading + turnOf(t),
        walkedM: walked,
        bearing: 'hold',
        mps: MPS,
      }, beat);
      parts.keeper.show();
    },
    isNear: (x, z) => at !== null && Math.hypot(at.x - x, at.z - z) < REACH_M,
    pet() {
      delightS = DELIGHT_S;
      host.mixer.speech(snort(16_000), 16_000, { gain: 0.32, pan: 0 });
      host.haptics.play('objectiveDone');
      host.note(SAYS[pets % SAYS.length] ?? '');
      pets += 1;
    },
    dispose() {
      if (parts === null) return;
      for (const mesh of [parts.body, parts.legs, parts.keeper.mesh]) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
      parts = null;
    },
  };
} // prettier-ignore
