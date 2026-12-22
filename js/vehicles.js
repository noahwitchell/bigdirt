// How the machines move. No graphics calls apart from posing the models.
import { YARD } from './terrain.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, EDGE = 2.4; // how close to the edge of the world anything may go
const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export const STOPS = [
  { name: 'Lift', y: 1.0, tip: 'Blade up. Drive around and knock over trees.' },
  { name: 'Push', y: 0, tip: 'Moves loose dirt, rocks and logs. Leaves the ground alone.' },
  { name: 'Scrape', y: -.05, tip: 'Peels off the grass and nothing more.' },
  { name: 'Dig', y: -.16, tip: 'Shaves the ground down a little each pass.' },
  { name: 'Dig Deep', y: -.4, tip: 'Takes a big bite.' }];

// Shared by everything heavy: sits on the ground, drives, bumps into trees.
class Machine {
  constructor(model, t, things, tracks, bits) { Object.assign(this, { model, t, things, tracks, bits }); this.len = 1.5; this.wide = 1.18; this.top = 6; this.r = 2.6; this.spins = false; }
  place(x, z, heading) { this.riding?.free(); Object.assign(this, { x, z, heading, speed: 0, turn: 0, vy: 0, pitch: 0, roll: 0, mark: 0, jolt: 0, stuck: 0, bottom: undefined }); this.y = this.t.surface(x, z); const g = this.contact(); this.y = g.y; this.pitch = g.pitch; this.roll = g.roll; this.pose(); }
  contact() {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), L = this.len; let f = 0, b = 0, l = 0, r = 0, max = -1e9;
    for (const v of [-L, -L / 2, 0, L / 2, L]) for (const u of [-this.wide, this.wide]) { const h = this.t.surface(this.x + v * s - u * c, this.z + v * c + u * s); if (v > 0) f += h; if (v < 0) b += h; if (u > 0) r += h; else l += h; if (h > max) max = h; }
    f /= 4; b /= 4; l /= 5; r /= 5; const mean = (l + r) / 2; return { y: mean * .75 + Math.min(max, mean + .5) * .25, pitch: Math.atan2(f - b, L * 1.5), roll: Math.atan2(r - l, this.wide * 2) };
  }
  grip() { return 1; }
  drive(dt, inp, drag = 1, climb = 2.1) {
    const t = this.t, thr = clamp(inp.y, -1, 1), steer = clamp(inp.x, -1, 1), slope = Math.sin(this.pitch), s = Math.sin(this.heading), c = Math.cos(this.heading);
    const max = (thr < 0 ? this.top * .7 : this.top * drag) * this.grip() * clamp(1 - slope * Math.sign(thr || 1) * .8, .2, 1.2);
    this.speed = ease(this.speed, thr * max, this.spins ? 4 : 2.5, dt); if (!thr && Math.abs(this.speed) < .03) this.speed = 0;
    if (this.spins) { this.turn = ease(this.turn, steer * (.95 - .25 * Math.abs(thr)) * (.45 + .55 * drag), 6, dt); this.heading -= this.turn * dt * (thr < -.2 ? -1 : 1); }
    else { this.turn = ease(this.turn, steer, 5, dt); this.heading -= this.turn * this.speed * dt / (this.len * 1.9 + 1.4) * (1 / (1 + Math.abs(this.speed) * .06)); this.model.steer?.(-this.turn * .5); }
    const ds = this.speed * dt, [nx, nz] = t.hold(this.x + s * ds, this.z + c * ds, EDGE), dir = Math.sign(ds), reach = this.len + .7;
    const ahead = ds ? t.height(this.x + s * dir * reach, this.z + c * dir * reach) - this.y - Math.tan(clamp(this.pitch, -.6, .6)) * dir * reach * .5 : 0; let dx = 0, dz = 0;
    const hit = ds && this.blocked?.(nx, nz, dir); if (ds && (ahead > climb || hit)) { this.speed = 0; this.stuck = .4; this.why = hit ? 'hit' : 'steep'; } else { dx = nx - this.x; dz = nz - this.z; this.x = nx; this.z = nz; this.stuck = Math.max(0, this.stuck - dt); }
    this.settle(dt); this.model.roll(...(this.spins ? [ds + this.turn * dt * 1.18, ds - this.turn * dt * 1.18] : [ds]));
    this.mark += Math.abs(ds) + (this.spins ? Math.abs(this.turn * dt) * 1.2 : 0);
    if (this.mark > .23) { this.mark = 0; const S = Math.sin(this.heading), C = Math.cos(this.heading); for (const u of [-this.wide, this.wide]) { const ox = -u * C, oz = u * S; if (this.marks !== false) this.tracks.add(this.x + ox - S * this.len * .8, this.z + oz - C * this.len * .8, this.tread || .62, this.spins ? .13 : .25, this.heading, this.spins ? .85 : .5); for (const v of [-1, -.5, 0, .5, 1]) t.press(this.x + ox + S * v * this.len, this.z + oz + C * v * this.len, .2); } }
    return [dx, dz, ds];
  }
  settle(dt) {
    const g = this.contact();
    if (this.y > g.y + .05) { this.vy -= 14 * dt; this.y = Math.max(g.y, this.y + this.vy * dt); if (this.y === g.y) { if (this.vy < -4) this.jolt = 1; this.vy = 0; } } else { this.y = ease(this.y, g.y, 14, dt); this.vy = 0; }
    this.pitch = ease(this.pitch, g.pitch, 7, dt); this.roll = ease(this.roll, g.roll, 7, dt);
  }
  idle(dt) { if (this.speed || Math.abs(this.turn) > .01) this.drive(dt, { x: 0, y: 0 }); else this.settle(dt); this.pose(); }
  pose() { const r = this.model.root; r.position.set(this.x, this.y, this.z); r.rotation.set(-this.pitch, this.heading, -this.roll, 'YXZ'); }
  clods(x, z, n, w, push = 1) { const s = Math.sin(this.heading), c = Math.cos(this.heading), t = this.t; n = Math.min(3, n + Math.random()); for (let i = 1; i < n; i++) { const u = (Math.random() - .5) * w * .95, px = x - u * c, pz = z + u * s; this.bits.clod(px, t.height(px, pz) + .25, pz, s * (1 + Math.random() * 1.5) * push, .8 + Math.random() * 1.6, c * (1 + Math.random() * 1.5) * push, .05 + Math.random() ** 2 * .13); } if (Math.random() < .12) this.bits.puff(x, t.height(x, z) + .3, z, 1.1, .16); }
}

// Pull trailer `m` behind `v`: the hitch is H meters back, the axles A meters behind that.
function tow(v, m, H, A) {
  const s = Math.sin(v.heading), c = Math.cos(v.heading), hx = v.x - s * H, hz = v.z - c * H, t = v.t; let k = v.hook; if (!k) k = v.hook = { ax: hx - s * A, az: hz - c * A };
  let a = Math.atan2(hx - k.ax, hz - k.az), d = a - v.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); a = v.heading + clamp(d, -1.2, 1.2);
  k.ax = hx - Math.sin(a) * A; k.az = hz - Math.cos(a) * A; [k.ax, k.az] = t.hold(k.ax, k.az, 1); k.a = a;
  const yh = v.y - Math.sin(v.pitch) * H, ya = t.height(k.ax, k.az), roll = t.height(k.ax - Math.cos(a) * 1.1, k.az + Math.sin(a) * 1.1) - t.height(k.ax + Math.cos(a) * 1.1, k.az - Math.sin(a) * 1.1);
  const hy = Math.max(t.height(hx, hz), Math.min(yh, t.height(hx, hz) + .6)), r = m.root; r.position.set(hx, hy, hz); r.rotation.set(-Math.atan2(hy - ya, A), a, -Math.atan2(roll, 2.2) * .7, 'YXZ');
  const moved = Math.hypot(k.ax - (k.px ?? k.ax), k.az - (k.pz ?? k.az)); m.roll(moved * Math.sign(v.speed || 1)); k.px = k.ax; k.pz = k.az;
}

