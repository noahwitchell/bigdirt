// Can a kid clear the ledge by only driving forward (Dig Deep) and back (Lift)? Never touches Drop.
import { pilot } from './play.js';
export function cliff(g, ramp, x0 = 0, max = 26) {
  g.pause(true); const p = pilot(g), d = g.dozer, t = g.t, R = []; let time = 0, surprise = 0, done = null; const tries = []; g.setMode('dozer');
  g.things.trees = g.things.trees.filter(o => Math.abs(o.x - x0) > 7 || o.z < -20); g.things.rocks = g.things.rocks.filter(o => Math.abs(o.x - x0) > 7); g.things.refresh();
  d.load = 0; d.setRamp(false); d.place(x0, -16, 0); if (ramp) d.setRamp(true);
  const prof = () => [-14, -10, -6, -2, 2, 4, 6, 8, 10, 14, 18, 22].map(z => +t.height(x0, z).toFixed(1)).join(' ');
  const steep = () => { let m = 0; for (let z = -12; z < 26; z += .5) m = Math.max(m, (t.height(x0, z) - t.height(x0, z + 3)) / 3); return +m.toFixed(2); };
  R.push(prof());
  for (let k = 0; k < max && done === null; k++) {
    const xo = x0 + [0, 1.5, -1.5][k % 3]; d.stop = 4; p.P.y = 1; let n = 0, still = 0;
    while (n++ < 1500 && still < 25) { const was = d.load, z = d.z, w = Math.atan2(xo - d.x, 12), e = Math.atan2(Math.sin(d.heading - w), Math.cos(d.heading - w)); p.P.x = Math.max(-1, Math.min(1, e * 2)); g.tick(); if (d.load < was - .05 && !d.over) surprise += was - d.load; still = Math.abs(d.z - z) < .002 ? still + 1 : 0; if (d.z > 26) break; }
    p.P.y = p.P.x = 0; time += n / 60; const end = d.z.toFixed(0); if (!ramp && d.load > 12) { p.P.act = 1; p.wait(2.5); p.P.act = 0; time += 2.5; } d.stop = 0; time += p.go('dozer', xo, -16, { rev: true, secs: 25 });
    if (k % 4 === 0) R.push([k + 1, Math.round(time) + 's', 'steep', steep(), 'end', end, prof()].join(' | ')); if (k > 1) { // can the log truck get down and back up?
      const T = g.truck, at = [d.x, d.z]; d.place(x0 - 20, -30, 0); T.place(x0, -17, 0); T.logs = 3; g.setMode('truck'); const a = p.go('truck', x0, 30, { secs: 30 }), b = T.z > 26 ? p.go('truck', x0, -14, { rev: true, secs: 40 }) : 0; if (T.z < -10 && b) done = { passes: k + 1, seconds: Math.round(time), truckDown: a, truckUp: b }; const tz = T.z.toFixed(1); tries.push([k + 1, a, b, tz, T.pitch.toFixed(2), T.why || ''].join(' ')); g.setMode('dozer'); T.logs = 0; T.place(x0 + 20, -30, 0); const L = d.ramp; d.place(x0, -16, 0); d.ramp = L; }
  }
  p.stop(); return { done, tries, surprise: +surprise.toFixed(2), final: steep(), prof: prof(), R };
}
