/**
 * Síntesis modal: cada material es una suma de vibraciones que se apagan,
 * más un chasquido de ruido en el instante del golpe. Sin archivos de audio.
 */
const KNOCKS = {
  // Madera: pocos modos, graves y muy amortiguados → «toc».
  wood: { base: 560, ratios: [1, 2.76, 5.4, 8.9], amps: [1, 0.55, 0.28, 0.12], decays: [0.05, 0.026, 0.013, 0.007], click: 0.35, clickTime: 0.003, soft: 0.25 },
  // Plástico hueco: agudo y seco → «tac».
  plastic: { base: 1180, ratios: [1, 1.52, 2.31, 3.4, 4.6], amps: [0.9, 0.8, 0.6, 0.45, 0.3], decays: [0.026, 0.021, 0.016, 0.011, 0.008], click: 0.7, clickTime: 0.0012, soft: 0.9 },
};

function finish(out, sampleRate) {
  const attack = Math.round(sampleRate * 0.0005), release = Math.round(out.length * 0.15);
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] *= Math.min(1, i / attack, (out.length - 1 - i) / release);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] /= peak;
  return out;
}

function addMode(out, sampleRate, freq, amp, decay, phase = 0) {
  if (freq > sampleRate * 0.45) return;
  const w = (2 * Math.PI * freq) / sampleRate, k = 1 / (decay * sampleRate);
  for (let i = 0; i < out.length; i++) out[i] += amp * Math.exp(-i * k) * Math.sin(w * i + phase);
}

function addClick(out, sampleRate, amp, time, soft) {
  let low = 0;
  const n = Math.min(out.length, Math.ceil(time * 7 * sampleRate));
  for (let i = 0; i < n; i++) {
    low += (Math.random() * 2 - 1 - low) * soft; // soft bajo = ruido más sordo
    out[i] += amp * low * Math.exp(-i / (time * sampleRate));
  }
}

/** Golpe propio del objeto. */
export function renderKnock(material, sampleRate) {
  const m = KNOCKS[material];
  const out = new Float32Array(Math.ceil(sampleRate * 0.3));
  m.ratios.forEach((r, i) => {
    const vary = 1 + (Math.random() - 0.5) * 0.05;
    addMode(out, sampleRate, m.base * r * vary, m.amps[i] * (0.75 + Math.random() * 0.5), m.decays[i]);
  });
  addClick(out, sampleRate, m.click, m.clickTime, m.soft);
  return finish(out, sampleRate);
}

/** Resonancia de la bandeja: modos de una placa rectangular golpeada en (px, py), de 0 a 1. */
export function renderPlate(px, py, sampleRate) {
  const out = new Float32Array(Math.ceil(sampleRate * 1.3));
  for (let m = 1; m <= 6; m++) for (let n = 1; n <= 5; n++) {
    const freq = 62 * (m * m + 2.35 * n * n);
    if (freq > 6500) continue;
    const where = Math.sin(m * Math.PI * px) * Math.sin(n * Math.PI * py);
    addMode(out, sampleRate, freq, where / Math.sqrt(m * n), 0.34 / (1 + freq / 1500), Math.random() * 0.4);
  }
  addClick(out, sampleRate, 0.25, 0.002, 0.7);
  return finish(out, sampleRate);
}
