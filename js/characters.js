import * as THREE from 'three';
import {
  WEAPONS, SKILLS, SKILL_TUNING, SETTINGS,
  damp, dampAngle, clamp,
} from './config.js';

// ---------------------------------------------------------------------------
// Small mesh helpers
// ---------------------------------------------------------------------------
function mat(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.62,
    metalness: 0.15,
    flatShading: true,
    ...options,
  });
}

function addMesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexCss(value) {
  return `#${value.toString(16).padStart(6, '0')}`;
}

let blobTexture = null;
function getBlobTexture() {
  if (blobTexture) return blobTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  blobTexture = new THREE.CanvasTexture(canvas);
  return blobTexture;
}

// ---------------------------------------------------------------------------
// Character model
// ---------------------------------------------------------------------------
export class CharacterModel {
  constructor({ look, isPlayer, name, variant = 0 }) {
    this.look = look;
    this.isPlayer = isPlayer;
    this.variant = variant;
    this.time = 0;
    this.walkPhase = Math.random() * 10;
    this.deadBlend = 0;
    this.dead = false;
    this.name = name;
    this.weaponIndex = 0;

    this.group = new THREE.Group();
    this.visual = new THREE.Group();
    this.group.add(this.visual);

    const armorMat = mat(look.armor, { roughness: 0.48, metalness: 0.3 });
    const clothMat = mat(look.cloth, { roughness: 0.95, metalness: 0 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: look.trim,
      roughness: 0.32,
      metalness: 0.82,
      flatShading: true,
    });
    const skinMat = mat(look.skin, { roughness: 0.8, metalness: 0 });
    const leatherMat = mat(0x32271f, { roughness: 0.94, metalness: 0.05 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xcfd8e6,
      roughness: 0.25,
      metalness: 0.9,
      flatShading: true,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x59606d,
      roughness: 0.4,
      metalness: 0.8,
      flatShading: true,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: look.glow,
      emissive: look.glow,
      emissiveIntensity: 1.8,
      roughness: 0.3,
      metalness: 0.2,
    });
    this.glowMat = glowMat;
    this.materials = [armorMat, clothMat, trimMat, skinMat, leatherMat, steelMat, darkSteelMat, glowMat];

    // --- legs --------------------------------------------------------------
    const legGeo = new THREE.BoxGeometry(0.21, 0.52, 0.24);
    const shinGeo = new THREE.BoxGeometry(0.17, 0.36, 0.2);
    const bootGeo = new THREE.BoxGeometry(0.24, 0.17, 0.36);

    this.legL = new THREE.Group();
    this.legL.position.set(-0.17, 0.9, 0);
    this.visual.add(this.legL);
    addMesh(this.legL, legGeo, clothMat, 0, -0.25, 0);
    addMesh(this.legL, shinGeo, leatherMat, 0, -0.63, 0.01);
    addMesh(this.legL, bootGeo, leatherMat, 0, -0.84, 0.06);
    addMesh(this.legL, new THREE.BoxGeometry(0.21, 0.08, 0.22), trimMat, 0, -0.54, 0.02);

    this.legR = new THREE.Group();
    this.legR.position.set(0.17, 0.9, 0);
    this.visual.add(this.legR);
    addMesh(this.legR, legGeo, clothMat, 0, -0.25, 0);
    addMesh(this.legR, shinGeo, leatherMat, 0, -0.63, 0.01);
    addMesh(this.legR, bootGeo, leatherMat, 0, -0.84, 0.06);
    addMesh(this.legR, new THREE.BoxGeometry(0.21, 0.08, 0.22), trimMat, 0, -0.54, 0.02);

    // --- upper body --------------------------------------------------------
    this.upper = new THREE.Group();
    this.visual.add(this.upper);

    addMesh(this.upper, new THREE.BoxGeometry(0.56, 0.25, 0.36), leatherMat, 0, 0.92, 0);
    addMesh(this.upper, new THREE.BoxGeometry(0.6, 0.1, 0.4), trimMat, 0, 1.02, 0);

    // tabard / skirt panels
    const tabardMat = mat(look.cloth, { side: THREE.DoubleSide });
    const frontTabard = addMesh(this.upper, new THREE.PlaneGeometry(0.34, 0.5), tabardMat, 0, 0.77, 0.2);
    frontTabard.material.side = THREE.DoubleSide;
    frontTabard.castShadow = false;
    const backTabard = addMesh(this.upper, new THREE.PlaneGeometry(0.36, 0.48), tabardMat, 0, 0.77, -0.2);
    backTabard.material.side = THREE.DoubleSide;
    backTabard.castShadow = false;
    addMesh(this.upper, new THREE.PlaneGeometry(0.12, 0.42), trimMat, 0, 0.77, 0.205).castShadow = false;

    const torso = addMesh(
      this.upper,
      new THREE.CylinderGeometry(0.29, 0.24, 0.66, 6),
      armorMat,
      0, 1.36, 0
    );
    torso.scale.z = 0.82;

    const chestPlate = addMesh(
      this.upper,
      new THREE.BoxGeometry(0.5, 0.38, 0.12),
      armorMat,
      0, 1.43, 0.19
    );
    chestPlate.rotation.x = -0.06;
    const chestTrim = addMesh(
      this.upper,
      new THREE.BoxGeometry(0.34, 0.05, 0.03),
      trimMat,
      0, 1.56, 0.26
    );
    chestTrim.rotation.x = -0.06;

    // glowing chest sigil
    const sigil = addMesh(
      this.upper,
      new THREE.OctahedronGeometry(0.075, 0),
      glowMat,
      0, 1.37, 0.29
    );
    sigil.rotation.z = Math.PI / 4;

    // belt
    addMesh(this.upper, new THREE.BoxGeometry(0.5, 0.1, 0.34), trimMat, 0, 1.06, 0);
    addMesh(this.upper, new THREE.OctahedronGeometry(0.075, 0), trimMat, 0, 1.06, 0.19);

    // neck & head
    addMesh(this.upper, new THREE.CylinderGeometry(0.1, 0.12, 0.13, 6), skinMat, 0, 1.76, 0);
    const head = new THREE.Group();
    head.position.set(0, 1.91, 0);
    this.upper.add(head);
    this.head = head;
    addMesh(head, new THREE.SphereGeometry(0.225, 10, 8), skinMat, 0, 0, 0);

    // helmet / headgear variants
    const helmet = addMesh(
      head,
      new THREE.SphereGeometry(0.255, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
      armorMat,
      0, 0.035, -0.01
    );
    helmet.scale.set(1.02, 1.06, 1.02);
    addMesh(head, new THREE.BoxGeometry(0.52, 0.055, 0.1), trimMat, 0, 0.12, 0.06);

    if (variant % 3 === 0) {
      const crest = addMesh(head, new THREE.ConeGeometry(0.07, 0.34, 4), trimMat, 0, 0.31, 0);
      crest.rotation.z = Math.PI;
      crest.rotation.y = Math.PI / 4;
    } else if (variant % 3 === 1) {
      const hornGeo = new THREE.ConeGeometry(0.06, 0.3, 5);
      const hornL = addMesh(head, hornGeo, trimMat, -0.24, 0.16, 0);
      hornL.rotation.z = 0.8;
      const hornR = addMesh(head, hornGeo, trimMat, 0.24, 0.16, 0);
      hornR.rotation.z = -0.8;
    } else {
      const hood = addMesh(
        head,
        new THREE.ConeGeometry(0.33, 0.62, 7),
        clothMat,
        0, 0.19, -0.03
      );
      hood.rotation.x = -0.12;
    }

    // eyes
    const eyeGeo = new THREE.BoxGeometry(0.055, 0.035, 0.02);
    addMesh(head, eyeGeo, glowMat, -0.082, 0.015, 0.215);
    addMesh(head, eyeGeo, glowMat, 0.082, 0.015, 0.215);

    // --- arms --------------------------------------------------------------
    const upperArmGeo = new THREE.CylinderGeometry(0.1, 0.09, 0.37, 6);
    const forearmGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.34, 6);
    const handGeo = new THREE.BoxGeometry(0.13, 0.14, 0.13);

    function buildArm(side) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.39, 1.58, 0);
      const pauldron = addMesh(
        shoulder,
        new THREE.SphereGeometry(0.19, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.6),
        armorMat,
        side * 0.05, 0.04, 0
      );
      pauldron.scale.set(1.1, 0.8, 1.05);
      addMesh(shoulder, new THREE.CylinderGeometry(0.09, 0.08, 0.36, 6), clothMat, 0, -0.19, 0);
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.37, 0);
      shoulder.add(elbow);
      addMesh(elbow, new THREE.CylinderGeometry(0.075, 0.07, 0.31, 6), leatherMat, 0, -0.16, 0);
      addMesh(elbow, new THREE.BoxGeometry(0.15, 0.12, 0.15), trimMat, 0, -0.32, 0);
      const hand = new THREE.Group();
      hand.position.set(0, -0.41, 0.02);
      elbow.add(hand);
      addMesh(hand, handGeo, skinMat, 0, 0, 0);
      return { shoulder, elbow, hand };
    }

    const right = buildArm(1);
    const left = buildArm(-1);
    this.rightArm = right.shoulder;
    this.leftArm = left.shoulder;
    this.rightElbow = right.elbow;
    this.leftElbow = left.elbow;
    this.rightHand = right.hand;
    this.leftHand = left.hand;
    this.upper.add(this.rightArm);
    this.upper.add(this.leftArm);

    this.rightArm.rotation.set(-0.18, 0, -0.08);
    this.leftArm.rotation.set(-0.1, 0, 0.08);
    this.rightElbow.rotation.x = -0.28;
    this.leftElbow.rotation.x = -0.22;

    // --- cape --------------------------------------------------------------
    this.capePivot = new THREE.Group();
    this.capePivot.position.set(0, 1.72, -0.22);
    this.upper.add(this.capePivot);
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.32, 0);
    capeShape.lineTo(0.32, 0);
    capeShape.lineTo(0.42, -1.06);
    capeShape.lineTo(0, -1.28);
    capeShape.lineTo(-0.42, -1.06);
    capeShape.closePath();
    const capeGeo = new THREE.ShapeGeometry(capeShape);
    const cape = new THREE.Mesh(
      capeGeo,
      new THREE.MeshStandardMaterial({
        color: look.cloth,
        roughness: 0.96,
        metalness: 0,
        side: THREE.DoubleSide,
      })
    );
    cape.position.z = -0.03;
    cape.castShadow = true;
    this.capePivot.add(cape);
    this.cape = cape;
    this.capePivot.rotation.x = 0.1;

    const capeTrim = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-0.32, 0, 0.001),
        new THREE.Vector3(-0.42, -1.06, 0.001),
        new THREE.Vector3(0, -1.28, 0.001),
        new THREE.Vector3(0.42, -1.06, 0.001),
        new THREE.Vector3(0.32, 0, 0.001),
      ]),
      new THREE.LineBasicMaterial({ color: look.trim, transparent: true, opacity: 0.6 })
    );
    this.capePivot.add(capeTrim);

    // --- weapons -----------------------------------------------------------
    this.weaponSocket = new THREE.Group();
    this.rightHand.add(this.weaponSocket);
    this.offhandSocket = new THREE.Group();
    this.leftHand.add(this.offhandSocket);

    const weaponAssets = this.buildWeapons({
      steelMat,
      darkSteelMat,
      trimMat,
      glowMat,
      leatherMat,
      woodMat: mat(0x4a3325, { roughness: 0.9 }),
    });
    this.sword = weaponAssets.sword;
    this.greatsword = weaponAssets.greatsword;
    this.staff = weaponAssets.staff;
    this.rightDagger = weaponAssets.rightDagger;
    this.leftDagger = weaponAssets.leftDagger;
    this.weaponSocket.add(this.sword, this.greatsword, this.staff, this.rightDagger);
    this.offhandSocket.add(this.leftDagger);
    this.setWeapon(0);

    // --- ground ring -------------------------------------------------------
    this.groundRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.58, 32),
      new THREE.MeshBasicMaterial({
        color: isPlayer ? 0xffd87a : look.glow,
        transparent: true,
        opacity: isPlayer ? 0.6 : 0.32,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.groundRing.rotation.x = -Math.PI / 2;
    this.groundRing.position.y = 0.025;
    this.group.add(this.groundRing);

    if (isPlayer) {
      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.64, 0.69, 32),
        new THREE.MeshBasicMaterial({
          color: 0xffd87a,
          transparent: true,
          opacity: 0.3,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        })
      );
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.y = 0.022;
      this.group.add(outerRing);
      this.playerOuterRing = outerRing;
    }

    // --- invulnerability bubble -------------------------------------------
    this.invulnBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 18, 12),
      new THREE.MeshBasicMaterial({
        color: isPlayer ? 0x9fe8ff : look.glow,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.invulnBubble.position.y = 1.1;
    this.invulnBubble.visible = false;
    this.group.add(this.invulnBubble);

    // --- blocking shield ---------------------------------------------------
    this.blockShield = new THREE.Group();
    const shieldCircle = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 24),
      new THREE.MeshBasicMaterial({
        color: isPlayer ? 0x9fe8ff : look.glow,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const shieldRing = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1.03, 32),
      new THREE.MeshBasicMaterial({
        color: isPlayer ? 0xbdf3ff : look.glow,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.blockShield.add(shieldCircle, shieldRing);
    this.blockShield.position.set(0, 1.2, 0.8);
    this.blockShield.rotation.x = -0.08;
    this.blockShield.visible = false;
    this.visual.add(this.blockShield);
    this.shieldCircle = shieldCircle;
    this.shieldRing = shieldRing;

    // --- nameplate ---------------------------------------------------------
    this.nameCanvas = document.createElement('canvas');
    this.nameCanvas.width = 320;
    this.nameCanvas.height = 84;
    this.nameCtx = this.nameCanvas.getContext('2d');
    this.nameTexture = new THREE.CanvasTexture(this.nameCanvas);
    this.nameTexture.colorSpace = THREE.SRGBColorSpace;
    this.nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.nameTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }));
    this.nameSprite.scale.set(2.9, 0.76, 1);
    this.nameSprite.position.y = 2.62;
    this.group.add(this.nameSprite);
    this.lastDrawnHp = -1;
    this.lastDrawnMax = -1;
    this.drawNameplate(SETTINGS.maxHp, SETTINGS.maxHp);
    this.nameSprite.visible = !isPlayer;

    // --- cheap LOD silhouette (used for distant bots) ----------------------
    this.lowDetail = new THREE.Group();
    this.lowDetail.visible = false;
    const lowBody = new THREE.Mesh(
      new THREE.ConeGeometry(0.43, 1.4, 6),
      armorMat
    );
    lowBody.position.y = 0.72;
    const lowCloak = new THREE.Mesh(
      new THREE.ConeGeometry(0.5, 1.0, 6),
      clothMat
    );
    lowCloak.position.y = 0.52;
    const lowHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 7, 5),
      armorMat
    );
    lowHead.position.y = 1.63;
    const lowWeapon = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 1.25, 0.055),
      trimMat
    );
    lowWeapon.position.set(0.44, 0.92, 0.12);
    lowWeapon.rotation.z = -0.24;
    const lowGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 5, 4),
      glowMat
    );
    lowGlow.position.set(0, 1.63, 0.2);
    this.lowDetail.add(lowBody, lowCloak, lowHead, lowWeapon, lowGlow);
    this.group.add(this.lowDetail);
    this.lodLow = false;
    this.blobTexture = getBlobTexture();

    // A soft blob shadow keeps combatants grounded without per-frame shadows.
    this.blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 20),
      new THREE.MeshBasicMaterial({
        map: this.blobTexture,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.blobShadow.rotation.x = -Math.PI / 2;
    this.blobShadow.position.y = 0.026;
    this.blobShadow.renderOrder = 1;
    this.group.add(this.blobShadow);

    // Characters use blob shadows; the world's shadow map is rendered once.
    this.group.traverse((obj) => {
      if (obj.isMesh) obj.castShadow = false;
    });
  }

  setLOD(low) {
    if (this.isPlayer) low = false;
    if (low === this.lodLow) return;
    this.lodLow = low;
    this.visual.visible = !low;
    this.lowDetail.visible = low && !this.dead;
    this.groundRing.visible = !low;
    if (this.playerOuterRing) this.playerOuterRing.visible = !low;
    if (low) {
      this.blockShield.visible = false;
      this.invulnBubble.visible = false;
    }
  }

  buildWeapons({ steelMat, darkSteelMat, trimMat, glowMat, leatherMat, woodMat }) {
    const makeSword = () => {
      const g = new THREE.Group();
      addMesh(g, new THREE.CylinderGeometry(0.035, 0.045, 0.3, 6), leatherMat, 0, 0, 0);
      addMesh(g, new THREE.SphereGeometry(0.065, 6, 5), trimMat, 0, -0.17, 0);
      addMesh(g, new THREE.BoxGeometry(0.3, 0.05, 0.09), trimMat, 0, 0.17, 0);
      const blade = addMesh(g, new THREE.BoxGeometry(0.085, 1.0, 0.026), steelMat, 0, 0.73, 0);
      blade.castShadow = true;
      const tip = addMesh(g, new THREE.ConeGeometry(0.06, 0.2, 4), steelMat, 0, 1.33, 0);
      tip.rotation.y = Math.PI / 4;
      addMesh(g, new THREE.BoxGeometry(0.018, 0.72, 0.006), glowMat, 0, 0.68, 0.018);
      addMesh(g, new THREE.BoxGeometry(0.26, 0.035, 0.03), glowMat, 0, 0.205, 0.01);
      return g;
    };

    const makeGreatsword = () => {
      const g = new THREE.Group();
      addMesh(g, new THREE.CylinderGeometry(0.045, 0.05, 0.44, 6), leatherMat, 0, 0, 0);
      addMesh(g, new THREE.SphereGeometry(0.08, 6, 5), trimMat, 0, -0.24, 0);
      addMesh(g, new THREE.BoxGeometry(0.48, 0.07, 0.12), trimMat, 0, 0.24, 0);
      const blade = addMesh(g, new THREE.BoxGeometry(0.19, 1.55, 0.055), darkSteelMat, 0, 1.05, 0);
      blade.castShadow = true;
      addMesh(g, new THREE.BoxGeometry(0.16, 1.4, 0.02), steelMat, 0, 1.02, 0.035);
      const tip = addMesh(g, new THREE.ConeGeometry(0.115, 0.3, 4), darkSteelMat, 0, 1.96, 0);
      tip.rotation.y = Math.PI / 4;
      addMesh(g, new THREE.BoxGeometry(0.025, 1.4, 0.01), glowMat, 0, 1.05, 0.06);
      addMesh(g, new THREE.BoxGeometry(0.025, 1.4, 0.01), glowMat, 0, 1.05, -0.06);
      addMesh(g, new THREE.TorusGeometry(0.14, 0.025, 5, 10), glowMat, 0, 0.33, 0.02).rotation.x = Math.PI / 2;
      return g;
    };

    const makeStaff = () => {
      const g = new THREE.Group();
      addMesh(g, new THREE.CylinderGeometry(0.034, 0.042, 1.95, 7), woodMat, 0, 0.12, 0);
      for (let i = 0; i < 4; i++) {
        addMesh(g, new THREE.TorusGeometry(0.055, 0.012, 4, 10), trimMat, 0, -0.42 + i * 0.28, 0).rotation.x = Math.PI / 2;
      }
      addMesh(g, new THREE.CylinderGeometry(0.075, 0.055, 0.18, 6), trimMat, 0, 1.15, 0);
      const crystal = addMesh(g, new THREE.OctahedronGeometry(0.17, 0), glowMat, 0, 1.38, 0);
      crystal.scale.y = 1.5;
      this.staffCrystal = crystal;
      const cage = new THREE.Group();
      cage.position.y = 1.38;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.27, 0.018, 5, 20),
        trimMat
      );
      ring.rotation.x = Math.PI / 2.6;
      cage.add(ring);
      const ring2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.015, 5, 20),
        trimMat
      );
      ring2.rotation.x = Math.PI / 1.8;
      ring2.rotation.y = 0.7;
      cage.add(ring2);
      g.add(cage);
      this.staffCage = cage;
      return g;
    };

    const makeDagger = () => {
      const g = new THREE.Group();
      g.rotation.x = Math.PI / 2;
      addMesh(g, new THREE.CylinderGeometry(0.03, 0.035, 0.22, 5), leatherMat, 0, -0.02, 0);
      addMesh(g, new THREE.BoxGeometry(0.17, 0.035, 0.06), trimMat, 0, 0.1, 0);
      addMesh(g, new THREE.BoxGeometry(0.07, 0.44, 0.018), steelMat, 0, 0.34, 0);
      const tip = addMesh(g, new THREE.ConeGeometry(0.045, 0.16, 4), steelMat, 0, 0.63, 0);
      tip.rotation.y = Math.PI / 4;
      addMesh(g, new THREE.BoxGeometry(0.014, 0.3, 0.005), glowMat, 0, 0.34, 0.012);
      return g;
    };

    return {
      sword: makeSword(),
      greatsword: makeGreatsword(),
      staff: makeStaff(),
      rightDagger: makeDagger(),
      leftDagger: makeDagger(),
    };
  }

  setWeapon(index) {
    this.weaponIndex = index;
    this.sword.visible = index === 0;
    this.greatsword.visible = index === 1;
    this.staff.visible = index === 2;
    this.rightDagger.visible = index === 3;
    this.leftDagger.visible = index === 3;
    this.leftArm.rotation.z = index === 3 ? 0.18 : 0.08;
  }

  drawNameplate(hp, maxHp) {
    if (hp === this.lastDrawnHp && maxHp === this.lastDrawnMax) return;
    this.lastDrawnHp = hp;
    this.lastDrawnMax = maxHp;
    const ctx = this.nameCtx;
    const w = this.nameCanvas.width;
    const h = this.nameCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = this.isPlayer ? 'rgba(30, 25, 14, 0.8)' : 'rgba(12, 14, 20, 0.72)';
    roundedRect(ctx, 10, 8, w - 20, h - 20, 14);
    ctx.fill();
    ctx.strokeStyle = this.isPlayer ? 'rgba(255, 214, 120, 0.75)' : 'rgba(220, 225, 240, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = 'bold 27px "Segoe UI", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this.isPlayer ? '#ffe6a8' : hexCss(this.look.glow);
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 6;
    ctx.fillText(this.name, w / 2, 30);

    const barX = 34;
    const barY = 51;
    const barW = w - 68;
    const barH = 13;
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    roundedRect(ctx, barX, barY, barW, barH, 6);
    ctx.fill();

    const ratio = clamp(hp / maxHp, 0, 1);
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    if (ratio > 0.55) {
      grad.addColorStop(0, '#7bd88f');
      grad.addColorStop(1, '#b8f08a');
    } else if (ratio > 0.25) {
      grad.addColorStop(0, '#e5b95a');
      grad.addColorStop(1, '#f0d27d');
    } else {
      grad.addColorStop(0, '#c94a4a');
      grad.addColorStop(1, '#ef7b63');
    }
    ctx.fillStyle = grad;
    roundedRect(ctx, barX, barY, Math.max(0.001, barW * ratio), barH, 6);
    ctx.fill();

    this.nameTexture.needsUpdate = true;
  }

  updateHealth(hp, maxHp) {
    this.drawNameplate(hp, maxHp);
  }

  setDead(dead) {
    this.dead = dead;
    if (dead) {
      this.blockShield.visible = false;
      this.nameSprite.visible = false;
      this.groundRing.visible = false;
      this.lowDetail.visible = false;
      this.visual.visible = true;
      this.blobShadow.visible = false;
      if (this.playerOuterRing) this.playerOuterRing.visible = false;
    } else {
      this.nameSprite.visible = !this.isPlayer;
      this.lowDetail.visible = this.lodLow;
      this.visual.visible = !this.lodLow;
      this.groundRing.visible = !this.lodLow;
      this.blobShadow.visible = true;
      if (this.playerOuterRing) this.playerOuterRing.visible = !this.lodLow;
    }
  }

  animate(dt, fighter, time) {
    this.time += dt;
    if (this.lodLow && fighter.alive) {
      this.nameSprite.visible = !this.isPlayer;
      if (this.blobShadow) this.blobShadow.position.y = 0.026 - fighter.position.y;
      return;
    }
    if (this.blobShadow) this.blobShadow.position.y = 0.026 - fighter.position.y;
    const speed = fighter.horizontalSpeed || 0;
    const moveBlend = clamp(speed / SETTINGS.walkSpeed, 0, 1.35);

    if (speed > 0.25 && fighter.alive) {
      this.walkPhase += dt * (4.2 + speed * 0.75);
    } else {
      this.walkPhase += dt * 1.3;
    }

    const deadTarget = this.dead ? 1 : 0;
    this.deadBlend = damp(this.deadBlend, deadTarget, this.dead ? 6 : 16, dt);

    // reset base pose
    const breathe = Math.sin(this.time * 2.1) * 0.008;
    this.visual.rotation.x = this.deadBlend * 0.15;
    this.visual.rotation.z = -this.deadBlend * 1.32;
    this.visual.position.y = this.deadBlend * 0.5;
    this.visual.rotation.y = 0;

    this.upper.position.y = breathe;
    this.upper.rotation.y = 0;
    this.leftLeg = this.legL;
    this.legL.rotation.x = 0;
    this.legR.rotation.x = 0;
    this.rightArm.rotation.set(-0.18, 0, -0.08);
    this.leftArm.rotation.set(-0.1, 0, 0.08);
    this.rightElbow.rotation.x = -0.28;
    this.leftElbow.rotation.x = -0.22;
    this.capePivot.rotation.x = damp(this.capePivot.rotation.x, 0.1 + speed * 0.035, 6, dt);
    this.capePivot.rotation.z = Math.sin(this.time * 2.3) * 0.035;
    this.blockShield.visible = false;

    if (this.staffCage) {
      this.staffCage.rotation.y += dt * 1.6;
      this.staffCage.rotation.z = Math.sin(this.time * 2) * 0.15;
    }
    this.glowMat.emissiveIntensity = 1.7 + Math.sin(this.time * 3.2) * 0.25;

    if (!fighter.alive) {
      this.attackKind = '';
      this.nameSprite.visible = false;
      this.groundRing.visible = false;
      this.invulnBubble.visible = false;
      if (this.playerOuterRing) this.playerOuterRing.visible = false;
      this.upper.position.y = 0;
      return;
    }

    this.nameSprite.visible = !this.isPlayer;
    this.groundRing.visible = true;
    if (this.playerOuterRing) this.playerOuterRing.visible = true;
    this.groundRing.rotation.z = this.time * 0.4;
    this.groundRing.material.opacity = (this.isPlayer ? 0.5 : 0.28) + Math.sin(this.time * 3) * 0.06;

    const air = fighter.position.y > 0.03;
    if (air) {
      this.legL.rotation.x = -0.35;
      this.legR.rotation.x = 0.5;
      this.leftArm.rotation.x -= 0.5;
      this.rightArm.rotation.x -= 0.5;
    } else {
      const walk = Math.sin(this.walkPhase) * 0.68 * Math.min(1, moveBlend);
      this.legL.rotation.x = walk;
      this.legR.rotation.x = -walk;
      this.rightArm.rotation.x += walk * 0.32;
      this.leftArm.rotation.x -= walk * 0.32;
      this.leftArm.rotation.z += Math.abs(walk) * 0.12;
      this.rightArm.rotation.z -= Math.abs(walk) * 0.12;
      this.upper.position.y = Math.abs(Math.sin(this.walkPhase * 2)) * 0.036 * Math.min(1, moveBlend) + breathe;
      this.upper.rotation.z = Math.sin(this.walkPhase) * 0.025 * moveBlend;
    }

    // --- block -------------------------------------------------------------
    if (fighter.blocking) {
      this.blockShield.visible = true;
      this.blockShield.scale.setScalar(0.96 + Math.sin(this.time * 7) * 0.02);
      this.shieldCircle.material.opacity = 0.14 + Math.sin(this.time * 5) * 0.04;
      this.rightArm.rotation.set(-1.18, 0, -0.72);
      this.rightElbow.rotation.x = -1.15;
      this.leftArm.rotation.set(-1.12, 0, 0.72);
      this.leftElbow.rotation.x = -1.15;
      this.upper.rotation.x = 0.06;
    } else {
      this.upper.rotation.x = 0;
    }

    // --- attack animation --------------------------------------------------
    const attacking = fighter.attackAnim > 0.0001 && fighter.attackDuration > 0;
    if (attacking) {
      const p = clamp(1 - fighter.attackAnim / fighter.attackDuration, 0, 1);
      const s = Math.sin(p * Math.PI);
      const kind = fighter.attackKind;

      if (kind === 'sword') {
        this.rightArm.rotation.x = -0.2 - s * 2.0;
        this.rightArm.rotation.z = -0.1 - s * 0.95;
        this.rightElbow.rotation.x = -0.25 - s * 0.6;
        this.leftArm.rotation.x = -0.1 + s * 0.35;
        this.upper.rotation.y = -s * 0.38 + p * 0.25;
        this.upper.rotation.x = s * 0.05;
      } else if (kind === 'greatsword') {
        const swing = Math.sin(p * Math.PI);
        this.rightArm.rotation.x = -0.2 - swing * 2.35;
        this.rightArm.rotation.z = -0.1 - swing * 0.5;
        this.rightElbow.rotation.x = -0.25 - swing * 0.75;
        this.leftArm.rotation.x = -0.1 - swing * 1.9;
        this.leftArm.rotation.z = 0.1 + swing * 0.25;
        this.leftElbow.rotation.x = -0.3 - swing * 0.7;
        this.upper.rotation.y = -swing * 0.42;
        this.upper.rotation.x = swing * 0.11;
      } else if (kind === 'staff' || kind === 'cast') {
        this.rightArm.rotation.x = -0.2 - s * 1.45;
        this.rightArm.rotation.z = -0.1 + s * 0.25;
        this.rightElbow.rotation.x = -0.28 - s * 0.55;
        this.leftArm.rotation.x = -0.1 - s * 1.05;
        this.leftArm.rotation.z = 0.1 - s * 0.3;
        this.leftElbow.rotation.x = -0.22 - s * 0.45;
        this.upper.rotation.y = s * 0.18;
        this.upper.rotation.x = -s * 0.05;
      } else if (kind === 'daggers') {
        this.rightArm.rotation.x = -0.2 - Math.max(0, Math.sin(p * Math.PI)) * 1.5;
        this.rightArm.rotation.z = -0.1 - Math.max(0, Math.sin((p + 0.18) * Math.PI)) * 0.65;
        this.leftArm.rotation.x = -0.1 - Math.max(0, Math.sin((p + 0.5) * Math.PI * 1.1)) * 1.4;
        this.leftArm.rotation.z = 0.1 + Math.max(0, Math.sin((p - 0.05) * Math.PI)) * 0.6;
        this.upper.rotation.y = Math.sin(p * Math.PI * 2) * 0.22;
        this.upper.rotation.x = -s * 0.04;
      } else if (kind === 'spin') {
        this.visual.rotation.y = p * Math.PI * 2;
        this.rightArm.rotation.z = -1.25;
        this.leftArm.rotation.z = 1.25;
        this.rightArm.rotation.x = -0.2;
        this.leftArm.rotation.x = -0.2;
        this.upper.rotation.x = 0.08;
      } else if (kind === 'dash') {
        this.visual.rotation.x = 0.26;
        this.upper.rotation.x = 0.16;
        this.rightArm.rotation.x = 0.75;
        this.leftArm.rotation.x = 0.75;
        this.rightArm.rotation.z = -0.4;
        this.leftArm.rotation.z = 0.4;
        this.legL.rotation.x = -0.55;
        this.legR.rotation.x = 0.55;
      }
    }

    // idle weapon-specific stance
    if (!attacking && !fighter.blocking && fighter.alive) {
      if (fighter.weaponIndex === 2) {
        this.rightArm.rotation.x = -0.32;
        this.leftArm.rotation.x = -0.18;
      } else if (fighter.weaponIndex === 1) {
        this.rightArm.rotation.x = -0.35;
        this.leftArm.rotation.x = -0.2;
      }
    }

    // --- invulnerability ---------------------------------------------------
    const invuln = fighter.invulnerable > 0;
    this.invulnBubble.visible = invuln;
    if (invuln) {
      const pulse = 1 + Math.sin(this.time * 9) * 0.035;
      this.invulnBubble.scale.setScalar(pulse);
      this.invulnBubble.material.opacity = 0.1 + Math.sin(this.time * 6) * 0.04;
    }
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map && m.map !== this.nameTexture && m.map !== this.blobTexture) m.map.dispose();
          m.dispose();
        });
      }
    });
    this.nameTexture.dispose();
  }
}

