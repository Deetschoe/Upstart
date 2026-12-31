/** One desk, one chair, and what lies next to the keyboard of somebody who does this for a living. */

import type { PlaceBuilder } from '../places/place-builder.js';
import { addLaptop, type RoomKit, type Spot } from '../places/room-kit.js';
import { benchTop } from './lab-room.js';
import { ART, createPen, type ArtColours, type ArtName } from './office-art.js';
import type { DeskPlace } from './office-layout.js';
import type { OfficeLook } from './office-templates.js';

const DARK = 0x2c2a2b;
const PALE = 0xf1efe8;
const STEEL = 0xaeb6bb;
const BITS: readonly number[] = Object.freeze([0xe8b04a, 0x6f9fb8, 0xb8604f, 0x7a9a62, 0x8d7bb0]);
const pick = (list: readonly number[], random: () => number): number =>
  list[Math.floor(random() * list.length)] ?? PALE;

/** Standing on y 0 around the origin, thirty centimetres across at most. */
const ITEMS = Object.freeze({
  mug(b, { accent }): void {
    b.tin(0, 0, 0, 0.035, 0.04, 0.09, { hex: accent }, { sides: 8, top: { hex: 0x4a2f20 } });
    b.box(0.05, 0.02, 0, 0.025, 0.05, 0.015, { hex: accent });
  },
  can(b, { second }): void {
    b.tin(0, 0, 0, 0.032, 0.032, 0.13, { hex: second }, { sides: 8, top: { hex: STEEL } });
    b.tin(0.09, 0, 0.05, 0.032, 0.032, 0.13, { hex: 0x2c2a2b }, { sides: 8, top: { hex: STEEL } });
  },
  pad(b, { accent }): void {
    b.box(0, 0, 0, 0.17, 0.035, 0.08, { hex: DARK });
    for (const side of [-1, 1]) b.box(side * 0.075, 0, -0.04, 0.045, 0.035, 0.09, { hex: DARK });
    b.box(-0.04, 0.035, 0.01, 0.03, 0.02, 0.03, { hex: PALE });
    b.box(0.045, 0.035, 0.01, 0.03, 0.008, 0.03, { hex: accent });
  },
  swatches(b, { accent, second, random }): void {
    for (let i = 0; i < 6; i += 1) {
      const hex = i === 0 ? accent : i === 1 ? second : pick(BITS, random);
      b.at(0, i * 0.003, 0, -0.6 + i * 0.24, () => {
        b.box(0, 0, 0.08, 0.05, 0.004, 0.17, { hex });
      });
    }
  },
  /** Everything has been explained to it at least twice. */
  duck(b): void {
    const yellow = { hex: 0xf4c430 };
    b.tin(0, 0, 0, 0.05, 0.06, 0.05, yellow, { sides: 8 });
    b.tin(0.02, 0.05, 0, 0.032, 0.03, 0.05, yellow, { sides: 7 });
    b.box(0.06, 0.065, 0, 0.03, 0.012, 0.03, { hex: 0xe8762c });
  },
  cables(b, { accent, second }): void {
    b.box(0, 0, 0, 0.26, 0.05, 0.16, { hex: 0x33363d });
    for (let i = 0; i < 5; i += 1) {
      b.panel(-0.09 + i * 0.045, 0.015, 0.082, 0.025, 0.02, { hex: accent, glow: 1.2 });
      b.box(-0.09 + i * 0.045, 0.02, -0.1, 0.014, 0.014, 0.06, {
        hex: i % 2 === 0 ? second : accent,
      });
    }
  },
  cube(b, { accent, second, random }): void {
    for (let i = 0; i < 8; i += 1) {
      const hex = [accent, second, PALE, 0xe8b04a][Math.floor(random() * 4)] ?? PALE;
      const [x, z] = [(i % 2) * 0.05, (Math.floor(i / 2) % 2) * 0.05];
      b.box(x, Math.floor(i / 4) * 0.05, z, 0.046, 0.046, 0.046, { hex });
    }
  },
  papers(b, { accent, random }): void {
    const high = 0.03 + random() * 0.08;
    b.box(0, 0, 0, 0.21, high, 0.29, { hex: PALE });
    b.box(0.01, high, 0.01, 0.2, 0.004, 0.27, { hex: 0xfffdf6 });
    b.box(0.07, high + 0.004, 0.09, 0.05, 0.004, 0.05, { hex: accent });
  },
  lock(b, { accent }): void {
    b.box(0, 0, 0, 0.09, 0.07, 0.04, { hex: accent });
    for (const side of [-1, 1]) b.box(side * 0.028, 0.07, 0, 0.014, 0.045, 0.014, { hex: STEEL });
    b.box(0, 0.115, 0, 0.07, 0.014, 0.014, { hex: STEEL });
  },
  calculator(b, { accent }): void {
    b.box(0, 0, 0, 0.12, 0.025, 0.19, { hex: 0x3a3f49 });
    b.box(0, 0.025, 0.06, 0.1, 0.004, 0.04, { hex: 0xb9d6b0 });
    for (let i = 0; i < 9; i += 1) {
      const hex = i === 8 ? accent : PALE;
      b.box(
        -0.032 + (i % 3) * 0.032,
        0.025,
        0.015 - Math.floor(i / 3) * 0.035,
        0.022,
        0.008,
        0.022,
        { hex },
      );
    }
  },
  bottle(b, { accent, second }): void {
    b.tin(0, 0, 0, 0.04, 0.04, 0.15, { hex: accent }, { sides: 8 });
    b.tin(0, 0.15, 0, 0.025, 0.022, 0.04, { hex: PALE }, { sides: 7 });
    b.tin(0.1, 0, 0.04, 0.03, 0.03, 0.07, { hex: second }, { sides: 7, top: { hex: PALE } });
  },
  plant(b, { accent }): void {
    b.tin(0, 0, 0, 0.04, 0.055, 0.08, { hex: accent }, { sides: 7, top: { hex: 0x3b2a20 } });
    for (let i = 0; i < 5; i += 1) {
      const [x, z] = [Math.cos(i * 1.26) * 0.05, Math.sin(i * 1.26) * 0.05];
      b.tin(
        x,
        0.07,
        z,
        0.028,
        0.004,
        0.13,
        { hex: i % 2 === 0 ? 0x4f8f52 : 0x6cab5b },
        { sides: 4, top: null },
      );
    }
  },
  parts(b, { accent, random }): void {
    b.box(0, 0, 0, 0.28, 0.02, 0.2, { hex: 0x3f6f5a });
    for (let i = 0; i < 5; i += 1) {
      const [x, z] = [-0.1 + (i % 3) * 0.09, -0.05 + Math.floor(i / 3) * 0.1];
      b.box(x, 0.02, z, 0.05, 0.02 + random() * 0.05, 0.05, { hex: i % 2 === 0 ? DARK : accent });
    }
  },
  plane(b, { accent }): void {
    b.box(0, 0, 0, 0.09, 0.015, 0.06, { hex: DARK });
    b.box(0, 0.015, 0, 0.01, 0.1, 0.01, { hex: STEEL });
    b.box(0, 0.11, 0, 0.05, 0.05, 0.26, { hex: PALE });
    b.box(0, 0.125, 0.01, 0.28, 0.012, 0.07, { hex: accent });
    b.box(0, 0.16, -0.11, 0.012, 0.06, 0.05, { hex: accent });
  },
  hardhat(b, { accent }): void {
    b.tin(0, 0, 0, 0.13, 0.12, 0.02, { hex: accent }, { sides: 10 });
    b.tin(0, 0.02, 0, 0.1, 0.05, 0.09, { hex: accent }, { sides: 10 });
    b.box(0, 0.03, 0, 0.03, 0.085, 0.16, { hex: accent });
  },
  rolls(b, { second }): void {
    for (const [x, y, z, hex] of [
      [0, 0, 0, 0x2f5f94],
      [0, 0, 0.06, PALE],
      [0, 0.05, 0.03, second],
    ] as const) {
      b.box(x, y, z, 0.34, 0.05, 0.05, { hex });
    }
  },
  parcel(b, { accent }): void {
    b.box(0, 0, 0, 0.24, 0.15, 0.18, { hex: 0xc79a63 });
    b.box(0, 0, 0, 0.05, 0.153, 0.184, { hex: accent });
    b.box(0.08, 0.15, 0.03, 0.06, 0.004, 0.08, { hex: PALE });
  },
  globe(b, { accent }): void {
    b.tin(0, 0, 0, 0.06, 0.05, 0.015, { hex: DARK }, { sides: 8 });
    b.box(0, 0.015, 0, 0.012, 0.06, 0.012, { hex: DARK });
    b.tin(
      0,
      0.06,
      0,
      0.045,
      0.085,
      0.06,
      { hex: 0x3f7f98 },
      { sides: 9, under: { hex: 0x3f7f98 } },
    );
    b.tin(0, 0.12, 0, 0.085, 0.045, 0.06, { hex: 0x3f7f98 }, { sides: 9 });
    b.box(0.03, 0.1, 0.055, 0.06, 0.05, 0.03, { hex: accent });
  },
  /** Not hers. */
  lunch(b, { accent }): void {
    b.tin(0, 0, 0, 0.06, 0.12, 0.02, { hex: PALE }, { sides: 10 });
    b.tin(-0.03, 0.02, 0, 0.045, 0.02, 0.03, { hex: accent }, { sides: 7 });
    b.box(0.04, 0.02, 0.02, 0.05, 0.03, 0.06, { hex: 0xd9a066 });
    b.box(0.03, 0.02, -0.05, 0.05, 0.02, 0.03, { hex: 0x5f9a4a });
  },
  spool(b, { accent, second }): void {
    for (const [x, hex] of [
      [-0.06, accent],
      [0.04, second],
    ] as const) {
      b.tin(x, 0, 0, 0.035, 0.035, 0.012, { hex: 0xc99a64 }, { sides: 8 });
      b.tin(x, 0.012, 0, 0.026, 0.026, 0.06, { hex }, { sides: 8 });
      b.tin(x, 0.072, 0, 0.035, 0.035, 0.012, { hex: 0xc99a64 }, { sides: 8 });
    }
  },
  bulb(b): void {
    b.tin(0, 0, 0, 0.05, 0.04, 0.03, { hex: DARK }, { sides: 8 });
    b.tin(0, 0.03, 0, 0.02, 0.05, 0.05, { hex: 0xffe3a0, glow: 1.2 }, { sides: 8 });
    b.tin(0, 0.08, 0, 0.05, 0.02, 0.05, { hex: 0xffe3a0, glow: 1.2 }, { sides: 8 });
  },
  books(b, { accent, second, random }): void {
    [accent, second, pick(BITS, random)].forEach((hex, i) => {
      b.at(0, i * 0.035, 0, (random() - 0.5) * 0.5, () => {
        b.box(0, 0, 0, 0.2 - i * 0.02, 0.033, 0.15, { hex });
      });
    });
  },
  apple(b, { second }): void {
    b.box(0, 0, 0, 0.18, 0.04, 0.24, { hex: second });
    b.tin(0, 0.04, 0, 0.025, 0.045, 0.035, { hex: 0xd8433c }, { sides: 8 });
    b.tin(0, 0.075, 0, 0.045, 0.02, 0.03, { hex: 0xd8433c }, { sides: 8 });
    b.box(0, 0.1, 0, 0.008, 0.025, 0.008, { hex: 0x5a3f2a });
  },
  headset(b, { accent }): void {
    b.box(0, 0, 0, 0.09, 0.015, 0.09, { hex: DARK });
    b.box(0, 0.015, 0, 0.015, 0.2, 0.015, { hex: DARK });
    b.box(0, 0.21, 0, 0.13, 0.02, 0.025, { hex: accent });
    for (const side of [-1, 1]) {
      b.box(side * 0.065, 0.12, 0, 0.02, 0.1, 0.025, { hex: accent });
      b.box(side * 0.06, 0.1, 0, 0.035, 0.065, 0.06, { hex: DARK });
    }
  },
} satisfies Readonly<Record<string, (b: PlaceBuilder, how: ArtColours) => void>>);
export type DeskItem = keyof typeof ITEMS;

