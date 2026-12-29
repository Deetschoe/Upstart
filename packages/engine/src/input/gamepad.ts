/**
 * Gamepad intent: a controller in, the same {@link MoveIntent} the keyboard produces out.
 *
 * The browser's own Gamepad API is the whole dependency. It already understands a DualSense, a
 * DualShock and an Xbox pad, needs no permission prompt, and reports them all in one
 * "standard" layout — so nothing downstream learns that a controller exists. The runtime merges
 * this with the keyboard and every rule that hangs off an intent keeps working unchanged.
 *
 * {@link mapPad} is pure — a snapshot of buttons in, meanings out — and is where the bindings
 * are. {@link createGamepad} is the part with memory: which pad, what was down last frame,
 * whether the sprint is latched, whether both sticks went down at once, and which buttons are being held over from something that has
 * since ended.
 */

import { clamp } from '../core/math.js';
import { STILL_INTENT, type InputEdges, type MoveIntent } from './keyboard.js';

/**
 * What the buttons currently mean. One pad has too few of them to mean one thing each.
 *
 * `indoors` is on foot in a room, where there is nobody to focus on and L2 still runs.
 */
export type PadContext = 'onFoot' | 'indoors' | 'flying' | 'driving' | 'menu';

/** A frame of pad state, reduced to what the mapping reads. Buttons are `0`–`1`. */
export interface PadState {
  /** Left X, left Y, right X, right Y. Down is positive, as the browser reports it. */
  readonly axes: readonly number[];
  readonly buttons: readonly number[];
  /**
   * Which buttons count as pressed, where somebody has already decided. Omitted, half travel
   * does. {@link createGamepad} supplies it so that a trigger resting near half way is one
   * press rather than a stutter of them.
   */
  readonly held?: readonly boolean[];
}

/** The way a menu cursor can go, spelled as the keys the menus already understand. */
export type MenuDirection = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export interface PadFrame {
  readonly intent: MoveIntent;
  /** Right stick after its dead zone, `-1`–`1`. A rate, not a distance: scale by the frame. */
  readonly lookX: number;
  readonly lookY: number;
  /** `KeyboardEvent.code`s for the menus, which already speak them. Empty outside `menu`. */
  readonly menuKeys: readonly string[];
  /** L1 / R1 in a menu: `-1`, `0` or `1`. They push `Tab` too, for a screen with two halves. */
  readonly sectionStep: number;
  /** Step along the quick bar: `-1`, `0` or `1`. */
  readonly slotStep: number;
  /**
   * Options, on the frame it goes down, in every context: the same button opens the pause menu
   * and closes it. Here rather than in `InputEdges` because no key raises it — the keyboard's
   * way in is `Escape`, which the browser spends on releasing the mouse first.
   */
  readonly pause: boolean;
  /**
   * A tap of R3, on the frame it is let go, wherever the player is: it calls for the next story
   * message, which can arrive in a car. On foot the same tap is also `buildRemove` in the
   * intent. Held for longer it is `lookBackHeld` instead and never this.
   */
  readonly next: boolean;
  /** Whether the player is touching this pad right now. */
  readonly active: boolean;
}

/** The buttons as they are printed on the pad in the player's hands. */
export interface PadLabels {
  readonly south: string;
  readonly east: string;
  readonly west: string;
  readonly north: string;
  readonly leftShoulder: string;
  readonly rightShoulder: string;
  readonly leftTrigger: string;
  readonly rightTrigger: string;
  /** The pause button. */
  readonly options: string;
  /** The map button. */
  readonly create: string;
  /** The other map button. A pad without a touchpad names its map button again. */
  readonly touchpad: string;
  readonly home: string;
  readonly leftStick: string;
  readonly rightStick: string;
  readonly leftStickPress: string;
  readonly rightStickPress: string;
  readonly dpad: string;
  readonly dpadUp: string;
  readonly dpadDown: string;
  readonly dpadLeft: string;
  readonly dpadRight: string;
}

