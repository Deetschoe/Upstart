/** The big screen of an office with a tournament on: what is on it, and a pad for the player. */

import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Vector3Like,
} from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { RallyEvent } from './rally.js';
import { createCup } from './rally-cup.js';
import { createRallyPanel, type RallyPanel } from './rally-panel.js';
import { paintCup, paintWaiting } from './rally-picture.js';

/** In metres of the room. */
export interface Arena {
  readonly screen: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly w: number;
    readonly h: number;
  };
  /** The free pad: on the back of the sofa, where whoever comes from the desks finds it. */
  readonly pad: { readonly x: number; readonly z: number };
}

const SCREEN_PX = Object.freeze({ w: 400, h: 225 });
/** A picture is sent to the graphics card this often, and not at all from the far end. */
const PICTURE_S = 1 / 30;
const WATCHED_FROM_M = 16;

export interface RallyCorner {
  /** The picture for this room, for the layer to show and to take away again. */
  screen(arena: Arena, origin: Vector3Like): Mesh;
  play(onClose: () => void): RallyPanel;
  /**
   * `panel` is the one from {@link play}, while the player has it. Without `hasCrew` there is
   * nobody in the room to play while he does not.
   */
  step(deltaS: number, player: Vector3Like, panel: RallyPanel | null, hasCrew: boolean): void;
  dispose(): void;
}

export function createRallyCorner(
  host: WorldHost,
  /** The player has lost a game, or has won them all. */
  onOver?: (hasCup: boolean) => void,
): RallyCorner {
  const { mixer } = host;
  const cup = createCup(Math.random);
  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_PX.w;
  canvas.height = SCREEN_PX.h;
  const brush = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // It is painted thirty times a second: smaller copies of it would cost more than the picture.
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter;
  const material = new MeshBasicMaterial({ map: texture });
  material.name = 'rally-screen';
  let at: Vector3Like | null = null;
  let sinceS = PICTURE_S;
  let isWaiting = false;

  function sound(event: RallyEvent, isPlaying: boolean, where: Vector3Like): void {
    // Out of the loudspeakers for whoever only watches, and in the hands of whoever plays.
    const from = isPlaying ? {} : { at: { x: where.x, z: where.z } };
    const loud = isPlaying ? 1 : 0.5;
    if (event === 'hit') mixer.cue('key', { ...from, strength: 0.7 * loud });
    else if (event === 'point') mixer.cue('uiSelect', { ...from, strength: 0.8 * loud });
    else if (event === 'won') {
      const isLost = cup.stage === 'out';
      mixer.cue(isLost ? 'laugh' : 'applause', { ...from, strength: 0.7 * loud, delayS: 0.1 });
      if (cup.stage === 'cup') {
        mixer.cue('objectiveDone', { delayS: 0.4 });
        host.note('The cup is yours. It is made of chocolate, and it was.');
      }
    }
  }

  return {
    screen({ screen: { x, y, z, w, h } }, origin): Mesh {
      const mesh = new Mesh(new PlaneGeometry(w, h), material);
      mesh.name = 'company-room-game';
      mesh.position.set(origin.x + x, origin.y + y, origin.z + z);
      // On the back wall, towards the elevator.
      mesh.rotation.y = Math.PI;
      mesh.castShadow = mesh.receiveShadow = false;
      at = mesh.position;
      sinceS = PICTURE_S;
      isWaiting = false;
      return mesh;
    },
    play(onClose): RallyPanel {
      cup.join();
      return createRallyPanel({ host, cup, onClose });
    },
    step(deltaS, player, panel, hasCrew): void {
      if (at === null) return;
      const isPlaying = panel !== null;
      if (!isPlaying && cup.stage !== 'watching') cup.leave();
      if (!isPlaying && Math.hypot(player.x - at.x, player.z - at.z) > WATCHED_FROM_M) return;
      if (!isPlaying && !hasCrew) {
        if (isWaiting || brush === null) return;
        isWaiting = true;
        paintWaiting(brush, canvas.width, canvas.height);
        texture.needsUpdate = true;
        return;
      }
      isWaiting = false;
      const event = cup.step(deltaS, panel?.move ?? 0);
      if (event !== null) {
        sound(event, isPlaying, at);
        panel?.heard(event);
        if (event === 'won' && (cup.stage === 'out' || cup.stage === 'cup')) {
          onOver?.(cup.stage === 'cup');
        }
      }
      sinceS += deltaS;
      if (sinceS < PICTURE_S || brush === null) return;
      sinceS = 0;
      paintCup(brush, canvas.width, canvas.height, cup);
      texture.needsUpdate = true;
    },
    dispose(): void {
      texture.dispose();
      material.dispose();
    },
  };
}
