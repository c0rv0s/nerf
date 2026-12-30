import { keepModel } from './render-resources.js';
import { buildHorseVisual, ride } from './horse-visual.js';
// NPC bots: waypoint patrol + combat (strafe, aim with error, fire).
// On low-gravity maps they make ballistic jumps between waypoints.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  moveCharacter, moveCharacterUp, cardinal, prismUp, cylinderShellSurfaceY, ellipsoidSurfaceY, hasLOS,
  hasRouteClearance, findPath, waypointRoutes, waypointPath, wetWaypoints, nearestWaypoint, rand, pick, clamp, pointInZoneXZ,
  inRampFootprint, rampSurfaceY, triangleMeshSurfaceY, nearbySolids, nearbyRamps,
} from './engine.js';
import { WEAPONS, WEAPON_ORDER } from './weapons.js';
import { buildRunner } from './runner.js';
import { jumpFromRail } from './grind.js';
import { orreryCrossing } from './orrery-motion.js';
import { HORSE_HEIGHT_DELTA } from './mount.js';
import { sfx, startWhomperWarmup } from './audio.js';
import { stepJetpack } from './jetpack.js';
import { chooseCombatIntent, combatTargetScore, leadTarget, pickupUtility, skirtGap, teammateInCombat } from './bot-strategy.js';
import { clearDrowningState, liftCurrent, needsAir, waterSpeedMultiplier } from './water-movement.js';
import { weaponShotCooldown } from './weapon-cadence.js';
import { showSpawnedMesh } from './spawn-visual.js';
import {
  GRAPPLE_MIN_LENGTH, applyGrapplePull, createGrappleVisual, findGrappleAnchor, updateGrappleVisual,
} from './grapple.js';

const UPY = new THREE.Vector3(0,1,0);
const _sightGoal = new THREE.Vector3();
const _combatRouteProbe = new THREE.Vector3();
const WEAPON_PICKUP_AMMO = Object.fromEntries(
  Object.entries(WEAPONS).map(([id, weapon]) => [id, weapon.pickupAmmo]),
);

const coloredPart = (geometry, color, position, rotation = null) => {
  const geo = geometry.clone();
  const matrix = new THREE.Matrix4().compose(
    position,
    new THREE.Quaternion().setFromEuler(rotation || new THREE.Euler()),
    new THREE.Vector3(1, 1, 1),
  );
  geo.applyMatrix4(matrix);
  const rgb = new THREE.Color(color);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) rgb.toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
};

// A single vertex-colored shell keeps an equipped jetpack to one idle draw
// call per character. The second merged mesh is only visible while thrusting.
const JETPACK_SHELL_GEOMETRY = mergeGeometries([
  coloredPart(new THREE.BoxGeometry(0.46, 0.68, 0.2), 0x24364e, new THREE.Vector3(0, 1.02, -0.42)),
  coloredPart(new THREE.BoxGeometry(0.12, 0.84, 0.08), 0x53dff2, new THREE.Vector3(0, 1.02, -0.545)),
  coloredPart(new THREE.CylinderGeometry(0.13, 0.14, 0.68, 8), 0xf17b2c, new THREE.Vector3(-0.25, 1, -0.48)),
  coloredPart(new THREE.CylinderGeometry(0.13, 0.14, 0.68, 8), 0xf17b2c, new THREE.Vector3(0.25, 1, -0.48)),
  coloredPart(new THREE.CylinderGeometry(0.105, 0.13, 0.16, 8), 0xe5b84c, new THREE.Vector3(-0.25, 1.42, -0.48)),
  coloredPart(new THREE.CylinderGeometry(0.105, 0.13, 0.16, 8), 0xe5b84c, new THREE.Vector3(0.25, 1.42, -0.48)),
  coloredPart(new THREE.CylinderGeometry(0.11, 0.075, 0.19, 8), 0x536372, new THREE.Vector3(-0.25, 0.57, -0.48)),
  coloredPart(new THREE.CylinderGeometry(0.11, 0.075, 0.19, 8), 0x536372, new THREE.Vector3(0.25, 0.57, -0.48)),
  coloredPart(new THREE.BoxGeometry(0.16, 0.12, 0.08), 0xe5b84c, new THREE.Vector3(-0.3, 0.72, -0.56), new THREE.Euler(0, 0, 0.28)),
  coloredPart(new THREE.BoxGeometry(0.16, 0.12, 0.08), 0xe5b84c, new THREE.Vector3(0.3, 0.72, -0.56), new THREE.Euler(0, 0, -0.28)),
], false);
const JETPACK_FLAME_GEOMETRY = mergeGeometries([
  coloredPart(new THREE.ConeGeometry(0.075, 0.34, 7), 0x70efff,
    new THREE.Vector3(-0.25, 0.32, -0.48), new THREE.Euler(0, 0, Math.PI)),
  coloredPart(new THREE.ConeGeometry(0.075, 0.34, 7), 0x70efff,
    new THREE.Vector3(0.25, 0.32, -0.48), new THREE.Euler(0, 0, Math.PI)),
], false);
const JETPACK_SHELL_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.38, metalness: 0.42,
});
const JETPACK_FLAME_MATERIAL = new THREE.MeshBasicMaterial({ vertexColors: true });

function buildJetpackVisual() {
  const root = new THREE.Group();
  root.name = 'equipped-jetpack';
  root.visible = false;
  const shell = new THREE.Mesh(JETPACK_SHELL_GEOMETRY, JETPACK_SHELL_MATERIAL);
  shell.castShadow = true;
  const flames = new THREE.Mesh(JETPACK_FLAME_GEOMETRY, JETPACK_FLAME_MATERIAL);
  flames.name = 'jetpack-exhaust';
  flames.visible = false;
  flames.renderOrder = 2;
  root.add(shell, flames);
  root._flames = flames;
  root._phase = Math.random() * Math.PI * 2;
  return keepModel(root);
}

export function syncJetpackVisual(character, dt = 0, visual = character?.jetpackVisual) {
  if (!visual) return;
  const equipped = !!character?.jetpack && character.alive !== false;
  visual.visible = equipped;
  if (!equipped) return;
  const flames = visual._flames;
  if (!flames) return;
  const thrusting = !!character.jetpack.active;
  flames.visible = thrusting;
  if (!thrusting) return;
  visual._phase += dt * 24;
  flames.scale.set(1, 0.82 + Math.sin(visual._phase) * 0.14, 1);
}

export function buildBotMesh(color, mounted = false, name) {
  const g = buildRunner(color, mounted, name);
  const jetpack = buildJetpackVisual();
  let horse = null;
  let horseLegs = [];
  if (mounted) {
    const lift = 0.95 + HORSE_HEIGHT_DELTA;
    jetpack.position.y += lift;

    const hat = new THREE.Group();
    const felt = new THREE.MeshStandardMaterial({ color: 0x4a2b1d, roughness: 0.96 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 16), felt);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.33, 0.38, 12), felt);
    crown.position.y = 0.22;
    hat.add(brim, crown);
    hat.position.y = 2.79 + HORSE_HEIGHT_DELTA;
    g.add(hat);

    ({ horse, horseLegs } = buildHorseVisual());
    g.add(horse);
  }
  g.add(jetpack);
  return { group: g, jetpack, horse, horseLegs };
}

// Stable best-K selection. Keep the graph's original order on distance ties.
function nearestCandidates(wps, pos, limit, floorPenalty = null) {
  const count = Math.min(limit, wps.length);
  const ids = new Int32Array(count);
  const scores = new Float64Array(count).fill(Infinity);
  for (let i = 0; i < wps.length; i++) {
    const p = wps[i].pos;
    const d = floorPenalty === null ? p.distanceToSquared(pos)
      : p.distanceTo(pos) + (floorPenalty && Math.abs(p.y-pos.y)>2.6 ? 60 : 0);
    if (d >= scores[count-1]) continue;
    let k = count-1;
    while (k > 0 && scores[k-1] > d) {
      scores[k] = scores[k-1];
      ids[k] = ids[k-1];
      k--;
    }
    scores[k] = d;
    ids[k] = i;
  }
  return ids;
}

export class Bot {
  constructor(scene, world, team, name, color = 0x2e7fd8, design = name) {
    this.design = design;
    this.world = world;
    this.team = team;
    this.name = name;
    if (world.jackpot) this.bankRunner = (world.nextRunner = (world.nextRunner || 0) + 1);
    this.isPlayer = false;

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    // Multiplayer host-controlled humans reuse Bot instances and apply the
    // remote client's orientation on every input packet. Keep `up` available
    // on ordinary maps too, not only after entering an Escher map.
    this.up = new THREE.Vector3(0, 1, 0);
    this.radius = world.mounted ? 0.58 : 0.45;
    this.height = world.mounted ? 2.65 + HORSE_HEIGHT_DELTA : 1.8;

    this.hp = 100;
    this.shield = 0;
    this.alive = true;
    this.kills = 0; this.deaths = 0;
    this.damageMult = 1;
    this.powerup = null;
    this.paralyzeT = 0;
    this.jetpack = null;
    this.grapple = false;
    this.dualBlaster = false;
    this._dualBlasterNextLeft = false;
    this.weapons = { blaster: true };
    this.ammo = { blaster: Infinity };
    this.weapon = 'blaster';
    this.cooldown = 0;
    this.warmupT = 0;
    this.warmupWeapon = null;
    this.warmupAudioStop = null;

    this.grounded = false;
    this.path = null;
    this.pathIdx = 0;
    this.target = null;
    this.strafeDir = 1;
    this.strafeTimer = 0;
    this.moveAngle = 0;
    this.thinkTimer = rand(0, 0.4);
    this.aimError = rand(0.13, 0.24);   // generous spray — these are toy darts
    this.reactionTimer = 0;             // pause before opening fire on a new target
    this.facing = 0;                    // desired facing
    this.aimYaw = rand(-Math.PI, Math.PI); // actual facing — turns at a finite rate
    this.lastAttacker = null;
    this.alertTimer = 0;                // "just got shot" — may turn on the attacker
    this.shopping = null;               // pickup we're heading for (refreshed each think)
    this.lootLock = 0;                  // seconds of shopping focus after a kill drop
    this._noticedDropPos = new THREE.Vector3();
    this._noticedDropPending = false;
    this.stuckT = 0;                    // seconds of no progress while wanting to move
    this._stuckCheck = 1.5;
    this._lastPos = new THREE.Vector3();
    this.avoid = null;                  // pickup we gave up on (proved unreachable)
    this.avoidT = 0;
    this._vineExitT = 0;
    this._vineStallT = 0;
    this._vineStallY = null;
    this._vineStallZone = null;
    this._waterRecoveryT = 0;
    this._waterRecoveryPath = false;
    this._surfacing = false;
    this._jetpackThinkT = 0;
    this._jetpackWants = false;
    this._combatRouteT = 0;
    this.combatIntent = 'roam';
    this._lootUtility = -Infinity;
    this._strategyGoal = null;
    this._strategyGoalType = null;
    this._pursuitTarget = null;
    this._lastSeenTargetPos = new THREE.Vector3();
    this._targetMemoryT = 0;
    this._quiet = 0;
    this.horseHeading = 0;
    this.grappleAttached = false;
    this.grappleAnchor = null;
    this.grappleRopeLength = 0;
    this._grappleThinkT = rand(0.08, 0.28);
    this._grappleAge = 0;
    this._grappleGoalY = null;
    this.grappleVisual = world.grappleEnabled ? createGrappleVisual(scene, 0x88d95a) : null;

    const { group, jetpack, horse, horseLegs } = buildBotMesh(color, world.mounted, design);
    this.mesh = group;
    this.jetpackVisual = jetpack;
    this.horseVisual = horse;
    this.horseLegs = horseLegs;
    scene.add(this.mesh);
  }

