/**
 * Contract versioning.
 *
 * Every artefact that crosses a package boundary or gets written to disk carries a
 * `schemaVersion`. Schema versions are independent integers that step one at a time;
 * `CONTRACT_VERSION` is the semver of the package as a whole and is stamped into
 * documents for forensics, never branched on.
 *
 * Rules for changing a schema version:
 *   - Adding an optional field (`T | null` with a documented default): no bump.
 *   - Adding a required field, removing a field, or changing a field's meaning: bump.
 *   - A bump requires an interface-change review by every consuming package owner
 *     (see docs/ARCHITECTURE.md § Ownership).
 */

/** Semver of the whole contract surface. Informational; do not branch on it. */
export const CONTRACT_VERSION = '0.1.0';

/** {@link import('./tile.js').TileManifest} and {@link import('./tile.js').TileSetManifest}. */
export const TILE_SCHEMA_VERSION = 1;

/** {@link import('./delta.js').TileDeltaDocument}. */
export const DELTA_SCHEMA_VERSION = 1;

/**
 * {@link import('./net.js').PlayerTransformSnapshot}.
 *
 * 2: the `state` byte became a bitfield — movement state in bits 0–1, `drunk` bit 2,
 * `airborne` bit 3 — which changed the field's meaning and is the one batched bump for the
 * whole `goals/multiplayer-gameplay` goal (Parts 03–05 were audited and need no other
 * layout change). A version-1 client is closed with the "reload" handshake rejection.
 */
export const NET_SCHEMA_VERSION = 2;

/** {@link import('./provenance.js').AssetProvenance}. */
export const PROVENANCE_SCHEMA_VERSION = 1;

/** {@link import('./company.js').CompanyCatalogue}. */
export const COMPANY_SCHEMA_VERSION = 1;

/**
 * The career save, `grandfun.career` in the browser's storage.
 *
 * A bump needs a step in `packages/game/src/career/save.ts` that reads the version before it:
 * somebody's career is not thrown away because a field was renamed.
 */
export const CAREER_SCHEMA_VERSION = 1;
