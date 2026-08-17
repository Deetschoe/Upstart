import { describe, expect, it } from 'vitest';

import type { ChatCommand, ChatCommandGroup, ChatReply } from '../ui/chat.js';
import { helpCommand } from './help.js';

/** A command that does nothing: `/help` only ever reads a command's name, summary and usage. */
function stub(
  name: string,
  usage: string,
  extra: { readonly summary?: string; readonly group?: ChatCommandGroup } = {},
): ChatCommand {
  return {
    name,
    usage,
    ...extra,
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

/** The index without the preamble, which is the part the tests about listing care about. */
function lines(reply: ChatReply): readonly string[] {
  return reply.text.split('\n');
}

describe('helpCommand', () => {
  it('gives every command its own line', () => {
    const { command } = harness(
      stub('tp', 'Usage: /tp <x> <z>', { summary: 'Jump somewhere.', group: 'travel' }),
      stub('build', 'Usage: /build [on|off]', { summary: 'Builder mode.', group: 'build' }),
    );
    const printed = lines(command.run([]));

    expect(printed).toContain('  /tp — Jump somewhere.');
    expect(printed).toContain('  /build — Builder mode.');
  });

  it('groups by what the player is trying to do, not by name', () => {
    const { command } = harness(
      stub('tp', 'Usage: /tp', { summary: 'Jump somewhere.', group: 'travel' }),
      stub('car', 'Usage: /car', { summary: 'Park the car.', group: 'travel' }),
      stub('time', 'Usage: /time', { summary: 'Set the sky.', group: 'world' }),
    );
    const printed = lines(command.run([]));
    const travel = printed.indexOf('Getting around');
    const world = printed.indexOf('The world');

    expect(travel).toBeGreaterThanOrEqual(0);
    expect(world).toBeGreaterThan(travel);
    // Both travel commands sit under their heading, before the next one starts.
    expect(printed.indexOf('  /car — Park the car.')).toBeGreaterThan(travel);
    expect(printed.indexOf('  /tp — Jump somewhere.')).toBeLessThan(world);
  });

  it('sorts inside a group, so a group is scannable once you are in it', () => {
    const { command } = harness(
      stub('tp', 'Usage: /tp', { summary: 'Jump.', group: 'travel' }),
      stub('car', 'Usage: /car', { summary: 'Park.', group: 'travel' }),
      stub('sf', 'Usage: /sf', { summary: 'Fly.', group: 'travel' }),
    );
    const printed = lines(command.run([]));
    const at = (name: string): number => printed.findIndex((line) => line.startsWith(`  /${name}`));

    expect(at('car')).toBeLessThan(at('sf'));
    expect(at('sf')).toBeLessThan(at('tp'));
  });

  it('prints no heading for a group nothing is in', () => {
    const { command } = harness(stub('tp', 'Usage: /tp', { summary: 'Jump.', group: 'travel' }));

    expect(command.run([]).text).not.toContain('Items');
  });

  it('lists a command that named no group rather than dropping it', () => {
    // An embedder's command written before groups existed. Being unlisted means being
    // undiscoverable, which is strictly worse than sitting under an imprecise heading.
    const { command } = harness(stub('save', 'Usage: /save', { summary: 'Write edits.' }));

    expect(command.run([]).text).toContain('/save — Write edits.');
  });

  it('falls back to the usage line when a command carries no summary', () => {
    const { command } = harness(stub('time', 'Usage: /time <hh:mm|now>'));
    const text = command.run([]).text;

    expect(text).toContain('/time <hh:mm|now>');
    expect(text).not.toContain('Usage:');
  });

  it('says what the chat line itself does, which nothing else on screen says', () => {
    const { command } = harness();
    const text = command.run([]).text;

    expect(text).toContain('Enter');
    expect(text).toContain('//');
  });

  it('lists itself, so a player who found it can find the rest', () => {
    const { command } = harness();

    expect(command.run([]).text).toContain('/help');
  });

  it('reflects the list as it is at the moment it is asked, not at construction', () => {
    const { registry, command } = harness();
    expect(command.run([]).text).not.toContain('/trash');

    registry.push(stub('trash', 'Usage: /trash', { summary: 'Drop a bag.', group: 'items' }));

    expect(command.run([]).text).toContain('/trash');
  });

  describe('one command by name', () => {
    function withTp() {
      return harness(
        stub('tp', 'Usage: /tp <x> <z> — local metres.', { summary: 'Jump.', group: 'travel' }),
      );
    }

    it.each([['tp'], ['/tp'], ['TP'], ['/TP']])('answers for %s', (word) => {
      const { command } = withTp();
      const reply = command.run([word]);

      expect(reply.tone).toBe('system');
      // The long form, not the index summary: someone who asked about one command wants the
      // argument grammar the index deliberately leaves out.
      expect(reply.text).toBe('/tp <x> <z> — local metres.');
    });

    it('names a command whose usage does not open with its own name', () => {
      const { command } = harness(stub('gamemode', 'Usage: survival or creative.'));

      expect(command.run(['gamemode']).text).toBe('/gamemode — survival or creative.');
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

  it('says so rather than printing a bare preamble when there are no commands', () => {
    const command = helpCommand({ commands: () => [] });
    const reply = command.run([]);

    expect(reply.tone).toBe('system');
    expect(reply.text).toBe('No commands are registered.');
  });
});
