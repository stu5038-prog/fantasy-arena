import * as THREE from 'three';
import { SETTINGS, TAU, rand } from './config.js';

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------
export function makeStoneTexture(repeatX = 4, repeatY = 4) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#5d574b';
  ctx.fillRect(0, 0, size, size);

  const tilesX = 4;
  const tilesY = 4;
  const tw = size / tilesX;
  const th = size / tilesY;

  for (let y = 0; y < tilesY; y++) {
    for (let x = 0; x < tilesX; x++) {
      const offset = (y % 2) * tw * 0.5;
      const px = ((x * tw + offset) % size);
      const shade = 92 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgb(${shade + 8},${shade},${shade - 12})`;
      ctx.fillRect(px + 3, y * th + 3, tw - 6, th - 6);
      if (px + tw > size) {
        ctx.fillRect(px - size + 3, y * th + 3, tw - 6, th - 6);
      }
      ctx.strokeStyle = 'rgba(30, 27, 22, 0.7)';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, y * th + 3, tw - 6, th - 6);

      // subtle bevels
      ctx.fillStyle = 'rgba(255, 244, 210, 0.07)';
      ctx.fillRect(px + 4, y * th + 4, tw - 8, 3);
      // cracks
      if (Math.random() < 0.55) {
        ctx.strokeStyle = 'rgba(35, 30, 24, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const sx = px + 10 + Math.random() * (tw - 20);
        const sy = y * th + 10 + Math.random() * (th - 20);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + rand(-24, 24), sy + rand(6, 30));
        ctx.lineTo(sx + rand(-34, 34), sy + rand(18, 48));
        ctx.stroke();
      }
    }
  }

  // grain speckles
  for (let i = 0; i < 2800; i++) {
    const alpha = Math.random() * 0.09;
    ctx.fillStyle = Math.random() > 0.5
      ? `rgba(255,255,240,${alpha})`
      : `rgba(10,10,10,${alpha})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, Math.random() * 2 - 1 + 1, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#0e1430');
  grad.addColorStop(0.28, '#29345f');
  grad.addColorStop(0.52, '#6e5d82');
  grad.addColorStop(0.68, '#c07f73');
  grad.addColorStop(0.8, '#eeb17b');
  grad.addColorStop(1, '#ffe3ad');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // stars in the upper sky
  for (let i = 0; i < 170; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height * 0.34;
    const a = Math.random() * 0.55;
    ctx.fillStyle = `rgba(220,230,255,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.random() * 1.4 + 0.25, 0, TAU);
    ctx.fill();
  }

  // sun / glow
  const sun = ctx.createRadialGradient(730, 245, 4, 730, 245, 150);
  sun.addColorStop(0, 'rgba(255,247,210,0.98)');
  sun.addColorStop(0.14, 'rgba(255,213,146,0.9)');
  sun.addColorStop(0.4, 'rgba(255,168,108,0.35)');
  sun.addColorStop(1, 'rgba(255,150,100,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // distant clouds
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * canvas.width;
    const y = 250 + Math.random() * 90;
    const w = rand(70, 260);
    const h = rand(4, 15);
    ctx.fillStyle = `rgba(255,225,210,${rand(0.035, 0.11)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, TAU);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRuneTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  ctx.strokeStyle = 'rgba(255, 205, 120, 0.85)';
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(255, 190, 90, 1)';
  ctx.shadowBlur = 12;

  ctx.beginPath();
  ctx.arc(cx, cy, 226, 0, TAU);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 208, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, TAU);
  ctx.stroke();

  // rune ticks
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const long = i % 4 === 0;
    const r1 = long ? 196 : 208;
    const r2 = 226;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }

  // geometric arcane pattern
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const a2 = ((i + 3) / 8) * TAU;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 88, cy + Math.sin(a) * 88);
    ctx.lineTo(cx + Math.cos(a2) * 200, cy + Math.sin(a2) * 200);
    ctx.stroke();
  }

  ctx.lineWidth = 4;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.12;
    const rr = 132;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 0);
    ctx.lineTo(-4, 11);
    ctx.moveTo(2, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#5a1620');
  grad.addColorStop(1, '#2a0a10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = '#c99d4a';
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 0, 16, 512);
  ctx.fillRect(240, 0, 16, 512);

  // emblem: stylized flame / crown
  ctx.strokeStyle = '#e7c66a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 205, 68, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(128, 135);
  ctx.quadraticCurveTo(178, 200, 128, 272);
  ctx.quadraticCurveTo(78, 200, 128, 135);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(128, 185);
  ctx.quadraticCurveTo(151, 222, 128, 248);
  ctx.quadraticCurveTo(107, 222, 128, 185);
  ctx.stroke();

  ctx.fillStyle = 'rgba(231,198,106,0.75)';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('FANTASY', 128, 340);
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('ARENA', 128, 368);

  ctx.fillStyle = '#c99d4a';
  ctx.beginPath();
  ctx.moveTo(20, 480);
  ctx.lineTo(128, 430);
  ctx.lineTo(236, 480);
  ctx.lineTo(128, 512);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2c3c2d';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    const g = 40 + Math.random() * 45;
    ctx.fillStyle = `rgba(${g * 0.7},${g},${g * 0.6},${Math.random() * 0.4})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, rand(1, 5), rand(1, 5));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Arena
// ---------------------------------------------------------------------------
export function createArena(scene) {
  const colliders = [];
  const projectileBlockers = [];
  const flames = [];
  const pointLights = [];

  const stoneTex = makeStoneTexture(5, 5);
  const wallTex = makeStoneTexture(3, 2);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.94,
    metalness: 0.02,
    color: 0xd8cdb8,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.9,
    metalness: 0.03,
    color: 0x9f9583,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3b3329,
    roughness: 0.65,
    metalness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc99d4a,
    roughness: 0.35,
    metalness: 0.8,
    emissive: 0x3a2605,
    emissiveIntensity: 0.5,
  });

  // --- sky -----------------------------------------------------------------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 20),
    new THREE.MeshBasicMaterial({
      map: makeSkyTexture(),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  scene.add(sky);

  // --- outer ground --------------------------------------------------------
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    new THREE.MeshStandardMaterial({
      map: makeGroundTexture(),
      roughness: 1,
      metalness: 0,
      color: 0x8a9c81,
    })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.95;
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  // --- arena floor ---------------------------------------------------------
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(30.4, 31.6, 1.8, 64),
    new THREE.MeshStandardMaterial({ color: 0x4b4339, roughness: 0.95 })
  );
  base.position.y = -0.95;
  base.receiveShadow = true;
  scene.add(base);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(30.2, 80),
    stoneMat
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.005;
  floor.receiveShadow = true;
  scene.add(floor);

  // inset metal rings
  [8.7, 17.4, 26.6].forEach((radius, i) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.13, 96),
      new THREE.MeshStandardMaterial({
        color: i === 1 ? 0x8f743e : 0x5d5242,
        roughness: 0.45,
        metalness: 0.7,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.018;
    scene.add(ring);
  });

  // central arcane seal
  const runeGroup = new THREE.Group();
  runeGroup.position.y = 0.025;
  const rune = new THREE.Mesh(
    new THREE.PlaneGeometry(12.6, 12.6),
    new THREE.MeshBasicMaterial({
      map: makeRuneTexture(),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  rune.rotation.x = -Math.PI / 2;
  runeGroup.add(rune);
  scene.add(runeGroup);

  // subtle glow disc at the centre
  const centreGlow = new THREE.Mesh(
    new THREE.CircleGeometry(5.7, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffbb66,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  centreGlow.rotation.x = -Math.PI / 2;
  centreGlow.position.y = 0.03;
  scene.add(centreGlow);

  // --- perimeter wall ------------------------------------------------------
  const wallRadius = 29.4;
  const segments = 28;
  const segWidth = 2 * Math.PI * wallRadius / segments + 0.18;
  const wallGeo = new THREE.BoxGeometry(segWidth, 3.4, 1.0);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    const wall = new THREE.Mesh(wallGeo, darkStoneMat);
    wall.position.set(Math.sin(a) * wallRadius, 1.7, Math.cos(a) * wallRadius);
    wall.rotation.y = a;
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(segWidth, 0.28, 1.35),
      trimMat
    );
    cap.position.set(Math.sin(a) * wallRadius, 3.5, Math.cos(a) * wallRadius);
    cap.rotation.y = a;
    cap.castShadow = true;
    scene.add(cap);

    if (i % 2 === 0) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.35), darkStoneMat);
      merlon.position.set(Math.sin(a) * wallRadius, 4.05, Math.cos(a) * wallRadius);
      merlon.rotation.y = a;
      merlon.castShadow = true;
      scene.add(merlon);
    }
    if (i % 7 === 0) {
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.2, 1.8), trimMat);
      buttress.position.set(Math.sin(a) * (wallRadius - 0.8), 1.7, Math.cos(a) * (wallRadius - 0.8));
      buttress.rotation.y = a;
      buttress.castShadow = true;
      scene.add(buttress);
    }
  }

  // banners on the inner wall
  const bannerTex = makeBannerTexture();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 4.0),
      new THREE.MeshStandardMaterial({
        map: bannerTex,
        side: THREE.DoubleSide,
        roughness: 0.9,
        metalness: 0,
      })
    );
    banner.position.set(Math.sin(a) * 28.72, 1.4, Math.cos(a) * 28.72);
    banner.rotation.y = a + Math.PI;
    banner.castShadow = true;
    scene.add(banner);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 4.4, 6),
      goldMat
    );
    pole.position.set(Math.sin(a) * 28.78, 3.6, Math.cos(a) * 28.78);
    pole.rotation.z = Math.PI / 2;
    pole.rotation.y = -a;
    scene.add(pole);
  }

  // --- pillars -------------------------------------------------------------
  const pillarGeo = new THREE.CylinderGeometry(0.68, 0.93, 5.7, 8);
  const pillarBaseGeo = new THREE.CylinderGeometry(1.35, 1.55, 0.55, 8);
  const pillarCapGeo = new THREE.BoxGeometry(1.8, 0.42, 1.8);
  const finialGeo = new THREE.ConeGeometry(0.55, 0.8, 4);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const x = Math.sin(a) * 22.7;
    const z = Math.cos(a) * 22.7;
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const baseMesh = new THREE.Mesh(pillarBaseGeo, trimMat);
    baseMesh.position.y = 0.275;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    const shaft = new THREE.Mesh(pillarGeo, darkStoneMat);
    shaft.position.y = 3.4;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const cap = new THREE.Mesh(pillarCapGeo, trimMat);
    cap.position.y = 6.4;
    cap.castShadow = true;
    group.add(cap);

    const finial = new THREE.Mesh(finialGeo, goldMat);
    finial.position.y = 7.0;
    finial.rotation.y = Math.PI / 4;
    finial.castShadow = true;
    group.add(finial);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.08, 6, 16), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.1;
    group.add(collar);

    scene.add(group);
    colliders.push({ x, z, r: 1.25 });
    projectileBlockers.push({ x, z, r: 1.1 });
  }

  // --- braziers ------------------------------------------------------------
  function addBrazier(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.3, 1.1, 6),
      trimMat
    );
    stand.position.y = 0.55;
    stand.castShadow = true;
    group.add(stand);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.32, 0.36, 8),
      goldMat
    );
    bowl.position.y = 1.2;
    bowl.castShadow = true;
    group.add(bowl);

    const coals = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 8),
      new THREE.MeshBasicMaterial({ color: 0xff8b32 })
    );
    coals.rotation.x = -Math.PI / 2;
    coals.position.y = 1.34;
    group.add(coals);

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffa63d,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.0, 7), flameMat);
    flame.position.y = 1.85;
    group.add(flame);

    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.65, 6),
      new THREE.MeshBasicMaterial({
        color: 0xfff2b0,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    innerFlame.position.y = 1.8;
    group.add(innerFlame);

    scene.add(group);

    const light = new THREE.PointLight(0xff9a45, 18, 12, 2);
    light.position.set(x, 2.2, z);
    scene.add(light);
    pointLights.push(light);

    flames.push({ mesh: flame, inner: innerFlame, seed: Math.random() * 10, light, base: 18 });
    colliders.push({ x, z, r: 0.62 });
    projectileBlockers.push({ x, z, r: 0.6 });
  }

  addBrazier(11.8, 11.8);
  addBrazier(-11.8, 11.8);
  addBrazier(11.8, -11.8);
  addBrazier(-11.8, -11.8);

  // --- trees ---------------------------------------------------------------
  function addTree(x, z, scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.scale.setScalar(scale);
    group.rotation.y = Math.random() * TAU;

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.42, 2.7, 7),
      new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 1 })
    );
    trunk.position.y = 1.35;
    trunk.castShadow = true;
    group.add(trunk);

    const leafMatA = new THREE.MeshStandardMaterial({ color: 0x274c3b, roughness: 0.9, flatShading: true });
    const leafMatB = new THREE.MeshStandardMaterial({ color: 0x33644a, roughness: 0.9, flatShading: true });
    const layers = [
      { y: 3.0, r: 1.7, h: 2.2, mat: leafMatA },
      { y: 4.25, r: 1.3, h: 1.9, mat: leafMatB },
      { y: 5.3, r: 0.9, h: 1.5, mat: leafMatA },
    ];
    for (const layer of layers) {
      const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(layer.r, layer.h, 7),
        layer.mat
      );
      leaves.position.y = layer.y;
      leaves.rotation.y = Math.random() * TAU;
      leaves.castShadow = true;
      group.add(leaves);
    }
    scene.add(group);
    colliders.push({ x, z, r: 0.62 * scale });
    projectileBlockers.push({ x, z, r: 0.55 * scale });
  }

  const treeSpots = [
    [-25.2, 3.2], [-18.2, -18.6], [5.4, -25.0], [24.2, 8.8], [16.8, 19.8], [-8.6, 24.2],
  ];
  for (let i = 0; i < treeSpots.length; i++) {
    addTree(treeSpots[i][0], treeSpots[i][1], 0.85 + (i % 3) * 0.12);
  }

  // --- rocks ---------------------------------------------------------------
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMats = [
    new THREE.MeshStandardMaterial({ color: 0x61594e, roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x4d4a43, roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x70655a, roughness: 1, flatShading: true }),
  ];
  const rockSpots = [
    [-27.0, 12.5, 1.1], [-13.2, 26.2, 0.8], [21.5, -19.5, 1.0], [27.1, -9.2, 0.7],
    [-24.5, -13.2, 0.9], [11.2, 26.4, 0.75], [-2.6, 27.2, 0.6], [18.2, 24.0, 0.55],
    [-21.2, 20.7, 0.65], [27.0, 2.4, 0.5],
  ];
  for (let i = 0; i < rockSpots.length; i++) {
    const [x, z, s] = rockSpots[i];
    const rock = new THREE.Mesh(rockGeo, rockMats[i % 3]);
    rock.position.set(x, s * 0.52, z);
    rock.scale.set(s, s * 0.8, s * 0.9);
    rock.rotation.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
    if (s > 0.65) {
      colliders.push({ x, z, r: s * 0.7 });
      projectileBlockers.push({ x, z, r: s * 0.65 });
    }
  }

  // small decorative rubble and tufts
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * TAU;
    const r = rand(4, 27);
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (Math.abs(x) < 3 && Math.abs(z) < 3) continue;
    const tuft = new THREE.Mesh(
      new THREE.ConeGeometry(rand(0.1, 0.24), rand(0.25, 0.55), 4),
      new THREE.MeshStandardMaterial({ color: 0x3f603f, roughness: 1, flatShading: true })
    );
    tuft.position.set(x, 0.18, z);
    tuft.rotation.z = rand(-0.2, 0.2);
    scene.add(tuft);
  }

  // --- distant mountains ---------------------------------------------------
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x43506b,
    roughness: 1,
    flatShading: true,
  });
  const mountainMat2 = new THREE.MeshStandardMaterial({
    color: 0x536078,
    roughness: 1,
    flatShading: true,
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + rand(-0.1, 0.1);
    const r = rand(66, 100);
    const h = rand(12, 30);
    const mountain = new THREE.Mesh(
      new THREE.ConeGeometry(rand(10, 22), h, 5),
      i % 2 ? mountainMat : mountainMat2
    );
    mountain.position.set(Math.sin(a) * r, h / 2 - 1.4, Math.cos(a) * r);
    mountain.rotation.y = Math.random() * TAU;
    scene.add(mountain);
  }

  // --- clouds --------------------------------------------------------------
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffdfc2,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    fog: false,
  });
  for (let i = 0; i < 9; i++) {
    const cloud = new THREE.Group();
    const a = Math.random() * TAU;
    const r = rand(24, 80);
    cloud.position.set(Math.sin(a) * r, rand(24, 44), Math.cos(a) * r);
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(rand(3, 6.5), 8, 6), cloudMat);
      puff.scale.y = 0.35;
      puff.position.set(rand(-5, 5), rand(-0.8, 0.8), rand(-2.5, 2.5));
      cloud.add(puff);
    }
    clouds.add(cloud);
  }
  scene.add(clouds);

  // --- floating motes ------------------------------------------------------
  const moteCount = 180;
  const motePositions = new Float32Array(moteCount * 3);
  const moteBases = [];
  for (let i = 0; i < moteCount; i++) {
    const a = Math.random() * TAU;
    const r = Math.sqrt(Math.random()) * 28;
    const y = rand(0.5, 7);
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;
    moteBases.push({ x, y, z, seed: Math.random() * TAU });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xffcf8a,
      size: 0.16,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(motes);

  // --- lighting ------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x5b4130, 1.15);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0x8f8ba8, 0.25);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffd7a3, 2.6);
  sun.position.set(26, 38, 18);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -36;
  sun.shadow.camera.right = 36;
  sun.shadow.camera.top = 36;
  sun.shadow.camera.bottom = -36;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  scene.add(sun.target);

  const rim = new THREE.DirectionalLight(0x8c9dff, 0.5);
  rim.position.set(-24, 16, -20);
  scene.add(rim);

  // --- fog ----------------------------------------------------------------
  scene.fog = new THREE.FogExp2(0x8b7d80, 0.0095);

  // --- public API ----------------------------------------------------------
  const dummy = new THREE.Vector3();

  function resolveCollisions(position, radius) {
    const maxR = SETTINGS.arenaRadius - radius;
    for (let pass = 0; pass < 2; pass++) {
      const dist = Math.hypot(position.x, position.z);
      if (dist > maxR) {
        const s = maxR / (dist || 1);
        position.x *= s;
        position.z *= s;
      }
      for (const c of colliders) {
        const dx = position.x - c.x;
        const dz = position.z - c.z;
        const min = c.r + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 0.0001;
          position.x = c.x + (dx / d) * min;
          position.z = c.z + (dz / d) * min;
        }
      }
    }
    const dist = Math.hypot(position.x, position.z);
    if (dist > maxR) {
      const s = maxR / (dist || 1);
      position.x *= s;
      position.z *= s;
    }
  }

  function isPointBlocked(x, z, radius = 0.35) {
    if (Math.hypot(x, z) > SETTINGS.arenaRadius - radius) return true;
    for (const c of colliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + radius) return true;
    }
    return false;
  }

  function blocksProjectile(x, z) {
    if (Math.hypot(x, z) > 29.0) return true;
    for (const c of projectileBlockers) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + 0.15) return true;
    }
    return false;
  }

  function findSpawn(taken = [], threats = [], minTakenDist = 3.2) {
    let best = null;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 55; attempt++) {
      const a = Math.random() * TAU;
      const r = rand(6.5, 25.2);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (isPointBlocked(x, z, 0.8)) continue;

      let takenDist = Infinity;
      for (const t of taken) {
        const d = Math.hypot(x - t.x, z - t.z);
        if (d < takenDist) takenDist = d;
      }
      if (taken.length && takenDist < minTakenDist) continue;

      let threatDist = 999;
      for (const t of threats) {
        const d = Math.hypot(x - t.x, z - t.z);
        if (d < threatDist) threatDist = d;
      }

      const score = threatDist + Math.min(takenDist, 12) * 0.27 + Math.random() * 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = new THREE.Vector3(x, 0, z);
      }
    }
    if (!best) {
      best = new THREE.Vector3(rand(-6, 6), 0, rand(8, 14));
    }
    return best;
  }

  function update(dt, elapsed) {
    for (const f of flames) {
      const flicker = Math.sin(elapsed * 11 + f.seed) * 0.5 + Math.sin(elapsed * 23 + f.seed * 2) * 0.25;
      f.mesh.scale.set(1 + flicker * 0.12, 0.85 + flicker * 0.28, 1 + flicker * 0.12);
      f.mesh.rotation.y = elapsed * 2.5 + f.seed;
      f.inner.scale.set(1 + flicker * 0.15, 0.9 + flicker * 0.35, 1);
      if (f.light) f.light.intensity = f.base + flicker * 5;
    }
    runeGroup.rotation.y = elapsed * 0.06;
    clouds.rotation.y = elapsed * 0.005;

    const pos = motes.geometry.attributes.position.array;
    for (let i = 0; i < moteBases.length; i++) {
      const b = moteBases[i];
      pos[i * 3] = b.x + Math.sin(elapsed * 0.32 + b.seed) * 0.9;
      pos[i * 3 + 1] = b.y + Math.sin(elapsed * 0.55 + b.seed * 1.7) * 0.55;
      pos[i * 3 + 2] = b.z + Math.cos(elapsed * 0.28 + b.seed) * 0.9;
    }
    motes.geometry.attributes.position.needsUpdate = true;
  }

  dummy.set(0, 0, 0);

  return {
    colliders,
    projectileBlockers,
    resolveCollisions,
    isPointBlocked,
    blocksProjectile,
    findSpawn,
    update,
    sun,
    sky,
  };
}
