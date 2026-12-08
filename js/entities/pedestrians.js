// Pedestrians: lightweight low-poly walkers that patrol block sidewalks.
// Distance-based activation, pooled meshes, cheap bob-and-sway animation.
// Simplified models by design — no skeletal rig.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rand, pick } from '../utils.js';

const CLOTHES = [0x2a2d34, 0x3d2f2f, 0x24303a, 0x40342a, 0x30233a, 0x1e2b22];
const SKINS = [0x8a6a52, 0x6e4f3a, 0xa8825f, 0x5c4331];

export class Pedestrians {
  constructor(scene, city, quality) {
    this.scene = scene;
    this.city = city;
    this.maxCount = CONFIG.peds.counts[quality] ?? CONFIG.peds.counts.medium;
    this.peds = [];
    this._pool = [];
  }

  _makeMesh() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: pick(CLOTHES), roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: pick(SKINS), roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.7, 3, 6), bodyMat);
    body.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), headMat);
    head.position.y = 1.72;
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.7, 5), bodyMat);
    legs.position.y = 0.38;
    g.add(body, head, legs);
    g.userData.mats = [bodyMat, headMat];
    g.userData.phase = rand(0, Math.PI * 2);
    g.userData.speed = rand(0.8, 1.6);
    return g;
  }

  _spawn(playerPos) {
    const blocks = this.city.blocks;
    if (!blocks.length) return false;
    // pick a block within activation range
    for (let tries = 0; tries < 6; tries++) {
      const b = pick(blocks);
      if (Math.hypot(b.x - playerPos.x, b.z - playerPos.z) > CONFIG.peds.despawnDist) continue;
      let ped = this._pool.pop();
      if (!ped) ped = this._makeMesh();
      // start on a random point along the block perimeter
      const per = 2 * (b.w + b.d);
      let t = rand(0, per);
      let x, z, corner = 0;
      // walk the perimeter to find the start point
      const edges = [
        { x: b.x - b.w / 2, z: b.z - b.d / 2, dx: 1, dz: 0, len: b.w },
        { x: b.x + b.w / 2, z: b.z - b.d / 2, dx: 0, dz: 1, len: b.d },
        { x: b.x + b.w / 2, z: b.z + b.d / 2, dx: -1, dz: 0, len: b.w },
        { x: b.x - b.w / 2, z: b.z + b.d / 2, dx: 0, dz: -1, len: b.d },
      ];
      for (const e of edges) {
        if (t <= e.len) { x = e.x + e.dx * t; z = e.z + e.dz * t; corner = edges.indexOf(e); break; }
        t -= e.len;
      }
      if (x === undefined) { x = b.x - b.w / 2; z = b.z - b.d / 2; corner = 0; }
      ped.position.set(x, 0, z);
      ped.visible = true;
      this.scene.add(ped);
      this.peds.push({ obj: ped, block: b, edge: corner, t: 0, dir: Math.random() < 0.5 ? 1 : -1 });
      return true;
    }
    return false;
  }

  update(dt, playerPos, elapsed) {
    if (this.peds.length < this.maxCount && Math.random() < 0.08) this._spawn(playerPos);

    for (let i = this.peds.length - 1; i >= 0; i--) {
      const ped = this.peds[i];
      const p = ped.obj.position;
      const d = Math.hypot(p.x - playerPos.x, p.z - playerPos.z);
      if (d > CONFIG.peds.despawnDist) {
        this.scene.remove(ped.obj);
        this._pool.push(ped.obj);
        this.peds.splice(i, 1);
        continue;
      }
      ped.obj.visible = d < 120;
      if (!ped.obj.visible) continue;

      // perimeter walk
      const b = ped.block;
      const edges = [
        { x: b.x - b.w / 2, z: b.z - b.d / 2, dx: 1, dz: 0, len: b.w },
        { x: b.x + b.w / 2, z: b.z - b.d / 2, dx: 0, dz: 1, len: b.d },
        { x: b.x + b.w / 2, z: b.z + b.d / 2, dx: -1, dz: 0, len: b.w },
        { x: b.x - b.w / 2, z: b.z + b.d / 2, dx: 0, dz: -1, len: b.d },
      ];
      const cur = edges[ped.edge];
      ped.t += ped.obj.userData.speed * ped.dir * dt;
      if (ped.t > cur.len) { ped.t = 0; ped.edge = (ped.edge + 1) % 4; }
      if (ped.t < 0) { ped.edge = (ped.edge + 3) % 4; ped.t = edges[ped.edge].len; }
      const ce = edges[ped.edge];
      p.x = ce.x + ce.dx * ped.t;
      p.z = ce.z + ce.dz * ped.t;
      const walkDir = ped.dir > 0 ? 1 : -1;
      ped.obj.rotation.y = Math.atan2(ce.dx * walkDir, ce.dz * walkDir);

      // cheap walk animation: bob + sway
      const ph = ped.obj.userData.phase + elapsed * 7 * ped.obj.userData.speed;
      p.y = Math.abs(Math.sin(ph)) * 0.045;
      ped.obj.rotation.z = Math.sin(ph) * 0.04;
    }
  }

  clear() {
    for (const ped of this.peds) { this.scene.remove(ped.obj); this._pool.push(ped.obj); }
    this.peds.length = 0;
  }

  dispose() {
    this.clear();
    for (const p of this._pool) {
      this.scene.remove(p);
      for (const m of p.userData.mats) m.dispose();
      p.traverse((o) => o.geometry?.dispose?.());
    }
    this._pool.length = 0;
  }
}
