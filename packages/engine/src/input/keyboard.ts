/**
 * Keyboard intent, sampled once per frame.
 *
 * The controller never reads DOM events directly. Events arrive whenever the browser
 * feels like delivering them, which is not the same cadence as the render loop; latching
 * them here means a tap that begins and ends inside one frame is still seen.
 */

/** Edge-triggered actions: true for exactly one frame per press. */
export interface InputEdges {
  readonly jump: boolean;
  readonly punch: boolean;
  readonly consume: boolean;
  /**
   * `Tab`: open or close the inventory screen.
   *
   * Unlike every other edge here it survives a captured keyboard being irrelevant — the screen
   * is not a gameplay verb, it is a piece of UI, and the runtime opens it in every mode
   * including while driving. What it must *not* do is fire while chat has the keys, which is
   * the ordinary capture path below.
   */
  readonly inventory: boolean;
  readonly chat: boolean;
  /**
   * `/`: open the chat line with the slash already typed.
   *
   * Separate from {@link InputEdges.chat} rather than folded into it, because the two do not
   * mean the same thing. `T` toggles the field; `/` says "I am about to type a command", and
   * a player who presses it with the field already open wants a slash character, not the
   * field closed under them. Minecraft's binding, and for the same reason: the commands are
   * most of what anybody types, and reaching them should not cost two keys.
   */
  readonly chatCommand: boolean;
  /**
   * Enter or leave the nearest vehicle.
   *
   * The same physical key as {@link InputEdges.consume}, and the two edges rise together on
   * every press. `E` is one verb — "use the thing in front of me" — and which thing that is
   * depends on whether a car is within reach, which is world geometry and therefore not
   * something this module can know. The runtime picks; boarding wins.
   */
  readonly vehicle: boolean;
  /**
   * The `W` press, as opposed to the `z` axis, which is the hold.
   *
   * Two of them in a row is "go fast" while flying — see `character/flight-boost.ts`. The
   * gesture needs the press and the latch needs the hold, so both have to be reported.
   */
  readonly forward: boolean;
  /** `M`: show or hide the map. */
  readonly map: boolean;
  /** `P` or `8`, or the pad's Create button held: the phone at the end of the item bar. */
  readonly phone: boolean;
  /**
   * `B`: put the selected building on the ground ahead of the player.
   *
   * Named `build` rather than `place` to match the verb the player already has for it, and
   * deliberately *not* the same thing as `/build`, which detaches the camera for the editor.
   * That one has no keybind at all — see `gameplay/builder.ts` — so nothing is being taken.
   */
  readonly build: boolean;
  /** `[` and `]`: step back and forward through the building catalogue. */
  readonly buildPrevious: boolean;
  readonly buildNext: boolean;
  /** `R`: turn the nearest placed building a notch. */
  readonly buildRotate: boolean;
  /** `-` and `=`: shrink and grow the nearest placed building. */
  readonly buildSmaller: boolean;
  readonly buildBigger: boolean;
  /** `X`: take the nearest placed building away again. */
  readonly buildRemove: boolean;
  /** `G`: say something friendly to whoever is ahead. */
  readonly greet: boolean;
  /** `H`: say something cheeky to them instead. */
  readonly tease: boolean;
  /** `F`, or both sticks of a pad pressed at once: slow time down, or let it go again. */
  readonly slowTime: boolean;
  /** `V` or D-pad right in a car: over to the next seat that is free. */
  readonly swapSeat: boolean;
}

