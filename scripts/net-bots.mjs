/**
 * Load generation for the relay: N headless clients walking the Mission at 15 Hz.
 *
 * The tool behind `goals/multiplayer-gameplay/06-polish-and-scale.md` Steps 4, 7 and 8 —
 * boundary pressure for the avatar cap, the 31st-player door, and the measured re-check.
 * Plain Node (>= 22, global `WebSocket`), no browser, no dependency.
 *
 * Like `fit-sf-georef.mjs`, this restates a few shared constants because plain Node cannot
 * import the workspace's TypeScript. Each is labelled with its source of truth; drift shows
 * up immediately as the relay refusing the join or misreading every snapshot.
 *
 *     node scripts/net-bots.mjs --count 30 [--url ws://127.0.0.1:3001/ws] [--brawl] [--stats]
 *
 * `--brawl` makes the bots cycle `swing` events (~1/s each, under the 3-per-5s chat cap's
 * sibling, the 10/s event sub-limit). `--stats` prints per-client downstream bytes/second
 * every 5 s — the server-egress-per-socket number Step 8 records.
 */

// packages/shared/src/version.ts — NET_SCHEMA_VERSION.
const SCHEMA_VERSION = 2;
// packages/shared/src/net.ts — NET_SNAPSHOT_BYTE_LENGTH and the wire layout / scales.
const SNAPSHOT_BYTES = 30;
const POSITION_SCALE = 1000;
const ROTATION_SCALE = 32767;
const VELOCITY_SCALE = 1000;
const NO_VEHICLE = 255;
// packages/shared/src/net.ts — NET_SNAPSHOT_RATE_HZ.
const RATE_HZ = 15;
// packages/shared/src/tile.ts + server/src/world.ts — the spawn tile's centre:
// tile (-1, 6) at 250 m, plus half a tile.
const SPAWN_X = -1 * 250 + 125;
const SPAWN_Z = 6 * 250 + 125;

const args = process.argv.slice(2);
function flagValue(name, fallback) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback;
}
const COUNT = Number(flagValue('count', '8'));
const URL = flagValue('url', 'ws://127.0.0.1:3001/ws');
const BRAWL = args.includes('--brawl');
// Optional bounded run for scripted measurements; 0 means run until killed.
const SECONDS = Number(flagValue('seconds', '0'));
const STATS = args.includes('--stats');

if (SECONDS > 0) {
  setTimeout(() => process.exit(0), SECONDS * 1000);
}

if (!Number.isInteger(COUNT) || COUNT < 1) {
  console.error(
    'Usage: node scripts/net-bots.mjs --count <n> [--url ws://…/ws] [--brawl] [--stats] [--seconds n]',
  );
  process.exit(1);
}

/** One 30-byte snapshot, little-endian, per the shared wire layout. */
function encodeSnapshot(view, playerId, x, y, z, yawRad, vx, vz) {
  view.setUint16(0, playerId, true); // overwritten by the relay's identity stamp
  view.setInt32(2, Math.round(x * POSITION_SCALE), true);
  view.setInt32(6, Math.round(y * POSITION_SCALE), true);
  view.setInt32(10, Math.round(z * POSITION_SCALE), true);
  view.setInt16(14, 0, true);
  view.setInt16(16, Math.round(Math.sin(yawRad / 2) * ROTATION_SCALE), true);
  view.setInt16(18, 0, true);
  view.setInt16(20, Math.round(Math.cos(yawRad / 2) * ROTATION_SCALE), true);
  view.setInt16(22, Math.round(vx * VELOCITY_SCALE), true);
  view.setInt16(24, 0, true);
  view.setInt16(26, Math.round(vz * VELOCITY_SCALE), true);
  view.setUint8(28, 0); // state byte: walking, sober, grounded
  view.setUint8(29, NO_VEHICLE);
}

const bots = [];
let joined = 0;

