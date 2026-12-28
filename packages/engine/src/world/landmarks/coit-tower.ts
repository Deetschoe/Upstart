/**
 * Coit Tower: a fluted column of bare concrete on a square hall, with an open gallery of arches
 * at its head that can be walked round. What is inside is in `sights/coit`.
 */
import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../../render/sf-shader.js';
import {
  SINK_M,
  circle,
  paint,
  rectangle,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { COIT } from './coit-plan.js';

/** One of the piers between the arches, which leans out over them as far as they are round. */
function pier(turn: number, half: (up: number) => number, ups: readonly number[]): Ring[] {
  return ups.map((up): Ring => {
    const corner = (radius: number, side: number): Corner => {
      const angle = turn + side * half(up);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius, up];
    };
    const { outer, inner } = COIT;
    return [corner(outer, -1), corner(outer, 1), corner(inner, 1), corner(inner, -1)];
  });
}

function build(model: Model, far: boolean): void {
  const concrete = paint(0xe9e1cf);
  // Floodlit, but without the flutes of the column.
  const plain: Skin = {
    kind: SF_LANDMARK_SURFACE.fluted,
    paint: concrete,
    topM: COIT.top + 26,
    pitchM: 1,
  };
  const gravel: Skin = { kind: SF_SURFACE.roof, paint: paint(0xa9a596) };
  const sides = far ? 10 : COIT.arches * 2;
  const { base, baseTop, floor, parapet, spring, arches, archWide, ceiling, outer, inner } = COIT;
  const { core, top } = COIT;
  const foot = (up: number, by = 0): Ring => rectangle(base + by, base + by, up);
  model.walls([foot(-SINK_M), foot(baseTop)], {
    kind: SF_LANDMARK_SURFACE.plain,
    paint: concrete,
    pitchM: 4.8,
  });
  model.lid(foot(baseTop), gravel);
  const round = (radius: number, up: number): Ring => circle(radius, sides, up);
  const inside = (radius: number, up: number): Ring => [...round(radius, up)].reverse();
  model.walls(
    [round(5.5, baseTop), round(outer, floor)],
    { kind: SF_LANDMARK_SURFACE.fluted, paint: concrete, topM: floor },
    true,
  );
  const sill = floor + parapet;
  model.walls([round(outer, floor), round(outer, sill)], plain, true);

  const pitch = (Math.PI * 2) / arches;
  const rise = archWide / 2;
  const open = (up: number): number =>
    up <= spring ? rise : Math.sqrt(Math.max(0, rise ** 2 - (up - spring) ** 2));
  const half = (up: number): number => pitch / 2 - open(up) / outer;
  const ups = far
    ? [sill, spring + rise]
    : [sill, spring, spring + rise * 0.5, spring + rise * 0.86, spring + rise];
  for (let i = 0; i < arches; i += 1) model.walls(pier(i * pitch, half, ups), plain);
  const crown = spring + rise;
  model.walls([round(outer, crown), round(outer, 60.4)], plain, true);
  model.lid(round(outer, 60.4), plain);
  // The dark of the gallery behind the arches, or the sky would show through a solid tower.
  const shade: Skin = { ...plain, paint: paint(0xb5ac99) };
  model.walls([round(core, floor), round(core, ceiling)], shade, true);
  if (!far) {
    model.lid(round(outer, floor), { ...plain, paint: paint(0xb98a68) });
    model.lid(round(inner + 0.2, ceiling), plain, true);
    // Up to the top of the coping, or the city shows through the crack between the two.
    model.walls([inside(inner, floor), inside(inner, sill + 0.06)], plain, true);
    model.walls([inside(inner, crown), inside(inner, ceiling)], plain, true);
    // A coping on the parapet and a string course over the arches.
    for (const [up, high, out] of [
      [sill - 0.1, 0.16, 0.12],
      [59.7, 0.35, 0.16],
      [floor - 0.5, 0.4, 0.14],
    ] as const) {
      model.lid(round(outer + out, up), plain, true);
      model.walls([round(outer + out, up), round(outer + out, up + high)], plain, true);
      if (up > sill || up < floor) model.lid(round(outer + out, up + high), plain);
      else {
        const lip = Array.from({ length: sides }, (_, i) => i);
        const [o, n] = [round(outer + out, up + high), round(inner, up + high)];
        for (const i of lip) {
          const [a, b, c, d] = [o[i], o[(i + 1) % sides], n[(i + 1) % sides], n[i]];
          if (a !== undefined && b !== undefined && c !== undefined && d !== undefined)
            model.plate([a, b, c, d], plain);
        }
      }
    }
  }
  model.walls([round(4.3, 60.4), round(4.3, top)], plain, true);
  model.lid(round(4.3, top), gravel);
  if (!far) {
    // Small windows round the crown, sunk into it.
    for (let i = 0; i < arches; i += 1) {
      const turn = (i + 0.5) * pitch;
      const at = (side: number, up: number): Corner => {
        const angle = turn + side * 0.11;
        return [Math.cos(angle) * 4.34, Math.sin(angle) * 4.34, up];
      };
      model.plate([at(-1, 61.3), at(1, 61.3), at(1, 62.9), at(-1, 62.9)], {
        ...plain,
        paint: paint(0x5d564c),
      });
    }
  }
}

export const COIT_TOWER: Design = {
  name: 'Coit Tower',
  x: COIT.x,
  z: COIT.z,
  turnDeg: COIT.turnDeg,
  heightM: COIT.top,
  oldTopsM: [141.33],
  reachM: 14,
  doorways: [{ at: [COIT.base, 0], out: [1, 0], widthM: 18 }],
  build,
};
