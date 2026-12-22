// Our own machine designs. Every model sits on y=0 and faces +z.
import * as THREE from './vendor/three.module.js';
import { lump } from './mine.js';
import { Builder, toon, ink } from './build.js';
const BLUE = '#2f74d0', DEEP = '#1f4f98', CREAM = '#f3e7cc', DARK = '#2b2d36', STEEL = '#a9b0b8', GLASS = '#18324a', ORANGE = '#ff7a2f', RUBBER = '#23232a';

function trackPads(root) {
  // track pads travel around an oval
  const pb = new Builder(); pb.box(.62, .05, .17, 0, 0, 0, '#3a3b44', {}, .015); pb.box(.6, .07, .035, 0, .05, 0, '#54555f', {}, .01);
  const pg = pb.geometry(), count = 46, pads = new THREE.InstancedMesh(pg, toon, count * 2); pads.castShadow = true; pads.frustumCulled = false; root.add(pads);
  const L = 3.0, R = .47, per = 2 * L + 2 * Math.PI * R, m = new THREE.Matrix4(), q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const pos = [0, 0];
  const roll = (l, r) => { pos[0] += l; pos[1] += r;
    for (let k = 0; k < 2; k++) for (let i = 0; i < count; i++) {
      let d = ((i / count * per + pos[k]) % per + per) % per, y, z, a;
      if (d < L) { z = -L / 2 + d; y = .5 + R; a = 0; } else if ((d -= L) < Math.PI * R) { a = d / R; z = L / 2 + Math.sin(a) * R; y = .5 + Math.cos(a) * R; } else if ((d -= Math.PI * R) < L) { z = L / 2 - d; y = .5 - R; a = Math.PI; } else { a = Math.PI + (d - L) / R; z = -L / 2 + Math.sin(a) * R; y = .5 + Math.cos(a) * R; }
      m.compose(p.set(k ? -1.18 : 1.18, y, z), q.setFromAxisAngle(X, a), one); pads.setMatrixAt(k * count + i, m); }
    pads.instanceMatrix.needsUpdate = true; };
  roll(0, 0); return roll;
}
export function makeDozer() {
  const root = new THREE.Group(), b = new Builder();
  for (const s of [-1, 1]) { // track frames
    const x = s * 1.18;
    b.side([[-1.5, .22], [1.5, .22], [1.72, .5], [1.5, .78], [-1.5, .78], [-1.72, .5]], .34, x, DEEP);
    for (const z of [-1.5, 1.5]) { b.cyl(.36, .36, .5, 12, x, .5, z, DARK, { z: Math.PI / 2 }); b.cyl(.2, .2, .58, 8, x, .5, z, CREAM, { z: Math.PI / 2 }); }
    for (let i = -2; i <= 2; i++) b.cyl(.15, .15, .46, 8, x, .22, i * .5, STEEL, { z: Math.PI / 2 });
    b.box(.74, .07, 2.5, x, 1.1, -.1, BLUE); b.box(.74, .22, .07, x, 1.0, 1.14, BLUE);
    b.box(.16, .14, .1, s * .62, 1.5, 1.88, CREAM); // lamps
    b.box(.07, .5, .07, s * .62, 2.6, -1.18, DARK); b.box(.2, .12, .1, s * .5, 2.96, .36, CREAM);
  }
  b.box(1.5, .5, 3.2, 0, .72, -.05, DARK);
  b.side([[.15, .9], [1.85, .9], [1.9, 1.55], [1.7, 1.72], [.15, 1.95]], 1.26, 0, BLUE, .06); // hood
  for (let i = 0; i < 5; i++) b.box(.9, .06, .05, 0, 1.02 + i * .12, 1.91, DARK);
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(.04, .42, .09, s * .64, 1.42, .55 + i * .24, DARK); b.box(.03, .12, 1.5, s * .645, 1.06, 1.0, CREAM); }
  b.cyl(.07, .07, .75, 8, .36, 2.1, 1.1, DARK); b.cyl(.085, .075, .16, 8, .36, 2.5, 1.07, STEEL, { x: -.3 }); b.cyl(.13, .13, .22, 8, -.32, 1.98, .9, DARK);
  b.side([[-1.75, .9], [.2, .9], [.2, 1.5], [-1.3, 1.5], [-1.75, 1.35]], 1.5, 0, BLUE, .05);
  b.side([[-1.15, 1.45], [.12, 1.45], [.3, 1.75], [.2, 2.75], [-1.15, 2.75]], 1.34, 0, GLASS, .05); // cab
  for (const s of [-1, 1]) { b.bar([s * .68, 1.48, .16], [s * .68, 2.78, .2], .05, CREAM); b.bar([s * .68, 1.48, -.45], [s * .68, 2.78, -.45], .045, CREAM); b.bar([s * .68, 1.48, -1.12], [s * .68, 2.78, -1.12], .05, CREAM); }
  b.box(1.56, .15, 1.75, 0, 2.84, -.43, CREAM, {}, .06); b.box(.7, .1, .6, 0, 2.95, -.5, BLUE);
  b.cyl(.09, .11, .17, 8, -.5, 3.0, -.95, ORANGE);
  b.box(.5, .4, .4, 0, .85, -1.95, DARK); b.side([[-2.5, 1.15], [-2.2, 1.15], [-2.15, .5], [-2.25, .28], [-2.42, .55]], .16, 0, STEEL, .03); // ripper
  const body = new THREE.Group(); body.add(b.mesh()); root.add(body);

  const bl = new Builder(), arms = new Builder(), W = 4.0; // blade, hung from a pivot between the tracks
  bl.side([[2.82, -.5], [2.98, -.5], [2.84, -.12], [2.83, .3], [3.0, .72], [2.86, .74], [2.68, .32], [2.68, -.14]], W, 0, BLUE, .03);
  bl.box(W, .15, .07, 0, -.49, 2.93, STEEL, { x: -.3 });
  for (const s of [-1, 1]) { bl.side([[2.7, -.5], [3.12, -.5], [3.1, .5], [2.95, .78], [2.7, .7]], .08, s * (W / 2), DEEP, .02); arms.bar([s * 1.62, 0, 0], [s * 1.62, -.28, 2.75], .09, DEEP); bl.box(.16, .9, .12, s * .7, .1, 2.64, DEEP); arms.bar([s * .5, .5, 1.75], [s * .5, .35, 2.68], .06, STEEL); }
  bl.box(1.6, .1, .04, 0, .5, 2.95, CREAM);
  const blade = new THREE.Group(), face = bl.mesh(), heap = makeHeap(3.9); heap.position.set(0, -.5, 2.95); face.add(heap); blade.add(face, arms.mesh()); // only the face gets wider
  blade.position.set(0, .55, 0); root.add(blade);

  const roll = trackPads(root);
  return { root, body, blade, face, roll, heap };
}

