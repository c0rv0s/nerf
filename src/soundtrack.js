// Integrated LUFS measured from each complete MP3, before the music fader.
export const SHARED_MUSIC = [
  { title: 'Foam Dart Rumble', src: './music/track1.mp3', lufs: -12.5 },
  { title: 'Neon Foam Frenzy', src: './music/track2.mp3', lufs: -13 },
  { title: 'Photon Draft', src: './music/photon-draft.mp3', lufs: -13.8 },
  { title: 'Pixel Rush', src: './music/pixel-rush.mp3', lufs: -13.3 },
  { title: 'Pixel Arena', src: './music/pixel-arena.mp3', lufs: -12.5 },
  { title: 'Blaster Circuit', src: './music/blaster-circuit.mp3', lufs: -13.6 },
  { title: 'Pixel Blast', src: './music/pixel-blast.mp3', lufs: -13.8 },
  { title: 'Ricochet Relay', src: './music/ricochet-relay.mp3', lufs: -14.2 },
  { title: 'Turbo Tag', src: './music/turbo-tag.mp3', lufs: -14.2 },
  { title: 'Wall Bounce', src: './music/wall-bounce.mp3', lufs: -14.5 },
];

const historyKey = 'nerf-arena-music-history';

export function createMusicRotation(random = Math.random) {
  let played = [], pending;
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey));
    if (Array.isArray(saved)) played = saved.filter(src => SHARED_MUSIC.some(t => t.src === src));
  } catch { /* Use session history when storage is blocked. */ }

  function peek(online) {
    if (!online) return SHARED_MUSIC[0];
    if (!pending) {
      const remaining = SHARED_MUSIC.filter(t => !played.includes(t.src));
      const pool = remaining.length ? remaining : SHARED_MUSIC.filter(t => t.src !== played.at(-1));
      pending = pool[Math.floor(random() * pool.length)];
    }
    return pending;
  }

  function take(online) {
    const track = peek(online);
    if (!online) return track;
    pending = null;
    if (played.includes(track.src)) played = [];
    played.push(track.src);
    try { localStorage.setItem(historyKey, JSON.stringify(played)); } catch {}
    return track;
  }

  return { peek, take };
}
