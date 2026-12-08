// Collision world: static AABBs registered in a uniform spatial hash.
// Circle-vs-AABB resolution for the player and vehicles, plus a coarse
// segment test used by the camera to avoid entering buildings.

export class CollisionWorld {
  constructor(cellSize = 80) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.boxes = [];
  }

  addBox(minX, minZ, maxX, maxZ, tag = 'building') {
    const box = { minX, minZ, maxX, maxZ, tag, id: this.boxes.length };
    this.boxes.push(box);
    const c0x = Math.floor(minX / this.cellSize), c1x = Math.floor(maxX / this.cellSize);
    const c0z = Math.floor(minZ / this.cellSize), c1z = Math.floor(maxZ / this.cellSize);
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const key = cx + ',' + cz;
        let arr = this.cells.get(key);
        if (!arr) { arr = []; this.cells.set(key, arr); }
        arr.push(box);
      }
    }
    return box;
  }

  _near(x, z, pad = 0) {
    const out = [];
    const seen = new Set();
    const c0x = Math.floor((x - pad) / this.cellSize), c1x = Math.floor((x + pad) / this.cellSize);
    const c0z = Math.floor((z - pad) / this.cellSize), c1z = Math.floor((z + pad) / this.cellSize);
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const arr = this.cells.get(cx + ',' + cz);
        if (!arr) continue;
        for (const b of arr) if (!seen.has(b.id)) { seen.add(b.id); out.push(b); }
      }
    }
    return out;
  }

  /**
   * Resolve a circle (x, z, radius) against static boxes.
   * Mutates and returns { x, z, hit, nx, nz } where (nx, nz) is the last
   * push-out normal (used for bounce / slide feedback).
   */
  resolveCircle(x, z, radius) {
    let hit = false, nx = 0, nz = 0;
    for (const b of this._near(x, z, radius + 1)) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 > radius * radius) continue;
      hit = true;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
        nx = dx / d; nz = dz / d;
      } else {
        // center inside a box: push out along the smallest axis
        const dl = x - b.minX, dr = b.maxX - x, dt = z - b.minZ, db = b.maxZ - z;
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) { x = b.minX - radius; nx = -1; nz = 0; }
        else if (m === dr) { x = b.maxX + radius; nx = 1; nz = 0; }
        else if (m === dt) { z = b.minZ - radius; nx = 0; nz = -1; }
        else { z = b.maxZ + radius; nx = 0; nz = 1; }
      }
    }
    return { x, z, hit, nx, nz };
  }

  /** Coarse camera-segment test: is any sample point inside a box? */
  segmentBlocked(x0, z0, x1, z1, y0 = 0, y1 = 0) {
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = y0 + (y1 - y0) * t;
      for (const b of this._near(x, z, 0.4)) {
        if (x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3) {
          if (b.height === undefined || y < b.height) return true;
        }
      }
    }
    return false;
  }
}