/** Indices in the W3C "standard gamepad" layout. */
const SOUTH = 0;
const EAST = 1;
const WEST = 2;
const NORTH = 3;
const LEFT_SHOULDER = 4;
const RIGHT_SHOULDER = 5;
const LEFT_TRIGGER = 6;
const RIGHT_TRIGGER = 7;
const CREATE = 8;
const OPTIONS = 9;
const LEFT_STICK = 10;
const RIGHT_STICK = 11;
const DPAD_UP = 12;
const DPAD_DOWN = 13;
const DPAD_LEFT = 14;
const DPAD_RIGHT = 15;
/** The PS or Xbox button. Most systems keep it for themselves, so it only ever duplicates. */
const HOME = 16;
/**
 * R3 let go before this was a tap; still down after it, a look behind. Short enough that the
 * view answers the thumb, long enough that nobody taps slower.
 */
export const STICK_TAP_MS = 250;
/** L3 and R3 this close together were pressed at once. Under {@link STICK_TAP_MS} on purpose. */
export const CHORD_MS = 200;

/** What R3 amounts to this frame. It takes a clock, so {@link createGamepad} decides. */
export type StickClick = 'none' | 'tap' | 'hold';

/** Create held this long is the phone. Let go sooner, it is the map. */
export const CREATE_TAP_MS = 350;

/** Each for a single frame: the tap when it is let go, the hold when it has been long enough. */
export type CreatePress = 'none' | 'tap' | 'hold';

/** Past the end of the standard seventeen: the touchpad click, or an Xbox Series share button. */
const TOUCHPAD = 17;

/** A DualSense at rest wanders a few percent off centre, and a worn one rather more. */
const STICK_DEAD_ZONE = 0.14;
const TRIGGER_DEAD_ZONE = 0.06;
/** How far a trigger or a stick has to travel to count as a press rather than a rest. */
const PRESS_THRESHOLD = 0.5;
/** And how far it has to come back before it can count again. */
const RELEASE_THRESHOLD = 0.3;
/**
 * Below this a button held over from the last context has been let go. Above the dead zone,
 * because a worn trigger that never quite returns must not leave its button dead for good.
 */
const LET_GO_THRESHOLD = 0.15;

/**
 * Hold-to-repeat in a menu. The wait is long enough that one deliberate press is one step, and
 * the rate is about nine rows a second: quick down a long list, slow enough to stop on a row.
 */
export const MENU_REPEAT_DELAY_MS = 380;
export const MENU_REPEAT_MS = 110;

/**
 * The colours Sony prints the four face symbols in, so a symbol on screen looks like the button
 * under the thumb. Undefined for anything that is not one of the four.
 */
const FACE_COLOURS: Readonly<Record<string, string>> = Object.freeze({
  '✕': '#8fb4ff',
  '○': '#ff8a8a',
  '□': '#f2a3d6',
  '△': '#6fe0c0',
});

export function faceSymbolColour(label: string): string | undefined {
  return Object.hasOwn(FACE_COLOURS, label) ? FACE_COLOURS[label] : undefined;
}

/** True when the label is one of the four PlayStation face symbols. */
export function isFaceSymbol(label: string): boolean {
  return faceSymbolColour(label) !== undefined;
}

const SHARED_LABELS = Object.freeze({
  leftStick: 'Left stick',
  rightStick: 'Right stick',
  dpad: 'D-pad',
  dpadUp: 'D-pad up',
  dpadDown: 'D-pad down',
  dpadLeft: 'D-pad left',
  dpadRight: 'D-pad right',
});

const DUALSENSE_LABELS: PadLabels = Object.freeze({
  ...SHARED_LABELS,
  // The shapes themselves, not their names: a player reads the symbol printed on the button.
  south: '✕',
  east: '○',
  west: '□',
  north: '△',
  leftShoulder: 'L1',
  rightShoulder: 'R1',
  leftTrigger: 'L2',
  rightTrigger: 'R2',
  options: 'Options',
  create: 'Create',
  touchpad: 'Touchpad',
  home: 'PS button',
  leftStickPress: 'L3',
  rightStickPress: 'R3',
});

