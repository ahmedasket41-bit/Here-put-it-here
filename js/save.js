// Versioned, validated persistence over localStorage.
// Note: browser localStorage is per-device and can be cleared by the user or
// private-browsing modes; the game must keep working when storage is unavailable.

const STORAGE_KEY_PREFIX = 'ahmed6_';

function storageAvailable() {
  try {
    const k = STORAGE_KEY_PREFIX + '__probe';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch (e) {
    return false;
  }
}

export class SaveManager {
  constructor(key, version, defaults) {
    this.key = STORAGE_KEY_PREFIX + key;
    this.version = version;
    this.defaults = defaults;
    this.available = storageAvailable();
  }

  load() {
    const safe = this._cloneDefaults();
    if (!this.available) return safe;
    try {
      const raw = window.localStorage.getItem(this.key);
      if (!raw) return safe;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return safe;
      if (data.v !== this.version) return this._migrate(data, safe);
      return this._validate(data, safe);
    } catch (e) {
      console.warn('[AHMED-6] save load failed, using defaults', e);
      return safe;
    }
  }

  save(data) {
    if (!this.available) return false;
    try {
      const payload = { ...this._validate(data, this._cloneDefaults()), v: this.version };
      window.localStorage.setItem(this.key, JSON.stringify(payload));
      return true;
    } catch (e) {
      console.warn('[AHMED-6] save write failed', e);
      return false;
    }
  }

  clear() {
    if (!this.available) return;
    try { window.localStorage.removeItem(this.key); } catch (e) { /* ignore */ }
  }

  _cloneDefaults() {
    return JSON.parse(JSON.stringify(this.defaults));
  }

  _validate(data, safe) {
    const out = safe;
    for (const k of Object.keys(safe)) {
      const dv = safe[k];
      const v = data[k];
      if (v === undefined) continue;
      if (typeof dv === 'number' && typeof v === 'number' && isFinite(v)) out[k] = v;
      else if (typeof dv === 'boolean' && typeof v === 'boolean') out[k] = v;
      else if (typeof dv === 'string' && typeof v === 'string') out[k] = v.slice(0, 512);
      else if (Array.isArray(dv) && Array.isArray(v)) out[k] = v.slice(0, 512);
      else if (dv !== null && typeof dv === 'object' && v && typeof v === 'object') {
        out[k] = { ...dv, ...v };
      }
    }
    return out;
  }

  _migrate(oldData, safe) {
    // v1 is the first schema; unknown future versions fall back to defaults
    // while preserving money/completed missions when they are recognisable.
    if (typeof oldData.money === 'number') safe.money = oldData.money;
    if (Array.isArray(oldData.completed)) safe.completed = oldData.completed;
    return safe;
  }
}
