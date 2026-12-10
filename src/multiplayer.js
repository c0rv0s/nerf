import { boundedVRMuzzle } from './vr-input.js';
import { MAPS } from './maps.js';
import * as THREE from 'three';
import { canVoteForMap } from './secret-maps.js';
import { DEFAULT_MAP_PLAYER_LIMIT, mapPlayerLimit } from './map-rules.js';
import { coalesceSnapshotEvents } from './network-sync.js';
import {
  packInput,
  unpackInput,
  SnapshotDeltaEncoder,
  SnapshotDeltaDecoder,
} from './net-codec.js';
import { sanitizeP2PInput } from './multiplayer-session.js';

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
    this.phase = null;
    this.mapId = null;
    this.mode = 'ffa';
    this.phaseEndsAt = 0;
    this.isHost = false;
    this.hostId = null;
    this.authorityEpoch = 0;
    this.hostSnapshotSeq = 0;
    this.lastSnapshotSeq = -1;
    this.slots = [];
    this.seq = 0;
    this.shotSeq = 0;
    this.pendingShots = [];
    this.name = localStorage.getItem('nerf-mp-name') || '';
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

  open() {
    this._renderNameEntry();
    this.overlay.hidden = false;
    this.nameInput.value = this.name;
    this.status.textContent = '';
    this.nameInput.focus();
  }

  closeOverlay() {
    this.overlay.hidden = true;
  }

  ensureConnected() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.ws = new WebSocket(`${proto}//${location.host}${WS_PATH}`);
    this.intentionalClose = false;
    this.ws.addEventListener('open', () => {
      this.connected = true;
      this.lastPongAt = 0;
      this.status.textContent = this.reconnecting ? 'Rejoining lobby...' : 'Finding lobby...';
      const hello = { type: 'hello', name: this.name, resumeToken: this.resumeToken };
      if (this.reconnecting && this.reconnectLobbyId) hello.lobbyId = this.reconnectLobbyId;
      this.send(hello);
      this._startPingLoop();
    });
    this.ws.addEventListener('message', (e) => this._message(JSON.parse(e.data)));
    this.ws.addEventListener('close', () => {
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
    this.ws.addEventListener('error', () => {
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
      vel: player.vel ? { x: player.vel.x, y: player.vel.y, z: player.vel.z } : { x: 0, y: 0, z: 0 },
      alive: player.alive !== false,
    };
    const compact = packInput(payload);
    // Prefer direct P2P WebRTC UDP DataChannel to the host when open
    // (single hop, zero TCP head-of-line blocking). Fall back to WS relay.
    const hostPeer = this.hostId ? this.rtcPeers.get(this.hostId) : null;
    const dc = hostPeer?.stateChannel;
    if (dc && dc.readyState === 'open') {
      if (dc.bufferedAmount > MAX_BUFFERED_STATE_BYTES) {
        this.droppedInputs++;
        return false;
      }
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
    this.send({ type: 'voteMap', mapId });
  }

  voteMode(mode) {
    this.send({ type: 'voteMode', mode });
  }

  leave() {
    this._clearReconnect();
    this.send({ type: 'leaveLobby' });
    this.pendingShots = [];
    this.slotId = null;
    this.lobbyId = null;
    this.phase = null;
    this.mapId = null;
    this.mode = 'ffa';
    this.phaseEndsAt = 0;
    this.isHost = false;
    this.hostId = null;
    this.authorityEpoch = 0;
    this.hostSnapshotSeq = 0;
    this.lastSnapshotSeq = -1;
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
    if (msg.type === 'welcome') {
      this.playerId = msg.id;
    } else if (msg.type === 'joinedLobby') {
      const wasReconnecting = this.reconnecting;
      if (this.lobbyId && this.lobbyId !== msg.lobbyId) this._clearChat();
      this._acceptAuthority(msg);
      this.slotId = msg.slotId;
      this.lobbyId = msg.lobbyId;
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
      this._acceptAuthority(msg);
      this.phase = msg.phase || this.phase;
      this.mapId = msg.mapId || this.mapId;
      this.mode = msg.mode || this.mode || 'ffa';
      if (Number.isFinite(msg.phaseEndsAt)) this.phaseEndsAt = msg.phaseEndsAt;
      this.isHost = !!msg.isHost;
      this.hostId = msg.hostId || null;
      this.slots = msg.slots || [];
      this._syncPeers();
      this.dispatchEvent(new CustomEvent('hostChanged', { detail: msg }));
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
      if (msg.authorityEpoch !== this.authorityEpoch) return;
      this.dispatchEvent(new CustomEvent('remoteInput', { detail: msg }));
    } else if (msg.type === 'snapshot') {
      if (!this._acceptSnapshot(msg)) return;
      this.lastSnapshot = msg;
      this.snapshotCount++;
      this.lastSnapshotAt = performance.now();
      this._queueSnapshot(msg);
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
    let p2pRecipients = 0;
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
        if (preferred && preferred.readyState === 'open') {
          if (preferred.bufferedAmount <= MAX_BUFFERED_STATE_BYTES) {
            try {
              preferred.send(wire);
              p2pRecipients++;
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
    const shouldSendToServer = needsWsRelay || serverHeartbeatDue || this.hostSnapshotSeq === 1;
    if (!shouldSendToServer) return p2pRecipients > 0;

    if ((this.ws?.bufferedAmount || 0) > MAX_BUFFERED_STATE_BYTES) {
      this.droppedSnapshots++;
      return p2pRecipients > 0;
    }
    this.lastServerSnapshotAt = now;
    const sentWs = this.send({
      type: 'hostSnapshot',
      authorityEpoch: this.authorityEpoch,
      seq: this.hostSnapshotSeq,
      snapshot: { ...snapshot, sampledAt: fullSnap.sampledAt },
    });
    return sentWs || p2pRecipients > 0;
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
      lastInputSeq: -1,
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
      if (peer.authorityEpoch !== this.authorityEpoch) return;
      let pkt;
      try { pkt = JSON.parse(e.data); } catch { return; }
      if (!pkt || typeof pkt !== 'object') return;
      if (this.shouldHost()) {
        if (pkt.t !== 'i' && pkt.type !== 'input') return;
        const input = this._sanitizeP2PInput(pkt.t === 'i' ? unpackInput(pkt) : pkt);
        if (!input || input.authorityEpoch !== this.authorityEpoch) return;
        const seq = Math.floor(Number(input.seq));
        if (!Number.isFinite(seq) || seq <= peer.lastInputSeq) return;
        peer.lastInputSeq = seq;
        this.p2pInputsReceived++;
        this.dispatchEvent(new CustomEvent('remoteInput', {
          detail: {
            authorityEpoch: this.authorityEpoch,
            slotId: peer.slotId,
            name: peer.name,
            input,
          },
        }));
      } else {
        const snap = (pkt.t === 'sk' || pkt.t === 'sd') ? this.deltaDecoder.decode(pkt) : pkt;
        if (!snap || snap.type !== 'snapshot') return;
        if (!this._acceptSnapshot(snap)) return;
        this.p2pSnapshotsReceived++;
        this.lastSnapshot = snap;
        this.snapshotCount++;
        this.lastSnapshotAt = performance.now();
        this._queueSnapshot(snap);
      }
    };
  }

  async _startHostPeer(remoteConnId, slot) {
    const peer = this._createPeerRecord(remoteConnId, slot.id, slot.name);
    const stateChannel = peer.pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 });
    const eventsChannel = peer.pc.createDataChannel('events', { ordered: true });
    this._attachDataChannel(peer, stateChannel);
    this._attachDataChannel(peer, eventsChannel);
    try {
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
    this.lastSnapshotSeq = -1;
    this.lastSnapshot = null;
    this.lastServerSnapshotAt = 0;
    this._clearPendingSnapshot();
    this._closeAllPeers();
  }

  _acceptSnapshot(msg) {
    const epoch = Math.max(0, Math.floor(Number(msg.authorityEpoch) || 0));
    const seq = Math.floor(Number(msg.seq));
    if (!epoch || !Number.isFinite(seq)) return false;
    if (this.authorityEpoch && epoch !== this.authorityEpoch) return false;
    if (!this.authorityEpoch) this._acceptAuthority(msg);
    if (seq <= this.lastSnapshotSeq) return false;
    this.lastSnapshotSeq = seq;
    return true;
  }

  shouldHost() {
    return !!this.isHost || (!!this.hostId && this.hostId === this.playerId);
  }

  _submitName() {
    const name = this.nameInput.value.trim().slice(0, 18);
    if (!name) {
      this.status.textContent = 'Enter a name first.';
      return;
    }
    this.name = name;
    localStorage.setItem('nerf-mp-name', name);
    this.status.textContent = 'Connecting...';
    this._clearReconnect();
    this.ensureConnected();
    if (this.ws?.readyState === WebSocket.OPEN) this.send({ type: 'hello', name, resumeToken: this.resumeToken });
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

  _renderPhase(votes = {}, modeVotes = null) {
    if (this.phase === 'voting') {
      this.overlay.hidden = false;
      this.panel.dataset.mode = 'vote';
      this.title.textContent = 'Vote For Next Match';
      this.body.innerHTML = '';
      const humans = (this.slots || []).filter(s => s.human).length;
      const summary = document.createElement('div');
      summary.className = 'mp-lobby-summary';
      summary.textContent = `${humans}/${this.slots.length || DEFAULT_MAP_PLAYER_LIMIT} human players in lobby`;
      this.body.append(summary);
      const modes = [
        ['ffa', 'FREE FOR ALL'],
        ['tdm', 'TEAM DEATHMATCH'],
      ];
      const modeCounts = modeVotes || {};
      const modeWrap = document.createElement('div');
      modeWrap.className = 'mp-section';
      modeWrap.innerHTML = '<h3>Mode</h3>';
      for (const [mode, label] of modes) {
        const btn = document.createElement('button');
        btn.className = 'mp-map';
        btn.innerHTML = `<span>${label}</span><small>${modeCounts[mode] || 0} votes</small>`;
        btn.addEventListener('click', () => this.voteMode(mode));
        modeWrap.append(btn);
      }
      this.body.append(modeWrap);
      const mapWrap = document.createElement('div');
      mapWrap.className = 'mp-section';
      mapWrap.innerHTML = '<h3>Map</h3>';
      for (const map of MAPS.filter(canVoteForMap)) {
        const playerLimit = mapPlayerLimit(map);
        const overLimit = humans > playerLimit;
        const btn = document.createElement('button');
        btn.className = 'mp-map';
        btn.innerHTML = `<span>${map.emoji} ${map.name}</span><small>${overLimit ? `MAX ${playerLimit} PLAYERS` : `${votes[map.id] || 0} votes`}</small>`;
        btn.disabled = overLimit;
        btn.addEventListener('click', () => this.vote(map.id));
        mapWrap.append(btn);
      }
      this.body.append(mapWrap);
      const exit = document.createElement('button');
      exit.className = 'mp-exit';
      exit.textContent = 'EXIT MULTIPLAYER';
      exit.addEventListener('click', () => this.exitLobby());
      this.body.append(exit);
    } else if (this.phase === 'podium') {
      this.overlay.hidden = true;
    } else if (this.phase === 'playing') {
      this.overlay.hidden = true;
    }
    this._tickCountdown();
  }

  _tickCountdown() {
    clearInterval(this.countdownTimer);
    const tick = () => {
      if (!this.phaseEndsAt) return;
      const left = Math.max(0, Math.ceil((this.phaseEndsAt - Date.now()) / 1000));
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
    const style = document.createElement('style');
    style.textContent = `
      #mpOverlay[hidden]{display:none}
      #mpOverlay{position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(0,0,12,.62);color:#fff;pointer-events:auto}
      #mpPanel{width:min(92vw,680px);max-height:86vh;overflow:auto;background:rgba(9,12,30,.96);border:2px solid rgba(255,210,60,.58);border-radius:10px;box-shadow:0 18px 70px rgba(0,0,0,.5);padding:20px}
      #mpPanel h2{font-size:28px;color:#ffd23c;margin-bottom:14px;text-align:center}
      #mpBody{display:grid;gap:10px}
      #mpNameRow{display:flex;gap:10px}
      #mpName{flex:1;font:inherit;font-size:18px;padding:12px;border-radius:8px;border:2px solid #2a3468;background:#11162f;color:#fff}
      .mp-primary,.mp-row,.mp-map{font:inherit;cursor:pointer;border-radius:8px;border:2px solid #2a3468;background:#141a38;color:#fff;padding:12px 14px;text-align:left}
      .mp-primary{background:#c8461e;border-color:#ffd23c;text-align:center}
      .mp-row,.mp-map{display:flex;align-items:center;justify-content:space-between;gap:18px}
      .mp-row:hover,.mp-map:hover{border-color:#ffd23c}
      .mp-row small,.mp-map small{font-family:Arial,sans-serif;color:#9fb0ff;font-weight:bold}
      .mp-section{display:grid;gap:10px}
      .mp-section h3{font-size:14px;letter-spacing:2px;text-transform:uppercase;color:#9fb0ff;margin:4px 0 0}
      .mp-lobby-summary{font-family:Arial,sans-serif;font-weight:900;text-align:center;color:#c9d2ff;background:rgba(80,100,180,.18);border:1px solid rgba(159,176,255,.35);border-radius:8px;padding:9px 12px}
      .mp-exit{font:inherit;cursor:pointer;border-radius:8px;border:2px solid rgba(255,92,92,.65);background:rgba(120,20,32,.72);color:#fff;padding:12px 14px;text-align:center;margin-top:4px}
      .mp-exit:hover{border-color:#ffd23c;background:rgba(160,34,42,.85)}
      #mpStatus{margin-top:12px;min-height:20px;text-align:center;color:#9fb0ff;font-family:Arial,sans-serif;font-weight:bold}
    `;
    document.head.append(style);

    this.overlay = document.createElement('div');
    this.overlay.id = 'mpOverlay';
    this.overlay.hidden = true;
    this.overlay.innerHTML = `
      <div id="mpPanel">
        <h2 id="mpTitle">Join Multiplayer</h2>
        <div id="mpBody"></div>
        <div id="mpStatus"></div>
      </div>
    `;
    document.body.append(this.overlay);
    this.panel = this.overlay.querySelector('#mpPanel');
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

  _renderNameEntry() {
    if (!this.body) return;
    this.title.textContent = 'Join Multiplayer';
    this.body.innerHTML = `
      <div id="mpNameRow">
        <input id="mpName" maxlength="18" autocomplete="nickname" placeholder="Your name">
        <button class="mp-primary" id="mpJoin">JOIN</button>
      </div>
    `;
    this.nameInput = this.overlay.querySelector('#mpName');
    this.nameInput.value = this.name;
    this.overlay.querySelector('#mpJoin').addEventListener('click', () => this._submitName());
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.code === 'Enter') this._submitName();
    });
  }
}

export const multiplayer = new MultiplayerClient();
