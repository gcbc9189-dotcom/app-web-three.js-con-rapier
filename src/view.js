import * as THREE from 'three';

const EYE = 12.5; // distancia del ojo a la pantalla, en metros de la escena
const NEAR = 1, FAR = 60;
const clamp = THREE.MathUtils.clamp;

/**
 * La pantalla como ventana: el borde de la mesa coincide siempre con el borde
 * de la pantalla, y lo que está por debajo se desplaza al mover el ojo.
 */
export function createWindowCamera(opening) {
  const camera = new THREE.PerspectiveCamera();
  camera.rotation.x = -Math.PI / 2; // hacia abajo; arriba de la pantalla = -z

  camera.lookFrom = (x, z) => {
    const { width, depth, height } = opening();
    camera.position.set(x, height + EYE, z);
    camera.updateMatrixWorld();
    const k = NEAR / EYE;
    camera.projectionMatrix.makePerspective(
      (-width / 2 - x) * k, (width / 2 - x) * k, (depth / 2 + z) * k, (-depth / 2 + z) * k, NEAR, FAR);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  /** Al inclinar el teléfono la cabeza no se mueve: respecto a la pantalla, sí. */
  camera.follow = (gravity) => {
    camera.lookFrom(clamp(-gravity.x * 0.55, -0.3, 0.3) * EYE, clamp(-gravity.z * 0.55, -0.3, 0.3) * EYE);
  };
  return camera;
}

/** Sala de billar a oscuras con tres lámparas: es lo que reflejan las bolas. */
function createRoomReflections(renderer) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: '#4a4238', side: THREE.BackSide })));
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0d2').multiplyScalar(16) });
  for (const z of [-5.5, 0, 5.5]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 3.2), lamp);
    m.position.set(-2.5, 10, z - 1.5);
    room.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(room, 0.01);
  pmrem.dispose();
  return texture;
}

export function createLighting(scene, renderer) {
  scene.environment = createRoomReflections(renderer);
  scene.environmentIntensity = 0.75;
  scene.add(new THREE.HemisphereLight('#fff3df', '#2c6b4a', 0.55));

  const lamp = new THREE.DirectionalLight('#ffe9c9', 3.1);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.radius = 5;
  scene.add(lamp, lamp.target);

  const HOME = new THREE.Vector3(-0.32, 1, -0.24).normalize(); // lámpara un poco arriba a la izquierda
  const DOWN = new THREE.Vector3(0, -1, 0);
  const sway = new THREE.Vector3(), direction = new THREE.Vector3();
  const turn = new THREE.Quaternion();

  return {
    resize(width, depth) {
      const r = Math.hypot(width, depth) / 2 + 1.2;
      Object.assign(lamp.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 40 });
      lamp.shadow.camera.updateProjectionMatrix();
    },
    /** La lámpara cuelga del techo real: al girar el teléfono, gira respecto a la mesa. */
    follow(gravity) {
      sway.set(gravity.x * 1.35, Math.min(gravity.y, -0.35), gravity.z * 1.35).normalize();
      turn.setFromUnitVectors(DOWN, sway);
      direction.copy(HOME).applyQuaternion(turn);
      direction.y = Math.max(direction.y, 0.4); // nunca rasante: las sombras se harían infinitas
      lamp.position.copy(direction.normalize()).multiplyScalar(18);
      scene.environmentRotation.setFromQuaternion(turn);
    },
  };
}
