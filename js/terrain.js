// The ground. Pure simulation, no graphics, so it can be tested in Node.
// A grid of heights over a fixed bedrock height. Dirt is whatever sits between them.
// The world is a 4 x 4 square of plots. Only plots you own exist. The first one is centered on zero, with one
// row of plots before it on both sides; ORG is the offset from world meters to the grid, HALF is half a plot.
export const PLOT = 128, SIDE = 4, SIZE = PLOT * SIDE, CELL = 0.5, N = SIZE / CELL + 1, HALF = PLOT / 2, ORG = HALF + PLOT, PN = PLOT / CELL, BLOCK = (PN + 1) ** 2;
// Plot numbers are saved in maps, so they never change: 0-3 are the original four (home, +x, +z, both).
export const PLOTS = [[1, 1], [2, 1], [1, 2], [2, 2], [0, 1], [1, 0], [0, 0], [3, 1], [2, 0], [3, 0], [0, 2], [1, 3], [0, 3], [3, 2], [2, 3], [3, 3]].map(([a, b], k) => ({ k, a, b, x: (a - 1) * PLOT, z: (b - 1) * PLOT, land: a > 1 ? (b > 1 ? 3 : 1) : b > 1 ? 2 : 0 }));
// Four lands of four plots each: home, Gold Ridge, Pine Valley, Crystal Crater. Listed in the order they join on.
export const LANDS = [0, 1, 2, 3].map(l => PLOTS.filter(p => p.land === l).map(p => p.k));
const AT = new Uint8Array(SIDE * SIDE); for (const p of PLOTS) AT[p.b * SIDE + p.a] = p.k; // grid square -> plot number
const none = () => PLOTS.map(p => p.k === 0);
const FIELDS = ['h', 'firm', 'grass', 'loose', 'pack', 'pave', 'rock', 'crack', 'grit'];
const WIDE = ['h', 'firm', 'rock'], SCALE = { crack: 20 }; // the rest are saved as bytes; crack is meters, kept to 5 cm
export const TILE = 16, TILES = (N - 1) / TILE;
const AREA = CELL * CELL;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u) * (1 - v) + (hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u) * v;
}

// The natural landscape: an upper meadow (-z) drops over a ledge to a lower meadow (+z).
export const YARD = { x: 24, z: 40, r: 9 };
export function ledgeZ(x) { return 4 + 7 * Math.sin(x * 0.045) + 3 * Math.sin(x * 0.13 + 1); }
function rockAlong(x) { return Math.max(smooth(12, 16, x), smooth(-10, -14, x)) * (1 - gap(112, 144, x)) * (1 - gap(-144, -112, x)) * (1 - gap(240, 272, x)); }
const gap = (a, b, x) => smooth(a, a + 6, x) * (1 - smooth(b - 6, b, x)); // earth ramps through the rock, one per plot
export function naturalHeight(x, z) {
  const roll = (noise(x * 0.035 + 9, z * 0.035 + 4) - 0.5) * 4 + (noise(x * 0.11, z * 0.11) - 0.5) * 0.6;
  const width = 4 - 2.4 * rockAlong(x), upper = 1 - smooth(-width / 2, width / 2, z - ledgeZ(x));
  const yard = 1 - smooth(YARD.r, YARD.r + 7, Math.max(Math.abs(x - YARD.x), Math.abs(z - YARD.z)));
  return (roll + upper * 6) * (1 - yard) + 0.2 * yard;
}
export const HILLS = [[-30, -34, 20, 5], [32, -34, 22, 6], [-26, 36, 19, 5], [30, 38, 23, 6]]; // the earth hills of the outer Gold Ridge plots
const hill = (x, z, X, Z, r, h) => { const d = Math.hypot(x - X, z - Z) / r; return d >= 1 ? 0 : h * (1 - smooth(0, 1, d)); };
// Each plot has its own character on top of the shared landscape. It fades out toward the seams.
export function plotHeight(k, x, z) {
  const y = naturalHeight(x, z); if (!k) return y; const p = PLOTS[k], in4 = smooth(0, 18, PLOT / 2 - Math.max(Math.abs(x - p.x), Math.abs(z - p.z)));
  if (p.land === 2) return y + in4 * ((noise(x * 0.06 + 3, z * 0.06 + 8) - 0.35) * 5); // Pine Valley: rolling hills
  if (k === 1) return y + in4 * (hill(x, z, 98, -38, 20, 5) + hill(x, z, 160, -30, 22, 6) + hill(x, z, 102, 38, 19, 5) + hill(x, z, 158, 40, 23, 6)); // Gold Ridge: earth hills to dig into
  if (p.land === 1) return y + in4 * HILLS.reduce((s, [a, b, r, h]) => s + hill(x, z, p.x + a, p.z + b, r, h), 0);
  if (p.land === 0) return y + in4 * (k === 4 ? hill(x, z, -150, 38, 22, 7) + hill(x, z, -108, -36, 20, 4) : k === 5 ? (noise(x * .05 + 7, z * .05) - .4) * 4 : hill(x, z, -128, -128, 44, 11) + (noise(x * .08, z * .08 + 5) - .5) * 2); // around home: a few knolls, rolling meadow, one big hill
  if (k !== 3) return y + in4 * (k === 15 ? hill(x, z, p.x, p.z, 50, 9) - hill(x, z, p.x, p.z, 26, 8) : 1.9 * Math.sin((k === 13 ? x : z) * .24) * smooth(-.2, .3, noise(x * .03 + 2, z * .03 + 9) - .3)); // rollers to jump, and a volcano
  const d = Math.hypot(x - p.x, z - p.z); return y + in4 * (2.2 * (smooth(26, 40, d) * (1 - smooth(42, 56, d))) - 6 * (1 - smooth(8, 40, d))); // Crystal Crater: a wide bowl with a rim
}
// 1 where the ledge is gray rock, 0 where it is diggable earth (the gap in the middle).
export function rockiness(x, z) { return (1 - smooth(2.2, 4.5, Math.abs(z - ledgeZ(x)))) * rockAlong(x); }

