import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * A shared-password gate over the whole site, for as long as it is not meant to be public.
 *
 * This is a "not ready yet" sign, not an authentication system. There are no accounts, the
 * secret is shared by everyone who has it, and it protects a walking simulator. It is
 * deliberately the smallest thing that keeps a link from being openable by a stranger who
 * guesses the hostname.
 *
 * ## Why HTTP Basic, and why a cookie as well
 *
 * Basic auth is free: the browser draws the prompt, remembers the credentials, and re-sends
 * them without a login page to build. But the relay lives on the same origin at `/ws`, and
 * whether a browser attaches a cached `Authorization` header to a WebSocket upgrade is not
 * something the WebSocket API lets a page control — it varies. Cookies do not vary: a
 * same-origin upgrade carries them like any other request.
 *
 * So the gate accepts either, and hands out the cookie the moment Basic succeeds. The page
 * load authenticates with Basic and leaves with a cookie; the socket that opens a second
 * later presents the cookie. Neither mechanism has to work everywhere on its own.
 *
 * `/healthz` is exempt. The orchestrator probes it from inside the container to decide
 * whether to keep the deployment, and a gate that fails that probe rolls back a healthy
 * server — which is exactly how the first deploy of this image died, via a missing curl.
 */

const COOKIE_NAME = 'grandfun_gate';

/** How long a browser keeps the pass. Long enough that a play session never re-prompts. */
const COOKIE_MAX_AGE_S = 60 * 60 * 24 * 30;

/**
 * Compares without leaking length or position through timing.
 *
 * Byte length is compared first and returned on mismatch, which does leak the length of the
 * secret. That is accepted: `timingSafeEqual` throws on unequal lengths, and knowing how many
 * characters a shared password has does not meaningfully help someone who must still guess it.
 */
function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.byteLength !== right.byteLength) return false;
  return timingSafeEqual(left, right);
}

function cookieValue(header: string | undefined, name: string): string | null {
  if (header === undefined) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}

/** The password from `Authorization: Basic`, ignoring the username entirely. */
function basicPassword(header: string | undefined): string | null {
  if (header === undefined) return null;
  const [scheme, encoded] = header.split(' ');
  if (scheme?.toLowerCase() !== 'basic' || encoded === undefined) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(encoded, 'base64').toString('utf8');
  } catch {
    return null;
  }
  const separator = decoded.indexOf(':');
  return separator === -1 ? null : decoded.slice(separator + 1);
}

export interface Gate {
  /** True when a request carries a valid cookie or valid Basic credentials. */
  allows(req: IncomingMessage): boolean;
  /**
   * Rejects an HTTP request with a Basic challenge. Returns true when it handled the
   * response, so callers can `if (gate.reject(...)) return;`.
   */
  challenge(req: IncomingMessage, res: ServerResponse): boolean;
  /** Sets the cookie on a response whose request passed. Called after `allows`. */
  issue(req: IncomingMessage, res: ServerResponse): void;
}

/**
 * Builds the gate, or `null` when `SITE_PASSWORD` is unset — an unset password means an open
 * site, which is the correct default for a game that is meant to be open. Failing closed here
 * would mean a forgotten variable silently locks everyone out of a public build.
 */
export function createGate(password: string | undefined): Gate | null {
  if (password === undefined || password.trim() === '') return null;
  const secret = password;

  const passes = (req: IncomingMessage): boolean => {
    const cookie = cookieValue(req.headers.cookie, COOKIE_NAME);
    if (cookie !== null && constantTimeEquals(cookie, secret)) return true;
    const basic = basicPassword(req.headers.authorization);
    return basic !== null && constantTimeEquals(basic, secret);
  };

  return {
    allows(req) {
      // The health check runs inside the container against the loopback interface and cannot
      // hold a credential. Exempting one fixed path is safer than an unhealthy rollback loop.
      if ((req.url ?? '').split('?')[0] === '/healthz') return true;
      return passes(req);
    },
    challenge(_req, res) {
      res.writeHead(401, {
        'www-authenticate': 'Basic realm="GrandFun", charset="UTF-8"',
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end('This build is not public yet.');
      return true;
    },
    issue(req, res) {
      // Only worth setting when the browser authenticated with Basic; a request that already
      // had the cookie does not need it re-sent on every tile fetch.
      if (cookieValue(req.headers.cookie, COOKIE_NAME) !== null) return;
      if (basicPassword(req.headers.authorization) === null) return;
      // No `Secure`: the sslip.io hostname is served over plain HTTP today, and a Secure
      // cookie would simply never be stored, which would silently break the socket path this
      // cookie exists for. Add it the moment the deployment has TLS.
      res.setHeader(
        'set-cookie',
        `${COOKIE_NAME}=${encodeURIComponent(secret)}; Path=/; Max-Age=${String(
          COOKIE_MAX_AGE_S,
        )}; HttpOnly; SameSite=Lax`,
      );
    },
  };
}
