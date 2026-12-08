// Player controller: camera-relative movement, gravity/jump, collision
// resolution, animation-state feeding. Separate from the visual character.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Character } from './character.js';
import { damp, angleLerp } from '../utils.js';

export class Player {
  constructor(scene, collision, audio) {
    this.scene = scene;
    this.collision = collision;
    this.audio = audio;

    this.character = new Character();
    scene.add(this.character.root);

    this.pos = new THREE.Vector3(CONFIG.player.spawn.x, 0, CONFIG.player.spawn.z);
    this.velY = 0;
    this.heading = Math.PI;       // facing direction (radians)
    this.grounded = true;
    this.moving = false;
    this.running = false;
    this.speed = 0;
    this.frozen = false;
  }

  get position() { return this.pos; }

  setSpawn(x, z, heading = Math.PI) {
    this.pos.set(x, 0, z);
    this.heading = heading;
    this.velY = 0;
  }

  /**
   * @param move  joystick vector {x, y} (y+ = forward relative to camera)
   * @param camYaw  camera yaw used as the movement reference frame
   * @param sprint  whether sprint is held
   * @param jumpPressed  edge-triggered jump
   * @param dt
   */
  update(move, camYaw, sprint, jumpPressed, dt) {
    if (this.frozen) { move = { x: 0, y: 0 }; sprint = false; }

    // camera-relative desired direction (joystick up = away from camera)
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    const dx = move.x * cos - move.y * sin;
    const dz = -(move.x * sin + move.y * cos);
    const mag = Math.min(1, Math.hypot(dx, dz));

    this.running = sprint && mag > 0.4;
    const targetSpeed = (this.running ? CONFIG.player.runSpeed : CONFIG.player.walkSpeed) * mag;

    // horizontal velocity with acceleration/deceleration
    const targetVX = mag > 0.01 ? (dx / (mag || 1)) * targetSpeed : 0;
    const targetVZ = mag > 0.01 ? (dz / (mag || 1)) * targetSpeed : 0;
    this._velX = damp(this._velX || 0, targetVX, 8, dt);
    this._velZ = damp(this._velZ || 0, targetVZ, 8, dt);
    this.speed = Math.hypot(this._velX, this._velZ);
    this.moving = this.speed > 0.4;

    // jump
    if (jumpPressed && this.grounded && !this.frozen) {
      this.velY = CONFIG.player.jumpVelocity;
      this.grounded = false;
      this.audio?.jump();
    }

    // gravity
    this.velY -= CONFIG.player.gravity * dt;

    // integrate + collide
    let nx = this.pos.x + this._velX * dt;
    let nz = this.pos.z + this._velZ * dt;
    const res = this.collision.resolveCircle(nx, nz, CONFIG.player.radius);
    this.pos.x = res.x;
    this.pos.z = res.z;

    // ground / falling
    this.pos.y += this.velY * dt;
    if (this.pos.y <= 0) {
      if (!this.grounded && this.velY < -6) this.audio?.land();
      this.pos.y = 0;
      this.velY = 0;
      if (!this.grounded) this.grounded = true;
    } else if (this.pos.y > 0.02) {
      this.grounded = false;
    }

    // face movement direction (smoothed — no sudden rotation)
    if (this.moving && !this.frozen) {
      const targetHeading = Math.atan2(this._velX, this._velZ);
      this.heading = angleLerp(this.heading, targetHeading, 1 - Math.exp(-14 * dt));
    }

    // apply to visuals + animation
    this.character.root.position.copy(this.pos);
    this.character.root.rotation.y = this.heading;
    const airborne = !this.grounded;
    this.character.setState(airborne ? 'jump' : (this.moving ? (this.running ? 'run' : 'walk') : 'idle'), this.speed);
    this.character.update(dt, airborne, this.moving, this.running);
  }

  /** Used when entering/exiting vehicles. */
  setVisible(v) { this.character.setVisible(v); }

  /** Find a safe exit position next to a vehicle. */
  static exitPosition(vehiclePos, vehicleHeading, collision) {
    for (const side of [1, -1, 2, -2]) {
      const px = vehiclePos.x + Math.cos(vehicleHeading) * 2.4 * side;
      const pz = vehiclePos.z - Math.sin(vehicleHeading) * 2.4 * side;
      const res = collision.resolveCircle(px, pz, CONFIG.player.radius);
      const clear = !collision.segmentBlocked(res.x, res.z, res.x, res.z - 0.1, 0, 0);
      if (clear || side === -2) return { x: res.x, z: res.z };
    }
    return { x: vehiclePos.x, z: vehiclePos.z + 3 };
  }

  dispose() {
    this.scene.remove(this.character.root);
    this.character.dispose();
  }
}
