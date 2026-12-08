// Touch-first input: virtual joystick, camera drag area, action buttons,
// with a keyboard fallback for desktop testing. Uses Pointer Events so
// multi-touch (move + look simultaneously) works reliably on Android.

export class Input {
  constructor(dom) {
    this.dom = dom;
    this.mode = 'foot';                 // 'foot' | 'drive'
    this.move = { x: 0, y: 0 };         // joystick vector, y+ = forward
    this.look = { dx: 0, dy: 0 };       // consumed camera deltas each frame
    this.held = new Set();              // held button names
    this.pressed = new Set();           // edge-triggered button names this frame
    this.keys = new Set();

    this._joyId = null;
    this._lookId = null;
    this._joyCenter = { x: 0, y: 0 };
    this._joyRadius = 62;
    this._sensitivity = 1.0;
    this._handlers = [];
  }

  init(settings) {
    this.settings = settings;
    this._bindJoystick();
    this._bindLook();
    this._bindButtons();
    this._bindKeyboard();
    this.setMode(this.mode);
    settings.onChange((key) => {
      if (key === 'joySensitivity' || key === '*') {
        this._sensitivity = settings.get('joySensitivity');
      }
    });
    this._sensitivity = settings.get('joySensitivity');
  }

  on(el, ev, fn, opts) {
    el.addEventListener(ev, fn, opts);
    this._handlers.push([el, ev, fn, opts]);
  }

  dispose() {
    for (const [el, ev, fn, opts] of this._handlers) el.removeEventListener(ev, fn, opts);
    this._handlers.length = 0;
  }

  setMode(mode) {
    this.mode = mode;
    document.body.classList.toggle('mode-drive', mode === 'drive');
    document.body.classList.toggle('mode-foot', mode === 'foot');
  }

  setControlsVisible(visible) {
    document.body.classList.toggle('controls-hidden', !visible);
  }

  wasPressed(name) { return this.pressed.has(name); }
  isHeld(name) { return this.held.has(name) || this._keyFor(name); }

  endFrame() { this.pressed.clear(); this.look.dx = 0; this.look.dy = 0; }

  _keyFor(name) {
    const map = {
      jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'],
      interact: ['KeyE'], vehicle: ['KeyF'],
      map: ['KeyM'], pause: ['Escape', 'KeyP'],
      brake: ['Space'], handbrake: ['KeyH'],
    };
    return (map[name] || []).some((k) => this.keys.has(k));
  }

  _bindJoystick() {
    const zone = document.getElementById('joystick-zone');
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');
    if (!zone || !base || !knob) return;

    const start = (e) => {
      if (this._joyId !== null) return;
      this._joyId = e.pointerId;
      const r = base.getBoundingClientRect();
      this._joyCenter.x = r.left + r.width / 2;
      this._joyCenter.y = r.top + r.height / 2;
      base.classList.add('active');
      this._moveKnob(e.clientX, e.clientY, knob);
      zone.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    const move = (e) => {
      if (e.pointerId !== this._joyId) return;
      this._moveKnob(e.clientX, e.clientY, knob);
      e.preventDefault();
    };
    const end = (e) => {
      if (e.pointerId !== this._joyId) return;
      this._joyId = null;
      this.move.x = 0; this.move.y = 0;
      knob.style.transform = 'translate(-50%, -50%)';
      base.classList.remove('active');
    };
    this.on(zone, 'pointerdown', start);
    this.on(zone, 'pointermove', move);
    this.on(zone, 'pointerup', end);
    this.on(zone, 'pointercancel', end);
  }

  _moveKnob(cx, cy, knob) {
    let dx = (cx - this._joyCenter.x) / this._joyRadius;
    let dy = (cy - this._joyCenter.y) / this._joyRadius;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    this.move.x = dx * this._sensitivity;
    this.move.y = -dy * this._sensitivity;
    const kx = Math.max(-1, Math.min(1, dx)) * this._joyRadius * 0.55;
    const ky = Math.max(-1, Math.min(1, dy)) * this._joyRadius * 0.55;
    knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
  }

  _bindLook() {
    const area = document.getElementById('look-area');
    if (!area) return;
    let lastX = 0, lastY = 0;
    const start = (e) => {
      if (this._lookId !== null) return;
      this._lookId = e.pointerId;
      lastX = e.clientX; lastY = e.clientY;
      area.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    const move = (e) => {
      if (e.pointerId !== this._lookId) return;
      this.look.dx += (e.clientX - lastX);
      this.look.dy += (e.clientY - lastY);
      lastX = e.clientX; lastY = e.clientY;
      e.preventDefault();
    };
    const end = (e) => { if (e.pointerId === this._lookId) this._lookId = null; };
    this.on(area, 'pointerdown', start);
    this.on(area, 'pointermove', move);
    this.on(area, 'pointerup', end);
    this.on(area, 'pointercancel', end);
  }

  _bindButtons() {
    const root = document.getElementById('touch-controls');
    if (!root) return;
    const down = (e) => {
      const btn = e.target.closest('[data-btn]');
      if (!btn) return;
      const name = btn.dataset.btn;
      if (!this.held.has(name)) this.pressed.add(name);
      this.held.add(name);
      btn.classList.add('pressed');
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e) => {
      const btn = e.target.closest('[data-btn]');
      if (!btn) return;
      this.held.delete(btn.dataset.btn);
      btn.classList.remove('pressed');
      e.preventDefault();
    };
    this.on(root, 'pointerdown', down);
    this.on(root, 'pointerup', up);
    this.on(root, 'pointercancel', up);
    this.on(root, 'pointerleave', up);
  }

  _bindKeyboard() {
    const down = (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      const edge = { Space: 'jump', KeyE: 'interact', KeyF: 'vehicle', KeyM: 'map', Escape: 'pause', KeyP: 'pause' };
      if (edge[e.code]) this.pressed.add(edge[e.code]);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    };
    const up = (e) => this.keys.delete(e.code);
    this.on(window, 'keydown', down);
    this.on(window, 'keyup', up);
    // Arrow keys feed the joystick vector
    setInterval(() => {
      if (this._joyId !== null) return;
      const k = this.keys;
      let x = 0, y = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
      if (x || y) { const l = Math.hypot(x, y); this.move.x = x / l; this.move.y = y / l; }
      else if (this._joyId === null) { this.move.x = 0; this.move.y = 0; }
    }, 33);
  }
}
