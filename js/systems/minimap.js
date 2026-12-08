// Minimap + full-screen map. Roads and water are pre-rendered once to an
// offscreen canvas; per-frame work is a cheap rotated blit. Both views share
// the same world-to-map transform so coordinates always agree.

import { CONFIG } from '../config.js';

const MAP_SCALE = 0.42;          // map px per world unit
const WORLD_HALF = CONFIG.world.half;

export class Minimap {
  constructor() {
    this.staticCanvas = null;
    this.minimapEl = document.getElementById('minimap');
    this.minimapCtx = this.minimapEl?.getContext('2d');
    this.mapScreen = document.getElementById('map-screen');
    this.mapCanvas = document.getElementById('map-canvas');
    this.mapCtx = this.mapCanvas?.getContext('2d');
    this.waypoint = null;
    this.rotate = true;
  }

  worldToMap(x, z) {
    return {
      x: (x + WORLD_HALF + 60) * MAP_SCALE + 30,
      y: (z + WORLD_HALF) * MAP_SCALE,
    };
  }

  buildStatic() {
    const w = Math.ceil((2 * WORLD_HALF + 120) * MAP_SCALE);
    const h = Math.ceil((2 * WORLD_HALF + 40) * MAP_SCALE);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    // background (city ground)
    ctx.fillStyle = '#101216';
    ctx.fillRect(0, 0, w, h);

    // water
    const shore = this.worldToMap(CONFIG.world.westEdge, 0).x;
    ctx.fillStyle = '#0d1b2c';
    ctx.fillRect(0, 0, shore, h);

    // blocks (subtle)
    ctx.fillStyle = '#191c22';
    for (const b of this._blocks || []) {
      const p = this.worldToMap(b.x - b.w / 2, b.z - b.d / 2);
      ctx.fillRect(p.x, p.y, b.w * MAP_SCALE, b.d * MAP_SCALE);
    }

    // roads
    ctx.strokeStyle = '#3a3e46';
    ctx.lineWidth = 2;
    for (const r of CONFIG.roadsNS) {
      const a = this.worldToMap(r.x, -WORLD_HALF);
      const b = this.worldToMap(r.x, WORLD_HALF);
      ctx.lineWidth = Math.max(2, r.w * MAP_SCALE);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (const r of CONFIG.roadsEW) {
      const a = this.worldToMap(CONFIG.world.westEdge, r.z);
      const b = this.worldToMap(WORLD_HALF, r.z);
      ctx.lineWidth = Math.max(2, r.w * MAP_SCALE);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // landmarks
    const drawIcon = (x, z, color, size = 4) => {
      const p = this.worldToMap(x, z);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, Math.PI * 2); ctx.fill();
    };
    drawIcon(CONFIG.ferrisWheel.x, CONFIG.ferrisWheel.z, '#e6b34a', 5);
    drawIcon(CONFIG.helipad.x, CONFIG.helipad.z, '#7ad7ff', 4);
    drawIcon(CONFIG.marina.dockX - 20, -130, '#4ac2e6', 4);

    this.staticCanvas = c;
    if (this.mapCanvas) { this.mapCanvas.width = w; this.mapCanvas.height = h; }
  }

  setBlocks(blocks) { this._blocks = blocks; }

  setWaypoint(p) { this.waypoint = p; }

  /** Rotate-and-crop blit for the circular minimap. */
  drawMinimap(playerPos, playerHeading, missionMarker) {
    if (!this.minimapCtx || !this.staticCanvas) return;
    const ctx = this.minimapCtx;
    const size = this.minimapEl.width;
    const zoom = 2.2;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    ctx.clip();

    const pp = this.worldToMap(playerPos.x, playerPos.z);
    ctx.translate(size / 2, size / 2);
    if (this.rotate) ctx.rotate(Math.PI - playerHeading);
    ctx.scale(zoom, zoom);
    ctx.translate(-pp.x, -pp.y);
    ctx.drawImage(this.staticCanvas, 0, 0);
    ctx.restore();

    const blip = (wx, wz, color, r = 4) => {
      const mp = this.worldToMap(wx, wz);
      ctx.save();
      ctx.translate(size / 2, size / 2);
      if (this.rotate) ctx.rotate(Math.PI - playerHeading);
      ctx.scale(zoom, zoom);
      ctx.translate(-pp.x, -pp.y);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(mp.x, mp.y, r / zoom, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    if (missionMarker) blip(missionMarker.x, missionMarker.z, '#ff2438', 5);
    if (this.waypoint) blip(this.waypoint.x, this.waypoint.z, '#e6b34a', 5);

    // player arrow (always center, always up when rotating)
    ctx.save();
    ctx.translate(size / 2, size / 2);
    if (!this.rotate) ctx.rotate(Math.PI - playerHeading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6); ctx.lineTo(4.4, 5); ctx.lineTo(0, 2.6); ctx.lineTo(-4.4, 5);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /** Full map screen; returns tap→world mapping for waypoints. */
  drawFullMap(playerPos, playerHeading, missionMarker) {
    if (!this.mapCtx || !this.staticCanvas) return null;
    const ctx = this.mapCtx;
    const w = this.mapCanvas.width, h = this.mapCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.staticCanvas, 0, 0);

    const dot = (wx, wz, color, r, label) => {
      const p = this.worldToMap(wx, wz);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      if (label) {
        ctx.fillStyle = '#dfe3ea';
        ctx.font = '12px Tahoma, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, p.x, p.y - r - 5);
      }
    };

    if (missionMarker) dot(missionMarker.x, missionMarker.z, '#ff2438', 7, 'المهمة');
    if (this.waypoint) dot(this.waypoint.x, this.waypoint.z, '#e6b34a', 6, 'الوجهة');
    dot(CONFIG.ferrisWheel.x, CONFIG.ferrisWheel.z, '#e6b34a', 5, 'الملاهي');
    dot(CONFIG.helipad.x, CONFIG.helipad.z, '#7ad7ff', 5, 'الهليكوبتر');
    dot(CONFIG.marina.dockX - 20, -130, '#4ac2e6', 5, 'المارينا');
    dot(playerPos.x, playerPos.z, '#ffffff', 6);

    // district labels
    ctx.fillStyle = 'rgba(220,224,232,0.75)';
    ctx.font = 'bold 13px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    const label = (x, z, t) => {
      const p = this.worldToMap(x, z);
      ctx.fillText(t, p.x, p.y);
    };
    label(120, -100, 'وسط المدينة');
    label(200, 340, 'الحي السكني');
    label(150, -440, 'الحي الصناعي');
    label(-120, 380, 'حي الترفيه');
    label(380, 60, 'المنطقة التجارية');
    label(-330, 60, 'الواجهة البحرية');

    return (clientX, clientY) => {
      const rect = this.mapCanvas.getBoundingClientRect();
      const mx = (clientX - rect.left) * (w / rect.width);
      const my = (clientY - rect.top) * (h / rect.height);
      return {
        x: (mx - 30) / MAP_SCALE - WORLD_HALF - 60,
        z: my / MAP_SCALE - WORLD_HALF,
      };
    };
  }

  dispose() {
    this.staticCanvas = null;
  }
}
