/** The fortune cookie workshop by Ross Alley: a wheel of hot irons, and hands that never stop. */

import { cup, leaf, plate, round, strewn, tray, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, isNear, shelf, STEEL_PAINT, tube } from '../../places/eateries/fittings.js'; // prettier-ignore
import { clang, slap } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { bar } from '../../places/eateries/seating.js';
import type { PlaceBuilder } from '../../places/place-builder.js';
import { pastRunway } from '../../places/short-money.js';
import { createFortunes } from '../fortunes.js';
import { createSlip, type Slip } from '../slip.js';
import { crack } from '../tones.js';
import { CREAM, GOLD, RED, signOf, slips } from '../inside.js';

const [GOLDEN, CHOCOLATE, PINK, MINT, IRON] = [0xe0aa58, 0x6a3a22, 0xf0a0b0, 0x9fd0b8, 0x4a4644];
/** The wheel, and the table beside it where they are folded. */
const WHEEL = Object.freeze({ x: 0.9, y: 0.98, z: 4.9, r: 0.92 });
const FOLD = Object.freeze({ x: -1.05, y: 0.96, z: 4.35 });
const PRICE = 1;
const READ_S = 7;

/** One of them: a disc folded over and bent round a finger, in eight flat pieces. */
function cookie(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  hex: number,
  yaw = 0,
  half: -1 | 0 | 1 = 0,
): void {
  // prettier-ignore
  b.at(x, y, z, yaw, () => {
    for (const side of half === 0 ? ([-1, 1] as const) : [half]) {
      for (const face of [-1, 1]) {
        const lip = [side * r * 0.95, r * 0.42, face * r * 0.28] as const;
        b.triangle([0, r * 0.3, 0], [side * r * 0.55, r * 1.05, face * r * 0.08], lip, { hex });
        b.triangle([0, r * 0.3, 0], lip, [side * r * 0.5, 0, face * r * 0.36], { hex });
        b.triangle([0, r * 0.3, 0], [side * r * 0.5, 0, face * r * 0.36], [0, 0.02 * r, face * r * 0.22], { hex }); // prettier-ignore
        // And their other sides, for whoever looks into it.
        b.triangle([0, r * 0.3, 0], lip, [side * r * 0.55, r * 1.05, face * r * 0.08], { hex });
        b.triangle([0, r * 0.3, 0], [side * r * 0.5, 0, face * r * 0.36], lip, { hex });
        b.triangle([0, r * 0.3, 0], [0, 0.02 * r, face * r * 0.22], [side * r * 0.5, 0, face * r * 0.36], { hex }); // prettier-ignore
      }
    }
  });
}
const folded = (x: number, z: number, hex: number, yaw: number, r = 0.055): Part => ({
  pieces: 1,
  hex,
  build: (b) => {
    cookie(b, x, 0.022, z, r, hex, yaw);
  },
  draw: (pen) => {
    // Two cheeks and a crease, whichever way it lies.
    for (const side of [-1, 1]) pen.shape([[x, 0.022 + r * 0.3, z], [x + side * r * 0.5, 0.022 + r, z], [x + side * r, 0.022 + r * 0.45, z], [x + side * r * 0.5, 0.02, z + r * 0.3], [x, 0.022, z + r * 0.2]], hex); // prettier-ignore
  },
});
const some = (hexes: readonly number[]): Part[] =>
  hexes.map((hex, i) => folded(((i % 3) - 1) * 0.095, Math.floor(i / 3) * 0.085 - 0.04, hex, i * 1.7)); // prettier-ignore
const paper = (): Part => tray(0.34, 0.24, RED, { lining: 0xfdf6ee });

