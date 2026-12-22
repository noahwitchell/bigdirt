// Minerals buried in the ground, the ring that shows where the bucket will dig, and the refinery.
import * as THREE from './vendor/three.module.js';
import { Builder, toon, outline } from './build.js';
import { N, PLOT, PLOTS, HILLS, YARD, ledgeZ } from './terrain.js';

export const ORES = [
  { name: 'copper', price: 50, geo: b => b.boulder(1, '#d9713a', '#42b598') },
  { name: 'gold', price: 90, geo: b => b.boulder(1, '#f0a818', '#ffe072') },
  { name: 'blue crystal', price: 180, geo: b => { b.boulder(.5, '#4a5a78', '#62779c'); for (const [x, z, h, a, c] of [[0, 0, 1.9, 0, '#58d4ff'], [.42, .1, 1.3, -.45, '#37a8f0'], [-.4, .2, 1.4, .42, '#7be4ff'], [.05, -.42, 1.2, .1, '#2f90e0']]) { b.cyl(.2, .27, h * .7, 6, x, h * .3, z, c, { z: a }); b.cyl(0, .2, h * .3, 6, x - Math.sin(a) * h * .5, h * .3 + Math.cos(a) * h * .5, z, c, { z: a }); } } },
  { name: 'stone', price: 20, geo: b => b.boulder(1, '#8d8a84', '#a5a29b') }];
const geos = ORES.map(o => { const b = new Builder(); o.geo(b); return b.geometry(); }), ink = outline(.05), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
// A lump to show in a bucket or truck bed. Call set(type), or set(-1) to hide it.
export function lump(size) { const g = new THREE.Group(), a = new THREE.Mesh(geos[0], toon), b = new THREE.Mesh(geos[0], ink); a.castShadow = true; g.add(a, b); g.scale.setScalar(size); g.set = t => { g.visible = t >= 0; if (t >= 0) a.geometry = b.geometry = geos[t]; }; g.set(-1); return g; }

export class Mine {
  constructor(scene, t) { this.t = t; this.list = []; this.max = 300; this.eye = new THREE.Vector3(1e9, 0, 0); this.sets = geos.slice(0, 3).map(g => [toon, ink].map((m, i) => { const o = new THREE.InstancedMesh(g, m, this.max); o.frustumCulled = false; o.castShadow = !i; o.count = 0; scene.add(o); return o; })); }
  // Each deposit has one lump poking out of the grass to find it by. The rest is underneath.
  generate(avoid, plot = 0) {
    if (!plot) this.list = []; const p = PLOTS[plot], W = PLOT - (plot ? 12 : 24), spots = [], kinds = [[0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2], [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2], [0, 0, 0, 0, 1, 1], [2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1], [0, 0, 0, 0, 1, 1, 2]][plot && !p.land ? 4 : p.land]; let tries = 0;
    while (spots.length < kinds.length && tries++ < 5000) { let x = p.x + (Math.random() - .5) * W, z = p.z + (Math.random() - .5) * W; if (p.land === 1 && spots.length < 9) { const [X, Z] = plot === 1 ? [[98, -38], [160, -30], [102, 38], [158, 40]][spots.length % 4] : [p.x + HILLS[spots.length % 4][0], p.z + HILLS[spots.length % 4][1]], a = Math.random() * 6.28, r = 4 + Math.random() * 11; x = X + Math.sin(a) * r; z = Z + Math.cos(a) * r; } // most of the ridge's minerals are in its hills
      if ((Math.abs(x) < 27 && Math.abs(z + 30) < 9) || Math.abs(z - ledgeZ(x)) < 6 || Math.hypot(x - YARD.x, z - YARD.z) < 17 || Math.hypot(x - avoid.x, z - avoid.z) < 17 || this.t.pave[this.t.index(x, z)] > .5 || this.t.pack[this.t.index(x, z)] > .75 || spots.some(o => Math.hypot(o[0] - x, o[1] - z) < 13)) continue; spots.push([x, z]); }
    spots.forEach(([x, z], k) => { for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, d = i ? .5 + Math.random() * 1.9 : 0, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d, r = .3 + Math.random() * .13; this.list.push({ x: X, z: Z, y: this.t.height(X, Z) + (i ? -.45 - i * .28 : .05), t: kinds[k], r, a }); } });
    this.refresh();
  }
  refresh() { const n = [0, 0, 0]; for (const o of this.list) { if (o.t > 2 || n[o.t] >= this.max || Math.hypot(o.x - this.eye.x, o.z - this.eye.z) > 80) continue; M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(0, o.a, 0)), S.setScalar(o.r)); this.sets[o.t].forEach(m => m.setMatrixAt(n[o.t], M)); n[o.t]++; } this.sets.forEach((s, i) => s.forEach(m => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; })); }
  look(cam) { if (this.eye.distanceToSquared(cam.position) > 36) { this.eye.copy(cam.position); this.refresh(); } } // small things far away are not drawn
  settle() { let ch = false; for (const o of this.list) { const y = this.t.height(o.x, o.z) + o.r * .4; if (o.y > y + .02) { o.y = Math.max(y, o.y - .12); ch = true; } } if (ch) this.refresh(); } // dug out from under: it drops to the ground
  within(x, z, r, low) { return this.list.filter(o => o.y > low && Math.hypot(o.x - x, o.z - z) < r); }
  grab(x, z, r, low, room) { const got = this.within(x, z, r, low).slice(0, room); if (got.length) { this.list = this.list.filter(o => !got.includes(o)); this.refresh(); } return got.map(o => o.t); }
  drop(x, z, types) { types.forEach(t => this.list.push({ x: x + (Math.random() - .5) * 1.4, z: z + (Math.random() - .5) * 1.4, y: this.t.height(x, z) + 1.5, t, r: .34, a: Math.random() * 6 })); this.refresh(); }
}

