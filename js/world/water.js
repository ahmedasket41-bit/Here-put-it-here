// Ocean surface west of the shoreline, plus sky and lighting rig.
// Water is a single large plane with a slowly scrolling procedural texture —
// deliberately cheap on mobile.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { waterTexture } from './textures.js';

export class Water {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];
  }

  build() {
    const tex = waterTexture();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(24, 24);
    this.disposables.push(tex);
    this.texture = tex;

    const geo = new THREE.PlaneGeometry(900, 2600);
    geo.rotateX(-Math.PI / 2);
    this.disposables.push(geo);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0x8ea6c0,
      roughness: 0.25,
      metalness: 0.55,
    });
    this.disposables.push(mat);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(CONFIG.world.westEdge - 445, 0.05, 0);
    this.scene.add(this.mesh);
    return this.mesh;
  }

  update(dt, elapsed) {
    if (!this.texture) return;
    this.texture.offset.x = elapsed * 0.008;
    this.texture.offset.y = Math.sin(elapsed * 0.11) * 0.02;
    this.mesh.position.y = 0.05 + Math.sin(elapsed * 0.5) * 0.06;
  }

  dispose() {
    this.scene.remove(this.mesh);
    for (const d of this.disposables) d.dispose?.();
    this.disposables.length = 0;
  }
}

// Night sky dome + city lighting rig
export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];
  }

  build() {
    // gradient night sky dome
    const canvas = document.createElement('canvas');
    canvas.width = 16; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#05060c');
    grad.addColorStop(0.55, '#0b1020');
    grad.addColorStop(0.8, '#131a2c');
    grad.addColorStop(1, '#1a1420');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    // stars in the upper half
    for (let i = 0; i < 90; i++) {
      const y = Math.random() * 120;
      ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`;
      ctx.fillRect(Math.random() * 16, y, 1, 1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(tex);

    const geo = new THREE.SphereGeometry(1500, 16, 12);
    this.disposables.push(geo);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
    this.disposables.push(mat);
    this.dome = new THREE.Mesh(geo, mat);
    this.scene.add(this.dome);

    // moon
    const moonGeo = new THREE.SphereGeometry(28, 12, 10);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xdfe6f0, fog: false });
    this.disposables.push(moonGeo, moonMat);
    this.moon = new THREE.Mesh(moonGeo, moonMat);
    this.moon.position.set(-500, 380, -800);
    this.scene.add(this.moon);

    // lighting rig: night identity
    this.hemi = new THREE.HemisphereLight(0x33415e, 0x0c0a10, 0.55);
    this.moonLight = new THREE.DirectionalLight(0x8fa3c8, 0.5);
    this.moonLight.position.set(-300, 400, -200);
    this.ambient = new THREE.AmbientLight(0x1a1c26, 0.7);
    this.scene.add(this.hemi, this.moonLight, this.ambient);

    return { hemi: this.hemi, moonLight: this.moonLight, ambient: this.ambient };
  }

  setShadows(enabled, size = 1024) {
    this.moonLight.castShadow = enabled;
    if (enabled) {
      this.moonLight.shadow.mapSize.set(size, size);
      this.moonLight.shadow.camera.left = -120;
      this.moonLight.shadow.camera.right = 120;
      this.moonLight.shadow.camera.top = 120;
      this.moonLight.shadow.camera.bottom = -120;
      this.moonLight.shadow.camera.far = 800;
      this.moonLight.shadow.bias = -0.0015;
    }
    if (this.moonLight.shadow?.map) {
      this.moonLight.shadow.map.dispose?.();
      this.moonLight.shadow.map = null;
    }
  }

  dispose() {
    this.scene.remove(this.dome, this.moon, this.hemi, this.moonLight, this.ambient);
    for (const d of this.disposables) d.dispose?.();
    this.disposables.length = 0;
  }
}
