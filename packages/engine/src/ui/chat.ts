/**
 * The chat line — a text field the player opens with `T`, and the command surface behind it.
 *
 * DOM, like `hud/hud.ts` and for the same reason: a canvas text field would cost draw calls
 * against a hard budget, and would mean hand-rolling a caret, selection, clipboard and IME
 * that the browser already ships. It mounts *inside* the HUD's column rather than beside it,
 * so the log grows upward off the top of the health bar instead of overlapping it.
 *
 * ## Why a command line before a gamemode key
 *
 * `/gamemode` could have been a keybind. A command line was built first because the second
 * command is then free: `/tp`, `/time` and `/give` cost a line of code each and no key, and
 * the keyboard has eight bindings left before it runs out of comfortable ones.
 *
 * ## The three key problems, and what solves them
 *
 * 1. **Typing must not drive the character.** `keyboard.setCaptured(true)` handles it: while
 *    captured, movement reads as still and every edge is suppressed. Nothing here re-reads
 *    the keyboard — there is exactly one window-level key listener in the engine and it is
 *    in `input/keyboard.ts`.
 * 2. **The window listener must not see what is typed.** It is not enough to be captured.
 *    That listener calls `preventDefault()` on `Space` (so the page does not scroll), and
 *    `preventDefault` cancels the default action from anywhere on the propagation path — so
 *    with the event allowed to bubble you could not type a space. It also reads `KeyT` as
 *    "toggle chat", which would eat the first `t` of every message. Hence
 *    `stopPropagation()` on the field's own keydown: the events never leave the field. This
 *    is a listener on one input element, not a second global one.
 * 3. **`T` cannot be the close key while the field has focus.** The brief asks for `T` or
 *    `Escape` to close, and `Escape` does. `T` cannot, for the reason above: it is a letter,
 *    and "the" would come out as "he". So `T` closes the field only when the field has
 *    somehow lost focus without a blur — the recovery path `input/keyboard.ts` describes
 *    when it lets `chat` through while captured. Losing focus normally closes chat outright,
 *    which is the belt to that braces: there is no state in which the player is captured,
 *    not typing, and unable to move.
 */

import { uiSound } from '../audio/ui-sound.js';
import { touchMode } from '../input/touch-mode.js';
import type { Keyboard, MoveIntent } from '../input/keyboard.js';
import { pointerHolder, releasePointer } from '../input/pointer-lock.js';
import { BRIDGE, INK, PAPER, paperVeil, PARK } from './paper.js';

/** How a printed line reads: what the player said, what the game answered, what went wrong. */
export type ChatTone = 'say' | 'system' | 'error';

export interface ChatReply {
  readonly tone: ChatTone;
  readonly text: string;
}

/**
 * Which heading a command files under in `/help`.
 *
 * A player looking for a command knows what they are trying to *do* — get somewhere, put
 * something down — and not which module it was written in. One flat alphabetical list makes
 * them read all of it to find out whether the thing they want exists at all.
 *
 * Optional, and the default is the last group, so a command that omits it is still listed.
 * A command missing from `/help` is a command the player will never find; a command under a
 * slightly wrong heading is one they find a second later.
 */
export type ChatCommandGroup = 'travel' | 'world' | 'build' | 'items' | 'chat';

export interface ChatCommand {
  /** Lower-case, without the leading slash. */
  readonly name: string;
  /**
   * One line, printed back when the command is called with arguments it cannot use, and by
   * `/help <name>`. This is the long form: it may spell out argument grammar and what the
   * command leaves behind, because it is only read by someone who asked about this command.
   */
  readonly usage: string;
  /**
   * One short clause for the `/help` index — what the command does, no arguments, no keys.
   *
   * Separate from {@link usage} because the two are read in opposite situations. An index is
   * scanned, so every entry must fit a line and say only what distinguishes it from its
   * neighbours; an error message is read closely by someone who already got it wrong. Folding
   * them together gave an index that explained which key eats food, which is not what anyone
   * scanning a list of commands is looking for.
   */
  readonly summary?: string;
  /** Defaults to the last group in `/help`. */
  readonly group?: ChatCommandGroup;
  run(args: readonly string[]): ChatReply;
}

