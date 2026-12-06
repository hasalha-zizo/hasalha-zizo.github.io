/* القرار — audio. Synthesized SFX/music (WebAudio) + narration (VO files, TTS fallback). */
window.AUDIO = (function () {
  let ctx = null, master = null, musicBus = null, sfxBus = null, voiceBus = null;
  let ambNodes = [], musicNodes = null, musicTarget = 0, musicLevel = 0;
  let enabled = true, started = false;
  let arabicVoice = null;
  const VO_BASE = 'audio/vo/';
  let curAudio = null;

  function makeCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
    voiceBus = ctx.createGain(); voiceBus.gain.value = 1; voiceBus.connect(master);
    return ctx;
  }

  function unlock() {
    makeCtx();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    if (!started) {
      started = true;
      // prime speech synthesis on iOS (needs a gesture)
      try {
        if (window.speechSynthesis) {
          const u = new SpeechSynthesisUtterance(' ');
          u.volume = 0; window.speechSynthesis.speak(u);
        }
      } catch (e) {}
    }
  }

  /* ---------- noise ---------- */
  let noiseBuf = null;
  function noise() {
    if (noiseBuf) return noiseBuf;
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
    return noiseBuf;
  }

  /* ---------- ambience ---------- */
  function stopAmb() {
    ambNodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) {} });
    ambNodes = [];
  }

  function amb(kinds) {
    if (!ctx) return;
    stopAmb();
    (kinds || []).forEach(k => {
      if (k === 'ac') {
        const s = ctx.createBufferSource(); s.buffer = noise(); s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; f.Q.value = 0.6;
        const g = ctx.createGain(); g.gain.value = 0.16;
        s.connect(f); f.connect(g); g.connect(sfxBus); s.start();
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 58;
        const og = ctx.createGain(); og.gain.value = 0.05;
        o.connect(og); og.connect(sfxBus); o.start();
        ambNodes.push(s, o);
      } else if (k === 'monitor') {
        const tick = () => {
          if (!ctx) return;
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 1046;
          const g = ctx.createGain();
          const t = ctx.currentTime;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.07, t + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
          o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.16);
          const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 880;
          const g2 = ctx.createGain();
          g2.gain.setValueAtTime(0, t + 0.19);
          g2.gain.linearRampToValueAtTime(0.05, t + 0.196);
          g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.31);
          o2.connect(g2); g2.connect(sfxBus); o2.start(t + 0.19); o2.stop(t + 0.34);
        };
        tick();
        const id = setInterval(tick, 1150);
        ambNodes.push({ stop: () => clearInterval(id) });
      } else if (k === 'hum') {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 118;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
        const g = ctx.createGain(); g.gain.value = 0.028;
        o.connect(f); f.connect(g); g.connect(sfxBus); o.start();
        ambNodes.push(o);
      }
    });
  }

  /* ---------- one-shots ---------- */
  function one(name) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    if (name === 'flatline') {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 1000;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.05);
      g.gain.setValueAtTime(0.075, t + 2.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
      o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 4.3);
    } else if (name === 'phoneRing') {
      for (let r = 0; r < 3; r++) {
        const s = t + r * 1.9;
        [0, 0.42].forEach(off => {
          const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 460;
          const g = ctx.createGain(); g.gain.setValueAtTime(0, s + off);
          g.gain.linearRampToValueAtTime(0.09, s + off + 0.02);
          g.gain.setValueAtTime(0.09, s + off + 0.26);
          g.gain.exponentialRampToValueAtTime(0.0001, s + off + 0.32);
          o.connect(g); g.connect(sfxBus); o.start(s + off); o.stop(s + off + 0.34);
        });
      }
    } else if (name === 'sting') {
      // decision hit: low boom + noise sweep
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.9);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 1.45);
      const s = ctx.createBufferSource(); s.buffer = noise(); s.loop = false;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.75);
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0, t);
      ng.gain.linearRampToValueAtTime(0.11, t + 0.6); ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      s.connect(f); f.connect(ng); ng.connect(sfxBus); s.start(t); s.stop(t + 1.2);
    } else if (name === 'tap') {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 320;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.14);
    } else if (name === 'step') {
      const s = ctx.createBufferSource(); s.buffer = noise();
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.6;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 0.16);
    }
  }

  /* ---------- music bed ---------- */
  const CHORDS = [[110, 164.8, 220, 261.6], [87.3, 130.8, 174.6, 220], [73.4, 110, 146.8, 174.6], [82.4, 123.5, 164.8, 207.7]];
  function startMusic() {
    if (musicNodes || !ctx) return;
    const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(musicBus);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 640; lp.Q.value = 0.7;
    lp.connect(g);
    const oscs = [];
    CHORDS[0].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'sine' : 'sawtooth';
      o.frequency.value = f;
      o.detune.value = i === 0 ? 0 : (i - 2) * 6;
      const og = ctx.createGain();
      og.gain.value = i === 0 ? 0.42 : 0.05;
      o.connect(og); og.connect(lp); o.start();
      oscs.push({ o, og });
    });
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.05;
    const lfoG = ctx.createGain(); lfoG.gain.value = 150;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    musicNodes = { g, oscs, lp, chord: 0, nextAt: ctx.currentTime + 9 };
    g.gain.setTargetAtTime(0.6, ctx.currentTime, 2.5);
  }

  function setMusic(level) {
    musicTarget = Math.max(0, Math.min(1, level));
  }

  function tickMusic(dt) {
    if (!ctx || !musicNodes) return;
    musicLevel += (musicTarget - musicLevel) * Math.min(1, dt * 0.6);
    musicBus.gain.value = musicLevel * 0.42;
    if (ctx.currentTime > musicNodes.nextAt) {
      musicNodes.nextAt = ctx.currentTime + 9;
      musicNodes.chord = (musicNodes.chord + 1) % CHORDS.length;
      const ch = CHORDS[musicNodes.chord];
      musicNodes.oscs.forEach((x, i) => x.o.frequency.setTargetAtTime(ch[i], ctx.currentTime, 1.6));
    }
  }

  /* ---------- narration ---------- */
  function pickVoice() {
    if (!window.speechSynthesis) return null;
    const vs = window.speechSynthesis.getVoices() || [];
    const ar = vs.filter(v => /^ar/i.test(v.lang));
    if (!ar.length) return null;
    return ar.find(v => /ar[-_]EG/i.test(v.lang)) || ar.find(v => /Maged|Majed|Arabic/i.test(v.name)) || ar[0];
  }
  if (window.speechSynthesis) {
    pickVoice();
    window.speechSynthesis.onvoiceschanged = () => { arabicVoice = pickVoice(); };
  }

  let lineToken = 0;
  function say(text, who, opts, onDone) {
    opts = opts || {};
    if (!enabled) { if (onDone) setTimeout(onDone, 300); return; }
    const token = ++lineToken;
    stopVoice();
    const id = opts.id;
    // 1) recorded narration if present
    if (id) {
      const tryNext = (exts) => {
        if (!exts.length) { tts(); return; }
        const a = new Audio(VO_BASE + id + '.' + exts[0]);
        a.preload = 'auto';
        let done = false;
        const fail = () => { if (!done) { done = true; tryNext(exts.slice(1)); } };
        a.onerror = fail;
        a.oncanplaythrough = () => {
          if (token !== lineToken) return;
          done = true; curAudio = a;
          a.volume = 0.95;
          a.play().catch(fail);
          if (onDone) a.onended = onDone;
        };
        setTimeout(() => { if (!done && a.readyState < 2) fail(); }, 1200);
      };
      tryNext(['m4a', 'mp3', 'wav']);
      return;
    }
    tts();

    function tts() {
      if (!window.speechSynthesis) { if (onDone) setTimeout(onDone, 200); return; }
      const u = new SpeechSynthesisUtterance(text);
      const t = opts.tts || {};
      u.lang = 'ar-EG';
      u.rate = t.rate || 0.95;
      u.pitch = t.pitch || 1;
      u.volume = 1;
      if (arabicVoice) u.voice = arabicVoice;
      u.onend = () => { if (onDone) onDone(); };
      try { window.speechSynthesis.speak(u); } catch (e) { if (onDone) onDone(); }
    }
  }

  function stopVoice() {
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    if (curAudio) { try { curAudio.pause(); } catch (e) {} curAudio = null; }
  }

  function setEnabled(v) {
    enabled = v;
    if (master) master.gain.value = v ? 0.9 : 0;
    if (!v) stopVoice();
    if (ctx && ctx.state === 'suspended' && v) ctx.resume();
  }

  function suspend() { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} if (ctx) ctx.suspend(); }
  function resume() { if (ctx) ctx.resume(); }

  return {
    unlock, amb, one, setMusic, tickMusic, startMusic, say, stopVoice, setEnabled, suspend, resume,
    get enabled() { return enabled; },
    get ctx() { return ctx; }
  };
})();