/** The button left of the touchpad was renamed between the two generations. */
const DUALSHOCK_LABELS: PadLabels = Object.freeze({ ...DUALSENSE_LABELS, create: 'Share' });

const XBOX_LABELS: PadLabels = Object.freeze({
  ...SHARED_LABELS,
  south: 'A',
  east: 'B',
  west: 'X',
  north: 'Y',
  leftShoulder: 'LB',
  rightShoulder: 'RB',
  leftTrigger: 'LT',
  rightTrigger: 'RT',
  options: 'Menu',
  create: 'View',
  touchpad: 'View',
  home: 'Xbox button',
  leftStickPress: 'LS',
  rightStickPress: 'RS',
});

export const IDLE_STATE: PadState = Object.freeze({ axes: [], buttons: [] });

export const IDLE_FRAME: PadFrame = Object.freeze({
  intent: STILL_INTENT,
  lookX: 0,
  lookY: 0,
  menuKeys: [],
  sectionStep: 0,
  slotStep: 0,
  pause: false,
  next: false,
  active: false,
});

/**
 * Which family a pad belongs to, from a name every browser spells differently.
 *
 * Xbox is asked first: macOS calls that pad "Xbox Wireless Controller", and a bare "Wireless
 * Controller" is what a DualShock calls itself over Bluetooth.
 */
export function padLabels(id: string): PadLabels {
  if (/xbox|045e/i.test(id)) {
    return XBOX_LABELS;
  }
  if (/dualshock|05c4|09cc/i.test(id)) {
    return DUALSHOCK_LABELS;
  }
  return /054c|dualsense|playstation|wireless controller/i.test(id)
    ? DUALSENSE_LABELS
    : XBOX_LABELS;
}

/**
 * Radial dead zone, rescaled so motion starts from zero at its edge.
 *
 * Radial rather than per-axis: a square dead zone snaps a nearly-straight push onto the axis,
 * which on a stick that steers a character reads as the game choosing one of eight directions.
 */
export function stick(x: number, y: number): { readonly x: number; readonly y: number } {
  const magnitude = Math.hypot(x, y);
  if (!(magnitude > STICK_DEAD_ZONE)) {
    return { x: 0, y: 0 };
  }
  const scaled = Math.min(1, (magnitude - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE));
  return { x: (x / magnitude) * scaled, y: (y / magnitude) * scaled };
}

function trigger(value: number): number {
  return value <= TRIGGER_DEAD_ZONE
    ? 0
    : clamp((value - TRIGGER_DEAD_ZONE) / (1 - TRIGGER_DEAD_ZONE), 0, 1);
}

/** Fine aim near the centre, full rate at the edge. */
function lookCurve(value: number): number {
  return value * Math.abs(value);
}

function isHeld(state: PadState, index: number): boolean {
  return state.held?.[index] ?? (state.buttons[index] ?? 0) >= PRESS_THRESHOLD;
}

/**
 * The one way a menu cursor is being pushed, or `null`.
 *
 * @param kept The answer last frame. A stick resting on a diagonal keeps it, rather than
 * flickering between two directions and stepping the cursor at each flicker.
 */
export function menuDirection(
  state: PadState,
  kept: MenuDirection | null = null,
): MenuDirection | null {
  if (isHeld(state, DPAD_UP)) return 'ArrowUp';
  if (isHeld(state, DPAD_DOWN)) return 'ArrowDown';
  if (isHeld(state, DPAD_LEFT)) return 'ArrowLeft';
  if (isHeld(state, DPAD_RIGHT)) return 'ArrowRight';
  const { x, y } = stick(state.axes[0] ?? 0, state.axes[1] ?? 0);
  const travel: Readonly<Record<MenuDirection, number>> = {
    ArrowUp: -y,
    ArrowDown: y,
    ArrowLeft: -x,
    ArrowRight: x,
  };
  if (kept !== null && travel[kept] >= RELEASE_THRESHOLD) {
    return kept;
  }
  if (Math.max(Math.abs(x), Math.abs(y)) < PRESS_THRESHOLD) {
    return null;
  }
  if (Math.abs(y) >= Math.abs(x)) {
    return y < 0 ? 'ArrowUp' : 'ArrowDown';
  }
  return x < 0 ? 'ArrowLeft' : 'ArrowRight';
}