function wheel() {
  const b = new Builder(), R = .36; b.add(new THREE.TorusGeometry(R - .06, .075, 6, 18), 0, 0, 0, RUBBER, { y: Math.PI / 2 });
  for (let i = 0; i < 18; i++) { const a = i / 18 * 6.2832; b.box(.15, .06, .05, 0, Math.cos(a) * (R + .005), Math.sin(a) * (R + .005), '#34343c', { x: a }, .01); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.bar([0, 0, 0], [0, Math.cos(a) * .25, Math.sin(a) * .25], .012, STEEL, 4); }
  b.cyl(.05, .05, .16, 8, 0, 0, 0, ORANGE, { z: Math.PI / 2 }); b.cyl(.12, .12, .02, 10, .06, 0, 0, STEEL, { z: Math.PI / 2 }); return b.mesh();
}
export function makeBike() {
  const root = new THREE.Group(), lean = new THREE.Group(); root.add(lean);
  const b = new Builder();
  b.box(.24, .3, .36, 0, .5, .02, DARK); b.cyl(.13, .13, .28, 10, 0, .46, -.06, STEEL, { z: Math.PI / 2 }); b.box(.16, .2, .16, 0, .7, .06, '#50525c');
  b.bar([0, .92, .46], [0, .34, .3], .035, DEEP); b.bar([0, .34, .3], [0, .34, -.2], .035, DEEP); b.bar([0, .34, -.2], [0, .82, -.28], .035, DEEP);
  for (const s of [-1, 1]) { b.bar([s * .09, .4, -.15], [s * .08, .36, -.68], .03, STEEL); b.side([[.5, .98], [.1, 1.0], [.02, .72], [.34, .62], [.5, .8]], .04, s * .13, ORANGE, .015); b.side([[-.2, .92], [-.72, .96], [-.58, .72], [-.28, .68]], .03, s * .13, CREAM, .01); b.bar([s * .1, .36, 0], [s * .24, .36, 0], .02, STEEL); }
  b.side([[.26, 1.0], [-.1, .97], [-.75, 1.03], [-.75, .97], [-.15, .86], [.26, .9]], .2, 0, DARK, .03);
  b.side([[-.5, .95], [-1.02, 1.12], [-1.04, 1.07], [-.55, .88]], .18, 0, ORANGE, .015);
  b.bar([.14, .5, .2], [.16, .62, -.3], .035, STEEL); b.cyl(.06, .05, .42, 8, .17, .72, -.5, STEEL, { x: 1.25 });
  lean.add(b.mesh());
  const front = new THREE.Group(); front.position.set(0, .95, .46); lean.add(front);
  const f = new Builder(); for (const s of [-1, 1]) f.bar([s * .1, .05, 0], [s * .1, -.59, .24], .032, s > 0 ? STEEL : STEEL);
  f.box(.26, .05, .1, 0, .05, 0, DARK); f.bar([-.4, .2, -.08], [.4, .2, -.08], .022, DARK); for (const s of [-1, 1]) f.box(.13, .06, .06, s * .36, .2, -.08, ORANGE);
  f.side([[.02, -.1], [.5, -.18], [.6, -.28], [.02, -.17]], .15, 0, ORANGE, .015); f.box(.24, .28, .04, 0, .12, .09, CREAM, { x: -.25 });
  front.add(f.mesh());
  const fw = wheel(), rw = wheel(); fw.position.set(0, -.59, .24); front.add(fw); rw.position.set(0, .36, -.68); lean.add(rw);
  // rider
  const r = new Builder(), SUIT = '#ffc93d', PANT = '#394a8c', GLOVE = '#f4f1ea';
  r.box(.34, .46, .24, 0, 1.36, -.1, SUIT, { x: .32 }, .06); r.box(.36, .1, .25, 0, 1.3, -.1, PANT, { x: .32 }, .03); r.box(.3, .18, .26, 0, 1.08, -.24, PANT, {}, .05);
  for (const s of [-1, 1]) {
    r.bar([s * .1, 1.08, -.2], [s * .2, .86, .16], .075, PANT); r.bar([s * .2, .86, .16], [s * .22, .46, -.02], .06, PANT); r.box(.11, .12, .26, s * .22, .42, .03, DARK);
    r.bar([s * .19, 1.52, -.02], [s * .34, 1.3, .16], .055, SUIT); r.bar([s * .34, 1.3, .16], [s * .34, 1.17, .38], .048, SUIT); r.box(.09, .08, .1, s * .34, 1.17, .4, GLOVE);
  }
  const hx = 1.76, hz = .03; r.add(new THREE.SphereGeometry(.175, 10, 7), 0, hx, hz, BLUE); r.box(.2, .1, .14, 0, hx - .1, hz + .16, BLUE, {}, .03); r.box(.24, .09, .05, 0, hx + .02, hz + .16, '#101722', {}, .02); r.box(.2, .04, .2, 0, hx + .1, hz + .19, CREAM, { x: .08 }, .01); r.box(.05, .04, .15, 0, hx + .16, hz - .03, CREAM, {}, .01);
  const rider = r.mesh(); lean.add(rider);
  // Crouch (1) or lean back (-1): hands stay on the bars and feet on the pegs, the rest of the body moves.
  const geos = new Set(); rider.traverse(o => o.geometry && geos.add(o.geometry)); let was = 0;
  const rest = [...geos].map(g => { const a = g.attributes.position, src = a.array.slice(), w = new Float32Array(a.count), sm = v => (v = Math.max(0, Math.min(1, v))) * v * (3 - 2 * v);
    for (let i = 0; i < a.count; i++) { const x = Math.abs(src[i * 3]), y = src[i * 3 + 1], z = src[i * 3 + 2]; w[i] = sm((y - .5) / .5) * (x > .24 && y > 1.1 ? sm((Math.hypot(y - 1.17, z - .4) - .08) / .4) : 1); } g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 1.5); return { a, src, w }; });
  const crouch = k => { if (Math.abs(k - was) < .004) return; was = k; const f = Math.max(0, k), b = Math.max(0, -k), ang = f * .55 - b * .3, dy = -.06 * f - .03 * b, dz = -.1 * f - .24 * b, s = Math.sin(ang), c = Math.cos(ang);
    for (const { a, src, w } of rest) { for (let i = 0; i < a.count; i++) { const y = src[i * 3 + 1], z = src[i * 3 + 2], q = w[i], Y = Math.max(0, y - 1.08), Z = z + .24, up = y > 1.08 ? 1 : 0; a.array[i * 3 + 1] = y + q * (dy + up * (Y * c - Z * s * Math.min(1, Y * 5) - Y)); a.array[i * 3 + 2] = z + q * (dz + up * (Y * s)); } a.needsUpdate = true; } };
  return { root, lean, front, fw, rw, rider, crouch };
}

// A heap of dirt that rides on a blade.
export function makeHeap(w) {
  const b = new Builder(), c1 = '#a9613a', c2 = '#8d4c2b', n = 9, P = (x, y, z) => new THREE.Vector3(x, y, z), j = (i, k) => Math.sin(i * 12.9 + k * 78.2) * .5 + .5, rows = [];
  for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, e = Math.sqrt(Math.max(0, 1 - u ** 4)), x = u * w / 2; rows.push([P(x, 0, 0), P(x, (.82 + .2 * j(i, 1)) * e, .12), P(x, (.75 + .25 * j(i, 2)) * e, .5), P(x, (.3 + .2 * j(i, 3)) * e, 1.0 * (.6 + .4 * e)), P(x, -.05, 1.45 * (.55 + .45 * e))]); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = rows[i][k], c = rows[i + 1][k], d = rows[i + 1][k + 1], e = rows[i][k + 1], A = new THREE.Color(c1), B = new THREE.Color(c2); b.tri(a, e, c, (i + k) % 2 ? A : B); b.tri(c, e, d, (i * k) % 3 ? A : B); }
  const m = b.mesh(); m.visible = false; m.set = f => { m.visible = f > .03; const q = Math.cbrt(Math.max(.001, f)); m.scale.set(.8 + .2 * q, q * 1.25, q * 1.15); }; return m;
}
function tire(r, w, hub) {
  const b = new Builder(); b.cyl(r, r, w, 16, 0, 0, 0, RUBBER, { z: Math.PI / 2 }); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; b.box(w * .96, .07, .1, 0, Math.cos(a) * r, Math.sin(a) * r, '#34343c', { x: a }, .015); }
  b.cyl(r * .52, r * .52, w + .05, 10, 0, 0, 0, hub, { z: Math.PI / 2 }); b.cyl(r * .2, r * .2, w + .12, 6, 0, 0, 0, DARK, { z: Math.PI / 2 }); return b.mesh();
}
function wheels(root, list, r, w, hub) { const all = [], front = []; for (const [z, x, steer] of list) for (const s of [-1, 1]) { const g = new THREE.Group(), t = tire(r, w, hub); g.position.set(s * x, r, z); g.add(t); root.add(g); all.push(t); if (steer) front.push(g); } return { roll: d => all.forEach(t => { t.rotation.x += d / r; }), steer: a => front.forEach(g => { g.rotation.y = a; }) }; }
function cab(b, z, y, w, h, d, trim) {
  b.side([[z - d / 2, y], [z + d / 2, y], [z + d / 2 + .12, y + h * .35], [z + d / 2, y + h], [z - d / 2, y + h]], w, 0, GLASS, .05); b.box(w + .22, .15, d + .4, 0, y + h + .06, z, CREAM, {}, .06); b.box(w + .06, h * .3, d + .06, 0, y + h * .13, z, trim, {}, .04);
  for (const s of [-1, 1]) for (const q of [-d / 2, d / 2]) b.bar([s * w / 2, y, z + q], [s * w / 2, y + h, z + q], .05, CREAM); b.cyl(.09, .11, .17, 8, w * .3, y + h + .22, z - d * .3, ORANGE);
}

