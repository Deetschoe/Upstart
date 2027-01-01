/**
 * The Web Audio adapter: decode once, play many, and never let a sound break the game.
 *
 * This is the only file in the engine that touches `AudioContext`, and it is deliberately the
 * dullest part of the audio layer — the decisions about *which* sound and *how fast* live in
 * `sfx.ts`, `motion-sound.ts` and `handbrake-sound.ts`, where they are testable in Node. What
 * is here is the part that cannot be: buffers, nodes and the browser's autoplay policy.
 *
 * ## Three rules
 *
 * **Silence is always an acceptable outcome.** A failed fetch, a codec the browser will not
 * decode, a context the user's browser refuses to resume — every one of them ends in a sound
 * that does not play, never in a throw. Audio is the one subsystem where degrading is strictly
 * better than reporting, because the game underneath it still works perfectly.
 *
 * **Nothing is heard before a gesture.** Browsers start an `AudioContext` suspended and will
 * not resume it except from a user gesture. The context is built at construction and resumed
 * from the first pointer or key event, which in this game is the same gesture that takes
 * pointer lock — so by the time anything can happen, sound is running.
 *
 * **Two kinds of sound.** `play` and `loop` are the first dozen recordings, all of them the
 * player's own body or car and so at the ear by definition. `cue` and `cueLoop` are the sound
 * pack: two hundred and some more, fetched after the game is up, and heard from where they are
 * when they are given a place. `cues.ts` lists them; `cue-player.ts` plays them, into the same
 * master level and the same outputs.
 *
 * **Two ways out.** What belongs to the world goes into `world`, on the tape of `tape.ts` and
 * through the air of `slow-room.ts`, so that slowed time is heard on all of it at once. Jingles
 * and the menus go past both.
 *
 * What other people say is made on the spot, and `voices.ts` works out how loud and from which
 * side: this file is only told a gain and a pan.
 */

import { deviceProfile } from '../render/device-profile.js';
import { keepAwake } from './awake.js';
import { HORN_VOICES, startHorn, type HeldHorn, type HornKind } from './car-horn.js';
import { createChaseMusic, hasOwnChaseMusic } from './chase-music.js';
import { CHASE_SETTINGS } from './chase-settings.js';
import { CUE_BANK } from './cue-bank.js';
import { createCuePlayer, type CueLoop, type CueOptions } from './cue-player.js';
import type { Listener } from './cue-choice.js';
import { CUES, type CueGroup, type CueName } from './cues.js';
import { FETCHED_LATE, SFX, SOUND_NAMES, type SoundName } from './sfx.js';
import { createSlowRoom } from './slow-room.js';
import { loadSpeechLevel } from './speech-level.js';
import { createTape } from './tape.js';
import { uiSound } from './ui-sound.js';

export interface PlayOptions {
  /** Seconds to wait before the sound starts. Scheduled on the audio clock, not a timer. */
  readonly delayS?: number;
  /** Playback rate. Moves pitch and duration together, which is the point of using it. */
  readonly rate?: number;
  /** Multiplier on the sound's catalogue gain. */
  readonly gain?: number;
}

export interface LoopOptions extends PlayOptions {
  /** Seconds to fade up from silence. `0` starts at full level. */
  readonly fadeInS?: number;
}

/** A sound that is playing. Every method is safe to call after it has stopped. */
export interface Sound {
  /**
   * @param smoothS Time constant for the change. Stepping a rate discontinuously on a running
   * buffer is audible as a click, so the default glides.
   */
  setRate(rate: number, smoothS?: number): void;
  setGain(gain: number, fadeS?: number): void;
  stop(fadeS?: number): void;
}