/** A direction that has only just been pushed. What {@link mapPad} assumes with no clock. */
function freshDirection(state: PadState, previous: PadState): MenuDirection | null {
  const before = menuDirection(previous);
  const now = menuDirection(state, before);
  return now === before ? null : now;
}

/**
 * One frame of pad, as intent.
 *
 * @param previous Last frame's state, which is what turns a hold into a press.
 * @param sprintLatched Whether an earlier `L3` click is still in force.
 * @param menuStep The cursor step due this frame. {@link createGamepad} passes one that repeats
 * while the direction is held, which takes a clock and so cannot be decided here.
 * @param click What R3 amounts to, for the same reason. Without a clock it is nothing yet.
 * @param create What Create amounts to. Without a clock every press of it is a tap.
 */
export function mapPad(
  state: PadState,
  previous: PadState,
  context: PadContext,
  sprintLatched: boolean,
  menuStep: MenuDirection | null = freshDirection(state, previous),
  click: StickClick = 'none',
  create: CreatePress = isHeld(state, CREATE) && !isHeld(previous, CREATE) ? 'tap' : 'none',
): PadFrame {
  const value = (index: number): number => state.buttons[index] ?? 0;
  const down = (index: number): boolean => isHeld(state, index);
  const pressed = (index: number): boolean => down(index) && !isHeld(previous, index);

  const left = stick(state.axes[0] ?? 0, state.axes[1] ?? 0);
  const right = stick(state.axes[2] ?? 0, state.axes[3] ?? 0);
  const next = click === 'tap';
  const lookBackHeld = click === 'hold';
  const active =
    // The frame a tap is let go has nothing down, and is the frame the tap happens on.
    next ||
    create !== 'none' ||
    left.x !== 0 ||
    left.y !== 0 ||
    right.x !== 0 ||
    right.y !== 0 ||
    // Any travel at all: a feathered throttle is somebody driving.
    trigger(value(LEFT_TRIGGER)) > 0 ||
    trigger(value(RIGHT_TRIGGER)) > 0 ||
    state.buttons.some((_, index) => down(index));
  if (!active) {
    return IDLE_FRAME;
  }

  const lookX = lookCurve(right.x);
  const lookY = lookCurve(right.y);
  const pause = pressed(OPTIONS);
  const map = create === 'tap' || pressed(TOUCHPAD);
  const phone = create === 'hold';
  const shoulderStep = (pressed(RIGHT_SHOULDER) ? 1 : 0) - (pressed(LEFT_SHOULDER) ? 1 : 0);

  if (context === 'menu') {
    const menuKeys: string[] = [];
    if (menuStep !== null) menuKeys.push(menuStep);
    if (pressed(SOUTH)) menuKeys.push('Enter');
    if (pressed(EAST)) menuKeys.push('Escape');
    if (shoulderStep !== 0) menuKeys.push('Tab');
    return {
      ...IDLE_FRAME,
      intent: {
        ...STILL_INTENT,
        lookBackHeld,
        // Circle is `Escape` here, which closes the bag by itself. Were it also the bag's own
        // button, the one press would close it and open it again.
        edges: { ...STILL_INTENT.edges, inventory: pressed(HOME), map },
      },
      menuKeys,
      sectionStep: shoulderStep,
      pause,
      next,
      active,
    };
  }

  if (context === 'driving') {
    return {
      ...IDLE_FRAME,
      intent: {
        ...STILL_INTENT,
        // The triggers are the pedals and nothing else is, so steering hard with the stick
        // cannot also lean on the throttle.
        x: left.x,
        z: trigger(value(RIGHT_TRIGGER)) - trigger(value(LEFT_TRIGGER)),
        jumpHeld: down(EAST),
        sprintHeld: down(SOUTH) || down(RIGHT_SHOULDER),
        lookBackHeld,
        skipHeld: down(LEFT_SHOULDER),
        bothPedals: bothPedals(trigger(value(RIGHT_TRIGGER)), trigger(value(LEFT_TRIGGER))),
        edges: {
          ...STILL_INTENT.edges,
          // Nothing jumps in a car. It is how a player who died at the wheel stands up again.
          jump: pressed(SOUTH),
          vehicle: pressed(NORTH),
          // Circle is the boost, so the bag moves to the one part of the pad a driver has free.
          inventory: pressed(DPAD_DOWN) || pressed(HOME),
          map,
          phone,
        },
      },
      lookX,
      lookY,
      pause,
      next,
      active,
    };
  }

  const flying = context === 'flying';
  // Held, L2 is about the person ahead, and two of the buttons are things to say to them.
  const focus = context === 'onFoot' && down(LEFT_TRIGGER);
  const z = -left.y;
  const zBefore = -stick(previous.axes[0] ?? 0, previous.axes[1] ?? 0).y;
  return {
    intent: {
      ...STILL_INTENT,
      x: left.x,
      z,
      // `sprint` means "descend" in the air, where L2 already says that for itself.
      sprint: !flying && (sprintLatched || (context === 'indoors' && down(LEFT_TRIGGER))),
      focusHeld: focus,
      punchHeld: !flying && down(RIGHT_TRIGGER),
      jumpHeld: (!focus && down(SOUTH)) || (flying && down(RIGHT_TRIGGER)),
      descendHeld: flying && (down(EAST) || down(LEFT_TRIGGER)),
      lookBackHeld,
      edges: {
        ...STILL_INTENT.edges,
        jump: !focus && pressed(SOUTH),
        greet: focus && pressed(SOUTH),
        tease: focus && pressed(WEST),
        punch: !flying && pressed(RIGHT_TRIGGER),
        consume: !focus && pressed(WEST),
        // One button to use whatever is in front of you: a door, a person, a car. In the air
        // there is nothing to use and Circle is the way down, so there it is the bag's.
        vehicle: !flying && pressed(NORTH),
        inventory: pressed(flying ? NORTH : EAST) || pressed(HOME),
        map,
        phone,
        // A flick of the stick is the `W` tap; two of them are the flight boost.
        forward: z >= PRESS_THRESHOLD && zBefore < PRESS_THRESHOLD,
        build: pressed(DPAD_UP),
        buildRotate: pressed(DPAD_DOWN),
        buildPrevious: pressed(DPAD_LEFT),
        buildNext: pressed(DPAD_RIGHT),
        buildRemove: next,
      },
    },
    lookX,
    lookY,
    menuKeys: [],
    sectionStep: 0,
    slotStep: shoulderStep,
    pause,
    next,
    active,
  };
}

