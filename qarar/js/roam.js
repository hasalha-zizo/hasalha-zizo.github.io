/* القرار — free-roam mode: third person, walking, proximity dialogue */
(function () {
  const S = window.STORY, W = window.WORLD, A = window.AUDIO;
  const $ = id => document.getElementById(id);
  const el = {
    canvas: $('gl'), subs: $('subs'), speaker: $('speaker'), subtext: $('subtext'),
    choice: $('choice'), choiceQ: $('choiceQ'), choiceOpts: $('choiceOpts'),
    title: $('title'), ending: $('ending'), endKicker: $('endKicker'), endTitle: $('endTitle'),
    endBody: $('endBody'), endStats: $('endStats'), loading: $('loading'),
    btnStart: $('btnStart'), btnContinue: $('btnContinue'), btnRestart: $('btnRestart'),
    btnMenu: $('btnMenu'), btnSound: $('btnSound'), btnSkip: $('btnSkip'),
    portrait: $('portrait'), portraitImg: $('portraitImg'),
    hint: $('hint'), act: $('actBtn'), stick: $('stick'), knob: $('stickKnob')
  };

  const ZONE_LABEL = { corridor: 'الكوريدور', room12: 'أوضة ١٢', station: 'الاستقبال', stairs: 'السلم' };
  const TALKABLE = { hussein: 1, askary: 1 };
  const POSTS = {
    hussein: { corridor: [0.95, -1.4, -2.2], station: [4.15, 5.15, -2.4], room12: [-3.05, -5.1, 0.5] },
    askary:  { corridor: [-0.95, 5.6, 2.6], station: [5.3, 4.15, -1.7], room12: [-5.35, -6.15, 1.5] },
    bowla:   { corridor: [0.35, -6.2, 0], station: [2.7, 3.0, 0], room12: [-6.3, -4.35, 0], stairs: [0.3, 13.1, 0] }
  };

  const state = { beat: null, flags: {}, history: [], mode: 'title', ended: null, zone: 'corridor' };
  const player = { x: 0, z: 9.2, rot: Math.PI, speed: 1.8, moving: false };
  const cam = { yaw: 0, pitch: 0.20, dist: 2.75, x: 0, y: 1.9, z: 12 };
  const input = { mx: 0, mz: 0, keys: {}, stickId: null, ox: 0, oy: 0, lookId: null, lx: 0, ly: 0 };
  let dlg = { open: false, beat: null, i: -1, t: 0, dur: 0 };
  let choiceOpen = false, armed = false, promptKind = '', booted = false, lastTs = 0;
  let fpsAvg = 60, frames = 0, fpsAcc = 0;
  let bowlaZ = -6.2, bowlaDir = 1, gagUntil = 0;
  let settings = { sound: true }, voManifest = null, portraits = {};

  /* ---------- save ---------- */
  function saveGame() {
    try { localStorage.setItem(S.SAVE_KEY, JSON.stringify({ beat: state.beat, flags: state.flags, history: state.history, at: Date.now() })); } catch (e) {}
  }
  function readSave() {
    try { const s = JSON.parse(localStorage.getItem(S.SAVE_KEY) || 'null'); return s && s.beat && S.BEATS[s.beat] ? s : null; } catch (e) { return null; }
  }
  function clearSave() { try { localStorage.removeItem(S.SAVE_KEY); } catch (e) {} }
  function loadSettings() {
    try { const s = JSON.parse(localStorage.getItem(S.SETTINGS_KEY) || '{}'); if (typeof s.sound === 'boolean') settings.sound = s.sound; } catch (e) {}
  }
  function saveSettings() { try { localStorage.setItem(S.SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {} }

  /* ---------- portraits + vo ---------- */
  function loadPortraits() {
    ['zizo', 'hussein', 'askary', 'bowla'].forEach(id => {
      const img = new Image();
      img.onload = () => { portraits[id] = img; };
      img.src = 'assets/characters/' + id + '.png';
    });
  }
  function loadVO() {
    fetch('audio/vo/manifest.json', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(j => { voManifest = new Set((j && j.files) || []); })
      .catch(() => { voManifest = new Set(); });
  }
  const hasVO = id => !!(voManifest && voManifest.has(id));

  /* ---------- subtitles ---------- */
  function showLine(line) {
    const img = portraits[line.who];
    if (img) { el.portraitImg.src = img.src; el.portrait.hidden = false; void el.portrait.offsetWidth; el.portrait.classList.add('on'); }
    else { el.portrait.classList.remove('on'); el.portrait.hidden = true; }
    const ch = S.CH[line.who] || S.CH.n;
    if (ch.name) { el.speaker.textContent = ch.name; el.speaker.classList.add('on'); }
    else el.speaker.classList.remove('on');
    el.subtext.textContent = line.text;
    el.subtext.classList.toggle('narr', line.who === 'n');
    el.subtext.classList.remove('on');
    void el.subtext.offsetWidth;
    el.subtext.classList.add('on');
  }
  function hideLine() {
    el.subtext.classList.remove('on');
    el.speaker.classList.remove('on');
    el.portrait.classList.remove('on');
  }

  /* ---------- world placement ---------- */
  function placeNpcs() {
    const keep = ['zizo'];
    for (const id in POSTS) {
      const post = POSTS[id][state.zone];
      if (post) {
        if (id === 'bowla') { bowlaZ = post[1]; }
        W.placeActor(id, post[0], post[1], post[2], 'idle');
        keep.push(id);
      }
    }
    W.placeActor('zizo', player.x, player.z, player.rot, 'idle');
    W.hideActorsExcept(keep);
  }
  function teleportPlayer(x, z, rot) {
    player.x = x; player.z = z; player.rot = rot == null ? player.rot : rot;
    W.placeActor('zizo', x, z, player.rot, 'idle');
  }

  /* ---------- story flow ---------- */
  function targetNpc(beat) {
    if (!beat || !beat.actors) return null;
    for (const k in beat.actors) if (TALKABLE[k]) return k;
    return null;
  }
  function setBeat(id) {
    const beat = S.BEATS[id];
    if (!beat) { showEnding({ key: 'e3', title: 'النهاية', body: ['…'] }); return; }
    state.beat = id;
    state.zone = beat.scene || 'corridor';
    placeNpcs();
    armed = true;
    dlg.open = false;
    hideLine();
    el.choice.hidden = true; choiceOpen = false;
    updateHint();
    saveGame();
  }
  function nextOf(beat) {
    if (!beat) return null;
    if (beat.next) return typeof beat.next === 'function' ? beat.next(state.flags) : beat.next;
    return null;
  }
  function afterBeat(beat) {
    if (beat.choice) { showChoice(beat); return; }
    if (beat.end) { showEnding(beat.end); return; }
    const nx = nextOf(beat);
    if (nx) setBeat(nx); else showEnding({ key: 'e3', title: 'النهاية', body: ['…'] });
  }

  function startConversation() {
    const beat = S.BEATS[state.beat];
    if (!beat || !armed) return;
    armed = false;
    el.act.hidden = true;
    el.hint.classList.remove('on');
    player.moving = false;
    A.amb(beat.amb || ['ac']);
    A.setMusic(beat.music == null ? 0.2 : beat.music);
    A.startMusic();
    if (beat.one) beat.one.forEach(n => A.one(n));
    dlg = { open: true, beat: state.beat, i: -1, t: 0, dur: 0 };
    nextLine();
  }
  function nextLine() {
    const beat = S.BEATS[dlg.beat];
    if (!beat) { dlg.open = false; return; }
    const lines = beat.lines || [];
    dlg.i++;
    if (dlg.i >= lines.length) {
      dlg.open = false;
      afterBeat(beat);
      return;
    }
    const ln = lines[dlg.i];
    showLine(ln);
    const vid = 'vo_' + dlg.beat + '_' + dlg.i;
    A.say(ln.text, ln.who, { id: hasVO(vid) ? vid : null, tts: (S.CH[ln.who] || {}).tts }, null);
    dlg.dur = Math.max(2.6, Math.min(9, ln.text.length * 0.082));
    dlg.t = 0;
  }
  function tapAdvance() {
    if (choiceOpen) return;
    if (dlg.open) { nextLine(); return; }
    if (gagUntil) { gagUntil = 0; hideLine(); }
  }

  function showChoice(beat) {
    if (choiceOpen) return;
    choiceOpen = true;
    A.one('sting');
    A.setMusic(Math.min(1, (beat.music || 0.4) + 0.25));
    el.choiceQ.textContent = beat.choice.q;
    el.choiceOpts.innerHTML = '';
    const opts = (beat.choice.opts || []).filter(o => !o.when || o.when(state.flags));
    opts.forEach(o => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.innerHTML = '<span>' + o.t + '</span>' + (o.tag ? '<span class="k">' + o.tag + '</span>' : '');
      b.addEventListener('click', ev => { ev.stopPropagation(); pick(o); });
      el.choiceOpts.appendChild(b);
    });
    el.choice.hidden = false;
  }
  function pick(opt) {
    if (!choiceOpen) return;
    choiceOpen = false;
    el.choice.hidden = true;
    A.one('tap');
    if (opt.set) for (const k in opt.set) state.flags[k] = opt.set[k];
    const beat = S.BEATS[state.beat];
    state.history.push({ q: (beat.choice || {}).q, t: opt.t, tag: opt.tag });
    saveGame();
    const nx = opt.next || nextOf(beat);
    if (nx) setBeat(nx);
  }

  function showEnding(end) {
    armed = false; dlg.open = false;
    A.setMusic(0.12);
    state.mode = 'ending';
    state.ended = end.key;
    clearSave();
    el.act.hidden = true;
    el.hint.classList.remove('on');
    setTimeout(() => {
      el.endKicker.textContent = 'النهاية';
      el.endTitle.textContent = end.title;
      el.endBody.innerHTML = (end.body || []).map(p => '<p>' + p + '</p>').join('') +
        (S.ENDING_GAG[end.key] ? '<p style="color:#8c949a;font-size:14px">' + S.ENDING_GAG[end.key] + '</p>' : '');
      const tags = state.history.map(h => h.tag).filter(Boolean);
      el.endStats.innerHTML = 'قراراتك: <b>' + state.history.length + '</b>' + (tags.length ? ' · ' + tags.join(' · ') : '');
      el.ending.hidden = false;
      el.title.hidden = true;
    }, 900);
  }

  /* ---------- hint + prompt ---------- */
  function updateHint() {
    const beat = S.BEATS[state.beat];
    if (!beat || !armed) { el.hint.classList.remove('on'); return; }
    const npc = targetNpc(beat);
    const here = W.zoneAt(player.x, player.z) === state.zone;
    let txt;
    if (!here) txt = 'روح ' + (ZONE_LABEL[state.zone] || '');
    else if (npc) txt = 'قرّب من ' + ((S.CH[npc] || {}).name || '');
    else txt = 'اضغط «كمّل»';
    el.hint.textContent = txt;
    el.hint.classList.add('on');
  }
  function updatePrompt() {
    const beat = S.BEATS[state.beat];
    if (!armed || !beat || dlg.open || choiceOpen) { el.act.hidden = true; return; }
    const here = W.zoneAt(player.x, player.z) === state.zone;
    const npc = targetNpc(beat);
    let ok = false, label = 'كمّل';
    if (here) {
      if (npc) {
        const a = W.actors[npc];
        if (a && a.visible) {
          const d = Math.hypot(a.position.x - player.x, a.position.z - player.z);
          ok = d < 2.5;
          label = 'اتكلم';
        }
      } else ok = true;
    }
    if (ok !== !el.act.hidden) el.act.hidden = !ok;
    if (ok && el.act.textContent !== label) el.act.textContent = label;
    promptKind = ok ? label : '';
    if (ok) el.hint.classList.remove('on');
  }

  /* ---------- input ---------- */
  function bindInput() {
    const stage = document.getElementById('stage');
    stage.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || e.target.closest('#choice') || e.target.closest('#title') || e.target.closest('#ending')) return;
      if (dlg.open || choiceOpen) { tapAdvance(); return; }
      const r = el.stick.getBoundingClientRect();
      const inStick = e.clientX < window.innerWidth * 0.5 && e.clientY > window.innerHeight * 0.45;
      if (inStick && input.stickId === null) {
        input.stickId = e.pointerId; input.ox = e.clientX; input.oy = e.clientY;
        el.knob.style.transform = 'translate(0,0)';
      } else if (input.lookId === null) {
        input.lookId = e.pointerId; input.lx = e.clientX; input.ly = e.clientY;
      }
    }, { passive: true });

    window.addEventListener('pointermove', e => {
      if (e.pointerId === input.stickId) {
        const dx = e.clientX - input.ox, dy = e.clientY - input.oy;
        const R = 52, m = Math.hypot(dx, dy) || 1, k = Math.min(1, R / m);
        const kx = dx * k, ky = dy * k;
        input.mx = kx / R; input.mz = -ky / R;
        el.knob.style.transform = 'translate(' + kx.toFixed(1) + 'px,' + ky.toFixed(1) + 'px)';
      } else if (e.pointerId === input.lookId) {
        cam.yaw -= (e.clientX - input.lx) * 0.006;
        cam.pitch = Math.max(-0.15, Math.min(0.75, cam.pitch + (e.clientY - input.ly) * 0.004));
        input.lx = e.clientX; input.ly = e.clientY;
      }
    }, { passive: true });

    const endPointer = e => {
      if (e.pointerId === input.stickId) { input.stickId = null; input.mx = 0; input.mz = 0; el.knob.style.transform = 'translate(0,0)'; }
      if (e.pointerId === input.lookId) input.lookId = null;
    };
    window.addEventListener('pointerup', endPointer, { passive: true });
    window.addEventListener('pointercancel', endPointer, { passive: true });

    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') input.keys.w = 1;
      if (k === 's' || k === 'arrowdown') input.keys.s = 1;
      if (k === 'a' || k === 'arrowleft') input.keys.a = 1;
      if (k === 'd' || k === 'arrowright') input.keys.d = 1;
      if (k === 'q') cam.yaw += 0.12;
      if (k === 'e') cam.yaw -= 0.12;
      if (k === ' ' || k === 'enter') { if (dlg.open) tapAdvance(); else if (!el.act.hidden) startConversation(); }
    });
    window.addEventListener('keyup', e => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') input.keys.w = 0;
      if (k === 's' || k === 'arrowdown') input.keys.s = 0;
      if (k === 'a' || k === 'arrowleft') input.keys.a = 0;
      if (k === 'd' || k === 'arrowright') input.keys.d = 0;
    });

    el.act.addEventListener('click', ev => { ev.stopPropagation(); startConversation(); });
    el.btnSkip.addEventListener('click', ev => { ev.stopPropagation(); tapAdvance(); });
  }

  /* ---------- movement + camera ---------- */
  function updatePlayer(dt) {
    if (dlg.open || choiceOpen) { input.mx = 0; input.mz = 0; }
    let mx = input.mx, mz = input.mz;
    if (input.keys.w) mz += 1;
    if (input.keys.s) mz -= 1;
    if (input.keys.a) mx -= 1;
    if (input.keys.d) mx += 1;
    let mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; mag = 1; }
    if (mag < 0.08) {
      if (player.moving) { player.moving = false; W.placeActor('zizo', player.x, player.z, player.rot, 'idle'); }
      return;
    }
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const rx = -fz, rz = fx;
    const vx = fx * mz + rx * mx, vz = fz * mz + rz * mx;
    const len = Math.hypot(vx, vz) || 1;
    const step = player.speed * mag * dt;
    let nx = player.x + (vx / len) * step;
    let nz = player.z + (vz / len) * step;
    const res = W.collide(nx, nz, 0.30);
    player.x = res[0]; player.z = res[1];
    const want = Math.atan2(vx / len, vz / len);
    let d = want - player.rot;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    player.rot += d * Math.min(1, dt * 11);
    player.moving = true;
    W.placeActor('zizo', player.x, player.z, player.rot, 'walk');
  }

  function updateCamera(dt) {
    const cy = Math.cos(cam.pitch), sy = Math.sin(cam.pitch);
    const wx = player.x + Math.sin(cam.yaw) * cam.dist * cy;
    const wz = player.z + Math.cos(cam.yaw) * cam.dist * cy;
    const wy = 1.38 + cam.dist * sy + 0.12;
    const res = W.collide(wx, wz, 0.34);
    const k = 1 - Math.exp(-dt * 12);
    cam.x += (res[0] - cam.x) * k;
    cam.y += (wy - cam.y) * k;
    cam.z += (res[1] - cam.z) * k;
    W.freeCamera(cam.x, cam.y, cam.z, player.x, 1.36, player.z);
  }

  function updateBowla(dt) {
    const a = W.actors.bowla;
    if (!a || !a.visible || state.zone !== 'corridor' || dlg.open) return;
    bowlaZ += bowlaDir * 0.55 * dt;
    if (bowlaZ > 8.5) { bowlaZ = 8.5; bowlaDir = -1; }
    if (bowlaZ < -9) { bowlaZ = -9; bowlaDir = 1; }
    W.placeActor('bowla', 0.35, bowlaZ, bowlaDir > 0 ? 0 : Math.PI, 'walk');
  }

  /* ---------- loop ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    frames++; fpsAcc += dt;
    if (fpsAcc > 1) { fpsAvg = frames / fpsAcc; frames = 0; fpsAcc = 0; }
    try {
      if (state.mode === 'play') {
        updatePlayer(dt);
        updateBowla(dt);
        updateCamera(dt);
        updatePrompt();
        if (dlg.open && !choiceOpen) {
          dlg.t += dt;
          if (dlg.t >= dlg.dur) nextLine();
        }
        if (gagUntil && performance.now() > gagUntil) { gagUntil = 0; hideLine(); }
      } else if (state.mode === 'title') {
        cam.yaw += dt * 0.05;
        updateCamera(dt);
      }
      W.update(dt);
      A.tickMusic(dt);
    } catch (e) { /* keep the loop alive */ }
  }

  /* ---------- flow ---------- */
  function startNew() {
    state.beat = null; state.flags = {}; state.history = []; state.ended = null; state.mode = 'play';
    clearSave();
    el.title.hidden = true; el.ending.hidden = true;
    teleportPlayer(0, 9.2, Math.PI);
    cam.yaw = 0; cam.pitch = 0.2;
    cam.x = 0; cam.y = 1.9; cam.z = 12;
    setBeat('a1');
    updateHint();
  }
  function continueGame() {
    const s = readSave();
    if (!s) return startNew();
    state.flags = s.flags || {}; state.history = s.history || []; state.mode = 'play';
    el.title.hidden = true; el.ending.hidden = true;
    teleportPlayer(0, 9.2, Math.PI);
    setBeat(s.beat);
  }
  function goMenu() {
    state.mode = 'title';
    el.ending.hidden = true; el.title.hidden = false;
    el.btnContinue.hidden = !readSave();
    A.setMusic(0.08); A.amb(['ac']);
    el.hint.classList.remove('on'); el.act.hidden = true;
  }

  /* ---------- boot ---------- */
  function boot() {
    if (booted) return;
    booted = true;
    loadSettings();
    A.setEnabled(settings.sound);
    el.btnSound.textContent = settings.sound ? '🔊' : '🔇';
    W.init(el.canvas);
    W.setLevel('hospital');
    loadPortraits(); loadVO();
    state.zone = 'corridor';
    placeNpcs();
    teleportPlayer(0, 9.2, Math.PI);
    bindInput();
    requestAnimationFrame(frame);
    setTimeout(() => el.loading.classList.add('gone'), 500);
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
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) A.suspend(); else A.resume();
    });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.__roam = {
    start: () => startNew(),
    state: () => JSON.parse(JSON.stringify({ beat: state.beat, zone: state.zone, mode: state.mode, armed, dlgOpen: dlg.open, choiceOpen })),
    pos: () => ({ x: +player.x.toFixed(2), z: +player.z.toFixed(2), rot: +player.rot.toFixed(2), camYaw: +cam.yaw.toFixed(2) }),
    walk: (mx, mz, sec) => { input.mx = mx; input.mz = mz; const n = Math.round((sec || 1) / 0.05); for (let i = 0; i < n; i++) { updatePlayer(0.05); updateCamera(0.05); } input.mx = 0; input.mz = 0; return window.__roam.pos(); },
    teleport: (x, z, rot) => { teleportPlayer(x, z, rot); return window.__roam.pos(); },
    tap: () => tapAdvance(),
    interact: () => { if (!el.act.hidden) { startConversation(); return true; } return false; },
    prompt: () => ({ hidden: el.act.hidden, label: el.act.textContent }),
    zone: () => W.zoneAt(player.x, player.z),
    fps: () => +fpsAvg.toFixed(1),
    beat: () => state.beat,
    setBeat: id => { setBeat(id); return state.beat; },
    tick: sec => { let t = 0; while (t < sec) { const d = Math.min(0.05, sec - t); if (state.mode === 'play') { updatePlayer(d); updateBowla(d); updateCamera(d); updatePrompt(); if (dlg.open) { dlg.t += d; if (dlg.t >= dlg.dur) nextLine(); } } W.update(d); A.tickMusic(d); t += d; } },
    choose: i => { const b = document.querySelectorAll('.opt'); if (b[i || 0]) b[i || 0].click(); },
    cam: (yaw, pitch) => { cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; }
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else window.addEventListener('DOMContentLoaded', boot);
})();
