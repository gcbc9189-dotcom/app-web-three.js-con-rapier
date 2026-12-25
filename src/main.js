import * as THREE from 'three';
import { createWorld, openingFor } from './world.js';
import { createLighting, createWindowCamera } from './view.js';
import { gravityOnTable, listenSensors, requestSensorPermission } from './sensors.js';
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
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const lighting = createLighting(scene, renderer);
  let opening = openingFor(innerWidth / innerHeight);
  const camera = createWindowCamera(() => opening);
  const world = await createWorld(scene, { onImpact: (hit) => audio.impact(hit) });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    opening = openingFor(w / h);
    world.setOpening(opening);
    lighting.resize(opening.width, opening.depth);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  setupTouch(canvas, camera, world.items, { onTap: world.jump });

  // --- Sensores ---
  const gravity = new THREE.Vector3(0, -1, 0), wanted = gravity.clone(), viewed = gravity.clone();
  const LEVEL = new THREE.Vector3(0, -1, 0);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let sensorAlive = false;
  listenSensors({
    onGravity(g) {
      wanted.copy(gravityOnTable(g));
      if (sensorAlive) return;
      sensorAlive = true;
      sensorButton.hidden = true;
      say('Sensor activo. Inclina para rodar las bolas y sacude para lanzarlas.');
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
    viewed.lerp(wanted, 1 - Math.exp(-dt * 7)); // la vista, más suave que la física
    camera.follow(calm.matches ? LEVEL : viewed);
    lighting.follow(viewed);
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
