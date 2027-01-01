#!/usr/bin/env node
/**
 * Assembles a deployable copy of the game for a plain static host.
 *
 * `vite build` produces the client only. The baked city, the block's content models, the delta
 * documents and the prepared San Francisco are served by the dev server's middleware or the relay,
 * so a host with neither needs them laid out as files at the same paths.
 *
 * The output is a plain folder with the two files Cloudflare Pages looks for in it: `_headers`, and
 * `404.html`, without which every file that is missing would be answered with the game's own page. It
 * goes to `deploy/`, outside `dist/`, so the 8 MB client budget keeps measuring the client.
 *
 * Only what is listed here is copied. The authoring endpoints (`/api/script`, `/api/texture`)
 * need private keys and have no static form, and nothing under `.env*` is ever read.
 *
 *   pnpm build:static              only the sounds marked `library` in the recipe
 *   pnpm build:static:all-sounds   the ones from kits and loose folders as well
 *   pnpm build:static:own-music    the same as the first, with the chase music in local/wanted-music:
 *                                  only for whoever may publish those tracks
 *   npx wrangler pages deploy deploy/site --project-name playupstart --branch main
 */
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { START, writePhoneCity } from './sf-phone-city.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STATIC = join(ROOT, 'deploy', 'site');
/** The city, and the script that writes each part. The 88 MB original stays at home. */
const SF_FILES = {
  'city.bin': 'optimise-sf.mjs',
  'ground.bin': 'optimise-sf.mjs',
  'furniture.bin': 'sf-furniture.mjs',
};
/** A git-lfs pointer is about 130 bytes; the real files are megabytes. */
const LFS_POINTER_MAX_BYTES = 1024;
/** What Cloudflare Pages takes on the free plan. */
const MOST_FILES = 20_000;
const MOST_BYTES = 25 * 1024 * 1024;

const FOLDERS = [
  ['dist', '.'],
  ['pipeline/out/mission16th/bake', 'bake'],
  ['content/georef', 'content/georef'],
  ['content/sf', 'content/sf'],
  ['content/voice', 'content/voice'],
  ['content/models/block', 'content/models/block'],
  ['content/models/block-facades', 'content/models/block-facades'],
  ['content/models/block-facades-b', 'content/models/block-facades-b'],
  ['content/models/block-facades-c', 'content/models/block-facades-c'],
  ['content/sounds', 'content/sounds'],
  ['content/companies', 'content/companies'],
];

for (const [file, script] of Object.entries(SF_FILES)) {
  const found = await stat(join(ROOT, 'content', 'sf', file)).catch(() => null);
  if (found === null) {
    throw new Error(`content/sf/${file} is missing. Run: node scripts/${script}`);
  }
  if (found.size <= LFS_POINTER_MAX_BYTES) {
    throw new Error(`content/sf/${file} is a git-lfs pointer. Run: git lfs pull`);
  }
}

await rm(STATIC, { recursive: true, force: true });
await mkdir(STATIC, { recursive: true });
/**
 * Sounds that nobody has yet said may be published. The game was built with `VITE_SOUNDS=public`
 * and never asks for them; `audio/public-sounds.test.ts` holds its list against the same recipe.
 */
const hasAllSounds = process.argv.includes('--all-sounds');
const recipe = JSON.parse(await readFile(join(ROOT, 'scripts/sound-pack/recipe.json'), 'utf8'));
const withheld = new Set();
for (const [cue, { takes }] of hasAllSounds ? [] : Object.entries(recipe.cues)) {
  const kebab = cue.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  takes.forEach((take, index) => {
    const [library] = (Array.isArray(take) ? take[0] : take).split(':');
    if (recipe.libraries[library].from === 'library') return;
    withheld.add(join(ROOT, 'content/sounds', `${kebab}-${index + 1}.mp3`));
  });
}
const withheldSounds = withheld.size;
/** Who was considered for the map and why not. The game never asks for it. */
withheld.add(join(ROOT, 'content/companies', 'candidates.json'));
/**
 * Finder leaves `.DS_Store` in the asset folders, which names files that are not published, and
 * the notes beside the assets are for whoever works on them.
 */
const isPublished = (path) =>
  !basename(path).startsWith('.') && !path.endsWith('.md') && !withheld.has(path);
for (const [from, to] of FOLDERS) {
  await cp(join(ROOT, from), join(STATIC, to), { recursive: true, filter: isPublished });
}

const phone = await writePhoneCity(
  await readFile(join(ROOT, 'content', 'sf', 'city.bin')),
  join(STATIC, 'content', 'sf', 'phone'),
);

/** `scripts/sound-pack/music.py` cuts these, and they are out of git. Never copied unless asked for. */
if (process.argv.includes('--own-music')) {
  const music = join(ROOT, 'local', 'wanted-music');
  await cp(music, join(STATIC, 'local', 'wanted-music'), { recursive: true, filter: isPublished });
}