export class Dozer extends Machine {
  constructor(...a) { super(...a); this.spins = true; this.w = 4; this.cap = 20; this.load = 0; this.stop = 0; this.offset = 1; this.moved = 0; this.place(0, -30, 0); }
  step(dt, inp) {
    const t = this.t, st = STOPS[this.stop]; this.offset = ease(this.offset, st.y, 9, dt); const bv = 3, s = Math.sin(this.heading), c = Math.cos(this.heading), bx = this.x + s * bv, bz = this.z + c * bv;
    const fwd = this.speed > .05, down = this.stop > 0, off = !t.inside(bx, bz, .6), L = this.line(), bite = this.stop > 2, p = this.plane(bx, bz, s, c); if (L) p.u = 0;
    let out = null, work = 0; this.full = false; t.clearWall();
    if (down && fwd && !off) {
      const d = bite ? (L ? Math.max(.4, -st.y) : -st.y) : 9; // with Ramp Line on, the line is the limit, so take a full bite
      out = t.cut(bx, bz, this.heading, this.w, (i, u, v) => { const b = p.y + p.v * v + p.u * u - d; return L && bite ? Math.max(b, L(bx + s * v - c * u, bz + c * v + s * u)) : b; }, { bite, scrape: this.stop === 2, fill: bite && !!L }, this.load, this.cap); this.load = out.load; this.full = out.full; work = out.moved; this.moved += out.moved;
      if (out.moved > .0005) { this.tracks.add(bx, bz, this.w, .5, this.heading, 0); this.clods(bx + s * .7, bz + c * .7, out.moved * 25, this.w); }
    } else if (down && this.speed < -.05 && !L) t.rub(bx, bz, this.heading, this.w, dt);
    // Dirt leaves the blade in exactly two ways: you drop it, or you push it over an edge.
    const edge = down && this.load > 0 && (fwd || inp.y > 0) && (off || t.drop(bx, bz, this.heading, this.w) > 1.2); this.over = edge;
    if (edge) { const a = Math.min(this.load, 16 * dt); if (off) t.pour(bx, bz, this.heading, this.w, a); else t.spill(bx, bz, this.heading, this.w, a); this.load -= a; work = a; this.clods(bx + s * .8, bz + c * .8, 2.5, this.w, 2); }
    else if (inp.act && this.load > 0) { const a = Math.min(this.load, 6 * dt), gone = t.pour(bx, bz, this.heading, this.w, a); this.load -= a; work = a; this.clods(bx + s, bz + c, 1.2, this.w, gone > a * .5 ? 2 : .5); }
    if (this.load < .02) this.load = 0;
    this.work = ease(this.work || 0, work / dt, 6, dt);
    // With the blade down it stops by itself at the lip of a drop instead of rolling over it.
    let y = inp.y; this.brink = down && y > 0 && this.y - t.height(this.x + s * 2.5, this.z + c * 2.5) - Math.max(0, -Math.tan(this.pitch)) * 2.5 > 1.5; if (this.brink) { y = 0; this.speed = Math.min(this.speed, 0); }
    const drag = y > 0 && down ? 1 / (1 + this.load * .03 + (out ? Math.max(0, out.over - .6) * 1.6 : 0)) : 1, [dx, dz, ds] = this.drive(dt, { ...inp, y }, this.tow ? Math.min(drag, .7) : drag);
    if (this.things.shove(this.x, this.z, this.heading, this.w / 2 + .05, ds >= 0 ? 3.15 : 1.6, ds >= 0 ? dx : 0, ds >= 0 ? dz : 0) >= 1) { this.speed *= .6; this.jolt = .8; }
    if (this.tow) this.pull(dt);
    const lift = this.stop === 0 ? this.offset : Math.min(this.offset, 1) + (p.y - this.y - Math.tan(clamp(this.pitch, -1, 1)) * bv); this.lift = ease(this.lift ?? 1, clamp(lift, -.7, 1.2), 10, dt); this.pose();
  }
  // The surface the blade works from. It reads the untouched ground ahead, but only as far as the
  // lip of a drop. Right at the lip it carries on along the line it was already cutting.
  plane(bx, bz, s, c) {
    const t = this.t; let far = .5, last = t.height(bx + s * .5, bz + c * .5); for (; far < 8; far += .5) { const h = t.height(bx + s * (far + .5), bz + c * (far + .5)); if (last - h > .55) break; last = h; }
    if (far >= 3) { const p = t.lie(bx, bz, this.heading, .6, far, 3.2); p.v = clamp(p.v, -.5, .5); p.u = clamp(p.u, -.25, .25); this.keep = { x: bx, z: bz, a: this.heading, ...p }; return p; }
    const k = this.keep; if (k) { const d = (bx - k.x) * s + (bz - k.z) * c; if (d > -1 && d < 9 && Math.abs(Math.sin(k.a - this.heading)) < .4) return { y: k.y + k.v * d, v: k.v, u: k.u }; }
    const p = t.lie(bx, bz, this.heading, -2.6, 0, 1.6); p.v = clamp(p.v, -.3, .3); p.u = 0; return p;
  }
  // Road line: a steady slope down from where it was switched on, same idea as the grader's.
  line() { const L = this.ramp; return L ? (x, z) => L.y - .17 * Math.max(0, (x - L.x) * L.s + (z - L.z) * L.c) : null; }
  setRamp(on) { const s = Math.sin(this.heading), c = Math.cos(this.heading); this.ramp = on ? { x: this.x + s * 2, z: this.z + c * 2, s, c, y: this.t.lie(this.x, this.z, this.heading, -1.5, 2, 1.5).y } : null; }
  hitch() { return [this.x - Math.sin(this.heading) * 2.5, this.z - Math.cos(this.heading) * 2.5]; }
  ends(m) { const s = Math.sin(m.heading), c = Math.cos(m.heading), L = m.len + .9; return [1, -1].map(e => [m.x + s * L * e, m.z + c * L * e, e]); }
  reach(list) { const [hx, hz] = this.hitch(); let best = null, bd = 9; for (const m of list) { if (m === this || m.riding) continue; for (const e of this.ends(m)) { const d = Math.hypot(e[0] - hx, e[1] - hz); if (d < bd) { bd = d; best = [m, e[2]]; } } } return best; }
  hook(list) { const b = this.reach(list); if (!b) return null; const [hx, hz] = this.hitch(), e = this.ends(b[0]).find(q => q[2] === b[1]); this.tow = { m: b[0], e: b[1], rope: clamp(Math.hypot(e[0] - hx, e[1] - hz), 2.5, 5) }; return b[0]; }
  pull(dt) { // the cable drags the other machine over anything in its way
    const { m, e, rope } = this.tow, [hx, hz] = this.hitch(), [ax, az] = this.ends(m).find(q => q[2] === e), dx = hx - ax, dz = hz - az, d = Math.hypot(dx, dz) || 1, over = d - rope; if (over > 8) { this.tow = null; return; } if (over <= 0) return;
    const go = Math.min(over, 6 * dt), want = Math.atan2(dx, dz) + (e < 0 ? Math.PI : 0); let a = want - m.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); m.heading += clamp(a, -1, 1) * Math.min(1, go * .45); [m.x, m.z] = this.t.hold(m.x + dx / d * go, m.z + dz / d * go, EDGE); m.speed = 0; m.model.roll(...(m.spins ? [go * e, go * e] : [go * e])); if (Math.random() < .2) this.bits.puff(m.x, m.y + .2, m.z, 1, .2);
  }
  place(...a) { this.tow = this.keep = null; super.place(...a); }
  pose() { super.pose(); this.model.blade.rotation.x = -clamp((this.lift ?? 1) / 2.95, -.25, .5); this.model.heap.set(this.load / this.cap); }
}

