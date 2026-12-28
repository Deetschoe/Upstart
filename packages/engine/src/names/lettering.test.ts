import { describe, expect, it } from 'vitest';

import { letteringOf } from './lettering.js';

describe('the lettering of a street sign', () => {
  it('has the name alone where the street has one', () => {
    expect(letteringOf('Mission St')).toEqual({ big: 'MISSION', raised: '', small: '' });
    expect(letteringOf('South Van Ness Ave').big).toBe('SOUTH VAN NESS');
  });
  it('says what it is where there is only a number, since 16th is a street and an avenue', () => {
    expect(letteringOf('16th St')).toEqual({ big: '16', raised: 'TH', small: 'ST' });
    expect(letteringOf('2nd Ave')).toEqual({ big: '2', raised: 'ND', small: 'AVE' });
  });
});
