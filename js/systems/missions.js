// Mission system — pure logic (no DOM / no THREE), so it can be unit-tested
// outside the browser. The game layer wires it to markers, HUD and audio.

// Stage types:
//   goto        — reach a point (optionally requiring a vehicle)
//   checkpoints — reach points in order (optionally requiring a vehicle)
//   visit       — reach any of several points, all required
export const MISSION_DEFS = [
  {
    id: 'm1_contact',
    title: 'الاتصال الأول',
    reward: 500,
    autoStart: true,
    stages: [
      { type: 'goto', x: -395, z: -130, r: 7, text: 'التقِ بجهة الاتصال عند رصيف المارينا' },
      { type: 'goto', x: 95, z: -100, r: 8, text: 'اذهب إلى البرج المضيء في وسط المدينة' },
    ],
  },
  {
    id: 'm2_delivery',
    title: 'طرد عاجل',
    reward: 750,
    stages: [
      { type: 'goto', x: 350, z: 80, r: 6, text: 'التقط الطرد من المنطقة التجارية', marker: 'package' },
      { type: 'goto', x: 200, z: 400, r: 6, text: 'سلّم الطرد في الحي السكني', timeLimit: 150 },
    ],
  },
  {
    id: 'm3_race',
    title: 'سباق الواجهة',
    reward: 1000,
    stages: [
      {
        type: 'checkpoints', requireVehicle: true, timeLimit: 110,
        text: 'مرّ بنقاط التفتيش على طول الواجهة البحرية',
        points: [
          { x: -352, z: -100 }, { x: -352, z: 100 }, { x: -352, z: 300 },
          { x: -200, z: 330 }, { x: 0, z: 330 },
        ],
      },
    ],
  },
  {
    id: 'm4_landmarks',
    title: 'جولة المعالم',
    reward: 600,
    stages: [
      {
        type: 'visit',
        text: 'زر ثلاثة معالم: عجلة الملاهي، منصة الهليكوبتر، والمارينا',
        points: [
          { x: -295, z: 372, name: 'عجلة الملاهي' },
          { x: 60, z: -40, name: 'منصة الهليكوبتر' },
          { x: -395, z: -130, name: 'المارينا' },
        ],
      },
    ],
  },
];

export class MissionManager {
  constructor(hooks = {}) {
    this.hooks = {
      onStage: hooks.onStage || (() => {}),
      onComplete: hooks.onComplete || (() => {}),
      onFail: hooks.onFail || (() => {}),
      onNotify: hooks.onNotify || (() => {}),
    };
    this.completed = new Set();
    this.activeId = null;
    this.active = null;      // { def, stageIndex, visited:Set, timer }
    this._lastStageKey = '';
  }

  get defs() { return MISSION_DEFS; }

  restore(saveData) {
    if (saveData && Array.isArray(saveData.completed)) {
      for (const id of saveData.completed) {
        if (MISSION_DEFS.some((m) => m.id === id)) this.completed.add(id);
      }
    }
  }

  exportState() {
    return { completed: [...this.completed] };
  }

  nextMission() {
    return MISSION_DEFS.find((m) => !this.completed.has(m.id) && m.id !== this.activeId) || null;
  }

  start(id) {
    if (this.active) return false;                       // no duplicate activation
    const def = MISSION_DEFS.find((m) => m.id === id);
    if (!def) return false;                              // invalid id
    this.active = { def, stageIndex: 0, visited: new Set(), timer: 0 };
    this._announceStage();
    return true;
  }

  autoStartIfNeeded() {
    if (this.active) return;
    const def = MISSION_DEFS.find((m) => m.autoStart && !this.completed.has(m.id));
    if (def) this.start(def.id);
  }

  _stage() {
    return this.active ? this.active.def.stages[this.active.stageIndex] : null;
  }

  marker() {
    const s = this._stage();
    if (!s) return null;
    if (s.type === 'goto') return { x: s.x, z: s.z, r: s.r || 6 };
    if (s.type === 'checkpoints') {
      const p = s.points[this.active.stageSub || 0] || s.points[0];
      return { x: p.x, z: p.z, r: 7 };
    }
    if (s.type === 'visit') {
      for (const p of s.points) {
        if (!this.active.visited.has(p.name)) return { x: p.x, z: p.z, r: 9 };
      }
    }
    return null;
  }

  stageText() {
    const s = this._stage();
    if (!s) return '';
    let text = s.text;
    if (s.type === 'checkpoints') {
      const sub = (this.active.stageSub || 0) + 1;
      text += ` (${sub}/${s.points.length})`;
    }
    if (s.type === 'visit') text += ` (${this.active.visited.size}/${s.points.length})`;
    return text;
  }

  timeLeft() {
    const s = this._stage();
    if (!s || !s.timeLimit) return null;
    return Math.max(0, s.timeLimit - this.active.timer);
  }

  update(dt, ctx) {
    if (!this.active) return;
    this.active.timer += dt;
    const s = this._stage();

    // failure: timed stage expired
    if (s.timeLimit && this.active.timer > s.timeLimit) {
      this._fail('انتهى الوقت!');
      return;
    }

    const { x, z, inVehicle } = ctx;
    const near = (px, pz, r) => Math.hypot(x - px, z - pz) < r;

    if (s.type === 'goto') {
      if (near(s.x, s.z, s.r || 6) && (!s.requireVehicle || inVehicle)) this._advance();
    } else if (s.type === 'checkpoints') {
      if (!s.requireVehicle || inVehicle) {
        const idx = this.active.stageSub || 0;
        const p = s.points[idx];
        if (p && near(p.x, p.z, 8)) {
          this.hooks.onNotify('checkpoint');
          if (idx + 1 >= s.points.length) {
            this._advance();
          } else {
            this.active.stageSub = idx + 1;
            this._announceStage();
          }
        }
      }
    } else if (s.type === 'visit') {
      for (const p of s.points) {
        if (!this.active.visited.has(p.name) && near(p.x, p.z, 9)) {
          this.active.visited.add(p.name);
          this.hooks.onNotify('checkpoint');
          this._announceStage();
        }
      }
      if (this.active.visited.size >= s.points.length) this._advance();
    }
  }

  _advance() {
    this.active.stageIndex++;
    this.active.timer = 0;
    this.active.stageSub = 0;
    if (this.active.stageIndex >= this.active.def.stages.length) {
      this._complete();
    } else {
      this._announceStage();
    }
  }

  _announceStage() {
    const key = this.active ? `${this.active.def.id}:${this.active.stageIndex}:${this.active.stageSub || 0}` : '';
    if (key === this._lastStageKey) return;
    this._lastStageKey = key;
    this.hooks.onStage(this.active.def, this._stage(), this.stageText(), this.marker());
  }

  _complete() {
    const def = this.active.def;
    this.completed.add(def.id);
    this.active = null;
    this._lastStageKey = '';
    this.hooks.onComplete(def);
  }

  _fail(reason) {
    const def = this.active.def;
    this.active = null;
    this._lastStageKey = '';
    this.hooks.onFail(def, reason);
  }

  /** Abort the active mission (used for stuck-player recovery). */
  abort() {
    if (!this.active) return;
    const def = this.active.def;
    this.active = null;
    this._lastStageKey = '';
    this.hooks.onFail(def, 'أُلغيت المهمة');
  }
}