export function makeGrader() {
  const root = new THREE.Group(), b = new Builder(), C = '#f2922c', D = '#b9661a';
  b.side([[-3.3, .95], [-.9, .95], [-.9, 1.75], [-3.1, 1.75], [-3.4, 1.5]], 1.3, 0, C, .07); for (let i = 0; i < 4; i++) b.box(.95, .06, .05, 0, 1.12 + i * .13, -3.42, DARK); for (const s of [-1, 1]) { b.box(.2, .34, 2.5, s * .85, .72, -2.15, DARK); for (let i = 0; i < 4; i++) b.box(.04, .4, .1, s * .66, 1.4, -2.7 + i * .25, DARK); }
  b.cyl(.07, .07, .7, 8, .4, 2.05, -2.3, DARK); cab(b, -.45, 1.2, 1.3, 1.65, 1.2, C);
  b.side([[.1, 1.2], [.3, 1.75], [1.6, 1.95], [3.0, 1.35], [3.35, 1.0], [3.35, .75], [2.95, .85], [1.6, 1.55], [.4, 1.35]], .36, 0, C, .05); b.box(1.7, .22, .28, 0, .62, 3.0, DARK); b.box(.9, .3, .16, 0, 1.1, 3.35, D); for (const s of [-1, 1]) b.box(.16, .14, .1, s * .3, 1.3, 3.4, CREAM);
  root.add(b.mesh()); const w = wheels(root, [[-2.85, 1.15], [-1.6, 1.15], [3.0, 1.05, 1]], .6, .46, CREAM);
  const bl = new Builder(); bl.side([[-.1, 0], [.06, 0], [-.04, .22], [-.02, .42], [.12, .62], [0, .64], [-.14, .42], [-.16, .2]], 4, 0, STEEL, .02); bl.cyl(.62, .62, .1, 16, 0, .8, -.05, DARK); bl.bar([0, .85, 0], [0, 1.05, 2.3], .08, D); for (const s of [-1, 1]) { bl.bar([s * .9, .5, 0], [s * .3, 1.75, .15], .05, STEEL); bl.box(.14, .4, .1, s * .5, .62, -.1, D); }
  const blade = bl.mesh(); blade.position.z = 1.0; root.add(blade); const heap = makeHeap(3.8); heap.position.set(0, 0, .05); blade.add(heap); return { root, blade, heap, ...w };
}
export function makePaver() {
  const root = new THREE.Group(), b = new Builder(), C = '#8657c9', D = '#5d3a94';
  b.box(2.3, .8, 2.9, 0, 1.0, -.1, C, {}, .09); b.box(2.36, .14, 2.5, 0, 1.2, -.1, CREAM, {}, .03); for (const s of [-1, 1]) { b.side([[-1.6, .12], [1.6, .12], [1.85, .42], [1.6, .75], [-1.6, .75], [-1.85, .42]], .5, s * 1.0, DARK, .05); for (let i = -2; i <= 2; i++) b.cyl(.2, .2, .54, 8, s * 1.0, .4, i * .62, STEEL, { z: Math.PI / 2 });
    b.side([[1.35, .75], [2.9, .95], [3.1, 1.9], [1.35, 1.75]], .1, s * 1.45, D, .02); b.box(.4, .1, .1, s * .9, 2.0, -1.0, DARK); b.bar([s * 1.0, .9, -1.2], [s * 1.5, .4, -2.4], .08, D); }
  b.box(2.8, .1, 1.7, 0, .95, 2.15, D, { x: -.12 }); b.box(2.85, .75, .1, 0, 1.3, 3.0, D, { x: .15 }); b.box(2.6, .5, 1.3, 0, 1.25, 2.15, '#202027', {}, .15); // hopper of hot asphalt
  b.box(4.1, .34, .75, 0, .3, -2.45, C, {}, .05); b.box(4.14, .1, .8, 0, .15, -2.45, STEEL, {}, .02); b.box(3.6, .06, .5, 0, .55, -2.9, DARK);
  b.box(1.0, .5, .7, 0, 1.6, -.6, DARK); b.box(.7, .6, .14, 0, 1.95, -.98, D); for (const x of [-1, 1]) for (const z of [-1.3, .3]) b.bar([x * 1.0, 1.4, z], [x * 1.0, 3.0, z], .045, CREAM); b.box(2.5, .12, 2.1, 0, 3.05, -.5, CREAM, {}, .05); b.cyl(.09, .11, .17, 8, .8, 3.2, -1.2, ORANGE); b.cyl(.08, .08, .7, 8, -.8, 1.7, .95, DARK);
  root.add(b.mesh()); return { root, roll() {}, steer() {} };
}
export const LOG_CAP = 6;
export function makeLog() { const b = new Builder(); b.cyl(.23, .3, 4.3, 9, 0, 0, 0, '#7a4526', { x: Math.PI / 2 }); for (const s of [-1, 1]) b.cyl(s > 0 ? .19 : .26, s > 0 ? .19 : .26, .05, 9, 0, 0, s * 2.15, '#e0b27a', { x: Math.PI / 2 }); return b.mesh(); }
export function makeTruck() {
  const root = new THREE.Group(), b = new Builder(), C = '#e0483e', D = '#a12f2b';
  b.box(1.0, .26, 8.0, 0, .85, -.2, DARK); b.box(2.1, .5, 1.5, 0, .85, 3.35, C, {}, .07); b.side([[2.4, 1.0], [4.1, 1.0], [4.1, 1.55], [3.5, 1.8], [2.4, 1.8]], 1.9, 0, C, .07); cab(b, 2.15, 1.15, 1.95, 1.65, 1.25, C);
  b.box(2.3, .28, .25, 0, .65, 4.2, CREAM); for (let i = 0; i < 4; i++) b.box(1.1, .07, .05, 0, 1.12 + i * .12, 4.12, STEEL); for (const s of [-1, 1]) { b.box(.3, .24, .1, s * .72, 1.2, 4.13, CREAM); b.box(.08, .4, .26, s * 1.22, 2.1, 2.8, DARK); b.cyl(.09, .09, 1.7, 8, s * .85, 2.2, 1.35, STEEL); b.box(.62, .1, 1.3, s * 1.0, 1.36, 3.2, D); b.box(.6, .1, 2.6, s * 1.0, 1.36, -2.75, DARK); }
  for (const z of [-.6, -4.0]) { b.box(2.3, .2, .24, 0, 1.15, z, D); for (const s of [-1, 1]) b.box(.15, 1.5, .2, s * 1.1, 1.9, z, STEEL); } root.add(b.mesh());
  const w = wheels(root, [[3.2, 1.0, 1], [-2.1, 1.0], [-3.4, 1.0]], .58, .46, CREAM);
  const slots = [[-.64, 1.55], [0, 1.55], [.64, 1.55], [-.32, 2.08], [.32, 2.08], [0, 2.6]], logs = slots.map(([x, y]) => { const l = makeLog(); l.position.set(x, y, -2.3); l.visible = false; root.add(l); return l; });
  // The taller rack: three full rows of three, with longer posts to hold them.
  const more = [[0, 0], [0, 0], [0, 0]].map(() => { const l = makeLog(); l.visible = false; root.add(l); return l; }), all = [...logs, ...more], tall = [1.55, 2.09, 2.63].flatMap(y => [-.66, 0, .66].map(x => [x, y])), ext = new Builder(); for (const z of [-.6, -4.0]) for (const s of [-1, 1]) { ext.box(.19, 1.0, .24, s * 1.1, 2.75, z, '#ffc93d'); } const posts = ext.mesh(); posts.visible = false; root.add(posts);
  const setRack = big => { posts.visible = big; const at = big ? tall : slots; all.forEach((l, i) => { if (at[i]) l.position.set(at[i][0], at[i][1], -2.3); else l.visible = false; }); out.logs = big ? all : logs; };
  const crane = new THREE.Group(); crane.position.set(0, 1.0, .75); root.add(crane); const c = new Builder(); c.cyl(.26, .32, .5, 10, 0, .25, 0, DARK); c.bar([0, .4, 0], [0, 2.5, -.1], .13, D, 8); crane.add(c.mesh());
  const boom = new THREE.Group(); boom.position.set(0, 2.5, -.1); crane.add(boom); const e = new Builder(); e.box(.2, .24, 2.8, 0, 0, 1.4, C); e.bar([0, 0, 2.8], [0, -.8, 2.9], .06, DARK); for (const s of [-1, 1]) e.side([[2.75, -.8], [2.95, -.8], [3.15, -1.2], [2.95, -1.5], [2.9, -1.2]], .07, s * .13, STEEL, .015); boom.add(e.mesh());
  const out = { root, ...w, logs, crane, boom, setRack }; return out;
}

