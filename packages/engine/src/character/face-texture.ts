/**
 * Drawing a face.
 *
 * In two layers: what a blink cannot change (skin, freckles, stubble) is kept on a canvas of its
 * own, so that the eyelids moving costs one copy and a few curves rather than the whole face.
 */

import { Color } from 'three';

import {
  FACE_PX_PER_M,
  FACE_TEXTURE_HEIGHT,
  FACE_TEXTURE_WIDTH,
  FACE_WHITE_STRIP_PX,
  facePx,
  facePy,
  measureFace,
} from './face-layout.js';
import type { CharacterLook, MouthShape } from './look.js';
import { mix, slide } from './mesh-builder.js';

/** Everything about a face that moves. */
export interface FaceState {
  /** 0 open, 1 shut. */
  readonly closure: number;
  /** Cheeks pushing the lower lids up, which is the half of a smile the mouth cannot do. */
  readonly squint: number;
  /** −1..1 towards the character's own left, and up. */
  readonly gazeX: number;
  readonly gazeY: number;
  /** 0..1 */
  readonly mouthOpen: number;
  readonly mouth: MouthShape;
  /** Added to the look's own brows: metres up, and radians of scowl. */
  readonly browLift: number;
  readonly browScowl: number;
  readonly flush: number;
  readonly knockedOut: boolean;
}

export interface FacePainter {
  readonly canvas: HTMLCanvasElement;
  /** The part that stays. Needed again only when the look changes. */
  prepare(look: CharacterLook): void;
  paint(look: CharacterLook, state: FaceState): void;
  /** Gives the canvases back at once: whoever held the character may be around for longer. */
  dispose(): void;
}

const P = FACE_PX_PER_M;

/** `colour` multiplied and warmed, as something a canvas can be given. */
function shaded(colour: string, amount: number, towards = '#000000'): string {
  return `#${new Color(colour).lerp(new Color(towards), amount).getHexString()}`;
}

/** How light a skin is, 0..1, because a blush that suits one is invisible on another. */
function lightness(colour: string): number {
  const { r, g, b } = new Color(colour);
  return Math.sqrt(0.3 * r + 0.55 * g + 0.15 * b);
}

/** Repeatable scatter: a freckle has to be in the same place after every slider event. */
function scatter(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function glow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colour: string,
  alpha: number,
  squash = 1,
): void {
  context.save();
  context.translate(x, y);
  context.scale(1, squash);
  const fade = context.createRadialGradient(0, 0, 0, 0, 0, radius);
  fade.addColorStop(0, colour);
  fade.addColorStop(1, `${colour}00`);
  context.globalAlpha = alpha;
  context.fillStyle = fade;
  context.fillRect(-radius, -radius, radius * 2, radius * 2);
  context.restore();
}

