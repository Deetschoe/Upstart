/** The places there are flights to, as pictures. Drawn here: there is no photograph to load. */

import type { CityId } from './flights.js';

interface Card {
  /** The sky from the top down, and what is reflected or paved below. */
  readonly sky: readonly [string, string, string];
  readonly art: string;
}

const box = (x: number, y: number, w: number, h: number, fill: string): string =>
  `<rect x="${String(x)}" y="${String(y)}" width="${String(w)}" height="${String(h)}" fill="${fill}"/>`;

/** A row of towers standing on `foot`: x, width and height of each. */
const towers = (foot: number, fill: string, list: readonly (readonly number[])[]): string =>
  list.map(([x = 0, w = 0, h = 0]) => box(x, foot - h, w, h, fill)).join('');

/** Windows with somebody in: the same scatter every time. */
function lights(x: number, y: number, w: number, h: number, fill = '#ffe3a0'): string {
  let path = '';
  for (let row = 0; row * 7 < h - 4; row += 1) {
    for (let column = 0; column * 6 < w - 4; column += 1) {
      if ((row * 7 + column * 5 + Math.floor(x)) % 4 > 1) continue;
      path += `M${String(x + 3 + column * 6)} ${String(y + 5 + row * 7)}h2.6v3.4h-2.6z`;
    }
  }
  return `<path d="${path}" fill="${fill}"/>`;
}

const palm = (x: number, foot: number, high: number, fill: string): string => {
  const top = foot - high;
  const [a, b] = [String(x), String(top)];
  return (
    `<path d="M${String(x - 4)} ${String(foot)}Q${String(x - 5)} ${String(foot - high / 2)} ${a} ${b}" stroke="${fill}" stroke-width="3.4" fill="none"/>` +
    `<path d="M${a} ${b}q-14-12-26-1q14-4 26 1q-20-2-24 14q10-12 24-14q-9 8-7 20q4-13 7-20q8 8 8 19q3-12-8-19q16 0 23 12q-4-14-23-12q12-8 25-1q-12-11-25 1q2-10-5-15q-1 8 5 15z" fill="${fill}"/>`
  );
};

