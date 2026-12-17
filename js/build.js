// Small kit for building faceted, inked models out of beveled parts.
import * as THREE from './vendor/three.module.js';
const grad = new THREE.DataTexture(new Uint8Array([95, 165, 225, 255]), 4, 1, THREE.RedFormat); grad.needsUpdate = true;
export const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad });
export function outline(width) {
  const m = new THREE.MeshBasicMaterial({ color: '#14121a', side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 sn;').replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += sn * ${width.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ink' + width; return m;
}
const ink = outline(.022);
const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
export class Builder {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { for (const k of [a, b, c]) { this.p.push(k.x, k.y, k.z); this.c.push(col.r, col.g, col.b); } }
  add(geo, x, y, z, color, r = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, col = new THREE.Color(color);
    mt.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(r.x || 0, r.y || 0, r.z || 0)), one);
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(mt); this.p.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b); }
    return this;
  }
  // box with every edge chamfered
  box(w, h, d, x, y, z, color, r, bev) {
    const k = bev ?? Math.min(.05, Math.min(w, h, d) * .22), X = w / 2, Y = h / 2, Z = d / 2, V = (a, b, c) => new THREE.Vector3(a, b, c), out = [];
    const T = (a, b, c) => { const n = v.copy(b).sub(a).cross(new THREE.Vector3().copy(c).sub(a)); const o = a.x * n.x + a.y * n.y + a.z * n.z; (o >= 0 ? [a, b, c] : [a, c, b]).forEach(m => out.push(m.x, m.y, m.z)); };
    const Qd = (a, b, c, f) => { T(a, b, c); T(a, c, f); }, s = [-1, 1];
    for (const i of s) { Qd(V(i * X, -Y + k, -Z + k), V(i * X, Y - k, -Z + k), V(i * X, Y - k, Z - k), V(i * X, -Y + k, Z - k)); Qd(V(-X + k, i * Y, -Z + k), V(X - k, i * Y, -Z + k), V(X - k, i * Y, Z - k), V(-X + k, i * Y, Z - k)); Qd(V(-X + k, -Y + k, i * Z), V(X - k, -Y + k, i * Z), V(X - k, Y - k, i * Z), V(-X + k, Y - k, i * Z));
      for (const j of s) { Qd(V(i * X, j * (Y - k), -Z + k), V(i * X, j * (Y - k), Z - k), V(i * (X - k), j * Y, Z - k), V(i * (X - k), j * Y, -Z + k)); Qd(V(i * X, -Y + k, j * (Z - k)), V(i * X, Y - k, j * (Z - k)), V(i * (X - k), Y - k, j * Z), V(i * (X - k), -Y + k, j * Z)); Qd(V(-X + k, i * Y, j * (Z - k)), V(X - k, i * Y, j * (Z - k)), V(X - k, i * (Y - k), j * Z), V(-X + k, i * (Y - k), j * Z));
        for (const l of s) T(V(i * X, j * (Y - k), l * (Z - k)), V(i * (X - k), j * Y, l * (Z - k)), V(i * (X - k), j * (Y - k), l * Z)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return this.add(g, x, y, z, color, r);
  }
  cyl(rt, rb, h, seg, x, y, z, color, r) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, color, r); }
  cone(r, h, seg, x, y, z, color) { return h > 0 ? this.cyl(0, r, h, seg, x, y, z, color) : this.cyl(r * .5, 0.02, -h, seg, x, y, z, color); }
  bar(a, b, r, color, seg = 6) { // round bar between two points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.add(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, color);
  }
  side(pts, w, x, color, bev = .04) { // side profile: [z, y] points, given thickness w across x
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, bevelOffset: -bev, steps: 1 });
    g.translate(0, 0, -(w - bev * 2) / 2); g.rotateY(-Math.PI / 2); // profile z -> world z
    return this.add(g, x, 0, 0, color);
  }
  spikes(r, h, n, y, color) { // a jagged pine tier
    const c = new THREE.Color(color), dk = c.clone().multiplyScalar(.62), top = new THREE.Vector3(0, y + h, 0), mid = new THREE.Vector3(0, y + .25, 0);
    const P = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 6.2832 + y * 2, R = i % 2 ? r * .6 : r * (.86 + .28 * ((i * 7 + y * 10 | 0) % 5) / 5); P.push(new THREE.Vector3(Math.cos(a) * R, y + (i % 2 ? .22 : -.12), Math.sin(a) * R)); }
    P.forEach((p, i) => { const o = P[(i + 1) % P.length]; this.tri(top, o, p, i % 2 ? c : c.clone().multiplyScalar(.88)); this.tri(mid, p, o, dk); }); return this;
  }
  boulder(r, color, top) {
    const g = new THREE.IcosahedronGeometry(r, 1), a = g.attributes.position; const c1 = new THREE.Color(color), c2 = new THREE.Color(top), s = [];
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const n = 1 + .22 * Math.sin(v.x * 5.1 + 1) * Math.cos(v.z * 4.3 + v.y * 3); s.push(new THREE.Vector3(v.x * n * 1.1, v.y * n * .8, v.z * n)); }
    for (let i = 0; i < s.length; i += 3) { const ny = (s[i].y + s[i + 1].y + s[i + 2].y) / 3; this.tri(s[i], s[i + 1], s[i + 2], ny > r * .5 ? c2 : c1); } return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals();
    // averaged normals so the ink line has no gaps at corners
    const n = g.attributes.normal.array, map = new Map(), key = i => `${Math.round(this.p[i] * 500)},${Math.round(this.p[i + 1] * 500)},${Math.round(this.p[i + 2] * 500)}`;
    for (let i = 0; i < this.p.length; i += 3) { const k = key(i), o = map.get(k) || [0, 0, 0]; o[0] += n[i]; o[1] += n[i + 1]; o[2] += n[i + 2]; map.set(k, o); }
    const sn = new Float32Array(this.p.length); for (let i = 0; i < this.p.length; i += 3) { const o = map.get(key(i)), L = Math.hypot(...o) || 1; sn[i] = o[0] / L; sn[i + 1] = o[1] / L; sn[i + 2] = o[2] / L; }
    g.setAttribute('sn', new THREE.BufferAttribute(sn, 3)); return g;
  }
  mesh(inked = true) {
    const g = this.geometry(), m = new THREE.Mesh(g, toon); m.castShadow = m.receiveShadow = true; const o = new THREE.Group(); o.add(m); if (inked) o.add(new THREE.Mesh(g, ink)); return o;
  }
}
export { ink };
