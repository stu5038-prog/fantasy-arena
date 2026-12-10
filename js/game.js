import * as THREE from 'three';
import {
  SETTINGS, WEAPONS, SKILLS, SKILL_TUNING,
  BOT_NAMES, PLAYER_LOOK, botLook,
  clamp, rand, randInt, angleDelta, damp,
} from './config.js';
import { createArena } from './world.js';
import { Effects } from './effects.js';
import { Fighter } from './characters.js';
import { BotAI } from './ai.js';
import { UI } from './ui.js';

const PLAYER_START = new THREE.Vector3(0, 0, 13);
const ROOM_SPAWN_RADIUS = 13;
const FIREBALL_COLOR = 0xff8a3d;
const SPIN_COLOR = 0x7be8ff;
const BLINK_COLOR = 0xc59bff;

export class Game {
  constructor({ renderer, scene, camera }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.ui = new UI();
    this.arena = createArena(scene);
    this.effects = new Effects(scene);

    // World shadows are static. Characters use cheap blob shadows, so the
    // shadow map is rendered once instead of re-rendering hundreds of meshes.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.fighters = [];
    this.projectiles = [];
    this.player = null;
    this.netMode = null;
    this.netSendTimer = 0;
    this.killTarget = SETTINGS.killTarget;

    this.state = 'menu';
    this.paused = false;
    this.matchTime = SETTINGS.matchDuration;
    this.elapsed = 0;
    this.scoreboardOpen = false;
    this.scoreboardTimer = 0;
    this.lodTimer = 0;
    this.lastStanding = 0;
    this.endShown = false;

    this.cameraYaw = 0;
    this.cameraPitch = 0.3;
    this.cameraDistance = 6.9;
    this.cameraFocus = new THREE.Vector3(0, 1.6, 0);
    this.cameraDesired = new THREE.Vector3(0, 5, 22);
    this.cameraKick = 0;
    this.snapCameraNext = true;

    this.keys = new Set();
    this.mouseLeft = false;
    this.mouseRight = false;
    this.dragLook = false;
    this.pointerLocked = false;
    this.pointerLockPending = false;
    this.hadPointerLock = false;
    this.fallbackLook = false;
    this.suppressPause = false;
    this.lockFallbackTimer = null;
    this.damageTimer = null;

    this.bindEvents();
    this.resize();

    this.camera.position.set(0, 8.4, 24);
    this.camera.lookAt(0, 1.6, 0);

    this.ui.showStart();
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------
  bindEvents() {
    this._onMouseMove = (e) => this.onMouseMove(e);
    this._onMouseDown = (e) => this.onMouseDown(e);
    this._onMouseUp = (e) => this.onMouseUp(e);
    this._onKeyDown = (e) => this.onKeyDown(e);
    this._onKeyUp = (e) => this.onKeyUp(e);
    this._onPointerLockChange = () => this.onPointerLockChange();
    this._onResize = () => this.resize();
    this._onBlur = () => this.onWindowBlur();
    this._onVisibility = () => this.onVisibilityChange();
    this._onWheel = (e) => this.onWheel(e);
    this._onContextMenu = (e) => e.preventDefault();

    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('mousedown', this._onMouseDown);
    document.addEventListener('mouseup', this._onMouseUp);
    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', () => this.enableFallbackLook());
    document.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', this._onVisibility);
    document.addEventListener('wheel', this._onWheel, { passive: false });
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.effects.resize(this.renderer.getPixelRatio());
  }

  onMouseMove(event) {
    if (this.state !== 'playing' || this.paused) return;
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (!locked && !(this.fallbackLook && this.dragLook)) return;
    const mx = event.movementX || 0;
    const my = event.movementY || 0;
    const sensitivity = SETTINGS.mouseSensitivity;
    this.cameraYaw -= mx * sensitivity;
    this.cameraPitch = clamp(this.cameraPitch + my * sensitivity, 0.03, 1.02);
  }

  onMouseDown(event) {
    if (this.state !== 'playing' || this.paused) return;
    if (event.target && event.target.closest && event.target.closest('button')) return;

    if (!this.pointerLocked && this.fallbackLook) this.dragLook = true;

    if (event.button === 0) {
      this.mouseLeft = true;
      event.preventDefault();
    } else if (event.button === 2) {
      this.mouseRight = true;
      event.preventDefault();
    }
  }

  onMouseUp(event) {
    if (event.button === 0) {
      this.mouseLeft = false;
      this.dragLook = false;
    } else if (event.button === 2) {
      this.mouseRight = false;
    }
  }

  onWheel(event) {
    if (this.state !== 'playing' || this.paused) return;
    event.preventDefault();
    this.cameraDistance = clamp(
      this.cameraDistance + Math.sign(event.deltaY) * 0.55,
      SETTINGS.cameraMinDistance,
      SETTINGS.cameraMaxDistance
    );
  }

  onKeyDown(event) {
    const code = event.code;

    if (code === 'Tab') {
      event.preventDefault();
      if (this.state === 'playing' && !this.paused) {
        this.scoreboardOpen = true;
        this.ui.showScoreboard(this.fighters, this.player);
      }
      return;
    }

    if (code === 'Escape') {
      if (this.state === 'playing') {
        if (this.paused) {
          this.resume();
        } else if (!this.pointerLocked) {
          this.setPaused(true);
        }
      }
      return;
    }

    if (this.state !== 'playing' || this.paused) return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      event.preventDefault();
    }

    if (code === 'Space') {
      if (!event.repeat && this.player && this.player.alive) {
        this.player.intent.jump = true;
      }
      return;
    }

    this.keys.add(code);

    if (event.repeat) return;

    if (code === 'KeyX') this.useSkillInput(0);
    else if (code === 'KeyZ') this.useSkillInput(1);
    else if (code === 'KeyC') this.useSkillInput(2);
    else if (code === 'KeyV') this.useSkillInput(3);
    else if (code === 'Digit1') this.switchWeaponInput(0);
    else if (code === 'Digit2') this.switchWeaponInput(1);
    else if (code === 'Digit3') this.switchWeaponInput(2);
    else if (code === 'Digit4') this.switchWeaponInput(3);
  }

