import {
  Multiplayer, randomRoomCode, normalizeCode, peerAvailable, MAX_PLAYERS,
} from './multiplayer.js';

const ROOM_KILL_TARGET = 10;

function el(id) {
  return document.getElementById(id);
}

export class Lobby {
  constructor() {
    this.net = null;
    this.isHost = false;
    this.code = '';
    this.name = this.loadName();
    this.started = false;
    this.onStart = null;

    this.panel = el('room-panel');
    this.status = el('room-status');
    this.codeBox = el('room-code-box');
    this.codeValue = el('room-code-value');
    this.playerList = el('room-player-list');
    this.actions = el('room-actions');
    this.startBtn = el('room-start-btn');
    this.leaveBtn = el('room-leave-btn');
    this.createBtn = el('room-create-btn');
    this.joinBtn = el('room-join-btn');
    this.codeInput = el('room-code-input');
    this.copyBtn = el('room-copy-btn');

    if (!this.panel) return;

    this.createBtn.addEventListener('click', () => this.createRoom());
    this.joinBtn.addEventListener('click', () => this.joinRoom());
    this.startBtn.addEventListener('click', () => this.startMatch());
    this.leaveBtn.addEventListener('click', () => this.leaveRoom());
    this.copyBtn.addEventListener('click', () => this.copyCode());
    this.codeInput.addEventListener('input', () => {
      this.codeInput.value = normalizeCode(this.codeInput.value);
    });
    this.codeInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this.joinRoom();
    });

    if (!peerAvailable()) {
      this.setStatus('네트워크 라이브러리를 불러오지 못했습니다. 새로고침해 주세요.', true);
      this.createBtn.disabled = true;
      this.joinBtn.disabled = true;
    }
  }

  loadName() {
    const saved = localStorage.getItem('fantasy-arena-name');
    if (saved) return saved;
    const name = `PLAYER${Math.floor(100 + Math.random() * 900)}`;
    localStorage.setItem('fantasy-arena-name', name);
    return name;
  }

  setStatus(text, isError = false) {
    if (!this.status) return;
    this.status.textContent = text;
    this.status.classList.toggle('is-error', isError);
  }

  setBusy(busy) {
    this.createBtn.disabled = busy;
    this.joinBtn.disabled = busy;
    this.codeInput.disabled = busy;
  }

  renderRoster(players) {
    if (!this.playerList) return;
    this.playerList.innerHTML = '';
    for (const player of players) {
      const li = document.createElement('li');
      li.className = player.id === 0 ? 'is-host' : '';
      const dot = document.createElement('i');
      const label = document.createElement('span');
      label.textContent = player.name;
      const tag = document.createElement('b');
      tag.textContent = player.id === 0 ? 'HOST' : '';
      li.append(dot, label, tag);
      if (player.name === this.name && player.id !== 0) li.classList.add('is-you');
      this.playerList.appendChild(li);
    }
  }

  async createRoom() {
    if (this.net) return;
    this.setBusy(true);
    this.setStatus('방을 만드는 중…');
    const net = new Multiplayer();
    let attempt = 0;
    let code = randomRoomCode();

    while (attempt < 4) {
      try {
        await net.host(code, this.name);
        break;
      } catch (error) {
        attempt += 1;
        if (error && error.type === 'unavailable-id') {
          code = randomRoomCode();
          continue;
        }
        this.net = null;
        this.setBusy(false);
        this.setStatus(this.describeError(error), true);
        return;
      }
    }

    this.net = net;
    this.isHost = true;
    this.code = code;
    this.bindNet();
    this.setBusy(false);
    this.setStatus('방이 열렸습니다. 아래 코드를 친구에게 공유하세요.');
    this.codeBox.classList.remove('hidden');
    this.codeValue.textContent = code;
    this.actions.classList.remove('hidden');
    this.startBtn.disabled = this.net.players.length < 1;
    this.renderRoster(this.net.players);
  }

  async joinRoom() {
    if (this.net) return;
    const code = normalizeCode(this.codeInput.value);
    if (code.length !== 5) {
      this.setStatus('JOIN CODE 5자리를 입력하세요.', true);
      return;
    }
    this.setBusy(true);
    this.setStatus('방에 접속하는 중…');
    const net = new Multiplayer();
    this.net = net;
    this.isHost = false;
    this.code = code;
    this.bindNet();
    try {
      await net.join(code, this.name);
    } catch (error) {
      this.net = null;
      this.code = '';
      this.setBusy(false);
      this.setStatus(this.describeError(error), true);
      return;
    }

    this.setBusy(false);
    this.codeBox.classList.remove('hidden');
    this.codeValue.textContent = code;
    this.actions.classList.remove('hidden');
    this.leaveBtn.classList.remove('hidden');
    this.startBtn.classList.add('hidden');
    this.setStatus('방에 참가했습니다. 호스트가 시작하기를 기다리는 중…');
    this.renderRoster(this.net.players);
  }

  bindNet() {
    const net = this.net;
    net.on('roster', (roster) => {
      this.renderRoster(roster.players);
      if (this.isHost) {
        this.startBtn.disabled = roster.players.length < 2;
        this.setStatus(roster.players.length < 2
          ? '최소 2명이 있어야 시작할 수 있습니다. 코드를 공유해 보세요.'
          : `${roster.players.length}명 참가 · 시작할 수 있습니다.`);
      }
    });
    net.on('start', (payload) => {
      if (this.started) return;
      this.started = true;
      this.setStatus('경기 시작!');
      this.launch(payload.players);
    });
    net.on('peer-left', () => {
      if (this.isHost && !this.started) this.setStatus('한 명이 나갔습니다.');
    });
    net.on('closed', () => {
      this.setStatus('호스트 연결이 끊겼습니다.', true);
      this.resetRoomState();
    });
    net.on('error', (error) => {
      console.warn('[net]', error);
    });
  }

  startMatch() {
    if (!this.isHost || !this.net || this.started) return;
    const players = this.net.players.slice();
    if (players.length < 2) return;
    this.started = true;
    this.net.start(players, ROOM_KILL_TARGET);
    this.setStatus('경기 시작!');
    this.launch(players);
  }

  launch(players) {
    if (typeof this.onStart !== 'function') return;
    this.onStart({
      net: this.net,
      players: players.slice(),
      isHost: this.isHost,
      code: this.code,
      killTarget: ROOM_KILL_TARGET,
    });
  }

  resetRoomState() {
    if (this.net) this.net.leave();
    this.net = null;
    this.started = false;
    this.isHost = false;
    this.codeBox.classList.add('hidden');
    this.actions.classList.add('hidden');
    this.playerList.innerHTML = '';
    this.setBusy(false);
    this.startBtn.disabled = true;
    this.startBtn.classList.remove('hidden');
    this.leaveBtn.classList.remove('hidden');
  }

  leaveRoom() {
    this.resetRoomState();
    this.setStatus('방에서 나왔습니다.');
    this.codeInput.value = '';
  }

  copyCode() {
    if (!this.code) return;
    const done = () => {
      this.copyBtn.textContent = '복사됨';
      setTimeout(() => { this.copyBtn.textContent = '복사'; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(this.code).then(done).catch(() => this.fallbackCopy(done));
    } else {
      this.fallbackCopy(done);
    }
  }

  fallbackCopy(done) {
    const temp = document.createElement('textarea');
    temp.value = this.code;
    document.body.appendChild(temp);
    temp.select();
    try {
      document.execCommand('copy');
      done();
    } catch (_) {
      this.setStatus(`코드: ${this.code}`, false);
    }
    document.body.removeChild(temp);
  }

  describeError(error) {
    const type = error && error.type ? error.type : '';
    if (error && error.message === 'ROOM_NOT_FOUND') return '해당 코드의 방을 찾을 수 없습니다.';
    if (error && error.message === 'ROOM_TIMEOUT') return '방 응답이 없습니다. 코드를 확인하세요.';
    if (error && error.message === 'ROOM_FULL') return `방이 가득 찼습니다 (최대 ${MAX_PLAYERS}명).`;
    if (type === 'unavailable-id') return '이미 사용 중인 코드입니다. 다시 시도하세요.';
    if (type === 'network' || type === 'server-error') return '시그널링 서버에 연결할 수 없습니다.';
    return '연결에 실패했습니다. 잠시 후 다시 시도하세요.';
  }
}
