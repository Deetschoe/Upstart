/** A small drawing of somebody's face and shoulders, from the same look they are dressed in. */

import type { CharacterLook } from '../character/look.js';

export type PortraitMood = 'calm' | 'talking' | 'cross';

type Pen = CanvasRenderingContext2D;

/** Drawn on a hundred by a hundred, whatever the canvas. */
const UNITS = 100;
const INK = '#241d1f';

function shade(hex: string, by: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const part = (shift: number): number => {
    const channel = (value >> shift) & 0xff;
    return Math.round(by < 0 ? channel * (1 + by) : channel + (255 - channel) * by);
  };
  return `rgb(${String(part(16))},${String(part(8))},${String(part(0))})`;
}

function fill(pen: Pen, colour: string, draw: () => void): void {
  pen.fillStyle = colour;
  pen.beginPath();
  draw();
  pen.fill();
}

function line(pen: Pen, colour: string, width: number, draw: () => void): void {
  pen.strokeStyle = colour;
  pen.lineWidth = width;
  pen.beginPath();
  draw();
  pen.stroke();
}

function backHair(pen: Pen, look: CharacterLook): void {
  const colour = shade(look.hairColour, -0.18);
  switch (look.hair) {
    case 'long':
      fill(pen, colour, () => pen.roundRect(24, 24, 52, 58, 22));
      return;
    case 'bob':
      fill(pen, colour, () => pen.roundRect(24, 24, 52, 42, 18));
      return;
    case 'afro':
      fill(pen, look.hairColour, () => pen.ellipse(50, 35, 33, 30, 0, 0, Math.PI * 2));
      return;
    case 'curly':
      fill(pen, colour, () => {
        for (const [x, y] of [
          [29, 38],
          [71, 38],
          [30, 48],
          [70, 48],
          [34, 27],
          [66, 27],
        ] as const) {
          pen.moveTo(x + 8, y);
          pen.arc(x, y, 8, 0, Math.PI * 2);
        }
      });
      return;
    case 'bun':
      fill(pen, look.hairColour, () => pen.arc(50, 13, 9, 0, Math.PI * 2));
      return;
    default:
  }
}

function frontHair(pen: Pen, look: CharacterLook): void {
  const { hair, hairColour } = look;
  if (hair === 'none') return;
  if (hair === 'buzz') {
    pen.globalAlpha = 0.55;
    fill(pen, hairColour, () => {
      pen.ellipse(50, 40, 23.5, 25, 0, Math.PI * 1.03, Math.PI * 1.97);
    });
    pen.globalAlpha = 1;
    return;
  }
  if (hair === 'mohawk') {
    fill(pen, hairColour, () => pen.roundRect(43, 5, 14, 26, 6));
    return;
  }
  if (hair === 'curly') {
    fill(pen, hairColour, () => {
      for (const [x, y, r] of [
        [33, 25, 8],
        [42, 19, 9],
        [53, 18, 9],
        [64, 22, 8],
        [69, 30, 6],
      ] as const) {
        pen.moveTo(x + r, y);
        pen.arc(x, y, r, 0, Math.PI * 2);
      }
    });
    return;
  }
  const lift = hair === 'afro' ? 0 : 3;
  fill(pen, hairColour, () => {
    pen.moveTo(25.5, 43);
    pen.bezierCurveTo(22, 20 - lift, 38, 13 - lift, 50, 13 - lift);
    pen.bezierCurveTo(63, 13 - lift, 78, 20 - lift, 74.5, 43);
    if (hair === 'side-part') {
      pen.bezierCurveTo(74, 34, 70, 29, 62, 28);
      pen.bezierCurveTo(50, 28, 40, 27, 37, 22);
      pen.bezierCurveTo(35, 29, 28, 33, 25.5, 43);
    } else if (hair === 'long' || hair === 'bob') {
      pen.bezierCurveTo(72, 33, 62, 28, 50, 23);
      pen.bezierCurveTo(38, 28, 28, 33, 25.5, 43);
    } else {
      pen.bezierCurveTo(73, 34, 66, 29, 50, 28.5);
      pen.bezierCurveTo(34, 29, 27, 34, 25.5, 43);
    }
  });
}

