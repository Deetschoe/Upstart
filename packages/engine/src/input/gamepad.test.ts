import { describe, expect, it, vi } from 'vitest';

import {
  IDLE_STATE,
  MENU_REPEAT_DELAY_MS,
  MENU_REPEAT_MS,
  createGamepad,
  mapPad,
  menuDirection,
  mergeIntents,
  padLabels,
  stick,
  type PadContext,
  type PadDevice,
  type PadState,
} from './gamepad.js';
import { STILL_INTENT } from './keyboard.js';
import { CHORD_MS, LEFT_WAIT_MS, STICK_TAP_MS } from './stick-chord.js';

function state(buttons: Record<number, number> = {}, axes: number[] = [0, 0, 0, 0]): PadState {
  return { axes, buttons: Array.from({ length: 18 }, (_, index) => buttons[index] ?? 0) };
}

function device(overrides: Partial<PadDevice> = {}, held: Record<number, number> = {}): PadDevice {
  return {
    index: 0,
    id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: state(held).buttons.map((value) => ({ pressed: value > 0, value })),
    ...overrides,
  };
}

describe('stick', () => {
  it('ignores drift and starts from zero at the edge of the dead zone', () => {
    expect(stick(0.08, -0.08)).toEqual({ x: 0, y: 0 });
    expect(stick(0.15, 0).x).toBeLessThan(0.02);
    expect(stick(1, 0).x).toBe(1);
  });

  it('never exceeds full deflection on a diagonal', () => {
    const { x, y } = stick(1, 1);
    expect(Math.hypot(x, y)).toBeCloseTo(1);
  });
});