export const LINES = [{ name: 'Smooth', tip: 'Follows the land and takes out the bumps.' }, { name: 'Flat', tip: 'Holds this height. Tap again to set a new one.' }, { name: 'Ramp Up', tip: 'Climbs steadily from here. Drop dirt first if it is low.' }, { name: 'Ramp Down', tip: 'Cuts a steady slope down from here.' }];
export class Grader extends Machine {
  constructor(...a) { super(...a); this.len = 2.9; this.wide = 1.1; this.tread = .42; this.top = 8; this.r = 3; this.w = 4; this.cap = 6; this.load = 2; this.mode = 0; this.down = false; this.lockAt = null; this.graded = 0; this.lift = 1; this.place(-8, -30, 0); }
  grip() { return this.down ? .62 : 1; }
  blocked(x, z, dir) { const s = Math.sin(this.heading) * dir, c = Math.cos(this.heading) * dir; return !!this.things.nearest(x + s * 3, z + c * 3, .9); }
  setMode(m) { this.mode = m; const s = Math.sin(this.heading), c = Math.cos(this.heading); this.lockAt = m ? { x: this.x + s, z: this.z + c, s, c, y: this.t.lie(this.x + s, this.z + c, this.heading, -2, 2, 2).y, k: m === 2 ? .17 : m === 3 ? -.17 : 0 } : null; }
  line() { const L = this.lockAt; return L ? (x, z) => L.y + L.k * Math.max(0, (x - L.x) * L.s + (z - L.z) * L.c) : null; }
  step(dt, inp) {
    const t = this.t, s = Math.sin(this.heading), c = Math.cos(this.heading), bx = this.x + s, bz = this.z + c, L = this.line(); this.low = this.high = 0; t.clearWall(); let work = 0;
    const p = t.lie(bx, bz, this.heading, -4, 8, this.w / 2 + 2); p.v = clamp(p.v, -.5, .5); p.u = L ? 0 : clamp(p.u, -.3, .3); // reads well past both ends of the blade, so strips meet
    if (this.down && this.speed > .05) {
      const near = t.lie(bx, bz, this.heading, -1, 3, 2), reach = this.y + 1.6, aim = (i, u, v) => L ? Math.max(Math.min(reach, L(bx + s * v - c * u, bz + c * v + s * u)), near.y + near.v * v + near.u * u - .45) : p.y + p.v * v + p.u * u;
      const o = t.cut(bx, bz, this.heading, this.w, aim, { bite: true, fill: true, trim: true }, 0, 1e9); t.shoulder(bx, bz, this.heading, this.w, aim, L ? .3 : .08);
      this.load = ease(this.load, Math.min(6, o.moved * 40), 2, dt); this.graded += o.done * .25; this.low = o.low / o.cells; this.high = o.high / o.cells; work = o.moved; if (o.moved > .0005) this.tracks.add(bx, bz, this.w, .6, this.heading, 0); if (o.moved > .01) this.clods(bx + s * .5, bz + c * .5, o.moved * 10, this.w, .6);
    }
    this.work = ease(this.work || 0, work / dt, 6, dt); this.drive(dt, inp); this.lift = ease(this.lift, this.down ? clamp((L ? Math.min(p.y + .3, Math.max(p.y - .45, L(bx, bz))) : p.y) - this.y - Math.tan(this.pitch), -.5, .9) : .55, 8, dt); this.pose();
  }
  pose() { super.pose(); this.model.blade.position.y = this.lift; this.model.blade.rotation.y = .0; this.model.heap.set(this.down ? this.load / this.cap * .25 : 0); }
}

export class Paver extends Machine {
  constructor(...a) { super(...a); this.len = 1.7; this.wide = 1; this.top = 5; this.r = 2.8; this.marks = false; this.on = false; this.laid = 0; this.dash = 0; this.place(8, -30, 0); }
  blocked(x, z, dir) { const s = Math.sin(this.heading) * dir, c = Math.cos(this.heading) * dir; return !!this.things.nearest(x + s * 2.4, z + c * 2.4, 1.2); }
  step(dt, inp) {
    this.rough = 0; const s = Math.sin(this.heading), c = Math.cos(this.heading), x = this.x - s * 2.45, z = this.z - c * 2.45;
    if (this.on && this.speed > .05) { const o = this.t.lay(x, z, this.heading, 4.1, this.bed ||= {}); this.laid += o.laid * .25; this.rough = o.rough / (o.cells || 1); this.bump = !!o.big; if (o.ok) { if (this.lastLay) this.lanes.add(...this.lastLay, x, z); this.lastLay = [x, z]; } else { this.lastLay = null; this.bed.on = false; }
      if (o.laid) { this.tracks.add(x, z, 4.2, .8, this.heading, 0); if (Math.random() < .25) this.bits.puff(x + (Math.random() - .5) * 3, this.y + .3, z + (Math.random() - .5), .8, .1); this.fresh = 1; } else this.fresh = Math.max(0, (this.fresh || 0) - this.speed * dt);
    }
    else this.lastLay = null; this.drive(dt, inp, this.on ? .75 : 1); this.pose();
  }
}

export class Truck extends Machine {
  constructor(...a) { super(...a); this.len = 3.2; this.wide = 1; this.tread = .42; this.top = 17; this.r = 3.2; this.logs = 0; this.fly = null; this.arm = 0; this.reach = -.25; this.place(16, -30, 0); }
  grip() { const t = this.t, i = t.index(this.x, this.z), g = t.pave[i] > .5 ? 1 : t.pack[i] > .8 ? .78 : t.grass[i] > .5 ? .44 : .52; this.surface = ease(this.surface ?? g, g, 2, 1 / 60); const n = this.model.logs.length; return this.surface * (1 - (Math.min(this.logs, n) + Math.max(0, this.logs - n) * .5) * (this.drag ?? .035)) * (this.climbing ? .0 : 1); }
  blocked(x, z, dir) { const s = Math.sin(this.heading) * dir, c = Math.cos(this.heading) * dir; return !!this.things.nearest(x + s * 4, z + c * 4, 1); }
  atYard() { return Math.abs(this.x - YARD.x) < 7 && Math.abs(this.z - (YARD.z - 3.5)) < 5.5; }
  near() { return this.things.trees.some(o => o.down && Math.hypot(o.x + Math.sin(o.dir) * 2.4 * o.s - this.x, o.z + Math.cos(o.dir) * 2.4 * o.s - this.z) < 8); }
  get slots() { return this.trailer ? [...this.model.logs, ...this.trailer.logs] : this.model.logs; }
  get max() { return this.slots.length; }
  setRack(big) { this.model.setRack(big); this.towed?.setRack(big); this.logs = Math.min(this.logs, this.max); this.pose(); }
  setTrailer(on) { this.trailer = on ? this.towed : null; if (this.towed) this.towed.root.visible = !!on; this.logs = Math.min(this.logs, this.max); this.hook = null; this.pose(); }
  slot(i) { const l = this.slots[i]; l.updateWorldMatrix(true, false); return l.matrixWorld; }
  place(...a) { this.hook = null; super.place(...a); }
  // The trailer's axles follow the hitch, the way a real one does. It never folds past a sharp bend.
  follow() {
    if (this.trailer) tow(this, this.trailer, 4.5, 6.3);
  }
  grab() {
    if (this.fly || this.logs >= this.max) return false; const o = this.things.take(this.x, this.z, 8); if (!o) return false;
    const L = 2.4 * o.s; this.fly = { k: 0, x: o.x + Math.sin(o.dir) * L, z: o.z + Math.cos(o.dir) * L, dir: o.dir }; this.fly.y = this.t.height(this.fly.x, this.fly.z) + .4; for (let i = 0; i < 10; i++) this.bits.puff(this.fly.x + (Math.random() - .5) * 3, this.fly.y, this.fly.z + (Math.random() - .5) * 3, 1, .2); return true;
  }
  step(dt, inp) {
    this.climbing = inp.y > 0 ? this.pitch > .46 : inp.y < 0 ? this.pitch < -.46 : false; let aim = 0, reach = -.25; if (this.fly) { const f = this.fly; f.k += dt / 1.5; inp = { ...inp, x: 0, y: 0 }; const k = clamp((f.k - .3) / .7, 0, 1), dx = f.x - this.x, dz = f.z - this.z; let a = Math.atan2(dx, dz) - this.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); aim = k < .55 ? a : Math.PI; reach = k > 0 && k < .55 ? .05 : .45;
      if (f.k >= 1) { this.fly = null; this.logs++; this.jolt = .3; } }
    else if (this.logs) aim = 0;
    let da = aim - this.arm; da = Math.atan2(Math.sin(da), Math.cos(da)); this.arm += da * (1 - Math.exp(-6 * dt)); this.reach = ease(this.reach, reach, 6, dt); this.drive(dt, inp, 1, 1.5); this.pose();
  }
  pose() { super.pose(); const m = this.model, n = m.logs.length; m.logs.forEach((l, i) => { l.visible = i < this.logs; }); if (this.trailer) { this.trailer.logs.forEach((l, i) => { l.visible = i + n < this.logs; }); this.follow(); } m.crane.rotation.y = this.arm; m.boom.rotation.x = this.reach; }
}