  cancelWeaponWarmup() {
    this.warmupAudioStop?.();
    this.warmupAudioStop = null;
    this.warmupT = 0;
    this.warmupWeapon = null;
  }

  weaponTriggerReady(dt, wantsFire) {
    const w = WEAPONS[this.weapon];
    const hasAmmo = this.weapon === 'blaster' || this.ammo[this.weapon] > 0;
    if (!w?.warmup) {
      this.cancelWeaponWarmup();
      return wantsFire && hasAmmo && this.cooldown <= 0;
    }
    if (!wantsFire || !hasAmmo || this.cooldown > 0) {
      this.cancelWeaponWarmup();
      return false;
    }
    if (this.warmupWeapon !== this.weapon) {
      this.warmupWeapon = this.weapon;
      this.warmupT = w.warmup;
      this.warmupAudioStop = startWhomperWarmup(this.pos, w.warmup);
      return false;
    }
    this.warmupT -= dt;
    if (this.warmupT > 0) return false;
    this.cancelWeaponWarmup();
    return true;
  }

  finishWeaponShot(w, cadenceJitter = 0) {
    if (this.weapon !== 'blaster') this.ammo[this.weapon]--;
    const cadence = this.weapon === 'blaster' && this.dualBlaster ? 2 : 1;
    this.cooldown = w.warmup ? 0 : weaponShotCooldown(w.rof, cadence, cadenceJitter);
  }

  shotHandSide() {
    if (this.grapple) return -1;
    if (this.weapon !== 'blaster' || !this.dualBlaster) return 1;
    const side = this._dualBlasterNextLeft ? -1 : 1;
    this._dualBlasterNextLeft = !this._dualBlasterNextLeft;
    return side;
  }

  spawn(pos) {
    this.grind = null;
    this.inductionArrival = false;
    this.grinding = false;
    this.grindLock = this.trainBump = 0;
    this.cancelWeaponWarmup();
    this.detachGrapple();
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.hp = 100;
    this.shield = 0;
    this.alive = true;
    this.damageMult = 1;
    this.speedMult = 1;
    this.speedTime = 0;
    this.powerup = null;
    this.paralyzeT = 0;
    this.jetpack = null;
    this.grapple = false;
    this.dualBlaster = false;
    this._dualBlasterNextLeft = false;
    this.weapons = { blaster: true };
    this.ammo = { blaster: Infinity };
    this.weapon = 'blaster';
    this.path = null;
    this.target = null;
    this.shopping = null;
    this.lootLock = 0;
    this._noticedDropPending = false;
    this.stuckT = 0;
    this._lowGravHop = false;
    this._canalLaunch = false;
    this._lastPos.copy(pos);
    this.avoid = null;
    this.avoidT = 0;
    this._roam = null;
    this._vineExitT = 0;
    this._vineStallT = 0;
    this._vineStallY = null;
    this._vineStallZone = null;
    this._waterRecoveryT = 0;
    this._waterRecoveryPath = false;
    this._jetpackThinkT = 0;
    this._jetpackWants = false;
    this._combatRouteT = 0;
    this.combatIntent = 'roam';
    this._lootUtility = -Infinity;
    this._strategyGoal = null;
    this._strategyGoalType = null;
    this._pursuitTarget = null;
    this._lastSeenTargetPos.copy(pos);
    this._targetMemoryT = 0;
    this._quiet = 0;
    clearDrowningState(this);
    this._surfacing = false;
    this.up.set(0, 1, 0);
    this.horseHeading = Math.atan2(-pos.x, -pos.z);
    this.gallopStamina = this.world.horseGallopDuration || 0;
    this.galloping = false;
    this._directGoal = null;
    this._dropGoal = null;
    this._directTime = 0;
    this._stuckCheck = 1.5;
    // PRISM RUN: orient to whatever surface we spawned on
    if (this.world.escher) {
      const nf = prismUp(this.world,this.pos);
      if (nf) this.up.copy(nf);
    }
    showSpawnedMesh(this.mesh, this.pos);
  }

  // Nearest waypoint the bot can actually reach: same floor and clear line of
  // sight. The plain nearest one is often through a wall or directly above —
  // pathing from it left bots grinding into walls until the match ended.
  reachableNearest() {
    const wps = this.world.waypoints;
    const swimming = this._waterZone()?.underwaterArena;
    const ranked = nearestCandidates(wps, this.pos, 20, !swimming);
    const eye = this.eye();
    for (const id of ranked) {
      const w = wps[id].pos;
      if (!hasLOS(eye, _sightGoal.set(w.x, w.y+1.5, w.z), this.world)) continue;
      if (this.world.waypointLinkClearance &&
          !hasRouteClearance(this.pos, w, this.world, this.world.waypointLinkClearance)) continue;
      if (!this.world.crossesRiver?.(this.pos,w)) return id;
    }
    return ranked[0];
  }

  // A kill just dropped point orbs — beeline for them before someone steals them.
  noticeDrop(pos) {
    if (this.pos.distanceToSquared(pos) > 45 * 45) return;
    this._noticedDropPos.copy(pos);
    this._noticedDropPending = true;
  }

  die() {
    this.cancelWeaponWarmup();
    this.detachGrapple();
    this.jetpack = null;
    this.grapple = false;
    this._jetpackWants = false;
    this._noticedDropPending = false;
    this.alive = false;
    this.mesh.visible = false;
  }

  detachGrapple() {
    this.grappleAttached = false;
    this.grappleAnchor = null;
    this.grappleRopeLength = 0;
    this._grappleAge = 0;
    this._grappleGoalY = null;
    updateGrappleVisual(this.grappleVisual, null, null, false);
  }

  bestWeapon() {
    for (const id of [...WEAPON_ORDER].reverse()) {
      if (id === 'blaster' || (this.weapons[id] && this.ammo[id] > 0)) return id;
    }
    return 'blaster';
  }

  eye() {
    const visualScale = this.world.characterVisualScale?.(this) || 1;
    const eyeHeight = this.world.mounted ? 2.5 + HORSE_HEIGHT_DELTA : 1.55;
    return new THREE.Vector3(this.pos.x, this.pos.y + eyeHeight * visualScale, this.pos.z);
  }

  // Target acquisition with human-ish senses:
  //  - vision limited to a ~140° cone around current facing
  //  - "hearing": very close enemies are noticed regardless of facing
  //  - getting shot reveals the attacker for a few seconds
  //  - stickiness: keep fighting the current target instead of hopping to whoever's nearest
  think(characters) {
    const opponents = characters.filter(ch => ch !== this && ch.alive && ch.team !== this.team);
    const leaderScore = Math.max(this.score || 0, ...opponents.map(ch => ch.score || 0));
    this.shopping = this.bestLoot({ leaderScore, characters, quiet:this._quiet>2.5 });
    const myEye = this.eye();
    const eyeOf = (ch) => ch.eye ? ch.eye() : new THREE.Vector3(
      ch.pos.x,
      ch.pos.y + (this.world.mounted ? 2.45 + HORSE_HEIGHT_DELTA : 1.5) * (this.world.characterVisualScale?.(ch) || 1),
      ch.pos.z,
    );

    // Just got shot by someone new? Give the attacker a large priority boost,
    // but still let a badly hurt bot break contact for nearby sustain.
    const atk = this.lastAttacker;
    let best = null, bestScore = -Infinity, heardShot=null, nearestSound=40;
    for (const ch of opponents) {
      const d = ch.pos.distanceTo(this.pos);
      if (d > 60) continue;
      const dirTo = Math.atan2(ch.pos.x - this.pos.x, ch.pos.z - this.pos.z);
      const inFov = Math.abs(angDiff(dirTo, this.aimYaw)) < 1.22; // ~140° cone
      const firing = this.world._t - ch.lastShotAt < .85;
      const heard = d < 8 || (d < 27 && firing);
      if(firing && d<nearestSound && Math.abs(this.pos.y-ch.pos.y)<8) {
        heardShot=ch;
        nearestSound=d;
      }
      const alerted = this.alertTimer > 0 && ch === this.lastAttacker;
      const tracking = ch === this.target;
      if (!inFov && !heard && !alerted && !tracking) continue;
      if (!hasLOS(myEye, eyeOf(ch), this.world)) continue;
      const score = combatTargetScore(this, ch, d, {
        isLeader: (ch.score || 0) >= leaderScore && leaderScore > 0,
        isCurrent: ch === this.target,
        isAttacker: alerted && ch === atk,
      });
      if (score > bestScore) { best = ch; bestScore = score; }
    }
    if (best && best !== this.target) {
      this.reactionTimer = best === atk && this.alertTimer > 0 ? rand(0.3, 0.6) : rand(0.4, 0.9);
    }
    this.target = best;
    if(best) this._quiet = 0;
    if (!best && heardShot && this._quiet>3 && this._targetMemoryT<=0 &&
        !characters.some(c=>c!==this && c.alive && c._strategyGoal===heardShot)) {
      // Follow a sound to its last location. Firing still requires sight.
      this._pursuitTarget=heardShot;
      this._lastSeenTargetPos.copy(heardShot.lastShotPos);
      this._targetMemoryT=3.6;
    }
    if (!best && this._targetMemoryT <= 0 && this._quiet > 4) {
      const ally = teammateInCombat(this, characters);
      if (ally) {
        this._pursuitTarget = ally.target;
        this._lastSeenTargetPos.copy(ally._lastSeenTargetPos);
        this._targetMemoryT = 5;
      }
    }
    if (best) {
      this._pursuitTarget = best;
      this._lastSeenTargetPos.copy(best.pos);
      this._targetMemoryT = rand(2.8, 4.6);
    }
    this.weapon = this.bestWeapon();
    if (this.weapon !== 'blaster' && !(this.ammo[this.weapon] > 0)) this.weapon = 'blaster';
    this.combatIntent = chooseCombatIntent(this, this.target, this.shopping, {
      leaderScore,
      lootUtility: this._lootUtility,
    });
    // Healthy bots briefly investigate the last place a valuable opponent was
    // seen instead of forgetting a fight the instant someone rounds a corner.
    if (!this.target && this._targetMemoryT > 0 && this._pursuitTarget?.alive &&
        (this.hp || 0) + (this.shield || 0) >= 65 &&
        ((this._pursuitTarget.score || 0) >= (this.score || 0) || !this.shopping || this._quiet>3)) {
      this.combatIntent = 'pursue';
    }
    this.repath(false);
  }