/** What a submitted line turned out to be. */
export type ChatEntry =
  | { readonly kind: 'empty' }
  | { readonly kind: 'say'; readonly text: string }
  | { readonly kind: 'command'; readonly name: string; readonly args: readonly string[] };

export interface ChatOptions {
  /** Where the field mounts. In the runtime this is `hud.chatMount`. */
  readonly mount: HTMLElement;
  /**
   * Only `setCaptured` is used. Narrowed rather than taking the whole keyboard so that the
   * dependency is legible: chat takes the movement keys away and gives them back, and does
   * not otherwise read input.
   */
  readonly keyboard: Pick<Keyboard, 'setCaptured'>;
  /** Commands reachable with a leading slash. Defaults to none. */
  readonly commands?: readonly ChatCommand[];
  /**
   * Gives the mouse back to the camera when the field is closed on purpose.
   *
   * Opening chat releases the pointer lock, and for years of this game's life nothing took it
   * back: you finished typing, and the camera stayed dead until you remembered to click the
   * canvas. That is a full stop in the middle of playing, and it is worse for being invisible
   * — nothing on screen says the game is waiting for a click.
   *
   * Only `Enter` and `Escape` call it, and only if chat is what released the lock in the first
   * place. Both are keystrokes, which is what a browser wants behind a lock request; a blur is
   * not, and re-grabbing on one would mean clicking the settings panel and losing the cursor
   * to the game on the way there.
   */
  readonly relock?: () => void;
}

/**
 * Takes a say line for delivery elsewhere — the shell's socket, in practice. Returns
 * whether it was taken: `true` suppresses the local echo (the relay's own echo will print
 * it back, name attached, in the instance's order), `false` falls back to the offline
 * behaviour of echoing locally. Commands never reach a handler; they are not speech.
 */
export type SayHandler = (text: string) => boolean;

export interface Chat {
  readonly open: boolean;
  /**
   * Opens the field at once, from inside the tap that asked for it. A phone shows its keyboard
   * for nothing else, and by the next frame that tap is over.
   */
  openNow(initial?: string): void;
  /**
   * Installs (or, with `null`, removes) the {@link SayHandler}. A setter rather than a
   * construction option because the network comes and goes across one chat's lifetime:
   * the shell installs it on every (re)join and clears it when the connection drops.
   */
  setSayHandler(handler: SayHandler | null): void;
  /**
   * Prints a line nobody typed.
   *
   * {@link ChatCommand.run} is synchronous and answers in one line, which is right for every
   * command that finishes inside the frame it was called in. `/sf` does not: it starts an
   * 84 MB download and has nothing to report for several seconds. Its progress and its
   * failures arrive here instead, which is also the only place they *can* arrive — a
   * command that printed by itself would need a second log to print into.
   */
  print(reply: ChatReply): void;
  /** Called once per frame from the runtime's loop. */
  update(intent: MoveIntent): void;
  dispose(): void;
}

/**
 * Lines kept on screen. Eight is about what fits above the HUD on a laptop before the log
 * starts covering the middle of the screen, which is where the game is.
 */
const MAX_LOG_LINES = 8;

/**
 * How long the log lingers after the field closes.
 *
 * It cannot vanish with the field: the reply to `/gamemode creative` is printed by the same
 * submit that closes it, so a log tied to `open` would show the answer for zero frames.
 */
const LOG_LINGER_MS = 6000;

/** Long enough for a sentence, short enough that one line cannot paper over the viewport. */
const MAX_MESSAGE_CHARS = 140;

const TONE_COLOUR: Readonly<Record<ChatTone, string>> = Object.freeze({
  say: INK,
  system: PARK,
  error: BRIDGE,
});

/**
 * Splits a submitted line into what it means.
 *
 * Pure, and separate from every DOM concern above, because this is the part with rules in
 * it — see `character/combat.ts` for the same split.
 */