const deltas = join(STATIC, 'api', 'deltas');
await mkdir(deltas, { recursive: true });
const edited = new Set();
for (const file of await readdir(join(ROOT, 'content', 'deltas'))) {
  if (!file.endsWith('.json')) continue;
  const tile = basename(file, '.json');
  await cp(join(ROOT, 'content', 'deltas', file), join(deltas, tile));
  edited.add(tile);
}
// The game asks for every tile's edits. The relay can answer "none"; a folder has to say it.
const tileset = JSON.parse(await readFile(join(STATIC, 'bake', 'tileset.json'), 'utf8'));
for (const { tileId } of tileset.tiles) {
  if (edited.has(tileId)) continue;
  const { schemaVersion, contractVersion } = tileset;
  const none = { schemaVersion, contractVersion, tileId, deltas: [] };
  await writeFile(join(deltas, tileId), JSON.stringify(none));
}

await writeFile(
  join(STATIC, 'credits.txt'),
  [
    'San Francisco, California, USA, by jack.simmons, licensed under CC-BY-4.0.',
    'https://sketchfab.com/3d-models/san-francisco-california-usa-839862baded24af68e43ba8ea4b18c7d',
    'https://creativecommons.org/licenses/by/4.0/',
    'Changes: rescaled, recoloured, the streets relaid as flat ribbons, the land cut into parks,',
    'squares, piers and sea, landmarks rebuilt, cut into squares with simpler copies for the',
    'distance, rounded to a 3 cm grid and compressed.',
    '',
    'Map data (c) OpenStreetMap contributors, available under the Open Database Licence: the baked',
    'Mission, the streets and the land of the city, and the traffic lanes and signals derived from them.',
    'https://www.openstreetmap.org/copyright',
    '',
    'Company addresses: Registered Business Locations, DataSF, City and County of San Francisco,',
    'Open Data Commons PDDL, and the pages named in content/companies/companies.json. The offices,',
    'the people in them and their work are made up. No company here has endorsed the game.',
    'https://data.sfgov.org/d/g8m3-pdis',
    '',
    'House numbers on the map: Streets - Active and Retired, and San Francisco Addresses - Enterprise',
    'Addressing System, DataSF, City and County of San Francisco, Open Data Commons PDDL. Changes:',
    'only the numbers of each block and where on it they are, none of the addresses.',
    'https://data.sfgov.org/d/3psu-pn9h',
    'https://data.sfgov.org/d/3mea-di5p',
    '',
    'The houses round the model, and the tall ones across the water from the Golden Gate Bridge: Building',
    'Footprints, DataSF, City and County of San Francisco, Open Data Commons PDDL. Changes: outlines',
    'simplified, one height each, walls and roofs made up.',
    'https://data.sfgov.org/d/ynuv-fyni',
    'The ground under them: 3D Elevation Program, U.S. Geological Survey, public domain.',
    'https://www.usgs.gov/3d-elevation-program',
    '',
    "The player's voice: synthetic speech made with Kokoro-82M by hexgrad, Apache License 2.0.",
    'https://huggingface.co/hexgrad/Kokoro-82M',
    'The model was trained in part on Koniwa (CC BY 3.0) and SIWIS (CC BY 4.0).',
    '',
  ].join('\n'),
);

const AN_HOUR = 'public, max-age=3600, stale-while-revalidate=86400';
/**
 * For what the code reads by its place in the file, or what has to fit another file. An hour-old copy
 * beside new code drew the map of the city as stripes of water. The host answers "the same" in a
 * few bytes. No folder may be named twice: the host would join the two headers.
 */
const ASK_FIRST = 'public, no-cache';
const HEADERS = {
  '/assets/*': { 'Cache-Control': 'public, max-age=31536000, immutable' },
  '/bake/*': { 'Cache-Control': ASK_FIRST },
  '/content/sf/*': { 'Cache-Control': ASK_FIRST },
  '/content/georef/*': { 'Cache-Control': ASK_FIRST },
  '/content/companies/*': { 'Cache-Control': ASK_FIRST },
  '/content/models/*': { 'Cache-Control': AN_HOUR },
  '/content/sounds/*': { 'Cache-Control': AN_HOUR },
  '/content/voice/*': { 'Cache-Control': AN_HOUR },
  '/models/*': { 'Cache-Control': AN_HOUR },
  '/sfx/*': { 'Cache-Control': AN_HOUR },
  // They have no ending to tell it by.
  '/api/deltas/*': { 'Content-Type': 'application/json' },
};
await writeFile(
  join(STATIC, '_headers'),
  `${Object.entries(HEADERS)
    .map(([path, headers]) =>
      [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n'),
    )
    .join('\n')}\n`,
);
await writeFile(
  join(STATIC, '404.html'),
  '<!doctype html><html lang="en"><title>Upstart</title><p>Nothing here. <a href="/">To the game</a></p></html>\n',
);

const written = await readdir(STATIC, { recursive: true, withFileTypes: true });
const files = written.filter((entry) => entry.isFile());
if (files.length > MOST_FILES) {
  throw new Error(`${files.length} files, and the host takes ${MOST_FILES}.`);
}
for (const { parentPath, name } of files) {
  const { size } = await stat(join(parentPath, name));
  if (size > MOST_BYTES) {
    throw new Error(`${name} is ${size} bytes, and the host takes ${MOST_BYTES} a file.`);
  }
}

console.log(`${files.length} files written to ${STATIC}`);
console.log(`A phone starts with ${((phone.get(START) ?? 0) / 1e6).toFixed(1)} MB of the city.`);
console.log(
  hasAllSounds
    ? 'With every sound, those from kits and loose folders included.'
    : `Left out ${withheldSounds} sounds from kits and loose folders. To include them: pnpm build:static:all-sounds`,
);