const aimWobble = t => t ? Math.sin(t * 3.1) * .035 + Math.sin(t * 5.3) * .02 : 0; // a little life at the balance point
// Right thumb swings and reaches the arm; one button digs, then drops. The ring on the ground is the target.
export class Excavator extends Machine {
  constructor(...a) { super(...a); this.spins = true; this.top = 5; this.r = 2.4; this.len = 1.5; this.swing = 0; this.out = 5.5; this.tipY = 2.6; this.curl = -2.9; this.load = 0; this.ore = []; this.job = null; this.k = 0; this.bite = 1.45; this.deep = .85; this.tool = 'bucket'; this.open = .5; this.again = false; this.beat = 0; this.place(-24, -30, 0); }
  place(x, z, h) { this.job = null; this.tipY = this.t.height(x, z) + 2.2; super.place(x, z, h); }
  idle(dt) { if (this.job) return this.step(dt, { x: 0, y: 0 }); this.tipY = ease(this.tipY, this.y + (this.held ? 2.6 : 2), 4, dt); super.idle(dt); }
  // Reach of whatever is on the arm, and how high the wrist rides above the ground.
  get ring() { return this.tool === 'hammer' ? 1.9 : this.tool === 'claw' ? 1.7 : this.bite; }
  setTool(t) { if (this.job || this.held) return false; this.tool = t; this.model.setTool(t); return true; }
  pieces(x, z) { return this.things.rocks.filter(o => o.r <= .8 && Math.hypot(o.x - x, o.z - z) < 1.7); } // light enough for the claw
  get held() { return this.load > .02 || this.ore.length; }
  target() { const a = this.heading + this.swing; return [this.x + Math.sin(a) * this.out, this.z + Math.cos(a) * this.out]; }
  act() { if (this.job) return; const [x, z] = this.target(); if (!this.t.inside(x, z, 1)) return; this.job = this.held ? 'drop' : this.tool === 'hammer' ? 'hammer' : this.tool === 'claw' ? 'grab' : 'dig'; this.k = 0; this.done = false; }
  step(dt, inp) {
    const t = this.t; this.note = null; if (!this.job) { const ax = inp.ax || 0, ay = inp.ay || 0; this.swing -= ax * 1.35 * dt; this.out = clamp(this.out + ay * 3.2 * dt, 3.7, 7.6); }
    const [x, z] = this.target(), g = t.height(x, z), bed = this.hauler?.covers(x, z) ? this.hauler : null; let want = Math.max(g, this.y) + (this.held ? 2.5 : 1.9), curl = this.held ? -3.0 : -2.2, rate = 6; const hang = this.tool !== 'bucket'; if (hang) { curl = -1.57; want += this.tool === 'hammer' ? 1.0 : .6; } let open = this.held ? .12 : .5; this.model.chisel.position.z = 0;
    if (bed || this.hauler?.covers(x, z, 1.7)) want = Math.max(want, this.hauler.y + 4.1); if (this.job) { this.k += dt / ({ dig: 1.5, hammer: 1.3, grab: 1.3, drop: .9 })[this.job]; const k = this.k; rate = 11;
      if (this.job === 'dig') { if (k < .4) { want = g + 1.0; curl = -1.35; } else if (k < .62) { want = g + .45; curl = -1.9; } else { want = g + 2.4; curl = -3.0; } if (k > .5 && !this.done) { this.done = true; this.dig(x, z); } }
      else if (this.job === 'hammer') { want = g + (k < .22 ? 2.5 : 2.05); if (k > .22 && k < .9) { this.beat += dt; this.model.chisel.position.z = Math.sin(this.beat * 75) * .09; if (this.beat > .13) { this.beat = 0; this.jolt = .22; this.bits.clod(x, g + .15, z, (Math.random() - .5) * 4, 2 + Math.random() * 2, (Math.random() - .5) * 4, .04 + Math.random() * .07); this.bits.puff(x, g + .2, z, 1, .14); } } if (k > .88 && !this.done) { this.done = true; this.smash(x, z); } }
      else if (this.job === 'grab') { if (k < .5) { want = g + 1.5; open = .75; } else if (k < .68) { want = g + 1.4; open = .05; } if (k > .6 && !this.done) { this.done = true; this.grab(x, z); } }
      else if (hang) { open = .8; if (k > .35 && !this.done) { this.done = true; this.drop(x, z, bed); } }
      else { curl = -.9; rate = 8; if (k > .4 && !this.done) { this.done = true; this.drop(x, z, bed); } }
      if (k >= 1) { this.job = null; if (this.again && this.tool === 'hammer' && this.t.hard(x, z, 1.4) > 3) this.act(); } }
    this.open = ease(this.open, open, 12, dt);
    this.tipY = ease(this.tipY, want, rate, dt); this.curl = ease(this.curl, curl, 9, dt); this.work = this.job ? 1 : 0; this.drive(dt, this.job ? { x: 0, y: 0 } : inp); this.pose();
  }
  // Rock turns to rubble, and a few pieces pop out for the claw. A boulder under the point splits instead.
  smash(x, z) {
    const R = this.things.rocks, big = R.findIndex(o => o.r > .5 && Math.hypot(o.x - x, o.z - z) < 1.2 + o.r), s = Math.sin(this.heading + this.swing), c = Math.cos(this.heading + this.swing), chip = (X, Z, r) => { if (R.length < 500 && this.t.inside(X, Z, 1)) R.push({ x: X, z: Z, r, a: Math.random() * 6, roll: Math.random() * 3, chip: 1 }); };
    if (big >= 0) { const o = R.splice(big, 1)[0], n = o.r > .8 ? 4 : 2; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + Math.random(); chip(o.x + Math.sin(a) * o.r * .8, o.z + Math.cos(a) * o.r * .8, Math.max(.28, o.r * (n > 2 ? .5 : .6))); } this.note = 'split'; }
    else { const got = this.t.shatter(x, z, 1.9, 2.3); if (!got) this.note = this.t.hard(x, z, 1.9) ? 'deep' : 'soft'; else { this.broke = (this.broke || 0) + got; for (let i = 0; i < Math.min(2, Math.ceil(got / 4)); i++) { const d = .6 + Math.random() * 1.1, w = (Math.random() - .5) * 2.4; chip(x - s * d - c * w, z - c * d + s * w, .3 + Math.random() * .22); } this.note = 'broke'; } }
    this.things.refresh(); this.jolt = .6; const y = this.t.height(x, z); for (let i = 0; i < 12; i++) this.bits.clod(x + (Math.random() - .5) * 2, y + .3, z + (Math.random() - .5) * 2, (Math.random() - .5) * 5, 2 + Math.random() * 3, (Math.random() - .5) * 5, .07 + Math.random() * .14); for (let i = 0; i < 3; i++) this.bits.puff(x + (Math.random() - .5) * 2, y + .4, z + (Math.random() - .5) * 2, 1.8, .25);
  }
  grab(x, z) {
    const near = this.pieces(x, z).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 4), R = this.things; R.rocks = R.rocks.filter(o => !near.includes(o)); if (near.length) R.refresh();
    this.ore = [...near.map(() => 3), ...this.mine.grab(x, z, 1.5, this.t.height(x, z) - .25, 4 - near.length)]; this.note = this.ore.length ? 'ore' : R.rocks.some(o => o.r > .8 && Math.hypot(o.x - x, o.z - z) < 1.7 + o.r) ? 'heavy' : 'nothing'; this.jolt = .2;
  }
  dig(x, z) {
    const t = this.t, ground = t.height(x, z); this.load = t.scoop(x, z, this.bite, this.deep); const floor = t.height(x, z); this.ore = this.mine.grab(x, z, this.bite + .15, Math.min(floor, ground - .3) - .3, 4);
    const R = this.things.rocks, i = R.findIndex(o => o.r <= .8 && Math.hypot(o.x - x, o.z - z) < this.bite + o.r * .4); if (i >= 0 && this.ore.length < 4) { R.splice(i, 1); this.things.refresh(); this.ore.push(3); }
    if (!this.held) this.note = 'rock'; else if (this.ore.length) this.note = 'ore'; this.jolt = .25; for (let i = 0; i < 9; i++) this.bits.clod(x + (Math.random() - .5) * 2, ground + .2, z + (Math.random() - .5) * 2, (Math.random() - .5) * 2, 1.5 + Math.random() * 2, (Math.random() - .5) * 2, .05 + Math.random() * .12); this.bits.puff(x, ground + .4, z, 1.6, .2);
  }
  drop(x, z, bed) {
    if (bed) { const put = bed.take(this.load, this.ore); this.load -= put.dirt; this.ore = this.ore.slice(put.ore); if (this.load < .05) this.load = 0; if (this.held) this.note = 'bed full'; bed.jolt = .2; return; }
    if (this.refinery?.at(x, z)) { this.sold = this.ore; this.ore = []; this.load = 0; return; }
    const a = this.heading + this.swing; this.t.pour(x - Math.sin(a) * 1.1, z - Math.cos(a) * 1.1, a, 2.6, this.load); if (this.ore.length) this.mine.drop(x, z, this.ore); this.load = 0; this.ore = []; this.bits.puff(x, this.t.height(x, z) + .6, z, 1.6, .25);
  }
  pose() { super.pose(); const m = this.model, up = this.tipY - this.y - Math.tan(clamp(this.pitch, -.8, .8)) * Math.cos(this.swing) * this.out - Math.tan(clamp(this.roll, -.8, .8)) * -Math.sin(this.swing) * this.out; m.aim(this.swing, this.out, up, this.curl); m.dirt.set(Math.min(1, this.load / 2.4)); m.gems.forEach((g, i) => g.set(this.ore[i] ?? -1)); m.grabbed.forEach((g, i) => g.set(this.ore[i] ?? -1)); m.grip(this.open); }
}

