/** K-Dock with everybody on it: the floats, the animals, the spray and the noise. */

import type { Mesh } from 'three';

import { dice } from '../places/sheet.js';
import type { Building, SightHost, Step } from '../sights/scene.js';
import { layOut, type Origin } from '../sights/shapes.js';
import { createBodies } from './lion-body.js';
import { createFloats } from './lion-floats.js';
import { createHerd, onRaft, raftY, type Herd, type Raft } from './lion-mind.js';
import { createSpray } from './lion-spray.js';
import { createVoices, type Voices } from './lion-voice.js';
import { DECK, DECK_Y, FLOAT, isWithin, PIER, WATER_Y } from './wharf-plan.js';

/** The middle of the floats, and the rail they are watched from, in metres of the city. */
export const HAULOUT: Origin = Object.freeze({ x: 670, y: WATER_Y, z: -3534 });
export const RAIL = Object.freeze({ x: 692, z: -3548 });
/** From farther off than this they are not drawn, and from farther than that they stop. */
const SEEN_M = 330;
const ALIVE_M = 170;

export interface Lions {
  readonly meshes: readonly Mesh[];
  readonly herd: Herd;
  readonly voices: Voices;
  /** How many big splashes there have been, and where the last one was. */
  readonly funny: number;
  readonly funnyAt: { readonly x: number; readonly z: number };
  /** The boards under somebody's feet, or null. */
  landAt(x: number, z: number): number | null;
  step(now: Readonly<Step>): void;
}

export function* createLions({ host }: SightHost): Building<Lions> {
  const pier = layOut({ x: PIER.x, y: DECK_Y, z: PIER.z }, PIER.yawRad);
  const voices = createVoices(host.mixer);
  const floats = createFloats(host, 'wharf-floats', HAULOUT);
  yield;
  const spray = createSpray(host, 'wharf-spray', HAULOUT);
  yield;
  let funny = 0;
  let funnyAt = { x: 0, z: 0 };
  const herd = createHerd(
    dice(39),
    [RAIL.x, RAIL.z],
    (x, z) => {
      const [px, pz] = pier.into(x, z);
      return (
        isWithin(DECK, px, pz) || isWithin(DECK, px - 3, pz) || Math.hypot(x - 670, z + 3534) > 48
      );
    },
    (noise, lion, strength) => {
      if (noise === 'bark') voices.bark(lion.kind, lion.x, lion.z, strength);
      else if (noise === 'growl') voices.growl(lion.x, lion.z);
      else if (noise === 'shake') {
        voices.shake(lion.x, lion.z);
        spray.splash(lion.x, lion.y + 0.4 * lion.long, lion.z, 0.8 * lion.long, true);
      } else {
        const { near, pan } = voices.heardAt(lion.x, lion.z);
        const isBig = noise === 'splash';
        if (isBig) {
          funny += 1;
          funnyAt = { x: lion.x, z: lion.z };
        }
        spray.splash(lion.x, WATER_Y, lion.z, strength * (isBig ? 1 : 0.55));
        if (near > 0.08 && Math.abs(pan) <= 1) {
          host.mixer.cue('splash', {
            strength: Math.min(1, near * strength * (isBig ? 0.75 : 0.35)),
            rate: isBig ? 1.15 : 1.5,
          });
        }
      }
    },
  );
  yield;
  const bodies = createBodies(host, 'wharf-lions', HAULOUT, herd.lions);
  yield;
  // The first ones are up and about, and not all of them just woken.
  for (let i = 0; i < 40; i += 1) herd.step(0.1, null, 0, i * 0.1);
  floats.step(herd.rafts);
  const meshes = [floats.mesh, bodies.mesh, spray.mesh];
  let isAlive = false;
  bodies.mesh.castShadow = true;
  bodies.mesh.receiveShadow = true;
  floats.mesh.receiveShadow = true;

  const under = (x: number, z: number): Raft | null => {
    for (const raft of herd.rafts) {
      const [u, v] = onRaft(raft, x, z);
      if (Math.abs(u) <= FLOAT.long / 2 && Math.abs(v) <= FLOAT.wide / 2) return raft;
    }
    return null;
  };

  return {
    meshes,
    herd,
    voices,
    get funny(): number {
      return funny;
    },
    get funnyAt(): { readonly x: number; readonly z: number } {
      return funnyAt;
    },
    landAt(x, z): number | null {
      const raft = under(x, z);
      return raft === null ? null : raftY(raft, x, z);
    },
    step(now): void {
      const eye = now.camera.position;
      const away = Math.min(
        Math.hypot(eye.x - HAULOUT.x, eye.z - HAULOUT.z),
        Math.hypot(now.x - HAULOUT.x, now.z - HAULOUT.z),
      );
      const isSeen = away < SEEN_M;
      for (const mesh of meshes) mesh.visible = isSeen;
      const look = now.camera.matrixWorld.elements;
      voices.listen(
        { x: now.x, z: now.z, lookRad: Math.atan2(-(look[8] ?? 0), -(look[10] ?? 1)) },
        now.night,
      );
      voices.murmur(now.deltaS, HAULOUT.x, HAULOUT.z, herd.chorus);
      // Once more on the way out, so that nobody is left lying there with every whisker drawn.
      if (away > ALIVE_M && !isAlive) return;
      isAlive = away <= ALIVE_M;
      const deltaS = Math.min(0.1, now.deltaS);
      const visitor = away < 70 ? { x: now.x, y: now.y, z: now.z } : null;
      herd.step(deltaS, visitor, now.night ? 1 : 0, now.elapsedS);
      floats.step(herd.rafts);
      bodies.step(deltaS, now.elapsedS, eye.x, eye.z);
      spray.step(deltaS, herd.lions);
    },
  };
}
