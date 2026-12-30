/**
 * What is on the big screen over the plaza of the arena, as lamps of a few colours. Nothing here
 * draws; `plaza.ts` puts it on the wall.
 */

export const LAMPS_WIDE = 50;
export const LAMPS_HIGH = 32;
/** Pictures in a second: it is an LED wall, not a cinema. */
export const SCREEN_HZ = 9;
const SCENE_S = 7;

/** What the lamps can be. */
const [DARK, BLUE, GOLD, WHITE, ORANGE, SKIN, BROWN, RED, TEAL] = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const; // prettier-ignore
export const LAMP_COLOURS: readonly number[] = Object.freeze([
  0x0a1a3a, 0x1f63cf, 0xffc72c, 0xf6f4ec, 0xe8721f, 0xf0bf94, 0x8a5a3a, 0xe0435c, 0x3fb8ad,
]);

/** Three wide and five high, a digit to a row, its bits from the left. */
const LETTERS: Readonly<Record<string, string>> = Object.freeze({
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755',
  I: '72227', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', R: '65655',
  S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', Y: '55222',
  0: '75557', 3: '61216', 5: '74616', 7: '71222', 9: '75716', ':': '02020', $: '34216', '!': '22202',
}); // prettier-ignore

/** One picture of lamps: a number of `LAMP_COLOURS` each, rows from the top. */
export type Lamps = Uint8Array;
export const lamps = (): Lamps => new Uint8Array(LAMPS_WIDE * LAMPS_HIGH);

function dot(out: Lamps, x: number, y: number, colour: number): void {
  const [i, k] = [Math.round(x), Math.round(y)];
  if (i >= 0 && i < LAMPS_WIDE && k >= 0 && k < LAMPS_HIGH) out[k * LAMPS_WIDE + i] = colour;
}

function box(out: Lamps, x: number, y: number, w: number, h: number, colour: number): void {
  for (let k = 0; k < h; k += 1) for (let i = 0; i < w; i += 1) dot(out, x + i, y + k, colour);
}

function disc(out: Lamps, x: number, y: number, r: number, colour: number): void {
  for (let k = -r; k <= r; k += 1)
    for (let i = -r; i <= r; i += 1) if (i * i + k * k <= r * r + r * 0.6) dot(out, x + i, y + k, colour); // prettier-ignore
}

/** Written round the middle, `big` lamps to a stroke. */
function say(out: Lamps, text: string, y: number, big: number, colour: number, mid = 25): void {
  let x = Math.round(mid - (text.length * 4 - 1) * big * 0.5);
  for (const letter of text) {
    const rows = LETTERS[letter] ?? '00000';
    for (let k = 0; k < 5; k += 1)
      for (let i = 0; i < 3; i += 1)
        if ((Number(rows[k]) >> (2 - i)) & 1) box(out, x + i * big, y + k * big, big, big, colour);
    x += 4 * big;
  }
}

const bands = (out: Lamps, t: number, a: number, b: number): void => {
  for (let y = 0; y < LAMPS_HIGH; y += 1)
    for (let x = 0; x < LAMPS_WIDE; x += 1)
      dot(out, x, y, (((x + y - t * 9) % 24) + 24) % 24 < 12 ? a : b);
};

function hoop(out: Lamps, at: number, isIn: boolean): void {
  box(out, 40, 5, 2, 12, WHITE);
  box(out, 42, 10, 2, 22, TEAL);
  box(out, 31, 15, 9, 1, ORANGE);
  const swing = isIn ? Math.sin(at * 16) * 1.2 : 0;
  for (let k = 0; k < 6; k += 1)
    for (let i = k * 0.5; i <= 8 - k * 0.5; i += 2) dot(out, 31 + i + swing * (k / 6), 16 + k, WHITE); // prettier-ignore
}

type Scene = (out: Lamps, t: number) => void;

const tonight: Scene = (out, t) => {
  bands(out, t, DARK, BLUE);
  say(out, 'TONIGHT', 4, 1, WHITE);
  say(out, '7:30', 13, 3, GOLD);
};

