import * as THREE from 'three';

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Vetas a lo largo de x; el tono lo pone el color del material. */
export const woodGrain = () => canvasTexture(512, 256, (g, w, h) => {
  g.fillStyle = '#f2f2f2';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * h, amp = 1 + Math.random() * 4, phase = Math.random() * 6.28;
    g.strokeStyle = `rgba(50,22,8,${0.08 + Math.random() * 0.3})`;
    g.lineWidth = 0.6 + Math.random() * 2.4;
    g.beginPath();
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 + phase) * amp);
    g.stroke();
  }
});

/** Paño: fibras cortas en todas direcciones, sin brillo. */
export const felt = () => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#e4e4e4';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.28;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(90,90,90,.16)';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
    g.stroke();
  }
});

const BALL_COLORS = ['#f2b705', '#1d4fb8', '#d3261f', '#5b2a86', '#ee6a1a', '#0f7a45', '#7a1f23', '#161616'];
const IVORY = '#f8f3e4';

/** 0 = blanca, 1-7 lisas, 8 negra, 9-15 rayadas. */
export const ballTexture = (number) => canvasTexture(512, 256, (g, w, h) => {
  const color = BALL_COLORS[(number - 1) % 8];
  g.fillStyle = number === 0 || number > 8 ? IVORY : color;
  g.fillRect(0, 0, w, h);
  if (number > 8) {
    g.fillStyle = color;
    g.fillRect(0, h * 0.24, w, h * 0.52);
  }
  for (const x of [w * 0.25, w * 0.75]) {
    g.fillStyle = number === 0 ? '#d3261f' : IVORY;
    g.beginPath();
    g.arc(x, h / 2, number === 0 ? 7 : 36, 0, Math.PI * 2);
    g.fill();
    if (number === 0) continue;
    g.fillStyle = '#161616';
    g.font = '700 44px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(number, x, h / 2 + 2);
    if (number === 6 || number === 9) g.fillRect(x - 12, h / 2 + 20, 24, 4); // para no confundirlas al girar
  }
});

/** Cara superior de la tiza, gastada en el centro por el taco. */
export const chalkTop = () => canvasTexture(128, 128, (g, w, h) => {
  g.fillStyle = '#5fa8e0';
  g.fillRect(0, 0, w, h);
  const worn = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.4);
  worn.addColorStop(0, '#245f96');
  worn.addColorStop(0.8, '#3f86c2');
  worn.addColorStop(1, '#5fa8e0');
  g.fillStyle = worn;
  g.fillRect(0, 0, w, h);
});

/** Mancha suave de oclusión bajo cada objeto. */
export const contactShade = () => canvasTexture(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(0,20,10,.95)');
  r.addColorStop(0.35, 'rgba(0,20,10,.6)');
  r.addColorStop(1, 'rgba(0,20,10,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, w, w);
});

/** Oscurecimiento del paño junto a las bandas: refuerza la profundidad. */
export const edgeShade = (width, depth) => canvasTexture(256, 256, (g, n) => {
  const reach = 0.8; // metros
  for (const [x0, y0, x1, y1] of [[0, 0, reach / width, 0], [1, 0, 1 - reach / width, 0], [0, 0, 0, reach / depth], [0, 1, 0, 1 - reach / depth]]) {
    const r = g.createLinearGradient(x0 * n, y0 * n, x1 * n, y1 * n);
    r.addColorStop(0, 'rgba(0,20,10,.5)');
    r.addColorStop(0.4, 'rgba(0,20,10,.17)');
    r.addColorStop(1, 'rgba(0,20,10,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, n, n);
  }
});
