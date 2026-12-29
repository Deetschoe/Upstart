/**
 * What the world is heard through: nothing at all, or, while time is slowed, a wall of air.
 *
 * Everything the world plays goes in at `input`. Slowed, the top is taken off it and what is left
 * rings on in a large dark room; back again, the filter opens past what an ear can hear and the
 * room is taken off the line, so that a game nobody has slowed pays for one filter.
 */

import type { Tape } from './tape.js';

/** What is left of the top, and how much the edge of it whistles on the way down. */
const SHUT_HZ = 1050;
const EDGE_DB = 3;
const ROOM_S = 2.2;
const ROOM_LEVEL = 0.5;
/** Dull sounds are quiet ones, and it is meant to be distant rather than gone. */
const MAKE_UP = 1.25;

export interface SlowRoom {
  readonly input: AudioNode;
  set(rate: number, overS: number): void;
}

/** Noise dying away, darker the later it comes. */
function impulse(context: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ROOM_S * context.sampleRate);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let side = 0; side < 2; side += 1) {
    const out = buffer.getChannelData(side);
    let dull = 0;
    for (let i = 0; i < length; i += 1) {
      const way = i / length;
      dull += (Math.random() * 2 - 1 - dull) * (0.4 - 0.36 * way);
      // A few milliseconds to begin, or it is a second attack rather than a room.
      out[i] = dull * Math.min(1, way * 90) * (1 - way) ** 2 * Math.exp(-4 * way);
    }
  }
  return buffer;
}

export function createSlowRoom(context: AudioContext, output: AudioNode, tape: Tape): SlowRoom {
  const openHz = context.sampleRate / 2;
  const air = context.createBiquadFilter();
  air.type = 'lowpass';
  air.frequency.value = openHz;
  air.Q.value = 0;
  const level = context.createGain();
  air.connect(level).connect(output);
  let send: GainNode | null = null;
  let isJoined = false;
  let leaving: ReturnType<typeof setTimeout> | null = null;

  function join(): GainNode {
    if (send === null) {
      send = context.createGain();
      send.gain.value = 0;
      const room = context.createConvolver();
      room.buffer = impulse(context);
      send.connect(room).connect(output);
    }
    if (leaving !== null) clearTimeout(leaving);
    leaving = null;
    if (!isJoined) level.connect(send);
    isJoined = true;
    return send;
  }

  function glide(param: AudioParam, to: number, overS: number): void {
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    // Rounds the corner off, so that it can be turned round at any moment and never click.
    param.setTargetAtTime(to, now, overS / 3);
  }

  return {
    input: air,
    set(rate, overS): void {
      const isSlow = rate < 1;
      const room = isSlow || send !== null ? join() : null;
      tape.slide(rate, overS);
      glide(air.frequency, isSlow ? SHUT_HZ : openHz, isSlow ? overS : overS * 1.6);
      glide(air.Q, isSlow ? EDGE_DB : 0, overS);
      glide(level.gain, isSlow ? MAKE_UP : 1, overS);
      if (room === null) return;
      glide(room.gain, isSlow ? ROOM_LEVEL : 0, overS);
      if (isSlow) return;
      leaving = setTimeout(
        () => {
          leaving = null;
          isJoined = false;
          level.disconnect(room);
        },
        (overS * 2 + 0.2) * 1000,
      );
    },
  };
}