// ---------------------------------------------------------------------------
// Fighter — shared player / bot entity
// ---------------------------------------------------------------------------
export class Fighter {
  constructor({ id, name, isPlayer, look, weaponIndex, variant, arena, scene }) {
    this.id = id;
    this.name = name;
    this.isPlayer = isPlayer;
    this.look = look;
    this.arena = arena;
    this.scene = scene;

    this.model = new CharacterModel({ look, isPlayer, name, variant });
    this.group = this.model.group;
    scene.add(this.group);
    this.position = this.group.position;
    this.velocity = new THREE.Vector3();
    this.facing = 0;
    this.targetFacing = 0;
    this.intent = { x: 0, z: 0, sprint: false, block: false, jump: false };
    this.weaponIndex = 0;
    this.attackTimer = 0;
    this.attackAnim = 0;
    this.attackDuration = 0;
    this.attackKind = '';
    this.attackSide = 1;
    this.pendingAttack = null;
    this.pendingSkill = null;
    this.blocking = false;
    this.skillCooldowns = [0, 0, 0, 0];
    this.dashTimer = 0;
    this.dashDuration = 0;
    this.dashDir = new THREE.Vector3();
    this.dashHit = new Set();
    this.onGround = true;
    this.horizontalSpeed = 0;
    this.alive = true;
    this.hp = SETTINGS.maxHp;
    this.maxHp = SETTINGS.maxHp;
    this.invulnerable = 0;
    this.respawnTimer = 0;
    this.kills = 0;
    this.deaths = 0;
    this.damageDealt = 0;
    this.lastDamager = null;
    this.ai = null;
    this.remote = false;
    this.netId = id;
    this.jumpCount = 0;
    this.footstepTimer = 0;
    this.setWeapon(weaponIndex);
    this.model.setDead(false);
    this.model.updateHealth(this.hp, this.maxHp);
    this.group.rotation.y = 0;
    this.forward = new THREE.Vector3(0, 0, 1);
    this._tmp = new THREE.Vector3();
  }

