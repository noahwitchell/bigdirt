// The map is kept on this device, and can be written out to a file.
import { blank, inherit, fit } from './shop.js';
import { BLOCK } from './terrain.js';
import { TREES, ROCKS } from './world.js';
const DB = 'bigdirt', open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function put(key, v) { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('s', 'readwrite'); t.objectStore('s').put(v, key); t.oncomplete = () => { d.close(); ok(); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); }
export async function get(key) { const d = await open(); return new Promise((ok, no) => { const r = d.transaction('s').objectStore('s').get(key); r.onsuccess = () => { d.close(); ok(r.result); }; r.onerror = () => { d.close(); no(r.error); }; }); }
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const un = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
export const VERSION = 2;
const F = ['h', 'firm'], B = ['grass', 'loose', 'pack', 'pave'], X = ['crack', 'grit'], TOOLS = ['bucket', 'hammer', 'claw'], ORDER = ['dozer', 'grader', 'paver', 'truck', 'bike', 'excavator', 'hauler'];
// Only plots that changed since the last save are copied again, so saving a big map never makes the game hitch.
const kept = []; function plot(t, k) { if (!kept[k] || kept[k].t !== t || t.stale[k]) { kept[k] = { t, o: t.block(k) }; t.stale[k] = 0; } return kept[k].o; }
export function pack(t, things, ms, stripes, stats) {
  const s = { app: 'bigdirt', v: VERSION, at: Date.now(), trees: structuredClone(things.trees), rocks: structuredClone(things.rocks), stripes: structuredClone(stripes.list), stats: { ...stats }, load: [ms.dozer.load, ms.grader.load, ms.truck.logs + (ms.truck.fly ? 1 : 0)], lanes: structuredClone(things.lanes.list), ore: structuredClone(things.mine.list), held: [ms.excavator.load, [...ms.excavator.ore], ms.hauler.dirt, [...ms.hauler.ore]], line: [ms.grader.mode, ms.grader.lockAt && { ...ms.grader.lockAt }], at3: ORDER.map(k => [ms[k].x, ms[k].z, ms[k].heading]) };
  const home = plot(t, 0); for (const k of [...F, ...B, ...X]) s[k] = home[k]; s.tool = ms.excavator.tool; s.land = [1, 2, 3].filter(k => t.owned[k]).map(k => ({ k, ...plot(t, k) })); return s;
}
const whole = (o, f) => X.every(k => !o[k] || o[k].length === BLOCK) && f.every(k => o[k]?.length === BLOCK) && f.filter(k => !B.includes(k)).every(k => o[k].every(Number.isFinite));
export function valid(s) {
  const num = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), list = (a, m) => Array.isArray(a) && a.length <= m && a.every(o => ['x', 'z', 'a'].every(k => Number.isFinite(o?.[k])));
  return s?.app === 'bigdirt' && s.v === VERSION && whole(s, [...F, ...B]) && (!s.land || (Array.isArray(s.land) && s.land.length < 4 && new Set(s.land.map(o => o?.k)).size === s.land.length && s.land.every(o => [1, 2, 3].includes(o?.k) && whole(o, [...F, 'rock', ...B])))) && list(s.trees, TREES) && s.trees.every(o => ['s', 'y0', 'tilt', 'vel', 'dir', 'pitch'].every(k => Number.isFinite(o[k]))) && list(s.rocks, ROCKS) && s.rocks.every(o => Number.isFinite(o.r) && Number.isFinite(o.roll))
    && Array.isArray(s.stripes) && s.stripes.length <= 3000 && s.stripes.every(num) && num(s.load) && (s.at3?.length === 5 || s.at3?.length === 7) && s.at3.every(num) && s.stats && Object.values(s.stats).every(Number.isFinite) && Array.isArray(s.line) && (!s.tool || TOOLS.includes(s.tool))
    && (!s.lanes || (Array.isArray(s.lanes) && s.lanes.length <= 20000 && s.lanes.every(a => Array.isArray(a) && a.length === 4 && a.every(Number.isFinite)))) && (!s.ore || (list(s.ore, 1600) && s.ore.every(o => ['y', 'r'].every(k => Number.isFinite(o[k])) && [0, 1, 2, 3].includes(o.t))))
    && (!s.held || (Number.isFinite(s.held[0]) && Number.isFinite(s.held[2]) && [s.held[1], s.held[3]].every(a => Array.isArray(a) && a.length <= 12 && a.every(t => [0, 1, 2, 3].includes(t)))));
}
export function unpack(s, t, things, ms, stripes, stats) {
  t.reset(); t.setBlock(0, s); for (const o of s.land || []) t.setBlock(o.k, o); things.grown(); things.trees = s.trees; things.rocks = s.rocks; things.refresh(); ORDER.forEach((k, i) => { if (s.at3[i]) ms[k].place(...s.at3[i]); }); things.lanes.list = s.lanes || []; things.lanes.redraw(); things.mine.list = s.ore || []; things.mine.refresh(); const H = s.held || [0, [], 0, []]; ms.excavator.load = H[0]; ms.excavator.ore = H[1]; ms.hauler.dirt = Math.max(0, Math.min(16, H[2])); ms.hauler.ore = H[3]; ms.excavator.pose(); ms.hauler.pose(); stripes.list = s.stripes; stripes.refresh(); Object.assign(stats, blank(), s.stats); inherit(stats, s.stats); fit(stats, ms); ms.excavator.setTool(s.tool || 'bucket');
  ms.dozer.load = Math.max(0, Math.min(ms.dozer.cap, s.load[0])); ms.grader.load = Math.max(0, Math.min(6, s.load[1])); ms.truck.logs = Math.max(0, Math.min(ms.truck.max, s.load[2] | 0)); ms.truck.fly = null; const L = s.line[1]; if (L && [1, 2, 3].includes(s.line[0]) && ['x', 'z', 's', 'c', 'y', 'k'].every(k => Number.isFinite(L[k]))) { ms.grader.mode = s.line[0]; ms.grader.lockAt = L; } else { ms.grader.mode = 0; ms.grader.lockAt = null; }
}
const text = (o, f) => ({ ...o, ...Object.fromEntries(f.map(k => [k, b64(o[k])])) }), bits = (o, f) => { for (const k of f) if (o[k]) o[k] = un(o[k], F.includes(k) || k === 'rock' ? Float32Array : Uint8Array); };
export const toFile = s => JSON.stringify({ ...text(s, [...F, ...B, ...X]), land: s.land.map(o => text(o, [...F, 'rock', ...B, ...X])) });
export function fromFile(text) { const s = JSON.parse(text); bits(s, [...F, ...B, ...X]); for (const o of s.land || []) bits(o, [...F, 'rock', ...B, ...X]); return s; }
