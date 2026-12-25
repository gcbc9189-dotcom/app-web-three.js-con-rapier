import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const G = 14; // algo más que 9.81: a esta escala se siente más vivo
export const HEIGHT = 5;
const COUNT = 20;
const COLORS = ['#ff5a3c', '#ffc233', '#fff1d6', '#4fb8f0', '#ff8fb8'];
const rand = (a, b) => a + Math.random() * (b - a);

const SHAPES = [
  (s) => ({ geometry: new THREE.SphereGeometry(s, 40, 28), collider: RAPIER.ColliderDesc.ball(s), radius: s, bounce: 0.8 }),
  (s) => {
    const h = s * 0.85, r = s * 0.16;
    return { geometry: new RoundedBoxGeometry(h * 2, h * 2, h * 2, 5, r), collider: RAPIER.ColliderDesc.roundCuboid(h - r, h - r, h - r, r), radius: s, bounce: 0.5 };
  },
  (s) => ({ geometry: new THREE.CylinderGeometry(s * 0.8, s * 0.8, s * 1.3, 40), collider: RAPIER.ColliderDesc.cylinder(s * 0.65, s * 0.8), radius: s, bounce: 0.5 }),
  (s) => ({ geometry: new THREE.CapsuleGeometry(s * 0.55, s * 1.1, 10, 28), collider: RAPIER.ColliderDesc.capsule(s * 0.55, s * 0.55), radius: s, bounce: 0.65 }),
  (s) => {
    const geometry = new THREE.IcosahedronGeometry(s, 0);
    return { geometry, collider: RAPIER.ColliderDesc.convexHull(new Float32Array(geometry.attributes.position.array)), radius: s, bounce: 0.6 };
  },
];

/** Proporciones de la bandeja para que llene la pantalla, sea vertical u horizontal. */
export function roomSize(aspect, pitch) {
  const k = aspect * 0.86; // la perspectiva acorta el fondo
  const a = k * Math.sin(pitch), b = k * HEIGHT * 0.6 * Math.cos(pitch), area = 62;
  const depth = Math.max(4, (-b + Math.sqrt(b * b + 4 * a * area)) / (2 * a));
  return { width: Math.max(4, area / depth), depth };
}

