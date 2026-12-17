import * as THREE from './vendor/three.module.js';
import { Terrain, PLOTS } from './terrain.js';
import { Mine, Ring, Refinery, ORES } from './mine.js';
import { GroundView, Tracks, Lanes, Things, Bits, Island, Guide, Stripes, lumberYard, sky, sight } from './world.js';
import { makeDozer, makeBike, makeGrader, makePaver, makeTruck, makeLog, makeExcavator, makeHauler } from './machines.js';
import { Dozer, Bike, Grader, Paver, Truck, Excavator, Hauler, STOPS, LINES } from './vehicles.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import * as Save from './save.js';
import { SHOP, has, blank, state, buy, fit } from './shop.js';
const $ = id => document.getElementById(id), canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const maxDpr = Math.min(devicePixelRatio || 1, 1.6); let dpr = maxDpr;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, .2, 900);
const sun = new THREE.DirectionalLight('#ffe2b4', 3.6), DIR = new THREE.Vector3(-.62, .62, .38).normalize(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .09;
scene.add(sun, sun.target, new THREE.HemisphereLight('#a9cbe8', '#5b4a35', 1.35));

const t = new Terrain(), tracks = new Tracks(renderer, 2048), dome = sky(scene); const island = new Island(scene, t), guide = new Guide(scene), stripes = new Stripes(scene, t); lumberYard(scene, t);
const lanes = new Lanes(renderer), mine = new Mine(scene, t), ring = new Ring(scene), refinery = new Refinery(scene, t);
const ground = new GroundView(scene, t, tracks, lanes), things = new Things(scene, t), bits = new Bits(scene);
const add = m => { scene.add(m.root); return m; }, kit = [t, things, tracks, bits];
const dozer = new Dozer(add(makeDozer()), ...kit), grader = new Grader(add(makeGrader()), ...kit), paver = new Paver(add(makePaver()), ...kit), truck = new Truck(add(makeTruck()), ...kit), excavator = new Excavator(add(makeExcavator()), ...kit), hauler = new Hauler(add(makeHauler()), ...kit), bike = new Bike(add(makeBike()), ...kit), input = new Input(canvas), sound = new Sound();
// The drawing side catches up with whichever plots we own.
const grown = things.grown = () => { tracks.sync(t.owned); lanes.paint.sync(t.owned); ground.sync(); island.shape(); };
things.lanes = paver.lanes = lanes; things.mine = excavator.mine = mine; excavator.hauler = hauler; excavator.refinery = hauler.refinery = refinery;
const ms = { dozer, grader, paver, truck, excavator, hauler, bike }, heavy = []; bike.solids = heavy; paver.stripes = stripes;
const flying = makeLog(); flying.visible = false; scene.add(flying); const stats = { felled: 0, dug: 0, graded: 0, sold: 0, money: 0, paved: 0, ...blank() }; const mine$ = k => has(stats, k);
let digHeld = false, mode = 'dozer', yaw = 0, tilt = 0, zoom = 1, idle = 9, shake = 0, paused = false, sinceSave = 0, needSave = false, toastT = 0;
const eye = new THREE.Vector3(), look = new THREE.Vector3(); let camH = 0, first = true, tour = null;

function toast(s, secs = 2.2) { $('toast').textContent = s; $('toast').classList.add('show'); toastT = secs; }
const told = new Set(), tell = (k, s, secs = 3.2) => { if (!told.has(k)) { told.add(k); toast(s, secs); } };
const HELLO = { dozer: 'Bulldozer: clears trees, digs, and moves dirt', grader: 'Grader: makes a road flat and firm', paver: 'Paver: lays asphalt where the grader has been', truck: 'Log truck: picks up fallen trees and sells them', excavator: 'Excavator: the yellow pad moves the arm. Dig inside the ring.', hauler: 'Dump truck: park it next to the excavator and fill it up', bike: 'Dirt bike: pull back for a wheelie, push forward to tuck and go faster' };
const press = (id, on) => $(id).setAttribute('aria-pressed', on);
function showUi() {
  const l = $('lever'); l.style.setProperty('--at', dozer.stop); l.setAttribute('aria-valuenow', dozer.stop); l.setAttribute('aria-valuetext', STOPS[dozer.stop].name); [...l.querySelectorAll('span')].forEach((e, i) => e.classList.toggle('at', i === dozer.stop));
  document.querySelectorAll('[data-line]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.line === grader.mode)); press('blade', grader.down); $('blade').textContent = grader.down ? 'Blade is down' : 'Blade is up'; press('ramp', !!dozer.ramp); press('tow', !!dozer.tow); press('pave', paver.on); document.querySelectorAll('[data-tool]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.tool === excavator.tool); b.classList.toggle('locked', !tooled(b.dataset.tool)); }); $('pave').textContent = paver.on ? 'Laying asphalt' : 'Lay asphalt';
}
// Machines you have not bought yet are not in the world at all.
function fleet() { heavy.length = 0; for (const k in ms) if (k !== 'bike') { ms[k].model.root.visible = mine$(k); if (mine$(k)) heavy.push(ms[k]); } for (const b of document.querySelectorAll('[data-go]')) b.classList.toggle('locked', !mine$(b.dataset.go)); }
function setMode(m) { if (!mine$(m)) return openShop(m); mode = m; document.body.dataset.mode = m; for (const b of document.querySelectorAll('[data-go]')) b.setAttribute('aria-pressed', b.dataset.go === m); document.querySelector(`[data-go=${m}]`).scrollIntoView({ block: 'nearest', inline: 'nearest' }); input.release(); yaw = 0; showUi(); tell(m, HELLO[m], 3.5); }
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.go))); const order = Object.keys(ms); input.onSwitch = () => { const o = order.filter(mine$); setMode(o[(o.indexOf(mode) + 1) % o.length]); };
input.onStop = i => { if (i === dozer.stop) return; dozer.stop = i; showUi(); tell('stop' + i, `${STOPS[i].name}: ${STOPS[i].tip}`); };
input.onStep = d => { if (mode === 'dozer') input.onStop(Math.max(0, Math.min(4, dozer.stop + d))); else if (mode === 'grader') setBlade(d > 0); }; input.onPick = i => { if (mode === 'dozer') input.onStop(i); else if (mode === 'grader' && i < 4) setLine(i); else if (mode === 'excavator' && i < 3) setTool(['bucket', 'hammer', 'claw'][i]); };
function setLine(i) { grader.setMode(i); grader.down = true; showUi(); toast(`${LINES[i].name}: ${LINES[i].tip}`, 3.2); } function setBlade(d) { grader.down = d; showUi(); }
document.querySelectorAll('[data-line]').forEach(b => b.addEventListener('click', () => setLine(+b.dataset.line))); $('blade').onclick = () => setBlade(!grader.down); $('pave').onclick = () => { paver.on = !paver.on; showUi(); };
function load() {
  if (truck.fly) return; if (truck.atYard() && truck.logs) { const n = truck.logs, pay = n * 40; truck.logs = 0; stats.sold += n; stats.money += pay; toast(`Sold ${n} ${n === 1 ? 'log' : 'logs'} for $${pay}`, 3); sound.ding(); needSave = true; truck.pose(); return; }
  if (truck.logs >= truck.max) return toast('The truck is full. Take it to the lumber yard.'); if (!truck.grab()) toast(truck.atYard() ? 'No logs to sell yet' : 'Park next to a fallen tree first'); else needSave = true;
}
$('ramp').onclick = () => { dozer.setRamp(!dozer.ramp); showUi(); if (dozer.ramp) toast('Use Dig. The blade cuts high spots and fills low ones to match the blue line', 3.5); };
$('tow').onclick = () => { if (dozer.tow) { dozer.tow = null; showUi(); return; } const m = dozer.hook(heavy); if (m) { dozer.stop = 0; toast('Hooked up. Drive away to pull it out.', 3); } else toast('Back up to a stuck machine first', 3); showUi(); };
function paid(m) { // minerals just went into the refinery
  if (!m.sold) return; const list = m.sold; m.sold = null; if (!list.length) return toast('The refinery took the dirt. It only pays for minerals and stone.', 3.5); const pay = list.reduce((a, k) => a + ORES[k].price, 0), n = ORES.map((o, i) => [list.filter(k => k === i).length, o.name]).filter(a => a[0]); stats.money += pay; stats.minerals += list.length; needSave = true; sound.ding(); toast(`Sold ${n.map(a => `${a[0]} ${a[1]}`).join(', ')} for $${pay}`, 4); }
