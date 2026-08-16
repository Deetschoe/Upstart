import { describe, expect, it } from 'vitest';

import { type ChatCommand, dispatchChatLine, parseChatLine, runChatLine } from './chat.js';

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