/** How far down the lighter of the two triggers has to be before the pair means anything. */
const BOTH_FROM = 0.2;
/** And where it means all of it, well short of the stop: two fingers rarely pull evenly. */
const BOTH_FULL = 0.6;

function bothPedals(right: number, left: number): number {
  return clamp((Math.min(right, left) - BOTH_FROM) / (BOTH_FULL - BOTH_FROM), 0, 1);
}

/** Keyboard and pad at once. The stick wins the axes while it is off centre. */
export function mergeIntents(keys: MoveIntent, pad: MoveIntent): MoveIntent {
  if (pad === STILL_INTENT) {
    return keys;
  }
  const edges: Record<keyof InputEdges, boolean> = { ...keys.edges };
  for (const name of Object.keys(edges) as (keyof InputEdges)[]) {
    edges[name] ||= pad.edges[name];
  }
  const steering = pad.x !== 0 || pad.z !== 0;
  return {
    x: steering ? pad.x : keys.x,
    z: steering ? pad.z : keys.z,
    sprint: keys.sprint || pad.sprint,
    sprintHeld: keys.sprintHeld || pad.sprintHeld,
    punchHeld: keys.punchHeld || pad.punchHeld,
    jumpHeld: keys.jumpHeld || pad.jumpHeld,
    descendHeld: keys.descendHeld || pad.descendHeld,
    lookBackHeld: keys.lookBackHeld || pad.lookBackHeld,
    skipHeld: keys.skipHeld || pad.skipHeld,
    focusHeld: keys.focusHeld || pad.focusHeld,
    bothPedals: Math.max(keys.bothPedals, pad.bothPedals),
    edges,
    slot: keys.slot ?? pad.slot,
  };
}

