import test from 'node:test';
import assert from 'node:assert/strict';
import { renderKnock, renderPlate } from '../src/synth.js';

const SR = 48000;
const rms = (a, from, to) => Math.sqrt(a.slice(from * SR, to * SR).reduce((s, v) => s + v * v, 0) / ((to - from) * SR));
/** Cruces por cero por segundo: medida sencilla de lo agudo que es un sonido. */
const brightness = (a) => { let n = 0; const m = SR * 0.03; for (let i = 1; i < m; i++) if (a[i] * a[i - 1] < 0) n++; return n / 0.03; };

test('sonidos válidos, normalizados y sin chasquido al terminar', () => {
  for (const s of [renderKnock('wood', SR), renderKnock('plastic', SR), renderPlate(0.3, 0.2, SR)]) {
    assert.ok(s.every(Number.isFinite));
    assert.ok(Math.abs(s.reduce((m, v) => Math.max(m, Math.abs(v)), 0) - 1) < 1e-6);
    assert.ok(s[0] === 0 && Math.abs(s.at(-1)) < 1e-4);
  }
});

// Hay variación aleatoria: umbrales muy por debajo del mínimo medido en 300 muestras (1,75 y 15,8).
test('cada material suena distinto', () => {
  const wood = renderKnock('wood', SR), plastic = renderKnock('plastic', SR), metal = renderPlate(0.3, 0.2, SR);
  assert.ok(brightness(plastic) > brightness(wood) * 1.2, 'el plástico es más agudo que la madera');
  assert.ok(rms(metal, 0.2, 0.25) > 8 * rms(wood, 0.2, 0.25), 'el metal sigue resonando');
});
