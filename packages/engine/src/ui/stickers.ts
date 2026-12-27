/**
 * The stickers that come with the shirt studio.
 *
 * Drawn here as SVG rather than downloaded: twenty of them weigh less than one photograph, and
 * the same text is both the button in the tray and, rasterised once, the picture on the shirt.
 * All of them are original. None is a real company's mark.
 */

export interface Sticker {
  /** What a print layer stores. The prefix is what tells it from a player's own picture. */
  readonly id: string;
  readonly label: string;
  readonly svg: string;
}

export const STICKER_PREFIX = 'sticker-';

/** The size every sticker is drawn at, and the most a picture is ever stored at. */
export const STICKER_PX = 512;

const INK = '#1d2230';
const PAPER = '#fffaf0';
const RED = '#e4572e';
const GOLD = '#f6b93b';
const TEAL = '#2a9d8f';
const BLUE = '#3d6fd1';
const PINK = '#f28fb0';

const ROUND = "ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold','Trebuchet MS',sans-serif";
const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";

/** Text of a fixed width, because the same system font is not the same width everywhere. */
function words(
  text: string,
  x: number,
  y: number,
  size: number,
  width: number,
  fill: string,
  font = ROUND,
): string {
  return (
    `<text x="${String(x)}" y="${String(y)}" font-family="${font}" font-weight="800" ` +
    `font-size="${String(size)}" text-anchor="middle" fill="${fill}" ` +
    `textLength="${String(width)}" lengthAdjust="spacingAndGlyphs">${text}</text>`
  );
}

/** Two eyes and a small smile, which turn any object into somebody. */
function face(x: number, y: number, size = 1, ink = INK): string {
  const at = (dx: number, dy: number): string =>
    `${(x + dx * size).toFixed(1)} ${(y + dy * size).toFixed(1)}`;
  const dot = (dx: number): string =>
    `<circle cx="${(x + dx * size).toFixed(1)}" cy="${String(y)}" r="${(9 * size).toFixed(1)}" fill="${ink}"/>`;
  return (
    dot(-34) +
    dot(34) +
    `<path d="M${at(-15, 12)}Q${at(0, 30)} ${at(15, 12)}" fill="none" stroke="${ink}" ` +
    `stroke-width="${(7 * size).toFixed(1)}" stroke-linecap="round"/>`
  );
}

/** Wraps a drawing in the white edge a vinyl sticker is cut with, whatever its outline. */
function sticker(id: string, label: string, art: string): Sticker {
  return Object.freeze({
    id: STICKER_PREFIX + id,
    label,
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${String(STICKER_PX)}" height="${String(STICKER_PX)}" viewBox="0 0 512 512">` +
      // Blurred and then hardened, which gives round corners. A dilate alone gives square ones.
      '<filter id="cut" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">' +
      '<feGaussianBlur in="SourceAlpha" stdDeviation="7"/>' +
      '<feComponentTransfer><feFuncA type="linear" slope="22" intercept="-1"/></feComponentTransfer>' +
      '<feComposite in2="SourceAlpha" operator="over" result="edge"/>' +
      `<feFlood flood-color="${PAPER}"/><feComposite in2="edge" operator="in" result="paper"/>` +
      '<feMerge><feMergeNode in="paper"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      `<g filter="url(#cut)" stroke-linejoin="round">${art}</g></svg>`,
  });
}

