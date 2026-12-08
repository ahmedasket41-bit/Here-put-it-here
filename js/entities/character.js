// Procedural humanoid character: AHMED-6 identity (black outfit, red dragon
// emblem on the chest). No skeletal animation assets exist, so ALL animation
// is a clearly-identified procedural fallback: hierarchical limb rotation
// driven by state (idle / walk / run / jump / fall / land), smoothly blended.

import * as THREE from 'three';
import { emblemTexture } from '../world/textures.js';

export class Character {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'player-character';
    this.disposables = [];
    this._build();

    // animation state
    this.state = 'idle';
    this.phase = 0;
    this.speed = 0;
    this.airborne = false;
    this._landTimer = 0;
    this._current = { armSwing: 0, legSwing: 0, bodyLean: 0, crouch: 0 };
  }

  _track(o) { this.disposables.push(o); return o; }
  _mat(color, opts = {}) {
    return this._track(new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...opts }));
  }

  _build() {
    const black = this._mat(0x141519);
    const blackSoft = this._mat(0x1d1f24);
    const skin = this._mat(0x8a6a52);
    const boot = this._mat(0x0c0c0e, { roughness: 0.6 });
    const red = this._mat(0xd11f2c, { emissive: 0x40060a, emissiveIntensity: 0.5 });

    const box = (w, h, d, mat) => {
      const geo = this._track(new THREE.BoxGeometry(w, h, d));
      return new THREE.Mesh(geo, mat);
    };

    // hips root at y=1.0
    this.hips = new THREE.Group();
    this.hips.position.y = 1.02;
    this.root.add(this.hips);

    // torso with dragon emblem texture on the chest
    this.torso = box(0.52, 0.62, 0.3, black);
    this.torso.position.y = 0.33;
    this.hips.add(this.torso);

    const emblemTex = emblemTexture();
    this._track(emblemTex);
    const emblemMat = this._track(new THREE.MeshStandardMaterial({
      map: emblemTex, transparent: true, roughness: 0.6,
      emissive: 0xd11f2c, emissiveMap: emblemTex, emissiveIntensity: 0.35,
    }));
    const emblemGeo = this._track(new THREE.PlaneGeometry(0.3, 0.3));
    const emblem = new THREE.Mesh(emblemGeo, emblemMat);
    emblem.position.set(0, 0.38, 0.157);
    this.torso.add(emblem);

    // red trim collar
    const collar = box(0.54, 0.06, 0.32, red);
    collar.position.y = 0.63;
    this.torso.add(collar);

    // head
    this.head = new THREE.Group();
    this.head.position.y = 0.78;
    this.torso.add(this.head);
    const skull = box(0.26, 0.28, 0.26, skin);
    this.head.add(skull);
    const hair = box(0.28, 0.12, 0.28, black);
    hair.position.y = 0.16;
    this.head.add(hair);

    // arms: shoulder pivots
    this.armL = new THREE.Group(); this.armR = new THREE.Group();
    this.armL.position.set(-0.34, 0.56, 0);
    this.armR.position.set(0.34, 0.56, 0);
    this.torso.add(this.armL, this.armR);
    for (const [group, mat] of [[this.armL, black], [this.armR, black]]) {
      const upper = box(0.14, 0.34, 0.14, mat);
      upper.position.y = -0.17;
      group.add(upper);
      const lower = box(0.12, 0.3, 0.12, blackSoft);
      lower.position.y = -0.46;
      group.add(lower);
      const hand = box(0.11, 0.1, 0.11, skin);
      hand.position.y = -0.63;
      group.add(hand);
    }

    // legs: hip pivots
    this.legL = new THREE.Group(); this.legR = new THREE.Group();
    this.legL.position.set(-0.14, 0, 0);
    this.legR.position.set(0.14, 0, 0);
    this.hips.add(this.legL, this.legR);
    for (const group of [this.legL, this.legR]) {
      const upper = box(0.17, 0.44, 0.17, blackSoft);
      upper.position.y = -0.22;
      group.add(upper);
      const lower = box(0.14, 0.4, 0.14, black);
      lower.position.y = -0.6;
      group.add(lower);
      const shoe = box(0.16, 0.1, 0.26, boot);
      shoe.position.set(0, -0.84, 0.04);
      group.add(shoe);
    }

    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  }

  setState(state, speed) {
    if (this.state !== state) {
      this.state = state;
      if (state === 'land') this._landTimer = 0.28;
    }
    this.speed = speed;
  }

  /**
   * Procedural animation update.
   * dt: seconds; moving: whether the controller is producing motion.
   */
  update(dt, airborne, moving, running) {
    if (this._landTimer > 0) this._landTimer -= dt;

    let targetArm = 0, targetLeg = 0, targetLean = 0, targetCrouch = 0, phaseSpeed = 0;

    if (airborne) {
      const jumpT = Math.min(1, Math.abs(this.speed) / 8);
      targetLeg = 0.55 + jumpT * 0.3;
      targetArm = -2.4;
      targetLean = 0.1;
    } else if (this._landTimer > 0) {
      targetCrouch = 0.35 * (this._landTimer / 0.28);
      targetArm = -0.4;
    } else if (moving) {
      const run = running ? 1 : 0;
      phaseSpeed = running ? 9.5 : 5.2;
      targetLeg = 0.62 + run * 0.28;
      targetArm = 0.5 + run * 0.5;
      targetLean = 0.08 + run * 0.2;
    } else {
      phaseSpeed = 1.4;
      targetArm = 0.03;
      targetLeg = 0.02;
    }

    // smooth blending between states (no snapping)
    const b = 1 - Math.exp(-10 * dt);
    const c = this._current;
    c.armSwing += (targetArm - c.armSwing) * b;
    c.legSwing += (targetLeg - c.legSwing) * b;
    c.bodyLean += (targetLean - c.bodyLean) * b;
    c.crouch += (targetCrouch - c.crouch) * b;
    this.phase += dt * phaseSpeed;

    const t = this.phase;
    const breath = Math.sin(t * 1.6) * 0.02;

    if (moving && !airborne) {
      const swing = Math.sin(t) * c.legSwing;
      const swing2 = Math.cos(t) * c.armSwing;
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing2 * 0.8;
      this.armR.rotation.x = swing2 * 0.8;
      this.torso.rotation.x = c.bodyLean;
      this.hips.position.y = 1.02 - c.crouch + Math.abs(Math.sin(t)) * 0.05 * (this.speed > 5 ? 1.4 : 1);
      this.head.rotation.y = Math.sin(t * 0.5) * 0.04;
    } else {
      // idle / air: relaxed pose with breathing
      this.legL.rotation.x += ((airborne ? -c.legSwing * 0.6 : 0) - this.legL.rotation.x) * b;
      this.legR.rotation.x += ((airborne ? c.legSwing * 0.4 : 0) - this.legR.rotation.x) * b;
      this.armL.rotation.x += ((airborne ? -c.armSwing * 0.4 : breath) - this.armL.rotation.x) * b;
      this.armR.rotation.x += ((airborne ? -c.armSwing * 0.4 : -breath) - this.armR.rotation.x) * b;
      this.torso.rotation.x += (c.bodyLean - this.torso.rotation.x) * b;
      this.hips.position.y += ((1.02 - c.crouch) - this.hips.position.y) * b;
      this.head.rotation.y *= 1 - b;
    }
  }

  setVisible(v) { this.root.visible = v; }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
    this.disposables.length = 0;
  }
}