  onKeyUp(event) {
    this.keys.delete(event.code);
    if (event.code === 'Tab') {
      this.scoreboardOpen = false;
      this.ui.hideScoreboard();
    }
  }

  onWindowBlur() {
    this.clearInput();
    if (this.state === 'playing' && !this.paused && this.hadPointerLock) {
      this.setPaused(true);
    }
  }

  onVisibilityChange() {
    if (document.hidden && this.state === 'playing' && !this.paused) {
      this.clearInput();
      this.setPaused(true);
    }
  }

  onPointerLockChange() {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (locked) {
      this.hadPointerLock = true;
      this.pointerLockPending = false;
      this.fallbackLook = false;
      if (this.lockFallbackTimer) {
        clearTimeout(this.lockFallbackTimer);
        this.lockFallbackTimer = null;
      }
      if (this.state === 'playing' && this.paused) {
        this.paused = false;
        this.ui.showPause(false);
        this.clearInput();
      }
    } else if (this.state === 'playing' && !this.paused && this.hadPointerLock && !this.suppressPause) {
      this.setPaused(true);
    }
  }

  requestPointerLock() {
    if (this.pointerLocked) return;
    this.pointerLockPending = true;
    try {
      const result = this.renderer.domElement.requestPointerLock();
      if (result && typeof result.then === 'function') {
        result.catch(() => this.enableFallbackLook());
      }
    } catch {
      this.enableFallbackLook();
    }
    if (this.lockFallbackTimer) clearTimeout(this.lockFallbackTimer);
    this.lockFallbackTimer = setTimeout(() => {
      if (!this.pointerLocked && this.state === 'playing' && !this.paused) {
        this.enableFallbackLook();
      }
    }, 900);
  }

  enableFallbackLook() {
    this.pointerLockPending = false;
    if (this.state !== 'playing' || this.paused) return;
    if (document.pointerLockElement === this.renderer.domElement) return;
    this.fallbackLook = true;
    this.ui.showToast('마우스 드래그로 시점을 조작합니다. (포인터 잠금 사용 불가)', 4200);
  }

  setPaused(paused) {
    if (this.state !== 'playing' || this.paused === paused) return;
    this.paused = paused;
    this.clearInput();
    this.scoreboardOpen = false;
    this.ui.hideScoreboard();
    this.ui.showPause(paused);
    this.ui.setCrosshairVisible(!paused);
    if (paused) {
      this.ui.showPause(true);
      if (document.pointerLockElement === this.renderer.domElement) {
        this.suppressPause = true;
        document.exitPointerLock();
        setTimeout(() => { this.suppressPause = false; }, 120);
      }
    } else {
      this.ui.showPause(false);
    }
  }

  resume() {
    if (this.state !== 'playing') return;
    this.paused = false;
    this.ui.showPause(false);
    this.ui.setCrosshairVisible(true);
    this.clearInput();
    this.requestPointerLock();
  }

  clearInput() {
    this.keys.clear();
    this.mouseLeft = false;
    this.mouseRight = false;
    this.dragLook = false;
    if (this.player) {
      this.player.intent.x = 0;
      this.player.intent.z = 0;
      this.player.intent.sprint = false;
      this.player.intent.block = false;
      this.player.intent.jump = false;
    }
  }

  isPlaying() {
    return this.state === 'playing' && !this.paused;
  }

  // -------------------------------------------------------------------------
  // Match lifecycle
  // -------------------------------------------------------------------------
  startMatch(options = {}) {
    if (this.state === 'playing' && !this.paused) return;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

    this.clearMatch();
    this.state = 'playing';
    this.paused = false;
    this.matchTime = SETTINGS.matchDuration;
    this.scoreboardOpen = false;
    this.scoreboardTimer = 0;
    this.endShown = false;
    this.matchEndReason = '';
    this.netMode = options.net ? {
      net: options.net,
      selfId: options.selfId ?? 0,
      isHost: !!options.isHost,
      code: options.code || '',
    } : null;
    this.killTarget = options.killTarget || SETTINGS.killTarget;
    this.netSendTimer = 0;
    this.lastStanding = this.netMode ? 2 : SETTINGS.totalPlayers;
    if (this.ui.killTargetEl) this.ui.killTargetEl.textContent = this.killTarget;

    this.ui.hideStart();
    this.ui.hideEnd();
    this.ui.showPause(false);
    this.ui.resetForMatch();
    this.ui.hideScoreboard();
    this.ui.setCrosshairVisible(true);

    this.buildFighters(options.players || null);

    this.cameraYaw = 0;
    this.cameraPitch = 0.29;
    this.cameraDistance = 6.9;
    this.cameraKick = 0;
    this.cameraFocus.set(this.player.position.x, this.player.position.y + 1.55, this.player.position.z);
    this.snapCamera();

    this.ui.showToast(this.netMode
      ? `방 ${this.netMode.code} · ${this.fighters.length}인 FFA · 선착순 ${this.killTarget}킬`
      : `작은 전장 · ${SETTINGS.totalPlayers}인 FFA · 선착순 ${SETTINGS.killTarget}킬`, 3200);
    this.requestPointerLock();
  }