export interface MoveIntent {
  /** Strafe, camera-relative. `+1` is right. */
  readonly x: number;
  /** Forward, camera-relative. `+1` is away from the camera. */
  readonly z: number;
  readonly sprint: boolean;
  /**
   * `Shift` physically down, whatever {@link Keyboard.setSprintToggle} is set to.
   *
   * The car's handbrake is on Shift, and a handbrake is a sustained request rather than a mode
   * — a latch there would leave the car locked in a drift until it was pressed again. So the
   * accessibility toggle applies to the character's sprint, which is the thing it was asked
   * for, and driving reads the raw key.
   */
  readonly sprintHeld: boolean;
  /**
   * `Q` still down, as opposed to `edges.punch`, which is the press.
   *
   * Held and tapped mean different things: a tap throws one punch, and holding through the
   * end of one continues into the combo. The two therefore cannot share a signal.
   */
  readonly punchHeld: boolean;
  /**
   * `Space` still down, the same distinction `punchHeld` draws against `edges.punch`.
   *
   * Creative flight ascends for as long as the key is held, and an edge cannot say that. A
   * jump is an impulse and reads perfectly as an edge; climbing is a sustained request.
   */
  readonly jumpHeld: boolean;
  /**
   * `C` still down: descend, while flying.
   *
   * `Shift` descends too, and the controller is where the two are joined — this reports keys,
   * not meanings, and `Shift` still has to be the sprint on the ground. Flight took the boost
   * off it and gave it to a double-tap of `W`, which is where Minecraft's creative mode puts
   * the same two verbs and therefore where a player's hands already look for them.
   */
  readonly descendHeld: boolean;
  /**
   * `Z` or a held R3: show what is behind. Only the picture turns; `x` and `z` still mean what
   * they meant before, and `camera/look-back.ts` decides whether the moment allows it.
   */
  readonly lookBackHeld: boolean;
  /**
   * `G` or L1 still down at the wheel, where neither has another meaning: past the rest of a
   * long drive, when that is on offer.
   */
  readonly skipHeld: boolean;
  /** `H` or L3 still down at the wheel: the horn, or the bell of a bicycle. */
  readonly hornHeld: boolean;
  /** The right mouse button still down over the world: focus on the person ahead. */
  readonly focusHeld: boolean;
  /**
   * Accelerator and brake down together, `0`–`1`: `W` or `Space` with `S`, R2 with L2. The two
   * cancel out in `z`, so the pair needs a name of its own. In a car it is the burnout.
   */
  readonly bothPedals: number;
  readonly edges: InputEdges;
  /** Selected inventory slot, 0-based, or `null` if unchanged this frame. */
  readonly slot: number | null;
}

/**
 * Exported so a caller can suppress the character without inventing its own zero intent.
 * The runtime does this in builder mode: the body stays standing while `WASD` pans the
 * overhead camera, and "standing" has to mean exactly what a captured keyboard means, not
 * something close.
 */
export const STILL_INTENT: MoveIntent = Object.freeze({
  x: 0,
  z: 0,
  sprint: false,
  sprintHeld: false,
  punchHeld: false,
  jumpHeld: false,
  descendHeld: false,
  lookBackHeld: false,
  skipHeld: false,
  hornHeld: false,
  focusHeld: false,
  bothPedals: 0,
  edges: Object.freeze({
    jump: false,
    punch: false,
    consume: false,
    inventory: false,
    chat: false,
    chatCommand: false,
    vehicle: false,
    forward: false,
    map: false,
    phone: false,
    build: false,
    buildPrevious: false,
    buildNext: false,
    buildRotate: false,
    buildSmaller: false,
    buildBigger: false,
    buildRemove: false,
    greet: false,
    tease: false,
    slowTime: false,
    swapSeat: false,
  }),
  slot: null,
});

/** On a chair: any step still gets up, but nothing is jumped over or punched from it. */
export function onAChair(intent: MoveIntent): MoveIntent {
  return {
    ...intent,
    jumpHeld: false,
    punchHeld: false,
    edges: { ...intent.edges, jump: false, punch: false },
  };
}

/** Closer than this somebody in a line is where they should be. */
const IN_PLACE_M = 0.14;

/**
 * Walks `ahead` along with a line while the hands are off the sticks. Any step of the player's own
 * goes first, and nobody jumps or punches in a line either.
 *
 * @param ahead How far it is still to go, in metres of the world.
 */
export function inALine(
  intent: MoveIntent,
  ahead: { readonly x: number; readonly z: number },
  cameraYawRad: number,
): MoveIntent {
  const still = onAChair(intent);
  const farM = Math.hypot(ahead.x, ahead.z);
  if (intent.x !== 0 || intent.z !== 0 || farM < IN_PLACE_M) return still;
  const push = Math.min(0.6, 0.15 + farM * 0.6) / farM;
  const [sin, cos] = [Math.sin(cameraYawRad), Math.cos(cameraYawRad)];
  return {
    ...still,
    sprint: false,
    x: (ahead.x * cos - ahead.z * sin) * push,
    z: (-ahead.x * sin - ahead.z * cos) * push,
  };
}

/**
 * Codes, not `key`. `event.key` changes with keyboard layout and with modifiers held —
 * on AZERTY `KeyW` reports "z" — while `code` is the physical key, which is what a
 * movement binding actually means.
 */
