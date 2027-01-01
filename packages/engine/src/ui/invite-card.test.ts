import { describe, expect, it } from 'vitest';

import { linkParts, shareLink } from './invite-card.js';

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

describe('shareLink', () => {
  const link = 'https://game.test/?mode=free&room=0a1b2c';

  it('hands the whole link to the phone', async () => {
    const sent: string[] = [];
    const share = (what: { readonly url: string }): Promise<void> => {
      sent.push(what.url);
      return Promise.resolve();
    };
    expect(await shareLink(link, { share })).toBe(true);
    expect(sent).toEqual([link]);
  });

  it('takes a sheet that was closed again for an answer', async () => {
    const closed = Object.assign(new Error('closed'), { name: 'AbortError' });
    expect(await shareLink(link, { share: () => Promise.reject(closed) })).toBe(true);
  });

  it('leaves the link to be copied where there is no sheet, or it will not open', async () => {
    expect(await shareLink(link, {})).toBe(false);
    expect(await shareLink(link, { share: () => Promise.reject(new Error('no')) })).toBe(false);
  });
});
