// Game orchestrator: owns the renderer/scene, wires every system, runs the
// single animation loop, applies quality settings, and manages persistence.

import * as THREE from 'three';
import { CONFIG, districtAt } from '../config.js';
import { SaveManager } from '../save.js';
import { Settings } from '../settings.js';
import { AudioManager } from '../audio.js';
import { Input } from '../input.js';
import { CollisionWorld } from '../systems/collision.js';
import { City } from '../world/city.js';
import { Landmarks } from '../world/landmarks.js';
import { Water, Sky } from '../world/water.js';
import { Player } from '../entities/player.js';
import { SportsCar } from '../entities/vehicles.js';
import { Traffic } from '../entities/traffic.js';
import { Pedestrians } from '../entities/pedestrians.js';
import { CameraRig } from '../systems/camera.js';
import { InteractionSystem } from '../systems/interaction.js';
import { MissionManager } from '../systems/missions.js';
import { HUD } from '../systems/hud.js';
import { Minimap } from '../systems/minimap.js';
import { StateManager, GameState } from './state.js';
import { clamp, damp, dist2D } from '../utils.js';

const MAX_HEALTH = 100;

export class Game {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks;             // { onReady, onError, onProgress }
    this.state = new StateManager();
    this.settings = new Settings();
    this.audio = new AudioManager();
    this.save = new SaveManager(CONFIG.saveKey, 1, {
      money: 250, pos: null, completed: [], health: MAX_HEALTH, playTime: 0,
    });
    this.hud = new HUD();
    this.minimap = new Minimap();
    this.input = null;
    this.running = false;
    this.lastFrame = 0;
    this.elapsed = 0;
    this.saveTimer = 0;
    this.playTime = 0;
    this.fpsSamples = [];
    this.health = MAX_HEALTH;

    this.playerState = {
      inVehicle: false,
      money: 250,
    };

