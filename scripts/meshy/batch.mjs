/**
 * Generate the Stonemill-block prop set: spawns generate.mjs per prop, 3 at a time
 * (polite to the API; total wall clock ~4 waves of ~6 min). Skips props whose raw GLB
 * already exists so the batch is resumable.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { RAW_DIR } from './api.mjs';

const STYLE = 'flat stylized color, clean cartoon shading, no text, no lettering';

const PROPS = [
  [
    'bike-rack',
    'inverted U bicycle rack, dark grey steel tube staple rack for sidewalk bike parking, simple game prop',
    1200,
  ],
  [
    'city-bike',
    'city commuter bicycle with step-through frame, fenders, rear rack and kickstand, stylized low poly game prop',
    4000,
  ],
  [
    'street-lamp',
    'tall city street light pole, dark green painted metal, curved arm with teardrop luminaire, san francisco style streetlamp',
    2000,
  ],
  [
    'parking-meter',
    'single space parking meter, grey dome head on a slim steel pole, city sidewalk prop',
    1200,
  ],
  [
    'fire-hydrant',
    'squat cast iron fire hydrant, white painted body with colored bonnet, city sidewalk prop',
    1500,
  ],
  [
    'newspaper-box',
    'sidewalk newspaper vending box, rectangular sheet metal with window door, bright single color',
    1200,
  ],
  [
    'parklet',
    'sidewalk parklet: low wooden deck platform with planter boxes and built-in bench seating, street cafe seating extension',
    5000,
  ],
  [
    'utility-box',
    'sidewalk electrical utility cabinet, olive green painted steel box with vents',
    800,
  ],
  [
    'street-tree',
    'street tree with straight trunk and dense rounded leafy canopy, ficus, stylized low poly game tree',
    3000,
  ],
];

function run(name, prompt, polycount) {
  return new Promise((resolveDone) => {
    const child = spawn(
      'node',
      [
        join(import.meta.dirname, 'generate.mjs'),
        '--name',
        name,
        '--prompt',
        `${prompt}, ${STYLE}`,
        '--texture-prompt',
        STYLE,
        '--polycount',
        String(polycount),
      ],
      { stdio: ['ignore', 'inherit', 'inherit'] },
    );
    child.on('exit', (code) => resolveDone({ name, code }));
  });
}

const queue = PROPS.filter(([name]) => {
  if (existsSync(join(RAW_DIR, `${name}.glb`))) {
    console.log(`skip ${name} (raw exists)`);
    return false;
  }
  return true;
});

const CONCURRENCY = 3;
const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < queue.length) {
      const [name, prompt, polycount] = queue[next++];
      results.push(await run(name, prompt, polycount));
    }
  }),
);
const failed = results.filter((r) => r.code !== 0);
console.log(
  `\nbatch done: ${results.length - failed.length} ok, ${failed.length} failed ${failed.map((f) => f.name).join(', ')}`,
);
process.exit(failed.length ? 1 : 0);