export class Hauler extends Machine {
  constructor(...a) { super(...a); this.len = 2.9; this.wide = 1.05; this.tread = .46; this.top = 16; this.r = 3.1; this.dirt = 0; this.cap = 16; this.ore = []; this.tip = 0; this.tipping = 0; this.place(24, -30, 0); }
  place(...a) { this.tipping = 0; super.place(...a); }
  grip() { const t = this.t, i = t.index(this.x, this.z), g = t.pave[i] > .5 ? 1 : t.pack[i] > .8 ? .78 : t.grass[i] > .5 ? .44 : .52; this.surface = ease(this.surface ?? g, g, 2, 1 / 60); return this.surface * (1 - this.dirt / this.cap * .2) * (this.climbing ? 0 : 1); }
  blocked(x, z, dir) { const s = Math.sin(this.heading) * dir, c = Math.cos(this.heading) * dir; return !!this.things.nearest(x + s * 3.8, z + c * 3.8, 1); }
  covers(x, z, pad = 0) { const s = Math.sin(this.heading), c = Math.cos(this.heading), a = x - this.x, b = z - this.z, u = -a * c + b * s, v = a * s + b * c; return this.owned && Math.abs(u) < 1.45 + pad && v > -4 - pad && v < 1.2 + pad; }
  take(dirt, ore) { const d = Math.min(dirt, this.cap - this.dirt), n = Math.min(ore.length, 12 - this.ore.length); this.dirt += d; this.ore.push(...ore.slice(0, n)); this.pose(); return { dirt: d, ore: n }; }
  act() { if (this.tipping) return null; const home = this.refinery?.at(this.x - Math.sin(this.heading) * 1.5, this.z - Math.cos(this.heading) * 1.5); if (!this.dirt && !(home && this.ore.length)) return this.ore.length ? 'ore' : 'empty'; this.tipping = 2.4; this.home = home; if (home) { this.sold = this.ore; this.ore = []; } return 'ok'; }
  step(dt, inp) {
    this.climbing = inp.y > 0 ? this.pitch > .46 : inp.y < 0 ? this.pitch < -.46 : false; this.empty(dt); this.drive(dt, inp, this.tipping ? .25 : 1, 1.5); this.pose();
  }
  idle(dt) { this.empty(dt); super.idle(dt); }
  empty(dt) { if (this.tipping) this.tipping = Math.max(0, this.tipping - dt); this.tip = ease(this.tip, this.tipping > .5 ? .95 : 0, 4, dt); if (this.tipping && this.tip > .5 && this.dirt) { const a = Math.min(this.dirt, 14 * dt), s = Math.sin(this.heading), c = Math.cos(this.heading), x = this.x - s * 4.0, z = this.z - c * 4.0; this.dirt -= a; if (!this.home) { this.t.pour(x, z, this.heading + Math.PI, 3, a); this.clods(x - s * .6, z - c * .6, 2, 2, -1); } if (this.dirt < .02) this.dirt = 0; } }
  pose() { super.pose(); const m = this.model, f = this.dirt / this.cap; m.bed.rotation.x = -this.tip; m.dirt.set(f); m.gems.forEach((g, i) => { g.set(this.ore[i] ?? -1); g.position.y = f > .02 ? .4 + f * 1.25 : .42; }); }
}

export class Bike {
  constructor(model, t, things, tracks, bits) { Object.assign(this, { model, t, things, tracks, bits }); this.place(-16, -30, 0); }
  idle(dt) { if (Math.abs(this.speed) > .01 || !this.grounded) this.step(dt, { x: 0, y: 0, gas: 0, brake: this.speed > .3 ? 1 : 0 }); else { const g = this.ground(this.x, this.z); this.y = ease(this.y, g.y, 12, dt); this.pitch = ease(this.pitch, g.pitch, 8, dt); this.pose(); } }
  place(x, z, heading) { this.riding?.free(); Object.assign(this, { x, z, heading, vx: 0, vy: 0, vz: 0, pitch: 0, lean: 0, steer: 0, grounded: true, air: 0, squash: 0, squashV: 0, wheelie: 0, wheelV: 0, wheelT: 0, wheelDone: 0, body: 0, speed: 0, spin: 0, mark: 0, landed: 0 }); this.y = this.ground(x, z).y; this.pose(); }
  ground(x, z) { const s = Math.sin(this.heading), c = Math.cos(this.heading), a = this.t.surface(x + s * .7, z + c * .7), b = this.t.surface(x - s * .68, z - c * .68), m = this.t.surface(x, z); return { y: Math.max((a + b) / 2, m - .12), pitch: Math.atan2(a - b, 1.38) }; }
  step(dt, inp) {
    const t = this.t, steer = clamp(inp.x, -1, 1); this.steer = ease(this.steer, steer, 9, dt); this.landed = this.wheelDone = 0;
    // The stick leans the rider: back lifts the front wheel, forward tucks down for speed. A wide
    // rest zone keeps hard steering from setting it off by accident.
    const ly = inp.y || 0, body = clamp((Math.abs(ly) - .3) / .6, 0, 1) * Math.sign(ly), tuck = Math.max(0, body), pull = Math.max(0, -body); this.body = ease(this.body, body, 8, dt);
    const s0 = Math.sin(this.heading), c0 = Math.cos(this.heading);
    if (this.grounded) {
      let g = this.ground(this.x, this.z); const sp = Math.sin(g.pitch), cp = Math.cos(g.pitch);
      let v = this.vx * s0 * cp + this.vz * c0 * cp + this.vy * sp; const lat = -this.vx * c0 + this.vz * s0;
      const i = t.index(this.x, this.z), soft = t.loose[i] * .35 + t.grass[i] * .12, top = (t.pave[i] > .5 ? 24 : t.pack[i] > .8 ? 21.5 : 19) * (1 - soft) * (1 + tuck * .18) * (this.tune || 1);
      if (inp.gas > 0) v += inp.gas * (17 + tuck * 4) * (this.tune || 1) * Math.max(0, 1 - v / top) * dt;
      if (inp.brake > 0) v = v > .3 ? Math.max(0, v - inp.brake * 17 * dt) : Math.max(-3, v - inp.brake * 6 * dt);
      v -= 9.8 * sp * .8 * dt; v -= v * (.25 + soft * .9) * (1 - tuck * .4) * dt; if (!inp.gas && !inp.brake && Math.abs(v) < .25 && Math.abs(g.pitch) < .35) v = 0;
      const rate = 2.5 * Math.min(1, Math.abs(v) / 4) / (1 + Math.max(0, Math.abs(v) - 5) * .075) * (1 - tuck * .25) * (1 - Math.min(.45, this.wheelie)); this.heading -= this.steer * rate * dt * (v < 0 ? -1 : 1);
      const grip = Math.exp(-(5.5 - soft * 5) * dt), L = lat * grip, s = Math.sin(this.heading), c = Math.cos(this.heading);
      const carry = Math.abs(v), mix = 1 - Math.exp(-7 * dt); // slides a little before it follows the bars
      let hx = s * v * cp - c * L, hz = c * v * cp + s * L; hx += (this.vx - hx) * (1 - mix) * .5; hz += (this.vz - hz) * (1 - mix) * .5; this.vx = hx; this.vz = hz;
      let nx = this.x + hx * dt, nz = this.z + hz * dt; if (!t.inside(nx, nz, EDGE)) { [nx, nz] = t.hold(nx, nz, EDGE); this.vx *= .9; this.vz *= .9; }
      const ng = this.ground(nx, nz), gv = (ng.y - this.y) / dt, hs = Math.hypot(hx, hz);
      if (ng.y - this.y > .05 && gv > hs * 1.9 + .6) { this.vx *= -.25; this.vz *= -.25; this.vy = 0; } // a wall
      else {
        this.x = nx; this.z = nz;
        if (this.vy > gv + 1.7 || gv < -7) { this.grounded = false; this.air = 0; this.vy -= 9.8 * dt; this.y += this.vy * dt; }
        else { const dv = gv - this.vy; this.squashV -= clamp(dv, -4, 4) * .35; this.y = ng.y; this.vy = clamp(ease(this.vy, gv, 22, dt), -7, 11); }
      }
      // Wheelie: it needs some speed and throttle to come up, then settles at a balance point. It never flips.
      const roll = clamp((v - 1.5) / 3, 0, 1), aim = pull * roll * (inp.gas > 0 ? .72 : .38) * (inp.brake > 0 ? 0 : 1) + (aimWobble(this.wheelT) * pull * roll); this.wheelV += ((aim - this.wheelie) * (aim > this.wheelie ? 26 : 34) - this.wheelV * 8.5) * dt; this.wheelie += this.wheelV * dt;
      if (this.wheelie <= 0) { if (this.wheelV < -.8) this.squashV -= .5; this.wheelie = 0; this.wheelV = Math.max(0, this.wheelV); } if (this.wheelie > .85) { this.wheelie = .85; this.wheelV = 0; }
      if (this.wheelie > .2) this.wheelT += dt; else if (this.wheelie < .05 && this.wheelT) { this.wheelDone = this.wheelT; this.wheelT = 0; }
      this.pitch = ease(this.pitch, ng.pitch, 13, dt); this.speed = v; this.mark += carry * dt;
      if (this.mark > .22) { this.tracks.add(this.x - s * .6, this.z - c * .6, .17, this.mark * 1.15, this.heading, .6); t.press(this.x, this.z, .05); this.mark = 0; }
      if (t.grass[i] < .5 && carry > 3 && (inp.gas > .3 || Math.abs(this.steer) > .5) && Math.random() < .5) { const bx = this.x - s * .95, bz = this.z - c * .95, y = t.height(bx, bz) + .1; this.bits.clod(bx, y, bz, -s * 2.5 + (Math.random() - .5) * 2, 1.5 + Math.random() * 2.5, -c * 2.5 + (Math.random() - .5) * 2, .03 + Math.random() * .06); if (Math.random() < .5) this.bits.puff(bx, y + .15, bz, .7, .22); }
    } else {
      this.air += dt; this.vy -= 12 * dt; this.heading -= this.steer * .9 * dt;
      { const d = this.wheelie * (1 - Math.exp(-4 * dt)); this.wheelie -= d; this.pitch += d; this.wheelV = 0; } // off the ground the wheelie becomes plain tilt
      this.pitch = clamp(this.pitch - body * 2.2 * dt, -1.1, 1.1); if (!body) this.pitch = ease(this.pitch, clamp(this.vy * .035, -.35, .35), 1.2, dt);
      [this.x, this.z] = this.t.hold(this.x + this.vx * dt, this.z + this.vz * dt, EDGE); this.y += this.vy * dt;
      const g = this.ground(this.x, this.z);
      if (this.y <= g.y) { const hit = -this.vy; this.y = g.y; this.grounded = true; this.landed = this.air; this.squashV -= clamp(hit, 0, 9) * .75;
        const s = Math.sin(this.heading), c = Math.cos(this.heading), f = this.vx * s + this.vz * c, up = this.pitch - g.pitch, off = Math.abs(up), keep = off > .9 ? .45 : 1; if (up > 0) { this.wheelie = Math.min(.7, this.wheelie + up); this.pitch = g.pitch; } // back wheel first
        this.vx *= keep; this.vz *= keep; this.vy = Math.tan(g.pitch) * f * keep; for (let i = 0; i < 8; i++) this.bits.puff(this.x + (Math.random() - .5), g.y + .2, this.z + (Math.random() - .5), 1, .25); }
    }
    const o = this.things.nearest(this.x, this.z, .45); if (o && this.y < this.t.height(o.x, o.z) + 1.4) { const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz) || 1, vn = (this.vx * dx + this.vz * dz) / d; if (vn < 0) { this.vx -= 1.35 * vn * dx / d; this.vz -= 1.35 * vn * dz / d; } this.x += dx / d * .06; this.z += dz / d * .06; }
    for (const d of this.solids || []) { if (Math.abs(this.y - d.y) > 2.6) continue; // the other machines are solid too
      const s = Math.sin(d.heading), c = Math.cos(d.heading), dx = this.x - d.x, dz = this.z - d.z, u = -dx * c + dz * s, v = dx * s + dz * c, pu = d.wide + .9 - Math.abs(u), pv = d.len + 1.5 - Math.abs(v - .4);
      if (pu > 0 && pv > 0) { const side = pu < pv, k = side ? Math.sign(u) || 1 : Math.sign(v - .4) || 1, nx = side ? -c * k : s * k, nz = side ? s * k : c * k, m = side ? pu : pv, vn = this.vx * nx + this.vz * nz; this.x += nx * m; this.z += nz * m; if (vn < 0) { this.vx -= 1.3 * vn * nx; this.vz -= 1.3 * vn * nz; } if (this.grounded) this.y = this.ground(this.x, this.z).y; }
    }
    this.squashV += (-this.squash * 130 - this.squashV * 13) * dt; this.squash = clamp(this.squash + this.squashV * dt, -.2, .12);
    this.lean = ease(this.lean, this.steer * clamp(Math.abs(this.speed) / 9, .08, 1) * .62, 8, dt); this.spin += (this.grounded ? this.speed : this.speed + inp.gas * 8) / .36 * dt; this.pose();
  }
  pose() { const m = this.model, p = this.pitch, w = p + this.wheelie, f = .68 * (Math.cos(w) - Math.cos(p)), h = .68 * (Math.sin(w) - Math.sin(p)); // tips about the back wheel
    m.root.position.set(this.x + Math.sin(this.heading) * f, this.y + h, this.z + Math.cos(this.heading) * f); m.root.rotation.set(-w, this.heading, 0, 'YXZ'); m.crouch(this.body); m.lean.rotation.z = this.lean; m.front.rotation.y = -this.steer * .42; m.fw.rotation.x = m.rw.rotation.x = this.spin;
    const up = this.squash + (this.grounded ? 0 : .04); m.rider.position.y = up * 1.2; m.rider.position.z = clamp(up, -.1, .1) * -.5; m.lean.position.y = Math.min(0, this.squash * .4); }
}

