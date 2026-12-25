import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWorld, roomSize, FRAME, HEIGHT } from './world.js';
import { listenSensors, requestSensorPermission } from './sensors.js';
import { setupTouch } from './touch.js';
import { createAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene'), sensorButton = $('sensor'), fullscreenButton = $('fullscreen'), message = $('message'), soundButton = $('sound');
const audio = createAudio();
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

let messageTimer;
function say(text, ms = 5000) {
  clearTimeout(messageTimer);
  message.textContent = text;
  message.classList.add('show');
  if (ms) messageTimer = setTimeout(() => message.classList.remove('show'), ms);
}

function showSound() {
  soundButton.setAttribute('aria-pressed', String(!audio.muted));
  soundButton.classList.toggle('off', audio.muted);
}
soundButton.addEventListener('click', () => { audio.toggle(); showSound(); });
showSound();

async function start() {
  // La cámara mira 48° hacia abajo: con el teléfono a unos 42°, como se
  // sostiene al usarlo, la gravedad real apunta justo al piso de la escena.
  const PITCH = THREE.MathUtils.degToRad(48);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#12352f');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight('#fff6e5', '#1d4f45', 0.7));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.position.set(-5, 12, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.rotation.x = -PITCH;
  const back = new THREE.Vector3(0, 0, 1).applyEuler(camera.rotation);
  const up = new THREE.Vector3(0, 1, 0).applyEuler(camera.rotation);

  const world = await createWorld(scene, { onImpact: audio.impact });

  function fitCamera({ width, depth }) {
    const corners = [];
    for (const x of [-1, 1]) for (const y of [-0.4, HEIGHT * 0.5]) for (const z of [-1, 1]) {
      corners.push(new THREE.Vector3(x * (width / 2 + FRAME), y, z * (depth / 2 + FRAME)));
    }
    const v = new THREE.Vector3(), target = new THREE.Vector3();
    let near = 4, far = 60;
    for (let i = 0; i < 24; i++) {
      const dist = (near + far) / 2;
      let min = 0, max = 0, side = 0;
      target.set(0, 0, 0);
      for (let k = 0; k < 6; k++) { // centrar en vertical
        camera.position.copy(target).addScaledVector(back, dist);
        camera.updateMatrixWorld();
        min = Infinity; max = -Infinity; side = 0;
        for (const c of corners) {
          v.copy(c).project(camera);
          min = Math.min(min, v.y); max = Math.max(max, v.y); side = Math.max(side, Math.abs(v.x));
        }
        target.addScaledVector(up, ((min + max) / 2) * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      }
      if (side > 0.98 || max - min > 1.94) near = dist; else far = dist;
    }
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const room = roomSize(camera.aspect, PITCH);
    world.setRoom(room);
    fitCamera(room);
    const r = Math.hypot(room.width, room.depth, HEIGHT) / 2 + 0.5;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 30 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  setupTouch(canvas, camera, world.items, { onTap: world.jump });

  // --- Sensores ---
  const gravity = new THREE.Vector3(0, -1, 0), wanted = gravity.clone();
  let sensorAlive = false;
  listenSensors({
    onGravity(g) {
      wanted.set(g.x, g.y, g.z).applyQuaternion(camera.quaternion); // pantalla → escena
      if (sensorAlive) return;
      sensorAlive = true;
      sensorButton.hidden = true;
      say('Sensor activo. Inclina el teléfono para moverlos y sacúdelo para lanzarlos.');
      keepAwake();
    },
    onShake: world.shake,
  });

  sensorButton.addEventListener('click', async () => {
    if (!isSecureContext) return say('El sensor solo funciona desde una dirección https.');
    if (!('DeviceOrientationEvent' in window)) return say('Este dispositivo no tiene sensor de movimiento.');
    sensorButton.disabled = true;
    try {
      if (!(await requestSensorPermission())) {
        say('Safari no dio permiso. Cierra la app o Safari por completo, vuelve a abrirla y pulsa «Permitir».', 9000);
        return;
      }
      setTimeout(() => {
        if (!sensorAlive) say('No llegan datos del sensor. Puedes seguir jugando con el dedo.');
      }, 1500);
    } catch {
      say('No se pudo activar el sensor. Vuelve a pulsar el botón.');
    } finally {
      sensorButton.disabled = false;
    }
  });

  // Sin toques, iOS apagaría la pantalla mientras se juega inclinando.
  async function keepAwake() {
    if (!sensorAlive || document.hidden) return;
    try { await navigator.wakeLock?.request('screen'); } catch { /* p. ej. en modo de bajo consumo */ }
  }
  document.addEventListener('visibilitychange', keepAwake);

  // --- Bucle ---
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05); // tras una pausa no se recupera el tiempo perdido
    last = now;
    gravity.lerp(wanted, 1 - Math.exp(-dt * 14));
    world.setGravity(gravity);
    world.update(dt);
    renderer.render(scene, camera);
  });

  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) window.__app = { world, camera, gravity, audio };
}

// Safari en iPhone no permite que un botón ponga la página en pantalla
// completa: ahí se consigue abriéndola desde la pantalla de inicio.
if (!standalone && document.fullscreenEnabled && !isIOS) {
  fullscreenButton.hidden = false;
  fullscreenButton.addEventListener('click', () => document.documentElement.requestFullscreen().catch(() => {}));
  document.addEventListener('fullscreenchange', () => { fullscreenButton.hidden = !!document.fullscreenElement; });
}

start().then(() => {
  if (isIOS && !standalone) say('Para pantalla completa: Compartir → Añadir a pantalla de inicio.', 8000);
}).catch((error) => {
  console.error(error);
  sensorButton.hidden = true;
  say('No se pudo iniciar la escena 3D. Actualiza iOS o recarga la página.', 0);
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const firstVisit = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    if (firstVisit) setTimeout(() => say('Lista para usarse sin conexión.', 4000), 9000);
  }).catch((e) => console.warn('Sin modo offline:', e));
}
