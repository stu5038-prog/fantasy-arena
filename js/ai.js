import { angleDelta, rand, randInt, clamp } from './config.js';

// ---------------------------------------------------------------------------
// Bot controller: hunts, strafes, blocks, uses all four skills and retreats.
// ---------------------------------------------------------------------------
export class BotAI {
  constructor(fighter, game, index = 0) {
    this.f = fighter;
    this.game = game;
    this.index = index;
    this.target = null;
    this.thinkTimer = rand(0.25, 0.9);
    this.attackDelay = rand(0.25, 0.7);
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = rand(0.7, 2.0);
    this.retreatTimer = 0;
    this.retreatedThisLife = false;
    this.skillTimer = rand(1.0, 3.2);
    this.blockTimer = 0;
    this.weaponSwitchTimer = rand(13, 27);
    this.playerBias = Math.random() < 0.3 ? rand(0.25, 0.6) : rand(0, 0.16);
    this.reaction = rand(0.08, 0.26);
  }

  reset() {
    this.target = null;
    this.thinkTimer = rand(0.2, 0.6);
    this.attackDelay = rand(0.35, 0.8);
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = rand(0.7, 2.0);
    this.retreatTimer = 0;
    this.retreatedThisLife = false;
    this.skillTimer = rand(1.4, 3.4);
    this.blockTimer = 0;
    this.weaponSwitchTimer = rand(14, 28);
  }