const tooled = k => k === 'bucket' || mine$(k); // the plain bucket comes with the machine; the shop item called bucket is the bigger one
function setTool(k) { if (!tooled(k)) return openShop(k); if (excavator.tool === k) return; if (!excavator.setTool(k)) return toast(excavator.held ? 'Drop what you are holding first' : 'One moment', 2); needSave = true; showUi(); toast({ bucket: 'Bucket: digs dirt and rubble', hammer: 'Jackhammer: hold the button to keep breaking rock', claw: 'Claw: grabs rock pieces for the dump truck' }[k], 3); }
document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
const NOTES = { rock: () => mine$('hammer') ? 'Solid rock. Break it with the jackhammer.' : 'Solid rock. The shop has a jackhammer that can break it.', soft: 'This is dirt. Use the jackhammer on gray rock.', deep: 'That is as deep as the rock goes', heavy: 'Too big for the claw. Split it with the jackhammer.', nothing: 'No rock pieces here. Move the ring over some.', 'bed full': 'The dump truck is full' };
function dump() { const r = hauler.act(); if (r === 'empty') toast('The truck is empty. Fill it with the excavator.', 3); else if (r === 'ore') toast('Take the minerals to the refinery to sell them', 3); needSave = true; }
$('dig').addEventListener('pointerdown', e => { e.preventDefault(); digHeld = true; excavator.act(); }); for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { digHeld = false; }); $('tipBtn').onclick = dump; $('load').onclick = load; input.onAct = () => { if (mode === 'grader') setBlade(!grader.down); else if (mode === 'paver') $('pave').click(); else if (mode === 'truck') load(); else if (mode === 'excavator') excavator.act(); else if (mode === 'hauler') dump(); };
const GOALS = [['Knock down 3 trees with the bulldozer', () => stats.felled, 3], ['Tap Ramp Line and dig a road down the orange part of the ledge', () => dozer.moved + stats.dug, 60], ['Pick up fallen trees with the log truck and sell 6 logs', () => stats.sold, 6], ['Buy the grader in the shop', () => stats.has_grader, 1], ['Make the road flat with the grader', () => stats.graded, 150], ['Sell more logs and buy an upgrade', () => SHOP.filter(o => o.kind === 'Upgrade' && mine$(o.id)).length, 1], ['Save up for the paver', () => mine$('paver') ? 480 : Math.min(479, stats.money), 480], ['Pave the road', () => stats.paved, 120], ['Save up for the excavator', () => mine$('excavator') ? 800 : Math.min(799, stats.money), 800], ['Dig around a shiny rock and sell 5 minerals at the refinery', () => stats.minerals, 5], ['Save up for the jackhammer', () => mine$('hammer') ? 700 : Math.min(699, stats.money), 700], ['Break into the gray rock cliff', () => stats.broken, 1], ['Save up for new land', () => t.owned.filter(Boolean).length > 1 ? 900 : Math.min(899, stats.money), 900], ['Own all the land', () => t.owned.filter(Boolean).length, 4]];
let hud = ''; function showHud() {
  const g = GOALS.find(([, v, n]) => v() < n), s = `${stats.money}|${g ? g[0] + Math.floor(g[1]()) : ''}|${Math.round(dozer.load / dozer.cap * 100)}|${truck.logs}|${excavator.held ? 1 : 0}${excavator.tool}|${Math.round(hauler.dirt)}|${hauler.ore.length}|${refinery.at(hauler.x, hauler.z)}|${truck.atYard()}|${!!dozer.tow}|${!dozer.tow && !!dozer.reach(heavy)}`; if (s === hud) return; hud = s;
  $('money').textContent = '$' + stats.money; $('shopBtn').classList.toggle('ready', SHOP.some(o => state(stats, o) === 'buy')); $('goal').hidden = !g; if (g) { $('goalText').textContent = g[0]; $('goalBar').style.width = Math.min(100, g[1]() / g[2] * 100) + '%'; } $('drop').style.setProperty('--fill', dozer.load / dozer.cap * 100 + '%'); $('tow').textContent = dozer.tow ? 'Let go' : 'Tow'; press('tow', !!dozer.tow); $('tow').classList.toggle('ready', !dozer.tow && !!dozer.reach(heavy));
  $('logs').textContent = `${truck.logs} of ${truck.max} logs`; $('dig').textContent = excavator.held ? 'Drop' : { bucket: 'Dig', hammer: 'Break', claw: 'Grab' }[excavator.tool]; $('tipText').textContent = refinery.at(hauler.x, hauler.z) && hauler.ore.length ? 'Sell minerals' : 'Dump'; $('cargo').textContent = hauler.dirt || hauler.ore.length ? `${Math.round(hauler.dirt / hauler.cap * 100)}% full${hauler.ore.length ? `, ${hauler.ore.length} mineral${hauler.ore.length > 1 ? 's' : ''}` : ''}` : 'Empty'; $('loadText').textContent = truck.atYard() && truck.logs ? 'Sell logs' : 'Pick up log';
}

