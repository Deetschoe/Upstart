/** The counter: a list, a price, and somebody's opinion of what you picked. */

import { itemPicture } from '../hud/item-art.js';
import { CAN_DOLLARS } from '../gameplay/wallet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { GARMENTS, isWorn, putOn, takeOff, type Garment, type Ware } from './catalogue.js';
import { el, keyHint, openPanel, type PlacePanel } from './panel.js';
import type { RoomPlan } from './room-kit.js';
import type { Wardrobe } from './wardrobe.js';

export interface ShopPanelOptions {
  readonly host: WorldHost;
  readonly plan: RoomPlan;
  readonly onSold?: (ware: Ware) => void;
  readonly wardrobe: Wardrobe;
  readonly onClose: () => void;
}

export function createShopPanel(options: ShopPanelOptions): PlacePanel {
  const { host, plan, wardrobe } = options;
  const { id: place } = plan;
  const { wallet, inventory, mixer, haptics } = host;

  const box = el('div', 'gfp-box');
  const head = el('div', 'gfp-head');
  const title = el('div');
  title.append(el('h2', '', plan.name), el('p', 'gfp-muted', plan.tagline));
  const money = el('div', 'gfp-money');
  head.append(title, money);
  const list = el('div', 'gfp-list');
  list.dataset['menuScroll'] = '';
  const foot = el('div', 'gfp-foot');
  const status = el('div', 'gfp-status');
  status.setAttribute('role', 'status');
  const keys = el('div', 'gfp-keys');
  foot.append(status, keys);
  box.append(head, list, foot);

  const say = (text: string, tone: 'good' | 'bad'): void => {
    status.textContent = text;
    status.dataset['tone'] = tone;
    if (tone === 'bad') mixer.cue('refused');
    haptics.play(tone === 'good' ? 'slotTick' : 'menuMove');
  };
  const showMoney = (): void => {
    money.textContent = `$${String(wallet.dollars)}`;
    money.setAttribute('aria-label', `You have ${String(wallet.dollars)} dollars`);
  };

  const row = (name: string, line: string, price: string, art: HTMLElement): HTMLButtonElement => {
    const button = el('button', 'gfp-ware');
    button.type = 'button';
    const words = el('div');
    words.append(el('b', '', name), el('span', '', line));
    art.setAttribute('aria-hidden', 'true');
    button.append(art, words, el('em', '', price));
    list.append(button);
    return button;
  };

  const sell = (ware: Ware): void => {
    // There is always room for a latte: with a full bag it is drunk at the counter.
    if (inventory.full && ware.latte !== true) {
      say('Your bag is full. Eat something.', 'bad');
    } else if (!wallet.spend(ware.price)) {
      say(`That is $${String(ware.price - wallet.dollars)} past your runway.`, 'bad');
    } else {
      if (!inventory.full) inventory.add(ware.item);
      if (mixer.cue('till')) mixer.cue('bagged', { delayS: 0.5 });
      else mixer.play('placeItem', { rate: 1.25 });
      host.emit({ kind: 'buy', item: ware.item, place });
      options.onSold?.(ware);
      if (ware.latte === true) say('One latte. Any free chair is yours for the laptop.', 'good');
      else say(`${ware.name}, in the bag.`, 'good');
    }
  };

  /** Nobody is ever out of money for long on a street with bins on it. */
  const handIn = (): void => {
    const slot = inventory.slots.indexOf('drink');
    if (slot < 0) {
      say('No cans on you. Try a few rubbish bags outside.', 'bad');
      return;
    }
    inventory.exchange(slot, null);
    wallet.earn(CAN_DOLLARS);
    say(`One can, $${String(CAN_DOLLARS)}. Nobody asks if it was full.`, 'good');
  };

  const dress = (garment: Garment): void => {
    const look = wardrobe.look();
    if (isWorn(look, garment)) {
      const bare = takeOff(look, garment);
      if (bare === null) {
        say('You are wearing it. Keep it on, please.', 'bad');
        return;
      }
      wardrobe.wear(bare);
      mixer.cue('clothes');
      say(`${garment.name}, off.`, 'good');
      return;
    }
    const owned = wardrobe.owns(garment);
    if (!owned && !wallet.spend(garment.price)) {
      say(`That is $${String(garment.price - wallet.dollars)} past your runway.`, 'bad');
      return;
    }
    wardrobe.wear(putOn(look, garment));
    if (!mixer.cue('clothes')) mixer.play('placeItem', { rate: 1.25 });
    if (!owned) {
      mixer.cue('till', { delayS: 0.3 });
      wardrobe.keep(garment);
      host.emit({ kind: 'buy', place });
    }
    say(owned ? `${garment.name}, back on.` : `${garment.name}. It suits you. No returns.`, 'good');
  };

  const refreshers: (() => void)[] = [];
  if (place === 'clothes-shop') {
    const hang = (garment: Garment): void => {
      const art = el('i');
      art.dataset['swatch'] = '';
      art.style.backgroundColor = garment.swatch;
      const button = row(garment.name, garment.line, '', art);
      const price = button.querySelector('em');
      const refresh = (): void => {
        const worn = isWorn(wardrobe.look(), garment);
        if (worn) button.dataset['worn'] = '';
        else delete button.dataset['worn'];
        if (price !== null) {
          price.textContent = worn
            ? 'Wearing'
            : wardrobe.owns(garment)
              ? 'Yours'
              : `$${String(garment.price)}`;
        }
      };
      refreshers.push(refresh);
      refresh();
      button.addEventListener('click', () => {
        dress(garment);
        for (const again of refreshers) again();
        hangOwn();
      });
    };
    let hung = false;
    /** Last on the rail, from the moment there is a reason to want it back. */
    const hangOwn = (): void => {
      if (hung || wardrobe.own === null) return;
      hung = true;
      hang(wardrobe.own);
    };
    GARMENTS.forEach(hang);
    hangOwn();
  } else {
    if (place === 'corner-store') {
      const art = el('i');
      art.style.backgroundImage = itemPicture('drink');
      row(
        'Hand in a can',
        'Any brand, any state.',
        `+$${String(CAN_DOLLARS)}`,
        art,
      ).addEventListener('click', handIn);
    }
    for (const ware of plan.menu) {
      const art = el('i');
      art.style.backgroundImage = itemPicture(ware.art ?? ware.item);
      const button = row(ware.name, ware.line, `$${String(ware.price)}`, art);
      button.addEventListener('click', () => {
        sell(ware);
      });
    }
  }

  const close = (): void => {
    options.onClose();
  };
  const frame = openPanel(host, plan.name, 'gfp-shop', {
    onBack: close,
    onDeviceChange: (pad) => {
      const onPad = pad.device === 'pad';
      keys.replaceChildren(
        keyHint(onPad ? pad.labels.south : 'Enter', place === 'clothes-shop' ? 'Put on' : 'Buy'),
        keyHint(onPad ? pad.labels.east : 'Esc', 'Done'),
      );
    },
  });
  frame.root.append(box);
  frame.root.addEventListener('click', (event) => {
    if (event.target === frame.root) close();
  });
  showMoney();
  const unwatch = wallet.watch(showMoney);
  frame.pad.focus();

  return {
    update(): void {},
    dispose(): void {
      unwatch();
      frame.dispose();
    },
  };
}
