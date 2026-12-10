// ---------------------------------------------------------------------------
// Room networking over WebRTC (PeerJS).
//
// Topology: the room host is a relay. Guests connect to the host and every
// game message is funnelled through it, so only one public peer id is needed
// per room: the join code itself.
// ---------------------------------------------------------------------------

const PEER_PREFIX = 'fantasy-arena-v1-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const MAX_PLAYERS = 8;

export function randomRoomCode() {
  let code = '';
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < bytes.length; i++) code += ALPHABET[bytes[i] % ALPHABET.length];
  return code;
}

export function normalizeCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function peerAvailable() {
  return typeof window !== 'undefined' && typeof window.Peer === 'function';
}

export class Multiplayer {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.code = '';
    this.selfId = 0;
    this.name = 'PLAYER';
    this.players = [];
    this.hostConn = null;
    this.conns = new Map(); // playerId -> conn (host only)
    this.handlers = new Map();
    this.closed = false;
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
    return this;
  }

  emit(type, payload) {
    const list = this.handlers.get(type);
    if (!list) return;
    for (const fn of list) {
      try {
        fn(payload);
      } catch (error) {
        console.error(`[net] handler for "${type}" failed`, error);
      }
    }
  }

  // -- host ---------------------------------------------------------------
  host(code, name) {
    if (!peerAvailable()) return Promise.reject(new Error('PEER_UNAVAILABLE'));
    this.isHost = true;
    this.code = code;
    this.name = name;
    this.selfId = 0;
    this.players = [{ id: 0, name }];

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new window.Peer(PEER_PREFIX + code, { debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        settled = true;
        resolve({ code });
      });

      peer.on('connection', (conn) => this._handleGuest(conn));

      peer.on('error', (error) => {
        if (!settled) {
          settled = true;
          reject(error);
        } else {
          this.emit('error', error);
        }
      });
    });
  }

  _handleGuest(conn) {
    conn.on('data', (message) => {
      if (!message || typeof message !== 'object') return;
      if (message.t === 'hello') {
        const name = String(message.d && message.d.name ? message.d.name : 'PLAYER').slice(0, 16) || 'PLAYER';
        if (this.players.length >= MAX_PLAYERS) {
          conn.send({ t: 'rejected', d: { reason: 'ROOM_FULL' } });
          setTimeout(() => conn.close(), 200);
          return;
        }
        const id = this._nextId();
        this.conns.set(id, conn);
        conn.__playerId = id;
        this.players.push({ id, name });
        conn.send({
          t: 'welcome',
          d: { id, hostId: 0, code: this.code, players: this.players.slice() },
        });
        this._broadcastRoster();
        return;
      }
      this._relayFrom(conn.__playerId, message);
    });

    const drop = () => {
      const id = conn.__playerId;
      if (id == null) return;
      this.conns.delete(id);
      this.players = this.players.filter((p) => p.id !== id);
      this._broadcastRoster();
      this.emit('peer-left', { id });
    };

    conn.on('close', drop);
    conn.on('error', drop);
  }

  _nextId() {
    const used = new Set(this.players.map((p) => p.id));
    for (let i = 1; i < MAX_PLAYERS + 1; i++) {
      if (!used.has(i)) return i;
    }
    return this.players.length;
  }

  _broadcastRoster() {
    const roster = { code: this.code, hostId: 0, players: this.players.slice() };
    this.emit('roster', roster);
    for (const conn of this.conns.values()) {
      if (conn.open) conn.send({ t: 'roster', d: roster });
    }
  }

  _relayFrom(fromId, message) {
    const d = { ...(message.d || {}), from: fromId };
    if (d.to != null) {
      const target = this.conns.get(d.to);
      if (target && target.open) target.send({ t: message.t, d });
      if (d.to === this.selfId) this.emit(message.t, d);
      return;
    }
    this.emit(message.t, d);
    for (const [id, conn] of this.conns) {
      if (id === fromId) continue;
      if (conn.open) conn.send({ t: message.t, d });
    }
  }

  // -- guest --------------------------------------------------------------
  join(code, name) {
    if (!peerAvailable()) return Promise.reject(new Error('PEER_UNAVAILABLE'));
    this.isHost = false;
    this.code = code;
    this.name = name;

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new window.Peer(undefined, { debug: 0 });
      this.peer = peer;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      const timer = setTimeout(() => fail(new Error('ROOM_TIMEOUT')), 15000);

      peer.on('error', (error) => {
        if (!settled) {
          clearTimeout(timer);
          fail(error.type === 'peer-unavailable' ? new Error('ROOM_NOT_FOUND') : error);
        } else {
          this.emit('error', error);
        }
      });

      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true, metadata: { name } });
        this.hostConn = conn;

        conn.on('open', () => {
          conn.send({ t: 'hello', d: { name } });
        });

        conn.on('data', (message) => {
          if (!message || typeof message !== 'object') return;
          if (message.t === 'welcome') {
            const data = message.d || {};
            this.selfId = data.id;
            if (Array.isArray(data.players)) this.players = data.players.slice();
            this.emit('roster', {
              code: this.code,
              hostId: 0,
              players: this.players.slice(),
            });
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve({ code, players: this.players });
            }
            return;
          }

          if (message.t === 'roster') {
            this.players = message.d.players.slice();
            this.emit('roster', message.d);
            return;
          }
          if (message.t === 'rejected') {
            clearTimeout(timer);
            fail(new Error(message.d && message.d.reason ? message.d.reason : 'REJECTED'));
            return;
          }
          this.emit(message.t, message.d || {});
        });

        conn.on('close', () => {
          this.closed = true;
          this.emit('closed', {});
        });

        conn.on('error', (error) => this.emit('error', error));
      });
    });
  }

  // -- sending ------------------------------------------------------------
  send(type, data = {}) {
    if (!this.peer) return;
    if (this.isHost) {
      for (const conn of this.conns.values()) {
        if (conn.open) conn.send({ t: type, d: { ...data, from: this.selfId } });
      }
      return;
    }
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ t: type, d: data });
    }
  }

  sendTo(playerId, type, data = {}) {
    if (this.isHost) {
      const conn = this.conns.get(playerId);
      if (conn && conn.open) conn.send({ t: type, d: { ...data, from: this.selfId } });
      return;
    }
    this.send(type, { ...data, to: playerId });
  }

  broadcast(type, data = {}) {
    this.send(type, data);
  }

  start(players, killTarget) {
    this.players = players.slice();
    const message = { players: this.players, hostId: 0, killTarget };
    this.send('start', message);
  }

  leave() {
    this.closed = true;
    this.emit('left', {});
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch (_) {
        /* ignore */
      }
      this.hostConn = null;
    }
    for (const conn of this.conns.values()) {
      try {
        conn.close();
      } catch (_) {
        /* ignore */
      }
    }
    this.conns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (_) {
        /* ignore */
      }
      this.peer = null;
    }
    this.players = [];
  }
}