export const STICKERS: readonly Sticker[] = Object.freeze([
  sticker(
    'ship-it',
    'Ship it',
    `<path d="M150 118h52v112h-52z" fill="${INK}"/><path d="M150 118h52v30h-52z" fill="${GOLD}"/>` +
      `<circle cx="196" cy="78" r="20" fill="#c9d2e3"/><circle cx="236" cy="56" r="27" fill="#dde3ef"/>` +
      `<path d="M96 206h180v70H96z" fill="${PAPER}"/><path d="M118 226h24v22h-24zM162 226h24v22h-24zM206 226h24v22h-24z" fill="${BLUE}"/>` +
      `<path d="M288 214h64v62h-64z" fill="${TEAL}"/><path d="M356 214h64v62h-64z" fill="${GOLD}"/><path d="M322 150h64v60h-64z" fill="${PINK}"/>` +
      `<path d="M36 276h440l-52 130q-6 14-22 14H112q-14 0-20-12z" fill="${RED}"/>` +
      `<path d="M36 276h440l-9 24H46z" fill="${INK}"/>` +
      words('SHIP IT', 258, 382, 78, 270, PAPER) +
      `<path d="M50 436q34-26 68 0t68 0 68 0 68 0 68 0 68 0v30H50z" fill="${BLUE}"/>`,
  ),
  sticker(
    'works-on-my-machine',
    'Works on my machine',
    `<circle cx="256" cy="256" r="218" fill="${TEAL}"/><circle cx="256" cy="256" r="196" fill="none" stroke="${PAPER}" stroke-width="7" stroke-dasharray="4 16" stroke-linecap="round"/>` +
      words('WORKS ON', 256, 158, 56, 236, PAPER) +
      `<rect x="158" y="182" width="196" height="132" rx="12" fill="${INK}"/><rect x="172" y="196" width="168" height="104" rx="4" fill="${PAPER}"/>` +
      `<path d="M126 314h260l14 20q2 8-8 8H120q-10 0-8-8z" fill="#c9d2e3"/>` +
      `<path d="M218 248l28 28 52-56" fill="none" stroke="${RED}" stroke-width="20" stroke-linecap="round"/>` +
      words('MY MACHINE', 256, 398, 50, 240, PAPER),
  ),
  sticker(
    'sleep-404',
    '404 sleep not found',
    `<rect x="36" y="96" width="440" height="320" rx="40" fill="#2b2f63"/>` +
      `<path d="M306 146a78 78 0 1 0 0 146 64 64 0 0 1 0-146z" transform="translate(-2 -8)" fill="${GOLD}"/>` +
      `<path d="M96 138l6 14 14 6-14 6-6 14-6-14-14-6 14-6zM420 150l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" fill="${PAPER}"/>` +
      words('4', 120, 278, 160, 88, PAPER) +
      words('4', 392, 278, 160, 88, PAPER) +
      words('sleep not found', 256, 366, 48, 350, PINK, MONO),
  ),
  sticker(
    'bridge',
    'The bridge',
    `<clipPath id="disc"><circle cx="256" cy="256" r="214"/></clipPath><g clip-path="url(#disc)">` +
      `<path d="M0 0h512v512H0z" fill="${GOLD}"/><circle cx="256" cy="220" r="96" fill="#fde7a9"/>` +
      `<path d="M0 330q90-90 180-20t180-30 170 10v230H0z" fill="${TEAL}"/>` +
      `<path d="M0 380h512v140H0z" fill="${BLUE}"/>` +
      `<g fill="${RED}"><path d="M138 90h12v330h-12zM170 90h12v330h-12zM138 100h44v16h-44zM138 170h44v14h-44zM138 240h44v14h-44zM330 90h12v330h-12zM362 90h12v330h-12zM330 100h44v16h-44zM330 170h44v14h-44zM330 240h44v14h-44zM0 322h512v18H0z"/></g>` +
      `<path d="M-20 330Q100 250 160 94Q256 500 352 94Q412 250 532 330" fill="none" stroke="${RED}" stroke-width="9"/>` +
      `<path d="M206 236v90M232 278v48M256 290v36M280 278v48M306 236v90M110 210v116M70 268v58M402 210v116M442 268v58" stroke="${RED}" stroke-width="5"/>` +
      `<path d="M30 420q30-46 82-28 30-44 84-12 40-34 82 4 46-34 86 8 60-20 90 28 60 0 70 60H0z" fill="${PAPER}"/></g>`,
  ),
  sticker(
    'fog',
    'Fog',
    `<path d="M118 332q-74 0-74-66 0-60 62-66 6-88 102-92 62-2 92 50 26-20 62-12 52 12 50 64 60 8 58 62-4 60-72 60z" fill="#dfe7f3"/>` +
      `<path d="M118 332q-74 0-74-66 0-22 10-36 16 56 96 56h226q70 0 86-46 10 14 8 32-4 60-72 60z" fill="#bccbe2"/>` +
      `<path d="M170 222q16 16 34 0M286 222q16 16 34 0" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>` +
      `<circle cx="150" cy="252" r="15" fill="${PINK}"/><circle cx="340" cy="252" r="15" fill="${PINK}"/>` +
      `<path d="M230 250q15 16 30 0" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>` +
      `<path d="M92 372h210M340 372h70M140 412h60M236 412h170" stroke="#bccbe2" stroke-width="18" stroke-linecap="round"/>`,
  ),
  sticker(
    'burrito',
    'Mission burrito',
    `<g transform="rotate(-24 256 256)">` +
      `<path d="M172 120q84-60 168 0l10 160H162z" fill="#f0d3a0"/><path d="M178 122q78-46 156 0-14 32-78 32t-78-32z" fill="#7a4a2a"/>` +
      `<path d="M196 118q16-22 34-6 14-22 34-6 16-18 30 0 18-10 26 10-60 30-124 2z" fill="#74b04c"/><circle cx="226" cy="124" r="9" fill="${RED}"/><circle cx="290" cy="126" r="9" fill="${RED}"/><circle cx="258" cy="134" r="8" fill="${PAPER}"/>` +
      `<path d="M206 170q8 30 0 60M306 176q-10 20-4 44" stroke="#c99a5b" stroke-width="9" stroke-linecap="round" fill="none"/>` +
      face(256, 208, 0.95) +
      `<path d="M150 262l26 18 26-20 28 20 26-20 28 20 26-20 26 20 26-18-10 156q-4 34-34 34H194q-30 0-34-34z" fill="#c4ccd9"/>` +
      `<path d="M178 300l30 60-24 60M330 296l-34 50 22 90M236 320l24 40-18 74" stroke="#97a3b6" stroke-width="8" fill="none" stroke-linecap="round"/></g>`,
  ),
  sticker(
    'sourdough',
    'Sourdough',
    `<path d="M52 292q0-150 204-150t204 150q0 92-204 92T52 292z" fill="#c4803e"/>` +
      `<path d="M74 276q14-112 182-112t182 112q-30 48-182 48T74 276z" fill="#dda25a"/>` +
      `<path d="M150 184q34 16 30 54M226 168q36 20 32 64M304 172q34 20 28 60" fill="none" stroke="#fbe8c4" stroke-width="22" stroke-linecap="round"/>` +
      face(256, 300, 1.05) +
      `<circle cx="180" cy="322" r="15" fill="#e98a6a"/><circle cx="332" cy="322" r="15" fill="#e98a6a"/>` +
      `<path d="M206 118q-18-20 0-38t0-38M262 112q-18-20 0-38t0-38M318 118q-18-20 0-38t0-38" fill="none" stroke="#dfe7f3" stroke-width="13" stroke-linecap="round"/>` +
      words('STILL ALIVE', 256, 452, 46, 280, INK),
  ),
  sticker(
    'terminal',
    'Terminal',
    `<rect x="32" y="102" width="448" height="308" rx="26" fill="${INK}"/><path d="M32 154v-26q0-26 26-26h396q26 0 26 26v26z" fill="#3a4258"/>` +
      `<circle cx="66" cy="128" r="11" fill="${RED}"/><circle cx="100" cy="128" r="11" fill="${GOLD}"/><circle cx="134" cy="128" r="11" fill="#5ec27a"/>` +
      `<g font-family="${MONO}" font-weight="700" font-size="40"><text x="60" y="222" fill="#5ec27a">$</text>` +
      `<text x="96" y="222" fill="${PAPER}" textLength="290" lengthAdjust="spacingAndGlyphs">rm -rf monday</text>` +
      `<text x="60" y="286" fill="#9fb0cf" textLength="330" lengthAdjust="spacingAndGlyphs">permission denied</text>` +
      `<text x="60" y="350" fill="#5ec27a">$</text></g><path d="M98 318h24v40H98z" fill="${PAPER}"/>`,
  ),
  sticker(
    'duck',
    'Debugging duck',
    `<path d="M92 300q-34-60-10-84 40 40 92 26-46-28-46-82 0-92 92-92t92 92q0 40-20 64 130-30 156 30-6 172-190 172-140 0-166-126z" fill="${GOLD}"/>` +
      `<path d="M270 296q90-34 126 2-28 74-104 66-50-8-22-68z" fill="#e39a26"/>` +
      `<path d="M124 158q-64-4-74 24 32 36 82 18z" fill="${RED}"/>` +
      `<circle cx="184" cy="138" r="17" fill="${INK}"/><circle cx="190" cy="132" r="6" fill="${PAPER}"/>` +
      `<path d="M292 24h172q18 0 18 18v72q0 18-18 18h-98l-40 34 4-34h-38q-18 0-18-18V42q0-18 18-18z" fill="${INK}"/>` +
      words('and then?', 378, 90, 34, 160, PAPER, MONO),
  ),
  sticker(
    'cable-car',
    'Cable car',
    `<g transform="rotate(-9 256 256)"><path d="M84 124h344l24 44H60z" fill="${INK}"/><path d="M130 96h252v30H130z" fill="${GOLD}"/>` +
      `<path d="M78 168h356v176H78z" fill="${PAPER}"/><path d="M166 168h180v176H166z" fill="${TEAL}"/>` +
      `<path d="M184 186h42v72h-42zM236 186h42v72h-42zM288 186h42v72h-42z" fill="#cfe6f0"/>` +
      `<path d="M96 168v176M130 168v176M382 168v176M416 168v176" stroke="${RED}" stroke-width="11"/>` +
      `<path d="M62 300h388v64H62z" fill="${RED}"/>` +
      words('POWELL &amp; HYPE', 256, 348, 40, 300, PAPER) +
      `<path d="M96 364h320v18H96z" fill="${INK}"/><circle cx="152" cy="392" r="26" fill="${INK}"/><circle cx="360" cy="392" r="26" fill="${INK}"/><circle cx="152" cy="392" r="9" fill="${GOLD}"/><circle cx="360" cy="392" r="9" fill="${GOLD}"/></g>` +
      `<path d="M50 474L462 408" stroke="#8993a8" stroke-width="12" stroke-linecap="round"/>`,
  ),
  sticker(
    'latte',
    'Nine dollar latte',
    `<path d="M128 150h256l-30 304q-2 18-20 18H178q-18 0-20-18z" fill="${PAPER}"/>` +
      `<path d="M137 234h238l-14 142H151z" fill="#b7794a"/>` +
      `<path d="M112 112h288q10 0 10 12v30H102v-30q0-12 10-12zM138 72h236l12 40H126z" fill="${INK}"/>` +
      words('$9', 256, 332, 108, 128, PAPER) +
      words('OAT, SORRY', 256, 424, 30, 150, INK),
  ),
  sticker(
    'lgtm',
    'LGTM',
    `<g transform="rotate(-8 256 256)"><rect x="40" y="150" width="432" height="200" rx="26" fill="#5ec27a"/>` +
      `<rect x="58" y="168" width="396" height="164" rx="14" fill="none" stroke="${INK}" stroke-width="9"/>` +
      words('LGTM', 256, 274, 112, 330, INK) +
      words('(did not read it)', 256, 315, 29, 250, INK, MONO) +
      `</g>`,
  ),
  sticker(
    'pre-seed',
    'Pre-seed',
    `<path d="M256 312q-8-90 6-150" stroke="#3f8a45" stroke-width="18" fill="none" stroke-linecap="round"/>` +
      `<path d="M260 190q-20-104-140-96 6 106 140 96z" fill="#74b04c"/><path d="M262 160q16-98 130-90-4 100-130 90z" fill="#5a9b3f"/>` +
      `<path d="M116 292h280l-26 112q-4 18-24 18H166q-20 0-24-18z" fill="${RED}"/><path d="M100 268h312v46H100z" fill="#c6431f"/>` +
      face(256, 352, 1.1, PAPER) +
      words('PRE-SEED', 256, 478, 52, 260, INK),
  ),
  sticker(
    'stealth',
    'Stealth mode',
    `<path d="M256 58q104 0 136 108l28 160q4 34-28 34H120q-32 0-28-34l28-160Q152 58 256 58z" fill="${INK}"/>` +
      `<path d="M150 178q106-44 212 0 16 70-20 78-86 18-172 0-36-8-20-78z" fill="#f0c9a4"/>` +
      `<path d="M176 206l54 16M336 206l-54 16" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><circle cx="208" cy="232" r="11" fill="${INK}"/><circle cx="304" cy="232" r="11" fill="${INK}"/>` +
      `<path d="M400 300l62-18-20 46 34 30-70-6z" fill="${RED}"/><path d="M92 312h328v28H92z" fill="${RED}"/>` +
      `<rect x="56" y="372" width="400" height="78" rx="16" fill="${GOLD}"/>` +
      words('STEALTH MODE', 256, 428, 46, 350, INK),
  ),
  sticker(
    'painted-lady',
    'Painted lady',
    `<path d="M130 210h252v256H130z" fill="${PINK}"/><path d="M106 214L256 60l150 154z" fill="#5d3f77"/><path d="M152 206L256 98l104 108z" fill="${PINK}"/>` +
      `<path d="M106 206h300v18H106z" fill="${PAPER}"/><circle cx="256" cy="168" r="24" fill="${PAPER}"/><circle cx="256" cy="168" r="14" fill="${BLUE}"/>` +
      `<path d="M142 244h122v178H142z" fill="${PAPER}"/><path d="M154 258h28v62h-28zM190 258h28v62h-28zM226 258h26v62h-26zM154 344h28v66h-28zM190 344h28v66h-28zM226 344h26v66h-26z" fill="${BLUE}"/>` +
      `<path d="M290 254h72v68h-72z" fill="${PAPER}"/><path d="M300 264h52v48h-52z" fill="${BLUE}"/>` +
      `<path d="M288 344h76v84h-76z" fill="${PAPER}"/><path d="M298 354h56v74h-56z" fill="${TEAL}"/><circle cx="342" cy="394" r="5" fill="${GOLD}"/>` +
      `<path d="M280 428h92v14h-92zM272 442h108v14H272zM264 456h124v14H264z" fill="#cbbfd8"/>` +
      words('$4,800/mo', 196, 454, 28, 116, INK),
  ),
  sticker(
    'sea-lion',
    'Sea lion',
    `<path d="M150 402q-20-120 40-206 10-110 100-116 74 0 84 62 44 18 38 42-8 24-66 18 6 60 66 118 44 40 40 82z" fill="#8a6a55"/>` +
      `<path d="M196 402q-16-90 40-170 60 10 74 70 10 50 60 100z" fill="#b08d74"/>` +
      `<circle cx="306" cy="134" r="12" fill="${INK}"/><path d="M382 140q18 0 22 12-10 12-26 8z" fill="${INK}"/>` +
      `<path d="M366 168l70 2M366 178l64 18M362 186l50 34" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M172 330q-70 20-104 74h92z" fill="#6f5342"/>` +
      `<path d="M34 396h444v34H34z" fill="#a9713f"/><path d="M34 430h444v12H34z" fill="#7a4d28"/><path d="M96 442h32v36H96zM384 442h32v36h-32z" fill="#7a4d28"/>` +
      `<rect x="146" y="412" width="220" height="68" rx="12" fill="${GOLD}"/>` +
      words('OUT OF OFFICE', 256, 456, 28, 190, INK),
  ),
  sticker(
    'pigeon',
    'Pigeon CEO',
    `<path d="M150 208q-14-140 92-140 84 0 84 90 90 40 128 206-70 26-128 0-20 70-98 70-86-10-90-96-2-60 12-130z" fill="#8d9ab4"/>` +
      `<path d="M150 208q4 60 60 62t112-50q8 120-60 148-110-30-112-160z" fill="${TEAL}"/>` +
      `<path d="M152 150l-54 24 58 20z" fill="${GOLD}"/><circle cx="214" cy="138" r="20" fill="${RED}"/><circle cx="214" cy="138" r="9" fill="${INK}"/>` +
      `<path d="M326 250q90 20 128 114-90 10-150-34z" fill="#6b7892"/>` +
      `<path d="M176 226l54 96 66-104" fill="none" stroke="${RED}" stroke-width="12"/><rect x="178" y="312" width="108" height="78" rx="10" fill="${PAPER}"/>` +
      words('CEO', 232, 368, 46, 82, INK) +
      `<path d="M222 432v36M276 428v40M200 472h44M254 472h44" stroke="${RED}" stroke-width="13" stroke-linecap="round"/>`,
  ),
  sticker(
    'feature',
    'Not a bug',
    `<path d="M150 150l-44-40M362 150l44-40M106 250H52M406 250h54M128 340l-50 40M384 340l50 40" stroke="${INK}" stroke-width="17" stroke-linecap="round"/>` +
      `<path d="M172 140q84-100 168 0z" fill="${INK}"/><circle cx="222" cy="116" r="11" fill="${PAPER}"/><circle cx="290" cy="116" r="11" fill="${PAPER}"/>` +
      `<ellipse cx="256" cy="264" rx="152" ry="140" fill="${RED}"/><path d="M256 126v278" stroke="${INK}" stroke-width="12"/>` +
      `<circle cx="176" cy="206" r="23" fill="${INK}"/><circle cx="336" cy="206" r="23" fill="${INK}"/><circle cx="196" cy="354" r="20" fill="${INK}"/><circle cx="316" cy="354" r="20" fill="${INK}"/>` +
      `<rect x="54" y="244" width="404" height="80" rx="14" fill="${PAPER}"/><rect x="62" y="252" width="388" height="64" rx="9" fill="${INK}"/>` +
      words("IT'S A FEATURE", 256, 299, 42, 350, GOLD),
  ),
  sticker(
    'conflict',
    'Merge conflict',
    `<rect x="30" y="110" width="452" height="292" rx="22" fill="#23283a"/><path d="M30 178h452v62H30z" fill="#23513f"/><path d="M30 286h452v62H30z" fill="#24406e"/>` +
      `<g font-family="${MONO}" font-weight="700" font-size="34" fill="${PAPER}">` +
      `<text x="54" y="160" fill="#9fb0cf" textLength="250" lengthAdjust="spacingAndGlyphs">&lt;&lt;&lt;&lt;&lt;&lt;&lt; me</text>` +
      `<text x="54" y="221" textLength="290" lengthAdjust="spacingAndGlyphs">let’s grab lunch</text>` +
      `<text x="54" y="275" fill="#9fb0cf" textLength="150" lengthAdjust="spacingAndGlyphs">=======</text>` +
      `<text x="54" y="329" textLength="350" lengthAdjust="spacingAndGlyphs">could be an email</text>` +
      `<text x="54" y="384" fill="#9fb0cf" textLength="290" lengthAdjust="spacingAndGlyphs">&gt;&gt;&gt;&gt;&gt;&gt;&gt; my boss</text></g>`,
  ),
  sticker(
    'sutro',
    'Sutro Tower',
    `<path d="M256 40l214 372H42z" fill="#5d3f77"/><path d="M256 40l214 372H256z" fill="#7a4f8d"/><circle cx="256" cy="286" r="92" fill="${GOLD}"/>` +
      `<path d="M42 412l70-120q60 60 144 10t140-20l74 130z" fill="${INK}"/>` +
      `<g stroke="${RED}" fill="none"><path d="M214 366l16-210M298 366l-16-210M256 366V150" stroke-width="12"/><path d="M220 296h72M226 226h60M230 176h52" stroke-width="10"/></g>` +
      `<path d="M230 160v-52M256 154V92M282 160v-52" stroke="${PAPER}" stroke-width="9" stroke-linecap="round"/>` +
      `<path d="M70 412q10-44 60-32 40-40 90-6 44-30 84 2 60-16 72 6 60-10 66 30z" fill="${PAPER}"/>` +
      words('FULL BARS', 256, 470, 46, 250, INK),
  ),
]);

const BY_ID: ReadonlyMap<string, Sticker> = new Map(STICKERS.map((each) => [each.id, each]));

export function stickerById(id: string): Sticker | null {
  return BY_ID.get(id) ?? null;
}

/** The drawing as an address an `img` accepts. Everything in it comes from the list above. */
export function stickerUrl(sticker: Sticker): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sticker.svg)}`;
}
