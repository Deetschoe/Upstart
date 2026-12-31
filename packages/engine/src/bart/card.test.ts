import { describe, expect, it } from 'vitest';

import { createCard } from './card.js';
import { AIRPORT, fareOf, LOST_FARE } from './line.js';

const drawer = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } => {
  const held = new Map<string, string>();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
  };
};

describe('the card', () => {
  it('has to be bought first', () => {
    const card = createCard('own', drawer());
    expect(card.isThere).toBe(false);
    expect(card.tapIn(4).kind).toBe('none');
    card.topUp(10);
    expect(card.tapIn(4)).toEqual({ kind: 'in', left: 10 });
  });

  it('takes the fare on the way out, by distance', () => {
    const card = createCard('own', drawer());
    card.topUp(20);
    card.tapIn(4);
    expect(card.tapOut(5)).toMatchObject({ kind: 'out', fare: fareOf(4, 5) });
    card.tapIn(5);
    expect(card.tapOut(AIRPORT)).toMatchObject({ fare: fareOf(5, AIRPORT) });
    expect(card.dollars).toBe(20 - fareOf(4, 5) - fareOf(5, AIRPORT));
  });

  it('is read for nothing', () => {
    const card = createCard('own', drawer());
    card.topUp(20);
    expect(card.read(4, true)).toEqual({ kind: 'in', left: 20 });
    expect(card.inAt).toBeNull();
    card.tapIn(4);
    const fare = fareOf(4, 5);
    expect(card.read(5, false)).toEqual({ kind: 'out', fare, left: 20 - fare });
    expect(card.read(5, false)).toEqual({ kind: 'out', fare, left: 20 - fare });
    expect([card.dollars, card.inAt]).toEqual([20, 4]);
  });

  it('lets somebody out who is short, and not in again', () => {
    const card = createCard('own', drawer());
    card.topUp(2);
    card.tapIn(0);
    expect(card.tapOut(AIRPORT).kind).toBe('out');
    expect(card.dollars).toBeLessThan(0);
    expect(card.tapIn(AIRPORT).kind).toBe('short');
  });

  it('charges the long way for a card nobody saw come in', () => {
    const card = createCard('own', drawer());
    card.topUp(LOST_FARE - 1);
    expect(card.tapOut(3).kind).toBe('lost');
    card.topUp(1);
    expect(card.tapOut(3)).toMatchObject({ kind: 'out', fare: LOST_FARE, left: 0 });
  });

  it('is still there, and still inside, after the page is opened again', () => {
    const storage = drawer();
    const card = createCard('story', storage);
    card.topUp(10);
    card.tapIn(6);
    const again = createCard('story', storage);
    expect([again.dollars, again.inAt]).toEqual([10, 6]);
    expect(createCard('career', storage).isThere).toBe(false);
  });

  it('is not thrown by nonsense in the drawer', () => {
    const storage = drawer();
    storage.setItem('upstart.bart.card.own', 'hello@77');
    expect(createCard('own', storage).isThere).toBe(false);
  });
});