describe('mapPad', () => {
  it('walks forward when the left stick is pushed away', () => {
    const { intent } = mapPad(state({}, [0, -1, 0, 0]), state(), 'onFoot', false);
    expect(intent.z).toBeCloseTo(1);
    expect(intent.x).toBeCloseTo(0);
  });

  it('fires an edge once per press, not for as long as it is held', () => {
    const held = state({ 0: 1 });
    expect(mapPad(held, IDLE_STATE, 'onFoot', false).intent.edges.jump).toBe(true);
    const second = mapPad(held, held, 'onFoot', false).intent;
    expect(second.edges.jump).toBe(false);
    expect(second.jumpHeld).toBe(true);
  });

  it('turns the triggers into pedals, with analogue travel', () => {
    const half = mapPad(state({ 7: 0.5 }), state(), 'driving', false).intent;
    expect(half.z).toBeGreaterThan(0.3);
    expect(half.z).toBeLessThan(0.6);
    expect(mapPad(state({ 6: 1 }), state(), 'driving', false).intent.z).toBe(-1);
  });

  it('knows both pedals from one, and from a finger resting on the other', () => {
    const pedals = (r2: number, l2: number): number =>
      mapPad(state({ 7: r2, 6: l2 }), state(), 'driving', false).intent.bothPedals;
    expect(pedals(1, 1)).toBe(1);
    expect(pedals(1, 0.7)).toBe(1);
    expect(pedals(1, 0)).toBe(0);
    expect(pedals(0, 1)).toBe(0);
    expect(pedals(1, 0.15)).toBe(0);
    expect(pedals(0.4, 0.4)).toBeGreaterThan(0.3);
  });

  it('does not let steering press the throttle', () => {
    const { intent } = mapPad(state({ 7: 1 }, [0.7, 0.7, 0, 0]), state(), 'driving', false);
    expect(intent.z).toBe(1);
    expect(intent.x).toBeGreaterThan(0);
  });

  it('never reports a sprint in the air, where a sprint means descend', () => {
    const { intent } = mapPad(state({ 7: 1 }), state(), 'flying', true);
    expect(intent.sprint).toBe(false);
    expect(intent.jumpHeld).toBe(true);
    // R2 climbs up there, so it must not also swing.
    expect(intent.punchHeld || intent.edges.punch).toBe(false);
    expect(mapPad(state({ 6: 1 }), state(), 'flying', false).intent.descendHeld).toBe(true);
    expect(mapPad(state({ 3: 1 }), state(), 'flying', false).intent.edges).toEqual({
      ...STILL_INTENT.edges,
      inventory: true,
    });
    // Circle is the way down, and nothing but the way down.
    const circle = mapPad(state({ 1: 1 }), state(), 'flying', false).intent;
    expect([circle.descendHeld, circle.edges]).toEqual([true, STILL_INTENT.edges]);
  });

  it.each([
    [0, 'jump'],
    [1, 'inventory'],
    [2, 'consume'],
    [3, 'vehicle'],
    [7, 'punch'],
    [8, 'map'],
    [12, 'build'],
    [13, 'buildRotate'],
    [14, 'buildPrevious'],
    [15, 'buildNext'],
    [16, 'inventory'],
    [17, 'map'],
  ] as const)('gives button %i one meaning on foot: %s', (button, edge) => {
    const { intent, pause, slotStep } = mapPad(state({ [button]: 1 }), state(), 'onFoot', false);
    const raised = Object.entries(intent.edges).filter(([, on]) => on);
    expect(raised).toEqual([[edge, true]]);
    expect([pause, slotStep]).toEqual([false, 0]);
  });

  it('focuses on L2, and turns two buttons into things to say while it is held', () => {
    const focus = (button: number) =>
      mapPad(state({ 6: 1, [button]: 1 }), state({ 6: 1 }), 'onFoot', false).intent;
    expect(focus(0).focusHeld).toBe(true);
    expect(focus(0).edges).toEqual({ ...STILL_INTENT.edges, greet: true });
    // Neither a jump now nor one owed when the trigger comes up.
    expect(focus(0).jumpHeld).toBe(false);
    expect(focus(2).edges).toEqual({ ...STILL_INTENT.edges, tease: true });
    expect(focus(3).edges.vehicle).toBe(true);
    expect(mapPad(state({ 6: 1 }), state(), 'onFoot', false).intent.sprint).toBe(false);
    expect(mapPad(state({ 6: 1 }), state(), 'onFoot', true).intent.sprint).toBe(true);
  });

  it.each(['indoors', 'flying', 'driving', 'menu'] as const)(
    'leaves L2 what it was everywhere else: %s',
    (context) => {
      const { intent } = mapPad(state({ 6: 1, 0: 1, 2: 1 }), state(), context, false);
      expect([intent.focusHeld, intent.edges.greet, intent.edges.tease]).toEqual([
        false,
        false,
        false,
      ]);
      expect(intent.sprint).toBe(context === 'indoors');
      expect(intent.edges.jump).toBe(context !== 'menu');
    },
  );

  it('punches for as long as R2 is held, and cycles the bar on L1 and R1', () => {
    const held = state({ 7: 1 });
    const { intent } = mapPad(held, held, 'onFoot', false);
    expect([intent.punchHeld, intent.edges.punch]).toEqual([true, false]);
    expect(mapPad(state({ 4: 1 }), state(), 'onFoot', false).slotStep).toBe(-1);
    expect(mapPad(state({ 5: 1 }), state(), 'flying', false).slotStep).toBe(1);
  });

  it('leaves out the rest of a drive with L1, at the wheel and nowhere else', () => {
    const l1 = (context: PadContext) => mapPad(state({ 4: 1 }), state(), context, false);
    expect(l1('driving').intent.skipHeld).toBe(true);
    expect(l1('onFoot').intent.skipHeld).toBe(false);
    expect(l1('onFoot').slotStep).toBe(-1);
    expect(mergeIntents(STILL_INTENT, l1('driving').intent).skipHeld).toBe(true);
  });

  it.each(['onFoot', 'indoors', 'flying', 'driving', 'menu'] as const)(
    'pauses on Options and opens nothing else: %s',
    (context) => {
      const frame = mapPad(state({ 9: 1 }), state(), context, false);
      expect(frame.pause).toBe(true);
      expect(frame.intent.edges).toEqual(STILL_INTENT.edges);
      expect(mapPad(state({ 9: 1 }), state({ 9: 1 }), context, false).pause).toBe(false);
    },
  );

  it('opens the bag from everywhere, and in a menu not with the button that leaves it', () => {
    const bag = (button: number, context: PadContext): boolean =>
      mapPad(state({ [button]: 1 }), state(), context, false).intent.edges.inventory;
    expect(bag(1, 'onFoot') && bag(1, 'indoors') && bag(3, 'flying') && bag(13, 'driving')).toBe(
      true,
    );
    // Circle is Escape in there, and the bag would be shut and opened again by one press.
    expect(bag(1, 'menu')).toBe(false);
    expect(bag(16, 'menu')).toBe(true);
  });

  it('drives with Circle to boost, Cross or R1 to slide and Triangle to get out', () => {
    const drive = (button: number) => mapPad(state({ [button]: 1 }), state(), 'driving', false);
    expect(drive(1).intent.jumpHeld).toBe(true);
    expect(drive(1).intent.edges).toEqual(STILL_INTENT.edges);
    // Also the way back up for somebody who died in the seat.
    expect(drive(0).intent.edges.jump).toBe(true);
    expect(drive(5).intent.sprintHeld && drive(0).intent.sprintHeld).toBe(true);
    expect(drive(0).intent.jumpHeld).toBe(false);
    expect(drive(3).intent.edges.vehicle).toBe(true);
    expect(drive(3).intent.sprintHeld || drive(3).intent.jumpHeld).toBe(false);
    expect(drive(5).slotStep).toBe(0);
  });

  it('feels a throttle that is only feathered', () => {
    const { intent, active } = mapPad(state({ 7: 0.2 }), state(), 'driving', false);
    expect(active).toBe(true);
    expect(intent.z).toBeGreaterThan(0.1);
  });

  it('switches menu sections with the shoulders, and says which way', () => {
    const left = mapPad(state({ 4: 1 }), state(), 'menu', false);
    expect([left.sectionStep, left.menuKeys]).toEqual([-1, ['Tab']]);
    expect(mapPad(state({ 5: 1 }), state(), 'menu', false).sectionStep).toBe(1);
    expect(mapPad(state({ 1: 1 }), state(), 'menu', false).menuKeys).toEqual(['Escape']);
  });

  it('speaks the inventory screen’s own key codes in a menu and moves nobody', () => {
    const frame = mapPad(state({ 0: 1, 15: 1 }), state(), 'menu', false);
    expect(frame.menuKeys).toEqual(['ArrowRight', 'Enter']);
    expect(frame.intent.edges.jump).toBe(false);
  });

  it('moves the menu cursor once per flick of the stick', () => {
    const flicked = state({}, [0, 1, 0, 0]);
    expect(mapPad(flicked, state(), 'menu', false).menuKeys).toEqual(['ArrowDown']);
    expect(mapPad(flicked, flicked, 'menu', false).menuKeys).toEqual([]);
  });
});

