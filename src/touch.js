import * as THREE from 'three';

const TAP_MS = 300;
const TAP_PX = 10;
const FINGER = 0.35; // margen, en metros de la escena, para el grosor del dedo

export function setupTouch(canvas, camera, items, { onTap }) {
  const pointers = new Map();
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  const center = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const ndc = new THREE.Vector2();

  function rayAt(x, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray;
  }

  function tap(x, y) {
    const ray = rayAt(x, y);
    let best = null, bestDepth = Infinity;
    for (const item of items) {
      center.copy(item.body.translation());
      if (ray.distanceToPoint(center) > item.radius + FINGER) continue;
      const depth = center.distanceTo(ray.origin);
      if (depth < bestDepth) { best = item; bestDepth = depth; }
    }
    if (best) onTap(best);
  }

  function brush(x0, y0, x1, y1, dt) {
    // Varios puntos intermedios: un gesto rápido no debe saltarse objetos.
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 12));
    const touched = new Set();
    for (let i = 1; i <= steps; i++) {
      const ray = rayAt(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
      for (const item of items) {
        if (ray.distanceToPoint(center.copy(item.body.translation())) < item.radius + FINGER) touched.add(item);
      }
    }
    for (const item of touched) {
      const p = item.body.translation();
      plane.constant = -p.y;
      if (!rayAt(x0, y0).intersectPlane(plane, from) || !rayAt(x1, y1).intersectPlane(plane, to)) continue;
      to.sub(from).divideScalar(dt);
      const speed = Math.min(to.length(), 14);
      if (speed < 0.05) continue;
      to.normalize();
      // Solo se añade la velocidad que falta para acompañar al dedo.
      const missing = speed - to.dot(center.copy(item.body.linvel()));
      if (missing <= 0) continue;
      to.multiplyScalar(missing * 0.6 * item.body.mass());
      item.body.applyImpulseAtPoint(to, { x: p.x, y: p.y + item.radius * 0.3, z: p.z }, true);
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, t: e.timeStamp, moved: false });
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (!p.moved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < TAP_PX) return;
    p.moved = true;
    brush(p.x, p.y, e.clientX, e.clientY, Math.min(0.1, Math.max(0.008, (e.timeStamp - p.t) / 1000)));
    p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp;
  });
  canvas.addEventListener('pointerup', (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (p && !p.moved && e.timeStamp - p.t0 < TAP_MS) tap(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  // Safari: sin zoom con pellizco ni rebote de página sobre la escena.
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
