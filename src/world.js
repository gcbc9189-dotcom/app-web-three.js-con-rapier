import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ballTexture, chalkTop, felt, woodGrain } from './textures.js';

export const G = 14; // algo más que 9.81: a esta escala se siente más vivo
export const HEIGHT = 5;
const COUNT = 20; // 16 bolas y 4 tizas
const BALL = 0.56;
const CHALK = 0.27;
const CUSHION = 0.24, RAIL = 0.52, RAIL_TOP = 0.64, RAIL_BOTTOM = -0.45;
export const FRAME = CUSHION + RAIL; // lo que sobresale la mesa del área de juego
const MIN_IMPACT = 0.7; // m/s de cambio de velocidad; por debajo es un objeto apoyado
const IMPACT_GAP = 0.07; // s entre dos sonidos de la misma pareja
const rand = (a, b) => a + Math.random() * (b - a);

/** Proporciones de la mesa para que llene la pantalla, sea vertical u horizontal. */
export function roomSize(aspect, pitch) {
  const k = aspect * 0.86; // la perspectiva acorta el fondo
  const a = k * Math.sin(pitch), b = k * HEIGHT * 0.6 * Math.cos(pitch), area = 58;
  const depth = Math.max(4, (-b + Math.sqrt(b * b + 4 * a * area)) / (2 * a));
  return { width: Math.max(4, area / depth), depth };
}

