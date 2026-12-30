import { describe, expect, it } from 'vitest';

import { createCrowd } from './crowd.js';
import { TERMINALS } from './terminals.js';

describe('who the button is for at the airport', () => {
  it.each(TERMINALS.map((t) => [t.id, t] as const))(
    'leaves it to the counters where people work or queue, in %s',
    (_, t) => {
      const crowd = createCrowd();
      const [gate] = t.gates;
      if (gate === undefined) throw new Error('a terminal without a gate');
      crowd.settle(t, gate);
      const quiet = crowd.staged.filter((who) => who.serves === true);
      // Three at work, and three in each of the two lines. The seventh is walking in.
      const silent = quiet.filter((who) => (who.says ?? []).length === 0);
      expect(silent).toHaveLength(9);
      expect(quiet.length - silent.length).toBe(1);
    },
  );

  it('lets somebody talk again once they are walking to their gate', () => {
    const crowd = createCrowd();
    const [t] = TERMINALS;
    const gate = t?.gates[0];
    if (t === undefined || gate === undefined) throw new Error('no terminal');
    crowd.settle(t, gate);
    const first = crowd.staged.find((who) => who.id === 'tourist');
    expect(first?.says).toHaveLength(0);
    let spoke = false;
    for (let s = 0; s < 60 && !spoke; s += 0.1) {
      crowd.update(0.1, 0, 0);
      spoke = (first?.says ?? []).length > 0;
    }
    expect(spoke).toBe(true);
  });
});