    this._tmpV = new THREE.Vector3();
  }

  // ---------- lifecycle ----------

  async load() {
    const progress = this.hooks.onProgress || (() => {});
    const step = async (label, fn) => {
      progress(label, 0);
      await this._nextFrame();
      fn();
      await this._nextFrame();
      progress(label, 1);
    };

    this._initRenderer();
    await step('تهيئة المشهد', () => this._initScene());
    await step('بناء شبكة الطرقات', () => { this.city = new City(this.scene, this.collision); this.city.build(); });
    await step('بناء المعالم', () => {
      this.landmarks = new Landmarks(this.scene, this.collision);
      this.landmarks.build(this._qualityName());
      this.landmarks.buildSigns();
    });
    await step('بناء الواجهة البحرية', () => { this.water = new Water(this.scene); this.water.build(); });
    await step('تجهيز الشخصية والمركبة', () => this._initEntities());
    await step('تهيئة الواجهة والخريطة', () => this._initUI());

    this._loadSave();
    this._applyQuality();
    this.state.set(GameState.PLAYING);
    this.hooks.onReady?.();
  }

  _nextFrame() {
    return new Promise((res) => requestAnimationFrame(() => res()));
  }

  _initRenderer() {
    if (this.renderer) throw new Error('renderer already initialized');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._resize();
    window.addEventListener('resize', this._resize = this._resize.bind(this));
    window.addEventListener('orientationchange', () => setTimeout(() => this._resize(), 250));
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CONFIG.colors.bg);
    this.scene.fog = new THREE.Fog(CONFIG.colors.fog, 60, CONFIG.quality.medium.fogFar);

    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.3, 1200);
    this.collision = new CollisionWorld(80);
    this.sky = new Sky(this.scene);
    this.sky.build();
    this.sky.setShadows(true, 1024);
  }

  _initEntities() {
    this.player = new Player(this.scene, this.collision, this.audio);
    this.car = new SportsCar(this.scene, this.collision);
    this.car.onHardHit = () => { this.audio.crash(); this.camRig.shake = 0.6; };
    this.camRig = new CameraRig(this.camera, this.collision);
    this.interactions = new InteractionSystem();
    this.traffic = new Traffic(this.scene, this._qualityName());
    this.peds = new Pedestrians(this.scene, this.city, this._qualityName());
  }

  _initUI() {
    this.input = new Input(this.canvas.ownerDocument);
    this.input.init(this.settings);
    this.input.setControlsVisible(this.settings.get('showControls'));

    this.missions = new MissionManager({
      onStage: (def, stage, text) => {
        this.hud.showMission(def.title, text);
        this.hud.notify(`هدف: ${text}`, 'mission');
        this.audio.notify();
      },
      onComplete: (def) => {
        this.addMoney(def.reward);
        this.hud.notify(`اكتملت المهمة: ${def.title} — مكافأة $${def.reward}`, 'success', 5000);
        this.audio.missionDone();
        this.hud.hideMission();
        this._persist();
        const next = this.missions.nextMission();
        if (next) {
          setTimeout(() => {
            if (this.state.is(GameState.PLAYING)) {
              this.missions.start(next.id);
              this.hud.notify(`مهمة جديدة متاحة: ${next.title}`, 'mission', 5000);
            }
          }, 4000);
        }
      },
      onFail: (def, reason) => {
        this.hud.notify(`فشلت المهمة: ${def.title} — ${reason}`, 'danger', 5000);
        this.hud.hideMission();
        setTimeout(() => { if (this.state.is(GameState.PLAYING)) this.missions.start(def.id); }, 6000);
      },
      onNotify: (kind) => {
        if (kind === 'checkpoint') this.audio.checkpoint();
      },
    });

    this.minimap.setBlocks(this.city.blocks);
    this.minimap.buildStatic();

    // vehicle entry interaction
    this.interactions.register({
      id: 'car',
      radius: CONFIG.enterVehicleDist,
      label: 'دخول السيارة',
      getPos: () => this.car.pos,
      enabled: true,
      action: () => this.enterVehicle(),
    });

    this._bindPauseUI();
  }

  _bindPauseUI() {
    const $ = (id) => document.getElementById(id);
    const game = this;

    $('btn-pause')?.addEventListener('click', () => game.togglePause());
    $('btn-map')?.addEventListener('click', () => game.toggleMap());
    $('btn-resume')?.addEventListener('click', () => game.togglePause());
    $('btn-pause-map')?.addEventListener('click', () => { game.togglePause(); game.toggleMap(); });
    $('btn-close-map')?.addEventListener('click', () => game.toggleMap());
    $('btn-quit')?.addEventListener('click', () => game.quitToMenu());
    $('btn-save')?.addEventListener('click', () => {
      game._persist();
      game.hud.notify('تم حفظ التقدم', 'success');
      game.audio.uiClick();
    });

    // map tap → waypoint
    this.mapTapHandler = (e) => {
      if (!game.minimap || !game.mapTapHandler) return;
      const toWorld = game.minimap.drawFullMap(game.player.pos, game.player.heading, game.missions?.marker());
      if (!toWorld) return;
      const w = toWorld(e.clientX, e.clientY);
      game.minimap.setWaypoint(w);
      game.hud.notify('تم تحديد وجهة على الخريطة', 'info');
      game.audio.uiClick();
    };
    $('map-canvas')?.addEventListener('pointerdown', this.mapTapHandler);
  }

  _loadSave() {
    const data = this.save.load();
    this.playerState.money = typeof data.money === 'number' ? data.money : 250;
    this.health = typeof data.health === 'number' ? clamp(data.health, 1, MAX_HEALTH) : MAX_HEALTH;
    this.playTime = typeof data.playTime === 'number' ? data.playTime : 0;
    this.missions.restore(data);
    if (data.pos && typeof data.pos.x === 'number' && typeof data.pos.z === 'number') {
      this.player.setSpawn(clamp(data.pos.x, -370, 555), clamp(data.pos.z, -555, 555));
    }
    this.hud.setMoney(this.playerState.money);
    this.hud.setHealth(this.health);
    this.missions.autoStartIfNeeded();
    if (this.missions.active) {
      this.hud.showMission(this.missions.active.def.title, this.missions.stageText());
    }
  }

  _persist() {
    this.save.save({
      money: this.playerState.money,
      pos: { x: this.player.pos.x, z: this.player.pos.z },
      completed: [...this.missions.completed],
      health: this.health,
      playTime: this.playTime,
    });
  }

  // ---------- quality ----------

  _qualityName() {
    const q = this.settings.get('quality');
    return ['low', 'medium', 'high'][q === 3 ? 1 : clamp(q, 0, 2)];
  }

  applyQuality(presetName) {
    const q = CONFIG.quality[presetName || this._qualityName()];
    if (!q) return;
    const dpr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q.shadows;
    this.sky.setShadows(q.shadows, q.shadows ? 1024 : 512);
    this.scene.fog.far = q.fogFar;
    this.camera.far = q.drawFar + 600;
    this.camera.updateProjectionMatrix();
    if (this.traffic) this.traffic.maxCount = CONFIG.traffic.counts[presetName || this._qualityName()] ?? 10;
    if (this.peds) this.peds.maxCount = CONFIG.peds.counts[presetName || this._qualityName()] ?? 12;
    this._resize();
  }

  _applyQuality() { this.applyQuality(); }

  // ---------- gameplay actions ----------

  enterVehicle() {
    if (this.playerState.inVehicle) return;
    this.playerState.inVehicle = true;
    this.player.setVisible(false);
    this.input.setMode('drive');
    this.camRig.setMode('vehicle');
    this.hud.showPrompt(null);
    this.audio.startEngine();
    this.car.setHeadlights(true);
    this.hud.notify('للقيادة: أعلى العصا للتسارع، أسفل للفرامل/الرجوع، يمين ويسار للتوجيه', 'info');
  }

  exitVehicle() {
    if (!this.playerState.inVehicle) return;
    const speed = Math.abs(this.car.speed);
    if (speed > 6) { this.hud.notify('بطّئ السيارة قبل النزول', 'danger'); return; }
    this.playerState.inVehicle = false;
    const exit = Player.exitPosition(this.car.pos, this.car.heading, this.collision);
    this.player.setSpawn(exit.x, exit.z, this.car.heading + Math.PI / 2);
    this.player.setVisible(true);
    this.input.setMode('foot');
    this.camRig.setMode('foot');
    this.audio.stopEngine();
    this.audio.updateEngine(0, false);
  }

  addMoney(amount) {
    if (typeof amount !== 'number' || !isFinite(amount)) return;
    const next = this.playerState.money + Math.round(amount);
    this.playerState.money = Math.max(0, next);
    this.hud.setMoney(this.playerState.money);
    if (amount > 0) this.audio.cash();
  }

  togglePause() {
    if (this.state.is(GameState.PLAYING)) {
      this.state.set(GameState.PAUSED);
      this._persist();
      this.audio.suspend();
    } else if (this.state.is(GameState.PAUSED)) {
      this.state.set(GameState.PLAYING);
      this.audio.resume();
      this.lastFrame = performance.now();
    }
  }

  toggleMap() {
    if (this.state.is(GameState.PLAYING)) {
      this.state.set(GameState.MAP);
    } else if (this.state.is(GameState.MAP)) {
      this.state.set(GameState.PLAYING);
      this.lastFrame = performance.now();
    }
  }

  quitToMenu() {
    // A clean reload guarantees a fresh renderer and correct menu state;
    // progress is persisted first.
    this._persist();
    location.reload();
  }

  // ---------- main loop ----------

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this._frame(t));
  }

  _frame(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this._frame(t));

    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(rawDt, 0.05);       // clamp long frames (tab switch etc.)

    if (this.state.is(GameState.PLAYING)) {
      this._update(dt);
      this._perfSample(rawDt);
    }
    this.renderer.render(this.scene, this.camera);
    if (this.state.is(GameState.PLAYING) || this.state.is(GameState.MAP)) {
      this._updateHUDBits();
    }
  }

  _update(dt) {
    this.elapsed += dt;
    this.playTime += dt;
    const input = this.input;
    const inVehicle = this.playerState.inVehicle;

    // camera look
    if (!inVehicle) {
      this.camRig.handleLook(input.look.dx, input.look.dy, dt);
    }

    if (inVehicle) {
      // drive: joystick Y = throttle/brake, X = steering; 🛑 = full brake
      const throttle = input.isHeld('brake') ? -1 : clamp(input.move.y, -1, 1);
      const steer = clamp(input.move.x, -1, 1);
      const handbrake = input.isHeld('handbrake');
      this.car.update(throttle, steer, handbrake, dt);
      this.audio.updateEngine(clamp(Math.abs(this.car.speed) / CONFIG.vehicle.maxSpeed, 0, 1), true);
      this.player.pos.set(this.car.pos.x, 0, this.car.pos.z); // keep player sync'd for systems
      if (input.wasPressed('vehicle')) this.exitVehicle();
    } else {
      this.player.update(input.move, this.camRig.yaw, input.isHeld('sprint'), input.wasPressed('jump'), dt);
      this.interactions.update(dt, this.player.pos.x, this.player.pos.z, this.hud.el.prompt);
      if (input.wasPressed('interact') || input.wasPressed('vehicle')) {
        this.interactions.tryActivate();
      }
    }

    this.camRig.update(dt, inVehicle ? this.car.pos : this.player.pos,
      inVehicle ? this.car.heading : this.player.heading,
      inVehicle ? input.look.dx : 0, inVehicle ? input.look.dy : 0);

    // world systems
    this.landmarks.update(dt);
    this.water.update(dt, this.elapsed);
    const obstacles = [{ x: this.car.pos.x, z: this.car.pos.z }];
    if (!inVehicle) obstacles.push({ x: this.player.pos.x, z: this.player.pos.z });
    this.traffic.update(dt, this.player.pos, obstacles);
    this.peds.update(dt, this.player.pos, this.elapsed);

    // missions
    this.missions.update(dt, { x: this.player.pos.x, z: this.player.pos.z, inVehicle });

    // mission beacon
    this._updateBeacon(dt);

    // periodic save
    this.saveTimer += dt;
    if (this.saveTimer > 20) { this.saveTimer = 0; this._persist(); }

    input.endFrame();
  }

  _updateBeacon(dt) {
    const marker = this.missions.marker();
    if (!marker) {
      if (this.beacon) this.beacon.visible = false;
      return;
    }
    if (!this.beacon) {
      const geo = new THREE.CylinderGeometry(1.6, 1.6, 26, 12, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: CONFIG.colors.accentRed, transparent: true, opacity: 0.28,
        side: THREE.DoubleSide, depthWrite: false,
      });
      this.beacon = new THREE.Mesh(geo, mat);
      this.scene.add(this.beacon);
    }
    this.beacon.visible = true;
    this.beacon.position.set(marker.x, 13, marker.z);
    this.beacon.rotation.y += dt * 0.8;
    const pulse = 0.22 + Math.sin(this.elapsed * 3) * 0.08;
    this.beacon.material.opacity = pulse;
  }

  _updateHUDBits() {
    const marker = this.missions.marker();
    const px = this.player.pos.x, pz = this.player.pos.z;
    this.hud.setMissionDistance(marker ? dist2D(px, pz, marker.x, marker.z) : null);
    this.hud.setMissionTimer(this.missions.timeLeft());
    this.hud.setDriving(this.playerState.inVehicle, this.car.speedKmh());
    this.hud.setDistrict(this._districtName());
    this.minimap.drawMinimap(
      { x: px, z: pz },
      this.playerState.inVehicle ? this.car.heading : this.player.heading,
      marker
    );
    // health regen is not implemented; health currently only persists
    void this.health;
  }

  _districtName() {
    const d = districtAt(this.player.pos.x, this.player.pos.z);
    return CONFIG.districts[d]?.name || '';
  }

  _perfSample(rawDt) {
    this.fpsSamples.push(rawDt);
    if (this.fpsSamples.length < 150) return;
    const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
    this.fpsSamples.length = 0;
    if (!this.settings.isAuto()) return;
    if (avg > 1 / 26 && this.renderer.getPixelRatio() > 0.7) {
      this.renderer.setPixelRatio(Math.max(0.7, this.renderer.getPixelRatio() - 0.15));
      this.settings.set('autoAdapted', true);
      console.info('[AHMED-6] auto performance: reduced pixel ratio to', this.renderer.getPixelRatio().toFixed(2));
    }
  }

  _resize() {
    if (!this.renderer || !this.camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Called when the tab is hidden — auto-pause for reliable state. */
  onVisibility(hidden) {
    if (hidden && this.state.is(GameState.PLAYING)) this.togglePause();
  }

  dispose() {
    this.running = false;
    this._persist();
    this.player?.dispose();
    this.car?.dispose();
    this.traffic?.dispose();
    this.peds?.dispose();
    this.city?.dispose();
    this.landmarks?.dispose();
    this.water?.dispose();
    this.sky?.dispose();
    this.audio.dispose();
    this.renderer?.dispose();
  }
}
