/** What the bakery and the dumpling shop on Valencia Street sell, drawn as `item-art.ts` draws. */

export type Baked = 'roll' | 'scone' | 'loaf' | 'dumplings';

export const FOOD_SHAPES: Readonly<Record<Baked, string>> = Object.freeze({
  roll:
    '<path d="M7 31c0-10 8-15 17-15s17 5 17 15c0 5-6 7-17 7S7 36 7 31z" fill="#b8692f"/>' +
    '<path d="M9 27c0-8 7-13 15-13s15 5 15 13c0 3-3 5-5 3s-3 4-6 3-3-3-6-1-5 1-6-2-7 1-7-3z" fill="#f0b440"/>' +
    '<path d="M17 21l2 1M27 18l2 1M31 24l-2 1M22 25h2" stroke="#b8641f" stroke-width="2.400"/>' +
    '<path d="M7 31c0-10 8-17 17-17s17 7 17 17c0 5-6 7-17 7S7 36 7 31z"/>',
  scone:
    '<path d="M23 9c3 0 4 2 6 6l11 18c2 4 0 6-4 6H12c-4 0-6-2-4-6l10-18c2-4 2-6 5-6z" fill="#dca55c"/>' +
    '<path d="M22 14l-9 16M27 17l7 12" stroke="#f0cd8c" stroke-width="3"/>' +
    '<circle cx="24" cy="23" r="2" fill="#5a3466" stroke="none"/><circle cx="18" cy="32" r="2" fill="#5a3466" stroke="none"/>' +
    '<circle cx="29" cy="31" r="2" fill="#5a3466" stroke="none"/><path d="M22 28l1 .4M27 25l1-.4M13 35l1 .2M33 35l1-.2" stroke="#fff6e2" stroke-width="2"/>' +
    '<path d="M23 9c3 0 4 2 6 6l11 18c2 4 0 6-4 6H12c-4 0-6-2-4-6l10-18c2-4 2-6 5-6z"/>',
  loaf:
    '<path d="M5 28c0-11 9-16 19-16s19 5 19 16c0 6-6 9-19 9S5 34 5 28z" fill="#b8692f"/>' +
    '<path d="M9 23c4-6 9-8 15-8s11 2 15 8" stroke="#d99a58" stroke-width="3"/>' +
    '<path d="M16 18c3 4 3 8 1 13M25 17c3 4 3 9 1 14M33 19c2 4 2 7 0 11" stroke="#f3e2c0" stroke-width="3"/>' +
    '<path d="M5 28c0-11 9-16 19-16s19 5 19 16c0 6-6 9-19 9S5 34 5 28z"/>',
  dumplings:
    '<path d="M6 27h36l-2 12H8z" fill="#d9ad68"/><path d="M6 27h36v4H6z" fill="#b98544"/>' +
    '<path d="M9 27c0-7 3-9 6-10l1-2 1 2c3 1 6 3 6 10zM25 27c0-7 3-9 6-10l1-2 1 2c3 1 6 3 6 10z" fill="#fbf3e2"/>' +
    '<path d="M16 18l-3 6M16 18l3 6M32 18l-3 6M32 18l3 6" stroke="#cdb98f" stroke-width="1.500"/>' +
    '<path d="M20 11c-1.500-2 1.500-3 0-5M28 11c-1.500-2 1.500-3 0-5" stroke="#9aa5b3"/>' +
    '<path d="M9 27c0-7 3-9 6-10l1-2 1 2c3 1 6 3 6 10M25 27c0-7 3-9 6-10l1-2 1 2c3 1 6 3 6 10M6 27h36l-2 12H8zM7 32h34"/>',
});
