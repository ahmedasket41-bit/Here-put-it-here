// Landmarks & environment dressing: Ferris wheel, helicopter, marina with
// yachts, palm trees, streetlights, waterfront railing, helipad, mission
// marker pillars. Heavy use of instancing and merged geometry for mobile.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rand, randInt, pick, makeCanvas } from '../utils.js';
import { signTexture } from './textures.js';

export class Landmarks {
  constructor(scene, collision) {
    this.scene = scene;
    this.collision = collision;
    this.group = new THREE.Group();
    this.group.name = 'landmarks';
    this.disposables = [];
    this.ferrisWheel = null;
    this.helicopter = null;
    this.helicopterAngle = 0;
  }

  build(quality) {
    this._makeMarina();
    this._makeFerrisWheel();
    this._makeHelicopter();
    this._makePalms(quality);
    this._makeStreetlights(quality);
    this._makeShoreRailing();
    this._makeHelipad();
    this.scene.add(this.group);
    return this.group;
  }

  _track(o) { this.disposables.push(o); return o; }

  _mat(opts) { return this._track(new THREE.MeshStandardMaterial(opts)); }

  // ---------- WATERFRONT / MARINA ----------
  _makeMarina() {
    const { dockZ0, dockZ1, dockX } = CONFIG.marina;
    const wood = this._mat({ color: 0x3d3227, roughness: 0.9 });

    // main promenade deck along the shore
    const deckGeo = this._track(new THREE.BoxGeometry(14, 0.5, dockZ1 - dockZ0 + 60));
    const deck = new THREE.Mesh(deckGeo, wood);
    deck.position.set(dockX + 2, 0.25, (dockZ0 + dockZ1) / 2);
    deck.receiveShadow = true;
    this.group.add(deck);
    this.collision.addBox(dockX - 5, dockZ0 - 30, dockX + 9, dockZ1 + 30, 'dock');

    // three piers extending west into the water
    for (const pz of [-180, -130, -80]) {
      const pierGeo = this._track(new THREE.BoxGeometry(46, 0.5, 6));
      const pier = new THREE.Mesh(pierGeo, wood);
      pier.position.set(dockX - 26, 0.25, pz);
      pier.receiveShadow = true;
      this.group.add(pier);
      // mooring posts
      const postGeo = this._track(new THREE.CylinderGeometry(0.18, 0.22, 1, 6));
      for (const px of [dockX - 46, dockX - 8]) {
        const post = new THREE.Mesh(postGeo, wood);
        post.position.set(px, 0.9, pz - 2.2);
        this.group.add(post);
        const post2 = post.clone();
        post2.position.z = pz + 2.2;
        this.group.add(post2);
      }
      // pier edge lamps (emissive only, cheap)
      const lampMat = this._mat({ color: 0x111111, emissive: 0xffd9a0, emissiveIntensity: 1.4 });
      const lampGeo = this._track(new THREE.SphereGeometry(0.22, 8, 6));
      for (const px of [dockX - 40, dockX - 14, dockX + 4]) {
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(px, 1.25, pz);
        this.group.add(lamp);
      }
    }

    // yachts
    const hullMat = this._mat({ color: 0xe8e8ea, roughness: 0.35, metalness: 0.25 });
    const cabinMat = this._mat({ color: 0x22262c, roughness: 0.4, metalness: 0.3 });
    const navMat = this._mat({ color: 0x111111, emissive: 0xff3020, emissiveIntensity: 2 });
    const hullGeo = this._track(new THREE.BoxGeometry(1, 1, 1));
    const cabinGeo = this._track(new THREE.BoxGeometry(1, 1, 1));
    const lightGeo = this._track(new THREE.SphereGeometry(0.14, 6, 4));

    const yachts = [
      { z: -185, len: 16, x: dockX - 34 },
      { z: -158, len: 11, x: dockX - 30 },
      { z: -132, len: 20, x: dockX - 36 },
      { z: -104, len: 13, x: dockX - 31 },
      { z: -82, len: 17, x: dockX - 34 },
      { z: -60, len: 10, x: dockX - 29 },
    ];
    for (const y of yachts) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.scale.set(4.2, 1.6, y.len);
      hull.position.y = 0.7;
      hull.castShadow = true;
      g.add(hull);
      const bow = new THREE.Mesh(hullGeo, hullMat);
      bow.scale.set(2.4, 1.2, y.len * 0.22);
      bow.position.set(0, 0.8, y.len / 2 + y.len * 0.1);
      g.add(bow);
      const cabin = new THREE.Mesh(cabinGeo, cabinMat);
      cabin.scale.set(3.2, 1.5, y.len * 0.42);
      cabin.position.set(0, 2.2, -y.len * 0.08);
      g.add(cabin);
      const nav = new THREE.Mesh(lightGeo, navMat);
      nav.position.set(0, 3.2, -y.len * 0.25);
      g.add(nav);
      g.position.set(y.x, 0, y.z);
      this.group.add(g);
    }
  }

  _makeShoreRailing() {
    const mat = this._mat({ color: 0x2a2d33, roughness: 0.6, metalness: 0.5 });
    const railGeo = this._track(new THREE.BoxGeometry(0.3, 1.1, CONFIG.world.half * 2));
    const rail = new THREE.Mesh(railGeo, mat);
    rail.position.set(CONFIG.world.westEdge + 2.5, 0.55, 0);
    rail.castShadow = true;
    this.group.add(rail);
    this.collision.addBox(CONFIG.world.westEdge + 2, -CONFIG.world.half, CONFIG.world.westEdge + 3, CONFIG.world.half, 'railing');
  }

  // ---------- FERRIS WHEEL ----------
  _makeFerrisWheel() {
    const { x, z, radius: R } = CONFIG.ferrisWheel;
    const wheel = new THREE.Group();
    wheel.position.set(x, R + 8, z);

    const rimMat = this._mat({ color: 0x8a1420, roughness: 0.5, metalness: 0.6, emissive: 0x30060a, emissiveIntensity: 0.4 });
    const rimGeo = this._track(new THREE.TorusGeometry(R, 0.9, 8, 40));
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wheel.add(rim);
    const innerGeo = this._track(new THREE.TorusGeometry(R * 0.72, 0.5, 6, 32));
    wheel.add(new THREE.Mesh(innerGeo, rimMat));

    // spokes
    const spokeGeo = this._track(new THREE.CylinderGeometry(0.22, 0.22, R * 2, 5));
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.z = (i / 8) * Math.PI;
      wheel.add(spoke);
    }

    // cabins (instanced)
    const cabinGeo = this._track(new THREE.BoxGeometry(2.6, 2.8, 2.2));
    const cabins = new THREE.InstancedMesh(cabinGeo, this._mat({ color: 0x111114, roughness: 0.4, metalness: 0.3, emissive: 0xff2438, emissiveIntensity: 0.7 }), 16);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      m.makeTranslation(Math.cos(a) * R, Math.sin(a) * R, 0);
      cabins.setMatrixAt(i, m);
    }
    wheel.add(cabins);

    // hub lights ring
    const lightMat = this._mat({ color: 0x111111, emissive: 0xffd9a0, emissiveIntensity: 2.2 });
    const lightGeo = this._track(new THREE.SphereGeometry(0.5, 6, 4));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.19;
      const lamp = new THREE.Mesh(lightGeo, lightMat);
      lamp.position.set(Math.cos(a) * R, Math.sin(a) * R, 1.1);
      wheel.add(lamp);
    }

    // support pillars (A-frame)
    const legGeo = this._track(new THREE.CylinderGeometry(1.1, 1.6, R + 10, 8));
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, rimMat);
      leg.position.set(s * 7, (R + 8) / 2, 0);
      leg.rotation.z = s * 0.22;
      leg.castShadow = true;
      this.group.add(leg);
      this.collision.addBox(x + s * 7 - 2, z - 2, x + s * 7 + 2, z + 2, 'landmark');
    }
    const axleGeo = this._track(new THREE.CylinderGeometry(1, 1, 16, 8));
    const axle = new THREE.Mesh(axleGeo, rimMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(x, R + 8, z);
    this.group.add(axle);

    this.group.add(wheel);
    this.ferrisWheel = wheel;
  }

  // ---------- HELICOPTER ----------
  _makeHelicopter() {
    const g = new THREE.Group();
    const bodyMat = this._mat({ color: 0x14161a, roughness: 0.35, metalness: 0.6 });
    const glassMat = this._mat({ color: 0x1a2c38, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.85 });
    const redMat = this._mat({ color: 0x220a0c, emissive: 0xff2438, emissiveIntensity: 2 });

    const bodyGeo = this._track(new THREE.BoxGeometry(2.6, 2.4, 6.5));
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0;
    g.add(body);
    const noseGeo = this._track(new THREE.SphereGeometry(1.35, 8, 6));
    const nose = new THREE.Mesh(noseGeo, glassMat);
    nose.position.set(0, 0.15, 3.1);
    nose.scale.set(1, 0.9, 1.4);
    g.add(nose);
    const tailGeo = this._track(new THREE.BoxGeometry(0.6, 0.7, 5.5));
    const tail = new THREE.Mesh(tailGeo, bodyMat);
    tail.position.set(0, 0.4, -5.4);
    g.add(tail);
    const finGeo = this._track(new THREE.BoxGeometry(0.25, 1.6, 1.1));
    const fin = new THREE.Mesh(finGeo, bodyMat);
    fin.position.set(0, 1.2, -7.6);
    g.add(fin);
    const skidGeo = this._track(new THREE.BoxGeometry(0.25, 0.25, 4));
    for (const s of [-1, 1]) {
      const skid = new THREE.Mesh(skidGeo, bodyMat);
      skid.position.set(s * 1.2, -1.55, 0.3);
      g.add(skid);
      const strutGeo = this._track(new THREE.BoxGeometry(0.15, 0.8, 0.15));
      for (const sz of [-1.4, 1.6]) {
        const strut = new THREE.Mesh(strutGeo, bodyMat);
        strut.position.set(s * 1.2, -1.15, sz);
        g.add(strut);
      }
    }
    const beacon = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.18, 6, 4)), redMat);
    beacon.position.set(0, 1.4, -1.5);
    g.add(beacon);

    // rotors
    const rotorMat = this._mat({ color: 0x0c0d10, roughness: 0.5, metalness: 0.5 });
    const mainGeo = this._track(new THREE.BoxGeometry(13, 0.1, 0.7));
    this.mainRotor = new THREE.Group();
    const blade1 = new THREE.Mesh(mainGeo, rotorMat);
    const blade2 = blade1.clone();
    blade2.rotation.y = Math.PI / 2;
    this.mainRotor.add(blade1, blade2);
    this.mainRotor.position.set(0, 1.5, 0);
    g.add(this.mainRotor);
    const tailRotorGeo = this._track(new THREE.BoxGeometry(0.08, 2.4, 0.35));
    this.tailRotor = new THREE.Group();
    const tb1 = new THREE.Mesh(tailRotorGeo, rotorMat);
    const tb2 = tb1.clone(); tb2.rotation.z = Math.PI / 2;
    this.tailRotor.add(tb1, tb2);
    this.tailRotor.position.set(0.45, 1.2, -7.6);
    g.add(this.tailRotor);

    g.position.set(CONFIG.helicopter.cx + CONFIG.helicopter.radius, CONFIG.helicopter.height, CONFIG.helicopter.cz);
    this.group.add(g);
    this.helicopter = g;
  }

  update(dt) {
    if (this.ferrisWheel) this.ferrisWheel.rotation.z += dt * 0.12;
    if (this.helicopter) {
      const hc = CONFIG.helicopter;
      this.helicopterAngle += dt * hc.speed;
      const a = this.helicopterAngle;
      this.helicopter.position.set(
        hc.cx + Math.cos(a) * hc.radius,
        hc.height + Math.sin(a * 2.3) * 4,
        hc.cz + Math.sin(a) * hc.radius
      );
      this.helicopter.rotation.y = -a - Math.PI / 2;
      this.helicopter.rotation.z = 0.14; // gentle bank
      this.mainRotor.rotation.y += dt * 26;
      this.tailRotor.rotation.x += dt * 30;
    }
  }

  // ---------- PALMS ----------
  _makePalms(quality) {
    const spots = [];
    // waterfront promenade rows
    for (let z = -520; z <= 520; z += 26) {
      spots.push({ x: CONFIG.world.westEdge + 8, z: z + rand(-4, 4) });
    }
    // scattered on entertainment + downtown blocks
    for (let i = 0; i < 30; i++) {
      spots.push({ x: rand(-190, 270), z: rand(180, 520) });
    }
    for (let i = 0; i < 16; i++) {
      spots.push({ x: rand(-190, 270), z: rand(-300, 120) });
    }
    const n = quality === 'low' ? Math.floor(spots.length * 0.6) : spots.length;

    const trunkGeo = this._track(new THREE.CylinderGeometry(0.16, 0.3, 6.5, 6));
    trunkGeo.translate(0, 3.25, 0);
    const trunkMat = this._mat({ color: 0x4a3b2a, roughness: 0.95 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    trunks.castShadow = quality !== 'low';

    // frond: a bent triangle plane
    const frondGeo = this._track(new THREE.ConeGeometry(0.55, 3.4, 4, 1, true));
    frondGeo.translate(0, 1.7, 0);
    frondGeo.rotateX(1.25);
    const frondMat = this._mat({ color: 0x1d3a22, roughness: 0.9, side: THREE.DoubleSide });
    const FRONDS = 6;
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, n * FRONDS);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    let fi = 0;
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      const h = rand(0.8, 1.4);
      const tilt = rand(-0.06, 0.06);
      e.set(tilt, rand(0, Math.PI * 2), tilt);
      q.setFromEuler(e);
      pos.set(s.x, 0, s.z);
      scl.set(h, h, h);
      m.compose(pos, q, scl);
      trunks.setMatrixAt(i, m);

      for (let f = 0; f < FRONDS; f++) {
        e.set(rand(-0.15, 0.15), (f / FRONDS) * Math.PI * 2, rand(0.35, 0.7));
        q.setFromEuler(e);
        pos.set(s.x, 6.2 * h, s.z);
        scl.set(h * 1.1, h * 1.1, h * 1.1);
        m.compose(pos, q, scl);
        fronds.setMatrixAt(fi++, m);
      }
    }
    trunks.instanceMatrix.needsUpdate = true;
    fronds.instanceMatrix.needsUpdate = true;
    this.group.add(trunks, fronds);
  }

  // ---------- STREETLIGHTS ----------
  _makeStreetlights(quality) {
    const spots = [];
    for (const r of CONFIG.roadsNS) {
      for (let z = -520; z <= 520; z += 48) {
        spots.push({ x: r.x - r.w / 2 - 1, z, side: -1 });
        spots.push({ x: r.x + r.w / 2 + 1, z: z + 24, side: 1 });
      }
    }
    const n = quality === 'low' ? Math.floor(spots.length * 0.5) : spots.length;

    const poleGeo = this._track(new THREE.CylinderGeometry(0.1, 0.14, 7, 5));
    poleGeo.translate(0, 3.5, 0);
    const armGeo = this._track(new THREE.BoxGeometry(1.6, 0.12, 0.12));
    const headGeo = this._track(new THREE.BoxGeometry(0.7, 0.18, 0.3));
    const poleMat = this._mat({ color: 0x23252a, roughness: 0.6, metalness: 0.5 });
    const headMat = this._mat({ color: 0x111111, emissive: 0xffd9a0, emissiveIntensity: 2.4 });

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, n);
    const heads = new THREE.InstancedMesh(headGeo, headMat, n);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      m.makeTranslation(s.x, 0, s.z);
      poles.setMatrixAt(i, m);
      m.makeTranslation(s.x + s.side * 0.8, 6.9, s.z);
      arms.setMatrixAt(i, m);
      m.makeTranslation(s.x + s.side * 1.6, 6.82, s.z);
      heads.setMatrixAt(i, m);
    }
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    this.group.add(poles, arms, heads);
  }

  // ---------- HELIPAD ----------
  _makeHelipad() {
    const { x, z } = CONFIG.helipad;
    const padGeo = this._track(new THREE.CylinderGeometry(7, 7, 0.12, 24));
    const padMat = this._mat({ color: 0x1c1e24, roughness: 0.9 });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 0.2, z);
    pad.receiveShadow = true;
    this.group.add(pad);

    const ringCanvas = makeCanvas(128, 128, (ctx) => {
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.stroke();
      ctx.font = 'bold 56px monospace';
      ctx.fillStyle = '#e8e8e8';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', 64, 66);
    });
    const ringTex = this._track(new THREE.CanvasTexture(ringCanvas));
    const markGeo = this._track(new THREE.PlaneGeometry(11, 11));
    markGeo.rotateX(-Math.PI / 2);
    const mark = new THREE.Mesh(markGeo, this._mat({ map: ringTex, transparent: true, roughness: 0.8 }));
    mark.position.set(x, 0.27, z);
    this.group.add(mark);
  }

  // ---------- NEON MARINA SIGN ----------
  buildSigns() {
    const mat = this._mat({
      map: this._track(signTexture('المارينا', '#7ad7ff')),
      emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const geo = this._track(new THREE.PlaneGeometry(12, 4.5));
    const sign = new THREE.Mesh(geo, mat);
    sign.position.set(CONFIG.marina.dockX + 2, 6, -250);
    this.group.add(sign);
  }

  dispose() {
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose?.();
    this.disposables.length = 0;
  }
}