  chooseTarget() {
    const f = this.f;
    let best = null;
    let bestScore = Infinity;
    for (const other of this.game.fighters) {
      if (other === f || !other.alive) continue;
      const d = Math.hypot(other.position.x - f.position.x, other.position.z - f.position.z);
      if (d > 32) continue;
      let score = d;
      if (other === f.lastDamager) score *= 0.7;
      if (other.isPlayer) score *= 1 - this.playerBias;
      if (other.invulnerable > 0) score += 5;
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    this.target = best;
    this.thinkTimer = rand(1.1, 2.3);
  }

  steer(x, z) {
    const f = this.f;
    let len = Math.hypot(x, z);
    if (len < 0.0001) return { x: 0, z: 0 };
    x /= len;
    z /= len;
    const probe = 1.55;
    if (!this.game.arena.isPointBlocked(f.position.x + x * probe, f.position.z + z * probe, 0.55)) {
      return { x, z };
    }
    for (const angle of [0.8, -0.8, 1.5, -1.5, 2.3, -2.3]) {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const nx = x * c - z * s;
      const nz = x * s + z * c;
      if (!this.game.arena.isPointBlocked(f.position.x + nx * probe, f.position.z + nz * probe, 0.55)) {
        return { x: nx, z: nz };
      }
    }
    const toCenter = Math.atan2(-f.position.x, -f.position.z);
    return { x: Math.sin(toCenter), z: Math.cos(toCenter) };
  }

  canUse(index) {
    return this.f.skillCooldowns[index] <= 0;
  }

  update(dt) {
    const f = this.f;
    if (!f.alive || !this.game.isPlaying()) return;

    f.intent.x = 0;
    f.intent.z = 0;
    f.intent.sprint = false;

    this.thinkTimer -= dt;
    this.skillTimer -= dt;
    this.weaponSwitchTimer -= dt;
    this.strafeTimer -= dt;

    if (this.strafeTimer <= 0) {
      this.strafeDir *= -1;
      this.strafeTimer = rand(0.8, 2.1);
    }

    if (this.thinkTimer <= 0 || !this.target || !this.target.alive) {
      this.chooseTarget();
    }
    const target = this.target;
    if (!target) {
      // Drift toward the middle if there is nobody to fight.
      const a = Math.atan2(-f.position.x, -f.position.z);
      f.intent.x = Math.sin(a) * 0.35;
      f.intent.z = Math.cos(a) * 0.35;
      f.targetFacing = a;
      this.updateWeaponSwitch(dt);
      return;
    }

    const dx = target.position.x - f.position.x;
    const dz = target.position.z - f.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const forwardX = dx / dist;
    const forwardZ = dz / dist;
    const sideX = -forwardZ * this.strafeDir;
    const sideZ = forwardX * this.strafeDir;

    let aimAngle = Math.atan2(dx, dz);
    const weapon = f.weapon;

    // Lead ranged shots a little.
    if (weapon.type === 'ranged' && dist > 3) {
      const t = dist / weapon.projectileSpeed;
      aimAngle = Math.atan2(
        dx + target.velocity.x * t * 0.6,
        dz + target.velocity.z * t * 0.6
      );
    }
    const facingDiff = Math.abs(angleDelta(f.facing, aimAngle));

    // --- retreat when badly hurt ------------------------------------------
    if (!this.retreatedThisLife && f.hp < f.maxHp * 0.3) {
      this.retreatedThisLife = true;
      this.retreatTimer = rand(2.2, 3.4);
      this.blockTimer = 0;
    }

    if (this.retreatTimer > 0) {
      this.retreatTimer -= dt;
      const away = Math.atan2(-dx, -dz);
      f.targetFacing = away;
      const steer = this.steer(-forwardX + sideX * 0.35, -forwardZ + sideZ * 0.35);
      f.intent.x = steer.x;
      f.intent.z = steer.z;
      f.intent.sprint = true;

      if (this.canUse(0) && dist < 10 && Math.random() < dt * 2.2) {
        f.facing = away;
        f.targetFacing = away;
        f.useSkill(0, this.game);
      } else if (this.canUse(3) && dist < 11 && Math.random() < dt * 1.4) {
        f.facing = away;
        f.targetFacing = away;
        f.useSkill(3, this.game);
      }
      this.updateWeaponSwitch(dt);
      return;
    }

    f.targetFacing = aimAngle;

    // --- movement ----------------------------------------------------------
    let mx = 0;
    let mz = 0;
    let sprint = false;

    if (weapon.type === 'ranged') {
      if (dist > 14) {
        mx = forwardX + sideX * 0.18;
        mz = forwardZ + sideZ * 0.18;
        sprint = dist > 17.5;
      } else if (dist < 6.5) {
        mx = -forwardX * 0.9 + sideX * 0.5;
        mz = -forwardZ * 0.9 + sideZ * 0.5;
        sprint = true;
      } else {
        mx = sideX * 0.9 + forwardX * 0.08;
        mz = sideZ * 0.9 + forwardZ * 0.08;
      }
    } else {
      if (dist > weapon.botRange + 0.8) {
        mx = forwardX + sideX * 0.22;
        mz = forwardZ + sideZ * 0.22;
        sprint = dist > weapon.botRange + 4;
      } else if (dist < weapon.botRange - 0.85) {
        mx = -forwardX * 0.55 + sideX * 0.55;
        mz = -forwardZ * 0.55 + sideZ * 0.55;
      } else {
        mx = sideX * 0.85 + forwardX * 0.2;
        mz = sideZ * 0.85 + forwardZ * 0.2;
      }
    }

    const steered = this.steer(mx, mz);
    f.intent.x = steered.x;
    f.intent.z = steered.z;
    f.intent.sprint = sprint;

    // --- blocking ----------------------------------------------------------
    if (this.blockTimer > 0) {
      this.blockTimer -= dt;
      f.intent.block = true;
    } else if (!f.blocking && target.attackAnim > 0 && target.alive) {
      const threatRange = target.weapon.type === 'ranged' ? 0 : 4.6;
      if (dist < threatRange && Math.random() < dt * 3.2) {
        this.blockTimer = rand(0.25, 0.55);
      }
    }

    // --- skills ------------------------------------------------------------
    if (this.skillTimer <= 0 && !f.blocking) {
      this.skillTimer = rand(0.55, 1.4);
      if (this.canUse(2) && dist < 3.3 && Math.random() < 0.8) {
        f.useSkill(2, this.game);
      } else if (this.canUse(1) && dist > 5.5 && dist < 18.5 && facingDiff < 0.35 && Math.random() < 0.55) {
        f.useSkill(1, this.game);
      } else if (this.canUse(0) && dist > 4.5 && dist < 12 && facingDiff < 0.35 && Math.random() < 0.4) {
        f.facing = aimAngle;
        f.targetFacing = aimAngle;
        f.useSkill(0, this.game);
      } else if (this.canUse(3) && dist > 9.5 && dist < 19 && facingDiff < 0.5 && Math.random() < 0.28) {
        f.useSkill(3, this.game);
      }
    }

    // --- basic attack ------------------------------------------------------
    const attackRange = weapon.type === 'ranged' ? 17.5 : weapon.range - 0.1;
    const neededFacing = weapon.type === 'ranged' ? 0.16 : 0.42;
    if (!f.blocking && dist <= attackRange && facingDiff <= neededFacing) {
      this.attackDelay -= dt;
      if (this.attackDelay <= 0 && this.attackTimer <= 0.001) {
        if (f.tryAttack(this.game)) {
          this.attackDelay = weapon.cooldown + rand(0.1, 0.32);
        } else {
          this.attackDelay = rand(0.08, 0.2);
        }
      }
    } else {
      this.attackDelay = Math.min(this.attackDelay, this.reaction);
    }

    this.updateWeaponSwitch(dt);
  }

  updateWeaponSwitch(dt) {
    if (this.weaponSwitchTimer > 0) return;
    const f = this.f;
    this.weaponSwitchTimer = rand(16, 30);
    // Keep the current weapon if a fight is very close; otherwise vary loadout.
    if (Math.random() < 0.6) {
      const next = (f.weaponIndex + randInt(1, 3)) % 4;
      f.setWeapon(next);
      this.attackDelay = rand(0.2, 0.45);
    }
  }
}
