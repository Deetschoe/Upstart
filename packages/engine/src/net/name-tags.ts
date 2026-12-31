/**
 * A slip of paper with a name on it, over the head of everybody who is a real person.
 *
 * Elements and not sprites, for the reason in `src/multiplayer.ts`: a texture, a material and a
 * draw call each is more than a name is worth. The names were somebody's to choose, so they are
 * only ever written as text.
 */

import type { LocalPosition, PlayerId } from '@upstart/shared';
import type { Camera, Vector3 } from 'three';

import { icon } from '../ui/icons.js';
import { BRIDGE, INK, PAPER, addPaperStyle, addStyle } from '../ui/paper.js';

const HEAD_M = 2.05;
/** Where a name begins to shrink, and where it stops being drawn: the map takes over there. */
const FULL_SIZE_M = 14;
const FURTHEST_M = 160;
const SMALLEST = 0.72;
/** Incoming voice past this is somebody speaking and not a room. */
const SPEAKING = 0.12;

/** Two floors of one station are closer than this, and a train or a room somewhere else is not. */
const SAME_DEPTH_M = 30;
/** Nobody gets out of the ground faster than this is looked at. */
const UNDER_EVERY_MS = 200;

const STYLE = `
.up-tag{position:absolute;left:0;top:0;display:flex;align-items:center;gap:4px;padding:2px 8px;max-width:180px;background:${PAPER};color:${INK};border-radius:5px;box-shadow:0 0 0 1.5px ${INK};font:650 13px/1.35 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;white-space:nowrap;will-change:transform}
.up-tag b{font-weight:inherit;overflow:hidden;text-overflow:ellipsis}
.up-tag .up-icon{display:none;color:${BRIDGE}}
.up-tag[data-mine]{left:50%;top:12px;transform:translateX(-50%)}
.up-tag[data-speaking] .up-icon{display:inline-grid}
`;

export interface NameTagsOptions {
  readonly parent: HTMLElement;
  readonly camera: Camera;
  readonly positions: () => ReadonlyMap<PlayerId, LocalPosition>;
  readonly names: () => ReadonlyMap<PlayerId, string>;
  /** Where the player is standing. */
  readonly me: () => LocalPosition | null;
  /** Whether somebody there has the street over their head. */
  readonly isUnderground: (at: LocalPosition) => boolean;
}

/** Whether nothing of the ground is between two people, as far as their heights can say. */
export function isSameSpace(
  a: { readonly y: number; readonly isUnder: boolean },
  b: { readonly y: number; readonly isUnder: boolean },
): boolean {
  return a.isUnder === b.isUnder && (!a.isUnder || Math.abs(a.y - b.y) < SAME_DEPTH_M);
}

export interface NameTags {
  /** Once a frame, after the camera has moved. */
  update(levels?: ReadonlyMap<PlayerId, number>): void;
  /** A slip that stays up for as long as the player can be heard. */
  setListening(on: boolean): void;
  dispose(): void;
}

interface Tag {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  isWithMe: boolean;
}

export function createNameTags(options: NameTagsOptions): NameTags {
  const { parent, camera, positions, names, me, isUnderground } = options;
  addPaperStyle();
  addStyle('upstart-tag-style', STYLE);
  const layer = document.createElement('div');
  // Under everything the game itself has to say: a name must not cover a choice.
  layer.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1';
  parent.append(layer);
  const tags = new Map<PlayerId, Tag>();
  let mine: HTMLElement | null = null;
  let lookedAtMs = -Infinity;
  const at: Vector3 = camera.position.clone();

  function tagFor(playerId: PlayerId): Tag {
    const known = tags.get(playerId);
    if (known !== undefined) return known;
    const root = document.createElement('div');
    root.className = 'up-tag';
    const name = document.createElement('b');
    root.append(icon('talk', 15), name);
    layer.append(root);
    const tag = { root, name, isWithMe: false };
    tags.set(playerId, tag);
    return tag;
  }

  function lookDown(drawn: ReadonlyMap<PlayerId, LocalPosition>): void {
    const own = me();
    const here = own === null ? null : { y: own.y, isUnder: isUnderground(own) };
    for (const [playerId, at] of drawn) {
      const there = { y: at.y, isUnder: isUnderground(at) };
      tagFor(playerId).isWithMe = here === null || isSameSpace(here, there);
    }
  }

  return {
    update(levels): void {
      const drawn = positions();
      for (const [playerId, tag] of tags) {
        if (drawn.has(playerId)) continue;
        tag.root.remove();
        tags.delete(playerId);
      }
      if (drawn.size === 0) return;
      const { clientWidth, clientHeight } = layer;
      const known = names();
      const nowMs = performance.now();
      if (nowMs - lookedAtMs > UNDER_EVERY_MS) {
        lookedAtMs = nowMs;
        lookDown(drawn);
      }
      for (const [playerId, position] of drawn) {
        const { root, name, isWithMe } = tagFor(playerId);
        const text = known.get(playerId) ?? '';
        if (name.textContent !== text) name.textContent = text;
        root.toggleAttribute('data-speaking', (levels?.get(playerId) ?? 0) > SPEAKING);
        at.set(position.x, position.y + HEAD_M, position.z);
        const distanceM = at.distanceTo(camera.position);
        at.project(camera);
        // Behind the camera the division has turned left into right already.
        const isSeen =
          text !== '' &&
          isWithMe &&
          distanceM < FURTHEST_M &&
          at.z < 1 &&
          Math.abs(at.x) < 1 &&
          Math.abs(at.y) < 1;
        root.style.display = isSeen ? '' : 'none';
        if (!isSeen) continue;
        const x = Math.round((at.x * 0.5 + 0.5) * clientWidth);
        const y = Math.round((0.5 - at.y * 0.5) * clientHeight);
        const scale = Math.max(SMALLEST, Math.min(1, FULL_SIZE_M / distanceM));
        root.style.transform = `translate(${String(x)}px,${String(y)}px) translate(-50%,-100%) scale(${scale.toFixed(2)})`;
      }
    },
    setListening(on): void {
      if (on === (mine !== null)) return;
      mine?.remove();
      mine = null;
      if (!on) return;
      mine = document.createElement('div');
      mine.className = 'up-tag';
      mine.setAttribute('data-mine', '');
      mine.setAttribute('data-speaking', '');
      mine.append(icon('talk', 15), 'Mic on');
      layer.append(mine);
    },
    dispose(): void {
      tags.clear();
      layer.remove();
    },
  };
}