export class Ring {
  constructor(scene) { this.n = 40; const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i < this.n; i++) { const a = i * 2, b = (i + 1) % this.n * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(idx); this.g = g; this.mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .85, depthTest: false, side: THREE.DoubleSide }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh); }
  show(t, at, r, color) { this.mesh.visible = !!at; if (!at) return; const p = this.g.attributes.position; for (let i = 0; i < this.n; i++) { const a = i / this.n * 6.2832; for (let j = 0; j < 2; j++) { const R = r - j * .16, x = at[0] + Math.sin(a) * R, z = at[1] + Math.cos(a) * R; p.setXYZ(i * 2 + j, x, (at[2] ?? t.height(x, z)) + .06, z); } } p.needsUpdate = true; this.mat.color.set(color); }
}

// The refinery picks the emptiest, flattest spot on the lower land, so it can join a map that is already dug up.
export class Refinery {
  constructor(scene, t) {
    this.t = t; this.x = this.z = 0; const b = new Builder(), g = this.group = new THREE.Group(), W = '#4c7f86', D = '#2f5258';
    b.box(5.2, 3.4, 3.2, -1.6, 1.7, 0, W, {}, .08); b.box(5.6, .3, 3.6, -1.6, 3.5, 0, '#f3e7cc', {}, .08); for (let i = 0; i < 4; i++) b.box(.7, .8, .08, -3.4 + i * 1.2, 2.1, 1.62, '#ffd25a'); b.box(1.5, 1.9, .1, -.1, .95, 1.64, D);
    for (const x of [-3.4, -2.2]) { b.cyl(.34, .42, 3.4, 10, x, 5.2, -.6, '#b8452f'); b.cyl(.38, .36, .4, 10, x, 6.4, -.6, '#f3e7cc'); }
    b.cyl(1.25, 1.25, 3.6, 14, 3.2, 2.6, -.2, '#cfd4d8'); b.cyl(.1, 1.3, .9, 14, 3.2, 4.85, -.2, W); b.cyl(1.29, 1.29, .22, 14, 3.2, 2.2, -.2, '#e0903a'); for (const s of [-1, 1]) for (const q of [-1, 1]) b.bar([3.2 + s * .9, 0, -.2 + q * .9], [3.2 + s * .9, 1, -.2 + q * .9], .1, D);
    b.side([[1.2, .5], [4.3, .5], [4.3, .8], [1.2, 3.1]], 1.2, -4.9, '#55606c', .04); b.box(2.2, 1.1, 1.6, -4.9, .75, 4.6, '#e0903a', {}, .08); b.box(1.8, .1, 1.2, -4.9, 1.32, 4.6, '#2a2320'); g.add(b.mesh());
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#f3e7cc'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#2a2320'; c.font = '800 84px ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Refinery', 256, 68);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const face = new THREE.MeshLambertMaterial({ map: tx, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: .45 }), side = new THREE.MeshLambertMaterial({ color: '#b8452f' }); for (const z of [1.8, -1.8]) { const s = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, .14), [side, side, side, side, face, face]); s.position.set(-1.6, 4.3, z); s.castShadow = true; g.add(s); }
    const q = new Builder(); for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) { q.box(1, .03, .2, i * 1.6, .03, s * 3.2, '#ffd25a', {}, .01); if (Math.abs(i) < 3) q.box(.2, .03, .7, s * 5.2, .03, i * 1.1, '#ffd25a', {}, .01); } const zone = q.mesh(false); zone.position.z = 8; g.add(zone); g.rotation.y = Math.PI; g.visible = false; scene.add(g);
  }
  find(things) { // returns the best spot for the middle of the pad
    const t = this.t; let best = null, bs = 1e9;
    for (let z = 20; z <= 50; z += 3) for (let x = -50; x <= 50; x += 4) { if (Math.abs(x - YARD.x) < 21 && Math.abs(z - YARD.z) < 21 || z - 9 < ledgeZ(x) + 4) continue; let lo = 1e9, hi = -1e9, bad = 0; for (let a = -8; a <= 8; a += 2) for (let b = -8; b <= 8; b += 2) { const i = t.index(x + a, z + b), h = t.h[i]; lo = Math.min(lo, h); hi = Math.max(hi, h); if (t.pave[i] > .5) bad += 9; else if (t.grass[i] < .5) bad += 1; } bad += things.trees.filter(o => Math.abs(o.x - x) < 9 && Math.abs(o.z - z) < 9).length * .5; const s = (hi - lo) * 3 + bad; if (s < bs) { bs = s; best = { x, z }; } }
    return best || { x: -30, z: 42 };
  }
  place(x, z, flatten, things, ms) {
    const t = this.t; this.x = x; this.z = z; t.keep = new Uint8Array(N * N); const R = 7.5, near = (o, r) => Math.max(Math.abs(o.x - x), Math.abs(o.z - z)) < r;
    if (flatten) { let s = 0, n = 0; t.box(x, z, 0, -R, R, -R, R, i => { s += t.h[i]; n++; }); const y = s / n; t.box(x, z, 0, -R - 6, R + 6, -R - 6, R + 6, (i, gx, gz, u, v) => { const d = Math.max(Math.abs(u), Math.abs(v)) - R, k = d <= 0 ? 1 : 1 - d / 6, q = k * k * (3 - 2 * k); if (d > 0 && t.pave[i] > .5) return; t.h[i] = Math.max(t.rock[i], t.h[i] + (y - t.h[i]) * q); t.firm[i] = t.h[i]; if (d <= 0) { t.h[i] = t.firm[i] = y; t.rock[i] = Math.min(t.rock[i], y - .01); t.pave[i] = 1; t.grass[i] = t.loose[i] = 0; t.pack[i] = 1; } t.touch(gx, gz); }); things.trees = things.trees.filter(o => !near(o, R + 2)); things.rocks = things.rocks.filter(o => !near(o, R + 2)); things.refresh(); for (const k in ms) if (near(ms[k], R + 2)) ms[k].place(x, z - R - 5, ms[k].heading); }
    t.box(x, z, 0, -R, R, -R, R, i => { t.keep[i] = 1; }); this.group.position.set(x, t.height(x, z), z + 4.6); this.group.visible = true;
  }
  at(x, z) { return Math.abs(x - this.x) < 7 && z > this.z - 8.5 && z < this.z + 2; }
}
