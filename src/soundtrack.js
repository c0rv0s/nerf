// Integrated LUFS measured from each complete MP3, before the music fader.
export const ARENA_THEMES = {
  powderkeg: { title: 'Lift Ticket', src: './music/lift-ticket.mp3', lufs: -16.4 },
  oldwest: { title: 'Sundown Stampede', src: './music/sundown-stampede.mp3', lufs: -16.4 },
  afterhours: { title: 'Escalator Funk', src: './music/escalator-funk.mp3', lufs: -16.4 },
  orrery: { title: 'Ratchet Riot', src: './music/ratchet-riot.mp3', lufs: -16.4 },
  olympus: { title: 'Caldera Crown', src: './music/caldera-crown.mp3', lufs: -16.4 },
};

export const SHARED_MUSIC = [
  { title: 'Foam Dart Rumble', src: './music/track1.mp3', lufs: -12.5 },
  { title: 'Neon Foam Frenzy', src: './music/track2.mp3', lufs: -13 },
  { title: 'Photon Draft', src: './music/photon-draft.mp3', lufs: -13.8 },
  { title: 'Pixel Rush', src: './music/pixel-rush.mp3', lufs: -13.3 },
  { title: 'Pixel Arena', src: './music/pixel-arena.mp3', lufs: -12.5 },
  { title: 'Blaster Circuit', src: './music/blaster-circuit.mp3', lufs: -13.6 },
  { title: 'Pixel Blast', src: './music/pixel-blast.mp3', lufs: -13.8 },
  { title: 'Snapback', src: './music/snapback.mp3', lufs: -16.4 },
  { title: 'Overcrank', src: './music/overcrank.mp3', lufs: -16.4 },
  { title: 'Hot Streak', src: './music/hot-streak.mp3', lufs: -16.5 },
  { title: 'Slipstream', src: './music/slipstream.mp3', lufs: -16.4 },
];

const historyKey = 'nerf-arena-music-history';

export function createMusicRotation(random = Math.random) {
  let played = [], pending;
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey));
    if (Array.isArray(saved)) played = saved.filter(src => SHARED_MUSIC.some(t => t.src === src));
  } catch { /* Use session history when storage is blocked. */ }

  // Only match openers supply an arena. Themes never enter the shared shuffle.
  function peek(online, openingArena) {
    if (!online) return SHARED_MUSIC[0];
    if (ARENA_THEMES[openingArena]) return ARENA_THEMES[openingArena];
    if (!pending) {
      const remaining = SHARED_MUSIC.filter(t => !played.includes(t.src));
      const pool = remaining.length ? remaining : SHARED_MUSIC.filter(t => t.src !== played.at(-1));
      pending = pool[Math.floor(random() * pool.length)];
    }
    return pending;
  }

  function take(online, openingArena) {
    const track = peek(online, openingArena);
    if (!online || track !== pending) return track;
    pending = null;
    if (played.includes(track.src)) played = [];
    played.push(track.src);
    try { localStorage.setItem(historyKey, JSON.stringify(played)); } catch {}
    return track;
  }

  return { peek, take };
}