  get score() {
    return this.kills * 100 + Math.floor(this.damageDealt / 10);
  }

  get weapon() {
    return WEAPONS[this.weaponIndex];
  }

  getForward(out = null) {
    const target = out || this.forward;
    target.set(Math.sin(this.facing), 0, Math.cos(this.facing));
    return target;
  }

  getChestPosition(out = new THREE.Vector3()) {
    return out.set(this.position.x, this.position.y + 1.3, this.position.z);
  }

  setWeapon(index) {
    this.weaponIndex = clamp(index, 0, WEAPONS.length - 1);
    this.model.setWeapon(this.weaponIndex);
    this.pendingAttack = null;
    this.attackAnim = 0;
    this.attackKind = '';
  }

  placeAt(position, facing, invulnerable = 0) {
    this.position.copy(position);
    this.position.y = 0;
    this.velocity.set(0, 0, 0);
    this.facing = facing;
    this.targetFacing = facing;
    this.group.rotation.y = facing;
    this.hp = this.maxHp;
    this.alive = true;
    this.invulnerable = invulnerable;
    this.attackTimer = 0;
    this.attackAnim = 0;
    this.attackDuration = 0;
    this.attackKind = '';
    this.pendingAttack = null;
    this.pendingSkill = null;
    this.blocking = false;
    this.dashTimer = 0;
    this.dashHit.clear();
    this.skillCooldowns = [0, 0, 0, 0];
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.onGround = true;
    this.intent.x = 0;
    this.intent.z = 0;
    this.intent.sprint = false;
    this.intent.block = false;
    this.intent.jump = false;
    this.lastDamager = null;
    this.horizontalSpeed = 0;
    this.respawnTimer = 0;
    this.model.setDead(false);
    this.model.setWeapon(this.weaponIndex);
    this.model.updateHealth(this.hp, this.maxHp);
    this.model.visual.position.y = 0;
    this.model.visual.rotation.set(0, 0, 0);
    this.model.deadBlend = 0;
    this.model.dead = false;
    this.group.visible = true;
  }

