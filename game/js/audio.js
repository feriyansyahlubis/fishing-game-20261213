// LANTERN TIDE — all sound is synthesized with WebAudio: waves, gulls, splashes,
// reel clicks and little coin arpeggios. No audio files, no network.
'use strict';
window.LT = window.LT || {};

LT.Audio = (function () {
  let ctx = null, master = null, ambienceNodes = null;
  let muted = false;

  function ensureContext() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    startAmbience();
    return true;
  }

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /* Looping filtered-noise waves with a slow gain LFO: the sea breathing. */
  function startAmbience() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(3); src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = ctx.createGain(); gain.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(); lfo.start();
    ambienceNodes = { src, gain };
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensureContext()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.18, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, filterFreq, vol, delay, type) {
    if (!ensureContext()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(dur + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  return {
    unlock: function () { ensureContext(); },
    isMuted: function () { return muted; },
    setMuted: function (value) {
      muted = !!value;
      if (master) master.gain.linearRampToValueAtTime(muted ? 0 : 0.55, ctx.currentTime + 0.08);
      return muted;
    },
    castWhoosh: function () { noiseBurst(0.42, 1400, 0.16, 0, 'bandpass'); },
    splash: function (big) { noiseBurst(big ? 0.55 : 0.3, big ? 700 : 1000, big ? 0.3 : 0.18, 0, 'lowpass'); },
    plip: function () { tone(880, 0.14, 'sine', 0.1, 420); },
    biteDing: function () { tone(1318, 0.22, 'triangle', 0.22); tone(1760, 0.3, 'triangle', 0.16, null, 0.07); },
    hookSet: function () { tone(220, 0.16, 'square', 0.1, 440); noiseBurst(0.18, 900, 0.14, 0, 'lowpass'); },
    perfectHook: function () {
      [1318, 1760, 2349].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.2, null, i * 0.06); });
      noiseBurst(0.22, 2400, 0.1, 0, 'highpass');
    },
    newSpecies: function () {
      [880, 1175, 1568, 2093].forEach(function (f, i) { tone(f, 0.36, 'sine', 0.18, null, i * 0.09); });
    },
    reelClick: function () { noiseBurst(0.035, 2600, 0.07, 0, 'highpass'); },
    tensionCreak: function () { tone(96, 0.2, 'sawtooth', 0.05, 130); },
    lineSnap: function () { noiseBurst(0.12, 3200, 0.28, 0, 'highpass'); tone(1500, 0.25, 'square', 0.08, 300); },
    escape: function () { tone(520, 0.4, 'triangle', 0.14, 180); },
    catchFanfare: function (rarity) {
      const base = [523, 587, 659, 784, 1046][Math.min(4, rarity)] || 523;
      [0, 4, 7, 12].forEach(function (semi, i) {
        tone(base * Math.pow(2, semi / 12), 0.34, 'triangle', 0.2, null, i * 0.09);
      });
      noiseBurst(0.4, 800, 0.16, 0.05, 'lowpass');
    },
    coin: function () { tone(1568, 0.12, 'square', 0.09); tone(2093, 0.24, 'square', 0.09, null, 0.07); },
    denied: function () { tone(196, 0.22, 'square', 0.1, 147); },
    questDone: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.18, null, i * 0.1); }); },
    gull: function () { tone(1150, 0.28, 'sine', 0.045, 760); tone(1250, 0.24, 'sine', 0.04, 820, 0.3); },
    uiPop: function () { tone(660, 0.09, 'triangle', 0.1, 880); },
  };
})();