  // Score known pickups by match value, need and travel distance.
  bestLoot(context = {}) {
    const items = this.world.getPickups ? this.world.getPickups() : [];
    let best = null, bs = -Infinity;
    for (const it of items) {
      if (!it.active || it === this.avoid) continue;
      const d = it.def.pos.distanceTo(this.pos);
      if (d > (this.world.mounted ? 155 : 95)) continue;
      // A dropped badge is a local scramble, not a map-wide beacon.
      if (it.temporary && d > 32 && this.lootLock <= 0 && !this._noticedDropPending) continue;
      let ahead = 0, crowd = 0, rivals = 0;
      for (const rival of context.characters || []) {
        if (!rival.alive || rival === this) continue;
        const d2 = rival.pos.distanceToSquared(it.def.pos);
        if (rival._strategyGoal === it && d2 < d*d) ahead += rival.team === this.team ? 2 : 1;
        if (d2 < 15*15) crowd++;
        if (rival.team!==this.team && (d2 < 15*15 || (rival._strategyGoal===it && d2 < 38*38))) rivals++;
      }
      const utility = pickupUtility(this, it.def, d, {
        leaderScore: context.leaderScore, ahead, crowd, rivals, quiet:context.quiet, weaponPickupAmmo: WEAPON_PICKUP_AMMO,
      }) + (this._strategyGoal === it ? 10 : 0);
      if (utility > bs) { bs = utility; best = it; }
    }
    this._lootUtility = bs;
    return best;
  }

  // Repath occasionally, or when the path is exhausted
  repath(force) {
    if (this.grind || this._directGoal) return;
    // Kill notifications can arrive inside the damage/death call stack. Defer
    // all waypoint visibility checks and pathfinding to this staggered think.
    if (this._noticedDropPending) {
      this._noticedDropPending = false;
      const from = this.reachableNearest();
      const to = nearestWaypoint(this.world, this._noticedDropPos);
      this.path = this._findPath(from, to, { avoidWater: true }) || [from];
      this.pathIdx = 0;
      this.lootLock = 4;
      this._strategyGoal = null;
      this._strategyGoalType = null;
      return;
    }
    // committed to a fresh kill drop — don't let combat rolls redirect us
    if (!force && this.lootLock > 0 && this.path && this.pathIdx < this.path.length) return;
    const loot = this.shopping;
    const hasRoute = this.path && this.pathIdx < this.path.length;
    const bank = this.world.jackpot;
    const pursueBank = bank && bank.progress < 1 && this.hp + this.shield > 33 &&
      ((this.bankRunner + bank.round) % 3 === 0 || this.pos.distanceToSquared(bank.zone) < 68);
    if (pursueBank) {
      if (!force && hasRoute && this._strategyGoal === bank.zone) return;
      this._strategyGoalType = 'bank';
      this._strategyGoal = bank.zone;
      this.path = this._pathTowardPosition(this.reachableNearest(), bank.zone);
      this.pathIdx = 0;
      return;
    }
    const desiredType = (this.combatIntent === 'recover' || this.combatIntent === 'loot') && loot
      ? 'loot'
      : this.combatIntent === 'evade' && this.target
        ? 'evade'
        : this.combatIntent === 'pursue' && this._targetMemoryT > 0
          ? 'pursue'
          : this.target ? 'engage' : loot ? 'loot' : 'roam';
    const desiredGoal = desiredType === 'loot' ? loot
      : desiredType === 'pursue' ? this._pursuitTarget
        : (desiredType === 'engage' || desiredType === 'evade') ? this.target : null;
    if (!force && hasRoute && desiredType === this._strategyGoalType && desiredGoal === this._strategyGoal) return;

    const from = this.reachableNearest();
    let goal = null;
    let route = null;
    if ((this.combatIntent === 'recover' || this.combatIntent === 'loot') && loot) {
      goal = loot;
      route = this._pathTowardPosition(from, loot.def.pos);
    } else if (this.combatIntent === 'evade' && this.target) {
      const to = this._evasionWaypoint(from, this.target);
      goal = this.target;
      route = this._findPath(from, to, { avoidWater: true });
    } else if (this.combatIntent === 'pursue' && this._targetMemoryT > 0) {
      goal = this._pursuitTarget;
      route = this._pathTowardPosition(from, this._lastSeenTargetPos);
    } else if (this.target) {
      goal = this.target;
      route = this._pathTowardPosition(from, this.target.pos);
    } else if (loot) {
      goal = loot;
      route = this._pathTowardPosition(from, loot.def.pos);
    } else {
      const to = this._randomRoamWaypoint(from);
      goal = null;
      route = this._findPath(from, to, { avoidWater: true });
    }
    this._strategyGoal = goal;
    this._strategyGoalType = desiredType;
    this.path = route || [from];
    this.pathIdx = 0;
  }

  // The waypoint nearest a target can live in another disconnected component.
  // Try progressively farther destination nodes and keep the first route that
  // is actually connected to the bot's current component.
  _pathTowardPosition(from, pos) {
    const wps = this.world.waypoints || [];
    const routes = waypointRoutes(this.world, from);
    for (const to of nearestCandidates(wps, pos, 28)) {
      if (routes.hops[to] < 0 || (to === from && this.pos.distanceTo(pos) > 5)) continue;
      return this._findPath(from, to, { avoidWater:true });
    }
    return null;
  }

  // A new destination can still start with the same blocked approach.
  // Back out along a clear lane before asking the graph for another route.
  _breakStall() {
    const blocked = this.world.waypoints[this.path?.[this.pathIdx]]?.pos || this.shopping?.def.pos;
    const bearing = blocked ? Math.atan2(blocked.x-this.pos.x, blocked.z-this.pos.z) : this.aimYaw;
    const swimming = this._waterZone()?.underwaterArena;
    const goal = this.pos.clone();
    let best = -Infinity;
    for (let i=0; i<12; i++) {
      const angle = bearing + i*Math.PI/6;
      const dx = Math.sin(angle), dz = Math.cos(angle);
      for (const length of [10,6,3]) {
        const x = this.pos.x + dx*length, z = this.pos.z + dz*length;
        goal.set(x,this.pos.y,z);
        if (!hasRouteClearance(this.pos,goal,this.world,this.radius) ||
            !hasLOS(this.eye(),goal.clone().addScaledVector(UPY,1.35),this.world)) continue;
        if (!swimming && (this._inLava(x,this.pos.y,z) || this._isOpenWaterAt(x,z) ||
            !this._hasWalkableSupportAt(x,z))) continue;
        const score = length - Math.cos(angle-bearing)*3 + rand(0,2);
        if (score>best) {
          best = score;
          this._directGoal = goal.clone();
        }
        break;
      }
    }
    this._directTime = this._directGoal ? (swimming ? 3 : 1.65) : 0;
    this.path = null;
    this._strategyGoal = null;
    this._strategyGoalType = null;
    this.lootLock = 0;
    if (this.shopping) { this.avoid = this.shopping; this.avoidT = 12; }
    this.shopping = null;
  }