  tryAttack(game) {
    if (!this.alive || this.blocking || this.dashTimer > 0 || this.attackTimer > 0) return false;
    if (this.pendingAttack || this.pendingSkill) return false;
    if (game && game.state !== 'playing') return false;

    if (this.isPlayer && game) game.aimAssist(this);

    const w = this.weapon;
    this.attackTimer = w.cooldown;
    this.attackDuration = w.attackDuration;
    this.attackAnim = w.attackDuration;
    this.attackKind = w.id;
    this.attackSide *= -1;
    this.pendingAttack = {
      delay: w.type === 'ranged' ? 0.22 : w.attackDuration * 0.42,
      weaponIndex: this.weaponIndex,
    };

    if (w.type === 'ranged') {
      const origin = this.position.clone();
      origin.y += 1.35;
      origin.addScaledVector(this.getForward(this._tmp), 0.8);
      game.effects.spawnCastFlash(origin, w.color);
    }
    return true;
  }

  useSkill(index, game) {
    if (!this.alive || this.dashTimer > 0) return false;
    if (index < 0 || index >= SKILLS.length) return false;
    if (this.skillCooldowns[index] > 0) return false;
    if (game && game.state !== 'playing') return false;

    const skill = SKILLS[index];
    this.skillCooldowns[index] = skill.cooldown;
    this.blocking = false;
    this.pendingAttack = null;
    this.attackKind = '';
    this.attackAnim = 0;

    if (index === 0) {
      const tuning = SKILL_TUNING.dash;
      this.dashDuration = tuning.duration;
      this.dashTimer = tuning.duration;
      this.getForward(this.dashDir);
      this.dashHit.clear();
      this.attackKind = 'dash';
      this.attackDuration = 0.34;
      this.attackAnim = 0.34;
      game.effects.spawnBurst(this.getChestPosition(this._tmp), this.look.glow, {
        count: 20, speed: 5, size: 0.2, life: 0.4, gravity: 0, upward: 1,
      });
      game.effects.spawnPulse(this.position.clone().setY(0.08), this.look.glow, 1.4, 0.3, 0.04);
      if (this.isPlayer) game.effects.addShake(0.12);
    } else if (index === 1) {
      this.attackKind = 'cast';
      this.attackDuration = 0.5;
      this.attackAnim = 0.5;
      this.pendingSkill = { delay: 0.22, index };
      const origin = this.position.clone();
      origin.y += 1.35;
      origin.addScaledVector(this.getForward(this._tmp), 0.8);
      game.effects.spawnCastFlash(origin, 0xffa64d);
    } else if (index === 2) {
      this.attackKind = 'spin';
      this.attackDuration = 0.55;
      this.attackAnim = 0.55;
      game.spinAttack(this);
    } else if (index === 3) {
      game.blink(this);
    }

    return true;
  }

