import { describe, expect, it } from 'vitest';

import { namesAddress, plainText } from './check.js';

describe('a page that vouches for an address', () => {
  it.each([
    'Write to Acme, 201 Third Street, Suite 200, San Francisco',
    '{"streetAddress":"201 3rd St #200","addressLocality":"San Francisco"}',
    'Acme Inc.201 3rd St, Suite 11San Francisco',
  ])('names it in: %s', (text) => {
    expect(namesAddress(text, '201 3rd Street')).toBe(true);
  });

  it.each(['1201 3rd Street', '201 4th Street', '201 people on 3rd Street', ''])(
    'does not name it in: %s',
    (text) => {
      expect(namesAddress(text, '201 3rd Street')).toBe(false);
    },
  );

  it('reads across tags and past scripts', () => {
    const html = '<script>201 Pine</script><p>10&nbsp;<b>Oak</b> Street</p>';
    expect(namesAddress(plainText(html), '10 Oak Street')).toBe(true);
    expect(namesAddress(plainText(html), '201 Pine Street')).toBe(false);
  });
});