const swish: Scene = (out, t) => {
  out.fill(BLUE);
  const at = t % 2.33;
  const goes = at / 1.1;
  const isIn = goes > 1;
  hoop(out, at, isIn && at < 1.8);
  const x = isIn ? 35 : 3 + 32 * goes;
  const y = isIn ? 15 + (at - 1.1) * 26 : 27 - 12 * goes - 4 * 20 * goes * (1 - goes);
  disc(out, x, y, 2, ORANGE);
  if (isIn) say(out, 'YES!', 4, 1, GOLD, 14);
};

/** The D, and then the fence: the oldest joke in the building. */
const defence: Scene = (out, t) => {
  out.fill(t % 1 < 0.5 ? BLUE : DARK);
  say(out, 'D', 4, 5, GOLD, 11);
  if (t % 2 < 0.4) return;
  for (let i = 0; i < 4; i += 1) {
    box(out, 25 + i * 6, 8, 4, 20, WHITE);
    box(out, 26 + i * 6, 6, 2, 2, WHITE);
  }
  box(out, 24, 13, 24, 2, WHITE);
  box(out, 24, 22, 24, 2, WHITE);
};

const noise: Scene = (out, t) => {
  say(out, 'LOUDER', 2, 2, t % 0.6 < 0.3 ? GOLD : WHITE);
  for (let i = 0; i < 12; i += 1) {
    const high = 4 + 12 * Math.abs(Math.sin(t * 3.1 + i * 1.7) * Math.cos(t * 1.9 + i * 0.6));
    for (let k = 0; k < high; k += 1)
      box(out, 1 + i * 4, 31 - k, 3, 1, k > 12 ? RED : k > 7 ? GOLD : TEAL);
  }
};

const parking: Scene = (out, t) => {
  out.fill(GOLD);
  say(out, 'PARKING', 3, 1, DARK);
  if (t < 5 || t % 0.5 < 0.25) {
    say(out, '$95', 10, 3, BLUE);
    box(out, 12, 8, 1, 19, BLUE);
  }
  if (t > 2.4) say(out, 'PER WHEEL', 26, 1, DARK);
};

/** They lean in. One of them gets a message. */
const kiss: Scene = (out, t) => {
  out.fill(RED);
  box(out, 2, 8, 46, 22, DARK);
  say(out, 'KISS CAM', 1, 1, WHITE);
  const near = Math.min(1, t / 3.4) * 5 - (t > 4.4 ? Math.min(2, (t - 4.4) * 3) : 0);
  const isLooking = t < 3.8;
  const [a, b] = [16 + near, 34 - (isLooking ? near : 4)];
  disc(out, a, 18, 5, SKIN);
  box(out, a - 5, 12, 10, 3, BROWN);
  box(out, a - 6, 25, 11, 5, GOLD);
  disc(out, b, 18 + (isLooking ? 0 : 1), 5, BROWN);
  box(out, b - 5, 12 + (isLooking ? 0 : 1), 11, 3, WHITE);
  box(out, b - 5, 25, 11, 5, BLUE);
  dot(out, a + 2, 17, DARK);
  dot(out, a + 3, 20, RED);
  dot(out, b - 2, isLooking ? 17 : 20, WHITE);
  if (!isLooking) box(out, b - 9, 23, 3, 5, t % 0.7 < 0.5 ? WHITE : TEAL);
};

const SCENES: readonly Scene[] = [tonight, swish, defence, noise, parking, kiss];
export const LOOP_S = SCENES.length * SCENE_S;

/** A shot that somebody has taken at the hoop on the plaza. */
export type Shot = 'in' | 'out';

/** What is on it, `atS` seconds into the day's programme, or what it thinks of a shot. */
export function showOn(out: Lamps, atS: number, shot: Shot | null = null): void {
  out.fill(DARK);
  if (shot !== null) {
    bands(out, atS * 2, shot === 'in' ? BLUE : DARK, shot === 'in' ? TEAL : RED);
    say(out, shot === 'in' ? 'SWISH' : 'BRICK', 11, 2, shot === 'in' ? GOLD : WHITE);
    return;
  }
  const at = ((atS % LOOP_S) + LOOP_S) % LOOP_S;
  SCENES[Math.floor(at / SCENE_S)]?.(out, at % SCENE_S);
}
