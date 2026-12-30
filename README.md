# NERF ARENA BLAST — Web Homage

A browser tribute to *Nerf Arena Blast* (1999). Play solo against bots or
online with friends. Requires WebGL 2. The Three.js r187 bundle ships locally.

Live: https://nerf-arena-blast-revival.up.railway.app/

## Run it

Use Node 20 or newer.

```sh
npm ci
npm start
# then open http://localhost:3000
```

The Node server serves the same static files, hosts `/ws` for continuous
multiplayer lobbies, and exposes the Hall of Fame API at `/api/leaderboard`.
Railway uses `npm start` via `railway.json`.
For solo development, a static server such as `python3 -m http.server 8123` also works.

You start in the Atrium. Click or press WASD to move, then walk through an
arena gate. The blue pad on your right switches between Free for All and
Team Deathmatch. The yellow pad on your left opens multiplayer. Press Esc
or tap Pause for settings and controls.

## Oculus Rift / Touch VR

On the Windows PC connected to the Rift, start the headset runtime and use a
WebXR-capable browser such as Chrome or Edge. The PC must have an active OpenXR
runtime that can see the Rift. Open the game over HTTPS, or run `npm start` on
that PC and open `http://localhost:3000`. Plain HTTP on a LAN IP cannot start VR.

Enter the lobby or an arena, close any menus, then click **ENTER VR** at the
bottom right. Press Esc first if the mouse is captured. **VR SETUP** means the browser cannot currently detect immersive
VR support. A failed session request shows the browser's error beside the button.

| Touch control | Action |
| --- | --- |
| Left stick | Move in the direction you are looking |
| Right stick left/right | Turn 30 degrees; release to turn again |
| Right trigger | Fire the tracked blaster |
| A | Jump; hold for swimming or jetpack thrust |
| X | Next available weapon |
| Left trigger | Toggle the independently aimed left-hand grapple when equipped |
| Left grip | Dash on foot or gallop while mounted |
| Y | Recenter seated/standing position |
| B | Pause / resume; opens the headset menu |

After entering VR, changing maps, or regaining headset tracking, release the
sticks and trigger before moving again. This prevents held input from carrying
you straight into another gate.

Health, shield, weapon, ammo, awards, and round status appear inside the headset.
Low health and low ammo turn red; health has the same orange/gold bar as desktop.
B pauses solo play and opens a headset scoreboard with Resume and Back to
Atrium buttons. There is no in-game Exit VR action. Point the right controller and pull its trigger, or use
right-stick up/down and A. Online matches continue while your menu is open.
The results panel appears beside the visible podium at the end of a round.
The desktop VR setup/entry button only appears while paused outside VR. Walk
through an Atrium gate to enter an arena. Multiplayer lobby, voting, settings,
and name-entry menus still use the desktop. Headset/runtime controls handle
leaving VR; B and Back to Atrium always keep the session running.
VR uses a dedicated low-detail profile at 80% headset render scale, without
dynamic shadows or desktop resolution changes during a session. Desktop quality
is restored on exit. VR uses direct stereo rendering without the desktop bloom compositor, camera
shake, recoil rotation or animated death camera. Existing physics still apply,
including jumping, vehicles and unusual gravity maps. Start with a normal arena.
This is seated/standing controller locomotion: physical leaning moves the view,
but room-scale walking does not move the collision capsule. Touch controllers
are required for this control scheme; hand tracking is not implemented.

Multiplayer keeps the existing shot protocol and includes an optional bounded
controller muzzle offset. Older hosts can still receive shots but use their
normal muzzle position. Controller poses are not yet shown on remote avatars.
Hardware tracking, frame rate and comfort require a real Rift playtest.
See [VR regression checks](docs/vr-validation.md) for the reproducible timing test.

## Hall of Fame database

The Hall of Fame uses PostgreSQL whenever `DATABASE_URL` is present. On
Railway, add a PostgreSQL service to the project and reference its
`DATABASE_URL` from the game service. The server creates the leaderboard table
and ranking index automatically on startup. Without `DATABASE_URL`, local
development uses an in-memory top 100 that resets when the server restarts.

- Enter the **HALL OF FAME** through the gold portal at the far end of the atrium.
- All 100 ranked places are displayed along the hall walls; the top three are
  repeated on the champion podium at the far end.
- Qualifying players can enter a name on the post-match podium. Each entry
  records score, map, game type, whether it was single-player or multiplayer,
  and every award earned during that match.

