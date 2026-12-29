import { newJackpot, restoreJackpot, packJackpot } from '../src/pinball.js';
import { boundedVRMuzzle } from '../src/vr-input.js';
import { unpackInput, SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../src/net-codec.js';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import {
  BOT_NAMES, DEFAULT_MAP_PLAYER_LIMIT, mapPlayerLimit, LOBBY_MAPS as MAPS, mapMatchTime,
  SANCTUM_PORTALS, WEAPON_IDS, WORLD_EVENT_IDS,
} from '../src/map-rules.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..');
const serviceWorkerBuildId = String(
  process.env.RAILWAY_GIT_COMMIT_SHA ||
  process.env.RAILWAY_DEPLOYMENT_ID ||
  `local-${Date.now()}`,
).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
const serviceWorkerSource = readFileSync(join(ROOT, 'sw.js'), 'utf8')
  .replaceAll('__BUILD_ID__', serviceWorkerBuildId);
const PORT = Number(process.env.PORT || 3000);
const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL || '';
let leaderboardPool = databaseUrl ? new Pool({
  connectionString: databaseUrl,
  ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : undefined,
  max: 5,
}) : null;
const memoryLeaderboard = [];
let memoryLeaderboardId = 1;
const leaderboardReady = initializeLeaderboard().catch(async (err) => {
  console.error('PostgreSQL leaderboard unavailable; using memory storage:', err.message);
  const failedPool = leaderboardPool;
  leaderboardPool = null;
  await failedPool?.end().catch(() => {});
});

const envSeconds = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};
const matchSeconds = map => envSeconds('MATCH_TIME', mapMatchTime(map.id));
const VOTE_TIME = envSeconds('VOTE_TIME', 10);
const PODIUM_TIME = envSeconds('PODIUM_TIME', 15);
const MAX_LOBBIES = 5;
const SLOTS = DEFAULT_MAP_PLAYER_LIMIT;
const TICK_HZ = 30;
const SNAPSHOT_HZ = 40;
const RESPAWN_TIME = 3;
const STALE_CONNECTION_MS = 3 * 60 * 1000;
const EMPTY_LOBBY_GRACE_MS = 60 * 1000;
const HOST_SNAPSHOT_TIMEOUT_MS = Math.max(100, Number(process.env.HOST_SNAPSHOT_TIMEOUT_MS) || 5000);
const HOST_INITIAL_SNAPSHOT_TIMEOUT_MS = Math.max(
  HOST_SNAPSHOT_TIMEOUT_MS,
  Number(process.env.HOST_INITIAL_SNAPSHOT_TIMEOUT_MS) || 20000,
);
const RECONNECT_GRACE_MS = 12 * 1000;
const MAX_INPUTS_PER_SECOND = 140;
const MAX_SNAPSHOTS_PER_SECOND = 75;
const MAX_CONTROL_MESSAGES_PER_SECOND = 12;
const MAX_SIGNAL_MESSAGES_PER_SECOND = 40;
const MAX_CHAT_MESSAGES_PER_SECOND = 3;
const MAX_OUTBOUND_STATE_BUFFER_BYTES = Math.max(
  16 * 1024,
  Number(process.env.MAX_OUTBOUND_STATE_BUFFER_BYTES) || 128 * 1024,
);
const MAX_PENDING_STATE_EVENTS = 96;
const DURABLE_WORLD_EVENT_TYPES = new Set(['meteor', 'comet-spawn', 'comet-impact']);
const CHAT_MAX_LENGTH = 120;
const INPUT_POSITION_SLOP = 3;
const INPUT_MAX_METERS_PER_SECOND = 140;
const SHOT_ORIGIN_MAX_OFFSET = 12;
const COLORS = ['#5cb3ff', '#ff5c5c', '#6dff6d', '#ff8ce6', '#4dffd2', '#ff9c40', '#b06dff', '#e8e8f0'];
const MODES = ['ffa', 'tdm'];
const DEFAULT_MODE = 'ffa';
const TEAM_COLORS = { blue: '#5cb3ff', red: '#ff5c5c' };
const PROFANITY = /\b(?:asshole|bastard|bitch|bullshit|cock|cunt|damn|dick|fuck(?:er|ing)?|motherfucker|nigg(?:er|a)|piss|shit|slut|wanker|whore)\b/gi;
const LEADERBOARD_MAP_IDS = new Set(MAPS.map(map => map.id));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

const connections = new Map();
const lobbies = new Map();
const reconnectReservations = new Map();
let nextLobbyNum = 1;

async function initializeLeaderboard() {
  if (!leaderboardPool) return;
  await leaderboardPool.query(`
    CREATE TABLE IF NOT EXISTS leaderboard_scores (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(18) NOT NULL,
      score INTEGER NOT NULL CHECK (score >= 0 AND score <= 500000),
      map_id VARCHAR(32) NOT NULL,
      game_type VARCHAR(3) NOT NULL CHECK (game_type IN ('ffa', 'tdm')),
      play_type VARCHAR(12) NOT NULL CHECK (play_type IN ('single', 'multiplayer')),
      awards JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await leaderboardPool.query(`
    ALTER TABLE leaderboard_scores
    ADD COLUMN IF NOT EXISTS awards JSONB NOT NULL DEFAULT '{}'::jsonb
  `);
  await leaderboardPool.query(`
    CREATE INDEX IF NOT EXISTS leaderboard_scores_rank_idx
    ON leaderboard_scores (score DESC, created_at ASC, id ASC)
  `);
}

function leaderboardRow(row, rank) {
  return {
    rank,
    name: row.name,
    score: Number(row.score),
    map: row.map_id,
    gameType: row.game_type,
    playType: row.play_type,
    awards: sanitizeAwards(row.awards),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

async function getLeaderboard() {
  await leaderboardReady;
  if (leaderboardPool) {
    const { rows } = await leaderboardPool.query(`
      SELECT id, name, score, map_id, game_type, play_type, awards, created_at
      FROM leaderboard_scores
      ORDER BY score DESC, created_at ASC, id ASC
      LIMIT 100
    `);
    return rows.map((row, i) => leaderboardRow(row, i + 1));
  }
  return [...memoryLeaderboard]
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, 100)
    .map((row, i) => leaderboardRow(row, i + 1));
}

async function addLeaderboardScore(entry) {
  await leaderboardReady;
  if (leaderboardPool) {
    const client = await leaderboardPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(1414213562)');
      const inserted = await client.query(`
        INSERT INTO leaderboard_scores (name, score, map_id, game_type, play_type, awards)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb)
        RETURNING id
      `, [entry.name, entry.score, entry.map, entry.gameType, entry.playType, JSON.stringify(entry.awards)]);
      const id = inserted.rows[0].id;
      await client.query(`
        DELETE FROM leaderboard_scores
        WHERE id NOT IN (
          SELECT id FROM leaderboard_scores
          ORDER BY score DESC, created_at ASC, id ASC
          LIMIT 100
        )
      `);
      const ranked = await client.query(`
        SELECT rank FROM (
          SELECT id, ROW_NUMBER() OVER (ORDER BY score DESC, created_at ASC, id ASC) AS rank
          FROM leaderboard_scores
        ) scores WHERE id = $1
      `, [id]);
      await client.query('COMMIT');
      return ranked.rows[0] ? Number(ranked.rows[0].rank) : null;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  const row = {
    id: memoryLeaderboardId++,
    ...entry,
    map_id: entry.map,
    game_type: entry.gameType,
    play_type: entry.playType,
    awards: entry.awards,
    created_at: new Date().toISOString(),
  };
  memoryLeaderboard.push(row);
  memoryLeaderboard.sort((a, b) => b.score - a.score || a.id - b.id);
  memoryLeaderboard.splice(100);
  const index = memoryLeaderboard.findIndex(candidate => candidate.id === row.id);
  return index >= 0 ? index + 1 : null;
}

function cleanLeaderboardName(value) {
  const clean = String(value || '').replace(/[<>\u0000-\u001f]/g, '').replace(PROFANITY, '****').trim();
  return clean.slice(0, 18);
}

function cleanScorePayload(body) {
  const name = cleanLeaderboardName(body?.name);
  const score = Number(body?.score);
  const map = String(body?.map || '');
  const gameType = String(body?.gameType || '');
  const playType = String(body?.playType || '');
  const awards = sanitizeAwards(body?.awards);
  if (!name || !Number.isInteger(score) || score < 0 || score > 500000 ||
      !LEADERBOARD_MAP_IDS.has(map) || !MODES.includes(gameType) || !['single', 'multiplayer'].includes(playType)) return null;
  return { name, score, map, gameType, playType, awards };
}

async function readJsonBody(req, limit = 4096) {
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

// Share compression work across concurrent cold starts. Revalidate on local edits.
const gzipAsync = promisify(gzip);
const encodedFiles = new Map();
function compressedFile(path, tag) {
  const cached = encodedFiles.get(path);
  if (cached?.tag === tag) return cached.body;
  const body = readFile(path).then(bytes => gzipAsync(bytes, { level: 5 }));
  encodedFiles.set(path, { tag, body });
  body.catch(() => {
    if (encodedFiles.get(path)?.body === body) encodedFiles.delete(path);
  });
  return body;
}

async function serveRequest(req, res) {
  if (req.url === '/healthz') {
    sendJson(res, 200, {
      ok: true,
      lobbies: lobbies.size,
      players: connections.size,
      leaderboard: leaderboardPool ? 'postgres' : 'memory',
    });
    return;
  }
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/sw.js') {
    const body = Buffer.from(serviceWorkerSource);
    res.writeHead(200, {
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': body.byteLength,
      'service-worker-allowed': '/',
    });
    if (req.method === 'HEAD') res.end();
    else res.end(body);
    return;
  }
  if (url.pathname === '/api/leaderboard' && req.method === 'GET') {
    const entries = await getLeaderboard();
    const hasRequestedScore = url.searchParams.has('score');
    const requestedScore = hasRequestedScore ? Number(url.searchParams.get('score')) : NaN;
    const cutoff = entries.length < 100 ? null : entries[99].score;
    const qualifies = Number.isInteger(requestedScore) && requestedScore >= 0
      ? entries.length < 100 || requestedScore > cutoff
      : undefined;
    sendJson(res, 200, {
      entries,
      cutoff,
      ...(qualifies === undefined ? {} : { qualifies }),
      storage: leaderboardPool ? 'postgres' : 'memory',
    });
    return;
  }
  if (url.pathname === '/api/leaderboard' && req.method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { error: 'Invalid request body' });
      return;
    }
    const entry = cleanScorePayload(body);
    if (!entry) {
      sendJson(res, 400, { error: 'Invalid high score' });
      return;
    }
    const current = await getLeaderboard();
    const cutoff = current.length < 100 ? null : current[99].score;
    if (current.length >= 100 && entry.score <= cutoff) {
      sendJson(res, 409, { error: 'Score no longer qualifies', cutoff });
      return;
    }
    const rank = await addLeaderboardScore(entry);
    if (!rank) {
      sendJson(res, 409, { error: 'Score no longer qualifies' });
      return;
    }
    sendJson(res, 201, { ok: true, rank });
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }
  let file;
  try {
    file = normalize(url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname));
  } catch {
    res.writeHead(400).end();
    return;
  }
  const full = resolve(join(ROOT, file));
  const isPublic = /^\/(?:index\.html|manifest\.webmanifest|(?:src|assets|textures|music|tools|docs)\/.+)$/.test(file)
    && !file.includes('/.') && !file.includes('\0');
  const stat = isPublic && full.startsWith(ROOT + '/') && existsSync(full) && statSync(full);
  if (!stat || !stat.isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = extname(full).toLowerCase();
  const size = stat.size;
  const range = req.headers.range;
  const compressible = size > 1024 && size <= 4 * 1024 * 1024 &&
    ['.js', '.html', '.css', '.svg', '.json'].includes(ext);
  const etag = `W/"${size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
  const headers = {
    'content-type': MIME[ext] || 'application/octet-stream',
    'cache-control': 'public, no-cache',
    'accept-ranges': 'bytes',
    etag,
  };
  if (compressible) headers.vary = 'Accept-Encoding';
  if (req.headers['if-none-match'] === etag && !range) {
    res.writeHead(304, headers).end();
    return;
  }
  if (compressible && !range && /(?:^|,)\s*gzip\s*(?:;\s*q=(?!0(?:\.0*)?\s*(?:,|$))[0-9.]+)?\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '')) {
    const bytes = await compressedFile(full, etag);
    res.writeHead(200, { ...headers, 'content-encoding': 'gzip', 'content-length': bytes.length });
    res.end(req.method === 'HEAD' ? undefined : bytes);
    return;
  }
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    let start;
    let end;
    if (match && (match[1] || match[2])) {
      if (match[1]) {
        start = Number(match[1]);
        end = match[2] ? Number(match[2]) : size - 1;
      } else {
        const suffixLength = Number(match[2]);
        start = Math.max(0, size - suffixLength);
        end = size - 1;
      }
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) {
      res.writeHead(416, { ...headers, 'content-range': `bytes */${size}` });
      res.end();
      return;
    }
    end = Math.min(end, size - 1);
    res.writeHead(206, {
      ...headers,
      'content-range': `bytes ${start}-${end}/${size}`,
      'content-length': end - start + 1,
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(full, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, 'content-length': size });
  if (req.method === 'HEAD') res.end();
  else createReadStream(full).pipe(res);
}

