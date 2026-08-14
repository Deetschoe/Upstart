import { describe, expect, it } from 'vitest';

import type { ChatCommand, ChatReply } from '../ui/chat.js';
import { helpCommand } from './help.js';

/** A command that does nothing, because `/help` only ever reads a command's name and usage. */
function stub(name: string, usage: string): ChatCommand {
  return {
    name,
    usage,
    run: (): ChatReply => ({ tone: 'system', text: name }),
  };
}

/** The list `/help` is given is mutable, the way the runtime's is while it is being built. */
function harness(...commands: ChatCommand[]) {
  const registry: ChatCommand[] = [...commands];
  const command = helpCommand({ commands: () => registry });
  registry.push(command);
  return { registry, command };
}

describe('helpCommand', () => {
  it('lists every command, sorted by name', () => {
    const { command } = harness(
      stub('tp', 'Usage: /tp <x> <z>'),
      stub('build', 'Usage: /build [on|off]'),
    );
    const reply = command.run([]);

    expect(reply.tone).toBe('system');
    expect(reply.text).toBe(
      'Commands: /build [on|off] · /help, or /help <command> for one of them. · /tp <x> <z>',
    );
  });

  it('lists itself, so a player who found it can find the rest', () => {
    const { command } = harness();

    expect(command.run([]).text).toContain('/help');
  });

  it('strips the "Usage: " every usage string opens with', () => {
    const { command } = harness(stub('time', 'Usage: /time <hh:mm|now>'));

    expect(command.run([]).text).not.toContain('Usage:');
    expect(command.run([]).text).toContain('/time <hh:mm|now>');
  });

  it('names a command whose usage does not open with its own name', () => {
    const { command } = harness(stub('gamemode', 'Usage: survival or creative.'));

    expect(command.run([]).text).toContain('/gamemode — survival or creative.');
  });

  it('reflects the list as it is at the moment it is asked, not at construction', () => {
    const { registry, command } = harness();
    expect(command.run([]).text).not.toContain('/trash');

    registry.push(stub('trash', 'Usage: /trash'));

    expect(command.run([]).text).toContain('/trash');
  });

  describe('one command by name', () => {
    function withTp() {
      return harness(stub('tp', 'Usage: /tp <x> <z> — local metres.'));
    }

    it.each([['tp'], ['/tp'], ['TP'], ['/TP']])('answers for %s', (word) => {
      const { command } = withTp();
      const reply = command.run([word]);

      expect(reply.tone).toBe('system');
      expect(reply.text).toBe('/tp <x> <z> — local metres.');
    });

    it('ignores anything after the name rather than making a rule out of it', () => {
      const { command } = withTp();

      expect(command.run(['tp', 'please', 'now'])).toEqual(command.run(['tp']));
    });

    it('errors on a name no command answers to, and points at the list', () => {
      const { command } = withTp();
      const reply = command.run(['teleport']);

      expect(reply.tone).toBe('error');
      expect(reply.text).toContain('/teleport');
      expect(reply.text).toContain('/help');
    });
  });

  it('says so rather than printing a dangling "Commands:" when there are none', () => {
    const command = helpCommand({ commands: () => [] });
    const reply = command.run([]);

    expect(reply.tone).toBe('system');
    expect(reply.text).not.toContain('Commands:');
  });
});