export function parseChatLine(raw: string): ChatEntry {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { kind: 'empty' };
  }
  // `//` is the escape, and it exists because the alternative is a player who can never type
  // a message beginning with a slash. One leading slash is dropped and the rest is speech.
  if (trimmed.startsWith('//')) {
    return { kind: 'say', text: trimmed.slice(1) };
  }
  if (!trimmed.startsWith('/')) {
    return { kind: 'say', text: trimmed };
  }
  const words = trimmed.slice(1).split(/\s+/u);
  const [name = '', ...args] = words;
  return { kind: 'command', name: name.toLowerCase(), args };
}

/**
 * Resolves a submitted line to the lines that should be printed back. Also pure: the whole
 * command surface can be exercised without a canvas, a GPU or a DOM.
 *
 * @returns Empty for a blank line — pressing Enter on nothing should close the field and
 * leave no trace, not print an empty row.
 */
export function runChatLine(raw: string, commands: readonly ChatCommand[]): readonly ChatReply[] {
  const entry = parseChatLine(raw);
  if (entry.kind === 'empty') {
    return [];
  }
  if (entry.kind === 'say') {
    // Echoed locally and nowhere else. There is no network and no player name yet —
    // `packages/net` is a different owner — so this is one player talking to themselves.
    return [{ tone: 'say', text: entry.text }];
  }
  const command = commands.find((candidate) => candidate.name === entry.name);
  if (command === undefined) {
    // Naming the alternatives, because an unknown command is nearly always a spelling
    // mistake and a bare "unknown command" makes the player guess twice.
    const known = commands.map((candidate) => `/${candidate.name}`).join(', ');
    const suffix = known.length === 0 ? '' : ` Known commands: ${known}.`;
    return [{ tone: 'error', text: `Unknown command: /${entry.name}.${suffix}` }];
  }
  return [command.run(entry.args)];
}

const SPOKEN_WORDS: ReadonlySet<string> = new Set(
  (
    'hey heyy hi hii hello hola yo sup howdy heya wassup whats what who where when why how is are ' +
    'can do you i im bye thanks thank thx please sorry nice cool lol haha ok okay yes yeah no nope ' +
    'good great wow excuse'
  ).split(' '),
);

/**
 * `/hey, how are you` is somebody talking who took the slash for the key that talks, which it is.
 * The word after it has to be one nobody would name a command, or a spelling mistake in one would
 * be said out loud.
 */
function withoutStraySlash(raw: string, commands: readonly ChatCommand[]): string {
  const entry = parseChatLine(raw);
  if (entry.kind !== 'command' || commands.some(({ name }) => name === entry.name)) return raw;
  const word = entry.name.replace(/[^a-z]/gu, '');
  return SPOKEN_WORDS.has(word) ? raw.trim().slice(1) : raw;
}

/**
 * {@link runChatLine}, with the network offered first: a say line goes to the handler,
 * and only an untaken one (offline, or no handler installed) falls back to the local
 * echo. Commands and blanks are untouched — a `/tp` typed mid-session must never travel.
 * Pure like its two halves, so the routing rule is testable without a DOM.
 */
