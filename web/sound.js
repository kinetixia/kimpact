// Engine, tyres and impacts from the physics itself. No sound files.
export class CarSound {
  constructor(context = new AudioContext()) {
    const a = (this.context = context), n = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = n.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.noise = n; this.out = a.createGain(); this.out.gain.value = 0.5; this.out.connect(a.destination)
    const node = (type, f, q = 1) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }
    this.tone = node('lowpass', 500, 0.7); this.engine = a.createGain(); this.engine.gain.value = 0; this.tone.connect(this.engine).connect(this.out)
    this.voices = [[0.5, 'sawtooth', 0.35], [1, 'sawtooth', 0.5], [2, 'square', 0.12], [1.503, 'triangle', 0.25]].map(([k, type, g]) => { const o = a.createOscillator(), v = a.createGain(); o.type = type; v.gain.value = g; o.connect(v).connect(this.tone); o.start(); return [k, o] })
    const loop = (filter, to) => { const s = a.createBufferSource(); s.buffer = n; s.loop = true; s.connect(filter).connect(to).connect(this.out); s.start() }
    this.skid = a.createGain(); this.skid.gain.value = 0; loop((this.squeal = node('bandpass', 900, 5)), this.skid)
    this.wind = a.createGain(); this.wind.gain.value = 0; loop(node('lowpass', 420, 0.5), this.wind)
  }
  update(state, speed) {
    const t = this.context.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.04), fire = (Math.max(state.rpm, 300) / 60) * 2
    for (const [k, o] of this.voices) set(o.frequency, fire * k)
    set(this.tone.frequency, 260 + state.rpm * 0.16 + state.throttle * 1100); set(this.engine.gain, state.alive ? 0.1 + state.throttle * 0.17 : 0)
    const slip = Math.min(1, Math.max(0, state.skid)); set(this.skid.gain, slip * 0.32); set(this.squeal.frequency, 760 + speed * 9); set(this.wind.gain, Math.min(0.4, (speed / 45) ** 2 * 0.5))
  }
  /** strength 0..1 */
  crash(strength) {
    const a = this.context, t = a.currentTime
    for (const [type, f, g, long] of [['lowpass', 170, 2.2, 0.35], ['bandpass', 1300, 0.9, 0.28], ['highpass', 4200, 0.35, 0.8]]) { const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; v.gain.setValueAtTime(g * strength, t); v.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(b).connect(v).connect(this.out); s.start(t, Math.random()); s.stop(t + long) }
  }
}