// Wheel loader: lower the bucket and drive into a pile to fill it. It lifts by itself when full.
// Dump tips it out in front: into the dump truck, at the refinery, or on the ground.
export class Loader extends Machine {
  constructor(...a) { super(...a); this.len = 1.9; this.wide = 1.12; this.tread = .5; this.top = 9; this.r = 2.7; this.w = 3; this.cap = 10; this.load = 0; this.ore = []; this.down = false; this.dug = 0; this.tipping = 0; this.h = .7; this.tip = -.45; this.cutAt = 3.4; this.dumpAt = 3.9; this.nose = [4.2, 3.9]; this.place(32, -30, 0); }
  place(...a) { this.tipping = 0; super.place(...a); }
  get held() { return this.load > .02 || this.ore.length > 0; }
  grip() { return (this.down ? .75 : 1) * (1 - this.load / this.cap * .12); }
  front(d = 3.6) { const s = Math.sin(this.heading), c = Math.cos(this.heading); return [this.x + s * d, this.z + c * d]; }
  bed() { const [x, z] = this.front(this.dumpAt); return this.hauler?.covers(x, z, 1.3) ? this.hauler : null; }
  setDown(on) { if (this.tipping) return false; this.down = on; return true; }
  act() { if (this.tipping) return 'busy'; if (!this.held) return 'empty'; this.down = false; this.tipping = 1.6; this.over = this.bed(); this.poured = false; return 'ok'; }
  step(dt, inp) {
    const t = this.t, s = Math.sin(this.heading), c = Math.cos(this.heading), [bx, bz] = this.front(this.cutAt); this.note = null; let work = 0; t.clearWall();
    if (this.down && this.speed > .05 && t.inside(bx, bz, .6)) {
      if (this.load < this.cap - .05) {
        const p = t.lie(bx, bz, this.heading, .2, 2.4, this.w * .53); p.v = clamp(p.v, -.4, .4); p.u = clamp(p.u, -.2, .2);
        const o = t.cut(bx, bz, this.heading, this.w, (i, u, v) => p.y + p.v * v + p.u * u - .14, { bite: true }, this.load, this.cap); this.load = Math.min(this.cap, o.load); work = o.moved; this.dug += o.moved;
        if (o.moved > .0005) { this.tracks.add(bx, bz, this.w, .5, this.heading, 0); this.clods(bx + s * .5, bz + c * .5, o.moved * 25, this.w); }
      }
      const R = this.things.rocks, i = R.findIndex(o => o.r <= .8 && Math.hypot(o.x - bx - s * .5, o.z - bz - c * .5) < 1.5 + o.r * .3);
      if (i >= 0 && this.ore.length < 4) { R.splice(i, 1); this.things.refresh(); this.ore.push(3); this.note = 'rock'; }
      if (this.ore.length < 4) { const g = this.mine?.grab(bx, bz, 1.4, t.height(bx, bz) - .3, 4 - this.ore.length) || []; if (g.length) { this.ore.push(...g); this.note = 'ore'; } }
      if (this.load >= this.cap - .05 || this.ore.length >= 4) { this.down = false; this.note = 'full'; }
    }
    if (this.tipping) { this.tipping = Math.max(0, this.tipping - dt); if (!this.poured && this.tipping < .8) { this.poured = true; this.unload(); } }
    this.work = ease(this.work || 0, work / dt, 6, dt); const blunt = this.down || this.held;
    const [dx, dz, ds] = this.drive(dt, this.tipping ? { x: inp.x, y: 0 } : inp, this.down ? .8 : 1); if (ds > 0 && this.things.shove(this.x, this.z, this.heading, this.w / 2, this.nose[blunt ? 0 : 1], dx, dz) >= 1) { this.speed *= .6; this.jolt = .6; }
    // Bucket height: rides the ground when down, carries low, goes high to clear the dump truck's sides.
    const g = t.height(bx, bz) - this.y - Math.tan(clamp(this.pitch, -1, 1)) * this.cutAt, high = this.tipping && this.over;
    this.h = ease(this.h, this.down ? clamp(g + .02, -.7, .6) : high ? Math.max(3.3, this.hauler.y - this.y + 2.9) : this.tipping ? clamp(g + 1.1, .4, 2) : .75, high || this.tipping ? 5 : 8, dt);
    this.tip = ease(this.tip, this.tipping > .2 && this.tipping < 1.2 ? 1.05 : this.down ? 0 : -.5, 6, dt); this.pose();
  }
  unload() {
    const [x, z] = this.front(this.dumpAt), bed = this.over && this.bed();
    if (bed) { const put = bed.take(this.load, this.ore); this.load -= put.dirt; this.ore = this.ore.slice(put.ore); if (this.load < .05) this.load = 0; if (this.held) this.note = 'bed full'; bed.jolt = .25; return; }
    if (this.refinery?.at(x, z)) { this.sold = this.ore; this.ore = []; this.load = 0; return; }
    const left = this.t.pour(x - Math.sin(this.heading) * 1.2, z - Math.cos(this.heading) * 1.2, this.heading, this.w, this.load); this.load = 0; if (this.ore.length) this.mine?.drop(x, z, this.ore); this.ore = [];
    this.clods(x, z, 3, this.w, .3); this.bits.puff(x, this.t.height(x, z) + .5, z, 1.8, .25); this.jolt = .25; void left;
  }
  pose() { super.pose(); const m = this.model; m.aim(this.h, this.tip); m.dirt.set(Math.min(1, this.load / this.cap)); m.gems.forEach((g, i) => g.set(this.ore[i] ?? -1)); }
}

