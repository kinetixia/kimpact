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
  /** A knock or a break of a thing. strength 0..1, size in metres: small things sound higher. */
  hit(material, strength, size = 0.4, broke = false) {
    const a = this.context, t = a.currentTime, high = Math.min(2.4, (0.4 / Math.max(size, 0.05)) ** 0.5), v = a.createGain()
    if (this.busy > 9) return
    this.busy = (this.busy ?? 0) + 1; setTimeout(() => this.busy--, 160)
    v.gain.value = Math.min(1, strength); v.connect(this.out)
    // Every material rings with a few tones of its own: [hertz, seconds, loudness].
    const kind = /Glass|Ceramic|Ice/.test(material) ? [[2300, 0.18, 0.2], [3900, 0.14, 0.16], [6100, 0.1, 0.1]] : /Metal|Alu|Plate/.test(material) ? [[310, 0.5, 0.35], [745, 0.4, 0.22], [1390, 0.3, 0.14], [2510, 0.2, 0.07]] : /Wood/.test(material) ? [[190, 0.09, 0.8], [420, 0.06, 0.45], [910, 0.03, 0.2]] : /Rubber|Fabric|Foam|Card/.test(material) ? [[95, 0.09, 0.7]] : [[130, 0.05, 0.7], [610, 0.03, 0.3]]
    for (const [f, long, g] of kind) { const o = a.createOscillator(), e = a.createGain(); o.frequency.value = f * high * (0.94 + Math.random() * 0.12); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + long); o.connect(e).connect(v); o.start(t); o.stop(t + long) }
    const n = broke ? (/Glass|Ceramic|Ice/.test(material) ? 16 : 6) : 1
    for (let i = 0; i < n; i++) { const s = a.createBufferSource(), b = a.createBiquadFilter(), e = a.createGain(), at = t + (i ? Math.random() ** 2 * 0.45 : 0), long = i ? 0.04 : 0.09; s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = 1.2; b.frequency.value = kind[kind.length - 1][0] * high * (0.7 + Math.random() * 0.9); e.gain.setValueAtTime(i ? 0.35 : 0.8, at); e.gain.exponentialRampToValueAtTime(0.001, at + long); s.connect(b).connect(e).connect(v); s.start(at, Math.random()); s.stop(at + long) }
  }
  /** An explosion of kg kilograms at a distance in metres. It arrives as late as sound does. */
  blast(kg, distance = 5) {
    const a = this.context, t = a.currentTime + distance / 343, loud = Math.min(1, (Math.cbrt(kg) * 9) / (distance + 4))
    for (const [f, g, long] of [[90, 3.4, 1.3], [420, 1.2, 0.5], [2600, 0.5 * loud, 0.12]]) { const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = this.noise; b.type = 'lowpass'; b.frequency.setValueAtTime(f * 3, t); b.frequency.exponentialRampToValueAtTime(f, t + long); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g * loud, t + 0.004); v.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(b).connect(v).connect(this.out); s.start(t, Math.random() * 0.6); s.stop(t + long) }
  }
  /** strength 0..1 */
  crash(strength) {
    const a = this.context, t = a.currentTime
    for (const [type, f, g, long] of [['lowpass', 170, 2.2, 0.35], ['bandpass', 1300, 0.9, 0.28], ['highpass', 4200, 0.35, 0.8]]) { const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; v.gain.setValueAtTime(g * strength, t); v.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(b).connect(v).connect(this.out); s.start(t, Math.random()); s.stop(t + long) }
  }
}