const httpServer = createServer((req, res) => {
  serveRequest(req, res).catch((err) => {
    console.error('Request failed:', err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Server error' });
    else res.end();
  });
});
httpServer.on('upgrade', (req, socket) => {
  if (new URL(req.url, `http://${req.headers.host}`).pathname !== '/ws') {
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
  socket.setNoDelay?.(true);
  socket.setKeepAlive?.(true, 30000);
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '',
    '',
  ].join('\r\n'));

  const conn = {
    id: randomUUID(),
    socket,
    name: 'Player',
    lobbyId: null,
    slotId: null,
    buffer: Buffer.alloc(0),
    alive: true,
    lastSeen: Date.now(),
    rateWindows: new Map(),
  };
  connections.set(conn.id, conn);
  socket.on('data', (chunk) => onData(conn, chunk));
  socket.on('end', () => disconnect(conn));
  socket.on('close', () => disconnect(conn));
  socket.on('error', () => disconnect(conn));
  send(conn, { type: 'welcome', id: conn.id, compact: 1, serverTime: Date.now() });
});

function onData(conn, chunk) {
  conn.buffer = Buffer.concat([conn.buffer, chunk]);
  while (conn.buffer.length >= 2) {
    const b0 = conn.buffer[0];
    const b1 = conn.buffer[1];
    const opcode = b0 & 0x0f;
    let len = b1 & 0x7f;
    let off = 2;
    if (len === 126) {
      if (conn.buffer.length < 4) return;
      len = conn.buffer.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      close(conn);
      return;
    }
    const masked = (b1 & 0x80) !== 0;
    if (!masked) return close(conn);
    if (conn.buffer.length < off + 4 + len) return;
    const mask = conn.buffer.subarray(off, off + 4);
    off += 4;
    const payload = Buffer.alloc(len);
    for (let i = 0; i < len; i++) payload[i] = conn.buffer[off + i] ^ mask[i % 4];
    conn.buffer = conn.buffer.subarray(off + len);
    if (opcode === 0x8) {
      close(conn);
      return;
    }
    if (opcode !== 0x1) continue;
    try {
      handleMessage(conn, JSON.parse(payload.toString('utf8')));
    } catch {
      send(conn, { type: 'error', message: 'Bad message' });
    }
  }
}

function frame(data) {
  const body = Buffer.from(JSON.stringify(data));
  if (body.length < 126) return Buffer.concat([Buffer.from([0x81, body.length]), body]);
  if (body.length > 65535) {
    const head = Buffer.alloc(10);
    head[0] = 0x81;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(body.length), 2);
    return Buffer.concat([head, body]);
  }
  const head = Buffer.alloc(4);
  head[0] = 0x81;
  head[1] = 126;
  head.writeUInt16BE(body.length, 2);
  return Buffer.concat([head, body]);
}

function congested(conn) {
  return conn.socket.writableNeedDrain || conn.socket.writableLength > MAX_OUTBOUND_STATE_BUFFER_BYTES;
}

function send(conn, data) {
  if (!conn.alive || conn.socket.destroyed) return false;
  conn.socket.write(Buffer.isBuffer(data) ? data : frame(data));
  return true;
}

function close(conn) {
  if (!conn.alive) return;
  conn.alive = false;
  conn.socket.end();
  disconnect(conn);
}

function disconnect(conn) {
  if (!connections.has(conn.id)) return;
  conn.alive = false;
  leaveLobby(conn, true);
  connections.delete(conn.id);
}

