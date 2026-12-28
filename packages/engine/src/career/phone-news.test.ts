import { describe, expect, it, vi } from 'vitest';

import type { PhonePage } from './contract.js';
import { watchPhoneNews } from './phone-news.js';

const page = (app: PhonePage['app'], unread: number): PhonePage => ({
  app,
  title: app,
  summary: '',
  empty: '',
  unread,
  rows: [],
});

describe('the mark on the phone', () => {
  it('follows what is unread, and looks only when the rules have moved', () => {
    const pages = [page('jobs', 0), page('messages', 1)];
    const phone = vi.fn(() => pages);
    const director = { revision: 1, phone };
    const hasNews = watchPhoneNews(director);
    expect(hasNews()).toBe(true);
    expect(hasNews()).toBe(true);
    expect(phone).toHaveBeenCalledTimes(1);

    pages[1] = page('messages', 0);
    director.revision += 1;
    expect(hasNews()).toBe(false);
    expect(phone).toHaveBeenCalledTimes(2);
  });
});
