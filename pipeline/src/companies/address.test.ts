import { describe, expect, it } from 'vitest';

import { addressId, addressKey } from './address.js';

describe('address keys', () => {
  it.each([
    ['548 Market St Pmb 12', '548 market st'],
    ['548 MARKET STREET #300', '548 market st'],
    ['548 Market', '548 market st'],
    ['535 Mission Street St', '535 mission st'],
    ['One Montgomery Street, Suite 2000', '1 montgomery st'],
    ['201 Third Street', '201 3rd st'],
    ['101 A Clay St', '101 clay st'],
    ['181A Fremont St.', '181 fremont st'],
    ['1160 Battery St E', '1160 battery st'],
    ['2 Marina Blvd', '2 marina blvd'],
  ])('reads %s as %s', (address, key) => {
    expect(addressKey(address)).toBe(key);
  });

  it('keeps a street and an avenue apart', () => {
    expect(addressKey('300 3rd Ave')).not.toBe(addressKey('300 3rd St'));
  });

  it.each(['PO Box 12', 'Folsom Street', '', '548'])('finds no address in "%s"', (address) => {
    expect(addressKey(address)).toBeNull();
  });

  it('makes an id of a key', () => {
    expect(addressId('548 market st')).toBe('548-market-st');
  });
});
