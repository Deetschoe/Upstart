/**
 * The three shapes a road number has here: the Interstate's shield, the older one of the US
 * highways, and the miner's spade of California. In a box of a hundred by a hundred, as paths that
 * both a page and a canvas can draw.
 */

export type ShieldKind = 'interstate' | 'us' | 'state';

interface Shape {
  readonly outline: string;
  readonly fill: string;
  readonly ink: string;
  /** The band across the top of the Interstate's. */
  readonly band: { readonly path: string; readonly fill: string } | null;
}

export const SHIELDS: Readonly<Record<ShieldKind, Shape>> = Object.freeze({
  interstate: {
    outline:
      'M50 5C40 13 25 13 14 5C6 16 1 30 5 48C10 72 30 88 50 97C70 88 90 72 95 48C99 30 94 16 86 5C75 13 60 13 50 5Z',
    fill: '#1f4fa3',
    ink: '#ffffff',
    band: {
      path: 'M50 5C40 13 25 13 14 5C9 12 5 20 4 30L96 30C95 20 91 12 86 5C75 13 60 13 50 5Z',
      fill: '#b8322a',
    },
  },
  us: {
    outline:
      'M20 4C26 9 32 10 38 7C42 5 46 4 50 4C54 4 58 5 62 7C68 10 74 9 80 4L95 20C86 31 88 40 93 50C99 65 93 80 75 84C63 86 55 90 50 97C45 90 37 86 25 84C7 80 1 65 7 50C12 40 14 31 5 20Z',
    fill: '#ffffff',
    ink: '#17191d',
    band: null,
  },
  state: {
    outline: 'M50 3C58 19 80 31 91 49C103 71 87 93 50 97C13 93-3 71 9 49C20 31 42 19 50 3Z',
    fill: '#1d6a47',
    ink: '#ffffff',
    band: null,
  },
});

export function shieldOf(number: string): ShieldKind {
  if (number === '80' || number === '280' || number === '380') return 'interstate';
  return number === '101' ? 'us' : 'state';
}

const FONT = "'Avenir Next Condensed','Arial Narrow',ui-sans-serif,system-ui,sans-serif";
/** Where the middle of the digits is, a little under the middle of the shape. */
const DIGITS_Y = 57;
const digitsPx = (number: string): number => (number.length > 2 ? 44 : number.length > 1 ? 54 : 62);

/** For a page. The number is a number: nothing in it has to be escaped. */
export function shieldMarkup(number: string, sizePx: number): string {
  const digits = number.replace(/\D/g, '');
  const { outline, fill, ink, band } = SHIELDS[shieldOf(digits)];
  const top = band === null ? '' : `<path d="${band.path}" fill="${band.fill}"/>`;
  const y = band === null ? DIGITS_Y : DIGITS_Y + 5;
  return `<svg viewBox="-5 -3 110 106" width="${String(sizePx)}" height="${String(sizePx)}" aria-hidden="true"><path d="${outline}" fill="${fill}" stroke="#17191d" stroke-width="10" stroke-linejoin="round"/><path d="${outline}" fill="${fill}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>${top}<text x="50" y="${String(y)}" fill="${ink}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-weight="800" font-size="${String(digitsPx(digits))}">${digits}</text></svg>`;
}

const paths = new Map<string, Path2D>();
function pathOf(d: string): Path2D {
  const known = paths.get(d);
  if (known !== undefined) return known;
  const path = new Path2D(d);
  paths.set(d, path);
  return path;
}

/** For a canvas, with its middle at a point. */
export function paintShield(
  ctx: CanvasRenderingContext2D,
  number: string,
  x: number,
  y: number,
  sizePx: number,
): void {
  const { outline, fill, ink, band } = SHIELDS[shieldOf(number)];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sizePx / 100, sizePx / 100);
  ctx.translate(-50, -50);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#17191d';
  ctx.lineWidth = 14;
  ctx.stroke(pathOf(outline));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.stroke(pathOf(outline));
  ctx.fillStyle = fill;
  ctx.fill(pathOf(outline));
  if (band !== null) {
    ctx.fillStyle = band.fill;
    ctx.fill(pathOf(band.path));
  }
  ctx.fillStyle = ink;
  ctx.font = `800 ${String(digitsPx(number))}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(number, 50, band === null ? DIGITS_Y : DIGITS_Y + 5);
  ctx.restore();
}
