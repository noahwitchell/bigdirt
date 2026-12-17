// Touch, keyboard and game controller, all boiled down to one small set of numbers.
const $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export class Input {
  constructor(canvas) {
    this.stick = { x: 0, y: 0 }; this.gas = this.brake = 0; this.act = 0; this.lift = 0; this.keys = new Set(); this.orbit = { dx: 0, dy: 0, zoom: 1, held: false }; this.onSwitch = () => {}; this.onAct = () => {}; this.onStop = () => {}; this.onStep = () => {}; this.onPick = () => {};
    const st = $('stick'), nub = $('nub');
    this.drag(st, (e, up) => { if (up) { this.stick.x = this.stick.y = 0; nub.style.transform = ''; return; } const r = st.getBoundingClientRect(), R = r.width * .36; let x = (e.clientX - r.left - r.width / 2) / R, y = (e.clientY - r.top - r.height / 2) / R; const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } nub.style.transform = `translate(${x * R}px,${y * R}px)`; const dz = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86; this.stick.x = dz(x); this.stick.y = -dz(y); });
    const lv = $('lever'), at = e => { const r = lv.getBoundingClientRect(); this.onStop(clamp(Math.floor((e.clientY - r.top) / r.height * 5), 0, 4)); }; this.drag(lv, (e, up) => { if (!up) at(e); });
    lv.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); this.onStep(e.key === 'ArrowDown' ? 1 : -1); } });
    this.arm = { x: 0, y: 0 }; const ar = $('arm'), an = $('armnub'); this.drag(ar, (e, up) => { if (up) { this.arm.x = this.arm.y = 0; an.style.transform = ''; return; } const r = ar.getBoundingClientRect(), R = r.width * .36; let x = (e.clientX - r.left - r.width / 2) / R, y = (e.clientY - r.top - r.height / 2) / R; const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } an.style.transform = `translate(${x * R}px,${y * R}px)`; const dz = v => Math.abs(v) < .18 ? 0 : (v - Math.sign(v) * .18) / .82; this.arm.x = dz(x); this.arm.y = -dz(y); });
    const hold = (id, k) => this.drag($(id), (e, up) => { this[k] = up ? 0 : 1; $(id).classList.toggle('on', !up); }); hold('gas', 'gas'); hold('brake', 'brake'); hold('drop', 'act');
    const pts = new Map(); let pinch = 0;
    canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch {} this.orbit.held = true; pinch = 0; });
    canvas.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; if (pts.size === 1) { this.orbit.dx += e.clientX - p[0]; this.orbit.dy += e.clientY - p[1]; } p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.orbit.zoom *= pinch / d; pinch = d; } });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { pts.delete(e.pointerId); pinch = 0; this.orbit.held = pts.size > 0; });
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.orbit.zoom *= Math.exp(e.deltaY * .001); }, { passive: false });
    addEventListener('keydown', e => { if (e.target.closest?.('dialog')) return; if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) this.onSwitch(); return; } if (!e.repeat) { if (e.code === 'KeyQ') this.onStep(1); if (e.code === 'KeyE') this.onStep(-1); if (e.code === 'Space') this.onAct(); if (/^Digit[1-5]$/.test(e.code)) this.onPick(+e.code[5] - 1); } this.keys.add(e.code); if (/Arrow|Space/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.release());
    for (const n of ['gesturestart', 'contextmenu', 'selectstart']) document.addEventListener(n, e => e.preventDefault());
  }
  release() { this.keys.clear(); this.arm.x = this.arm.y = 0; $('armnub').style.transform = ''; this.stick.x = this.stick.y = this.gas = this.brake = this.act = 0; $('nub').style.transform = ''; for (const i of ['gas', 'brake', 'drop']) $(i).classList.remove('on'); }
  drag(el, fn) { let id = null; el.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch {} fn(e, false); e.preventDefault(); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) fn(e, false); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { if (e.pointerId === id) { id = null; fn(e, true); } }); }
  read(dt, mode) {
    const k = this.keys, has = (...c) => c.some(x => k.has(x)) ? 1 : 0, bike = mode === 'bike', digger = mode === 'excavator'; let ax = this.arm.x, ay = this.arm.y;
    let x = this.stick.x + has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'), y = this.stick.y + has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'), gas = this.gas, brake = this.brake, act = this.act || has('Space');
    if (digger) { x = this.stick.x + has('ArrowRight') - has('ArrowLeft'); y = this.stick.y + has('ArrowUp') - has('ArrowDown'); ax += has('KeyD') - has('KeyA'); ay += has('KeyW') - has('KeyS'); } // arrows drive, WASD works the arm
    for (const p of navigator.getGamepads?.() || []) { if (!p?.connected || p.mapping !== 'standard') continue; const d = v => Math.abs(v) < .15 ? 0 : v, b = i => p.buttons[i]?.value || 0; x += d(p.axes[0]); y += bike ? -d(p.axes[1]) : b(7) - b(6); gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); act = act || b(0); if (digger) { ax += d(p.axes[2]); ay -= d(p.axes[3]); } else { this.orbit.dx += d(p.axes[2]) * 8; this.orbit.dy += d(p.axes[3]) * 5; }
      const edge = (i, f) => { const was = this['b' + i]; this['b' + i] = p.buttons[i]?.pressed; if (this['b' + i] && !was) f(); }; edge(3, () => this.onSwitch()); edge(0, () => this.onAct()); edge(12, () => this.onStep(-1)); edge(13, () => this.onStep(1)); break; }
    if (bike) { y += has('ArrowDown') - has('ArrowUp'); gas = Math.max(gas, has('ArrowUp')); brake = Math.max(brake, has('ArrowDown', 'Space')); } // arrows ride the bike, W and S lean
    return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), gas, brake, act, ax: clamp(ax, -1, 1), ay: clamp(ay, -1, 1) };
  }
}
