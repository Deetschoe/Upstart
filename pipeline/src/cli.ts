/**
 * The pipeline's command line.
 *
 * Four verbs, one job each, and a deliberate wall between them: `fetch` is the only thing
 * that touches the network and `bake` is the only thing that writes geometry. A bake can
 * never reach upstream, which is what makes "reproducible given pinned input data" a
 * property of the program rather than a promise in a README.
 *
 *     node pipeline/tools/run.mjs fetch [--relock]
 *     node pipeline/tools/run.mjs bake [--base-uri <uri>] [--allow-over-budget]
 *     node pipeline/tools/run.mjs validate [dir]
 *     node pipeline/tools/run.mjs serve [--port <n>] [dir]
 *
 * Errors are thrown, not printed: `tools/run.mjs` owns the exit code and prints the cause
 * chain. A verb that swallowed an error to print something friendlier would also swallow
 * the non-zero exit that CI depends on.
 */

import { BudgetError, UsageError } from './core/errors.js';
import { BAKE_DIR, OUT_DIR } from './core/paths.js';
import { detail, formatBytes, formatCount, heading, info } from './core/log.js';
import { runBake } from './bake/bake.js';
import { writeReport } from './bake/report.js';
import { buildCompanies, checkCompanies, fetchCompanies } from './companies/command.js';
import { fetchSources } from './sources/fetch.js';
import { startStaticServer } from './host/static-server.js';
import { runLoadTest } from './validate/loadtest.js';
import { validateBake } from './validate/validate.js';

const USAGE = `
upstart city pipeline — offline bake for the Mission 16th/Valencia test area

  fetch [--relock]                       download the pinned sources into pipeline/.cache
  bake  [--base-uri <uri>]               bake every tile, write the report
        [--allow-over-budget]            report budget overruns instead of failing
  validate [dir]                         check a bake directory, then load it over HTTP
  serve [--port <n>] [dir]               serve a bake directory for a browser or the engine
  companies fetch [--relock]             download the companies feed, the register and the city plots
  companies build                        match, hang the doors, write content/companies
  companies check                        read every page that vouches for an address again

Defaults: dir is ${BAKE_DIR}, port is 8787.
`.trimStart();

interface ParsedArgs {
  readonly positional: readonly string[];
  readonly flags: ReadonlyMap<string, string | true>;
}

/**
 * Parses `--flag`, `--flag value` and bare positionals.
 *
 * `known` is required, so a typo like `--allow-overbudget` is a usage error rather than a
 * silently ignored flag that lets an over-budget bake exit zero.
 */
function parseArgs(
  argv: readonly string[],
  known: Readonly<Record<string, 'boolean' | 'value'>>,
): ParsedArgs {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === undefined) continue;
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }
    const name = token.slice(2);
    const kind = known[name];
    if (kind === undefined) {
      throw new UsageError(`unknown option --${name}\n\n${USAGE}`);
    }
    if (kind === 'boolean') {
      flags.set(name, true);
      continue;
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new UsageError(`--${name} needs a value`);
    }
    flags.set(name, value);
    index += 1;
  }

  return { positional, flags };
}

function stringFlag(args: ParsedArgs, name: string): string | undefined {
  const value = args.flags.get(name);
  return typeof value === 'string' ? value : undefined;
}

async function commandFetch(argv: readonly string[]): Promise<void> {
  const args = parseArgs(argv, { relock: 'boolean' });
  await fetchSources({ relock: args.flags.get('relock') === true });
}

function commandBake(argv: readonly string[]): void {
  const args = parseArgs(argv, { 'base-uri': 'value', 'allow-over-budget': 'boolean' });
  const baseUri = stringFlag(args, 'base-uri');
  const allowOverBudget = args.flags.get('allow-over-budget') === true;

  // `runBake` is told not to enforce, and the enforcement happens here instead, after the
  // report has been written. A bake that blew a budget is exactly the one whose numbers
  // you need, and throwing before writing them would take them away.
  const run = runBake({
    ...(baseUri === undefined ? {} : { baseUri }),
    allowOverBudget: true,
  });

  const written = writeReport(run);
  heading('Report');
  detail(written.jsonPath);
  detail(written.markdownPath);

  const perTile = written.report.perTile;
  info(
    `\nWorst tile: ${formatCount(perTile.maxRing0Triangles)} ring-0 triangles, ` +
      `${formatCount(perTile.maxRing1Triangles)} ring-1, ` +
      `${formatBytes(perTile.maxByteLength)}. ` +
      `Mean ${formatBytes(perTile.meanByteLength)} per tile.`,
  );
  for (const row of written.report.budgets) {
    if (row.passed) continue;
    info(
      `BUDGET FAILED — ${row.subject}: ${formatCount(row.measured)} ${row.unit} ` +
        `against ${formatCount(row.limit)}`,
    );
  }

  if (!allowOverBudget && run.bake.violations.length > 0) {
    const worst = run.bake.violations.reduce((a, b) =>
      b.measured / b.limit > a.measured / a.limit ? b : a,
    );
    throw new BudgetError(
      `${worst.tileId} ${worst.subject} (${String(run.bake.violations.length)} violation` +
        `${run.bake.violations.length === 1 ? '' : 's'}; the bake and its report are in ` +
        `${OUT_DIR} — re-run with --allow-over-budget to exit zero)`,
      worst.measured,
      worst.limit,
      worst.unit,
    );
  }
}