## Multiplayer

- Use the yellow pad or the portal behind you in the Atrium. Join a public
  match or host a private room and share its code or invite link.
- The server runs up to five lobbies. Humans replace bots when they join.
  A mid-round joiner starts at zero. Empty lobbies wind down automatically.
- Vote for 10 seconds, play a round, then see the podium for 15 seconds.
- One browser runs the match simulation. Each guest uses WebRTC when available
  and falls back to the WebSocket relay. The server keeps a recent game state
  for host migration.

## The game

Free for all and Team deathmatch run the full clock. The highest score wins.
Most rounds have eight players and last five minutes. Infinite Bloom has four
slots. Olympus Mons lasts ten minutes with 16 combatants solo or eight online.

- Collect the point orbs dropped by defeated players. Anyone can steal them.
  A scoring leader drops 1,000 points, second drops 750, third drops 500 and
  everyone else drops 250. Secret stars add 500 points.
- In Pinball Panic the lit bank moves every 18 seconds. Hold it uncontested
  for 2.25 seconds to claim 750 points. Each bank pays once per rotation.
- Health restores 30 HP. Shields top up to 75. Gold and silver medals multiply
  damage by three and two respectively for up to 30 seconds. The finish
  follows your blaster when you switch weapons.
- Walk up to a gate to see your local best and medal for the selected mode.
  Place in the top three with points or win a team game to earn a medal.

| Key | Blaster |
| --- | --- |
| 1 | Secret Shot, unlimited ammo |
| 2 | Scatterblast, six pellets |
| 3 | Pulsator, rapid fire |
| 4 | Sidewinder, six ricochets that increase damage |
| 5 | Ballzooka, arcing splash shot, or Loophole, a bouncing timed charge |
| 6 | Hyperstrike, piercing sniper dart |
| 7 | Parasite, homing dart that splits into six |
| 8 | Whomper, charged heavy slug |
| 9 | Refractor, reflecting beam, or Thunderbolt, chain lightning |

Find blasters in the arena. Loophole, Refractor and Thunderbolt are exclusive
to secret maps.

## Maps

| Arena | Routes and hazards |
| --- | --- |
| Pinball Panic | Spring pads, raised banks and a rotating jackpot |
| The Orrery | Eight turning gears, a rotating bridge, four steam valves and 15 grind rails |
| After Hours | Three mall floors, two glass lifts, 32 rails and security shutters |
| Powder Keg | Downhill skiing, two halfpipes, ten rails, gondolas, chairlifts and alternating avalanches |
| Blast Complex | Six training rooms, a subway, five lifts, eight grind rails and eleven jump pads |
| Fortress Falls | Canal jets, bridge towers and grind rails through two watermills |
| Red Rock Range | Ride through town and across the mesas in cowboy hats and spurred boots. Pass a lit horseshoe to refill your gallop. |
| Asteroid Belt | Long jumps in low gravity above a fatal void |
| Canopy | Grapple between four treetop lodges or follow the colored trails across the river |
| Mycelium Grove | Bouncing mushroom caps, upper branches and a waterfall cave |
| Neon Heights | Rooftop rails, a subway and an open-sided monorail. Fire or jump out between stops. |
| The Labyrinth | Rune passages, a crypt lift and hidden shortcuts |
| Tidebreaker | Deck arrows and a siren warn of the next wave |

In After Hours, shoot a security switch to swap entrances for 12 seconds.
Drop through the gallery to reach the food court and skate park medals.
Skate through the cinema screen to find the projection room.

In Powder Keg, carry speed up the halfpipe wall to launch from the lip.
A siren warns of an avalanche. Ride the new snowbank onto the lodge
balcony or glacier roof before it melts.

In The Orrery, step on a lit valve to launch onto the circular rail.
Grind either rail at the south dock to board the zeppelin and grab the Zooka.

In Blast Complex, jump onto the rail at Pulse Range to ride through the
Furnace. The two hoops pay 200 points each and recharge in 20 seconds.
Each breakable target pays 100 points and resets in 30 seconds.

Explore the atrium to discover five secret maps. Each unlock is saved locally.
On Olympus Mons, climb from Hades to the throne room and take the palace
stairs to the Thunderbolt beside the championship cup.

## Controls

WASD moves, the mouse aims, left-click fires and Space jumps. Use 1–9 or
the wheel to switch blasters. Hold Tab for scores. Press F for fullscreen
and Esc for the pause menu. Online play continues while the menu is open.

