// Time of day and weather. One light plays the sun by day and the moon by night.
// The hour, the weather and the snow on the ground live in `stats`, so saved maps keep them.
import * as THREE from './vendor/three.module.js';
import { air } from './world.js';
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const DAY = 14 / 570, NIGHT = 10 / 230; // game hours per second: about nine and a half minutes of daylight, four of dark
export const CLEAR = 0, RAIN = 1, SNOW = 2;
const C = h => new THREE.Color(h);
// hour: top of the sky, horizon, below, sunlight, sky light, ground light, and how strong the last two are
const KEYS = [[0, '#0a1430', '#1d2f5c', '#0e1a38', '#8fb0ff', '#5a78c0', '#2a3040', .95], [4.8, '#0f1c40', '#33457a', '#16244a', '#8fb0ff', '#5a78c0', '#2a3040', .95], [6.3, '#3f639c', '#f0a878', '#7a7f9c', '#ffb070', '#b3b4cc', '#54443a', 1.1], [8.2, null], [17, null], [19, '#3d5c94', '#f79a5c', '#80708c', '#ff9c58', '#c0a8b8', '#54443a', 1.15], [20.4, '#1b2a58', '#6d5a8c', '#26305a', '#ff8a5a', '#7888bc', '#33343f', 1.0], [21.6, '#0a1430', '#1d2f5c', '#0e1a38', '#8fb0ff', '#5a78c0', '#2a3040', .95], [24, '#0a1430', '#1d2f5c', '#0e1a38', '#8fb0ff', '#5a78c0', '#2a3040', .95]]
  .map(([h, ...k]) => { const noon = [new THREE.Color(.16, .42, .70), new THREE.Color(.80, .80, .70), new THREE.Color(.36, .58, .72), C('#ffe2b4'), C('#a9cbe8'), C('#5b4a35'), 1.35]; return [h, k[0] ? [...k.slice(0, 6).map(C), k[6]] : noon]; });

