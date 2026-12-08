// City generator: road grid, district blocks, merged building geometry,
// sidewalks, doors, rooftop equipment, neon accents and world boundaries.
// Buildings are merged per facade material to keep draw calls very low.

import * as THREE from 'three';
import { CONFIG, districtAt } from '../config.js';
import { mergeBoxes, rand, randInt, pick, clamp } from '../utils.js';
import { asphaltTexture, roadTexture, intersectionTexture, facadeTexture, signTexture } from './textures.js';

const STYLES = ['office', 'glass', 'hotel', 'house', 'industrial', 'luxury'];
const STYLE_BY_DISTRICT = {
  downtown: ['luxury', 'office', 'glass'],
  commercial: ['office', 'glass', 'hotel'],
  residential: ['house', 'hotel'],
  industrial: ['industrial'],
  entertainment: ['hotel', 'glass'],
  coastal: ['hotel', 'glass'],
};

export class City {
  constructor(scene, collision) {
    this.scene = scene;
    this.collision = collision;
    this.group = new THREE.Group();
    this.group.name = 'city';
    this.blocks = [];      // { x, z, w, d } sidewalk plates (ped paths)
    this.parkLots = [];    // empty lots kept as plazas/parking
    this.disposables = [];
    this.materials = {};
  }

  build() {
    this._makeMaterials();
    this._makeGround();
    this._makeRoads();
    this._makeBlocks();
    this._makeBoundaries();
    this.scene.add(this.group);
    return this.group;
  }

  _track(obj) { this.disposables.push(obj); return obj; }

