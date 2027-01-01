/**
 * The line that says what a key would do, as pictures.
 *
 * It is asked for on every frame and is almost always the same as last time, so it travels as one
 * string that can be compared, and is taken apart only when it has changed. In the string a key is
 * `⟦F⟧`, a picture is `⟨door|enter⟩` with what a screen reader says for it, and a gauge is
 * `⟨=60⟩`, a percentage. {@link key}, {@link picture} and {@link gauge} write them.
 */

import { icon, isIconName, type IconName } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import { spoken } from '../ui/paper.js';
import { touchKey } from '../ui/touch-labels.js';

export type PromptPart =
  | { readonly kind: 'key'; readonly name: string }
  | { readonly kind: 'icon'; readonly name: IconName; readonly says: string }
  | { readonly kind: 'gauge'; readonly percent: number }
  | { readonly kind: 'words'; readonly text: string };

export function key(name: string): string {
  return `⟦${name}⟧`;
}

export function picture(name: IconName, says = ''): string {
  return `⟨${name}|${says}⟩`;
}

/** A picture with its words beside it, for a line that has to be read to be understood. */
export function pictured(name: IconName, words: string): string {
  return `${picture(name)}${words}`;
}

/** In twentieths, so that a meter running down is redrawn a few times a second at most. */
export function gauge(share: number): string {
  const percent = Math.round(Math.min(1, Math.max(0, share)) * 20) * 5;
  return `⟨=${String(percent)}⟩`;
}

/** Drawn lit and shaking: it is making that noise at this moment. */
const SOUNDING: ReadonlySet<IconName> = new Set<IconName>(['carHornSounding', 'bellRinging']);

const PART = /⟦([^⟧]+)⟧|⟨=(\d+)⟩|⟨([^|⟩]+)\|([^⟩]*)⟩|([^⟦⟨]+)/gu;

export function promptParts(prompt: string): readonly PromptPart[] {
  const parts: PromptPart[] = [];
  for (const [, name, percent, drawing, says = '', text] of prompt.matchAll(PART)) {
    if (name !== undefined) parts.push({ kind: 'key', name });
    else if (percent !== undefined) parts.push({ kind: 'gauge', percent: Number(percent) });
    else if (drawing !== undefined && isIconName(drawing)) {
      parts.push({ kind: 'icon', name: drawing, says });
    } else if (text !== undefined && text.trim() !== '') {
      parts.push({ kind: 'words', text: text.trim() });
    }
  }
  return parts;
}

/** A button on the glass has no name to read out, only what it does, which comes next. */
function keySpeech(name: string): string {
  const touch = touchKey(name);
  return touch === null ? name : touch.icon === null ? '' : 'Tap';
}

/** The whole of it in words: "Space boost 60%, F get out". */
export function promptSpeech(prompt: string): string {
  let speech = '';
  let isAfterKey = false;
  let hasKey = false;
  for (const part of promptParts(prompt)) {
    const said =
      part.kind === 'key'
        ? keySpeech(part.name)
        : part.kind === 'icon'
          ? part.says
          : part.kind === 'gauge'
            ? `${String(part.percent)}%`
            : part.text;
    if (said === '') continue;
    const isKey = part.kind === 'key';
    // Only a second key starts a new thing: "Hold Create phone" is one.
    if (speech !== '') speech += isKey && hasKey && !isAfterKey ? ', ' : ' ';
    speech += said;
    isAfterKey = isKey;
    hasKey ||= isKey;
  }
  return speech;
}

/** The same as elements: pictures nobody hears, and a sentence nobody sees. */
export function promptNodes(prompt: string): readonly HTMLElement[] {
  let does: string | undefined;
  const nodes = promptParts(prompt).map((part): HTMLElement => {
    const node = partNode(part);
    // What a button does can be pressed as well as the button: it is the larger of the two.
    if (part.kind === 'key') does = node.dataset['do'];
    else if (does !== undefined) node.dataset['do'] = does;
    return node;
  });
  for (const node of nodes) node.setAttribute('aria-hidden', 'true');
  return [...nodes, spoken(promptSpeech(prompt))];
}