export class Sky {
  constructor(scene, sun, hemi, dome, clouds, dust, stats) {
    Object.assign(this, { scene, sun, hemi, look: dome.look, clouds, dust, stats }); this.dir = new THREE.Vector3(-.62, .62, .38).normalize(); this.now = KEYS[3][1].map(v => v.clone?.() ?? v); this.gray = 0; this.fall = [0, 0, 0]; this.time = 0; this.flash = 0;
    // headlights for whatever you are driving
    this.lamp = new THREE.SpotLight('#ffe9c0', 0, 70, .6, .8, .85); scene.add(this.lamp, this.lamp.target);
    // Rain and snow: one batch each that follows the camera and wraps around it.
    const make = (n, box, fallSpeed, shape, vert, frag) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3)); const at = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) at[i] = Math.random(); g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = n;
      const u = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, amount: { value: 0 }, lit: { value: 1 } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec4 at; uniform float time,amount; uniform vec3 eye; varying float o; varying vec2 q; void main(){ vec3 B=vec3(${box}); vec3 w=at.xyz*B; ${vert} w=mod(w-eye+B*.5,B)-B*.5; o=step(at.w,amount)*smoothstep(${(+box.split(',')[0] / 2).toFixed(1)},${(+box.split(',')[0] / 2.6).toFixed(1)},length(w.xz))*smoothstep(.8,2.5,length(w)); q=position.xy; w+=eye; vec4 v; ${fallSpeed} gl_Position=projectionMatrix*v; }`, fragmentShader: `uniform float lit; varying float o; varying vec2 q; void main(){ if(o<.01) discard; ${frag} }` })); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; scene.add(m); return { m, u }; };
    this.rain = make(1500, '34.,22.,34.', 'vec3 side=normalize(cross(vec3(.12,1.,.05),eye-w)); v=viewMatrix*vec4(w+vec3(.12,1.,.05)*position.y*.75+side*position.x*.018,1.);', [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 'w.y-=time*(19.+at.w*6.); w.x-=time*2.3; w.z-=time*1.;', 'gl_FragColor=vec4(vec3(.72,.82,.95)*lit,o*.42*(1.-q.y*.7));');
    this.snow = make(1700, '36.,22.,36.', 'v=viewMatrix*vec4(w,1.); v.xy+=position.xy*(.035+.035*fract(at.w*7.));', [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 'w.y-=time*(1.5+at.w*.9); w.x+=sin(time*.8+at.w*40.)*.7-time*.5; w.z+=cos(time*.6+at.w*70.)*.7;', 'float d=length(q); if(d>1.) discard; gl_FragColor=vec4(vec3(.95,.97,1.)*lit,o*.92*smoothstep(1.,.55,d));');
  }
  get hour() { return this.stats.hour; }
  get night() { const h = this.hour; return Math.max(smooth(18.6, 20.4, h), 1 - smooth(5.2, 6.8, h)); }
  // Jump to a time, as after sleeping. A good sleep clears the sky.
  wake(h) { this.stats.hour = h; this.set(CLEAR, 100 + Math.random() * 80); this.fall = [0, 0, 0]; this.gray = 0; }
  set(kind, secs) { this.stats.sky = kind; this.stats.skyLeft = secs; this.began = kind; }
  step(dt) {
    const s = this.stats, h = s.hour; s.hour = (h + dt * (h > 6 && h < 20 ? DAY : NIGHT)) % 24; this.time += dt; s.skyLeft -= dt;
    if (s.skyLeft <= 0) s.sky ? this.set(CLEAR, 150 + Math.random() * 150) : this.set(Math.random() < .55 ? RAIN : SNOW, 70 + Math.random() * 60);
    const go = (v, to, k) => v + (to - v) * (1 - Math.exp(-k * dt)); for (const k of [RAIN, SNOW]) this.fall[k] = go(this.fall[k], s.sky === k ? 1 : 0, .35); this.gray = go(this.gray, s.sky ? 1 : 0, .3);
    s.snow = Math.max(0, Math.min(1, s.snow + dt * (s.sky === SNOW ? 1 / 40 : s.sky === RAIN ? -1 / 18 : -1 / 75))); this.wet = go(this.wet || 0, s.sky === RAIN ? 1 : 0, s.sky === RAIN ? .12 : .03);
  }
  // Put it on screen. `v` is the machine being driven.
  draw(eye, v, bike) {
    const s = this.stats, h = s.hour; let i = 0; while (KEYS[i + 1][0] <= h) i++; const [a, A] = KEYS[i], [b, B] = KEYS[i + 1], k = (h - a) / (b - a), N = this.now; for (let j = 0; j < 6; j++) N[j].copy(A[j]).lerp(B[j], k); const amb = A[6] + (B[6] - A[6]) * k, night = this.night, g = this.gray, L = this.look;
    const cloud = GRAY.setRGB(.48, .54, .60).multiplyScalar(1 - night * .86); for (const j of [0, 1, 2]) N[j].lerp(cloud, g * (j === 1 ? .6 : .72)); L.top.value.copy(N[0]); L.hor.value.copy(N[1]); L.low.value.copy(N[2]);
    const arc = (h - 5.5) / 15 * Math.PI, up = Math.sin(arc); SUN.set(-Math.cos(arc) * .8, up * .9, .38).normalize(); L.sun.value.copy(SUN); L.disc.value = smooth(-.12, .02, up) * (1 - g); L.glow.value.copy(N[3]).multiplyScalar(.55);
    MOON.set(.5, .62, -.55).normalize(); L.moon.value.copy(MOON); L.moonUp.value = night * (1 - g * .85); L.stars.value = smooth(.6, 1, night) * (1 - g);
    // Never lower than about 17 degrees, so shadows stay a sensible length. Sun and moon trade places while both are dim.
    const day = smooth(5.6, 7.4, h) * (1 - smooth(18.9, 20.3, h)), moon = Math.max(smooth(20.3, 21.4, h), 1 - smooth(4.4, 5.6, h)); if (moon > 0) this.dir.copy(MOON); else this.dir.set(-Math.cos(arc) * .75, Math.max(.3, .1 + up * .72), .38).normalize();
    this.sun.color.copy(N[3]); this.sun.intensity = (moon > 0 ? 1.15 * moon : 3.6 * day) * (1 - g * .55); this.hemi.color.copy(N[4]); this.hemi.groundColor.copy(N[5]); this.hemi.intensity = amb * (1 + g * .1) + (1 - Math.max(day, moon)) * .15;
    const lit = 1 - night * .62; this.clouds.emissiveIntensity = .55 * (1 - night * .88) * (1 - g * .3); this.dust.lit.value = lit; air.uSnow.value = s.snow; air.uWet.value = this.wet || 0;
    for (const [q, f] of [[this.rain, this.fall[RAIN]], [this.snow, this.fall[SNOW]]]) { q.m.visible = f > .02; q.u.amount.value = f; q.u.time.value = this.time % 3600; q.u.eye.value.copy(eye); q.u.lit.value = lit; }
    const on = Math.max(night, g * .35), sn = Math.sin(v.heading), c = Math.cos(v.heading), f = bike ? .6 : (v.len || 1.5) + .4, y = Math.tan(Math.max(-.6, Math.min(.6, v.pitch || 0))); this.lamp.intensity = on > .05 ? on * (bike ? 20 : 30) : 0; this.lamp.position.set(v.x + sn * f, v.y + (bike ? 1.15 : 2.1) + y * f, v.z + c * f); this.lamp.target.position.set(v.x + sn * (f + 17), v.y + .1 + y * (f + 17), v.z + c * (f + 17)); this.lamp.target.updateMatrixWorld();
  }
}
const GRAY = new THREE.Color(), SUN = new THREE.Vector3(), MOON = new THREE.Vector3();

// A level lot for the cabin, picked once per map near the starting line and remembered in `stats`.
export class Home {
  constructor(scene, t, model) { this.t = t; this.model = model; model.root.visible = false; scene.add(model.root); this.x = this.z = 1e9; }
  find(things) {
    const t = this.t; let best = null, bs = 1e9; for (let z = -57; z <= -41; z += 2) for (let x = -50; x <= 50; x += 3) { let lo = 1e9, hi = -1e9, bad = Math.abs(x) * .03; for (let a = -5; a <= 5; a += 2) for (let b = -5; b <= 5; b += 2) { const i = t.index(x + a, z + b), h = t.h[i]; lo = Math.min(lo, h); hi = Math.max(hi, h); bad += t.pave[i] > .5 ? 4 : t.pack[i] > .75 ? 2 : t.grass[i] < .5 ? .5 : 0; } bad += things.trees.filter(o => Math.hypot(o.x - x, o.z - z) < 6.5).length * .6; const s = (hi - lo) * 3 + bad; if (s < bs) { bs = s; best = { x, z }; } } return best; }
  place(x, z, flatten, things, ms) {
    const t = this.t, R = 5, near = (o, r) => Math.max(Math.abs(o.x - x), Math.abs(o.z - z)) < r; this.x = x; this.z = z;
    if (flatten) { let s = 0, n = 0; t.box(x, z, 0, -R, R, -R, R, i => { s += t.h[i]; n++; }); const y = s / n; t.box(x, z, 0, -R - 5, R + 5, -R - 5, R + 5, (i, gx, gz, u, v) => { const d = Math.max(Math.abs(u), Math.abs(v)) - R, k = d <= 0 ? 1 : 1 - d / 5, q = k * k * (3 - 2 * k); if (d > 0 && t.pave[i] > .5) return; t.h[i] = Math.max(t.rock[i], t.h[i] + (y - t.h[i]) * q); if (d <= 0) { t.h[i] = y; t.rock[i] = Math.min(t.rock[i], y - .01); t.pave[i] = t.loose[i] = 0; t.grass[i] = Math.abs(u) < 3.4 && v > -3.4 && v < 4.2 ? 0 : 1; } t.firm[i] = t.h[i]; t.touch(gx, gz); });
      things.trees = things.trees.filter(o => !near(o, R + 1.5)); things.rocks = things.rocks.filter(o => !near(o, R + 1.5)); things.refresh(); things.mine.list = things.mine.list.filter(o => !near(o, R + 1)); things.mine.refresh(); for (const k in ms) if (near(ms[k], R + 2.5)) ms[k].place(x, z + R + 6, ms[k].heading); }
    t.box(x, z, 0, -R, R, -R, R, i => { t.keep[i] = 2; }); this.model.root.position.set(x, t.height(x, z), z - .6); this.model.root.visible = true;
  }
  by(v) { return Math.hypot(v.x - this.x, v.z - this.z) < 12; }
  // The walls are solid: slide anything that drives into them back out.
  push(v, r) { const X = 3.3 + r, Z = 3.1 + r, a = v.x - this.x, b = v.z - this.z, p = X - Math.abs(a), q = Z - Math.abs(b); if (p <= 0 || q <= 0) return; if (p < q) v.x += Math.sign(a || 1) * p; else v.z += Math.sign(b || 1) * q; v.speed *= .5; if ('vx' in v) p < q ? v.vx *= -.3 : v.vz *= -.3; }
}
