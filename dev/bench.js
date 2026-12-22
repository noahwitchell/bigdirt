// Runs on a real device with ?test=ipad. Plays by itself for about a minute and reports the frame rate.
import { pilot } from './play.js';
export function bench(g) {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);background:#1b1c22e6;padding:18px 26px;border-radius:18px;font-size:20px;z-index:9;text-align:center;pointer-events:none'; document.body.append(box);
  const d = g.dozer, T = g.truck, real = g.input.read.bind(g.input), start = performance.now(), out = []; let last = start, fr = [], phase = -1; const gl = g.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const PH = [['Digging', 10], ['Dropping dirt', 5], ['Driving the truck', 10], ['Riding the bike', 10], ['Bike, all land, snowy night', 12], ['Digging, all land, snowy night', 8]];
  const begin = i => { if (i === 0) { g.get('grader'); g.get('paver'); g.setMode('dozer'); d.place(0, -18, 0); d.stop = 4; } if (i === 1) { d.load = 20; } if (i === 2) { g.setMode('truck'); T.logs = 6; } if (i === 3) { g.setMode('bike'); } if (i === 4) { for (const k of ['valley', 'ridge', 'crater']) g.get(k); g.stats.hour = 22; g.weather.set(2, 90); g.setMode('bike'); g.bike.place(20, 50, .8); } if (i === 5) { g.setMode('dozer'); d.place(98, -52, 0); d.load = 0; d.stop = 4; } };
  g.input.read = () => { const t = performance.now() / 1000; return phase === 0 || phase === 5 ? { x: 0, y: Math.sin(t * .9) > -.4 ? 1 : -1, gas: 0, brake: 0, act: 0 } : phase === 1 ? { x: .2, y: -.4, gas: 0, brake: 0, act: 1 } : phase === 2 ? { x: Math.sin(t) * .6, y: Math.sin(t * .6) > -.3 ? 1 : -1, gas: 0, brake: 0, act: 0 } : { x: Math.sin(t * .8) * .7, y: 0, gas: .8, brake: 0, act: 0 }; };
  const loop = now => { const dt = now - last; last = now; let e = (now - start) / 1000 - 1, i = 0; while (i < PH.length && e > PH[i][1]) e -= PH[i++][1];
    if (i !== phase) { if (phase >= 0 && fr.length) { fr.sort((a, b) => a - b); out.push({ what: PH[phase][0], fps: +(1000 / (fr.reduce((a, b) => a + b, 0) / fr.length)).toFixed(1), slow: +fr[Math.floor(fr.length * .99)].toFixed(1) }); } fr = []; phase = i; if (i < PH.length) begin(i); }
    if (i < PH.length) { if (e > .5) fr.push(dt); box.textContent = `Speed test: ${PH[i][0]}`; requestAnimationFrame(loop); }
    else { g.input.read = real; const r = { out, dpr: g.dpr, css: [innerWidth, innerHeight], gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '', touch: navigator.maxTouchPoints }; box.innerHTML = 'Done. Thank you!<br>' + out.map(o => `${o.what}: ${o.fps} frames a second`).join('<br>'); fetch('dev/result?' + encodeURIComponent(JSON.stringify(r))).catch(() => {}); window.benchResult = r; setTimeout(() => box.remove(), 15000); } };
  requestAnimationFrame(loop);
}
