// Small shared math / geometry helpers.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const dist2D = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);

export function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Merge many axis-aligned boxes (with per-face UV scaling so a repeating
 * facade texture keeps constant window density) into one BufferGeometry.
 * faces: geometry per box is generated manually — 24 verts, 12 tris.
 * Each item: { x,y,z, w,h,d, uvScale=3.2 }  (uvScale = world units per texture tile)
 */
export function mergeBoxes(items, uvScale = 3.2) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vBase = 0;

  for (const it of items) {
    const x0 = it.x - it.w / 2, x1 = it.x + it.w / 2;
    const y0 = it.y, y1 = it.y + it.h;
    const z0 = it.z - it.d / 2, z1 = it.z + it.d / 2;
    const s = it.uvScale || uvScale;

    // face: [normal, 4 corners (ccw), (u,v) extents]
    const faces = [
      { n: [1, 0, 0],  c: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], su: it.d / s, sv: it.h / s },
      { n: [-1, 0, 0], c: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], su: it.d / s, sv: it.h / s },
      { n: [0, 1, 0],  c: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], su: it.w / s, sv: it.d / s },
      { n: [0, -1, 0], c: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], su: it.w / s, sv: it.d / s },
      { n: [0, 0, 1],  c: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], su: it.w / s, sv: it.h / s },
      { n: [0, 0, -1], c: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], su: it.w / s, sv: it.h / s },
    ];
    for (const f of faces) {
      for (const c of f.c) { positions.push(c[0], c[1], c[2]); normals.push(f.n[0], f.n[1], f.n[2]); }
      uvs.push(0, 0, f.su, 0, f.su, f.sv, 0, f.sv);
      indices.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
      vBase += 4;
    }
  }

  const geo = {
    position: new Float32Array(positions),
    normal: new Float32Array(normals),
    uv: new Float32Array(uvs),
    index: vBase > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
  };
  return geo;
}

/** Build a canvas texture via a draw callback. Returns { canvas, ctx } for further use. */
export function makeCanvas(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  return canvas;
}