/** The slice of the browser's `Gamepad` this file reads, so a test can hand over a literal. */
export interface PadDevice {
  readonly index: number;
  readonly id: string;
  readonly mapping: string;
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  /** Typed as always present by the DOM library; Firefox and older Safari have none. */
  readonly vibrationActuator?: PadActuator | null;
}

/** The slice of the browser's `GamepadHapticActuator` that `haptics.ts` drives. */
export interface PadActuator {
  /** Missing in older browsers, which only ever had `dual-rumble`. */
  readonly effects?: readonly string[];
  playEffect(
    type: 'dual-rumble' | 'trigger-rumble',
    params: GamepadEffectParameters,
  ): Promise<unknown>;
  reset?(): Promise<unknown>;
}

export interface GamepadInput {
  /** Call once per frame. */
  sample(context: PadContext): PadFrame;
  /**
   * Makes every button now down inert until it is let go.
   *
   * A change of context already does this. Call it for a change the context cannot show: one
   * menu replacing another, or a player moved somewhere new with a button still under a finger.
   */
  release(): void;
  /** Whether a usable pad is plugged in and awake. */
  readonly connected: boolean;
  readonly labels: PadLabels;
  /** The pad in use, as of the last {@link GamepadInput.sample}. For `createHaptics`. */
  readonly device: PadDevice | null;
  /**
   * One raw buzz, straight to the motors. It replaces whatever `haptics.ts` is playing, so a
   * runtime uses one or the other.
   *
   * @param strong The heavy low motor, `0`–`1`.
   * @param weak The light high one.
   * @param delayS So a buzz can be held back to the sound it belongs to.
   */
  rumble(strong: number, weak: number, durationMs: number, delayS?: number): void;
}

/** Every controller the browser will show, and none rather than an error when it will not. */
export function browserPads(): readonly (PadDevice | null)[] {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return [];
  }
  try {
    return navigator.getGamepads();
  } catch {
    // Throws inside a frame whose permissions policy withholds gamepads.
    return [];
  }
}

/**
 * How far down a button is.
 *
 * `pressed` settles it for a plain button, some of which report no value. Not for a trigger: a
 * browser calls one pressed from about a tenth of its travel, and believing that would make
 * every touch of the throttle full throttle.
 */
function travel(button: PadDevice['buttons'][number], index: number): number {
  const analogue = index === LEFT_TRIGGER || index === RIGHT_TRIGGER;
  return button.pressed && !(analogue && button.value > 0) ? 1 : button.value;
}

/** The same frame with some buttons up. */
function without(state: PadState, ...indices: readonly number[]): PadState {
  return {
    ...state,
    buttons: state.buttons.map((value, index) => (indices.includes(index) ? 0 : value)),
    ...(state.held === undefined
      ? {}
      : { held: state.held.map((value, index) => value && !indices.includes(index)) }),
  };
}