function camera(dt) {
  const o = input.orbit, v = ms[mode]; yaw -= o.dx * .006; tilt = Math.max(-.35, Math.min(.75, tilt + o.dy * .004)); zoom = Math.max(.55, Math.min(2.4, zoom * o.zoom)); if (o.dx || o.dy || o.held) idle = 0; else idle += dt; o.dx = o.dy = 0; o.zoom = 1;
  if (idle > 2.5 && Math.abs(v.speed) > 1) { yaw *= Math.exp(-1.6 * dt); tilt *= Math.exp(-1.2 * dt); }
  let dh = v.heading - camH; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); camH = first ? v.heading : camH + dh * (1 - Math.exp(-(mode === 'bike' ? 4.2 : 2.6) * dt));
  const big = mode !== 'bike', dist = (big ? ({ dozer: 10.5, grader: 12, paver: 10.5, truck: 13, excavator: 13.5, hauler: 13 })[mode] + Math.abs(v.speed) * .15 : 5.6 + Math.abs(v.speed) * .09) * zoom, a = camH + yaw, el = (mode === 'excavator' ? .72 : big ? .5 : .3) + tilt, s = Math.sin(a), c = Math.cos(a);
  P.set(v.x - s * dist * Math.cos(el), v.y + 1.2 + dist * Math.sin(el), v.z - c * dist * Math.cos(el)); const floor = t.inside(P.x, P.z, -1) ? t.height(P.x, P.z) + .9 : -30; if (P.y < floor) P.y = floor;
  L.set(v.x + Math.sin(v.heading) * (big ? 2 : 1), v.y + (big ? 1.1 : 1.2), v.z + Math.cos(v.heading) * (big ? 2 : 1));
  if (tour) { tour.left -= dt; const [x, z] = tour.at, [X, Z] = [v.x + (x - v.x) * .35, v.z + (z - v.z) * .35]; P.set(X, 46, Z); L.set(x, 0, z); if (tour.left <= 0) tour = null; } // a look at land you just bought
  const soft = tour ? .22 : 1, k = first ? 1 : 1 - Math.exp(-9 * soft * dt), k2 = first ? 1 : 1 - Math.exp(-12 * soft * dt); eye.lerp(P, k); look.lerp(L, k2); first = false; shake *= Math.exp(-7 * dt);
  cam.position.copy(eye); cam.position.y += (Math.random() - .5) * shake * .25; cam.lookAt(look); sight.uEye.value.copy(cam.position); sight.uAim.value.copy(look); dome.position.copy(eye);
  const q = 68 / 2048, x = Math.round(v.x / q) * q, z = Math.round(v.z / q) * q; sun.target.position.set(x, v.y, z); sun.position.copy(sun.target.position).addScaledVector(DIR, 80);
}
const P = new THREE.Vector3(), L = new THREE.Vector3(), REST = { x: 0, y: 0, gas: 0, brake: 0 };
const STEP = 1 / 60; let beat = 0, acc = 0, inp = REST;
function tick() {
  inp = input.read(STEP, mode); excavator.again = mode === 'excavator' && (digHeld || !!inp.act); t.clearWall(); const me = ms[mode], felled = things.trees.reduce((n, o) => n + (o.vel || o.down ? 1 : 0), 0);
  me.step(STEP, inp); for (const k in ms) if (ms[k] !== me && mine$(k)) ms[k].idle(STEP);
  if (me !== bike) for (const o of heavy) { if (o === me || dozer.tow?.m === o || dozer.tow?.m === me) continue; const dx = me.x - o.x, dz = me.z - o.z, d = Math.hypot(dx, dz) || 1, need = me.r + o.r; if (d < need && Math.abs(me.y - o.y) < 3) { const k = (need - d) / d * .5; [me.x, me.z] = t.hold(me.x + dx * k, me.z + dz * k, 2.4); me.speed *= .9; } }
  for (const o of heavy) if (o.jolt) { if (o === me) { shake = .7 * o.jolt; sound.thump(.5 * o.jolt); } o.jolt = 0; }
  if (bike.wheelDone > 1 && mode === 'bike') toast(`${bike.wheelDone.toFixed(1)} second wheelie!`);
  if (bike.landed > .45 && mode === 'bike') { toast(`${bike.landed.toFixed(1)} seconds of air!`); shake = .5; sound.thump(.35); }
  stats.felled += Math.max(0, things.trees.reduce((n, o) => n + (o.vel || o.down ? 1 : 0), 0) - felled); stats.dug += dozer.moved; dozer.moved = 0; stats.graded += grader.graded; grader.graded = 0; stats.paved += paver.laid; paver.laid = 0;
  if (mode === 'dozer' && dozer.full && dozer.stop > 1) tell('full', 'The blade is full. Hold Drop Dirt where you want a pile.', 5); else if (mode === 'dozer' && dozer.brink) tell('brink', 'You are at the edge. Back up and take another pass, or try Ramp Line.', 4); else if (mode === 'grader' && grader.low > .5) tell('low', 'This spot is too low. Drop some dirt here with the bulldozer.', 5); else if (mode === 'grader' && grader.high > .5) tell('high', 'This is a tall spot. Go over it again to bring it down.', 5); else if (mode === 'paver' && paver.rough > .6) { if (toastT <= 0) toast(paver.bump ? 'This bump is too big to press flat. Run the grader over it.' : 'Asphalt needs graded ground. Run the grader here first.', 3); } else if (mode === 'truck' && truck.climbing) { if (toastT <= 0) toast('Too steep for the truck. Back up, or tow it with the bulldozer.', 3); }
  if (me.stuck > .3 && inp.y && toastT <= 0) toast(me.why === 'hit' ? 'A tree or rock is in the way. The bulldozer can push it.' : 'Too steep to climb here', 2.5);
  if (truck.fly) { const f = truck.fly, k = Math.max(0, Math.min(1, (f.k - .3) / .7)), q = k * k * (3 - 2 * k), m = truck.slot(truck.logs); P.setFromMatrixPosition(m); flying.visible = true; flying.position.set(f.x + (P.x - f.x) * q, f.y + (P.y - f.y) * q + Math.sin(q * Math.PI) * 2.6, f.z + (P.z - f.z) * q); let d = truck.heading - f.dir; d = Math.atan2(Math.sin(d), Math.cos(d)); flying.rotation.set(0, f.dir + d * q, 0); } else flying.visible = false;
  paid(excavator); paid(hauler); if (excavator.note) { const n = excavator.note; excavator.note = null; needSave = true; if (n === 'broke') { stats.broken++; tell('broke', 'Rock is now rubble. Dig it out, or push it away with the bulldozer.', 4.5); } else if (n === 'split') tell('split', 'The boulder split. The claw can pick up the pieces.', 4); else if (n === 'ore') { const k = Math.max(...excavator.ore.filter(i => i < 3), -1); toast(k < 0 ? 'Got a stone! The refinery buys those.' : `You found ${ORES[k].name}!`, 3); if (k >= 0) sound.ding(); } else toast(typeof NOTES[n] === 'function' ? NOTES[n]() : NOTES[n], 3); } if (++beat % 6 === 0) mine.settle();
  t.slump(2); things.update(STEP, o => { const d = Math.hypot(o.x - cam.position.x, o.z - cam.position.z); if (d < 45) { shake = Math.max(shake, .8 - d / 60); sound.thump(.6); } for (let i = 0; i < 12; i++) { const l = Math.random() * 6 * o.s, x = o.x + Math.sin(o.dir) * l, z = o.z + Math.cos(o.dir) * l; bits.puff(x, t.height(x, z) + .3, z, 1.6, .25); } });
  bits.update(STEP, t); island.drift(STEP); if (t.changed) { t.changed = false; needSave = true; }
}
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 68 : 52; cam.updateProjectionMatrix(); bits.dust.material.uniforms.k.value = h * dpr; }
addEventListener('resize', () => { size(); if (paused) draw(0); });
const cable = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1, 6), new THREE.MeshBasicMaterial({ color: '#16151c' })); cable.visible = false; scene.add(cable); const UP = new THREE.Vector3(0, 1, 0);
function rope() { const w = dozer.tow; cable.visible = !!w; if (!w) return; const [hx, hz] = dozer.hitch(), [ax, az] = dozer.ends(w.m).find(q => q[2] === w.e); P.set(hx, dozer.y + .8, hz); L.set(ax, t.height(ax, az) + .8, az); cable.position.copy(P).add(L).multiplyScalar(.5); L.sub(P); cable.scale.y = L.length(); cable.quaternion.setFromUnitVectors(UP, L.normalize()); }
let last = 0, slow = 0, frames = 0, frameMs = 16;
function aimAt() { if (mode !== 'excavator') return null; const [x, z] = excavator.target(); return hauler.covers(x, z) ? [x, z, hauler.y + 2.7] : [x, z]; }
function draw(dt) { tracks.flush(); lanes.paint.flush(); island.update(); stripes.update(); ground.update(cam.position); if (mode === 'dozer') guide.show(dozer, dozer.line()); else guide.show(grader, mode === 'grader' && grader.down ? grader.line() : null); ring.show(t, aimAt(), excavator.ring, excavator.job ? '#ffffff' : excavator.held ? (hauler.covers(...excavator.target()) || refinery.at(...excavator.target()) ? '#7dff9a' : '#ffffff') : excavator.tool === 'hammer' ? (t.hard(...excavator.target(), 1.4) > 3 ? '#ffd23d' : '#73f0ff') : excavator.tool === 'claw' ? (excavator.pieces(...excavator.target()).length ? '#ffd23d' : '#73f0ff') : mine.within(...excavator.target(), excavator.bite + .15, t.height(...excavator.target()) - excavator.deep - .3).length ? '#ffd23d' : '#73f0ff'); rope(); showHud(); camera(dt); things.arrange(cam); mine.look(cam); sound.update(mode, mode === 'bike' ? dozer : ms[mode], bike, inp); renderer.render(scene, cam); }
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (paused || document.hidden) return; const dt = Math.min(raw, .1); acc += dt; let n = 0; while (acc >= STEP && n++ < 4) { tick(); acc -= STEP; } if (n >= 4) acc = 0; draw(dt);
  if (raw < .2) { frameMs += (raw * 1000 - frameMs) * .04; if (++frames > 150) { frames = 0; if (frameMs > 21 && dpr > .85) { dpr = Math.max(.85, dpr - .2); size(); } } }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('show'); sinceSave += dt; if (needSave && sinceSave > 10) save();
}
const TEST = new URLSearchParams(location.search).has('test'); let saving = null, canSave = !TEST; // ?test plays on a copy and never saves
function save() { if (!canSave) return Promise.resolve(); sinceSave = 0; needSave = false; return saving = Save.put('map', Save.pack(t, things, ms, stripes, stats)).catch(e => { needSave = true; toast('Could not save on this device', 4); console.error(e); }); }
addEventListener('visibilitychange', () => { if (document.hidden) { save(); input.release(); sound.ctx?.suspend(); } else if (sound.on) sound.ctx?.resume(); }); addEventListener('pagehide', save);

