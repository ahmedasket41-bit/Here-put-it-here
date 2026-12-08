// AHMED-6: CITY OF SHADOWS — central configuration
// All important tunable constants live here.

export const CONFIG = {
  version: '1.0.0',
  saveKey: 'ahmed6_save_v1',
  settingsKey: 'ahmed6_settings_v1',

  world: {
    half: 560,              // playable city half-extent (x east, z south)
    westEdge: -380,         // shoreline x (west); water lies beyond
    sidewalkH: 0.18,
    boundaryColor: 0x1a1016,
  },

  // North-south roads (run along z), x = center line
  roadsNS: [
    { x: -360, w: 20 },     // waterfront boulevard
    { x: -200, w: 14 },
    { x: -40,  w: 18 },
    { x: 120,  w: 14 },
    { x: 280,  w: 18 },
    { x: 440,  w: 14 },
  ],
  // East-west roads (run along x), z = center line
  roadsEW: [
    { z: -480, w: 14 },
    { z: -320, w: 18 },
    { z: -160, w: 14 },
    { z: 0,    w: 20 },     // main avenue
    { z: 160,  w: 14 },
    { z: 320,  w: 18 },
    { z: 480,  w: 14 },
  ],

  districts: {
    downtown:      { name: 'وسط المدينة' },
    coastal:       { name: 'الواجهة البحرية' },
    residential:   { name: 'الحي السكني' },
    industrial:    { name: 'الحي الصناعي' },
    commercial:    { name: 'الحی التجاري' },
    entertainment: { name: 'حي الترفيه' },
  },

  player: {
    walkSpeed: 4.2,
    runSpeed: 8.6,
    accel: 26,
    decel: 22,
    jumpVelocity: 7.6,
    gravity: 22,
    radius: 0.5,
    spawn: { x: 60, z: 158 },
  },

  camera: {
    dist: 7.0,
    minDist: 3.2,
    maxDist: 13,
    height: 2.4,
    vehicleDist: 9.5,
    vehicleHeight: 3.2,
    fov: 62,
  },

  vehicle: {
    accel: 15,
    brake: 30,
    maxSpeed: 42,
    maxReverse: -11,
    drag: 0.35,
    steerRate: 1.55,
    gripDamp: 6.0,
    radius: 2.4,
    spawn: { x: 74, z: 158, heading: -Math.PI / 2 },
  },

  enterVehicleDist: 4.2,
  interactDist: 3.4,

  traffic: {
    counts: { low: 5, medium: 10, high: 16 },
    despawnDist: 290,
    spawnMin: 70,
    spawnMax: 210,
    maxSpeed: 11,
  },

  peds: {
    counts: { low: 6, medium: 12, high: 20 },
    despawnDist: 200,
  },

  quality: {
    low:    { pixelRatio: 0.65, shadows: false, fogFar: 380, drawFar: 520,  antialias: false },
    medium: { pixelRatio: 0.9,  shadows: true,  fogFar: 520, drawFar: 700,  antialias: true },
    high:   { pixelRatio: 1.25, shadows: true,  fogFar: 700, drawFar: 900,  antialias: true },
  },

  // Zones kept free of buildings (mission targets, helipad plaza).
  clearZones: [
    { x: 60, z: -40, r: 24 },    // helipad plaza
    { x: 60, z: -100, r: 20 },   // signature tower footprint
    { x: 95, z: -100, r: 30 },   // m1: tower plaza
    { x: 350, z: 80, r: 12 },    // m2: pickup
    { x: 200, z: 400, r: 12 },   // m2: delivery
  ],

  ferrisWheel: { x: -295, z: 330, radius: 38 },
  helicopter:  { cx: 40, cz: -140, radius: 200, height: 88, speed: 0.09 },
  marina:      { dockZ0: -220, dockZ1: -40, dockX: -380 },
  helipad:     { x: 60, z: -40 },

  colors: {
    bg: 0x07080c,
    fog: 0x0a0c14,
    ground: 0x191b20,
    sidewalk: 0x272a30,
    boundary: 0x1a1016,
    road: 0x141518,
    buildingA: 0x2a2d34,
    water: 0x0a1420,
    accentRed: 0xd11f2c,
    neonRed: 0xff2438,
    warmWhite: 0xffd9a0,
  },
};

// Resolve district for a world position (block-center based).
export function districtAt(x, z) {
  if (x < -300) return 'coastal';
  if (z < -380) return 'industrial';
  if (z > 160)  return (x < -140) ? 'entertainment' : 'residential';
  if (x >= -40 && x <= 300 && z >= -340 && z <= 100) return 'downtown';
  return 'commercial';
}