  _makeMaterials() {
    this.materials.asphalt = new THREE.MeshStandardMaterial({ map: this._track(asphaltTexture()), roughness: 0.95, metalness: 0 });
    this.materials.roadNS = new THREE.MeshStandardMaterial({ map: this._track(roadTexture(true)), roughness: 0.92, metalness: 0 });
    this.materials.roadEW = new THREE.MeshStandardMaterial({ map: this._track(roadTexture(true)), roughness: 0.92, metalness: 0 });
    this.materials.intersection = new THREE.MeshStandardMaterial({ map: this._track(intersectionTexture()), roughness: 0.92, metalness: 0 });
    this.materials.sidewalk = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.9, metalness: 0 });
    this.materials.concrete = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.85, metalness: 0.05 });
    this.materials.door = new THREE.MeshStandardMaterial({ color: 0x141416, emissive: 0xffc37a, emissiveIntensity: 0.55, roughness: 0.7 });
    this.materials.neonRed = new THREE.MeshStandardMaterial({ color: 0x220a0c, emissive: CONFIG.colors.neonRed, emissiveIntensity: 2.2, roughness: 0.6 });
    this.materials.boundary = new THREE.MeshStandardMaterial({ color: CONFIG.colors.boundary, roughness: 1, metalness: 0 });

    for (const style of STYLES) {
      const { map, emissiveMap } = facadeTexture(style);
      this.materials['facade_' + style] = new THREE.MeshStandardMaterial({
        map: this._track(map),
        emissiveMap: this._track(emissiveMap),
        emissive: 0xffffff,
        emissiveIntensity: 1.0,
        roughness: 0.85,
        metalness: 0.08,
      });
    }
  }

  _makeGround() {
    const g = new THREE.PlaneGeometry(2400, 2400);
    g.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(this._track(g), this.materials.asphalt);
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.group.add(ground);
  }

  _makeRoads() {
    const zMin = -CONFIG.world.half, zMax = CONFIG.world.half;
    const xMin = CONFIG.world.westEdge, xMax = CONFIG.world.half;

    // NS roads: plane long in z
    for (const r of CONFIG.roadsNS) {
      const len = zMax - zMin;
      const geo = this._track(new THREE.PlaneGeometry(r.w, len));
      geo.rotateX(-Math.PI / 2);
      const mat = this.materials.roadNS.clone();
      mat.map = mat.map.clone();
      mat.map.needsUpdate = true;
      mat.map.repeat.set(1, len / 16);
      this._track(mat.map);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(r.x, 0.0, (zMin + zMax) / 2);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    // EW roads: plane long in x
    for (const r of CONFIG.roadsEW) {
      const len = xMax - xMin;
      const geo = this._track(new THREE.PlaneGeometry(r.w, len));
      geo.rotateX(-Math.PI / 2);
      geo.rotateY(Math.PI / 2);
      const mat = this.materials.roadEW.clone();
      mat.map = mat.map.clone();
      mat.map.needsUpdate = true;
      mat.map.repeat.set(1, len / 16);
      this._track(mat.map);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((xMin + xMax) / 2, 0.01, r.z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    // Intersections
    for (const rn of CONFIG.roadsNS) {
      for (const re of CONFIG.roadsEW) {
        const s = Math.max(rn.w, re.w) + 1;
        const geo = this._track(new THREE.PlaneGeometry(s, s));
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, this.materials.intersection);
        mesh.position.set(rn.x, 0.02, re.z);
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    }
  }

  _blockRects() {
    const xs = [-380]; // shoreline
    for (const r of CONFIG.roadsNS) { xs.push(r.x - r.w / 2, r.x + r.w / 2); }
    xs.push(CONFIG.world.half);
    const zs = [-CONFIG.world.half];
    for (const r of CONFIG.roadsEW) { zs.push(r.z - r.w / 2, r.z + r.w / 2); }
    zs.push(CONFIG.world.half);

    const cols = [], rows = [];
    for (let i = 0; i < xs.length - 1; i += 2) cols.push([xs[i], xs[i + 1]]);
    for (let i = 0; i < zs.length - 1; i += 2) rows.push([zs[i], zs[i + 1]]);
    return { cols, rows };
  }

  _makeBlocks() {
    const { cols, rows } = this._blockRects();
    const facadeGeos = {}; for (const s of STYLES) facadeGeos[s] = [];
    const trimBoxes = [], doorBoxes = [], neonBoxes = [];
    const signs = [];

    for (const [x0, x1] of cols) {
      for (const [z0, z1] of rows) {
        const w = x1 - x0, d = z1 - z0;
        if (w < 14 || d < 14) continue;
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const district = districtAt(cx, cz);
        if (district === 'coastal' && w < 20) continue; // thin promenade strip

        // sidewalk plate for the whole block
        trimBoxes.push({ x: cx, y: 0, z: cz, w: w - 1.2, h: CONFIG.world.sidewalkH, d: d - 1.2, uvScale: 6 });
        this.blocks.push({ x: cx, z: cz, w: w - 3, d: d - 3 });

        // interior margin for buildings
        const m = 4;
        const bx0 = x0 + m, bx1 = x1 - m, bz0 = z0 + m, bz1 = z1 - m;
        const bw = bx1 - bx0, bd = bz1 - bz0;
        if (bw < 10 || bd < 10) continue;

        // subdivide large blocks into lots
        const nx = bw > 90 ? 3 : (bw > 45 ? 2 : 1);
        const nz = bd > 90 ? 3 : (bd > 45 ? 2 : 1);
        const lw = bw / nx, ld = bd / nz;

        for (let ix = 0; ix < nx; ix++) {
          for (let iz = 0; iz < nz; iz++) {
            // keep clearZones (mission targets, helipad plaza) free of buildings
            const lx = bx0 + lw * ix + lw / 2;
            const lz = bz0 + ld * iz + ld / 2;
            const inClearZone = CONFIG.clearZones.some((c) => Math.hypot(lx - c.x, lz - c.z) < c.r);
            if (inClearZone) {
              this.parkLots.push({ x: lx, z: lz, w: lw, d: ld });
              continue;
            }
            if (Math.random() < 0.12 && this.parkLots.length < 10) {
              this.parkLots.push({ x: bx0 + lw * ix + lw / 2, z: bz0 + ld * iz + ld / 2, w: lw, d: ld });
              continue;
            }
            this._makeBuilding(
              bx0 + lw * ix, bz0 + ld * iz, lw, ld, district,
              facadeGeos, trimBoxes, doorBoxes, neonBoxes, signs
            );
          }
        }
      }
    }

    // signature AHMED-6 tower in downtown
    this._signatureTower(facadeGeos, trimBoxes, neonBoxes);

    // merge everything
    for (const style of STYLES) {
      if (!facadeGeos[style].length) continue;
      const merged = mergeBoxes(facadeGeos[style], 6.4);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(merged.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(merged.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(merged.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(merged.index, 1));
      const mesh = new THREE.Mesh(this._track(geo), this.materials['facade_' + style]);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this._addMerged(trimBoxes, this.materials.concrete, 6);
    this._addMerged(doorBoxes, this.materials.door, 1, false);
    this._addMerged(neonBoxes, this.materials.neonRed, 1, false);

    for (const s of signs) {
      const mat = new THREE.MeshStandardMaterial({
        map: this._track(signTexture(s.text, s.color)), emissive: 0xffffff,
        emissiveMap: this._track(signTexture(s.text, s.color)), emissiveIntensity: 1.6, roughness: 0.6,
      });
      const geo = this._track(new THREE.PlaneGeometry(s.w, s.w * 0.375));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.y = s.rot;
      this.group.add(mesh);
    }
  }

  _makeBuilding(bx0, bz0, lw, ld, district, facadeGeos, trimBoxes, doorBoxes, neonBoxes, signs) {
    const pad = rand(1.2, 2.6);
    let w = Math.max(8, lw - pad * 2);
    let d = Math.max(8, ld - pad * 2);
    const cx = bx0 + lw / 2, cz = bz0 + ld / 2;

    let h, style;
    switch (district) {
      case 'downtown': h = rand(35, 125); style = pick(STYLE_BY_DISTRICT.downtown); break;
      case 'commercial': h = rand(12, 34); style = pick(STYLE_BY_DISTRICT.commercial); break;
      case 'residential': h = rand(6, 13); style = pick(STYLE_BY_DISTRICT.residential); break;
      case 'industrial': h = rand(8, 15); style = 'industrial'; break;
      case 'entertainment': h = rand(10, 26); style = pick(STYLE_BY_DISTRICT.entertainment); break;
      default: h = rand(8, 18); style = pick(STYLE_BY_DISTRICT.coastal);
    }
    if (district === 'residential') { w = Math.min(w, 20); d = Math.min(d, 20); }

    facadeGeos[style].push({ x: cx, y: 0, z: cz, w, h, d });

    // collision
    this.collision.addBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, 'building');
    // store height on the boxes near this building for camera tests
    for (const b of this.collision._near(cx, cz)) {
      if (b.tag === 'building' && Math.abs((b.minX + b.maxX) / 2 - cx) < 0.1 && Math.abs((b.minZ + b.maxZ) / 2 - cz) < 0.1) {
        b.height = h;
      }
    }

    // rooftop equipment + antennas
    if (h > 16) {
      const n = randInt(1, 3);
      for (let i = 0; i < n; i++) {
        trimBoxes.push({
          x: cx + rand(-w / 4, w / 4), y: h, z: cz + rand(-d / 4, d / 4),
          w: rand(1.5, 3.5), h: rand(1, 2.4), d: rand(1.5, 3.5), uvScale: 4,
        });
      }
      if (Math.random() < 0.4) {
        trimBoxes.push({ x: cx, y: h, z: cz, w: 0.4, h: rand(5, 12), d: 0.4, uvScale: 4 });
      }
    }

    // entrance door on the south facade
    doorBoxes.push({ x: cx, y: 0, z: cz + d / 2 + 0.2, w: Math.min(4, w * 0.35), h: 3.2, d: 0.5, uvScale: 4 });

    // neon accents
    if ((district === 'entertainment' || district === 'downtown') && h > 14 && Math.random() < 0.3) {
      // vertical corner light strip
      neonBoxes.push({ x: cx - w / 2 - 0.1, y: 2, z: cz - d / 2 - 0.1, w: 0.35, h: Math.min(h - 4, 30), d: 0.35, uvScale: 4 });
    }
    if (h > 16 && signs.length < 14 && Math.random() < 0.18) {
      const texts = ['AHMED-6', 'المارينا', 'فندق الليل', 'CINEMA', 'نادي الظلال', 'TOWER'];
      signs.push({
        x: cx, y: Math.min(h - 3, rand(8, h - 3)), z: cz + d / 2 + 0.15, rot: 0,
        w: Math.min(10, w * 0.6), text: pick(texts),
        color: pick(['#ff2438', '#ffb14a', '#7ad7ff']),
      });
    }
  }

  _signatureTower(facadeGeos, trimBoxes, neonBoxes) {
    const cx = 60, cz = -100, w = 26, d = 26, h = 150;
    facadeGeos.luxury.push({ x: cx, y: 0, z: cz, w, h, d });
    facadeGeos.luxury.push({ x: cx, y: h, z: cz, w: w * 0.55, h: 14, d: d * 0.55 });
    trimBoxes.push({ x: cx, y: h + 14, z: cz, w: 0.6, h: 16, d: 0.6, uvScale: 4 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      neonBoxes.push({ x: cx + sx * (w / 2 + 0.1), y: 4, z: cz + sz * (d / 2 + 0.1), w: 0.4, h: h - 8, d: 0.4, uvScale: 4 });
    }
    this.collision.addBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, 'building');
    for (const b of this.collision._near(cx, cz)) {
      if (b.tag === 'building' && b.maxX > cx - w / 2 && b.minX < cx + w / 2) b.height = Math.max(b.height || 0, h);
    }
  }

  _addMerged(boxes, material, uvScale, shadow = true) {
    if (!boxes.length) return;
    const merged = mergeBoxes(boxes, uvScale);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(merged.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(merged.normal, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(merged.uv, 2));
    geo.setIndex(new THREE.BufferAttribute(merged.index, 1));
    const mesh = new THREE.Mesh(this._track(geo), material);
    mesh.castShadow = shadow; mesh.receiveShadow = shadow;
    this.group.add(mesh);
  }

  _makeBoundaries() {
    const H = CONFIG.world.half;
    const W = CONFIG.world.westEdge;
    // visible low barriers at the east / north / south edges
    const bar = [];
    bar.push({ x: H, y: 0, z: 0, w: 2, h: 1.2, d: 2 * H, uvScale: 4 });
    bar.push({ x: 90, y: 0, z: -H, w: 2 * H - 640, h: 1.2, d: 2, uvScale: 4 });
    bar.push({ x: 90, y: 0, z: H, w: 2 * H - 640, h: 1.2, d: 2, uvScale: 4 });
    this._addMerged(bar, this.materials.boundary, 4);
    this.collision.addBox(H - 1, -H, H + 1, H, 'boundary');
    this.collision.addBox(-H, -H, H, -H + 1, 'boundary');
    this.collision.addBox(-H, H - 1, H, H, 'boundary');
    this.collision.addBox(W, -H, W + 1, H, 'boundary');

    // distant skyline silhouettes beyond the boundary (no collision)
    const sil = [];
    for (let i = 0; i < 26; i++) {
      const side = pick(['east', 'north', 'south']);
      const h = rand(40, 160);
      const w = rand(14, 30);
      if (side === 'east') sil.push({ x: rand(H + 40, H + 260), y: 0, z: rand(-H, H), w, h, d: w, uvScale: 8 });
      else if (side === 'north') sil.push({ x: rand(-200, H), y: 0, z: rand(-H - 260, -H - 40), w, h, d: w, uvScale: 8 });
      else sil.push({ x: rand(-200, H), y: 0, z: rand(H + 40, H + 260), w, h, d: w, uvScale: 8 });
    }
    const skylineMat = new THREE.MeshStandardMaterial({
      color: 0x0d0f16, roughness: 1, metalness: 0,
      emissive: 0x2a3040, emissiveIntensity: 0.25,
    });
    this.materials.skyline = this._track(skylineMat);
    this._addMerged(sil, skylineMat, 8, false);
  }

  dispose() {
    this.scene.remove(this.group);
    for (const d of this.disposables) {
      if (d.dispose) d.dispose();
    }
    for (const key of Object.keys(this.materials)) this.materials[key].dispose?.();
    this.disposables.length = 0;
  }
}
