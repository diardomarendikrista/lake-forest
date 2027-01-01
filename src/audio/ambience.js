import { noise2 } from '../core/random.js';
import { assetURL } from '../core/preload.js';

// Jumlah pohon (dibobot jarak) saat angin mulai tertahan, dan saat paling tertahan.
const SHELTER = [5, 26];
// Isi langkah-air.sound (tools/data/bake_steps.py): potongan dangkal lalu dalam, masing-masing satu slot.
const SLOT = 0.9, SHALLOW = 12, DEEP = 6;

/** Suasana: danau + hutan + angin (rekaman lapangan), burung sebagai sumber 3D di pohon, langkah kaki. */
export class Ambience {
  constructor(forest) { this.forest = forest; this.beds = {}; this.birds = []; this.next = 12; this.t = 0; this.look = 0; this.shelter = 0; this.volume = Number(localStorage.getItem('volume') ?? 0.5); }

  /** Dekode semua rekaman di layar muat; konteks offline tidak butuh klik pengguna. */
  async load(onEach) {
    const c = new OfflineAudioContext(2, 1, 48000), get = async (n) => { const b = this._level(await c.decodeAudioData(await (await fetch(assetURL(`audio/${n}.sound`))).arrayBuffer())); await onEach(); return b; };
    this.buffers = {};
    this.splash = await c.decodeAudioData(await (await fetch(assetURL('audio/langkah-air.sound'))).arrayBuffer());
    const list = await (await fetch(assetURL('audio/burung.json'))).json();
    await Promise.all([...['danau', 'hutan', 'angin'].map(async (k) => { this.buffers[k] = await get(k); this.buffers[k].gain = Math.min(6, this.buffers[k].gain); }), ...list.map(async (n) => { this.birds.push(await get(n)); })]);
  }

  async start() {
    if (this.ctx) return this.ctx.resume();
    const c = (this.ctx = new AudioContext()); await c.resume();
    this.master = new GainNode(c, { gain: 0 }); const boost = new GainNode(c, { gain: 8 }), comp = new DynamicsCompressorNode(c, { threshold: -14, ratio: 6, attack: 0.005 });
    this.meter = new AnalyserNode(c, { fftSize: 32768 });
    this.master.connect(boost).connect(comp).connect(c.destination); comp.connect(this.meter); this.master.gain.linearRampToValueAtTime(this.volume, c.currentTime + 4);
    for (const k in this.buffers) this.beds[k] = this._loop(this.buffers[k], { danau: 90, hutan: 200, angin: 110 }[k]);
  }

  /**
   * Samakan kenyaringan rekaman, dibatasi puncaknya: satu panggilan nyaring di rekaman yang sepi
   * tidak boleh ikut dikuatkan sampai mengagetkan.
   */
  _level(buf) {
    const d = buf.getChannelData(0), w = (buf.sampleRate / 10) | 0; let s = 0, loud = 0;
    for (let i = 0; i + w <= d.length; i += w) { let e = 0; for (let j = 0; j < w; j += 3) e += d[i + j] * d[i + j]; e /= w / 3; s += e; loud = Math.max(loud, e); }
    const rms = Math.sqrt(s / (d.length / w)); loud = Math.sqrt(loud);
    buf.gain = Math.min(12, 0.06 / Math.max(1e-4, rms), 0.3 / Math.max(1e-4, loud)); return buf;
  }

  /** Kenyaringan keluaran saat ini dalam dBFS, untuk alat uji. */
  level() { const d = new Float32Array(this.meter.fftSize); this.meter.getFloatTimeDomainData(d); return 10 * Math.log10(d.reduce((s, v) => s + v * v, 0) / d.length + 1e-12); }

  /** Jeda: suara meredup dulu, baru mesin suara dihentikan. */
  pause(on) {
    if (!this.ctx) return; const c = this.ctx, g = this.master.gain; clearTimeout(this.sleep);
    if (on) this.sleep = setTimeout(() => c.suspend(), 600); else c.resume();
    g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(on ? 0 : this.volume, c.currentTime, on ? 0.12 : 0.3);
  }

