/** What is under a freeway. */

import type { Steel } from '../bridge/steel.js';
import type { Span } from './deck.js';

export function* underSpan(_steel: Steel, _span: Span): Generator<void, void, void> {
  yield;
}
