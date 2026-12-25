import * as THREE from 'three';

function canvasTexture(size, draw, color) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Vetas claras y oscuras; el tono lo pone el color del material. */
export const woodGrain = () => canvasTexture(256, (g, n) => {
  g.fillStyle = '#f2f2f2';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 46; i++) {
    const y = Math.random() * n, amp = 2 + Math.random() * 5, phase = Math.random() * 6.28;
    g.strokeStyle = `rgba(70,38,14,${0.08 + Math.random() * 0.3})`;
    g.lineWidth = 0.6 + Math.random() * 2.6;
    g.beginPath();
    for (let x = 0; x <= n; x += 8) g.lineTo(x, y + Math.sin((x / n) * Math.PI * 2 + phase) * amp);
    g.stroke();
  }
}, true);

/** Metal cepillado: rayas finas que varían la rugosidad. */
export const brushed = () => canvasTexture(512, (g, n) => {
  g.fillStyle = '#8c8c8c';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) {
    const v = 90 + Math.random() * 110;
    g.fillStyle = `rgba(${v},${v},${v},.35)`;
    g.fillRect(Math.random() * n - 60, Math.random() * n, 60 + Math.random() * 260, 1);
  }
}, false);