Q dashes in the direction of movement with a three-second cooldown.
Shift also dashes unless it controls a grapple or a horse. Picking up a
grapple moves your blaster to the left hand. Left-click fires the blaster.
Right-click attaches or releases the right-hand grapple.

Land on a yellow-striped rail to grind. Steer as you jump to launch off it.
Electric skates pull uphill and pick up speed downhill. Watch for the train
on Neon Heights. It can knock you off the track.

On touch, drag the left half to move and swipe the right half to aim.
Hold Fire to shoot, hold Jump to jump, swim or use a jetpack, and tap
Swap to cycle loaded weapons. The Dash button becomes Gallop on horseback.
Mouse look follows your system pointer settings. Mouse and touch sensitivity
save separately from 10% to 300%.
Settings saves separate levels for Master, Effects, Announcer and Music.

Powder Keg, Red Rock Range, After Hours, the Orrery and Olympus Mons
each open with an exclusive theme. Online play shuffles eleven shared tracks
between themes and remembers the rotation across visits.

## Offline play

On Android, open Settings for the install prompt. On iPhone and iPad,
use Share → Add to Home Screen. After a successful service worker install,
the Atrium, gate previews, Pinball Panic, After Hours and Powder Keg work
offline with “Foam Dart Rumble”.
Additional arenas cache textures as you visit them.

## Development

- `npm run check` runs the architecture checks and Node tests.
- `npm run build:engine` regenerates the local Three.js bundle.
- With Playwright and Chrome available, run the following against a local
  `npm start` server. Set `NERF_TEST_URL` for another loopback port and
  `NERF_CAPTURE_DIR` for screenshots.

```sh
node tools/verify-arcade.mjs
node tools/verify-audio.mjs
node tools/verify-arenas.mjs
node tools/verify-circuit.mjs
node tools/verify-offline.mjs
node tools/verify-multiplayer.mjs
NERF_TEST_DELAY_MS=70 node tools/verify-multiplayer.mjs
NERF_TEST_ARENA=canopy node tools/verify-multiplayer.mjs
NERF_TEST_ARENA=olympus node tools/verify-multiplayer.mjs
node tools/measure-play.mjs pinball fortress
NERF_TEST_COMBAT=1 NERF_TEST_SECONDS=60 node tools/measure-play.mjs canopy
REFERENCE_URL=http://127.0.0.1:3001 node tools/measure-performance.mjs arena canopy
REFERENCE_URL=http://127.0.0.1:3001 VIEWS=32 node tools/measure-performance.mjs solar mycelium
NERF_SEEDS=227,941,3761 NERF_CAPTURE_DIR=/tmp/arena-runs node tools/arena-traffic.mjs arena reef
```

The traffic check samples bots every half second for two minutes. Set
`NERF_TEST_MODE=tdm` for teams. Compare two captures with matching seeds
using `node tools/traffic-summary.mjs /tmp/before /tmp/after`.

`__game()` returns match state. `__step(seconds)` advances the simulation.
`__perf()` reports rendering metrics. `__audio()` and `__mp()` expose mixer
and connection state.
The mouse benchmark measures browser event delivery and checks camera yaw
while alive. It excludes physical mouse and display latency.

`measure-performance.mjs` replays fixed inputs on High. With a second local
server at `REFERENCE_URL`, it alternates build order and compares graphics
settings and match snapshots. `frameMs` includes GPU drains every 16 frames.
`simUs` measures simulation alone. Set `VIEWS` for a separate pixel comparison
from spawns and waypoints. In `measure-play.mjs`, `NERF_TEST_COMBAT=1` drives
movement, jumping and firing on High and counts live frame gaps over 50 ms.

| Files | Purpose |
|---|---|
| `src/main.js`, `src/hud.js` | Atrium, match loop, input and HUD |
| `src/engine.js`, `src/bots.js` | Collision, line of sight, navigation and combat decisions |
| `src/maps.js`, `src/map-rules.js` | Arena builders, starts and match rules |
| `src/player.js`, `src/weapons.js`, `src/pickups.js` | Movement, blasters, projectiles and items |
| `src/audio.js`, `src/audio-cues.js`, `src/soundtrack.js` | Web Audio mixer, samples and music rotation |
| `src/multiplayer.js`, `src/net-codec.js`, `server/index.js` | Transport, snapshots, lobbies and leaderboard |

See [arcade artwork](docs/arcade-art.md) for the original illustration prompts.