  update(dt, game, time) {
    if (this.remote) {
      this.model.animate(dt, this, time);
      return;
    }
    if (!this.alive) {
      this.model.animate(dt, this, time);
      return;
    }

    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.attackAnim = Math.max(0, this.attackAnim - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    for (let i = 0; i < this.skillCooldowns.length; i++) {
      this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
    }

    if (this.pendingAttack) {
      this.pendingAttack.delay -= dt;
      if (this.pendingAttack.delay <= 0) {
        this.resolveAttack(game);
      }
    }
    if (this.pendingSkill) {
      this.pendingSkill.delay -= dt;
      if (this.pendingSkill.delay <= 0) {
        if (this.pendingSkill.index === 1) game.launchSkillFireball(this);
        this.pendingSkill = null;
      }
    }

    this.blocking = !!this.intent.block && this.attackAnim <= 0.001 && this.dashTimer <= 0;

    if (this.intent.jump) {
      if (this.onGround && this.dashTimer <= 0) {
        this.verticalVelocity = SETTINGS.jumpSpeed;
        this.onGround = false;
        game.effects.spawnBurst(
          this.position.clone().setY(0.12),
          0xd3c4a4,
          { count: 8, speed: 2.2, size: 0.12, life: 0.32, gravity: 3, upward: 0.8 }
        );
      }
      this.intent.jump = false;
    }

    if (this.dashTimer > 0) {
      const tuning = SKILL_TUNING.dash;
      this.dashTimer -= dt;
      const speed = tuning.speed;
      this.velocity.set(this.dashDir.x * speed, this.verticalVelocity || 0, this.dashDir.z * speed);
      this.position.x += this.velocity.x * dt;
      this.position.z += this.velocity.z * dt;
      this.verticalVelocity = (this.verticalVelocity || 0) - SETTINGS.gravity * dt;
      this.position.y += this.verticalVelocity * dt;
      if (this.position.y <= 0) {
        this.position.y = 0;
        this.verticalVelocity = 0;
        this.onGround = true;
      }
      this.arena.resolveCollisions(this.position, 0.5);

      for (const other of game.fighters) {
        if (other === this || !other.alive || this.dashHit.has(other.id)) continue;
        const dx = other.position.x - this.position.x;
        const dz = other.position.z - this.position.z;
        if (dx * dx + dz * dz < (tuning.hitRadius + 0.7) ** 2) {
          this.dashHit.add(other.id);
          const dirAngle = Math.atan2(dx, dz);
          const hitPos = new THREE.Vector3(
            other.position.x - Math.sin(dirAngle) * 0.4,
            1.15,
            other.position.z - Math.cos(dirAngle) * 0.4
          );
          game.damage(other, tuning.damage, this, { type: 'dash', hitPos });
          game.effects.spawnImpact(hitPos, this.look.glow, true);
        }
      }

      game.effects.spawnDashTrail(this.position, this.look.glow, this.facing);
      if (this.dashTimer <= 0) {
        this.velocity.x *= 0.25;
        this.velocity.z *= 0.25;
      }
      this.horizontalSpeed = tuning.speed;
    } else {
      const dirLen = Math.hypot(this.intent.x, this.intent.z);
      let ix = 0;
      let iz = 0;
      if (dirLen > 0.001) {
        ix = this.intent.x / Math.max(1, dirLen);
        iz = this.intent.z / Math.max(1, dirLen);
      }

      let speed = SETTINGS.walkSpeed;
      if (this.intent.sprint) speed = SETTINGS.sprintSpeed;
      if (this.blocking) speed = SETTINGS.blockSpeed;
      if (this.attackAnim > 0.001) speed *= 0.72;

      const accel = this.onGround ? 14 : 5;
      this.velocity.x = damp(this.velocity.x, ix * speed, accel, dt);
      this.velocity.z = damp(this.velocity.z, iz * speed, accel, dt);

      this.verticalVelocity = (this.verticalVelocity || 0) - SETTINGS.gravity * dt;
      this.position.x += this.velocity.x * dt;
      this.position.z += this.velocity.z * dt;
      this.position.y += this.verticalVelocity * dt;

      if (this.position.y <= 0) {
        if (!this.onGround && this.verticalVelocity < -4) {
          this.arena.resolveCollisions(this.position, 0.5);
        }
        this.position.y = 0;
        this.verticalVelocity = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }

      this.arena.resolveCollisions(this.position, 0.5);
      this.horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);

      // small dust puffs while sprinting
      if (this.horizontalSpeed > SETTINGS.walkSpeed * 1.1 && this.onGround) {
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.12;
          game.effects.spawnParticle(
            this.position.clone().setY(0.08),
            0xc9b590,
            { life: 0.3, size: 0.1, speed: 0.6, upward: 0.4, gravity: 1.2, drag: 0.92 }
          );
        }
      }
    }