export const RESTAURANT: Restaurant = {
  tagline: 'Round the corner from Ross Alley. We did not see that coming.',
  hours: [9 * 60, 21 * 60],
  front: { body: 0xd9503a, trim: CREAM, door: MINT, awning: null, posts: 0, planters: false, propped: true, sign: { ink: '#b3261d', ground: '#fbeccb' }, lettering: 'hand' }, // prettier-ignore
  room: {
    size: [5, 6.8, 3],
    walls: { hex: 0xf4e6c4 },
    dado: { hex: MINT, h: 1.1 },
    back: { region: 'brick', hex: 0xd9c8b4 },
    floor: { region: 'tile', hex: 0xb8b0a2, tile: 2 },
    ceiling: 0xeee4cc,
    ambient: [0.64, 0.6, 0.52],
    shade: 0x2f6a4a,
    lamps: [[-1, 2.1, 4.3, 2.4, 0.9, [1, 0.88, 0.66]], [1, 2.1, 4.7, 2.4, 0.9, [1, 0.8, 0.5]], [0, 2.3, 1.7, 2.8, 0.7, [1, 0.92, 0.76]]], // prettier-ignore
  },
  counter: { x: -1.55, z: 2.75 },
  pass: { x: 0.3, z: 3.15 },
  waiter: { id: 'optimist', says: ['Try one flat, still hot. No future in it, but it is delicious.', 'We make the biscuits. The rest is between you and the paper.', 'You can bring your own fortunes. People propose. One man resigned.'] }, // prettier-ignore
  staff: [
    { id: 'teacher', x: FOLD.x, z: 5.25, headingRad: Math.PI, says: ['Two seconds before it is hard. Paper, fold, bend. Two seconds. Like everything.', 'Ten thousand a day. I have not read one since the wedding.'] }, // prettier-ignore
  ],
  guests: [],
  dishes: [
    { name: 'Bag of fortune cookies', line: 'Forty futures. Pick the one you like and bin the rest.', price: 6, wide: 0.2, parts: [paper(), ...some([GOLDEN, 0xd99a48, GOLDEN, GOLDEN, 0xe6b86a])] }, // prettier-ignore
    { name: 'Chocolate fortune cookies', line: 'Same future. Easier to take.', price: 7, wide: 0.2, parts: [paper(), ...some([CHOCOLATE, 0x7a4630, CHOCOLATE])] }, // prettier-ignore
    { name: 'Strawberry fortune cookies', line: 'Pink. For news of the heart.', price: 7, wide: 0.2, parts: [paper(), ...some([PINK, 0xf4b4bf, PINK])] }, // prettier-ignore
    { name: 'The flat ones', line: 'Too slow to fold. No fortune, no worries.', price: 3, parts: [leaf(0.26, 0.2), round(-0.05, 0, 0.06, GOLDEN, { n: 2, t: 0.008 }), round(0.06, 0.02, 0.06, 0xe6b86a, { n: 1, t: 0.01 })] }, // prettier-ignore
    { name: 'Jasmine tea', line: 'Leaves in the bottom. Also a kind of forecast.', price: 2, wide: 0.09, sips: true, steams: true, parts: [plate(0.08, 0xf6f1e6, RED), ...cup(0, 0, 0xd9c86a, 0xf6f1e6, 0.04), strewn(0.05, 0, 0.012, 0x4f7a3c, 0.02, 3)] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('幸運籤餅'),
    strip: slips(['簽語餅', '朱古力', '草莓味', '平餅', '香茶'], '#fbeccb'),
  },
  // The wheel of irons goes round by itself, as it has since before anybody here was born.
  moving: [
    {
      name: 'wheel',
      at: [WHEEL.x, WHEEL.y, WHEEL.z],
      build: (b) => {
        b.tin(0, 0, 0, WHEEL.r - 0.14, WHEEL.r - 0.14, 0.03, { hex: IRON }, { sides: 18 });
        for (let i = 0; i < 12; i += 1) {
          b.at(0, 0.02, 0, (i / 12) * Math.PI * 2, () => {
            b.tin(0, 0, WHEEL.r - 0.13, 0.12, 0.12, 0.025, { hex: IRON }, { sides: 10, top: { hex: i % 4 === 3 ? IRON : GOLDEN } }); // prettier-ignore
            // Every fourth is shut, with its handle out.
            if (i % 4 === 3) b.tin(0, 0.025, WHEEL.r - 0.13, 0.12, 0.1, 0.03, { hex: 0x6a6460 }, { sides: 10 }); // prettier-ignore
            b.box(0, 0.004, WHEEL.r + 0.06, 0.018, 0.018, 0.16, STEEL_PAINT);
          });
        }
        b.tin(0, 0.03, 0, 0.16, 0.12, 0.16, STEEL_PAINT, { sides: 10 });
      },
      turn: (seconds) => [0, seconds * 0.32, 0],
    },
  ],
  furnish: [
    (kit) => {
      const { b } = kit;
      const { x, y, z, r } = WHEEL;
      b.tin(x, 0, z, 0.5, 0.62, 0.7, { hex: 0x5a7a70 }, { sides: 14 });
      b.tin(x, 0.7, z, r - 0.06, r - 0.06, 0.2, { hex: 0x3a3532 }, { sides: 18 });
      for (let i = 0; i < 12; i += 1) b.at(x, 0.9, z, i * 0.5236, () => { b.box(0, 0, r - 0.16, 0.1, 0.05, 0.05, { hex: 0xff9a34, glow: 1.4 }); }); // prettier-ignore
      // The hose the batter comes out of, and what drives it all.
      b.box(x + 0.75, 0, z + 1.1, 0.5, 1.5, 0.4, { hex: 0x5a7a70 });
      b.box(x + 0.75, 1.5, z + 1.1, 0.36, 0.34, 0.3, STEEL_PAINT);
      b.box(x + 0.6, 1.55, z + 0.8, 0.05, 0.05, 0.5, STEEL_PAINT);
      b.box(x + 0.6, y + 0.12, z + 0.55, 0.045, 0.5, 0.045, STEEL_PAINT);
      kit.solid(x - 0.85, z - 0.85, x + 0.85, z + 0.85, 1.1);
      kit.solid(x + 0.5, z + 0.9, x + 1, z + 1.3);
      // The folding table: a heap of paper, a steel bar to bend them over, a tray they cool in.
      b.box(FOLD.x, 0, FOLD.z, 1.7, FOLD.y - 0.05, 0.66, { region: 'wood', hex: 0xc09a68 });
      b.box(FOLD.x, FOLD.y - 0.05, FOLD.z, 1.76, 0.05, 0.72, { hex: 0xe9e2d2 });
      b.box(FOLD.x - 0.25, FOLD.y, FOLD.z + 0.2, 0.5, 0.14, 0.03, STEEL_PAINT);
      for (let i = 0; i < 5; i += 1) b.box(FOLD.x + 0.6, FOLD.y + i * 0.008, FOLD.z - 0.12, 0.2, 0.007, 0.05, { hex: i % 2 === 0 ? 0xfdfaf0 : 0xf0dcdc }); // prettier-ignore
      b.box(FOLD.x - 0.62, FOLD.y, FOLD.z, 0.42, 0.05, 0.5, STEEL_PAINT);
      for (let i = 0; i < 9; i += 1) cookie(b, FOLD.x - 0.73 + (i % 3) * 0.11, FOLD.y + 0.045, FOLD.z - 0.15 + Math.floor(i / 3) * 0.14, 0.05, i % 4 === 1 ? 0xd99a48 : GOLDEN, i * 1.9); // prettier-ignore
      kit.solid(FOLD.x - 0.88, FOLD.z - 0.36, FOLD.x + 0.88, FOLD.z + 0.36, 1);
    },
    (kit) => {
      const { b } = kit;
      counterAt(kit, -1.9, 3.35, 1.1, {
        d: 0.42,
        front: { hex: 0xd9503a },
        top: 0xe9e2d2,
        till: 0,
      });
      bar(kit, { x: 2.24, z: 1.55, long: 2.5, along: 'z', side: -1, front: { hex: MINT }, top: { hex: CREAM }, stool: 0xd9503a, seats: 4, deep: 0.5 }); // prettier-ignore
      // Bags of them, up to the ceiling, along one wall.
      for (let row = 0; row < 4; row += 1) {
        kit.onWall('west', () => {
          shelf(b, 1.8, 0.5 + row * 0.5, 2.4, 0xc09a68, 0.3);
          for (let i = 0; i < 8; i += 1) {
            const bx = 0.78 + i * 0.29;
            const hex = [GOLDEN, GOLDEN, CHOCOLATE, PINK][(i * 3 + row) % 4] ?? GOLDEN;
            b.box(bx, 0.5 + row * 0.5, 0.15, 0.22, 0.25, 0.18, { hex });
            b.box(bx, 0.75 + row * 0.5, 0.15, 0.09, 0.07, 0.08, { hex: RED });
            b.panel(bx, 0.55 + row * 0.5, 0.245, 0.13, 0.11, { hex: 0xfdf6e4 });
          }
        });
      }
      kit.solid(-2.5, 0.6, -2.16, 3, 2.4);
      kit.onWall('east', () => {
        framed(kit, -1.55, 1.35, 'strip', 2.1, 0.68, RED);
        framed(kit, 0.4, 1.3, 'poster', 0.78, 1.03, GOLD);
      });
      kit.onWall('back', () => {
        framed(kit, 1.2, 1.4, 'menu', 1.5, 0.94, GOLD);
      });
      tube(kit, 0, 1.7, 1.6);
    },
  ],
  // A dollar, a hot disc, a slip of paper, two seconds. Then it cracks, and you know.
  show: (stage) => {
    const { host } = stage;
    const { x, y, z } = FOLD;
    const at = [x + 0.12, y + 0.01, z - 0.12] as const;
    const flat = loose(stage, 'flat', at, (b) => { b.tin(0, 0, 0, 0.1, 0.1, 0.008, { hex: GOLDEN }, { sides: 14 }); b.box(0, 0.009, 0, 0.13, 0.002, 0.028, { hex: 0xfdfaf0 }); }); // prettier-ignore
    const whole = loose(stage, 'cookie', at, (b) => {
      cookie(b, 0, 0, 0, 0.1, GOLDEN);
    });
    const halves = ([-1, 1] as const).map((side) => loose(stage, `half${String(side)}`, at, (b) => { cookie(b, 0, 0, 0, 0.1, GOLDEN, 0, side); })); // prettier-ignore
    const next = createFortunes(Math.floor(Math.random() * 1e6) + 1);
    let slip: Slip | null = null;
    let state: 'none' | 'flat' | 'folded' | 'open' = 'none';
    let sinceS = 9;
    let slipS = 0;
    const isAt = (spot: { readonly x: number; readonly z: number }): boolean => isNear(spot, x + 0.2, z - 0.75, 0.95); // prettier-ignore
    return {
      step(deltaS, _t, spot): void {
        sinceS += deltaS;
        if (slipS > 0) {
          slipS -= deltaS;
          // Read, or walked away from.
          if (slipS <= 0 || !isNear(spot, x, z, 4)) {
            slipS = 0;
            slip?.hide();
          }
        }
        if (state === 'open' && sinceS > 2.2) state = 'none';
        const drops = ease(sinceS / 0.22);
        flat.see(state === 'flat');
        flat.to((1 - drops) * 0.9, Math.sin(drops * Math.PI) * 0.35, (1 - drops) * 0.3);
        whole.see(state === 'folded');
        whole.to(0, Math.sin(Math.min(1, sinceS / 0.2) * Math.PI) * 0.06, 0);
        halves.forEach((one, i) => {
          const side = i === 0 ? -1 : 1;
          one.see(state === 'open');
          one.to(side * ease(sinceS / 0.25) * 0.07, 0, 0);
          one.mesh.rotation.z = -side * ease(sinceS / 0.25) * 0.5;
        });
        if (state === 'flat' && Math.random() < deltaS * 8) stage.puff(at[0], y + 0.05, at[2], 0.07, 0.2); // prettier-ignore
      },
      prompt: (spot) => {
        if (sinceS < 0.35 || !isAt(spot)) return null;
        if (state === 'none') return `to buy one, $${String(PRICE)}`;
        return state === 'flat' ? 'to fold it' : state === 'folded' ? 'to break it open' : null;
      },
      use: () => {
        if (state === 'open') return;
        if (state === 'none') {
          if (!host.wallet.spend(PRICE)) {
            host.mixer.cue('refused');
            host.note(pastRunway(PRICE, host.wallet.dollars));
            return;
          }
          [state, sinceS] = ['flat', 0];
          stage.play(clang(880, 0.25), 0.25, x, z);
          return;
        }
        sinceS = 0;
        if (state === 'flat') {
          state = 'folded';
          stage.play(slap(), 0.3, x, z);
          return;
        }
        state = 'open';
        stage.play(crack(), 0.9, x, z);
        host.haptics.play('eat');
        host.eat?.({ item: 'food', name: 'Fortune cookie', dollars: PRICE });
        slip ??= createSlip(host.container);
        slip.show(next());
        slipS = READ_S;
      },
      dispose: () => slip?.dispose(),
    };
  },
};