export interface DeskHow extends ArtColours {
  readonly screens: readonly ArtName[];
  readonly items: readonly DeskItem[];
  /** The one a visitor may take. */
  readonly mine: boolean;
}

/** A chair on one leg: cheaper than a café's, because there can be forty of them. */
export function deskChair(kit: RoomKit, look: OfficeLook, spot: Spot, hex: number): void {
  const { b } = kit;
  b.at(spot.x, 0, spot.z, spot.headingRad, () => {
    b.box(0, 0.42, 0, 0.44, 0.05, 0.42, { hex });
    b.box(0, 0.03, 0, 0.05, 0.4, 0.05, { hex: DARK });
    b.box(0, 0, 0, 0.4, 0.035, 0.4, { hex: DARK });
    if (look.chair === 'chair') b.box(0, 0.6, -0.2, 0.4, 0.34, 0.04, { hex });
    if (look.chair !== 'gaming') return;
    // As worn by racing drivers, for people who have not moved since lunch.
    b.box(0, 0.5, -0.24, 0.46, 0.82, 0.08, { hex: 0x23242c });
    b.box(0, 0.52, -0.195, 0.14, 0.74, 0.02, { hex });
    b.box(0, 1.1, -0.18, 0.26, 0.14, 0.05, { hex });
    for (const side of [-1, 1]) {
      b.box(side * 0.23, 0.62, -0.19, 0.05, 0.5, 0.16, { hex: 0x23242c });
      b.box(side * 0.26, 0.62, 0.02, 0.05, 0.04, 0.26, { hex: 0x23242c });
      b.box(side * 0.26, 0.45, 0.02, 0.04, 0.17, 0.05, { hex: 0x23242c });
    }
  });
}