function handleMessage(conn, rawMsg) {
  if (!rawMsg || typeof rawMsg !== 'object') return;
  const msg = rawMsg.t === 'i' ? unpackInput(rawMsg) : rawMsg;
  if (!msg || typeof msg.type !== 'string') return;
  conn.lastSeen = Date.now();
  const rateLimit = msg.type === 'input' ? MAX_INPUTS_PER_SECOND
    : msg.type === 'hostSnapshot' ? MAX_SNAPSHOTS_PER_SECOND
      : msg.type === 'rtcSignal' ? MAX_SIGNAL_MESSAGES_PER_SECOND
        : msg.type === 'chat' ? MAX_CHAT_MESSAGES_PER_SECOND
          : MAX_CONTROL_MESSAGES_PER_SECOND;
  if (!allowMessage(conn, msg.type, rateLimit)) return;
  if (msg.type === 'hello') {
    conn.compact = msg.compact === 1;
    conn.name = cleanName(msg.name);
    conn.preferred = BOT_NAMES.includes(msg.preferred) ? msg.preferred : null;
    conn.resumeToken = cleanResumeToken(msg.resumeToken);
    if (conn.lobbyId) return;
    const requested = lobbies.get(String(msg.lobbyId || ''));
    if (msg.createRoom === true) {
      if ([...lobbies.values()].filter(l => l.humanCount() > 0).length >= MAX_LOBBIES) {
        send(conn, { type: 'error', message: 'All rooms are busy. Try again in a minute.' });
        return;
      }
      joinLobby(conn, createLobby(true).id);
    } else if (msg.room) {
      const code = String(msg.room).trim().toUpperCase();
      const room = lobbies.get('room-' + code);
      if (room?.roomCode === code) joinLobby(conn, room.id);
      else send(conn, { type: 'error', message: 'Room not found. Check the code.' });
    } else if (requested && !requested.roomCode) joinLobby(conn, requested.id);
    else autoJoin(conn);
  } else if (msg.type === 'joinLobby') {
    const lobby = lobbies.get(String(msg.lobbyId || ''));
    if (!lobby || lobby.roomCode || conn.lobbyId) return;
    joinLobby(conn, lobby.id);
  } else if (msg.type === 'startRoom') {
    const lobby = lobbies.get(conn.lobbyId);
    if (lobby?.roomCode && lobby.hostConnId === conn.id && lobby.phase === 'voting') {
      setPhase(lobby, 'playing');
    }
  } else if (msg.type === 'voteMap') {
    const lobby = lobbies.get(conn.lobbyId);
    const map = MAPS.find(m => m.id === msg.mapId);
    if (!lobby || lobby.phase !== 'voting' || !map) return;
    const limit = mapPlayerLimit(map);
    if (lobbyOccupiedSeats(lobby) > limit) {
      send(conn, { type: 'error', message: `${map.name} supports up to ${limit} players.` });
      return;
    }
    lobby.votes.set(conn.id, map.id);
    broadcastLobbyMeta(lobby);
  } else if (msg.type === 'voteMode') {
    const lobby = lobbies.get(conn.lobbyId);
    if (!lobby || lobby.phase !== 'voting' || !MODES.includes(msg.mode)) return;
    lobby.modeVotes.set(conn.id, msg.mode);
    broadcastLobbyMeta(lobby);
  } else if (msg.type === 'chat') {
    const lobby = lobbies.get(conn.lobbyId);
    const slot = lobby?.slots.find(s => s.connId === conn.id);
    const text = cleanChat(msg.text);
    if (!slot || !slot.human || !text) return;
    broadcast(lobby, { type: 'chat', name: slot.name, text });
  } else if (msg.type === 'input') {
    const lobby = lobbies.get(conn.lobbyId);
    const slot = lobby?.slots.find(s => s.connId === conn.id);
    if (!slot || !slot.human || lobby.phase !== 'playing') return;
    if (Math.floor(finite(msg.authorityEpoch, -1)) !== lobby.authorityEpoch) return;
    const seq = Math.floor(finite(msg.seq, -1));
    if (seq <= (slot.lastInputSeq ?? -1)) return;
    const pos = sanitizePos(msg.pos, lobby.map);
    const now = Date.now();
    if (!pos || !plausibleInputPosition(slot, pos, now, lobby.map)) return;
    const sampledAt = Math.max(now - 2000, Math.min(now + 100, finite(msg.sampledAt, now)));
    const weapon = String(msg.weapon || slot.weapon || 'blaster');
    const input = {
      seq,
      life: clampInt(msg.life, 0, 999),
      motionEpoch: Math.max(-1000000, Math.min(1000000, Math.trunc(finite(msg.motionEpoch, 0)))),
      ...(Array.isArray(msg.shots) ? { shots: msg.shots.slice(0,32).filter(s =>
        Number.isSafeInteger(s?.seq) && s.seq > 0 && WEAPON_IDS.has(s.weapon)).map(s => {
          const rawShotPos = s.pos ? sanitizePos(s.pos, lobby.map) : null;
          const shotPos = rawShotPos && distance3(rawShotPos, pos) <= SHOT_ORIGIN_MAX_OFFSET
            ? rawShotPos
            : null;
          return {
            seq:s.seq, weapon:s.weapon, life:clampInt(s.life,0,999),
            sampledAt: Math.max(now-10000,Math.min(now+100,finite(s.sampledAt,now))),
            ...(Number.isFinite(s.interpDelay) ? { interpDelay: Math.max(0, Math.min(0.22, s.interpDelay)) } : {}),
            ...(shotPos ? { pos: shotPos } : {}),
            aim:sanitizeUnitVec(s.aim,{x:0,y:0,z:-1}),
            up:sanitizeUnitVec(s.up,{x:0,y:1,z:0}),
            ...(boundedVRMuzzle(s.vrMuzzle) ? {vrMuzzle: boundedVRMuzzle(s.vrMuzzle)} : {}),
            ...(s.handSide === -1 || s.handSide === 1 ? {handSide:s.handSide} : {}),
          };
        }) } : {}),
      yaw: finite(msg.yaw, slot.yaw),
      pitch: Math.max(-1.55, Math.min(1.55, finite(msg.pitch, slot.pitch))),
      up: sanitizeUnitVec(msg.up, slot.up || { x: 0, y: 1, z: 0 }),
      aim: sanitizeUnitVec(msg.aim, slot.aim || { x: 0, y: 0, z: -1 }),
      firing: !!msg.firing,
      warmupRemaining: weapon === 'whomper' ? Math.max(0,Math.min(5,finite(msg.warmupRemaining,0))) : 0,
      weapon: WEAPON_IDS.has(weapon) ? weapon : 'blaster',
      jetpackActive: msg.jetpackActive === true,
      sampledAt,
      pos,
      vel: sanitizeVel(msg.vel),
      grounded: typeof msg.grounded === 'boolean' ? msg.grounded : undefined,
      grinding: msg.grounded === true && msg.grinding === true,
      grappleAnchor: sanitizeGrappleAnchor(msg.grappleAnchor, lobby.map, pos),
      alive: slot.alive !== false,
    };
    slot.input = input;
    slot.up = input.up;
    slot.aim = input.aim;
    slot.lastInputAt = now;
    slot.lastInputPos = pos;
    slot.lastInputSeq = seq;
    if (lobby.hostConnId && lobby.hostConnId !== conn.id) {
      const host = connections.get(lobby.hostConnId);
      if (host) send(host, {
        type: 'remoteInput', authorityEpoch: lobby.authorityEpoch,
        slotId: slot.id, connId: conn.id, name: slot.name, input,
      });
    }
  } else if (msg.type === 'hostSnapshot') {
    const lobby = lobbies.get(conn.lobbyId);
    if (!lobby || lobby.hostConnId !== conn.id || lobby.phase !== 'playing') return;
    const authorityEpoch = Math.floor(finite(msg.authorityEpoch, -1));
    const snapshotSeq = Math.floor(finite(msg.seq, -1));
    if (authorityEpoch !== lobby.authorityEpoch || snapshotSeq <= lobby.lastHostSnapshotSeq) return;
    const firstSnapshotForAuthority = lobby.lastHostSnapshotSeq < 0;
    const hostLoadingMs = firstSnapshotForAuthority
      ? Math.max(0, Date.now() - lobby.lastHostSnapshotAt)
      : 0;
    let payload = msg.snapshot;
    if (conn.compact && (payload?.t === 'sk' || payload?.t === 'sd')) {
      if (payload.q !== snapshotSeq || payload.e !== authorityEpoch) return;
      conn.decoder ||= new SnapshotDeltaDecoder();
      payload = conn.decoder.decode(payload);
      if (!payload) {
        send(conn, { type: 'requestKeyframe', authorityEpoch });
        return;
      }
    }
    const snap = sanitizeHostSnapshot(payload, lobby, snapshotSeq);
    if (snap) {
      let phaseDeadlineAdjusted = false;
      if (firstSnapshotForAuthority && hostLoadingMs > 0) {
        lobby.phaseEndsAt += hostLoadingMs;
        snap.phaseEndsAt = lobby.phaseEndsAt;
        phaseDeadlineAdjusted = true;
      }
      lobby.lastHostSnapshotAt = Date.now();
      lobby.lastHostSnapshotSeq = snapshotSeq;
      lobby.staleHostIds?.delete(conn.id);
      lobby.latestSnapshot = snap;
      mergeHostSnapshot(lobby, snap);
      // Guests receive the adjusted deadline inside the snapshot, but the host
      // does not receive its own snapshots. Reuse the existing lobby metadata
      // message so the authority also keeps the full round clock after loading.
      if (phaseDeadlineAdjusted) broadcastLobbyMeta(lobby);
      broadcastSnapshotExcept(lobby, snap, conn.id, Array.isArray(msg.direct) ? msg.direct.slice(0, SLOTS) : []);
    }
  } else if (msg.type === 'requestRelay') {
    const lobby = lobbies.get(conn.lobbyId);
    if (!lobby || lobby.phase !== 'playing' || lobby.authorityEpoch !== msg.authorityEpoch) return;
    const host = connections.get(lobby.hostConnId);
    if (host && host !== conn) send(host, {
      type: 'requestRelay', from: conn.id, authorityEpoch: lobby.authorityEpoch,
    });
  } else if (msg.type === 'rtcSignal') {
    const lobby = lobbies.get(conn.lobbyId);
    if (!lobby || lobby.phase !== 'playing') return;
    if (Math.floor(finite(msg.authorityEpoch, -1)) !== lobby.authorityEpoch) return;
    const targetId = String(msg.to || '');
    const target = connections.get(targetId);
    if (!target || target.lobbyId !== lobby.id || target.id === conn.id) return;
    if (conn.id !== lobby.hostConnId && target.id !== lobby.hostConnId) return;
    if (!msg.signal || typeof msg.signal !== 'object') return;
    if (JSON.stringify(msg.signal).length > 16384) return;
    send(target, {
      type: 'rtcSignal',
      from: conn.id,
      fromSlotId: conn.slotId,
      authorityEpoch: lobby.authorityEpoch,
      signal: msg.signal,
    });
  } else if (msg.type === 'leaveLobby') {
    leaveLobby(conn);
  } else if (msg.type === 'ping') {
    send(conn, { type: 'pong', t: msg.t, serverTime: Date.now() });
  }
}

function allowMessage(conn, type, limit) {
  const now = Date.now();
  let window = conn.rateWindows.get(type);
  if (!window || now - window.startedAt >= 1000) {
    window = { startedAt: now, count: 0 };
    conn.rateWindows.set(type, window);
  }
  window.count++;
  return window.count <= limit;
}