  _evasionWaypoint(from, target) {
    const wps = this.world.waypoints || [];
    const targetEye = target.eye ? target.eye() : new THREE.Vector3(
      target.pos.x,
      target.pos.y + 1.5 * (this.world.characterVisualScale?.(target) || 1),
      target.pos.z,
    );
    const wet = this._wetWaypoints();
    const all = waypointRoutes(this.world, from);
    const dry = wet ? waypointRoutes(this.world, from, wet) : all;
    const scores = new Float64Array(wps.length).fill(-Infinity);
    let best = from, bestScore = -Infinity;
    for (let i = 0; i < wps.length; i++) {
      if (wet?.[i]) continue;
      const hops = dry.hops[i] >= 0 ? dry.hops[i] : all.hops[i];
      if (hops < 0 || hops > 8) continue;
      const p = wps[i].pos;
      const score = p.distanceTo(target.pos) * 1.25 - p.distanceTo(this.pos) * .25;
      scores[i] = score;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    // Even with cover, some routes can't beat the best exposed position.
    for (let i = 0; i < wps.length; i++) {
      const score = scores[i] + 18;
      if (score < bestScore || (score === bestScore && i >= best) || score === -Infinity) continue;
      const p = wps[i].pos;
      if (!hasLOS(targetEye, _sightGoal.set(p.x, p.y+1.4, p.z), this.world)) {
        best = i;
        bestScore = score;
      }
    }
    return best;
  }

  _randomRoamWaypoint(from = this.reachableNearest()) {
    const wps = this.world.waypoints || [];
    if (!wps.length) return 0;
    const fromPos = wps[from]?.pos || this.pos;
    const dry = [], wet = this._wetWaypoints();
    for (let i = 0; i < wps.length; i++) {
      if (!wet?.[i]) dry.push(i);
    }
    const pool = dry.length ? dry : wps.map((_, i) => i);
    let best = pool[Math.floor(Math.random() * pool.length)];
    let bestScore = -Infinity;
    for (let tries = 0; tries < Math.min(8, pool.length); tries++) {
      const i = pool[Math.floor(Math.random() * pool.length)];
      const d = wps[i].pos.distanceTo(fromPos);
      const verticalBonus = Math.abs(wps[i].pos.y - fromPos.y) * 1.8;
      const score = d + verticalBonus + rand(-8, 8);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  _findPath(fromIdx, toIdx, opts = {}) {
    if (!opts.avoidWater) return findPath(this.world, fromIdx, toIdx);
    if (fromIdx === toIdx) return [toIdx];
    const wet = this._wetWaypoints();
    if (wet && !wet[toIdx]) {
      const dry = waypointPath(waypointRoutes(this.world, fromIdx, wet), toIdx);
      if (dry) return dry;
    }
    return findPath(this.world, fromIdx, toIdx);
  }

  _routeTowardPosition(pos) {
    const from = this.reachableNearest();
    this.path = this._pathTowardPosition(from, pos) || [from];
    this.pathIdx = 0;
  }

  _wetWaypoints() {
    return wetWaypoints(this.world, (x,z,surface,y) => this._hasDrySupportOverWater(x,z,surface,y));
  }

  // Outward cardinal normal of the nearest surface (which way is "up" here),
  // biased toward the current up so it doesn't flip-flop between two surfaces.
  _nearSurf() {
    const mid = this.pos.clone().addScaledVector(this.up, this.height * 0.5);
    return prismUp(this.world,mid,this.up);
  }

  /* PRISM RUN: bots wall-walk too. They head for a goal (an enemy, else a
     random surface waypoint), run up walls they hit, hop across to other
     faces, and shoot at anything they can see — feet on any surface. */
  updateEscher(dt, characters, fire) {
    if (!this.up) this.up = new THREE.Vector3(0, 1, 0);
    if (!this._nrm) this._nrm = new THREE.Vector3();
    const up = this.up;

    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.4;
      // nearest enemy in line of sight becomes the target
      const eye = this.pos.clone().addScaledVector(up, 1.4);
      let best = null, bd = 1e9;
      for (const ch of characters) {
        if (ch === this || !ch.alive || ch.team === this.team) continue;
        const d = ch.pos.distanceTo(this.pos);
        if (d > 60 || d >= bd) continue;
        const te = ch.pos.clone().addScaledVector(ch.up || UPY, 1.2);
        if (hasLOS(eye, te, this.world)) { best = ch; bd = d; }
      }
      if (best && best !== this.target) this.reactionTimer = rand(0.3, 0.7);
      this.target = best;
      this.weapon = this.bestWeapon();
      if (this.weapon !== 'blaster' && !(this.ammo[this.weapon] > 0)) this.weapon = 'blaster';
    }
    this.reactionTimer -= dt; this.alertTimer -= dt;
    if (this.speedTime > 0) { this.speedTime -= dt; if (this.speedTime <= 0) this.speedMult = 1; }

    // pick / refresh a roam goal on some face
    const wps = this.world.faceWps || [];
    if (!this._roam || this.pos.distanceTo(this._roam) < 4 || Math.random() < 0.02 * (dt * 60)) {
      if (wps.length) this._roam = wps[Math.floor(Math.random() * wps.length)];
    }
    // Wanderlust: every so often commit to a DIFFERENT face for a few seconds,
    // ignoring the fight, so bots spread across the walls and ceiling instead
    // of all piling onto the floor. Bias the pick toward far-off surfaces.
    this._faceCommitT = (this._faceCommitT || 0) - dt;
    if (this._faceCommitT < -rand(3, 7)) {
      this._faceCommitT = rand(2.5, 4.5);
      let pickWp = null, tries = 0;
      while (tries++ < 6) {
        const w = wps[Math.floor(Math.random() * wps.length)];
        if (w && (!this.up || Math.abs((new THREE.Vector3().subVectors(w, this.pos)).normalize().dot(this.up)) < 0.6)) { pickWp = w; break; }
      }
      this._faceGoal = pickWp || wps[Math.floor(Math.random() * wps.length)];
    }
    const committing = this._faceCommitT > 0 && this._faceGoal;
    const goal = committing ? this._faceGoal
      : (this.target && this.target.alive) ? this.target.pos : (this._roam || this.pos);

    // move toward the goal, flattened onto the surface we're standing on
    const moveScale = this.world.characterMoveScale?.(this) || 1;
    let speed = this.world.playerSpeed * moveScale * 0.8 * (this.speedMult || 1);
    const toGoal = new THREE.Vector3().subVectors(goal, this.pos);
    const goalUp = toGoal.dot(up);                         // how far the goal is "above" us
    const mv = toGoal.clone().addScaledVector(up, -goalUp);
    const md = mv.length();
    if (md > 0.5) mv.multiplyScalar(1 / md); else mv.set(0, 0, 0);

    const vUp = this.vel.dot(up);
    const planar = this.vel.clone().addScaledVector(up, -vUp);
    const accel = this.grounded ? 8 : 2;
    planar.addScaledVector(mv.clone().multiplyScalar(speed).sub(planar), Math.min(1, accel * dt));
    this.vel.copy(planar).addScaledVector(up, vUp);

    // jump: to reach a goal on another face (goal is "above" us) or the odd hop
    this._jumpT = (this._jumpT || 0) - dt;
    if (this.grounded && this._jumpT <= 0 && (goalUp > 3.5 || (md > 2 && Math.random() < 0.03))) {
      this.vel.addScaledVector(up, this.world.jumpVel);
      this.vel.addScaledVector(mv, speed * 0.6);           // leap toward the goal
      this._jumpT = 1.0;
    }

    // airborne → gravity toward nearest surface; grounded → climb walls ahead
    if (!this.grounded) { const nf = this._nearSurf(); if (nf && nf.dot(up) < 0.99) this.up.copy(nf); }
    this.grounded = moveCharacterUp(this, this.world, dt, this._nrm);
    if (this.grounded) this._climbEscher(mv);

    // aim + fire at the target from any orientation
    this.cooldown -= dt;
    const wantsFire = this.target && this.target.alive && this.reactionTimer <= 0;
    if (this.weaponTriggerReady(dt, wantsFire)) {
      const w = WEAPONS[this.weapon];
      const origin = this.pos.clone().addScaledVector(up, 1.4);
      const aim = this.target.pos.clone().addScaledVector(this.target.up || UPY, 0.9);
      const e = this.aimError * 9;
      aim.x += rand(-1, 1) * e; aim.y += rand(-1, 1) * e; aim.z += rand(-1, 1) * e;
      leadTarget(aim, origin, this.target.vel, w, this.world.gravity);
      const dir = aim.sub(origin).normalize();
      this._face = dir.clone();
      const side = this.shotHandSide();
      const right = new THREE.Vector3().crossVectors(dir, up).normalize();
      fire(this, origin.addScaledVector(dir, 0.9).addScaledVector(right, side * 0.22), dir, this.weapon);
      this.finishWeaponShot(w, rand(0.05, 0.18));
    }

    // orient the mesh upright on its surface, facing its heading/target
    let face = (this.target ? new THREE.Vector3().subVectors(this.target.pos, this.pos) : mv.clone());
    face.addScaledVector(up, -face.dot(up));
    if (face.lengthSq() < 0.01) { face.set(1, 0, 0).addScaledVector(up, -up.x); }
    face.normalize();
    this.mesh.position.copy(this.pos).addScaledVector(up, 0);
    this.mesh.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().lookAt(new THREE.Vector3(), face.clone().negate(), up));
  }

  _climbEscher(mv) {
    if (mv.lengthSq() < 0.25) return;
    const probe = this.pos.clone().addScaledVector(mv, this.radius + 0.5).addScaledVector(this.up, 0.7);
    let solid = false;
    for (const c of nearbySolids(this.world, probe.x, probe.z)) {
      if (c.type !== 'box') continue;
      if (probe.x > c.min.x && probe.x < c.max.x && probe.y > c.min.y && probe.y < c.max.y &&
          probe.z > c.min.z && probe.z < c.max.z) { solid = true; break; }
    }
    if (!solid) return;
    const oldUp = this.up.clone();
    this.up.copy(cardinal(mv.clone().negate()));
    this.pos.addScaledVector(this.up, 0.06);
    this.vel.copy(oldUp).multiplyScalar(Math.max(this.vel.length(), 6));
  }

  update(dt, characters, fire) {
    if (!this.alive) return;
    if (this.powerup) {
      this.powerup.timeLeft -= dt;
      if (this.powerup.timeLeft <= 0) { this.powerup = null; this.damageMult = 1; }
    }
    if (this.world.escher) return this.updateEscher(dt, characters, fire);

    if (this.paralyzeT > 0) {
      this.detachGrapple();
      this.paralyzeT = Math.max(0, this.paralyzeT - dt);
      stepJetpack(this.jetpack, this.vel, dt, false);
      this.vel.x *= Math.exp(-12 * dt);
      this.vel.z *= Math.exp(-12 * dt);
      this.grounded = moveCharacter(this, this.world, dt);
      this.cooldown = Math.max(0, this.cooldown - dt);
      this.cancelWeaponWarmup();
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.y = this.aimYaw;
      return;
    }

    this._quiet += dt;
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.4;
      this.think(characters);
    }
    this.reactionTimer -= dt;
    this.alertTimer -= dt;
    this.lootLock -= dt;
    this.avoidT -= dt;
    this._targetMemoryT = Math.max(0, this._targetMemoryT - dt);
    this._combatRouteT = Math.max(0, this._combatRouteT - dt);
    this._directTime -= dt;
    this._waterRecoveryT = Math.max(0, this._waterRecoveryT - dt);
    if (this._directGoal && (this._directTime <= 0 || this.pos.distanceToSquared(this._directGoal)<2)) {
      this._directGoal = null;
      this.path = null;
      this.thinkTimer = 0;
    }
    if (this.avoidT <= 0) this.avoid = null;

    // Stuck detection: no progress while wanting to move → hop (clears ledge
    // lips), and if that doesn't free us, abandon the plan entirely. Without
    // this, bots collect in dead-end grind states as the match goes on.
    this._stuckCheck -= dt;
    if (this._stuckCheck <= 0) {
      this._stuckCheck = 1.5;
      const wantsMove = this.target || this.shopping || this.path?.length;
      if (wantsMove && this.pos.distanceTo(this._lastPos) < 2.4) this.stuckT += 1.5;
      else this.stuckT = 0;
      this._lastPos.copy(this.pos);
      if (this.stuckT >= 3) {
        this._breakStall();
        this._combatRouteT = 2.5;
        this.stuckT = 0;
      } else if (this.stuckT >= 1.5 && this.grounded) {
        this.vel.y = this.world.jumpVel;
      }
    }

    if (this.speedTime > 0) {
      this.speedTime -= dt;
      if (this.speedTime <= 0) this.speedMult = 1;
    }
    this._vineExitT = Math.max(0, (this._vineExitT || 0) - dt);
    const vine = this._vineZone();
    const water = vine ? null : this._waterZone();
    // Flooded decks still register as waterZones, but standing on a slab is
    // wading — not a swim-out hazard that should steer toward the AABB lip.
    const wading = !!(water && !water.waterfall &&
      this._hasDrySupportOverWater(this.pos.x, this.pos.z, water.surfaceY));
    if (!water && !vine) this._waterRecoveryPath = false;
    const moveScale = this.world.characterMoveScale?.(this) || 1;
    const waterMoveMult = water?.waterfall ? 0.68 : waterSpeedMultiplier(this, water);
    let speed = this.world.playerSpeed * moveScale * 0.82 * (this.speedMult || 1) * waterMoveMult;
    // Solar Flare exterior (and similar) override gravity via gravityAt — use the
    // local field so roof fights don't strafe like indoor full-G combat.
    const localGrav = this.world.gravityAt?.(this.pos, this) ?? this.world.gravity;
    const lowGrav = localGrav < 12;
    const exposed = !!(this.world.orrery || this.world.cometField);
    if (this.world.orrery && this.grounded && !this._directGoal &&
        (!this.target || this.pos.distanceToSquared(this.target.pos)>18*18)) {
      const pose = this.world.orrery.pose;
      const end = orreryCrossing(this.pos,pose,this.world.playerSpeed*.82);
      if (end) {
        this._directGoal = new THREE.Vector3(...end);
        this._directTime = pose.seconds;
        this.vel.y = 0;
      }
    }
    let moveX = 0, moveZ = 0;

    // --- navigation ---
    let wpTarget = null;
    if (this.path && this.pathIdx < this.path.length) {
      wpTarget = this.world.waypoints[this.path[this.pathIdx]].pos;
      const flatD = Math.hypot(wpTarget.x - this.pos.x, wpTarget.z - this.pos.z);
      const from = this.path[this.pathIdx], to = this.path[this.pathIdx+1];
      const link = flatD<2.2 && this.world.skateLinks?.find(l=>l.nodes.includes(from) && l.nodes.includes(to));
      const drop = this.world.waypoints[from].drops?.has(to);
      // Keep aiming at a narrow pad until it actually launches us.
      if(to!=null && this.world.waypoints[from].launch===to) {
        if(this._canalLaunch && this.vel.y>0 && flatD<2.6) this.pathIdx++;
      } else if(drop && this.grounded && flatD<1.12 && Math.abs(wpTarget.y-this.pos.y)<.6) {
        this._directGoal = this._dropGoal = this.world.waypoints[to].pos;
        this._directTime = this.pos.distanceTo(this._dropGoal)/speed+.4;
        this.pathIdx++;
      } else if (link && link.rail!==this.world.induction && this.grounded && !this.grindLock &&
          flatD<1.25 && Math.abs(wpTarget.y-this.pos.y)<.45) {
        const sign = link.nodes[0]===from ? 1 : -1;
        const segment = sign===1 ? link.rail.segments[0] : link.rail.segments.at(-1);
        const intercept = wpTarget.clone().addScaledVector(segment.dir,sign*3.5);
        this.vel.subVectors(intercept,this.pos).multiplyScalar(1.7);
        this.vel.y = this.world.jumpVel;
        this._canalLaunch = true;
        this.grounded = false;
        this.pathIdx++;
      } else if (!link && !drop && flatD < (this.world.mounted ? 5 : 2.2) && Math.abs(wpTarget.y-this.pos.y)<3) {
        this.pathIdx++;
      }
    }

    // Final approach: waypoints only get you *near* an item — walk the last
    // stretch straight onto it, or the orb just spins there forever.
    const shop = this.shopping;
    const committedToLoot = this.combatIntent === 'recover' || this.combatIntent === 'loot';
    if (shop && shop.active && (!this.target || this.lootLock > 0 || committedToLoot)) {
      const lp = shop.def.pos;
      const fd = Math.hypot(lp.x - this.pos.x, lp.z - this.pos.z);
      // low grav: only beeline on the same flat — a straight walk can cross a void gap
      const [maxD, maxDy] = lowGrav ? [5, 1] : this.world.mounted ? [42, 5] :
        water?.underwaterArena ? [12, 12] : [12, 2.5];
      if (fd < maxD && Math.abs(lp.y - this.pos.y) < maxDy &&
          hasRouteClearance(this.pos,lp,this.world,.38) && !this.world.crossesRiver?.(this.pos,lp)) wpTarget = lp;
    }

    // Water is a navigation hazard for bots: normal combat/loot steering can
    // keep them swimming in place, so route out immediately instead of waiting
    // for drowning to become dangerous.
    let waterRecoveryGoal = null;
    if (water && !wading && !water.underwaterArena) {
      waterRecoveryGoal = this._waterRecoveryGoal(water, dt);
      if (waterRecoveryGoal) wpTarget = waterRecoveryGoal;
    }

    // If a bot is swimming near an escape vine, bias the current leg toward
    // the vine center. Once attached, vine motion takes over and climbs out.
    let waterVineGoal = null;
    if (water && !wading && !waterRecoveryGoal) {
      waterVineGoal = this._nearbyVineGoal(12);
      if (waterVineGoal) wpTarget = waterVineGoal;
    }

    const bank = this._strategyGoalType === 'bank' ? this.world.jackpot : null;
    if (this._directGoal && !waterRecoveryGoal && !waterVineGoal) {
      wpTarget = this._directGoal;
      const dx = wpTarget.x-this.pos.x, dz = wpTarget.z-this.pos.z;
      const distance = Math.max(.1,Math.hypot(dx,dz));
      moveX = dx/distance;
      moveZ = dz/distance;
      this.facing = this.target ? Math.atan2(this.target.pos.x-this.pos.x,this.target.pos.z-this.pos.z)
        : Math.atan2(dx,dz);
    } else if (bank && bank.progress < 1 && bank.zone === this._strategyGoal) {
      const goal = this.pos.distanceToSquared(bank.zone) < 30 ? bank.zone : (wpTarget || bank.zone);
      const x = goal.x - this.pos.x, z = goal.z - this.pos.z;
      const d = Math.hypot(x, z);
      if (d > (goal === bank.zone ? 2.25 : .35)) {
        moveX = x / d; moveZ = z / d;
      }
      this.facing = this.target
        ? Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z)
        : Math.atan2(x, z);
    } else if (waterRecoveryGoal || waterVineGoal) {
      const to = new THREE.Vector3().subVectors(waterRecoveryGoal || waterVineGoal, this.pos);
      to.y = 0;
      const d = to.length();
      if (d > 0.1) { to.normalize(); moveX = to.x; moveZ = to.z; }
      this.facing = this.target
        ? Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z)
        : Math.atan2(moveX, moveZ);
    } else if (this.target && this.combatIntent === 'engage' && !lowGrav && this._combatRouteT <= 0) {
      // combat: run around — pick a fresh maneuver (an angle relative to the
      // target direction) every second or so, with the odd dodge-hop
      const to = new THREE.Vector3().subVectors(this.target.pos, this.pos);
      to.y = 0;
      const dist = to.length();
      to.normalize();
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeTimer = rand(0.5, 1.3);
        const angles = dist > 24
          ? [-50, -25, 0, 0, 25, 50, -90, 90]        // far: weave closer
          : dist < 8
            ? [140, 180, -140, -100, 100]            // too close: back off
            : [-110, -70, -45, 45, 70, 110, 150, -150]; // mid: orbit & juke
        this.moveAngle = pick(angles) * Math.PI / 180;
        // Dodge-hop only on strafe refresh (~0.5–1.3s), not every frame.
        // Don't hop toward unsupported void (Solar Flare roofs, asteroid lips).
        const hca = Math.cos(this.moveAngle), hsa = Math.sin(this.moveAngle);
        const hopX = to.x * hca - to.z * hsa;
        const hopZ = to.z * hca + to.x * hsa;
        const flight = this.world.jumpVel / localGrav;
        if (this.grounded && Math.random() < 0.22 &&
            this._hasWalkableSupportAt(this.pos.x + hopX * 2.6, this.pos.z + hopZ * 2.6) &&
            (!exposed || this._hasWalkableSupportAt(this.pos.x + (this.vel.x+hopX*speed)*flight,
              this.pos.z + (this.vel.z+hopZ*speed)*flight))) {
          this.vel.y = this.world.jumpVel;
        }
      }
      const ca = Math.cos(this.moveAngle), sa = Math.sin(this.moveAngle);
      moveX = to.x * ca - to.z * sa;
      moveZ = to.z * ca + to.x * sa;
      this.facing = Math.atan2(to.x, to.z);
      // snatch a nearby point orb mid-fight: steer the maneuver through it
      // while still facing (and shooting at) the target
      if (shop && shop.active && shop.def.kind === 'points') {
        const fd = Math.hypot(shop.def.pos.x - this.pos.x, shop.def.pos.z - this.pos.z);
        if (fd > 0.3 && fd < 9 && Math.abs(shop.def.pos.y - this.pos.y) < 2) {
          moveX = (shop.def.pos.x - this.pos.x) / fd;
          moveZ = (shop.def.pos.z - this.pos.z) / fd;
        }
      }
      // Seeing an opponent does not mean the chosen strafe lane is walkable.
      // If the capsule-sized probe hits cover, immediately fall back to the
      // waypoint route around it and keep that recovery active long enough to
      // clear the wall instead of retrying the same blocked strafe next frame.
      _combatRouteProbe.set(
        this.pos.x + moveX * 1.6,
        this.pos.y,
        this.pos.z + moveZ * 1.6,
      );
      if (!hasRouteClearance(this.pos, _combatRouteProbe, this.world, 0.32)) {
        this._routeTowardPosition(this.target.pos);
        this._combatRouteT = 2.25;
        const routeIdx = this.path?.[this.pathIdx];
        const routeTarget = routeIdx == null ? null : this.world.waypoints[routeIdx]?.pos;
        if (routeTarget) {
          const dx = routeTarget.x - this.pos.x;
          const dz = routeTarget.z - this.pos.z;
          const routeDist = Math.hypot(dx, dz);
          if (routeDist > 0.1) { moveX = dx / routeDist; moveZ = dz / routeDist; }
        }
      }
    } else if (wpTarget) {
      // On low-grav maps bots keep waypoint-hopping even in combat —
      // strafing on curved asteroid surfaces slides them into the void.
      const to = new THREE.Vector3().subVectors(wpTarget, this.pos);
      const dy = to.y; to.y = 0;
      const d = to.length();
      if (d > 0.1) { to.normalize(); moveX = to.x; moveZ = to.z; }
      this.facing = this.target
        ? Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z)
        : Math.atan2(moveX, moveZ);

      if (this.grounded) {
        if (lowGrav && (d > 10 || dy > 2.5)) {
          // Exact ballistic hop: touch down on the waypoint at time T (the
          // apex of the solved arc is always at or above the target, and the
          // integrator lands a hair low — straight into the platform top).
          const T = clamp(d / 11, 1.4, 3.6);
          const gravity = this.world.gravityAt?.(this.pos, this) ?? this.world.gravity;
          this.vel.x = (wpTarget.x - this.pos.x) / T;
          this.vel.z = (wpTarget.z - this.pos.z) / T;
          this.vel.y = dy / T + 0.5 * gravity * T;
          this.pos.y += 0.4; // clear the launch surface
          this.grounded = false;
          this._lowGravHop = true;
        } else if (!lowGrav && dy > 1 && d < 4) {
          this.vel.y = this.world.jumpVel; // small hop up ledges
        }
      }
    }

    // --- movement physics ---
    // Mid-flight on a committed low-grav hop: don't drag horizontal speed down
    // toward walk speed or the arc falls short. Accidental falls still steer.
    const inFlight = !this.grounded && ((lowGrav && this._lowGravHop) || this._canalLaunch);
    if (!inFlight) {
      const ml = Math.hypot(moveX, moveZ);
      if (ml > 1) { moveX /= ml; moveZ /= ml; }
      const lavaNow = this._inLava(this.pos.x, this.pos.y, this.pos.z);
      const probeX = this.pos.x + moveX * 2.1;
      const probeZ = this.pos.z + moveZ * 2.1;
      const lookAhead = wpTarget && !this.target ? clamp(this.pos.distanceTo(wpTarget),2.1,4.4) : 4.4;
      const lipX = this.pos.x + moveX * lookAhead;
      const lipZ = this.pos.z + moveZ * lookAhead;
      if (this._inLava(probeX, this.pos.y, probeZ)) {
        const away = this._lavaAvoidVector(probeX, probeZ);
        moveX = away.x;
        moveZ = away.z;
        if (this.grounded && !lavaNow) this.vel.y = Math.max(this.vel.y, this.world.jumpVel * 0.55);
      } else if (lavaNow) {
        const away = this._lavaAvoidVector(this.pos.x, this.pos.z);
        moveX = away.x;
        moveZ = away.z;
        if (this.grounded) this.vel.y = Math.max(this.vel.y, this.world.jumpVel * 0.75);
      } else if ((!water || wading) && (this.grounded || !this.world.riverExit) && (
        this._isOpenWaterAt(probeX, probeZ) || this._isOpenWaterAt(lipX, lipZ)
      )) {
        // Prefer the nearer hazard so we don't "avoid" a far lip while already
        // past a closer drop. Never hop for open-ocean lips — that launches
        // bots over the edge.
        const nearHazard = this._isOpenWaterAt(probeX, probeZ);
        const hazardX = nearHazard ? probeX : lipX;
        const hazardZ = nearHazard ? probeZ : lipZ;
        const away = this._waterAvoidVector(hazardX, hazardZ);
        moveX = away.x;
        moveZ = away.z;
        if (this.grounded && !this._isOpenWaterAt(hazardX, hazardZ, true)) {
          this.vel.y = Math.max(this.vel.y, this.world.jumpVel * 0.35);
        }
      } else if (this.grounded && !vine && (!water || wading) &&
        !(this._directGoal && this._directGoal===this._dropGoal)) {
        const nearVoid = !this._supportedLane(probeX,probeZ);
        if (nearVoid || !this._supportedLane(lipX,lipZ)) {
          const x=nearVoid ? probeX : lipX, z=nearVoid ? probeZ : lipZ;
          if(exposed) {
            const away = skirtGap(this.pos,this.vel,x,z,(x,z)=>this._supportedLane(x,z));
            moveX = away.x;
            moveZ = away.z;
          } else {
            const dx=this.pos.x-x-x*.08, dz=this.pos.z-z-z*.08, length=Math.hypot(dx,dz)||1;
            moveX=dx/length;
            moveZ=dz/length;
          }
        }
      }
      if (this.world.mounted && Math.hypot(moveX, moveZ) > 0.05) {
        const desiredHorseHeading = Math.atan2(moveX, moveZ);
        const turn = Math.abs(angDiff(desiredHorseHeading,this.horseHeading));
        const distance = wpTarget ? this.pos.distanceTo(wpTarget) : 0;
        this.galloping = turn < .48 && distance > 22 && !this.target &&
          this.gallopStamina > (this.galloping ? .001 : 3);
        if (this.galloping) {
          this.gallopStamina = Math.max(0,this.gallopStamina-dt);
          speed = this.world.horseGallopSpeed * (this.speedMult || 1);
        } else {
          this.gallopStamina = Math.min(this.world.horseGallopDuration,
            this.gallopStamina + dt*this.world.horseGallopRecharge);
          // A full-speed turn has a wider radius than a pickup.
          if (!this.target || this.combatIntent !== 'engage') {
            speed *= clamp(1 - turn*.68,.09,1) * clamp(distance/9,.35,1);
          }
        }
        const maxHorseTurn = (this.world.horseTurnRate || 1.45) * dt;
        this.horseHeading += clamp(
          angDiff(desiredHorseHeading, this.horseHeading),
          -maxHorseTurn,
          maxHorseTurn,
        );
        moveX = Math.sin(this.horseHeading);
        moveZ = Math.cos(this.horseHeading);
        const along = this.vel.x * moveX + this.vel.z * moveZ;
        const lateralDamp = Math.exp(-7.5 * dt);
        this.vel.x = moveX * along + (this.vel.x - moveX * along) * lateralDamp;
        this.vel.z = moveZ * along + (this.vel.z - moveZ * along) * lateralDamp;
      }
      const traction = THREE.MathUtils.clamp(this.world.characterTraction?.(this) ?? 1, 0.04, 1);
      const accel = this.grounded ? 8 * traction : 1.5;
      this.vel.x += (moveX * speed - this.vel.x) * Math.min(1, accel * dt);
      this.vel.z += (moveZ * speed - this.vel.z) * Math.min(1, accel * dt);
    }
    if (vine) this._applyVineMotion(vine, dt, moveX, moveZ, wpTarget);
    else if (water && !wading && !this._canalLaunch) {
      this._applyWaterMotion(water, dt, wpTarget);
      // Carry enough speed through the water to reach the ladder or bank.
      if ((water.openOcean || this.world.riverExit) && waterRecoveryGoal) {
        const toX = waterRecoveryGoal.x - this.pos.x;
        const toZ = waterRecoveryGoal.z - this.pos.z;
        const d = Math.hypot(toX, toZ);
        if (d > 0.4) {
          const swim = this.world.playerSpeed * 0.62;
          this.vel.x = THREE.MathUtils.damp(this.vel.x, (toX / d) * swim, 5, dt);
          this.vel.z = THREE.MathUtils.damp(this.vel.z, (toZ / d) * swim, 5, dt);
        }
      }
    }
    this._updateJetpack(dt, wpTarget, vine, water);
    this._updateGrapple(dt, wpTarget, vine, water);
    if (this.grind?.age > 2.2 && this.grind.rail.loop) jumpFromRail(this,moveX,moveZ);
    const wasAirborne = !this.grounded;
    this.grounded = moveCharacter(this, this.world, dt);
    if (this.grounded) this._lowGravHop = this._canalLaunch = false;
    if (vine) this._trackVineStall(vine, dt, moveX, moveZ, wpTarget);
    else this._resetVineStall();
    if (lowGrav && wasAirborne && this.grounded) {
      // kill landing momentum so we don't skid off the asteroid's curve
      this.vel.x *= 0.15; this.vel.z *= 0.15;
    }

    // --- turn toward the desired facing at a finite rate (no instant snaps) ---
    const maxTurn = 4 * dt;
    this.aimYaw += clamp(angDiff(this.facing, this.aimYaw), -maxTurn, maxTurn);

    // --- shooting (only once actually facing the target) ---
    this.cooldown -= dt;
    const aligned = this.target && Math.abs(angDiff(
      Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z),
      this.aimYaw)) < 0.3;
    const wantsFire = this.target?.alive && aligned && this.reactionTimer <= 0;
    if (this.weaponTriggerReady(dt, wantsFire)) {
      const w = WEAPONS[this.weapon];
      const origin = this.eye();
      const ownerScale = this.world.characterVisualScale?.(this) || 1;
      const targetScale = this.world.characterVisualScale?.(this.target) || 1;
      const aimAt = new THREE.Vector3(
        this.target.pos.x + rand(-1, 1) * this.aimError * 10 * targetScale,
        this.target.pos.y + (this.world.mounted ? 2.05 + HORSE_HEIGHT_DELTA : 1.2) * targetScale + rand(-1, 1) * this.aimError * 8 * targetScale,
        this.target.pos.z + rand(-1, 1) * this.aimError * 10 * targetScale);
      leadTarget(aimAt, origin, this.target.vel, w, this.world.gravity);
      const dir = aimAt.sub(origin).normalize();
      const side = this.shotHandSide();
      const right = new THREE.Vector3().crossVectors(dir, this.up || UPY).normalize();
      fire(this, origin.addScaledVector(dir, 0.8 * ownerScale)
        .addScaledVector(right, side * 0.22 * ownerScale), dir, this.weapon);
      this.finishWeaponShot(w, rand(0.05, 0.18));
    }

    // --- visuals ---
    syncJetpackVisual(this, dt);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.aimYaw;
    if (this.horseVisual) {
      this.horseVisual.rotation.y = this.horseHeading - this.aimYaw;
      const pace = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / Math.max(1, this.world.playerSpeed));
      const gait = performance.now() * (this.galloping ? .019 : .012);
      ride(this.horseVisual, this.horseLegs, gait, pace);
      this.horseVisual.position.y = Math.abs(Math.sin(gait * 2)) * 0.035 * pace;
    }
  }

  // Canopy bots use the same authored collision/foliage targets as players.
  // A bot grapples when its current route leg is substantially above it, then
  // releases after reaching that level (or after a short safety timeout) and
  // resumes the waypoint path with the momentum it gained.
  _updateGrapple(dt, wpTarget, vine, water) {
    if (!this.world.grappleEnabled || !this.grapple || this.remoteHuman) return;
    const blocked = !!vine || !!water || this.paralyzeT > 0;
    if (blocked) {
      this.detachGrapple();
      return;
    }

    this._grappleThinkT -= dt;
    if (this.grappleAttached) {
      this._grappleAge += dt;
      const distance = this.grappleAnchor?.distanceTo(this.eye()) ?? 0;
      const reachedRouteLevel = this._grappleGoalY != null && this.pos.y >= this._grappleGoalY - 0.8;
      if (!this.grappleAnchor || distance < 3.8 || reachedRouteLevel || this._grappleAge > 4.2) {
        this.detachGrapple();
        this._grappleThinkT = rand(0.7, 1.1);
        return;
      }
      applyGrapplePull(this, dt);
      return;
    }

    if (this._grappleThinkT > 0) return;
    this._grappleThinkT = rand(0.22, 0.38);
    let goal = wpTarget;
    if ((!goal || goal.y < this.pos.y + 4.5) && this.target?.alive &&
        this.target.pos.y > this.pos.y + 7) goal = this.target.pos;
    if (!goal) return;
    const dy = goal.y - this.pos.y;
    const flatDistance = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    if (dy < 4.5 || flatDistance > 50) return;

    const origin = this.eye();
    const direction = goal.clone().add(new THREE.Vector3(0, 0.45, 0)).sub(origin).normalize();
    let hit = findGrappleAnchor(this.world, origin, direction);
    if (!hit || hit.point.y < this.pos.y + 6) {
      const crowns = [...(this.world.grappleFoliageTargets || [])]
        .filter(target => target.center.y > this.pos.y + 6)
        .sort((a, b) => (
          Math.hypot(a.center.x - goal.x, a.center.z - goal.z) -
          Math.hypot(b.center.x - goal.x, b.center.z - goal.z)
        ));
      for (const crown of crowns) {
        const crownHit = findGrappleAnchor(
          this.world, origin, crown.center.clone().sub(origin).normalize(),
        );
        if (crownHit?.point.y > this.pos.y + 6) { hit = crownHit; break; }
      }
    }
    if (!hit || hit.point.y < this.pos.y + 6) return;
    sfx('hookFire', origin);
    this.grappleAttached = true;
    this.grappleAnchor = hit.point;
    this.grappleRopeLength = Math.max(GRAPPLE_MIN_LENGTH, hit.point.distanceTo(this.pos) * 0.78);
    this._grappleAge = 0;
    this._grappleGoalY = goal.y;
  }

  // Jetpacks supplement the waypoint graph rather than replacing it. Bots use
  // them for visible higher route nodes, elevated opponents, and recoverable
  // falls, but never blindly thrust into a floor or ceiling between levels.
  _updateJetpack(dt, wpTarget, vine, water) {
    const pack = this.jetpack;
    if (!pack) return;

    this._jetpackThinkT -= dt;
    if (this._jetpackThinkT <= 0) {
      this._jetpackThinkT = rand(0.16, 0.26);
      this._jetpackWants = this._shouldUseJetpack(wpTarget);
    }

    const blocked = !!vine || !!water || this.paralyzeT > 0 ||
      this._inLava(this.pos.x, this.pos.y, this.pos.z);
    stepJetpack(pack, this.vel, dt, this._jetpackWants && !blocked);
  }

  _shouldUseJetpack(wpTarget) {
    if (!this.jetpack || this.jetpack.cooldown > 0 || this.jetpack.fuel <= 0) return false;

    let goal = wpTarget;
    const enemy = this.target?.alive ? this.target : null;
    if (enemy) {
      const enemyDy = enemy.pos.y - this.pos.y;
      const enemyFlatD = Math.hypot(enemy.pos.x - this.pos.x, enemy.pos.z - this.pos.z);
      // Break from the route briefly when an opponent is clearly reachable on
      // a ledge above us. The normal path remains intact for landing/recovery.
      if (enemyDy > 3.5 && enemyFlatD < 28 &&
          hasLOS(this.eye(), new THREE.Vector3(enemy.pos.x, enemy.pos.y + 1.2, enemy.pos.z), this.world)) {
        goal = enemy.pos;
      }
    }
    if (!goal) return false;

    const dy = goal.y - this.pos.y;
    const flatD = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    const climbing = dy > 2.1 && flatD < 32 && (flatD < 18 || dy > flatD * 0.18);
    const recovering = !this.grounded && this.vel.y < -3 && dy > -0.5 && flatD < 18;
    const belowKillFloor = Number.isFinite(this.world.killY) &&
      this.pos.y < this.world.killY + 14 && dy > 0;
    if (!climbing && !recovering && !belowKillFloor) return false;

    const flightGoal = new THREE.Vector3(goal.x, Math.max(goal.y + 1.1, this.pos.y + 1.5), goal.z);
    return hasLOS(this.eye(), flightGoal, this.world);
  }

  _waterZone() {
    const falls = this.world.waterfallZones;
    const midY = this.pos.y + this.height * 0.5;
    for (const z of falls || []) {
      if (
        this.pos.x >= z.minX && this.pos.x <= z.maxX &&
        this.pos.z >= z.minZ && this.pos.z <= z.maxZ &&
        midY >= z.minY && midY <= z.maxY
      ) return { ...z, waterfall: true, surfaceY: z.maxY };
    }

    const zones = this.world.waterZones;
    if (!zones?.length) return null;
    for (const z of zones) {
      if (
        pointInZoneXZ(z, this.pos.x, this.pos.z) &&
        midY >= (z.bottomY ?? z.surfaceY - 4) - 0.4 &&
        this.pos.y < z.surfaceY + (z.surfaceMargin ?? .35)
      ) return z;
    }
    return null;
  }

  _vineZone() {
    if (this._vineExitT > 0) return null;
    const zones = this.world.vineZones;
    if (!zones?.length) return null;
    const midY = this.pos.y + this.height * 0.5;
    for (const z of zones) {
      const grabR = z.grabR ?? z.r;
      if (
        midY >= z.minY - 0.5 && midY <= z.maxY + 2.0 &&
        (this.pos.x - z.x) * (this.pos.x - z.x) +
          (this.pos.z - z.z) * (this.pos.z - z.z) < grabR * grabR
      ) return z;
    }
    return null;
  }

  _nearbyVineGoal(maxD) {
    const zones = this.world.vineZones;
    if (!zones?.length) return null;
    const midY = this.pos.y + this.height * 0.5;
    let best = null, bs = Infinity;
    for (const z of zones) {
      if (midY < z.minY - 2.2 || midY > z.maxY + 2.0 || z.maxY < this.pos.y + 0.4) continue;
      const d = Math.hypot(z.x - this.pos.x, z.z - this.pos.z);
      if (d > maxD) continue;
      const score = d + Math.max(0, z.minY - midY) * 2;
      if (score < bs) { bs = score; best = z; }
    }
    if (!best) return null;
    return new THREE.Vector3(best.x, clamp(this.pos.y, best.minY, best.maxY), best.z);
  }

  // Open-ocean falls: swim to the nearest ladder that reaches into the water
  // and climbs back onto the rig (Tidebreaker east/west ocean ladders).
  _nearestOceanClimbGoal(zone) {
    const zones = this.world.vineZones;
    if (!zones?.length) return null;
    const surface = zone.surfaceY;
    let best = null, bestD = Infinity;
    for (const z of zones) {
      if (z.minY > surface + 1.5) continue;
      if (z.maxY < surface + 2.5) continue;
      const d = Math.hypot(z.x - this.pos.x, z.z - this.pos.z);
      if (d < bestD) { bestD = d; best = z; }
    }
    if (!best) return null;
    // Aim at the ladder near the surface so grab volume catches the bot.
    const aimY = clamp(
      Math.max(this.pos.y, surface - 0.4),
      best.minY,
      Math.min(best.maxY, surface + 0.6),
    );
    return new THREE.Vector3(best.x, aimY, best.z);
  }

  _waterRecoveryGoal(zone, dt) {
    if (zone.waterfall) return null;
    this.lootLock = 0;
    this.shopping = null;

    const urgent = (this._drownT || 0) > 38;

    if (zone.openOcean) {
      const ladderGoal = this._nearestOceanClimbGoal(zone);
      if (ladderGoal) {
        this._waterRecoveryPath = false;
        return ladderGoal;
      }
    }

    if (this.world.riverExit) {
      if (this._waterRecoveryT<=0) {
        this._directGoal = this.world.riverExit(this.pos);
        this._directTime = this._waterRecoveryT = this._directGoal
          ? 1.5 + this.pos.distanceTo(this._directGoal)/4 : .8;
      }
      if (this._directGoal) return this._directGoal;
    }

    const vineGoal = this._nearbyVineGoal(urgent ? 26 : 16);
    if (vineGoal) return vineGoal;

    if (this.world.waypoints?.length && this._waterRecoveryT <= 0) {
      this._waterRecoveryT = urgent ? 0.35 : 0.8;
      const from = this.reachableNearest();
      let recoveryPath = null;
      const ranked = this.world.waypoints
        .map((w, i) => {
          const dry = !this._pointInAnyWater(w.pos);
          if (!dry) return null;
          const d = w.pos.distanceTo(this.pos);
          const upBias = w.pos.y < this.pos.y ? 8 : 0;
          return [d + upBias, i];
        })
        .filter(Boolean)
        .sort((a, b) => a[0] - b[0]);

      for (const [, to] of ranked.slice(0, urgent ? 16 : 10)) {
        const path = findPath(this.world, from, to);
        if (!path) continue;
        recoveryPath = path;
        break;
      }
      this.path = recoveryPath;
      this.pathIdx = 0;
      this._waterRecoveryPath = !!recoveryPath;
    }

    if (this._waterRecoveryPath && this.path && this.pathIdx < this.path.length) {
      return this.world.waypoints[this.path[this.pathIdx]].pos;
    }
    return this._nearestWaterEdgeGoal(zone);
  }

  _pointInWater(pos, zone) {
    return pos.y < zone.surfaceY + 0.35 &&
      pos.y > (zone.bottomY ?? zone.surfaceY - 4) - 0.6 && pointInZoneXZ(zone, pos.x, pos.z);
  }

  _pointInAnyWater(pos) {
    for (const zone of this.world.waterZones || []) {
      if (zone.underwaterArena || !this._pointInWater(pos, zone)) continue;
      // Waypoints on a flooded slab still have dry footing — keep them on the
      // dry graph so pathfinding doesn't abandon the whole platform.
      if (this._hasDrySupportOverWater(pos.x, pos.z, zone.surfaceY, pos.y)) continue;
      return true;
    }
    return false;
  }

  _openWater(zone, x, z) {
    // An overhead aqueduct is harmless to the floors below it.
    if (this.pos.y + this.height < zone.bottomY) return false;
    return pointInZoneXZ(zone, x, z) && !this._hasDrySupportOverWater(x, z, zone.surfaceY);
  }

  _isOpenWaterAt(x, z, oceanOnly = false) {
    for (const zone of this.world.waterZones || []) {
      if ((!oceanOnly || zone.openOcean) && this._openWater(zone, x, z)) return true;
    }
    return false;
  }

  _hasDrySupportOverWater(x, z, surfaceY, refY = this.pos.y) {
    for (const c of nearbySolids(this.world, x, z)) {
      if (c.type !== 'box') continue;
      if (x < c.min.x || x > c.max.x || z < c.min.z || z > c.max.z) continue;
      const top = c.max.y;
      // Wading: a floor near our feet counts even when flood water sits above it.
      if (top > surfaceY - 1.5 && top > refY - 2.6 && top < refY + 1.2) return true;
      // Bridges / platforms above the waterline (classic river case).
      if (top > surfaceY + 0.05 && top < refY + 1.2) return true;
    }
    return false;
  }

  // Walkable footing under an XZ sample — used to stay on asteroid / Solar
  // Flare platforms instead of walking into the kill void.
  _supportedLane(x,z) {
    if (this._hasWalkableSupportAt(x,z)) return true;
    // Compare a steep approach to the slope underfoot, including its landing.
    const {x:sx,y,z:sz}=this.pos;
    for(const ramp of this.world.ramps || []){
      if(!inRampFootprint(ramp,(sx+x)*.5,(sz+z)*.5,.25))continue;
      const h0=rampSurfaceY(ramp,sx,sz);
      if(Math.abs(h0-y)>.8)continue;
      const h1=rampSurfaceY(ramp,x,z);
      if(Math.abs(h1-h0)<.2)continue;
      if(inRampFootprint(ramp,x,z) || this._hasWalkableSupportAt(x,z,h1))return true;
    }
    return false;
  }

  _hasWalkableSupportAt(x, z, refY = this.pos.y) {
    for (const c of nearbySolids(this.world, x, z)) {
      if (c.type === 'box') {
        if (x < c.min.x || x > c.max.x || z < c.min.z || z > c.max.z) continue;
        const top = c.max.y;
        if (top > refY - 2.8 && top < refY + 1.4) return true;
      } else if (c.type === 'sphere') {
        const dx = x - c.center.x, dz = z - c.center.z;
        if (dx * dx + dz * dz > c.radius * c.radius) continue;
        const top = c.center.y + c.radius;
        if (top > refY - 2.8 && top < refY + 1.4) return true;
      } else if (c.type === 'ellipsoid') {
        const top = ellipsoidSurfaceY(c, x, z);
        if (top != null && top > refY - 2.8 && top < refY + 1.4) return true;
      } else if (c.type === 'triangleMesh') {
        const top = triangleMeshSurfaceY(c, x, z);
        if (top != null && top > refY - 2.8 && top < refY + 1.4) return true;
      } else if (c.type === 'cylinderShell') {
        const top = cylinderShellSurfaceY(c, x, z);
        if (top != null && top > refY - 2.8 && top < refY + 1.4) return true;
      }
    }
    for (const r of nearbyRamps(this.world, x, z)) {
      if (!inRampFootprint(r, x, z)) continue;
      const surf = rampSurfaceY(r, x, z);
      if (surf > refY - 2.8 && surf < refY + 1.4) return true;
    }
    // Hatch / maintenance ladders: the column is an intentional drop, not void.
    for (const v of this.world.vineZones || []) {
      const grabR = (v.grabR ?? v.r ?? 1) + 0.35;
      if ((x - v.x) * (x - v.x) + (z - v.z) * (z - v.z) > grabR * grabR) continue;
      if (v.maxY > refY - 2 && v.minY < refY + 3) return true;
    }
    return false;
  }

  _nearestDrySupportGoal() {
    let best = null, bestScore = Infinity;
    const px = this.pos.x, pz = this.pos.z;
    for (const c of this.world.colliders || []) {
      if (c.type !== 'box') continue;
      const w = c.max.x - c.min.x, d = c.max.z - c.min.z;
      // Skip skinny poles / braces — we want deck slabs and walkways.
      if (w * d < 8) continue;
      const top = c.max.y;
      if (top < -3 || top > this.pos.y + 14) continue;
      const tx = clamp(px, c.min.x + Math.min(1.2, w * 0.25), c.max.x - Math.min(1.2, w * 0.25));
      const tz = clamp(pz, c.min.z + Math.min(1.2, d * 0.25), c.max.z - Math.min(1.2, d * 0.25));
      const score = Math.hypot(tx - px, tz - pz) + Math.abs(top - this.pos.y) * 0.2;
      if (score < bestScore) {
        bestScore = score;
        best = new THREE.Vector3(tx, top + 0.05, tz);
      }
    }
    return best;
  }

  _nearestWaterEdgeGoal(zone) {
    if (zone.openOcean) {
      const dry = this._nearestDrySupportGoal();
      if (dry) return dry;
      // Last resort: swim toward platform center rather than the far sea wall.
      return new THREE.Vector3(0, Math.max(this.pos.y, 0.2), 0);
    }
    const pad = this.radius + 0.9;
    const choices = [
      new THREE.Vector3(zone.minX - pad, Math.max(this.pos.y, zone.surfaceY + 0.2), this.pos.z),
      new THREE.Vector3(zone.maxX + pad, Math.max(this.pos.y, zone.surfaceY + 0.2), this.pos.z),
      new THREE.Vector3(this.pos.x, Math.max(this.pos.y, zone.surfaceY + 0.2), zone.minZ - pad),
      new THREE.Vector3(this.pos.x, Math.max(this.pos.y, zone.surfaceY + 0.2), zone.maxZ + pad),
    ];
    choices[0].z = clamp(choices[0].z, zone.minZ, zone.maxZ);
    choices[1].z = clamp(choices[1].z, zone.minZ, zone.maxZ);
    choices[2].x = clamp(choices[2].x, zone.minX, zone.maxX);
    choices[3].x = clamp(choices[3].x, zone.minX, zone.maxX);
    choices.sort((a, b) => a.distanceToSquared(this.pos) - b.distanceToSquared(this.pos));
    return choices[0];
  }

  _inLava(x, y, z) {
    for (const l of this.world.lavaZones || []) {
      if (y >= l.maxY + 0.4) continue;
      if (pointInZoneXZ(l, x, z)) return true;
    }
    return false;
  }

  _lavaAvoidVector(x, z) {
    let ax = 0, az = 0;
    for (const l of this.world.lavaZones || []) {
      if (!pointInZoneXZ(l, x, z)) continue;
      if (l.points?.length) {
        // Head toward the closest polygon edge—the shortest reliable escape
        // from an irregular pool—rather than away from its bounding box. Ring
        // hazards use their inner shoreline so bots retreat toward the arena,
        // never outward over the map edge.
        let bestX = x, bestZ = z, bestD = Infinity;
        const boundaries = l.holes?.length ? l.holes : [l.points];
        for (const boundary of boundaries) {
          for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
            const [x1, z1] = boundary[j], [x2, z2] = boundary[i];
            const dx = x2 - x1, dz = z2 - z1;
            const len2 = dx * dx + dz * dz || 1;
            const t = clamp(((x - x1) * dx + (z - z1) * dz) / len2, 0, 1);
            const qx = x1 + dx * t, qz = z1 + dz * t;
            const d2 = (qx - x) ** 2 + (qz - z) ** 2;
            if (d2 < bestD) { bestD = d2; bestX = qx; bestZ = qz; }
          }
        }
        ax += bestX - x;
        az += bestZ - z;
        continue;
      }
      const dl = Math.abs(x - l.minX), dr = Math.abs(l.maxX - x);
      const db = Math.abs(z - l.minZ), dt = Math.abs(l.maxZ - z);
      const m = Math.min(dl, dr, db, dt);
      if (m === dl) ax -= 1;
      else if (m === dr) ax += 1;
      else if (m === db) az -= 1;
      else az += 1;
    }
    const len = Math.hypot(ax, az) || 1;
    return { x: ax / len, z: az / len };
  }

  _waterAvoidVector(x, z) {
    let ax = 0, az = 0;
    for (const zone of this.world.waterZones || []) {
      if (!this._openWater(zone, x, z)) continue;
      if (zone.openOcean) {
        // Ocean AABB walls are hundreds of meters out — steering toward them
        // walks bots off the platform. Retreat toward current footing / center.
        ax += this.pos.x - x;
        az += this.pos.z - z;
        ax += -x * 0.2;
        az += -z * 0.2;
        continue;
      }
      const dl = Math.abs(x - zone.minX), dr = Math.abs(zone.maxX - x);
      const db = Math.abs(z - zone.minZ), dt = Math.abs(zone.maxZ - z);
      const m = Math.min(dl, dr, db, dt);
      if (m === dl) ax -= 1;
      else if (m === dr) ax += 1;
      else if (m === db) az -= 1;
      else az += 1;
    }
    const len = Math.hypot(ax, az) || 1;
    return { x: ax / len, z: az / len };
  }

  _applyWaterMotion(zone, dt, wpTarget = null) {
    if (zone.waterfall) {
      this.vel.y = THREE.MathUtils.damp(this.vel.y, -7 + this.world.gravity * dt, 12, dt);
      const fallDrag = Math.exp(-4.2 * dt);
      this.vel.x *= fallDrag;
      this.vel.z *= fallDrag;
      this.grounded = false;
      return;
    }

    const eyeY = this.pos.y + 1.55;
    let targetVy;
    if (zone.underwaterArena) {
      const rise = this.world.playerSpeed * .82;
      this._surfacing = this._drownT > 0 && (this._surfacing ||
        needsAir(this._drownT, zone.surfaceY - eyeY, rise));
      const desiredY = wpTarget?.y ?? this.target?.pos?.y ?? this.pos.y;
      targetVy = this._surfacing ? rise : clamp((desiredY - this.pos.y) * 1.7, -7.5, rise);
      if (this._surfacing) targetVy = liftCurrent(zone, this.pos, targetVy);
    } else {
      targetVy = eyeY < zone.surfaceY+.15 ? this.world.playerSpeed*.82 : this.world.jumpVel*.78;
    }
    this.vel.y = THREE.MathUtils.damp(this.vel.y, targetVy, 8, dt) + this.world.gravity * dt;
    const drag = Math.exp(-2.8 * dt);
    this.vel.x *= drag;
    this.vel.z *= drag;
    this.grounded = false;
  }

  _vineExitVector(vine, moveX = 0, moveZ = 0, wpTarget = null) {
    let exitX = moveX;
    let exitZ = moveZ;
    if (vine?.exitX != null && vine?.exitZ != null) {
      exitX = vine.exitX;
      exitZ = vine.exitZ;
    } else if (Math.hypot(exitX, exitZ) < 0.2 && wpTarget) {
      exitX = wpTarget.x - this.pos.x;
      exitZ = wpTarget.z - this.pos.z;
    }
    let len = Math.hypot(exitX, exitZ);
    if (len < 0.2) {
      exitX = this.pos.x - vine.x;
      exitZ = this.pos.z - vine.z;
      len = Math.hypot(exitX, exitZ);
    }
    if (len < 0.2) {
      exitX = Math.sin(this.facing);
      exitZ = Math.cos(this.facing);
      len = Math.hypot(exitX, exitZ);
    }
    exitX /= len;
    exitZ /= len;
    return { x: exitX, z: exitZ };
  }

  _resetVineStall() {
    this._vineStallT = 0;
    this._vineStallY = null;
    this._vineStallZone = null;
  }

  _trackVineStall(vine, dt, moveX, moveZ, wpTarget) {
    if (this._vineStallZone !== vine || this._vineStallY == null) {
      this._vineStallZone = vine;
      this._vineStallY = this.pos.y;
      this._vineStallT = 0;
      return;
    }

    if (this.pos.y > this._vineStallY + 0.035) {
      this._vineStallY = this.pos.y;
      this._vineStallT = 0;
      return;
    }

    this._vineStallT += dt;
    if (this._vineStallT < 3.0) return;

    const exit = this._vineExitVector(vine, moveX, moveZ, wpTarget);
    this.vel.x += exit.x * 5.2;
    this.vel.z += exit.z * 5.2;
    this.vel.y = Math.max(this.vel.y, this.world.jumpVel * 0.9);
    this.pos.x += exit.x * 0.18;
    this.pos.z += exit.z * 0.18;
    this._vineExitT = 0.75;
    this.grounded = false;
    this._resetVineStall();
  }

  _applyVineMotion(vine, dt, moveX, moveZ, wpTarget) {
    const midY = this.pos.y + this.height * 0.5;
    const exit = this._vineExitVector(vine, moveX, moveZ, wpTarget);

    if (midY > vine.maxY + 1.2) {
      this.vel.x += exit.x * 4.2;
      this.vel.z += exit.z * 4.2;
      this.vel.y = this.world.jumpVel * 1.05;
      this._vineExitT = 0.45;
      this.grounded = false;
      this._resetVineStall();
      return;
    }

    // moveCharacter applies gravity at the start of integration, so offset it
    // to make the bot climb under control instead of free-falling off the vine.
    this.vel.y = 5.0 + this.world.gravity * dt;
    this.vel.x += ((vine.x - this.pos.x) * 2.5 - this.vel.x) * Math.min(1, 5 * dt);
    this.vel.z += ((vine.z - this.pos.z) * 2.5 - this.vel.z) * Math.min(1, 5 * dt);
    const drag = Math.exp(-3.2 * dt);
    this.vel.x *= drag;
    this.vel.z *= drag;
    this.grounded = false;
  }
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