async function commandValidate(argv: readonly string[]): Promise<void> {
  const args = parseArgs(argv, {});
  const dir = args.positional[0] ?? BAKE_DIR;

  heading('Validating the bake on disk');
  const result = validateBake(dir);
  detail(
    `${formatCount(result.tileCount)} tiles, ${formatCount(result.assetCount)} assets, ` +
      `${formatBytes(result.byteLength)}`,
  );
  for (const problem of result.problems) {
    info(`  ${problem.locator}: ${problem.reason}`);
  }
  // Contract violations stop here; there is no point asking whether an unloadable bake
  // loads. Budget overruns do not, because "too expensive" and "broken" are different
  // questions and the second one has to stay answerable while the first is still true.
  if (result.problems.length > 0) {
    throw new UsageError(
      `${String(result.problems.length)} contract violation` +
        `${result.problems.length === 1 ? '' : 's'} in ${dir}`,
    );
  }
  detail('well formed: no contract violations');
  if (result.overruns.length > 0) {
    detail(
      `over budget in ${formatCount(result.overruns.length)} place` +
        `${result.overruns.length === 1 ? '' : 's'} — see report.md; the bake still loads`,
    );
  }

  heading('Loading it over HTTP, the way the runtime does');
  const load = await runLoadTest({ bakeDir: dir });
  detail(`index → manifest → geometry against ${load.baseUrl}`);
  detail(
    `${formatCount(load.manifestsFetched)} manifests and ${formatCount(load.assetsFetched)} ` +
      `assets fetched, ${formatBytes(load.bytesFetched)} verified byte for byte`,
  );
  detail(
    `culled without a manifest: ${load.culledFromIndex.join(', ') || 'none'}; ` +
      `culled without geometry: ${load.culledFromManifest.join(', ') || 'none'}`,
  );
  for (const problem of load.problems) {
    info(`  ${problem.locator}: ${problem.reason}`);
  }
  if (load.problems.length > 0) {
    throw new UsageError(
      `${String(load.problems.length)} load-test problem` +
        `${load.problems.length === 1 ? '' : 's'} against ${load.baseUrl}`,
    );
  }
  detail('the bake loads');
}

async function commandServe(argv: readonly string[]): Promise<void> {
  const args = parseArgs(argv, { port: 'value' });
  const dir = args.positional[0] ?? BAKE_DIR;
  const portText = stringFlag(args, 'port') ?? '8787';
  const port = Number.parseInt(portText, 10);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new UsageError(`--port ${portText} is not a port number`);
  }

  const server = await startStaticServer({ root: dir, port });
  heading('Serving');
  detail(`${dir}`);
  info(`\n  ${server.url}tileset.json\n`);
  info('Ctrl-C to stop.');

  // Resolves only on a signal. Node keeps the process alive for the listening socket, so
  // this is about shutting down cleanly rather than about staying up.
  await new Promise<void>((fulfil) => {
    const stop = (): void => {
      void server.close().then(fulfil, fulfil);
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
}

async function commandCompanies(argv: readonly string[]): Promise<void> {
  const args = parseArgs(argv, { relock: 'boolean' });
  const [step] = args.positional;
  switch (step) {
    case 'fetch':
      await fetchCompanies(args.flags.get('relock') === true);
      return;
    case 'build':
      buildCompanies();
      return;
    case 'check':
      await checkCompanies();
      return;
    default:
      throw new UsageError(`companies needs fetch, build or check\n\n${USAGE}`);
  }
}

export async function main(argv: readonly string[]): Promise<void> {
  const verb = argv[0];
  const rest = argv.slice(1);

  switch (verb) {
    case 'fetch':
      await commandFetch(rest);
      return;
    case 'bake':
      commandBake(rest);
      return;
    case 'validate':
      await commandValidate(rest);
      return;
    case 'serve':
      await commandServe(rest);
      return;
    case 'companies':
      await commandCompanies(rest);
      return;
    case undefined:
    case '--help':
    case '-h':
    case 'help':
      process.stdout.write(USAGE);
      return;
    default:
      throw new UsageError(`unknown command "${verb}"\n\n${USAGE}`);
  }
}
