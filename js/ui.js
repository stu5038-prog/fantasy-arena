import { WEAPONS, SKILLS, SETTINGS } from './config.js';

function el(id) {
  return document.getElementById(id);
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export class UI {
  constructor() {
    this.hud = el('hud');
    this.startScreen = el('start-screen');
    this.endScreen = el('end-screen');
    this.pauseScreen = el('pause-screen');
    this.scoreboard = el('scoreboard');
    this.respawnScreen = el('respawn-screen');
    this.healthFill = el('health-fill');
    this.healthPanel = el('health-panel');
    this.healthValue = el('health-value');
    this.weaponIcon = el('weapon-icon');
    this.weaponName = el('weapon-name');
    this.weaponType = el('weapon-type');
    this.weaponDesc = el('weapon-desc');
    this.skillBar = el('skill-bar');
    this.weaponHotbar = el('weapon-hotbar');
    this.killFeed = el('kill-feed');
    this.hitmarker = el('hitmarker');
    this.damageVignette = el('damage-vignette');
    this.blockIndicator = el('block-indicator');
    this.crosshair = el('crosshair');
    this.matchTimer = el('match-timer');
    this.aliveCount = el('alive-count');
    this.aliveWrap = el('alive-wrap');
    this.scoreValue = el('score-value');
    this.killValue = el('kill-value');
    this.deathValue = el('death-value');
    this.scoreboardBody = el('scoreboard-body');
    this.respawnCountdown = el('respawn-countdown');
    this.respawnInfo = el('respawn-info');
    this.toast = el('game-toast');
    this.endKicker = el('end-kicker');
    this.endTitle = el('end-title');
    this.endSubtitle = el('end-subtitle');
    this.endScore = el('end-score');
    this.endKills = el('end-kills');
    this.endDeaths = el('end-deaths');
    this.endRank = el('end-rank');
    this.endRanking = el('end-ranking');
    this.killTargetEl = el('kill-target');
    this.totalPlayersEl = el('total-players');
    if (this.killTargetEl) this.killTargetEl.textContent = SETTINGS.killTarget;
    if (this.totalPlayersEl) this.totalPlayersEl.textContent = SETTINGS.totalPlayers;

    this.skillEls = [];
    this.weaponEls = [];
    this.last = {
      hp: -1,
      maxHp: -1,
      kills: -1,
      deaths: -1,
      score: -1,
      alive: -1,
      timer: -1,
      weapon: -1,
      blocking: null,
      respawn: -1,
    };
    this.hitTimer = null;
    this.damageTimer = null;
    this.toastTimer = null;
    this.feedEntries = [];

    this.buildSkillBar();
    this.buildWeaponBar();
    this.setHealth(SETTINGS.maxHp, SETTINGS.maxHp);
    this.setWeapon(0);
    this.setStats(0, 0, 0);
  }

  buildSkillBar() {
    this.skillBar.innerHTML = '';
    for (let i = 0; i < SKILLS.length; i++) {
      const skill = SKILLS[i];
      const slot = document.createElement('div');
      slot.className = 'skill-slot';
      slot.dataset.skill = skill.id;
      slot.style.setProperty('--skill-color', skill.color);

      const key = document.createElement('div');
      key.className = 'skill-key';
      key.textContent = skill.key;

      const icon = document.createElement('div');
      icon.className = 'skill-icon';
      const glyph = document.createElement('span');
      glyph.className = 'skill-glyph';
      glyph.textContent = skill.icon;
      const mask = document.createElement('div');
      mask.className = 'skill-cd-mask';
      const cdText = document.createElement('span');
      cdText.className = 'skill-cd-text';
      icon.append(glyph, mask, cdText);

      const name = document.createElement('div');
      name.className = 'skill-name';
      name.textContent = skill.name;

      slot.append(key, icon, name);
      slot.title = `${skill.key} · ${skill.name} — ${skill.desc}`;
      this.skillBar.appendChild(slot);
      this.skillEls.push({ root: slot, mask, cdText, lastSeconds: -1 });
    }
  }

  buildWeaponBar() {
    this.weaponHotbar.innerHTML = '';
    for (let i = 0; i < WEAPONS.length; i++) {
      const weapon = WEAPONS[i];
      const slot = document.createElement('div');
      slot.className = 'weapon-slot';
      slot.style.setProperty('--weapon-color', `#${weapon.color.toString(16).padStart(6, '0')}`);
      slot.innerHTML = `
        <span class="weapon-key">${i + 1}</span>
        <span class="weapon-glyph">${weapon.icon}</span>
        <span class="weapon-label">${weapon.typeName}</span>
      `;
      slot.title = `${i + 1} · ${weapon.name} — ${weapon.desc}`;
      this.weaponHotbar.appendChild(slot);
      this.weaponEls.push(slot);
    }
  }

  showStart() {
    this.startScreen.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.endScreen.classList.add('hidden');
    this.pauseScreen.classList.add('hidden');
    this.scoreboard.classList.add('hidden');
    this.hideRespawn();
  }

  hideStart() {
    this.startScreen.classList.add('hidden');
  }

  showHUD() {
    this.hud.classList.remove('hidden');
  }

  hideHUD() {
    this.hud.classList.add('hidden');
  }

  setHealth(hp, maxHp) {
    const rounded = Math.max(0, Math.ceil(hp));
    if (rounded === this.last.hp && maxHp === this.last.maxHp) return;
    const decreased = this.last.hp >= 0 && rounded < this.last.hp;
    this.last.hp = rounded;
    this.last.maxHp = maxHp;
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    this.healthFill.style.width = `${ratio * 100}%`;
    this.healthValue.textContent = `${rounded} / ${maxHp}`;
    this.healthPanel.classList.toggle('is-low', ratio <= 0.3);
    if (decreased) {
      this.healthPanel.classList.remove('is-hit');
      // Force animation restart.
      void this.healthPanel.offsetWidth;
      this.healthPanel.classList.add('is-hit');
      clearTimeout(this.healthTimer);
      this.healthTimer = setTimeout(() => {
        this.healthPanel.classList.remove('is-hit');
      }, 260);
    }
  }

  setWeapon(index) {
    if (index === this.last.weapon) return;
    this.last.weapon = index;
    const w = WEAPONS[index];
    this.weaponIcon.textContent = w.icon;
    this.weaponName.textContent = w.name;
    this.weaponType.textContent = w.typeName;
    this.weaponDesc.textContent = w.desc;
    this.weaponEls.forEach((slot, i) => {
      slot.classList.toggle('is-active', i === index);
    });
  }

  setSkillCooldowns(cooldowns) {
    for (let i = 0; i < this.skillEls.length; i++) {
      const entry = this.skillEls[i];
      const cd = Math.max(0, cooldowns[i]);
      const seconds = Math.ceil(cd);
      const ratio = Math.min(1, cd / SKILLS[i].cooldown);
      entry.mask.style.transform = `scaleY(${ratio})`;
      if (seconds !== entry.lastSeconds) {
        entry.lastSeconds = seconds;
        entry.cdText.textContent = seconds > 0 ? String(seconds) : '';
        entry.root.classList.toggle('is-ready', seconds <= 0);
      }
    }
  }

  setStats(kills, deaths, score) {
    if (kills !== this.last.kills) {
      this.last.kills = kills;
      this.killValue.textContent = kills;
      this.killValue.classList.remove('pop');
      void this.killValue.offsetWidth;
      this.killValue.classList.add('pop');
    }
    if (deaths !== this.last.deaths) {
      this.last.deaths = deaths;
      this.deathValue.textContent = deaths;
    }
    if (score !== this.last.score) {
      this.last.score = score;
      this.scoreValue.textContent = score;
    }
  }

  setAlive(alive) {
    if (alive === this.last.alive) return;
    this.last.alive = alive;
    this.aliveCount.textContent = alive;
    this.aliveWrap.classList.toggle('is-danger', alive <= 3);
  }

  setTimer(seconds) {
    const whole = Math.max(0, Math.ceil(seconds));
    if (whole === this.last.timer) return;
    this.last.timer = whole;
    this.matchTimer.textContent = formatTime(whole);
    this.matchTimer.classList.toggle('is-urgent', whole <= 30);
  }

  setBlocking(blocking) {
    if (blocking === this.last.blocking) return;
    this.last.blocking = blocking;
    this.blockIndicator.classList.toggle('is-visible', blocking);
    this.crosshair.classList.toggle('is-blocking', blocking);
  }

  setCrosshairVisible(visible) {
    this.crosshair.classList.toggle('is-hidden', !visible);
  }

  flashHitmarker(kill = false) {
    this.hitmarker.classList.remove('is-active', 'is-kill');
    void this.hitmarker.offsetWidth;
    this.hitmarker.classList.add('is-active');
    if (kill) this.hitmarker.classList.add('is-kill');
    clearTimeout(this.hitTimer);
    this.hitTimer = setTimeout(() => {
      this.hitmarker.classList.remove('is-active', 'is-kill');
    }, 180);
  }

  flashDamage(strength = 1) {
    this.damageVignette.style.opacity = String(Math.min(1, 0.35 + strength * 0.4));
    this.damageVignette.classList.add('is-active');
    clearTimeout(this.damageTimer);
    this.damageTimer = setTimeout(() => {
      this.damageVignette.classList.remove('is-active');
      this.damageVignette.style.opacity = '0';
    }, 200);
  }

  addKillFeed(killer, victim, playerInvolved) {
    const entry = document.createElement('div');
    entry.className = 'kill-entry';
    if (playerInvolved) entry.classList.add('is-player');

    const k = document.createElement('span');
    k.className = 'kill-name killer';
    k.textContent = killer;
    if (killer === 'YOU') k.classList.add('is-you');

    const icon = document.createElement('span');
    icon.className = 'kill-icon';
    icon.textContent = '⚔';

    const v = document.createElement('span');
    v.className = 'kill-name victim';
    v.textContent = victim;
    if (victim === 'YOU') v.classList.add('is-you');

    entry.append(k, icon, v);
    this.killFeed.appendChild(entry);
    this.feedEntries.push(entry);
    while (this.feedEntries.length > 5) {
      const old = this.feedEntries.shift();
      old.remove();
    }
    setTimeout(() => {
      entry.classList.add('is-fading');
      setTimeout(() => {
        entry.remove();
        this.feedEntries = this.feedEntries.filter((e) => e !== entry);
      }, 450);
    }, 4200);
  }

  clearKillFeed() {
    this.killFeed.innerHTML = '';
    this.feedEntries = [];
  }

  showRespawn(seconds, killerName = '') {
    this.respawnScreen.classList.remove('hidden');
    this.last.respawn = -1;
    this.setRespawn(seconds, killerName);
  }

  setRespawn(seconds, killerName = '') {
    const whole = Math.max(0, Math.ceil(seconds));
    if (whole !== this.last.respawn) {
      this.last.respawn = whole;
      this.respawnCountdown.textContent = whole;
    }
    if (killerName) {
      this.respawnInfo.textContent = `${killerName}에게 쓰러졌습니다 · 전장으로 복귀합니다`;
    } else {
      this.respawnInfo.textContent = '전장으로 복귀합니다';
    }
  }

  hideRespawn() {
    this.respawnScreen.classList.add('hidden');
  }

  showScoreboard(fighters, player) {
    this.scoreboard.classList.remove('hidden');
    const sorted = [...fighters].sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      return b.damageDealt - a.damageDealt;
    });
    const body = this.scoreboardBody;
    body.innerHTML = '';
    const frag = document.createDocumentFragment();
    sorted.forEach((f, i) => {
      const tr = document.createElement('tr');
      if (f === player) tr.classList.add('is-player');
      if (!f.alive) tr.classList.add('is-dead');

      const rank = document.createElement('td');
      rank.className = 'cell-rank';
      rank.textContent = i + 1;

      const name = document.createElement('td');
      name.className = 'cell-name';
      const dot = document.createElement('span');
      dot.className = 'status-dot';
      dot.classList.toggle('is-alive', f.alive);
      const nameText = document.createElement('span');
      nameText.textContent = f.name;
      if (f.isPlayer) {
        const tag = document.createElement('em');
        tag.className = 'you-tag';
        tag.textContent = 'YOU';
        name.append(dot, nameText, tag);
      } else {
        name.append(dot, nameText);
      }

      const weapon = document.createElement('td');
      weapon.className = 'cell-weapon';
      weapon.textContent = WEAPONS[f.weaponIndex].icon;

      const kills = document.createElement('td');
      kills.textContent = f.kills;

      const deaths = document.createElement('td');
      deaths.textContent = f.deaths;

      const score = document.createElement('td');
      score.className = 'cell-score';
      score.textContent = f.score;

      tr.append(rank, name, weapon, kills, deaths, score);
      frag.appendChild(tr);
    });
    body.appendChild(frag);
  }

  hideScoreboard() {
    this.scoreboard.classList.add('hidden');
  }

  isScoreboardVisible() {
    return !this.scoreboard.classList.contains('hidden');
  }

  showPause(show) {
    this.pauseScreen.classList.toggle('hidden', !show);
  }

  showToast(text, duration = 2600) {
    this.toast.textContent = text;
    this.toast.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast.classList.remove('is-visible');
    }, duration);
  }

  showEnd({ victory, rank, kills, deaths, score, top, reasonText }) {
    this.endKicker.textContent = victory ? 'MATCH VICTORY' : 'MATCH COMPLETE';
    this.endTitle.textContent = victory ? 'VICTORY' : 'DEFEAT';
    this.endTitle.classList.toggle('is-victory', victory);
    this.endTitle.classList.toggle('is-defeat', !victory);
    this.endSubtitle.textContent = reasonText;
    this.endScore.textContent = score;
    this.endKills.textContent = kills;
    this.endDeaths.textContent = deaths;
    this.endRank.textContent = rank;

    this.endRanking.innerHTML = '';
    top.forEach((entry, i) => {
      const li = document.createElement('li');
      if (entry.isPlayer) li.classList.add('is-player');
      const place = document.createElement('span');
      place.className = 'rank-place';
      place.textContent = i + 1;
      const name = document.createElement('span');
      name.className = 'rank-name';
      name.textContent = entry.name;
      const stats = document.createElement('span');
      stats.className = 'rank-stats';
      stats.textContent = `${entry.kills} 킬 · ${entry.deaths} 데스`;
      li.append(place, name, stats);
      this.endRanking.appendChild(li);
    });

    this.endScreen.classList.remove('hidden');
    this.hideHUD();
    this.hideScoreboard();
    this.hideRespawn();
  }

  hideEnd() {
    this.endScreen.classList.add('hidden');
  }

  resetForMatch() {
    this.last.hp = -1;
    this.last.maxHp = -1;
    this.last.kills = -1;
    this.last.deaths = -1;
    this.last.score = -1;
    this.last.timer = -1;
    this.last.weapon = -1;
    this.last.alive = -1;
    this.last.blocking = null;
    this.last.respawn = -1;
    this.setHealth(SETTINGS.maxHp, SETTINGS.maxHp);
    this.setStats(0, 0, 0);
    this.setTimer(SETTINGS.matchDuration);
    this.setAlive(SETTINGS.totalPlayers);
    this.setWeapon(0);
    this.setSkillCooldowns([0, 0, 0, 0]);
    this.clearKillFeed();
    this.hideRespawn();
    this.hideScoreboard();
    this.showPause(false);
    this.hideEnd();
    this.showHUD();
    this.setBlocking(false);
    this.crosshair.classList.remove('is-hidden');
    this.damageVignette.classList.remove('is-active');
    this.damageVignette.style.opacity = '0';
  }
}
