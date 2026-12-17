// Break a road through solid cliff with the real machines: jackhammer, then bulldozer, then drive the log truck up it.
import { pilot } from './play.js'; import { ledgeZ } from '../js/terrain.js';
export function breach(g, x = 35) {
  g.pause(true); for (const k of ['blade', 'excavator', 'hammer']) g.get(k); const p = pilot(g), t = g.t, X = g.excavator, d = g.dozer, T = g.truck, z = ledgeZ(x), R = {}; let time = 0;
  const far = o => Math.abs(o.x - x) > 7 || Math.abs(o.z - z) > 34; g.things.trees = g.things.trees.filter(far); g.things.rocks = g.things.rocks.filter(far); g.things.refresh(); for (const k in g.ms) if (!far(g.ms[k])) g.ms[k].place(-40, -50, 0);
  g.setMode('truck'); T.place(x, z + 20, Math.PI); T.surface = .5; p.go('truck', x, z - 14, { secs: 12 }); R.truckBefore = T.z < z - 8; T.place(x - 30, z + 25, 0);
  let hits = 0, n = 0, up = false, doze = 0; const log = [];
  const hammer = () => { g.setMode('excavator'); g.setTool('hammer'); const top = t.height(x, z - 25), line = a => top - .17 * Math.max(0, a + 23); // only rock standing above the bulldozer's ramp line
    for (const back of [8, 5, 2, -1]) for (const sx of [-1.6, 1.6]) { if (![4.2, 5.6, 7].some(o => t.hard(x + sx, z + back - o, 1.4) > 3 && t.height(x + sx, z + back - o) > line(back - o) + .3)) continue; X.place(x + sx, z + back, Math.PI); time += 4; for (const o of [4.2, 5.6, 7]) { X.swing = 0; X.out = o; p.wait(.3); time += .8; for (let k = 0; k < 4 && t.hard(...X.target(), 1.4) > 3 && t.height(...X.target()) > line(back - o) + .3; k++) { X.act(); p.wait(1.4); time += 1.4; hits++; } } } X.place(-40, -44, 0); };
  for (let round = 0; round < 4 && !up; round++) { hammer(); for (let k = 0; k < 4 && !up; k++, n++) { g.setMode('dozer'); d.stop = 0; d.place(x, z - 25, 0); d.setRamp(true); const t0 = time; d.stop = 3; time += p.go('dozer', x, z + 15, { secs: 9, line: { h: 0 } }); if (d.load > 4) { p.P.act = 1; for (let q = 0; q < 16 && d.load > .5; q++) { p.wait(.5); time += .5; } p.P.act = 0; } d.stop = 0; time += p.go('dozer', x, z - 25, { rev: true, secs: 25 }); doze += time - t0;
      g.setMode('truck'); T.logs = 6; T.place(x, z + 20, Math.PI); p.go('truck', x, z - 14, { secs: 14 }); up = T.z < z - 8; T.place(x - 30, z + 25, 0); log.push([-8, -4, 0, 4, 8].map(a => +t.height(x, z + a).toFixed(1)).join(' ')); } }
  Object.assign(R, { hits, passes: n, secs: Math.round(time), dozeSecs: Math.round(doze), truckAfter: up, log }); p.stop(); return R;
}
