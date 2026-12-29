// Pure decision helpers for bots. Keeping these free of rendering/physics
// dependencies makes the strategic layer deterministic and easy to test.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Follow a supported tangent. On a ring the center can be the hazard.
export function skirtGap(pos, velocity, x, z, supported) {
  const d = Math.hypot(x-pos.x,z-pos.z) || 1;
  const nx = (pos.x-x)/d, nz = (pos.z-z)/d;
  const side = nz*velocity.x > nx*velocity.z ? 1 : -1;
  for (const sign of [side,-side]) {
    const tx = nx*.28 + nz*sign*.96, tz = nz*.28 - nx*sign*.96;
    if (supported(pos.x+tx*2.6,pos.z+tz*2.6)) return {x:tx, z:tz};
  }
  if (supported(pos.x+nx*1.7,pos.z+nz*1.7)) return {x:nx,z:nz};
  return {x:0,z:0};
}

export function leadTarget(point, origin, velocity, weapon, gravity) {
  if (!(weapon.speed > 0)) return;
  const time = Math.min(1.45, origin.distanceTo(point) / weapon.speed);
  if (velocity) point.addScaledVector(velocity, time * .4);
  if (weapon.gravity) point.y += gravity * .4 * time * time;
}

export function effectiveHealth(character) {
  return Math.max(0, Number(character?.hp) || 0) + Math.max(0, Number(character?.shield) || 0);
}

// Send one free teammate to the nearest unassisted fight.
export function teammateInCombat(bot, characters) {
  if (bot.team !== 'blue' && bot.team !== 'red') return null;
  let nearest = null, rangeSq = 72 * 72;
  for (const ally of characters) {
    if (ally === bot || ally.team !== bot.team || !ally.alive || !ally.target?.alive ||
        ally.target.team === bot.team || !ally._lastSeenTargetPos) continue;
    const d2 = bot.pos.distanceToSquared(ally._lastSeenTargetPos);
    if (d2 >= rangeSq) continue;
    const covered = characters.some(ch => ch !== bot && ch !== ally && ch.alive && ch.team === bot.team &&
      (ch.target === ally.target || ch._strategyGoal === ally.target));
    if (covered) continue;
    rangeSq = d2;
    nearest = ally;
  }
  return nearest;
}

export function combatTargetScore(bot, enemy, distance, options = {}) {
  const myScore = Math.max(0, Number(bot?.score) || 0);
  const enemyScore = Math.max(0, Number(enemy?.score) || 0);
  const scoreLead = enemyScore - myScore;
  const health = effectiveHealth(enemy);

  // Leaders are worth pursuing because their death drops the richest point
  // orb. Hurt opponents are sensible finishes; distance still matters enough
  // that bots do not cross the whole arena for every scoreboard change.
  let score = 72 - Math.max(0, distance) * 1.25;
  score += clamp(scoreLead / 22, -18, 62);
  score += clamp((100 - health) * 0.42, -24, 38);
  if (options.isLeader) score += 30;
  if (options.isCurrent) score += 16;
  if (options.isAttacker) score += 34;
  if (enemy?.powerup?.kind === 'gold') score -= 16;
  else if (enemy?.powerup?.kind === 'silver') score -= 8;
  return score;
}

export function pickupUtility(bot, def, distance, context = {}) {
  const kind = def?.kind;
  const d = Math.max(2, Number(distance) || 0);
  const hp = Math.max(0, Number(bot?.hp) || 0);
  const shield = Math.max(0, Number(bot?.shield) || 0);
  const scoreGap = Math.max(0, Number(context.leaderScore) - (Number(bot?.score) || 0));
  let value = 0;

  if (kind === 'points') value = 115 + (Number(def.amount) || 250) * 0.16 + Math.min(45, scoreGap / 45);
  else if (kind === 'gold') value = bot?.powerup?.kind === 'gold' ? 0 : 190;
  else if (kind === 'silver') value = bot?.powerup ? 0 : 135;
  else if (kind === 'health') value = hp >= 100 ? 0 : 45 + (100 - hp) * 2.25;
  else if (kind === 'shield') value = shield >= 75 ? 0 : 70 + (75 - shield) * 1.45;
  else if (kind === 'speed') value = bot?.speedMult > 1 ? 0 : 92;
  else if (kind === 'jetpack') value = bot?.jetpack ? 0 : 78;
  else if (kind === 'grapple') value = bot?.grapple ? 0 : d < 14 ? 161 : 90;
  else if (kind === 'dual-blaster') value = bot?.dualBlaster ? 0 : 126;
  else if (kind === 'weapon' || kind === 'drop') {
    const weapon = def.weapon;
    const ammo = Math.max(0, Number(bot?.ammo?.[weapon]) || 0);
    value = ammo > 0 ? (kind === 'drop' ? 58 : 24) : 112;
  } else if (kind === 'ammo') {
    const weapon = def.weapon;
    if (!bot?.weapons?.[weapon]) return -Infinity;
    const ammo = Math.max(0, Number(bot?.ammo?.[weapon]) || 0);
    const pickupAmmo = Math.max(1, Number(context.weaponPickupAmmo?.[weapon]) || 1);
    const cap = pickupAmmo * 3;
    value = ammo >= cap ? 0 : 44 + (1 - ammo / cap) * 68;
  }

  if (value <= 0) return -Infinity;
  // Nearby loot stays worth fighting over. Split long runs when another
  // skater is already winning the race, especially on the same team.
  const need = (kind === 'health' || kind === 'shield') && hp < 55;
  // Allow a duel before sending the rest of the pack elsewhere.
  const ahead = context.ahead || 0, crowd = context.crowd || 0;
  const pressure = Math.min(1,ahead)*12 + Math.max(0,ahead-1)*58
    + Math.min(1,crowd)*7 + Math.max(0,crowd-1)*26;
  const contest = clamp((d - 7) / 18, 0, 1) * (need ? .25 : 1);
  const duel = context.quiet && context.rivals===1 && crowd<=1 && ahead<=1 && !need;
  const intercept = duel ? 52 * clamp((55-d)/22,0,1) : 0;
  return value + intercept - d * (bot.world?.mounted ? .95 : 1.7) - contest * Math.min(145, pressure);
}

export function chooseCombatIntent(bot, target, loot, context = {}) {
  const health = effectiveHealth(bot);
  const targetHealth = effectiveHealth(target);
  const leaderScore = Math.max(0, Number(context.leaderScore) || 0);
  const score = Math.max(0, Number(bot?.score) || 0);
  const gap = leaderScore - score;
  const lootKind = loot?.def?.kind;
  const sustain = lootKind === 'health' || lootKind === 'shield';
  const points = lootKind === 'points';

  if (sustain && (health < 90 || bot?.hp < 58)) return 'recover';
  if (points && (context.lootUtility || 0) >= 85 && (health >= 58 || !target)) return 'loot';
  if (!target) return loot ? 'loot' : 'roam';
  if (health < 48 && targetHealth > 55) return sustain ? 'recover' : 'evade';
  if (score >= leaderScore && leaderScore > 0 && health < 82 && targetHealth > 45) return 'evade';
  if (gap >= 1200 || targetHealth < 45) return 'engage';
  if (loot && (context.lootUtility || 0) >= 125) return 'loot';
  return 'engage';
}