export interface Mixer {
  /** Resolves when the sounds of the first load are decoded, or given up on. */
  readonly ready: Promise<void>;
  /** One-shot. Returns `null` if the sound is not decoded yet, or if audio is unavailable. */
  play(name: SoundName, options?: PlayOptions): Sound | null;
  /**
   * Starts a loop, which keeps running until it is stopped.
   *
   * Unlike {@link play}, this waits for the buffer: a loop is a *state* — walking, driving —
   * and a state that failed to make a sound because a decode was 200 ms late would stay silent
   * for as long as it lasted. The handle is returned immediately and works either way.
   */
  loop(name: SoundName, options?: LoopOptions): Sound;
  /** Master level, `0`–`1`. Applied to everything, including loops already running. */
  setMasterGain(gain: number): void;
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  /**
   * Sends the mix to a controller's speaker as well as, or instead of, the computer's.
   *
   * @returns Whether the controller is now playing. `false` leaves the computer playing alone,
   * so a refusal is never silence.
   */
  setController(route: ControllerRoute | null): Promise<boolean>;
  /**
   * A shop-door bell, synthesised rather than sampled. Here and not beside the door because it
   * has to share the master gain and the output everything else is sent to.
   */
  doorChime(): void;
  /**
   * A bell on a spring, and after it a music box behind a door. Synthesised for the same reason.
   * Each note is played `atS` seconds from now.
   */
  musicBox(notes: readonly { readonly hz: number; readonly atS: number }[]): void;
  /** A car horn, or at the top of its range a bicycle bell. Synthesised for the same reason. */
  horn(options: HornOptions): void;
  /** The horn of whatever somebody is driving, until it is let go of. The player's own is at 0. */
  holdHorn(kind: HornKind, gain: number, pan?: number): HeldHorn;
  /**
   * Somebody talking, from samples made on the spot. One channel, and never a loop.
   *
   * @returns `null` where there is no audio to be had.
   */
  speech(samples: Float32Array, rateHz: number, at: SpeechPlace): SpeechSound | null;
  /** How loud people talk next to everything else, `0`–`1`. The master level still applies. */
  readonly speechLevel: number;
  setSpeechLevel(level: number): void;
  /**
   * One sound from the pack, by what happened. See `cues.ts` for the names.
   *
   * @returns Whether it was dealt with. `false` is not loaded yet, for a caller with an older
   * sound to play instead.
   */
  cue(name: CueName, options?: CueOptions): boolean;
  /** The same for one that lasts. It starts when its file arrives. */
  cueLoop(name: CueName, options?: CueOptions & { readonly fadeInS?: number }): CueLoop;
  /** Whether a group has arrived. */
  cuesReady(group: CueGroup): boolean;
  /** Fetches a group, after any asked for before it. */
  loadCues(group: Exclude<CueGroup, 'ambience'>): void;
  /** Where cues with a place are heard from. */
  listen(ear: Listener): void;
  /** Somewhere this far from the listener, in any direction. */
  earshot(awayM: number): { readonly x: number; readonly z: number };
  /**
   * Fetches and decodes one more file, for recordings too many to load with the rest. `null`
   * where it cannot be had. Goes through the same master level as everything else.
   */
  loadClip(url: string): Promise<Clip | null>;
  /** Tries to start audio now. For gestures the DOM does not report, like a gamepad button. */
  wake(): void;
  /**
   * Freezes every sound where it is, for a paused game, or lets them carry on.
   *
   * The whole context stops rather than the master gain going to zero, so a loop resumes on the
   * note it stopped on and an impact scheduled a moment before the pause still lands after it.
   */
  setPaused(paused: boolean): void;
  /** The music of being wanted, by the number of stars. `0` fades it out. */
  chase(stars: number): void;
  /** Quieter, behind a menu that does not stop the world. */
  duckChase(isDucked: boolean): void;
  /**
   * Slows the world's sound to `rate`, with its pitch, and dulls it, with a heartbeat under it.
   * `1` lets it go. Jingles and menus keep their speed.
   */
  slow(rate: number): void;
  dispose(): void;
}

export interface SpeechPlace {
  readonly gain: number;
  /** `-1` on the left to `1` on the right. */
  readonly pan: number;
}

export interface SpeechSound {
  place(gain: number, pan: number): void;
  /** At once, which is a fade too short to hear as one. */
  stop(fadeS?: number): void;
  /** How much of it has been heard, which is less than the clock says while time is slowed. */
  playedS?(): number;
}

/** A recording the caller keeps. Dropping it frees it. */
export interface Clip {
  readonly durationS: number;
  play(gain: number): Sound;
}

export interface HornOptions {
  readonly hz: number;
  readonly gain: number;
  readonly beeps: number;
  /** Of each beep. */
  readonly lengthS: number;
}

export interface ControllerRoute {
  /** The controller's `MediaDeviceInfo.deviceId`. */
  readonly sinkId: string;
  readonly computerToo: boolean;
}

