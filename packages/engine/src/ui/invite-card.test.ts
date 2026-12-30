import { describe, expect, it } from 'vitest';

import { linkParts } from './invite-card.js';

describe('linkParts', () => {
  it('sets the code of the city apart, and leaves nothing of the link out', () => {
    const [where, code] = linkParts('https://game.test/?mode=free&room=0a1b2c');
    expect(where).toBe('game.test/?mode=free&room=');
    expect(code).toBe('0a1b2c');
  });

  it('has nothing to show for a link that was closed', () => {
    expect(linkParts('')).toEqual(['', '']);
  });
});
