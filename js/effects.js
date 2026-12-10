import * as THREE from 'three';
import { TAU, rand } from './config.js';

// ---------------------------------------------------------------------------
// Shared soft-glow sprite texture
// ---------------------------------------------------------------------------
let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

const PARTICLE_MAX = 900;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.trauma = 0;
    this.cursor = 0;
    this.transients = [];
    this.damageNumbers = [];
    this.damageLayer = document.getElementById('damage-numbers');

    const positions = new Float32Array(PARTICLE_MAX * 3);
    const colors = new Float32Array(PARTICLE_MAX * 3);
    const sizes = new Float32Array(PARTICLE_MAX);
    const alphas = new Float32Array(PARTICLE_MAX);
    for (let i = 0; i < PARTICLE_MAX; i++) {
      positions[i * 3 + 1] = -100;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1).setUsage(THREE.DynamicDrawUsage));

    this.particleMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */`
        uniform float uPixelRatio;
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (320.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */`
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.02, d);
          gl_FragColor = vec4(vColor, a * vAlpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    this.points = new THREE.Points(this.geometry, this.particleMaterial);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);

    this.particles = [];
    for (let i = 0; i < PARTICLE_MAX; i++) {
      this.particles.push({
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        size: 0.2,
        baseSize: 0.2,
        color: new THREE.Color(0xffffff),
        gravity: 0,
        drag: 0.98,
        grow: 0,
      });
    }

    this.tmpVec = new THREE.Vector3();
    this.tmpColor = new THREE.Color();
  }

  resize(pixelRatio) {
    this.particleMaterial.uniforms.uPixelRatio.value = Math.min(pixelRatio, 2);
  }

  // -------------------------------------------------------------------------
  // Particle helpers
  // -------------------------------------------------------------------------
  spawnParticle(pos, color, options = {}) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % PARTICLE_MAX;

    const {
      life = 0.5,
      size = 0.18,
      velocity = null,
      speed = 0,
      upward = 0,
      gravity = 0,
      drag = 0.98,
      grow = 0,
      spread = 1,
    } = options;

    p.life = life;
    p.maxLife = life;
    p.pos.copy(pos);
    if (velocity) {
      p.vel.copy(velocity);
    } else {
      p.vel.set(
        rand(-1, 1) * speed * spread,
        rand(-0.4, 1) * speed * 0.6 + upward,
        rand(-1, 1) * speed * spread
      );
    }
    p.size = size;
    p.baseSize = size;
    p.gravity = gravity;
    p.drag = drag;
    p.grow = grow;
    p.color.setHex(color);
    return p;
  }

  spawnBurst(pos, color, opts = {}) {
    const {
      count = 14,
      speed = 5,
      size = 0.2,
      life = 0.5,
      gravity = 6,
      upward = 1.6,
      spread = 1,
      grow = 0,
    } = opts;
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * TAU;
      const y = rand(-0.25, 1);
      const horiz = Math.sqrt(Math.max(0, 1 - y * y));
      const dir = this.tmpVec.set(
        Math.cos(theta) * horiz,
        y,
        Math.sin(theta) * horiz
      );
      const sp = speed * rand(0.35, 1.1);
      this.spawnParticle(pos, color, {
        life: life * rand(0.6, 1.3),
        size: size * rand(0.6, 1.4),
        velocity: dir.clone().multiplyScalar(sp).add(new THREE.Vector3(0, upward * rand(0.2, 1), 0)),
        gravity,
        drag: 0.97,
        spread,
        grow,
      });
    }
  }

  spawnTrail(pos, color, count = 1, size = 0.13, life = 0.32, speed = 0.7) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(pos, color, {
        life: life * rand(0.7, 1.2),
        size: size * rand(0.7, 1.3),
        speed: speed,
        upward: rand(0.1, 1.2),
        gravity: -0.4,
        drag: 0.94,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Transient meshes
  // -------------------------------------------------------------------------
  addTransient(mesh, life, onUpdate) {
    mesh.renderOrder = 6;
    this.scene.add(mesh);
    this.transients.push({ mesh, life, t: 0, onUpdate });
  }

  spawnSlash(pos, facing, color, arc, range, heavy = false) {
    const group = new THREE.Group();
    group.position.copy(pos);
    group.position.y = 1.12;
    group.rotation.y = facing;

    const geo = new THREE.RingGeometry(0.55, range, 32, 1, -Math.PI / 2 - arc / 2, arc);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    group.add(mesh);

    if (heavy) {
      const inner = new THREE.Mesh(
        new THREE.RingGeometry(0.3, range * 0.82, 32, 1, -Math.PI / 2 - arc / 2, arc),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.35,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.03;
      group.add(inner);
    }

    const duration = heavy ? 0.34 : 0.22;
    const startRot = facing - (heavy ? 0.5 : 0.32);
    const sweep = heavy ? 1.0 : 0.64;
    group.rotation.y = startRot;

    this.addTransient(group, duration, (k, obj) => {
      obj.rotation.y = startRot + sweep * Math.min(1, k * 1.2);
      const s = 0.62 + Math.min(1, k * 2.4) * 0.45;
      obj.scale.setScalar(s);
      obj.children.forEach((c) => {
        c.material.opacity = (1 - k) * (c === mesh ? 0.9 : 0.35);
      });
    });
  }

  spawnPulse(pos, color, radius, duration = 0.4, thickness = 0.06) {
    const geo = new THREE.TorusGeometry(1, thickness, 6, 48);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(pos);
    ring.position.y = Math.max(0.08, pos.y);
    this.addTransient(ring, duration, (k, obj) => {
      obj.scale.setScalar(radius * (0.35 + k * 0.9));
      obj.material.opacity = (1 - k) * 0.85;
      obj.position.y += 0.006;
    });
  }

  spawnSpin(pos, color, radius) {
    const group = new THREE.Group();
    const geo = new THREE.TorusGeometry(radius * 0.82, 0.1, 8, 64);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.02;
    group.add(ring);

    const second = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.8, 0.035, 6, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    second.rotation.x = Math.PI / 2;
    second.position.y = 0.3;
    group.add(second);

    group.position.copy(pos);
    this.addTransient(group, 0.42, (k, obj) => {
      obj.scale.setScalar(0.55 + k * 0.7);
      obj.rotation.y = k * 7;
      ring.material.opacity = (1 - k) * 0.9;
      second.material.opacity = (1 - k) * 0.5;
    });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      const p = new THREE.Vector3(
        pos.x + Math.cos(a) * radius * 0.5,
        pos.y + rand(0.2, 1.7),
        pos.z + Math.sin(a) * radius * 0.5
      );
      this.spawnParticle(p, color, {
        life: rand(0.28, 0.5),
        size: rand(0.1, 0.24),
        velocity: new THREE.Vector3(Math.cos(a) * rand(3, 8), rand(0.5, 2.4), Math.sin(a) * rand(3, 8)),
        drag: 0.95,
      });
    }
  }

  spawnCastFlash(pos, color) {
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 12, 10),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    flash.position.copy(pos);
    this.addTransient(flash, 0.28, (k, obj) => {
      obj.scale.setScalar(1 + k * 5);
      obj.material.opacity = (1 - k) * 0.8;
    });
    this.spawnBurst(pos, color, { count: 10, speed: 3.5, size: 0.14, life: 0.35, gravity: -1 });
  }

  spawnImpact(pos, color, heavy = false) {
    this.spawnBurst(pos, color, {
      count: heavy ? 26 : 12,
      speed: heavy ? 8 : 5,
      size: heavy ? 0.24 : 0.16,
      life: heavy ? 0.65 : 0.4,
      gravity: heavy ? 9 : 5,
      upward: 2.2,
    });
    this.spawnBurst(pos, 0xffffff, {
      count: heavy ? 10 : 5,
      speed: heavy ? 7 : 4,
      size: 0.14,
      life: 0.26,
      gravity: 3,
    });
    if (heavy) this.spawnPulse(pos, color, 1.7, 0.32, 0.05);
  }

  spawnExplosion(pos, color, radius) {
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    flash.position.copy(pos);
    this.addTransient(flash, 0.42, (k, obj) => {
      obj.scale.setScalar(radius * (0.25 + k * 1.15));
      obj.material.opacity = (1 - k) * 0.6;
    });

    this.spawnPulse(pos, color, radius * 1.5, 0.5, 0.1);
    this.spawnPulse(pos, 0xffe4a3, radius * 0.9, 0.34, 0.05);
    this.spawnBurst(pos, color, {
      count: 46,
      speed: 13,
      size: 0.3,
      life: 0.9,
      gravity: 4,
      upward: 3,
      grow: 0.4,
    });
    this.spawnBurst(pos, 0xffefc2, {
      count: 18,
      speed: 7,
      size: 0.2,
      life: 0.5,
      gravity: 1,
      upward: 2,
    });
  }

  spawnTeleportStart(pos, color) {
    this.spawnBurst(pos, color, { count: 26, speed: 5.5, size: 0.22, life: 0.55, gravity: -2, upward: 1.5 });
    this.spawnPulse(pos, color, 1.6, 0.36, 0.05);
  }

  spawnTeleportEnd(pos, color) {
    this.spawnBurst(pos, color, { count: 32, speed: 4, size: 0.2, life: 0.6, gravity: -1.6, upward: 3 });
    this.spawnPulse(pos, color, 2.0, 0.4, 0.06);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.3, 3, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    pillar.position.copy(pos);
    pillar.position.y = 1.5;
    this.addTransient(pillar, 0.45, (k, obj) => {
      obj.material.opacity = (1 - k) * 0.3;
      obj.scale.set(1 + k * 0.6, 1 + k * 0.5, 1 + k * 0.6);
    });
  }

  spawnDashTrail(pos, color, facing) {
    const dir = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
    for (let i = 0; i < 3; i++) {
      const p = pos.clone();
      p.x += rand(-0.35, 0.35);
      p.y += rand(0.2, 1.8);
      p.z += rand(-0.35, 0.35);
      this.spawnParticle(p, color, {
        life: rand(0.18, 0.35),
        size: rand(0.14, 0.3),
        velocity: dir.clone().multiplyScalar(rand(-3, -1)),
        gravity: -0.5,
        drag: 0.95,
      });
    }
  }

  spawnDeath(pos, color) {
    this.spawnBurst(pos, color, { count: 34, speed: 8, size: 0.25, life: 0.9, gravity: 4, upward: 3 });
    this.spawnBurst(pos, 0xffdda0, { count: 12, speed: 4, size: 0.18, life: 0.7, gravity: -1, upward: 4 });
    this.spawnPulse(pos, color, 2.3, 0.55, 0.06);
  }

  spawnRespawn(pos, color) {
    this.spawnPulse(pos, color, 2.4, 0.55, 0.07);
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 1.35, 4.5, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    column.position.copy(pos);
    column.position.y = 2.2;
    this.addTransient(column, 0.8, (k, obj) => {
      obj.material.opacity = (1 - k) * 0.42;
      obj.rotation.y = k * 4;
      obj.scale.set(1 - k * 0.3, 1 + k * 0.2, 1 - k * 0.3);
    });
    this.spawnBurst(pos.clone().setY(1.2), color, {
      count: 30,
      speed: 3.5,
      size: 0.2,
      life: 0.9,
      gravity: -3,
      upward: 3.5,
    });
  }

  spawnBlock(pos, color) {
    this.spawnBurst(pos, color, { count: 14, speed: 5, size: 0.14, life: 0.3, gravity: 2, upward: 1 });
    this.spawnPulse(pos.clone().setY(1.2), color, 1.1, 0.25, 0.04);
  }

  // -------------------------------------------------------------------------
  // Projectiles
  // -------------------------------------------------------------------------
  createProjectile({ owner, position, direction, speed, damage, radius = 0.32, color, aoeRadius = 0, kind = 'basic', life = 2.4 }) {
    const group = new THREE.Group();
    group.position.copy(position);

    const coreColor = kind === 'fireball' ? 0xffe0a3 : 0xf4e7ff;
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 14, 10),
      new THREE.MeshBasicMaterial({ color: coreColor, toneMapped: false })
    );
    group.add(core);

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.7, 14, 10),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    group.add(shell);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(),
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));
    halo.scale.setScalar(radius * 8);
    group.add(halo);

    if (kind === 'fireball') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 2.2, radius * 0.22, 6, 20),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      );
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      group.userData.ring = ring;
    }

    this.scene.add(group);

    return {
      group,
      owner,
      direction: direction.clone().normalize(),
      speed,
      damage,
      radius,
      aoeRadius,
      color,
      kind,
      life,
      maxLife: life,
      trailTimer: 0,
      age: 0,
      shell,
      halo,
      core,
      dead: false,
    };
  }

  updateProjectileVisual(projectile, dt) {
    const p = projectile;
    p.age += dt;
    p.life -= dt;
    p.group.position.addScaledVector(p.direction, p.speed * dt);
    p.trailTimer -= dt;
    if (p.trailTimer <= 0) {
      p.trailTimer = 0.024;
      const pos = p.group.position;
      this.spawnParticle(
        new THREE.Vector3(pos.x + rand(-0.1, 0.1), pos.y + rand(-0.1, 0.1), pos.z + rand(-0.1, 0.1)),
        p.color,
        {
          life: rand(0.2, 0.42),
          size: rand(0.1, 0.24),
          velocity: new THREE.Vector3(rand(-0.5, 0.5), rand(0.2, 1.2), rand(-0.5, 0.5)),
          gravity: -1,
          drag: 0.93,
        }
      );
    }
    p.shell.scale.setScalar(1 + Math.sin(p.age * 22) * 0.12);
    p.halo.material.opacity = 0.75 + Math.sin(p.age * 18) * 0.15;
    if (p.group.userData.ring) p.group.userData.ring.rotation.z += dt * 8;
  }

  disposeProjectile(projectile) {
    this.scene.remove(projectile.group);
    projectile.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        obj.material.dispose();
      }
    });
  }

  // -------------------------------------------------------------------------
  // Floating combat numbers
  // -------------------------------------------------------------------------
  addDamageNumber(pos, text, type = 'outgoing') {
    if (!this.damageLayer) return;
    while (this.damageLayer.childElementCount > 24) {
      this.damageLayer.firstElementChild.remove();
    }
    const el = document.createElement('span');
    el.className = `damage-number damage-number--${type}`;
    el.textContent = text;
    this.damageLayer.appendChild(el);
    this.damageNumbers.push({
      el,
      pos: pos.clone().add(new THREE.Vector3(rand(-0.35, 0.35), rand(0, 0.3), rand(-0.35, 0.35))),
      life: type === 'blocked' ? 0.7 : 0.95,
      maxLife: type === 'blocked' ? 0.7 : 0.95,
      drift: rand(-18, 18),
    });
  }

  clearDamageNumbers() {
    for (const n of this.damageNumbers) n.el.remove();
    this.damageNumbers.length = 0;
    if (this.damageLayer) this.damageLayer.innerHTML = '';
  }

  // -------------------------------------------------------------------------
  // Frame update
  // -------------------------------------------------------------------------
  addShake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  getShake() {
    return this.trauma * this.trauma;
  }

  update(dt, camera) {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.8);

    // particles
    const posAttr = this.geometry.attributes.position;
    const colAttr = this.geometry.attributes.aColor;
    const sizeAttr = this.geometry.attributes.aSize;
    const alphaAttr = this.geometry.attributes.aAlpha;

    for (let i = 0; i < PARTICLE_MAX; i++) {
      const p = this.particles[i];
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          alphaAttr.array[i] = 0;
          posAttr.array[i * 3 + 1] = -100;
          continue;
        }
        p.vel.y -= p.gravity * dt;
        p.vel.multiplyScalar(Math.pow(p.drag, dt * 60));
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y < 0.05) {
          p.pos.y = 0.05;
          p.vel.y *= -0.25;
          p.vel.x *= 0.7;
          p.vel.z *= 0.7;
        }
        const k = p.life / p.maxLife;
        p.size = p.baseSize * (1 + (1 - k) * p.grow);
        posAttr.array[i * 3] = p.pos.x;
        posAttr.array[i * 3 + 1] = p.pos.y;
        posAttr.array[i * 3 + 2] = p.pos.z;
        colAttr.array[i * 3] = p.color.r;
        colAttr.array[i * 3 + 1] = p.color.g;
        colAttr.array[i * 3 + 2] = p.color.b;
        sizeAttr.array[i] = p.size;
        alphaAttr.array[i] = Math.min(1, k * 1.5) * 0.95;
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;

    // transient meshes
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const t = this.transients[i];
      t.t += dt;
      const k = Math.min(1, t.t / t.life);
      if (t.onUpdate) t.onUpdate(k, t.mesh, dt);
      if (t.t >= t.life) {
        this.scene.remove(t.mesh);
        t.mesh.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) obj.material.dispose();
        });
        this.transients.splice(i, 1);
      }
    }

    // damage numbers
    if (camera && this.damageNumbers.length) {
      const width = window.innerWidth;
      const height = window.innerHeight;
      this.tmpVec.set(0, 0, 0);
      for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
        const n = this.damageNumbers[i];
        n.life -= dt;
        if (n.life <= 0) {
          n.el.remove();
          this.damageNumbers.splice(i, 1);
          continue;
        }
        const k = 1 - n.life / n.maxLife;
        this.tmpVec.copy(n.pos);
        this.tmpVec.y += k * 1.15;
        this.tmpVec.project(camera);
        const behind = this.tmpVec.z > 1;
        if (behind) {
          n.el.style.opacity = '0';
          continue;
        }
        const x = (this.tmpVec.x * 0.5 + 0.5) * width + n.drift * k;
        const y = (-this.tmpVec.y * 0.5 + 0.5) * height;
        const scale = 0.85 + Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) * 0.35;
        n.el.style.opacity = String(Math.min(1, (1 - k) * 4));
        n.el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})`;
      }
    }
  }

  reset() {
    for (const t of this.transients) {
      this.scene.remove(t.mesh);
      t.mesh.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    this.transients.length = 0;
    this.clearDamageNumbers();
    for (let i = 0; i < PARTICLE_MAX; i++) {
      this.particles[i].life = 0;
      this.geometry.attributes.aAlpha.array[i] = 0;
      this.geometry.attributes.position.array[i * 3 + 1] = -100;
    }
    this.geometry.attributes.aAlpha.needsUpdate = true;
    this.geometry.attributes.position.needsUpdate = true;
    this.trauma = 0;
  }
}

export { getGlowTexture };
