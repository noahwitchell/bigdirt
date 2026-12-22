// Drives machines onto the flatbed, lifts them, carries them off and sets them down again.
// Use: (await import('./dev/hook.js')).run(game)
export function run(g, picks = ['skid', 'dozer', 'excavator', 'paver', 'painter', 'bike']) {
  const out = {}, still = { x: 0, y: 0, lx: 0, ly: 0 }, keys = g.input.read; g.pause(true);
  const go = (inp, n) => { g.input.read = () => ({ ...still, ...inp }); g.run(n); }, H = g.hook, D = g.deck, wait = (f, n) => { let i = 0; while (!f() && i++ < n) go({}, 1); return f(); };
  try { for (const k of picks) { const r = out[k] = {}, m = g.ms[k]; g.setMode('hook'); if (!D.on) { H.place(H.x, H.z, H.heading); } H.place(0, -20, 0); go({}, 30);
    for (const o in g.ms) if (o !== 'hook') g.ms[o].place(-40 + Object.keys(g.ms).indexOf(o) * 7, 10, 0);
    r.down = H.act(); r.landed = wait(() => !D.on, 500); go({}, 20); r.floor = +(D.y - g.t.height(D.x, D.z)).toFixed(2);
    m.place(D.x - Math.sin(D.heading) * 13, D.z - Math.cos(D.heading) * 13, D.heading); g.setMode(k); let n = 0; while (D.local(m.x, m.z)[1] < -3.6 && n++ < 900) go({ y: .8, gas: .5 }, 1); go({}, 40); r.on = [D.local(m.x, m.z).map(v => +v.toFixed(2)), +(m.y - D.y).toFixed(2)];
    g.setMode('hook'); go({}, 10); r.up = H.act(); r.lifted = wait(() => D.on && !H.job, 500); r.rides = D.load === m; const a = H.z; go({ y: 1 }, 180); r.moved = +(H.z - a).toFixed(1); r.with = +Math.hypot(m.x - H.x, m.z - H.z).toFixed(2); go({}, 90);
    r.down2 = H.act(); r.landed2 = wait(() => !D.on, 500); g.setMode(k); go({}, 30); const b = D.local(m.x, m.z)[1]; go({ y: -1, brake: 1 }, 200); r.off = +(D.local(m.x, m.z)[1] - b).toFixed(1); r.nan = [m.x, m.y, H.x, D.y].some(v => !Number.isFinite(v)); } } finally { g.input.read = keys; }
  return out;
}