// Skid steer: the wheel loader's little brother. Tracks, so it turns on the spot, and small enough to ride the flatbed.
export class Skid extends Loader {
  constructor(...a) { super(...a); this.spins = true; this.len = 1.15; this.wide = .98; this.tread = .42; this.top = 8.5; this.r = 1.9; this.w = 2.4; this.cap = 5; this.cutAt = 2.35; this.dumpAt = 2.75; this.nose = [3.1, 2.8]; this.place(40, -30, 0); }
}

// ---- Hook lift truck and its flatbed
const SHUT = 0, WIDE = 2.517, BED = { long: 6.4, ramp: 1.4, half: 1.56, high: .34, bar: 1.5 }, PIVOT = { z: -1.7, y: 1.3 }, ARM = [2.45, 1.52], ROLLER = [-3.85, 1.32], BEHIND = -4.58; // must match HOOK and DECK in machines.js
// How far a machine's front and back stick out, for the ones that fit on the flatbed.
const FITS = { dozer: [3.2, 2.55], excavator: [2.3, 2.6], paver: [3.2, 3.05], painter: [2.55, 3.95], skid: [2.7, 2.0], bike: [1.2, 1.2] };
export class Deck {
  constructor(model, t) { Object.assign(this, { model, t, on: true, x: 0, y: 0, z: 0, heading: 0, pitch: 0, load: null, at: 0, back: false }); }
  local(x, z) { const s = Math.sin(this.heading), c = Math.cos(this.heading), a = x - this.x, b = z - this.z; return [-a * c + b * s, a * s + b * c]; }
  // Height of its floor at a spot, for wheels. Far below everything when it is not lying on the ground there.
  top(x, z) { if (this.on) return -1e9; const [u, v] = this.local(x, z); if (Math.abs(u) > BED.half || v > .1 || v < -BED.long) return -1e9; const h = BED.high * Math.min(1, (v + BED.long) / BED.ramp); return this.y + v * Math.tan(this.pitch) + h; }
  // The headboard is solid from both sides.
  wall(key, m) {
    if (this.on || m === this.load || Math.abs(m.y - this.y) > 1.6) return; const [u, v] = this.local(m.x, m.z); if (Math.abs(u) > 1.9) return; const c = Math.cos(m.heading - this.heading); if (Math.abs(c) < .6) return;
    const f = FITS[key] || [m.len + 1.2, m.len + 1.2], ahead = v < 0 ? c > 0 : c < 0, over = (v < 0 ? v : -v) + f[ahead ? 0 : 1] + .12; if (over <= 0 || over > 2) return; const go = v < 0 ? -over : over; m.x += Math.sin(this.heading) * go; m.z += Math.cos(this.heading) * go; if ('vx' in m) m.vx = m.vz = 0; m.speed *= .3;
  }
  covers(m) { const [u, v] = this.local(m.x, m.z); return Math.abs(u) < 1.35 && v < .8 && v > -BED.long + .5 && Math.abs(m.y - this.y) < 2.5; }
  settle(dt) {
    if (this.on) return; const s = Math.sin(this.heading), c = Math.cos(this.heading), H = v => Math.max(...[-1.3, 0, 1.3].map(u => this.t.height(this.x + s * v - c * u, this.z + c * v + s * u))), a = H(-.2), m = H(-BED.long / 2), b = H(-BED.long + .3), p = Math.atan2(a - b, BED.long - .5), up = Math.max(0, m - (a + b) / 2);
    this.y = dt ? ease(this.y, a + up - .03, 10, dt) : a + up - .03; this.pitch = dt ? ease(this.pitch, p, 10, dt) : p; this.pose();
  }
  pose() { const r = this.model.root; r.position.set(this.x, this.y, this.z); r.rotation.set(-this.pitch, this.heading, 0, 'YXZ'); }
  board(key, m, back) { this.load = m; this.key = key; this.back = back; m.riding = this; m.speed = m.turn = 0; const f = FITS[key]; this.goal = -Math.max(f[back ? 1 : 0] + .15, 2.4); const [u, v] = this.local(m.x, m.z); this.at = this.on ? this.goal : v; this.side = this.on ? 0 : u; }
  free() { const m = this.load; if (m) m.riding = null; this.load = null; }
  // Move whatever is riding along with the floor, tilt and all.
  carry(dt) {
    const m = this.load; if (!m) return; this.at = ease(this.at, this.goal, 3, dt); this.side = ease(this.side, 0, 3, dt); const r = this.model.root; r.updateWorldMatrix(true, false); const e = r.matrixWorld.elements, h = BED.high, v = this.at, u = -this.side, k = this.back ? -1 : 1;
    m.x = e[0] * u + e[4] * h + e[8] * v + e[12]; m.y = e[1] * u + e[5] * h + e[9] * v + e[13]; m.z = e[2] * u + e[6] * h + e[10] * v + e[14]; m.heading = Math.atan2(e[8], e[10]) + (this.back ? Math.PI : 0); m.pitch = Math.asin(clamp(e[9], -1, 1)) * k; m.roll = -Math.asin(clamp(e[1], -1, 1)) * k; m.speed = m.turn = m.vy = 0; if (m.tipY !== undefined) { m.tipY = m.y + 2.5; m.job = null; } if ('vx' in m) { m.vx = m.vz = m.wheelie = m.lean = 0; } m.pose();
  }
}
export class Hook extends Machine {
  constructor(...a) { super(...a); this.len = 2.9; this.wide = 1.05; this.tread = .46; this.top = 16; this.r = 3.1; this.turned = 0; this.k = 0; this.job = null; this.place(-40, -30, 0); }
  // Moving the truck with a menu button brings its flatbed along, unless a machine is standing on it.
  place(...a) { if (this.deck) { if (this.job) this.finish(true); if (!this.deck.on && !this.aboard().length) this.stow(); } super.place(...a); if (this.deck?.on) this.deck.carry(1); }
  fit(deck, scene, fleet) { this.deck = deck; this.scene = scene; this.fleet = fleet; this.t.deck = deck; this.stow(); this.pose(); }
  stow() { this.deck.on = true; this.k = 0; this.job = null; this.model.root.add(this.deck.model.root); }
  aboard() { return Object.entries(this.fleet()).filter(([, m]) => m !== this && this.deck.covers(m)); }
  grip() { const t = this.t, i = t.index(this.x, this.z), g = t.pave[i] > .5 ? 1 : t.pack[i] > .8 ? .78 : t.grass[i] > .5 ? .5 : .55; this.surface = ease(this.surface ?? g, g, 2, 1 / 60); return this.surface * (this.deck?.on && this.deck.load ? .85 : 1) * (this.climbing ? 0 : 1); }
  blocked(x, z, dir) { const s = Math.sin(this.heading) * dir, c = Math.cos(this.heading) * dir, d = dir < 0 && this.deck?.on ? 5.2 : 3.9; return !!this.things.nearest(x + s * d, z + c * d, 1); }
  spot(v) { return [this.x + Math.sin(this.heading) * v, this.z + Math.cos(this.heading) * v]; }
  // Is the hook close enough to the front of the flatbed?
  near() { const d = this.deck; if (!d || d.on) return false; const [x, z] = this.spot(BEHIND), a = d.x - x, b = d.z - z, s = Math.sin(this.heading), c = Math.cos(this.heading), da = this.heading - d.heading; return Math.abs(-a * c + b * s) < 1.5 && Math.abs(a * s + b * c) < 2.3 && Math.cos(da) > .8; }
  act() {
    if (this.job) return 'busy'; const d = this.deck;
    if (d.on) { const [ax, az] = this.spot(BEHIND - BED.long); if (!this.t.inside(ax, az, 1.5)) return 'edge'; for (const v of [1.5, 3.5, 5.5]) { const [x, z] = this.spot(BEHIND - v); if (this.things.nearest(x, z, 1.4)) return 'tree'; if (Object.values(this.fleet()).some(m => m !== this && m !== d.load && Math.hypot(m.x - x, m.z - z) < (m.r || 1) + .9)) return 'machine'; } this.job = 'down'; this.off = null; return 'down'; }
    if (!this.near()) return 'far'; const on = this.aboard(); if (on.length > 1) return 'two'; if (on.length && !FITS[on[0][0]]) return 'big';
    if (on.length) { const [key, m] = on[0]; d.board(key, m, Math.cos(m.heading - d.heading) < 0); }
    // it slides over to line up with the hook during the first moments
    const s = Math.sin(this.heading), c = Math.cos(this.heading), [x, z] = this.spot(BEHIND), a = d.x - x, b = d.z - z; let da = d.heading - this.heading; this.off = { u: -a * c + b * s, v: a * s + b * c, a: Math.atan2(Math.sin(da), Math.cos(da)), y: d.y - this.y }; this.job = 'up'; d.on = true; this.model.root.add(d.model.root); return 'up';
  }
  // Where the flatbed hangs for a given arm position, in the truck's own space. Its tail rests on the roller or drags on the ground.
  swing(k) {
    const q = k * k * (3 - 2 * k), turn = SHUT + (WIDE - SHUT) * q, hz = PIVOT.z + ARM[0] * Math.cos(turn) - ARM[1] * Math.sin(turn), hy = PIVOT.y + ARM[1] * Math.cos(turn) + ARM[0] * Math.sin(turn); let a = 0, fz = hz, fy = hy - BED.bar;
    for (let i = 0; i < 12; i++) { const low = Math.asin(clamp(fy / BED.long, 0, .95)), rest = fz > ROLLER[0] + .3 ? Math.atan2(fy - ROLLER[1], fz - ROLLER[0]) : 9; a += (Math.max(0, Math.min(low, rest)) - a) * .6; fz = hz + Math.sin(a) * BED.bar; fy = hy - Math.cos(a) * BED.bar; }
    this.turned = turn; return [fz, fy, a];
  }
  finish(quiet) { // the arm got where it was going
    const d = this.deck; if (this.job === 'up') { this.k = 0; this.job = null; return; } if (quiet) { this.k = 0; this.job = null; return; }
    this.job = null; this.k = 1; const r = d.model.root; r.updateWorldMatrix(true, false); const e = r.matrixWorld.elements; d.x = e[12]; d.y = e[13]; d.z = e[14]; d.heading = Math.atan2(e[8], e[10]); d.pitch = Math.asin(clamp(e[9], -1, 1)); this.scene.add(r); d.on = false; d.pose(); const m = d.load; d.free(); if (m) { m.vy = 0; m.fresh = true; } this.jolt = .4; this.note = 'set'; for (let i = 0; i < 8; i++) this.bits.puff(d.x + (Math.random() - .5) * 3, d.y + .3, d.z + (Math.random() - .5) * 3, 1.2, .2);
  }
  work2(dt) { if (this.job) { this.k = clamp(this.k + (this.job === 'down' ? dt : -dt) / 4.5, 0, 1); if (this.job === 'down' ? this.k >= 1 : this.k <= 0) { if (this.job === 'up') this.note = 'up'; this.finishing = true; } } else if (!this.deck?.on) this.k = ease(this.k, 1, 3, dt); }
  step(dt, inp) { this.climbing = inp.y > 0 ? this.pitch > .46 : inp.y < 0 ? this.pitch < -.46 : false; this.work2(dt); this.work = this.job ? .6 : 0; this.drive(dt, this.job ? { x: 0, y: 0 } : inp, 1, 1.5); this.pose(); this.after(dt); }
  idle(dt) { this.work2(dt); super.idle(dt); this.after(dt); }
  after(dt) { const d = this.deck; if (!d) return; if (this.finishing) { this.finishing = false; this.finish(); } if (d.on) d.carry(dt); else d.settle(dt); }
  pose() {
    super.pose(); if (!this.deck) return; const [z, y, a] = this.swing(this.k); this.model.lift(this.turned); if (!this.deck.on) return;
    const r = this.deck.model.root, o = this.off, f = o ? clamp((this.k - .55) / .45, 0, 1) ** 1.5 : 0; r.position.set(-(o?.u || 0) * f, y + (o?.y || 0) * f, z + (o?.v || 0) * f); r.rotation.set(-a, (o?.a || 0) * f, 0, 'YXZ'); this.deck.x = this.x; if (!this.job) this.off = null;
  }
}

