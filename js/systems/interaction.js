// Reusable interaction system: registry of interactables, nearest-in-range
// detection, prompt display, and edge-triggered activation.

import { clamp } from '../utils.js';

export class InteractionSystem {
  constructor() {
    this.interactables = new Map(); // id -> { id, x, z, radius, label, action, enabled }
    this.active = null;
    this._cooldown = 0;
  }

  register(def) {
    if (!def.id || typeof def.action !== 'function') return null;
    const item = {
      id: def.id,
      x: def.x || 0,
      z: def.z || 0,
      radius: def.radius || 3.4,
      label: def.label || 'تفاعل',
      getPos: def.getPos || null,   // dynamic position (e.g. vehicle)
      action: def.action,
      enabled: def.enabled !== false,
      once: !!def.once,
    };
    this.interactables.set(def.id, item);
    return item;
  }

  unregister(id) { this.interactables.delete(id); }
  setEnabled(id, enabled) {
    const it = this.interactables.get(id);
    if (it) it.enabled = enabled;
  }

  update(dt, px, pz, promptEl) {
    this._cooldown = Math.max(0, this._cooldown - dt);
    let best = null, bestD = Infinity;
    for (const it of this.interactables.values()) {
      if (!it.enabled) continue;
      const ix = it.getPos ? it.getPos().x : it.x;
      const iz = it.getPos ? it.getPos().z : it.z;
      const d = Math.hypot(px - ix, pz - iz);
      if (d < it.radius && d < bestD) { best = it; bestD = d; }
    }
    this.active = best;
    if (promptEl) {
      if (best && this._cooldown === 0) {
        promptEl.textContent = best.label;
        promptEl.classList.add('visible');
      } else {
        promptEl.classList.remove('visible');
      }
    }
    return best;
  }

  /** Try to activate the current interactable. Returns true on success. */
  tryActivate() {
    if (!this.active || this._cooldown > 0) return false;
    const it = this.active;
    this._cooldown = 0.4;             // prevent one-touch double activation
    if (it.once) this.setEnabled(it.id, false);
    it.action(it);
    return true;
  }

  distanceTo(px, pz) {
    if (!this.active) return Infinity;
    const ix = this.active.getPos ? this.active.getPos().x : this.active.x;
    const iz = this.active.getPos ? this.active.getPos().z : this.active.z;
    return clamp(Math.hypot(px - ix, pz - iz), 0, 9999);
  }
}
