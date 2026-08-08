import { PACKAGE_INFO as ENGINE } from '@grandfun/engine';
import { PACKAGE_INFO as GAME } from '@grandfun/game';
import { CONTRACT_VERSION, SF_LOCAL_ORIGIN, TILE_SIZE_M } from '@grandfun/shared';

/**
 * The GrandFun client shell.
 *
 * This is a wiring check, not a game. It exists so that `pnpm build` produces a real
 * production bundle from the real workspace graph — app → game → engine → shared — which
 * is what makes the 8 MB budget gate in CI meaningful from the first commit.
 *
 * There is deliberately no scene, no renderer, no camera and no input handling here.
 * The first thing GrandEngine ships is the F3 debug overlay; see CLAUDE.md.
 */

const rows: readonly (readonly [string, string])[] = [
  ['contract', CONTRACT_VERSION],
  ['engine', ENGINE.role],
  ['game', GAME.role],
  [
    'frame',
    `local ENU, metres, origin ${SF_LOCAL_ORIGIN.latitudeDeg}, ${SF_LOCAL_ORIGIN.longitudeDeg}`,
  ],
  ['tile', `${TILE_SIZE_M} m grid`],
];

const app = document.querySelector('#app');
if (app === null) {
  throw new Error('Client shell could not find #app.');
}

const card = document.createElement('div');
card.className = 'card';

const heading = document.createElement('h1');
heading.textContent = 'GrandFun — scaffold';
card.append(heading);

const table = document.createElement('table');
for (const [label, value] of rows) {
  const row = document.createElement('tr');
  const key = document.createElement('td');
  key.textContent = label;
  const detail = document.createElement('td');
  detail.textContent = value;
  row.append(key, detail);
  table.append(row);
}
card.append(table);

const note = document.createElement('p');
note.textContent =
  'No scene, renderer, physics, network, or game logic yet. Contracts only. See docs/ARCHITECTURE.md.';
card.append(note);

app.append(card);
