/** Small things that leave the player's hand, and the ring they make in the water. */

import type { Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import { ball, meshOf, type Origin } from '../sights/shapes.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import { paint, type Tossed } from './parts.js';

const FLIGHT_S = 0.75;
/** A disc hangs in the air, for a dog to get there first. */
const GLIDE_S = 1.7;
const RIPPLE_S = 1.1;

const plop = (): Float32Array =>
  sound('park-plop', 0.3, () => {
    const hiss = noise(0.5);
    return (t) =>
      Math.sin(t * Math.PI * 2 * (420 + t * 1900)) * Math.exp(-t * 20) * 0.6 +
      hiss() * Math.exp(-t * 26) * 0.25;
  });
const patter = (): Float32Array =>
  sound('park-patter', 0.35, () => {
    const hiss = noise(0.35);
    return (t) => hiss() * Math.exp(-((t * 14) % 1) * 7) * Math.exp(-t * 7) * 0.7;
  });

const LOOKS: Readonly<Record<Tossed, { hex: number; r: number; count: number }>> = {
  coin: { hex: 0xf2c14a, r: 0.06, count: 1 },
  crumbs: { hex: 0xe6cf9a, r: 0.045, count: 7 },
  nut: { hex: 0xb07a3e, r: 0.05, count: 1 },
  disc: { hex: 0xf2603a, r: 0.15, count: 1 },
  hay: { hex: 0xd8b65e, r: 0.12, count: 9 },
};

export interface Tosser {
  readonly meshes: readonly Mesh[];
  toss(what: Tossed, to: Origin, land?: () => void): void;
  step(now: Readonly<Step>): void;
}

export function createTosser(host: WorldHost): Tosser {
  const kinds = Object.keys(LOOKS) as Tossed[];
  const things = kinds.map((kind) => {
    const { hex, r, count } = LOOKS[kind];
    const b = new PlaceBuilder();
    for (let i = 0; i < count; i += 1) {
      const a = i * 2.4;
      const out = count > 1 ? 0.08 + i * 0.035 : 0;
      ball(b, Math.sin(a) * out, (i % 3) * 0.06, Math.cos(a) * out, [r, kind === 'disc' || kind === 'coin' ? 0.02 : r, r], paint(hex), 6, 3); // prettier-ignore
    }
    const mesh = meshOf(host, `park-toss-${kind}`, b.build(), { x: 0, y: 0, z: 0 });
    mesh.visible = false;
    return mesh;
  });
  const b = new PlaceBuilder();
  for (let i = 0; i < 18; i += 1) {
    const [p, q] = [(i / 18) * Math.PI * 2, ((i + 1) / 18) * Math.PI * 2];
    b.quad([Math.sin(p), 0, Math.cos(p)], [Math.sin(q), 0, Math.cos(q)], [Math.sin(q) * 0.88, 0.01, Math.cos(q) * 0.88], [Math.sin(p) * 0.88, 0.01, Math.cos(p) * 0.88], paint(0xeaf4f2)); // prettier-ignore
  }
  const ripple = meshOf(host, 'park-ripple', b.build(), { x: 0, y: 0, z: 0 });
  ripple.visible = false;

  let thing: Mesh | null = null;
  let atS = 0;
  let from: Origin = { x: 0, y: 0, z: 0 };
  let to: Origin = from;
  let done: (() => void) | undefined;
  let isWet = false;
  let isDisc = false;
  let ringS = RIPPLE_S;
  let hand: Origin = from;

  return {
    meshes: [...things, ripple],
    toss(what, goal, land): void {
      if (thing !== null) thing.visible = false;
      thing = things[kinds.indexOf(what)] ?? null;
      atS = 0;
      from = hand;
      to = goal;
      done = land;
      isDisc = what === 'disc';
      isWet = what === 'coin' || what === 'crumbs';
      host.mixer.cue('swing', { strength: 0.25, rate: 1.4 });
    },
    step(now): void {
      hand = {
        x: now.x + Math.sin(now.headingRad) * 0.45,
        y: now.y + 1.15,
        z: now.z + Math.cos(now.headingRad) * 0.45,
      };
      if (ringS < RIPPLE_S) {
        ringS += now.deltaS;
        const t = ringS / RIPPLE_S;
        ripple.scale.setScalar(0.1 + t * 0.9);
        ripple.scale.y = 1;
        ripple.visible = t < 1;
      }
      if (thing === null) return;
      atS += now.deltaS;
      const t = Math.min(1, atS / (isDisc ? GLIDE_S : FLIGHT_S));
      thing.visible = true;
      thing.position.set(
        from.x + (to.x - from.x) * t,
        from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * (isDisc ? 2.2 : 1.1),
        from.z + (to.z - from.z) * t,
      );
      thing.rotation.set(isDisc ? 0.2 : atS * 9, atS * 13, 0);
      if (t < 1) return;
      thing.visible = false;
      thing = null;
      if (!isDisc) playSound(host.mixer, isWet ? plop() : patter(), 0.4);
      if (isWet) {
        ringS = 0;
        ripple.position.set(to.x, to.y + 0.03, to.z);
      }
      done?.();
    },
  };
}