const CODE_FORWARD = 'KeyW';
const CODE_BACK = 'KeyS';
const CODE_LEFT = 'KeyA';
const CODE_RIGHT = 'KeyD';
const CODE_PUNCH = 'KeyQ';
/**
 * Eat, drink, open doors, talk, **and** get in and out of the car.
 *
 * `E` is "interact with the thing in front of me", under the finger that is already on `W`,
 * and that is exactly one verb rather than several that happen to share a key. Standing at a car
 * door there is nothing else `E` could usefully mean, and away from one there is no car to get
 * into — so the runtime resolves it by reach and the player never has to know there was a
 * decision. {@link InputEdges.vehicle} rises on the same press for that reason.
 */
const CODE_CONSUME = 'KeyE';
/**
 * Open or close the inventory screen.
 *
 * `Tab` is also how the browser moves the focus, so the page's own handling of it is stopped
 * while the player is playing and left alone wherever there is a panel to move around in.
 */
const CODE_INVENTORY = 'Tab';
const CODE_CHAT = 'KeyT';
/**
 * The other way into chat. `Slash` is the physical key, so this is `/` on a US layout and
 * whatever sits in that position elsewhere — the same trade `code` makes everywhere here.
 */
const CODE_CHAT_COMMAND = 'Slash';
const CODE_MAP = 'KeyM';
/** What can be asked for with the phone out: the map, and saying something. It puts itself away. */
export const PAST_PHONE_CODES: readonly string[] = Object.freeze([
  CODE_MAP,
  CODE_CHAT,
  CODE_CHAT_COMMAND,
]);
/** `8` as well, because the phone is the eighth place on the bar and `1`–`7` are the others. */
export const PHONE_CODES: readonly string[] = Object.freeze(['KeyP', 'Digit8']);
/**
 * Enter/exit vehicle — the same key as {@link CODE_CONSUME}, deliberately.
 *
 * **`Space` used to board and no longer does, and that removed two problems at once.** It was
 * three meanings on one key: jump, board, and "fly up" wherever flight is on. The second is
 * gone from here entirely, and `Space` is now the accelerator once you are in the seat, which
 * is the one thing it could not be while it was also the way out of the car.
 *
 * An array of one, kept as an array because the runtime reads it as "the boarding keys" and a
 * second binding is a plausible thing to want back.
 */
const VEHICLE_CODES = [CODE_CONSUME];
const CODE_JUMP = 'Space';
const SPRINT_CODES = ['ShiftLeft', 'ShiftRight'];
const CODE_DESCEND = 'KeyC';
/** Under the little finger or the thumb with `WASD` still held, and next to nothing it could undo. */
const CODE_LOOK_BACK = 'KeyZ';
/** One for each quick slot. A test holds the two to each other. */
export const SLOT_CODES: readonly string[] = Object.freeze([
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
]);
/**
 * Building, which is seven keys because placing a box is only half of it.
 *
 * They sit in one cluster a left hand can reach without leaving `WASD`: `B` places, the
 * bracket pair either side of `P` picks what gets placed, and `R`/`X` sit under the fingers
 * that are already there. `-` and `=` are the resize pair every editor in the world uses, and
 * they are read as `Minus`/`Equal` physical codes like everything else here, so a layout that
 * puts them elsewhere still gets the keys next to backspace.
 */
const CODE_BUILD = 'KeyB';
const CODE_BUILD_PREVIOUS = 'BracketLeft';
const CODE_BUILD_NEXT = 'BracketRight';
const CODE_BUILD_ROTATE = 'KeyR';
const CODE_BUILD_SMALLER = 'Minus';
const CODE_BUILD_BIGGER = 'Equal';
const CODE_BUILD_REMOVE = 'KeyX';
const CODE_GREET = 'KeyG';
const CODE_TEASE = 'KeyH';
/** Beside `D`, for the finger that is on it: one tap, walking or at the wheel. */
const CODE_SLOW_TIME = 'KeyF';
/** Next to nothing else a driver needs, and only heard in a car. */
const CODE_SWAP_SEAT = 'KeyV';
/** The same key as the cheeky word, which nobody can say from behind a windscreen. */
const CODE_HORN = CODE_TEASE;
/** Not a `code` any key has, so it can sit in the same set as those that do. */
const RIGHT_MOUSE = 'MouseRight';
const RIGHT_MOUSE_BUTTON = 2;

