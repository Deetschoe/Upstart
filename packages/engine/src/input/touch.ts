/**
 * What the fingers on the screen are asking for.
 *
 * The left thumb is a stick that begins where it lands, the right one turns the camera, and
 * everything else is a button with a name. `ui/touch-controls.ts` says which finger did what and
 * draws it; here it becomes the same intent a keyboard or a controller gives, once a frame.
 *
 * No DOM in here, so that a thumb can be tested without a screen.
 */

import type { PadContext } from './gamepad.js';
import { STILL_INTENT, type InputEdges, type MoveIntent } from './keyboard.js';

export type TouchPlace = PadContext | 'builder';

/** Every edge a button gives on the frame it goes down. */
const EDGES = {
  use: 'vehicle',
  item: 'consume',
  jump: 'jump',
  /** Standing up again: the same edge as jumping, wherever one fell. */
  again: 'jump',
  hit: 'punch',
  greet: 'greet',
  tease: 'tease',
  slowTime: 'slowTime',
  swapSeat: 'swapSeat',
  map: 'map',
  phone: 'phone',
  bag: 'inventory',
  build: 'build',
  buildPrevious: 'buildPrevious',
  buildNext: 'buildNext',
  buildRotate: 'buildRotate',
  buildSmaller: 'buildSmaller',
  buildBigger: 'buildBigger',
  buildRemove: 'buildRemove',
} as const satisfies Record<string, keyof InputEdges>;

/** And what is so for as long as it stays down. */
const HOLDS = {
  jump: 'jumpHeld',
  hit: 'punchHeld',
  boost: 'jumpHeld',
  rise: 'jumpHeld',
  descend: 'descendHeld',
  handbrake: 'sprintHeld',
  horn: 'hornHeld',
  skip: 'skipHeld',
  lookBack: 'lookBackHeld',
} as const satisfies Record<string, keyof MoveIntent>;

/** Two edges one after the other, which on a keyboard is a double tap. */
const DOUBLES = { fly: 'jump', dash: 'forward' } as const satisfies Record<
  string,
  keyof InputEdges
>;

/** `pause` and `build off` are for whoever owns those: no key asks for them in an intent. */
const OTHERS = ['gas', 'brake', 'pause', 'leaveBuilder'] as const;

export type TouchButton =
  keyof typeof EDGES | keyof typeof HOLDS | keyof typeof DOUBLES | (typeof OTHERS)[number];

const NAMES: ReadonlySet<string> = new Set([
  ...Object.keys(EDGES),
  ...Object.keys(HOLDS),
  ...Object.keys(DOUBLES),
  ...OTHERS,
]);

export function isTouchButton(name: string | undefined): name is TouchButton {
  return name !== undefined && NAMES.has(name);
}

/** How far the thumb moves from the middle of the stick to its edge. */
export const STICK_RADIUS_PX = 56;
const DEAD = 0.12;
/** From here on it is the edge, and it stays the edge until well inside: a thumb trembles. */
const RUN_FROM = 0.95;
const RUN_UNTIL = 0.78;
/** Full walking pace comes well before the edge, or nobody would find it without running. */
const WALK_FULL = 0.72;
/** A thumb that goes further takes the stick along, so that turning back answers at once. */
const LEASH = 1.5;
/** Around the middle the wheel answers softly, for a lane; at the edge it is hard over. */
const STEER_POWER = 1.35;

const YAW_PER_PX = 0.0058;
const PITCH_PER_PX = 0.0044;
/** A quick swipe goes further than a slow one of the same length. */
const QUICK_FROM_PX_MS = 0.5;
const QUICK_MOST = 1.6;
/** A finger that has not left this much of the glass has not begun to drag. */
const SLOP_PX = 7;
/** Resting it there, on nothing, is the look at whoever is ahead. */
const FOCUS_AFTER_MS = 380;
/** The same thumb has to let go to say something, so the look outlasts it. */
const FOCUS_STAYS_MS = 3500;
/** Looking round from the sheet, where nothing can be held. */
export const GLANCE_MS = 2200;

const clamp = (value: number, most: number): number => Math.min(most, Math.max(-most, value));

export interface TouchState {
  /** The stick as pushed, `-1`–`1`, forward and right positive. */
  readonly x: number;
  readonly z: number;
  readonly isRunning: boolean;
  readonly held: ReadonlySet<TouchButton>;
  /** Went down since the last frame, also when it is up again already. */
  readonly pressed: ReadonlySet<TouchButton>;
  /** The second of two taps, a frame after the first. */
  readonly again: keyof InputEdges | null;
  readonly slot: number | null;
  readonly isFocusing: boolean;
}

