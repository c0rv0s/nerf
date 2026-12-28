import { canVoteForMap } from './secret-maps.js';

const key = (id, mode) => 'nerf-arena-record-v1:' + mode + ':' + id;
const session = new Map();

export function recordFor(id, mode) {
  const name = key(id, mode);
  if (session.has(name)) return session.get(name);
  try {
    const entry = JSON.parse(localStorage.getItem(name));
    if (Number.isSafeInteger(entry?.best) && entry.best >= 0 && [0,1,2,3].includes(entry.medal)) return entry;
  } catch {}
  return { best: 0, medal: 0 };
}

export function finishRound(game, ranked) {
  const { mapDef, mode, player, scores } = game;
  const name = key(mapDef.id, mode);
  const before = recordFor(mapDef.id, mode);
  const score = Number.isFinite(player.score) ? Math.max(0, Math.round(player.score)) : 0;
  const place = ranked.indexOf(player) + 1;
  const won = scores[player.team] > scores[player.team === 'blue' ? 'red' : 'blue'];
  const medal = mode === 'tdm' ? (won ? 1 : 0) : (score && place > 0 && place <= 3 ? place : 0);
  const entry = {
    best: Math.max(before.best, score),
    medal: !medal || (before.medal && before.medal < medal) ? before.medal : medal,
  };
  try {
    localStorage.setItem(name, JSON.stringify(entry));
    session.delete(name);
  } catch { session.set(name, entry); }
  return { newBest: score > before.best, medal };
}

export function nextArena(arenas, id, mode) {
  const start = arenas.findIndex(map => map.id === id) + 1;
  const order = [...arenas.slice(start), ...arenas.slice(0, start)]
    .filter(map => map.id !== id && canVoteForMap(map));
  return order.find(map => recordFor(map.id, mode).medal !== 1) || order[0];
}