function monitor(b: PlaceBuilder, how: DeskHow, w: number, art: ArtName | null): void {
  b.box(0, 0.755, 0.14, 0.2, 0.015, 0.14, { hex: DARK });
  b.box(0, 0.77, 0.16, 0.04, 0.14, 0.03, { hex: DARK });
  b.box(0, 0.88, 0.15, w + 0.04, 0.34, 0.03, { hex: DARK });
  b.at(0, 0.9, 0.13, Math.PI, () => {
    if (art === null) b.panel(0, 0, 0, w, 0.3, { hex: 0x14161b });
    else ART[art](createPen(b, w, 0.3, how, 1));
  });
}

export function deskOf(kit: RoomKit, look: OfficeLook, place: DeskPlace, how: DeskHow): void {
  const { b } = kit;
  const { w, d } = look.deskM;
  const { random, accent, second, mine } = how;
  const { deskX, deskZ } = place;
  kit.solid(deskX - w / 2, deskZ - d / 2, deskX + w / 2, deskZ + d / 2, 0.76);
  // Seen by whoever sits at it: local +z is away from him.
  b.at(deskX, 0, deskZ, place.headingRad, () => {
    b.box(0, 0.71, 0, w - 0.02, 0.045, d - 0.02, { hex: look.deskTop });
    for (const side of [-1, 1]) {
      b.box(side * (w / 2 - 0.05), 0, 0, 0.05, 0.71, d * 0.8, { hex: look.trim });
    }
    // A mat in the company's colour and the lamp left on.
    if (mine) {
      b.box(0, 0.755, -0.08, 0.62, 0.008, 0.36, { hex: accent });
      b.box(w / 2 - 0.17, 0.755, 0.12, 0.13, 0.02, 0.13, { hex: DARK });
      b.box(w / 2 - 0.17, 0.77, 0.12, 0.02, 0.36, 0.02, { hex: DARK });
      b.box(w / 2 - 0.24, 1.1, 0.08, 0.2, 0.06, 0.12, { hex: 0xffe3a0, glow: 1.25 });
    }
    if (look.screen === 'bench') {
      benchTop(b, look, { accent, mine, random });
      return;
    }
    const isBattle = look.screen === 'battle';
    if (isBattle) {
      b.box(0, 0.735, d / 2 - 0.02, w - 0.04, 0.02, 0.02, { hex: accent, glow: 1.3 });
      b.box(0, 0.735, -d / 2 + 0.005, w - 0.04, 0.018, 0.012, { hex: second, glow: 1.3 });
      // The machine itself, which has a window so that everybody can see what it cost.
      b.box(w / 2 - 0.2, 0, 0.05, 0.2, 0.46, 0.42, { hex: 0x15161c });
      b.box(w / 2 - 0.2, 0.06, -0.165, 0.1, 0.34, 0.01, { hex: second, glow: 1.25 });
    }
    const art =
      random() > 0.22 ? (how.screens[Math.floor(random() * how.screens.length)] ?? null) : null;
    if (look.screen === 'laptop' || mine) {
      b.at(0, 0.765, 0.02, Math.PI, () => {
        addLaptop(b, 0xc9d0d4, true);
      });
    } else {
      monitor(b, how, isBattle ? 0.86 : 0.52, art);
      b.box(
        0,
        0.755,
        -0.12,
        0.36,
        0.015,
        0.13,
        isBattle ? { hex: accent, glow: 0.9 } : { hex: 0xd9dcdf },
      );
    }
    if (random() > 0.35) {
      const item = how.items[Math.floor(random() * how.items.length)];
      const side = random() > 0.5 ? 1 : -1;
      if (item !== undefined && !(mine && side > 0)) {
        b.at(side * (w / 2 - 0.19), 0.755, -0.06, 0, () => {
          ITEMS[item](b, how);
        });
      }
    }
    if (random() > 0.7) {
      b.at(-w / 2 + 0.22, 0.755, 0.14, 0, () => {
        b.box(0, 0, 0, 0.2, 0.02 + random() * 0.09, 0.22, { hex: pick(BITS, random) });
      });
    }
  });
}
