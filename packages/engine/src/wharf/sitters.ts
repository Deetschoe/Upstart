/**
 * People who stay where they are: on a blanket, on a bench, behind a cart. One mesh for all of a
 * place, and no more of it than is in the picture. From afar each is a few boxes in their colours,
 * from nearby a figure with a face that shifts and looks about, and within reach somebody
 * (`people/extras.ts`).
 */

import type { Mesh } from 'three';

import {
  createExtra,
  offerExtras,
  type Extra,
  type ExtraDoing,
  type ExtraPlace,
} from '../people/extras.js';
import { createPuppets, type Body, type Puppet } from '../park/puppets.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { buildVisitor, JOINTS, PART, PARTS } from './folk.js';

const SEEN_M = 170;
const FACE_M = 48;
const LIVELY_M = 34;
/** So far behind the camera not even a shadow of them is in the picture. */
const BEHIND_M = 7;
const HIPS_M = 0.88;

export interface Seat {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  /** The ground under it. */
  readonly y: number;
  readonly doing: ExtraDoing;
  /** How high the seat is. Left out, they stand. */
  readonly seatM?: number;
  /** Out of step with the others, or in step with something that is thrown. */
  readonly beat: number;
}

export interface CompanyNow {
  readonly elapsedS: number;
  readonly eye: Readonly<{ x: number; z: number }>;
  /** Which way the camera looks, on the flat. */
  readonly ahead: Readonly<{ x: number; z: number }>;
}

export interface Company {
  readonly mesh: Mesh;
  readonly extras: readonly Extra[];
  /** Of the whole mesh, had everybody a face at once. */
  readonly triangles: number;
  step(now: CompanyNow): void;
  dispose(): void;
}

type Clothes = Extra['clothes'];

/** The same person for somebody across the lawn. */
function buildPlain(b: PlaceBuilder, clothes: Clothes, isSeated: boolean): void {
  const [top, legs] = [{ hex: clothes.top }, { hex: clothes.legs }];
  b.box(0, 0.86, 0, 0.42, 0.6, 0.24, top);
  b.box(0, 1.46, 0.02, 0.2, 0.2, 0.2, { hex: clothes.skin });
  b.box(0, 1.62, -0.01, 0.23, 0.14, 0.24, { hex: clothes.hair });
  if (isSeated) b.box(0, 0.74, 0.32, 0.34, 0.16, 0.72, legs);
  else b.box(0, 0, 0, 0.3, 0.86, 0.2, legs);
}

export function createCompany(
  host: WorldHost,
  name: string,
  place: ExtraPlace,
  seats: readonly Seat[],
): Company {
  const roll = dice(1912 + seats.length);
  const clothes: Clothes[] = [];
  const puppets = createPuppets(
    host,
    name,
    seats.map((seat): Body => {
      const isSeated = seat.seatM !== undefined;
      return {
        joints: [...JOINTS.map(([x, y]) => [x, y, 0] as const), [0, 0, 0]],
        build(b, mark): void {
          const wears = buildVisitor(b, roll, { size: 1, hasPhone: false, isSeated }, mark);
          clothes.push(wears);
          buildPlain(b, wears, isSeated);
          mark();
        },
      };
    }),
  );
  const extras = seats.map((seat, i) =>
    createExtra(
      {
        clothes: clothes[i]!,
        place,
        isChild: false,
        isSeated: seat.seatM !== undefined,
        doing: seat.doing,
        size: 1,
      },
      puppets.all[i]!,
    ),
  );
  const withdraw = offerExtras(extras);
  /** 0 hidden, 1 in boxes, 2 with a face. */
  const levels = new Uint8Array(seats.length);

  function hold(seat: Seat, puppet: Puppet, t: number): void {
    const { swing, out } = puppet;
    const slow = Math.sin(t * 0.7 + seat.beat);
    puppet.x = seat.x;
    puppet.z = seat.z;
    puppet.yaw = seat.yaw;
    puppet.y = seat.seatM === undefined ? seat.y : seat.y + seat.seatM + 0.08 - HIPS_M;
    swing.fill(0);
    out.fill(0);
    swing[PART.head] = slow * 0.12;
    switch (seat.doing) {
      case 'lounge':
        swing[PART.legL] = 1.1;
        swing[PART.legR] = 0.95 + slow * 0.08;
        swing[PART.armL] = seat.beat % 2 < 1 ? -0.55 : 0.7;
        swing[PART.armR] = Math.max(-0.5, Math.sin(t * 0.9 + seat.beat)) * 1.1;
        return;
      case 'sit':
        swing[PART.armL] = 0.7 + slow * 0.12;
        swing[PART.armR] = 0.7 + Math.max(0, Math.sin(t * 1.7 + seat.beat)) * 0.4;
        return;
      case 'throw': {
        const p = (((t + seat.beat) % 7.2) + 7.2) % 7.2;
        const flick = p < 0.5 ? Math.sin((p / 0.5) * Math.PI) : 0;
        swing[PART.armR] = 1.25 + flick * 0.5;
        out[PART.armR] = flick * -0.8;
        swing[PART.armL] = slow * 0.1;
        swing[PART.legL] = flick * 0.35;
        return;
      }
      case 'serve':
        swing[PART.armL] = 0.85 * (1 + Math.sin(t * 2.3 + seat.beat) * 0.25);
        swing[PART.armR] = 0.85 * (1 + Math.sin(t * 3.1 + seat.beat) * 0.3);
        return;
      default:
        swing[PART.armL] = 0.06 + slow * 0.05;
        swing[PART.armR] = 0.1 + Math.max(0, Math.sin(t * 0.43 + seat.beat)) * 0.9;
        puppet.yaw += Math.sin(t * 0.23 + seat.beat) * 0.3;
    }
  }

  return {
    mesh: puppets.mesh,
    extras,
    triangles: puppets.triangles,
    step({ elapsedS, eye, ahead }): void {
      seats.forEach((seat, i) => {
        const extra = extras[i]!;
        const puppet = puppets.all[i]!;
        const [dx, dz] = [seat.x - eye.x, seat.z - eye.z];
        const away = Math.hypot(dx, dz);
        const isNear = away < FACE_M;
        extra.isShown = isNear;
        const isOut = away > SEEN_M || dx * ahead.x + dz * ahead.z < -BEHIND_M;
        const level = isOut ? 0 : isNear ? 2 : 1;
        const isNew = level !== levels[i];
        if (isNear || (isNew && level > 0)) hold(seat, puppet, elapsedS);
        if (isNear) {
          extra.x = puppet.x;
          extra.y = puppet.y;
          extra.z = puppet.z;
          extra.yaw = puppet.yaw;
          extra.floor = seat.y;
        }
        puppets.without(i, 0, PARTS, level !== 2 || extra.isPlayed);
        puppets.without(i, PARTS, 1, level !== 1);
        levels[i] = level;
        if (level === 0) puppets.hide(i);
        else if (isNew || (away < LIVELY_M && !extra.isPlayed)) puppets.pose(i);
      });
      puppets.send();
    },
    dispose(): void {
      withdraw();
      puppets.mesh.removeFromParent();
      puppets.dispose();
    },
  };
}