export class Terrain {
  constructor() {
    const n = N * N;
    this.h = new Float32Array(n); this.rock = new Float32Array(n);
    this.grass = new Float32Array(n); this.loose = new Float32Array(n); this.pack = new Float32Array(n);
    this.firm = new Float32Array(n); // top of the firm ground; anything above it is loose dirt
    this.pave = new Float32Array(n);
    this.crack = new Float32Array(n); // how far the jackhammer has lowered the bedrock here
    this.grit = new Float32Array(n); // broken stone lying on top, for its gray color
    this.wall = new Uint8Array(n); this.wallCells = [];
    this.active = new Uint8Array(TILES * TILES);
    this.dirty = new Uint8Array(TILES * TILES).fill(1);
    this.changed = false;
    this.land = new Uint8Array(n); // 0 sky, 1 the outer edge (never dug), 2 ground
    this.stale = new Uint8Array(PLOTS.length).fill(1); // plots that changed since they were last packed for saving
    this.owned = none(); this.border(); this.generate();
  }
  // Work out which grid points exist for the plots we own.
  border() {
    this.land.fill(0); const own = (a, b) => a >= 0 && b >= 0 && a < SIDE && b < SIDE && this.owned[AT[b * SIDE + a]];
    for (const p of PLOTS) if (this.owned[p.k]) for (let z = 0; z <= PN; z++) for (let x = 0; x <= PN; x++) {
      const gx = p.a * PN + x, gz = p.b * PN + z, l = x ? 0 : -1, r = x === PN ? 1 : 0, u = z ? 0 : -1, d = z === PN ? 1 : 0; let all = 2; // every plot touching this point has to be ours
      if (l || r || u || d) for (const i of [0, l + r]) for (const j of [0, u + d]) if (!own(p.a + i, p.b + j)) all = 1; this.land[gz * N + gx] = all;
    }
    this.rects = PLOTS.filter(p => this.owned[p.k]).map(p => [p.x - HALF, p.x + HALF, p.z - HALF, p.z + HALF, +!own(p.a - 1, p.b), +!own(p.a + 1, p.b), +!own(p.a, p.b - 1), +!own(p.a, p.b + 1)]);
  }
  // True without searching when well within a plot we own, which is nearly always.
  deep(x, z, m) { const X = (x + ORG) / PLOT, Z = (z + ORG) / PLOT, a = Math.floor(X), b = Math.floor(Z); if (a < 0 || b < 0 || a >= SIDE || b >= SIDE || !this.owned[AT[b * SIDE + a]]) return false; if (m <= 0) return true; const e = m / PLOT, u = X - a, v = Z - b; return u >= e && u <= 1 - e && v >= e && v <= 1 - e; }
  inside(x, z, m = 0) { if (this.deep(x, z, m)) return true; for (const r of this.rects) if (x >= r[0] + m * r[4] && x <= r[1] - m * r[5] && z >= r[2] + m * r[6] && z <= r[3] - m * r[7]) return true; return false; }
  // The closest spot on our land, staying `m` meters back from the edge of the world.
  hold(x, z, m = 0) { if (this.deep(x, z, m)) return [x, z]; let X = x, Z = z, best = 1e9; for (const r of this.rects) { const a = clamp(x, r[0] + m * r[4], r[1] - m * r[5]), b = clamp(z, r[2] + m * r[6], r[3] - m * r[7]), d = (a - x) ** 2 + (b - z) ** 2; if (d < best) { best = d; X = a; Z = b; if (!d) break; } } return [X, Z]; }
  // Join a new plot on. It grows out of whatever the old edge looks like now, so there is never a step.
  open(k) {
    if (this.owned[k]) return; const p = PLOTS[k], old = this.land.slice(), { h, firm, rock, grass, loose, pack, pave } = this, x0 = p.a * PN, z0 = p.b * PN;
    this.owned[k] = true; this.border();
    for (let i = 0; i <= PN; i++) for (const [x, z, ix, iz] of [[x0, z0 + i, x0 - 1, z0 + i], [x0 + PN, z0 + i, x0 + PN + 1, z0 + i], [x0 + i, z0, x0 + i, z0 - 1], [x0 + i, z0 + PN, x0 + i, z0 + PN + 1]]) { // the old edge could not be dug, so level off any lip it left
      if (ix < 0 || iz < 0 || ix >= N || iz >= N) continue; const a = z * N + x, b = iz * N + ix; if (!old[a] || !old[b]) continue; h[a] = firm[a] = Math.max(rock[a], h[b]); for (const f of [grass, loose, pack, pave]) f[a] = f[b]; }
    const off = i => { const x = i % N, z = i / N | 0; return h[i] - plotHeight(k, x * CELL - ORG, z * CELL - ORG); }, had = (x, z) => x >= 0 && z >= 0 && x < N && z < N && old[z * N + x];
    for (let z = z0; z <= z0 + PN; z++) for (let x = x0; x <= x0 + PN; x++) {
      const i = z * N + x; if (old[i]) continue; let dx = 0, dz = 0, wx = 0, wz = 0, dc = 0; const ex = x - x0 <= PN / 2 ? x0 : x0 + PN, ez = z - z0 <= PN / 2 ? z0 : z0 + PN, fade = d => 1 - smooth(0, 12, d * CELL);
      if (had(ex, z)) { wx = fade(Math.abs(x - ex)); if (wx) dx = off(z * N + ex); } if (had(x, ez)) { wz = fade(Math.abs(z - ez)); if (wz) dz = off(ez * N + x); } if (wx && wz) dc = off(ez * N + ex);
      this.seed(i, x * CELL - ORG, z * CELL - ORG, k, dx * wx + dz * wz - dc * wx * wz);
    }
    this.stale.fill(1); this.dirty.fill(1); for (const q of PLOTS) if (!this.owned[q.k]) this.wake(q.k, 0); this.wake(k, 1); this.changed = true;
  }
  wake(k, v) { const p = PLOTS[k], T = PN / TILE; for (let z = 0; z < T; z++) for (let x = 0; x < T; x++) { const i = (p.b * T + z) * TILES + p.a * T + x; this.active[i] = this.dirty[i] = v; } }
  // Only the first plot again, untouched. Used before a saved map is put in place.
  reset() { this.owned = none(); for (const f of FIELDS) this[f].fill(0); this.border(); this.generate(); this.stale.fill(1); }
  block(k) { const p = PLOTS[k], o = {}; for (const f of FIELDS) { const wide = WIDE.includes(f), q = SCALE[f] || 255, A = this[f], B = o[f] = new (wide ? Float32Array : Uint8Array)(BLOCK); for (let z = 0, j = 0; z <= PN; z++) { const s = (p.b * PN + z) * N + p.a * PN; if (wide) { B.set(A.subarray(s, s + PN + 1), j); j += PN + 1; } else for (let x = 0; x <= PN; x++) B[j++] = Math.min(255, A[s + x] * q + .5); } } return o; }
  setBlock(k, o) {
    this.owned[k] = true; this.border(); const p = PLOTS[k], { h, firm, rock } = this;
    for (let z = 0, j = 0; z <= PN; z++) for (let x = 0; x <= PN; x++, j++) { const i = (p.b * PN + z) * N + p.a * PN + x; const c = (o.crack?.[j] || 0) / SCALE.crack; if (k) rock[i] = Math.min(o.rock[j], o.h[j]); else if (c) rock[i] -= c; this.crack[i] = c; this.grit[i] = (o.grit?.[j] || 0) / 255; h[i] = Math.max(o.h[j], rock[i]); firm[i] = Math.min(h[i], o.firm[j]); for (const f of ['grass', 'loose', 'pack', 'pave']) this[f][i] = o[f][j] / 255; }
    this.stale.fill(1); this.dirty.fill(1); for (const q of PLOTS) if (this.owned[q.k]) this.wake(q.k, 1); else this.wake(q.k, 0);
  }
  // One untouched grid point of plot k, `add` meters off its natural height.
  seed(i, wx, wz, k, add) {
    const H = (x, z) => plotHeight(k, x, z), h = H(wx, wz) + add, pad = !k && Math.max(Math.abs(wx - YARD.x), Math.abs(wz - YARD.z)) < YARD.r, r = pad ? 1 : rockiness(wx, wz);
    this.h[i] = this.firm[i] = h; this.rock[i] = h - (r > 0.5 ? 0 : 7 * (1 - r) + 0.2);
    const sx = H(wx + 0.5, wz) - H(wx - 0.5, wz), sz = H(wx, wz + 0.5) - H(wx, wz - 0.5);
    this.grass[i] = pad ? 0 : 1 - smooth(0.75, 1.15, Math.hypot(sx, sz)); this.loose[i] = 0; this.pack[i] = 0; this.pave[i] = pad ? 1 : 0; this.crack[i] = this.grit[i] = 0;
  }
  generate() {
    for (let z = 0; z <= PN; z++) for (let x = 0; x <= PN; x++) this.seed((PN + z) * N + PN + x, x * CELL - HALF, z * CELL - HALF, 0, 0);
    this.active.fill(0); this.dirty.fill(0); this.wake(0, 1); this.active.fill(0);
  }
  height(x, z) {
    if (!this.inside(x, z)) [x, z] = this.hold(x, z); const gx = clamp((x + ORG) / CELL, 0, N - 1.001), gz = clamp((z + ORG) / CELL, 0, N - 1.001);
    const ix = gx | 0, iz = gz | 0, fx = gx - ix, fz = gz - iz, i = iz * N + ix, h = this.h;
    return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fz) + (h[i + N] * (1 - fx) + h[i + N + 1] * fx) * fz;
  }
  // What wheels stand on: the ground, or the flatbed when it is lying on the ground.
  surface(x, z) { const y = this.height(x, z), d = this.deck; return d ? Math.max(y, d.top(x, z)) : y; }
  index(x, z) { if (!this.inside(x, z)) [x, z] = this.hold(x, z); return clamp(Math.round((z + ORG) / CELL), 0, N - 1) * N + clamp(Math.round((x + ORG) / CELL), 0, N - 1); }
  plotOf(tx, tz) { return AT[(tz * TILE / PN | 0) * SIDE + (tx * TILE / PN | 0)]; }
  touch(x, z) { // grid coords: wake the tile, and its neighbor when on a border
    const tx = Math.min(x / TILE | 0, TILES - 1), tz = Math.min(z / TILE | 0, TILES - 1);
    const x0 = x % TILE === 0 && tx > 0 ? tx - 1 : tx, z0 = z % TILE === 0 && tz > 0 ? tz - 1 : tz;
    for (let b = z0; b <= tz; b++) for (let a = x0; a <= tx; a++) { const k = this.plotOf(a, b); if (!this.owned[k]) continue; this.stale[k] = 1; this.active[b * TILES + a] = 1; this.dirty[b * TILES + a] = 1; }
    this.changed = true;
  }
  // Visit grid cells in a box that is turned to face `heading`. v runs forward, u to the right.
  box(cx, cz, heading, u0, u1, v0, v1, fn) {
    const s = Math.sin(heading), c = Math.cos(heading), R = Math.hypot(Math.max(-u0, u1), Math.max(Math.abs(v0), Math.abs(v1))) + CELL;
    const xa = Math.max(1, Math.ceil((cx - R + ORG) / CELL)), xb = Math.min(N - 2, Math.floor((cx + R + ORG) / CELL));
    const za = Math.max(1, Math.ceil((cz - R + ORG) / CELL)), zb = Math.min(N - 2, Math.floor((cz + R + ORG) / CELL));
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
      if (this.land[z * N + x] < 2) continue; const dx = x * CELL - ORG - cx, dz = z * CELL - ORG - cz, v = dx * s + dz * c, u = -dx * c + dz * s;
      if (u >= u0 && u <= u1 && v >= v0 && v <= v1) fn(z * N + x, x, z, u, v);
    }
  }
  clearWall() { for (const i of this.wallCells) this.wall[i] = 0; this.wallCells.length = 0; }

  // The lie of the land around a spot, as one tilted plane: height, slope ahead, slope to the right.
  // Reading a wide patch is what keeps a cut even when the ground is bumpy.
  lie(cx, cz, heading, v0, v1, hw) {
    const s = Math.sin(heading), c = Math.cos(heading), vm = (v0 + v1) / 2; let sum = 0, sv = 0, su = 0, vv = 0, uu = 0, n = 0;
    for (let a = 0; a < 9; a++) for (let b = 0; b < 5; b++) {
      const v = v0 + (v1 - v0) * a / 8, u = hw * (b / 2 - 1), f = this.firm[this.index(cx + s * v - c * u, cz + c * v + s * u)];
      sum += f; sv += (v - vm) * f; su += u * f; vv += (v - vm) ** 2; uu += u * u; n++;
    }
    const ahead = sv / vv; return { y: sum / n - ahead * vm, v: ahead, u: su / uu };
  }
  // Run a blade along. `line(i,u,v)` is the height it wants to leave behind.
  // Dirt goes into `load` (cubic meters on the blade) and comes out of it to fill low spots.
  cut(cx, cz, heading, width, line, o, load, cap) {
    this.clearWall();
    const { h, firm, rock, grass, loose, pack, pave } = this, out = { load, moved: 0, full: false, over: 0, high: 0, low: 0, cells: 0, done: 0 }, low = [], w = width / 2; let need = 0, push = 0;
    this.box(cx, cz, heading, -w, w, -0.42, 0.42, (i, x, z, u, v) => {
      if (this.keep?.[i] === 2) return; out.cells++; let b = line(i, u, v); // nobody digs under the cabin
      if (!o.bite) b = Math.max(b, firm[i] - (o.scrape && grass[i] > 0.04 ? 0.05 : 0));
      b = Math.max(b, rock[i]);
      if (h[i] > b - 0.3) { this.wall[i] = 1; this.wallCells.push(i); }
      const over = h[i] - b; out.over += Math.max(0, over);
      if (over > 0.0005) {
        let take = Math.min(over, 0.5 + over * 0.1); const room = (cap - out.load) / AREA;
        if (take > room && !o.trim) { // blade is full: shove loose dirt along, leave firm ground
          out.full = true; const spare = Math.min(take - Math.max(0, room), Math.max(0, h[i] - firm[i])); push += spare; take = Math.max(0, room) + spare; out.load += Math.max(0, room) * AREA;
        } else out.load += take * AREA;
        if (take > 0.0005) { h[i] -= take; out.moved += take * AREA; if (h[i] < firm[i] - 0.001) { firm[i] = h[i]; pack[i] *= 0.6; pave[i] = 0; } loose[i] = Math.min(loose[i], 0.25); if (take > 0.008) grass[i] = 0; this.grit[i] = 0; this.touch(x, z); }
        if (h[i] > b + 0.04) out.high++;
      // The grader brings deep dips up over a few passes; real holes need the bulldozer.
      } else if (o.fill && over < -0.0005 && over > -(o.deep ?? 99)) { if (o.trim) { const deep = -over, add = deep < 0.5 ? deep : Math.max(0, 1 - deep); if (add) { h[i] = firm[i] = h[i] + add; if (add > 0.02) { pave[i] = 0; grass[i] = 0; } this.touch(x, z); } if (deep >= 0.5) out.low++; } else { low.push(i, x, z, -over); need -= over; } }
      if (o.trim && Math.abs(h[i] - b) < 0.05) { if (pack[i] < 1 && pave[i] < 0.5) { out.done++; pack[i] = 1; loose[i] = 0; grass[i] = 0; firm[i] = h[i]; this.touch(x, z); } }
    });
    if (need > 0) {
      const k = Math.min(1, Math.max(0, out.load) / (need * AREA));
      for (let q = 0; q < low.length; q += 4) { const i = low[q], add = low[q + 3] * k; if (add < 0.0005) { out.low++; continue; }
        h[i] += add; firm[i] = h[i]; loose[i] = 0.25; if (add > 0.02) { grass[i] = 0; pave[i] = 0; } out.load -= add * AREA; out.moved += add * AREA; if (k < 1) out.low++; this.touch(low[q + 1], low[q + 2]); }
    }
    out.over /= out.cells || 1; if (push > 0) out.load += this.pour(cx, cz, heading, width, push * AREA, 0);
    return out;
  }
  // Beside the grader's blade: ease any step, up or down, into a gentle shoulder. It leaves nothing
  // behind, so a strip never makes work for the next one. Small differences are not touched at all.
  shoulder(cx, cz, heading, width, line, slope) {
    const { h, firm, rock, grass, loose, pack, pave } = this, w = width / 2;
    this.box(cx, cz, heading, -w - 2.5, w + 2.5, -0.42, 0.42, (i, x, z, u, v) => {
      const d = Math.abs(u) - w; if (d <= 0 || pave[i] > 0.5) return; const b = line(i, u, v), e = h[i] - b, room = 0.03 + d * slope; if (Math.abs(e) <= room || Math.abs(e) > 1.3) return;
      const to = Math.max(rock[i], b + Math.sign(e) * room), m = Math.abs(to - h[i]); if (m < 0.001) return; h[i] = firm[i] = to; if (m > 0.02) { grass[i] = 0; loose[i] = 0; if (m > 0.06) pack[i] = Math.min(pack[i], 0.6); } this.touch(x, z);
    });
  }
  // Let dirt fall in front of the blade. Returns what had nowhere to land (off the edge of the world).
  pour(cx, cz, heading, width, amount, rough = 0.5) {
    const spots = []; let tot = 0, w = width * 0.4;
    this.box(cx, cz, heading, -w, w, 0.45, 1.7, (i, x, z) => { const k = 1 + (hash(x * 3.1, z * 1.7) - 0.5) * rough; spots.push(i, x, z, k); tot += k; });
    const room = Math.min(1, spots.length / 4 / (w * 2 * 1.25 / AREA) * 1.15); if (!spots.length) return amount;
    for (let q = 0; q < spots.length; q += 4) { const i = spots[q], add = amount * room / AREA * spots[q + 3] / tot; this.h[i] += add; this.loose[i] = Math.min(1, this.loose[i] + add * 12); this.grass[i] = Math.max(0, this.grass[i] - add * 14); this.pack[i] *= 0.9; if (add > 0.004) this.pave[i] = 0; this.touch(spots[q + 1], spots[q + 2]); }
    return amount * (1 - room);
  }
  // How far the ground falls away just past the blade.
  drop(cx, cz, heading, width) {
    const s = Math.sin(heading), c = Math.cos(heading); let d = 0;
    for (const u of [-.3, 0, .3]) { const x = cx - c * u * width, z = cz + s * u * width, a = this.height(x - s * .5, z - c * .5), X = x + s * 1.9, Z = z + c * 1.9; d += !this.inside(X, Z) ? 9 : a - this.height(X, Z); } return d / 3;
  }
  // Dirt pushed over an edge tumbles down and lands on the low side only, never on the lip.
  spill(cx, cz, heading, width, amount) {
    const spots = [], top = this.height(cx - Math.sin(heading) * .5, cz - Math.cos(heading) * .5), w = width * .46; this.box(cx, cz, heading, -w, w, .45, 4.2, (i, x, z) => { const under = top - this.h[i]; if (under > .9) spots.push(i, x, z, under); });
    let tot = 0; for (let q = 3; q < spots.length; q += 4) tot += spots[q]; if (!spots.length) return this.pour(cx, cz, heading, width, amount);
    for (let q = 0; q < spots.length; q += 4) { const i = spots[q], add = amount / AREA * spots[q + 3] / tot; this.h[i] += add; this.loose[i] = Math.min(1, this.loose[i] + add * 12); this.grass[i] = Math.max(0, this.grass[i] - add * 14); this.pack[i] *= .9; if (add > .004) this.pave[i] = 0; this.touch(spots[q + 1], spots[q + 2]); }
    return 0;
  }
  // Backing up with the blade down rubs the ground smooth.
  rub(cx, cz, heading, width, dt) {
    const { h, rock, firm } = this, list = []; let sum = 0, res = 0;
    this.box(cx, cz, heading, -width / 2, width / 2, -0.5, 0.5, (i, x, z) => { if (h[i] > rock[i] + 0.05 && this.grass[i] < 0.5 && !this.pave[i]) { sum += h[i]; list.push(i, x, z); } });
    const n = list.length / 3; if (!n) return; const mean = sum / n;
    for (let q = 0; q < list.length; q += 3) { const i = list[q], b = h[i]; h[i] = Math.max(rock[i], b + (mean - b) * Math.min(1, dt * 5)); res += h[i] - b; if (Math.abs(h[i] - b) > 0.002) this.touch(list[q + 1], list[q + 2]); }
    for (let q = 0; q < list.length; q += 3) { const i = list[q]; h[i] = Math.max(rock[i], h[i] - res / n); firm[i] = Math.min(firm[i], h[i]); }
  }
  // Lay one full-width slice of asphalt, or none at all, so a road never has ragged holes in it.
  // Small bumps are pressed flat on the way. It only refuses ground that was never graded, or a
  // bump too big to press. Paved cells hold 0.7 (edge drawn by world.js Lanes); 1 is the yard and old roads.
  // `bed` carries the level along from one slice to the next, so a bump is ironed out, not followed.
  lay(cx, cz, heading, width, bed) {
    const p = this.lie(cx, cz, heading, -3, 4, width / 2 - 0.2), out = { laid: 0, rough: 0, big: 0, cells: 0 }, all = []; let graded = 0; p.u = clamp(p.u, -0.25, 0.25);
    if (bed) { const d = bed.on ? Math.hypot(cx - bed.x, cz - bed.z) : 9; if (d < 1) { const k = Math.min(1, d * 0.45), y = bed.y + bed.v * d; p.y = y + (p.y - y) * k; p.v = bed.v + (p.v - bed.v) * k; p.u = bed.u + (p.u - bed.u) * k; } Object.assign(bed, p, { x: cx, z: cz, on: true }); }
    this.box(cx, cz, heading, -width / 2 - 0.6, width / 2 + 0.6, -0.4, 0.4, (i, x, z, u, v) => {
      const y = Math.max(this.rock[i], p.y + p.v * v + p.u * u + 0.04), core = Math.abs(u) <= width / 2, off = Math.abs(this.h[i] - y); all.push(i, x, z, y, core);
      if (core) { out.cells++; if (this.pack[i] >= 0.75 || this.pave[i] > 0.5) graded++; if (off > 0.45) out.big++; }
    });
    if (!out.cells || graded < out.cells * 0.5) { out.rough = out.cells; return out; }
    if (out.big > out.cells * 0.06) { out.rough = out.cells; return out; } out.big = 0;
    for (let q = 0; q < all.length; q += 5) { const i = all[q], x = all[q + 1], z = all[q + 2], core = all[q + 4], pad = Math.max(Math.abs(x * CELL - ORG - YARD.x), Math.abs(z * CELL - ORG - YARD.z)) < YARD.r || this.keep?.[i];
      if (pad || (this.pave[i] > 0.5 && this.pave[i] < 0.8)) continue; if (core || Math.abs(this.h[i] - all[q + 3]) < 0.45) this.h[i] = this.firm[i] = all[q + 3] - (core ? 0 : 0.03);
      if (core) { out.laid++; this.grass[i] = 0; } else this.grass[i] = Math.min(this.grass[i], 0.4); this.pave[i] = 0.7; this.pack[i] = 1; this.loose[i] = 0; this.touch(x, z); }
    out.ok = true; return out;
  }

  // One bite of an excavator bucket: a bowl out of the ground. Returns how much came out.
  scoop(cx, cz, r, depth) {
    const { h, rock, firm, grass, loose, pack, pave } = this, top = this.height(cx, cz); let got = 0;
    this.box(cx, cz, 0, -r, r, -r, r, (i, x, z, u, v) => { const k = 1 - (u * u + v * v) / (r * r); if (k <= 0 || this.keep?.[i]) return; const to = Math.max(rock[i], top - depth * Math.sqrt(k)), m = h[i] - to; if (m <= 0.001) return; h[i] = to; firm[i] = Math.min(firm[i], to); got += m * AREA; this.grit[i] = 0; grass[i] = 0; loose[i] = Math.min(loose[i], 0.3); pack[i] = 0; pave[i] = 0; this.touch(x, z); });
    return got;
  }
  // True where broken stone is showing: either it slid here, or we are below where solid rock used to start.
  rubble(i) { return this.h[i] - this.rock[i] > 0.06 && (this.grit[i] > 0.4 || (this.crack[i] > 0.05 && this.h[i] < this.rock[i] + this.crack[i] + 0.05)); }
  // Solid rock within reach of a chisel: near the surface and not already as deep as the island goes.
  hard(x, z, r) { let n = 0; this.box(x, z, 0, -r, r, -r, r, (i, a, b, u, v) => { if (u * u + v * v < r * r && !this.keep?.[i] && this.h[i] - this.rock[i] < 0.5 && this.rock[i] > -6.5) n++; }); return n; }
  // The jackhammer turns solid rock into loose rubble that any machine can move. Returns how much broke.
  shatter(cx, cz, r, depth) {
    const { h, rock, firm, grass, loose, pack, pave, crack, grit } = this; let got = 0;
    this.box(cx, cz, 0, -r, r, -r, r, (i, x, z, u, v) => { const k = 1 - (u * u + v * v) / (r * r); if (k <= 0 || this.keep?.[i] || h[i] - rock[i] > 0.9) return; const to = Math.max(-7, rock[i] - depth * Math.sqrt(k)), m = rock[i] - to; if (m < 0.02) return;
      rock[i] = to; crack[i] += m; firm[i] = Math.min(firm[i], to + 0.02); grass[i] = 0; loose[i] = 0.9; pack[i] = 0; pave[i] = 0; grit[i] = 1; got += m * AREA; this.touch(x, z); });
    return got;
  }
  // Wheels and tracks press loose dirt firm.
  press(x, z, amount) {
    const i = this.index(x, z);
    if (this.grass[i] > 0.02) this.grass[i] = Math.max(0, this.grass[i] - amount * 0.06);
    if (this.grass[i] < 0.6) { if (this.pack[i] < 0.6) this.pack[i] = Math.min(0.6, this.pack[i] + amount * 0.35); this.firm[i] += (this.h[i] - this.firm[i]) * Math.min(1, amount * 1.5); this.loose[i] = Math.max(0, this.loose[i] - amount * 0.4); }
    const gx = i % N, gz = i / N | 0, tx = Math.min(gx / TILE | 0, TILES - 1), tz = Math.min(gz / TILE | 0, TILES - 1);
    const k = this.plotOf(tx, tz); if (this.owned[k]) { this.dirty[tz * TILES + tx] = 1; this.stale[k] = 1; } this.changed = true;
  }

  // Dirt that is too steep slides. Firm ground holds a bank; loose dirt makes a pile.
  slump(iterations = 1) {
    const { h, rock, loose, grass, wall, firm, pack, pave, land } = this;
    const pairs = [[1, 0, CELL], [0, 1, CELL], [1, 1, CELL * 1.414], [-1, 1, CELL * 1.414]];
    let total = 0;
    for (let it = 0; it < iterations; it++) {
      const now = []; for (let t = 0; t < this.active.length; t++) if (this.active[t]) { now.push(t); this.active[t] = 0; }
      if (!now.length) break;
      for (const t of now) {
        const tx = t % TILES, tz = t / TILES | 0;
        for (let z = tz * TILE; z < (tz + 1) * TILE; z++) for (let x = tx * TILE; x < (tx + 1) * TILE; x++) {
          const a = z * N + x; if (!land[a]) continue;
          for (const [ox, oz, dist] of pairs) {
            if (x + ox < 0) continue;
            const b = a + ox + oz * N, d = h[a] - h[b];
            if ((d < dist * 0.6 && d > -dist * 0.6) || !land[b]) continue;
            if (wall[a] !== wall[b] || (wall[a] && wall[b])) continue;
            const up = d > 0 ? a : b, lo = d > 0 ? b : a, ad = Math.abs(d);
            const hold = (3.2 - 2.5 * loose[up]) * dist, soil = h[up] - rock[up];
            if (ad <= hold + 0.004 || soil <= 0.002) continue;
            const m = Math.min((ad - hold) * 0.22, soil);
            h[up] -= m; h[lo] += m; total += m; if (h[up] < firm[up]) { firm[up] = h[up]; if (m > 0.01) { pave[up] = 0; pack[up] *= 0.9; } } if (m > 0.01) { pave[lo] = 0; pack[lo] *= 0.9; }
            if (this.grit[up] > this.grit[lo]) this.grit[lo] = Math.min(this.grit[up], this.grit[lo] + m * 8);
            if (loose[lo] < 1) loose[lo] = Math.min(1, loose[lo] + m * 6);
            grass[lo] = Math.max(0, grass[lo] - m * 7); grass[up] = Math.max(0, grass[up] - m * 5);
            this.touch(x, z); this.touch(x + ox, z + oz);
          }
        }
      }
    }
    return total;
  }
  volume() { let s = 0; for (let i = 0; i < this.h.length; i++) s += this.h[i]; return s * AREA; }
}