function paintSkin(context: CanvasRenderingContext2D, look: CharacterLook): void {
  const face = measureFace(look);
  const light = lightness(look.skin);
  context.fillStyle = look.skin;
  context.fillRect(0, 0, FACE_TEXTURE_WIDTH, FACE_TEXTURE_HEIGHT);

  const rosy = shaded(look.skin, 0.55, light > 0.45 ? '#e0483a' : '#a8322a');
  for (const side of [1, -1]) {
    glow(context, facePx(side * 0.064), facePy(0.094), 0.044 * P, rosy, 0.26, 0.72);
    // Sockets, barely: enough that the eyes sit in the face rather than on it.
    glow(
      context,
      facePx(side * face.eyeX),
      facePy(face.eyeY + 0.01),
      0.042 * P,
      shaded(look.skin, 0.3, '#5a2430'),
      0.32,
      0.8,
    );
  }
  // Under the nose, and the crease below the lip.
  glow(context, facePx(0), facePy(0.079), 0.021 * P, shaded(look.skin, 0.5, '#4a1a1c'), 0.6, 0.42);
  glow(
    context,
    facePx(0),
    facePy(face.mouthY - 0.0155),
    0.016 * P,
    shaded(look.skin, 0.4, '#4a1a1c'),
    0.45,
    0.35,
  );

  if (look.freckles) {
    context.fillStyle = shaded(look.skin, 0.42, light > 0.35 ? '#9a4a1e' : '#1c0c08');
    for (let index = 0; index < 46; index += 1) {
      const side = index % 2 === 0 ? 1 : -1;
      const x = side * mix(0.006, 0.085, scatter(index, 1) ** 0.8);
      const y = 0.106 + (scatter(index, 2) - 0.5) * 0.036 - Math.abs(x) * 0.08;
      context.globalAlpha = 0.45 + 0.4 * scatter(index, 3);
      context.beginPath();
      context.arc(facePx(x), facePy(y), mix(1.6, 3.6, scatter(index, 4)), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  if (look.facialHair === 'stubble') paintStubble(context, look);

  context.fillStyle = '#ffffff';
  context.fillRect(
    0,
    FACE_TEXTURE_HEIGHT - FACE_WHITE_STRIP_PX,
    FACE_TEXTURE_WIDTH,
    FACE_WHITE_STRIP_PX,
  );
}

/** A day's growth. Laid on in shrinking layers, because Safari's canvas has no blur. */
function paintStubble(context: CanvasRenderingContext2D, look: CharacterLook): void {
  /** Up the jaw to the ear, down across the cheek, over the lip and back the same way. */
  const outline = (inset: number): void => {
    const outer = 0.15 - inset * 1.5;
    context.beginPath();
    context.moveTo(facePx(-outer), facePy(0.165));
    for (const side of [-1, 1]) {
      const x = (metres: number): number => facePx(side * metres);
      const cheek = facePy(0.076 - inset);
      const lip = facePy(0.0795 - inset * 0.6);
      if (side < 0) {
        context.bezierCurveTo(x(outer * 0.8), cheek, x(0.06), facePy(0.085 - inset), x(0.034), lip);
        context.quadraticCurveTo(facePx(0), facePy(0.087 - inset * 0.6), facePx(0.034), lip);
      } else {
        context.bezierCurveTo(
          x(0.06),
          facePy(0.085 - inset),
          x(outer * 0.8),
          cheek,
          x(outer),
          facePy(0.165),
        );
      }
    }
    context.lineTo(facePx(outer - 0.03), facePy(-0.03));
    context.lineTo(facePx(-outer + 0.03), facePy(-0.03));
    context.closePath();
  };
  context.save();
  context.fillStyle = shaded(look.hairColour, 0.25);
  context.globalAlpha = 0.075;
  for (let layer = 0; layer < 5; layer += 1) {
    outline(layer * 0.0028);
    context.fill();
  }
  outline(0.004);
  context.clip();
  context.globalAlpha = 0.3;
  for (let index = 0; index < 900; index += 1) {
    const x = (scatter(index, 5) * 2 - 1) * 0.15;
    const y = mix(-0.02, 0.16, scatter(index, 6));
    context.fillRect(facePx(x), facePy(y), 1.6, 3.4);
  }
  context.restore();
}

interface EyeOutline {
  /** Sideways reach of the lid curves' handles: 1 is round-ended, less is pointed. */
  readonly round: number;
  /** How much higher the outer corner is than the inner, in eye half-heights. */
  readonly tilt: number;
  /** How far the upper lid hangs when the eye is as open as it goes. */
  readonly heavy: number;
}
const OUTLINES: Readonly<Record<CharacterLook['eyeShape'], EyeOutline>> = Object.freeze({
  round: { round: 1, tilt: 0.08, heavy: 0.17 },
  almond: { round: 0.62, tilt: 0.28, heavy: 0.06 },
  sleepy: { round: 0.95, tilt: -0.12, heavy: 0.36 },
  wide: { round: 1, tilt: 0.04, heavy: 0.07 },
});

function paintEye(
  context: CanvasRenderingContext2D,
  look: CharacterLook,
  state: FaceState,
  side: number,
): void {
  const face = measureFace(look);
  const { round, tilt, heavy } = OUTLINES[look.eyeShape];
  const halfWidth = face.eyeHalfWidth * P;
  const halfHeight = face.eyeHalfHeight * P;
  const lash = shaded(shaded(look.skin, 0.82, '#1a0f10'), 0.35);
  const lid = shaded(look.skin, 0.17, '#5a2a26');

  context.save();
  context.translate(facePx(side * face.eyeX), facePy(face.eyeY));
  // Drawn as the character's left eye, outer corner to the right, and mirrored for the other.
  context.scale(side, 1);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  if (state.knockedOut) {
    context.strokeStyle = lash;
    context.lineWidth = 0.0058 * P;
    const arm = 0.0135 * P;
    context.beginPath();
    context.moveTo(-arm, -arm);
    context.lineTo(arm, arm);
    context.moveTo(arm, -arm);
    context.lineTo(-arm, arm);
    context.stroke();
    context.restore();
    return;
  }

  const inner = halfHeight * tilt * 0.6;
  const outer = -halfHeight * tilt;
  const closure = Math.min(1, heavy + (1 - heavy) * state.closure);
  // 4/3 is what makes a cubic with vertical handles pass through the top of an ellipse.
  const lower = ((halfHeight * 4) / 3) * (1 - 0.55 * state.squint);
  const upper = mix((-halfHeight * 4) / 3, lower * 0.72, closure);
  const reach = halfWidth * round;
  const lidLine = (height: number): void => {
    context.moveTo(-halfWidth, inner);
    context.bezierCurveTo(-reach, inner + height, reach, outer + height, halfWidth, outer);
  };
  const opening = (from: number): void => {
    context.beginPath();
    lidLine(from);
    context.bezierCurveTo(reach, outer + lower, -reach, inner + lower, -halfWidth, inner);
    context.closePath();
  };

  // The whole socket in lid colour, then the opening over it: a closing eye shows its lid.
  if (closure > 0.02) {
    opening((-halfHeight * 4) / 3);
    context.fillStyle = lid;
    context.fill();
  }
  opening(upper);
  context.save();
  context.clip();
  context.fillStyle = '#fdfaf5';
  context.fillRect(-halfWidth * 1.2, -halfHeight * 1.6, halfWidth * 2.4, halfHeight * 3.2);

  const iris = Math.max(halfHeight * 0.8, Math.min(halfWidth, halfHeight * 1.2) * 0.78);
  // Resting a little inwards. Two eyes looking dead ahead look at nothing.
  const x = -halfWidth * 0.07 + side * state.gazeX * halfWidth * 0.32;
  const y = halfHeight * (0.02 + heavy * 0.3) - state.gazeY * halfHeight * 0.24;
  context.fillStyle = shaded(look.eyeColour, 0.55);
  context.beginPath();
  context.arc(x, y, iris, 0, Math.PI * 2);
  context.fill();
  const depth = context.createLinearGradient(0, y - iris, 0, y + iris);
  depth.addColorStop(0, shaded(look.eyeColour, 0.3));
  depth.addColorStop(1, shaded(look.eyeColour, 0.32, '#ffffff'));
  context.fillStyle = depth;
  context.beginPath();
  context.arc(x, y, iris * 0.84, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#120d10';
  context.beginPath();
  context.arc(x, y, iris * 0.56, 0, Math.PI * 2);
  context.fill();
  // The upper lid's shadow, over everything but the highlights.
  context.save();
  context.beginPath();
  lidLine(upper);
  context.lineWidth = halfHeight * 0.55;
  context.strokeStyle = 'rgba(40,20,45,.2)';
  context.stroke();
  context.restore();
  // One light, so the highlight is on the same side of both eyes and not mirrored.
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(x + side * iris * 0.32, y - iris * 0.36, iris * 0.27, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 0.7;
  context.beginPath();
  context.arc(x - side * iris * 0.38, y + iris * 0.42, iris * 0.13, 0, Math.PI * 2);
  context.fill();
  context.restore();

  context.strokeStyle = lash;
  context.lineWidth = 0.0046 * P;
  context.beginPath();
  lidLine(upper);
  // Flicked past the corner, the way lashes gather there.
  context.lineTo(halfWidth + 0.0036 * P, outer - 0.0022 * P * (closure < 0.7 ? 1 : -1));
  context.stroke();
  context.globalAlpha = 0.35;
  context.lineWidth = 0.0016 * P;
  context.beginPath();
  context.moveTo(halfWidth, outer);
  context.bezierCurveTo(reach, outer + lower, -reach, inner + lower, -halfWidth, inner);
  context.stroke();
  context.restore();
}

function paintBrow(
  context: CanvasRenderingContext2D,
  look: CharacterLook,
  state: FaceState,
  side: number,
): void {
  const face = measureFace(look);
  const half = Math.max(0.019, face.eyeHalfWidth * 0.98) * P;
  const thick = slide(look.browWeight, 0.0026, 0.0058, 0.0102) * P;
  const scowl = slide(look.browAngle, -0.36, -0.02, 0.4) + state.browScowl;
  context.save();
  context.translate(facePx(side * (face.eyeX + 0.001)), facePy(face.browY + state.browLift));
  context.scale(side, 1);
  context.rotate(-scowl);
  // Grey and pastel hair would vanish against skin, so a brow is always the darker of the two.
  context.fillStyle = shaded(
    look.hairColour,
    lightness(look.hairColour) > lightness(look.skin) * 0.8 ? 0.5 : 0.22,
  );
  const arch = 0.0055 * P;
  context.beginPath();
  context.moveTo(-half, thick * 0.42);
  context.quadraticCurveTo(-half - thick * 0.25, -thick * 0.45, -half + thick * 0.3, -thick * 0.62);
  context.quadraticCurveTo(half * 0.25, -arch - thick * 0.75, half, arch * 0.35);
  context.quadraticCurveTo(half * 0.2, -arch + thick * 0.45, -half, thick * 0.42);
  context.closePath();
  context.fill();
  context.restore();
}

function paintMouth(
  context: CanvasRenderingContext2D,
  look: CharacterLook,
  state: FaceState,
): void {
  const face = measureFace(look);
  const line = shaded(look.skin, 0.72, '#3a0f12');
  const lip = shaded(look.skin, 0.36, '#c03a3c');
  const wide = 0.0285 * P;
  const { mouth } = state;
  const open = state.mouthOpen;
  context.save();
  context.translate(facePx(0), facePy(face.mouthY));
  context.lineCap = 'round';
  context.lineJoin = 'round';

  if (mouth === 'grin' || open > 0.05) {
    // Corners up for anything cheerful, down for anything not, and round for speech.
    const cheer =
      mouth === 'frown' ? -0.5 : mouth === 'neutral' ? 0.05 : mouth === 'grin' ? 1 : 0.6;
    const half = wide * (mouth === 'grin' ? 1.06 : mix(0.86, 0.6, open));
    const corner = -cheer * 0.0085 * P;
    const top = mouth === 'grin' ? -0.0005 * P : -mix(0.001, 0.008, open) * P;
    const depth = (mouth === 'grin' ? 0.0145 : 0.004) * P + open * 0.017 * P;
    const shape = (): void => {
      context.beginPath();
      context.moveTo(-half, corner);
      context.bezierCurveTo(-half * 0.55, top, half * 0.55, top, half, corner);
      context.bezierCurveTo(half * 0.82, depth * 1.28, -half * 0.82, depth * 1.28, -half, corner);
      context.closePath();
    };
    shape();
    context.save();
    context.clip();
    context.fillStyle = shaded(look.skin, 0.9, '#3d0a14');
    context.fillRect(-wide * 2, -0.03 * P, wide * 4, 0.08 * P);
    context.fillStyle = '#d9636a';
    context.beginPath();
    context.ellipse(0, depth * 1.02, half * 0.55, depth * 0.42, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fffdf6';
    context.beginPath();
    context.moveTo(-half * 1.1, corner - 0.01 * P);
    context.lineTo(half * 1.1, corner - 0.01 * P);
    context.lineTo(half, corner + 0.003 * P);
    context.quadraticCurveTo(0, top + 0.0135 * P + depth * 0.12, -half, corner + 0.003 * P);
    context.closePath();
    if (mouth !== 'neutral' || open > 0.45) context.fill();
    context.restore();
    shape();
    context.strokeStyle = line;
    context.lineWidth = 0.0026 * P;
    context.stroke();
    context.restore();
    return;
  }

  // Shut: one line that does the acting, and a hint of a lower lip.
  const curve =
    mouth === 'smile' ? 0.0105 : mouth === 'frown' ? -0.009 : mouth === 'neutral' ? 0.0012 : 0.005;
  const skew = mouth === 'smirk' ? 0.0075 * P : 0;
  const half = mouth === 'smile' ? wide : wide * 0.84;
  const bend = curve * P;
  context.strokeStyle = lip;
  context.globalAlpha = 0.55;
  context.lineWidth = 0.0055 * P;
  context.beginPath();
  context.moveTo(-half * 0.5, bend * 0.5 + 0.0042 * P);
  context.quadraticCurveTo(
    skew * 0.3,
    bend * 0.95 + 0.0058 * P,
    half * 0.5,
    bend * 0.5 + 0.0042 * P - skew * 0.3,
  );
  context.stroke();
  context.globalAlpha = 1;
  context.strokeStyle = line;
  context.lineWidth = 0.0036 * P;
  context.beginPath();
  context.moveTo(-half, -bend * 0.5 + skew * 0.15);
  context.quadraticCurveTo(half * (skew > 0 ? 0.25 : 0), bend * 1.5, half, -bend * 0.5 - skew);
  context.stroke();
  // Dimples stop a smile being a bracket turned on its side.
  if (mouth === 'smile' || mouth === 'smirk') {
    context.lineWidth = 0.0024 * P;
    context.beginPath();
    if (mouth === 'smile') {
      context.moveTo(-half - 0.0022 * P, -bend * 0.5 - 0.0038 * P);
      context.quadraticCurveTo(
        -half - 0.003 * P,
        -bend * 0.5,
        -half + 0.001 * P,
        -bend * 0.5 + 0.0022 * P,
      );
    }
    const y = -bend * 0.5 - skew;
    context.moveTo(half + 0.0022 * P, y - 0.0038 * P);
    context.quadraticCurveTo(half + 0.003 * P, y, half - 0.001 * P, y + 0.0022 * P);
    context.stroke();
  }
  context.restore();
}

/**
 * @param scale 1 for a character somebody looks at closely, less for one of a crowd.
 * @returns `null` where there is no canvas to draw on, which is every test run in Node.
 */
export function createFacePainter(scale: number): FacePainter | null {
  if (typeof document === 'undefined') return null;
  const make = (): CanvasRenderingContext2D | null => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(FACE_TEXTURE_WIDTH * scale);
    canvas.height = Math.round(FACE_TEXTURE_HEIGHT * scale);
    return canvas.getContext('2d');
  };
  const still = make();
  const context = make();
  if (still === null || context === null) return null;
  still.scale(scale, scale);

  return {
    canvas: context.canvas,
    prepare(look) {
      paintSkin(still, look);
    },
    paint(look, state) {
      if (still.canvas.width === 0) return;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.drawImage(still.canvas, 0, 0);
      context.scale(scale, scale);
      if (state.flush > 0) {
        for (const side of [1, -1]) {
          glow(context, facePx(side * 0.06), facePy(0.098), 0.036 * P, '#e2473f', state.flush, 0.7);
        }
        glow(context, facePx(0), facePy(0.104), 0.022 * P, '#e2473f', state.flush * 0.8);
      }
      for (const side of [1, -1]) paintEye(context, look, state, side);
      for (const side of [1, -1]) paintBrow(context, look, state, side);
      paintMouth(context, look, state);
    },
    dispose() {
      still.canvas.width = context.canvas.width = 0;
    },
  };
}
