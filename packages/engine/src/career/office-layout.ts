/**
 * Where things stand in an office: nothing drawn, only metres, so a test can walk through it.
 *
 * The elevator is at the origin and z runs into the room. Straight ahead there is always an aisle
 * from one end to the other; reception is on one side of it, the sofas on the other, the desks
 * behind them both.
 */

import type { RoomSize, Spot } from '../places/room-kit.js';
import type { OfficeLook } from './office-templates.js';

export const FEWEST_DESKS = 2;
export const MOST_DESKS = 40;

/** Metres of elevator, reception and sofas before the first desk. */
const FIRST_ROW_M = 5.3;
const NARROWEST_M = 9.6;
const AISLE_M = 1.6;
const ALONG_WALL_M = 1.2;
/** Behind the last row, less what stands against the wall. */
const BEHIND_M = 1.9;
/** From the edge of a desk to the middle of whoever sits at it. */
const SITS_OFF_M = 0.34;
/** More than this, and two columns would make a corridor of it. */
const WIDE_FROM = 24;

export interface DeskPlace extends Spot {
  /** The middle of the desk. The spot itself is the chair's. */
  readonly deskX: number;
  readonly deskZ: number;
}

export interface OfficeLayout {
  readonly size: RoomSize;
  /** Which side of the aisle reception is on: `1` for the entrant's left, `-1` for the right. */
  readonly side: 1 | -1;
  readonly desks: readonly DeskPlace[];
  /** Behind the desk by the elevator, then beside it. */
  readonly reception: readonly Spot[];
  /** On the sofas, then standing by them. */
  readonly lounge: readonly (Spot & { readonly seated: boolean })[];
  readonly receptionDesk: { readonly x: number; readonly z: number };
  readonly loungeTable: { readonly x: number; readonly z: number };
}

export const RECEPTION_M = Object.freeze({ w: 1.8, d: 0.6 });
/** The wall with the company's name, behind reception. */
export const NAME_WALL_M = Object.freeze({ w: 3.1, z: 3.75 });

export function layoutOffice(look: OfficeLook, wanted: number, random: () => number): OfficeLayout {
  const count = Math.min(MOST_DESKS, Math.max(FEWEST_DESKS, Math.round(wanted)));
  const side = random() < 0.5 ? 1 : -1;
  const choice = look.across[Math.floor(random() * look.across.length)] ?? 2;
  const columns = count > WIDE_FROM ? 4 : 2;
  const across = columns === 4 ? 2 : choice;
  const { w, d } = look.deskM;
  const deep = look.pairs ? 2 : 1;
  const blockW = across * w;
  const perBlock = across * deep;
  const pitchM = look.pairs ? 2 * d + 2.1 : d + 1.6;

  const desks: DeskPlace[] = [];
  let backM = 0;
  for (let i = 0; i < count; i += 1) {
    const block = Math.floor(i / perBlock);
    const inBlock = i % perBlock;
    const column = block % columns;
    const row = Math.floor(block / columns);
    // Outwards from the aisle in the middle, one left, one right.
    const lane = Math.floor(column / 2);
    const way = (column % 2 === 0 ? 1 : -1) * side;
    const inner = AISLE_M / 2 + lane * (blockW + AISLE_M);
    const deskX = way * (inner + (Math.floor(inBlock / deep) + 0.5) * w);
    const far = !look.pairs || inBlock % 2 === 0;
    const front = FIRST_ROW_M + (look.pairs ? 0.65 : 0) + row * pitchM;
    const deskZ = front + (look.pairs && far ? 1.5 * d : 0.5 * d);
    const off = d / 2 + SITS_OFF_M;
    desks.push({
      deskX,
      deskZ,
      x: deskX,
      z: deskZ + (far ? off : -off),
      headingRad: far ? Math.PI : 0,
    });
    backM = Math.max(backM, deskZ + d / 2);
  }

  const width = Math.max(
    NARROWEST_M,
    columns * blockW + (columns - 1) * AISLE_M + 2 * ALONG_WALL_M,
  );
  const receptionDesk = { x: side * 2.7, z: 2.25 };
  const loungeTable = { x: -side * 2.75, z: 2.4 };
  const inwards = side * (Math.PI / 2);
  return {
    size: { width, depth: Math.max(9.5, backM + (look.behindM ?? BEHIND_M)), height: look.heightM },
    side,
    desks,
    receptionDesk,
    loungeTable,
    reception: [
      { x: receptionDesk.x, z: 2.95, headingRad: Math.PI },
      { x: receptionDesk.x + side * 0.8, z: 3, headingRad: Math.PI },
    ],
    lounge: [
      { x: -side * 3.75, z: 1.75, headingRad: inwards, seated: true },
      { x: -side * 3.75, z: 3.05, headingRad: inwards, seated: true },
      { x: -side * 1.75, z: 3.7, headingRad: Math.PI, seated: false },
    ],
  };
}
