/**
 * Runs each facade box through Meshy retexture (original UVs preserved, no PBR) and
 * downloads the textured GLB to content/models/facade-raw/<slug>.glb.
 *
 * Usage: node scripts/facades/retexture.mjs <slug...> | --all    (resumable: skips
 * slugs whose raw output exists). Costs credits; every task is ledgered.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { download, meshyFetch, pollTask, withLedger } from '../meshy/api.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const SRC_DIR = join(ROOT, 'content', 'models', 'facade-src');
const OUT_DIR = join(ROOT, 'content', 'models', 'facade-raw');
const briefs = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'stonemill-block', 'facade-briefs.json'), 'utf8'),
);

const RETEX = '/openapi/v1/retexture';

async function retextureOne(brief) {
  const dest = join(OUT_DIR, `${brief.slug}.glb`);
  if (existsSync(dest)) {
    console.log(`skip ${brief.slug} (exists)`);
    return;
  }
  const glb = readFileSync(join(SRC_DIR, `${brief.slug}.glb`));
  const dataUri = `data:model/gltf-binary;base64,${glb.toString('base64')}`;
  await withLedger('retexture', brief.slug, brief.prompt, async () => {
    const { result: taskId } = await meshyFetch(RETEX, {
      method: 'POST',
      body: JSON.stringify({
        model_url: dataUri,
        text_style_prompt: brief.prompt,
        enable_original_uv: true,
        enable_pbr: false,
      }),
    });
    const task = await pollTask(RETEX, taskId, { label: brief.slug });
    const url = task.model_urls?.glb;
    if (!url) throw new Error(`no glb on retexture task: ${JSON.stringify(task).slice(0, 400)}`);
    const bytes = await download(url, dest);
    console.log(`wrote ${dest} (${(bytes / 1024).toFixed(0)} KB)`);
    return { taskId, output: { glb: url } };
  });
}

const args = process.argv.slice(2);
const slugs = args.includes('--all') ? briefs.map((b) => b.slug) : args;
if (slugs.length === 0) {
  console.error('usage: node scripts/facades/retexture.mjs <slug...> | --all');
  process.exit(1);
}
let failures = 0;
// Three at a time, like the prop batch.
let next = 0;
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (next < slugs.length) {
      const slug = slugs[next++];
      const brief = briefs.find((b) => b.slug === slug);
      if (!brief) {
        console.error(`no brief for ${slug}`);
        failures += 1;
        continue;
      }
      try {
        await retextureOne(brief);
      } catch (err) {
        failures += 1;
        console.error(`${slug}: ${String(err).slice(0, 300)}`);
      }
    }
  }),
);
process.exit(failures ? 1 : 0);