  /** Volume utama 0..1, disimpan di browser. */
  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, Math.round(v * 10) / 10)); localStorage.setItem('volume', this.volume);
    if (this.ctx) { const g = this.master.gain; g.cancelScheduledValues(this.ctx.currentTime); g.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08); }
  }

  /** `lowCut` Hz: buang gemuruh mikrofon dan guntur jauh. Putar berulang dengan silang-pudar supaya sambungan tidak terdengar. */
  _loop(buf, lowCut) {
    const c = this.ctx, out = new GainNode(c, { gain: 0 }), cut = () => new BiquadFilterNode(c, { type: 'highpass', frequency: lowCut, Q: 0.7 });
    out.connect(cut()).connect(cut()).connect(this.master);
    const fade = Math.min(4, buf.duration / 4);
    const play = (at) => {
      const s = new AudioBufferSourceNode(c, { buffer: buf }), g = new GainNode(c, { gain: 0 }); s.connect(g).connect(out); s.start(at);
      const end = at + buf.duration;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(buf.gain, at + fade); g.gain.setValueAtTime(buf.gain, end - fade); g.gain.linearRampToValueAtTime(0, end);
      setTimeout(() => play(end - fade), Math.max(0, (end - fade - c.currentTime - 1) * 1000));
    };
    play(c.currentTime + 0.05); return out;
  }

  /** Langkah di air: satu potongan acak dari rekaman asli, tidak pernah sama dua kali berturut-turut. */
  _splash(ground) {
    if (!this.splash) return; const c = this.ctx, [from, n] = ground < -0.25 ? [SHALLOW, DEEP] : [0, SHALLOW];
    const k = this.lastStep = from + ((this.lastStep ?? 0) - from + n + 1 + ((Math.random() * (n - 1)) | 0)) % n;
    const s = new AudioBufferSourceNode(c, { buffer: this.splash, playbackRate: 0.94 + Math.random() * 0.12 }), g = new GainNode(c, { gain: 0.1 + Math.random() * 0.03 });
    s.connect(g).connect(this.master); s.start(0, k * SLOT, SLOT);
  }

  step(ground) {
    if (!this.ctx) return; if (ground < 0.02) return this._splash(ground);
    const c = this.ctx, n = (c.sampleRate * 0.17) | 0, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3) * (Math.random() < 0.35 ? 1 : 0.3) * Math.min(1, t * 24); }
    const s = new AudioBufferSourceNode(c, { buffer: b, playbackRate: 0.85 + Math.random() * 0.3 }), f = new BiquadFilterNode(c, { type: 'bandpass', frequency: ground < 0.3 ? 2100 : 620, Q: 0.6 }), g = new GainNode(c, { gain: 0.04 });
    s.connect(f).connect(g).connect(this.master); s.start();
  }

  /** 0 = tempat lapang, 1 = dikelilingi pohon rapat. Batang dan tajuk menahan angin di dekat telinga. */
  _shelter(p) {
    let n = 0;
    for (const t of this.forest.near) { const dx = t.x - p.x, dz = t.z - p.z; if (Math.abs(dx) > 30 || Math.abs(dz) > 30 || t.B[0] < 5) continue; n += Math.max(0, 1 - Math.hypot(dx, dz) / 30); }
    return Math.min(1, Math.max(0, (n - SHELTER[0]) / (SHELTER[1] - SHELTER[0])));
  }

  update(dt, cam, hf) {
    this.t += dt;
    // Satu embusan angin menggerakkan pohon sekaligus suaranya.
    const gust = Math.max(0.12, 0.55 + noise2(this.t * 0.11, 3.1) * 1.5); this.forest.wind.value += (0.35 + gust * 1.2 - this.forest.wind.value) * Math.min(1, dt);
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx, p = cam.position, lake = Math.exp(-Math.max(0, hf.height(p.x, p.z)) / 3.5), set = (k, v) => this.beds[k]?.gain.setTargetAtTime(v, c.currentTime, 1.2);
    if ((this.look -= dt) < 0) { this.look = 0.5; this.shelter = this._shelter(p); }
    set('danau', 0.35 + 0.5 * lake); set('hutan', 0.55 - 0.35 * lake); set('angin', (0.1 + gust * 0.42) * (1 - 0.72 * this.shelter));
    const f = cam.getWorldDirection(this._f ??= p.clone()), l = c.listener;
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; }
    if ((this.next -= dt) < 0 && this.birds.length) {
      this.next = 14 + Math.random() * 26;
      const t = this.forest.near[(Math.random() * this.forest.near.length) | 0], d = t && Math.hypot(t.x - p.x, t.z - p.z);
      if (!t || d > 110 || d < 25 || t.B[0] < 6) { this.next = 0.3; return; }
      const b = this.birds[(Math.random() * this.birds.length) | 0], len = Math.min(b.duration, 9), off = Math.random() * Math.max(0, b.duration - len), at = c.currentTime;
      const s = new AudioBufferSourceNode(c, { buffer: b }), g = new GainNode(c, { gain: 0 }), pan = new PannerNode(c, { panningModel: 'HRTF', refDistance: 14, rolloffFactor: 1.1, positionX: t.x, positionY: t.A[1] + t.B[0] * 0.7, positionZ: t.z });
      const v = b.gain * 0.12; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.8); g.gain.setValueAtTime(v, at + len - 1.2); g.gain.linearRampToValueAtTime(0, at + len);
      s.connect(g).connect(pan).connect(this.master); s.start(at, off, len);
    }
  }
}
