// The map is kept on this device, and can be written out to a file.
import { blank, inherit, fit } from './shop.js';
import { BLOCK, PLOTS } from './terrain.js';
import { TREES, ROCKS } from './world.js';
const DB = 'bigdirt', open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function put(key, v) { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('s', 'readwrite'); t.objectStore('s').put(v, key); t.oncomplete = () => { d.close(); ok(); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); }
export async function get(key) { const d = await open(); return new Promise((ok, no) => { const r = d.transaction('s').objectStore('s').get(key); r.onsuccess = () => { d.close(); ok(r.result); }; r.onerror = () => { d.close(); no(r.error); }; }); }
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const un = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
export const VERSION = 2;
const F = ['h', 'firm'], B = ['grass', 'loose', 'pack', 'pave'], X = ['crack', 'grit'], TOOLS = ['bucket', 'hammer', 'claw'], ORDER = ['dozer', 'grader', 'paver', 'truck', 'bike', 'excavator', 'hauler', 'loader', 'painter', 'skid', 'hook', 'pickup'];
// Only plots that changed since the last save are copied again, so saving a big map never makes the game hitch.
const kept = []; function plot(t, k) { if (!kept[k] || kept[k].t !== t || t.stale[k]) { kept[k] = { t, o: t.block(k) }; t.stale[k] = 0; } return kept[k].o; }
// The flatbed: on the truck or lying somewhere, and what is riding on it. Mid-lift counts as on the truck.
const bedOf = h => { const d = h.deck; return { on: d.on ? 1 : 0, x: d.x, z: d.z, a: d.heading, with: d.load ? d.key : '', back: d.back ? 1 : 0 }; };
// Each plot is kept under its own key, and only plots that changed are written again. All in one step, so a map is never half saved.
const wrote = new Map();
export async function store(s) {
  const d = await open(), { land, ...rest } = s, put = land.filter(o => wrote.get(o.k) !== o.h); rest.parts = land.map(o => o.k);
  await new Promise((ok, no) => { const t = d.transaction('s', 'readwrite'), q = t.objectStore('s'); q.put(rest, 'map'); for (const o of put) q.put(o, 'plot-' + o.k); t.oncomplete = () => { d.close(); ok(); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); for (const o of put) wrote.set(o.k, o.h);
}
export async function load() {
  const s = await get('map'); if (!s) return s; if (s.parts) { s.land = await Promise.all(s.parts.map(k => get('plot-' + k))); } else await put('map-before-big', s); return s; // the last small map is kept aside
}
export function pack(t, things, ms, stripes, stats) {
  const s = { app: 'bigdirt', v: VERSION, at: Date.now(), trees: structuredClone(things.trees), rocks: structuredClone(things.rocks), stripes: structuredClone(stripes.list), stats: { ...stats }, load: [ms.dozer.load, ms.grader.load, ms.truck.logs + (ms.truck.fly ? 1 : 0)], lanes: structuredClone(things.lanes.list), ore: structuredClone(things.mine.list), held: [ms.excavator.load, [...ms.excavator.ore], ms.hauler.dirt, [...ms.hauler.ore], ms.loader.load, [...ms.loader.ore], ms.skid.load, [...ms.skid.ore]], bed: bedOf(ms.hook), line: [ms.grader.mode, ms.grader.lockAt && { ...ms.grader.lockAt }], at3: ORDER.map(k => [ms[k].x, ms[k].z, ms[k].heading]) };
  const home = plot(t, 0); for (const k of [...F, ...B, ...X]) s[k] = home[k]; s.tool = ms.excavator.tool; s.land = PLOTS.slice(1).map(p => p.k).filter(k => t.owned[k]).map(k => ({ k, ...plot(t, k) })); return s;
}
const whole = (o, f) => X.every(k => !o[k] || o[k].length === BLOCK) && f.every(k => o[k]?.length === BLOCK) && f.filter(k => !B.includes(k)).every(k => o[k].every(Number.isFinite));
export function valid(s) {
  const num = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), paint = a => Array.isArray(a) && (a.length === 3 || (a.length === 4 && a[3] === 1)) && a.every(Number.isFinite), list = (a, m) => Array.isArray(a) && a.length <= m && a.every(o => ['x', 'z', 'a'].every(k => Number.isFinite(o?.[k])));
  return s?.app === 'bigdirt' && s.v === VERSION && whole(s, [...F, ...B]) && (!s.land || (Array.isArray(s.land) && s.land.length < PLOTS.length && new Set(s.land.map(o => o?.k)).size === s.land.length && s.land.every(o => (Number.isInteger(o?.k) && o.k > 0 && o.k < PLOTS.length) && whole(o, [...F, 'rock', ...B])))) && list(s.trees, TREES) && s.trees.every(o => ['s', 'y0', 'tilt', 'vel', 'dir', 'pitch'].every(k => Number.isFinite(o[k]))) && list(s.rocks, ROCKS) && s.rocks.every(o => Number.isFinite(o.r) && Number.isFinite(o.roll))
    && Array.isArray(s.stripes) && s.stripes.length <= 6000 && s.stripes.every(paint) && num(s.load) && [5, 7, 9, 12].includes(s.at3?.length) && s.at3.every(num) && s.stats && Object.values(s.stats).every(Number.isFinite) && Array.isArray(s.line) && (!s.tool || TOOLS.includes(s.tool))
    && (!s.lanes || (Array.isArray(s.lanes) && s.lanes.length <= 20000 && s.lanes.every(a => Array.isArray(a) && a.length === 4 && a.every(Number.isFinite)))) && (!s.ore || (list(s.ore, 6000) && s.ore.every(o => ['y', 'r'].every(k => Number.isFinite(o[k])) && [0, 1, 2, 3].includes(o.t))))
    && (!s.held || (Number.isFinite(s.held[0]) && Number.isFinite(s.held[2]) && [s.held[1], s.held[3], ...(s.held.length > 4 ? [s.held[5]] : []), ...(s.held.length > 6 ? [s.held[7]] : [])].every(a => Array.isArray(a) && a.length <= 12 && a.every(t => [0, 1, 2, 3].includes(t))) && (s.held.length <= 4 || Number.isFinite(s.held[4])) && (s.held.length <= 6 || Number.isFinite(s.held[6]))))
    && (!s.bed || (['on', 'x', 'z', 'a', 'back'].every(k => Number.isFinite(s.bed[k])) && (!s.bed.with || ORDER.includes(s.bed.with))));
}
export function unpack(s, t, things, ms, stripes, stats) {
  const hk = ms.hook, dk = hk.deck; dk.free(); hk.stow(); t.reset(); t.setBlock(0, s); for (const o of s.land || []) t.setBlock(o.k, o); things.grown(); things.trees = s.trees; things.rocks = s.rocks; things.refresh(); ORDER.forEach((k, i) => { if (s.at3[i]) ms[k].place(...s.at3[i]); }); things.lanes.list = s.lanes || []; things.lanes.redraw(); things.mine.list = s.ore || []; things.mine.refresh(); const H = s.held || [0, [], 0, []]; ms.excavator.load = H[0]; ms.excavator.ore = H[1]; ms.hauler.dirt = Math.max(0, Math.min(16, H[2])); ms.hauler.ore = H[3]; ms.loader.load = Math.max(0, Math.min(ms.loader.cap, H[4] || 0)); ms.loader.ore = (H[5] || []).slice(0, 4); ms.skid.load = Math.max(0, Math.min(ms.skid.cap, H[6] || 0)); ms.skid.ore = (H[7] || []).slice(0, 4); ms.excavator.pose(); ms.hauler.pose(); ms.loader.pose(); ms.skid.pose(); if (s.bed) { const b = s.bed; if (!b.on) { hk.k = 1; dk.on = false; hk.scene.add(dk.model.root); Object.assign(dk, { x: b.x, z: b.z, heading: b.a }); dk.settle(0); for (const k in ms) if (ms[k] !== hk && dk.covers(ms[k])) { const m = ms[k]; m.place(m.x, m.z, m.heading); } hk.pose(); } else if (b.with && ms[b.with] !== hk) { dk.board(b.with, ms[b.with], !!b.back); dk.carry(1); } } stripes.list = s.stripes; stripes.refresh(); Object.assign(stats, blank(), s.stats); inherit(stats, s.stats); fit(stats, ms); ms.excavator.setTool(s.tool || 'bucket');
  ms.dozer.load = Math.max(0, Math.min(ms.dozer.cap, s.load[0])); ms.grader.load = Math.max(0, Math.min(6, s.load[1])); ms.truck.logs = Math.max(0, Math.min(ms.truck.max, s.load[2] | 0)); ms.truck.fly = null; const L = s.line[1]; if (L && [1, 2, 3].includes(s.line[0]) && ['x', 'z', 's', 'c', 'y', 'k'].every(k => Number.isFinite(L[k]))) { ms.grader.mode = s.line[0]; ms.grader.lockAt = L; } else { ms.grader.mode = 0; ms.grader.lockAt = null; }
}
const text = (o, f) => ({ ...o, ...Object.fromEntries(f.map(k => [k, b64(o[k])])) }), bits = (o, f) => { for (const k of f) if (o[k]) o[k] = un(o[k], F.includes(k) || k === 'rock' ? Float32Array : Uint8Array); };
export const toFile = s => JSON.stringify({ ...text(s, [...F, ...B, ...X]), land: s.land.map(o => text(o, [...F, 'rock', ...B, ...X])) });
export function fromFile(text) { const s = JSON.parse(text); bits(s, [...F, ...B, ...X]); for (const o of s.land || []) bits(o, [...F, 'rock', ...B, ...X]); return s; }
