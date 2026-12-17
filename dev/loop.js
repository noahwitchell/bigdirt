// The whole mining loop with the real controls: find a deposit, dig it out, fill the truck, sell it.
import { pilot } from './play.js';
export function mining(g, kind = 1) {
  g.pause(true); for (const i of ['excavator', 'hauler']) g.get(i); const p = pilot(g), X = g.excavator, H = g.hauler, R = {}, o = g.mine.list.filter(o => o.t === kind)[0], cash = g.stats.money;
  g.things.trees = g.things.trees.filter(q => Math.hypot(q.x - o.x, q.z - o.z) > 13); g.things.refresh(); g.setMode('excavator'); X.place(o.x, o.z - 5.5, 0); X.load = 0; X.ore = []; X.swing = 0; X.out = 5.5; H.place(o.x + 6.6, o.z - 4.5, 0); p.wait(.5);
  const before = g.mine.list.length; let scoops = 0; const swing = (to, out) => { for (let i = 0; i < 300; i++) { const e = to - X.swing, f = out - X.out; if (Math.abs(e) < .03 && Math.abs(f) < .06) break; p.P.ax = Math.max(-1, Math.min(1, -e * 4)); p.P.ay = Math.max(-1, Math.min(1, f * 3)); g.tick(); } p.P.ax = p.P.ay = 0; };
  let secs = 0; const t0 = g.t.height(o.x, o.z);
  for (const [dx, dz] of [[0, 0], [1.2, .5], [-1.2, .3], [0, 1.5], [0, -1], [0, 0], [1, .8], [-1, -.5], [.3, .9]]) { const a = Math.atan2(dx, 5.5 + dz); swing(a, Math.hypot(dx, 5.5 + dz)); X.act(); p.wait(1.6); if (!X.held) continue; scoops++; const b = Math.atan2(H.x - X.x - Math.sin(0) * 1.6, H.z - 1.5 - X.z); swing(b, Math.min(7.5, Math.hypot(H.x - X.x, H.z - 1.5 - X.z))); X.act(); p.wait(1); }
  Object.assign(R, { scoops, hole: +(t0 - g.t.height(o.x, o.z)).toFixed(1), taken: before - g.mine.list.length, bed: [...H.ore], dirt: +H.dirt.toFixed(1) });
  g.setMode('hauler'); R.away = H.refinery.at(H.x, H.z); H.place(g.refinery.x, g.refinery.z - 2, Math.PI); p.wait(.2); H.act(); p.wait(3); R.earned = g.stats.money - cash; R.left = [H.dirt, H.ore.length]; p.stop(); return R;
}
