// ---------------------------------------------------------------------------
// Fantasy Arena PvP — game configuration
// ---------------------------------------------------------------------------

export const TAU = Math.PI * 2;

export const SETTINGS = {
  totalPlayers: 32,
  matchDuration: 300, // seconds
  killTarget: 25,
  respawnDelay: 4.2,
  respawnInvulnerability: 2.0,
  arenaRadius: 27.4,
  maxHp: 100,
  gravity: 26,
  jumpSpeed: 8.6,
  walkSpeed: 6.3,
  sprintSpeed: 9.4,
  blockSpeed: 2.7,
  mouseSensitivity: 0.0022,
  cameraMinDistance: 4.4,
  cameraMaxDistance: 9.5,
};

export const WEAPONS = [
  {
    id: 'sword',
    name: '룬 블레이드',
    typeName: '판타지 검',
    icon: '🗡',
    type: 'melee',
    damage: 20,
    cooldown: 0.52,
    range: 2.8,
    arc: (132 * Math.PI) / 180,
    attackDuration: 0.42,
    botRange: 2.15,
    color: 0x9fe8ff,
    desc: '빠르고 균형 잡힌 참격',
  },
  {
    id: 'greatsword',
    name: '드래곤 슬레이어',
    typeName: '대검',
    icon: '⚔',
    type: 'melee',
    damage: 38,
    cooldown: 1.12,
    range: 3.9,
    arc: (155 * Math.PI) / 180,
    attackDuration: 0.82,
    botRange: 2.95,
    color: 0xffa04d,
    desc: '느리지만 강력한 광역 참격',
  },
  {
    id: 'staff',
    name: '아르카나 스태프',
    typeName: '마법 지팡이',
    icon: '🔮',
    type: 'ranged',
    damage: 16,
    cooldown: 0.82,
    range: 20,
    arc: 0,
    attackDuration: 0.5,
    botRange: 10.5,
    projectileSpeed: 25,
    color: 0xc79bff,
    desc: '원거리 마법 투사체',
  },
  {
    id: 'daggers',
    name: '쌍둥이 송곳니',
    typeName: '쌍단검',
    icon: '🗡',
    type: 'melee',
    damage: 9,
    cooldown: 0.29,
    range: 1.95,
    arc: (104 * Math.PI) / 180,
    attackDuration: 0.25,
    botRange: 1.55,
    color: 0x79ffc0,
    desc: '매우 빠른 연속 공격',
  },
];

export const SKILLS = [
  {
    id: 'dash',
    name: '돌진',
    key: 'X',
    icon: '⚡',
    cooldown: 5.5,
    color: '#ffd76a',
    desc: '바라보는 방향으로 돌진해 충돌한 적에게 피해',
  },
  {
    id: 'fireball',
    name: '파이어볼',
    key: 'Z',
    icon: '🔥',
    cooldown: 7.5,
    color: '#ff7a3d',
    desc: '전방으로 화염구를 발사',
  },
  {
    id: 'spin',
    name: '회전 공격',
    key: 'C',
    icon: '🌀',
    cooldown: 9.0,
    color: '#7be8ff',
    desc: '주변의 모든 적을 베어냄',
  },
  {
    id: 'blink',
    name: '순간이동',
    key: 'V',
    icon: '✦',
    cooldown: 4.5,
    color: '#c59bff',
    desc: '바라보는 방향으로 짧게 순간이동',
  },
];

export const SKILL_TUNING = {
  dash: { speed: 30, duration: 0.24, damage: 24, hitRadius: 1.35 },
  fireball: { damage: 32, aoeRadius: 2.8, speed: 19, projectileRadius: 0.55 },
  spin: { damage: 26, radius: 3.6 },
  blink: { distance: 8.5 },
};

export const BOT_NAMES = [
  '붉은늑대', '서리검', '여명기사', '그림자춤', '폭풍의눈', '잿불마법사',
  '달빛추적자', '철벽', '황혼', '바람칼날', '룬수호자', '심야',
  '불꽃심장', '백은의기사', '흑요석', '하늘매', '유리검', '늪의마녀',
  '번개창', '붉은달', '서리여우', '강철송곳니', '별빛방랑자', '폭풍기사',
  '잿빛사냥꾼', '물결칼날', '황금매', '밤의장미', '불멸의투사', '그림자칼',
  '서약의기사',
];

export const PLAYER_LOOK = {
  armor: 0x2f5a9e,
  trim: 0xe8c264,
  cloth: 0x18233d,
  glow: 0x9fe8ff,
  skin: 0xd8b08a,
};

export function botLook(index) {
  const hue = (index * 137.508 + 18) % 360;
  const armor = hslToHex(hue, 0.42, 0.34 + (index % 3) * 0.045);
  const cloth = hslToHex((hue + 14) % 360, 0.34, 0.16);
  const trim = index % 4 === 0 ? 0xcfd5df : 0xd6a84c;
  const glow = hslToHex((hue + 180) % 360, 0.8, 0.62);
  return {
    armor,
    trim,
    cloth,
    glow,
    skin: [0xd8b08a, 0xb9825f, 0x8d5e45, 0xe6c4a2][index % 4],
  };
}

function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return Number(`0x${toHex(r)}${toHex(g)}${toHex(b)}`);
}

// --- small math helpers ----------------------------------------------------
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function normalizeAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export function angleDelta(current, target) {
  return normalizeAngle(target - current);
}

export function dampAngle(current, target, lambda, dt) {
  return current + angleDelta(current, target) * (1 - Math.exp(-lambda * dt));
}

export function forwardFromAngle(angle, out = null) {
  const target = out || { x: 0, y: 0, z: 0 };
  target.x = Math.sin(angle);
  target.y = 0;
  target.z = Math.cos(angle);
  return target;
}

export function distanceSq2D(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}