function partNode(part: PromptPart): HTMLElement {
  switch (part.kind) {
    case 'key':
      return keyPicture(part.name);
    case 'icon':
      return icon(part.name, 22, SOUNDING.has(part.name) ? 'up-icon up-sounding' : 'up-icon');
    case 'gauge': {
      const track = document.createElement('span');
      track.className = 'up-gauge';
      const fill = document.createElement('i');
      fill.style.transform = `scaleX(${String(part.percent / 100)})`;
      track.append(fill);
      return track;
    }
    case 'words': {
      const words = document.createElement('span');
      words.textContent = part.text;
      return words;
    }
  }
}

/** How the things a button does are said by the layers, and what is drawn for each. */
const VERBS: readonly {
  readonly starts: string;
  readonly icon: IconName;
  readonly says: string;
  /** Shown when nothing follows the verb. */
  readonly alone?: string;
}[] = Object.freeze([
  { starts: 'to enter ', icon: 'door', says: 'enter' },
  { starts: 'to go home', icon: 'rent', says: 'go', alone: 'Home' },
  { starts: 'to go outside', icon: 'leave', says: 'go', alone: 'Outside' },
  { starts: 'to call the elevator', icon: 'lift', says: 'call the', alone: 'Elevator' },
  { starts: 'to talk to ', icon: 'talk', says: 'talk to' },
  { starts: 'to say hello', icon: 'talk', says: 'say', alone: 'Hello' },
  { starts: 'to ask about work', icon: 'work', says: '', alone: 'Ask for work' },
  { starts: 'to start: ', icon: 'work', says: 'start' },
  { starts: 'to hand over ', icon: 'parcel', says: 'hand over' },
  { starts: 'to get in', icon: 'car', says: '', alone: 'Get in' },
  { starts: 'to get on', icon: 'bike', says: '', alone: 'Get on' },
  { starts: 'to ride the bike', icon: 'bike', says: '', alone: 'Ride' },
  { starts: 'to take the bike', icon: 'bike', says: 'take the', alone: 'bike' },
  { starts: 'to take the ', icon: 'car', says: 'take the' },
  { starts: 'to break into the ', icon: 'fist', says: 'break into the' },
  { starts: 'to ring the bell', icon: 'doorBell', says: 'ring the bell', alone: '' },
  { starts: 'to look at the sky', icon: 'eye', says: 'look at the sky', alone: '' },
  { starts: 'to try the door', icon: 'lock', says: 'try the door', alone: '' },
  { starts: 'to pat the dog', icon: 'heart', says: 'pat the dog', alone: '' },
  { starts: 'to give a dollar', icon: 'coin', says: 'give', alone: '$1' },
  { starts: 'to have a slice ', icon: 'slice', says: 'have a slice for' },
  { starts: 'to have a basket ', icon: 'basket', says: 'have a basket for' },
  { starts: 'to lift the lid', icon: 'basket', says: 'lift the lid', alone: '' },
  { starts: 'to eat one', icon: 'heart', says: 'eat one', alone: '' },
  { starts: 'to order', icon: 'drink', says: '', alone: 'Order' },
]);

/** "F" and "to enter Piano By Noon", as a key, a door and a name. */
export function pressTo(keyName: string, verb: string): string {
  const known = VERBS.find(({ starts }) => verb.startsWith(starts));
  if (known === undefined) {
    const words = verb.startsWith('to ') ? verb.slice(3) : verb;
    return `${key(keyName)}${words.charAt(0).toUpperCase()}${words.slice(1)}`;
  }
  const words = known.alone ?? verb.slice(known.starts.length);
  return `${key(keyName)}${picture(known.icon, known.says)}${words}`;
}