function startBot(index) {
  const socket = new WebSocket(URL);
  socket.binaryType = 'arraybuffer';
  const bot = {
    index,
    socket,
    acked: false,
    receivedBytes: 0,
    // Each bot walks its own circle: staggered radii and phases keep them spread, ~1.4 m/s
    // ground speed reads as a walk, and every lap moves the reference well past the 2 m
    // AFK threshold.
    radiusM: 8 + (index % 12) * 2,
    phase: (index / COUNT) * Math.PI * 2,
    view: new DataView(new ArrayBuffer(SNAPSHOT_BYTES)),
  };
  bots.push(bot);

  socket.addEventListener('open', () => {
    socket.send(
      JSON.stringify({ type: 'join', name: `Bot ${index + 1}`, schemaVersion: SCHEMA_VERSION }),
    );
  });
  socket.addEventListener('message', (event) => {
    if (typeof event.data === 'string') {
      bot.receivedBytes += Buffer.byteLength(event.data, 'utf8');
      const parsed = JSON.parse(event.data);
      if (parsed.type === 'ack') {
        bot.acked = true;
        joined += 1;
        console.log(
          `[bots] ${parsed.name} joined as player ${parsed.playerId} (${joined}/${COUNT})`,
        );
      }
      if (parsed.type === 'error') console.warn(`[bots] bot ${index + 1}: ${parsed.reason}`);
      return;
    }
    if (event.data instanceof ArrayBuffer) bot.receivedBytes += event.data.byteLength;
  });
  socket.addEventListener('close', (event) => {
    if (bot.acked) joined -= 1;
    bot.acked = false;
    console.warn(`[bots] bot ${index + 1} closed: code=${event.code} (${joined}/${COUNT} joined)`);
  });
  socket.addEventListener('error', () => {});
}

for (let index = 0; index < COUNT; index += 1) startBot(index);

const startedAtMs = Date.now();
setInterval(() => {
  const t = (Date.now() - startedAtMs) / 1000;
  for (const bot of bots) {
    if (!bot.acked || bot.socket.readyState !== WebSocket.OPEN) continue;
    const speedMps = 1.4;
    const angle = bot.phase + (t * speedMps) / bot.radiusM;
    const x = SPAWN_X + Math.cos(angle) * bot.radiusM;
    const z = SPAWN_Z + Math.sin(angle) * bot.radiusM;
    const vx = -Math.sin(angle) * speedMps;
    const vz = Math.cos(angle) * speedMps;
    encodeSnapshot(bot.view, 0, x, 12, z, Math.atan2(vx, vz), vx, vz);
    bot.socket.send(bot.view.buffer);
  }
}, 1000 / RATE_HZ);

if (BRAWL) {
  // Every second, each bot has a ~50% chance of throwing a jab: half the room brawling,
  // well inside the 10/s per-member event sub-limit.
  setInterval(() => {
    for (const bot of bots) {
      if (!bot.acked || bot.socket.readyState !== WebSocket.OPEN) continue;
      if (Math.random() < 0.5) {
        bot.socket.send(JSON.stringify({ type: 'event', event: { kind: 'swing', clip: 'punch' } }));
      }
    }
  }, 1000);
}

if (STATS) {
  let lastTotals = 0;
  let lastAtMs = Date.now();
  setInterval(() => {
    const total = bots.reduce((sum, bot) => sum + bot.receivedBytes, 0);
    const nowMs = Date.now();
    const perSecond = ((total - lastTotals) / (nowMs - lastAtMs)) * 1000;
    const live = bots.filter((bot) => bot.acked).length;
    const perClient = live > 0 ? perSecond / live : 0;
    console.log(
      `[bots] downstream: ${(perSecond / 1024).toFixed(1)} KB/s total · ` +
        `${(perClient / 1024).toFixed(2)} KB/s per client · ${live} joined`,
    );
    lastTotals = total;
    lastAtMs = nowMs;
  }, 5000);
}
