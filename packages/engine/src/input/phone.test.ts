import { expect, it } from 'vitest';
import { createGamepad } from './gamepad.js';
it('tells a tap of Create from a hold', () => {
  let t = 0;
  let down = false;
  const pad = createGamepad(
    () => [
      {
        connected: true,
        mapping: 'standard',
        index: 0,
        id: 'x',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 18 }, (_, i) => ({
          pressed: i === 8 && down,
          value: i === 8 && down ? 1 : 0,
        })),
      } as never,
    ],
    () => t,
  );
  const run = (d: boolean, at: number) => {
    down = d;
    t = at;
    const { edges } = pad.sample('onFoot').intent;
    return [edges.map, edges.phone];
  };
  run(false, 0);
  run(false, 1);
  expect(run(true, 10)).toEqual([false, false]);
  expect(run(false, 100)).toEqual([true, false]);
  expect(run(false, 110)).toEqual([false, false]);
  run(true, 200);
  expect(run(true, 600)).toEqual([false, true]);
  expect(run(true, 700)).toEqual([false, false]);
  expect(run(false, 800)).toEqual([false, false]);
});