    this.facing = dampAngle(this.facing, this.targetFacing, 13, dt);
    this.group.rotation.y = this.facing;

    this.model.animate(dt, this, time);
  }

  resolveAttack(game) {
    const info = this.pendingAttack;
    this.pendingAttack = null;
    if (!info || info.weaponIndex !== this.weaponIndex) return;
    const w = WEAPONS[info.weaponIndex];

    if (w.type === 'ranged') {
      const origin = this.position.clone();
      origin.y += 1.35;
      origin.addScaledVector(this.getForward(this._tmp), 0.85);
      const dir = this.getForward(new THREE.Vector3());
      game.spawnProjectile(this, {
        position: origin,
        direction: dir,
        speed: w.projectileSpeed,
        damage: w.damage,
        radius: 0.3,
        color: w.color,
        kind: 'basic',
        aoeRadius: 0,
      });
    } else {
      game.meleeAttack(this, w);
    }
  }

  die() {
    this.alive = false;
    this.hp = 0;
    this.deaths += 1;
    this.blocking = false;
    this.dashTimer = 0;
    this.attackAnim = 0;
    this.attackKind = '';
    this.pendingAttack = null;
    this.pendingSkill = null;
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.intent.block = false;
    this.intent.x = 0;
    this.intent.z = 0;
    this.model.setDead(true);
    this.model.nameSprite.visible = false;
    this.model.blockShield.visible = false;
    this.model.invulnBubble.visible = false;
  }

  dispose() {
    this.scene.remove(this.group);
    this.model.dispose();
  }
}
