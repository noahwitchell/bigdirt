// Everything you look at that is not a machine: ground, grass, trees, rocks, sky.
import * as THREE from './vendor/three.module.js';
import { N, CELL, HALF, ORG, PLOT, PLOTS, SIDE, PN, TILE, TILES, noise, ledgeZ, YARD } from './terrain.js';
import { Builder, toon, outline } from './build.js';

const NOISE = `
float h2(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec3 grassColor(vec2 p){ float a=vn(p*.07)*.65+vn(p*.31)*.35; return mix(vec3(.105,.26,.035),vec3(.27,.46,.07),smoothstep(.25,.75,a)); }
`;
const V = TILE * 2; // cells per visible chunk
const CHUNKS = (N - 1) / V;

// Weather shared by everything outdoors: how much snow is lying about, how wet the ground is, and a clock for the wind.
export const air = { uSnow: { value: 0 }, uWet: { value: 0 } };
const blank = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); blank.needsUpdate = true;

// A top-down picture of the land that wheels and tracks draw into: one sheet per plot, one channel each.
// Only the plots around you have a sheet. There are six, and the farthest one is reused when you move on.
const SHEETS = 6, NEAR = 64;
export class Tracks {
  constructor(renderer, px, mat) {
    this.renderer = renderer; this.px = px; this.max = 160; this.sheets = []; this.reach = 4; this.owned = [true]; this.fresh = null;
    this.mat = mat || new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false });
  }
  sync(owned) { this.owned = owned; for (const o of this.sheets) if (!owned[o.p.k]) o.p = { k: -1, x: 1e9, z: 1e9 }; }
  focus(x, z) {
    const far = p => Math.hypot(Math.max(0, Math.abs(x - p.x) - HALF), Math.max(0, Math.abs(z - p.z) - HALF));
    for (const p of PLOTS) { if (!this.owned[p.k] || far(p) > NEAR || this.sheets.some(o => o.p.k === p.k)) continue;
      let o = this.sheets.length < SHEETS ? this.make() : this.sheets.reduce((a, b) => far(b.p) > far(a.p) ? b : a); if (far(o.p) <= far(p)) continue;
      o.p = p; Object.assign(o.cam, { left: p.x - HALF, right: p.x + HALF, top: p.z + HALF, bottom: p.z - HALF }); o.cam.updateProjectionMatrix(); this.wipe(o); this.fresh?.(o); }
  }
  make() {
    const target = new THREE.WebGLRenderTarget(this.px, this.px, { depthBuffer: false, format: THREE.RedFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), scene = new THREE.Scene();
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, this.max); mesh.frustumCulled = false; mesh.setColorAt(0, new THREE.Color(0)); scene.add(mesh); const o = { p: { k: -1, x: 1e9, z: 1e9 }, target, cam, scene, mesh, n: 0 }; this.sheets.push(o); return o;
  }
  texture(k) { return this.sheets.find(o => o.p.k === k)?.target.texture || null; }
  wipe(o) { const r = this.renderer; r.setRenderTarget(o.target); r.setClearColor(0, 1); r.clear(); r.setRenderTarget(null); o.n = 0; }
  clear() { for (const o of this.sheets) this.wipe(o); }
  add(x, z, w, l, heading, value) { for (const o of this.sheets) this.stamp(o, x, z, w, l, heading, value); }
  stamp(o, x, z, w, l, heading, value) {
    const R = HALF + this.reach; if (Math.abs(x - o.p.x) > R || Math.abs(z - o.p.z) > R) return; if (o.n >= this.max) this.print(o);
    M.makeRotationZ(-heading); M.scale(S.set(w, l, 1)); M.setPosition(x, z, 0); o.mesh.setMatrixAt(o.n, M); o.mesh.setColorAt(o.n, C.setRGB(value, value, value)); o.n++;
  }
  flush() { for (const o of this.sheets) this.print(o); }
  print(o) {
    if (!o.n) return; const r = this.renderer; o.mesh.count = o.n; o.n = 0; o.mesh.instanceMatrix.needsUpdate = true; o.mesh.instanceColor.needsUpdate = true;
    const auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(o.target); r.render(o.scene, o.cam); r.setRenderTarget(null); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
}
// The true outline of every paved road, drawn finely enough that its edges are clean lines.
export class Lanes {
  constructor(renderer) {
    this.list = []; this.width = 4.14;
    // Stores distance from the edge rather than a hard yes or no, which stays smooth however close you look.
    this.paint = new Tracks(renderer, 2048, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false,
      vertexShader: 'varying float u; void main(){ u=position.x; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: `varying float u; void main(){ gl_FragColor=vec4(vec3(clamp(.5+(${(this.width / 2).toFixed(3)}-abs(u)*${(this.width + 1).toFixed(3)}),0.,1.)),1.); }` })); this.paint.reach = 8; this.paint.fresh = o => { for (const l of this.list) this.put(l, o); };
  }
  put([a, b, c, d], only) { const l = Math.hypot(c - a, d - b), at = [(a + c) / 2, (b + d) / 2, this.width + 1, l + .12, Math.atan2(c - a, d - b), 1]; if (only) this.paint.stamp(only, ...at); else this.paint.add(...at); }
  add(a, b, c, d) { // straight runs join into one long piece, so the list stays short
    this.put([a, b, c, d]); const o = this.list.at(-1); if (o && Math.hypot(o[2] - a, o[3] - b) < .01) { const L = Math.hypot(o[2] - o[0], o[3] - o[1]), l = Math.hypot(c - a, d - b); if (L < .4 || Math.abs((o[2] - o[0]) * (d - b) - (o[3] - o[1]) * (c - a)) < L * l * .012) { if (Math.hypot(c - o[0], d - o[1]) < 9) { o[2] = c; o[3] = d; return; } } } this.list.push([a, b, c, d]); if (this.list.length > 20000) this.list.shift();
  }
  redraw() { this.paint.clear(); for (const o of this.list) this.put(o); this.paint.flush(); }
}
const M = new THREE.Matrix4(), S = new THREE.Vector3(), C = new THREE.Color(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Euler();

function groundMaterial(u, p) {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, air); s.uniforms.uAt = { value: new THREE.Vector2(p.x - HALF, p.z - HALF) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mat; attribute float pave; varying float vPave; varying vec4 vMat; varying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat=mat; vPave=pave; vW=position; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPave; varying vec4 vMat; varying vec3 vW; varying vec3 vWN; uniform sampler2D uTracks, uLanes; uniform vec2 uAt; uniform float uHas, uSnow, uWet; ${NOISE}`)
      .replace('#include <color_fragment>', `
      vec2 p=vW.xz; float n1=vn(p*1.7), n2=vn(p*5.3), n3=vn(p*13.);
      float edge=(n1-.5)*.5+(n2-.5)*.45;
      float g=smoothstep(.44,.54,vMat.x+edge*.8*step(.01,vMat.x)*step(vMat.x,.99));
      float loose=vMat.y, pack=vMat.z, rk=smoothstep(.4,.6,vMat.w+(n1-.5)*.3);
      vec3 dirt=mix(vec3(.30,.105,.035),vec3(.42,.165,.055),n1*.6+n2*.4);
      dirt=mix(dirt,vec3(.50,.215,.085),loose*.6);
      float clod=smoothstep(.60,.68,n2*.55+n3*.45); dirt*=1.-clod*(.16+.30*loose);
      dirt=mix(dirt,vec3(.36,.17,.085)*(.95+.1*n2),pack*.65); dirt=mix(dirt,vec3(.47,.27,.15)*(.97+.06*n2),smoothstep(.75,.95,pack));
      float rb=smoothstep(.25,.6,-vPave+(n1-.5)*.4); dirt=mix(dirt,mix(vec3(.17,.165,.16),vec3(.45,.43,.39),smoothstep(.3,.62,n2*.5+n3*.5)),rb*.92);
      vec2 wall=vec2(p.x+p.y,vW.y); float st=vn(vec2(wall.x*1.1,wall.y*.35))*.6+vn(vec2(wall.x*3.1,wall.y*.6))*.4;
      vec3 rock=mix(vec3(.21,.205,.20),vec3(.46,.44,.40),smoothstep(.3,.7,st)); rock*=.82+.3*step(.5,vn(wall*vec2(.5,1.9)));
      float steep=1.-smoothstep(.45,.75,vWN.y); dirt*=mix(1.,.72+.4*vn(vec2(wall.x*2.2,wall.y*.5)),steep);
      vec3 col=mix(dirt,rock,rk); col=mix(col,grassColor(p)*(.86+.22*n2),g);
      col=mix(col,mix(vec3(.052,.054,.066),vec3(.085,.087,.10),n3*.6+n1*.4),max(smoothstep(.8,.9,vPave), max(1.-uHas,smoothstep(.485,.515,texture2D(uLanes,(p-uAt)/${PLOT}.).r))*smoothstep(.3,.4,vPave)));
      float tr=texture2D(uTracks,(p-uAt)/${PLOT}.).r; col*=1.-tr*mix(.5,.22,g); col*=1.-uWet*mix(.38,.14,g);
      float sn=uSnow*smoothstep(.5,.85,vWN.y)*mix(.72,1.,g)*(1.-loose*.45)*(1.-tr*.8); col=mix(col,vec3(.80,.86,.95)*(.93+.07*n2),smoothstep(.12,.62,sn+(n1-.5)*.3*uSnow)*.94*step(.01,uSnow));
      diffuseColor.rgb=col;`);
  };
  return m;
}

const FAR = 85; // meters from the camera where the ground and trees switch to their simple versions
const IN = 55, OUT = 95; // a plot gets its detailed ground when this close, and gives it up when this far
export class GroundView {
  constructor(scene, t, tracks, lanes) {
    this.scene = scene; this.t = t; this.tracks = tracks; this.lanes = lanes; this.chunks = new Array(CHUNKS * CHUNKS).fill(null); this.queue = new Set(); this.tuft = tuftGeometry(); this.tmat = tuftMaterial(); this.plots = []; this.spare = [];
    const idx = [], far = [], at = (x, z) => z * (V + 1) + x;
    for (let z = 0; z < V; z++) for (let x = 0; x < V; x++) { const a = at(x, z), b = a + 1, c = a + V + 1, d = c + 1; (x + z) & 1 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); }
    // The far version uses a sixth of the triangles but keeps every point on its border, so no cracks show between near and far.
    fans(V, 4, at, far, true); this.near = new THREE.Uint16BufferAttribute(idx, 1); this.far = new THREE.Uint16BufferAttribute(far, 1);
    // A whole plot seen from a distance is one plain sheet: a point every 2 m, and every point along its border.
    const map = new Map(), pts = this.pts = [], whole = []; fans(PN, 4, (x, z) => { const k = z * (PN + 1) + x; if (!map.has(k)) { map.set(k, pts.length); pts.push([x, z]); } return map.get(k); }, whole, false); this.whole = new THREE.Uint16BufferAttribute(whole, 1); this.sync();
  }
  // Add or remove ground so it matches the plots we own.
  sync() {
    for (const p of PLOTS) { const o = this.plots[p.k], own = this.t.owned[p.k]; if (own === !!o) continue;
      if (!own) { this.fold(o); this.scene.remove(o.sheet); o.sheet.geometry.dispose(); o.mat.dispose(); this.plots[p.k] = null; continue; }
      const u = { uTracks: { value: blank }, uLanes: { value: blank }, uHas: { value: 0 } }, mat = groundMaterial(u, p), sheet = new THREE.Mesh(ground(this.pts.length, this.whole), mat); sheet.receiveShadow = true; this.scene.add(sheet); this.plots[p.k] = { p, u, mat, sheet, stale: true, state: 0, todo: [] }; }
  }
  fold(o) { if (!o.state) return; for (const q of this.cells(o.p)) { const c = this.chunks[q]; if (!c) continue; this.chunks[q] = null; this.scene.remove(c.mesh, c.tufts); this.spare.push(c); } o.state = 0; o.todo.length = 0; o.stale = true; }
  cells(p) { const C = PN / V, out = []; for (let cz = p.b * C; cz < (p.b + 1) * C; cz++) for (let cx = p.a * C; cx < (p.a + 1) * C; cx++) out.push(cz * CHUNKS + cx); return out; }
  chunk(q, o) {
    const cx = q % CHUNKS, cz = q / CHUNKS | 0, count = 330; let c = this.spare.pop(); // old pieces are used again rather than thrown away
    if (!c) { const mesh = new THREE.Mesh(ground((V + 1) ** 2, this.near), o.mat), tufts = new THREE.InstancedMesh(this.tuft, this.tmat, count); mesh.receiveShadow = mesh.castShadow = true; tufts.receiveShadow = true; c = { mesh, tufts }; }
    const spots = []; for (let i = 0; i < count; i++) spots.push((cx + Math.random()) * V * CELL - ORG, (cz + Math.random()) * V * CELL - ORG, Math.random() * 6.3, 0.75 + Math.random() * 0.6);
    Object.assign(c, { spots, cx, cz, mx: (cx + .5) * V * CELL - ORG, mz: (cz + .5) * V * CELL - ORG }); c.mesh.material = o.mat; c.mesh.visible = c.tufts.visible = false; this.scene.add(c.mesh, c.tufts); this.chunks[q] = c; this.build(c);
  }
  // One ground point into vertex k of a mesh. Returns its height.
  point(i, gx, gz, k, p, n, m, pv, e) {
    const { h, rock, grass, loose, pack, pave, land } = this.t, y = h[i]; p[k * 3] = gx * CELL - ORG; p[k * 3 + 1] = y; p[k * 3 + 2] = gz * CELL - ORG;
    const l = h[gx > 0 && land[i - 1] ? i - 1 : i], r = h[gx < N - 1 && land[i + 1] ? i + 1 : i], u = h[gz > 0 && land[i - N] ? i - N : i], d = h[gz < N - 1 && land[i + N] ? i + N : i], nx = l - r, nz = u - d, ny = 2 * CELL, L = 1 / Math.hypot(nx, ny, nz);
    n[k * 3] = nx * L; n[k * 3 + 1] = ny * L; n[k * 3 + 2] = nz * L; pv[k] = this.t.rubble(i) ? -1 : pave[i]; m[k * 4] = grass[i]; m[k * 4 + 1] = loose[i]; m[k * 4 + 2] = pack[i]; m[k * 4 + 3] = y - rock[i] < 0.06 ? 1 : 0; return y;
  }
  fill(g, count, at) {
    const A = g.attributes, p = A.position.array, n = A.normal.array, m = A.mat.array, pv = A.pave.array; let lo = 1e9, hi = -1e9;
    for (let k = 0; k < count; k++) { const [gx, gz] = at(k), y = this.point(gz * N + gx, gx, gz, k, p, n, m, pv); if (y < lo) lo = y; if (y > hi) hi = y; }
    A.position.needsUpdate = A.normal.needsUpdate = A.mat.needsUpdate = A.pave.needsUpdate = true; return [lo, hi];
  }
  sheet(o) { const X = o.p.a * PN, Z = o.p.b * PN, g = o.sheet.geometry, [lo, hi] = this.fill(g, this.pts.length, k => [X + this.pts[k][0], Z + this.pts[k][1]]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(o.p.x, (lo + hi) / 2, o.p.z), Math.hypot(PLOT * .71, (hi - lo) / 2)); o.stale = false; }
  build(c) {
    const g = c.mesh.geometry, W = V + 1, X = c.cx * V, Z = c.cz * V, [lo, hi] = this.fill(g, W * W, k => [X + k % W, Z + (k / W | 0)]), grass = this.t.grass;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.mx, (lo + hi) / 2, c.mz), Math.hypot(V * CELL * .71, (hi - lo) / 2));
    c.tufts.boundingSphere = g.boundingSphere;
    const s = c.spots; let shown = 0;
    for (let i = 0; i < s.length; i += 4) {
      const gi = this.t.index(s[i], s[i + 1]); if (grass[gi] < 0.75) continue;
      const k = s[i + 3] * (0.6 + 0.8 * noise(s[i] * .2, s[i + 1] * .2));
      M.compose(P.set(s[i], this.t.height(s[i], s[i + 1]) - 0.03, s[i + 1]), Q.setFromEuler(E.set(0, s[i + 2], 0)), S.setScalar(k)); c.tufts.setMatrixAt(shown++, M);
    }
    c.tufts.count = shown; c.tufts.instanceMatrix.needsUpdate = true;
  }
  // `all` finishes the detailed ground at once; otherwise it arrives over a few frames.
  update(cam, all) {
    const d = this.t.dirty, T = PN / TILE;
    for (let i = 0; i < d.length; i++) if (d[i]) { d[i] = 0;
      const tx = i % TILES, tz = i / TILES | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = tx + a, z = tz + b; if (x >= 0 && z >= 0 && x < TILES && z < TILES) { this.queue.add((z >> 1) * CHUNKS + (x >> 1)); const o = this.plotAt((x / T | 0), (z / T | 0)); if (o) o.stale = true; } }
    }
    for (const q of this.queue) if (this.chunks[q]) this.build(this.chunks[q]);
    this.queue.clear(); const now = performance.now(), dist = p => Math.hypot(Math.max(0, Math.abs(cam.x - p.x) - HALF), Math.max(0, Math.abs(cam.z - p.z) - HALF)), work = []; let sheets = 0;
    for (const o of this.plots) { if (!o) continue; const far = dist(o.p);
      if (!o.state && far < IN) { o.state = 1; o.todo = this.cells(o.p); } else if (o.state && far > OUT) this.fold(o); if (o.todo.length) work.push([far, o]);
      if (o.state < 2 && o.stale && (o.sheet.geometry.boundingSphere === null || all || sheets < 1)) { this.sheet(o); sheets++; }
      const tr = this.tracks.texture(o.p.k), la = this.lanes.paint.texture(o.p.k); o.u.uTracks.value = tr || blank; o.u.uLanes.value = la || blank; o.u.uHas.value = la ? 1 : 0; }
    work.sort((a, b) => a[0] - b[0]); for (const [, o] of work) while (o.todo.length && (all || performance.now() - now < 5)) this.chunk(o.todo.pop(), o);
    for (const o of this.plots) if (o) { if (o.state === 1 && !o.todo.length) o.state = 2; o.sheet.visible = o.state < 2; }
    for (const c of this.chunks) { if (!c) continue; const on = this.plotAt(c.cx * V / PN | 0, c.cz * V / PN | 0).state === 2; c.mesh.visible = on; const d = Math.hypot(c.mx - cam.x, c.mz - cam.z), want = d < FAR ? this.near : this.far; c.tufts.visible = on && d < 52; if (c.mesh.geometry.index !== want) c.mesh.geometry.setIndex(want); }
  }
  plotAt(a, b) { for (const o of this.plots) if (o && o.p.a === a && o.p.b === b) return o; return null; }
}
function ground(n, index) { const g = new THREE.BufferGeometry(); g.setIndex(index); for (const [name, k] of [['position', 3], ['normal', 3], ['pave', 1], ['mat', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage)); return g; }
// Coarse triangles for a square of W cells that still touch every point around its edge.
function fans(W, K, at, out, mids) {
  for (let z = 0; z < W; z += K) for (let x = 0; x < W; x += K) { if (!mids && x && z && x + K < W && z + K < W) { const a = at(x, z), b = at(x + K, z), c = at(x, z + K), d = at(x + K, z + K); (x + z) / K & 1 ? out.push(a, c, b, b, c, d) : out.push(a, c, d, a, d, b); continue; }
    const mid = at(x + K / 2, z + K / 2), ring = []; for (let i = 0; i < K; i += x ? K : 1) ring.push(at(x, z + i)); for (let i = 0; i < K; i += z + K < W ? K : 1) ring.push(at(x + i, z + K)); for (let i = 0; i < K; i += x + K < W ? K : 1) ring.push(at(x + K, z + K - i)); for (let i = 0; i < K; i += z ? K : 1) ring.push(at(x + K - i, z)); ring.forEach((a, i) => out.push(mid, a, ring[(i + 1) % ring.length])); }
}

function tuftGeometry() {
  const g = new THREE.BufferGeometry(), p = [], n = [], t = [];
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + .4, c = Math.cos(a), s = Math.sin(a), w = .05, o = .07, hgt = .3 + .12 * (i % 2);
    p.push(c * o - s * w, 0, s * o + c * w, c * o + s * w, 0, s * o - c * w, c * (o + .12), hgt, s * (o + .12)); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); t.push(0, 0, 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(t, 1));
  return g;
}
const wind = { value: 0 };
function tuftMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uWind = wind; s.uniforms.uSnow = air.uSnow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tip; uniform float uWind; varying float vTip; varying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTip=tip; vP=(instanceMatrix*vec4(position,1.)).xz; transformed.x+=tip*.06*sin(uWind*1.7+vP.x*.4+vP.y*.3);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vTip; varying vec2 vP; uniform float uSnow; ${NOISE}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb=mix(grassColor(vP)*(1.+vTip*.45),vec3(.80,.86,.95),smoothstep(.2,1.,uSnow)*(.45+.4*vTip));')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
  };
  return m;
}

// The cut sides and rocky underside that make the land a floating island.
export class Island {
  constructor(scene, t) {
    this.t = t; this.g = new THREE.BufferGeometry(); this.under = [];
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 top; varying vec2 vT; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=top; vW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vT; varying vec3 vW; ${NOISE}`).replace('#include <color_fragment>', `
        float a=vW.x+vW.z, dep=vT.x-vW.y, n=vn(vec2(a*.5,vW.y*.9)), f=vn(vec2(a*2.3,vW.y*2.3));
        vec3 c=mix(vec3(.40,.155,.055),vec3(.27,.095,.035),smoothstep(.45,.5,fract(dep*.42+vn(vec2(a*.12,1.))*1.6)));
        c=mix(c,vec3(.50,.27,.13),step(.74,f)*.6); float rk=smoothstep(-.1,.1,dep-3.6-vn(vec2(a*.16,7.))*3.2+(f-.5)*.4);
        c=mix(c,mix(vec3(.25,.245,.25),vec3(.40,.385,.36),step(.5,n)),rk); c=mix(c,vec3(.16,.34,.05),vT.y*(1.-step(.22+.3*f,dep))); diffuseColor.rgb=c;`); };
    const walls = new THREE.Mesh(this.g, m); walls.frustumCulled = false; scene.add(walls);
    // underside: coarse faceted rock that narrows to a point
    const rows = [[-8, 1], [-13, .97], [-20, .84], [-29, .62], [-38, .36], [-46, .1]], seg = 14, V = [], ring = seg * 4, I = [], C1 = [], col = new THREE.Color();
    rows.forEach(([y, k], r) => { for (let i = 0; i < ring; i++) { const side = i / seg | 0, u = (i % seg) / seg * 2 - 1, [x, z] = side === 0 ? [u, -1] : side === 1 ? [1, u] : side === 2 ? [-u, 1] : [-1, -u], j = r ? (noise(i * 3.7, r * 9.1) - .5) : 0, round = r ? 1 - .22 * (r / 5) * Math.min(Math.abs(x), Math.abs(z)) : 1; V.push(x * HALF * k * round * (1 + j * .16), y + j * 6, z * HALF * k * round * (1 + j * .16)); } });
    V.push(0, -54, 0); const P3 = [], at = i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], tri = (a, b, c) => { P3.push(...at(a), ...at(b), ...at(c)); const k = .30 + noise(a * 1.3, b * .7) * .16; col.setRGB(k, k * .95, k * .92); for (let q = 0; q < 3; q++) C1.push(col.r, col.g, col.b); };
    for (let r = 0; r < rows.length; r++) for (let i = 0; i < ring; i++) { const a = r * ring + i, b = r * ring + (i + 1) % ring; if (r === rows.length - 1) tri(a, b, V.length / 3 - 1); else { tri(a, b, a + ring); tri(b, b + ring, a + ring); } }
    const u = new THREE.BufferGeometry(); u.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); u.setAttribute('color', new THREE.Float32BufferAttribute(C1, 3)); u.computeVertexNormals();
    const um = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); for (const p of PLOTS) { const o = new THREE.Mesh(u, um); o.position.set(p.x, 0, p.z); o.rotation.y = p.k * 1.5708; scene.add(o); this.under.push(o); }
    // a few slow clouds around and below
    this.clouds = []; const cm = this.cloudy = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa9bd', emissiveIntensity: .55, flatShading: true }), ball = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 13; i++) { const c = new THREE.Group(); for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(ball, cm), r = 7 - Math.abs(k - 2) * 1.8 + Math.random() * 2; b.scale.set(r * 1.3, r * .7, r); b.position.set((k - 2) * 7, 0, (Math.random() - .5) * 6); c.add(b); } c.userData = { a: i / 13 * 6.283 + Math.random() * .3, r: 125 + Math.random() * 120, y: -48 + Math.random() * 60 }; scene.add(c); this.clouds.push(c); }
    this.shape(); this.drift(0);
  }
  // Cut sides go wherever our land meets the sky.
  shape() {
    const pts = [], idx = []; this.tiles = new Set(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const own = (a, b) => a >= 0 && b >= 0 && a < SIDE && b < SIDE && this.t.owned[PLOTS.find(p => p.a === a && p.b === b).k];
    for (const p of PLOTS) { const mine = this.under[p.k].visible = this.t.owned[p.k]; if (!mine) continue; const X = p.a * PN, Z = p.b * PN; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
      for (const [a, b, at] of [[0, -1, k => [X + k, Z]], [1, 0, k => [X + PN, Z + k]], [0, 1, k => [X + PN - k, Z + PN]], [-1, 0, k => [X, Z + PN - k]]]) { if (own(p.a + a, p.b + b)) continue;
        for (let k = 0; k <= PN; k++) { const [x, z] = at(k), n = pts.length; pts.push([x, z, a, b]); if (k) idx.push(n * 2 - 2, n * 2, n * 2 - 1, n * 2, n * 2 + 1, n * 2 - 1); this.tiles.add(Math.min(z / TILE | 0, (p.b + 1) * PN / TILE - 1) * TILES + Math.min(x / TILE | 0, (p.a + 1) * PN / TILE - 1)); } } }
    this.pts = pts; const n = pts.length, p = new Float32Array(n * 6), nn = new Float32Array(n * 6), g = this.g; g.dispose(); pts.forEach(([x, z, a, b], k) => { for (let j = 0; j < 2; j++) { const q = (k * 2 + j) * 3; p[q] = x * CELL - ORG; p[q + 1] = -8; p[q + 2] = z * CELL - ORG; nn[q] = a; nn[q + 2] = b; } });
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('top', new THREE.BufferAttribute(new Float32Array(n * 4), 2)); g.setIndex(idx);
    this.mid = [(x0 + x1) / 2, (z0 + z1) / 2]; this.wide = 1 + Math.max(x1 - x0, z1 - z0) / PLOT * .75; this.update(true); // clouds keep clear of the land
  }
  drift(dt) { for (const c of this.clouds) { const u = c.userData, r = u.r * this.wide; u.a += dt * .0035; c.position.set(this.mid[0] + Math.cos(u.a) * r, u.y, this.mid[1] + Math.sin(u.a) * r); c.rotation.y = -u.a + 1.57; } }
  update(all) {
    const d = this.t.dirty; if (!all) { let hit = false; for (const i of this.tiles) if (d[i]) { hit = true; break; } if (!hit) return; }
    const p = this.g.attributes.position, a = this.g.attributes.top; this.pts.forEach(([x, z], k) => { const i = z * N + x, h = this.t.h[i], g = this.t.grass[i]; p.setY(k * 2, h); a.setXY(k * 2, h, g); a.setXY(k * 2 + 1, h, g); }); p.needsUpdate = a.needsUpdate = true;
  }
}

