const CACHE_VERSION = 'nerf-arena-__BUILD_ID__';
const CORE_CACHE = `${CACHE_VERSION}-core`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const OFFLINE_TRACK = new URL('./music/track1.mp3', self.location.href).href;
const CORE_ASSETS = [
  OFFLINE_TRACK,
  './index.html',
  './manifest.webmanifest',
  './assets/favicon.ico',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/models/map-art.js',
  './assets/vendor/three-r187.js',
  './assets/arena-rush.webp',
  './assets/fonts/kanit-latin-900-italic.woff2',
  './assets/fonts/barlow-condensed-latin-800-italic.woff2',
  './assets/fonts/russo-one-latin-400-normal.woff2',
  './src/arcade.css',
  './src/arcade-records.js',
  './src/arena-glow.js',
  './src/atlas-finishes.js',
  './src/atrium-conservatory.js',
  './src/audio.js',
  './src/audio-cues.js',
  './src/blast-league.js',
  './src/blast-circuit.js',
  './src/blast-hardware.js',
  './src/bloom-seams.js',
  './src/secret-finishes.js',
  './src/blue-whale.js',
  './src/bot-strategy.js',
  './src/bots.js',
  './src/combat.js',
  './src/crown.js',
  './src/dash.js',
  './src/dom.js',
  './src/engine.js',
  './src/shot-origin.js',
  './src/environment-design.js',
  './src/foam.js',
  './src/frame-budget.js',
  './src/grapple.js',
  './src/horizon.js',
  './src/horse-visual.js',
  './src/hud.js',
  './src/jetpack.js',
  './src/kepler-outpost.js',
  './src/main.js',
  './src/match-pulse.js',
  './src/map-art.js',
  './src/map-rules.js',
  './src/maps.js',
  './src/mobile-controls.js',
  './src/mount.js',
  './src/multiplayer-session.js',
  './src/multiplayer.js',
  './src/mycelium-night.js',
  './src/neon-boulevard.js',
  './src/neon-routes.js',
  './src/solar-relay.js',
  './src/soundtrack.js',
  './src/canopy-lodges.js',
  './src/neon-transit.js',
  './src/net-codec.js',
  './src/network-sync.js',
  './src/after-hours-art.js',
  './src/after-hours-map.js',
  './src/after-hours-motion.js',
  './src/after-hours-shops.js',
  './src/arena-kit.js',
  './src/orrery-airships.js',
  './src/orrery-clock.js',
  './src/orrery-drive.js',
  './src/orrery-foundry.js',
  './src/orrery-map.js',
  './src/orrery-motion.js',
  './src/orrery-workshops.js',
  './src/pickups.js',
  './src/powder-glacier.js',
  './src/powder-lifts.js',
  './src/powder-lodge.js',
  './src/powder-map.js',
  './src/powder-night.js',
  './src/powder-slide.js',
  './src/powder-slope.js',
  './src/pinball-map.js',
  './src/pinball.js',
  './src/player.js',
  './src/pwa.js',
  './src/red-rock-art.js',
  './src/range-trails.js',
  './src/render-resources.js',
  './src/occlusion.js',
  './src/scenery.js',
  './src/runner.js',
  './src/mascots.js',
  './src/arena-outfits.js',
  './src/skater-picker.js',
  './src/skater-model.js',
  './assets/skaters.webp',
  './src/skating.js',
  './src/grind.js',
  './src/grind-visual.js',
  './src/reef-garden.js',
  './src/reef-currents.js',
  './src/olympus-caldera.js',
  './src/olympus-fire.js',
  './src/olympus-hades.js',
  './src/olympus-legends.js',
  './src/olympus-mosaic.js',
  './src/olympus-palace.js',
  './src/olympus-relics.js',
  './src/olympus-shrines.js',
  './src/olympus-spring.js',
  './src/relief.js',
  './src/secret-maps.js',
  './src/spawn-visual.js',
  './src/temple.js',
  './src/tidebreaker-rescue.js',
  './src/tidebreaker-shark.js',
  './src/tidebreaker-whale-behavior.js',
  './src/toad-effects.js',
  './src/toy-parts.js',
  './src/triangle-ray-grid.js',
  './src/vr-input.js',
  './src/vr-ui.js',
  './src/vr.js',
  './src/water-movement.js',
  './src/waterfall.js',
  './src/weapon-cadence.js',
  './src/weapons.js',
  './src/woodline.js',
  ...['arena','asteroids','bloom','canopy','city','fortress','mycelium','oldwest','olympus',
    'afterhours','orrery','pinball','powderkeg','prism','reef','sanctum','solar','tidebreaker'].map(id => './assets/arenas/' + id + '.webp'),
  ...['effects','calls','crowd','forest','surf','ship'].map(id => './assets/sfx/arcade/' + id + '.mp3'),
  ...['impactMetal_000.ogg','impactMetal_002.ogg','explosionCrunch_000.ogg','explosionCrunch_003.ogg',
    'gator-chomp.mp3','water-step-1.ogg','water-step-2.ogg'].map(id => './assets/sfx/' + id),
  ...['panel','plastic','blaster','scatter','pulsar','sidewinder','zooka','whomper','hyper','parasite',
    'refractor','power-gold','power-silver','infinite-bloom-surface','atrium-gate-frame-atlas','atrium-grass',
    'atrium-sunburst','atrium-evening','canopy-bark','infinite-bloom-faces','poster1','rock','target',
    'tidebreaker-deck','checker','pinball-grandstand'].map(id => './textures/' + id + '.webp'),
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    await cache.addAll(CORE_ASSETS);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('nerf-arena-') && ![CORE_CACHE, RUNTIME_CACHE].includes(key))
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'NERF_ARENA_SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

const localBuild = CACHE_VERSION.startsWith('nerf-arena-local-');
const coreUrls = new Set(CORE_ASSETS.map(asset => new URL(asset, self.location.href).href));

async function serveCore(request, key) {
  const cache = await caches.open(CORE_CACHE);
  if (localBuild) {
    try {
      const response = await fetch(request);
      if (response.ok) {
        await cache.put(key, response.clone()).catch(() => {});
        return response;
      }
    } catch {}
  }
  return await cache.match(key) || fetch(request);
}

async function serveAsset(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.status === 200) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

// Audio elements request byte ranges, even when playing from the beginning.
async function trackRange(request) {
  const cache = await caches.open(CORE_CACHE);
  const cached = await cache.match(OFFLINE_TRACK);
  if (!cached) return fetch(request);
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range').trim());
  if (!match || !(match[1] || match[2])) return cached;
  const file = await cached.blob(), size = file.size;
  const from = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const to = match[1] && match[2] ? Math.min(size-1, Number(match[2])) : size-1;
  if (from > to) return new Response(null, {
    status: 416, headers: { 'Content-Range': `bytes */${size}` },
  });
  return new Response(file.slice(from, to + 1, 'audio/mpeg'), {
    status: 206,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${from}-${to}/${size}`,
      'Content-Length': String(to - from + 1),
    },
  });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  url.search = '';
  if (request.headers.has('range')) {
    if (url.href === OFFLINE_TRACK) event.respondWith(trackRange(request));
    return;
  }
  if (request.mode === 'navigate' && url.pathname === '/') url.pathname = '/index.html';
  if (coreUrls.has(url.href)) {
    event.respondWith(serveCore(request, url.href));
  } else if (/^\/(textures|assets|music)\//.test(url.pathname)) {
    event.respondWith(serveAsset(request));
  }
});
