/**
 * Lying down, going to sleep and getting up again, seen from the pillow. The picture closes the
 * way eyes do, from above and below, and what changes overnight changes while they are shut.
 */

import { Quaternion, type Vector3, type PerspectiveCamera } from 'three';

import { playHomeSound } from './sounds.js';

/** Seconds from the edge of the bed: down, one slow blink, shut, and up again in the morning. */
const LIE_S = 1.5;
const BLINK_S = 1.7;
const SHUT_S = 2.9;
const NIGHT_S = 3.3;
const OPEN_S = 5.4;
const WAKE_S = 6.9;
const RISE_S = 7.1;
const END_S = 8.3;
/** From here on the picture is seen from inside the head, and nobody stands beside the bed. */
const IN_HEAD = 0.3;
/** Pulled over the edge of the screen, or its corners would show between two curved lids. */
const LID = '76%';

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const eased = (from: number, to: number, at: number): number => {
  const t = clamp((at - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How far the lids are down, `0`–`1`. */
export function lidsAt(atS: number): number {
  if (atS < BLINK_S) return 0;
  if (atS < SHUT_S) {
    // Once halfway, not quite up again, and then for good.
    const blink = eased(BLINK_S, 2.05, atS) * (1 - eased(2.05, 2.4, atS)) * 0.55;
    return Math.max(blink, eased(2.3, SHUT_S, atS));
  }
  if (atS < OPEN_S) return 1;
  const first = eased(OPEN_S, OPEN_S + 0.45, atS) * 0.4;
  const again = eased(OPEN_S + 0.55, WAKE_S, atS);
  return 1 - Math.max(first, again);
}

/** How much of the camera is on the pillow, `0`–`1`. */
export const lyingAt = (atS: number): number =>
  atS < RISE_S ? eased(0, LIE_S, atS) : 1 - eased(RISE_S, END_S, atS);

export interface Bed {
  readonly eye: Readonly<Vector3>;
  readonly to: Readonly<Vector3>;
}

export interface FallingAsleep {
  readonly isOn: boolean;
  /** The picture comes from the pillow. */
  readonly inSeat: boolean;
  /** Eyes shut: whatever is rebuilt now is not seen. */
  readonly isDark: boolean;
  /** @param isStill Somebody who asked for less movement only closes their eyes. */
  start(bed: Bed, isStill: boolean, atNight: () => void): void;
  update(deltaS: number, camera: PerspectiveCamera | null): void;
  /** Wide awake, wherever that is. */
  stop(): void;
  dispose(): void;
}

export function createFallingAsleep(container: HTMLElement): FallingAsleep {
  const lids = ([1, -1] as const).map((way) => {
    const lid = document.createElement('div');
    const edge = way > 0 ? 'top' : 'bottom';
    const round = way > 0 ? '0 0 50% 50%/0 0 22% 22%' : '50% 50% 0 0/22% 22% 0 0';
    lid.style.cssText =
      `position:absolute;left:-8%;right:-8%;${edge}:0;height:${LID};z-index:57;display:none;` +
      `background:#07080c;border-radius:${round};box-shadow:0 0 60px 30px #07080c;pointer-events:none`;
    container.append(lid);
    return { lid, way };
  });
  let atS: number | null = null;
  let bed: Bed | null = null;
  let still = false;
  let night: (() => void) | null = null;
  const played = new Set<string>();
  const lookOut = new Quaternion();
  const standing = new Quaternion();

  function sound(name: 'bed' | 'dream' | 'morning', fromS: number): void {
    if (atS === null || atS < fromS || played.has(name)) return;
    played.add(name);
    playHomeSound(name);
  }
  function draw(shut: number): void {
    for (const { lid, way } of lids) {
      lid.style.display = shut <= 0 ? 'none' : 'block';
      // The soft edge is outside of the lid, so it starts a little farther away.
      lid.style.transform = `translateY(${String(-way * (1 - shut) * 118)}%)`;
    }
  }

  return {
    get isOn() {
      return atS !== null;
    },
    get inSeat() {
      return atS !== null && !still && lyingAt(atS) > IN_HEAD;
    },
    get isDark() {
      return atS !== null && atS >= SHUT_S && atS < OPEN_S;
    },
    start(where, isStill, atNight): void {
      bed = where;
      still = isStill;
      night = atNight;
      // Without the way down there is nothing to wait for before the eyes close.
      atS = isStill ? BLINK_S : 0;
      played.clear();
    },
    update(deltaS, camera): void {
      if (atS === null || bed === null) return;
      // A long frame is the one that built the morning. It does not get to skip any of it.
      atS += Math.min(deltaS, 0.05);
      sound('bed', 0.35);
      sound('dream', 2.5);
      sound('morning', OPEN_S);
      if (night !== null && atS >= NIGHT_S) {
        const act = night;
        night = null;
        act();
      }
      draw(lidsAt(atS));
      const lying = lyingAt(atS);
      if (camera !== null && !still && lying > 0) {
        // The camera comes from behind the player every frame, so this leads there and back.
        standing.copy(camera.quaternion);
        camera.position.lerp(bed.eye, lying);
        const { x, y, z } = camera.position;
        camera.position.copy(bed.eye);
        camera.lookAt(bed.to);
        lookOut.copy(camera.quaternion);
        camera.position.set(x, y, z);
        camera.quaternion.copy(standing).slerp(lookOut, lying);
      }
      if (atS >= (still ? WAKE_S : END_S)) {
        atS = null;
        draw(0);
      }
    },
    stop(): void {
      atS = null;
      night = null;
      draw(0);
    },
    dispose(): void {
      for (const { lid } of lids) lid.remove();
    },
  };
}