function shoulders(pen: Pen, look: CharacterLook): void {
  const wide = 30 + look.build * 12;
  const cloth = look.topColour;
  fill(pen, cloth, () => {
    pen.moveTo(50 - wide, UNITS);
    pen.bezierCurveTo(50 - wide, 82, 50 - wide * 0.6, 79, 41, 75);
    pen.lineTo(59, 75);
    pen.bezierCurveTo(50 + wide * 0.6, 79, 50 + wide, 82, 50 + wide, UNITS);
  });
  if (look.top === 'hoodie') {
    line(pen, shade(cloth, -0.25), 5, () => pen.ellipse(50, 79, 15, 7, 0, 0.1, Math.PI - 0.1));
    line(pen, shade(cloth, 0.6), 1.4, () => {
      pen.moveTo(45, 85);
      pen.lineTo(45, 95);
      pen.moveTo(55, 85);
      pen.lineTo(55, 95);
    });
  } else if (look.top === 'jacket' || look.top === 'vest') {
    fill(pen, shade(cloth, 0.75), () => {
      pen.moveTo(43, 76);
      pen.lineTo(57, 76);
      pen.lineTo(51, UNITS);
      pen.lineTo(49, UNITS);
    });
    line(pen, shade(cloth, -0.3), 2, () => {
      pen.moveTo(42, 75);
      pen.lineTo(49, UNITS);
      pen.moveTo(58, 75);
      pen.lineTo(51, UNITS);
    });
  } else {
    line(pen, shade(cloth, -0.22), 2, () => pen.ellipse(50, 76, 9.5, 5.5, 0, 0.1, Math.PI - 0.1));
  }
  if (look.extra === 'backpack') {
    line(pen, shade(look.hatColour, -0.38), 5, () => {
      pen.moveTo(31, 80);
      pen.lineTo(33, UNITS);
      pen.moveTo(69, 80);
      pen.lineTo(67, UNITS);
    });
  } else if (look.extra === 'apron') {
    fill(pen, look.hatColour, () => pen.roundRect(35, 88, 30, 14, 2));
    line(pen, shade(look.hatColour, -0.28), 2.2, () => {
      pen.moveTo(37, 88);
      pen.lineTo(42, 77);
      pen.moveTo(63, 88);
      pen.lineTo(58, 77);
    });
  } else if (look.extra === 'lanyard') {
    line(pen, look.hatColour, 2.2, () => {
      pen.moveTo(41, 78);
      pen.lineTo(50, 96);
      pen.lineTo(59, 78);
    });
  }
}

function face(pen: Pen, look: CharacterLook, mood: PortraitMood): void {
  const { skin } = look;
  const wide = 22.5 + look.jaw * 3;
  fill(pen, shade(skin, -0.16), () => pen.roundRect(42.5, 58, 15, 22, 7));
  for (const side of [-1, 1]) {
    fill(pen, shade(skin, -0.08), () => {
      pen.ellipse(50 + side * wide, 46, 4, 5.5, 0, 0, Math.PI * 2);
    });
  }
  fill(pen, skin, () => {
    pen.moveTo(50 - wide, 38);
    pen.bezierCurveTo(50 - wide, 12, 50 + wide, 12, 50 + wide, 38);
    pen.bezierCurveTo(50 + wide, 60, 58, 70, 50, 70);
    pen.bezierCurveTo(42, 70, 50 - wide, 60, 50 - wide, 38);
  });

  const { facialHair, hairColour } = look;
  if (facialHair === 'beard') {
    fill(pen, hairColour, () => {
      pen.moveTo(50 - wide + 0.5, 47);
      pen.bezierCurveTo(50 - wide + 2, 72, 42, 77, 50, 77);
      pen.bezierCurveTo(58, 77, 50 + wide - 2, 72, 50 + wide - 0.5, 47);
      pen.bezierCurveTo(66, 55, 60, 55, 50, 55);
      pen.bezierCurveTo(40, 55, 34, 55, 50 - wide + 0.5, 47);
    });
  } else if (facialHair === 'stubble') {
    pen.globalAlpha = 0.24;
    fill(pen, hairColour, () => pen.ellipse(50, 59, 17, 10.5, 0, 0, Math.PI));
    pen.globalAlpha = 1;
  } else if (facialHair === 'goatee') {
    fill(pen, hairColour, () => pen.ellipse(50, 67, 6, 5.5, 0, 0, Math.PI * 2));
  }
  if (facialHair === 'moustache') {
    line(pen, hairColour, 4, () => {
      pen.moveTo(41, 56.5);
      pen.quadraticCurveTo(50, 51.5, 59, 56.5);
    });
  }

  const apart = 9 + look.eyeSpacing * 2.5;
  const eye = 3 + look.eyeSize * 1.4;
  const tall = { round: 1.05, almond: 0.8, sleepy: 0.66, wide: 1.25 }[look.eyeShape];
  for (const side of [-1, 1]) {
    const x = 50 + side * apart;
    fill(pen, '#ffffff', () => pen.ellipse(x, 44, eye * 1.12, eye * tall, 0, 0, Math.PI * 2));
    fill(pen, look.eyeColour, () => pen.arc(x, 44.2, eye * 0.62, 0, Math.PI * 2));
    fill(pen, INK, () => pen.arc(x, 44.2, eye * 0.34, 0, Math.PI * 2));
    const inner = mood === 'cross' ? 3 : (look.browAngle - 0.5) * 2;
    line(pen, shade(hairColour, -0.2), 1.6 + look.browWeight * 1.8, () => {
      pen.moveTo(x - side * 4.6, 37 + inner);
      pen.lineTo(x + side * 4.6, 36.8 - inner * 0.5);
    });
  }
  line(pen, shade(skin, -0.26), 1.8, () => {
    pen.moveTo(50, 45);
    pen.quadraticCurveTo(53.5 + look.nose, 51.5, 49, 52);
  });
  if (look.freckles) {
    fill(pen, shade(skin, -0.3), () => {
      for (const x of [36, 39, 41.5, 58.5, 61, 64]) {
        const y = 50.5 + (x % 2) * 1.6;
        pen.moveTo(x + 0.7, y);
        pen.arc(x, y, 0.7, 0, Math.PI * 2);
      }
    });
  }
  if (mood === 'talking') {
    fill(pen, '#6d2f33', () => pen.ellipse(50, 60, 5, 3.6, 0, 0, Math.PI * 2));
    fill(pen, '#ffffff', () => pen.rect(46.4, 57.5, 7.2, 1.6));
    return;
  }
  const curve =
    mood === 'cross'
      ? -3
      : { smile: 3, neutral: 0.4, grin: 4, smirk: 1.6, frown: -2.4 }[look.mouth];
  line(pen, '#7a3b3c', 2.1, () => {
    pen.moveTo(43.5, 60 - curve * 0.35);
    pen.quadraticCurveTo(50, 60 + curve, 56.5, 60 - curve * (look.mouth === 'smirk' ? 0.9 : 0.35));
  });
}

