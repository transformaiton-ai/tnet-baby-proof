/* Alo's sound effects. Every sound is made in code (no audio files, nothing downloaded):
   a simple voice (buzz + breath) goes through moving "mouth" filters, like a cartoon robot would. */
'use strict';
const AloSounds = (() => {
  const SR = 44100;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Value at time t (0..1) on a list of [time, value] points.
  function at(points, t) {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [t1, v1] = points[i]; const [t0, v0] = points[i - 1];
      if (t <= t1) { const k = (t - t0) / (t1 - t0); return v0 + (v1 - v0) * (0.5 - Math.cos(Math.PI * k) / 2); }
    }
    return points[points.length - 1][1];
  }
  function noiseMaker(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; }; }
  // One moving band-pass filter (a "formant" of the mouth).
  function resonator() {
    let low = 0, band = 0;
    return (x, freq, q) => {
      const f = 2 * Math.sin(Math.PI * clamp(freq, 40, 7000) / SR);
      low += f * band; const high = x - low - band / q; band += f * high;
      return band / q;
    };
  }
  // seconds, pitch, loudness, breath: curves over time. formants: [[freq curve, q, gain], ...]
  function voice({ seconds, pitch, loud, breath, formants, rough = 0, vibrato = 0, seed = 7 }) {
    const n = Math.floor(seconds * SR); const out = new Float32Array(n);
    const noise = noiseMaker(seed); const filters = formants.map(() => resonator());
    let phase = 0, wobble = 0, flutter = 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      if (i % 220 === 0) wobble = noise();
      flutter += ((1 - rough * Math.abs(wobble) * 1.4) - flutter) * 0.01;
      const f0 = at(pitch, t) * (1 + rough * 0.35 * wobble + vibrato * Math.sin(2 * Math.PI * 5.5 * i / SR));
      phase += f0 / SR; if (phase >= 1) phase -= 1;
      const buzz = (1 - 2 * phase) * (1 - 0.35 * phase);
      const src = (buzz * (1 - at(breath, t)) + noise() * at(breath, t) * 0.8) * flutter;
      let y = 0; for (let k = 0; k < formants.length; k++) y += filters[k](src, at(formants[k][0], t), formants[k][1]) * formants[k][2];
      out[i] = y * at(loud, t);
    }
    return out;
  }
  function join(parts) { // [[start seconds, samples], ...]
    const len = Math.max(...parts.map(([s, a]) => Math.floor(s * SR) + a.length)); const out = new Float32Array(len);
    for (const [s, a] of parts) { const o = Math.floor(s * SR); for (let i = 0; i < a.length; i++) out[o + i] += a[i]; }
    return out;
  }
  function tone(seconds, freq, loud) {
    const n = Math.floor(seconds * SR); const out = new Float32Array(n); let p = 0;
    for (let i = 0; i < n; i++) { p += freq(i / n, i / SR) / SR; out[i] = Math.sin(2 * Math.PI * p) * loud(i / n); }
    return out;
  }
  function finish(a, peak) {
    let m = 0; for (const x of a) m = Math.max(m, Math.abs(x));
    const fade = Math.floor(0.006 * SR);
    for (let i = 0; i < a.length; i++) a[i] = a[i] / (m || 1) * peak * Math.min(1, i / fade, (a.length - 1 - i) / fade);
    return a;
  }

  const MAKE = {
    // A long, big yawn: breath in, a wide "aaaah" that climbs, then slides all the way down.
    yawn: () => finish(join([
      [0, voice({ seconds: 1.0, pitch: [[0, 150], [1, 210]], breath: [[0, 1], [1, 0.9]], loud: [[0, 0], [0.7, 0.5], [1, 0.15]], formants: [[[[0, 500], [1, 950]], 3, 1], [[[0, 1500], [1, 1900]], 4, 0.6]], seed: 3 })],
      [0.9, voice({ seconds: 2.9, pitch: [[0, 190], [0.22, 330], [0.5, 270], [0.85, 140], [1, 105]], breath: [[0, 0.3], [0.2, 0.12], [0.7, 0.25], [1, 0.85]], loud: [[0, 0], [0.12, 0.9], [0.45, 1], [0.8, 0.45], [1, 0]], vibrato: 0.012,
        formants: [[[[0, 380], [0.25, 830], [0.6, 760], [1, 330]], 6, 1], [[[0, 1100], [0.25, 1300], [0.6, 1150], [1, 750]], 8, 0.7], [[[0, 2500], [1, 2300]], 9, 0.25]], seed: 5 })],
    ]), 0.6),
    burp: () => finish(voice({ seconds: 0.95, pitch: [[0, 95], [0.25, 82], [0.7, 68], [1, 52]], breath: [[0, 0.12], [1, 0.25]], loud: [[0, 0], [0.05, 1], [0.55, 0.85], [0.85, 0.5], [1, 0]], rough: 0.75,
      formants: [[[[0, 330], [0.3, 620], [0.8, 480], [1, 300]], 5, 1], [[[0, 850], [0.3, 1080], [1, 700]], 6, 0.6], [[[0, 2300], [1, 2100]], 7, 0.15]], seed: 11 }), 0.65),
    giggle: () => finish(join([0, 1, 2, 3, 4, 5].map(i => [i * 0.15, voice({ seconds: 0.13, pitch: [[0, 430 - i * 16], [0.4, 480 - i * 18], [1, 370 - i * 16]], breath: [[0, 0.8], [0.3, 0.15], [1, 0.4]], loud: [[0, 0.2], [0.3, 1 - i * 0.09], [1, 0]],
      formants: [[[[0, 700], [1, 780]], 6, 1], [[[0, 1700], [1, 1500]], 8, 0.7]], seed: 20 + i })])), 0.45),
    hiccup: () => finish(voice({ seconds: 0.2, pitch: [[0, 260], [0.55, 620], [1, 700]], breath: [[0, 0.35], [0.4, 0.08], [1, 0.1]], loud: [[0, 0], [0.12, 0.8], [0.75, 1], [0.86, 0], [1, 0]],
      formants: [[[[0, 420], [1, 700]], 6, 1], [[[0, 2000], [1, 1500]], 8, 0.6]], seed: 31 }), 0.5),
    toot: () => finish(voice({ seconds: 0.8, pitch: [[0, 120], [0.3, 150], [0.75, 105], [1, 165]], breath: [[0, 0.1], [1, 0.3]], loud: [[0, 0], [0.06, 1], [0.7, 0.8], [1, 0]], rough: 0.45,
      formants: [[[[0, 260], [0.5, 340], [1, 420]], 3, 1], [[[0, 750], [1, 900]], 4, 0.45]], seed: 41 }), 0.5),
    boing: () => finish(tone(0.9, (t, s) => 210 + 90 * Math.exp(-3 * t) * Math.sin(2 * Math.PI * 13 * s) + 60 * t, t => Math.exp(-4 * t)), 0.45),
    pop: () => finish(join([[0, tone(0.09, t => 1100 * Math.exp(-2.2 * t) + 150, t => Math.exp(-4 * t))], [0.2, tone(0.09, t => 1400 * Math.exp(-2.2 * t) + 180, t => Math.exp(-4 * t))]]), 0.45),
    squeak: () => finish(voice({ seconds: 0.9, pitch: [[0, 38], [0.4, 70], [0.7, 55], [1, 110]], breath: [[0, 0.05], [1, 0.05]], loud: [[0, 0], [0.1, 0.8], [0.8, 1], [1, 0]], rough: 0.3,
      formants: [[[[0, 900], [0.5, 1300], [1, 1700]], 16, 1], [[[0, 2300], [1, 3100]], 18, 0.6]], seed: 51 }), 0.35),
  };

  let ctx = null, playing = null; const cache = {};
  function stop() { if (playing) { try { playing.stop(); } catch {} playing = null; } }
  function play(name) {
    if (!MAKE[name]) return 0;
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    if (!cache[name]) { const a = MAKE[name](); const b = ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); cache[name] = b; }
    stop();
    playing = ctx.createBufferSource(); playing.buffer = cache[name]; playing.connect(ctx.destination); playing.start();
    return cache[name].duration;
  }
  return { play, stop, names: Object.keys(MAKE), samples: name => MAKE[name](), rate: SR };
})();
if (typeof module !== 'undefined') module.exports = AloSounds;