function edgesOf(state: TouchState): InputEdges {
  const edges: Record<keyof InputEdges, boolean> = { ...STILL_INTENT.edges };
  for (const name of state.pressed) {
    if (name in EDGES) edges[EDGES[name as keyof typeof EDGES]] = true;
    if (name in DOUBLES) edges[DOUBLES[name as keyof typeof DOUBLES]] = true;
  }
  if (state.again !== null) edges[state.again] = true;
  return edges;
}

/** Fingers to intent. The very same fingers mean something else on foot and at the wheel. */
export function mapTouch(state: TouchState, place: TouchPlace): MoveIntent {
  const { held, pressed } = state;
  const isIdle =
    state.x === 0 &&
    state.z === 0 &&
    held.size === 0 &&
    pressed.size === 0 &&
    state.again === null &&
    state.slot === null &&
    !state.isFocusing;
  // The one object `mergeIntents` knows to mean nothing at all.
  if (isIdle || place === 'menu') return STILL_INTENT;

  const is = (name: TouchButton): boolean => held.has(name) || pressed.has(name);
  const intent = { ...STILL_INTENT, edges: edgesOf(state), slot: state.slot };
  for (const name of Object.keys(HOLDS) as (keyof typeof HOLDS)[]) {
    if (is(name)) intent[HOLDS[name]] = true;
  }

  if (place === 'driving') {
    const gas = is('gas') ? 1 : 0;
    const brake = is('brake') ? 1 : 0;
    return {
      ...intent,
      // Sideways only: pushing the stick away is not a pedal.
      x: Math.sign(state.x) * Math.abs(state.x) ** STEER_POWER,
      z: gas - brake,
      bothPedals: brake === 1 && (gas === 1 || is('boost')) ? 1 : 0,
    };
  }

  const pushed = Math.hypot(state.x, state.z);
  const pace = pushed === 0 ? 0 : Math.min(1, pushed / WALK_FULL) / pushed;
  const isFlying = place === 'flying';
  return {
    ...intent,
    x: state.x * pace,
    z: isFlying && is('dash') ? 1 : state.z * pace,
    // In the air `sprint` is the way down.
    sprint: !isFlying && state.isRunning,
    focusHeld: place === 'onFoot' && state.isFocusing,
  };
}

export interface TouchFrame {
  readonly intent: MoveIntent;
  /** Radians since the last frame, for `FollowCamera.look`. */
  readonly yawRad: number;
  readonly pitchRad: number;
  /** Two fingers: how much further apart than a frame ago. `1` is not at all. */
  readonly spread: number;
  readonly pause: boolean;
  readonly leavesBuilder: boolean;
}

export const IDLE_TOUCH: TouchFrame = Object.freeze({
  intent: STILL_INTENT,
  yawRad: 0,
  pitchRad: 0,
  spread: 1,
  pause: false,
  leavesBuilder: false,
});

export interface StickPicture {
  /** Where it was put down, or `null` while no thumb is on it. */
  readonly base: { readonly x: number; readonly y: number } | null;
  /** From its middle, in pixels, never past the edge. */
  readonly knobX: number;
  readonly knobY: number;
  readonly isRunning: boolean;
}

export interface TouchHands {
  /** A finger on the glass itself, not on a button. */
  land(id: number, x: number, y: number, isStick: boolean, nowMs: number): void;
  move(id: number, x: number, y: number, nowMs: number): void;
  lift(id: number, nowMs: number): void;
  press(name: TouchButton): void;
  release(name: TouchButton): void;
  /** Down and up at once, for what is not a thumb button. */
  tap(name: TouchButton, nowMs: number): void;
  pick(slot: number): void;
  /** A finger that never comes back is one that was lifted. */
  letGo(): void;
  sample(place: TouchPlace, nowMs: number): TouchFrame;
  readonly stick: StickPicture;
}

interface Looking {
  readonly id: number;
  x: number;
  y: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly sinceMs: number;
  atMs: number;
  isDragging: boolean;
}

