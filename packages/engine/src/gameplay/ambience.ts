/**
 * The Stonemill door chime: a two-note WebAudio bell when the player steps into the
 * café's doorway radius, re-armed on leaving. No assets, no loop, no audio system —
 * the first sound in the game is deliberately this small (GAMEPLAY.md notes audio is
 * otherwise absent).
 *
 * The AudioContext is created lazily on first trigger and every call is guarded: a
 * browser that refuses audio before a user gesture gets silence, not an exception, and
 * the headless parity harness never hears anything either way.
 */

export interface Chime {
  /** Call once a frame with the player's position. */
  update(x: number, z: number): void;
  /** How many times the chime has actually rung. Tests read this. */
  readonly rings: number;
  dispose(): void;
}

export interface ChimeOptions {
  readonly x: number;
  readonly z: number;
  readonly radiusM?: number;
}

export function createDoorChime(options: ChimeOptions): Chime {
  const radius = options.radiusM ?? 6;
  let inside = false;
  let rings = 0;
  let context: AudioContext | null = null;

  function ring(): void {
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') {
        void context.resume();
      }
      const now = context.currentTime;
      // Two notes a major third apart, short decay: a shop-door bell, not a doorbell.
      for (const [note, at] of [
        [1318.5, 0], // E6
        [1661.2, 0.12], // G#6
      ] as const) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'sine';
        osc.frequency.value = note;
        gain.gain.setValueAtTime(0.0001, now + at);
        gain.gain.exponentialRampToValueAtTime(0.12, now + at + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.7);
        osc.connect(gain).connect(context.destination);
        osc.start(now + at);
        osc.stop(now + at + 0.8);
      }
      rings += 1;
    } catch {
      // No audio is a quieter game, not a broken one.
    }
  }

  return {
    update(x: number, z: number): void {
      const near = Math.hypot(x - options.x, z - options.z) < radius;
      if (near && !inside) {
        ring();
      }
      inside = near;
    },
    get rings(): number {
      return rings;
    },
    dispose(): void {
      void context?.close().catch(() => undefined);
      context = null;
    },
  };
}