const menu = $('menu'); $('open').onclick = () => { paused = true; input.release(); sound.ctx?.suspend(); menu.showModal(); }; menu.addEventListener('close', () => { paused = false; $('sure').hidden = true; if (sound.on) sound.ctx?.resume(); }); $('resume').onclick = () => menu.close();
$('soundBtn').onclick = async () => { await sound.set(!sound.on); $('soundBtn').setAttribute('aria-pressed', sound.on); $('soundBtn').textContent = sound.on ? 'Sound is on' : 'Sound is off'; };
function park(list) { // park these on clear, fairly level ground near the machine you are driving
  const a = ms[mode], put = [a, ...Object.keys(ms).filter(k => mine$(k) && ms[k] !== a && !list.includes(ms[k])).map(k => ms[k])]; let n = 0; for (const b of list) { search: for (let r = 8; r < 45; r += 2.5) for (let i = 0; i < 18; i++) { const w = a.heading + 1.57 + i * .35, x = a.x + Math.sin(w) * r, z = a.z + Math.cos(w) * r; if (!t.inside(x, z, 5) || put.some(o => Math.hypot(o.x - x, o.z - z) < 7.5) || things.trees.some(o => Math.hypot(o.x - x, o.z - z) < 4.5) || things.nearest(x, z, 3.5)) continue; const h = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].map(q => t.height(x + q[0], z + q[1])); if (Math.max(...h) - Math.min(...h) > 1.2 || Math.abs(h[0] - a.y) > 3) continue; b.place(x, z, a.heading); put.push(b); n++; break search; } }
  needSave = true; return n; }