export function createGamepad(
  readPads: () => readonly (PadDevice | null)[] = browserPads,
  now: () => number = () => performance.now(),
): GamepadInput {
  let current: PadDevice | null = null;
  let previous: PadState | null = null;
  let sprintLatched = false;
  let lastContext: PadContext | null = null;
  /** Buttons still down from a context that has ended. Each reads as up until it is let go. */
  const stale = new Set<number>();
  /** The same for a stick: pushed when the menu opened, it must centre before it can steer it. */
  let menuParked = false;
  let direction: MenuDirection | null = null;
  let repeatAtMs = 0;
  /** When R3 went down, or `null` while it is up or belongs to a context that has ended. */
  let clickedAtMs: number | null = null;
  /** When L3 went down, or `null` as above, and whether a sprint was on before it did. */
  let leftClickedAtMs: number | null = null;
  let latchedBefore = false;
  /** The same for Create, and `null` once a hold has been told. */
  let createAtMs: number | null = null;

  /** R3 is two buttons, told apart by how long it is down since {@link readChord} noted it. */
  function readClick(state: PadState): StickClick {
    const isDown = isHeld(state, RIGHT_STICK);
    if (clickedAtMs === null) {
      return 'none';
    }
    const isLong = now() - clickedAtMs >= STICK_TAP_MS;
    if (isDown) {
      return isLong ? 'hold' : 'none';
    }
    clickedAtMs = null;
    return isLong ? 'none' : 'tap';
  }

  /**
   * Both sticks pressed at once are a third thing, which is neither a sprint nor R3. It is known
   * before R3 alone can be anything, because a tap waits for the release and a hold for longer
   * than {@link CHORD_MS}. L3 has already been believed by then, and is taken back.
   */
  function readChord(state: PadState, before: PadState): boolean {
    if (!isHeld(state, LEFT_STICK)) {
      leftClickedAtMs = null;
    } else if (!isHeld(before, LEFT_STICK)) {
      leftClickedAtMs = now();
      latchedBefore = sprintLatched;
    }
    if (isHeld(state, RIGHT_STICK) && !isHeld(before, RIGHT_STICK)) clickedAtMs = now();
    if (!isHeld(state, RIGHT_STICK)) return false;
    if (leftClickedAtMs === null || clickedAtMs === null) return false;
    if (Math.abs(leftClickedAtMs - clickedAtMs) > CHORD_MS) return false;
    leftClickedAtMs = null;
    clickedAtMs = null;
    sprintLatched = latchedBefore;
    stale.add(LEFT_STICK).add(RIGHT_STICK);
    return true;
  }

  /** Create is two buttons as well, except in a menu, where it is the map on the press. */
  function readCreate(state: PadState, before: PadState, context: PadContext): CreatePress {
    const isDown = isHeld(state, CREATE);
    const isFresh = isDown && !isHeld(before, CREATE);
    if (context === 'menu') return isFresh ? 'tap' : 'none';
    if (isFresh) createAtMs = now();
    if (createAtMs === null) return 'none';
    if (!isDown) {
      createAtMs = null;
      return 'tap';
    }
    if (now() - createAtMs < CREATE_TAP_MS) return 'none';
    createAtMs = null;
    return 'hold';
  }

  function park(): void {
    // Going stale reads as being let go, and must not count as a tap.
    clickedAtMs = null;
    leftClickedAtMs = null;
    createAtMs = null;
    current?.buttons.forEach((button, index) => {
      if (travel(button, index) >= LET_GO_THRESHOLD) {
        stale.add(index);
      }
    });
    menuParked = true;
    direction = null;
  }

  /** The cursor step due this frame: at once on a push, then repeating while it is held. */
  function stepMenu(state: PadState): MenuDirection | null {
    const next = menuDirection(state, direction);
    if (menuParked) {
      menuParked = next !== null;
      return null;
    }
    const timeMs = now();
    if (next !== direction) {
      direction = next;
      repeatAtMs = timeMs + MENU_REPEAT_DELAY_MS;
      return next;
    }
    if (next === null || timeMs < repeatAtMs) {
      return null;
    }
    // From now rather than from when it was due, so a long frame costs a step, not a burst.
    repeatAtMs = timeMs + MENU_REPEAT_MS;
    return next;
  }

  /**
   * The pad in use, or whichever one was just touched.
   *
   * Only the standard layout: without it the button numbers are the manufacturer's, and
   * guessing would bind a random button to "leave the car".
   */
  function choose(): PadDevice | null {
    let kept: PadDevice | null = null;
    let first: PadDevice | null = null;
    let touched: PadDevice | null = null;
    for (const pad of readPads()) {
      if (pad?.connected !== true || pad.mapping !== 'standard') {
        continue;
      }
      first ??= pad;
      if (pad.index === current?.index) {
        kept = pad;
      }
      if (touched === null && pad.buttons.some((button) => button.pressed)) {
        touched = pad;
      }
    }
    const keptInUse = kept?.buttons.some((button) => button.pressed) === true;
    return keptInUse ? kept : (touched ?? kept ?? first);
  }

  return {
    get connected(): boolean {
      return current !== null;
    },

    get labels(): PadLabels {
      return padLabels(current?.id ?? '');
    },

    get device(): PadDevice | null {
      return current;
    },

    release: park,

    sample(context: PadContext): PadFrame {
      const pad = choose();
      const swapped = pad?.index !== current?.index || pad?.id !== current?.id;
      current = pad;
      if (swapped) {
        previous = null;
        sprintLatched = false;
        stale.clear();
      }
      // A button already down when the pad appears is not a press either — it is how the
      // browser decided to reveal the pad at all.
      if (swapped || context !== lastContext) {
        park();
        if (!swapped && lastContext === 'menu' && context === 'driving') {
          // The pedals mean nothing in a menu, so one still down is a foot that never left it.
          stale.delete(LEFT_TRIGGER);
          stale.delete(RIGHT_TRIGGER);
        }
      }
      lastContext = context;
      if (pad === null) {
        return IDLE_FRAME;
      }

      const buttons = pad.buttons.map((button, index) => {
        const value = travel(button, index);
        if (value < LET_GO_THRESHOLD) {
          stale.delete(index);
        }
        return stale.has(index) ? 0 : value;
      });
      const heldBefore = previous?.held;
      const read: PadState = {
        // Copied, because Safari updates the arrays it handed out in place.
        axes: [...pad.axes],
        buttons,
        held: buttons.map(
          (value, index) =>
            value >= (heldBefore?.[index] === true ? RELEASE_THRESHOLD : PRESS_THRESHOLD),
        ),
      };
      const before = previous ?? read;
      const slowTime = readChord(read, before);
      const state = slowTime ? without(read, LEFT_STICK, RIGHT_STICK) : read;
      previous = state;

      const clicked = isHeld(state, LEFT_STICK) && !isHeld(before, LEFT_STICK);
      const push = stick(state.axes[0] ?? 0, state.axes[1] ?? 0);
      const walking = context === 'onFoot' || context === 'indoors';
      if (!walking || (push.x === 0 && push.y === 0)) {
        // Stopping ends the run, so the next step taken is a walk again.
        sprintLatched = false;
      } else if (clicked) {
        sprintLatched = !sprintLatched;
      }
      const menuStep = context === 'menu' ? stepMenu(state) : null;
      const frame = mapPad(
        state,
        before,
        context,
        sprintLatched,
        menuStep,
        readClick(state),
        readCreate(state, before, context),
      );
      if (!slowTime) return frame;
      const { intent } = frame;
      return {
        ...frame,
        intent: { ...intent, edges: { ...intent.edges, slowTime } },
        active: true,
      };
    },

    rumble(strong: number, weak: number, durationMs: number, delayS = 0): void {
      const effect = current?.vibrationActuator?.playEffect('dual-rumble', {
        startDelay: delayS * 1000,
        duration: durationMs,
        strongMagnitude: clamp(strong, 0, 1),
        weakMagnitude: clamp(weak, 0, 1),
      });
      void effect?.catch(() => {
        // A pad unplugged mid-buzz. Feedback is garnish; there is nothing to recover.
      });
    },
  };
}
