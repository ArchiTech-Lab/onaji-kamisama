// 鈴・柏手・太鼓を Web Audio API で合成する。切の間は AudioContext を作らない。
window.Sound = (() => {
  let ctx = null, noise = null, wet = null;

  function on() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 短い残響（柏手用）
    wet = ctx.createConvolver();
    const ir = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.45), ctx.sampleRate);
    const r = ir.getChannelData(0);
    for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / r.length, 3);
    wet.buffer = ir;
    const g = ctx.createGain(); g.gain.value = 0.35;
    wet.connect(g).connect(ctx.destination);
    return true;
  }
  function off() { if (ctx) ctx.close(); ctx = noise = wet = null; }

  function env(peak, t, attack, decay) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(ctx.destination);
    return g;
  }
  function burst(t, freq, q, peak, decay, reverb) {
    const src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
    const g = env(peak, t, 0.002, decay);
    src.connect(f).connect(g);
    if (reverb) g.connect(wet);
    src.start(t); src.stop(t + decay + 0.05);
  }
  function tone(t, from, to, peak, attack, decay) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + 0.25);
    o.connect(env(peak, t, attack, decay));
    o.start(t); o.stop(t + attack + decay + 0.05);
  }

  return {
    on, off,
    get enabled() { return !!ctx; },
    taiko(delay = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + 0.02 + delay;
      tone(t, 95, 52, 0.8, 0.005, 0.9);
      burst(t, 300, 0.7, 0.35, 0.06);
    },
    kashiwade(delay = 0) {
      if (!ctx) return;
      for (const i of [0, 1]) burst(ctx.currentTime + 0.02 + delay + i * 0.55, 1400, 1.2, 0.9, 0.09, true);
    },
    suzu(delay = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + 0.02 + delay;
      [2600, 2710, 3900, 4070, 5300].forEach((f, i) => tone(t + i * 0.012, f, f, 0.07, 0.003, 0.7));
      for (const k of [0, 0.07, 0.15]) burst(t + k, 5200, 3, 0.12, 0.05);
    }
  };
})();
