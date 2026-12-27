import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CITY = `${ROOT}content/sf/ground.bin`;

describe('the café doors', () => {
  // Needs the city itself, which a checkout without the large files does not have.
  it.skipIf(!existsSync(CITY))(
    'hang on real walls, on level pavement, clear of the road',
    async () => {
      const run = promisify(execFile);
      const args = ['scripts/places/place-cafes.mjs', '--check'];
      const { stdout } = await run(process.execPath, args, { cwd: ROOT });
      expect(stdout).toContain('Every café hangs right.');
    },
    120_000,
  );
});
