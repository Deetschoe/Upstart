/** After a shift: how it went, what it paid, what somebody there had to say, what changed. */

import { el, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { WorkFeedback, WorkJob, WorkResult } from './contract.js';
import { actionButton, openPage } from './page-panel.js';
import { dollarsText } from './screens-style.js';

export interface FeedbackPanelOptions {
  readonly host: WorldHost;
  readonly job: WorkJob;
  readonly result: WorkResult;
  readonly feedback: WorkFeedback;
  readonly onClose: () => void;
}

export function createFeedbackPanel(options: FeedbackPanelOptions): PlacePanel {
  const { host, job, result, feedback, onClose } = options;
  const { mixer, haptics } = host;
  const { detail } = result;
  const body: HTMLElement[] = [
    el('p', '', `${detail.charAt(0).toUpperCase()}${detail.slice(1)}.`),
    el('p', 'gfp-big', dollarsText(feedback.paidDollars)),
  ];
  if (feedback.says !== '') body.push(el('blockquote', '', feedback.says));
  if (feedback.changes.length > 0) {
    const list = el('ul');
    list.append(...feedback.changes.map((change) => el('li', '', change)));
    body.push(list);
  }
  const close = (): void => {
    if (panel.settled) onClose();
  };
  const button = actionButton({ id: 'close', label: 'Done', blocked: null }, true, close);
  const title = result.finished ? job.title : `${job.title}, unfinished`;
  const panel = openPage(host, title, body, [button], close);
  if (feedback.paidDollars > 0 && !mixer.cue('coinsIn')) mixer.play('placeItem', { gain: 0.7 });
  haptics.play(result.finished ? 'objectiveDone' : 'menuConfirm');
  return panel;
}
