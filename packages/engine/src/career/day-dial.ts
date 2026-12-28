/**
 * The little sky on the card: a sun that crosses it by day and a moon that crosses it by night.
 *
 * It shows the same moment the sky over the street does, so the two never disagree. Where the sun
 * stands comes from its real azimuth, east on the left and west on the right. The moon is not
 * where the moon is, which nobody could check from a card this size: it crosses the same way from
 * dusk to dawn.
 */

import { isNight, solarPosition } from '../render/solar.js';

export interface DialFace {
  readonly isNight: boolean;
  /** Along the arc, `0` where it rises and `1` where it sets, in hundredths. */
  readonly along: number;
  /** "9:41 AM", San Francisco time. */
  readonly clock: string;
}

const CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hour: 'numeric',
  minute: '2-digit',
});

const HALF_TURN_DEG = 180;
const EAST_DEG = 90;
const WEST_DEG = 270;

export function dialFace(skyMs: number): DialFace {
  const { altitudeRad, azimuthRad } = solarPosition(skyMs);
  const night = isNight(altitudeRad);
  const azimuthDeg = (azimuthRad * HALF_TURN_DEG) / Math.PI;
  const since = (azimuthDeg - (night ? WEST_DEG : EAST_DEG) + 720) % 360;
  // In summer the sun is up before it is in the east, and still up when it is past the west.
  const degrees = since > WEST_DEG ? 0 : Math.min(HALF_TURN_DEG, since);
  return {
    isNight: night,
    along: Math.round((degrees / HALF_TURN_DEG) * 100) / 100,
    // The space before AM is a narrow one in newer browsers, and a plain one here.
    clock: CLOCK.format(skyMs).replace(/\s/gu, ' '),
  };
}

const HANDS = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

/** Minutes past midnight in San Francisco. */
export function minutesOfDay(skyMs: number): number {
  const parts = HANDS.formatToParts(skyMs);
  const part = (type: string): number => Number(parts.find((one) => one.type === type)?.value ?? 0);
  return part('hour') * 60 + part('minute');
}

const TURN = 2 * Math.PI;
/** Smaller steps than this cannot be seen on an arrow this size. */
const ARROW_STEP_DEG = 5;

/**
 * How far to turn an arrow that points up the screen so that it points at somewhere on the
 * ground, clockwise, in whole steps. `forward` is the way the camera looks.
 */
export function arrowTurnDeg(
  forward: { readonly x: number; readonly z: number },
  toward: { readonly x: number; readonly z: number },
): number {
  const ahead = forward.x * toward.x + forward.z * toward.z;
  const right = forward.x * toward.z - forward.z * toward.x;
  const turned = (Math.atan2(right, ahead) + TURN) % TURN;
  return (Math.round((turned * HALF_TURN_DEG) / Math.PI / ARROW_STEP_DEG) * ARROW_STEP_DEG) % 360;
}
