/** Inside: a hand on one of the free ones, and a jar that has never been full. */

import { fromDoor } from '../places/wall-foot.js';
import type { SelfService } from '../places/room-kit.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { FREE_RACK, JAR } from './floor.js';
import { askForBicycle, foundKitchen, saidHello } from './state.js';

const JAR_DOLLARS = 1;
const RACK_REACH_M = 1.5;
const JAR_REACH_M = 1.15;

const isBy = (
  at: { readonly x: number; readonly z: number },
  what: { readonly x: number; readonly z: number },
  reachM: number,
): boolean => {
  const { along, out } = fromDoor({ ...what, headingRad: 0 }, at.x, at.z);
  return Math.hypot(along, out) < reachM;
};

export function createKitchenVisit(host: WorldHost): SelfService {
  let near: 'rack' | 'jar' | null = null;
  foundKitchen();

  return {
    prompt(): string | null {
      if (near === 'rack') return 'to take a free one';
      return near === 'jar' ? `to put $${String(JAR_DOLLARS)} in the jar` : null;
    },
    use(): void {
      if (near === 'rack') {
        askForBicycle();
        near = null;
      } else if (near === 'jar' && host.wallet.spend(JAR_DOLLARS)) {
        host.mixer.cue('coinsIn');
        host.haptics.play('slotTick');
      }
    },
    // There is a desk and a jar on it, and no till.
    canPay: false,
    step({ held, player }, at, isBusy): void {
      if (isBusy || held || !player.alive) near = null;
      else if (isBy(at, FREE_RACK.stand, RACK_REACH_M)) near = 'rack';
      else near = isBy(at, JAR.stand, JAR_REACH_M) ? 'jar' : null;
    },
    openTill: () => ({ update: () => undefined, dispose: () => undefined }),
    hands: null,
    leave: saidHello,
    dispose: saidHello,
  };
}