// Pickup truck: quick, light, and it pulls the workshop trailer.
export class Pickup extends Machine {
  constructor(...a) { super(...a); this.len = 2.1; this.wide = .93; this.tread = .34; this.top = 20; this.r = 2.8; this.place(48, -30, 0); }
  place(...a) { this.hook = null; super.place(...a); }
  setTrailer(on) { this.trailer = on ? this.towed : null; if (this.towed) this.towed.root.visible = !!on && this.model.root.visible; this.hook = null; this.pose(); }
  grip() { const t = this.t, i = t.index(this.x, this.z), g = t.pave[i] > .5 ? 1 : t.pack[i] > .8 ? .85 : t.grass[i] > .5 ? .62 : .66; this.surface = ease(this.surface ?? g, g, 2, 1 / 60); return this.surface * (this.trailer ? .92 : 1) * (this.climbing ? 0 : 1); }
  blocked(x, z, dir) { const s = Math.sin(this.heading) * dir, c = Math.cos(this.heading) * dir; return !!this.things.nearest(x + s * 2.9, z + c * 2.9, .9); }
  step(dt, inp) { this.climbing = inp.y > 0 ? this.pitch > .56 : inp.y < 0 ? this.pitch < -.56 : false; this.drive(dt, inp, 1, 1.5); this.pose(); }
  // The middle of the trailer, so nothing gets parked on top of it.
  tail() { const k = this.hook; return this.trailer && k ? { x: k.ax, z: k.az } : null; }
  pose() { super.pose(); if (this.trailer) tow(this, this.trailer, 3.48, 5.0); }
}

// Road painter: paints a line down the middle of where it drives, but only onto asphalt.
export const PAINTS = [{ name: 'Yellow Dashes', gap: 3.4, white: 0 }, { name: 'Yellow Line', gap: 1.3, white: 0 }, { name: 'White Line', gap: 1.3, white: 1 }];
export class Painter extends Machine {
  constructor(...a) { super(...a); this.len = 1.75; this.wide = .95; this.tread = .38; this.top = 8; this.r = 2.6; this.on = false; this.kind = 0; this.run = 0; this.painted = 0; this.dry = 0; this.place(-32, -30, 0); }
  step(dt, inp) {
    const t = this.t, s = Math.sin(this.heading), c = Math.cos(this.heading), x = this.x - s * 3.75, z = this.z - c * 3.75, P = PAINTS[this.kind]; this.dry = Math.max(0, this.dry - dt);
    if (this.on && Math.abs(this.speed) > .3) {
      if (t.pave[t.index(x, z)] < .5) { this.run = P.gap; this.dry = .5; }
      else { this.run += Math.abs(this.speed) * dt; if (this.run >= P.gap) { this.run = 0; if (this.stripes.add(x, z, this.heading, P.white)) this.painted++; if (Math.random() < .5) this.bits.puff(x, t.height(x, z) + .25, z, .5, .12); } }
    } else this.run = P.gap;
    this.drive(dt, inp, this.on ? .8 : 1); this.pose();
  }
}
