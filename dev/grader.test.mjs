// Grade a whole bumpy field in side-by-side strips, again and again. Every sweep has to make it better.
import { Terrain, N, CELL, HALF } from '../js/terrain.js';
import { Grader } from '../js/vehicles.js';
const nop = () => {}, vec = { set: nop }, stub = { root: { position: vec, rotation: vec }, blade: { position: {}, rotation: {}, scale: {} }, heap: { set: nop }, roll: nop };
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) fail++; };
function field(mode, x0, z0, wide, bumps, sweeps = 3) {
  const t = new Terrain(), g = new Grader(stub, t, { nearest: () => null }, { add: nop }, { clod: nop, puff: nop }); if (wide) g.w = wide;
  if (bumps) t.box(x0, z0, 0, -9, 9, -12, 12, i => { t.h[i] += Math.random() * .5; t.firm[i] = t.h[i]; });
  const rough = (pad = 0) => { let s = 0, n = 0, step = 0; for (let z = z0 - 8; z <= z0 + 8; z += .5) for (let x = x0 - 8 - pad; x <= x0 + 8 + pad; x += .5) { const h = t.height(x, z); let m = 0, k = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { m += t.height(x + a, z + b); k++; } s += (h - m / k) ** 2; n++; step = Math.max(step, Math.abs(h - t.height(x + .5, z)), Math.abs(h - t.height(x, z + .5))); } return [+(Math.sqrt(s / n) * 100).toFixed(1), +(step * 100).toFixed(0)]; };
  const out = [rough(4)]; g.place(x0 - 8, z0 - 13, 0); g.mode = 0; if (mode) g.setMode(mode);
  for (let k = 0; k < sweeps; k++) { for (let x = -9, i = 0; x <= 11; x += g.w - .6, i++) { const L = g.lockAt; g.place(x0 + x, z0 + (i % 2 ? 13 : -13), i % 2 ? Math.PI : 0); g.lockAt = L; g.down = true; for (let n = 0; n < 60 * 12 && Math.abs(g.z - z0) < 14; n++) { g.step(1 / 60, { x: 0, y: 1 }); t.slump(1); } } out.push(rough(4)); }
  return out; // [unevenness in cm, biggest step in cm], including 4 m outside the field so ridges count
}
for (const [name, ...a] of [['Smooth on natural land', 0, -30, -48], ['Smooth on a torn-up field', 0, -30, -48, 0, 1], ['Smooth on a side slope', 0, 30, -20, 0, 1], ['Flat on a torn-up field', 1, -30, -48, 0, 1], ['Smooth with the wide blade', 0, -30, -48, 5.4, 1]]) {
  const r = field(...a), last = r.at(-1); ok(name, last[0] <= Math.max(4, r[0][0] * .75) && last[1] < 25 && last[0] <= r[1][0] + .3, JSON.stringify(r));
}
process.exit(fail);
