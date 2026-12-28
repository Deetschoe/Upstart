/**
 * The hall under the dome while it is there: built a few milliseconds at a time while somebody
 * walks up to the door, walked in, played with, and gone when they are away again.
 *
 * This is loaded with everything it takes only when City Hall comes near.
 */

import { Mesh, type BufferGeometry } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { Room, StagedPerson, WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { createConfetti, type Confetti } from './confetti.js';
import { buildSection, SECTIONS } from './hall-build.js';
import { COUPLE, staffHall, type HallPeople } from './hall-people.js';
import {
  armInHall,
  DESK,
  hallBlockers,
  hallFloorAt,
  MIDDLE_M,
  movedBlockers,
} from './hall-plan.js';
import { createStamp, type Stamp } from './stamp.js';

export const HALL_ID = 'city-hall';
const NOTE = 'the hall under the dome of City Hall';
/** Frames a new piece is drawn in, wherever it is, so that the graphics card has it in time. */
const WARM_FRAMES = 2;

const STAMP_REACH_M = 1.5;
const STAMP_FROM = Object.freeze({ x: DESK.x - DESK.deep - 0.75, z: MIDDLE_M + DESK.z - 0.5 });
/** Nearer than the first, and a handful goes past them. */
const THROW_M = Object.freeze({ least: 1.6, most: 7.5 });
const THROW_AGAIN_S = 1.1;
const CHEER_AGAIN_S = 5;
/** What the photographer holds up, from the middle of the hall. */
const FLASH = Object.freeze({ x: 0.62, y: 1.5, z: -0.48 });
const FLASH_S = 0.09;

export type HallToy = 'confetti' | 'stamp';

export interface Hall {
  readonly room: Room;
  readonly people: readonly StagedPerson[];
  /** Builds for about this long. True once there is nothing left to build. */
  build(forMs: number): boolean;
  /** Whoever comes in stands on the marble, whatever height he had in the street. */
  welcome(): void;
  /** Whether it is drawn. While it is being built, what is new is drawn all the same. */
  show(isShown: boolean): void;
  isInside(frame: WorldFrame): boolean;
  update(frame: WorldFrame): void;
  /** What the button would do where the player is. */
  offer(frame: WorldFrame): HallToy | null;
  play(toy: HallToy, frame: WorldFrame): void;
  dispose(): void;
}

type Origin = Readonly<Record<'x' | 'y' | 'z', number>>;

/** A star of light in front of a lens, seen from any side of the hall. */
function flashOfLight(): BufferGeometry {
  const b = new PlaceBuilder();
  const paint = { hex: 0xffffff, glow: 3 };
  for (const turn of [0, Math.PI / 2]) {
    b.at(0, 0, 0, turn, () => {
      for (const facing of [0, Math.PI]) {
        b.at(0, 0, 0, facing, () => {
          b.quad([-0.3, 0, 0], [0, -0.04, 0], [0.3, 0, 0], [0, 0.04, 0], paint);
          b.quad([0, -0.24, 0], [0.04, 0, 0], [0, 0.24, 0], [-0.04, 0, 0], paint);
        });
      }
    });
  }
  return b.build();
}

export function createHall(host: WorldHost, origin: Origin, isNight: boolean): Hall {
  const { budget, materials, mixer, haptics } = host;
  const material = materials.get('interiors');
  const people: HallPeople = staffHall(origin);
  const [below, above] = [0, 100].map((y) => movedBlockers(hallBlockers(y), origin));
  const meshes: Mesh[] = [];
  const stone: Mesh[] = [];
  const warm = new Map<Mesh, number>();
  let isShown = false;
  let section = 0;
  let work: Generator<void, BufferGeometry> | null = null;
  let toys: { readonly stamp: Stamp; readonly confetti: Confetti; readonly flash: Mesh } | null =
    null;
  let feetY = 0;
  let throwInS = 0;
  let cheerInS = 0;
  let flashInS = 3;
  let flashedForS = 0;
  const hand = { x: 0, y: 0, z: 0 };

  function add(name: string, mesh: Mesh): void {
    mesh.name = name;
    mesh.castShadow = false;
    // The sun is on its way through the city above.
    mesh.receiveShadow = false;
    budget.addMergedStatic(name, mesh, NOTE);
    meshes.push(mesh);
  }

  function furnish(): void {
    const stamp = createStamp(material, origin);
    for (const mesh of stamp.meshes) add(mesh.name, mesh);
    const confetti = createConfetti(material, (x, y, z) => hallFloorAt(x, z, y) ?? 0);
    add('hall-confetti', confetti.mesh);
    confetti.mesh.position.set(origin.x, origin.y, origin.z);
    const flash = new Mesh(flashOfLight(), material);
    add('hall-flash', flash);
    flash.position.set(origin.x + FLASH.x, origin.y + FLASH.y, origin.z + MIDDLE_M + FLASH.z);
    flash.visible = false;
    toys = { stamp, confetti, flash };
  }

  /** From the middle of the hall. */
  const local = ({ player }: WorldFrame): { x: number; y: number; z: number } => ({
    x: player.x - origin.x,
    y: player.y - origin.y,
    z: player.z - origin.z,
  });

  function photograph(): void {
    if (toys === null) return;
    flashInS = 5 + Math.random() * 6;
    toys.flash.visible = true;
    flashedForS = 0;
    toys.flash.rotation.z = Math.random() * 0.8;
    mixer.cue('uiMove');
  }

  const room: Room = {
    id: HALL_ID,
    floorAt(x, z): number | null {
      const floor = hallFloorAt(x - origin.x, z - origin.z, feetY);
      return floor === null ? null : origin.y + floor;
    },
    get blockers() {
      return (hallBlockers(feetY) === hallBlockers(0) ? below : above) ?? [];
    },
    armClear: (from, to) =>
      armInHall(
        { x: from.x - origin.x, y: from.y - origin.y, z: from.z - origin.z },
        { x: to.x - origin.x, y: to.y - origin.y, z: to.z - origin.z },
      ),
  };

  return {
    room,
    people: people.staged,

    build(forMs): boolean {
      const until = performance.now() + forMs;
      while (section < SECTIONS.length && performance.now() < until) {
        work ??= buildSection(section, isNight);
        const { done, value } = work.next();
        if (done !== true) continue;
        const mesh = new Mesh(value, material);
        add(`hall-${String(section)}`, mesh);
        mesh.position.set(origin.x, origin.y, origin.z + MIDDLE_M);
        mesh.frustumCulled = false;
        warm.set(mesh, WARM_FRAMES);
        stone.push(mesh);
        work = null;
        section += 1;
        // One of them on its way to the graphics card is enough for a frame.
        break;
      }
      if (section < SECTIONS.length) return false;
      if (toys === null) furnish();
      return true;
    },

    welcome(): void {
      feetY = 0;
    },

    show(shown): void {
      isShown = shown;
      for (const [mesh, frames] of warm) {
        if (frames > 0) warm.set(mesh, frames - 1);
        else {
          warm.delete(mesh);
          mesh.frustumCulled = true;
        }
      }
      for (const mesh of stone) mesh.visible = shown || warm.has(mesh);
      // What can be moved decides for itself, and only once there is somebody to move it.
      if (toys === null || shown) return;
      for (const mesh of [...toys.stamp.meshes, toys.confetti.mesh, toys.flash]) {
        mesh.visible = false;
      }
    },

    isInside(frame): boolean {
      const { x, y, z } = local(frame);
      return Math.abs(y - 3) < 9 && hallFloorAt(x, z, y) !== null;
    },

    update(frame): void {
      const deltaS = frame.held ? 0 : frame.deltaS;
      const { x, y, z } = local(frame);
      feetY = y;
      if (toys === null || !isShown) return;
      people.update(deltaS);
      throwInS -= deltaS;
      cheerInS -= deltaS;
      const flashedS = flashInS;
      flashInS -= deltaS;
      if (toys.flash.visible && deltaS > 0) {
        flashedForS += deltaS;
        toys.flash.visible = flashedForS < FLASH_S;
      } else if (flashedS > 0 && flashInS <= 0) photograph();
      hand.x = x;
      hand.y = y + 1.05;
      hand.z = z - MIDDLE_M;
      toys.stamp.update(deltaS, hand, (moment) => {
        if (moment === 'hit') {
          mixer.cue('buildPlace', { strength: 0.9 });
          haptics.play('lockHit');
        } else mixer.cue(moment === 'taken' ? 'mapOpen' : 'putDown', { strength: 0.7 });
      });
      toys.confetti.update(deltaS);
    },

    offer(frame): HallToy | null {
      if (toys === null) return null;
      const { x, y, z } = local(frame);
      if (y < 1 && Math.hypot(x - STAMP_FROM.x, z - STAMP_FROM.z) < STAMP_REACH_M) {
        return toys.stamp.isBusy ? null : 'stamp';
      }
      const farM = Math.hypot(x - COUPLE.x, z - MIDDLE_M - COUPLE.z);
      const isNear = farM > THROW_M.least && farM < THROW_M.most;
      return isNear && throwInS <= 0 ? 'confetti' : null;
    },

    play(toy, frame): void {
      if (toys === null) return;
      if (toy === 'stamp') {
        mixer.cue('pickup', { strength: 0.6 });
        toys.stamp.press();
        return;
      }
      const { x, y, z } = local(frame);
      const heading = Math.atan2(COUPLE.x - x, MIDDLE_M + COUPLE.z - z);
      const farM = Math.hypot(COUPLE.x - x, MIDDLE_M + COUPLE.z - z);
      toys.confetti.throw(
        x + Math.sin(heading) * 0.45,
        y + 1.35,
        z + Math.cos(heading) * 0.45,
        heading,
        Math.min(5.2, farM),
      );
      throwInS = THROW_AGAIN_S;
      mixer.cue('swing', { strength: 0.6 });
      mixer.cue('bagged', { strength: 0.6 });
      if (cheerInS > 0) return;
      cheerInS = CHEER_AGAIN_S;
      const at = { x: origin.x + COUPLE.x, z: origin.z + MIDDLE_M + COUPLE.z };
      mixer.cue('laugh', { at, delayS: 0.45 });
      mixer.cue('applause', { strength: 0.6, delayS: 0.7 });
      flashInS = 0.55;
    },

    dispose(): void {
      for (const mesh of meshes) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
      meshes.length = 0;
      warm.clear();
      toys = null;
      work = null;
    },
  };
}
