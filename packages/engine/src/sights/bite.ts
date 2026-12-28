/**
 * Tasting something: it comes off the counter in an arc, up to the mouth, and goes in three
 * bites with the crumbs flying. Two small meshes, and nothing of it is there the rest of the time.
 */

import type { BufferGeometry, Mesh } from 'three';

import { dice } from '../places/sheet.js';
import { PlaceBuilder, type Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from './scene.js';
import { ball, meshOf } from './shapes.js';

const LIFT_S = 0.42;
const BITE_S = 0.3;
const BITES = 3;

export interface Morsel {
  readonly shape: BufferGeometry;
  readonly crumbs: number;
  /** A cup or a shell is tipped, a flower only smelled, anything else is bitten. */
  readonly how: 'bite' | 'sip' | 'smell';
}

export interface Tasting {
  readonly meshes: readonly Mesh[];
  readonly busy: boolean;
  start(morsel: Morsel, from: Point): void;
  step(now: Readonly<Step>): void;
  stop(): void;
}

export function createTasting(host: WorldHost, id: string): Tasting {
  const b = new PlaceBuilder();
  const roll = dice(41);
  for (let i = 0; i < 14; i += 1) {
    const [turn, up] = [roll() * Math.PI * 2, roll() * 2 - 0.6];
    ball(b, Math.cos(turn), up, Math.sin(turn), [0.1, 0.06, 0.1], {}, 3, 2);
  }
  const nowhere = { x: 0, y: 0, z: 0 };
  const item = meshOf(host, `${id}-morsel`, new PlaceBuilder().build(), nowhere);
  const crumbs = meshOf(host, `${id}-crumbs`, b.build(), nowhere);
  item.visible = crumbs.visible = false;
  // They are moved every frame, and are small enough to be drawn wherever they are.
  item.frustumCulled = crumbs.frustumCulled = false;
  const tint = crumbs.geometry.getAttribute('color');
  let what: Morsel | null = null;
  let from: Point = [0, 0, 0];
  let atS = 0;
  let bitten = 0;

  const paintCrumbs = (hex: number): void => {
    const [red, green, blue] = [hex >> 16, (hex >> 8) & 255, hex & 255].map(
      (c) => (c / 255) ** 2.2,
    );
    for (let i = 0; i < tint.count; i += 1) tint.setXYZ(i, red ?? 1, green ?? 1, blue ?? 1);
    tint.needsUpdate = true;
  };

  return {
    meshes: [item, crumbs],
    get busy(): boolean {
      return what !== null;
    },
    start(morsel, at): void {
      what = morsel;
      from = at;
      atS = 0;
      bitten = 0;
      item.geometry = morsel.shape;
      item.visible = true;
      item.scale.setScalar(1);
      item.position.set(...at);
      paintCrumbs(morsel.crumbs);
      if (!host.mixer.cue('pickup', { rate: 1.15 })) host.mixer.play('placeItem', { rate: 1.3 });
    },
    step(now): void {
      if (what === null) return;
      atS += now.deltaS;
      const [sin, cos] = [Math.sin(now.headingRad), Math.cos(now.headingRad)];
      // Beside the head and not in front of it, where the camera behind would see none of it.
      const mouth = [
        now.x + sin * 0.2 - cos * 0.27,
        now.y + 1.5,
        now.z + cos * 0.2 + sin * 0.27,
      ] as const;
      const t = Math.min(1, atS / LIFT_S);
      const eased = t * t * (3 - 2 * t);
      const mix = (a: number, c: number): number => a + (c - a) * eased;
      item.position.set(
        mix(from[0], mouth[0]),
        mix(from[1], mouth[1]) + Math.sin(t * Math.PI) * 0.22,
        mix(from[2], mouth[2]),
      );
      item.rotation.y = now.headingRad;
      const since = atS - LIFT_S;
      item.rotation.x = what.how === 'sip' ? -Math.min(1.1, Math.max(0, since * 2.4)) : 0;
      if (since < 0) return;
      const bite = Math.min(BITES, Math.floor(since / BITE_S) + 1);
      if (bite > bitten && bitten < BITES) {
        bitten = bite;
        if (bite === 1) {
          const cue = what.how === 'sip' ? 'drink' : 'eat';
          if (what.how !== 'smell' && !host.mixer.cue(cue)) host.mixer.play('eat');
          host.haptics.play('eat');
        }
      }
      const inBite = (since % BITE_S) / BITE_S;
      const left = what.how === 'bite' ? [1, 0.74, 0.5, 0.26][bite] : 1;
      item.scale.setScalar((left ?? 0) * (1 + Math.max(0, 0.18 - inBite) * 0.8));
      crumbs.visible = what.how !== 'sip';
      crumbs.position.set(mouth[0], mouth[1] - inBite * inBite * 0.3, mouth[2]);
      crumbs.scale.setScalar(0.04 + Math.sqrt(inBite) * (what.how === 'smell' ? 0.42 : 0.2));
      crumbs.rotation.y = bite * 2.1;
      if (since > BITES * BITE_S) this.stop();
    },
    stop(): void {
      what = null;
      item.visible = crumbs.visible = false;
    },
  };
}