function eyewear(pen: Pen, look: CharacterLook): void {
  if (look.eyewear === 'none') return;
  if (look.eyewear === 'visor') {
    fill(pen, '#23303f', () => pen.roundRect(29, 38, 42, 12, 5));
    fill(pen, 'rgba(120,214,226,0.55)', () => pen.roundRect(32, 40, 26, 3.4, 1.6));
    return;
  }
  const dark = look.eyewear === 'shades';
  const glass = (): void => {
    for (const x of [39, 61]) {
      pen.moveTo(x, 37);
      if (look.eyewear === 'round') pen.ellipse(x, 44, 7.6, 7.6, 0, -Math.PI / 2, Math.PI * 1.5);
      else pen.roundRect(x - 8, 38, 16, 12, 3);
    }
  };
  fill(pen, dark ? '#1c2028' : 'rgba(255,255,255,0.16)', glass);
  line(pen, INK, 1.7, () => {
    glass();
    pen.moveTo(46.6, 43);
    pen.lineTo(53.4, 43);
  });
}

function hat(pen: Pen, look: CharacterLook): void {
  const { hatColour } = look;
  switch (look.hat) {
    case 'none':
      return;
    case 'cap':
      fill(pen, hatColour, () => {
        pen.moveTo(24.5, 32);
        pen.bezierCurveTo(24, 6, 76, 6, 75.5, 32);
      });
      fill(pen, shade(hatColour, -0.28), () => pen.ellipse(50, 32, 27, 5, 0, 0, Math.PI * 2));
      return;
    case 'beanie':
      fill(pen, hatColour, () => {
        pen.moveTo(25, 28);
        pen.bezierCurveTo(24, 3, 76, 3, 75, 28);
      });
      fill(pen, shade(hatColour, -0.2), () => pen.roundRect(23.5, 24, 53, 9, 4));
      return;
    case 'bucket':
      fill(pen, hatColour, () => pen.roundRect(29, 8, 42, 20, 8));
      fill(pen, shade(hatColour, -0.2), () => {
        pen.moveTo(29, 24);
        pen.lineTo(71, 24);
        pen.lineTo(81, 35);
        pen.lineTo(19, 35);
      });
      return;
    case 'helmet':
      fill(pen, hatColour, () => {
        pen.moveTo(22, 30);
        pen.bezierCurveTo(20, 2, 80, 2, 78, 30);
      });
      for (const x of [40, 55]) {
        fill(pen, shade(hatColour, -0.7), () => pen.roundRect(x, 12, 5, 12, 2.5));
      }
      return;
    case 'headphones':
      line(pen, hatColour, 4.5, () => pen.arc(50, 41, 28, Math.PI * 1.03, Math.PI * 1.97));
      fill(pen, shade(hatColour, -0.25), () => {
        pen.roundRect(18, 38, 9, 16, 4);
        pen.roundRect(73, 38, 9, 16, 4);
      });
  }
}

export function drawPortrait(
  canvas: HTMLCanvasElement,
  look: CharacterLook,
  mood: PortraitMood,
): void {
  const pen = canvas.getContext('2d');
  if (pen === null) return;
  pen.setTransform(canvas.width / UNITS, 0, 0, canvas.height / UNITS, 0, 0);
  pen.clearRect(0, 0, UNITS, UNITS);
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  if (look.extra === 'backpack') {
    fill(pen, look.hatColour, () => pen.roundRect(26, 72, 48, 30, 8));
  }
  backHair(pen, look);
  shoulders(pen, look);
  face(pen, look, mood);
  frontHair(pen, look);
  eyewear(pen, look);
  hat(pen, look);
}