  restartMatch() {
    this.state = 'ended';
    this.startMatch();
  }

  clearMatch() {
    for (const projectile of this.projectiles) {
      this.effects.disposeProjectile(projectile);
    }
    this.projectiles.length = 0;
    for (const fighter of this.fighters) {
      fighter.dispose();
    }
    this.fighters.length = 0;
    this.player = null;
    this.effects.reset();
    this.ui.clearKillFeed();
    this.ui.hideRespawn();
  }

  buildFighters(players = null) {
    const selfId = this.netMode ? this.netMode.selfId : 0;
    this.player = new Fighter({
      id: selfId,
      name: 'YOU',
      isPlayer: true,
      look: PLAYER_LOOK,
      weaponIndex: 0,
      variant: 1,
      arena: this.arena,
      scene: this.scene,
    });
    this.player.netId = selfId;
    if (this.netMode) {
      const angle = (selfId / 8) * Math.PI * 2;
      const start = new THREE.Vector3(
        Math.sin(angle) * ROOM_SPAWN_RADIUS,
        0,
        Math.cos(angle) * ROOM_SPAWN_RADIUS
      );
      this.player.placeAt(start, Math.atan2(-start.x, -start.z), 2.0);
    } else {
      this.player.placeAt(PLAYER_START, Math.PI, 2.0);
    }
    this.fighters.push(this.player);

    if (this.netMode) {
      this.buildRemoteFighters(players || [], selfId);
      this.ui.setAlive(this.fighters.length);
      this.ui.setHealth(this.player.hp, this.player.maxHp);
      this.ui.setWeapon(this.player.weaponIndex);
      this.bindNetMode();
      return;
    }

    const taken = [this.player.position.clone()];
    for (let i = 0; i < BOT_NAMES.length; i++) {
      const look = botLook(i);
      let weaponIndex;
      if (i < 4) weaponIndex = i;
      else weaponIndex = randInt(0, WEAPONS.length - 1);

      const bot = new Fighter({
        id: i + 1,
        name: BOT_NAMES[i],
        isPlayer: false,
        look,
        weaponIndex,
        variant: i,
        arena: this.arena,
        scene: this.scene,
      });

      let spawn = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = this.arena.findSpawn(taken, [this.player.position], 3.0);
        const distToPlayer = candidate.distanceTo(this.player.position);
        if (!spawn || distToPlayer > 7.5) {
          spawn = candidate;
          if (distToPlayer > 7.5) break;
        }
      }
      const facing = Math.atan2(-spawn.x, -spawn.z);
      bot.placeAt(spawn, facing, 1.2);
      taken.push(spawn.clone());
      bot.ai = new BotAI(bot, this, i);
      this.fighters.push(bot);
    }

