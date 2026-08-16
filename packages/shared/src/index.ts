/**
 * `@grandfun/shared` — the cross-package contracts for GrandFun.
 *
 * This package holds schemas, types, constants and validators. It has **no runtime
 * behaviour, no dependencies and no imports from any other GrandFun package**, which is
 * what makes it safe for the engine, the game, the pipeline, the editor and the server
 * to all depend on it.
 *
 * Every package owner is a stakeholder in this file. Changing a contract here is an
 * interface change and requires review — see docs/ARCHITECTURE.md § Ownership.
 */

export {
  CONTRACT_VERSION,
  TILE_SCHEMA_VERSION,
  DELTA_SCHEMA_VERSION,
  NET_SCHEMA_VERSION,
  PROVENANCE_SCHEMA_VERSION,
} from './version.js';

export type {
  GeodeticCoordinate,
  LocalPosition,
  LocalTransform,
  LocalVelocity,
  Quaternion,
  Scale3,
  Vec3,
} from './coords.js';
export {
  IDENTITY_QUATERNION,
  IDENTITY_TRANSFORM,
  SF_LOCAL_ORIGIN,
  UNIT_SCALE,
  WGS84,
  ZERO_VEC3,
  geodeticToLocal,
  isGeodeticCoordinate,
  isLocalTransform,
  isQuaternion,
  isVec3,
  localToGeodetic,
} from './coords.js';

export type {
  AuthorId,
  ModelId,
  OsmElementType,
  ParsedSourceFeatureId,
  SourceFeatureId,
  SourceNamespace,
} from './ids.js';
export {
  OSM_ELEMENT_TYPES,
  SOURCE_NAMESPACES,
  isAuthorId,
  isModelId,
  isSourceFeatureId,
  modelId,
  osmFeatureId,
  parseSourceFeatureId,
  sourceFeatureId,
} from './ids.js';

export type {
  AssetRef,
  InstancePlacement,
  InstancePlacementBinaryLayout,
  TileAtlasRef,
  TileBounds,
  TileBudgetReport,
  TileCoord,
  TileFeatureIdEncoding,
  TileFootprint,
  TileGeometryAsset,
  TileGeometryCompression,
  TileGeometryFormat,
  TileId,
  TileInstanceSet,
  TileInstanceSetBinary,
  TileInstanceSetInline,
  TileLodEntry,
  TileLodRing,
  TileManifest,
  TileSetEntry,
  TileSetManifest,
  TileTextureFormat,
} from './tile.js';
export {
  INSTANCE_PLACEMENT_BINARY_LAYOUTS,
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  TILE_FEATURE_ID_ENCODINGS,
  TILE_GEOMETRY_COMPRESSIONS,
  TILE_GEOMETRY_FORMATS,
  TILE_LOD_RINGS,
  TILE_SIZE_M,
  TILE_TEXTURE_FORMATS,
  isAssetRef,
  isInstancePlacement,
  isTileAtlasRef,
  isTileBounds,
  isTileBudgetReport,
  isTileCoord,
  isTileFootprint,
  isTileGeometryAsset,
  isTileId,
  isTileInstanceSet,
  isTileLodEntry,
  isTileManifest,
  isTileSetEntry,
  isTileSetManifest,
  tileCoordFromId,
  tileCoordFromLocal,
  tileFootprint,
  tileIdFromCoord,
  tileOriginLocal,
} from './tile.js';

export type {
  AddDelta,
  ContentLayer,
  DeleteDelta,
  EditDelta,
  EditDeltaBase,
  EditOp,
  MoveDelta,
  ReplaceDelta,
  SetHeightDelta,
  TileDeltaDocument,
} from './delta.js';
export {
  CONTENT_PRECEDENCE,
  EDIT_OPS,
  compareDeltas,
  contentLayerPrecedence,
  deltaTarget,
  isEditDelta,
  isTileDeltaDocument,
  pinnedFeatureIds,
  sortDeltas,
} from './delta.js';

export type {
  InstanceId,
  InstanceSnapshot,
  NetFieldSpec,
  NetWireType,
  PlayerId,
  PlayerMovementState,
  PlayerTransformSnapshot,
  VehicleId,
} from './net.js';
export {
  DEFAULT_INSTANCE_ID,
  NET_INSTANCE_CAP,
  NET_INTERPOLATION_DELAY_MS,
  NET_MAX_EXTRAPOLATION_MS,
  NET_NO_VEHICLE,
  NET_POSITION_SCALE,
  NET_ROTATION_SCALE,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_LAYOUT,
  NET_SNAPSHOT_OFFSETS,
  NET_SNAPSHOT_RATE_HZ,
  NET_VELOCITY_SCALE,
  NET_WIRE_TYPES,
  PLAYER_MOVEMENT_STATES,
  PLAYER_MOVEMENT_STATE_CODES,
  isPlayerTransformSnapshot,
} from './net.js';

export type {
  AckMessage,
  ErrorMessage,
  JoinMessage,
  LeaveMessage,
  RosterEntry,
  RosterMessage,
} from './net-control.js';
export {
  NET_MAX_NAME_LENGTH,
  isAckMessage,
  isErrorMessage,
  isJoinMessage,
  isLeaveMessage,
  isRosterEntry,
  isRosterMessage,
  sanitisePlayerName,
} from './net-control.js';

export type { AvatarAppearance, AvatarId } from './avatar.js';
export {
  AVATAR_IDS,
  AVATAR_TINT_SLOTS,
  DEFAULT_AVATAR_APPEARANCE,
  isAvatarAppearance,
  isAvatarId,
  isTint,
} from './avatar.js';

export type {
  ExpressionChannel,
  ExpressionFrame,
  ExpressionValues,
} from './net-expression.js';
export {
  NET_EXPRESSION_BYTE_LENGTH,
  NET_EXPRESSION_CHANGE_THRESHOLD,
  NET_EXPRESSION_CHANNELS,
  NET_EXPRESSION_FRAME_TYPE,
  NET_EXPRESSION_KEEPALIVE_MS,
  NET_EXPRESSION_LAYOUT,
  NET_EXPRESSION_RATE_HZ,
  NEUTRAL_EXPRESSION,
} from './net-expression.js';

export type { VoiceSignalMessage, VoiceSignalType } from './net-voice.js';
export {
  NET_VOICE_MAX_PAYLOAD_BYTES,
  VOICE_CONNECT_RADIUS_M,
  VOICE_DISCONNECT_RADIUS_M,
  VOICE_MAX_BITRATE_BPS,
  VOICE_MAX_PEERS,
  VOICE_SIGNAL_TYPES,
  isVoiceSignalMessage,
} from './net-voice.js';

export type { AssetLicence, AssetOptimizationRecord, AssetProvenance } from './provenance.js';
export {
  ASSET_LICENCES,
  isAssetOptimizationRecord,
  isAssetProvenance,
  requiresAttribution,
} from './provenance.js';
