// Frame cost in milliseconds, forced to finish, so it works even when the page is in the background. Compare two versions with it.
export function cost(g) {
  g.pause(true); for (const o of g.shopItems) g.get(o.id); const gl = g.renderer.getContext(), px = new Uint8Array(4), keys = g.input.read, out = {}; g.run(60);
  const go = (what, inp, setup) => { setup(); g.input.read = () => ({ x: 0, y: 0, lx: 0, ly: 0, gas: 0, brake: 0, ...inp }); g.run(30); const a = []; for (let i = 0; i < 180; i++) { const t = performance.now(); g.run(1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } a.sort((p, q) => p - q); const r = g.renderer.info.render; out[what] = { typical: +a[90].toFixed(1), slow: +a[176].toFixed(1), calls: r.calls, tris: r.triangles }; };
  go('dig', { y: 1 }, () => { g.setMode('dozer'); g.dozer.place(0, -18, 0); g.setBlade(4); });
  go('center', { gas: .8, y: .8 }, () => { g.setMode('bike'); g.bike.place(60, 60, .8); });
  go('ridge', { gas: .8, y: .8 }, () => { g.setMode('bike'); g.bike.place(100, -20, 1.2); });
  if (g.weather) go('snowy night', { gas: .8, y: .8 }, () => { g.stats.hour = 22; g.weather.set(2, 90); g.run(400); g.bike.place(60, 60, .8); });
  g.input.read = keys; return out;
}