// A low pile of dirt that grows with `set(0..1)`.
function mound(w, l, h, m = 5, n = 7) {
  const b = new Builder(), c1 = new THREE.Color('#a9613a'), c2 = new THREE.Color('#8d4c2b'), at = (i, k) => { const u = i / m * 2 - 1, v = k / n * 2 - 1, e = Math.max(0, 1 - u ** 4) * Math.max(0, 1 - v ** 4), j = Math.sin(i * 12.9 + k * 78.2) * .5 + .5; return new THREE.Vector3(u * w / 2, h * e * (.72 + .28 * j), v * l / 2); };
  for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const p = at(i, k), q = at(i + 1, k), r = at(i + 1, k + 1), s = at(i, k + 1); b.tri(p, s, q, (i + k) % 2 ? c1 : c2); b.tri(q, s, r, (i * k) % 3 ? c1 : c2); }
  const g = b.mesh(); g.visible = false; g.set = f => { g.visible = f > .02; g.scale.set(1, .25 + .75 * f, 1); }; return g;
}
export function makeExcavator() {
  const root = new THREE.Group(), b = new Builder(), C = '#f5b62e', D = '#b87f14';
  for (const s of [-1, 1]) { const x = s * 1.18; b.side([[-1.5, .22], [1.5, .22], [1.72, .5], [1.5, .78], [-1.5, .78], [-1.72, .5]], .34, x, DEEP); for (const z of [-1.5, 1.5]) { b.cyl(.36, .36, .5, 12, x, .5, z, DARK, { z: Math.PI / 2 }); b.cyl(.2, .2, .58, 8, x, .5, z, CREAM, { z: Math.PI / 2 }); } for (let i = -2; i <= 2; i++) b.cyl(.15, .15, .46, 8, x, .22, i * .5, STEEL, { z: Math.PI / 2 }); }
  b.box(1.9, .4, 1.8, 0, .68, 0, DARK); b.cyl(.78, .78, .24, 16, 0, .98, 0, STEEL); root.add(b.mesh()); const roll = trackPads(root);
  const top = new THREE.Group(); root.add(top); const t = new Builder(); t.box(2.7, .28, 3.5, 0, 1.22, -.35, DARK, {}, .05); t.box(2.7, 1.0, 1.35, 0, 1.82, -1.5, C, {}, .1); t.box(2.5, .85, .5, 0, 1.75, -2.2, D, {}, .14); t.box(.95, .65, 1.5, .85, 1.66, -.2, C, {}, .08); for (let i = 0; i < 4; i++) t.box(.8, .06, .05, .65, 1.6 + i * .13, -2.46, DARK); t.cyl(.08, .08, .6, 8, .9, 2.6, -1.3, DARK);
  t.side([[-.75, 1.36], [.95, 1.36], [1.1, 1.95], [.85, 3.0], [-.75, 3.0]], 1.05, -.78, GLASS, .05); t.box(1.2, .13, 1.85, -.78, 3.06, .05, CREAM, {}, .05); t.side([[-.8, 1.34], [1.0, 1.34], [1.06, 1.78], [-.8, 1.78]], 1.1, -.78, C, .03); for (const s of [-1, 1]) for (const z of [-.72, .86]) t.bar([-.78 + s * .52, 1.7, z], [-.78 + s * .52, 3.02, z], .05, CREAM); t.cyl(.09, .11, .17, 8, -1.1, 3.2, -.5, ORANGE); for (const s of [-1, 1]) t.box(.16, .4, .7, s * .2, 1.6, .95, D); top.add(t.mesh());
  const L1 = 4.1, L2 = 3.3, boom = new THREE.Group(), stick = new THREE.Group(), bucket = new THREE.Group(); boom.position.set(0, 1.75, 1.0); top.add(boom); stick.position.z = L1; boom.add(stick); bucket.position.z = L2; stick.add(bucket);
  const bo = new Builder(); bo.side([[-.15, -.2], [.1, -.28], [1.8, .42], [4.2, -.16], [4.25, .16], [1.9, .98], [1.5, .95], [-.15, .25]], .38, 0, C, .05); for (const s of [-1, 1]) bo.bar([s * .3, -.35, .2], [s * .3, .5, 1.75], .075, STEEL); bo.bar([0, 1.0, 1.7], [0, .5, 3.7], .075, STEEL); bo.cyl(.17, .17, .56, 10, 0, 0, L1, DARK, { z: Math.PI / 2 }); boom.add(bo.mesh());
  const st = new Builder(); st.side([[-.75, .3], [-.5, .42], [.2, .3], [3.3, .13], [3.36, -.13], [.2, -.24], [-.2, -.1]], .3, 0, C, .04); st.bar([0, .42, -.2], [0, .34, 2.3], .06, STEEL); st.bar([0, .34, 2.3], [0, .3, 3.2], .05, DARK); st.cyl(.13, .13, .44, 10, 0, 0, L2, DARK, { z: Math.PI / 2 }); stick.add(st.mesh());
  const bk = new Builder(); bk.side([[-.12, .12], [.45, .4], [1.0, .28], [1.28, -.3], [1.2, -.36], [.92, .14], [.44, .26], [-.02, .02]], 1.3, 0, '#5d6068', .02); for (const s of [-1, 1]) bk.side([[-.05, .08], [.45, .34], [.97, .22], [1.2, -.32], [.2, -.38]], .07, s * .64, '#4a4c54', .015); for (let i = -2; i <= 2; i++) bk.side([[1.14, -.28], [1.28, -.24], [1.36, -.56]], .13, i * .27, STEEL, .01); bucket.add(bk.mesh());
  const dirt = mound(1.16, 1.0, .42, 4, 4); dirt.rotation.x = Math.PI; dirt.position.set(0, -.16, .66); bucket.add(dirt); const gems = [[-.3, .6], [.3, .8], [0, .45], [.1, 1.0]].map(([x, z]) => { const g = lump(.26); g.position.set(x, -.46, z); g.rotation.x = Math.PI; bucket.add(g); return g; });
  // The jackhammer and the claw hang on the same pin as the bucket. Both are built pointing along z, which hangs straight down.
  const hammer = new THREE.Group(), claw = new THREE.Group(); for (const g of [hammer, claw]) { g.position.z = L2; g.visible = false; stick.add(g); }
  const hb = new Builder(); for (const s of [-1, 1]) hb.side([[-.14, -.16], [.5, -.3], [1.25, -.3], [1.25, .3], [.5, .3], [-.14, .16]], .09, s * .27, '#4a4c54', .02); hb.box(.46, .46, 1.05, 0, 0, .72, C, {}, .06); hb.cyl(.2, .24, .22, 10, 0, 0, 1.34, DARK, { x: Math.PI / 2 }); for (const z of [.42, 1.0]) for (const s of [-1, 1]) hb.cyl(.06, .06, .08, 6, s * .34, 0, z, STEEL, { z: Math.PI / 2 }); hammer.add(hb.mesh());
  const chisel = new THREE.Group(), ch = new Builder(); ch.cyl(.105, .105, .62, 8, 0, 0, 1.62, STEEL, { x: Math.PI / 2 }); ch.cyl(.105, .02, .3, 8, 0, 0, 2.06, '#c9ced4', { x: -Math.PI / 2 }); chisel.add(ch.mesh()); hammer.add(chisel);
  const cb = new Builder(); cb.box(.34, .3, .5, 0, 0, .1, '#4a4c54', {}, .05); cb.cyl(.26, .26, .16, 12, 0, 0, .38, DARK, { x: Math.PI / 2 }); cb.box(1.06, .5, .2, 0, 0, .52, C, {}, .05); claw.add(cb.mesh());
  const jaws = [1, -1].map(s => { const j = new THREE.Group(), q = new Builder(); for (const x of [-.4, 0, .4]) q.side([[-.08, -.02], [.12, -.06], [.5, .34], [.86, .3], [1.14, -.06], [1.0, .48], [.5, .58], [-.04, .16]], .13, x, '#5d6068', .02); q.bar([-.47, .44, .56], [.47, .44, .56], .06, STEEL); j.add(q.mesh()); j.position.set(0, .12 * s, .56); if (s < 0) { const w = new THREE.Group(); w.rotation.z = Math.PI; w.position.copy(j.position); j.position.set(0, 0, 0); w.add(j); claw.add(w); } else claw.add(j); return j; });
  const grabbed = [[-.24, .1, 1.1], [.24, -.1, 1.12], [.02, .16, .86], [-.02, -.18, 1.36]].map(([x, y, z]) => { const g = lump(.3); g.position.set(x, y, z); g.rotation.x = Math.PI / 2; claw.add(g); return g; });
  const setTool = t => { bucket.visible = t === 'bucket'; hammer.visible = t === 'hammer'; claw.visible = t === 'claw'; }, grip = o => { for (const j of jaws) j.rotation.x = -o; };
  // Reach for a wrist position (distance out, height) with a given bucket angle. Plain two-bar geometry.
  const aim = (swing, out, up, curl) => { top.rotation.y = swing; const dz = out - 1.0, dy = up - 1.75, d = Math.min(L1 + L2 - .05, Math.max(1.4, Math.hypot(dz, dy))), th = Math.atan2(dy, dz) + Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), k = d / Math.hypot(dz, dy), ph = Math.atan2(dy * k - Math.sin(th) * L1, dz * k - Math.cos(th) * L1); boom.rotation.x = -th; stick.rotation.x = th - ph; bucket.rotation.x = hammer.rotation.x = claw.rotation.x = ph - curl; };
  return { root, roll, aim, dirt, gems, bucket, chisel, grabbed, setTool, grip };
}
export function makeHauler() {
  const root = new THREE.Group(), b = new Builder(), C = '#2fa07c', D = '#1f6b54';
  b.box(1.1, .3, 7.6, 0, .9, -.1, DARK); b.box(2.2, .5, 1.5, 0, .9, 3.1, C, {}, .07); b.side([[2.2, 1.0], [3.9, 1.0], [3.9, 1.75], [3.3, 2.0], [2.2, 2.0]], 2.0, 0, C, .07); cab(b, 1.85, 1.2, 2.05, 1.7, 1.25, C); b.box(2.4, .3, .25, 0, .7, 4.0, CREAM); for (let i = 0; i < 5; i++) b.box(1.2, .07, .05, 0, 1.1 + i * .13, 3.93, STEEL);
  for (const s of [-1, 1]) { b.box(.32, .26, .1, s * .76, 1.35, 3.94, CREAM); b.box(.08, .4, .26, s * 1.28, 2.2, 2.5, DARK); b.box(.66, .1, 1.4, s * 1.05, 1.5, 3.0, D); } root.add(b.mesh()); const w = wheels(root, [[3.0, 1.05, 1], [-1.7, 1.05], [-3.1, 1.05]], .64, .5, CREAM);
  const bed = new THREE.Group(); bed.position.set(0, 1.28, -3.7); root.add(bed); const e = new Builder(), L = 4.7; e.box(2.5, .16, L, 0, .08, L / 2 - .1, D); for (const s of [-1, 1]) { e.box(.13, 1.15, L, s * 1.22, .65, L / 2 - .1, C, {}, .03); for (let i = 0; i < 4; i++) e.box(.1, 1.0, .16, s * 1.32, .6, .4 + i * 1.25, D); e.box(.2, .14, L, s * 1.22, 1.26, L / 2 - .1, CREAM); } e.box(2.5, 1.5, .14, 0, .8, L - .15, C, {}, .03); e.box(2.4, .12, 1.0, 0, 1.6, L + .25, C, {}, .03); e.box(2.4, .8, .12, 0, .5, -.05, D, {}, .03); bed.add(e.mesh());
  const dirt = mound(2.26, L - .4, 1.5); dirt.position.set(0, .16, L / 2 - .1); bed.add(dirt); const gems = Array.from({ length: 12 }, (_, i) => { const g = lump(.3); g.position.set((i % 3 - 1) * .68, .4, .6 + Math.floor(i / 3) * 1.05 + (i % 2) * .2); bed.add(g); return g; });
  return { root, ...w, bed, dirt, gems };
}

