import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { STILL_INTENT } from '../input/keyboard.js';
import {
  type ChatCommand,
  createChat,
  dispatchChatLine,
  parseChatLine,
  runChatLine,
} from './chat.js';

/** Two commands, so "did you mean" has something to list and lookup has something to miss. */
const echo: ChatCommand = {
  name: 'echo',
  usage: 'Usage: /echo <words>',
  run: (args) => ({ tone: 'system', text: args.join(' ') }),
};

const ping: ChatCommand = {
  name: 'ping',
  usage: 'Usage: /ping',
  run: () => ({ tone: 'system', text: 'pong' }),
};

const COMMANDS: readonly ChatCommand[] = [echo, ping];

describe('parseChatLine', () => {
  it('treats a blank line as nothing at all', () => {
    // Enter on an empty field closes it and leaves no trace. Printing an empty row instead
    // would mean the log fills with blanks every time the player changes their mind.
    expect(parseChatLine('')).toEqual({ kind: 'empty' });
    expect(parseChatLine('   \t ')).toEqual({ kind: 'empty' });
  });

  it('reads an ordinary line as speech, trimmed', () => {
    expect(parseChatLine('  hello sf  ')).toEqual({ kind: 'say', text: 'hello sf' });
  });

  it('reads a leading slash as a command, lower-cased and split on any run of space', () => {
    // Case-folded because `/GameMode` is a thing people type, and the name is an identifier
    // rather than something the player is quoting.
    expect(parseChatLine('/GameMode   creative  ')).toEqual({
      kind: 'command',
      name: 'gamemode',
      args: ['creative'],
    });
  });

  it('keeps a bare slash a command, so the unknown-command error can name it', () => {
    // The alternative is silence: a lone `/` would be spoken aloud as "/", which reads as
    // the command line having ignored the player.
    expect(parseChatLine('/')).toEqual({ kind: 'command', name: '', args: [] });
  });

  it('escapes a leading slash with a second one', () => {
    // Without this there is no way to say a sentence that begins with a slash, and the
    // player's message silently becomes an unknown-command error instead.
    expect(parseChatLine('//gamemode is the command')).toEqual({
      kind: 'say',
      text: '/gamemode is the command',
    });
  });
});

describe('runChatLine', () => {
  it('prints nothing for a blank line', () => {
    expect(runChatLine('   ', COMMANDS)).toEqual([]);
  });

  it('echoes speech back locally', () => {
    // There is no network yet, so a message is one player talking to themselves. When
    // `packages/net` lands this is the seam that changes, and nothing above it does.
    expect(runChatLine('hello', COMMANDS)).toEqual([{ tone: 'say', text: 'hello' }]);
  });

  it('runs a known command with its arguments', () => {
    expect(runChatLine('/echo a b', COMMANDS)).toEqual([{ tone: 'system', text: 'a b' }]);
  });

  it('reports an unknown command readably rather than failing silently', () => {
    // The whole acceptance criterion for a typo: the player gets a line back, in the error
    // colour, naming what they typed and what exists.
    const [reply] = runChatLine('/gamemodee creative', COMMANDS);
    expect(reply?.tone).toBe('error');
    expect(reply?.text).toContain('/gamemodee');
    expect(reply?.text).toContain('/echo, /ping');
  });

  it('does not offer a command list when there are no commands', () => {
    // "Known commands: ." was the first version of this and it read as a bug.
    const [reply] = runChatLine('/anything', []);
    expect(reply?.text).toBe('Unknown command: /anything.');
  });
});

describe('dispatchChatLine', () => {
  it('hands a say line to the handler and suppresses the local echo when it is taken', () => {
    const sent: string[] = [];
    const replies = dispatchChatLine('hello there', COMMANDS, (text) => {
      sent.push(text);
      return true;
    });
    // The relay's own echo prints it back, name attached — a local echo too would double it.
    expect(replies).toEqual([]);
    expect(sent).toEqual(['hello there']);
  });

  it('routes the // escape as speech, slash included', () => {
    const sent: string[] = [];
    dispatchChatLine('//slash opinions', COMMANDS, (text) => {
      sent.push(text);
      return true;
    });
    expect(sent).toEqual(['/slash opinions']);
  });

  it('takes a slash before a word of talk for the key that talks', () => {
    expect(dispatchChatLine('/hey, how are you?', COMMANDS, null)).toEqual([
      { tone: 'say', text: 'hey, how are you?' },
    ]);
  });

  it('still says so when a command is spelled wrong', () => {
    const sent: string[] = [];
    const [reply] = dispatchChatLine('/ehco a', COMMANDS, (text) => {
      sent.push(text);
      return true;
    });
    expect(reply?.tone).toBe('error');
    expect(sent).toEqual([]);
  });

  it('gives a command its name before any word of talk', () => {
    const hey: ChatCommand = {
      name: 'hey',
      usage: 'Usage: /hey',
      run: () => ({ tone: 'system', text: 'ran' }),
    };
    expect(dispatchChatLine('/hey', [hey], null)).toEqual([{ tone: 'system', text: 'ran' }]);
  });

  it('falls back to the local echo when the handler declines, or is absent', () => {
    expect(dispatchChatLine('hello', COMMANDS, () => false)).toEqual([
      { tone: 'say', text: 'hello' },
    ]);
    expect(dispatchChatLine('hello', COMMANDS, null)).toEqual([{ tone: 'say', text: 'hello' }]);
  });

  it('never offers a command or a blank to the handler', () => {
    const sent: string[] = [];
    const take = (text: string): boolean => {
      sent.push(text);
      return true;
    };
    // A `/tp` typed mid-session must never travel; it is not speech.
    expect(dispatchChatLine('/echo a', COMMANDS, take)).toEqual([{ tone: 'system', text: 'a' }]);
    expect(dispatchChatLine('   ', COMMANDS, take)).toEqual([]);
    expect(sent).toEqual([]);
  });
});