export function sky(scene) {
  const u = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, moon: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color() }, stars: { value: 0 }, disc: { value: 1 }, moonUp: { value: 0 } };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,low,sun,moon,glow; uniform float stars,disc,moonUp;
      float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ vec3 n=normalize(d); float y=n.y; vec3 c=mix(hor,top,pow(max(y,0.),.5)); c=mix(c,low,smoothstep(0.,-.55,y));
        float s=max(dot(n,sun),0.); c+=glow*(pow(s,6.)*.35+pow(s,90.)*.5)*disc; c=mix(c,vec3(1.,.97,.84),smoothstep(.9988,.9992,s)*disc);
        if(stars>.01){ vec3 g=n*95., i=floor(g), f=fract(g)-.5; float r=h3(i); c+=vec3(.85,.9,1.)*step(.985,r)*smoothstep(.34,.05,length(f))*(.35+.65*fract(r*571.))*stars*smoothstep(-.15,.2,y); }
        float q=dot(n,moon), a=smoothstep(.9982,.9986,q); vec3 k=normalize(cross(moon,vec3(0.,1.,0.))); vec2 e=vec2(dot(n,k),dot(n,cross(k,moon)))/.058; float cr=max(max(smoothstep(.3,.24,length(e-vec2(-.3,.3))),smoothstep(.22,.16,length(e-vec2(.38,.05)))),max(smoothstep(.17,.11,length(e-vec2(-.1,-.45))),smoothstep(.12,.07,length(e-vec2(.2,.58))))); c=mix(c,vec3(.80,.85,.95)*(1.-.22*cr),a*moonUp); c+=vec3(.10,.13,.22)*pow(max(q,0.),40.)*moonUp;
        gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), m); s.frustumCulled = false; s.renderOrder = -1; s.look = u; scene.add(s); return s;
}

