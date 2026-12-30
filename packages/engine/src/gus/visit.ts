/**
 * Somebody shopping at Gus's: what he stands in front of and what it costs by now, the basket in
 * his hand, and the till at the end of it.
 *
 * What is in the basket is not his. Whoever goes out of the door without paying has not stolen
 * anything and has not lost anything: it is all back where it was.
 */

import { Vector3, type Mesh } from 'three';

import type { HandsAt } from '../character/hand-pose.js';
import { pictured } from '../hud/prompt-text.js';
import type { PlacePanel } from '../places/panel.js';
import { PlaceBuilder, type Point } from '../places/place-builder.js';
import { bakeFor, type SelfService } from '../places/room-kit.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { meshOf } from '../sights/shapes.js';
import { createBasket } from './basket.js';
import { createChalkCard } from './chalk-card.js';
import { drawBasket } from './goods.js';
import { HALL_LIGHT } from './hall.js';
import { drawShelved, SHELVES, standAt } from './shelves.js';
import { createTillPanel } from './till-panel.js';
import { GROCERIES, type WareId } from './wares.js';

/** From where somebody would stand to take it, and how far off the middle of the view it may be. */
const REACH_M = 0.95;
const AHEAD = 0.25;
/** The neighbours draw their breath at every so many dollars more. */
const GASP_DOLLARS = 100;
/** Under the hand that carries it. From the feet, to the right and forward. */
const GRIP = Object.freeze({ rightM: 0.33, upM: 0.8, aheadM: 0.12 });
const HANDLE_M = 0.36;

/** The one he is at and looks towards, from the middle of the room's doorway. */
export function wareAhead(
  at: { readonly x: number; readonly z: number },
  forwardX: number,
  forwardZ: number,
): WareId | null {
  let best: WareId | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const { id } of GROCERIES) {
    const stand = standAt(id);
    const away = Math.hypot(at.x - stand.x, at.z - stand.z);
    if (away > REACH_M) continue;
    const [dx, dz] = [SHELVES[id].x - at.x, SHELVES[id].z - at.z];
    const facing = (dx * forwardX + dz * forwardZ) / Math.max(0.01, Math.hypot(dx, dz));
    if (facing < AHEAD) continue;
    const worth = away + (1 - facing) * 1.4;
    if (worth < least) [best, least] = [id, worth];
  }
  return best;
}

export function createVisit(
  host: WorldHost,
  origin: { x: number; y: number; z: number },
): SelfService {
  // prettier-ignore
  const { budget, mixer, haptics } = host;
  const lit = bakeFor(HALL_LIGHT, []);
  const basket = createBasket();
  const card = createChalkCard(host.container);
  const spot = new Vector3();
  const grape = { had: false };
  let near: WareId | null = null;
  let shelved: Mesh | null = null;
  let carried: Mesh | null = null;
  let hands: HandsAt | null = null;
  let gasped = 0;

  function takeAway(mesh: Mesh | null): void {
    if (mesh === null) return;
    budget.remove(mesh.name);
    mesh.geometry.dispose();
  }

  /** The shelves and the basket as they are now. */
  function restock(): void {
    takeAway(shelved);
    const shelf = new PlaceBuilder(lit);
    drawShelved(shelf, basket.has);
    shelved = meshOf(host, 'gus-shelved', shelf.build(), origin);
    shelved.receiveShadow = false;
    budget.addMergedStatic('gus-shelved', shelved, 'what is still for sale at Gus’s');
    takeAway(carried);
    carried = null;
    hands = null;
    if (basket.wares.length === 0) return;
    const b = new PlaceBuilder();
    drawBasket(b, basket.wares);
    carried = meshOf(host, 'gus-basket', b.build(), origin);
    // Moved every frame, and small enough to be drawn wherever it is.
    carried.frustumCulled = false;
    carried.visible = false;
    budget.addMergedStatic('gus-basket', carried, 'the basket in the hand');
  }

  function carry({ player, elapsedS }: WorldFrame): void {
    hands = null;
    if (carried === null) return;
    const holds = player.alive && player.mode === 'onFoot';
    carried.visible = holds;
    if (!holds) return;
    const swings = Math.min(1, player.speedMps / 3) * Math.sin(elapsedS * 7) * 0.05;
    const [sin, cos] = [Math.sin(player.headingRad), Math.cos(player.headingRad)];
    const ahead = GRIP.aheadM + swings;
    const grip: Point = [
      player.x + sin * ahead - cos * GRIP.rightM,
      player.y + GRIP.upM,
      player.z + cos * ahead + sin * GRIP.rightM,
    ];
    carried.position.set(grip[0], grip[1] - HANDLE_M, grip[2]);
    carried.rotation.set(-swings * 1.6, player.headingRad + Math.PI / 2, 0, 'YXZ');
    hands = { right: grip, left: null };
  }

  function showPrice(frame: WorldFrame): void {
    if (near === null) {
      card.show(null, 0, null);
      return;
    }
    const { x, y, z } = SHELVES[near];
    spot.set(origin.x + x, origin.y + y + 0.3, origin.z + z).project(frame.camera);
    const { clientWidth: wide, clientHeight: high } = host.container;
    // Never off the edge: a camera close behind him has the shelf above or beside the picture.
    const px = Math.min(wide - 110, Math.max(110, ((spot.x + 1) / 2) * wide));
    const py = Math.min(high * 0.62, Math.max(200, ((1 - spot.y) / 2) * high));
    card.show(near, basket.priceOf(near), spot.z > 1 ? null : { x: px, y: py });
  }

  /** The higher it gets, the more of them stop talking. */
  function gasp(): void {
    const now = Math.floor(basket.dollars / GASP_DOLLARS);
    if (now > gasped) mixer.cue('sniff', { strength: 1.6, delayS: 0.25 });
    gasped = now;
  }

  restock();

  return {
    prompt: (): string | null => {
      if (near === null) return null;
      return basket.has(near) ? pictured('bag', 'to put it back') : pictured('bag', 'to take it');
    },
    use(): void {
      if (near === null) return;
      const isIn = basket.toggle(near);
      mixer.cue(isIn ? 'pickup' : 'putDown');
      haptics.play(isIn ? 'slotTick' : 'menuMove');
      restock();
      gasp();
    },
    get canPay(): boolean {
      return basket.wares.length > 0;
    },
    step(frame, at, isBusy): void {
      carry(frame);
      if (isBusy || frame.held || !frame.player.alive) {
        near = null;
        card.hide();
        return;
      }
      near = wareAhead(at, frame.forwardX, frame.forwardZ);
      // It only gets dearer while it is on the shelf. In the basket it is dear enough.
      if (near !== null && !basket.has(near) && basket.look(near, frame.deltaS)) {
        mixer.cue('key', { strength: 0.6, rate: 1.1 });
      }
      showPrice(frame);
      card.carry(basket.wares.length, basket.dollars, near !== null && basket.has(near));
    },
    openTill(onClose): PlacePanel {
      card.hide();
      return createTillPanel({ host, basket, grape, onChange: restock, onClose });
    },
    get hands(): HandsAt | null {
      return hands;
    },
    leave(): void {
      if (basket.wares.length === 0) return;
      basket.empty();
      restock();
      mixer.cue('scanner');
      host.note(pictured('bag', 'All back on the shelves'));
    },
    dispose(): void {
      card.dispose();
      takeAway(shelved);
      takeAway(carried);
      shelved = carried = null;
      hands = null;
    },
  };
}
