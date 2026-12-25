/**
 * Síntesis modal: cada material es una suma de vibraciones que se apagan,
 * más un chasquido de ruido en el instante del golpe. Sin archivos de audio.
 * soft: 0 = ruido sordo, 1 = ruido brillante.
 */
const MATERIALS = {
  // Resina fenólica maciza: muy dura, agudísima y seca → «clac».
  ball: { length: 0.12, base: 2350, ratios: [1, 1.63, 2.41, 3.3], amps: [1, 0.8, 0.5, 0.3], decays: [0.011, 0.008, 0.005, 0.003], click: 0.8, clickTime: 0.0006, soft: 0.9 },
  // Tiza: ligera y porosa, casi todo ruido → «tic» áspero.
  chalk: { length: 0.1, base: 1500, ratios: [1, 1.9, 3.1], amps: [0.5, 0.35, 0.2], decays: [0.008, 0.005, 0.003], click: 1.4, clickTime: 0.003, soft: 0.45 },
  // Paño sobre tablero de madera: golpe sordo. Los modos de 300-600 Hz
  // dejan que se oiga también en el altavoz pequeño del teléfono.
  cloth: { length: 0.4, base: 150, ratios: [1, 2.1, 3.3, 4.4], amps: [0.5, 1, 0.85, 0.4], decays: [0.06, 0.042, 0.026, 0.014], click: 0.5, clickTime: 0.005, soft: 0.1 },
  // Banda de goma sobre el marco: más elástica y con algo más de cola.
  cushion: { length: 0.45, base: 215, ratios: [1, 1.7, 2.9, 4.7], amps: [0.6, 1, 0.65, 0.25], decays: [0.085, 0.05, 0.03, 0.018], click: 0.3, clickTime: 0.004, soft: 0.16 },
};
export const SOUNDS = Object.keys(MATERIALS);

export function render(name, sampleRate, random = Math.random) {
  const m = MATERIALS[name];
  const out = new Float32Array(Math.ceil(sampleRate * m.length));

  m.ratios.forEach((ratio, i) => {
    const freq = m.base * ratio * (1 + (random() - 0.5) * 0.05);
    const amp = m.amps[i] * (0.75 + random() * 0.5);
    const w = (2 * Math.PI * freq) / sampleRate, k = 1 / (m.decays[i] * sampleRate);
    for (let j = 0; j < out.length; j++) out[j] += amp * Math.exp(-j * k) * Math.sin(w * j);
  });

  let low = 0;
  const clickLength = Math.min(out.length, Math.ceil(m.clickTime * 7 * sampleRate));
  for (let j = 0; j < clickLength; j++) {
    low += (random() * 2 - 1 - low) * m.soft;
    out[j] += m.click * low * Math.exp(-j / (m.clickTime * sampleRate));
  }

  const attack = Math.round(sampleRate * 0.0003), release = Math.round(out.length * 0.15);
  let peak = 0;
  for (let j = 0; j < out.length; j++) {
    out[j] *= Math.min(1, j / attack, (out.length - 1 - j) / release);
    peak = Math.max(peak, Math.abs(out[j]));
  }
  return out.map((v) => v / peak);
}