// The line the grader is holding, drawn on (and faintly through) the ground.
export class Guide {
  constructor(scene) {
    this.n = 24; const g = this.g = new THREE.PlaneGeometry(1, 1, 1, this.n); this.g.attributes.position.setUsage(THREE.DynamicDrawUsage); this.group = new THREE.Group(); scene.add(this.group);
    for (const [depthTest, opacity] of [[false, .16], [true, .42]]) { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, uniforms: { o: { value: opacity } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; uniform float o; void main(){ float e=step(.94,abs(u.x-.5)*2.), b=step(.9,fract(u.y*8.)); gl_FragColor=vec4(.45,.95,1.,(o+max(e,b)*o*1.4)*smoothstep(0.,.35,u.y)); }' })); m.frustumCulled = false; m.renderOrder = 5; this.group.add(m); }
  }
  show(v, line) { this.group.visible = !!line; if (!line) return; const p = this.g.attributes.position, s = Math.sin(v.heading), c = Math.cos(v.heading);
    for (let k = 0; k <= this.n; k++) for (let j = 0; j < 2; j++) { const d = 18 - k * .75, u = (j ? -.5 : .5) * (v.w || 4), x = v.x + s * d - c * u, z = v.z + c * d + s * u; p.setXYZ(k * 2 + j, x, line(x, z) + .05, z); } p.needsUpdate = true; }
}

// Painted dashes down the middle of paved road.
export class Stripes {
  constructor(scene, t) { this.t = t; this.list = []; this.max = 6000; this.tiles = new Set(); const g = new THREE.PlaneGeometry(.16, 1.5); g.rotateX(-Math.PI / 2); this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -2 }), this.max); this.mesh.setColorAt(0, YELLOW); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh); }
  // [x, z, angle, white]. A spot already painted the same color is skipped, so going over a line twice costs nothing.
  add(x, z, a, white = 0) { if (this.list.length >= this.max) return false; for (let i = this.list.length - 1, n = 0; i >= 0 && n < 4000; i--, n++) { const o = this.list[i]; if (Math.abs(o[0] - x) < .45 && Math.abs(o[1] - z) < .45 && (o[3] || 0) === white && Math.abs(Math.sin(o[2] - a)) < .5) return false; } this.list.push(white ? [x, z, a, 1] : [x, z, a]); this.refresh(); return true; }
  update() { const d = this.t.dirty; for (const i of this.tiles) if (d[i]) return this.refresh(); } // only when the ground under some of them changed
  // Paint goes with the asphalt under it: wreck the road (dig it, bury it, break it) and the paint is gone for good, even if the road is paved again.
  gone(x, z, s, c) { const t = this.t; for (const k of [-.6, 0, .6]) if (t.pave[t.index(x + s * k, z + c * k)] < .5) return true; return false; }
  buried(x, z) { return this.t.loose[this.t.index(x, z)] > .3; } // dirt on top hides it; push the dirt off and it shows again
  refresh() { let n = 0; this.tiles.clear(); const s0 = this.list.length; this.list = this.list.filter(([x, z, a]) => !this.gone(x, z, Math.sin(a), Math.cos(a))); if (this.list.length < s0) this.cut = (this.cut || 0) + s0 - this.list.length; for (const [x, z, a, w] of this.list) { this.tiles.add(Math.min((z + ORG) / CELL / TILE | 0, TILES - 1) * TILES + Math.min((x + ORG) / CELL / TILE | 0, TILES - 1)); if (this.buried(x, z)) continue; const s = Math.sin(a), c = Math.cos(a), f = this.t.height(x + s * .7, z + c * .7), b = this.t.height(x - s * .7, z - c * .7);
    M.compose(P.set(x, (f + b) / 2 + .035, z), Q.setFromEuler(E.set(-Math.atan2(f - b, 1.4), a, 0, 'YXZ')), S.setScalar(1)); this.mesh.setMatrixAt(n, M); this.mesh.setColorAt(n++, w ? WHITE : YELLOW); } E.order = 'XYZ'; this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
}
const YELLOW = new THREE.Color('#ffd25a'), WHITE = new THREE.Color('#f2f2ee');