const CARDS: Readonly<Record<CityId, Card>> = Object.freeze({
  seattle: {
    sky: ['#3f6f9f', '#a9c8d8', '#f6d9b8'],
    art:
      '<path d="M120 128l34-46 14-10 12-10 13 8 12 14 42 44z" fill="#8fb0c4"/><path d="M154 82l14-10 12-10 13 8 12 14-12 5-9-6-9 9-10-7z" fill="#fff"/>' +
      '<path d="M0 134q60-22 130-8t170-10v50H0z" fill="#4f7f78"/>' +
      towers(158, '#2e4f66', [
        [168, 20, 62],
        [192, 16, 84],
        [212, 26, 54],
        [240, 20, 72],
        [264, 28, 44],
      ]) +
      lights(192, 74, 16, 80) +
      lights(212, 104, 26, 50) +
      lights(240, 86, 20, 70) +
      '<path d="M84 158l8-70h4l8 70h-5l-5-46-5 46z" fill="#f4efe4"/><path d="M68 86q26-12 52 0l-10 6H78z" fill="#f4efe4"/><path d="M78 80q16-9 32 0z" fill="#e8793a"/><path d="M93.200 72l.8-22 .8 22z" stroke="#f4efe4" stroke-width="1.600"/>' +
      '<path d="M0 156q80-8 150 0t150-2v46H0z" fill="#23495a"/><path d="M20 172h60M110 182h90M210 170h60" stroke="#6fa3b4" stroke-width="2"/>' +
      '<path d="M176 176h54l-8 9h-40z" fill="#fff"/><path d="M186 168h32v8h-32z" fill="#d9e4e6"/><path d="M198 162h7v6h-7z" fill="#2f7d5c"/>',
  },
  losAngeles: {
    sky: ['#7a4a8c', '#f08a5d', '#ffd98a'],
    art:
      '<circle cx="196" cy="112" r="30" fill="#fff0b8"/>' +
      '<path d="M0 138q40-30 92-14t98-10 110 12v40H0z" fill="#a8516a"/>' +
      towers(150, '#6b3560', [
        [118, 14, 34],
        [134, 18, 56],
        [154, 14, 46],
        [170, 20, 40],
      ]) +
      lights(134, 94, 18, 54, '#ffd98a') +
      '<path d="M0 148h300v16H0z" fill="#e9b27a"/><path d="M0 160q80-7 160 0t140 0v40H0z" fill="#2f6f8c"/><path d="M160 170h70M176 180h44M186 190h26" stroke="#ffd98a" stroke-width="2.400"/>' +
      palm(48, 172, 96, '#2f1f3d') +
      palm(82, 172, 70, '#2f1f3d') +
      palm(258, 172, 108, '#2f1f3d') +
      '<path d="M0 170q50-6 104 2t60 28H0z" fill="#2f1f3d"/><path d="M228 200q14-26 72-30v30z" fill="#2f1f3d"/>',
  },
  newYork: {
    sky: ['#1d2b58', '#5b5c9c', '#f2a08a'],
    art:
      towers(164, '#4a4a86', [
        [0, 26, 60],
        [30, 20, 82],
        [54, 26, 50],
        [196, 24, 74],
        [226, 18, 98],
        [250, 26, 62],
        [280, 20, 84],
      ]) +
      towers(172, '#222b52', [
        [10, 30, 62],
        [46, 22, 90],
        [74, 30, 54],
        [166, 26, 66],
        [198, 30, 48],
        [234, 24, 78],
        [264, 36, 56],
      ]) +
      '<path d="M112 172V96h8V76h7V60h6l3-26 3 26h6v16h7v20h8v76z" fill="#dfe3ee"/><path d="M130 62h12v14h-12z" fill="#f0b24a"/>' +
      lights(113, 98, 46, 70, '#5a6796') +
      lights(46, 84, 22, 84) +
      lights(10, 112, 30, 56) +
      lights(166, 108, 26, 60) +
      lights(234, 96, 24, 72) +
      lights(264, 118, 34, 50) +
      '<path d="M0 170h300v30H0z" fill="#141b38"/><path d="M0 184q60-46 120 0 60-46 120 0 30-24 60-20" stroke="#c98a6a" stroke-width="2" fill="none"/><path d="M0 184h300v5H0z" fill="#c98a6a"/><path d="M56 150h9v50h-9zM176 150h9v50h-9z" fill="#a8674c"/>',
  },
  boston: {
    sky: ['#4f86b8', '#a8d0dc', '#fbe6c4'],
    art:
      towers(150, '#6f93a8', [
        [170, 22, 70],
        [198, 26, 96],
        [230, 20, 58],
        [256, 30, 76],
      ]) +
      lights(198, 54, 26, 90, '#d8eaf0') +
      lights(256, 74, 30, 70, '#d8eaf0') +
      '<path d="M66 152l14-104 14 104z" fill="#f4f1ea"/><path d="M80 58L8 150M80 72l-52 78M80 88l-32 62M80 58l72 92M80 72l52 78M80 88l32 62" stroke="#f4f1ea" stroke-width="1.600" fill="none"/>' +
      '<path d="M0 148h190v7H0z" fill="#d6d2c6"/>' +
      [150, 176, 202, 228, 254, 280]
        .map(
          (x, n) =>
            box(x, 126, 25, 50, n % 2 === 0 ? '#a8503f' : '#bf6a50') +
            `<path d="M${String(x + 5)} 134h5v8h-5zM${String(x + 15)} 134h5v8h-5zM${String(x + 5)} 150h5v9h-5zM${String(x + 15)} 150h5v9h-5z" fill="#fbe6c4"/>`,
        )
        .join('') +
      '<path d="M0 172h300v28H0z" fill="#2c5f78"/><path d="M20 182h70M130 190h80M220 180h50" stroke="#7fb2c4" stroke-width="2"/><path d="M44 178h34l-6 8H50z" fill="#fff"/><path d="M60 176V146l16 28z" fill="#fff"/><path d="M57 174v-22l-11 22z" fill="#e8793a"/>',
  },
  tokyo: {
    sky: ['#39407c', '#d9728c', '#ffcfae'],
    art:
      '<path d="M96 146l58-66h22l64 66z" fill="#6a5c98"/><path d="M137 100l17-20h22l20 20-10 5-8-6-9 8-9-7-10 7z" fill="#fff"/>' +
      towers(166, '#3d3a70', [
        [0, 24, 44],
        [26, 18, 62],
        [150, 24, 50],
        [178, 18, 74],
        [200, 28, 46],
        [232, 20, 66],
        [256, 44, 42],
      ]) +
      lights(26, 104, 18, 58) +
      lights(178, 92, 18, 70) +
      lights(232, 100, 20, 62) +
      lights(256, 124, 44, 38) +
      '<path d="M54 170l26-74 5-40 2-22 2 22 5 40 26 74h-12l-12-34H79l-12 34z" fill="#ef5a3c"/><path d="M76 118h22v7H76zM80 94h14v5H80z" fill="#fff"/><path d="M80 170q7-20 14 0z" fill="#3d3a70"/>' +
      '<path d="M0 166h300v34H0z" fill="#23234a"/>' +
      [16, 40, 128, 152, 246, 272, 292]
        .map(
          (x, n) =>
            `<circle cx="${String(x)}" cy="${String(180 + (n % 2) * 5)}" r="17" fill="${n % 2 === 0 ? '#ffb3c8' : '#ffc9d8'}"/>`,
        )
        .join(''),
  },
  shenzhen: {
    sky: ['#122a4c', '#2a6f8c', '#8fe0cc'],
    art:
      towers(166, '#1f4f70', [
        [0, 30, 58],
        [34, 20, 84],
        [220, 24, 92],
        [248, 22, 64],
        [274, 26, 80],
      ]) +
      '<path d="M130 170V70l8-16 6-34 6 34 8 16v100z" fill="#dff4f2"/><path d="M137 170V74l7-22v118zM151 170V74l-5-18v114z" fill="#6fbac4"/>' +
      '<path d="M82 170V104q12-24 24 0v66z" fill="#38a3a5"/><path d="M176 170V96l26 14v60z" fill="#38a3a5"/>' +
      lights(84, 106, 22, 62, '#bff5e6') +
      lights(178, 112, 24, 56, '#bff5e6') +
      lights(34, 84, 20, 80) +
      lights(220, 76, 24, 88) +
      lights(274, 90, 26, 74) +
      '<path d="M0 168h300v32H0z" fill="#0d2038"/><path d="M132 176h24M126 184h36M136 192h18" stroke="#8fe0cc" stroke-width="2.400"/><path d="M30 178h40M220 184h50" stroke="#ff7a8a" stroke-width="2.400"/>',
  },
  austin: {
    sky: ['#e8794a', '#f9b26a', '#ffe9b0'],
    art:
      '<circle cx="66" cy="96" r="24" fill="#fff6d8"/>' +
      towers(152, '#b8655a', [
        [6, 24, 50],
        [214, 20, 78],
        [238, 26, 58],
        [268, 22, 92],
      ]) +
      lights(268, 62, 22, 86, '#ffe9b0') +
      lights(214, 76, 20, 72, '#ffe9b0') +
      '<path d="M84 152v-26h38v-14h10q0-26 18-30v-10h4v10q18 4 18 30h10v14h38v26z" fill="#f3d3bd"/><path d="M132 112h40v5h-40zM122 126h60v4h-60zM84 132h136v3H84z" fill="#d99a86"/><path d="M94 138h5v14h-5zM106 138h5v14h-5zM136 120h4v32h-4zM146 120h4v32h-4zM156 120h4v32h-4zM166 120h4v32h-4zM192 138h5v14h-5zM204 138h5v14h-5z" fill="#c07a68"/>' +
      '<path d="M0 150q90-10 180 0t120-2v18H0z" fill="#4c6b3f"/><path d="M0 164h300v36H0z" fill="#3a6a78"/><path d="M0 164h300v7H0z" fill="#e6d2b4"/><path d="M0 171q25 0 30 24h12q5-24 33-24t33 24h12q5-24 33-24t33 24h12q5-24 33-24t33 24h12q5-24 24-24v-2H0z" fill="#e6d2b4"/>' +
      '<path d="M120 60l5-4 5 4 5-4 5 4-5 2-5 4-5-4zM154 44l5-4 5 4 5-4 5 4-5 2-5 4-5-4zM182 64l4-3 4 3 4-3 4 3-4 2-4 3-4-3zM204 40l4-3 4 3 4-3 4 3-4 2-4 3-4-3z" fill="#5a2f3a"/>',
  },
  london: {
    sky: ['#5f7f9c', '#b7c7cc', '#f7d8a4'],
    art:
      towers(156, '#7f8f9c', [
        [150, 22, 60],
        [252, 26, 54],
        [280, 20, 72],
      ]) +
      '<path d="M178 156l14-104 14 104z" fill="#a9bfc8"/>' +
      '<circle cx="232" cy="112" r="40" fill="none" stroke="#f4f4f0" stroke-width="3"/><path d="M232 72v80M192 112h80M204 84l56 56M260 84l-56 56M232 112l-14 48M232 112l14 48" stroke="#f4f4f0" stroke-width="1.300"/>' +
      '<path d="M58 168V84h26v84z" fill="#c99a56"/><path d="M55 80h32v6H55zM58 60h26v20H58z" fill="#b5854a"/><path d="M58 60l13-28 13 28z" fill="#4c5f58"/><path d="M70 34v-12" stroke="#e8c04a" stroke-width="2"/><circle cx="71" cy="70" r="8" fill="#fffbe8"/><path d="M71 65v5h4" stroke="#33363c" stroke-width="1.600" fill="none"/>' +
      '<path d="M84 168v-34h74v34z" fill="#c99a56"/><path d="M90 134l3-9 3 9zM106 134l3-9 3 9zM122 134l3-9 3 9zM138 134l3-9 3 9z" fill="#b5854a"/><path d="M90 142h5v16h-5zM102 142h5v16h-5zM114 142h5v16h-5zM126 142h5v16h-5zM138 142h5v16h-5zM150 142h4v16h-4z" fill="#ffe9b0"/>' +
      '<path d="M0 166h300v34H0z" fill="#3e5a68"/><path d="M0 160h300v8H0z" fill="#8a8f8c"/><path d="M14 142h34v20H14z" fill="#d2342c"/><path d="M17 145h28v5H17zM17 153h28v4H17z" fill="#dfeaf0"/><circle cx="21" cy="163" r="3" fill="#23262b"/><circle cx="41" cy="163" r="3" fill="#23262b"/><path d="M60 180h50M150 188h70M230 178h40" stroke="#7f9aa6" stroke-width="2"/>',
  },
  singapore: {
    sky: ['#2b2f6b', '#8a5ca8', '#ffb38a'],
    art:
      towers(158, '#4b4a86', [
        [0, 22, 66],
        [26, 18, 90],
        [48, 24, 58],
        [76, 18, 76],
      ]) +
      lights(26, 68, 18, 86) +
      lights(0, 92, 22, 62) +
      lights(76, 82, 18, 72) +
      '<path d="M134 160l5-82h20l7 82zM182 160l5-82h20l7 82zM230 160l5-82h20l7 82z" fill="#e9e6f4"/>' +
      lights(140, 82, 22, 74, '#8f7fc0') +
      lights(188, 82, 22, 74, '#8f7fc0') +
      lights(236, 82, 22, 74, '#8f7fc0') +
      '<path d="M120 70q80-8 164-4-8 14-28 14H138q-14 0-18-10z" fill="#fff"/><path d="M140 66l3-6 3 6zM168 64l3-6 3 6zM200 63l3-6 3 6zM228 62l3-6 3 6zM254 62l3-6 3 6z" fill="#3f8f6a"/>' +
      '<path d="M96 160q-10-24-26-26 10 10 12 26zM104 160q-4-30-18-40 4 16 8 40zM108 160q2-32 12-42 0 16-2 42zM116 160q8-24 22-26-8 10-10 26z" fill="#ffe3d0"/>' +
      '<path d="M0 158h300v42H0z" fill="#22244f"/><path d="M136 168h34M184 168h34M232 168h34M142 178h22M190 178h22M238 178h22M20 172h60" stroke="#c9a0d0" stroke-width="2.400"/>',
  },
});

/** One picture. `id` keeps two of the same place on one page from sharing a sky. */
export function postcard(city: CityId, id: string): string {
  const { sky, art } = CARDS[city];
  const stops = sky
    .map(
      (colour, n) => `<stop offset="${String([0, 0.55, 0.85][n] ?? 1)}" stop-color="${colour}"/>`,
    )
    .join('');
  return (
    `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">` +
    `<defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient></defs>` +
    `<path d="M0 0h300v200H0z" fill="url(#sky-${id})"/>${art}</svg>`
  );
}