/**
 * The slice of the DOM `createChat` actually touches.
 *
 * Enumerated by hand rather than proxied. vitest runs `environment: 'node'`, so something has
 * to stand in for the document — but a stub that answers everything would hide the day chat
 * starts reaching for something new, which is exactly when a test like this should fail.
 */
interface FakeNode {
  readonly handlers: Map<string, (event: unknown) => void>;
  readonly children: FakeNode[];
  readonly style: { cssText: string; display: string };
  value: string;
  textContent: string;
  append: (...nodes: FakeNode[]) => void;
  remove: () => void;
  focus: () => void;
  blur: () => void;
  setSelectionRange: (start: number, end: number) => void;
  setAttribute: (name: string, value: string) => void;
  addEventListener: (type: string, handler: (event: unknown) => void) => void;
  removeEventListener: (type: string) => void;
}

function fakeNode(): FakeNode {
  const node: FakeNode = {
    handlers: new Map<string, (event: unknown) => void>(),
    children: [],
    style: { cssText: '', display: '' },
    value: '',
    textContent: '',
    append: (...nodes: FakeNode[]): void => {
      node.children.push(...nodes);
    },
    remove: (): void => undefined,
    focus: (): void => undefined,
    blur: (): void => undefined,
    setSelectionRange: (): void => undefined,
    setAttribute: (): void => undefined,
    addEventListener: (type: string, handler: (event: unknown) => void): void => {
      node.handlers.set(type, handler);
    },
    removeEventListener: (type: string): void => {
      node.handlers.delete(type);
    },
  };
  return node;
}

describe('createChat', () => {
  let created: FakeNode[];
  let mount: FakeNode;

  beforeEach(() => {
    created = [];
    mount = fakeNode();
    vi.stubGlobal('document', {
      createElement: (): FakeNode => {
        const node = fakeNode();
        created.push(node);
        return node;
      },
      // Non-null, so chat records that opening the field is what released the lock and that
      // it therefore owes one back on the way out. That debt is what the ordering test needs.
      pointerLockElement: mount,
      exitPointerLock: (): void => undefined,
    });
    vi.stubGlobal('window', {
      document: { documentElement: { toggleAttribute: (): boolean => false } },
      addEventListener: (): void => undefined,
      matchMedia: () => ({ matches: false }),
      setTimeout: (): number => 0,
      clearTimeout: (): void => undefined,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hands the pointer lock back only after the submitted command has run', () => {
    // `/build` swaps the follow camera for the overhead one, and `relock` is the no-op the
    // runtime describes only once the follow camera is disabled. Relocking first asks for a
    // lock that camera still answers for, and `requestPointerLock` resolves asynchronously —
    // so the grant lands inside builder mode, which is designed never to hold one. A browser
    // refuses `setPointerCapture` while a lock is live, and that was a dead right-drag on the
    // overhead camera: the exact bug this ordering exists to prevent.
    const order: string[] = [];
    const build: ChatCommand = {
      name: 'build',
      usage: 'Usage: /build',
      run: () => {
        order.push('command');
        return { tone: 'system', text: 'Builder mode on.' };
      },
    };

    const chat = createChat({
      mount: mount as unknown as HTMLElement,
      keyboard: { setCaptured: (): void => undefined },
      commands: [build],
      relock: (): void => {
        order.push('relock');
      },
    });

    // Root, then log, then the input — the order `createChat` builds them in.
    const field = created[2];
    if (field === undefined) {
      throw new Error('createChat did not build an input field');
    }

    chat.update({ ...STILL_INTENT, edges: { ...STILL_INTENT.edges, chatCommand: true } });
    expect(chat.open).toBe(true);

    field.value = '/build';
    const keydown = field.handlers.get('keydown');
    if (keydown === undefined) {
      throw new Error('the field registered no keydown listener');
    }
    keydown({
      code: 'Enter',
      preventDefault: (): void => undefined,
      stopPropagation: (): void => undefined,
    });

    expect(order).toEqual(['command', 'relock']);
    expect(chat.open).toBe(false);
    chat.dispose();
  });
});