function cleanName(name) {
  return String(name || 'Player').replace(/[^\w .'-]/g, '').trim().slice(0, 18) || 'Player';
}

function cleanChat(text) {
  return String(text || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CHAT_MAX_LENGTH)
    .replace(PROFANITY, match => '*'.repeat(match.length));
}

function cleanResumeToken(token) {
  const value = String(token || '').trim();
  return /^[a-zA-Z0-9_-]{16,96}$/.test(value) ? value : null;
}

function finite(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function sanitizePos(pos, map) {
  const bounds = map?.bounds || 70;
  const bx = Number.isFinite(bounds?.x) ? bounds.x : bounds;
  const bz = Number.isFinite(bounds?.z) ? bounds.z : bounds;
  if (!pos || typeof pos !== 'object') return null;
  return {
    x: Math.max(-bx, Math.min(bx, finite(pos.x, 0))),
    y: Math.max(-200, Math.min(260, finite(pos.y, 0))),
    z: Math.max(-bz, Math.min(bz, finite(pos.z, 0))),
  };
}

function sanitizeVel(vel) {
  if (!vel || typeof vel !== 'object') return { x: 0, y: 0, z: 0 };
  return {
    x: Math.max(-120, Math.min(120, finite(vel.x, 0))),
    y: Math.max(-160, Math.min(160, finite(vel.y, 0))),
    z: Math.max(-120, Math.min(120, finite(vel.z, 0))),
  };
}

function sanitizeGrappleAnchor(anchor, map, playerPos) {
  if (map?.id !== 'canopy' || !anchor || !playerPos) return null;
  const point = sanitizePos(anchor, map);
  if (!point || distance3(point, playerPos) > 116) return null;
  return point;
}

function plausibleBloomRecursiveJump(from, to, maxDistance) {
  const innerHalf = 7;
  const outerHalf = 36;
  const scale = outerHalf / innerHalf;
  const slop = 1.5;
  const positionNorm = pos => Math.max(Math.abs(pos.x), Math.abs(pos.y), Math.abs(pos.z));
  const fromNorm = positionNorm(from);

  // Undo each of the two legal similarity transforms. If that inferred raw
  // endpoint was reachable from the last accepted position and crossed the
  // matching boundary, the large network-space jump is only Bloom wrapping.
  for (const factor of [scale, 1 / scale]) {
    const inverse = 1 / factor;
    const raw = {
      x: to.x * inverse,
      y: to.y * inverse,
      z: to.z * inverse,
    };
    const rawNorm = positionNorm(raw);
    const crossed = factor > 1
      ? fromNorm >= innerHalf - 0.25 && rawNorm < innerHalf + 0.25
      : fromNorm <= outerHalf + 0.25 && rawNorm > outerHalf - 0.25;
    if (!crossed) continue;
    const rawDistance = Math.hypot(raw.x - from.x, raw.y - from.y, raw.z - from.z);
    if (rawDistance <= maxDistance + slop) return true;
  }
  return false;
}

function plausibleSanctumPortalJump(from, to, maxDistance) {
  for (const portal of SANCTUM_PORTALS) {
    const inPos = { x: portal.x, y: 0.1, z: portal.triggerZ };
    const outPos = { x: portal.outX, y: 0.1, z: portal.outZ };
    if (distance3(from, inPos) <= maxDistance + 8 &&
        distance3(to, outPos) <= maxDistance + 6) {
      return true;
    }
  }
  return false;
}

function plausibleInputPosition(slot, pos, now, map) {
  if (!slot.lastInputPos || !slot.lastInputAt) return true;
  // Input snapshots are intentionally shed while a client's WebSocket queue is
  // congested. Scale the same velocity bound over the actual accepted-input
  // gap so the first recovery keyframe cannot be rejected forever. The reconnect
  // window is a finite ceiling; at the configured speed it already spans every
  // arena, so longer silence does not grant additional movement authority.
  const dt = Math.max(
    1 / 120,
    Math.min(RECONNECT_GRACE_MS / 1000, (now - slot.lastInputAt) / 1000),
  );
  const maxDistance = INPUT_POSITION_SLOP + INPUT_MAX_METERS_PER_SECOND * dt;
  if (distance3(pos, slot.lastInputPos) <= maxDistance) return true;
  // The host owns spawn/respawn placement. A newly joined guest can therefore
  // receive a host snapshot at a different valid spawn than the server picked
  // when reserving its slot. Accept movement from either the last guest input
  // or the latest host-authoritative position so that handoff cannot strand
  // the guest at an obsolete spawn.
  if (slot.pos && distance3(pos, slot.pos) <= maxDistance) return true;
  if (map?.id === 'sanctum' && plausibleSanctumPortalJump(slot.lastInputPos, pos, maxDistance)) return true;
  return map?.id === 'bloom' && plausibleBloomRecursiveJump(slot.lastInputPos, pos, maxDistance);
}

function sanitizeUnitVec(vec, fallback) {
  if (!vec || typeof vec !== 'object') return fallback;
  const x = Math.max(-1, Math.min(1, finite(vec.x, fallback.x)));
  const y = Math.max(-1, Math.min(1, finite(vec.y, fallback.y)));
  const z = Math.max(-1, Math.min(1, finite(vec.z, fallback.z)));
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) return fallback;
  return { x: x / len, y: y / len, z: z / len };
}

function lobbyOccupiedSeats(lobby) {
  return lobby.slots.filter(slot => slot.human || slot.reservedToken).length;
}

function lobbyPlayerLimit(lobby) {
  return lobby.phase === 'voting' ? SLOTS : mapPlayerLimit(lobby.map);
}

function pruneOverCapacityVotes(lobby) {
  const occupied = lobbyOccupiedSeats(lobby);
  for (const [connId, mapId] of lobby.votes) {
    if (occupied > mapPlayerLimit(mapId)) lobby.votes.delete(connId);
  }
}

function autoJoin(conn) {
  const active = [...lobbies.values()].filter(l =>
    !l.roomCode && l.humanCount() > 0 && lobbyOccupiedSeats(l) < lobbyPlayerLimit(l));
  const occupied = [...lobbies.values()].filter(l => l.humanCount() > 0);
  if (active.length <= 1) {
    if (!active[0] && occupied.length >= MAX_LOBBIES) {
      send(conn, { type: 'lobbyList', lobbies: lobbyList(), full: true });
      return;
    }
    joinLobby(conn, active[0]?.id || createLobby().id);
    return;
  }
  send(conn, { type: 'lobbyList', lobbies: lobbyList(), choose: true });
}

function createLobby(privateRoom = false) {
  let roomCode = '';
  if (privateRoom) {
    do { roomCode = randomUUID().slice(0, 8).toUpperCase(); }
    while (lobbies.has('room-' + roomCode));
  }
  const id = privateRoom ? 'room-' + roomCode : `lobby-${nextLobbyNum++}`;
  const lobby = {
    id, roomCode,
    label: privateRoom ? 'Private room' : `Lobby ${id.split('-')[1]}`,
    phase: 'voting',
    phaseEndsAt: Date.now() + VOTE_TIME * 1000,
    map: MAPS[0],
    mode: DEFAULT_MODE,
    votes: new Map(),
    modeVotes: new Map(),
    latestRanked: null,
    latestScores: { blue: 0, red: 0 },
    latestSnapshot: null,
    relayEncoder: new SnapshotDeltaEncoder(),
    lastHostSnapshotAt: Date.now(),
    authorityEpoch: 1,
    lastHostSnapshotSeq: -1,
    staleHostIds: new Set(),
    slots: [],
    hostConnId: null,
    tickHandle: null,
    destroyTimer: null,
    pausedAt: null,
    lastTick: Date.now(),
    humanCount() { return this.slots.filter(s => s.human).length; },
  };
  for (let i = 0; i < SLOTS; i++) lobby.slots.push(makeBotSlot(i, lobby.map, null, lobby.mode));
  lobbies.set(id, lobby);
  startLobbyTimers(lobby);
  return lobby;
}

function teamForSlot(i, mode) {
  return mode === 'tdm' ? (i % 2 === 0 ? 'blue' : 'red') : `slot-${i}`;
}

function colorForSlot(i, team, mode) {
  return mode === 'tdm' ? TEAM_COLORS[team] : COLORS[i % COLORS.length];
}

function makeBotSlot(i, map, previousSpawnIndex = null, mode = DEFAULT_MODE, spawnCycle = []) {
  const spawn = chooseSpawn(map, previousSpawnIndex, null, spawnCycle);
  const team = teamForSlot(i, mode);
  const s = {
    id: `slot-${i}`,
    human: false,
    connId: null,
    name: BOT_NAMES[i],
    team,
    color: colorForSlot(i, team, mode),
    pos: spawn.pos,
    vel: { x: 0, y: 0, z: 0 },
    lastSpawnIndex: spawn.index,
    spawnCycle: spawn.cycle,
    yaw: Math.random() * Math.PI * 2,
    pitch: 0,
    up: { x: 0, y: 1, z: 0 },
    aim: { x: 0, y: 0, z: -1 },
    score: 0,
    kills: 0,
    deaths: 0,
    hp: 100,
    shield: 0,
    alive: true,
    respawn: 0,
    damageMult: 1,
    powerup: null,
    dualBlaster: false,
    weapon: 'blaster',
    weapons: ['blaster'],
    ammo: {},
    input: null,
    lastInputAt: 0,
    lastInputSeq: -1,
    lastInputPos: spawn.pos,
  };
  return s;
}

function resetSlotForHuman(slot, conn, lobby) {
  const idx = Number(slot.id.split('-')[1]) || 0;
  const spawn = chooseSpawn(lobby.map, slot.lastSpawnIndex, null, slot.spawnCycle);
  const team = teamForSlot(idx, lobby.mode);
  Object.assign(slot, {
    human: true,
    connId: conn.id,
    name: conn.name,
    preferred: conn.preferred,
    team,
    color: colorForSlot(idx, team, lobby.mode),
    pos: spawn.pos,
    vel: { x: 0, y: 0, z: 0 },
    lastSpawnIndex: spawn.index,
    spawnCycle: spawn.cycle,
    yaw: 0,
    pitch: 0,
    up: { x: 0, y: 1, z: 0 },
    aim: { x: 0, y: 0, z: -1 },
    score: 0,
    kills: 0,
    deaths: 0,
    hp: 100,
    shield: 0,
    alive: true,
    respawn: 0,
    damageMult: 1,
    powerup: null,
    dualBlaster: false,
    weapon: 'blaster',
    weapons: ['blaster'],
    ammo: {},
    input: null,
    lastInputAt: Date.now(),
    lastInputSeq: -1,
    lastInputPos: spawn.pos,
  });
  delete slot.reservedToken;
  clearTimeout(slot.reservationTimer);
  delete slot.reservationTimer;
}

function convertToBot(slot, lobby) {
  const idx = Number(slot.id.split('-')[1]) || 0;
  if (slot.reservedToken) reconnectReservations.delete(slot.reservedToken);
  clearTimeout(slot.reservationTimer);
  Object.assign(slot, makeBotSlot(idx, lobby.map, slot.lastSpawnIndex, lobby.mode, slot.spawnCycle), { id: slot.id });
  delete slot.reservedToken;
  delete slot.reservationTimer;
}

function joinLobby(conn, lobbyId) {
  leaveLobby(conn);
  let lobby = lobbies.get(lobbyId);
  if (!lobby) lobby = createLobby();
  clearEmptyLobbyDestroy(lobby);
  const reservation = conn.resumeToken ? reconnectReservations.get(conn.resumeToken) : null;
  const reservedSlot = reservation?.lobbyId === lobby.id && reservation.expiresAt > Date.now()
    ? lobby.slots.find(s => s.id === reservation.slotId && s.reservedToken === conn.resumeToken)
    : null;
  if (reservedSlot) {
    clearTimeout(reservedSlot.reservationTimer);
    reconnectReservations.delete(conn.resumeToken);
    reservedSlot.human = true;
    reservedSlot.connId = conn.id;
    reservedSlot.name = conn.name;
    reservedSlot.preferred = conn.preferred;
    reservedSlot.lastInputAt = Date.now();
    reservedSlot.lastInputSeq = -1;
    delete reservedSlot.reservedToken;
    delete reservedSlot.reservationTimer;
    conn.lobbyId = lobby.id;
    conn.slotId = reservedSlot.id;
    if (!lobby.hostConnId) setLobbyHost(lobby, conn.id);
    sendJoinedLobby(conn, lobby, true);
    broadcastHost(lobby);
    broadcastLobbyMeta(lobby);
    return;
  }
  if (lobby.roomCode && lobbyOccupiedSeats(lobby) >= lobbyPlayerLimit(lobby)) {
    send(conn, { type: 'error', message: 'This room is full.' });
    return;
  }
  if (lobbyOccupiedSeats(lobby) >= lobbyPlayerLimit(lobby)) {
    const occupied = [...lobbies.values()].filter(l => l.humanCount() > 0);
    if (occupied.length < MAX_LOBBIES) lobby = createLobby();
    else {
      send(conn, { type: 'lobbyList', lobbies: lobbyList(), full: true });
      return;
    }
  }
  const slot = lobby.slots.find(s => !s.human && !s.reservedToken);
  if (!slot) {
    const occupied = [...lobbies.values()].filter(l => l.humanCount() > 0);
    if (occupied.length < MAX_LOBBIES) return joinLobby(conn, createLobby().id);
    send(conn, { type: 'lobbyList', lobbies: lobbyList(), full: true });
    return;
  }
  resetSlotForHuman(slot, conn, lobby);
  pruneOverCapacityVotes(lobby);
  conn.lobbyId = lobby.id;
  conn.slotId = slot.id;
  if (!lobby.hostConnId) setLobbyHost(lobby, conn.id, false);
  sendJoinedLobby(conn, lobby, false);
  broadcastHost(lobby);
  broadcastLobbyMeta(lobby);
}

function sendJoinedLobby(conn, lobby, resumed) {
  conn.pendingStateKey = null;
  conn.decoder?.reset();
  send(conn, {
    type: 'joinedLobby',
    room: lobby.roomCode,
    lobbyId: lobby.id,
    slotId: conn.slotId,
    hostId: lobby.hostConnId,
    isHost: lobby.hostConnId === conn.id,
    phase: lobby.phase,
    mapId: lobby.map.id,
    mode: lobby.mode,
    phaseEndsAt: lobby.phaseEndsAt,
    authorityEpoch: lobby.authorityEpoch,
    resumed,
    snapshot: lobby.phase === 'playing' ? handoffSnapshot(lobby) : null,
    maps: MAPS.map(({ id, name }) => ({ id, name, maxPlayers: mapPlayerLimit(id) })),
    slots: publicSlots(lobby),
  });
}

function leaveLobby(conn, reserveForReconnect = false) {
  const lobby = lobbies.get(conn.lobbyId);
  if (!lobby) return;
  const slot = lobby.slots.find(s => s.connId === conn.id);
  if (slot && reserveForReconnect && conn.resumeToken) reserveSlot(slot, conn, lobby);
  else if (slot) convertToBot(slot, lobby);
  lobby.votes.delete(conn.id);
  lobby.modeVotes.delete(conn.id);
  if (lobby.hostConnId === conn.id) {
    const nextHost = [...connections.values()].find(c => c.lobbyId === lobby.id && c.id !== conn.id);
    setLobbyHost(lobby, nextHost?.id || null);
  }
  conn.lobbyId = null;
  conn.slotId = null;
  if (lobby.humanCount() === 0) {
    lobby.pausedAt ||= Date.now();
    scheduleEmptyLobbyDestroy(lobby);
  }
  else {
    broadcastHost(lobby);
    broadcastLobbyMeta(lobby);
  }
}

function reserveSlot(slot, conn, lobby) {
  const token = conn.resumeToken;
  slot.human = false;
  slot.connId = null;
  slot.reservedToken = token;
  const expiresAt = Date.now() + RECONNECT_GRACE_MS;
  reconnectReservations.set(token, { lobbyId: lobby.id, slotId: slot.id, expiresAt });
  clearTimeout(slot.reservationTimer);
  slot.reservationTimer = setTimeout(() => {
    if (slot.reservedToken !== token) return;
    convertToBot(slot, lobby);
    if (lobbies.has(lobby.id) && lobby.humanCount() > 0) {
      broadcastHost(lobby);
      broadcastLobbyMeta(lobby);
    }
  }, RECONNECT_GRACE_MS);
}

function scheduleEmptyLobbyDestroy(lobby) {
  if (lobby.destroyTimer) return;
  lobby.destroyTimer = setTimeout(() => {
    lobby.destroyTimer = null;
    if (lobby.humanCount() === 0) destroyLobby(lobby);
  }, EMPTY_LOBBY_GRACE_MS);
}

function clearEmptyLobbyDestroy(lobby) {
  if (!lobby) return;
  if (lobby.destroyTimer) {
    clearTimeout(lobby.destroyTimer);
    lobby.destroyTimer = null;
  }
  if (lobby.pausedAt) {
    const pausedFor = Math.max(0, Date.now() - lobby.pausedAt);
    lobby.phaseEndsAt += pausedFor;
    lobby.lastHostSnapshotAt = Date.now();
    lobby.pausedAt = null;
  }
}

function destroyLobby(lobby) {
  clearEmptyLobbyDestroy(lobby);
  clearInterval(lobby.tickHandle);
  for (const slot of lobby.slots) {
    clearTimeout(slot.reservationTimer);
    if (slot.reservedToken) reconnectReservations.delete(slot.reservedToken);
  }
  lobbies.delete(lobby.id);
}

function startLobbyTimers(lobby) {
  lobby.tickHandle = setInterval(() => tickLobby(lobby), 1000 / TICK_HZ);
}

function lobbyList() {
  return [...lobbies.values()].filter(l => !l.roomCode && l.humanCount()).map(l => ({
    id: l.id,
    label: l.label,
    humans: l.humanCount(),
    max: lobbyPlayerLimit(l),
    phase: l.phase,
    mapId: l.map.id,
    mapName: l.map.name,
    mode: l.mode,
    phaseEndsAt: l.phaseEndsAt,
    hostId: l.hostConnId,
    authorityEpoch: l.authorityEpoch,
  }));
}

function broadcastLobbyMeta(lobby) {
  const counts = Object.fromEntries(MAPS.map(m => [m.id, 0]));
  for (const mapId of lobby.votes.values()) counts[mapId] = (counts[mapId] || 0) + 1;
  const modeCounts = Object.fromEntries(MODES.map(mode => [mode, 0]));
  for (const mode of lobby.modeVotes.values()) modeCounts[mode] = (modeCounts[mode] || 0) + 1;
  broadcast(lobby, {
    type: 'lobbyMeta',
    lobby: lobbyList().find(l => l.id === lobby.id),
    votes: counts,
    phase: lobby.phase,
    mapId: lobby.map.id,
    mode: lobby.mode,
    modeVotes: modeCounts,
    phaseEndsAt: lobby.phaseEndsAt,
    hostId: lobby.hostConnId,
    authorityEpoch: lobby.authorityEpoch,
    slots: publicSlots(lobby),
  });
}

function broadcast(lobby, data) {
  for (const conn of connections.values()) {
    if (conn.lobbyId === lobby.id) send(conn, data);
  }
}

function trimStateEvents(events, limit = MAX_PENDING_STATE_EVENTS) {
  let retained = [...events];
  let excess = retained.length - limit;
  if (excess <= 0) return retained;
  for (const canDrop of [
    event => event.type === 'shot',
    event => !DURABLE_WORLD_EVENT_TYPES.has(event.type),
    () => true,
  ]) {
    if (excess <= 0) break;
    const next = [];
    for (const event of retained) {
      if (excess > 0 && canDrop(event)) {
        excess--;
        continue;
      }
      next.push(event);
    }
    retained = next;
  }
  return retained;
}

function broadcastSnapshotExcept(lobby, snap, exceptConnId, direct) {
  const guests = [];
  const stateKey = lobby.id + ':' + snap.authorityEpoch;
  let keyframe = false;
  for (const slot of lobby.slots) {
    if (!slot.connId || slot.connId === exceptConnId) continue;
    const conn = connections.get(slot.connId);
    if (!conn?.alive || conn.socket.destroyed) continue;
    if (conn.pendingStateKey !== stateKey) {
      conn.pendingStateKey = stateKey;
      conn.pendingStateEvents = [];
      conn.needsBase = true;
    }
    if (congested(conn)) {
      const durable = snap.events.filter(event => event.type !== 'shot');
      if (durable.length) {
        conn.pendingStateEvents = trimStateEvents([
          ...conn.pendingStateEvents,
          ...durable.map(event => ({ ...event, sourceSeq: snap.seq })),
        ]);
      }
      conn.needsBase = true;
      continue;
    }
    if (conn.compact && conn.needsBase) keyframe = true;
    guests.push(conn);
  }
  // Encode and frame once per wire format, even with a full room.
  let packed, compactWire, legacyWire;
  for (const conn of guests) {
    const backlog = conn.pendingStateEvents;
    let wire;
    if (conn.compact) {
      packed ||= lobby.relayEncoder.encode(snap, keyframe);
      // Keep the relay base warm without duplicating every direct movement frame.
      if (packed.t === 'sd' && !backlog.length && direct.includes(conn.slotId) &&
          snap.tick - conn.lastRelayAt < 475 && !snap.events.some(e => e.type !== 'shot')) continue;
      conn.lastRelayAt = snap.tick;
      wire = backlog.length ? frame({ ...packed, recovered: backlog }) : compactWire ||= frame(packed);
    } else {
      wire = backlog.length
        ? frame({ type: 'snapshot', ...snap, events: trimStateEvents([...backlog, ...snap.events]) })
        : legacyWire ||= frame({ type: 'snapshot', ...snap });
    }
    send(conn, wire);
    conn.needsBase = false;
    if (backlog.length) conn.pendingStateEvents = [];
  }
}

function broadcastHost(lobby) {
  const snapshot = handoffSnapshot(lobby);
  for (const conn of connections.values()) {
    if (conn.lobbyId !== lobby.id) continue;
    send(conn, {
      type: 'hostChanged',
      hostId: lobby.hostConnId,
      isHost: conn.id === lobby.hostConnId,
      authorityEpoch: lobby.authorityEpoch,
      phase: lobby.phase,
      mapId: lobby.map.id,
      mode: lobby.mode,
      phaseEndsAt: lobby.phaseEndsAt,
      slots: publicSlots(lobby),
      snapshot,
    });
  }
}

function handoffSnapshot(lobby) {
  if (!lobby?.latestSnapshot) return null;
  return {
    ...lobby.latestSnapshot,
    authorityEpoch: lobby.authorityEpoch,
    phase: lobby.phase,
    phaseEndsAt: lobby.phaseEndsAt,
    mapId: lobby.map.id,
    mode: lobby.mode,
    events: [],
  };
}

function setLobbyHost(lobby, hostConnId, bumpAuthority = true) {
  if (lobby.hostConnId === hostConnId) return;
  lobby.hostConnId = hostConnId;
  if (bumpAuthority) lobby.authorityEpoch++;
  lobby.lastHostSnapshotSeq = -1;
  lobby.lastHostSnapshotAt = Date.now();
}

function publicSlots(lobby) {
  return lobby.slots.map(s => ({
    id: s.id,
    human: s.human,
    name: s.name,
    preferred: s.human ? s.preferred : null,
    color: s.color,
    team: s.team,
    connId: s.human ? s.connId : null,
    connected: s.human,
    score: s.score || 0,
    kills: s.kills || 0,
    deaths: s.deaths || 0,
    shotAck: s.shotAck || 0,
  }));
}

function chooseVotedMap(lobby) {
  const counts = new Map();
  const occupied = lobbyOccupiedSeats(lobby);
  for (const id of lobby.votes.values()) {
    if (occupied <= mapPlayerLimit(id)) counts.set(id, (counts.get(id) || 0) + 1);
  }
  const publicMaps = MAPS.filter(map => !map.secret);
  if (counts.size === 0) return publicMaps[Math.floor(Math.random() * publicMaps.length)] || MAPS[0];
  const max = Math.max(...counts.values());
  const tied = [...counts.entries()].filter(([, c]) => c === max).map(([id]) => id);
  return MAPS.find(m => m.id === tied[Math.floor(Math.random() * tied.length)]) || MAPS[0];
}

function chooseVotedMode(lobby) {
  const counts = new Map();
  for (const mode of lobby.modeVotes.values()) counts.set(mode, (counts.get(mode) || 0) + 1);
  if (counts.size === 0) return DEFAULT_MODE;
  const max = Math.max(...counts.values());
  const tied = [...counts.entries()].filter(([, c]) => c === max).map(([mode]) => mode);
  return tied[Math.floor(Math.random() * tied.length)] || DEFAULT_MODE;
}

function setPhase(lobby, phase) {
  lobby.phase = phase;
  const now = Date.now();
  if (phase === 'voting') {
    lobby.mode = DEFAULT_MODE;
    lobby.phaseEndsAt = now + VOTE_TIME * 1000;
    lobby.votes.clear();
    lobby.modeVotes.clear();
    lobby.latestRanked = null;
    lobby.latestScores = { blue: 0, red: 0 };
    lobby.latestSnapshot = null;
    for (let i = 0; i < lobby.slots.length; i++) {
      const s = lobby.slots[i];
      if (!s.human) Object.assign(s, makeBotSlot(i, lobby.map, s.lastSpawnIndex, lobby.mode, s.spawnCycle), { id: s.id });
    }
  } else if (phase === 'playing') {
    lobby.map = chooseVotedMap(lobby);
    lobby.mode = chooseVotedMode(lobby);
    lobby.phaseEndsAt = now + matchSeconds(lobby.map) * 1000;
    lobby.latestRanked = null;
    lobby.latestScores = { blue: 0, red: 0 };
    lobby.latestSnapshot = null;
    lobby.lastHostSnapshotAt = now;
    lobby.authorityEpoch++;
    lobby.lastHostSnapshotSeq = -1;
    lobby.staleHostIds.clear();
    const usedSpawns = new Set();
    for (let i = 0; i < lobby.slots.length; i++) {
      const s = lobby.slots[i];
      const spawn = chooseSpawn(lobby.map, s.lastSpawnIndex, usedSpawns, s.spawnCycle);
      const team = teamForSlot(i, lobby.mode);
      usedSpawns.add(spawn.index);
      s.team = team;
      s.color = colorForSlot(i, team, lobby.mode);
      s.pos = spawn.pos;
      s.vel = { x: 0, y: 0, z: 0 };
      s.lastSpawnIndex = spawn.index;
      s.spawnCycle = spawn.cycle;
      s.hp = 100;
      s.shield = 0;
      s.alive = true;
      s.respawn = 0;
      s.cooldown = 0;
      s.damageMult = 1;
      s.powerup = null;
      s.score = s.human ? 0 : s.score;
      s.kills = s.human ? 0 : s.kills;
      s.deaths = s.human ? 0 : s.deaths;
      s.lastInputSeq = -1;
      s.lastInputPos = spawn.pos;
      s.lastInputAt = now;
    }
  } else if (phase === 'podium') {
    lobby.phaseEndsAt = now + PODIUM_TIME * 1000;
  }
  broadcast(lobby, {
    type: 'phaseChanged',
    phase: lobby.phase,
    mapId: lobby.map.id,
    mode: lobby.mode,
    phaseEndsAt: lobby.phaseEndsAt,
    ranked: phase === 'podium' && lobby.latestRanked ? lobby.latestRanked : ranked(lobby),
    scores: lobby.latestScores,
    hostId: lobby.hostConnId,
    authorityEpoch: lobby.authorityEpoch,
    slots: publicSlots(lobby),
  });
  broadcastLobbyMeta(lobby);
}

function chooseSpawn(map, previousIndex = null, usedIndices = null, priorCycle = []) {
  const spawns = map.spawns;
  const indices = spawns.map((_, i) => i);
  // Shuffle once per player, then consume the bag. This keeps respawns spread
  // over the whole map instead of merely avoiding the immediately prior point.
  let cycle = priorCycle.filter(i => Number.isInteger(i) && i >= 0 && i < spawns.length);
  if (!cycle.length) {
    cycle = [...indices];
    for (let i = cycle.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cycle[i], cycle[j]] = [cycle[j], cycle[i]];
    }
  }
  let candidates = cycle;
  if (usedIndices && usedIndices.size < spawns.length) candidates = candidates.filter(i => !usedIndices.has(i));
  if (spawns.length > 1 && candidates.length > 1) candidates = candidates.filter(i => i !== previousIndex);
  const index = candidates[0] ?? indices.find(i => i !== previousIndex) ?? 0;
  const p = spawns[index];
  return { index, pos: { x: p[0], y: p[1], z: p[2] }, cycle: cycle.filter(i => i !== index) };
}

function tickLobby(lobby) {
  if (!lobbies.has(lobby.id) || lobby.humanCount() === 0) return;
  const now = Date.now();
  if (lobby.roomCode && lobby.phase === 'voting') return;
  lobby.lastTick = now;
  if (lobby.phase === 'playing') promoteHostIfStale(lobby, now);
  if (now >= lobby.phaseEndsAt) {
    if (lobby.phase === 'voting') setPhase(lobby, 'playing');
    else if (lobby.phase === 'playing') setPhase(lobby, 'podium');
    else setPhase(lobby, 'voting');
  }
}

function promoteHostIfStale(lobby, now = Date.now()) {
  if (lobby.humanCount() <= 1) return;
  const stalledFor = now - (lobby.lastHostSnapshotAt || 0);
  // A newly selected host must synchronously construct the arena before it can
  // publish seq 0. Heavy/cold maps can legitimately exceed the runtime stall
  // threshold, so do not bounce authority between clients while they load.
  const timeout = lobby.lastHostSnapshotSeq < 0
    ? HOST_INITIAL_SNAPSHOT_TIMEOUT_MS
    : HOST_SNAPSHOT_TIMEOUT_MS;
  if (stalledFor <= timeout) return;
  // Nobody has authoritative simulation during this gap. Preserve the match
  // clock instead of charging players for time spent waiting on a new host.
  lobby.phaseEndsAt += stalledFor;
  lobby.staleHostIds.add(lobby.hostConnId);
  const candidates = [...connections.values()]
    .filter(c => c.lobbyId === lobby.id && c.id !== lobby.hostConnId && !lobby.staleHostIds.has(c.id))
    .map(conn => {
      const slot = lobby.slots.find(s => s.connId === conn.id);
      return { conn, activity: Math.max(slot?.lastInputAt || 0, conn.lastSeen || 0) };
    })
    .sort((a, b) => b.activity - a.activity);
  const next = candidates[0]?.conn;
  if (!next) {
    // Every connected client has already failed to publish host snapshots.
    // Keep the current authority instead of ping-ponging it every timeout,
    // which would restart every rendered client and the match music forever.
    lobby.lastHostSnapshotAt = now;
    broadcastLobbyMeta(lobby);
    return;
  }
  setLobbyHost(lobby, next.id);
  broadcastHost(lobby);
  broadcastLobbyMeta(lobby);
}

function ranked(lobby) {
  const limit = mapPlayerLimit(lobby.map);
  const humans = lobby.slots.filter(slot => slot.human);
  const bots = lobby.slots.filter(slot => !slot.human && !slot.reservedToken);
  return [...humans, ...bots].slice(0, limit)
    .sort((a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths)
    .map(s => ({ id: s.id, name: s.name, team: s.team, score: s.score, kills: s.kills, deaths: s.deaths, color: s.color, human: s.human }));
}

function sanitizeHostSnapshot(snapshot, lobby, snapshotSeq) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const receivedAt = Date.now();
  const sampledAt = Math.max(
    receivedAt - 2000,
    Math.min(receivedAt + 100, finite(snapshot.sampledAt, receivedAt)),
  );
  const playerLimit = mapPlayerLimit(lobby.map);
  const players = Array.isArray(snapshot.players) ? snapshot.players.slice(0, playerLimit) : [];
  const humanSlots = new Map(lobby.slots.filter(s => s.human).map(s => [s.id, s]));
  const seenIds = new Set();
  const sanitizedPlayers = players.map((p, i) => {
    const id = String(p.id || `slot-${i}`).slice(0, 32);
    if (seenIds.has(id) || (!humanSlots.has(id) && !/^bot-\d{1,2}$/.test(id))) return null;
    seenIds.add(id);
    const canonical = humanSlots.get(id);
    const pos = sanitizePos(p.pos, lobby.map) || { x: 0, y: 0, z: 0 };
    const weapon = String(p.weapon || 'blaster').slice(0, 24);
    const selectedWeapon = WEAPON_IDS.has(weapon) ? weapon : 'blaster';
    const weapons = sanitizeWeapons(p.weapons, selectedWeapon);
    const ammo = sanitizeAmmo(p.ammo, weapons);
    const powerup = sanitizePowerup(p.powerup);
    const grapple = p.grapple === true;
    const dualBlaster = lobby.map === 'oldwest' && p.dualBlaster === true;
    return {
      id,
      name: canonical?.name || cleanName(p.name || id),
      design: BOT_NAMES.includes(p.design) ? p.design : undefined,
      human: !!canonical,
      team: canonical?.team || String(p.team || id).slice(0, 32),
      color: canonical?.color || (/^#[0-9a-f]{6}$/i.test(String(p.color || '')) ? p.color : COLORS[i % COLORS.length]),
      pos,
      shotAck: clampInt(p.shotAck, 0, Number.MAX_SAFE_INTEGER),
      motionEpoch: Math.max(-1000000,Math.min(1000000,Math.trunc(finite(p.motionEpoch,0)))),
      vel: sanitizeVel(p.vel),
      grounded: typeof p.grounded === 'boolean' ? p.grounded : undefined,
      grinding: p.grounded === true && p.grinding === true,
      yaw: finite(p.yaw, 0),
      pitch: Math.max(-1.55, Math.min(1.55, finite(p.pitch, 0))),
      up: sanitizeUnitVec(p.up, { x: 0, y: 1, z: 0 }),
      aim: sanitizeUnitVec(p.aim, { x: -Math.sin(finite(p.yaw,0)), y: 0, z: -Math.cos(finite(p.yaw,0)) }),
      hp: Math.max(0, Math.min(100, finite(p.hp, 100))),
      shield: Math.max(0, Math.min(75, finite(p.shield, 0))),
      alive: p.alive !== false,
      score: clampInt(p.score, 0, 250000),
      kills: clampInt(p.kills, 0, 999),
      deaths: clampInt(p.deaths, 0, 999),
      awards: sanitizeAwards(p.awards),
      respawn: Math.max(0, Math.min(RESPAWN_TIME + 1, finite(p.respawn, 0))),
      weapon: selectedWeapon,
      weapons,
      ammo,
      damageMult: powerup?.kind === 'gold' ? 3 : powerup?.kind === 'silver' ? 2 : 1,
      powerup,
      diveTime: lobby.map.id === 'reef' ? Math.max(0, Math.min(300, finite(p.diveTime, 0))) : undefined,
      warmup: weapon === 'whomper' ? Math.max(-1, Math.min(1, finite(p.warmup, -1))) : -1,
      jetpack: p.jetpack === true,
      jetpackActive: p.jetpack === true && p.jetpackActive === true,
      grapple,
      dualBlaster,
      grappleAnchor: grapple ? sanitizeGrappleAnchor(p.grappleAnchor, lobby.map, pos) : null,
    };
  }).filter(Boolean);
  for (const [id, slot] of humanSlots) {
    if (seenIds.has(id)) continue;
    sanitizedPlayers.push({
      id, name: slot.name, human: true, team: slot.team, color: slot.color,
      pos: slot.pos || { x: 0, y: 0, z: 0 }, yaw: slot.yaw || 0, pitch: slot.pitch || 0,
      shotAck: slot.shotAck || 0, motionEpoch: slot.motionEpoch || 0,
      vel: slot.vel || { x: 0, y: 0, z: 0 },
      grounded: slot.grounded,
      grinding: slot.grinding,
      aim: slot.aim || {x:0,y:0,z:-1},
      up: slot.up || { x: 0, y: 1, z: 0 }, hp: slot.hp ?? 100, shield: slot.shield || 0,
      alive: slot.alive !== false,
      score: slot.score || 0, kills: slot.kills || 0, deaths: slot.deaths || 0,
      awards: {}, respawn: slot.respawn || 0, weapon: 'blaster',
      weapons: ['blaster'], ammo: {},
      damageMult: slot.damageMult || 1, powerup: slot.powerup || null,
      warmup: -1, jetpack: false, jetpackActive: false, grapple: false,
      dualBlaster: lobby.map === 'oldwest' && slot.dualBlaster === true,
      grappleAnchor: null,
    });
  }
  // Missing canonical humans are restored above. Keep those before bots if a
  // malformed host payload attempted to exceed this map's participant limit.
  sanitizedPlayers.sort((a, b) => Number(b.human) - Number(a.human));
  sanitizedPlayers.length = Math.min(playerLimit, sanitizedPlayers.length);
  const ranked = [...sanitizedPlayers].sort((a, b) =>
    b.score - a.score || b.kills - a.kills || a.deaths - b.deaths || a.id.localeCompare(b.id));
  const scores = snapshot.scores && typeof snapshot.scores === 'object'
    ? {
        blue: clampInt(snapshot.scores.blue, 0, 500000),
        red: clampInt(snapshot.scores.red, 0, 500000),
      }
    : { blue: 0, red: 0 };
  const allowedEventIds = new Set([...sanitizedPlayers.map(p => p.id), ...WORLD_EVENT_IDS]);
  const events = Array.isArray(snapshot.events)
    ? snapshot.events.slice(0, 32).map(ev => sanitizeEvent(ev, allowedEventIds)).filter(Boolean)
    : [];
  const drops = Array.isArray(snapshot.drops) ? snapshot.drops.slice(0, 32).map(d => sanitizeDrop(d, lobby)).filter(Boolean) : [];
  const pickups = sanitizePickupStates(snapshot.pickups);
  const targetCooldowns = sanitizeTargetCooldowns(snapshot.targetCooldowns);
  const worldTime = Math.max(0, Math.min(matchSeconds(lobby.map) + 60, finite(snapshot.worldTime, 0)));
  const jackpot = lobby.map.id === 'pinball' && snapshot.jackpot ? newJackpot() : null;
  if (jackpot) restoreJackpot(jackpot, snapshot.jackpot);
  return {
    ...(jackpot && { jackpot: packJackpot(jackpot) }),
    ...(lobby.map.id === 'tidebreaker' && Number.isInteger(snapshot.tideSeed) && { tideSeed: snapshot.tideSeed >>> 0 }),
    tick: receivedAt,
    sampledAt,
    authorityEpoch: lobby.authorityEpoch,
    seq: snapshotSeq,
    shotProtocol: snapshot.shotProtocol === 1 ? 1 : 0,
    phase: lobby.phase,
    phaseEndsAt: lobby.phaseEndsAt,
    mapId: lobby.map.id,
    mode: lobby.mode,
    worldTime,
    scores,
    ranked,
    players: sanitizedPlayers,
    events,
    drops,
    pickups,
    targetCooldowns,
  };
}

function clampInt(value, min, max) {
  return Math.max(min, Math.min(max, Math.floor(finite(value, min))));
}

function sanitizeAwards(awards) {
  if (!awards || typeof awards !== 'object') return {};
  const out = {};
  for (const [key, value] of Object.entries(awards).slice(0, 24)) {
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(key)) continue;
    out[key] = clampInt(value, 0, 999);
  }
  return out;
}

function sanitizePowerup(powerup) {
  if (!powerup || typeof powerup !== 'object') return null;
  const kind = String(powerup.kind || '');
  if (kind !== 'gold' && kind !== 'silver') return null;
  const timeLeft = Math.max(0, Math.min(30, finite(powerup.timeLeft, 0)));
  return timeLeft > 0 ? { kind, timeLeft } : null;
}

function sanitizePickupStates(states) {
  if (!Array.isArray(states)) return [];
  const seen = new Set();
  const out = [];
  for (const state of states.slice(0, 128)) {
    if (!state || typeof state !== 'object') continue;
    const id = String(state.id || '');
    if (!/^map-\d{1,3}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      timer: Math.max(0, Math.min(60, finite(state.timer, 0))),
    });
  }
  return out;
}

