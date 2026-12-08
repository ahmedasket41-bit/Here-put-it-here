// Traffic: pooled AI cars driving along the road grid with lane keeping,
// random turns at intersections, obstacle braking and distance-based
// activation. Density scales with graphics quality.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { buildTrafficCar } from './vehicles.js';
import { rand, pick, clamp } from '../utils.js';

const CAR_COLORS = [0x39404a, 0x5a6472, 0x6e2a30, 0x2e3b2e, 0x8a8f98, 0x1d2634, 0x4a3b52];

export class Traffic {
  constructor(scene, quality) {
    this.scene = scene;
    this.maxCount = CONFIG.traffic.counts[quality] ?? CONFIG.traffic.counts.medium;
    this.cars = [];
    this._pool = [];
  }

  _laneFor(road, dir) {
    // right-hand traffic: lane offset to the right of travel direction
    return road.w / 4 * (dir > 0 ? -1 : 1) * (Math.random() < 0.5 ? 1 : -1);
  }

  _spawnCar(playerPos) {
    let car = this._pool.pop();
    if (!car) {
      car = buildTrafficCar({ body: pick(CAR_COLORS) });
      car.userData.speed = 0;
    }
    // choose a road near the player
    const useNS = Math.random() < 0.5;
    const roads = useNS ? CONFIG.roadsNS : CONFIG.roadsEW;
    const road = pick(roads);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const axis = useNS ? road.x : road.z;
    const laneOffset = this._laneFor(road, dir);
    const along = useNS
      ? clamp(playerPos.z + rand(-CONFIG.traffic.spawnMax, CONFIG.traffic.spawnMax), -CONFIG.world.half + 20, CONFIG.world.half - 20)
      : clamp(playerPos.x + rand(-CONFIG.traffic.spawnMax, CONFIG.traffic.spawnMax), CONFIG.world.westEdge + 30, CONFIG.world.half - 20);

    const pos = useNS
      ? { x: axis + laneOffset, z: along }
      : { x: along, z: axis + laneOffset };

    // don't spawn on top of the player or their car
    if (Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z) < CONFIG.traffic.spawnMin) return false;

    car.position.set(pos.x, 0, pos.z);
    car.rotation.y = useNS ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    car.visible = true;
    this.scene.add(car);
    this.cars.push({
      obj: car, useNS, dir, axis, laneOffset,
      speed: rand(6, CONFIG.traffic.maxSpeed),
      targetSpeed: rand(7, CONFIG.traffic.maxSpeed),
      nextTurnZ: null,
    });
    return true;
  }

  _despawn(car, idx) {
    this.scene.remove(car.obj);
    this._pool.push(car.obj);
    car.obj.visible = false;
    this.cars.splice(idx, 1);
  }

  /**
   * @param playerPos player world position
   * @param obstacles [{x,z}] player car + anything traffic must avoid
   */
  update(dt, playerPos, obstacles) {
    // maintain population
    if (this.cars.length < this.maxCount && Math.random() < 0.1) {
      this._spawnCar(playerPos);
    }

    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      const p = car.obj.position;
      const d = Math.hypot(p.x - playerPos.x, p.z - playerPos.z);
      if (d > CONFIG.traffic.despawnDist) { this._despawn(car, i); continue; }
      if (d > 220) { car.obj.visible = false; continue; } // far: skip sim & render
      car.obj.visible = true;

      // obstacle check ahead
      const fx = car.useNS ? 0 : car.dir;
      const fz = car.useNS ? car.dir : 0;
      let blocked = false;
      const ahead = 9;
      for (const o of obstacles) {
        const rx = o.x - p.x, rz = o.z - p.z;
        const fwd = rx * fx + rz * fz;
        const side = Math.abs(rx * fz - rz * fx);
        if (fwd > 0 && fwd < ahead && side < 2.6) { blocked = true; break; }
      }
      car.speed = blocked
        ? Math.max(0, car.speed - 18 * dt)
        : Math.min(car.targetSpeed, car.speed + 6 * dt);
      // slow for corners
      if (Math.abs(p[car.useNS ? 'x' : 'z'] - (car.axis + car.laneOffset)) > 0.5) car.speed *= 0.98;

      // advance
      if (car.useNS) p.z += car.dir * car.speed * dt;
      else p.x += car.dir * car.speed * dt;

      // keep lane
      const laneCoord = car.axis + car.laneOffset;
      if (car.useNS) p.x += (laneCoord - p.x) * Math.min(1, dt * 2);
      else p.z += (laneCoord - p.z) * Math.min(1, dt * 2);

      // world bounds
      if (Math.abs(p.z) > CONFIG.world.half - 12 || p.x < CONFIG.world.westEdge + 16 || p.x > CONFIG.world.half - 12) {
        this._despawn(car, i);
        continue;
      }

      // random turn at intersections
      const crossing = CONFIG.roadsEW.find((r) => car.useNS && Math.abs(p.z - r.z) < 1.5)
        || CONFIG.roadsNS.find((r) => !car.useNS && Math.abs(p.x - r.x) < 1.5);
      if (crossing && Math.random() < 0.35) {
        const newDir = Math.random() < 0.5 ? 1 : -1;
        car.useNS = !car.useNS;
        car.dir = newDir;
        car.axis = car.useNS ? crossing.x : crossing.z;
        car.laneOffset = this._laneFor({ w: crossing.w }, newDir);
        car.obj.rotation.y = car.useNS ? (newDir > 0 ? 0 : Math.PI) : (newDir > 0 ? Math.PI / 2 : -Math.PI / 2);
        // snap off the intersection center
        if (car.useNS) p.x = car.axis + car.laneOffset;
        else p.z = car.axis + car.laneOffset;
      }
    }
  }

  clear() {
    for (const car of this.cars) { this.scene.remove(car.obj); this._pool.push(car.obj); car.obj.visible = false; }
    this.cars.length = 0;
  }

  dispose() {
    this.clear();
    for (const c of this._pool) {
      this.scene.remove(c);
      for (const m of c.userData.materials) m.dispose();
      c.traverse((o) => o.geometry?.dispose?.());
    }
    this._pool.length = 0;
  }
}
