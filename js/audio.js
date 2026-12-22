// Engine and dirt sounds, made on the fly. Off until the player turns sound on.
export class Sound {
  constructor() { this.on = false; }
  async set(on) {
    this.on = on; if (on && !this.ctx) this.build(); if (!this.ctx) return;
    if (on) await this.ctx.resume(); else await this.ctx.suspend();
  }
  build() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), out = this.out = c.createGain(); out.gain.value = .5; out.connect(c.destination);
    const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; this.eg = c.createGain(); this.eg.gain.value = 0; lp.connect(this.eg).connect(out);
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = c.createOscillator(); this.o2.type = 'square'; const g2 = c.createGain(); g2.gain.value = .4; this.o1.connect(lp); this.o2.connect(g2).connect(lp); this.o1.start(); this.o2.start();
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .9 + (Math.random() * 2 - 1) * .1; d[i] = l * 3; }
    const n = c.createBufferSource(); n.buffer = buf; n.loop = true; this.dg = c.createGain(); this.dg.gain.value = 0; n.connect(this.dg).connect(out); n.start(); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; this.rg = c.createGain(); this.rg.gain.value = 0; n.connect(hp).connect(this.rg).connect(out);
  }
  update(mode, dozer, bike, inp, rain = 0) { // `dozer` is whichever heavy machine is driving
    if (!this.on || !this.ctx) return; const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .07); set(this.rg.gain, rain * .5);
    if (mode !== 'bike') { const r = Math.min(1, Math.abs(dozer.speed) / dozer.top + Math.abs(dozer.turn) * .3), w = Math.min(1, (dozer.work || 0) * .6 + (dozer.load || 0) * .03); set(this.o1.frequency, 34 + r * 20 - w * 5); set(this.o2.frequency, 17.2 + r * 10); set(this.lp.frequency, 190 + r * 170 + w * 160); set(this.eg.gain, .22 + r * .1 + w * .08); set(this.dg.gain, w * .4); }
    else { const r = Math.min(1, Math.abs(bike.speed) / 15), f = 62 + (r * 3 % 1) * 55 + r * 70 + (bike.grounded ? 0 : 30 * inp.gas); set(this.o1.frequency, f); set(this.o2.frequency, f / 2); set(this.lp.frequency, 380 + r * 900 + inp.gas * 400); set(this.eg.gain, .08 + inp.gas * .08 + r * .04); set(this.dg.gain, bike.grounded ? r * .12 : 0); }
  }
  ding() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime; [660, 880].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.001, t + i * .1); g.gain.linearRampToValueAtTime(.22, t + i * .1 + .01); g.gain.exponentialRampToValueAtTime(.001, t + i * .1 + .4); o.connect(g).connect(this.out); o.start(t + i * .1); o.stop(t + i * .1 + .45); }); }
  thump(v = .5) { if (!this.on || !this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(32, t + .25); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(g).connect(this.out); o.start(t); o.stop(t + .4); }
}
