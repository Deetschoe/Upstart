/**
 * What a picture is developed on.
 *
 * One recipe is used twice: as CSS over the live view, and as numbers on the pixels that are kept.
 * Both follow the W3C Filter Effects formulas, so the picture is the one that was seen.
 */

type Step = readonly ['grayscale' | 'sepia' | 'saturate' | 'contrast' | 'brightness', number];

export interface FilmLook {
  readonly name: string;
  readonly css: string;
  /** Three rows of red, green, blue and what is added, for values from 0 to 255. */
  readonly matrix: readonly number[];
}

const SAME: readonly number[] = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
const LUMA = Object.freeze([0.2126, 0.7152, 0.0722]);
const SEPIA = Object.freeze([0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131]);

function matrixOf([kind, amount]: Step): readonly number[] {
  if (kind === 'contrast' || kind === 'brightness') {
    const added = kind === 'contrast' ? 127.5 * (1 - amount) : 0;
    return SAME.map((one, at) => (at % 4 === 3 ? added : one * amount));
  }
  // The other three are a way between the colour as it is and one it is turned into.
  const share = kind === 'saturate' ? 1 - amount : amount;
  return SAME.map((one, at) => {
    const [row, column] = [Math.floor(at / 4), at % 4];
    if (column === 3) return 0;
    const into = kind === 'sepia' ? SEPIA[row * 3 + column] : LUMA[column];
    return one * (1 - share) + (into ?? 0) * share;
  });
}

/** `then` after `first`. */
function joined(first: readonly number[], then: readonly number[]): readonly number[] {
  return SAME.map((_, at) => {
    const [row, column] = [Math.floor(at / 4) * 4, at % 4];
    let sum = column === 3 ? (then[row + 3] ?? 0) : 0;
    for (let k = 0; k < 3; k += 1) sum += (then[row + k] ?? 0) * (first[k * 4 + column] ?? 0);
    return sum;
  });
}

function look(name: string, ...steps: readonly Step[]): FilmLook {
  return Object.freeze({
    name,
    css: steps.map(([kind, amount]) => `${kind}(${String(amount)})`).join(' ') || 'none',
    matrix: Object.freeze(steps.map(matrixOf).reduce(joined, SAME)),
  });
}

export const FILM_LOOKS: readonly FilmLook[] = Object.freeze([
  look('Clear'),
  look('Golden', ['sepia', 0.38], ['saturate', 1.5], ['contrast', 1.08]),
  look('Ink', ['grayscale', 1], ['contrast', 1.35], ['brightness', 1.06]),
  look('Faded', ['saturate', 0.55], ['contrast', 0.82], ['brightness', 1.14]),
]);

/** In place, so that a strip of a picture can be done at a time. */
export function develop(pixels: Uint8ClampedArray, { css, matrix }: FilmLook): void {
  if (css === 'none') return;
  const [a = 1, b = 0, c = 0, d = 0, e = 0, f = 1, g = 0, h = 0, i = 0, j = 0, k = 1, l = 0] =
    matrix;
  for (let at = 0; at < pixels.length; at += 4) {
    const red = pixels[at] ?? 0;
    const green = pixels[at + 1] ?? 0;
    const blue = pixels[at + 2] ?? 0;
    pixels[at] = a * red + b * green + c * blue + d;
    pixels[at + 1] = e * red + f * green + g * blue + h;
    pixels[at + 2] = i * red + j * green + k * blue + l;
  }
}