export function dispatchChatLine(
  line: string,
  commands: readonly ChatCommand[],
  sayHandler: SayHandler | null,
): readonly ChatReply[] {
  const raw = withoutStraySlash(line, commands);
  const entry = parseChatLine(raw);
  if (entry.kind === 'say' && sayHandler !== null && sayHandler(entry.text)) {
    return [];
  }
  return runChatLine(raw, commands);
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

const ROOT_STYLE = [
  'display:flex',
  'flex-direction:column',
  'gap:6px',
  'align-items:flex-start',
  'max-width:min(560px,60vw)',
].join(';');

const LOG_STYLE = [
  'display:none',
  'flex-direction:column',
  'gap:2px',
  'align-items:flex-start',
  'max-width:100%',
].join(';');

/**
 * `pre-wrap` rather than the default: a reply may be more than one line.
 *
 * It was one line per reply for as long as `/help` printed one, and `/help` printed one
 * because a `\n` assigned through `textContent` collapses to a space without this. That is a
 * rendering limit masquerading as a design constraint, and it produced a help screen that ran
 * every command in the game together into a single wrapped paragraph. `pre-wrap` keeps the
 * newlines and the leading spaces while still wrapping anything too wide for the log, so a
 * one-line reply renders exactly as it did before.
 */
const LINE_STYLE = [
  'padding:3px 9px',
  'border-radius:5px',
  'text-shadow:none',
  `background:${paperVeil(0.9)}`,
  'max-width:100%',
  'overflow-wrap:anywhere',
  'white-space:pre-wrap',
].join(';');

/**
 * `font:inherit` is not decoration: a form control does not inherit the page font, so
 * without it the field renders in the browser's default and looks like a bug report rather
 * than part of the game. `pointer-events:auto` re-enables clicks the HUD root turned off,
 * and `user-select:text` re-enables the selection it disabled.
 */
const FIELD_STYLE = [
  'display:none',
  'box-sizing:border-box',
  'width:min(520px,60vw)',
  'padding:7px 10px',
  'border:none',
  'border-radius:6px',
  'outline:none',
  `background:${PAPER}`,
  `box-shadow:0 0 0 1.5px ${INK}`,
  `color:${INK}`,
  `caret-color:${BRIDGE}`,
  'font:inherit',
  'pointer-events:auto',
  'user-select:text',
].join(';');

export function createChat(options: ChatOptions): Chat {
  const { mount, keyboard, commands = [], relock } = options;

  const root = element('div', ROOT_STYLE);
  const log = element('div', LOG_STYLE);
  log.className = 'gf-log';
  const field = element('input', FIELD_STYLE);
  field.className = 'gf-say';
  field.type = 'text';
  field.maxLength = MAX_MESSAGE_CHARS;
  field.spellcheck = false;
  field.autocomplete = 'off';
  field.enterKeyHint = 'send';
  field.setAttribute('aria-label', 'Chat');
  root.append(log, field);
  mount.append(root);

  const lines: HTMLDivElement[] = [];
  let open = false;
  let hideHandle: number | null = null;
  /** Whether opening the field is what released the pointer lock, and so owes it back. */
  let heldLock = false;
  /** Where say lines go while the shell has a socket. See {@link Chat.setSayHandler}. */
  let sayHandler: SayHandler | null = null;

  const cancelHide = (): void => {
    if (hideHandle !== null) {
      window.clearTimeout(hideHandle);
      hideHandle = null;
    }
  };

  const showLog = (): void => {
    cancelHide();
    log.style.display = lines.length === 0 ? 'none' : 'flex';
  };

  const fadeLog = (): void => {
    cancelHide();
    hideHandle = window.setTimeout(() => {
      hideHandle = null;
      log.style.display = 'none';
    }, LOG_LINGER_MS);
  };

  const push = (reply: ChatReply): void => {
    const node = element('div', `${LINE_STYLE};color:${TONE_COLOUR[reply.tone]}`);
    node.textContent = reply.text;
    lines.push(node);
    log.append(node);
    while (lines.length > MAX_LOG_LINES) {
      lines.shift()?.remove();
    }
    showLog();
    if (!open) {
      fadeLog();
    }
  };

  /** @param initial What the field starts with — `'/'` when `/` was the key that opened it. */
  const openField = (initial = ''): void => {
    if (open) {
      return;
    }
    open = true;
    uiSound.play('chatOpen');
    keyboard.setCaptured(true);
    // The mouse comes back to the player. The follow camera holds pointer lock, and a locked
    // pointer means every twitch while typing swings the camera — and no way to click into
    // the field at all. Releasing it also means the next canvas click re-locks and closes
    // chat, which is the gesture that already means "back to the game".
    heldLock = pointerHolder() !== null;
    releasePointer();
    field.value = initial;
    field.placeholder = touchMode().active ? 'Say something' : 'Say something and press Enter';
    field.style.display = 'block';
    field.focus();
    // After `focus`, which some browsers use to select the whole value — a `/` that arrives
    // selected is a `/` the next keystroke replaces.
    field.setSelectionRange(initial.length, initial.length);
    showLog();
  };

  const closeField = (): void => {
    if (!open) {
      return;
    }
    // Cleared first, because `blur()` below re-enters through `onBlur` and this flag is what
    // stops it recursing.
    open = false;
    heldLock = false;
    field.value = '';
    field.style.display = 'none';
    field.blur();
    keyboard.setCaptured(false);
    fadeLog();
  };

  /**
   * Closes the field from a keystroke, and hands the mouse back on the way out.
   *
   * Called from the field's own `keydown`, which is the user gesture the lock request needs;
   * from anywhere else the browser refuses and the player is back to clicking.
   */
  const dismiss = (): void => {
    const owed = heldLock;
    closeField();
    if (owed) {
      relock?.();
    }
  };

  const submit = (): void => {
    const raw = field.value;
    // Closed before the replies are printed, so `push` sees a shut field and starts the
    // linger timer on the answer it is printing.
    //
    // Closing and relocking are split — which is why this is not `dismiss()` — because the
    // lock has to be handed back *after* the command has run. A command can change which
    // camera owns the mouse, and `/build` is the one that does. `relock` is only the no-op the
    // runtime describes once the follow camera is disabled; run first, it asks for a lock that
    // camera still answers for. `requestPointerLock` resolves asynchronously, so that grant
    // lands after builder mode is already up, by which point `setEnabled(false)` has looked
    // for a lock that was not yet held and found nothing to release. Builder mode then runs
    // holding a pointer lock it is designed never to hold, and a browser refuses
    // `setPointerCapture` while one is live — a dead right-drag on the overhead camera.
    const owed = heldLock;
    closeField();
    for (const reply of dispatchChatLine(raw, commands, sayHandler)) {
      push(reply);
    }
    if (owed) {
      relock?.();
    }
  };

  const onFieldKeyDown = (event: KeyboardEvent): void => {
    // Point 2 of the header comment. Every key typed into the field dies here.
    event.stopPropagation();
    // A keyboard on the glass has names for its keys and no codes.
    if (event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter') {
      event.preventDefault();
      submit();
      return;
    }
    if (event.code === 'Escape') {
      // Prevented because some browsers revert an input's value on Escape, which would fight
      // the clear in `closeField` for one frame of visible flicker.
      event.preventDefault();
      dismiss();
    }
  };

  const onFieldBlur = (): void => {
    // Any loss of focus gives the keys back. The cost is a half-typed message lost to an
    // alt-tab; the alternative is a player captured, not typing, and unable to move, with
    // nothing on screen saying why. That trade is not close.
    closeField();
  };

  field.addEventListener('keydown', onFieldKeyDown);
  field.addEventListener('blur', onFieldBlur);

  return {
    get open(): boolean {
      return open;
    },

    openNow: openField,

    setSayHandler(handler: SayHandler | null): void {
      sayHandler = handler;
    },

    print(reply: ChatReply): void {
      push(reply);
    },

    update(intent: MoveIntent): void {
      if (intent.edges.chatCommand) {
        // Opens with the slash typed, and does nothing at all if the field is already up —
        // `openField` returns early, and the keyboard never raises this edge while captured,
        // so a `/` inside a sentence stays a character. See `InputEdges.chatCommand`.
        openField('/');
        return;
      }
      if (!intent.edges.chat) {
        return;
      }
      if (open) {
        // Only reachable with the field open and unfocused — see point 3 in the header. With
        // focus, the `T` never gets past `onFieldKeyDown` and types a `t` like any letter.
        closeField();
      } else {
        openField();
      }
    },

    dispose(): void {
      cancelHide();
      field.removeEventListener('keydown', onFieldKeyDown);
      field.removeEventListener('blur', onFieldBlur);
      if (open) {
        // Disposing mid-sentence must not leave the keyboard captured. The runtime is going
        // away, but the keyboard may be disposed after this and would otherwise spend its
        // last frames reporting a player who cannot move.
        open = false;
        keyboard.setCaptured(false);
      }
      root.remove();
    },
  };
}