export function lumberYard(scene, t) {
  const b = new Builder(), y = t.height(YARD.x, YARD.z), g = new THREE.Group();
  for (const x of [-3.6, 3.6]) for (const z of [-2.2, 2.2]) b.box(.3, 3.4, .3, x, 1.7, z, '#6b4128');
  b.box(7.8, .25, 2.8, 0, 3.75, -1.25, '#c7503c', { x: -.35 }); b.box(7.8, .25, 2.8, 0, 3.75, 1.25, '#b8452f', { x: .35 });
  b.box(7.2, 2.2, .18, 0, 1.2, -2.3, '#a9744a'); b.box(3.4, .7, 1.2, -1.2, .45, -.6, '#55606c'); b.cyl(.6, .6, .08, 14, -1.2, .95, -.6, '#cfd4d8', { x: Math.PI / 2 });
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.cyl(.3, .3, 3, 8, 5.9 + (i - (3 - r) / 2) * .62, .32 + r * .53, -.6, i % 2 ? '#8a5430' : '#7a4526', { x: Math.PI / 2 });
  for (let i = 0; i < 4; i++) b.box(2, .13, 1.2, 2.2, .2 + i * .17, .3, i % 2 ? '#e3b97c' : '#d6a868');
  g.add(b.mesh()); const cv = document.createElement('canvas'); cv.width = 512; cv.height = 112; const c = cv.getContext('2d'); c.fillStyle = '#f3e7cc'; c.fillRect(0, 0, 512, 112); c.fillStyle = '#2a2320'; c.font = '800 70px ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Lumber Yard', 256, 60);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const face = new THREE.MeshLambertMaterial({ map: tx, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: .45 }), sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1, .14), [face, face, face, face, face, face]); sign.position.set(0, 4.3, 2.2); sign.castShadow = true; const sign2 = sign.clone(); sign2.position.z = -2.2; g.add(sign, sign2);
  g.position.set(YARD.x, y, YARD.z + 4.5); g.rotation.y = Math.PI; scene.add(g);
  const z = new Builder(); for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) { z.box(1, .03, .2, i * 1.6, .03, s * 3.2, '#ffd25a', {}, .01); if (Math.abs(i) < 3) z.box(.2, .03, .7, s * 5.2, .03, i * 1.1, '#ffd25a', {}, .01); }
  const zone = z.mesh(false); zone.position.set(YARD.x, y, YARD.z - 3.5); scene.add(zone);
}