describe('menuDirection', () => {
  it('keeps its answer on a diagonal instead of flickering', () => {
    const diagonal = state({}, [0.72, 0.7, 0, 0]);
    expect(menuDirection(diagonal)).toBe('ArrowRight');
    expect(menuDirection(diagonal, 'ArrowDown')).toBe('ArrowDown');
    expect(menuDirection(state({}, [0.2, 0.2, 0, 0]), 'ArrowDown')).toBeNull();
  });
});

describe('createGamepad', () => {
  /** A pad whose buttons, sticks and clock the test moves by hand. */
  function rig() {
    const at = { ms: 0, held: {} as Record<number, number>, axes: [0, 0, 0, 0] };
    const pad = createGamepad(
      () => [device({ axes: at.axes }, at.held)],
      () => at.ms,
    );
    pad.sample('onFoot');
    return { at, pad };
  }

  it('does not jump with the Cross that closed a menu, until it is pressed again', () => {
    const { at, pad } = rig();
    pad.sample('menu');
    at.held = { 0: 1 };
    expect(pad.sample('menu').menuKeys).toEqual(['Enter']);
    const after = pad.sample('onFoot').intent;
    expect(after.edges.jump || after.jumpHeld).toBe(false);
    expect(pad.sample('onFoot').intent.jumpHeld).toBe(false);
    at.held = {};
    pad.sample('onFoot');
    at.held = { 0: 1 };
    expect(pad.sample('onFoot').intent.edges.jump).toBe(true);
  });

  it('does not punch on landing with R2 held, nor get back in with the Circle that got out', () => {
    const { at, pad } = rig();
    pad.sample('flying');
    at.held = { 7: 1 };
    expect(pad.sample('flying').intent.jumpHeld).toBe(true);
    const landed = pad.sample('onFoot').intent;
    expect(landed.punchHeld || landed.edges.punch).toBe(false);

    at.held = {};
    pad.sample('driving');
    at.held = { 3: 1 };
    expect(pad.sample('driving').intent.edges.vehicle).toBe(true);
    expect(pad.sample('onFoot').intent.edges.vehicle).toBe(false);
    expect(pad.sample('onFoot').intent.edges.vehicle).toBe(false);
  });

  it.each(['onFoot', 'flying', 'driving'] as const)(
    'tells a tap of R3 from a hold by when it is let go: %s',
    (context) => {
      const { at, pad } = rig();
      pad.sample(context);
      const step = (ms: number, isDown: boolean) => {
        at.ms = ms;
        at.held = isDown ? { 11: 1 } : {};
        const { next, intent } = pad.sample(context);
        return { next, remove: intent.edges.buildRemove, back: intent.lookBackHeld };
      };
      const nothing = { next: false, remove: false, back: false };

      expect(step(1000, true)).toEqual(nothing);
      expect(step(1000 + STICK_TAP_MS - 1, true)).toEqual(nothing);
      const tap = { next: true, remove: context !== 'driving', back: false };
      expect(step(1000 + STICK_TAP_MS - 1, false)).toEqual(tap);
      expect(step(1300, false)).toEqual(nothing);

      expect(step(2000, true)).toEqual(nothing);
      expect(step(2000 + STICK_TAP_MS, true)).toEqual({ ...nothing, back: true });
      expect(step(4000, true)).toEqual({ ...nothing, back: true });
      expect(step(4010, false)).toEqual(nothing);
    },
  );

  it('makes neither a tap nor a look of an R3 that a menu interrupted', () => {
    const { at, pad } = rig();
    at.held = { 11: 1 };
    pad.sample('driving');
    at.ms = 100;
    pad.release();
    expect(pad.sample('driving').next).toBe(false);
    at.ms = 900;
    expect(pad.sample('driving').intent.lookBackHeld).toBe(false);
    at.held = {};
    expect(pad.sample('driving').next).toBe(false);
  });

  describe('both sticks at once', () => {
    const EVERYWHERE = ['onFoot', 'indoors', 'flying', 'driving', 'menu'] as const;
    const L3 = 10;
    const R3 = 11;

    /** Walks with the left stick pushed, and says what each frame came to. */
    function walk(context: PadContext) {
      const { at, pad } = rig();
      at.axes = context === 'menu' ? [0, 0, 0, 0] : [0, -1, 0, 0];
      pad.sample(context);
      return (ms: number, ...held: number[]) => {
        at.ms = ms;
        at.held = Object.fromEntries(held.map((index) => [index, 1]));
        const { next, active, intent } = pad.sample(context);
        return {
          slow: intent.edges.slowTime,
          stray: next || intent.edges.buildRemove || intent.lookBackHeld,
          sprint: intent.sprint,
          active,
        };
      };
    }

    describe.each(EVERYWHERE)('%s', (context) => {
      it.each([
        ['L3 first', L3],
        ['R3 first', R3],
      ])('is one press of its own, %s, and nothing is left of either', (_, first) => {
        const step = walk(context);
        expect(step(1000, first).slow).toBe(false);
        expect(step(1000 + CHORD_MS, L3, R3)).toMatchObject({ slow: true, active: true });
        const seen = [
          step(1100 + CHORD_MS, L3, R3),
          step(3000, L3, R3),
          step(3010, L3 + R3 - first),
          step(3020),
          step(3400),
        ];
        for (const frame of seen) {
          expect(frame).toMatchObject({ slow: false, stray: false, sprint: false });
        }
      });

      it('works in one and the same frame, and again after both were let go', () => {
        const step = walk(context);
        expect(step(1000, L3, R3).slow).toBe(true);
        step(1100);
        expect(step(1200, L3, R3).slow).toBe(true);
      });
    });

    it('is not a chord when the second came too late, or the first was already up', () => {
      const late = walk('onFoot');
      late(1000, L3);
      expect(late(1000 + CHORD_MS + 1, L3, R3).slow).toBe(false);
      const apart = walk('onFoot');
      apart(1000, L3);
      apart(1040);
      expect(apart(1080, R3).slow).toBe(false);
      expect(apart(1100)).toMatchObject({ slow: false, stray: true });
    });

    it('leaves a sprint that was already on as it was', () => {
      const step = walk('onFoot');
      step(500, L3);
      expect(step(600).sprint).toBe(true);
      step(1000, L3);
      expect(step(1050, L3, R3)).toMatchObject({ slow: true, sprint: true });
      expect(step(1300).sprint).toBe(true);
    });

    it('changes seats on D-pad right in a car, and nowhere else', () => {
      const { at, pad } = rig();
      pad.sample('driving');
      at.held = { 15: 1 };
      expect(pad.sample('driving').intent.edges.swapSeat).toBe(true);
      expect(pad.sample('driving').intent.edges.swapSeat).toBe(false);
      at.held = {};
      pad.sample('onFoot');
      at.held = { 15: 1 };
      expect(pad.sample('onFoot').intent.edges.swapSeat).toBe(false);
    });

    it('does not count sticks still down from something that has ended', () => {
      const { at, pad } = rig();
      at.held = { [L3]: 1 };
      pad.sample('onFoot');
      at.held = { [L3]: 1, [R3]: 1 };
      expect(pad.sample('driving').intent.edges.slowTime).toBe(false);
      expect(pad.sample('driving').intent.edges.slowTime).toBe(false);
    });
  });

  it('keeps the throttle and the steering of a car that is being looked back from', () => {
    const { at, pad } = rig();
    pad.sample('driving');
    at.held = { 7: 1, 11: 1 };
    at.axes = [0.8, 0, 0, 0];
    const before = pad.sample('driving').intent;
    at.ms = STICK_TAP_MS;
    const during = pad.sample('driving').intent;
    expect(during).toEqual({ ...before, lookBackHeld: true });
  });

  it('keeps walking on a stick held through a change of context', () => {
    const { at, pad } = rig();
    pad.sample('driving');
    at.axes = [0, -1, 0, 0];
    expect(pad.sample('onFoot').intent.z).toBeCloseTo(1);
  });

  it('makes held buttons inert on request, for a change the context cannot show', () => {
    const { at, pad } = rig();
    at.held = { 7: 1 };
    expect(pad.sample('onFoot').intent.punchHeld).toBe(true);
    pad.release();
    expect(pad.sample('onFoot').intent.punchHeld).toBe(false);
  });

  it('gives the throttle straight back after a menu, and holds back only what was down', () => {
    const { at, pad } = rig();
    pad.sample('driving');
    at.held = { 7: 1 };
    at.axes = [0.9, 0, 0, 0];
    pad.sample('driving');
    pad.sample('menu');
    // Cross chooses Resume, and the finger on R2 never moved.
    at.held = { 0: 1, 7: 1 };
    pad.sample('menu');
    pad.release();
    const back = pad.sample('driving').intent;
    expect(back.z).toBeCloseTo(1);
    expect(back.x).toBeGreaterThan(0.5);
    expect(back.jumpHeld).toBe(false);
    // Something else pressed before Cross is up is a press.
    at.held = { 0: 1, 3: 1, 7: 1 };
    const next = pad.sample('driving').intent;
    expect(next.edges.vehicle).toBe(true);
    expect(next.sprintHeld).toBe(false);
  });

  it('does not throw a punch with an R2 held right through a menu on foot', () => {
    const { at, pad } = rig();
    at.held = { 7: 1 };
    pad.sample('onFoot');
    pad.sample('menu');
    const back = pad.sample('onFoot').intent;
    expect(back.punchHeld || back.edges.punch).toBe(false);
  });

  it('repeats a held direction after a pause, and not one held since before the menu', () => {
    const { at, pad } = rig();
    at.axes = [0, 1, 0, 0];
    pad.sample('onFoot');
    at.ms = 2000;
    expect(pad.sample('menu').menuKeys).toEqual([]);
    at.ms = 4000;
    expect(pad.sample('menu').menuKeys).toEqual([]);
    at.axes = [0, 0, 0, 0];
    pad.sample('menu');
    at.axes = [0, 1, 0, 0];
    expect(pad.sample('menu').menuKeys).toEqual(['ArrowDown']);
    at.ms += MENU_REPEAT_DELAY_MS - 1;
    expect(pad.sample('menu').menuKeys).toEqual([]);
    at.ms += 1;
    expect(pad.sample('menu').menuKeys).toEqual(['ArrowDown']);
    at.ms += MENU_REPEAT_MS;
    expect(pad.sample('menu').menuKeys).toEqual(['ArrowDown']);
  });

  it('keeps the pedals analogue when the browser already calls them pressed', () => {
    const { at, pad } = rig();
    pad.sample('driving');
    at.held = { 7: 0.4 };
    const { z } = pad.sample('driving').intent;
    expect(z).toBeGreaterThan(0.3);
    expect(z).toBeLessThan(0.45);
  });

  it('counts a trigger wavering about half way as one press', () => {
    const { at, pad } = rig();
    let punches = 0;
    for (const value of [0.55, 0.45, 0.55, 0.45, 0.55]) {
      at.held = { 7: value };
      punches += pad.sample('onFoot').intent.edges.punch ? 1 : 0;
    }
    expect(punches).toBe(1);
  });

  it('ignores a button that was already down when the pad appeared', () => {
    let pads: (PadDevice | null)[] = [device({}, { 0: 1 })];
    const pad = createGamepad(() => pads);
    expect(pad.sample('onFoot').intent.edges.jump).toBe(false);
    pads = [device()];
    pad.sample('onFoot');
    pads = [device({}, { 0: 1 })];
    expect(pad.sample('onFoot').intent.edges.jump).toBe(true);
  });

  it('lets go of everything when the pad is unplugged', () => {
    let pads: (PadDevice | null)[] = [device({ axes: [0, -1, 0, 0] })];
    const pad = createGamepad(() => pads);
    expect(pad.sample('onFoot').intent.z).toBe(1);
    pads = [null];
    expect(pad.sample('onFoot').intent).toBe(STILL_INTENT);
    expect(pad.connected).toBe(false);
  });

  it('refuses a pad whose layout is unknown', () => {
    const pad = createGamepad(() => [device({ mapping: '' }, { 0: 1 })]);
    pad.sample('onFoot');
    expect(pad.connected).toBe(false);
  });

  it('switches to whichever pad is touched', () => {
    let second = device({ index: 1, id: 'Xbox' });
    const pad = createGamepad(() => [device(), second]);
    pad.sample('onFoot');
    expect(pad.labels.south).toBe('✕');
    second = device({ index: 1, id: 'Xbox' }, { 2: 1 });
    pad.sample('onFoot');
    expect(pad.labels.south).toBe('A');
  });

  it('latches sprint on L3 until the stick comes back to centre', () => {
    let pads = [device({ axes: [0, -1, 0, 0] })];
    const pad = createGamepad(() => pads);
    pad.sample('onFoot');
    pads = [device({ axes: [0, -1, 0, 0] }, { 10: 1 })];
    expect(pad.sample('onFoot').intent.sprint).toBe(true);
    pads = [device({ axes: [0, -1, 0, 0] })];
    expect(pad.sample('onFoot').intent.sprint).toBe(true);
    pads = [device()];
    pad.sample('onFoot');
    pads = [device({ axes: [0, -1, 0, 0] })];
    expect(pad.sample('onFoot').intent.sprint).toBe(false);
  });

  it('rumbles when it can and stays quiet when it cannot', () => {
    const playEffect = vi.fn(() => Promise.resolve('complete'));
    const pad = createGamepad(() => [device({ vibrationActuator: { playEffect } })]);
    pad.sample('onFoot');
    pad.rumble(2, 0.5, 100);
    expect(playEffect).toHaveBeenCalledWith('dual-rumble', {
      startDelay: 0,
      duration: 100,
      strongMagnitude: 1,
      weakMagnitude: 0.5,
    });
    const bare = createGamepad(() => [device({ vibrationActuator: null })]);
    bare.sample('onFoot');
    expect(() => {
      bare.rumble(1, 1, 100);
    }).not.toThrow();
  });
});