// Wheel loader: bends in the middle to steer. The front half carries the arms and a wide bucket.
export function makeLoader() {
  const root = new THREE.Group(), b = new Builder(), C = '#2bb3c0', D = '#1b7d87', R = .78;
  b.box(1.3, .45, 3.0, 0, 1.05, -1.6, DARK); b.side([[-3.15, 1.0], [-.9, 1.0], [-.75, 2.05], [-2.9, 2.05], [-3.25, 1.7]], 1.6, 0, C, .08); b.box(2.0, .7, .45, 0, 1.05, -3.25, DARK, {}, .06); for (let i = 0; i < 4; i++) b.box(1.1, .06, .05, 0, 1.3 + i * .14, -3.27, STEEL);
  for (const s of [-1, 1]) { b.box(.7, .12, 1.7, s * 1.12, 1.72, -1.7, D, {}, .03); b.box(.16, .12, .1, s * .55, 1.75, -3.3, CREAM); } b.cyl(.08, .08, .8, 8, .5, 2.4, -2.4, DARK); b.cyl(.09, .11, .17, 8, -.4, 2.1, -2.8, ORANGE);
  cab(b, -.35, 1.65, 1.45, 1.6, 1.3, C); b.cyl(.28, .28, .7, 10, 0, 1.05, 0, STEEL); root.add(b.mesh());
  const rear = [], front = new THREE.Group(); root.add(front); const tires = [];
  for (const s of [-1, 1]) { const r = tire(R, .58, CREAM); r.position.set(s * 1.12, R, -1.7); root.add(r); tires.push(r); const f = tire(R, .58, CREAM); f.position.set(s * 1.12, R, 1.7); front.add(f); tires.push(f); }
  const fb = new Builder(); fb.box(1.0, .55, 2.6, 0, 1.05, 1.2, DARK); for (const s of [-1, 1]) fb.box(.7, .12, 1.7, s * 1.12, 1.72, 1.7, D, {}, .03); fb.box(1.2, .5, .4, 0, 1.35, .45, C, {}, .05); for (const s of [-1, 1]) fb.box(.18, .14, .1, s * .45, 1.65, .2, CREAM); front.add(fb.mesh());
  // Arms swing from up by the cab; the bucket stays level on the end of them.
  const L = 3.2, boom = new THREE.Group(); boom.position.set(0, 2.15, .15); front.add(boom);
  const ab = new Builder(); for (const s of [-1, 1]) ab.side([[-.25, -.2], [.25, -.24], [L - .2, -.14], [L + .14, 0], [L - .2, .16], [.25, .24], [-.25, .2]], .2, s * .95, C, .03); ab.box(2.1, .22, .26, 0, 0, 1.4, D, {}, .03); ab.cyl(.15, .15, 2.3, 10, 0, 0, 0, DARK, { z: Math.PI / 2 }); for (const s of [-1, 1]) ab.bar([s * .5, -.9, -.1], [s * .5, -.05, 1.6], .07, STEEL); boom.add(ab.mesh());
  const bucket = new THREE.Group(); bucket.position.z = L; boom.add(bucket); const bk = new Builder(), W = 3.0;
  bk.side([[-.05, .35], [.1, .38], [.05, -.42], [1.15, -.52], [1.3, -.64], [-.1, -.6], [-.16, .28]], W, 0, '#5d6068', .03); for (const s of [-1, 1]) bk.side([[-.1, .36], [.55, .12], [1.28, -.5], [1.2, -.64], [-.12, -.6]], .07, s * (W / 2), '#4a4c54', .015); bk.box(W, .1, .12, 0, -.62, 1.3, STEEL); bk.cyl(.13, .13, 2.0, 10, 0, 0, 0, DARK, { z: Math.PI / 2 }); bucket.add(bk.mesh());
  const dirt = mound(2.7, .95, .55, 5, 4); dirt.position.set(0, -.5, .55); bucket.add(dirt);
  const gems = [[-.8, .5], [.7, .6], [0, .35], [.2, .85]].map(([x, z]) => { const g = lump(.3); g.position.set(x, -.3, z); bucket.add(g); return g; });
  // Bucket bottom `h` meters above the ground under the machine, tipped forward by `tip` radians.
  const aim = (h, tip) => { const a = Math.asin(Math.max(-1, Math.min(1, (h + .62 - 2.15) / L))); boom.rotation.x = -a; bucket.rotation.x = a + tip; };
  return { root, front, boom, bucket, dirt, gems, aim, roll: d => tires.forEach(t => { t.rotation.x += d / R; }), steer: a => { front.rotation.y = a * 1.3; } };
}

// Road painter: a small truck with a paint tank and a spray bar out the back.
export function makePainter() {
  const root = new THREE.Group(), b = new Builder(), C = '#eef0f3', D = '#d9443a', Y = '#ffd25a';
  b.box(1.0, .26, 5.0, 0, .75, -.4, DARK); b.box(2.0, .5, 1.3, 0, .82, 1.6, C, {}, .07); b.side([[.9, .95], [2.35, .95], [2.35, 1.5], [1.8, 1.7], [.9, 1.7]], 1.8, 0, C, .07); cab(b, .6, 1.05, 1.8, 1.55, 1.1, D);
  for (const s of [-1, 1]) { b.box(.3, .22, .1, s * .62, 1.15, 2.37, CREAM); b.box(.6, .1, 1.2, s * .95, 1.25, 1.55, D); b.box(.6, .1, 1.5, s * .95, 1.25, -1.9, DARK); }
  b.box(2.1, .16, 3.0, 0, 1.0, -1.75, '#53565f'); b.cyl(.72, .72, 2.4, 16, 0, 1.85, -1.8, Y, { x: Math.PI / 2 }); for (const z of [-2.7, -.9]) b.cyl(.76, .76, .12, 16, 0, 1.85, z, D, { x: Math.PI / 2 }); b.cyl(.2, .2, .2, 10, 0, 2.62, -1.4, DARK);
  for (let i = 0; i < 6; i++) b.box(.32, .06, .3, (i - 2.5) * .34, 1.1, -3.3, i % 2 ? D : C); // striped back board
  b.bar([0, .9, -3.2], [0, .5, -3.7], .07, STEEL); b.box(.5, .14, .3, 0, .45, -3.75, DARK); for (const s of [-1, 0, 1]) b.cyl(.06, .03, .14, 8, s * .14, .32, -3.75, Y);
  root.add(b.mesh()); return { root, ...wheels(root, [[1.6, .95, 1], [-1.9, .95]], .5, .38, CREAM) };
}

