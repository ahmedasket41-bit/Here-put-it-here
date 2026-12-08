// Third-person camera: touch-orbit with damping, building-avoidance pull-in,
// ground clamp, vehicle-mode framing, sensitivity + reset support.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, damp, angleLerp } from '../utils.js';

export class CameraRig {
  constructor(camera, collision) {
    this.camera = camera;
    this.collision = collision;
    this.yaw = Math.PI;
    this.pitch = 0.32;
    this.mode = 'foot';            // 'foot' | 'vehicle' | 'cinematic'
    this.sensitivity = 1.0;
    this.shake = 0;
    this._targetPos = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._cinematicAngle = 0;
  }

  setMode(mode) { this.mode = mode; }

  reset(targetPos) {
    this.yaw = Math.PI;
    this.pitch = 0.32;
    this._snapTo(targetPos);
  }

  _snapTo(targetPos) {
    this._targetPos.copy(targetPos).y += 1.6;
    this._updateDesired(0);
    this.camera.position.copy(this._desired);
    this.camera.lookAt(this._lookTarget);
  }

  /** Consume look deltas from input; separate from player movement. */
  handleLook(dx, dy, dt) {
    if (this.mode === 'cinematic') return;
    const s = 0.0042 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch + dy * s, -0.25, 1.15);
    void dt;
  }

  _updateDesired(dt) {
    const v = this.mode === 'vehicle' ? CONFIG.camera.vehicleDist : CONFIG.camera.dist;
    const h = this.mode === 'vehicle' ? CONFIG.camera.vehicleHeight : CONFIG.camera.height;
    const dist = this.mode === 'cinematic' ? 11 : v;

    this._lookTarget.copy(this._targetPos);
    this._lookTarget.y += h * 0.6;

    // orbit direction from yaw/pitch
    const cp = Math.cos(this.pitch);
    const dirX = Math.sin(this.yaw) * cp;
    const dirZ = Math.cos(this.yaw) * cp;
    const dirY = Math.sin(this.pitch);

    let useDist = dist;
    if (this.mode !== 'cinematic') {
      // pull the camera in if buildings block the view ray
      for (let d = dist; d > 1.2; d -= 0.9) {
        const px = this._targetPos.x + dirX * d;
        const pz = this._targetPos.z + dirZ * d;
        const py = this._targetPos.y + h * 0.6 + dirY * d;
        if (!this.collision.segmentBlocked(this._targetPos.x, this._targetPos.z, px, pz, this._targetPos.y + 1.2, py)) {
          useDist = d;
          break;
        }
        useDist = Math.max(1.2, d - 0.9);
      }
    }

    this._desired.set(
      this._targetPos.x + dirX * useDist,
      Math.max(0.5, this._targetPos.y + h + dirY * useDist),
      this._targetPos.z + dirZ * useDist
    );
  }

  update(dt, targetPos, targetYaw, lookDx, lookDy) {
    if (this.mode === 'cinematic') {
      this._cinematicAngle += dt * 0.15;
      this.yaw = this._cinematicAngle;
    } else {
      this.handleLook(lookDx, lookDy, dt);
    }

    this._targetPos.copy(targetPos);
    this._updateDesired(dt);

    // smooth follow — responsive but not jittery
    const lambda = this.mode === 'vehicle' ? 5.5 : 9;
    const b = 1 - Math.exp(-lambda * dt);
    this.camera.position.lerp(this._desired, b);
    if (this.mode === 'vehicle') {
      // softly follow behind the car when the player isn't orbiting
      if (Math.abs(lookDx) < 0.5) this.yaw = angleLerp(this.yaw, targetYaw + Math.PI, 1 - Math.exp(-1.6 * dt));
    }

    // shake decay (kept small by design)
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.5);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.3;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.3;
    }

    this.camera.lookAt(this._lookTarget);
  }
}