export function createTouchHands(): TouchHands {
  let stickId: number | null = null;
  const base = { x: 0, y: 0 };
  const thumb = { x: 0, y: 0 };
  let isRunning = false;
  let looking: Looking[] = [];
  const held = new Set<TouchButton>();
  const pressed = new Set<TouchButton>();
  let again: keyof InputEdges | null = null;
  let slot: number | null = null;
  let yawRad = 0;
  let pitchRad = 0;
  let spread = 1;
  let focusUntilMs = -Infinity;
  let glanceUntilMs = -Infinity;

  const apart = (): number => {
    const [one, two] = looking;
    return one === undefined || two === undefined ? 0 : Math.hypot(one.x - two.x, one.y - two.y);
  };

  const pushed = (): { x: number; y: number } => {
    const x = (thumb.x - base.x) / STICK_RADIUS_PX;
    const y = (thumb.y - base.y) / STICK_RADIUS_PX;
    const far = Math.hypot(x, y);
    if (stickId === null || far < DEAD) return { x: 0, y: 0 };
    const scale = far > 1 ? 1 / far : 1;
    return { x: x * scale, y: y * scale };
  };

  const letGo = (): void => {
    stickId = null;
    isRunning = false;
    looking = [];
    held.clear();
    pressed.clear();
    again = null;
    slot = null;
    [yawRad, pitchRad, spread] = [0, 0, 1];
    focusUntilMs = glanceUntilMs = -Infinity;
  };

  return {
    get stick() {
      const { x, y } = pushed();
      return {
        base: stickId === null ? null : base,
        knobX: x * STICK_RADIUS_PX,
        knobY: y * STICK_RADIUS_PX,
        isRunning,
      };
    },

    land(id, x, y, isStick, nowMs) {
      if (isStick && stickId === null) {
        stickId = id;
        base.x = thumb.x = x;
        base.y = thumb.y = y;
        return;
      }
      looking.push({
        id,
        x,
        y,
        fromX: x,
        fromY: y,
        sinceMs: nowMs,
        atMs: nowMs,
        isDragging: false,
      });
    },

    move(id, x, y, nowMs) {
      if (id === stickId) {
        thumb.x = x;
        thumb.y = y;
        const far = Math.hypot(x - base.x, y - base.y);
        const most = STICK_RADIUS_PX * LEASH;
        if (far > most) {
          base.x = x - ((x - base.x) / far) * most;
          base.y = y - ((y - base.y) / far) * most;
        }
        isRunning = far >= STICK_RADIUS_PX * (isRunning ? RUN_UNTIL : RUN_FROM);
        return;
      }
      const finger = looking.find((one) => one.id === id);
      if (finger === undefined) return;
      const before = apart();
      const dx = x - finger.x;
      const dy = y - finger.y;
      const tookMs = Math.max(1, nowMs - finger.atMs);
      if (!finger.isDragging) {
        if (Math.hypot(x - finger.fromX, y - finger.fromY) < SLOP_PX) return;
        // What it took to find out is not made up for: that would be a jump.
        finger.isDragging = true;
        Object.assign(finger, { x, y, atMs: nowMs });
        return;
      }
      Object.assign(finger, { x, y, atMs: nowMs });
      const after = apart();
      if (before > 0 && after > 0) spread *= after / before;
      // Two fingers turn half as much each, and so together as much as one.
      const share = 1 / Math.min(2, looking.length);
      const quick = Math.hypot(dx, dy) / tookMs - QUICK_FROM_PX_MS;
      const gain = Math.min(QUICK_MOST, 1 + Math.max(0, quick) * 0.4) * share;
      yawRad += dx * YAW_PER_PX * gain;
      pitchRad += dy * PITCH_PER_PX * gain;
    },

    lift(id, nowMs) {
      if (id === stickId) {
        stickId = null;
        isRunning = false;
        return;
      }
      const finger = looking.find((one) => one.id === id);
      if (finger === undefined) return;
      looking = looking.filter((one) => one !== finger);
      const isResting = !finger.isDragging && nowMs - finger.sinceMs >= FOCUS_AFTER_MS;
      if (isResting) focusUntilMs = nowMs + FOCUS_STAYS_MS;
    },

    press(name) {
      held.add(name);
      pressed.add(name);
    },

    release(name) {
      held.delete(name);
    },

    tap(name, nowMs) {
      if (name === 'lookBack') glanceUntilMs = nowMs + GLANCE_MS;
      else pressed.add(name);
    },

    pick(index) {
      slot = index;
    },

    letGo,

    sample(place, nowMs) {
      if (place === 'menu') {
        letGo();
        return IDLE_TOUCH;
      }
      const { x, y } = pushed();
      const [first] = looking;
      const isResting =
        looking.length === 1 &&
        first?.isDragging === false &&
        nowMs - first.sinceMs >= FOCUS_AFTER_MS;
      // Already looking at somebody, dragging is how to look at somebody else.
      if (isResting || (looking.length > 0 && nowMs < focusUntilMs)) {
        focusUntilMs = nowMs + FOCUS_STAYS_MS;
      }
      const isGlancing = nowMs < glanceUntilMs && !held.has('lookBack');
      if (isGlancing) held.add('lookBack');
      const intent = mapTouch(
        { x, z: -y, isRunning, held, pressed, again, slot, isFocusing: nowMs < focusUntilMs },
        place,
      );
      if (isGlancing) held.delete('lookBack');
      const frame: TouchFrame = {
        intent,
        yawRad: clamp(yawRad, Math.PI),
        pitchRad: clamp(pitchRad, Math.PI),
        spread,
        pause: pressed.has('pause'),
        leavesBuilder: pressed.has('leaveBuilder'),
      };
      again = pressed.has('fly') ? DOUBLES.fly : pressed.has('dash') ? DOUBLES.dash : null;
      pressed.clear();
      slot = null;
      [yawRad, pitchRad, spread] = [0, 0, 1];
      return frame;
    },
  };
}