function sanitizeTargetCooldowns(states) {
  if (!Array.isArray(states)) return [];
  const seen = new Set();
  const out = [];
  for (const state of states.slice(0, 16)) {
    if (!state || typeof state !== 'object') continue;
    const id = String(state.id || '');
    if (!/^target-poster-\d{1,2}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      cooldown: Math.max(0, Math.min(30, finite(state.cooldown, 0))),
    });
  }
  return out;
}

function sanitizeWeapons(value, selectedWeapon = 'blaster') {
  const owned = new Set(['blaster']);
  if (Array.isArray(value)) {
    for (const id of value) {
      const weapon = String(id || '');
      if (WEAPON_IDS.has(weapon)) owned.add(weapon);
    }
  } else if (value && typeof value === 'object') {
    for (const [id, enabled] of Object.entries(value)) {
      if (enabled && WEAPON_IDS.has(id)) owned.add(id);
    }
  }
  // Backwards compatibility for a host that predates explicit inventory
  // snapshots but is already holding a non-default weapon.
  if (WEAPON_IDS.has(selectedWeapon)) owned.add(selectedWeapon);
  return [...owned].slice(0, WEAPON_IDS.size);
}

function sanitizeAmmo(value, weapons) {
  if (!value || typeof value !== 'object') return {};
  const ammo = {};
  for (const weapon of weapons) {
    if (weapon === 'blaster') continue;
    ammo[weapon] = clampInt(value[weapon], 0, 9999);
  }
  return ammo;
}

