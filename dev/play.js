// Test driver: paste-free autopilot for the browser. import('./dev/play.js') then use go().
export function pilot(g) {
  const P = { x: 0, y: 0, gas: 0, brake: 0, act: 0 }; const read = g.input.read.bind(g.input); g.input.read = () => ({ ...P }); const ang = a => Math.atan2(Math.sin(a), Math.cos(a));
  return { P, stop() { g.input.read = read; },
    go(m, x, z, { rev = false, near = 2.5, secs = 40, speed = 1, act = 0, line } = {}) { // drive toward a point; returns seconds taken
      const v = g.ms[m]; let i = 0; for (; i < secs * 60; i++) { const dx = x - v.x, dz = z - v.z; if (Math.hypot(dx, dz) < near) break; if (line && (rev ? -1 : 1) * (dx * Math.sin(line.h) + dz * Math.cos(line.h)) < 0) break;
        let want = Math.atan2(dx, dz) + (rev ? Math.PI : 0); const e = ang(v.heading - want); const st = Math.max(-1, Math.min(1, e * 2.5)); P.x = v.spins ? st * (rev ? -1 : 1) : st * (rev ? -1 : 1); P.y = (v.spins && Math.abs(e) > .7 ? 0 : speed) * (rev ? -1 : 1); P.act = act; g.tick(); }
      P.x = P.y = P.act = 0; return +(i / 60).toFixed(1); },
    wait(s) { for (let i = 0; i < s * 60; i++) g.tick(); } };
}
