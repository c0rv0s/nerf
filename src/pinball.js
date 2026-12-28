// Both games and the relay use the same starts, in team order.
export const PINBALL_STARTS = [
  [0, 4.1, 34], [10, 4.1, 34], [-17.5, .1, 30], [17.5, .1, 30],
  [0, 4.1, -34], [-10, 4.1, -34], [17.5, .1, -30], [-17.5, .1, -30],
  [-35, 6.6, 18], [35, 6.6, -18], [-35, 6.6, -18], [35, 6.6, 18],
];
export const JACKPOT_ZONES = [
  { name: 'Center', x: 0, y: 0, z: 0 },
  { name: 'West', x: -34.5, y: 6.5, z: 0 },
  { name: 'East', x: 34.5, y: 6.5, z: 0 },
];
export const JACKPOT_SECONDS = 18;
export const JACKPOT_RADIUS = 4.55;
export const JACKPOT_BONUS = 750;
const HOLD_SECONDS = 2.25;

export function newJackpot(round = 0) {
  return { round, zone: JACKPOT_ZONES[round % JACKPOT_ZONES.length], holder: '', progress: 0, contested: false };
}

export function runnerId(ch) {
  return ch.id || (ch.isPlayer ? 'you' : ch.name);
}

export function insideJackpot(zone, pos) {
  return pos.y >= zone.y - .25 && pos.y <= zone.y + 1.35 &&
    (pos.x - zone.x) ** 2 + (pos.z - zone.z) ** 2 <= JACKPOT_RADIUS ** 2;
}

// Only the match host advances capture. A claimed ring stays closed until rotation.
export function advanceJackpot(state, time, dt, characters) {
  const round = Math.floor(time / JACKPOT_SECONDS);
  if (state.round !== round) Object.assign(state, newJackpot(round));
  if (state.progress === 1) return null;
  let lead = null;
  state.contested = false;
  for (const ch of characters) {
    if (!ch.alive || !insideJackpot(state.zone, ch.pos)) continue;
    if (lead && lead.team !== ch.team) state.contested = true;
    if (!lead || runnerId(ch) === state.holder) lead = ch;
  }
  if (!lead || runnerId(lead) !== state.holder) {
    state.holder = lead ? runnerId(lead) : '';
    state.progress = 0;
  }
  if (!lead || state.contested) return null;
  state.progress = Math.min(1, state.progress + dt / HOLD_SECONDS);
  return state.progress === 1 ? lead : null;
}

export function packJackpot(state) {
  return [state.round, state.holder, state.progress === 1 ? 100 : Math.floor(state.progress * 100), +state.contested];
}

export function restoreJackpot(state, data) {
  if (!state || !Array.isArray(data)) return;
  const [round, holder, progress, contested] = data;
  if (!Number.isSafeInteger(round) || round < 0 || round > 100 ||
    !Number.isInteger(progress) || progress < 0 || progress > 100 || typeof holder !== 'string') return;
  Object.assign(state, newJackpot(round), {
    holder: holder.slice(0, 64), progress: progress / 100, contested: contested === 1,
  });
}
