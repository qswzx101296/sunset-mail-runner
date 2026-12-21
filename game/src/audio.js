// audio.js — every sound is synthesised live: propeller engine, slipstream wind,
// delivery chimes and the thump of a heavy arrival. No audio files, no network.

export class SoundEngine {
  constructor() {
    this.ctx = null; this.muted = false;
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitch follows the throttle.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square';
    this.oscA.connect(this.engineFilter); this.oscB.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.oscA.start(); this.oscB.start();

    // Wind: looped noise through a band-pass, louder with speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.wind = ctx.createBufferSource(); this.wind.buffer = buffer; this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master); this.wind.start();
  }

  update(plane, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    const rpm = 42 + plane.throttle * 88;
    this.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.oscB.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + plane.throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + plane.throttle * 0.075 : 0, t, 0.12);
    this.windFilter.frequency.setTargetAtTime(420 + plane.speed * 16, t, 0.15);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.14, plane.speed * 0.0022) : 0, t, 0.15);
  }

  tone(freq, when, dur, type = 'sine', vol = 0.16) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  chime(perfect) { // a mail sack away: bright two-note, third note if dead centre
    this.tone(880, 0, 0.35); this.tone(1318, 0.09, 0.45);
    if (perfect) this.tone(1760, 0.18, 0.6, 'sine', 0.13);
  }

  miss() { this.tone(220, 0, 0.3, 'triangle', 0.12); this.tone(174, 0.12, 0.4, 'triangle', 0.1); }
  stallHorn() { this.tone(740, 0, 0.16, 'square', 0.05); this.tone(740, 0.22, 0.16, 'square', 0.05); }
  thud(hard) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 90 : 120, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    gain.gain.setValueAtTime(hard ? 0.5 : 0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + 0.5);
  }

  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.13, 0.55, 'triangle', 0.15)); }
}
