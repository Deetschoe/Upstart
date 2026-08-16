/**
 * Generate one asset via Meshy text-to-3D: preview -> (optional) refine -> download GLB.
 *
 * Usage:
 *   node scripts/meshy/generate.mjs --name sf-trash-can \
 *     --prompt "San Francisco green public trash can..." \
 *     [--polycount 3000] [--no-refine] [--texture-prompt "..."] [--symmetry auto]
 *
 * Raw downloads land in content/models/meshy-raw/<name>.glb (gitignored); run
 * optimize.mjs afterwards to produce the budget-compliant runtime asset.
 */

import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { RAW_DIR, download, meshyFetch, pollTask, withLedger } from './api.mjs';

const { values: args } = parseArgs({
  options: {
    name: { type: 'string' },
    prompt: { type: 'string' },
    'texture-prompt': { type: 'string' },
    polycount: { type: 'string', default: '3000' },
    symmetry: { type: 'string', default: 'auto' },
    'no-refine': { type: 'boolean', default: false },
  },
});

if (!args.name || !args.prompt) {
  console.error('required: --name, --prompt');
  process.exit(1);
}

const T23D = '/openapi/v2/text-to-3d';

const preview = await withLedger('text-to-3d:preview', args.name, args.prompt, async () => {
  const { result: taskId } = await meshyFetch(T23D, {
    method: 'POST',
    body: JSON.stringify({
      mode: 'preview',
      prompt: args.prompt,
      art_style: 'realistic',
      topology: 'triangle',
      target_polycount: Number(args.polycount),
      symmetry_mode: args.symmetry,
      should_remesh: true,
    }),
  });
  const task = await pollTask(T23D, taskId, { label: `${args.name}:preview` });
  return { taskId, output: { previewTaskId: taskId, glb: task.model_urls?.glb } };
});

let finalTask;
if (args['no-refine']) {
  finalTask = await meshyFetch(`${T23D}/${preview.previewTaskId}`);
} else {
  const refined = await withLedger(
    'text-to-3d:refine',
    args.name,
    args['texture-prompt'] ?? '',
    async () => {
      const { result: taskId } = await meshyFetch(T23D, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'refine',
          preview_task_id: preview.previewTaskId,
          enable_pbr: false,
          ...(args['texture-prompt'] ? { texture_prompt: args['texture-prompt'] } : {}),
        }),
      });
      const task = await pollTask(T23D, taskId, { label: `${args.name}:refine` });
      return { taskId, output: { refineTaskId: taskId, glb: task.model_urls?.glb } };
    },
  );
  finalTask = await meshyFetch(`${T23D}/${refined.refineTaskId}`);
}

const glbUrl = finalTask.model_urls?.glb;
if (!glbUrl) throw new Error(`no GLB url on task: ${JSON.stringify(finalTask).slice(0, 500)}`);
const dest = join(RAW_DIR, `${args.name}.glb`);
const bytes = await download(glbUrl, dest);
console.log(`wrote ${dest} (${(bytes / 1024).toFixed(0)} KB)`);
