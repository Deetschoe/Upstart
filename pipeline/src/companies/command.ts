/** `companies fetch`, `companies build` and `companies check`, for the pipeline's command line. */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { OutputError } from '../core/errors.js';
import { decodeJson, encodeJson } from '../core/json.js';
import { detail, heading } from '../core/log.js';
import { PIPELINE_ROOT, writeFileEnsured } from '../core/paths.js';
import { checkEvidence } from './check.js';
import { fetchPlots, PLOTS_PATH, readPlots } from './plots.js';
import { buildShortlist, readCurated, type Curated } from './shortlist.js';
import { COMPANIES_DIR, fetchCompanySources, readCompanySources } from './sources.js';

const CURATED_PATH = join(COMPANIES_DIR, 'curated.json');
const SHORTLIST_PATH = join(COMPANIES_DIR, 'shortlist.json');
const REPO_ROOT = join(PIPELINE_ROOT, '..');
const PLACER = join(REPO_ROOT, 'scripts', 'places', 'place-companies.mjs');

const PRETTIER = join(REPO_ROOT, 'node_modules', 'prettier', 'bin', 'prettier.cjs');

/** Outlines are short lists of numbers, and the repository wants those on one line. */
function tidy(path: string): void {
  const { status } = spawnSync(process.execPath, [PRETTIER, '--log-level=warn', '--write', path], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });
  if (status !== 0) throw new OutputError(`${path} could not be formatted; see above.`);
}

const curated = (): Curated => readCurated(decodeJson(readFileSync(CURATED_PATH), CURATED_PATH));

export async function fetchCompanies(relock: boolean): Promise<void> {
  await fetchCompanySources({ relock });
  heading('Plots');
  const found = await fetchPlots(curated(), readCompanySources().register, relock);
  tidy(PLOTS_PATH);
  detail(`${String(found)} addresses looked up`);
}

/** Writes the shortlist, then has the doors hung, which writes both files in `content/companies`. */
export function buildCompanies(): void {
  const shortlist = buildShortlist(curated(), readCompanySources(), readPlots());
  writeFileEnsured(SHORTLIST_PATH, encodeJson(shortlist));
  tidy(SHORTLIST_PATH);
  heading('Shortlist');
  detail(
    `${String(shortlist.companies.length)} companies at ${String(shortlist.buildings.length)} addresses`,
  );
  detail(`${String(shortlist.leftOut.length)} left out`);
  heading('Doors');
  const { status } = spawnSync(process.execPath, [PLACER], { cwd: REPO_ROOT, stdio: 'inherit' });
  if (status !== 0) throw new OutputError('The doors could not be hung; see above.');
}

export async function checkCompanies(): Promise<void> {
  const pages = await checkEvidence(curated());
  heading('Pages that name an address');
  for (const verdict of ['named', 'not named', 'not readable'] as const) {
    const found = pages.filter((page) => page.verdict === verdict);
    detail(`${verdict}: ${String(found.length)}`);
    if (verdict === 'named') continue;
    for (const { id, address, url } of found) detail(`  ${id}, ${address}, ${url}`);
  }
}
