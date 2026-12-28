/**
 * Puts the triangles of a square in the order they are drawn in: houses first, then what lies flat.
 *
 * Each of them has a program of its own (`render/sf-shader.ts` says why), and a stretch of
 * the list for each is all it takes to draw them one after the other.
 */

import { BufferAttribute, type BufferGeometry } from 'three';

import { SF_SURFACE, sfPartOf, type SfPart } from '../render/sf-shader.js';

/** In drawing order. A group's `materialIndex` is a place in this list. */
export const SF_PARTS: readonly SfPart[] = Object.freeze([
  'houses',
  'landmarks',
  'streets',
  'land',
  'places',
  'distant',
]);

/** Sorts a square's triangles by part, each part in the order it was in, and marks the parts. */
export function sortByPart(geometry: BufferGeometry, distant = false): void {
  const index = geometry.getIndex();
  const count = index?.count ?? geometry.getAttribute('position').count;
  const partOf = partReader(geometry, distant);
  // Of the list's own width: a copy in 32 bits would be twice the download on the card.
  const sorted =
    index?.array instanceof Uint16Array ? new Uint16Array(count) : new Uint32Array(count);
  let at = 0;
  for (let part = 0; part < SF_PARTS.length; part += 1) {
    for (let i = 0; i + 2 < count; i += 3) {
      const first = index?.getX(i) ?? i;
      if (partOf(first) === part) {
        sorted[at] = first;
        sorted[at + 1] = index?.getX(i + 1) ?? i + 1;
        sorted[at + 2] = index?.getX(i + 2) ?? i + 2;
        at += 3;
      }
    }
  }
  geometry.setIndex(new BufferAttribute(sorted, 1));
  markParts(geometry, distant);
}

/** Whether a square was sorted as a distant one, which its shorter lists then are too. */
export function isDistant(geometry: BufferGeometry): boolean {
  const distant = SF_PARTS.indexOf('distant');
  return geometry.groups.some((group) => group.materialIndex === distant);
}

/** Finds the parts again in a list that is already in order, such as one with triangles left out. */
export function markParts(geometry: BufferGeometry, distant = false): void {
  geometry.clearGroups();
  const index = geometry.getIndex();
  if (index === null) {
    return;
  }
  const partOf = partReader(geometry, distant);
  let start = 0;
  for (let i = 0; i < index.count; i += 3) {
    const part = partOf(index.getX(i));
    if (i + 3 >= index.count || partOf(index.getX(i + 3)) !== part) {
      geometry.addGroup(start, i + 3 - start, part);
      start = i + 3;
    }
  }
}

/** Which part the triangle that starts at a corner is in. A mesh without surfaces is all houses'. */
function partReader(geometry: BufferGeometry, distant: boolean): (corner: number) => number {
  if (!geometry.hasAttribute('surface')) {
    return () => SF_PARTS.indexOf(sfPartOf(0, distant));
  }
  const surface = geometry.getAttribute('surface');
  // A pavement is stored as ground with the numbers of its street, see `sf-roads.ts`. Drawn with
  // the land it would lie under whatever garden the land has there, and be a lawn along the kerb.
  const facade = geometry.hasAttribute('facade') ? geometry.getAttribute('facade') : null;
  return (corner) => {
    const kind = surface.getX(corner);
    const isPavement = kind === SF_SURFACE.ground && facade !== null && facade.getW(corner) > 5;
    return SF_PARTS.indexOf(sfPartOf(isPavement ? SF_SURFACE.road : kind, distant));
  };
}
