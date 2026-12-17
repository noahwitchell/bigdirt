// The jackhammer: rock becomes rubble, nothing vanishes, and broken rock can be dug and saved.
import { Terrain, PLOTS, ledgeZ } from '../js/terrain.js';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) fail++; };
const t = new Terrain(), x = 35, z = ledgeZ(x), v = t.volume(), top = t.height(x, z - 3); t.open(1);
ok('the cliff is solid', t.scoop(x, z - 1.5, 1.45, .85) < .3); ok('the ring knows it is rock', t.hard(x, z - 1.5, 1.4) > 3); ok('grass is not rock', t.hard(-30, -40, 1.4) === 0);
const V = t.volume(), got = t.shatter(x, z - 1.5, 1.9, 1.7); ok('rock breaks', got > 5, got.toFixed(1)); ok('it stays put as rubble', Math.abs(t.volume() - V) < 1e-3 && t.rubble(t.index(x, z - 1.5)));
for (let i = 0; i < 500; i++) t.slump(1); ok('rubble can be dug', t.scoop(x, z - 1.5, 1.45, .85) > .8); let dug = 0;
for (let k = 0; k < 12; k++) for (let a = -5; a <= 4; a += 1.4) { if (t.hard(x, z + a, 1.4)) t.shatter(x, z + a, 1.9, 1.7); for (let i = 0; i < 25; i++) t.slump(1); if (t.height(x, z + a) > .8) dug += t.scoop(x, z + a, 1.8, 1.15); }
ok('a way through the cliff', t.height(x, z - 2) < top - 3, `${top.toFixed(1)} down to ${t.height(x, z - 2).toFixed(1)}`); ok('bedrock never passes the bottom', t.rock.every((r, i) => !t.crack[i] || r >= -7.001)); ok('never below rock', t.h.every((h, i) => h >= t.rock[i] - 1e-3));
t.shatter(100, ledgeZ(100) - 1, 1.9, 1.7); const u = new Terrain(); [0, 1].forEach(k => u.setBlock(k, t.block(k))); let e = 0, r = 0, s = 0; for (let i = 0; i < t.h.length; i++) { e = Math.max(e, Math.abs(t.h[i] - u.h[i])); r = Math.max(r, Math.abs(t.rock[i] - u.rock[i])); s += t.rubble(i) !== u.rubble(i); }
ok('broken rock is saved', r < .06 && e < .06 && s < 12, [e.toFixed(3), r.toFixed(3), s]); process.exit(fail);
