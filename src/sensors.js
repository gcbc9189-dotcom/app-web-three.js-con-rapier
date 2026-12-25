const RAD = Math.PI / 180;

/**
 * Dirección de la gravedad (vector unitario) en ejes de pantalla:
 * x = derecha, y = arriba, z = hacia quien mira.
 * Usa beta/gamma y no accelerationIncludingGravity porque Safari invierte
 * el signo de esta última respecto al estándar.
 */
export function gravityFromOrientation(beta, gamma, screenAngle = 0) {
  const b = beta * RAD, g = gamma * RAD, a = screenAngle * RAD;
  const x = Math.cos(b) * Math.sin(g);
  const y = -Math.sin(b);
  const z = -Math.cos(b) * Math.cos(g);
  return {
    x: x * Math.cos(a) - y * Math.sin(a),
    y: x * Math.sin(a) + y * Math.cos(a),
    z,
  };
}

/** Inclinación con la que se sostiene el teléfono: cuenta como mesa plana en el suelo. */
export const REST_ANGLE = 35;
const DEAD_ZONE = 0.022; // ~1,3°: absorbe el pulso de la mano

/** De ejes de pantalla a ejes de la mesa (x derecha, y hacia el ojo, z hacia quien juega). */
export function gravityOnTable(g, rest = REST_ANGLE) {
  const s = Math.sin(rest * RAD), c = Math.cos(rest * RAD);
  const x = g.x, z = -(g.y * c - g.z * s), y = g.y * s + g.z * c;
  const slope = Math.hypot(x, z);
  const k = slope > DEAD_ZONE ? (slope - DEAD_ZONE) / slope : 0;
  return { x: x * k, y, z: z * k };
}

/**
 * Una sacudida es un tirón fuerte seguido de otro en sentido contrario.
 * Exigir el vaivén evita disparos al apoyar el teléfono o darle un golpe.
 */
export function createShakeDetector({ threshold = 12, windowMs = 450, cooldownMs = 700 } = {}) {
  let peak = null;
  let lastShake = -Infinity;
  return (a, now) => {
    if (Math.hypot(a.x, a.y, a.z) < threshold || now - lastShake < cooldownMs) return false;
    const reversed = peak && now - peak.t < windowMs && a.x * peak.x + a.y * peak.y + a.z * peak.z < 0;
    if (reversed) {
      peak = null;
      lastShake = now;
      return true;
    }
    peak = { x: a.x, y: a.y, z: a.z, t: now };
    return false;
  };
}

export function listenSensors({ onGravity, onShake }) {
  const isShake = createShakeDetector();
  let slow = null; // estimación de la gravedad, si el equipo no la separa

  addEventListener('deviceorientation', (e) => {
    if (e.beta === null || e.gamma === null) return;
    onGravity(gravityFromOrientation(e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0));
  });

  addEventListener('devicemotion', (e) => {
    let a = e.acceleration;
    if (a?.x == null) {
      const t = e.accelerationIncludingGravity;
      if (t?.x == null) return;
      slow ??= { x: t.x, y: t.y, z: t.z };
      for (const k of ['x', 'y', 'z']) slow[k] += (t[k] - slow[k]) * 0.1;
      a = { x: t.x - slow.x, y: t.y - slow.y, z: t.z - slow.z };
    }
    if (isShake(a, performance.now())) onShake();
  });
}

/** Debe llamarse directamente desde un toque: Safari lo exige. */
export async function requestSensorPermission() {
  const requests = [globalThis.DeviceOrientationEvent, globalThis.DeviceMotionEvent]
    .filter((E) => typeof E?.requestPermission === 'function')
    .map((E) => E.requestPermission());
  const results = await Promise.all(requests);
  return results.every((r) => r === 'granted');
}
