// Persistent, validated user settings.

import { SaveManager } from './save.js';
import { CONFIG } from './config.js';

const DEFAULTS = {
  quality: 1,            // 0 low, 1 medium, 2 high, 3 auto
  camSensitivity: 1.0,
  joySensitivity: 1.0,
  musicVolume: 0.6,
  sfxVolume: 0.8,
  showControls: true,
  showMinimap: true,
  autoAdapted: false,
};

const save = new SaveManager(CONFIG.settingsKey, 1, DEFAULTS);

export class Settings {
  constructor() {
    this.data = { ...DEFAULTS, ...save.load() };
    this.listeners = new Set();
  }

  get(key) { return this.data[key]; }

  set(key, value) {
    const validated = this._validateValue(key, value);
    if (validated === null) return false;
    this.data[key] = validated;
    this._persist();
    this.listeners.forEach((fn) => fn(key, validated));
    return true;
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  reset() {
    this.data = { ...DEFAULTS };
    this._persist();
    this.listeners.forEach((fn) => fn('*', null));
  }

  qualityPreset() {
    const names = ['low', 'medium', 'high'];
    return CONFIG.quality[this.data.quality === 3 ? 'medium' : names[this.data.quality]];
  }

  isAuto() { return this.data.quality === 3; }

  _persist() { save.save(this.data); }

  _validateValue(key, value) {
    switch (key) {
      case 'quality':
        return Number.isInteger(value) && value >= 0 && value <= 3 ? value : null;
      case 'camSensitivity':
      case 'joySensitivity':
        return typeof value === 'number' && isFinite(value) ? Math.min(2.5, Math.max(0.3, value)) : null;
      case 'musicVolume':
      case 'sfxVolume':
        return typeof value === 'number' && isFinite(value) ? Math.min(1, Math.max(0, value)) : null;
      case 'showControls':
      case 'showMinimap':
      case 'autoAdapted':
        return typeof value === 'boolean' ? value : null;
      default:
        return null;
    }
  }
}
