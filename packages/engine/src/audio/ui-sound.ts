/**
 * What menus sound like.
 *
 * Their own audio context, because the main menu is up before there is a game to have a mixer,
 * and because pausing stops the game's: the pause menu would be the one silent screen.
 */

import { keepAwake } from './awake.js';
import { CUE_BANK } from './cue-bank.js';
import { createCuePlayer, type CuePlayer } from './cue-player.js';
import type { CueName } from './cues.js';
import type { ControllerRoute } from './mixer.js';

/** The four things `ui/menu-pad.ts` reports, and `adjust`. */
export type MenuSound = 'move' | 'confirm' | 'adjust' | 'back' | 'denied';

const MENU_CUES: Readonly<Record<MenuSound, CueName>> = Object.freeze({
  move: 'uiMove',
  confirm: 'uiSelect',
  adjust: 'uiSelect',
  back: 'uiBack',
  denied: 'uiDenied',
});

/** After the first screen has settled: nobody is waiting for a click. */
const PREPARE_AFTER_MS = 1500;
/** A context that takes longer than this to wake up has missed the press it was woken by. */
const LATE_MS = 250;

export interface UiSound {
  play(name: CueName): boolean;
  /** The same, for a sound that is made rather than kept: `make` puts it into `out`, now. */
  synth(make: (context: BaseAudioContext, out: AudioNode) => void): void;
  /**
   * Whether it is running already. The first sound of all costs a frame, which an answer to a
   * press may and a sound nobody asked for may not.
   */
  isAwake(): boolean;
  menu(kind: MenuSound): void;
  /** Fetches the menu sounds, once, a moment from now. */
  prepare(): void;
  setLevel(gain: number): void;
  setRoute(route: ControllerRoute | null): void;
}

/** `setSinkId` on a context is newer than the type library knows. */
interface Routable {
  setSinkId(id: string): Promise<void>;
}

function isRoutable(context: object): context is Routable {
  return 'setSinkId' in context && typeof context.setSinkId === 'function';
}

function createUiSound(): UiSound {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let player: CuePlayer | null = null;
  let level = 1;
  let sinkId = '';
  let prepared = false;

  function route(): void {
    if (context !== null && isRoutable(context)) {
      // Refused is the computer's own speakers, which is where it was.
      void context.setSinkId(sinkId).catch(() => undefined);
    }
  }

  function ensure(): CuePlayer | null {
    if (player === null && typeof AudioContext !== 'undefined') {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = level;
      master.connect(context.destination);
      player = createCuePlayer(context, master, CUE_BANK);
      if (sinkId !== '') route();
      const awake = context;
      keepAwake({
        wake: () => {
          if (awake.state !== 'running') void awake.resume().catch(() => undefined);
        },
        rest: () => void awake.suspend().catch(() => undefined),
      });
    }
    return player;
  }

  /** Now, or as soon as a sleeping context has woken, unless that is too late to be an answer. */
  function whenAwake(awake: AudioContext, sound: () => void): void {
    if (awake.state === 'running') {
      sound();
      return;
    }
    const askedMs = performance.now();
    void awake.resume().then(
      () => {
        if (performance.now() - askedMs < LATE_MS) sound();
      },
      () => undefined,
    );
  }

  function play(name: CueName): boolean {
    const ready = ensure();
    if (ready === null || context === null) return false;
    if (context.state === 'running') return ready.play(name);
    whenAwake(context, () => ready.play(name));
    return true;
  }

  return {
    play,
    synth(make) {
      ensure();
      const [awake, out] = [context, master];
      if (awake === null || out === null) return;
      whenAwake(awake, () => {
        make(awake, out);
      });
    },
    isAwake: () => context?.state === 'running',
    menu(kind) {
      play(MENU_CUES[kind]);
    },
    prepare() {
      if (prepared || typeof AudioContext === 'undefined') return;
      prepared = true;
      setTimeout(() => void CUE_BANK.load('ui'), PREPARE_AFTER_MS);
    },
    setLevel(gain) {
      level = gain;
      if (context !== null) master?.gain.setTargetAtTime(gain, context.currentTime, 0.02);
    },
    setRoute(next) {
      // One place at a time: on both, a menu stays on the computer.
      const wanted = next === null || next.computerToo ? '' : next.sinkId;
      if (wanted === sinkId) return;
      sinkId = wanted;
      route();
    },
  };
}

export const uiSound: UiSound = createUiSound();
