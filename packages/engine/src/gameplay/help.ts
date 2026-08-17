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
 * ## Why grouped lines rather than one alphabetical run
 *
 * It used to print every command on a single wrapped line separated by `·`, because a `\n`
 * assigned through `textContent` collapses to a space. That was a rendering limit, and it has
 * been fixed where it lived — `LINE_STYLE` in `ui/chat.ts` now sets `white-space:pre-wrap` —
 * rather than worked around here.
 *
 * What replaces it is grouped by what the player is trying to do, because that is the question
 * someone opening `/help` actually has. Alphabetical order answers "what is this command
 * called", which you only ask once you already know it exists. Inside a group the order is
 * still alphabetical, so a group is scannable once you are in it.
 *
 * Alignment is deliberately not attempted. The HUD font is proportional, so padding names with
 * spaces to a column produces a ragged edge that looks broken rather than tabular; an em dash
 * between the name and the summary reads straight at any width.
 */

import type { ChatCommand, ChatCommandGroup, ChatReply } from '../ui/chat.js';

export interface HelpCommandOptions {
  /** Every command reachable with a slash, including `/help` itself. */
  readonly commands: () => readonly ChatCommand[];
}

/** Every `usage` in the engine opens with this, and a column of the word "Usage" lists nothing. */
const USAGE_PREFIX = 'Usage: ';

/**
 * The headings, in the order they print.
 *
 * Travel first because being somewhere else is the most common reason to open chat at all,
 * and `chat` last because it is the group you are already in — a player reading `/help` has
 * demonstrably found it.
 */
const GROUPS: readonly (readonly [ChatCommandGroup, string])[] = Object.freeze([
  ['travel', 'Getting around'],
  ['world', 'The world'],
  ['build', 'Building'],
  ['items', 'Items'],
  ['chat', 'Chat'],
] as const);

/** Where a command with no `group` goes. The last heading, so nothing is silently dropped. */
const DEFAULT_GROUP: ChatCommandGroup = 'chat';

/**
 * What the chat line is, for a player who has just found out it exists.
 *
 * Three sentences, and each one is a thing that is not guessable: that plain text is speech
 * heard by everyone in the instance (since Part 06 of the multiplayer-gameplay goal), that
 * `/` is what makes a line a command, and that `//` is the escape for saying something that
 * starts with a slash. None of it is on screen anywhere else.
 */
const PREAMBLE = [
  'Chat — type a message, Enter says it to everyone here, Escape closes.',
  'A line starting with / is a command. Use // to say something that starts with a slash.',
].join('\n');

/**
 * One index entry: the name, an em dash, and the short summary.
 *
 * Falls back to {@link ChatCommand.usage} when a command has no `summary` — an embedder's
 * command written against the old shape still lists something true, which beats listing a bare
 * name that says nothing about what it does.
 */
function indexEntry(command: ChatCommand): string {
  const summary = command.summary ?? stripUsagePrefix(command.usage);
  return `  /${command.name} — ${summary}`;
}

function stripUsagePrefix(usage: string): string {
  return usage.startsWith(USAGE_PREFIX) ? usage.slice(USAGE_PREFIX.length) : usage;
}

/**
 * One command as someone who asked about it needs to read it: the name, then its usage line.
 *
 * Most usage strings already open with `/name`, so prefixing the name unconditionally would
 * print it twice and read as a stutter. Prefixing only when it is missing keeps the guarantee
 * that the name is always on screen, whatever a future command puts in its usage.
 */
function summarise(command: ChatCommand): string {
  const usage = stripUsagePrefix(command.usage);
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

function index(all: readonly ChatCommand[]): string {
  const known = new Set<ChatCommandGroup>(GROUPS.map(([id]) => id));
  const sections: string[] = [];

  for (const [id, title] of GROUPS) {
    // A command naming a group that no longer exists is filed under the default rather than
    // dropped, which is the same rule as naming no group at all.
    const members = all.filter((command) => {
      const group = command.group;
      const resolved = group !== undefined && known.has(group) ? group : DEFAULT_GROUP;
      return resolved === id;
    });
    if (members.length === 0) {
      // An empty heading is a heading that tells the player a category is broken.
      continue;
    }
    sections.push([title, ...members.map(indexEntry)].join('\n'));
  }

  // A blank line between sections, which is the whole reason the headings read as headings.
  return sections.join('\n\n');
}

export function helpCommand(options: HelpCommandOptions): ChatCommand {
  const { commands } = options;
  const usage = 'Usage: /help, or /help <command> for one of them.';

  return {
    name: 'help',
    usage,
    summary: 'This list. /help <command> explains one of them.',
    group: 'chat',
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
        return { tone: 'system', text: `${PREAMBLE}\n\n${index(all)}` };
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
