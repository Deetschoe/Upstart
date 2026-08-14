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
  /** Enter or leave the nearest vehicle. */
  readonly vehicle: boolean;
  /**
   * The `F` binding on its own, without `Space`.
   *
   * Creative mode is why this exists. There, `Space` held is "fly up", so a press of it next
   * to a car must not also seat the player — and the runtime cannot tell the two apart from
   * `vehicle`, which is the union of both keys. It reads this instead while flight is on.
   */
  readonly vehicleAlias: boolean;
  /**
   * The `W` press, as opposed to the `z` axis, which is the hold.
   *
   * Two of them in a row is "go fast" while flying — see `character/flight-boost.ts`. The
   * gesture needs the press and the latch needs the hold, so both have to be reported.
   */
  readonly forward: boolean;
  /** `M`: show or hide the map. */
  readonly map: boolean;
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
   * The builder's fly camera descends on Shift, and descent is a sustained request rather than
   * a mode — a latch there would leave the camera sinking through the city until it was
   * pressed again. So the accessibility toggle applies to the character's sprint, which is the
   * thing it was asked for, and the fly camera reads the raw key.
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
  readonly edges: InputEdges;
  /** Selected inventory slot, 0-based, or `null` if unchanged this frame. */
  readonly slot: number | null;
}

/**
 * Exported so a caller can suppress the character without inventing its own zero intent.
 * The runtime does this in builder mode: the body stays standing while the camera flies,
 * and "standing" has to mean exactly what a captured keyboard means, not something close.
 */
export const STILL_INTENT: MoveIntent = Object.freeze({
  x: 0,
  z: 0,
  sprint: false,
  sprintHeld: false,
  punchHeld: false,
  jumpHeld: false,
  descendHeld: false,
  edges: Object.freeze({
    jump: false,
    punch: false,
    consume: false,
    chat: false,
    chatCommand: false,
    vehicle: false,
    vehicleAlias: false,
    forward: false,
    map: false,
  }),
  slot: null,
});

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
const CODE_CONSUME = 'KeyE';
const CODE_CHAT = 'KeyT';
/**
 * The other way into chat. `Slash` is the physical key, so this is `/` on a US layout and
 * whatever sits in that position elsewhere — the same trade `code` makes everywhere here.
 */
const CODE_CHAT_COMMAND = 'Slash';
const CODE_MAP = 'KeyM';
/**
 * Enter/exit vehicle. `Space` is the binding; `F` stays as an alias for anyone with the
 * muscle memory.
 *
 * **Space also jumps, and the collision is deliberate.** The two actions are never both
 * wanted: standing at a car door, "get in" is the only thing Space can usefully mean, and
 * the jump you get instead is noise. So the keyboard raises *both* edges and the runtime
 * picks — it is the only layer that knows whether a car is in reach, and pushing the
 * decision down here would mean teaching the input module about world geometry.
 */
const CODE_VEHICLE_ALIAS = 'KeyF';
const VEHICLE_CODES = ['Space', CODE_VEHICLE_ALIAS];
const CODE_JUMP = 'Space';
const SPRINT_CODES = ['ShiftLeft', 'ShiftRight'];
const CODE_DESCEND = 'KeyC';
const SLOT_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];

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

  const node = target as EventTarget;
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
      const vehicle = VEHICLE_CODES.some((code) => pressedThisFrame.has(code));
      const vehicleAlias = pressedThisFrame.has(CODE_VEHICLE_ALIAS);
      const forwardTap = pressedThisFrame.has(CODE_FORWARD);
      const map = pressedThisFrame.has(CODE_MAP);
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
        edges: {
          jump,
          punch,
          consume,
          chat,
          chatCommand,
          vehicle,
          vehicleAlias,
          forward: forwardTap,
          map,
        },
        slot,
      };
    },

    dispose(): void {
      node.removeEventListener('keydown', onKeyDown as EventListener);
      node.removeEventListener('keyup', onKeyUp as EventListener);
      window.removeEventListener('blur', onBlur);
      held.clear();
      pressedThisFrame.clear();
    },
  };
}

export { CODE_CHAT, CODE_CHAT_COMMAND, CODE_CONSUME, CODE_JUMP, CODE_PUNCH, VEHICLE_CODES };
