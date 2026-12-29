import { describe, expect, it } from 'vitest';
import {
  fillStoryText,
  KEYBOARD_STORY_LABELS,
  padStoryLabels,
  storyTextParts,
} from './story-labels.js';

const PAD = padStoryLabels({
  south: 'Cross',
  east: 'Circle',
  west: 'Square',
  north: 'Triangle',
  leftShoulder: 'L1',
  rightShoulder: 'R1',
  leftTrigger: 'L2',
  leftStickPress: 'L3',
  rightTrigger: 'R2',
  create: 'Create',
  options: 'Options',
  leftStick: 'Left stick',
  rightStickPress: 'R3',
  dpadUp: 'D-pad up',
  dpadDown: 'D-pad down',
  dpadLeft: 'D-pad left',
  dpadRight: 'D-pad right',
});

describe('naming the controls', () => {
  it('says what is printed on whatever the player is holding', () => {
    expect(fillStoryText('Press {punch}, then {use}.', KEYBOARD_STORY_LABELS)).toBe(
      'Press Q, then E.',
    );
    expect(fillStoryText('Press {punch}, then {use}.', PAD)).toBe('Press R2, then Square.');
  });

  it('marks the control names so they can be drawn as keys', () => {
    expect(storyTextParts('{jump} twice', PAD)).toEqual([
      { text: 'Cross', key: true },
      { text: ' twice', key: false },
    ]);
  });

  it('leaves an unknown name as written', () => {
    expect(fillStoryText('a {constructor} b', PAD)).toBe('a {constructor} b');
  });
});
