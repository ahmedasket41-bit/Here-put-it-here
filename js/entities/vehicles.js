// Vehicles: the black AHMED-6 sports car (reference-identity silhouette with
// spoiler, visible wheels, lights, plate) plus simple traffic car bodies.
// Movement uses a light kinematic model (no full rigid-body simulation) —
// appropriate for mobile targets.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { plateTexture } from '../world/textures.js';
import { clamp, damp, angleLerp } from '../utils.js';

export class SportsCar {
  constructor(scene, collision) {
    this.scene = scene;
    this.collision = collision;
    this.group = new THREE.Group();
    this.group.name = 'ahmed6-car';
    this.disposables = [];
    this._build();

    this.pos = new THREE.Vector3(CONFIG.vehicle.spawn.x, 0, CONFIG.vehicle.spawn.z);
    this.heading = CONFIG.vehicle.spawn.heading;
    this.speed = 0;
    this.steerAngle = 0;
    this.braking = false;
    this.headlightsOn = true;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
  }

  _track(o) { this.disposables.push(o); return o; }

  _build() {
    const bodyMat = this._track(new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.28, metalness: 0.75 }));
    const glassMat = this._track(new THREE.MeshStandardMaterial({ color: 0x0e141a, roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.9 }));
    const redMat = this._track(new THREE.MeshStandardMaterial({ color: 0x2a070a, emissive: 0xff1a28, emissiveIntensity: 1.6, roughness: 0.4 }));
    const headMat = this._track(new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff2cc, emissiveIntensity: 2.4 }));
    const wheelMat = this._track(new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 }));
    const rimMat = this._track(new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.3, metalness: 0.8 }));
    const accentMat = this._track(new THREE.MeshStandardMaterial({ color: 0xd11f2c, roughness: 0.4, metalness: 0.3 }));

    const mesh = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(this._track(geo), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };

    // low, wide coupe silhouette
    mesh(new THREE.BoxGeometry(2.1, 0.5, 4.6), bodyMat, 0, 0.55, 0);
    mesh(new THREE.BoxGeometry(1.9, 0.34, 2.3), bodyMat, 0, 0.92, -0.25);
    // cabin glass
    mesh(new THREE.BoxGeometry(1.7, 0.42, 1.9), glassMat, 0, 1.02, -0.2);
    // hood accent stripe (red identity line)
    mesh(new THREE.BoxGeometry(0.28, 0.03, 1.7), accentMat, 0, 0.82, 1.55);
    // spoiler
    mesh(new THREE.BoxGeometry(1.9, 0.08, 0.45), bodyMat, 0, 1.05, -2.25);
    mesh(new THREE.BoxGeometry(0.1, 0.28, 0.1), bodyMat, -0.7, 0.9, -2.25);
    mesh(new THREE.BoxGeometry(0.1, 0.28, 0.1), bodyMat, 0.7, 0.9, -2.25);
    // mirrors
    mesh(new THREE.BoxGeometry(0.3, 0.1, 0.12), bodyMat, -1.15, 1.0, 0.55);
    mesh(new THREE.BoxGeometry(0.3, 0.1, 0.12), bodyMat, 1.15, 1.0, 0.55);
    // lights
    mesh(new THREE.BoxGeometry(0.5, 0.12, 0.06), headMat, -0.65, 0.62, 2.31);
    mesh(new THREE.BoxGeometry(0.5, 0.12, 0.06), headMat, 0.65, 0.62, 2.31);
    this.tailL = mesh(new THREE.BoxGeometry(0.55, 0.12, 0.06), redMat, -0.6, 0.66, -2.31);
    this.tailR = mesh(new THREE.BoxGeometry(0.55, 0.12, 0.06), redMat, 0.6, 0.66, -2.31);
    // plate
    const plateTex = this._track(plateTexture());
    const plate = mesh(new THREE.PlaneGeometry(0.9, 0.45), this._track(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.6 })), 0, 0.45, -2.32);
    plate.rotation.y = Math.PI;

    // wheels (front pair steers, all rotate with speed)
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    this._track(wheelGeo);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 8);
    rimGeo.rotateZ(Math.PI / 2);
    this._track(rimGeo);
    this.wheels = [];
    for (const [wx, wz, front] of [[-1.02, 1.45, true], [1.02, 1.45, true], [-1.02, -1.5, false], [1.02, -1.5, false]]) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.42, wz);
      const spin = new THREE.Group();
      const tire = new THREE.Mesh(wheelGeo, wheelMat);
      tire.castShadow = true;
      spin.add(tire);
      spin.add(new THREE.Mesh(rimGeo, rimMat));
      pivot.add(spin);
      this.group.add(pivot);
      this.wheels.push({ pivot, spin, front });
    }

    // headlight spot (night driving)
    this.spot = new THREE.SpotLight(0xfff2cc, 0, 60, 0.5, 0.5, 1.2);
    this.spot.position.set(0, 0.8, 2.2);
    this.spot.target.position.set(0, 0, 18);
    this.group.add(this.spot, this.spot.target);
    this.setHeadlights(true);
  }

  setHeadlights(on) {
    this.headlightsOn = on;
    this.spot.intensity = on ? 55 : 0;
  }

  setBrakeLight(on) {
    const mat = this.tailL.material;
    mat.emissiveIntensity = on ? 3.2 : 1.6;
  }

  /**
   * Kinematic driving update.
   * throttle: -1..1 (positive = gas, negative = brake/reverse)
   * steer: -1..1
   * handbrake: boolean
   */
  update(throttle, steer, handbrake, dt) {
    const V = CONFIG.vehicle;

    if (handbrake) {
      this.speed = damp(this.speed, 0, 4.5, dt);
    } else if (throttle > 0.05) {
      this.speed += V.accel * throttle * dt;
      this.speed = Math.min(this.speed, V.maxSpeed);
    } else if (throttle < -0.05) {
      if (this.speed > 0.5) {
        this.speed -= V.brake * dt;
        this.braking = true;
      } else {
        this.speed = Math.max(this.speed - V.accel * 0.6 * dt, V.maxReverse);
      }
    } else {
      this.braking = false;
      // engine drag + rolling friction
      this.speed = damp(this.speed, 0, 0.7 + V.drag, dt);
    }
    this.setBrakeLight(this.braking || handbrake || (throttle < -0.05 && this.speed > 0.5));

    // steering scales down at speed for stability
    const speedFactor = clamp(Math.abs(this.speed) / 12, 0, 1);
    this.steerAngle = damp(this.steerAngle, steer * 0.52, 10, dt);
    if (Math.abs(this.speed) > 0.3) {
      const steerAuth = V.steerRate * (1 - speedFactor * 0.55) * (this.speed < 0 ? -1 : 1);
      const grip = clamp(Math.abs(this.speed) / 10, 0.3, 1);
      this.heading -= this.steerAngle * steerAuth * grip * dt * 2.0;
    }

    // integrate (forward = +sin/+cos of heading)
    const nx = this.pos.x + Math.sin(this.heading) * this.speed * dt;
    const nz = this.pos.z + Math.cos(this.heading) * this.speed * dt;
    const res = this.collision.resolveCircle(nx, nz, V.radius);
    if (res.hit && this.speed > 8) this.onHardHit?.();
    if (res.hit) this.speed *= 0.4;
    this.pos.x = clamp(res.x, CONFIG.world.westEdge + 4, CONFIG.world.half - 3);
    this.pos.z = clamp(res.z, -CONFIG.world.half + 3, CONFIG.world.half - 3);

    // visuals
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    // cosmetic body pitch/roll (suspension feel)
    const accelPitch = clamp((this.braking ? 0.03 : -0.02) * Math.abs(this.speed) / V.maxSpeed, -0.05, 0.05);
    this.group.rotation.x = damp(this.group.rotation.x, accelPitch, 6, dt);
    this.group.rotation.z = damp(this.group.rotation.z, -this.steerAngle * speedFactor * 0.06, 6, dt);

    const wheelSpin = (this.speed / 0.42) * dt;
    for (const w of this.wheels) {
      w.spin.rotation.x -= wheelSpin;
      if (w.front) w.pivot.rotation.y = this.steerAngle;
    }
  }

  onHardHit = null;

  speedKmh() { return Math.abs(Math.round(this.speed * 3.6)); }

  dispose() {
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose?.();
    this.disposables.length = 0;
  }
}

/** Simple traffic car body (pooled, recolored). */
export function buildTrafficCar(colors) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colors.body, roughness: 0.5, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x10161c, roughness: 0.2, metalness: 0.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff2020, emissiveIntensity: 1.2 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 });

  const mk = (w, h, d, mat, x, y, z) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  mk(1.9, 0.55, 4.2, bodyMat, 0, 0.55, 0);
  mk(1.7, 0.45, 2.0, glassMat, 0, 1.0, -0.2);
  mk(1.4, 0.1, 0.05, tailMat, 0, 0.65, -2.12);
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 8);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.35], [0.95, -1.35]]) {
    mk(0.3, 0.72, 0.72, wheelMat, wx, 0.36, wz);
  }
  group.userData.materials = [bodyMat, glassMat, tailMat, wheelMat];
  return group;
}
