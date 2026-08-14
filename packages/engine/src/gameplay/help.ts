/**
 * `/help` — the command surface describing itself.
 *
 * Nothing in this file knows which commands exist. Every word it prints comes off the
 * {@link ChatCommand} objects it is given, so a command added anywhere in the runtime appears
 * in `/help` without anyone remembering to come back here. A hand-written list would be
 * correct on the day it was written and wrong by the second command after it.
 *
 * ## Why a getter rather than an array
 *
 * The runtime builds one array of commands and `/help` is *in* that array, so the finished
 * array does not exist yet at the moment `/help` is constructed. It is handed a function that
 * reads the array later instead: by the time a player types `/help`, the array is complete and
 * lists `/help` along with everything else.
 *
 * ## Why one line rather than one line per command
 *
 * {@link ChatCommand.run} answers with a single {@link ChatReply}, and the log renders a reply
 * by assigning `textContent` to a `div` — a `\n` in there collapses to a space and buys
 * nothing. So the list is one line with `·` between entries, which the log wraps at its own
 * width the same way it wraps a long sentence.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';

export interface HelpCommandOptions {
  /** Every command reachable with a slash, including `/help` itself. */
  readonly commands: () => readonly ChatCommand[];
}

/** Every `usage` in the engine opens with this, and a column of the word "Usage" lists nothing. */
const USAGE_PREFIX = 'Usage: ';

/**
 * One command as a player needs to read it: the name, then whatever its usage line adds.
 *
 * Most usage strings already open with `/name`, so prefixing the name unconditionally would
 * print it twice and read as a stutter. Prefixing only when it is missing keeps the guarantee
 * that the name is always on screen, whatever a future command puts in its usage.
 */
function summarise(command: ChatCommand): string {
  const usage = command.usage.startsWith(USAGE_PREFIX)
    ? command.usage.slice(USAGE_PREFIX.length)
    : command.usage;
  const slashed = `/${command.name}`;
  return usage.startsWith(slashed) ? usage : `${slashed} — ${usage}`;
}

/**
 * Plain code-unit order, not `localeCompare`: command names are lower-case ASCII, and this way
 * the list a player sees does not depend on the locale their browser happens to be in.
 */
function byName(a: ChatCommand, b: ChatCommand): number {
  if (a.name === b.name) {
    return 0;
  }
  return a.name < b.name ? -1 : 1;
}

export function helpCommand(options: HelpCommandOptions): ChatCommand {
  const { commands } = options;
  const usage = 'Usage: /help, or /help <command> for one of them.';

  return {
    name: 'help',
    usage,
    run(args: readonly string[]): ChatReply {
      // Read on every call, not once: that is the whole point of the getter, and it is also
      // what makes `/help` right after a command is registered rather than a frame later.
      // Sorted by name because registration order is an accident of how the runtime is wired,
      // and this list is read as an index.
      const all = [...commands()].sort(byName);
      // Anything past the first word is dropped rather than rejected. Asking for help is not
      // the place to correct someone's punctuation.
      const [first] = args;

      if (first === undefined) {
        if (all.length === 0) {
          return { tone: 'system', text: 'No commands are registered.' };
        }
        return { tone: 'system', text: `Commands: ${all.map(summarise).join(' · ')}` };
      }

      // A player asking about `/tp` types `/tp`, because that is the name they know it by.
      const asked = first.startsWith('/') ? first.slice(1) : first;
      const name = asked.toLowerCase();
      const command = all.find((candidate) => candidate.name === name);
      if (command === undefined) {
        // Naming it back rather than repeating the usage: the mistake is nearly always a
        // spelling, and the list is one keystroke away.
        return { tone: 'error', text: `No such command: /${name}. Try /help for the list.` };
      }
      return { tone: 'system', text: summarise(command) };
    },
  };
}