function sanitizeDrop(drop, lobby) {
  if (!drop || typeof drop !== 'object') return null;
  const kind = String(drop.kind || '');
  if (!['points', 'drop', 'gold', 'silver'].includes(kind)) return null;
  const pos = sanitizePos(drop.pos, lobby.map);
  if (!pos) return null;
  const id = String(drop.id || `${kind}:${Math.round(pos.x * 10)}:${Math.round(pos.y * 10)}:${Math.round(pos.z * 10)}`).slice(0, 64);
  const out = {
    id,
    kind,
    pos,
    up: sanitizeUnitVec(drop.up, { x: 0, y: 1, z: 0 }),
    amount: Math.max(0, Math.min(5000, Math.floor(finite(drop.amount, kind === 'points' ? 250 : 0)))),
  };
  if (kind === 'drop') {
    const weapon = String(drop.weapon || 'blaster').slice(0, 24);
    out.weapon = WEAPON_IDS.has(weapon) ? weapon : 'blaster';
  } else if (kind === 'gold' || kind === 'silver') {
    out.timeLeft = Math.max(0, Math.min(30, finite(drop.timeLeft, 0)));
    if (out.timeLeft <= 0) return null;
  }
  return out;
}

function mergeHostSnapshot(lobby, snap) {
  const byId = new Map(snap.players.map(p => [p.id, p]));
  for (const slot of lobby.slots) {
    const p = byId.get(slot.id);
    if (!p) continue;
    slot.pos = p.pos;
    slot.vel = p.vel;
    slot.grounded = p.grounded;
    slot.grinding = p.grinding;
    slot.aim = p.aim;
    slot.shotAck = p.shotAck;
    slot.motionEpoch = p.motionEpoch;
    slot.yaw = p.yaw;
    slot.pitch = p.pitch;
    slot.up = p.up;
    slot.hp = p.hp;
    slot.shield = p.shield;
    slot.alive = p.alive;
    slot.team = p.team;
    slot.color = p.color;
    slot.respawn = p.respawn;
    slot.score = p.score;
    slot.kills = p.kills;
    slot.deaths = p.deaths;
    slot.weapon = p.weapon;
    slot.weapons = p.weapons;
    slot.ammo = p.ammo;
    slot.damageMult = p.damageMult;
    slot.powerup = p.powerup;
    slot.dualBlaster = p.dualBlaster;
  }
  lobby.latestRanked = snap.ranked || ranked(lobby);
  lobby.latestScores = snap.scores || lobby.latestScores;
}

