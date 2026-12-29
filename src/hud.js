import { DROWNING_GRACE_SECONDS, inCurrent } from './water-movement.js';
import { DASH_COOLDOWN } from './dash.js';
import { JACKPOT_SECONDS, insideJackpot, runnerId } from './pinball.js';
// DOM HUD: health, ammo, weapon slots, scores, killfeed, messages, scoreboard.
// Mode-aware: FFA shows YOU vs leader; TDM shows blue vs red.
import { WEAPONS, WEAPON_ORDER } from './weapons.js';
import { byId, setClass, setStyle, setText } from './dom.js';

const DEFAULT_ORDER = WEAPON_ORDER.filter(id => !WEAPONS[id].secretMapOnly);
const scoreOrder = (a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths;

function place(ranked, ch) {
  return ranked.findIndex(c => !scoreOrder(c, ch)) + 1;
}

function nameTag(ch, element = document.createElement('span')) {
  element.style.color = ch.color || '#ccc';
  element.textContent = ch.isPlayer ? 'YOU' : ch.name;
  return element;
}

function bearing(player, pos) {
  return Math.atan2(pos.x - player.pos.x, player.pos.z - pos.z) + player.yaw;
}

export class HUD {
  constructor() {
    this.els = {
      hud: byId('hud'), health: byId('healthnum'), shield: byId('shieldnum'), fill: byId('healthfill'),
      ammo: byId('ammonum'), ammoWrap: byId('ammo'), wname: byId('weaponname'), slots: byId('wslots'),
      left: byId('scoreBlue'), right: byId('scoreRed'), timer: byId('timer'), top3: byId('top3'),
      feed: byId('killfeed'), msg: byId('message'), power: byId('powerup'),
      jetpack: byId('jetpackstatus'), dash: byId('dash'), mobileDash: byId('mobileDash'),
      awards: byId('awards'),
      vignette: byId('vignette'), hit: byId('hitmarker'),
      respawn: byId('respawn'), respawnCount: byId('respawncount'),
      eliminationDetail: byId('eliminationdetail'),
      board: byId('scoreboard'), danger: byId('danger'), jackpot: byId('jackpot'),
      arrow: byId('bankarrow'), bank: byId('bankname'), bankTime: byId('banktime'), bankFill: byId('bankfill'),
    };
    this.awardEvents = [];
    this.awardSequence = 0;
    this.msgTimer = 0;
    this.hitTimer = 0;
    this.vigTimer = 0;
    this._top3Rows = [];
    this._top3Key = '';
    this._ranked = [];
    this._rankInputs = [];
    this._boardKey = '';
  }

  show(on) { this.els.hud.classList.toggle('on', on); }

  update(dt, state) {
    const { player, mode, scores, characters, timeLeft, showBoard, world } = state;
    const e = this.els;
    setText(e.health, Math.max(0, Math.ceil(player.hp)));
    e.hud.classList.toggle('critical', player.hp > 0 && player.hp <= 25);
    setText(e.shield, player.shield > 0 ? Math.ceil(player.shield) : '');
    setStyle(e.fill, 'width', Math.max(0, player.hp) + '%');
    const charge = Math.max(0, 100-Math.ceil(player.dash.cooldown*100/DASH_COOLDOWN));
    e.dash.hidden = !!world.mounted;
    if (this.charge !== charge) {
      this.charge = charge;
      for (const el of [e.dash,e.mobileDash]) {
        el.classList.toggle('charging', charge < 100);
        el.style.setProperty('--charge', charge+'%');
      }
    }
    const w = WEAPONS[player.weapon];
    if (this.weapon !== w) {
      this.weapon = w;
      e.ammoWrap.style.setProperty('--kit', '#' + w.color.toString(16).padStart(6, '0'));
      setText(e.wname, w.name);
    }
    const spread = Math.round(Math.min(1.95, 1 + (player.recoil || 0) * .55 + (player._speedRatio || 0) * .09) * 25);
    if (spread !== this.spread) {
      this.spread = spread;
      byId('crosshair').style.scale = String(spread / 25);
    }
    setText(e.ammo, player.weapon === 'blaster' ? '∞' : player.ammo[player.weapon] ?? 0);
    e.ammoWrap.classList.toggle('low-ammo', player.weapon !== 'blaster' && (player.ammo[player.weapon] ?? 0) <= 2);

    // weapon slots
    const weaponOrder = world?.availableWeapons || DEFAULT_ORDER;
    const slotKey = weaponOrder;
    if (!this._slotEls || this._slotKey !== slotKey) {
      e.slots.innerHTML = '';
      this._slotKey = slotKey;
      this._slotEls = weaponOrder.map((id) => {
        const d = document.createElement('div');
        d.className = 'wslot';
        d.textContent = WEAPONS[id].slot;
        e.slots.appendChild(d);
        return d;
      });
    }
    weaponOrder.forEach((id, i) => {
      // a dry gun stays in your inventory (dashed slot) — find ammo to reload it
      const has = id === 'blaster' || player.weapons[id];
      const loaded = id === 'blaster' || player.ammo[id] > 0;
      setClass(this._slotEls[i], 'wslot' +
        (has ? (loaded ? ' owned' : ' empty') : '') +
        (player.weapon === id ? ' active' : ''));
    });

    // score bar + FFA top-3 leaderboard
    if (mode === 'atrium') {          // lobby: no scores, no leaderboard
      setStyle(e.top3, 'display', 'none');
    } else if (mode === 'tdm') {
      setText(e.left, scores.blue);
      setStyle(e.left, 'color', '#5cb3ff');
      setText(e.right, scores.red);
      setStyle(e.right, 'color', '#ff5c5c');
      setStyle(e.top3, 'display', 'none');
    } else {
      const ranked = this.getRanked(characters);
      const rank = place(ranked, player);
      setText(e.left, `YOU ${player.score}`);
      setStyle(e.left, 'color', '#ffd23c');
      setText(e.right, `#${rank}`);
      setStyle(e.right, 'color', rank === 1 ? '#ffd23c' : '#ccd');
      setStyle(e.top3, 'display', 'block');
      this.updateTop3();
    }
    this.updateBank(world, player);
    const seconds = Math.ceil(Math.max(0, timeLeft));
    const m = Math.floor(seconds / 60), s = seconds % 60;
    e.timer.classList.toggle('countdown', seconds <= 10);
    setText(e.timer, `${m}:${String(s).padStart(2, '0')}`);

    // powerup banner
    if (player.powerup) {
      setStyle(e.power, 'display', 'block');
      setClass(e.power, 'panel ' + player.powerup.kind);
      const label = player.powerup.kind === 'gold' ? 'GOLD NERF — 3× DAMAGE' : 'SILVER NERF — 2× DAMAGE';
      setText(e.power, `${label} · ${Math.ceil(player.powerup.timeLeft)}s`);
    } else {
      setStyle(e.power, 'display', 'none');
    }

    const current = inCurrent(world?.waterZones?.[0], player.pos);
    if (player.alive && player._drowning) {
      setStyle(e.jetpack, 'display', 'block');
      setClass(e.jetpack, 'panel drowning');
      setText(e.jetpack, "YOU'RE DROWNING · RETURN TO THE SURFACE");
    } else if (player.alive && world?.waterZones?.[0]?.vents && player._drownT > 0 &&
        (player._drownT >= DROWNING_GRACE_SECONDS - 10 || current)) {
      const air = Math.ceil(DROWNING_GRACE_SECONDS - player._drownT);
      setStyle(e.jetpack, 'display', 'block');
      setClass(e.jetpack, air <= 6 ? 'panel cooling' : 'panel active');
      setText(e.jetpack, (current ? 'UP CURRENT · ' : '') + 'AIR ' + air + 's');
    } else if (player.alive && player.grind) {
      const { warning, speed } = player.grind;
      setStyle(e.jetpack, 'display', 'block');
      setClass(e.jetpack, warning ? 'panel cooling' : 'panel active');
      setText(e.jetpack, warning ? 'TRAIN · JUMP CLEAR' : `GRIND · ${Math.round(speed*3.6)} KM/H`);
    } else if (world?.mounted) {
      const stamina = Math.max(0, player.gallopStamina || 0);
      setStyle(e.jetpack, 'display', 'block');
      setClass(e.jetpack, 'panel' + (player.galloping ? ' active' : stamina <= 0.01 ? ' cooling' : ''));
      setText(e.jetpack, player.galloping
        ? `GALLOP · ${stamina.toFixed(1)}s`
        : player.gallopExhausted
          ? `HORSE WINDED · ${stamina.toFixed(1)}s`
        : stamina < (world.horseGallopDuration || 15)
          ? `HORSE STAMINA · ${stamina.toFixed(1)}s`
          : 'HORSE READY · HOLD SHIFT');
    } else if (player.jetpack) {
      const pack = player.jetpack;
      setStyle(e.jetpack, 'display', 'block');
      if (pack.cooldown > 0) {
        setClass(e.jetpack, 'panel cooling');
        setText(e.jetpack, `JETPACK COOLING · ${pack.cooldown.toFixed(1)}s`);
      } else {
        setClass(e.jetpack, 'panel' + (pack.active ? ' active' : ''));
        setText(e.jetpack, `JETPACK FUEL · ${pack.fuel.toFixed(1)}s`);
      }
    } else {
      setStyle(e.jetpack, 'display', 'none');
    }

    // fading elements
    this.msgTimer -= dt;
    if (this.msgTimer <= 0) setStyle(e.msg, 'opacity', '0');
    this.hitTimer -= dt;
    setStyle(e.hit, 'opacity', this.hitTimer > 0 ? '1' : '0');
    if (this.vigTimer > 0 && this.vigTimer <= dt) e.danger.hidden = true;
    this.vigTimer -= dt;
    setStyle(e.vignette, 'opacity', this.vigTimer > 0 ? '1' : '0');

    // scoreboard
    const visible = showBoard || e.board.classList.contains('pause-scoreboard');
    setStyle(e.board, 'display', visible ? 'block' : 'none');
    if (visible) this.renderBoard(state);
  }

  updateBank(world, player) {
    const bank = world?.jackpot;
    const e = this.els;
    if (!bank) {
      if (!e.jackpot.hidden) e.jackpot.hidden = true;
      return;
    }
    if (e.jackpot.hidden) e.jackpot.hidden = false;
    const here = player.alive && insideJackpot(bank.zone, player.pos);
    const paid = bank.progress >= 1;
    const capturing = bank.holder === runnerId(player);
    const title = paid ? (capturing ? 'Jackpot +750' : 'Bank closed') :
      bank.contested ? 'Contested' : here ? (capturing ? 'Hold for +750' : 'Defend') : 'Jackpot · ' + bank.zone.name;
    setText(e.bank, title);
    setText(e.bankTime, Math.ceil(JACKPOT_SECONDS - (world._t || 0) % JACKPOT_SECONDS) + 's');
    e.jackpot.classList.toggle('paid', paid);
    e.jackpot.classList.toggle('contested', bank.contested);
    if (e.arrow.hidden !== (here || paid)) e.arrow.hidden = here || paid;
    if (!here && !paid) setStyle(e.arrow, 'transform', 'rotate(' + bearing(player, bank.zone).toFixed(2) + 'rad)');
    setStyle(e.bankFill, 'transform', 'scaleX(' + bank.progress.toFixed(2) + ')');
  }

  getRanked(characters) {
    // Include identity. A new match can start with identical names and scores.
    let changed = this._rankInputs.length !== characters.length;
    this._rankInputs.length = characters.length;
    for (let i = 0; i < characters.length; i++) {
      const c = characters[i], last = this._rankInputs[i];
      if (last?.ch === c && last.score === c.score && last.kills === c.kills &&
          last.deaths === c.deaths && last.name === c.name && last.id === c.id && last.color === c.color) continue;
      this._rankInputs[i] = { ch: c, score: c.score, kills: c.kills, deaths: c.deaths, name: c.name, id: c.id, color: c.color };
      changed = true;
    }
    if (changed) {
      this._ranked = [...characters].sort(scoreOrder);
      this._leaders = this._ranked.slice(0, 3);
    }
    return this._ranked;
  }

  updateTop3() {
    const ranked = this._leaders;
    if (ranked === this._lastLeaders) return;
    this._lastLeaders = ranked;
    const e = this.els;
    const key = ranked.map((c) => `${c.isPlayer ? 'YOU' : c.name}|${c.color || ''}`).join('\n');
    if (key !== this._top3Key) {
      e.top3.textContent = '';
      this._top3Key = key;
      this._top3Rows = ranked.map((c, i) => {
        const row = document.createElement('div');
        row.className = 't3row';
        const labelWrap = document.createElement('span');
        const rank = document.createElement('span');
        rank.className = 't3rank';
        const name = document.createElement('span');
        name.style.color = c.color || '#ccd';
        name.textContent = c.isPlayer ? 'YOU' : c.name;
        labelWrap.append(rank, ' ', name);
        const score = document.createElement('span');
        row.append(labelWrap, score);
        e.top3.appendChild(row);
        return { rank, score };
      });
    }
    ranked.forEach((c, i) => {
      setText(this._top3Rows[i].score, c.score);
      setText(this._top3Rows[i].rank, place(ranked, c) + '.');
    });
  }

  renderBoard({ characters, scores, mode, ping }) {
    const boardKey = [
      mode, scores.blue, scores.red, ping,
      characters.map((c) => [
        c.name, c.color || '', c.isPlayer ? 1 : 0, c.score, c.kills, c.deaths,
        this.awardsSummary(c.awards),
      ].join('|')).join('\n'),
    ].join('\n');
    if (boardKey === this._boardKey) return;
    this._boardKey = boardKey;

    const head = document.createElement('h3');
    head.textContent = mode === 'tdm' ? 'BLUE ' + scores.blue + '  —  ' + scores.red + ' RED' : 'FREE FOR ALL';
    if (ping) head.textContent += '  ·  ' + ping + ' ms';
    const table = document.createElement('table');
    const labels = table.insertRow();
    for (const label of ['Player', 'Score', 'Kills', 'Deaths', 'Awards']) {
      const th = document.createElement('th');
      th.textContent = label;
      labels.append(th);
    }
    for (const c of this.getRanked(characters)) {
      const row = table.insertRow();
      nameTag(c, row.insertCell());
      for (const value of [c.score, c.kills, c.deaths, this.awardsSummary(c.awards)]) row.insertCell().textContent = value;
    }
    this.els.board.replaceChildren(head, table);
  }

  awardsSummary(awards = {}) {
    const parts = [];
    const labels = {
      bankShot: 'Bank Shot', jackpot: 'Jackpot', headshot: 'Headshot',
      headshot2: 'Double HS', headshot3: 'Triple HS', headshot4: 'Quad HS',
      headshot5: 'Penta HS', headshot6: 'Hexa HS', headshot7: 'Septuple HS',
      longShot100: 'Long Shot', longShot250: 'Long Shot', deadEye500: 'Dead Eye',
      multi2: 'Double', multi3: 'Triple', multi4: 'Quad', multi5: 'Penta', multi6: 'Hexa', multi7: 'Septuple',
      oneShot2: '1S2K', oneShot3: '1S3K', oneShot4: '1S4K', oneShot5: '1S5K', oneShot6: '1S6K', oneShot7: '1S7K',
    };
    for (const [key, label] of Object.entries(labels)) {
      if (awards[key]) parts.push(`${label} x${awards[key]}`);
    }
    return parts.length ? parts.join(', ') : '-';
  }

  award(text, sub = '', color = '#ffd23c') {
    this.awardEvents = this.activeAwards();
    this.awardEvents.push({id: ++this.awardSequence, text, sub, color, expiresAt: performance.now() + 2600});
    this.awardEvents = this.awardEvents.slice(-4);
    const div = document.createElement('div');
    div.className = 'awardtoast';
    div.style.borderColor = color;
    const title = document.createElement('strong');
    title.style.color = color;
    title.textContent = text;
    div.appendChild(title);
    if (sub) {
      const line = document.createElement('span');
      line.textContent = sub;
      div.appendChild(line);
    }
    this.els.awards.prepend(div);
    while (this.els.awards.children.length > 4) this.els.awards.lastChild.remove();
    setTimeout(() => div.classList.add('fade'), 1900);
    setTimeout(() => div.remove(), 2600);
  }

  activeAwards() {
    return this.awardEvents.filter(event => event.expiresAt > performance.now());
  }

  clearAwards() {
    this.els.danger.hidden = this.els.jackpot.hidden = true;
    this.els.feed.replaceChildren();
    this.els.hit.style.opacity = this.els.vignette.style.opacity = '0';
    this.vigTimer = this.hitTimer = 0;
    this.awardEvents = [];
    this.els.awards.textContent = '';
  }

  message(text, color = '#ffd23c') {
    setText(this.els.msg, text);
    setStyle(this.els.msg, 'color', color);
    setStyle(this.els.msg, 'opacity', '1');
    this.msgTimer = 2.2;
  }

  killfeed(killer, victim) {
    const div = document.createElement('div');
    div.append(nameTag(killer), '  ▸  ', nameTag(victim));
    this.pushFeed(div);
  }

  chompFeed(victim) {
    const div = document.createElement('div');
    const who = document.createElement('span');
    who.style.color = victim.color || '#ccc';
    who.textContent = victim.name || 'Player';
    div.append(who, document.createTextNode(' got chomped'));
    this.pushFeed(div);
  }

  awardFeed(player, text, color = '#ffd23c') {
    const div = document.createElement('div');
    div.style.borderRightColor = color;
    const who = document.createElement('span');
    who.style.color = player.color || '#ccc';
    who.textContent = player.name || 'Player';
    const award = document.createElement('span');
    award.style.color = color;
    award.textContent = text;
    div.append(who, document.createTextNode(' ★ '), award);
    this.pushFeed(div);
  }

  pushFeed(div) {
    this.els.feed.prepend(div);
    while (this.els.feed.children.length > 5) this.els.feed.lastChild.remove();
    setTimeout(() => div.remove(), 5000);
  }

  hitmarker() { this.hitTimer = 0.12; }
  damageFlash(player, attacker) {
    this.vigTimer = .4;
    if (attacker?.pos && attacker !== player && player) {
      this.els.danger.hidden = false;
      setStyle(this.els.danger, 'transform', 'translate(-50%,-50%) rotate(' + bearing(player, attacker.pos) + 'rad)');
    }
  }

  showRespawn(on, secs = 0, killer = null, weapon = null, eliminationText = null) {
    setStyle(this.els.respawn, 'display', on ? 'flex' : 'none');
    if (!on) {
      setText(this.els.eliminationDetail, '');
      return;
    }
    if (eliminationText) {
      setText(this.els.eliminationDetail, eliminationText);
    } else if (killer || weapon) {
      setText(this.els.eliminationDetail, `BY ${killer || 'Unknown'} · ${weapon || 'Unknown weapon'}`);
    }
    setText(this.els.respawnCount, `Respawning in ${Math.ceil(secs)}…`);
  }
}