$('bring').onclick = () => { park(Object.keys(ms).filter(k => mine$(k) && k !== mode).map(k => ms[k])); menu.close(); };
const shop = $('shop'); shop.addEventListener('close', () => { paused = false; if (sound.on) sound.ctx?.resume(); }); $('shopDone').onclick = () => shop.close(); $('shopBtn').onclick = () => openShop();
function openShop(at) { paused = true; input.release(); sound.ctx?.suspend(); drawShop(); if (!shop.open) shop.showModal(); shop.querySelector(at ? `[data-item=${at}]` : '[data-item]').scrollIntoView({ block: 'nearest' }); }
function drawShop() {
  $('shopMoney').textContent = '$' + stats.money; $('goods').replaceChildren(...SHOP.map(o => { const st = state(stats, o), row = document.createElement('div'), text = document.createElement('div'), b = document.createElement('button'); row.className = 'item ' + st; row.dataset.item = o.id;
    for (const [tag, s] of [['b', o.name], ['span', o.tip]]) { const e = document.createElement(tag); e.textContent = s; text.append(e); } b.disabled = st !== 'buy'; b.textContent = { owned: 'Yours', buy: `Buy $${o.price}`, needs: `$${o.price}`, short: `$${o.price}` }[st]; if (st === 'short' || st === 'needs') { const e = document.createElement('small'); e.textContent = st === 'needs' ? `Needs ${/Land/.test(SHOP.find(q => q.id === o.needs).kind) ? '' : 'the '}${SHOP.find(q => q.id === o.needs).name}` : `$${o.price - stats.money} to go`; b.append(e); }
    b.onclick = () => get(o); row.append(text, b); return row; }));
}
function get(o) {
  if (!buy(stats, o)) return; needSave = true; fit(stats, ms); sound.ding(); let s = `${o.name} is yours!`;
  if (o.kind === 'Machine') { const b = ms[o.id]; if (!park([b])) b.place(HOME[o.id], -30, 0); fleet(); s = `Your new ${o.name.toLowerCase()} is here! Tap its name to drive it.`; } if (o.kind === 'Land') { annex(o); const p = PLOTS[o.plot]; tour = { at: [p.x, p.z], left: 4.5 }; shop.close(); } drawShop(); showUi(); save(); toast(s, 4);
}
function annex(o) { t.open(o.plot); grown(); things.populate(o.plot); mine.generate(refinery, o.plot); needSave = true; }
const HOME = { dozer: 0, grader: -8, paver: 8, truck: 16, bike: -16, excavator: -24, hauler: 24 };
// A map without a refinery or minerals gets them now, whether it is new or from an earlier version.
function settleIn() { const isNew = !stats.ref_x && !stats.ref_z; if (isNew) { const p = refinery.find(things); stats.ref_x = p.x; stats.ref_z = p.z || .01; } refinery.place(stats.ref_x, stats.ref_z, isNew, things, ms); if (isNew) { mine.generate(refinery); needSave = true; } for (const o of SHOP) if (o.kind === 'Land' && mine$(o.id) && !t.owned[o.plot]) annex(o); } $('home').onclick = () => { ms[mode].place(HOME[mode], -30, 0); first = true; needSave = true; menu.close(); };
$('backup').onclick = async () => { const f = new File([Save.toFile(Save.pack(t, things, ms, stripes, stats))], `BigDirt Map ${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' }); if (navigator.canShare?.({ files: [f] }) && navigator.maxTouchPoints) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') toast('Could not save the file'); } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('restore').onclick = () => $('file').click(); $('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const s = Save.fromFile(await f.text()); if (!Save.valid(s)) throw 0; Save.unpack(s, t, things, ms, stripes, stats); tracks.clear(); settleIn(); fleet(); if (!mine$(mode)) setMode('dozer'); first = true; needSave = true; showUi(); menu.close(); toast('Map loaded'); } catch { menu.close(); toast('That file is not a map from this game', 4); } };
$('fresh').onclick = () => { $('sure').hidden = false; }; $('no').onclick = () => { $('sure').hidden = true; };
$('yes').onclick = async () => { canSave = false; await saving; await Save.put('map', null); location.reload(); };

size(); fleet(); setMode('dozer');
try { const s = /test=(fresh|ipad)/.test(location.search) ? null : await Save.get('map'); if (s && Save.valid(s)) Save.unpack(s, t, things, ms, stripes, stats); else if (s) { await Save.put('map-old', s); toast('Started a new map. The old one was kept aside.', 5); }  } catch (e) { console.error(e); toast('This browser will not save your map', 5); }
settleIn(); fleet(); showUi(); navigator.storage?.persist?.();
window.game = { get(id) { stats['has_' + id] = 1; fit(stats, ms); settleIn(); fleet(); }, buy(id) { get(SHOP.find(o => o.id === id)); }, ground, island, tracks, openShop, shopItems: SHOP, mine, refinery, lanes, excavator, hauler, setTool, t, ms, dozer, grader, paver, truck, bike, things, stats, stripes, load, setLine, setBlade, input, setMode, tick, save, renderer, cam, get frameMs() { return frameMs; }, shot(p, l) { draw(STEP); cam.position.set(...p); cam.lookAt(...l); cam.updateMatrixWorld(); ground.update(cam.position); things.arrange(cam, true); mine.look(cam); dome.position.copy(cam.position); renderer.render(scene, cam); }, get dpr() { return dpr; }, run(n, f) { for (let i = 0; i < n; i++) { f?.(i); tick(); if (i % 4 === 0) draw(STEP * 4); } draw(STEP); }, view(y, tl, z) { yaw = y; tilt = tl; zoom = z; idle = 0; first = true; draw(STEP); }, pause(p) { paused = p; } };
document.body.classList.add('ready'); requestAnimationFrame(n => { last = n; requestAnimationFrame(frame); });
if (location.search.includes('test=ipad')) import('../dev/bench.js').then(m => m.bench(window.game));
addEventListener('error', e => { if (TEST) fetch('dev/error?' + encodeURIComponent(e.message + ' ' + e.filename + ':' + e.lineno)).catch(() => {}); });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