function sanitizeEvent(ev, allowedIds) {
  if (!ev || typeof ev !== 'object') return null;
  const type = String(ev.type || '');
  if (type === 'shot') {
    const from = sanitizeEventPoint(ev.from);
    const to = sanitizeEventPoint(ev.to);
    if (!from || !to) return null;
    const shooterId = String(ev.shooterId || '').slice(0, 32);
    const weapon = String(ev.weapon || 'blaster').slice(0, 24);
    if (!allowedIds.has(shooterId)) return null;
    return {
      type,
      shooterId,
      weapon: WEAPON_IDS.has(weapon) ? weapon : 'blaster',
      from,
      to,
      color: /^#[0-9a-f]{6}$/i.test(String(ev.color || '')) ? ev.color : '#ffd23c',
      hit: !!ev.hit,
    };
  }
  if (type === 'damage') {
    const attackerId = String(ev.attackerId || '').slice(0, 32);
    const targetId = String(ev.targetId || '').slice(0, 32);
    if (!allowedIds.has(attackerId) || !allowedIds.has(targetId) || attackerId === targetId) return null;
    return {
      type,
      attackerId,
      targetId,
      amount: Math.max(0, Math.min(999, finite(ev.amount, 0))),
      headshot: ev.headshot === true,
    };
  }
  if (type === 'kill') {
    const killerId = String(ev.killerId || '').slice(0, 32);
    const victimId = String(ev.victimId || '').slice(0, 32);
    const weapon = String(ev.weapon || 'environment').slice(0, 24);
    if (!allowedIds.has(killerId) || !allowedIds.has(victimId) || killerId === victimId) return null;
    return {
      type,
      killerId,
      victimId,
      weapon: WEAPON_IDS.has(weapon) ? weapon : 'environment',
    };
  }
  if (type === 'award') {
    const playerId = String(ev.playerId || '').slice(0, 32);
    if (!allowedIds.has(playerId)) return null;
    return {
      type,
      playerId,
      key: String(ev.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32),
      title: String(ev.title || '').replace(/[<>]/g, '').slice(0, 48),
      sub: String(ev.sub || '').replace(/[<>]/g, '').slice(0, 72),
      color: /^#[0-9a-f]{6}$/i.test(String(ev.color || '')) ? ev.color : '#ffd23c',
    };
  }
  if (type === 'meteor') {
    const start = sanitizeEventPoint(ev.start);
    const target = sanitizeEventPoint(ev.target);
    if (!start || !target) return null;
    return {
      type,
      id: String(ev.id || '').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 64),
      start,
      target,
      duration: Math.max(0.5, Math.min(10, finite(ev.duration, 2.8))),
    };
  }
  if (type === 'comet-spawn') {
    const start = sanitizeEventPoint(ev.start);
    const velocity = sanitizeEventVector(ev.velocity);
    if (!start || !velocity) return null;
    return {
      type,
      id: String(ev.id || '').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 64),
      start,
      velocity,
      life: Math.max(1, Math.min(20, finite(ev.life, 11))),
      health: Math.max(1, Math.min(500, finite(ev.health, 150))),
    };
  }
  if (type === 'comet-impact') {
    const pos = sanitizeEventPoint(ev.pos);
    if (!pos) return null;
    return {
      type,
      id: String(ev.id || '').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 64),
      pos,
    };
  }
  return null;
}

function distance3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function sanitizeEventPoint(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    x: Math.max(-250, Math.min(250, finite(p.x, 0))),
    y: Math.max(-250, Math.min(250, finite(p.y, 0))),
    z: Math.max(-250, Math.min(250, finite(p.z, 0))),
  };
}

function sanitizeEventVector(v) {
  if (!v || typeof v !== 'object') return null;
  return {
    x: Math.max(-100, Math.min(100, finite(v.x, 0))),
    y: Math.max(-100, Math.min(100, finite(v.y, 0))),
    z: Math.max(-100, Math.min(100, finite(v.z, 0))),
  };
}

function pruneStaleConnections() {
  const now = Date.now();
  for (const conn of [...connections.values()]) {
    if (!conn.alive || conn.socket.destroyed || now - conn.lastSeen <= STALE_CONNECTION_MS) continue;
    close(conn);
  }
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

httpServer.listen(PORT, process.env.BIND_ADDRESS, () => {
  console.log(`NERF Arena server listening on :${PORT}`);
});

setInterval(pruneStaleConnections, 5000);
