import * as THREE from 'three';
import { Game } from './game.js';
import { Lobby } from './lobby.js';

function boot() {
  const container = document.getElementById('game-canvas');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
  } catch (error) {
    container.innerHTML = `
      <div class="webgl-error">
        <h1>WebGL을 시작할 수 없습니다</h1>
        <p>최신 Chrome, Edge 또는 Firefox에서 하드웨어 가속을 켜고 다시 시도하세요.</p>
      </div>
    `;
    console.error('WebGL initialization failed', error);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.domElement.setAttribute('aria-label', 'Fantasy Arena 3D game canvas');
  renderer.domElement.tabIndex = -1;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 8.4, 24);
  camera.lookAt(0, 1.6, 0);

  const game = new Game({ renderer, scene, camera });
  window.__fantasyArena = game;

  const playBtn = document.getElementById('play-btn');
  const resumeBtn = document.getElementById('resume-btn');
  const pauseRestartBtn = document.getElementById('pause-restart-btn');
  const restartBtn = document.getElementById('restart-btn');

  const lobby = new Lobby();
  lobby.onStart = ({ net, players, isHost, code, killTarget }) => {
    game.startMatch({
      net,
      players,
      isHost,
      code,
      killTarget,
      selfId: net.selfId,
    });
  };

  playBtn.addEventListener('click', () => {
    game.startMatch();
  });

  const restartMatch = () => {
    if (game.netMode) {
      window.location.reload();
      return;
    }
    game.restartMatch();
  };

  resumeBtn.addEventListener('click', () => {
    game.resume();
  });

  pauseRestartBtn.addEventListener('click', restartMatch);

  restartBtn.addEventListener('click', restartMatch);

  let last = performance.now();
  function frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    game.tick(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Keep focus semantics clean when users switch window sizes.
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
  });
}

boot();
