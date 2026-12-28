/**
 * How the ground lies under the Palace of Fine Arts, and the floor laid on it.
 *
 * The city's own heights are measured from above, so under a dome or a colonnade they are those
 * of the roof. These are read off the same ground without the buildings: every five metres, in
 * steps of five centimetres, two digits of a hexadecimal number each.
 */

import { PALACE_PLAN as P } from '../../world/landmarks/palace-plan.js';
import { layOut } from '../shapes.js';

const CELL_M = 5;
const WEST = -2635;
const NORTH = -2775;
const LOWEST_M = 3.5;
const STEP_M = 0.05;
// prettier-ignore
const ROWS: readonly string[] = Object.freeze([
  '55595c5f62666766656564646363626261615f5b57534e4a',
  '595c6063666a6a6a696968686767666665625e5a56514d49',
  '5d6064676a6d6e6e6d6d6c6c6b6b6a6a65615d5954504c47',
  '6164676b6e717272717170706f6f6d6864605b57534f4a46',
  '65686b6f7275767675757473736f6b67635e5a56524d4945',
  '696c6f7376797a7979787877726e6a66615d5954504c4843',
  '6d7073767a7d7e7d7d7c7a75716d6864605c57534f4b4642',
  '7074777a7e818281817d7874706b67635f5a56524e494541',
  '74787b7e828586847f7b77736e6a66625d5955504c48443f',
  '787b7e81858887837e7a76726d6965615c5854504b47433e',
  '74787b7e82898985817d7874706b67635f5a56524e494541',
  '7175787e858c8c87837f7b76726e6965615d5854504c4743',
  '6e727980878e8e8a85817d7974706c67635f5b56524e4a41',
  '6d747b828990908c88837f7b77726e6a65615d59544f463d',
  '6f767d848b93928e8a86817d7975706c68635f5b534a4138',
  '717880878e9595908c88847f7b77736e6a6661584f463d34',
  '747b8289909797938e8a86827d7975716c665d544b42392f',
  '767d848b92999995918c8884807b77736a61584f463d342b',
  '787f868d959c9c97938f8a86827e786f665d544b42393027',
  '7b828990979e9e9a95918d88847d746b62594f463d342b22',
  '7d848b9299a0a09c98938f8a81786f665d544b423930271e',
  '7f868d949ba2a29e9a968f867d746b625950473e352c2219',
  '81888f979ea5a5a09c948b827970665d544b423930271e15',
  '848b9299a0a7a7a1988f867d746b625950473e352c231a11',
  '868d949ba2a9a69d948b827970675e554c423930271e150c',
  '828990989fa5a29990877e746b625950473e352c231a1108',
  '7f868d949aa19d948b827970675e554c433a31281f160d04',
  '7b82898f969c9990877e756c635a51483f352c231a110803',
  '787e858b9298958c837a71675e554c433a31281f160e0b07',
  '737a80878d9490877e756c635a51483f362d241b15120f0c',
  '6f757c8289908c837a71685f564d443b32291f1c19161310',
  '6b71787e858b887f766d645b51483f362d2623201d1a1714',
  '666d737a8087837a71685f564d443b322d2a2724211e1b18',
  '62686f767c837f766d645b5249403734312e2b2825221f1c',
  '5e646b71787e7b726960574e453f3b3835322f2c29262320',
  '5960666d737a776d645b524946433f3c393633302d2a2724',
  '555c62696f7672696057504d4a4744403d3a3734312e2b28',
  '51575e646b716e655c5754514e4b4844413e3b3835322f2c',
  '4c535960666d6a615e5b5855524f4c4845423f3c39363330',
  '484f555c62696865625f5c595653504d494643403d3a3734',
  '4a51575e646664615e5b5855524f4c4945423f3c39363330',
]);
const COLUMNS = (ROWS[0]?.length ?? 0) / 2;

const measured = (column: number, row: number): number =>
  LOWEST_M + parseInt(ROWS[row]?.slice(column * 2, column * 2 + 2) ?? '0', 16) * STEP_M;

/** The bare ground, in world metres. */
export function groundUnder(x: number, z: number): number {
  const u = Math.min(COLUMNS - 1.001, Math.max(0, (x - WEST) / CELL_M));
  const v = Math.min(ROWS.length - 1.001, Math.max(0, (z - NORTH) / CELL_M));
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [p, q] = [u - i, v - j];
  return (
    (measured(i, j) * (1 - p) + measured(i + 1, j) * p) * (1 - q) +
    (measured(i, j + 1) * (1 - p) + measured(i + 1, j + 1) * p) * q
  );
}

/** The floor of the rotunda, a hand over the highest ground that comes up to it. */
export const FLOOR_Y = 11.6;
/** Level to here from the middle, and stairs to there. */
export const LEVEL_R = 23;
export const STAIRS_R = 37;
export const STAIRS = 34;
/** What is walked on in the colonnade, over the grass. */
export const PAVED_M = 0.14;
/** The paving runs this far past the columns. */
export const PAVED_BY_M = 2.6;
const MARGIN_M = 9;

/** Along the axis to the lagoon is x, and north is minus z. */
export const PALACE_LAID = layOut({ x: P.x, y: FLOOR_Y, z: P.z }, (P.turnDeg * Math.PI) / 180);

/** Where a point of the plan is in the colonnade's ring: how far from its middle, and round it. */
export const inRing = (
  x: number,
  z: number,
): { readonly radius: number; readonly turn: number } => ({
  radius: Math.hypot(P.ringAt - x, z),
  turn: Math.atan2(-z, P.ringAt - x),
});

/** The height of stair `step` in a direction from the middle, over the floor. */
export function stairAt(turn: number, step: number): number {
  const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
  const [fx, fz] = PALACE_LAID.out(dx * STAIRS_R, dz * STAIRS_R);
  const part = step / STAIRS;
  const falls = Math.min(0, groundUnder(fx, fz) + 0.05 - FLOOR_Y) * part;
  const r = LEVEL_R + (STAIRS_R - LEVEL_R) * part;
  const [x, z] = PALACE_LAID.out(dx * r, dz * r);
  return Math.max(falls, groundUnder(x, z) + 0.05 - FLOOR_Y);
}

/** What is stood on round the rotunda and under the colonnade, or `null` where the city knows. */
export function palaceFloorAt(wx: number, wz: number): number | null {
  const [x, z] = PALACE_LAID.into(wx, wz);
  const r = Math.hypot(x, z);
  if (r < LEVEL_R) return FLOOR_Y;
  if (r < STAIRS_R) {
    const step = Math.floor(((r - LEVEL_R) / (STAIRS_R - LEVEL_R)) * STAIRS) + 1;
    return FLOOR_Y + stairAt(Math.atan2(x, z), Math.min(STAIRS, step));
  }
  const { radius, turn } = inRing(x, z);
  const off = Math.max(P.ringIn - radius, radius - P.ringOut);
  const round = Math.abs(turn);
  if (off > MARGIN_M || round > P.to + 0.12) return r < STAIRS_R + 4 ? groundUnder(wx, wz) : null;
  const isPaved = off < PAVED_BY_M && round > P.from - 0.06 && round < P.to + 0.05;
  return groundUnder(wx, wz) + (isPaved ? PAVED_M : 0.02);
}
