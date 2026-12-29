import { bindSkaterPicker, preferredSkater } from './skater-picker.js';
import { motionVelocity } from './dash.js';
import { boundedVRMuzzle } from './vr-input.js';
import { sfx } from './audio.js';
import { MAPS } from './maps.js';
import * as THREE from 'three';
import { canVoteForMap } from './secret-maps.js';
import { DEFAULT_MAP_PLAYER_LIMIT, mapPlayerLimit } from './map-rules.js';
import { coalesceSnapshotEvents, SnapshotOrder } from './network-sync.js';
import {
  packInput,
  unpackInput,
  SnapshotDeltaEncoder,
  SnapshotDeltaDecoder,
} from './net-codec.js';
import { sanitizeP2PInput } from './multiplayer-session.js';

function arenaChoice(arena) {
  const button = document.createElement('button');
  button.className = 'arena-choice';
  button.dataset.arena = arena.id;
  const image = document.createElement('img');
  image.src = './assets/arenas/' + arena.id + '.webp';
  image.alt = '';
  image.draggable = false;
  const caption = document.createElement('span');
  caption.textContent = arena.name;
  button.append(image, caption);
  return button;
}

const WS_PATH = '/ws';
const MAX_BUFFERED_STATE_BYTES = 64 * 1024;
const PING_INTERVAL_MS = 5000;
const PONG_TIMEOUT_MS = 15000;
const PING_TIMER_STALL_GRACE_MS = 2000;
const SERVER_HEARTBEAT_SNAPSHOT_MS = 500;
const RTC_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

class MultiplayerClient extends EventTarget {
  constructor() {
    super();
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    this.pendingShots = [];
    this.slotId = null;
    this.lobbyId = null;
    this.createRoom = false;
    this.room = '';
    this.votedMap = '';
    this.votedMode = '';
    this.phase = null;
    this.mapId = null;
    this.mode = 'ffa';
    this.phaseEndsAt = 0;
    this.isHost = false;
    this.hostId = null;
    this.authorityEpoch = 0;
    this.hostSnapshotSeq = 0;
    this.order = new SnapshotOrder();
    this.slots = [];
    this.seq = 0;
    this.shotSeq = 0;
    this.pendingShots = [];
    this.name = '';
    try { this.name = localStorage.getItem('nerf-mp-name') || ''; } catch {}
    this.resumeToken = this._loadResumeToken();
    this.pendingInput = null;
    this.lastSnapshot = null;
    this.snapshotCount = 0;
    this.lastSnapshotAt = 0;
    this.pendingSnapshot = null;
    this.pendingSnapshotEvents = [];
    this.snapshotFlushScheduled = false;
    this.coalescedSnapshots = 0;
    this.lastPong = 0;
    this.lastPongAt = 0;
    this.serverClockOffsetMs = 0;
    this.hasServerClockOffset = false;
    this.pingTimer = null;
    this.nextPingDueAt = 0;
    this.oldestUnansweredPingAt = 0;
    this.droppedInputs = 0;
    this.droppedSnapshots = 0;
    this.rtcPeers = new Map();
    this.deltaEncoder = new SnapshotDeltaEncoder(20);
    this.deltaDecoder = new SnapshotDeltaDecoder();
    this.relayDecoder = new SnapshotDeltaDecoder();
    this.relayEncoder = new SnapshotDeltaEncoder();
    this.compact = false;
    this.recoveredFeedback = 0;
    this.lastInputs = new Map();
    this.lastServerSnapshotAt = 0;
    this.p2pSnapshotsSent = 0;
    this.p2pSnapshotsReceived = 0;
    this.p2pInputsSent = 0;
    this.p2pInputsReceived = 0;
    this.intentionalClose = false;
    this.reconnecting = false;
    this.reconnectAttempts = 0;
    this.reconnectLobbyId = null;
    this.reconnectTimer = null;
    this._buildUI();
    this._buildChat();
    window.addEventListener('pagehide', () => this._closeForPageHide());
  }

  open(room = '') {
    this._renderNameEntry(room);
    this.overlay.hidden = false;
    this.nameInput.value = this.name;
    this.status.textContent = '';
    this.nameInput.focus();
  }

  closeOverlay() {
    this.overlay.hidden = true;
  }

  _hello() {
    const hello = { type: 'hello', compact: 1, preferred: preferredSkater(), name: this.name, resumeToken: this.resumeToken };
    if (this.room) hello.room = this.room;
    else if (this.reconnecting && this.reconnectLobbyId) hello.lobbyId = this.reconnectLobbyId;
    else if (this.createRoom) hello.createRoom = true;
    this.send(hello);
  }