// Log trailer: hooks on behind the log truck. Its origin is the hitch; it trails toward -z.
export function makeTrailer() {
  const root = new THREE.Group(), b = new Builder(), C = '#e0483e', D = '#a12f2b';
  b.bar([0, .95, 0], [0, .95, -1.9], .09, DARK); b.box(1.0, .26, 5.6, 0, .95, -4.5, DARK); b.cyl(.14, .14, .2, 8, 0, .95, 0, STEEL);
  for (const z of [-2.5, -6.4]) { b.box(2.3, .2, .24, 0, 1.15, z, D); for (const s of [-1, 1]) b.box(.15, 1.5, .2, s * 1.1, 1.9, z, STEEL); }
  for (const s of [-1, 1]) { b.box(.6, .1, 2.4, s * 1.0, 1.42, -6.3, C); b.box(.18, .14, .06, s * .9, 1.1, -7.32, D); }
  root.add(b.mesh()); const w = wheels(root, [[-5.7, 1.0], [-6.9, 1.0]], .58, .46, CREAM);
  const slots = [[-.64, 1.55], [0, 1.55], [.64, 1.55], [-.32, 2.08], [.32, 2.08], [0, 2.6]], tall = [1.55, 2.09, 2.63].flatMap(y => [-.66, 0, .66].map(x => [x, y])), all = tall.map(() => { const l = makeLog(); l.visible = false; root.add(l); return l; });
  const ext = new Builder(); for (const z of [-2.5, -6.4]) for (const s of [-1, 1]) ext.box(.19, 1.0, .24, s * 1.1, 2.75, z, '#ffc93d'); const posts = ext.mesh(); posts.visible = false; root.add(posts);
  const out = { root, ...w, logs: all.slice(0, 6), setRack: big => { posts.visible = big; const at = big ? tall : slots; all.forEach((l, i) => { if (at[i]) l.position.set(at[i][0], at[i][1], -4.45); else l.visible = false; }); out.logs = big ? all : all.slice(0, 6); } };
  out.setRack(false); return out;
}