// ---- Trees and boulders: things that stand on the ground and get shoved about.
function pineGeometry() {
  const b = new Builder();
  b.cyl(.10, .24, 3.4, 7, 0, 1.6, 0, '#7a4526'); b.cone(.62, -.55, 7, 0, -.1, 0, '#4a2a1a');
  const tiers = [[1.75, 1.9, 1.5, '#1c5c33'], [1.5, 1.8, 2.55, '#216a39'], [1.2, 1.7, 3.6, '#287a3f'], [.85, 1.6, 4.6, '#318a45'], [.48, 1.4, 5.5, '#3d9a4c']];
  for (const [r, hh, y, c] of tiers) b.spikes(r, hh, 9, y, c);
  return b.geometry();
}
// Trees between the camera and the machine open up so you can always see what you are driving.
export const sight = { uEye: { value: new THREE.Vector3() }, uAim: { value: new THREE.Vector3() } };
function seeThrough(m, key) {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { was?.call(m, s, r); Object.assign(s.uniforms, sight);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSee;').replace('#include <project_vertex>', '#include <project_vertex>\nvSee=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSee; uniform vec3 uEye,uAim;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 sd=uAim-uEye; float st=dot(vSee-uEye,sd)/dot(sd,sd); if(st<.9){ float gap=distance(vSee,uEye+sd*max(st,0.)), hole=mix(3.4,2.6,clamp(st,0.,1.));
        float dz=fract(dot(floor(gl_FragCoord.xy),vec2(.75,.25))+fract(floor(gl_FragCoord.y)*.5)*.5); if(smoothstep(hole*.75,hole,gap)<dz+.01) discard; }`); };
  m.customProgramCacheKey = () => 'see' + key; return m;
}
// Tops of trees and rocks turn white when it snows.
function snowy(m, key) {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { was?.call(m, s, r); s.uniforms.uSnow = air.uSnow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp=normalize(mat3(instanceMatrix)*normal).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform float uSnow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.88,.96),smoothstep(.62-.5*uSnow,.7-.42*uSnow,vUp)*smoothstep(.05,.45,uSnow)*.92);'); };
  m.customProgramCacheKey = () => 'snow' + key; return m;
}
const TREES = 2600, ROCKS = 520; export { TREES, ROCKS };
export class Things {
  constructor(scene, t) {
    this.t = t; this.trees = []; this.rocks = [];
    let tries = 0;
    while (this.trees.length < 200 && tries++ < 9000) {
      const way = this.trees.length < 14, x = (Math.random() - .5) * (way ? 18 : PLOT - 7), z = way ? -8 - Math.random() * 12 : (Math.random() - .5) * (PLOT - 7); // the way to the ledge is always wooded
      if (!this.clear(x, z) || (!way && noise(x * .06 + 30, z * .06 + 12) < .5) || this.trees.some(o => Math.hypot(o.x - x, o.z - z) < 2.1)) continue;
      this.trees.push(this.tree(x, z, .8 + Math.random() * .65));
    }
    for (tries = 0; this.rocks.length < 34 && tries < 4000; tries++) {
      const x = (Math.random() - .5) * (PLOT - 12), z = (Math.random() - .5) * (PLOT - 12);
      if (!this.clear(x, z) || (Math.random() > .2 && Math.abs(z - ledgeZ(x) - 6) > 5)) continue;
      this.rocks.push({ x, z, r: .4 + Math.random() ** 2 * .9, a: Math.random() * 6, roll: 0 });
    }
    const pine = pineGeometry(); this.pine = [new THREE.InstancedMesh(pine, snowy(seeThrough(toon.clone(), 'leaf'), 'leaf'), TREES), new THREE.InstancedMesh(pine, seeThrough(outline(.035), 'leafink'), TREES)];
    const f = new Builder(); f.cyl(.14, .22, 1.6, 4, 0, .7, 0, '#7a4526'); for (const [r, h, y, c] of [[1.55, 2.9, 2.6, '#1c5c33'], [1.15, 2.7, 4.1, '#287a3f'], [.7, 2.2, 5.8, '#3d9a4c']]) f.cone(r, h, 6, 0, y, 0, c);
    const white = snowy(toon.clone(), 'plain'); this.farPine = new THREE.InstancedMesh(f.geometry(), white, TREES); this.farPine.frustumCulled = false; scene.add(this.farPine); this.tm = new Float32Array(TREES * 16); this.rm = new Float32Array(ROCKS * 16); this.eye = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3();
    const b = new Builder(); b.boulder(1, '#8d8a84', '#5f8a3a'); const rg = b.geometry();
    this.rock = [new THREE.InstancedMesh(rg, white, ROCKS), new THREE.InstancedMesh(rg, outline(.04), ROCKS)];
    const cb = new Builder(); cb.boulder(1, '#8f8b84', '#a8a49c'); const cg = cb.geometry(); this.chips = [new THREE.InstancedMesh(cg, white, ROCKS), new THREE.InstancedMesh(cg, outline(.05), ROCKS)]; this.chips[0].castShadow = this.chips[0].receiveShadow = true; // fresh pieces have no grass on them
    for (const m of [...this.pine, ...this.rock, ...this.chips]) { m.frustumCulled = false; scene.add(m); }
    this.pine[0].castShadow = this.pine[0].receiveShadow = this.rock[0].castShadow = this.rock[0].receiveShadow = true;
    this.refresh();
  }
  tree(x, z, s) { return { x, z, s, a: Math.random() * 6.28, y0: this.t.height(x, z), tilt: 0, vel: 0, dir: 0, down: false, pitch: 0 }; }
  clear(x, z) { // keep the start area, the middle of the ledge and steep banks open
    if ((Math.abs(x) < 25 && Math.abs(z + 30) < 8) || Math.hypot(x - YARD.x, z - YARD.z) < 16 || (Math.abs(x) < 9 && Math.abs(z - ledgeZ(x)) < 9)) return false;
    return Math.abs(z - ledgeZ(x)) > 3.5;
  }
  refresh() { for (let i = 0; i < this.trees.length; i++) this.placeTree(i); for (let i = 0; i < this.rocks.length; i++) this.placeRock(i); this.flag(); }
  flag() { this.moved = true; }
  // Sort everything into near, far and behind the camera. Near trees get ink and shadows, far ones are plain.
  arrange(cam, all) {
    cam.getWorldDirection(D); if (!all && !this.moved && this.eye.distanceToSquared(cam.position) < 4 && D.dot(this.dir) > .99) return; this.moved = false; this.eye.copy(cam.position); this.dir.copy(D);
    const X = cam.position.x, Z = cam.position.z, L = Math.hypot(D.x, D.z) || 1, dx = D.x / L, dz = D.z / L, [pa, pb] = this.pine, A = pa.instanceMatrix.array, F = this.farPine.instanceMatrix.array, B = this.rock[0].instanceMatrix.array, tm = this.tm, rm = this.rm, H = this.chips[0].instanceMatrix.array; let n = 0, f = 0, r = 0, c = 0;
    // Anything within 45 m stays, whichever way we look, because its shadow can still be in view.
    const seen = (x, z) => { const a = x - X, b = z - Z, d = Math.hypot(a, b); return d < 45 || (a * dx + b * dz) > d * .1 ? d : 1e9; };
    for (let i = 0; i < this.trees.length; i++) { const o = this.trees[i], d = seen(o.x, o.z); if (d > 1e8) continue; if (d < FAR) copy(tm, i * 16, A, n++ * 16); else copy(tm, i * 16, F, f++ * 16); }
    for (let i = 0; i < this.rocks.length; i++) { const o = this.rocks[i]; if (seen(o.x, o.z) < 70 + o.r * 60) o.chip ? copy(rm, i * 16, H, c++ * 16) : copy(rm, i * 16, B, r++ * 16); }
    this.chips[1].instanceMatrix.array.set(H.subarray(0, c * 16)); this.chips.forEach(m => { m.count = c; m.instanceMatrix.needsUpdate = true; });
    pb.instanceMatrix.array.set(A.subarray(0, n * 16)); this.rock[1].instanceMatrix.array.set(B.subarray(0, r * 16)); pa.count = pb.count = n; this.farPine.count = f; this.rock.forEach(m => { m.count = r; m.instanceMatrix.needsUpdate = true; }); for (const m of [pa, pb, this.farPine]) m.instanceMatrix.needsUpdate = true;
  }
  // Trees and boulders for a newly bought plot.
  populate(k) {
    const p = PLOTS[k], [want, wood, stones] = [[110, .5, 20], [130, .5, 30], [270, .3, 18], [60, .5, 34]][p.land], old = this.trees.length, near = (x, z) => this.trees.some(o => Math.hypot(o.x - x, o.z - z) < 2.1), spot = e => { const [x, z] = [p.x + (Math.random() - .5) * (PLOT - 1), p.z + (Math.random() - .5) * (PLOT - 1)]; return this.t.inside(x, z, e) && Math.abs(z - ledgeZ(x)) > 4 ? [x, z] : null; };
    for (let i = 0; this.trees.length < old + want && this.trees.length < TREES && i < 12000; i++) { const s = spot(3.5); if (!s || noise(s[0] * .06 + 30, s[1] * .06 + 12) < wood || near(...s) || (k === 3 && Math.hypot(s[0] - p.x, s[1] - p.z) < 38)) continue; this.trees.push(this.tree(...s, .8 + Math.random() * .65)); }
    for (let i = 0, n = 0; n < stones && this.rocks.length < ROCKS && i < 2000; i++) { const s = spot(6); if (!s || near(...s)) continue; this.rocks.push({ x: s[0], z: s[1], r: .4 + Math.random() ** 2 * .9, a: Math.random() * 6, roll: 0 }); n++; }
    this.refresh();
  }
  placeTree(i) {
    const o = this.trees[i]; P.set(o.x, this.t.height(o.x, o.z) + (o.down ? .22 * o.s : 0) - .05, o.z);
    // lean toward `dir`, after spinning about its own trunk
    const ax = S.set(Math.cos(o.dir), 0, -Math.sin(o.dir)); Q.setFromAxisAngle(ax, o.down ? o.pitch : o.tilt); Q2.setFromAxisAngle(UP, o.a); Q.multiply(Q2);
    M.compose(P, Q, S.setScalar(o.s)); M.toArray(this.tm, i * 16);
  }
  placeRock(i) {
    const o = this.rocks[i]; Q.setFromEuler(E.set(o.roll, o.a, o.roll * .6));
    M.compose(P.set(o.x, this.t.height(o.x, o.z) + o.r * .35, o.z), Q, S.setScalar(o.r)); M.toArray(this.rm, i * 16);
  }
  update(dt, hit) {
    let ch = false; const turn = this.turn = ((this.turn || 0) + 1) % 8;
    for (let i = 0; i < this.trees.length; i++) { const o = this.trees[i];
      if (o.down) { const p = this.restPitch(o); if (Math.abs(p - o.pitch) > .01) { o.pitch += (p - o.pitch) * Math.min(1, dt * 6); this.placeTree(i); ch = true; } continue; }
      if (!o.vel) { if (i % 8 !== turn) continue; const h = this.t.height(o.x, o.z); if (Math.abs(h - o.y0) > 1) { const e = 1; o.dir = Math.atan2(this.t.height(o.x - e, o.z) - this.t.height(o.x + e, o.z), this.t.height(o.x, o.z - e) - this.t.height(o.x, o.z + e)); o.vel = .15; } }
      if (o.vel) { o.vel += (0.5 + Math.sin(Math.min(o.tilt, 1.5)) * 3.2) * dt; o.tilt += o.vel * dt; const rest = this.restPitch(o);
        if (o.tilt >= rest) { o.tilt = rest; o.pitch = rest; o.down = true; o.vel = 0; hit(o); } this.placeTree(i); ch = true; }
    }
    if (ch) this.flag();
  }
  restPitch(o) { const L = 5 * o.s, b = this.t.height(o.x, o.z), e = this.t.height(o.x + Math.sin(o.dir) * L, o.z + Math.cos(o.dir) * L); return Math.PI / 2 + Math.atan2(b - e, L); }
  // A machine with a blunt front shoves whatever is in its way. Returns how much it bumped.
  shove(x, z, heading, half, front, dx, dz) {
    let bump = 0, ch = false; const s = Math.sin(heading), c = Math.cos(heading);
    const local = (px, pz) => { const a = px - x, b = pz - z; return [-a * c + b * s, a * s + b * c]; };
    for (let i = 0; i < this.trees.length; i++) { const o = this.trees[i];
      if (Math.abs(o.x - x) > 14 || Math.abs(o.z - z) > 14) continue;
      if (!o.down) { const [u, v] = local(o.x, o.z); if (Math.abs(u) < half + .2 && v > -1.5 && v < front + .25) { if (!o.vel) { o.vel = .5; o.dir = heading - u * .12; bump += 1; } o.x += dx; o.z += dz; } continue; }
      for (let k = 0; k <= 5; k++) { const L = k * 1.15 * o.s, [u, v] = local(o.x + Math.sin(o.dir) * L, o.z + Math.cos(o.dir) * L);
        if (Math.abs(u) < half && v > -1 && v < front + .2) { o.x += dx; o.z += dz; const turn = (2.5 - k) * .02 * Math.sin(heading - o.dir); o.dir -= turn * Math.hypot(dx, dz) * 4; [o.x, o.z] = this.t.hold(o.x, o.z, 3); this.placeTree(i); ch = true; bump += .02; break; } }
    }
    for (let i = 0; i < this.rocks.length; i++) { const o = this.rocks[i], [u, v] = local(o.x, o.z);
      if (Math.abs(u) < half + o.r * .6 && v > -1 && v < front + o.r * .8) { [o.x, o.z] = this.t.hold(o.x + dx, o.z + dz, 1); o.roll += Math.hypot(dx, dz) / o.r; this.placeRock(i); ch = true; bump += .01; } }
    if (ch) this.flag(); return bump;
  }
  take(x, z, r) { // lift the closest fallen tree off the ground
    let best = -1, bd = r; this.trees.forEach((o, i) => { if (!o.down) return; const L = 2.4 * o.s, d = Math.hypot(o.x + Math.sin(o.dir) * L - x, o.z + Math.cos(o.dir) * L - z); if (d < bd) { bd = d; best = i; } });
    if (best < 0) return null; const o = this.trees.splice(best, 1)[0]; this.refresh(); return o;
  }
  nearest(x, z, r) { // solid things for the bike
    for (const o of this.trees) if (!o.down && Math.hypot(o.x - x, o.z - z) < r + .2 * o.s) return o;
    for (const o of this.rocks) if (Math.hypot(o.x - x, o.z - z) < r + o.r * .75) return o;
    return null;
  }
}
const copy = (a, i, b, j) => { for (let k = 0; k < 16; k++) b[j + k] = a[i + k]; };
const D = new THREE.Vector3(), Q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

// ---- Flying dirt and dust
export class Bits {
  constructor(scene) {
    const b = new Builder(); b.boulder(1, '#9a5230', '#7d3f22'); this.max = 170; this.list = []; this.next = 0;
    this.mesh = new THREE.InstancedMesh(b.geometry(), toon, this.max); this.mesh.frustumCulled = false; this.mesh.castShadow = true; scene.add(this.mesh);
    for (let i = 0; i < this.max; i++) { this.list.push({ life: 0 }); M.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, M); }
    this.pn = 90; const g = new THREE.BufferGeometry(); this.pp = new Float32Array(this.pn * 3).fill(-99); this.pa = new Float32Array(this.pn * 2); this.puffs = Array.from({ length: this.pn }, () => ({ life: 0 })); this.pnext = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.pa, 2));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 600 }, lit: { value: 1 } },
      vertexShader: 'attribute vec2 a; varying float o; uniform float k; void main(){ o=a.y; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(220.,a.x*k/-m.z); }',
      fragmentShader: 'varying float o; uniform float lit; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.72,.50,.34)*lit,o*smoothstep(1.,.35,d)); }' })); this.dust.frustumCulled = false; scene.add(this.dust);
  }
  clod(x, y, z, vx, vy, vz, r) { const o = this.list[this.next = (this.next + 1) % this.max]; Object.assign(o, { x, y, z, vx, vy, vz, r, a: Math.random() * 6, w: (Math.random() - .5) * 12, life: 1.4 }); }
  puff(x, y, z, size, op) { const o = this.puffs[this.pnext = (this.pnext + 1) % this.pn]; Object.assign(o, { x, y, z, size, op, life: 1, vy: .5 + Math.random() * .5 }); }
  update(dt, t) {
    for (let i = 0; i < this.max; i++) { const o = this.list[i]; if (o.life <= 0) continue; o.life -= dt; o.vy -= 11 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.w * dt;
      const g = t.height(o.x, o.z) + o.r * .3; if (o.y < g) { o.y = g; o.vy *= -.2; o.vx *= .6; o.vz *= .6; o.w *= .5; }
      const s = o.life <= 0 ? 0 : o.r * Math.min(1, o.life * 4); M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.a, o.a * .7, 0)), S.setScalar(s)); this.mesh.setMatrixAt(i, M); }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.pn; i++) { const o = this.puffs[i]; if (o.life <= 0) { this.pa[i * 2 + 1] = 0; continue; } o.life -= dt * .9; o.y += o.vy * dt; this.pp[i * 3] = o.x; this.pp[i * 3 + 1] = o.y; this.pp[i * 3 + 2] = o.z; this.pa[i * 2] = o.size * (2 - o.life); this.pa[i * 2 + 1] = Math.max(0, o.life) * o.op; }
    this.dust.geometry.attributes.position.needsUpdate = this.dust.geometry.attributes.a.needsUpdate = true; wind.value += dt;
  }
}
