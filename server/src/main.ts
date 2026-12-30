/**
 * The entry point: one process, one port, three things on it.
 *
 * `/healthz` for the platform's health check, `/` and `/bake/…` for the client and the city,
 * `/ws` for the relay. Everything is configuration by environment variable because the
 * container is the unit of deployment and a volume path is not knowable at build time.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { createGate } from './gate.js';
import { createHttpServer } from './http.js';
import { RELAY_PATH, createRelay } from './relay.js';

const DEFAULT_PORT = 3000;

function directoryFromEnv(name: string): string | null {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    console.warn(`${name} is unset. Serving nothing from it.`);
    return null;
  }
  const path = resolve(raw);
  if (!existsSync(path)) {
    // A missing bake volume is a normal state on a fresh instance, not a crash: the relay is
    // still useful and the city renders as empty ground until the volume is populated.
    console.warn(`${name} is set to ${path}, which does not exist. Serving nothing from it.`);
    return null;
  }
  return path;
}

const port = Number(process.env['PORT'] ?? DEFAULT_PORT);
const clientDir = directoryFromEnv('CLIENT_DIR');
const bakeDir = directoryFromEnv('BAKE_DIR');
const faceDir = directoryFromEnv('FACE_DIR');

// Unset means an open site. Failing closed here would mean one forgotten variable silently
// locks everyone out of a build that was meant to be public.
const gate = createGate(process.env['SITE_PASSWORD']);
if (gate !== null) console.warn('SITE_PASSWORD is set. The site and the relay are gated.');

const server = createHttpServer({ clientDir, bakeDir, faceDir, gate });
// Only for a game that is served from somewhere else than its rooms, as on a static host.
const allowedOrigins = (process.env['ALLOWED_ORIGINS'] ?? '').split(/[\s,]+/u).filter(Boolean);
createRelay(server, gate, { allowedOrigins });

server.listen(port, () => {
  process.stdout.write(`Upstart relay listening on http://localhost:${port} (ws ${RELAY_PATH})\n`);
});