// Track pads that run around any outline. `pts` is [z, y] corners, `x` the distance of each track from the middle.
function trackLoop(root, pts, x, w, round = .16) {
  const c = [], n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], cut = q => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(.45, round / d); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, A = cut(a), B = cut(b); for (const t of [0, .5, 1]) c.push([(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * p[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * p[1] + t * t * B[1]]); }
  const at = [0]; c.forEach((p, i) => { const q = c[(i + 1) % c.length]; at.push(at[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }); const per = at.at(-1), count = Math.round(per / .2);
  const pb = new Builder(); pb.box(w, .05, .17, 0, 0, 0, '#3a3b44', {}, .015); pb.box(w * .96, .07, .035, 0, .05, 0, '#54555f', {}, .01); const pads = new THREE.InstancedMesh(pb.geometry(), toon, count * 2); pads.castShadow = true; pads.frustumCulled = false; root.add(pads);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), pos = [0, 0];
  const roll = (l, r) => { pos[0] += l; pos[1] += r; for (let k = 0; k < 2; k++) for (let i = 0; i < count; i++) { const d = ((i / count * per + pos[k]) % per + per) % per; let j = 0; while (at[j + 1] < d) j++; const a = c[j], b = c[(j + 1) % c.length], f = (d - at[j]) / (at[j + 1] - at[j]); m.compose(p.set(k ? -x : x, a[1] + (b[1] - a[1]) * f, a[0] + (b[0] - a[0]) * f), q.setFromAxisAngle(X, -Math.atan2(b[1] - a[1], b[0] - a[0])), one); pads.setMatrixAt(k * count + i, m); } pads.instanceMatrix.needsUpdate = true; };
  roll(0, 0); return roll;
}

// Skid steer: a small tracked loader that spins on the spot. The arms swing from behind the cab.
export function makeSkid() {
  const root = new THREE.Group(), b = new Builder(), C = '#a8c62f', D = '#71891a', GREY = '#3c3f48';
  // the outline of each track, going over the top toward the front
  const loop = [[-1.42, .5], [-.72, 1.2], [.98, .62], [1.3, .34], [1.08, .07], [-1.22, .07]], roll = trackLoop(root, loop, .98, .42);
  for (const s of [-1, 1]) { const x = s * .98; b.side([[-1.2, .22], [1.05, .22], [1.12, .42], [.3, .68], [-.6, .98], [-.9, .9]], .26, x, C, .03); b.cyl(.24, .24, .36, 12, x, .94, -.72, DARK, { z: Math.PI / 2 }); b.cyl(.13, .13, .42, 8, x, .94, -.72, CREAM, { z: Math.PI / 2 }); for (const [z, y, r] of [[1.08, .33, .2], [-1.2, .36, .22]]) b.cyl(r, r, .34, 10, x, y, z, DARK, { z: Math.PI / 2 }); for (let i = 0; i < 5; i++) b.cyl(.13, .13, .36, 8, x, .24, -.8 + i * .4, STEEL, { z: Math.PI / 2 }); }
  b.box(1.4, .75, 2.5, 0, .72, -.15, GREY, {}, .06); b.box(1.44, 1.0, .75, 0, 1.45, -1.3, C, {}, .1); for (let i = 0; i < 5; i++) b.box(1.0, .06, .05, 0, 1.15 + i * .13, -1.7, DARK); b.box(1.7, .4, .3, 0, .62, -1.62, D, {}, .05);
  for (const s of [-1, 1]) { b.side([[-1.75, .95], [-1.0, .95], [-1.02, 1.75], [-1.2, 2.3], [-1.62, 2.3], [-1.78, 1.9]], .16, s * .82, C, .03); b.box(.16, .12, .06, s * .55, 1.75, -1.7, '#d9443a'); }
  // cab with a mesh guard on each side
  b.side([[-.85, 1.05], [.75, 1.05], [.92, 1.5], [.72, 2.72], [-.85, 2.72]], 1.22, 0, GLASS, .05); b.box(1.4, .14, 1.85, 0, 2.8, -.08, GREY, {}, .05); b.box(.85, .18, .8, 0, 2.95, -.25, GREY, {}, .05); b.cyl(.08, .1, .16, 8, .45, 2.95, .45, ORANGE);
  for (const s of [-1, 1]) { for (const [z, Z] of [[.8, .7], [-.85, -.85]]) b.bar([s * .63, 1.05, z], [s * .63, 2.76, Z], .05, GREY); for (let i = 0; i < 7; i++) b.bar([s * .645, 1.3, -.75 + i * .23], [s * .645, 2.65, -.75 + i * .23], .014, DARK, 4); for (let i = 0; i < 6; i++) b.bar([s * .645, 1.35 + i * .24, -.82], [s * .645, 1.35 + i * .24, .7], .014, DARK, 4); b.box(.2, .13, .08, s * .48, 2.62, .82, CREAM); }
  b.box(1.2, .55, .3, 0, .95, .95, C, {}, .05); root.add(b.mesh());
  const L = 3.4, boom = new THREE.Group(); boom.position.set(0, 2.05, -1.38); root.add(boom); const a = new Builder();
  for (const s of [-1, 1]) { a.side([[-.16, -.16], [.3, -.24], [2.3, -.14], [2.95, -.12], [L - .1, -.14], [L - .1, .14], [3.0, .34], [2.3, .2], [.3, .2], [-.16, .16]], .17, s * .98, C, .03); a.side([[.9, -.05], [1.9, -.02], [1.9, .06], [.9, .06]], .02, s * 1.08, '#d9443a', .005); a.bar([s * .98, -.95, .75], [s * .98, -.12, 1.7], .06, STEEL); a.bar([s * .5, .1, 2.75], [s * .5, .24, L - .1], .055, STEEL); }
  a.cyl(.09, .09, 2.1, 10, 0, 0, 0, DARK, { z: Math.PI / 2 }); a.box(1.95, .2, .2, 0, .04, 2.85, D, {}, .03); boom.add(a.mesh());
  const bucket = new THREE.Group(); bucket.position.z = L; boom.add(bucket); const k = new Builder(), W = 2.4;
  k.side([[-.02, .42], [.1, .46], [.08, -.34], [1.0, -.42], [1.16, -.52], [-.04, -.5], [-.12, .3]], W, 0, '#4d5059', .03); for (const s of [-1, 1]) k.side([[-.06, .44], [.42, .22], [1.12, -.38], [1.06, -.52], [-.06, -.48]], .07, s * (W / 2), GREY, .015); k.box(W, .08, .1, 0, -.5, 1.16, STEEL); k.box(1.5, .5, .1, 0, 0, -.06, GREY, {}, .02); bucket.add(k.mesh());
  const dirt = mound(2.15, .85, .5, 5, 4); dirt.position.set(0, -.41, .5); bucket.add(dirt); const gems = [[-.65, .45], [.6, .5], [0, .3], [.1, .75]].map(([x, z]) => { const g = lump(.27); g.position.set(x, -.24, z); bucket.add(g); return g; });
  const aim = (h, tip) => { const q = Math.asin(Math.max(-1, Math.min(1, (h + .52 - 2.05) / L))); boom.rotation.x = -q; bucket.rotation.x = q + tip; };
  return { root, boom, bucket, dirt, gems, aim, roll };
}

// Hook lift truck. The arm is one stiff L that swings from the frame up over the back.
export const HOOK = { z: -1.7, y: 1.3, reach: 2.45, up: 1.52 }; // pivot, and where the hook sits from it when stowed
export function makeHook() {
  const root = new THREE.Group(), b = new Builder(), C = '#f0ebe0', D = '#a3324c';
  b.box(1.0, .3, 7.9, 0, .88, -.1, DARK); b.box(2.2, .5, 1.5, 0, .9, 3.1, C, {}, .07); b.side([[2.2, 1.0], [4.0, 1.0], [4.02, 1.62], [3.5, 1.86], [2.2, 2.0]], 1.95, 0, C, .08); cab(b, 1.85, 1.2, 2.05, 1.7, 1.25, C);
  b.box(2.4, .32, .25, 0, .7, 4.05, STEEL); for (let i = 0; i < 5; i++) b.box(1.0, .06, .05, 0, 1.08 + i * .12, 4.03, STEEL); b.box(1.98, .16, 1.75, 0, 1.36, 3.1, D, {}, .03); b.box(2.12, .16, 1.32, 0, 1.36, 1.85, D, {}, .03);
  for (const s of [-1, 1]) { b.box(.34, .24, .1, s * .76, 1.36, 4.02, CREAM); b.box(.08, .46, .28, s * 1.3, 2.25, 2.5, DARK); b.box(.66, .1, 1.4, s * 1.05, 1.5, 3.0, D); b.box(.62, .1, 2.9, s * 1.05, 1.36, -2.4, DARK); b.box(.16, 1.0, .16, s * .95, 1.0, 1.0, STEEL); b.box(.5, .45, 1.3, s * .95, .75, .35, STEEL, {}, .05); b.cyl(.09, .09, 1.6, 8, s * .92, 2.35, 1.08, STEEL); b.box(.18, .22, 3.0, s * .42, 1.12, -2.4, DARK); }
  for (let i = -1; i <= 1; i++) b.box(.16, .1, .12, i * .5, 3.12, 2.3, ORANGE); b.cyl(.16, .16, 1.5, 10, 0, 1.18, -3.85, STEEL, { z: Math.PI / 2 }); root.add(b.mesh());
  const arm = new THREE.Group(); arm.position.set(0, HOOK.y, HOOK.z); root.add(arm); const a = new Builder(), R = HOOK.reach, U = HOOK.up;
  a.box(.4, .3, R + .2, 0, -.04, R / 2, DARK, {}, .04); a.box(.34, U + .1, .34, 0, U / 2 - .08, R + .12, DARK, {}, .04); a.box(.36, .3, .36, 0, U * .62, R + .12, D, {}, .03); a.cyl(.2, .2, .8, 10, 0, 0, 0, STEEL, { z: Math.PI / 2 }); a.side([[R + .3, U - .1], [R + .3, U + .22], [R - .1, U + .2], [R - .16, U + .02], [R - .06, U + .02], [R - .02, U + .08], [R + .08, U + .06], [R + .06, U - .1]], .16, 0, '#c9ced4', .02); arm.add(a.mesh());
  const rams = [-1, 1].map(s => { const g = new THREE.Group(), q = new Builder(); q.cyl(.09, .09, 1, 8, 0, .5, 0, DARK); q.cyl(.055, .055, 1, 8, 0, 1.2, 0, STEEL); g.add(q.mesh()); g.position.set(s * .32, 1.12, .3); root.add(g); return g; });
  // turn: 0 stowed, larger swings it back over the tail
  const lift = turn => { arm.rotation.x = -turn; const z = HOOK.z + Math.cos(turn) * 1.35, y = HOOK.y + Math.sin(turn) * 1.35, dz = z - .3, dy = y - 1.12; for (const g of rams) { g.rotation.x = Math.atan2(dz, dy); g.scale.y = Math.hypot(dz, dy) / 1.7; } }; lift(0);
  return { root, ...wheels(root, [[3.0, 1.05, 1], [-1.7, 1.05], [-3.1, 1.05]], .64, .5, STEEL), arm, lift };
}
// The flatbed that rides on it. Origin is the bottom of the front edge; the ramp is at the far end (-z).
export const DECK = { long: 6.4, ramp: 1.4, wide: 3.0, high: .34, bar: 1.5 };
export function makeDeck() {
  const root = new THREE.Group(), b = new Builder(), C = '#34486b', D = '#22304a', L = DECK.long, F = L - DECK.ramp, W = DECK.wide;
  for (const s of [-1, 1]) { b.box(.16, .24, F, s * .5, .13, -F / 2, D); b.box(.14, .24, F + .02, s * (W / 2 - .07), .2, -F / 2, D, {}, .02); b.cyl(.13, .13, .2, 10, s * .75, .13, -F + .35, DARK, { z: Math.PI / 2 }); b.cyl(.13, .13, .2, 10, s * .75, .13, -.3, DARK, { z: Math.PI / 2 }); }
  b.box(W, .08, F, 0, .3, -F / 2, C, {}, .015); b.side([[-F + .02, .34], [-L, .05], [-L, 0], [-F + .02, .2]], W, 0, C, .01); for (let i = 1; i < 5; i++) b.box(W - .3, .02, .05, 0, .345, -i * F / 5, D, {}, .005); for (let i = 0; i < 5; i++) b.box(W - .3, .03, .05, 0, .3 - i * .055, -F - .2 - i * .26, '#ffd25a', { x: -.2 }, .005);
  // headboard: solid below, open mesh above, corners cut off
  b.box(W, .62, .1, 0, .62, -.08, C, {}, .02); const top = 1.72, e = W / 2; for (const [p, q] of [[[-e, .9], [-e, 1.35]], [[-e, 1.35], [-e + .4, top]], [[-e + .4, top], [e - .4, top]], [[e - .4, top], [e, 1.35]], [[e, 1.35], [e, .9]]]) b.bar([p[0], p[1], -.08], [q[0], q[1], -.08], .07, C);
  for (let i = 1; i < 16; i++) { const x = -e + i * W / 16, h = Math.min(top, 1.35 + Math.min(x + e, e - x) * .925); b.bar([x, .93, -.08], [x, h, -.08], .015, D, 4); } for (let i = 0; i < 5; i++) { const y = 1.03 + i * .15, w = y > 1.35 ? e - (y - 1.35) * 1.08 : e; b.bar([-w, y, -.08], [w, y, -.08], .015, D, 4); }
  for (const s of [-1, 1]) b.bar([s * .5, .1, .02], [s * .2, top + .06, .02], .08, D); b.bar([-.22, DECK.bar, .06], [.22, DECK.bar, .06], .06, STEEL); root.add(b.mesh()); return { root };
}

// A crew cab pickup with a flat work bed, and the rack that guards its back window.
export function makePickup() {
  const root = new THREE.Group(), b = new Builder(), C = '#3f5f8f', D = '#24262e', K = '#33353f';
  b.box(1.0, .24, 6.2, 0, .62, -.1, DARK); b.side([[1.5, .62], [3.12, .62], [3.18, 1.22], [2.95, 1.42], [1.5, 1.52]], 1.9, 0, C, .09); b.side([[-.62, .62], [1.6, .62], [1.6, 1.5], [-.62, 1.5]], 1.9, 0, C, .06); b.side([[-.62, 1.45], [1.62, 1.45], [1.0, 2.18], [-.55, 2.18]], 1.7, 0, GLASS, .06); b.box(1.72, .1, 1.62, 0, 2.2, .22, C, {}, .05);
  for (const s of [-1, 1]) { b.bar([s * .84, 1.48, 1.58], [s * .82, 2.16, .98], .05, C); b.bar([s * .85, 1.48, .5], [s * .82, 2.16, .46], .055, C); b.bar([s * .85, 1.48, -.56], [s * .82, 2.16, -.5], .07, C); b.box(.05, .08, 2.1, s * .955, .95, .5, STEEL, {}, .01); for (const z of [.72, -.3]) b.box(.05, .06, .2, s * .955, 1.3, z, STEEL, {}, .01); b.box(.16, .3, .22, s * 1.16, 1.6, 1.35, D, {}, .03); b.box(.36, .24, .08, s * .68, 1.12, 3.16, CREAM); b.box(.42, .08, 1.15, s * .86, 1.12, 2.1, D, {}, .03); b.box(.3, .1, 1.9, s * 1.0, .5, .45, STEEL, {}, .02); }
  b.box(2.0, .28, .22, 0, .62, 3.22, STEEL, {}, .04); b.box(1.0, .42, .06, 0, 1.08, 3.18, D); for (let i = 0; i < 3; i++) b.box(.95, .05, .05, 0, .95 + i * .13, 3.22, STEEL);
  // flat bed with tool boxes along each side
  b.box(2.36, .14, 2.65, 0, 1.12, -2.05, K, {}, .02); for (let i = 0; i < 6; i++) b.box(2.1, .02, .04, 0, 1.195, -1.0 - i * .42, D, {}, .005); for (const s of [-1, 1]) { b.box(.42, .46, .62, s * .96, .84, -1.05, K, {}, .03); b.box(.42, .46, .56, s * .96, .84, -3.05, K, {}, .03); b.box(.05, .1, .16, s * 1.18, .86, -1.05, STEEL); b.box(.05, .1, .16, s * 1.18, .86, -3.05, STEEL); b.box(.28, .15, .05, s * .92, .9, -3.35, '#d9443a'); b.box(.4, .5, .04, s * .92, .5, -2.72, D, {}, .01); }
  b.box(2.0, .14, .16, 0, .72, -3.4, STEEL); b.cyl(.09, .09, .16, 8, 0, .84, -3.48, STEEL);
  for (const s of [-1, 1]) { b.bar([s * 1.05, 1.15, -.8], [s * .98, 2.2, -.74], .07, K); b.box(.24, .16, .06, s * .74, 2.12, -.82, '#d9443a'); } b.bar([-.98, 2.2, -.74], [.98, 2.2, -.74], .07, K); for (let i = 0; i < 4; i++) b.bar([-1.02, 1.4 + i * .19, -.78], [1.02, 1.4 + i * .19, -.78], .025, K); for (const s of [-1, 1]) b.bar([s * .32, 1.2, -.79], [s * .32, 2.18, -.75], .035, K);
  root.add(b.mesh()); return { root, ...wheels(root, [[2.1, .92, 1], [-2.05, .95]], .5, .36, STEEL) };
}
// Workshop trailer: fuel tank, compressor, a big steel box and a radio mast to call machines with. Origin is the hitch.
export function makeCaller() {
  const root = new THREE.Group(), b = new Builder(), C = '#ef7a22', D = '#b9560f', G = '#aeb6be', K = '#2f323b';
  for (const s of [-1, 1]) { b.bar([0, .78, 0], [s * .95, .78, -1.7], .08, K); b.box(.14, .2, 5.3, s * .95, .78, -4.2, K); b.box(.4, .1, 2.0, s * 1.15, 1.08, -5.0, K); b.box(.18, .14, .06, s * .9, .95, -6.88, '#d9443a'); } b.cyl(.13, .13, .16, 8, 0, .8, 0, STEEL); b.bar([0, .15, -.75], [0, 1.2, -.75], .05, STEEL); b.box(.3, .05, .3, 0, .14, -.75, STEEL); b.box(2.3, .12, 5.2, 0, .92, -4.25, G, {}, .02); b.box(1.5, .5, 1.1, 0, .6, -2.7, C, {}, .04);
  b.cyl(.72, .72, 2.2, 18, 0, 1.85, -2.45, '#22232a', { z: Math.PI / 2 }); for (const s of [-1, 1]) { b.cyl(.6, .72, .12, 18, s * 1.13, 1.85, -2.45, '#22232a', { z: -s * Math.PI / 2 }); b.cyl(.745, .745, .09, 18, s * .62, 1.85, -2.45, CREAM, { z: Math.PI / 2 }); b.side([[-3.0, .98], [-1.9, .98], [-2.05, 1.4], [-2.45, 1.2], [-2.85, 1.4]], .16, s * .62, C, .02); } b.cyl(.12, .12, .14, 10, .25, 2.6, -2.45, '#3a3b44');
  b.box(2.36, 2.5, 3.4, 0, 2.25, -5.1, C, {}, .05); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.box(.06, 2.1, .14, s * 1.2, 2.25, -3.7 - i * .35, D, {}, .015); for (let i = 0; i < 6; i++) b.box(.14, 2.1, .06, (i - 2.5) * .36, 2.25, -6.82, D, {}, .015);
  for (const x of [-1, 1]) for (const y of [1.05, 3.45]) for (const z of [-3.45, -6.75]) b.box(.22, .22, .22, x * 1.1, y, z, K, {}, .02);
  b.box(2.2, .08, .85, 0, 2.72, -3.0, K); b.box(.95, .95, .55, .5, 3.24, -3.1, G, {}, .03); for (const x of [.27, .73]) b.box(.4, .8, .04, x, 3.24, -2.81, '#c5ccd2', {}, .01); b.cyl(.2, .2, .85, 12, -.55, 3.0, -3.05, '#6f8f7a', { z: Math.PI / 2 }); b.box(.34, .28, .3, -.4, 3.32, -3.05, K, {}, .03); b.cyl(.13, .13, .3, 10, -.78, 3.3, -3.05, K, { z: Math.PI / 2 });
  // round badge on each side: a horn calling out
  for (const s of [-1, 1]) { const f = { z: Math.PI / 2 }; b.cyl(.86, .86, .05, 24, s * 1.25, 2.3, -5.1, K, f); b.cyl(.78, .78, .06, 24, s * 1.255, 2.3, -5.1, CREAM, f); b.box(.05, .26, .3, s * 1.29, 2.3, -5.48, K, {}, .01); b.side([[-5.32, 2.18], [-4.95, 1.92], [-4.95, 2.68], [-5.32, 2.42]], .05, s * 1.29, K, .01); for (let i = 0; i < 3; i++) b.box(.05, .07, .26, s * 1.29, 2.3 + (i - 1) * .27, -4.72, D, { x: (1 - i) * -.45 }, .01); }
  b.bar([-.9, 3.4, -6.4], [-.9, 5.0, -6.4], .045, STEEL); for (const y of [4.3, 4.65]) b.bar([-1.2, y, -6.4], [-.6, y, -6.4], .025, STEEL); root.add(b.mesh());
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff5a3c' })); lamp.position.set(-.9, 5.08, -6.4); root.add(lamp);
  return { root, lamp, ...wheels(root, [[-4.45, 1.12], [-5.55, 1.12]], .5, .34, C) };
}

// A cabin to sleep in. Faces +z. `glow(0..1)` lights the windows.
export function makeCabin() {
  const root = new THREE.Group(), b = new Builder(), A = '#a9683c', B = '#94582f', R = '#3f6f8a', T = '#6b4128', w = 5.2, d = 4.2;
  b.box(w + 1.0, .3, d + 2.4, 0, .1, .7, '#8d8a84', {}, .05); for (let i = 0; i < 7; i++) { const y = .42 + i * .36; for (const s of [-1, 1]) { b.cyl(.19, .19, w + .5, 8, 0, y, s * d / 2, i % 2 ? A : B, { z: Math.PI / 2 }); b.cyl(.19, .19, d + .5, 8, s * w / 2, y + .1, 0, i % 2 ? B : A, { x: Math.PI / 2 }); } } b.box(w - .1, 2.6, d - .1, 0, 1.5, 0, T);
  for (const s of [-1, 1]) { b.side([[-d / 2 - .1, 2.8], [d / 2 + .1, 2.8], [0, 4.55]], .22, s * (w / 2 - .05), A, .02); b.box(w + 1.1, .16, 3.1, 0, 3.72, s * 1.24, R, { x: s * .69 }, .04); for (let i = 0; i < 3; i++) b.box(w + 1.12, .05, .07, 0, 4.35 - i * .62 + .12, s * (.52 + i * .76), '#2f5870', { x: s * .69 }, .01); } b.box(w + 1.15, .16, .3, 0, 4.72, 0, '#2f5870', {}, .04);
  b.box(w + .4, .12, 1.6, 0, 2.72, 2.85, R, { x: .22 }, .03); for (const x of [-2.5, -.95, .95, 2.5]) b.box(.16, 2.4, .16, x, 1.4, 3.4, T); for (const s of [-1, 1]) for (const y of [.62, .98]) b.box(1.5, .09, .09, s * 1.72, y, 3.4, T);
  b.box(1.05, 2.0, .12, 0, 1.25, d / 2 + .2, '#c7503c', {}, .03); b.cyl(.06, .06, .08, 8, .36, 1.25, d / 2 + .3, '#ffd25a', { x: Math.PI / 2 }); b.box(1.6, .16, .7, 0, .16, 4.1, '#8d8a84', {}, .04);
  b.box(.85, 3.4, .85, 1.7, 3.6, -1.1, '#8d8a84', {}, .05); b.box(1.0, .2, 1.0, 1.7, 5.3, -1.1, '#6f6c67', {}, .04); for (const [x, y] of [[1.4, 4.7], [2.0, 5.0], [1.55, 5.05]]) b.box(.3, .16, .06, x, y, -.66, '#a5a29b', {}, .02);
  const pane = new THREE.MeshBasicMaterial({ color: '#27455c' }), glass = (x, y, z, W, H, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), pane); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); };
  for (const s of [-1, 1]) { const x = s * 1.65, z = d / 2 + .24; b.box(1.16, 1.06, .08, x, 1.65, z - .05, CREAM, {}, .02); glass(x, 1.65, z, .96, .86, 0); b.box(.06, .86, .04, x, 1.65, z + .02, CREAM, {}, .005); b.box(.96, .06, .04, x, 1.65, z + .02, CREAM, {}, .005); const X = s * (w / 2 + .24); b.box(.08, 1.06, 1.36, X - s * .05, 1.75, 0, CREAM, {}, .02); glass(X, 1.75, 0, 1.16, .86, s * Math.PI / 2); b.box(.04, .86, .06, X + s * .02, 1.75, 0, CREAM, {}, .005); }
  root.add(b.mesh()); const cold = new THREE.Color('#27455c'), warm = new THREE.Color('#ffcf6e'); return { root, glow: k => pane.color.copy(cold).lerp(warm, k) };
}
