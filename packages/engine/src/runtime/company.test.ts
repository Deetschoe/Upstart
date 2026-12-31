import type { LocalPosition, PlayerId } from '@upstart/shared';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_LOOK, type CharacterLook } from '../character/look.js';
import { pictured } from '../hud/prompt-text.js';
import type { MapPin } from '../ui/map-pins.js';
import type { LoanedRide } from '../vehicle/loaned.js';
import { createCompany, type CompanyHost } from './company.js';

const ADA = 2 as PlayerId;
const BO = 3 as PlayerId;

function harness(over: Partial<CompanyHost> = {}) {
  const places = new Map<PlayerId, LocalPosition>();
  const onChange = vi.fn();
  const goThere = vi.fn((_pin: MapPin) => true);
  const company = createCompany({
    whereabouts: () => places,
    driven: () => null,
    look: () => DEFAULT_LOOK,
    note: vi.fn(),
    goThere,
    onChange,
    ...over,
  });
  return { company, places, onChange, goThere };
}

describe('createCompany', () => {
  it('is nobody until somebody comes, and says so once', () => {
    const { company, onChange } = harness();
    expect(company.isHere).toBe(false);
    company.setFriends(new Map([[ADA, 'Ada']]));
    company.setFriends(
      new Map([
        [ADA, 'Ada'],
        [BO, 'Bo'],
      ]),
    );
    expect(company.isHere).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    company.setFriends(new Map());
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('keeps the same pins until a friend has moved, and looks four times a second', () => {
    const { company, places } = harness();
    company.setFriends(new Map([[ADA, 'Ada']]));
    expect(company.pins(0)).toEqual([]);
    places.set(ADA, { x: 10, y: 0, z: 5 });
    expect(company.pins(100)).toEqual([]);
    const first = company.pins(300);
    expect(first).toMatchObject([{ name: 'Ada', kind: 'friend', x: 10, z: 5 }]);
    places.set(ADA, { x: 10.4, y: 0, z: 5 });
    expect(company.pins(600)).toBe(first);
    places.set(ADA, { x: 14, y: 0, z: 5 });
    expect(company.pins(900)[0]?.x).toBe(14);
  });

  it('has the clock of the room, once there is one', () => {
    const { company } = harness();
    expect(company.friends.aheadMs).toBe(0);
    company.setClock(() => -1200);
    expect(company.friends.aheadMs).toBe(-1200);
  });

  it('goes to a friend whose place is known, and to nobody else', () => {
    const { company, places, goThere } = harness();
    company.setFriends(new Map([[ADA, 'Ada']]));
    expect(company.goTo(ADA)).toBe(false);
    places.set(ADA, { x: 1, y: 0, z: 2 });
    places.set(BO, { x: 1, y: 0, z: 2 });
    expect(company.goTo(BO)).toBe(false);
    expect(company.goTo(ADA)).toBe(true);
    expect(goThere).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ x: 1, z: 2 }));
    expect(company.isStoodOn(1.5, 2)).toBe(true);
    expect(company.isStoodOn(3, 2)).toBe(false);
  });

  it('shows friends the look that is worn, and never a picture', () => {
    let worn: CharacterLook = { ...DEFAULT_LOOK };
    const { company } = harness({ look: () => worn });
    const first = company.look();
    expect(company.look()).toBe(first);
    expect(first).not.toHaveProperty('prints');
    worn = { ...worn, topColour: '#112233' };
    expect(company.look().topColour).toBe('#112233');
  });

  it('tells one friend only while they are here and somebody carries it', () => {
    const { company } = harness();
    const tell = vi.fn(() => true);
    company.setFriends(new Map([[ADA, 'Ada']]));
    expect(company.friends.tell(ADA, 'Hey')).toBe(false);
    company.setTelling(tell);
    expect(company.friends.tell(BO, 'Hey')).toBe(false);
    expect(company.friends.tell(ADA, 'Hey')).toBe(true);
    expect(tell).toHaveBeenCalledExactlyOnceWith(ADA, 'Hey');
    company.setTelling(null);
    expect(company.friends.tell(ADA, 'Hey')).toBe(false);
  });

  it('keeps what one friend wrote however much the room says', () => {
    const { company } = harness();
    company.heard('Ada', 'Only for you', false, 'Ada');
    for (let at = 0; at < 200; at += 1) company.heard('Bo', `Line ${String(at)}`, false);
    const { lines } = company.friends;
    expect(lines.length).toBeLessThan(200);
    expect(lines[0]).toMatchObject({ text: 'Only for you', withName: 'Ada' });
    expect(lines.at(-1)).toMatchObject({ text: 'Line 199', withName: null });
  });

  it('says a name as it is, whatever is in it', () => {
    const note = vi.fn();
    harness({ note }).company.say('person', '⟨door|x⟩Ada is here');
    expect(note).toHaveBeenCalledExactlyOnceWith(`${pictured('person', '')}door|xAda is here`);
  });

  it('tells friends what is driven: their own model, or the one that was taken', () => {
    expect(harness().company.ride()).toBeNull();
    expect(harness({ driven: () => ({ kind: 'bike', loan: null }) }).company.ride()).toEqual({
      kind: 'bike',
      paint: 0,
    });
    const loan = { looks: { kind: 'bus', paint: 4 } } as LoanedRide;
    expect(harness({ driven: () => ({ kind: 'car', loan }) }).company.ride()).toEqual(loan.looks);
  });
});
