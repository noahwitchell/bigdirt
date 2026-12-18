// Everything you look at that is not a machine: ground, grass, trees, rocks, sky.
import * as THREE from './vendor/three.module.js';
import { N, CELL, HALF, PLOT, PLOTS, PN, TILE, TILES, noise, ledgeZ, rockiness, YARD } from './terrain.js';
import { Builder, toon, outline } from './build.js';

const NOISE = `
float h2(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec3 grassColor(vec2 p){ float a=vn(p*.07)*.65+vn(p*.31)*.35; return mix(vec3(.105,.26,.035),vec3(.27,.46,.07),smoothstep(.25,.75,a)); }
`;
const V = TILE * 2; // cells per visible chunk
const CHUNKS = (N - 1) / V;

// A top-down picture of the land that wheels and tracks draw into: one sheet per plot we own.
// One channel each, so four plots take less memory than one four-channel sheet did.
export class Tracks {
  constructor(renderer, px, mat) {
    this.renderer = renderer; this.px = px; this.max = 160; this.sheets = []; this.reach = 4;
    this.mat = mat || new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false }); this.sync([true]);
  }
  sync(owned) {
    for (const p of PLOTS) { if (!owned[p.k]) { this.sheets[p.k]?.target.dispose(); this.sheets[p.k]?.mesh.dispose(); this.sheets[p.k] = null; continue; } if (this.sheets[p.k]) continue;
      const target = new THREE.WebGLRenderTarget(this.px, this.px, { depthBuffer: false, format: THREE.RedFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.OrthographicCamera(p.x - HALF, p.x + HALF, p.z + HALF, p.z - HALF, -1, 1), scene = new THREE.Scene();
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, this.max); mesh.frustumCulled = false; mesh.setColorAt(0, new THREE.Color(0)); scene.add(mesh); this.sheets[p.k] = { p, target, cam, scene, mesh, n: 0 }; this.wipe(this.sheets[p.k]); }
  }
  texture(k) { return this.sheets[k].target.texture; }
  wipe(o) { const r = this.renderer; r.setRenderTarget(o.target); r.setClearColor(0, 1); r.clear(); r.setRenderTarget(null); o.n = 0; }
  clear() { for (const o of this.sheets) if (o) this.wipe(o); }
  add(x, z, w, l, heading, value) {
    const R = HALF + this.reach; for (const o of this.sheets) { if (!o || Math.abs(x - o.p.x) > R || Math.abs(z - o.p.z) > R) continue; if (o.n >= this.max) this.print(o);
      M.makeRotationZ(-heading); M.scale(S.set(w, l, 1)); M.setPosition(x, z, 0); o.mesh.setMatrixAt(o.n, M); o.mesh.setColorAt(o.n, C.setRGB(value, value, value)); o.n++; }
  }
  flush() { for (const o of this.sheets) if (o) this.print(o); }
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
      vertexShader: 'varying float u; void main(){ u=position.x; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: `varying float u; void main(){ gl_FragColor=vec4(vec3(clamp(.5+(${(this.width / 2).toFixed(3)}-abs(u)*${(this.width + 1).toFixed(3)}),0.,1.)),1.); }` })); this.paint.reach = 8;
  }
  put([a, b, c, d]) { const l = Math.hypot(c - a, d - b); this.paint.add((a + c) / 2, (b + d) / 2, this.width + 1, l + .12, Math.atan2(c - a, d - b), 1); }
  add(a, b, c, d) { // straight runs join into one long piece, so the list stays short
    this.put([a, b, c, d]); const o = this.list.at(-1); if (o && Math.hypot(o[2] - a, o[3] - b) < .01) { const L = Math.hypot(o[2] - o[0], o[3] - o[1]), l = Math.hypot(c - a, d - b); if (L < .4 || Math.abs((o[2] - o[0]) * (d - b) - (o[3] - o[1]) * (c - a)) < L * l * .012) { if (Math.hypot(c - o[0], d - o[1]) < 9) { o[2] = c; o[3] = d; return; } } } this.list.push([a, b, c, d]); if (this.list.length > 20000) this.list.shift();
  }
  redraw() { this.paint.clear(); for (const o of this.list) this.put(o); this.paint.flush(); }
}
const M = new THREE.Matrix4(), S = new THREE.Vector3(), C = new THREE.Color(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Euler();

function groundMaterial(tracks, lanes, p) {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = s => {
    s.uniforms.uTracks = { value: tracks }; s.uniforms.uLanes = { value: lanes }; s.uniforms.uAt = { value: new THREE.Vector2(p.x - HALF, p.z - HALF) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mat; attribute float pave; varying float vPave; varying vec4 vMat; varying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat=mat; vPave=pave; vW=position; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPave; varying vec4 vMat; varying vec3 vW; varying vec3 vWN; uniform sampler2D uTracks, uLanes; uniform vec2 uAt; ${NOISE}`)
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
      col=mix(col,mix(vec3(.052,.054,.066),vec3(.085,.087,.10),n3*.6+n1*.4),max(smoothstep(.8,.9,vPave), smoothstep(.485,.515,texture2D(uLanes,(p-uAt)/${PLOT}.).r)*smoothstep(.3,.4,vPave)));
      float tr=texture2D(uTracks,(p-uAt)/${PLOT}.).r; col*=1.-tr*mix(.5,.22,g);
      diffuseColor.rgb=col;`);
  };
  return m;
}

const FAR = 85; // meters from the camera where the ground and trees switch to their simple versions
export class GroundView {
  constructor(scene, t, tracks, lanes) {
    this.scene = scene; this.t = t; this.tracks = tracks; this.lanes = lanes; this.chunks = new Array(CHUNKS * CHUNKS).fill(null); this.queue = new Set(); this.tuft = tuftGeometry(); this.tmat = tuftMaterial();
    const idx = [], far = [], at = (x, z) => z * (V + 1) + x;
    for (let z = 0; z < V; z++) for (let x = 0; x < V; x++) { const a = at(x, z), b = a + 1, c = a + V + 1, d = c + 1; (x + z) & 1 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); }
    // The far version uses a sixth of the triangles but keeps every point on its border, so no cracks show between near and far.
    const K = 4; for (let z = 0; z < V; z += K) for (let x = 0; x < V; x += K) { const mid = at(x + K / 2, z + K / 2), ring = []; for (let i = 0; i < K; i += x ? K : 1) ring.push(at(x, z + i)); for (let i = 0; i < K; i += z + K < V ? K : 1) ring.push(at(x + i, z + K)); for (let i = 0; i < K; i += x + K < V ? K : 1) ring.push(at(x + K, z + K - i)); for (let i = 0; i < K; i += z ? K : 1) ring.push(at(x + K - i, z)); ring.forEach((a, i) => far.push(mid, a, ring[(i + 1) % ring.length])); }
    this.near = new THREE.Uint16BufferAttribute(idx, 1); this.far = new THREE.Uint16BufferAttribute(far, 1); this.sync();
  }
  // Add or remove ground so it matches the plots we own.
  sync() {
    const C = PN / V, nv = (V + 1) ** 2;
    for (const p of PLOTS) { const own = this.t.owned[p.k], first = (p.b * C) * CHUNKS + p.a * C; if (own === !!this.chunks[first]) continue; const mat = own && groundMaterial(this.tracks.texture(p.k), this.lanes.paint.texture(p.k), p);
      for (let cz = p.b * C; cz < (p.b + 1) * C; cz++) for (let cx = p.a * C; cx < (p.a + 1) * C; cx++) { const q = cz * CHUNKS + cx;
        if (!own) { const c = this.chunks[q]; this.chunks[q] = null; this.scene.remove(c.mesh, c.tufts); c.mesh.geometry.dispose(); c.tufts.dispose(); continue; }
        const g = new THREE.BufferGeometry(); g.setIndex(this.near); for (const [name, n] of [['position', 3], ['normal', 3], ['pave', 1], ['mat', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(nv * n), n).setUsage(THREE.DynamicDrawUsage));
        const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = mesh.castShadow = true; this.scene.add(mesh);
        const count = 330, tufts = new THREE.InstancedMesh(this.tuft, this.tmat, count); tufts.receiveShadow = true; this.scene.add(tufts);
        const spots = []; for (let i = 0; i < count; i++) spots.push((cx + Math.random()) * V * CELL - HALF, (cz + Math.random()) * V * CELL - HALF, Math.random() * 6.3, 0.75 + Math.random() * 0.6);
        this.chunks[q] = { mesh, tufts, spots, cx, cz, mx: (cx + .5) * V * CELL - HALF, mz: (cz + .5) * V * CELL - HALF }; this.queue.add(q); } }
  }
  build(c) {
    const { h, rock, grass, loose, pack, pave, land } = this.t, g = c.mesh.geometry, p = g.attributes.position.array, n = g.attributes.normal.array, m = g.attributes.mat.array, pv = g.attributes.pave.array;
    let lo = 1e9, hi = -1e9;
    for (let z = 0, k = 0; z <= V; z++) for (let x = 0; x <= V; x++, k++) {
      const gx = c.cx * V + x, gz = c.cz * V + z, i = gz * N + gx, y = h[i];
      p[k * 3] = gx * CELL - HALF; p[k * 3 + 1] = y; p[k * 3 + 2] = gz * CELL - HALF;
      const l = h[gx > 0 && land[i - 1] ? i - 1 : i], r = h[gx < N - 1 && land[i + 1] ? i + 1 : i], u = h[gz > 0 && land[i - N] ? i - N : i], d = h[gz < N - 1 && land[i + N] ? i + N : i];
      const nx = l - r, nz = u - d, ny = 2 * CELL, L = 1 / Math.hypot(nx, ny, nz);
      n[k * 3] = nx * L; n[k * 3 + 1] = ny * L; n[k * 3 + 2] = nz * L;
      pv[k] = this.t.rubble(i) ? -1 : pave[i]; m[k * 4] = grass[i]; m[k * 4 + 1] = loose[i]; m[k * 4 + 2] = pack[i]; m[k * 4 + 3] = y - rock[i] < 0.06 ? 1 : 0;
      if (y < lo) lo = y; if (y > hi) hi = y;
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.mat.needsUpdate = g.attributes.pave.needsUpdate = true;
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
  update(cam) {
    const d = this.t.dirty;
    for (let i = 0; i < d.length; i++) if (d[i]) { d[i] = 0;
      const tx = i % TILES, tz = i / TILES | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = tx + a, z = tz + b; if (x >= 0 && z >= 0 && x < TILES && z < TILES && (x >> 1 === tx >> 1 || x >> 1 === (tx + a) >> 1)) this.queue.add((z >> 1) * CHUNKS + (x >> 1)); }
    }
    for (const q of this.queue) if (this.chunks[q]) this.build(this.chunks[q]);
    this.queue.clear();
    for (const c of this.chunks) { if (!c) continue; const d = Math.hypot(c.mx - cam.x, c.mz - cam.z), want = d < FAR ? this.near : this.far; c.tufts.visible = d < 52; if (c.mesh.geometry.index !== want) c.mesh.geometry.setIndex(want); }
  }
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
    s.uniforms.uWind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tip; uniform float uWind; varying float vTip; varying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTip=tip; vP=(instanceMatrix*vec4(position,1.)).xz; transformed.x+=tip*.06*sin(uWind*1.7+vP.x*.4+vP.y*.3);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vTip; varying vec2 vP; ${NOISE}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb=grassColor(vP)*(1.+vTip*.45);')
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
    this.clouds = []; const cm = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa9bd', emissiveIntensity: .55, flatShading: true }), ball = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 13; i++) { const c = new THREE.Group(); for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(ball, cm), r = 7 - Math.abs(k - 2) * 1.8 + Math.random() * 2; b.scale.set(r * 1.3, r * .7, r); b.position.set((k - 2) * 7, 0, (Math.random() - .5) * 6); c.add(b); } c.userData = { a: i / 13 * 6.283 + Math.random() * .3, r: 125 + Math.random() * 120, y: -48 + Math.random() * 60 }; scene.add(c); this.clouds.push(c); }
    this.shape(); this.drift(0);
  }
  // Cut sides go wherever our land meets the sky.
  shape() {
    const pts = [], idx = []; this.tiles = new Set(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const own = (a, b) => a >= 0 && b >= 0 && a < 2 && b < 2 && this.t.owned[b * 2 + a];
    for (const p of PLOTS) { const mine = this.under[p.k].visible = this.t.owned[p.k]; if (!mine) continue; const X = p.a * PN, Z = p.b * PN; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
      for (const [a, b, at] of [[0, -1, k => [X + k, Z]], [1, 0, k => [X + PN, Z + k]], [0, 1, k => [X + PN - k, Z + PN]], [-1, 0, k => [X, Z + PN - k]]]) { if (own(p.a + a, p.b + b)) continue;
        for (let k = 0; k <= PN; k++) { const [x, z] = at(k), n = pts.length; pts.push([x, z, a, b]); if (k) idx.push(n * 2 - 2, n * 2, n * 2 - 1, n * 2, n * 2 + 1, n * 2 - 1); this.tiles.add(Math.min(z / TILE | 0, (p.b + 1) * PN / TILE - 1) * TILES + Math.min(x / TILE | 0, (p.a + 1) * PN / TILE - 1)); } } }
    this.pts = pts; const n = pts.length, p = new Float32Array(n * 6), nn = new Float32Array(n * 6), g = this.g; g.dispose(); pts.forEach(([x, z, a, b], k) => { for (let j = 0; j < 2; j++) { const q = (k * 2 + j) * 3; p[q] = x * CELL - HALF; p[q + 1] = -8; p[q + 2] = z * CELL - HALF; nn[q] = a; nn[q + 2] = b; } });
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
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d;
      void main(){ float y=normalize(d).y; vec3 c=mix(vec3(.80,.80,.70),vec3(.16,.42,.70),pow(max(y,0.),.5)); c=mix(c,vec3(.36,.58,.72),smoothstep(0.,-.55,y)); gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), m); s.frustumCulled = false; s.renderOrder = -1; scene.add(s); return s;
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
  refresh() { let n = 0; this.tiles.clear(); const s0 = this.list.length; this.list = this.list.filter(([x, z, a]) => !this.gone(x, z, Math.sin(a), Math.cos(a))); if (this.list.length < s0) this.cut = (this.cut || 0) + s0 - this.list.length; for (const [x, z, a, w] of this.list) { this.tiles.add(Math.min((z + HALF) / CELL / TILE | 0, TILES - 1) * TILES + Math.min((x + HALF) / CELL / TILE | 0, TILES - 1)); if (this.buried(x, z)) continue; const s = Math.sin(a), c = Math.cos(a), f = this.t.height(x + s * .7, z + c * .7), b = this.t.height(x - s * .7, z - c * .7);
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
const TREES = 900, ROCKS = 200; export { TREES, ROCKS };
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
    const pine = pineGeometry(); this.pine = [new THREE.InstancedMesh(pine, seeThrough(toon.clone(), 'leaf'), TREES), new THREE.InstancedMesh(pine, seeThrough(outline(.035), 'leafink'), TREES)];
    const f = new Builder(); f.cyl(.14, .22, 1.6, 4, 0, .7, 0, '#7a4526'); for (const [r, h, y, c] of [[1.55, 2.9, 2.6, '#1c5c33'], [1.15, 2.7, 4.1, '#287a3f'], [.7, 2.2, 5.8, '#3d9a4c']]) f.cone(r, h, 6, 0, y, 0, c);
    this.farPine = new THREE.InstancedMesh(f.geometry(), toon, TREES); this.farPine.frustumCulled = false; scene.add(this.farPine); this.tm = new Float32Array(TREES * 16); this.rm = new Float32Array(ROCKS * 16); this.eye = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3();
    const b = new Builder(); b.boulder(1, '#8d8a84', '#5f8a3a'); const rg = b.geometry();
    this.rock = [new THREE.InstancedMesh(rg, toon, ROCKS), new THREE.InstancedMesh(rg, outline(.04), ROCKS)];
    const cb = new Builder(); cb.boulder(1, '#8f8b84', '#a8a49c'); const cg = cb.geometry(); this.chips = [new THREE.InstancedMesh(cg, toon, ROCKS), new THREE.InstancedMesh(cg, outline(.05), ROCKS)]; this.chips[0].castShadow = this.chips[0].receiveShadow = true; // fresh pieces have no grass on them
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
    const p = PLOTS[k], [want, wood, stones] = [0, [130, .5, 30], [270, .3, 18], [60, .5, 34]][k], old = this.trees.length, near = (x, z) => this.trees.some(o => Math.hypot(o.x - x, o.z - z) < 2.1), spot = e => { const [x, z] = [p.x + (Math.random() - .5) * (PLOT - 1), p.z + (Math.random() - .5) * (PLOT - 1)]; return this.t.inside(x, z, e) && Math.abs(z - ledgeZ(x)) > 4 ? [x, z] : null; };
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
    let ch = false;
    for (let i = 0; i < this.trees.length; i++) { const o = this.trees[i];
      if (o.down) { const p = this.restPitch(o); if (Math.abs(p - o.pitch) > .01) { o.pitch += (p - o.pitch) * Math.min(1, dt * 6); this.placeTree(i); ch = true; } continue; }
      if (!o.vel) { const h = this.t.height(o.x, o.z); if (Math.abs(h - o.y0) > 1) { const e = 1; o.dir = Math.atan2(this.t.height(o.x - e, o.z) - this.t.height(o.x + e, o.z), this.t.height(o.x, o.z - e) - this.t.height(o.x, o.z + e)); o.vel = .15; } }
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
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 600 } },
      vertexShader: 'attribute vec2 a; varying float o; uniform float k; void main(){ o=a.y; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(220.,a.x*k/-m.z); }',
      fragmentShader: 'varying float o; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(.72,.50,.34,o*smoothstep(1.,.35,d)); }' })); this.dust.frustumCulled = false; scene.add(this.dust);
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
