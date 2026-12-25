import test from 'node:test';
import assert from 'node:assert/strict';
import { gravityFromOrientation as g, gravityOnTable, createShakeDetector } from '../src/sensors.js';

const near = (v, [x, y, z]) => {
  for (const [a, b] of [[v.x, x], [v.y, y], [v.z, z]]) assert.ok(Math.abs(a - b) < 1e-9, `${JSON.stringify(v)} ≠ ${[x, y, z]}`);
};

test('gravedad según la postura del teléfono', () => {
  near(g(0, 0), [0, 0, -1]);        // sobre la mesa, pantalla arriba
  near(g(90, 0), [0, -1, 0]);       // de pie
  near(g(0, 90), [1, 0, 0]);        // apoyado en el canto derecho
  near(g(180, 0), [0, 0, 1]);       // boca abajo
  near(g(0, -90, 90), [0, -1, 0]);  // horizontal girado a la izquierda
  near(g(0, 90, 270), [0, -1, 0]);  // horizontal girado a la derecha
});

test('sacudida: exige vaivén y respeta la pausa', () => {
  const shake = createShakeDetector();
  assert.equal(shake({ x: 5, y: 0, z: 0 }, 0), false);
  assert.equal(shake({ x: 20, y: 0, z: 0 }, 100), false);
  assert.equal(shake({ x: 20, y: 0, z: 0 }, 120), false);
  assert.equal(shake({ x: -20, y: 0, z: 0 }, 250), true);
  assert.equal(shake({ x: 20, y: 0, z: 0 }, 300), false);
  assert.equal(shake({ x: -20, y: 0, z: 0 }, 400), false);
});

test('a 35° la mesa está plana, y se inclina hacia donde se inclina el teléfono', () => {
  near(gravityOnTable(g(35, 0)), [0, -1, 0]);
  near(gravityOnTable(g(0, -90 + 1e-12, 90)), gravityOnTable(g(90, 0)) && Object.values(gravityOnTable(g(90, 0)))); // igual en horizontal
  assert.ok(gravityOnTable(g(60, 0)).z > 0.3, 'más levantado: ruedan hacia quien juega');
  assert.ok(gravityOnTable(g(10, 0)).z < -0.3, 'más tumbado: ruedan hacia el fondo');
  assert.ok(gravityOnTable(g(35, 25)).x > 0.2, 'a la derecha');
  near(gravityOnTable(g(36, 0)), [0, -Math.cos(Math.PI / 180), 0]); // el pulso de la mano no cuenta
});
