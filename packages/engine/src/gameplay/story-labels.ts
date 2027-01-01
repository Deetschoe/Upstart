/**
 * What the story calls each control.
 *
 * Every line in `story-script.ts` names an action in braces, `{punch}`, never a key. The name
 * is swapped for the printed one at the last moment, on screen, because the player can pick up
 * the controller halfway through a sentence and the sentence has to keep up.
 */

/** Actions the script may name. */
export const STORY_ACTIONS = Object.freeze([
  'move',
  'jump',
  'use',
  'inventory',
  'section',
  'vehicle',
  'interact',
  'punch',
  'sprint',
  'slotPrevious',
  'slotNext',
  'place',
  'buildPrevious',
  'buildNext',
  'turn',
  'remove',
  'map',
  'accelerate',
  'brake',
  'boost',
  'handbrake',
  'message',
  'slots',
  'pause',
] as const);

export type StoryAction = (typeof STORY_ACTIONS)[number];

export type StoryLabels = Readonly<Record<StoryAction, string>>;

export const KEYBOARD_STORY_LABELS: StoryLabels = Object.freeze({
  move: 'W A S D',
  jump: 'Space',
  use: 'E',
  inventory: 'Tab',
  section: 'Q',
  vehicle: 'E',
  interact: 'E',
  punch: 'Q',
  sprint: 'Shift',
  slotPrevious: '1',
  slotNext: '7',
  place: 'B',
  buildPrevious: '[',
  buildNext: ']',
  turn: 'R',
  remove: 'X',
  map: 'M',
  accelerate: 'W',
  brake: 'S',
  boost: 'Space',
  handbrake: 'Shift',
  message: 'Enter',
  slots: '1 to 7',
  pause: 'Escape',
});

/** The part of the gamepad's label table the story reads. `PadLabels` satisfies it. */
export interface StoryPadLabels {
  readonly south: string;
  readonly east: string;
  readonly west: string;
  readonly north: string;
  readonly leftShoulder: string;
  readonly rightShoulder: string;
  readonly leftTrigger: string;
  readonly leftStickPress: string;
  readonly rightTrigger: string;
  readonly create: string;
  readonly options: string;
  readonly leftStick: string;
  readonly rightStickPress: string;
  readonly dpadUp: string;
  readonly dpadDown: string;
  readonly dpadLeft: string;
  readonly dpadRight: string;
}

export function padStoryLabels(pad: StoryPadLabels): StoryLabels {
  return Object.freeze({
    move: pad.leftStick,
    jump: pad.south,
    use: pad.west,
    inventory: pad.east,
    section: pad.rightShoulder,
    vehicle: pad.north,
    interact: pad.north,
    punch: pad.rightTrigger,
    sprint: pad.leftStickPress,
    slotPrevious: pad.leftShoulder,
    slotNext: pad.rightShoulder,
    place: pad.dpadUp,
    buildPrevious: pad.dpadLeft,
    buildNext: pad.dpadRight,
    turn: pad.dpadDown,
    remove: pad.rightStickPress,
    map: pad.create,
    accelerate: pad.rightTrigger,
    brake: pad.leftTrigger,
    boost: pad.east,
    handbrake: pad.south,
    message: pad.rightStickPress,
    slots: `${pad.leftShoulder} or ${pad.rightShoulder}`,
    pause: pad.options,
  });
}

/** The buttons on the glass, see `ui/touch-labels.ts`. Most have a name of their own there. */
export const TOUCH_STORY_LABELS: StoryLabels = Object.freeze({
  move: 'touch:stick',
  jump: 'touch:jump',
  use: 'touch:item',
  inventory: 'touch:bag',
  section: 'touch:',
  vehicle: 'touch:use',
  interact: 'touch:use',
  punch: 'touch:hit',
  sprint: 'touch:stick',
  slotPrevious: 'touch:',
  slotNext: 'touch:',
  place: 'touch:build',
  buildPrevious: 'touch:buildPrevious',
  buildNext: 'touch:buildNext',
  turn: 'touch:buildRotate',
  remove: 'touch:buildRemove',
  map: 'touch:map',
  accelerate: 'touch:gas',
  brake: 'touch:brake',
  boost: 'touch:boost',
  handbrake: 'touch:handbrake',
  message: 'touch:',
  slots: 'touch:',
  pause: 'touch:pause',
});

const TOKEN = /\{(\w+)\}/g;

function isAction(name: string): name is StoryAction {
  return (STORY_ACTIONS as readonly string[]).includes(name);
}

export interface TextPart {
  readonly text: string;
  /** True for the name of a control, which the card draws as a key cap. */
  readonly key: boolean;
}

/** Splits a script line into prose and control names. An unknown token is left as written. */
export function storyTextParts(text: string, labels: StoryLabels): readonly TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(TOKEN)) {
    const name = match[1] ?? '';
    if (!isAction(name)) {
      continue;
    }
    if (match.index > from) {
      parts.push({ text: text.slice(from, match.index), key: false });
    }
    parts.push({ text: labels[name], key: true });
    from = match.index + match[0].length;
  }
  if (from < text.length) {
    parts.push({ text: text.slice(from), key: false });
  }
  return parts;
}

export function fillStoryText(text: string, labels: StoryLabels): string {
  return storyTextParts(text, labels)
    .map((part) => part.text)
    .join('');
}

/** Names of every token in `text`, known or not. The tests use it to catch a typo. */
export function tokensIn(text: string): readonly string[] {
  return [...text.matchAll(TOKEN)].map((match) => match[1] ?? '');
}
