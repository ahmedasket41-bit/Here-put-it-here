// Centralized audio manager.
// No external audio assets ship with this project, so ALL sounds are
// synthesized with WebAudio. This is an honest procedural fallback, not
// loaded samples. Audio starts only after a user gesture (browser policy).

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.engine = null;
    this.musicTimer = null;
    this.enabled = false;
    this.muted = false;
  }

  // Must be called from inside a user-gesture handler.
  init(settings) {
    if (this.enabled) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { console.warn('[AHMED-6] WebAudio unavailable'); return; }
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.setVolumes(settings);
      this.enabled = true;
      this._startMusic();
    } catch (e) {
      console.warn('[AHMED-6] audio init failed', e);
    }
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }

  setVolumes(settings) {
    if (!this.ctx) return;
    this.muted = settings.get('musicVolume') === 0 && settings.get('sfxVolume') === 0;
    this.master.gain.value = this.muted ? 0 : 1;
    this.musicGain.gain.value = settings.get('musicVolume') * 0.35;
    this.sfxGain.gain.value = settings.get('sfxVolume');
  }

  // --- procedural ambient music: slow dark pad, chord change every 8s ---
  _startMusic() {
    if (!this.enabled || this.musicTimer) return;
    const chords = [
      [110.0, 130.8, 164.8], [98.0, 116.5, 146.8],
      [87.3, 110.0, 130.8], [103.8, 123.5, 155.6],
    ];
    let chordIdx = 0;
    const voices = [];
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filt = this.ctx.createBiquadFilter();
      osc.type = 'triangle';
      filt.type = 'lowpass';
      filt.frequency.value = 480;
      gain.gain.value = 0.0001;
      osc.connect(filt); filt.connect(gain); gain.connect(this.musicGain);
      osc.start();
      voices.push({ osc, gain });
    }
    const applyChord = () => {
      const chord = chords[chordIdx % chords.length];
      chordIdx++;
      const now = this.ctx.currentTime;
      voices.forEach((v, i) => {
        v.osc.frequency.setTargetAtTime(chord[i], now, 1.2);
        v.gain.gain.setTargetAtTime(0.09, now, 2.0);
      });
    };
    applyChord();
    this.musicTimer = setInterval(applyChord, 8000);
  }

  // --- engine loop: pitch tracks speed, plays only while driving ---
  startEngine() {
    if (!this.enabled || this.engine) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    osc.type = 'sawtooth'; osc2.type = 'square';
    osc.frequency.value = 55; osc2.frequency.value = 27;
    filt.type = 'lowpass'; filt.frequency.value = 420;
    gain.gain.value = 0.0001;
    osc.connect(filt); osc2.connect(filt); filt.connect(gain); gain.connect(this.sfxGain);
    osc.start(); osc2.start();
    this.engine = { osc, osc2, gain };
  }

  updateEngine(speed01, active) {
    if (!this.engine || !this.ctx) return;
    const now = this.ctx.currentTime;
    const target = active ? 0.05 + speed01 * 0.09 : 0.0001;
    this.engine.gain.gain.setTargetAtTime(target, now, 0.1);
    this.engine.osc.frequency.setTargetAtTime(55 + speed01 * 130, now, 0.08);
    this.engine.osc2.frequency.setTargetAtTime(27 + speed01 * 65, now, 0.08);
  }

  stopEngine() {
    if (!this.engine) return;
    const e = this.engine;
    this.engine = null;
    e.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    setTimeout(() => { try { e.osc.stop(); e.osc2.stop(); } catch (err) { /* stopped */ } }, 300);
  }

  // --- one-shot SFX ---
  _blip(freq, dur, type = 'sine', vol = 0.2, sweepTo = null) {
    if (!this.enabled || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    if (sweepTo) osc.frequency.exponentialRampToValueAtTime(sweepTo, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain); gain.connect(this.sfxGain);
    osc.start(now); osc.stop(now + dur + 0.05);
  }

  uiClick() { this._blip(700, 0.06, 'square', 0.08); }
  uiOpen() { this._blip(420, 0.12, 'sine', 0.12, 620); }
  notify() { this._blip(520, 0.18, 'sine', 0.16); setTimeout(() => this._blip(780, 0.22, 'sine', 0.14), 140); }
  missionDone() {
    this._blip(523, 0.16, 'sine', 0.16);
    setTimeout(() => this._blip(659, 0.16, 'sine', 0.16), 150);
    setTimeout(() => this._blip(784, 0.3, 'sine', 0.18), 300);
  }
  cash() { this._blip(980, 0.1, 'triangle', 0.18, 1400); }
  checkpoint() { this._blip(880, 0.12, 'sine', 0.15, 1200); }
  jump() { this._blip(300, 0.1, 'sine', 0.06, 420); }
  land() { this._blip(180, 0.08, 'sine', 0.06, 120); }
  crash() { this._blip(90, 0.25, 'sawtooth', 0.2, 45); }

  dispose() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.stopEngine();
    if (this.ctx) { try { this.ctx.close(); } catch (e) { /* ignore */ } }
    this.ctx = null;
    this.enabled = false;
  }
}