/** How long the pitch of the world takes to fall, a little after the world itself. */
const SLOW_S = 0.45;
/** One over the 1.546 a browser gives back to a compressor set like the one below. */
const CEILING_TRIM = 0.647;
/** How quickly a rate change glides by default, as a `setTargetAtTime` time constant. */
const RATE_SMOOTH_S = 0.06;

/** A gain ramp of exactly zero is a step, and a step on a running buffer clicks. */
const MIN_FADE_S = 0.005;

const NOOP_SOUND: CueLoop = Object.freeze({
  setRate(): void {},
  setGain(): void {},
  setAt(): void {},
  stop(): void {},
});

const NOOP_HORN: HeldHorn = Object.freeze({
  place(): void {},
  stop(): void {},
});

/**
 * A mixer that makes no sound and never fails.
 *
 * Returned when there is no `AudioContext` — a headless test, an old browser, a hardened
 * embedding. Every caller in the runtime is written against this shape, so nothing needs a
 * null check at the call site.
 */
export function createSilentMixer(): Mixer {
  return {
    ready: Promise.resolve(),
    play: () => null,
    loop: () => NOOP_SOUND,
    setMasterGain: () => {},
    muted: false,
    setMuted: () => {},
    setController: () => Promise.resolve(false),
    doorChime: () => {},
    musicBox: () => {},
    horn: () => {},
    holdHorn: () => NOOP_HORN,
    speech: () => null,
    speechLevel: 1,
    setSpeechLevel: () => {},
    cue: () => false,
    cueLoop: () => NOOP_SOUND,
    cuesReady: () => false,
    loadCues: () => {},
    listen: () => {},
    earshot: () => ({ x: 0, z: 0 }),
    loadClip: () => Promise.resolve(null),
    wake: () => {},
    setPaused: () => {},
    chase: () => {},
    duckChase: () => {},
    slow: () => {},
    dispose: () => {},
  };
}

