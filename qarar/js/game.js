/* القرار — engine */
(function () {
  const S = window.STORY, W = window.WORLD, A = window.AUDIO;
  const $ = id => document.getElementById(id);
  const el = {
    canvas: $('gl'), subs: $('subs'), speaker: $('speaker'), subtext: $('subtext'),
    choice: $('choice'), choiceQ: $('choiceQ'), choiceOpts: $('choiceOpts'),
    title: $('title'), ending: $('ending'), endKicker: $('endKicker'), endTitle: $('endTitle'),
    endBody: $('endBody'), endStats: $('endStats'), loading: $('loading'),
    btnStart: $('btnStart'), btnContinue: $('btnContinue'), btnRestart: $('btnRestart'),
    btnMenu: $('btnMenu'), btnSound: $('btnSound'), btnSkip: $('btnSkip'), tap: $('btnTap'),
    portrait: $('portrait'), portraitImg: $('portraitImg')
  };

  let state = { beat: null, flags: {}, history: [], ended: null };
  let timeline = [], beatT = 0, total = 0, lineIdx = -1, paused = false, playing = false;
  let choiceOpen = false, gagUntil = 0, lastTs = 0, booted = false;
  let settings = { sound: true };
  let voManifest = null;
  let portraits = {};

  /* ---------- save / settings ---------- */
  function loadSettings() {
    try { const s = JSON.parse(localStorage.getItem(S.SETTINGS_KEY) || '{}'); if (typeof s.sound === 'boolean') settings.sound = s.sound; } catch (e) {}
  }
  function saveSettings() { try { localStorage.setItem(S.SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {} }
  function saveGame() {
    try { localStorage.setItem(S.SAVE_KEY, JSON.stringify({ beat: state.beat, flags: state.flags, history: state.history, at: Date.now() })); } catch (e) {}
  }
  function readSave() {
    try { const s = JSON.parse(localStorage.getItem(S.SAVE_KEY) || 'null'); return s && s.beat && S.BEATS[s.beat] ? s : null; } catch (e) { return null; }
  }
  function clearSave() { try { localStorage.removeItem(S.SAVE_KEY); } catch (e) {} }

  /* ---------- portraits (drop-in from the character task) ---------- */
  function loadPortraits() {
    ['zizo', 'hussein', 'askary', 'bowla'].forEach(id => {
      const img = new Image();
      img.onload = () => {
        portraits[id] = img;
        try { const t = new THREE.Texture(img); t.needsUpdate = true; t.encoding = THREE.sRGBEncoding; W.setFace(id, t); } catch (e) {}
      };
      img.src = 'assets/characters/' + id + '.png';
    });
  }

  /* ---------- voice-over manifest ---------- */
  function loadVO() {
    fetch('audio/vo/manifest.json', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(j => { voManifest = new Set((j && j.files) || []); })
      .catch(() => { voManifest = new Set(); });
  }
  function hasVO(id) { return !!(voManifest && voManifest.has(id)); }

  /* ---------- subtitles ---------- */
  function showPortrait(who) {
    const img = portraits[who];
    if (!img) { el.portrait.classList.remove('on'); el.portrait.hidden = true; return; }
    el.portraitImg.src = img.src;
    el.portrait.hidden = false;
    void el.portrait.offsetWidth;
    el.portrait.classList.add('on');
  }

  function showLine(line) {
    const ch = S.CH[line.who] || S.CH.n;
    showPortrait(line.who);
    if (ch.name) { el.speaker.textContent = ch.name; el.speaker.classList.add('on'); }
    else el.speaker.classList.remove('on');
    el.subtext.textContent = line.text;
    el.subtext.classList.toggle('narr', line.who === 'n');
    el.subtext.classList.remove('on');
    // force reflow so the transition replays
    void el.subtext.offsetWidth;
    el.subtext.classList.add('on');
  }
  function hideLine() {
    el.subtext.classList.remove('on');
    el.speaker.classList.remove('on');
    el.portrait.classList.remove('on');
  }

  function lineDur(text) { return Math.max(2.7, Math.min(10, text.length * 0.082)); }

  /* ---------- beat playback ---------- */
  function buildTimeline(beat) {
    const lines = beat.lines || [];
    let t = 0, events = [];
    lines.forEach((ln, i) => {
      const at = ln.at != null ? ln.at : t;
      const d = lineDur(ln.text);
      events.push({ t: at, type: 'line', i, line: ln, d });
      t = Math.max(t, at + d + 0.45);
    });
    const end = (beat.choice && !lines.length) ? 1.0 : Math.max(beat.dur || 0, t + 0.9);
    return { events, end };
  }

  function playBeat(id, opts) {
    const beat = S.BEATS[id];
    if (!beat) { console.warn('missing beat', id); return; }
    opts = opts || {};
    state.beat = id;
    hideLine();
    el.choice.hidden = true; choiceOpen = false;
    el.tap.style.pointerEvents = 'auto';

    W.setScene(beat.scene);
    W.applyActors(beat.actors, beat.dur || 6, !!opts.snap);
    W.setCamera(beat.cam, beat.dur || 8, beat.follow || null);
    A.amb(beat.amb || ['ac']);
    A.setMusic(beat.music == null ? 0.2 : beat.music);
    A.startMusic();
    if (beat.one) beat.one.forEach(n => A.one(n));

    const tl = buildTimeline(beat);
    timeline = tl.events; total = tl.end; beatT = 0; lineIdx = -1;
    playing = true; paused = false;
    saveGame();
  }

  function nextBeatFrom(beat, key) {
    if (beat.choice) return null;
    if (beat.next) return typeof beat.next === 'function' ? beat.next(state.flags) : beat.next;
    return null;
  }

  function stepTimeline(dt) {
    if (!playing || paused) return;
    beatT += dt;
    const beat = S.BEATS[state.beat];
    for (let i = lineIdx + 1; i < timeline.length; i++) {
      const ev = timeline[i];
      if (beatT >= ev.t) {
        lineIdx = i;
        showLine(ev.line);
        const vid = 'vo_' + state.beat + '_' + i;
        A.say(ev.line.text, ev.line.who, { id: hasVO(vid) ? vid : null, tts: (S.CH[ev.line.who] || {}).tts }, null);
      } else break;
    }
    if (beatT >= total - 0.02) {
      playing = false;
      if (beat.choice) showChoice(beat);
      else finishBeat(beat);
    }
  }

  function finishBeat(beat) {
    if (beat.end) { showEnding(beat.end); return; }
    const nx = nextBeatFrom(beat);
    if (nx) playBeat(nx);
    else showEnding({ key: 'e3', title: 'النهاية', body: ['…'] });
  }

  /* ---------- choices ---------- */
  function showChoice(beat) {
    if (choiceOpen) return;
    choiceOpen = true;
    A.one('sting');
    A.setMusic(Math.min(1, (beat.music || 0.4) + 0.25));
    el.choiceQ.textContent = beat.choice.q;
    el.choiceOpts.innerHTML = '';
    const opts = (beat.choice.opts || []).filter(o => !o.when || o.when(state.flags));
    opts.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.innerHTML = '<span>' + o.t + '</span>' + (o.tag ? '<span class="k">' + o.tag + '</span>' : '');
      b.addEventListener('click', ev => { ev.stopPropagation(); pick(o); });
      el.choiceOpts.appendChild(b);
    });
    el.choice.hidden = false;
    el.tap.style.pointerEvents = 'none';
  }

  function pick(opt) {
    if (!choiceOpen) return;
    choiceOpen = false;
    el.choice.hidden = true;
    el.tap.style.pointerEvents = 'auto';
    A.one('tap');
    if (opt.set) for (const k in opt.set) state.flags[k] = opt.set[k];
    state.history.push({ q: (S.BEATS[state.beat].choice || {}).q, t: opt.t, tag: opt.tag });
    saveGame();
    const beat = S.BEATS[state.beat];
    const nx = opt.next || nextBeatFrom(beat);
    if (nx) playBeat(nx);
  }

  /* ---------- endings ---------- */
  function showEnding(end) {
    playing = false; paused = true;
    A.setMusic(0.12);
    state.ended = end.key;
    clearSave();
    setTimeout(() => {
      el.endKicker.textContent = 'النهاية';
      el.endTitle.textContent = end.title;
      el.endBody.innerHTML = (end.body || []).map(p => '<p>' + p + '</p>').join('') +
        (S.ENDING_GAG[end.key] ? '<p style="color:#8c949a;font-size:14px">' + S.ENDING_GAG[end.key] + '</p>' : '');
      const tags = state.history.map(h => h.tag).filter(Boolean);
      el.endStats.innerHTML = 'قراراتك: <b>' + state.history.length + '</b>' + (tags.length ? ' · ' + tags.join(' · ') : '');
      el.ending.hidden = false;
      el.btnContinue.hidden = true;
      el.title.hidden = true;
    }, 900);
  }

  /* ---------- flow ---------- */
  function startNew() {
    state = { beat: null, flags: {}, history: [], ended: null };
    clearSave();
    el.title.hidden = true;
    el.ending.hidden = true;
    playBeat('a1', { snap: true });
  }

  function continueGame() {
    const s = readSave();
    if (!s) return startNew();
    state = { beat: null, flags: s.flags || {}, history: s.history || [], ended: null };
    el.title.hidden = true;
    el.ending.hidden = true;
    playBeat(s.beat, { snap: true });
  }

  function goMenu() {
    playing = false;
    el.ending.hidden = true;
    el.title.hidden = false;
    A.setMusic(0.08);
    A.amb(['ac']);
    W.setScene('corridor');
    W.applyActors({}, 0.1, true);
    W.setCamera([{ p: [0, 1.62, 9], l: [0, 1.45, 1] }, { p: [0, 1.6, 6], l: [0, 1.42, -2] }], 22);
    el.btnContinue.hidden = !readSave();
  }

  /* ---------- input ---------- */
  function onTap(e) {
    if (!playing || paused || choiceOpen) return;
    const beat = S.BEATS[state.beat];
    // بوله easter egg
    if (beat && beat.actors && beat.actors.bowla) {
      const r = el.canvas.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = -((e.clientY - r.top) / r.height) * 2 + 1;
      if (W.pickBowla(nx, ny)) { sayBowla(beat.scene); return; }
    }
    // skip ahead
    const nextLine = timeline.find((ev, i) => i > lineIdx && ev.t > beatT + 0.15);
    if (nextLine) { beatT = nextLine.t - 0.01; }
    else { beatT = Math.max(beatT, total - 0.05); }
  }

  function sayBowla(scene) {
    const text = S.BOWLA[scene] || S.BOWLA.corridor;
    el.speaker.textContent = 'بوله';
    el.speaker.classList.add('on');
    el.subtext.textContent = text;
    el.subtext.classList.add('on');
    A.say(text, 'bowla', { tts: S.CH.bowla.tts });
    gagUntil = performance.now() + 4200;
    A.one('tap');
  }

  /* ---------- loop ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    try {
      W.update(dt);
      A.tickMusic(dt);
      if (playing && !paused) stepTimeline(dt);
      if (gagUntil && performance.now() > gagUntil) {
        gagUntil = 0;
        if (playing && !choiceOpen) hideLine();
      }
    } catch (e) { /* never let one bad frame kill the loop */ }
  }

  /* ---------- boot ---------- */
  function boot() {
    if (booted) return;
    booted = true;
    loadSettings();
    A.setEnabled(settings.sound);
    el.btnSound.textContent = settings.sound ? '🔊' : '🔇';
    W.init(el.canvas);
    loadPortraits();
    loadVO();
    W.setScene('corridor');
    W.setCamera([{ p: [0, 1.62, 9], l: [0, 1.45, 1] }, { p: [0, 1.6, 6], l: [0, 1.42, -2] }], 22);
    requestAnimationFrame(frame);
    setTimeout(() => el.loading.classList.add('gone'), 450);
    el.btnContinue.hidden = !readSave();

    el.btnStart.addEventListener('click', () => { A.unlock(); startNew(); });
    el.btnContinue.addEventListener('click', () => { A.unlock(); continueGame(); });
    el.btnRestart.addEventListener('click', () => { A.unlock(); startNew(); });
    el.btnMenu.addEventListener('click', goMenu);
    el.btnSound.addEventListener('click', ev => {
      ev.stopPropagation();
      settings.sound = !settings.sound; saveSettings();
      A.setEnabled(settings.sound);
      el.btnSound.textContent = settings.sound ? '🔊' : '🔇';
      if (settings.sound) { A.unlock(); A.startMusic(); }
    });
    el.btnSkip.addEventListener('click', ev => {
      ev.stopPropagation();
      if (!playing || paused) return;
      beatT = Math.max(beatT, total - 0.05);
    });
    el.tap.addEventListener('click', onTap);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { A.suspend(); } else { A.resume(); }
    });
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  window.__qarar = {
    play: id => playBeat(id, { snap: true }),
    pick: i => { const o = document.querySelectorAll('.opt'); if (o[i || 0]) o[i || 0].click(); },
    flags: f => Object.assign(state.flags, f || {}),
    state: () => JSON.parse(JSON.stringify(state)),
    beat: () => state.beat,
    total: () => total,
    tick: sec => { let t = 0; while (t < sec) { const d = Math.min(0.05, sec - t); stepTimeline(d); A.tickMusic(d); W.update(d); t += d; } },
    dbg: () => ({ playing, paused, beatT, total, choiceOpen, tl: timeline.length, opts: (S.BEATS[state.beat].choice || {}).opts ? S.BEATS[state.beat].choice.opts.length : -1 })
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else window.addEventListener('DOMContentLoaded', boot);
})();
