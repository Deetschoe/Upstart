/**
 * Zero-dependency validation primitives.
 *
 * These exist instead of a schema library because @grandfun/shared is imported by the
 * browser runtime, where every kilobyte is charged against the 8 MB initial-payload
 * budget. They are internal: consumers use the exported `isX` guards on each contract.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

export function isNonNegativeInteger(value: unknown): value is number {
  return isInteger(value) && value >= 0;
}

export function isPositiveNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

/** Narrows to a member of a readonly string-literal tuple. */
export function isOneOf<const T extends readonly string[]>(
  value: unknown,
  options: T,
): value is T[number] {
  return typeof value === 'string' && (options as readonly string[]).includes(value);
}

export function isArrayOf<T>(
  value: unknown,
  predicate: (item: unknown) => item is T,
): value is readonly T[] {
  return Array.isArray(value) && value.every(predicate);
}

/** `T | null`, where `undefined` and a missing key are both rejected. */
export function isNullOr<T>(
  value: unknown,
  predicate: (item: unknown) => item is T,
): value is T | null {
  return value === null || predicate(value);
}

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

/** ISO-8601 instant with an explicit offset. Local-time strings are rejected. */
export function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO_TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value));
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

/** Lowercase hex SHA-256 digest. Content addressing must be case-stable across CDNs. */
export function isSha256Hex(value: unknown): value is string {
  return typeof value === 'string' && SHA256_HEX.test(value);
}

/**
 * A relative URI reference used to locate an asset alongside its manifest.
 *
 * Deliberately *relative*: the tile set declares a single `baseUri` and every asset is
 * resolved against it, so the same bake can be served from R2, S3, a local dev server,
 * or a file:// mount without rewriting a single manifest.
 */
export function isRelativeUriReference(value: unknown): value is string {
  if (!isNonEmptyString(value)) return false;
  if (value.startsWith('/') || value.startsWith('..')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return false;
  return !/\s/.test(value);
}

/** An absolute URI with an http(s) or file scheme, or a relative reference. */
export function isBaseUri(value: unknown): value is string {
  if (!isNonEmptyString(value) || /\s/.test(value)) return false;
  if (isRelativeUriReference(value)) return true;
  return /^(https?|file):\/\//.test(value);
}