describe('the horn', () => {
  function driver() {
    let atMs = 0;
    let buttons: Record<number, number> = {};
    const pad = createGamepad(
      () => [device({}, buttons)],
      () => atMs,
    );
    const step = (held: Record<number, number>, ms: number, context: PadContext = 'driving') => {
      buttons = held;
      atMs += ms;
      return pad.sample(context).intent.hornHeld;
    };
    step({}, 16);
    return step;
  }

  it('sounds for as long as L3 is held at the wheel, and nowhere else', () => {
    const step = driver();
    step({ 10: 1 }, 16);
    expect(step({ 10: 1 }, LEFT_WAIT_MS)).toBe(true);
    expect(step({ 10: 1 }, 3000)).toBe(true);
    expect(step({}, 16)).toBe(false);
    step({}, 16, 'onFoot');
    step({ 10: 1 }, 16, 'onFoot');
    expect(step({ 10: 1 }, 500, 'onFoot')).toBe(false);
  });

  it('makes a short beep of the shortest tap', () => {
    const step = driver();
    expect(step({ 10: 1 }, 16)).toBe(false);
    expect(step({}, 16)).toBe(true);
    expect(step({}, 16)).toBe(false);
  });

  it.each([
    ['R3 a moment later', [{ 10: 1 }, { 10: 1, 11: 1 }]],
    ['R3 first', [{ 11: 1 }, { 10: 1, 11: 1 }]],
  ])('leaves L3 and R3 together to the pair: %s', (_, presses) => {
    const step = driver();
    for (const held of presses) expect(step(held, 30)).toBe(false);
    expect(step({ 10: 1, 11: 1 }, 400)).toBe(false);
    // One thumb is always up before the other, and that is not a horn either.
    expect(step({ 10: 1 }, 30)).toBe(false);
    expect(step({ 10: 1 }, 400)).toBe(false);
    expect(step({}, 16)).toBe(false);
    step({ 10: 1 }, 16);
    expect(step({ 10: 1 }, LEFT_WAIT_MS)).toBe(true);
  });

  it('is cut off by an R3 that comes after it has begun, and says why', () => {
    let atMs = 0;
    let buttons: Record<number, number> = {};
    const pad = createGamepad(
      () => [device({}, buttons)],
      () => atMs,
    );
    const at = (ms: number, held: Record<number, number>) => {
      atMs = ms;
      buttons = held;
      const { hornHeld, edges } = pad.sample('driving').intent;
      return { hornHeld, slowTime: edges.slowTime };
    };
    at(0, {});
    at(1000, { 10: 1 });
    expect(at(1000 + LEFT_WAIT_MS, { 10: 1 })).toEqual({ hornHeld: true, slowTime: false });
    const both = { 10: 1, 11: 1 };
    expect(at(1000 + CHORD_MS, both)).toEqual({ hornHeld: false, slowTime: true });
    expect(at(3000, both)).toEqual({ hornHeld: false, slowTime: false });
  });

  it('stays quiet for a sprint that ends in the driving seat', () => {
    const step = driver();
    step({ 10: 1 }, 16, 'onFoot');
    expect(step({ 10: 1 }, 30)).toBe(false);
    expect(step({ 10: 1 }, 500)).toBe(false);
    expect(step({}, 16)).toBe(false);
  });

  it('reaches the wheel from either device', () => {
    const pressed = { ...STILL_INTENT, hornHeld: true };
    const steering = { ...STILL_INTENT, x: 1 };
    expect(mergeIntents(pressed, steering).hornHeld).toBe(true);
    expect(mergeIntents(steering, pressed).hornHeld).toBe(true);
  });
});

