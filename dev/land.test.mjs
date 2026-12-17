// New land has to join on without a step, leave the old map alone, and survive a save.
import { Terrain, N, PLOTS, HALF } from '../js/terrain.js';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) fail++; };
const t = new Terrain(); const home = t.block(0), v = t.volume();
t.box(60, 0, 0, -5, 5, -8, 8, i => { t.h[i] = Math.max(t.rock[i], t.h[i] - 2); t.firm[i] = t.h[i]; }); // dug right up to the old edge
t.box(0, 61, 0, -6, 6, -4, 4, i => { t.h[i] += 1.5; t.firm[i] = t.h[i]; });
const before = t.h.slice(), across = (x0, x1, z0, z1, X) => { let m = 0; for (let z = z0; z < z1; z += .5) for (let x = x0; x < x1; x += .5) m = Math.max(m, Math.abs(t.height(x, z) - (X ? t.height(x + .5, z) : t.height(x, z + .5)))); return +m.toFixed(2); }, step = (x0, x1, z0, z1) => { let m = 0; for (let z = z0; z < z1; z += .5) for (let x = x0; x < x1; x += .5) m = Math.max(m, Math.abs(t.height(x, z) - t.height(x + .5, z)), Math.abs(t.height(x, z) - t.height(x, z + .5))); return +m.toFixed(2); };
for (const k of [2, 1, 3]) { const s = performance.now(); t.open(k); console.log('    plot', k, (performance.now() - s).toFixed(0), 'ms'); }
let moved = 0; for (let z = 0; z < 256; z++) for (let x = 0; x < 256; x++) moved = Math.max(moved, Math.abs(t.h[z * N + x] - before[z * N + x])); ok('old land untouched inside its edge', moved === 0, moved);
ok('no step along the +x seam', Math.max(across(63, 67, -62, 0, 1), across(63, 67, 12, 62, 1)) < .75, 'away from the natural cliff'); ok('no step along the +z seam', across(-62, 62, 63, 67) < .75, across(-62, 62, 63, 67)); ok('no step around the corner', step(64, 190, 63, 66) < .75 && step(63, 66, 64, 190) < .75, [step(64, 190, 63, 66), step(63, 66, 64, 190)]);
ok('seams are diggable', t.land[128 * N + 256] === 2 && t.land[256 * N + 256] === 2); ok('outer edge is not', t.land[128 * N] === 1 && t.land[512 * N + 5] === 1);
for (const p of PLOTS) console.log('    plot', p.k, 'steepest step', step(p.x - 60, p.x + 60, p.z - 60, p.z + 60));
let lo = 1e9; for (let i = 0; i < t.h.length; i++) lo = Math.min(lo, t.h[i]); ok('nothing pokes below the cut sides', lo > -8, lo.toFixed(2));
t.active.fill(0); for (const p of PLOTS) t.wake(p.k, 1); const V = t.volume(); const mv = t.slump(400); ok('new land is stable', mv < 900, mv.toFixed(0)); ok('volume kept across seams', Math.abs(t.volume() - V) < 1, (t.volume() - V).toFixed(3));
const b = PLOTS.map(p => t.block(p.k)), u = new Terrain(); b.forEach((o, k) => u.setBlock(k, o)); let e = 0, g = 0; for (let i = 0; i < t.h.length; i++) { e = Math.max(e, Math.abs(t.h[i] - u.h[i])); g = Math.max(g, Math.abs(t.grass[i] - u.grass[i])); } ok('saves and loads', e < 1e-3 && g < .003, [e, g]);
u.reset(); const h2 = u.block(0); ok('reset brings back the natural map', h2.h.every((v, i) => v === home.h[i]) && Math.abs(u.volume() - v) < 1e-6);
const L = new Terrain(); L.open(2); ok('stays on L-shaped land', !L.inside(100, 0) && L.inside(0, 100) && Math.abs(L.hold(90, 20, 2.4)[0] - 61.6) < 1e-9 && L.hold(0, 64, 2.4)[1] === 64, JSON.stringify(L.hold(90, 20, 2.4)));
process.exit(fail);
