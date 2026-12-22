import * as THREE from 'three';

export interface SignOpts { w?: number; h?: number; bg?: string; fg?: string; stroke?: string; size?: number; border?: string; rust?: boolean }
const cache = new Map<string, THREE.CanvasTexture>();

/** Текстова вивіска на canvas. Новий рядок - символ \n. */
export function signTexture(text: string, o: SignOpts = {}) {
  const key = text + JSON.stringify(o);
  const hit = cache.get(key);
  if (hit) return hit;
  const w = o.w ?? 512, h = o.h ?? 128;
  let size = o.size ?? 72;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); }
  g.font = `${size}px "Russo One", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = text.split('\n');
  // Довгий напис стискаємо, щоб він не вилазив за край
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > w * 0.92) { size *= (w * 0.92) / widest; g.font = `${size}px "Russo One", sans-serif`; }
  lines.forEach((l, i) => {
    const y = h / 2 + (i - (lines.length - 1) / 2) * size * 1.08 + size * 0.04;
    if (o.stroke) { g.lineWidth = size * 0.16; g.lineJoin = 'round'; g.strokeStyle = o.stroke; g.strokeText(l, w / 2, y); }
    g.fillStyle = o.fg ?? '#fff';
    g.fillText(l, w / 2, y);
  });
  if (o.rust) for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${60 + ((i * 37) % 60)},${30 + ((i * 13) % 25)},15,${0.12 + ((i * 7) % 10) / 40})`;
    g.beginPath();
    g.arc((i * 97) % w, (i * 61) % h, 3 + ((i * 29) % 16), 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