export async function createWorld(scene) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = 1 / 60;

  const items = [];
  const walls = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  let wallColliders = [];
  let room = { width: 6, depth: 10 };

  const floor = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#2a7a68', roughness: 0.85 }));
  floor.receiveShadow = true;
  scene.add(floor);
  const rimMaterial = new THREE.MeshStandardMaterial({ color: '#f3dfb8', roughness: 0.6 });
  const rims = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), rimMaterial);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  });

  function setRoom(size) {
    room = size;
    const { width: w, depth: d } = size, T = 2, h = HEIGHT / 2;
    wallColliders.forEach((c) => world.removeCollider(c, false));
    // Paredes gruesas (4 m): nada las atraviesa ni sacudiendo muy fuerte.
    wallColliders = [
      [w, T, d, 0, -T, 0], [w, T, d, 0, HEIGHT + T, 0],
      [T, h + 4, d, -w / 2 - T, h, 0], [T, h + 4, d, w / 2 + T, h, 0],
      [w, h + 4, T, 0, h, -d / 2 - T], [w, h + 4, T, 0, h, d / 2 + T],
    ].map(([hx, hy, hz, x, y, z]) => world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRestitution(0.6).setFriction(0.6), walls));

    floor.scale.set(w, 0.4, d); floor.position.y = -0.2;
    const t = 0.22, rh = 0.75, y = rh / 2 - 0.4;
    rims[0].scale.set(t, rh, d + t * 2); rims[0].position.set(-w / 2 - t / 2, y, 0);
    rims[1].scale.set(t, rh, d + t * 2); rims[1].position.set(w / 2 + t / 2, y, 0);
    rims[2].scale.set(w, rh, t); rims[2].position.set(0, y, -d / 2 - t / 2);
    rims[3].scale.set(w, rh, t); rims[3].position.set(0, y, d / 2 + t / 2);
    items.forEach(contain);
  }

  function contain(item) {
    const p = item.body.translation(), r = item.radius;
    const c = THREE.MathUtils.clamp;
    const q = { x: c(p.x, r - room.width / 2, room.width / 2 - r), y: c(p.y, r, HEIGHT - r), z: c(p.z, r - room.depth / 2, room.depth / 2 - r) };
    if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) + Math.abs(p.z - q.z) < 0.6) return;
    item.body.setTranslation(q, true);
    item.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  function spawn() {
    const i = items.length;
    const { geometry, collider, radius, bounce } = SHAPES[i % SHAPES.length](rand(0.52, 0.72));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: COLORS[(i + Math.floor(i / 5)) % COLORS.length], roughness: 0.32, flatShading: geometry.type === 'IcosahedronGeometry',
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(rand(-1, 1) * (room.width / 2 - 1), HEIGHT - 0.8, rand(-1, 1) * (room.depth / 2 - 1))
      .setRotation(new THREE.Quaternion().random())
      .setAngvel({ x: rand(-4, 4), y: rand(-4, 4), z: rand(-4, 4) })
      .setLinearDamping(0.08).setAngularDamping(0.25)
      .setCcdEnabled(true)
      .setCanSleep(false)); // dormidos ignorarían los cambios de gravedad
    world.createCollider(collider.setRestitution(bounce).setFriction(0.5).setDensity(1), body);
    const item = { mesh, body, radius, age: 0, prevP: new THREE.Vector3().copy(body.translation()), prevQ: new THREE.Quaternion().copy(body.rotation()) };
    mesh.scale.setScalar(0.001);
    items.push(item);
  }

  let untilSpawn = 0, acc = 0;
  const p = new THREE.Vector3(), q = new THREE.Quaternion();

  function update(dt) {
    acc += dt;
    while (acc >= world.timestep) {
      acc -= world.timestep;
      untilSpawn -= world.timestep;
      if (items.length < COUNT && untilSpawn <= 0) { spawn(); untilSpawn = 0.09; }
      for (const it of items) { it.prevP.copy(it.body.translation()); it.prevQ.copy(it.body.rotation()); it.age += world.timestep; }
      world.step();
      items.forEach(contain);
    }
    // Interpolar entre pasos: fluido también a 120 Hz.
    const k = acc / world.timestep;
    for (const it of items) {
      it.mesh.position.lerpVectors(it.prevP, p.copy(it.body.translation()), k);
      it.mesh.quaternion.slerpQuaternions(it.prevQ, q.copy(it.body.rotation()), k);
      it.mesh.scale.setScalar(Math.min(1, 0.05 + it.age / 0.15));
    }
  }

  /** Impulso contrario a la gravedad actual: «arriba» depende de cómo se sostenga el teléfono. */
  function launch(item, speed, spread) {
    const g = world.gravity, len = Math.hypot(g.x, g.y, g.z) || 1, v = item.body.linvel();
    const up = [-g.x / len, -g.y / len, -g.z / len];
    const along = v.x * up[0] + v.y * up[1] + v.z * up[2];
    const add = speed - Math.min(along, 0); // anula la caída antes de subir
    item.body.setLinvel({
      x: v.x + up[0] * add + rand(-spread, spread),
      y: v.y + up[1] * add + rand(-spread, spread),
      z: v.z + up[2] * add + rand(-spread, spread),
    }, true);
    const s = 3 + spread * 2;
    item.body.setAngvel({ x: rand(-s, s), y: rand(-s, s), z: rand(-s, s) }, true);
  }

  return {
    items, setRoom, update,
    setGravity: (v) => { world.gravity = { x: v.x * G, y: v.y * G, z: v.z * G }; },
    jump: (item) => launch(item, 8.5, 0.6),
    shake: () => items.forEach((it) => launch(it, rand(8, 12), 3)),
  };
}