export function createMixer(): Mixer {
  if (typeof AudioContext === 'undefined') {
    return createSilentMixer();
  }

  const context = new AudioContext();
  const master = context.createGain();
  /** Closed while the controller plays alone. After `master`, so muting still mutes both. */
  const computer = context.createGain();
  master.connect(computer);
  computer.connect(context.destination);

  // Everything goes in here and not into `master`. A fight beside a bin bursting is a dozen
  // sounds at once, and past full scale they crackle.
  const ceiling = context.createDynamicsCompressor();
  ceiling.threshold.value = -9;
  ceiling.knee.value = 6;
  ceiling.ratio.value = 12;
  ceiling.attack.value = 0.002;
  ceiling.release.value = 0.12;
  // Browsers turn a compressor's output back up by themselves. This takes that off again.
  const trim = context.createGain();
  trim.gain.value = CEILING_TRIM;
  ceiling.connect(trim).connect(master);
  const tape = createTape(context);
  const slowRoom = createSlowRoom(context, ceiling, tape);
  const world = slowRoom.input;
  const cues = createCuePlayer(context, world, CUE_BANK, tape);
  /** For what the world does not play: an objective done sounds the same at any speed. */
  const jingles = createCuePlayer(context, ceiling, CUE_BANK);
  let slowRate = 1;
  let heartbeat: CueLoop | null = null;
  const chase = createChaseMusic(context, world, { hasOwnTracks: hasOwnChaseMusic, tape });
  chase.setGain(CHASE_SETTINGS.gain);
  const unwatchChase = CHASE_SETTINGS.watch(() => {
    chase.setGain(CHASE_SETTINGS.gain);
  });
  let ear: Listener = { x: 0, z: 0, forwardX: 0, forwardZ: -1 };

  /** Everybody else's voice, on its own level under the master one. */
  const talk = context.createGain();
  let speechLevel = loadSpeechLevel();
  talk.gain.value = speechLevel;
  talk.connect(world);

  let masterGain = 1;
  let muted = false;
  let disposed = false;
  let paused = false;

  /**
   * The second output: the mix as a stream, played by an element pointed at another device.
   *
   * An element rather than `AudioContext.setSinkId`, because that moves the one destination a
   * context has and so could never play in both places. Built on first use.
   */
  let controller: { readonly tap: GainNode; readonly element: HTMLAudioElement } | null = null;

  function controllerOutput(): NonNullable<typeof controller> {
    if (controller === null) {
      const tap = context.createGain();
      // Mono. The speaker is wired to one channel only, and half of every stereo sound would
      // be missing from it.
      tap.channelCount = 1;
      tap.channelCountMode = 'explicit';
      const stream = context.createMediaStreamDestination();
      tap.connect(stream);
      const element = new Audio();
      element.srcObject = stream.stream;
      controller = { tap, element };
    }
    return controller;
  }

  function closeController(): void {
    if (controller !== null) {
      master.disconnect(controller.tap);
      controller.element.pause();
      controller.element.srcObject = null;
      controller = null;
    }
    computer.gain.setTargetAtTime(1, context.currentTime, 0.02);
  }

  /**
   * One entry per sound, resolving to its buffer or to `null` if it could not be loaded.
   *
   * A promise rather than the buffer, so `loop` can wait on a decode without the caller
   * knowing there was one. Started immediately: the files total about half a megabyte, are served
   * from the same origin as everything else, and a fetch that overlaps the character GLB costs
   * nothing that is on the critical path to the first frame.
   */
  const buffers = new Map<SoundName, Promise<AudioBuffer | null>>();
  const decoded = new Map<SoundName, AudioBuffer>();
  for (const name of SOUND_NAMES) {
    if (name !== FETCHED_LATE) {
      void fetchSound(name);
    }
  }

  /** One request for each, however often it is asked for. */
  function fetchSound(name: SoundName): Promise<AudioBuffer | null> {
    let loading = buffers.get(name);
    if (loading === undefined) {
      loading = decode(SFX[name].url).then((buffer) => {
        if (buffer !== null) decoded.set(name, buffer);
        return buffer;
      });
      buffers.set(name, loading);
    }
    return loading;
  }

  async function decode(url: string): Promise<AudioBuffer | null> {
    try {
      // Behind the character and the street, which are what the player is waiting for.
      const response = await fetch(url, { priority: 'low' });
      if (!response.ok) {
        throw new Error(`HTTP ${String(response.status)}`);
      }
      return await unpack(await response.arrayBuffer());
    } catch (error: unknown) {
      // Warned once per file, at load, rather than on every attempt to play it: a missing
      // punch sound would otherwise print sixty lines a second while you punch.
      console.warn(`Sound unavailable, continuing without it: ${url}`, error);
      return null;
    }
  }

  /**
   * On a phone at the rate of the other sounds and with one channel, which its two speakers a
   * hand apart are not worse for: as they come, these few take as much as all the others.
   */
  async function unpack(bytes: ArrayBuffer): Promise<AudioBuffer> {
    const { isPhone, soundHz } = deviceProfile();
    if (!isPhone) return context.decodeAudioData(bytes);
    const wide = await new OfflineAudioContext(1, 1, soundHz).decodeAudioData(bytes);
    if (wide.numberOfChannels !== 2) return wide;
    const flat = new AudioBuffer({ length: wide.length, sampleRate: wide.sampleRate });
    const [left, right] = [wide.getChannelData(0), wide.getChannelData(1)];
    flat.copyToChannel(
      left.map((value, i) => (value + (right[i] ?? 0)) / 2),
      0,
    );
    return flat;
  }

  const ready: Promise<void> = Promise.all(buffers.values()).then(() => undefined);

  function startPlayback(): void {
    if (paused) {
      return;
    }
    void context.resume().catch(() => {
      // A browser that refuses to resume leaves a silent game, which is the fallback the whole
      // file is built around. There is nothing useful to do and nothing worth logging.
    });
    // Subject to the same policy, and restored from a saved choice before any gesture.
    void controller?.element.play().catch(() => undefined);
  }

  const stopListening = keepAwake({
    wake: () => {
      if (context.state !== 'running') startPlayback();
    },
    rest: () => {
      void context.suspend().catch(() => undefined);
    },
  });

  /** `null` is a recording from outside the catalogue, which is already at its own level. */
  function level(name: SoundName | null, gain: number | undefined): number {
    return (name === null ? 1 : SFX[name].gain) * (gain ?? 1);
  }

  /** Wires a buffer through its own gain node and returns the handle that owns both. */
  function start(
    name: SoundName | null,
    buffer: AudioBuffer,
    options: LoopOptions,
    looping: boolean,
  ): Sound {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = looping;
    source.playbackRate.value = options.rate ?? 1;

    const gain = context.createGain();
    const target = level(name, options.gain);
    const at = context.currentTime + (options.delayS ?? 0) / tape.rate;
    const fadeInS = options.fadeInS ?? 0;
    if (fadeInS > 0) {
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(target, at + fadeInS);
    } else {
      gain.gain.setValueAtTime(target, at);
    }

    source.connect(gain);
    gain.connect(world);
    tape.hold(source);
    source.start(at);

    let live = true;
    // One-shots free themselves; a loop only ends when it is stopped.
    source.onended = (): void => {
      live = false;
      source.disconnect();
      gain.disconnect();
    };

    return {
      setRate(rate: number, smoothS: number = RATE_SMOOTH_S): void {
        if (live) {
          source.playbackRate.setTargetAtTime(rate, context.currentTime, Math.max(smoothS, 1e-3));
        }
      },
      setGain(next: number, fadeS: number = 0.05): void {
        if (live) {
          const now = context.currentTime;
          // Anchored at the current value first: without it, a ramp scheduled over a previous
          // ramp starts from wherever the last `setValueAtTime` left the automation curve,
          // which is a jump.
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(level(name, next), now + Math.max(fadeS, MIN_FADE_S));
        }
      },
      stop(fadeS: number = 0.05): void {
        if (!live) {
          return;
        }
        live = false;
        const now = context.currentTime;
        const over = Math.max(fadeS, MIN_FADE_S);
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + over);
        source.stop(now + over);
      },
    };
  }

  return {
    ready,

    play(name: SoundName, options: PlayOptions = {}): Sound | null {
      const buffer = decoded.get(name);
      if (disposed || buffer === undefined) {
        // Dropped rather than queued. A one-shot is a reaction to something that just happened,
        // and a punch sound that arrives once the decode finishes is a punch sound over the
        // wrong punch.
        return null;
      }
      return start(name, buffer, options, false);
    },

    loop(name: SoundName, options: LoopOptions = {}): Sound {
      const buffer = decoded.get(name);
      if (buffer !== undefined) {
        return disposed ? NOOP_SOUND : start(name, buffer, options, true);
      }

      // Not decoded yet. The handle is real from this line on and remembers what was asked of
      // it, so a caller can set a rate, or stop it, before it has made a sound.
      let inner: Sound | null = null;
      let stopped = false;
      let pendingRate = options.rate ?? 1;
      let pendingGain = options.gain ?? 1;

      void fetchSound(name).then((late) => {
        if (late === null || stopped || disposed) {
          return;
        }
        inner = start(name, late, { ...options, rate: pendingRate, gain: pendingGain }, true);
      });

      return {
        setRate(rate: number, smoothS?: number): void {
          pendingRate = rate;
          inner?.setRate(rate, smoothS);
        },
        setGain(gain: number, fadeS?: number): void {
          pendingGain = gain;
          inner?.setGain(gain, fadeS);
        },
        stop(fadeS?: number): void {
          stopped = true;
          inner?.stop(fadeS);
        },
      };
    },

    setMasterGain(gain: number): void {
      masterGain = Math.max(0, Math.min(1, gain));
      master.gain.setTargetAtTime(muted ? 0 : masterGain, context.currentTime, 0.02);
      uiSound.setLevel(muted ? 0 : masterGain);
    },

    get muted(): boolean {
      return muted;
    },

    setMuted(next: boolean): void {
      muted = next;
      master.gain.setTargetAtTime(next ? 0 : masterGain, context.currentTime, 0.02);
      uiSound.setLevel(next ? 0 : masterGain);
    },

    async setController(route: ControllerRoute | null): Promise<boolean> {
      if (disposed || route === null) {
        closeController();
        uiSound.setRoute(null);
        return false;
      }
      const output = controllerOutput();
      try {
        // Throws where the method does not exist, which today is Safari, and that is the same
        // answer as a device that refuses.
        await output.element.setSinkId(route.sinkId);
      } catch {
        if (controller === output) {
          closeController();
          uiSound.setRoute(null);
        }
        return false;
      }
      if (controller !== output) {
        return false;
      }
      // Connecting twice is the same connection, so changing only `computerToo` lands here too.
      master.connect(output.tap);
      computer.gain.setTargetAtTime(route.computerToo ? 1 : 0, context.currentTime, 0.02);
      // Not awaited: before the first gesture this is refused, and `startPlayback` retries it.
      void output.element.play().catch(() => undefined);
      uiSound.setRoute(route);
      return true;
    },

    async loadClip(url: string): Promise<Clip | null> {
      const buffer = await decode(url);
      if (buffer === null) {
        return null;
      }
      return {
        durationS: buffer.duration,
        play: (gain) => (disposed ? NOOP_SOUND : start(null, buffer, { gain }, false)),
      };
    },

    doorChime(): void {
      if (disposed) {
        return;
      }
      const now = context.currentTime;
      const slower = 1 / tape.rate;
      // Two notes a major third apart, short decay: a shop-door bell, not a doorbell.
      for (const [note, atS] of [
        [1318.5, 0], // E6
        [1661.2, 0.12], // G#6
      ] as const) {
        const at = atS * slower;
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'sine';
        osc.frequency.value = note;
        gain.gain.setValueAtTime(0.0001, now + at);
        gain.gain.exponentialRampToValueAtTime(0.12, now + at + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.7 * slower);
        osc.connect(gain).connect(world);
        tape.hold(osc);
        osc.start(now + at);
        osc.stop(now + at + 0.8 * slower);
        osc.onended = (): void => {
          gain.disconnect();
        };
      }
    },

    musicBox(notes): void {
      if (disposed || notes.length === 0) return;
      const from = context.currentTime;
      const slower = 1 / tape.rate;
      // A comb of steel in a wooden box, heard through a door.
      const box = context.createBiquadFilter();
      box.type = 'lowpass';
      box.frequency.value = 5200;
      box.connect(world);
      let ringing = 0;
      const strike = (hz: number, onS: number, loudness: number, ringForS: number): void => {
        const [atS, ringS] = [onS * slower, ringForS * slower];
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'sine';
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, from + atS);
        gain.gain.exponentialRampToValueAtTime(loudness, from + atS + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, from + atS + ringS);
        osc.connect(gain).connect(box);
        tape.hold(osc);
        osc.start(from + atS);
        osc.stop(from + atS + ringS + 0.02);
        ringing += 1;
        osc.onended = (): void => {
          gain.disconnect();
          ringing -= 1;
          if (ringing === 0) box.disconnect();
        };
      };
      for (const atS of [0, 0.13]) {
        strike(1975.5, atS, 0.1, 0.5);
        strike(4938, atS, 0.03, 0.22);
      }
      for (const { hz, atS } of notes) {
        strike(hz, atS, 0.13, 1.5);
        // The octave below, softly, and the click of the tooth.
        strike(hz / 2, atS, 0.035, 1.1);
        strike(hz * 4.1, atS, 0.02, 0.09);
      }
    },

    horn({ hz, gain: loudness, beeps, lengthS }): void {
      if (disposed) {
        return;
      }
      const isBell = hz > 1000;
      const tone = context.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = isBell ? 9000 : 2100;
      tone.connect(world);
      const slower = 1 / tape.rate;
      const rests = (lengthS + 0.09) * slower;
      let playing = beeps * 2;
      for (let beep = 0; beep < beeps; beep += 1) {
        const from = context.currentTime + beep * rests;
        const ringS = (isBell ? 0.5 : lengthS) * slower;
        // Two reeds a third apart, as on a car. Alone, either one is a kazoo.
        for (const note of [hz, hz * (isBell ? 2.76 : 1.26)]) {
          const osc = context.createOscillator();
          const gain = context.createGain();
          osc.type = isBell ? 'sine' : 'sawtooth';
          osc.frequency.value = note;
          gain.gain.setValueAtTime(0.0001, from);
          gain.gain.linearRampToValueAtTime(loudness * 0.5, from + 0.012);
          if (!isBell) gain.gain.setValueAtTime(loudness * 0.5, from + ringS);
          gain.gain.exponentialRampToValueAtTime(0.0001, from + ringS + 0.06);
          osc.connect(gain).connect(tone);
          tape.hold(osc);
          osc.start(from);
          osc.stop(from + ringS + 0.08);
          osc.onended = (): void => {
            gain.disconnect();
            playing -= 1;
            if (playing === 0) tone.disconnect();
          };
        }
      }
    },

    holdHorn(kind, gain, pan = 0): HeldHorn {
      // Not started yet: it would come out late, and there may be nobody left to let go of it.
      if (disposed || context.state !== 'running') return NOOP_HORN;
      return startHorn(context, ceiling, HORN_VOICES[kind], gain, pan);
    },

    speech(samples, rateHz, at): SpeechSound | null {
      // A context that has not been let start yet would save every line up and say them at once.
      if (disposed || context.state !== 'running' || samples.length === 0) return null;
      const buffer = context.createBuffer(1, samples.length, rateHz);
      buffer.getChannelData(0).set(samples);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const gain = context.createGain();
      const side = context.createStereoPanner();
      gain.gain.value = at.gain;
      side.pan.value = at.pan;
      source.connect(gain).connect(side).connect(talk);
      tape.hold(source);
      source.start();
      const from = tape.playedS;
      let live = true;
      source.onended = (): void => {
        live = false;
        source.disconnect();
        gain.disconnect();
        side.disconnect();
      };
      return {
        place(next, pan): void {
          if (!live) return;
          gain.gain.setTargetAtTime(next, context.currentTime, 0.05);
          side.pan.setTargetAtTime(pan, context.currentTime, 0.05);
        },
        stop(fadeS = 0.03): void {
          if (!live) return;
          live = false;
          const now = context.currentTime;
          const over = Math.max(fadeS, MIN_FADE_S);
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(0, now + over);
          source.stop(now + over);
        },
        playedS: () => tape.playedS - from,
      };
    },

    get speechLevel(): number {
      return speechLevel;
    },

    setSpeechLevel(level: number): void {
      speechLevel = Math.max(0, Math.min(1, level));
      talk.gain.setTargetAtTime(speechLevel, context.currentTime, 0.02);
    },

    cue(name: CueName, options?: CueOptions): boolean {
      if (disposed) {
        return true;
      }
      // Those have to be heard while this context is stopped.
      if (CUES[name].group === 'ui') {
        return uiSound.play(name);
      }
      // Stopped, or not started yet: whatever this is would come out late and all at once.
      const player = CUES[name].group === 'story' ? jingles : cues;
      return context.state !== 'running' || player.play(name, options);
    },

    cueLoop(name: CueName, options?: CueOptions & { readonly fadeInS?: number }): CueLoop {
      return disposed ? NOOP_SOUND : cues.loop(name, options);
    },

    cuesReady: (group) => CUE_BANK.ready(group),

    loadCues(group): void {
      if (group === 'car') void fetchSound(FETCHED_LATE);
      void CUE_BANK.load(group);
    },

    listen(next: Listener): void {
      ear = next;
      cues.listen(next);
      jingles.listen(next);
    },

    earshot(awayM: number): { readonly x: number; readonly z: number } {
      const way = Math.random() * 2 * Math.PI;
      return { x: ear.x + Math.sin(way) * awayM, z: ear.z + Math.cos(way) * awayM };
    },

    wake(): void {
      if (!disposed && context.state !== 'running') {
        startPlayback();
      }
    },

    setPaused(next: boolean): void {
      if (disposed || next === paused) {
        return;
      }
      paused = next;
      if (paused) {
        void context.suspend().catch(() => undefined);
      } else {
        startPlayback();
      }
    },

    chase(stars): void {
      chase.play(stars);
    },

    duckChase(isDucked): void {
      chase.duck(isDucked);
    },

    slow(rate): void {
      if (disposed || rate === slowRate) return;
      slowRate = rate;
      slowRoom.set(rate, SLOW_S);
      heartbeat?.stop(0.35);
      heartbeat = rate < 1 ? jingles.loop('focusHum', { fadeInS: 0.8 }) : null;
    },

    dispose(): void {
      closeController();
      unwatchChase();
      chase.dispose();
      heartbeat?.stop();
      tape.dispose();
      disposed = true;
      stopListening();
      master.disconnect();
      computer.disconnect();
      void context.close().catch(() => {
        // Closing a context that is already closed throws, and there is nothing to recover.
      });
    },
  };
}