    this.ui.setAlive(this.fighters.length);
    this.ui.setHealth(this.player.hp, this.player.maxHp);
    this.ui.setWeapon(this.player.weaponIndex);
  }

  buildRemoteFighters(players, selfId) {
    const taken = [this.player.position.clone()];
    const others = players.filter((p) => p.id !== selfId);
    others.forEach((entry, index) => {
      const spawn = this.arena.findSpawn(taken, [this.player.position], 3.0);
      const fighter = new Fighter({
        id: entry.id,
        name: entry.name,
        isPlayer: false,
        look: botLook(index % BOT_NAMES.length),
        weaponIndex: index % WEAPONS.length,
        variant: index,
        arena: this.arena,
        scene: this.scene,
      });
      fighter.netId = entry.id;
      fighter.remote = true;
      const facing = Math.atan2(-spawn.x, -spawn.z);
      fighter.placeAt(spawn, facing, 1.2);
      taken.push(spawn.clone());
      this.fighters.push(fighter);
    });
  }

  // -------------------------------------------------------------------------
  // Room networking
  // -------------------------------------------------------------------------
  bindNetMode() {
    const mode = this.netMode;
    const net = mode.net;
    const active = () => this.netMode === mode;
    net.on('state', (msg) => { if (active()) this.applyNetState(msg); });
    net.on('hit', (msg) => { if (active()) this.applyNetHit(msg); });
    net.on('dead', (msg) => { if (active()) this.applyNetDeath(msg); });
    net.on('peer-left', () => { if (active()) this.ui.showToast('플레이어가 나갔습니다.', 1600); });
  }

  findNetFighter(id) {
    return this.fighters.find((f) => f.netId === id) || null;
  }

  sendNetState(dt = 0.016, force = false) {
    if (!this.netMode || !this.player) return;
    if (!force) {
      this.netSendTimer -= dt;
      if (this.netSendTimer > 0) return;
    }
    this.netSendTimer = 0.066;
    const p = this.player;
    this.netMode.net.send('state', {
      x: Math.round(p.position.x * 100) / 100,
      y: Math.round(p.position.y * 100) / 100,
      z: Math.round(p.position.z * 100) / 100,
      f: Math.round(p.facing * 1000) / 1000,
      hp: Math.round(p.hp),
      w: p.weaponIndex,
      a: p.alive ? 1 : 0,
      b: p.blocking ? 1 : 0,
      k: p.attackKind || '',
      at: Math.round(p.attackAnim * 100) / 100,
      sp: Math.round(p.horizontalSpeed * 100) / 100,
    });
  }

  applyNetState(msg) {
    const fighter = this.findNetFighter(msg.from);
    if (!fighter || !fighter.remote) return;
    fighter.netState = msg;
  }

  interpolateRemote(fighter, dt) {
    const s = fighter.netState;
    if (!s) return;
    const k = 1 - Math.exp(-14 * dt);
    fighter.position.x += (s.x - fighter.position.x) * k;
    fighter.position.y += (s.y - fighter.position.y) * k;
    fighter.position.z += (s.z - fighter.position.z) * k;
    fighter.facing += angleDelta(fighter.facing, s.f) * k;
    fighter.targetFacing = fighter.facing;
    fighter.group.rotation.y = fighter.facing;
    if (fighter.weaponIndex !== s.w) fighter.setWeapon(s.w);
    fighter.hp = s.hp;
    fighter.attackKind = s.k || '';
    fighter.attackAnim = s.at || 0;
    fighter.horizontalSpeed = s.sp || 0;
    fighter.blocking = !!s.b;
    fighter.model.updateHealth(fighter.hp, fighter.maxHp);
    if (!!s.a !== fighter.alive) {
      fighter.alive = !!s.a;
      fighter.model.setDead(!s.a);
      fighter.model.nameSprite.visible = !!s.a;
    }
  }

  applyNetHit(msg) {
    const target = this.findNetFighter(msg.target);
    if (!target || !target.alive || this.state !== 'playing') return;
    const source = this.findNetFighter(msg.from);
    this.damage(target, msg.dmg, source, { type: msg.kind || 'melee' });
  }

  applyNetDeath(msg) {
    const victim = this.findNetFighter(msg.victim);
    if (!victim || victim.isPlayer) return;
    const killer = this.findNetFighter(msg.killer);
    victim.alive = false;
    victim.hp = 0;
    victim.model.setDead(true);
    victim.model.nameSprite.visible = false;
    victim.model.blockShield.visible = false;
    this.effects.spawnDeath(
      new THREE.Vector3(victim.position.x, victim.position.y + 1.1, victim.position.z),
      victim.look.glow
    );
    if (killer && killer !== victim) {
      killer.kills += 1;
      if (killer.isPlayer) this.ui.setStats(killer.kills, killer.deaths, killer.score);
    }
    this.ui.addKillFeed(killer ? killer.name : '전장', victim.name, !!killer && killer.isPlayer);
    if (killer && killer.kills >= this.killTarget) {
      this.endMatch(killer.isPlayer ? 'player-target' : { name: killer.name });
    }
  }

  endMatch(reason) {
    if (this.state !== 'playing') return;
    this.state = 'ended';
    this.paused = false;
    this.clearInput();
    this.scoreboardOpen = false;
    this.ui.hideScoreboard();
    this.ui.hideRespawn();
    this.ui.setCrosshairVisible(false);

    if (document.pointerLockElement === this.renderer.domElement) {
      this.suppressPause = true;
      document.exitPointerLock();
      setTimeout(() => { this.suppressPause = false; }, 150);
    }

    const sorted = this.getSortedFighters();
    const rank = sorted.indexOf(this.player) + 1;
    const victory = rank === 1;
    let reasonText;
    if (reason === 'time') {
      reasonText = `제한 시간 5분이 종료되었습니다. 최종 순위 ${rank}위 / ${this.fighters.length}명.`;
    } else if (reason === 'player-target') {
      reasonText = `당신이 먼저 ${SETTINGS.killTarget}킬을 달성해 전장을 지배했습니다.`;
    } else if (reason && reason.name) {
      reasonText = `${reason.name} — ${SETTINGS.killTarget}킬을 먼저 달성했습니다. 최종 순위 ${rank}위 / ${this.fighters.length}명.`;
    } else {
      reasonText = '전투가 종료되었습니다.';
    }

    const top = sorted.slice(0, 6).map((f) => ({
      name: f.isPlayer ? 'YOU' : f.name,
      kills: f.kills,
      deaths: f.deaths,
      isPlayer: f.isPlayer,
    }));

    this.ui.showEnd({
      victory,
      rank,
      kills: this.player.kills,
      deaths: this.player.deaths,
      score: this.player.score,
      top,
      reasonText,
    });
    this.endShown = true;
  }

  getSortedFighters() {
    return [...this.fighters].sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      return b.damageDealt - a.damageDealt;
    });
  }

  // -------------------------------------------------------------------------
  // Per-frame tick
  // -------------------------------------------------------------------------
  tick(dt) {
    dt = Math.max(0, Math.min(dt, 0.05));
    this.elapsed += dt;
    this.arena.update(dt, this.elapsed);

    if (this.state === 'menu') {
      this.updateAttractCamera(dt);
      this.effects.update(dt, this.camera);
      return;
    }

    if (this.state === 'playing' && !this.paused) {
      this.updateMatch(dt);
    }

    if (this.state === 'playing') {
      this.effects.update(dt, this.camera);
    }
  }

  updateMatch(dt) {
    this.matchTime -= dt;
    if (this.matchTime <= 0) {
      this.matchTime = 0;
      this.endMatch('time');
      return;
    }

    this.updatePlayerIntent();

    for (const fighter of this.fighters) {
      if (fighter.ai && fighter.alive) fighter.ai.update(dt);
    }

    for (const fighter of this.fighters) {
      if (fighter.remote) this.interpolateRemote(fighter, dt);
      fighter.update(dt, this, this.elapsed);
    }

    if (this.state !== 'playing') return;

    this.updateProjectiles(dt);
    this.resolveCharacterSeparation();
    this.updateRespawns(dt);
    this.updateCamera(dt);
    this.updateLOD(dt);
    this.updateUI(dt);
    this.sendNetState(dt);
  }

  updatePlayerIntent() {
    const p = this.player;
    if (!p) return;
    if (!p.alive) {
      p.intent.x = 0;
      p.intent.z = 0;
      p.intent.sprint = false;
      p.intent.block = false;
      p.intent.jump = false;
      return;
    }

    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW')) forward += 1;
    if (this.keys.has('KeyS')) forward -= 1;
    if (this.keys.has('KeyD')) strafe += 1;
    if (this.keys.has('KeyA')) strafe -= 1;

    const fx = -Math.sin(this.cameraYaw);
    const fz = -Math.cos(this.cameraYaw);
    const rx = Math.cos(this.cameraYaw);
    const rz = -Math.sin(this.cameraYaw);

    p.intent.x = fx * forward + rx * strafe;
    p.intent.z = fz * forward + rz * strafe;
    p.intent.sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    p.intent.block = this.mouseRight;

    if (!p.pendingAttack && p.attackAnim <= 0.001 && !p.pendingSkill) {
      p.targetFacing = this.cameraYaw + Math.PI;
    }

    if (this.mouseLeft) p.tryAttack(this);
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const projectile = this.projectiles[i];
      this.effects.updateProjectileVisual(projectile, dt);
      const pos = projectile.group.position;

      let hit = null;
      for (const f of this.fighters) {
        if (f === projectile.owner || !f.alive || f.invulnerable > 0) continue;
        const dx = pos.x - f.position.x;
        const dz = pos.z - f.position.z;
        const dy = pos.y - (f.position.y + 1.1);
        if (dx * dx + dz * dz < (0.68 + projectile.radius) ** 2 && Math.abs(dy) < 1.25) {
          hit = f;
          break;
        }
      }

      let wallHit = false;
      if (!hit && this.arena.blocksProjectile(pos.x, pos.z)) {
        wallHit = true;
      }

      if (projectile.aoeRadius > 0) {
        if (hit || wallHit) {
          this.explodeFireball(projectile, pos.clone());
          this.removeProjectile(i);
          continue;
        }
      } else if (hit) {
        this.damage(hit, projectile.damage, projectile.owner, {
          type: 'projectile',
          hitPos: pos.clone(),
          color: projectile.color,
        });
        this.effects.spawnImpact(pos.clone(), projectile.color, false);
        this.removeProjectile(i);
        continue;
      } else if (wallHit) {
        this.effects.spawnImpact(pos.clone(), projectile.color, false);
        this.removeProjectile(i);
        continue;
      }

      if (projectile.life <= 0 || Math.hypot(pos.x, pos.z) > 30) {
        this.removeProjectile(i);
      }
    }
  }

  removeProjectile(index) {
    const p = this.projectiles[index];
    this.effects.disposeProjectile(p);
    this.projectiles.splice(index, 1);
  }

  explodeFireball(projectile, position) {
    const radius = projectile.aoeRadius;
    this.effects.spawnExplosion(position, projectile.color, radius);
    for (const f of this.fighters) {
      if (f === projectile.owner || !f.alive || f.invulnerable > 0) continue;
      const dx = f.position.x - position.x;
      const dz = f.position.z - position.z;
      if (dx * dx + dz * dz <= (radius + 0.5) ** 2) {
        this.damage(f, projectile.damage, projectile.owner, {
          type: 'aoe',
          hitPos: new THREE.Vector3(f.position.x, f.position.y + 1.2, f.position.z),
          color: projectile.color,
          effect: false,
        });
      }
    }
    if (this.player) {
      const d = this.player.position.distanceTo(position);
      if (d < 16) {
        this.effects.addShake(d < 6 ? 0.55 : 0.22);
      }
    }
  }

  resolveCharacterSeparation() {
    const minDist = 0.92;
    for (let i = 0; i < this.fighters.length; i++) {
      const a = this.fighters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.fighters.length; j++) {
        const b = this.fighters[j];
        if (!b.alive) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.position.x -= nx * push;
          a.position.z -= nz * push;
          b.position.x += nx * push;
          b.position.z += nz * push;
        } else if (d2 <= 0.0001) {
          a.position.x -= 0.05;
          b.position.x += 0.05;
        }
      }
      this.arena.resolveCollisions(a.position, 0.45);
    }
  }

  updateRespawns(dt) {
    for (const f of this.fighters) {
      if (f.alive) continue;
      if (f.remote) continue;
      f.respawnTimer -= dt;
      if (f.respawnTimer <= 0) {
        this.respawnFighter(f);
      }
      if (this.state !== 'playing') return;
    }
  }

  respawnFighter(fighter) {
    const taken = this.fighters
      .filter((f) => f.alive)
      .map((f) => f.position.clone());
    const threats = this.fighters
      .filter((f) => f.alive && f !== fighter)
      .map((f) => f.position.clone());
    const spawn = this.arena.findSpawn(taken, threats, 2.4);
    const facing = Math.atan2(-spawn.x, -spawn.z);
    fighter.placeAt(spawn, facing, SETTINGS.respawnInvulnerability);
    if (fighter.isPlayer && this.netMode) this.sendNetState(0, true);
    if (!fighter.isPlayer) {
      fighter.setWeapon(randInt(0, WEAPONS.length - 1));
      if (fighter.ai) fighter.ai.reset();
    } else {
      this.cameraYaw = facing - Math.PI;
      this.cameraPitch = 0.28;
      this.cameraFocus.set(fighter.position.x, fighter.position.y + 1.55, fighter.position.z);
      this.snapCamera();
      this.ui.hideRespawn();
      this.ui.setCrosshairVisible(true);
      this.ui.showToast('전장으로 복귀했습니다.', 1500);
    }
    this.effects.spawnRespawn(fighter.position.clone(), fighter.look.glow);
  }

  updateCamera(dt) {
    const p = this.player;
    if (!p) return;

    const focus = new THREE.Vector3(p.position.x, p.position.y + 1.55, p.position.z);
    if (this.snapCameraNext) {
      this.cameraFocus.copy(focus);
    } else {
      this.cameraFocus.lerp(focus, 1 - Math.exp(-17 * dt));
    }

    const cosPitch = Math.cos(this.cameraPitch);
    const desired = new THREE.Vector3(
      this.cameraFocus.x + Math.sin(this.cameraYaw) * cosPitch * this.cameraDistance,
      this.cameraFocus.y + Math.sin(this.cameraPitch) * this.cameraDistance + 0.55,
      this.cameraFocus.z + Math.cos(this.cameraYaw) * cosPitch * this.cameraDistance
    );

    const radial = Math.hypot(desired.x, desired.z);
    if (radial > 28.4) {
      const s = 28.4 / radial;
      desired.x *= s;
      desired.z *= s;
    }
    desired.y = Math.max(0.85, desired.y);

    if (this.snapCameraNext) {
      this.camera.position.copy(desired);
      this.snapCameraNext = false;
    } else {
      this.camera.position.lerp(desired, 1 - Math.exp(-23 * dt));
    }

    const shake = this.effects.getShake();
    if (shake > 0.001) {
      this.camera.position.x += rand(-1, 1) * shake * 0.28;
      this.camera.position.y += rand(-1, 1) * shake * 0.2;
      this.camera.position.z += rand(-1, 1) * shake * 0.28;
    }

    const look = this.cameraFocus.clone();
    look.y += 0.18;
    if (shake > 0.001) {
      look.x += rand(-1, 1) * shake * 0.12;
      look.y += rand(-1, 1) * shake * 0.1;
    }
    this.camera.lookAt(look);

    this.cameraKick = damp(this.cameraKick, 0, 7, dt);
    let targetFov = 58;
    if (this.player.alive && this.player.horizontalSpeed > SETTINGS.walkSpeed * 1.15 && p.intent.sprint) {
      targetFov = 61.5;
    }
    targetFov += this.cameraKick;
    const newFov = damp(this.camera.fov, targetFov, 8, dt);
    if (Math.abs(newFov - this.camera.fov) > 0.01) {
      this.camera.fov = newFov;
      this.camera.updateProjectionMatrix();
    }
  }

  snapCamera() {
    this.snapCameraNext = true;
  }

  updateAttractCamera(dt) {
    const t = this.elapsed * 0.075;
    const radius = 23;
    this.camera.position.set(Math.sin(t) * radius, 8.8 + Math.sin(t * 0.7) * 1.2, Math.cos(t) * radius);
    this.camera.lookAt(0, 2.0, 0);
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
  }

  updateLOD(dt) {
    this.lodTimer -= dt;
    if (this.lodTimer > 0) return;
    this.lodTimer = 0.18;

    const camera = this.camera;
    const bots = [];
    for (const fighter of this.fighters) {
      if (fighter.isPlayer) {
        fighter.model.setLOD(false);
        continue;
      }
      if (!fighter.alive) {
        fighter.model.setLOD(false);
        fighter.model.nameSprite.visible = false;
        continue;
      }
      fighter._lodDistSq = fighter.position.distanceToSquared(camera.position);
      bots.push(fighter);
    }

    // Keep only the nearest combatants on the full procedural rig. This caps
    // draw calls while guaranteeing detailed models where fights are readable.
    bots.sort((a, b) => a._lodDistSq - b._lodDistSq);
    const detailed = new Set();
    for (let i = 0; i < Math.min(10, bots.length); i++) {
      if (bots[i]._lodDistSq < 36 * 36) detailed.add(bots[i].id);
    }
    for (const fighter of bots) {
      fighter.model.setLOD(!detailed.has(fighter.id));
      fighter.model.nameSprite.visible = fighter._lodDistSq < 40 * 40;
    }
  }

  updateUI(dt) {
    if (!this.player) return;
    this.ui.setHealth(this.player.hp, this.player.maxHp);
    this.ui.setStats(this.player.kills, this.player.deaths, this.player.score);
    this.ui.setWeapon(this.player.weaponIndex);
    this.ui.setSkillCooldowns(this.player.skillCooldowns);
    this.ui.setBlocking(this.player.blocking && this.player.alive);
    this.ui.setAlive(this.fighters.reduce((n, f) => n + (f.alive ? 1 : 0), 0));
    this.ui.setTimer(this.matchTime);

    if (!this.player.alive && this.state === 'playing') {
      this.ui.setRespawn(this.player.respawnTimer, this.player.lastDamager ? this.player.lastDamager.name : '');
    }

    if (this.scoreboardOpen) {
      this.scoreboardTimer -= dt;
      if (this.scoreboardTimer <= 0) {
        this.scoreboardTimer = 0.35;
        this.ui.showScoreboard(this.fighters, this.player);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Player actions
  // -------------------------------------------------------------------------
  switchWeaponInput(index) {
    const p = this.player;
    if (!p || !p.alive || this.state !== 'playing' || this.paused) return;
    if (index === p.weaponIndex) return;
    p.setWeapon(index);
    p.intent.block = false;
    this.ui.setWeapon(index);
  }

  useSkillInput(index) {
    const p = this.player;
    if (!p || !p.alive || this.state !== 'playing' || this.paused) return;
    if (p.skillCooldowns[index] > 0) return;
    const aim = this.cameraYaw + Math.PI;
    p.facing = aim;
    p.targetFacing = aim;
    if (p.useSkill(index, this)) {
      if (index === 0) {
        this.cameraKick = 5;
        this.effects.addShake(0.14);
      } else if (index === 1) {
        this.cameraKick = 1.2;
        this.effects.addShake(0.06);
      } else if (index === 2) {
        this.cameraKick = 2.2;
        this.effects.addShake(0.16);
      } else if (index === 3) {
        this.cameraKick = 3.4;
        this.effects.addShake(0.1);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Combat
  // -------------------------------------------------------------------------
  aimAssist(fighter) {
    if (!fighter.isPlayer) return;
    const aim = this.cameraYaw + Math.PI;
    const w = fighter.weapon;
    let best = null;
    let bestScore = Infinity;
    for (const target of this.fighters) {
      if (target === fighter || !target.alive) continue;
      const dx = target.position.x - fighter.position.x;
      const dz = target.position.z - fighter.position.z;
      const dist = Math.hypot(dx, dz);
      const range = w.type === 'ranged' ? Math.min(w.range, 22) : w.range + 0.9;
      if (dist > range) continue;
      const angleTo = Math.atan2(dx, dz);
      const diff = Math.abs(angleDelta(aim, angleTo));
      const maxDiff = w.type === 'ranged' ? 0.2 : 0.85;
      if (diff > maxDiff) continue;
      const score = diff * 4 + dist * 0.03;
      if (score < bestScore) {
        bestScore = score;
        best = target;
      }
    }

    if (!best) {
      fighter.facing = aim;
      fighter.targetFacing = aim;
      return;
    }

    let dx = best.position.x - fighter.position.x;
    let dz = best.position.z - fighter.position.z;
    if (w.type === 'ranged') {
      const dist = Math.hypot(dx, dz);
      const t = dist / w.projectileSpeed;
      dx += best.velocity.x * t * 0.55;
      dz += best.velocity.z * t * 0.55;
    }
    const angleTo = Math.atan2(dx, dz);
    fighter.facing = angleTo;
    fighter.targetFacing = angleTo;
  }

  meleeAttack(attacker, weapon) {
    const forward = attacker.getForward(new THREE.Vector3());
    const slashPos = attacker.position.clone();
    slashPos.x += forward.x * 0.45;
    slashPos.z += forward.z * 0.45;

    this.effects.spawnSlash(
      slashPos,
      attacker.facing,
      weapon.color,
      weapon.arc || Math.PI * 0.8,
      weapon.range,
      weapon.id === 'greatsword'
    );

    let hitCount = 0;
    for (const target of this.fighters) {
      if (target === attacker || !target.alive) continue;
      const dx = target.position.x - attacker.position.x;
      const dz = target.position.z - attacker.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > weapon.range + 0.7) continue;
      if (Math.abs(target.position.y - attacker.position.y) > 2.1) continue;
      const angleTo = Math.atan2(dx, dz);
      const tolerance = Math.atan2(0.62, Math.max(0.7, dist));
      if (Math.abs(angleDelta(attacker.facing, angleTo)) > weapon.arc / 2 + tolerance) continue;

      const hitPos = new THREE.Vector3(
        target.position.x - Math.sin(angleTo) * 0.35,
        target.position.y + 1.15,
        target.position.z - Math.cos(angleTo) * 0.35
      );
      const dealt = this.damage(target, weapon.damage, attacker, {
        type: 'melee',
        hitPos,
        color: weapon.color,
        heavy: weapon.id === 'greatsword',
      });
      if (dealt > 0) hitCount++;
    }

    if (attacker.isPlayer) {
      if (hitCount > 0) {
        this.effects.addShake(weapon.id === 'greatsword' ? 0.24 : 0.1);
      }
    } else if (this.player) {
      const d = attacker.position.distanceTo(this.player.position);
      if (d < 9 && hitCount > 0) this.effects.addShake(0.05);
    }
  }

  spawnProjectile(owner, options) {
    const projectile = this.effects.createProjectile({
      owner,
      position: options.position,
      direction: options.direction,
      speed: options.speed,
      damage: options.damage,
      radius: options.radius,
      color: options.color,
      aoeRadius: options.aoeRadius || 0,
      kind: options.kind || 'basic',
      life: options.life || 2.4,
    });
    this.projectiles.push(projectile);
  }

  launchSkillFireball(fighter) {
    if (!fighter.alive) return;
    const forward = fighter.getForward(new THREE.Vector3());
    const origin = fighter.position.clone();
    origin.y += 1.4;
    origin.addScaledVector(forward, 0.9);
    const tuning = SKILL_TUNING.fireball;
    this.spawnProjectile(fighter, {
      position: origin,
      direction: forward,
      speed: tuning.speed,
      damage: tuning.damage,
      radius: tuning.projectileRadius,
      color: FIREBALL_COLOR,
      aoeRadius: tuning.aoeRadius,
      kind: 'fireball',
      life: 3.0,
    });
    this.effects.spawnCastFlash(origin, FIREBALL_COLOR);
  }

  spinAttack(fighter) {
    const tuning = SKILL_TUNING.spin;
    this.effects.spawnSpin(fighter.position.clone(), SPIN_COLOR, tuning.radius);
    for (const target of this.fighters) {
      if (target === fighter || !target.alive) continue;
      const dx = target.position.x - fighter.position.x;
      const dz = target.position.z - fighter.position.z;
      if (dx * dx + dz * dz > (tuning.radius + 0.6) ** 2) continue;
      const hitPos = new THREE.Vector3(target.position.x, target.position.y + 1.15, target.position.z);
      this.damage(target, tuning.damage, fighter, {
        type: 'spin',
        hitPos,
        color: SPIN_COLOR,
        heavy: true,
        effect: false,
      });
    }
  }

  blink(fighter) {
    const start = fighter.position.clone();
    const forward = fighter.getForward(new THREE.Vector3());
    const target = start.clone().addScaledVector(forward, SKILL_TUNING.blink.distance);
    this.arena.resolveCollisions(target, 0.55);
    target.y = fighter.position.y;
    fighter.position.copy(target);
    fighter.velocity.x = 0;
    fighter.velocity.z = 0;
    this.effects.spawnTeleportStart(start.clone().setY(start.y + 1.1), BLINK_COLOR);
    this.effects.spawnTeleportEnd(target.clone().setY(target.y + 1.1), BLINK_COLOR);
    if (fighter.isPlayer) {
      this.cameraKick = 3.2;
      this.effects.addShake(0.1);
      this.effects.spawnBurst(fighter.position.clone().setY(1.0), BLINK_COLOR, {
        count: 18, speed: 2.5, size: 0.16, life: 0.5, gravity: -1.5, upward: 2.5,
      });
    }
  }

  damage(target, rawDamage, source, options = {}) {
    if (this.state !== 'playing' || !target.alive || target.invulnerable > 0) return 0;
    if (source === target) return 0;

    let damage = rawDamage;
    let blocked = false;
    if (target.blocking && source) {
      const toSource = Math.atan2(
        source.position.x - target.position.x,
        source.position.z - target.position.z
      );
      if (Math.abs(angleDelta(target.facing, toSource)) < 1.4) {
        blocked = true;
        damage *= 0.3;
      }
    }

    damage = Math.max(1, Math.round(damage));

    if (this.netMode && target.remote && source && source.isPlayer) {
      this.netMode.net.send('hit', {
        target: target.netId,
        dmg: damage,
        kind: options.type || 'melee',
      });
    }

    target.hp = Math.max(0, target.hp - damage);
    target.model.updateHealth(target.hp, target.maxHp);

    if (source) {
      source.damageDealt += damage;
      target.lastDamager = source;
    }

    const hitPos = options.hitPos || new THREE.Vector3(
      target.position.x,
      target.position.y + 1.2,
      target.position.z
    );
    const color = options.color || (source ? source.weapon.color : 0xffd7a0);
    const playerInvolved = (source && source.isPlayer) || target.isPlayer;

    if (blocked) {
      this.effects.spawnBlock(hitPos.clone(), 0x9fe8ff);
      this.effects.addDamageNumber(hitPos, `-${damage}`, 'blocked');
    } else {
      if (options.effect !== false) {
        this.effects.spawnImpact(hitPos.clone(), color, !!options.heavy);
      }
      if (playerInvolved || (this.player && this.player.position.distanceToSquared(target.position) < 18 * 18)) {
        const type = target.isPlayer ? 'incoming' : (source && source.isPlayer ? 'outgoing' : 'neutral');
        this.effects.addDamageNumber(hitPos, `-${damage}`, type);
      }
    }

    if (target.isPlayer) {
      this.ui.setHealth(target.hp, target.maxHp);
      this.ui.flashDamage(damage / target.maxHp);
      this.effects.addShake(0.16 + Math.min(0.4, damage / 100));
    }
    if (source && source.isPlayer) {
      this.ui.flashHitmarker(target.hp <= 0);
      this.effects.addShake(0.06);
    }

    if (target.hp <= 0) {
      if (target.remote) {
        // The owner decides when it dies; keep the puppet standing until then.
        target.hp = Math.max(1, target.hp);
      } else {
        this.kill(target, source);
      }
    }
    return damage;
  }

  kill(target, source) {
    if (this.netMode && target.isPlayer && target.netId != null) {
      this.netMode.net.send('dead', {
        victim: target.netId,
        killer: source && source.netId != null ? source.netId : -1,
      });
    }
    target.die();
    target.respawnTimer = SETTINGS.respawnDelay + rand(0, 0.5);

    const killerName = source ? source.name : '전장';
    if (source && source !== target) {
      source.kills += 1;
    }

    this.effects.spawnDeath(
      new THREE.Vector3(target.position.x, target.position.y + 1.1, target.position.z),
      target.look.glow
    );

    const playerInvolved = (source && source.isPlayer) || target.isPlayer;
    if (playerInvolved) {
      this.ui.addKillFeed(killerName, target.name, true);
    }

    if (target.isPlayer) {
      this.effects.addShake(0.7);
      this.ui.showRespawn(target.respawnTimer, killerName);
      this.ui.setCrosshairVisible(false);
    }

    if (source && source.isPlayer) {
      this.effects.addShake(0.28);
      this.ui.setStats(source.kills, source.deaths, source.score);
    }

    if (target.isPlayer) {
      this.ui.setStats(this.player.kills, this.player.deaths, this.player.score);
    }

    if (source && source.kills >= SETTINGS.killTarget) {
      if (source.isPlayer) {
        this.endMatch('player-target');
      } else {
        this.endMatch({ name: source.name });
      }
    }
  }
}
