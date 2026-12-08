// Procedural canvas textures — the project ships zero external image assets,
// so every texture is generated at load time.

import * as THREE from 'three';
import { makeCanvas } from '../utils.js';

function tex(canvas, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Asphalt with faint noise
export function asphaltTexture() {
  return tex(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1a1c20';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const g = 22 + Math.random() * 26;
      ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }));
}

// Road with center dashes + edge lines (tiles along road length)
export function roadTexture(dashed = true) {
  return tex(makeCanvas(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1a1c20';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 350; i++) {
      const g = 20 + Math.random() * 24;
      ctx.fillStyle = `rgb(${g},${g},${g + 4})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    ctx.fillStyle = '#c8c8c8';
    ctx.globalAlpha = 0.85;
    ctx.fillRect(4, 0, 3, h);              // left edge line
    ctx.fillRect(w - 7, 0, 3, h);          // right edge line
    if (dashed) {
      ctx.fillStyle = '#b09030';
      for (let y = 0; y < h; y += 64) ctx.fillRect(w / 2 - 2, y, 4, 34);
    }
    ctx.globalAlpha = 1;
  }), 1, 1);
}

// Intersection: asphalt + crosswalk stripes on all four sides
export function intersectionTexture() {
  return tex(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1a1c20';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      const g = 20 + Math.random() * 24;
      ctx.fillStyle = `rgb(${g},${g},${g + 4})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    ctx.fillStyle = 'rgba(210,210,210,0.75)';
    const stripe = 12, gap = 12;
    for (let x = 30; x < w - 30; x += stripe + gap) {
      ctx.fillRect(x, 6, stripe, 24);
      ctx.fillRect(x, h - 30, stripe, 24);
      ctx.fillRect(6, x, 24, stripe);
      ctx.fillRect(w - 30, x, 24, stripe);
    }
  }));
}

// Building facade: window grid with randomized lit windows.
// Returns { map, emissiveMap } pair.
export function facadeTexture(style) {
  const canvas = makeCanvas(256, 256, () => {});
  const glow = makeCanvas(256, 256, () => {});
  const ctx = canvas.getContext('2d');
  const gtx = glow.getContext('2d');

  const styles = {
    office:  { wall: '#23262c', win: '#0d1016', frame: '#31353d', cols: 6, rows: 8, litColor: [255, 214, 150], litP: 0.45 },
    glass:   { wall: '#1c2b33', win: '#0a141a', frame: '#2c4652', cols: 8, rows: 10, litColor: [160, 220, 255], litP: 0.5 },
    hotel:   { wall: '#2e2620', win: '#120e0a', frame: '#4a3c2c', cols: 5, rows: 7, litColor: [255, 196, 120], litP: 0.6 },
    house:   { wall: '#33302c', win: '#141210', frame: '#4a4640', cols: 3, rows: 3, litColor: [255, 214, 150], litP: 0.55 },
    industrial: { wall: '#2a2c2a', win: '#101210', frame: '#3c403c', cols: 4, rows: 2, litColor: [200, 220, 230], litP: 0.3 },
    luxury:  { wall: '#1e1e22', win: '#0b0b0e', frame: '#5a2a30', cols: 6, rows: 12, litColor: [255, 170, 160], litP: 0.4 },
  };
  const s = styles[style] || styles.office;

  ctx.fillStyle = s.wall;
  ctx.fillRect(0, 0, 256, 256);
  gtx.fillStyle = '#000';
  gtx.fillRect(0, 0, 256, 256);

  const cw = 256 / s.cols, ch = 256 / s.rows;
  const wx = cw * 0.22, wy = ch * 0.24;
  const ww = cw - wx * 2, wh = ch - wy * 2;

  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const x = c * cw + wx, y = r * ch + wy;
      ctx.fillStyle = s.frame;
      ctx.fillRect(x - 2, y - 2, ww + 4, wh + 4);
      ctx.fillStyle = s.win;
      ctx.fillRect(x, y, ww, wh);
      const lit = Math.random() < s.litP;
      if (lit) {
        const warm = Math.random() < 0.75;
        const col = warm ? s.litColor : [150, 200, 235];
        const a = 0.5 + Math.random() * 0.5;
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${a})`;
        ctx.fillRect(x, y, ww, wh);
        gtx.fillStyle = `rgb(${Math.floor(col[0] * a)},${Math.floor(col[1] * a)},${Math.floor(col[2] * a)})`;
        gtx.fillRect(x, y, ww, wh);
      }
    }
  }
  return { map: tex(canvas), emissiveMap: tex(glow) };
}

// Water: dark blue with subtle horizontal ripple streaks
export function waterTexture() {
  const t = tex(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0a1622';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const a = 0.04 + Math.random() * 0.08;
      ctx.strokeStyle = `rgba(120,170,220,${a})`;
      ctx.beginPath();
      const y = Math.random() * h;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y);
      ctx.stroke();
    }
  }));
  return t;
}

// AHMED-6 vehicle plate
export function plateTexture() {
  const t = tex(makeCanvas(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#0c0c0e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d11f2c';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#e8e8e8';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AHMED-6', w / 2, h / 2);
  }));
  return t;
}

// Red dragon-inspired emblem for the character's chest
export function emblemTexture() {
  const t = tex(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#d11f2c';
    // stylized dragon: sinuous S-body + head wedge + wing strokes
    ctx.beginPath();
    ctx.moveTo(64, 100);
    ctx.bezierCurveTo(20, 84, 30, 44, 64, 52);
    ctx.bezierCurveTo(98, 60, 100, 30, 74, 24);
    ctx.bezierCurveTo(96, 18, 116, 30, 108, 50);
    ctx.bezierCurveTo(100, 70, 78, 72, 64, 64);
    ctx.bezierCurveTo(48, 56, 44, 82, 70, 90);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(74, 24); ctx.lineTo(88, 10); ctx.lineTo(92, 28); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(30, 60); ctx.lineTo(10, 44); ctx.lineTo(26, 76); ctx.closePath(); ctx.fill();
  }));
  return t;
}

// Neon sign texture with Arabic/Latin text
export function signTexture(text, color = '#ff2438') {
  const t = tex(makeCanvas(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = color;
    ctx.font = 'bold 52px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.fillText(text, w / 2, h / 2 + 2);
  }));
  return t;
}
