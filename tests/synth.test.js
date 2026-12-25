import test from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS, render } from '../src/synth.js';

const SR = 48000;
/** Azar con semilla: la prueba da siempre el mismo resultado. */
const seeded = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; };
/** Centro de masa del espectro, en Hz: lo agudo que es un sonido. */
function centroid(s) {
  let num = 0, den = 0;
  for (let f = 50; f < 12000; f += 50) {
    let re = 0, im = 0;
    for (let i = 0; i < 2400; i++) { const w = (2 * Math.PI * f * i) / SR; re += s[i] * Math.cos(w); im += s[i] * Math.sin(w); }
    const p = re * re + im * im;
    num += f * p; den += p;
  }
  return num / den;
}

test('sonidos válidos, normalizados y sin chasquido al terminar', () => {
  for (const name of SOUNDS) for (let seed = 1; seed < 6; seed++) {
    const s = render(name, SR, seeded(seed));
    assert.ok(s.every(Number.isFinite), name);
    assert.ok(Math.abs(s.reduce((m, v) => Math.max(m, Math.abs(v)), 0) - 1) < 1e-6, name);
    assert.ok(s[0] === 0 && Math.abs(s.at(-1)) < 1e-4, name);
  }
});

test('resina aguda; paño y banda sordos', () => {
  const c = Object.fromEntries(SOUNDS.map((n) => [n, centroid(render(n, SR, seeded(7)))]));
  assert.ok(c.ball > 2000);
  assert.ok(c.cloth < 500 && c.cushion < 700);
});