function createTable(scene) {
  const feltMap = felt();
  const cloth = new THREE.MeshStandardMaterial({ color: '#1f8a55', roughness: 1, map: feltMap, envMapIntensity: 0.35 });
  const cushionCloth = new THREE.MeshStandardMaterial({ color: '#1b7a4b', roughness: 1, envMapIntensity: 0.35 });
  const grain = woodGrain();
  grain.repeat.set(2, 0.6);
  const wood = new THREE.MeshStandardMaterial({ color: '#8a4a26', roughness: 0.45, map: grain });
  const box = new THREE.BoxGeometry(1, 1, 1);

  const add = (material) => {
    const m = new THREE.Mesh(box, material);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const bed = add(cloth);
  bed.castShadow = false;
  // Cada lado se modela a lo largo de x y luego se gira: así la veta sigue la tabla.
  const sides = [0, 1, 2, 3].map((i) => ({ rail: add(wood), cushion: add(cushionCloth), angle: (i * Math.PI) / 2 }));

  const sights = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f6eedb', roughness: 0.3 }), 20);
  sights.receiveShadow = true;
  sights.frustumCulled = false;
  scene.add(sights);

  return function layout(w, d) {
    bed.scale.set(w, 0.4, d);
    bed.position.y = -0.2;
    feltMap.repeat.set(w / 3, d / 3);
    const matrix = new THREE.Matrix4();
    let sight = 0;
    for (const [i, { rail, cushion, angle }] of sides.entries()) {
      const across = i % 2 === 0; // lados del frente y del fondo
      const length = across ? w : d, half = (across ? d : w) / 2;
      const place = (mesh, long, bottom, top, thick, offset) => {
        mesh.scale.set(long, top - bottom, thick);
        mesh.position.set(Math.sin(angle) * offset, (top + bottom) / 2, Math.cos(angle) * offset);
        mesh.rotation.y = angle;
      };
      place(cushion, length + (across ? CUSHION * 2 : 0), 0, RAIL_TOP - 0.05, CUSHION, half + CUSHION / 2);
      place(rail, length + CUSHION * 2 + (across ? RAIL * 2 : 0), RAIL_BOTTOM, RAIL_TOP, RAIL, half + CUSHION + RAIL / 2);
      const n = length === Math.max(w, d) ? 7 : 3; // marcas de puntería, como en una mesa real
      for (let k = 1; k <= n; k++) {
        const along = (k / (n + 1) - 0.5) * length, out = half + CUSHION + RAIL / 2;
        matrix.makeTranslation(Math.sin(angle) * out + Math.cos(angle) * along, RAIL_TOP + 0.006, Math.cos(angle) * out - Math.sin(angle) * along);
        sights.setMatrixAt(sight++, matrix);
      }
    }
    sights.count = sight;
    sights.instanceMatrix.needsUpdate = true;
  };
}

function createPieces() {
  const ballGeometry = new THREE.SphereGeometry(BALL, 48, 32);
  const chalkGeometry = new RoundedBoxGeometry(CHALK * 2, CHALK * 2, CHALK * 2, 3, 0.04);
  const paper = new THREE.MeshStandardMaterial({ color: '#1c4f8c', roughness: 0.8 });
  const top = new THREE.MeshStandardMaterial({ map: chalkTop(), roughness: 1 });
  return {
    ball: (number) => ({
      kind: 'ball', geometry: ballGeometry, radius: BALL,
      material: new THREE.MeshStandardMaterial({ map: ballTexture(number), roughness: 0.12, envMapIntensity: 1.3 }),
      collider: RAPIER.ColliderDesc.ball(BALL).setRestitution(0.94).setFriction(0.12).setDensity(1),
      damping: 0.55, // resistencia del paño a que ruede
    }),
    chalk: () => ({
      kind: 'chalk', geometry: chalkGeometry, radius: CHALK * 1.35,
      material: [paper, paper, top, paper, paper, paper],
      collider: RAPIER.ColliderDesc.roundCuboid(CHALK - 0.04, CHALK - 0.04, CHALK - 0.04, 0.04).setRestitution(0.45).setFriction(0.7).setDensity(0.6),
      damping: 0.3,
    }),
  };
}

export async function createWorld(scene, { onImpact }) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = 1 / 60;

  const items = [];
  const walls = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  let wallColliders = [];
  const events = new RAPIER.EventQueue(true);
  const byCollider = new Map(); // identificador de collider → objeto
  const surfaces = new Map(); // identificador de collider → sonido de esa superficie
  const lastSound = new Map();
  let clock = 0;
  let room = { width: 6, depth: 10 };
  const layoutTable = createTable(scene);
  const pieces = createPieces();

  function setRoom(size) {
    room = size;
    const { width: w, depth: d } = size, T = 2, h = HEIGHT / 2;
    wallColliders.forEach((c) => world.removeCollider(c, false));
    lastSound.clear();
    surfaces.clear();
    // Paredes gruesas (4 m): nada las atraviesa ni sacudiendo muy fuerte.
    // Los rebotes se multiplican con el de cada objeto: el paño frena, la goma devuelve.
    wallColliders = [
      ['cloth', 0.62, w, T, d, 0, -T, 0], [null, 0.3, w, T, d, 0, HEIGHT + T, 0], // techo invisible y mudo
      ['cushion', 0.82, T, h + 4, d, -w / 2 - T, h, 0], ['cushion', 0.82, T, h + 4, d, w / 2 + T, h, 0],
      ['cushion', 0.82, w, h + 4, T, 0, h, -d / 2 - T], ['cushion', 0.82, w, h + 4, T, 0, h, d / 2 + T],
    ].map(([sound, bounce, hx, hy, hz, x, y, z]) => {
      const c = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
        .setRestitution(bounce).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Multiply).setFriction(0.6), walls);
      surfaces.set(c.handle, sound);
      return c;
    });
    layoutTable(w, d);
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
    const { kind, geometry, material, collider, radius, damping } = i % 5 === 4 ? pieces.chalk() : pieces.ball(i - Math.floor(i / 5));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(rand(-1, 1) * (room.width / 2 - 1), HEIGHT - 0.8, rand(-1, 1) * (room.depth / 2 - 1))
      .setRotation(new THREE.Quaternion().random())
      .setAngvel({ x: rand(-4, 4), y: rand(-4, 4), z: rand(-4, 4) })
      .setLinearDamping(0.08).setAngularDamping(damping)
      .setCcdEnabled(true)
      .setCanSleep(false)); // dormidos ignorarían los cambios de gravedad
    const c = world.createCollider(collider.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS), body);
    c.setContactForceEventThreshold((body.mass() * MIN_IMPACT) / world.timestep);
    const item = { kind, mesh, body, radius, age: 0, prevP: new THREE.Vector3().copy(body.translation()), prevQ: new THREE.Quaternion().copy(body.rotation()) };
    mesh.scale.setScalar(0.001);
    items.push(item);
    byCollider.set(c.handle, item);
  }

  /** La fuerza del contacto dividida por la masa da el frenazo del golpe, en m/s. */
  function reportImpact(e) {
    const h1 = e.collider1(), h2 = e.collider2();
    const surface = surfaces.has(h1) ? surfaces.get(h1) : surfaces.get(h2);
    if (surface === null) return;
    const bodies = [byCollider.get(h1), byCollider.get(h2)].filter(Boolean);
    if (!bodies.length) return;
    const speed = (e.totalForceMagnitude() * world.timestep) / Math.min(...bodies.map((b) => b.body.mass()));
    const pair = h1 < h2 ? `${h1}|${h2}` : `${h2}|${h1}`;
    const before = lastSound.get(pair);
    if (speed < MIN_IMPACT || (before !== undefined && clock - before < IMPACT_GAP)) return;
    lastSound.set(pair, clock);
    const x = bodies[0].body.translation().x / (room.width / 2);
    onImpact({ kinds: bodies.map((b) => b.kind), surface, speed, pan: THREE.MathUtils.clamp(x, -1, 1) * 0.6 });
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
      clock += world.timestep;
      world.step(events);
      events.drainContactForceEvents(reportImpact);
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