export interface Keyboard {
  /** Latched intent for this frame. Call once, then act on the result. */
  sample(): MoveIntent;
  /**
   * While captured, movement reads as still and no edge fires except `chat`, which is
   * how the field is closed again. Chat owning the movement keys is the entire point:
   * typing "w" must not also walk the player into traffic.
   */
  setCaptured(captured: boolean): void;
  readonly captured: boolean;
  /**
   * Switches `Shift` from held to latched, for players who cannot hold a modifier down for
   * the minutes at a time a city 6.8 km across asks for.
   *
   * A boolean rather than the `SprintMode` union `ui/accessibility.ts` owns, so that the
   * input layer does not acquire a dependency on the settings layer to describe its own
   * binding. Flipping it drops any latch in force: changing the rule mid-run must not leave
   * the player sprinting under a rule that no longer exists.
   */
  setSprintToggle(toggle: boolean): void;
  dispose(): void;
}

/** Whether a key went to the game rather than to a field or a button that has the focus. */
function isOverPicture(target: EventTarget | null): boolean {
  const tag = target !== null && 'tagName' in target ? target.tagName : 'BODY';
  return tag === 'BODY' || tag === 'CANVAS';
}

export function createKeyboard(target: Window | HTMLElement = window): Keyboard {
  const held = new Set<string>();
  const pressedThisFrame = new Set<string>();
  let captured = false;
  let sprintToggle = false;
  /** Whether latched sprint is currently on. Meaningless while `sprintToggle` is false. */
  let sprintLatched = false;

  const onKeyDown = (event: KeyboardEvent): void => {
    // Browser chords (Cmd-R, Ctrl-W) belong to the browser. Swallowing them here is
    // how a page ends up trapping the player.
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (!event.repeat) {
      pressedThisFrame.add(event.code);
    }
    held.add(event.code);
    if (event.code === CODE_JUMP) {
      event.preventDefault(); // Space scrolls the page otherwise.
    }
    if (event.code === CODE_INVENTORY && !captured && isOverPicture(event.target)) {
      event.preventDefault(); // The focus would leave for the browser's own buttons.
    }
    if (event.code === CODE_CHAT_COMMAND) {
      // Firefox opens quick-find on `/`, which steals every following keystroke into a search
      // box the player cannot see the point of. Chat's own field stops propagation before this
      // listener ever runs, so a slash *typed into a message* is untouched.
      event.preventDefault();
    }
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    held.delete(event.code);
  };

  // A tab switch or an alert steals the keyup, leaving a key held forever. Clearing on
  // blur is the cheap fix for the classic "character walks off on its own" bug.
  const onBlur = (): void => {
    held.clear();
    pressedThisFrame.clear();
    // The latch goes with them. A player who alt-tabs away mid-sprint and comes back to a
    // character already running has the same bug the `held.clear()` above exists to prevent.
    sprintLatched = false;
  };

  // Only over the picture: on a panel or a slot the right button belongs to that.
  const onMouseDown = (event: MouseEvent): void => {
    if (event.button === RIGHT_MOUSE_BUTTON && event.target instanceof HTMLCanvasElement) {
      held.add(RIGHT_MOUSE);
    }
  };

  const onMouseUp = (event: MouseEvent): void => {
    if (event.button === RIGHT_MOUSE_BUTTON) {
      held.delete(RIGHT_MOUSE);
    }
  };

  // With the pointer not locked, the browser's own menu would open over the game, and the
  // release would go to that and never be heard here.
  const onContextMenu = (event: MouseEvent): void => {
    if (event.target instanceof HTMLCanvasElement) {
      event.preventDefault();
    }
  };

  const node = target as EventTarget;
  node.addEventListener('contextmenu', onContextMenu as EventListener);
  node.addEventListener('mousedown', onMouseDown as EventListener);
  node.addEventListener('mouseup', onMouseUp as EventListener);
  node.addEventListener('keydown', onKeyDown as EventListener);
  node.addEventListener('keyup', onKeyUp as EventListener);
  window.addEventListener('blur', onBlur);

  const readSlot = (): number | null => {
    for (let index = 0; index < SLOT_CODES.length; index += 1) {
      const code = SLOT_CODES[index];
      if (code !== undefined && pressedThisFrame.has(code)) {
        return index;
      }
    }
    return null;
  };

  return {
    get captured() {
      return captured;
    },

    setCaptured(next: boolean): void {
      captured = next;
      if (next) {
        held.clear();
        // Chat takes the keys; the latch cannot outlive that, or the first frame after the
        // field closes is a sprint nobody asked for.
        sprintLatched = false;
      }
    },

    setSprintToggle(toggle: boolean): void {
      sprintToggle = toggle;
      sprintLatched = false;
    },

    sample(): MoveIntent {
      // Read every edge before clearing, or later reads in this same call see nothing.
      const chat = pressedThisFrame.has(CODE_CHAT);
      const chatCommand = pressedThisFrame.has(CODE_CHAT_COMMAND);
      const sprintPressed = SPRINT_CODES.some((code) => pressedThisFrame.has(code));
      const jump = pressedThisFrame.has(CODE_JUMP);
      const punch = pressedThisFrame.has(CODE_PUNCH);
      const consume = pressedThisFrame.has(CODE_CONSUME);
      const inventoryToggle = pressedThisFrame.has(CODE_INVENTORY);
      const vehicle = VEHICLE_CODES.some((code) => pressedThisFrame.has(code));
      const forwardTap = pressedThisFrame.has(CODE_FORWARD);
      const map = pressedThisFrame.has(CODE_MAP);
      const phone = PHONE_CODES.some((code) => pressedThisFrame.has(code));
      const build = pressedThisFrame.has(CODE_BUILD);
      const buildPrevious = pressedThisFrame.has(CODE_BUILD_PREVIOUS);
      const buildNext = pressedThisFrame.has(CODE_BUILD_NEXT);
      const buildRotate = pressedThisFrame.has(CODE_BUILD_ROTATE);
      const buildSmaller = pressedThisFrame.has(CODE_BUILD_SMALLER);
      const buildBigger = pressedThisFrame.has(CODE_BUILD_BIGGER);
      const buildRemove = pressedThisFrame.has(CODE_BUILD_REMOVE);
      const greet = pressedThisFrame.has(CODE_GREET);
      const tease = pressedThisFrame.has(CODE_TEASE);
      const slowTime = pressedThisFrame.has(CODE_SLOW_TIME);
      const swapSeat = pressedThisFrame.has(CODE_SWAP_SEAT);
      const slot = readSlot();
      pressedThisFrame.clear();

      if (captured) {
        // `chat` still passes through so the field can be dismissed.
        return chat
          ? { ...STILL_INTENT, edges: { ...STILL_INTENT.edges, chat: true } }
          : STILL_INTENT;
      }

      const forward = (held.has(CODE_FORWARD) ? 1 : 0) - (held.has(CODE_BACK) ? 1 : 0);
      const strafe = (held.has(CODE_RIGHT) ? 1 : 0) - (held.has(CODE_LEFT) ? 1 : 0);

      // Normalise the diagonal. Without this, W+D is 1.41x faster than W alone — the
      // oldest movement bug there is.
      const magnitude = Math.hypot(strafe, forward);
      const scale = magnitude > 1 ? 1 / magnitude : 1;

      const sprintHeld = SPRINT_CODES.some((code) => held.has(code));
      if (sprintToggle && sprintPressed) {
        sprintLatched = !sprintLatched;
      }

      return {
        x: strafe * scale,
        z: forward * scale,
        sprint: sprintToggle ? sprintLatched : sprintHeld,
        sprintHeld,
        punchHeld: held.has(CODE_PUNCH),
        jumpHeld: held.has(CODE_JUMP),
        descendHeld: held.has(CODE_DESCEND),
        lookBackHeld: held.has(CODE_LOOK_BACK),
        skipHeld: held.has(CODE_GREET),
        hornHeld: held.has(CODE_HORN),
        focusHeld: held.has(RIGHT_MOUSE),
        bothPedals: held.has(CODE_BACK) && (held.has(CODE_FORWARD) || held.has(CODE_JUMP)) ? 1 : 0,
        edges: {
          jump,
          punch,
          consume,
          inventory: inventoryToggle,
          chat,
          chatCommand,
          vehicle,
          forward: forwardTap,
          map,
          phone,
          build,
          buildPrevious,
          buildNext,
          buildRotate,
          buildSmaller,
          buildBigger,
          buildRemove,
          greet,
          tease,
          slowTime,
          swapSeat,
        },
        slot,
      };
    },

    dispose(): void {
      node.removeEventListener('contextmenu', onContextMenu as EventListener);
      node.removeEventListener('mousedown', onMouseDown as EventListener);
      node.removeEventListener('mouseup', onMouseUp as EventListener);
      node.removeEventListener('keydown', onKeyDown as EventListener);
      node.removeEventListener('keyup', onKeyUp as EventListener);
      window.removeEventListener('blur', onBlur);
      held.clear();
      pressedThisFrame.clear();
    },
  };
}

export {
  CODE_CHAT,
  CODE_CHAT_COMMAND,
  CODE_CONSUME,
  CODE_INVENTORY,
  CODE_JUMP,
  CODE_PUNCH,
  VEHICLE_CODES,
};