  ensureConnected() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = this.ws = new WebSocket(`${proto}//${location.host}${WS_PATH}`);
    this.intentionalClose = false;
    this.compact = false;
    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.lastPongAt = 0;
      this.status.textContent = this.reconnecting ? 'Rejoining lobby...' : 'Finding lobby...';
      this._hello();
      this._startPingLoop();
    });
    ws.addEventListener('message', (e) => {
      if (this.ws === ws) this._message(JSON.parse(e.data));
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this._stopPingLoop();
      this._clearPendingSnapshot();
      this._closeAllPeers();
      this.connected = false;
      this.ws = null;
      if (this.intentionalClose) {
        this.intentionalClose = false;
        return;
      }
      const lobbyId = this.lobbyId || this.reconnectLobbyId;
      if (lobbyId) {
        this.reconnectLobbyId = lobbyId;
        this.status.textContent = 'Connection lost. Rejoining...';
        this.dispatchEvent(new CustomEvent('connectionLost', { detail: { lobbyId } }));
        this._scheduleReconnect();
        return;
      }
      this.status.textContent = 'Disconnected. Re-enter the portal to retry.';
      this.dispatchEvent(new CustomEvent('disconnect'));
    });
    ws.addEventListener('error', () => {
      if (this.ws !== ws) return;
      this.status.textContent = 'Multiplayer server is not available from this page.';
    });
  }

  send(msg) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  _loadResumeToken() {
    try {
      const stored = localStorage.getItem('nerf-mp-resume-token-v1');
      if (stored) return stored;
      const token = crypto.randomUUID().replaceAll('-', '');
      localStorage.setItem('nerf-mp-resume-token-v1', token);
      return token;
    } catch {
      return `session_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    }
  }

  recordShot(weapon, aim, up, life = 0, vrMuzzle = null, handSide = null, pos = null, interpDelay = 0.06) {
    const shot = { seq: ++this.shotSeq, weapon, life, sampledAt: this.serverNow(),
      aim: {x:aim.x,y:aim.y,z:aim.z}, up: {x:up.x,y:up.y,z:up.z},
      interpDelay: Math.max(0, Math.min(0.22, Number(interpDelay) || 0.06)) };
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
      shot.pos = { x: pos.x, y: pos.y, z: pos.z };
    }
    const muzzle = boundedVRMuzzle(vrMuzzle);
    if (muzzle) shot.vrMuzzle = muzzle;
    if (handSide === -1 || handSide === 1) shot.handSide = handSide;
    this.pendingShots.push(shot);
    // Input congestion has a finite memory budget; obsolete shots will be
    // acknowledged/rejected by authority rather than played back in a burst.
    if (this.pendingShots.length > 64) this.pendingShots.shift();
  }

  acknowledgeShots(ack) {
    if (!Number.isSafeInteger(ack)) return;
    this.shotSeq = Math.max(this.shotSeq, ack);
    this.pendingShots = this.pendingShots.filter(s => s.seq > ack);
  }

  sendInput(player) {
    if (!player || !this.connected || !this.slotId) return false;
    const aim = new THREE.Vector3(0, 0, -1);
    player.camera?.getWorldDirection?.(aim);
    if (player.xrAim) aim.copy(player.xrAim.dir);
    this.seq++;
    const payload = {
      type: 'input',
      authorityEpoch: this.authorityEpoch,
      seq: this.seq,
      yaw: player.yaw || 0,
      pitch: player.pitch || 0,
      up: player.up ? { x: player.up.x, y: player.up.y, z: player.up.z } : { x: 0, y: 1, z: 0 },
      aim: { x: aim.x, y: aim.y, z: aim.z },
      firing: !!player.firing,
      warmupRemaining: player.warmupWeapon === player.weapon ? Math.max(0, player.warmupT || 0) : 0,
      ...(this.lastSnapshot?.shotProtocol === 1 ? {shots: this.pendingShots.slice(0, 32)} : {}),
      motionEpoch: (player._bloomRecursionLevel || 0) + (player._portalEpoch || 0),
      life: player.deaths || 0,
      weapon: player.weapon || 'blaster',
      jetpackActive: !!player.jetpack?.active,
      grappleAnchor: player.world?.grappleEnabled && player.grapple && player.grappleAttached && player.grappleAnchor
        ? { x: player.grappleAnchor.x, y: player.grappleAnchor.y, z: player.grappleAnchor.z }
        : null,
      sampledAt: this.serverNow(),
      pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
      vel: motionVelocity(player),
      grounded: player.grounded,
      grinding: !!player.grind,
      alive: player.alive !== false,
    };
    const compact = packInput(payload);
    // Prefer direct P2P WebRTC UDP DataChannel to the host when open
    // (single hop, zero TCP head-of-line blocking). Fall back to WS relay.
    const hostPeer = this.hostId ? this.rtcPeers.get(this.hostId) : null;
    const dc = hostPeer?.stateChannel;
    if ((!this.lastDirectAt || performance.now() - this.lastDirectAt < 260) &&
        dc?.readyState === 'open' && dc.bufferedAmount <= MAX_BUFFERED_STATE_BYTES &&
        hostPeer.pc.connectionState !== 'disconnected') {
      try {
        dc.send(JSON.stringify(compact));
        this.p2pInputsSent++;
        return true;
      } catch {}
    }
    if ((this.ws?.bufferedAmount || 0) > MAX_BUFFERED_STATE_BYTES) {
      this.droppedInputs++;
      return false;
    }
    return this.send(compact);
  }

  vote(mapId) {
    if (this.send({ type: 'voteMap', mapId })) this.votedMap = mapId;
  }

  voteMode(mode) {
    if (this.send({ type: 'voteMode', mode })) this.votedMode = mode;
  }

  leave() {
    this._clearReconnect();
    this.send({ type: 'leaveLobby' });
    this._stopPingLoop();
    clearInterval(this.countdownTimer);
    this.ws?.close(1000, 'left lobby');
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    this.pendingShots = [];
    this.slotId = null;
    this.lobbyId = null;
    this.createRoom = false;
    this.room = '';
    this.votedMap = '';
    this.votedMode = '';
    this.phase = null;
    this.mapId = null;
    this.mode = 'ffa';
    this.phaseEndsAt = 0;
    this.isHost = false;
    this.hostId = null;
    this.authorityEpoch = 0;
    this.hostSnapshotSeq = 0;
    this.order.reset();
    this.slots = [];
    this.lastSnapshot = null;
    this._clearPendingSnapshot();
    this._closeAllPeers();
    this._clearChat();
  }

  isChatOpen() {
    return !!this.chatInput && !this.chatInput.hidden;
  }

  openChat() {
    if (!this.connected || !this.lobbyId || !this.chatInput || this.isChatOpen()) return false;
    this.chatInput.hidden = false;
    this.chatInput.value = '';
    this.chatInput.focus();
    return true;
  }

  closeChat() {
    if (!this.isChatOpen()) return false;
    this.chatInput.hidden = true;
    this.chatInput.value = '';
    this.chatInput.blur();
    return true;
  }

  sendChat(text) {
    const message = String(text || '').trim().slice(0, 120);
    if (message) this.send({ type: 'chat', text: message });
  }

  exitLobby() {
    this.leave();
    this.closeOverlay();
    this.dispatchEvent(new CustomEvent('exit'));
  }

  _closeForPageHide() {
    if (!this.ws) return;
    this._stopPingLoop();
    this.intentionalClose = true;
    this.send({ type: 'leaveLobby' });
    try {
      this.ws.close(1000, 'pagehide');
    } catch {}
  }

  _message(msg) {
    if (msg.t === 'sk' || msg.t === 'sd') {
      if (msg.e !== this.authorityEpoch || this.phase !== 'playing') return;
      if (msg.recovered?.length) {
        const bySeq = new Map();
        for (const { sourceSeq, ...event } of msg.recovered) {
          if (!bySeq.has(sourceSeq)) bySeq.set(sourceSeq, []);
          bySeq.get(sourceSeq).push(event);
        }
        for (const [seq, events] of bySeq) this._receiveSnapshot(null, seq, events);
      }
      const snapshot = this.relayDecoder.decode(msg);
      this._receiveSnapshot(snapshot, msg.q, msg.ev);
    } else if (msg.type === 'requestRelay' && msg.authorityEpoch === this.authorityEpoch) {
      const peer = this.rtcPeers.get(msg.from);
      if (peer) peer.needsRelayUntil = performance.now() + 2500;
    } else if (msg.type === 'requestKeyframe' && msg.authorityEpoch === this.authorityEpoch) {
      this.relayEncoder.reset();
    } else if (msg.type === 'welcome') {
      this.playerId = msg.id;
      this.compact = msg.compact === 1;
      if (Number.isFinite(msg.serverTime) && !this.hasServerClockOffset) {
        this.serverClockOffsetMs = msg.serverTime - Date.now();
        this.hasServerClockOffset = true;
      }
    } else if (msg.type === 'joinedLobby') {
      const wasReconnecting = this.reconnecting;
      if (this.lobbyId && this.lobbyId !== msg.lobbyId) this._clearChat();
      this._acceptAuthority(msg);
      this.slotId = msg.slotId;
      this.lobbyId = msg.lobbyId;
      this.room = msg.room || '';
      this.createRoom = false;
      this.phase = msg.phase;
      this.mapId = msg.mapId;
      this.mode = msg.mode || 'ffa';
      this.phaseEndsAt = msg.phaseEndsAt;
      this.isHost = !!msg.isHost;
      this.hostId = msg.hostId || null;
      this.slots = msg.slots || [];
      this._clearReconnect();
      this.closeOverlay();
      this._syncPeers();
      this.dispatchEvent(new CustomEvent('joined', { detail: msg }));
      if (wasReconnecting) this.dispatchEvent(new CustomEvent('reconnected', { detail: msg }));
      this._renderPhase();
    } else if (msg.type === 'hostChanged') {
      const changed = this.authorityEpoch !== msg.authorityEpoch || this.hostId !== msg.hostId;
      this._acceptAuthority(msg);
      this.phase = msg.phase || this.phase;
      this.mapId = msg.mapId || this.mapId;
      this.mode = msg.mode || this.mode || 'ffa';
      if (Number.isFinite(msg.phaseEndsAt)) this.phaseEndsAt = msg.phaseEndsAt;
      this.isHost = !!msg.isHost;
      this.hostId = msg.hostId || null;
      this.slots = msg.slots || [];
      this._syncPeers();
      if (changed) this.dispatchEvent(new CustomEvent('hostChanged', { detail: msg }));
    } else if (msg.type === 'lobbyList') {
      this._renderLobbyList(msg);
    } else if (msg.type === 'lobbyMeta') {
      this._acceptAuthority(msg);
      this.phase = msg.phase;
      this.mapId = msg.mapId;
      this.mode = msg.mode || this.mode || 'ffa';
      this.phaseEndsAt = msg.phaseEndsAt;
      this.hostId = msg.hostId || this.hostId;
      this.slots = msg.slots || this.slots;
      this._syncPeers();
      this._renderPhase(msg.votes, msg.modeVotes);
      this.dispatchEvent(new CustomEvent('meta', { detail: msg }));
    } else if (msg.type === 'phaseChanged') {
      if (msg.phase !== 'playing') { this._flushPendingSnapshot(); this.pendingShots = []; }
      if (msg.phase === 'voting') {
        this.votedMap = this.votedMode = '';
        this.panel.dataset.mode = '';
      }
      this._acceptAuthority(msg);
      this.phase = msg.phase;
      this.mapId = msg.mapId;
      this.mode = msg.mode || this.mode || 'ffa';
      this.phaseEndsAt = msg.phaseEndsAt;
      this.hostId = msg.hostId || this.hostId;
      this.slots = msg.slots || this.slots;
      this._syncPeers();
      this.closeOverlay();
      this._renderPhase();
      this.dispatchEvent(new CustomEvent('phase', { detail: msg }));
    } else if (msg.type === 'rtcSignal') {
      this._handleRtcSignal(msg);
    } else if (msg.type === 'remoteInput') {
      this._receiveInput(msg);
    } else if (msg.type === 'snapshot') {
      this._receiveSnapshot(msg);
    } else if (msg.type === 'chat') {
      this._addChatMessage(msg.name, msg.text);
    } else if (msg.type === 'pong') {
      const receivedAt = performance.now();
      const rtt = Math.max(0, receivedAt - msg.t);
      this.lastPong = rtt;
      this.lastPongAt = receivedAt;
      this.oldestUnansweredPingAt = 0;
      if (Number.isFinite(msg.serverTime)) {
        const sample = msg.serverTime - (Date.now() - rtt * 0.5);
        this.serverClockOffsetMs = this.hasServerClockOffset
          ? this.serverClockOffsetMs * 0.8 + sample * 0.2
          : sample;
        this.hasServerClockOffset = true;
      }
    } else if (msg.type === 'error') {
      if (this.reconnecting) {
        this.leave();
        this.dispatchEvent(new CustomEvent('disconnect'));
        this.open();
      }
      this.status.textContent = msg.message;
    }
  }

  sendHostSnapshot(snapshot) {
    if (!this.connected) {
      this.droppedSnapshots++;
      return false;
    }
    this.hostSnapshotSeq++;
    const fullSnap = {
      ...snapshot,
      authorityEpoch: this.authorityEpoch,
      seq: this.hostSnapshotSeq,
      phase: this.phase,
      phaseEndsAt: this.phaseEndsAt,
      mapId: this.mapId,
      mode: this.mode || 'ffa',
      sampledAt: this.serverNow(),
    };
    const otherHumans = (this.slots || []).filter(
      s => s.human && s.connId && s.connId !== this.playerId,
    );
    const direct = [];
    let needsWsRelay = false;
    const hasCriticalEvents = Array.isArray(fullSnap.events) &&
      fullSnap.events.some(ev => ev?.type && ev.type !== 'shot');

    if (otherHumans.length && this.rtcPeers.size) {
      const encoded = this.deltaEncoder.encode(fullSnap, false);
      const wire = JSON.stringify(encoded);
      const isKeyframe = encoded.t === 'sk';
      for (const slot of otherHumans) {
        const peer = this.rtcPeers.get(slot.connId);
        const preferred = (isKeyframe || hasCriticalEvents) && peer?.eventsChannel?.readyState === 'open'
          ? peer.eventsChannel
          : peer?.stateChannel;
        if (preferred?.readyState === 'open' && peer.eventsChannel?.readyState === 'open' &&
            peer.pc.connectionState !== 'disconnected') {
          if (preferred.bufferedAmount <= MAX_BUFFERED_STATE_BYTES) {
            try {
              preferred.send(wire);
              if (peer.needsRelayUntil > performance.now()) needsWsRelay = true;
              else direct.push(slot.id);
              this.p2pSnapshotsSent++;
              continue;
            } catch {}
          }
        }
        needsWsRelay = true;
      }
    } else if (otherHumans.length) {
      needsWsRelay = true;
    }

    // Always keep the server updated at >= 2 Hz for host-staleness watchdog,
    // host-failover handoff snapshots, and final podium rankings—and at full
    // rate whenever any guest is still on the WebSocket fallback.
    const now = performance.now();
    const serverHeartbeatDue = !this.lastServerSnapshotAt ||
      now - this.lastServerSnapshotAt >= SERVER_HEARTBEAT_SNAPSHOT_MS;
    const shouldSendToServer = needsWsRelay || serverHeartbeatDue || this.hostSnapshotSeq === 1 ||
      fullSnap.events?.some(event => event.type === 'kill' || event.type === 'award') ||
      this.phaseEndsAt - fullSnap.sampledAt < 500;
    if (!shouldSendToServer) return true;

    if ((this.ws?.bufferedAmount || 0) > MAX_BUFFERED_STATE_BYTES) {
      this.droppedSnapshots++;
      return direct.length > 0;
    }
    this.lastServerSnapshotAt = now;
    const sentWs = this.send({
      type: 'hostSnapshot',
      authorityEpoch: this.authorityEpoch,
      seq: this.hostSnapshotSeq,
      ...(needsWsRelay && direct.length && { direct }),
      snapshot: this.compact ? this.relayEncoder.encode(fullSnap)
        : { ...snapshot, sampledAt: fullSnap.sampledAt },
    });
    return sentWs || direct.length > 0;
  }

  checkDirectPath(now) {
    // A disconnected ICE path can still report an open data channel.
    if (!this.lastDirectAt || !this.rtcPeers.size || now - this.lastDirectAt < 260 ||
        (this.lastRelayRequestAt && now - this.lastRelayRequestAt < 1800)) return;
    this.lastRelayRequestAt = now;
    this.send({ type: 'requestRelay', authorityEpoch: this.authorityEpoch });
  }

  getP2PStats() {
    let openPeers = 0;
    for (const peer of this.rtcPeers.values()) {
      if (peer.stateChannel?.readyState === 'open') openPeers++;
    }
    return {
      transport: openPeers > 0 ? 'webrtc' : 'ws',
      p2pOpenPeers: openPeers,
      p2pTotalPeers: this.rtcPeers.size,
      p2pSnapshotsSent: this.p2pSnapshotsSent,
      p2pSnapshotsReceived: this.p2pSnapshotsReceived,
      p2pInputsSent: this.p2pInputsSent,
      p2pInputsReceived: this.p2pInputsReceived,
    };
  }

  _sanitizeP2PInput(input) {
    return sanitizeP2PInput(input, this.serverNow());
  }

  _closePeer(connId) {
    const peer = this.rtcPeers.get(connId);
    if (!peer) return;
    this.rtcPeers.delete(connId);
    try { peer.stateChannel?.close(); } catch {}
    try { peer.eventsChannel?.close(); } catch {}
    try { peer.pc?.close(); } catch {}
  }

  _closeAllPeers() {
    for (const id of [...this.rtcPeers.keys()]) this._closePeer(id);
    this.deltaEncoder.reset();
    this.deltaDecoder.reset();
    this.relayEncoder.reset();
    this.relayDecoder.reset();
    this.lastInputs.clear();
    this.lastDirectAt = 0;
    this.lastRelayRequestAt = 0;
  }

  _syncPeers() {
    if (typeof RTCPeerConnection !== 'function') return;
    if (!this.connected || this.phase !== 'playing' || !this.authorityEpoch) {
      this._closeAllPeers();
      return;
    }
    if (this.shouldHost()) {
      const want = new Map();
      for (const slot of this.slots || []) {
        if (slot.human && slot.connId && slot.connId !== this.playerId) {
          want.set(slot.connId, slot);
        }
      }
      for (const [id, peer] of [...this.rtcPeers.entries()]) {
        if (!want.has(id) || peer.authorityEpoch !== this.authorityEpoch) this._closePeer(id);
      }
      for (const [connId, slot] of want) {
        if (!this.rtcPeers.has(connId)) this._startHostPeer(connId, slot);
      }
    } else {
      for (const [id, peer] of [...this.rtcPeers.entries()]) {
        if (id !== this.hostId || peer.authorityEpoch !== this.authorityEpoch) this._closePeer(id);
      }
    }
  }

  _createPeerRecord(remoteConnId, slotId = null, name = 'Player') {
    const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS });
    const peer = {
      connId: remoteConnId,
      slotId,
      name,
      authorityEpoch: this.authorityEpoch,
      pc,
      stateChannel: null,
      eventsChannel: null,
      pendingIce: [],
    };
    pc.onicecandidate = (e) => {
      if (!e.candidate || !this.connected || peer.authorityEpoch !== this.authorityEpoch) return;
      this.send({
        type: 'rtcSignal',
        to: remoteConnId,
        authorityEpoch: this.authorityEpoch,
        signal: { kind: 'ice', candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate },
      });
    };
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'failed' || st === 'closed') {
        if (this.rtcPeers.get(remoteConnId) === peer) this._closePeer(remoteConnId);
      }
    };
    this.rtcPeers.set(remoteConnId, peer);
    return peer;
  }

  _attachDataChannel(peer, channel) {
    if (channel.label === 'state') peer.stateChannel = channel;
    else if (channel.label === 'events') peer.eventsChannel = channel;
    channel.onopen = () => {
      if (this.shouldHost() && channel.label === 'events') {
        // Force a fresh keyframe on the next snapshot so this new peer can
        // immediately decode subsequent UDP deltas.
        this.deltaEncoder.reset();
      }
    };
    channel.onmessage = (e) => {
      if (peer.authorityEpoch !== this.authorityEpoch || this.rtcPeers.get(peer.connId) !== peer) return;
      let pkt;
      try { pkt = JSON.parse(e.data); } catch { return; }
      if (!pkt || typeof pkt !== 'object') return;
      if (this.shouldHost()) {
        if (pkt.t !== 'i' && pkt.type !== 'input') return;
        const input = this._sanitizeP2PInput(pkt.t === 'i' ? unpackInput(pkt) : pkt);
        if (!input || input.authorityEpoch !== this.authorityEpoch) return;
        if (this._receiveInput({
          authorityEpoch: this.authorityEpoch, slotId: peer.slotId, connId: peer.connId,
          name: peer.name, input,
        })) this.p2pInputsReceived++;
      } else {
        if ((pkt.e ?? pkt.authorityEpoch) !== this.authorityEpoch) return;
        let snap;
        try { snap = this.deltaDecoder.decode(pkt); } catch { return; }
        if (snap && snap.authorityEpoch === this.authorityEpoch) this.lastDirectAt = performance.now();
        if (this._receiveSnapshot(snap, pkt.q, pkt.ev)) this.p2pSnapshotsReceived++;
      }
    };
  }

  _receiveInput(msg) {
    if (msg.authorityEpoch !== this.authorityEpoch || !this.shouldHost() || this.phase !== 'playing') return false;
    const slot = this.slots.find(s => s.id === msg.slotId && s.human);
    if (!slot || (msg.connId && msg.connId !== slot.connId)) return false;
    const seq = msg.input?.seq;
    if (!Number.isSafeInteger(seq) || seq <= (this.lastInputs.get(slot.connId) ?? -1)) return false;
    this.lastInputs.set(slot.connId, seq);
    this.dispatchEvent(new CustomEvent('remoteInput', { detail: msg }));
    return true;
  }

  async _startHostPeer(remoteConnId, slot) {
    try {
      const peer = this._createPeerRecord(remoteConnId, slot.id, slot.name);
      const stateChannel = peer.pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 });
      const eventsChannel = peer.pc.createDataChannel('events', { ordered: true });
      this._attachDataChannel(peer, stateChannel);
      this._attachDataChannel(peer, eventsChannel);
      const offer = await peer.pc.createOffer();
      if (this.rtcPeers.get(remoteConnId) !== peer) return;
      await peer.pc.setLocalDescription(offer);
      this.send({
        type: 'rtcSignal',
        to: remoteConnId,
        authorityEpoch: this.authorityEpoch,
        signal: { kind: 'offer', sdp: peer.pc.localDescription },
      });
    } catch {
      this._closePeer(remoteConnId);
    }
  }

  async _handleRtcSignal(msg) {
    if (typeof RTCPeerConnection !== 'function') return;
    if (msg.authorityEpoch !== this.authorityEpoch || this.phase !== 'playing') return;
    const from = String(msg.from || '');
    const sig = msg.signal;
    if (!from || !sig || typeof sig !== 'object') return;
    try {
      if (sig.kind === 'offer' && !this.shouldHost() && from === this.hostId) {
        this._closePeer(from);
        const peer = this._createPeerRecord(from, msg.fromSlotId || null, 'Host');
        peer.pc.ondatachannel = (e) => this._attachDataChannel(peer, e.channel);
        await peer.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        for (const cand of peer.pendingIce.splice(0)) {
          await peer.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        const answer = await peer.pc.createAnswer();
        if (this.rtcPeers.get(from) !== peer) return;
        await peer.pc.setLocalDescription(answer);
        this.send({
          type: 'rtcSignal',
          to: from,
          authorityEpoch: this.authorityEpoch,
          signal: { kind: 'answer', sdp: peer.pc.localDescription },
        });
      } else if (sig.kind === 'answer' && this.shouldHost()) {
        const peer = this.rtcPeers.get(from);
        if (!peer || peer.pc.signalingState !== 'have-local-offer') return;
        await peer.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        for (const cand of peer.pendingIce.splice(0)) {
          await peer.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      } else if (sig.kind === 'ice' && sig.candidate) {
        const peer = this.rtcPeers.get(from);
        if (!peer) return;
        if (peer.pc.remoteDescription) {
          await peer.pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
        } else if (peer.pendingIce.length < 32) {
          peer.pendingIce.push(sig.candidate);
        }
      }
    } catch {
      this._closePeer(from);
    }
  }

  serverNow() {
    return Date.now() + (this.hasServerClockOffset ? this.serverClockOffsetMs : 0);
  }

  estimateSnapshotAge(snapshot, maxSeconds = 0.18) {
    const fallback = this.lastPong > 0 ? this.lastPong / 1000 + 1 / 40 : 0.06;
    return this.estimateServerSampleAge(snapshot?.sampledAt, maxSeconds, fallback);
  }

  estimateServerSampleAge(sampledAt, maxSeconds = 0.18, fallbackSeconds = 0.055) {
    const age = this.hasServerClockOffset && Number.isFinite(sampledAt)
      ? (this.serverNow() - sampledAt) / 1000
      : fallbackSeconds;
    return Math.min(maxSeconds, Math.max(0, age));
  }

  _queueSnapshot(msg) {
    if (this.pendingSnapshot) this.coalescedSnapshots++;
    this.pendingSnapshotEvents = coalesceSnapshotEvents(
      this.pendingSnapshotEvents,
      Array.isArray(msg.events) ? msg.events : [],
    );
    this.pendingSnapshot = { ...msg, events: [] };
    if (this.snapshotFlushScheduled) return;
    this.snapshotFlushScheduled = true;
    const schedule = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : callback => setTimeout(callback, 0);
    schedule(() => this._flushPendingSnapshot());
  }

  _flushPendingSnapshot() {
    this.snapshotFlushScheduled = false;
    const pending = this.pendingSnapshot;
    if (!pending) return;
    const msg = { ...pending, events: this.pendingSnapshotEvents };
    this.pendingSnapshot = null;
    this.pendingSnapshotEvents = [];
    this.phase = msg.phase;
    this.mapId = msg.mapId;
    this.mode = msg.mode || this.mode || 'ffa';
    this.phaseEndsAt = msg.phaseEndsAt;
    this.dispatchEvent(new CustomEvent('snapshot', { detail: msg }));
  }

  _clearPendingSnapshot() {
    this.pendingSnapshot = null;
    this.pendingSnapshotEvents = [];
  }

  _acceptAuthority(msg) {
    const next = Math.max(0, Math.floor(Number(msg.authorityEpoch) || 0));
    if (!next || next === this.authorityEpoch) return;
    this.authorityEpoch = next;
    this.hostSnapshotSeq = 0;
    this.order.reset();
    this.lastSnapshot = null;
    this.lastServerSnapshotAt = 0;
    this._clearPendingSnapshot();
    this._closeAllPeers();
  }

  _receiveSnapshot(msg, seq = msg?.seq, events = msg?.events) {
    if (this.phase !== 'playing' || this.shouldHost()) return false;
    if (msg && (msg.type !== 'snapshot' || msg.phase !== 'playing' ||
        msg.authorityEpoch !== this.authorityEpoch || msg.mapId !== this.mapId)) return false;
    const accepted = this.order.accept(seq, Array.isArray(events) ? events : [], !!msg);
    if (!accepted) return false;
    const { fresh, feedback } = accepted;
    if (fresh) {
      this.lastSnapshot = msg;
      this.snapshotCount++;
      this.lastSnapshotAt = performance.now();
      this._queueSnapshot({ ...msg, events: feedback });
    } else {
      this.recoveredFeedback += feedback.length;
      if (this.pendingSnapshot) {
        this.pendingSnapshotEvents = coalesceSnapshotEvents(feedback, this.pendingSnapshotEvents);
      } else {
        this.dispatchEvent(new CustomEvent('feedback', { detail: feedback }));
      }
    }
    return fresh;
  }

  shouldHost() {
    return !!this.isHost || (!!this.hostId && this.hostId === this.playerId);
  }

  _submitName(create = false) {
    if (this.lobbyId) return;
    const name = this.nameInput.value.trim().slice(0, 18);
    if (!name) {
      this.status.textContent = 'Enter a name first.';
      return;
    }
    const room = this.roomInput.value.toUpperCase().replace(/[ -]/g, '');
    if (!create && room && !/^[0-9A-F]{8}$/.test(room)) {
      this.status.textContent = 'Check the 8-character room code.';
      this.roomInput.focus();
      return;
    }
    this.createRoom = create;
    this.room = create ? '' : room;
    this.name = name;
    try { localStorage.setItem('nerf-mp-name', name); } catch {}
    this.status.textContent = 'Connecting...';
    this._clearReconnect();
    this.ensureConnected();
    if (this.ws?.readyState === WebSocket.OPEN) this._hello();
  }

  _scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    this.reconnecting = true;
    this.reconnectAttempts++;
    const delay = Math.min(8000, 750 * 2 ** Math.min(this.reconnectAttempts - 1, 4));
    this.reconnectTimer = setTimeout(() => {
      this.ensureConnected();
    }, delay);
  }

  _clearReconnect() {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.reconnecting = false;
    this.reconnectAttempts = 0;
    this.reconnectLobbyId = null;
  }

  _renderLobbyList(msg) {
    this.overlay.hidden = false;
    this.panel.dataset.mode = 'lobbies';
    this.title.textContent = msg.full ? 'All Lobbies Full' : 'Choose Lobby';
    this.body.innerHTML = '';
    for (const lobby of msg.lobbies) {
      const btn = document.createElement('button');
      btn.className = 'mp-row';
      btn.innerHTML = `<span>${lobby.label}</span><small>${lobby.humans}/${lobby.max} humans · ${lobby.phase.toUpperCase()} · ${(lobby.mode || 'ffa').toUpperCase()} · ${lobby.mapName}</small>`;
      btn.disabled = lobby.humans >= lobby.max;
      btn.addEventListener('click', () => {
        this.send({ type: 'joinLobby', lobbyId: lobby.id });
        this.status.textContent = 'Joining...';
      });
      this.body.append(btn);
    }
    this.status.textContent = msg.full ? 'Wait for a slot to open.' : '';
  }

  async copyInvite(button) {
    if (!this.room) return;
    const invite = new URL(location.pathname, location.origin);
    invite.searchParams.set('room', this.room);
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(invite.href);
      button.textContent = 'Link copied';
    } catch {
      button.textContent = this.room;
      const range = document.createRange();
      range.selectNodeContents(button);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
    clearTimeout(this.inviteTimer);
    this.inviteTimer = setTimeout(() => { button.textContent = label; }, 2400);
  }

  _buildBallot() {
    this.panel.dataset.mode = 'vote';
    this.title.textContent = this.room ? 'Private room' : 'Vote for a match';
    this.body.innerHTML = `
      <div class="mp-party">
        <span id="mpRoster"></span>
        <button class="mp-button" id="mpInvite">Copy invite</button>
        <button class="mp-primary" id="mpStart">Start match</button>
      </div>
      <div id="mpModes"></div>
      <div id="mpMaps"></div>
    `;
    this.roster = this.body.querySelector('#mpRoster');
    this.startButton = this.body.querySelector('#mpStart');
    this.startButton.onclick = () => this.send({ type: 'startRoom' });
    const invite = this.body.querySelector('#mpInvite');
    invite.hidden = !this.room;
    invite.onclick = () => this.copyInvite(invite);
    this.mapChoices = [];
    this.modeChoices = [];
    for (const [mode, label] of [['ffa', 'Free for all'], ['tdm', 'Team deathmatch']]) {
      const button = document.createElement('button');
      button.className = 'mp-button';
      button.dataset.mode = mode;
      button.textContent = label;
      button.onclick = () => this.voteMode(mode);
      this.modeChoices.push(button);
      this.body.querySelector('#mpModes').append(button);
    }
    for (const map of MAPS.filter(canVoteForMap)) {
      const button = arenaChoice(map);
      button.classList.add('mp-map');
      button.onclick = () => this.vote(map.id);
      const tally = document.createElement('strong');
      button.append(tally);
      this.mapChoices.push({ button, tally, map });
      this.body.querySelector('#mpMaps').append(button);
    }
  }

  _renderPhase(votes = {}, modeVotes = {}) {
    this.overlay.hidden = this.phase !== 'voting';
    if (this.overlay.hidden) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
      return;
    }
    if (this.panel.dataset.mode !== 'vote') this._buildBallot();
    const players = this.slots.filter(s => s.human);
    this.startButton.hidden = !this.room || !this.shouldHost();
    const names = players.map(s => s.name + (s.connId === this.hostId ? ' ★' : '')).join('  ·  ');
    this.roster.textContent = players.length + '/' + (this.slots.length || DEFAULT_MAP_PLAYER_LIMIT) + '  ' + names;
    if (this.room) {
      this.status.textContent = this.room + (this.shouldHost() ? '' : '  ·  Waiting for host');
    } else if (!this.countdownTimer) this._tickCountdown();
    for (const button of this.modeChoices) {
      const mode = button.dataset.mode;
      button.setAttribute('aria-pressed', String(mode === this.votedMode));
      button.dataset.count = modeVotes?.[mode] || 0;
    }
    for (const { button, tally, map } of this.mapChoices) {
      const limit = mapPlayerLimit(map);
      const count = votes[map.id] || 0;
      button.disabled = players.length > limit;
      if (button.disabled && map.id === this.votedMap) this.votedMap = '';
      button.setAttribute('aria-pressed', String(map.id === this.votedMap));
      tally.textContent = button.disabled ? 'Max ' + limit : count || '';
    }
  }

  _tickCountdown() {
    clearInterval(this.countdownTimer);
    const tick = () => {
      if (!this.phaseEndsAt) return;
      const left = Math.max(0, Math.ceil((this.phaseEndsAt - this.serverNow()) / 1000));
      if (this.phase === 'voting') this.status.textContent = `Voting ends in ${left}s`;
      else if (this.phase === 'podium') this.status.textContent = `Next vote in ${left}s`;
    };
    tick();
    this.countdownTimer = setInterval(tick, 250);
  }

  _startPingLoop() {
    this._stopPingLoop();
    this._ping();
  }

  _stopPingLoop() {
    clearTimeout(this.pingTimer);
    this.pingTimer = null;
    this.nextPingDueAt = 0;
    this.oldestUnansweredPingAt = 0;
  }

  _ping() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    // A cold synchronous arena build delays timers and WebSocket callbacks
    // together. If this callback itself is late, it cannot prove the network
    // missed a pong; start a fresh probe instead of closing a healthy socket.
    if (this.nextPingDueAt && now - this.nextPingDueAt > PING_TIMER_STALL_GRACE_MS) {
      this.oldestUnansweredPingAt = 0;
    }
    if (this.oldestUnansweredPingAt &&
        now - this.oldestUnansweredPingAt > PONG_TIMEOUT_MS) {
      this.ws.close(4000, 'pong timeout');
      return;
    }
    if (!this.oldestUnansweredPingAt) this.oldestUnansweredPingAt = now;
    this.send({ type: 'ping', t: now });
    this.nextPingDueAt = now + PING_INTERVAL_MS;
    this.pingTimer = setTimeout(() => this._ping(), PING_INTERVAL_MS);
  }

  _buildUI() {
    this.overlay = document.createElement('div');
    this.overlay.id = 'mpOverlay';
    this.overlay.hidden = true;
    this.overlay.innerHTML = `
      <div id="mpPanel" role="dialog" aria-modal="true" aria-labelledby="mpTitle">
        <button id="mpBack" aria-label="Leave multiplayer">×</button>
        <header><h2 id="mpTitle">Multiplayer</h2><div id="mpStatus" role="status"></div></header>
        <div id="mpBody"></div>
      </div>
    `;
    this.overlay.addEventListener('click', e => {
      if (e.target.closest('button')) sfx('tap');
    });
    document.body.append(this.overlay);
    this.panel = this.overlay.querySelector('#mpPanel');
    this.overlay.querySelector('#mpBack').onclick = () => this.exitLobby();
    window.addEventListener('keydown', e => {
      if (this.overlay.hidden || e.key !== 'Escape') return;
      e.preventDefault();
      this.exitLobby();
    });
    this.title = this.overlay.querySelector('#mpTitle');
    this.body = this.overlay.querySelector('#mpBody');
    this.status = this.overlay.querySelector('#mpStatus');
    this._renderNameEntry();
  }

  _buildChat() {
    const style = document.createElement('style');
    style.textContent = `
      #mpChat{position:fixed;left:18px;bottom:150px;z-index:21;width:min(420px,calc(100vw - 36px));pointer-events:none;color:#fff;font-family:Arial,sans-serif;font-weight:bold;text-shadow:0 2px 3px #000}
      #mpChatMessages{display:flex;flex-direction:column;gap:4px;min-height:24px;justify-content:flex-end}
      .mp-chat-line{padding:4px 7px;border-radius:3px;background:rgba(8,10,24,.68);overflow-wrap:anywhere;font-size:14px;line-height:1.25}
      .mp-chat-name{color:#ffd23c;margin-right:6px}
      #mpChatInput{width:100%;margin-top:7px;padding:9px 11px;border:1px solid rgba(255,210,60,.8);border-radius:3px;background:rgba(8,10,24,.94);color:#fff;font:700 14px Arial,sans-serif;pointer-events:auto;outline:none}
      #mpChatInput:focus{box-shadow:0 0 0 2px rgba(92,179,255,.75)}
      @media (max-width:720px){#mpChat{left:10px;bottom:132px;width:calc(100vw - 20px)}.mp-chat-line{font-size:12px}}
    `;
    document.head.append(style);
    this.chat = document.createElement('div');
    this.chat.id = 'mpChat';
    this.chat.innerHTML = '<div id="mpChatMessages"></div><input id="mpChatInput" hidden maxlength="120" autocomplete="off" placeholder="Type a message…">';
    document.body.append(this.chat);
    this.chatMessages = this.chat.querySelector('#mpChatMessages');
    this.chatInput = this.chat.querySelector('#mpChatInput');
    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter') {
        this.sendChat(this.chatInput.value);
        this.closeChat();
        document.getElementById('game')?.requestPointerLock?.();
      } else if (e.code === 'Escape') {
        this.closeChat();
        document.getElementById('game')?.requestPointerLock?.();
      }
    });
  }

  _addChatMessage(name, text) {
    if (!this.chatMessages || typeof text !== 'string') return;
    const line = document.createElement('div');
    line.className = 'mp-chat-line';
    const sender = document.createElement('span');
    sender.className = 'mp-chat-name';
    sender.textContent = `${String(name || 'Player')}:`;
    line.append(sender, document.createTextNode(text));
    this.chatMessages.append(line);
    while (this.chatMessages.children.length > 6) this.chatMessages.firstElementChild.remove();
  }

  _clearChat() {
    this.closeChat();
    this.chatMessages?.replaceChildren();
  }

  _renderNameEntry(room = '') {
    this.panel.dataset.mode = 'entry';
    this.title.textContent = 'Multiplayer';
    this.body.innerHTML = `
      <form id="mpNameRow">
        <input id="mpName" maxlength="18" autocomplete="nickname" aria-label="Your name" placeholder="Your name">
        <input id="mpCode" maxlength="12" autocapitalize="characters" autocomplete="off"
          spellcheck="false" aria-label="Room code" placeholder="Room code (optional)">
        <button class="mp-button" type="button" data-skater-picker aria-haspopup="dialog"></button>
        <button class="mp-primary" id="mpJoin" type="submit">Find match</button>
        <button class="mp-button" id="mpHost" type="button">Create private room</button>
      </form>
    `;
    bindSkaterPicker(this.body.querySelector('[data-skater-picker]'));
    this.nameInput = this.body.querySelector('#mpName');
    this.nameInput.value = this.name;
    this.roomInput = this.body.querySelector('#mpCode');
    this.roomInput.value = room;
    this.roomInput.oninput = () => {
      this.body.querySelector('#mpJoin').textContent = this.roomInput.value.trim() ? 'Join room' : 'Find match';
    };
    this.roomInput.oninput();
    this.body.querySelector('form').onsubmit = e => { e.preventDefault(); this._submitName(); };
    this.body.querySelector('#mpHost').onclick = () => this._submitName(true);
  }
}

export const multiplayer = new MultiplayerClient();