describe('mergeIntents', () => {
  it('is the keyboard, untouched, while the pad is idle', () => {
    const keys = { ...STILL_INTENT, x: 1 };
    expect(mergeIntents(keys, STILL_INTENT)).toBe(keys);
  });

  it('takes the stick for direction and either device for a press', () => {
    const keys = { ...STILL_INTENT, z: 1, edges: { ...STILL_INTENT.edges, punch: true } };
    const pad = { ...STILL_INTENT, x: 0.5, edges: { ...STILL_INTENT.edges, jump: true } };
    const merged = mergeIntents(keys, pad);
    expect([merged.x, merged.z]).toEqual([0.5, 0]);
    expect(merged.edges.punch && merged.edges.jump).toBe(true);
  });
});

describe('padLabels', () => {
  it('names the buttons the way the pad does', () => {
    expect(padLabels('054c-0ce6-Wireless Controller').north).toBe('△');
    expect(padLabels('Xbox 360 Controller').north).toBe('Y');
    // What macOS calls an Xbox pad, which is one word from what a DualShock calls itself.
    expect(padLabels('Xbox Wireless Controller (STANDARD GAMEPAD)').options).toBe('Menu');
    expect(padLabels('DualSense Wireless Controller (STANDARD GAMEPAD)').create).toBe('Create');
    expect(padLabels('DUALSHOCK 4 Wireless Controller').create).toBe('Share');
  });
});
