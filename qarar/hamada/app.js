/* حمادة — the character on screen. Egyptian voice, mesh that reacts to touch,
   hands-free mic that repeats what he says, and a small local memory. */
(function () {
  const $ = id => document.getElementById(id);
  const BODY = 'assets/body/';
  const ME = {
    name: 'حمادة', file: 'zizo',
    eyes: [[33.1, 9.6], [48.2, 9.4]], zoneX: [.18, .75], feetX: [.10, .99]
  };

  /* ---------- what he knows about Zizo (local, offline) ---------- */
  const KEY = 'hamada.v1';
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { store = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }

  const FACTS = [
    'انت زياد عماد، وأنا بناديك زيزو.',
    'عيد ميلادك ١٦ يوليو.',
    'انت قاعد في إسكندرية.',
    'انت اللي سميتني حمادة. أنا كنت من غير اسم قبل كده.'
  ];
  const CAN = [
    'أنا مش بعرف أرد على أي سؤال. أنا اللي على الشاشة: بسمعك، وبكلّمك بصوتك، وبفتكر حاجات عنك.',
    'أعرف أتحرك لما تلمسني، وأعرف أسمعك وأعيد اللي قلته، وأعرف أفتكرك لما تفتحني تاني.',
    'مش بعرف أفتح لك نت ولا أرد على حد. اللي بعمله كله هنا، وأول ما تفتحني مرة بشتغل من غير نت.'
  ];
  const JOKES = [
    'مرة قلت لنفسي أنا مبسوط. قالي انت متأكد؟ قلت له اسألني بكرة.',
    'الفرق بيني وبينك إن انت بتتعب، وأنا بتفرج عليك وانت بتتعب.',
    'أنا مش كسول. أنا في وضع الاستعداد.',
    'لو الدنيا كانت سهلة، كان زماني بقيت تطبيق تاني.'
  ];
  const IDLE = [
    'قاعد معاك. مش مستعجل.',
    'لو حبيت تكلّمني، دوس على المايك.',
    'أنا هنا لو احتجتني.',
    'لمسني لو عايز أشوفك بتعمل إيه.'
  ];
  const MIC = ['هههه، ده صوتك؟', 'قلتها زي ما هي. بصوتي بقى.'];
  const WHO = 'أنا حمادة. أنا اللي بتكلم معاه على الشاشة دي، وبعد أول مرة بشتغل من غير نت.';
  /* one recorded file per line, in audio/say/. null means the clip is held back */
  const SAY = {
    when: ['greet-a-01', 'greet-a-02', 'greet-a-03', 'greet-a-04', 'greet-a-05'],
    first: 'greet-b-first',
    many: 'greet-b-many',
    facts: ['fact-01', 'fact-02', 'fact-03', 'fact-04'],
    can: ['can-01', 'can-02', 'can-03'],
    who: 'who-01',
    jokes: ['joke-01', 'joke-02', 'joke-03', 'joke-04'],
    idle: ['idle-01', 'idle-02', 'idle-03', 'idle-04'],
    mic: ['mic-01', 'mic-02']
  };
  const pickIdx = n => Math.floor(Math.random() * n);

  /* ---------- mesh ---------- */
  const MESH = { api: null, meta: null, on: false, pose: null, alpha: 0, target: 0, until: 0 };
  const POSE_NAMES = ['hit', 'dizzy', 'happy', 'eating', 'sleepy'];
  const M = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, vx: 0, vy: 0, vr: 0, vsx: 0, vsy: 0, sway: 0, swayT: 0, drag: null };
  const SPRING = 118, DAMP = 8.6;

  let mood = 'idle', pokes = 0, pokeT = 0, muted = false;
  let idleTimer = 0, blinkTimer = 0, bubbleT = 0, lastHit = 0;

  function impulse(o) {
    if (o.vx) M.vx += o.vx;
    if (o.vy) M.vy += o.vy;
    if (o.vr) M.vr += o.vr;
    if (o.vsx) M.vsx += o.vsx;
    if (o.vsy) M.vsy += o.vsy;
  }
  function spriteScale() {
    const r = $('charImg').getBoundingClientRect();
    return r.height ? Math.max(0.55, Math.min(1.5, r.height / 560)) : 1;
  }
  function stepMotion(dt) {
    const k = SPRING, d = DAMP;
    M.vx += (-k * M.x - d * M.vx) * dt; M.x += M.vx * dt;
    M.vy += (-k * M.y - d * M.vy) * dt; M.y += M.vy * dt;
    M.vr += (-k * M.rot - d * M.vr) * dt; M.rot += M.vr * dt;
    M.vsx += (-k * (M.sx - 1) - d * M.vsx) * dt; M.sx += M.vsx * dt;
    M.vsy += (-k * (M.sy - 1) - d * M.vsy) * dt; M.sy += M.vsy * dt;
    if (M.swayT > 0) {
      M.swayT = Math.max(0, M.swayT - dt);
      M.sway = Math.sin(performance.now() / 105) * 3.4 * Math.min(1, M.swayT / 1.4);
    } else M.sway = 0;
    M.x = Math.max(-70, Math.min(70, M.x));
    M.y = Math.max(-110, Math.min(110, M.y));
    M.rot = Math.max(-16, Math.min(16, M.rot));
    M.sx = Math.max(0.82, Math.min(1.18, M.sx));
    M.sy = Math.max(0.82, Math.min(1.18, M.sy));
    const el = $('charBody');
    if (!el) return;
    el.style.transform = 'translate3d(' + M.x.toFixed(2) + 'px,' + M.y.toFixed(2) + 'px,0) ' +
      'rotate(' + (M.rot + M.sway).toFixed(2) + 'deg) scale(' + M.sx.toFixed(3) + ',' + M.sy.toFixed(3) + ')';
  }
  function settle() { M.vx = M.vy = M.vr = M.vsx = M.vsy = 0; M.x = M.y = M.rot = 0; M.sx = M.sy = 1; M.swayT = 0; }

  /* ---------- audio ---------- */
  let actx = null, lastBuffer = null, srcNode = null, speechVoice = null;
  let curAudio = null, selfPlaying = false, pokeFlip = 0, idleFlip = 0;
  function ctx() {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; actx = new C(); }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function stopVoice() {
    selfPlaying = false;
    if (curAudio) { try { curAudio.pause(); curAudio.currentTime = 0; } catch (e) {} curAudio = null; }
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) {} }
  }
  /* the eight lines he recorded himself, one at a time */
  function playClip(role) {
    stopVoice();
    const a = new Audio('audio/voice/' + ME.file + '-' + role + '.m4a');
    curAudio = a; selfPlaying = true;
    a.onended = () => { selfPlaying = false; };
    a.onerror = () => { selfPlaying = false; };
    const p = a.play(); if (p && p.catch) p.catch(() => {});
    return true;
  }
  function tts(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ar-EG'; u.rate = 0.98; u.pitch = 0.95;
      if (speechVoice) u.voice = speechVoice;
      speechSynthesis.speak(u);
      selfPlaying = true;
      u.onend = () => { selfPlaying = false; };
    } catch (e) {}
  }
  function speak(text) {
    bubble(text);
    if (muted) return;
    stopVoice();
    tts(text);
  }
  /* a recorded line: play audio/say/<id>.m4a, keep the phone voice as the fallback */
  let unlocked = false, pendingSay = null;
  function playSayAudio(id, text, onEnd) {
    const fin = () => { selfPlaying = false; if (onEnd) onEnd(); };
    if (muted) { setTimeout(fin, Math.max(800, text.length * 55)); return; }
    stopVoice();
    const a = new Audio('audio/say/' + id + '.m4a');
    curAudio = a;
    selfPlaying = true;
    let done = false;
    const finish = () => { if (done) return; done = true; fin(); };
    a.onended = finish;
    a.onerror = () => { finish(); if (!muted) tts(text); };
    const p = a.play();
    if (p && p.catch) p.catch(() => {
      /* iOS blocks audio until the first touch: hold the line and play it then */
      if (!unlocked) { pendingSay = { id, text }; selfPlaying = false; return; }
      finish();
      if (!muted) tts(text);
    });
  }
  function sayText(id, text, onEnd) {
    bubble(text);
    if (id === null) { if (onEnd) setTimeout(onEnd, Math.max(800, text.length * 55)); return; }
    playSayAudio(id, text, onEnd);
  }
  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    try {
      const a = new Audio('audio/say/greet-a-02.m4a');
      a.volume = 0;
      const p = a.play();
      if (p && p.then) p.then(() => { a.pause(); }).catch(() => {});
    } catch (e) {}
    const q = pendingSay;
    if (q) { pendingSay = null; sayText(q.id, q.text); }
  }
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    const pickV = () => {
      const vs = speechSynthesis.getVoices() || [];
      speechVoice = vs.find(v => /ar[-_]EG/i.test(v.lang)) || vs.find(v => /^ar/i.test(v.lang)) || null;
    };
    pickV(); speechSynthesis.onvoiceschanged = pickV;
  }

  /* ---------- bubble ---------- */
  function bubble(t) {
    const b = $('bubble'); b.textContent = t; b.hidden = false;
    placeBubble();
    bubbleT = performance.now() + Math.max(2400, t.length * 95);
  }
  function placeBubble() {
    const b = $('bubble'), st = $('stage'), img = $('charImg');
    if (!b || !st || b.hidden) return;
    const S = st.getBoundingClientRect(), I = img.getBoundingClientRect();
    if (!S.width || !I.width) return;
    const M2 = 8;
    b.style.maxWidth = Math.min(340, S.width - M2 * 2) + 'px';
    const bw = b.offsetWidth, bh = b.offsetHeight;
    const cx = I.left - S.left + I.width / 2;
    let left = Math.max(M2, Math.min(S.width - bw - M2, cx - bw / 2));
    const headTop = I.top - S.top;
    let top, down = false;
    if (headTop - bh - 14 >= M2) top = headTop - bh - 14;
    else { down = true; top = Math.min(headTop + Math.min(I.height * 0.22, 130), S.height - bh - M2 - 6); }
    b.style.left = left + 'px'; b.style.top = Math.max(M2, top) + 'px';
    b.classList.toggle('down', down); b.classList.toggle('up', !down);
    b.style.setProperty('--tailx', Math.max(16, Math.min(bw - 16, cx - left)) + 'px');
  }
  function toast(t) {
    const el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(el._h); el._h = setTimeout(() => { el.hidden = true; }, 2800);
  }

  /* ---------- mesh wiring ---------- */
  function boxUV(x, y) {
    const m = MESH.meta && MESH.meta[ME.file];
    const r = $('charImg').getBoundingClientRect();
    if (!m || !r.width) return null;
    const kx = r.width / m.w, ky = r.height / m.h;
    const bx = r.left + m.box[0] * kx, by = r.top + m.box[1] * ky;
    const bw = (m.box[2] - m.box[0]) * kx, bh = (m.box[3] - m.box[1]) * ky;
    if (!bw || !bh) return null;
    return { u: (x - bx) / bw, v: (y - by) / bh };
  }
  function zoneOf(u, v) {
    if (v < 0.245) return Math.abs(u - 0.5) > 0.145 ? 'shoulder' : 'head';
    if (v < 0.63) return 'belly';
    return 'feet';
  }
  function startMesh() {
    const meta = MESH.meta && MESH.meta[ME.file];
    if (!meta || !window.TomMesh) { $('sprite').classList.add('nogl'); return; }
    $('sprite').classList.remove('nogl');
    if (!MESH.api) {
      MESH.api = TomMesh.create($('gl'));
      if (!MESH.api) { $('sprite').classList.add('nogl'); return; }
      MESH.api.onready = () => {
        POSE_NAMES.forEach(n => { const im = new Image(); im.src = BODY + ME.file + '-' + n + '.webp'; });
      };
    }
    MESH.api.setSprite({ imgW: meta.w, imgH: meta.h, box: meta.box });
    MESH.api.setImage('base', BODY + ME.file + '.webp');
    MESH.api.setImage('pose', null);
    MESH.on = true; MESH.pose = null; MESH.alpha = 0; MESH.target = 0; MESH.until = 0;
    layoutZones();
  }
  function showPose(name, ms) {
    if (!MESH.on || !MESH.api) return;
    const url = BODY + ME.file + '-' + name + '.webp';
    if (MESH.pose !== name) { MESH.pose = name; MESH.api.setImage('pose', url); }
    MESH.target = 1; MESH.alpha = 1;
    MESH.until = performance.now() + (ms || 900);
  }
  function stopPose() { MESH.target = 0; MESH.alpha = 0; MESH.until = 0; }

  /* ---------- reactions ---------- */
  function knock(zone, p) {
    const r = $('charImg').getBoundingClientRect();
    if (!r.width) return;
    const s = spriteScale();
    const api = MESH.on ? MESH.api : null;
    const dir = Math.max(-1, Math.min(1, (0.5 - p.u) * 3.2)) || (p.u < 0.5 ? 1 : -1);
    if (zone === 'head') {
      if (api) api.impulse(p.u, p.v, { ax: dir * 0.85, ay: 0.30, r: 0.17, spin: dir * 3.2, pu: 0.5, pv: 0.26 });
      impulse({ vx: dir * 260 * s, vr: dir * 70 * s });
    } else if (zone === 'shoulder') {
      if (api) api.impulse(p.u, p.v, { ax: dir * 1.15, ay: 0.12, r: 0.13, spin: dir * 1.6, pu: 0.5, pv: 0.24 });
      impulse({ vx: dir * 90 * s });
    } else if (zone === 'belly') {
      if (api) api.impulse(p.u, p.v, { ax: dir * 0.45, ay: 0.85, r: 0.21 });
      impulse({ vy: 200 * s, vx: dir * 90 * s });
    } else {
      if (api) api.impulse(p.u, p.v, { ax: dir * 0.30, ay: -0.60, r: 0.22 });
      impulse({ vy: -1250 * s, vx: dir * 240 * s, vsy: 0.08 });
    }
  }
  function wobble(kind) {
    const s = spriteScale();
    const api = MESH.on ? MESH.api : null;
    if (kind === 'happy') {
      if (api) api.impulse(0.5, 0.28, { ax: 0, ay: -0.55, r: 0.42 });
      impulse({ vy: -520 * s, vsx: 0.06, vsy: -0.05 });
      showPose('happy', 1900);
    } else if (kind === 'annoyed') {
      if (api) api.impulse(0.5, 0.30, { ax: 0.7, ay: 0, r: 0.45 });
      impulse({ vx: 520 * s, vr: -200 * s });
    } else if (kind === 'dizzy') {
      M.swayT = 3.0;
      if (api) api.impulse(0.5, 0.10, { ax: 0.6, ay: 0, r: 0.30, spin: 3.5, pu: 0.5, pv: 0.26 });
      impulse({ vr: 260 * s });
      showPose('dizzy', 2600);
    } else if (kind === 'eat') {
      if (api) api.impulse(0.5, 0.34, { ax: 0, ay: 0.80, r: 0.24 });
      impulse({ vy: 320 * s, vsx: 0.12, vsy: -0.10 });
      showPose('eating', 1800);
    }
  }
  function onZone(zone, px, py) {
    const now = performance.now();
    if (now - lastHit < 240) return;
    lastHit = now;
    const p = boxUV(px, py) || { u: 0.5, v: zone === 'head' ? 0.10 : (zone === 'belly' ? 0.35 : 0.92) };
    const z = (px || py) ? zoneOf(p.u, p.v) : zone;
    if (now - pokeT > 2600) pokes = 0;
    pokeT = now; pokes++;
    knock(z, p);
    if (pokes >= 5) {
      mood = 'dizzy'; wobble('dizzy'); playClip('annoyed'); pokes = 0;
      setTimeout(() => { if (mood === 'dizzy') mood = 'idle'; }, 3000);
    } else if (pokes >= 3) {
      mood = 'annoyed'; wobble('annoyed'); showPose('hit', 700); playClip('annoyed');
    } else {
      mood = 'idle'; showPose('hit', 520);
      playClip(z === 'belly' ? 'belly' : (z === 'feet' ? (pokeFlip++ % 2 ? 'poke2' : 'poke1') : 'head'));
    }
    idleTimer = performance.now() + 16000;
  }
  function onStroke() {
    if (mood === 'dizzy') return;
    wobble('happy'); playClip('stroke');
    idleTimer = performance.now() + 16000;
  }

  /* ---------- hands-free mic ---------- */
  let micStream = null, analyser = null, vadBuf = null, vadRAF = 0;
  let listening = false, speaking = false, rec = null, recChunks = [];
  let silenceMs = 0, speakMs = 0, playingUntil = 0, lastRms = 0;
  const THRESH = 0.020, SILENCE_MS = 520, MAX_MS = 8000;

  function setListen(on, hot) {
    const el = $('listen'); if (!el) return;
    el.classList.toggle('on', !!on);
    el.classList.toggle('hot', !!hot);
    el.textContent = on ? (hot ? 'بسمعك…' : 'سامعك') : 'المايك مقفول';
  }
  async function enableMic() {
    if (micStream) return true;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (e) { toast('محتاج إذن المايك عشان أسمعك'); return false; }
    const c = ctx();
    const src = c.createMediaStreamSource(micStream);
    analyser = c.createAnalyser();
    analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.4;
    src.connect(analyser);
    vadBuf = new Uint8Array(analyser.fftSize);
    return true;
  }
  function rms() {
    if (!analyser) return 0;
    analyser.getByteTimeDomainData(vadBuf);
    let sum = 0;
    for (let i = 0; i < vadBuf.length; i++) { const v = (vadBuf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / vadBuf.length);
  }
  function startUtterance() {
    if (rec || !micStream) return;
    const types = ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm', ''];
    let mime = '';
    for (const t of types) { if (!t || (window.MediaRecorder && MediaRecorder.isTypeSupported(t))) { mime = t; break; } }
    try { rec = mime ? new MediaRecorder(micStream, { mimeType: mime }) : new MediaRecorder(micStream); }
    catch (e) { rec = null; return; }
    recChunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
    rec.onstop = async () => {
      const blob = new Blob(recChunks, { type: (rec && rec.mimeType) || 'audio/mp4' });
      rec = null;
      if (!blob.size) return;
      try {
        lastBuffer = await ctx().decodeAudioData(await blob.arrayBuffer());
        $('btnReplay').hidden = false;
        playShifted();
      } catch (e) { toast('مقدرتش أسمع التسجيل'); }
    };
    try { rec.start(); } catch (e) { rec = null; }
    speaking = true; speakMs = 0; silenceMs = 0;
    setListen(true, true);
    $('btnMic').classList.add('rec');
  }
  function endUtterance() {
    speaking = false;
    $('btnMic').classList.remove('rec');
    setListen(listening, false);
    if (rec) { try { rec.stop(); } catch (e) {} }
  }
  function vadTick(ts) {
    vadRAF = requestAnimationFrame(vadTick);
    if (!analyser || !listening) return;
    const now = ts || performance.now();
    const level = rms();
    lastRms = level;
    if (selfPlaying || now < playingUntil) return;
    if (muted) return;
    if (!speaking) { if (level > THRESH) startUtterance(); return; }
    speakMs += 16;
    if (level > THRESH * 0.85) silenceMs = 0; else silenceMs += 16;
    if (silenceMs > SILENCE_MS || speakMs > MAX_MS) endUtterance();
  }
  async function toggleListen() {
    ctx();
    if (listening) {
      listening = false; endUtterance(); setListen(false, false);
      $('btnMic').querySelector('.mic-lbl').textContent = 'كلّمني';
      return;
    }
    const ok = await enableMic();
    if (!ok) return;
    listening = true; setListen(true, false);
    $('btnMic').querySelector('.mic-lbl').textContent = 'قافل السماع';
    if (!vadRAF) vadRAF = requestAnimationFrame(vadTick);
  }
  function playShifted() {
    if (!lastBuffer) return;
    const c = ctx();
    if (srcNode) { try { srcNode.stop(); } catch (e) {} }
    stopVoice();
    const s = c.createBufferSource();
    s.buffer = lastBuffer; s.playbackRate.value = 0.78;
    const g = c.createGain(); g.gain.value = 1;
    s.connect(g).connect(c.destination);
    s.start(); srcNode = s;
    playingUntil = performance.now() + (lastBuffer.duration / 0.78) * 1000 + 400;
    wobble('happy');
    const mi = pickIdx(MIC.length);
    setTimeout(() => sayText(SAY.mic[mi], MIC[mi]), lastBuffer.duration / 0.78 * 1000 + 260);
  }

  /* ---------- layout ---------- */
  function layoutZones() {
    const img = $('charImg'), st = $('stage'), sp = $('sprite');
    if (!img || !st) return;
    const r = img.getBoundingClientRect(), s = st.getBoundingClientRect();
    if (!r.width) return;
    if (sp) { sp.style.width = r.width + 'px'; sp.style.height = r.height + 'px'; }
    if (MESH.api) MESH.api.setView({ x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height });
    const zx = ME.zoneX, fx = ME.feetX;
    const bands = { head: [.015, .175, zx[0], zx[1]], belly: [.22, .47, .05, .95], feet: [.85, 1, fx[0], fx[1]] };
    document.querySelectorAll('#zones .zone').forEach(z => {
      const b = bands[z.dataset.zone]; if (!b) return;
      z.style.left = (r.left - s.left + b[2] * r.width) + 'px';
      z.style.top = (r.top - s.top + b[0] * r.height) + 'px';
      z.style.width = ((b[3] - b[2]) * r.width) + 'px';
      z.style.height = ((b[1] - b[0]) * r.height) + 'px';
    });
    const sh = $('charShadow');
    if (sh) { sh.style.left = (fx[0] * 100) + '%'; sh.style.width = ((fx[1] - fx[0]) * 100) + '%'; }
  }

  /* ---------- blink ---------- */
  function blink() {
    if (MESH.alpha > 0.15) return;
    const e = ME.eyes;
    [['lidL', e[0]], ['lidR', e[1]]].forEach(([id, p]) => {
      const n = $(id); if (!n) return;
      n.style.left = (p[0] - 3.25) + '%'; n.style.top = (p[1] - 1) + '%'; n.style.width = '6.5%';
      n.classList.add('on');
    });
    setTimeout(() => { $('lidL').classList.remove('on'); $('lidR').classList.remove('on'); }, 120);
  }

  /* ---------- what he can say ---------- */
  function greet() {
    const h = new Date().getHours();
    const wi = h < 5 ? 0 : h < 12 ? 1 : h < 18 ? 2 : h < 23 ? 3 : 4;
    const whenText = ['انت لسه صاحي؟', 'صباح الخير', 'إزيك النهاردة', 'مساء الخير', 'لسه صاحي؟'][wi];
    const n = (store.opens || 0);
    store.opens = n + 1;
    store.last = Date.now();
    save();
    const c = n === 0
      ? { id: SAY.first, text: 'دي أول مرة تفتحني.' }
      : n < 12
        ? { id: 'greet-b-' + (n + 1 < 10 ? '0' : '') + (n + 1), text: 'دي المرة رقم ' + (n + 1) + ' اللي تفتحني فيها.' }
        : { id: SAY.many, text: 'بقيت تفتحني كتير. أنا مش زعلان.' };
    const head = whenText + ' يا زيزو.';
    setTimeout(() => {
      bubble(head + ' ' + c.text);
      playSayAudio(SAY.when[wi], head, () => playSayAudio(c.id, c.text));
    }, 900);
  }
  const CHIPS = [
    { t: 'قولي حاجة عني', fn: () => { const i = pickIdx(FACTS.length); sayText(SAY.facts[i], FACTS[i]); } },
    { t: 'بتعرف تعمل إيه؟', fn: () => { const i = pickIdx(CAN.length); sayText(SAY.can[i], CAN[i]); } },
    { t: 'هات نكتة', fn: () => { wobble('happy'); const i = pickIdx(JOKES.length); sayText(SAY.jokes[i], JOKES[i]); } },
    { t: 'انت مين؟', fn: () => sayText(SAY.who, WHO) }
  ];
  function buildChips() {
    const w = $('chips'); w.innerHTML = '';
    CHIPS.forEach(c => {
      const b = document.createElement('button');
      b.className = 'chipbtn'; b.textContent = c.t;
      onTap(b, e => { if (e.stopPropagation) e.stopPropagation(); c.fn(); });
      w.appendChild(b);
    });
  }

  /* ---------- loop ---------- */
  let lastT = 0, fpsNow = 0, frames = 0, fpsT = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const now = ts || performance.now();
    const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
    lastT = now;
    frames++;
    if (now - fpsT > 1000) { fpsNow = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
    stepMotion(dt);
    if (MESH.on && MESH.api) {
      if (MESH.until && now > MESH.until) { MESH.target = 0; MESH.until = 0; }
      MESH.alpha = MESH.target;
      MESH.api.step(dt);
      MESH.api.draw(MESH.alpha);
    }
    if (now > blinkTimer) { blink(); blinkTimer = now + 2600 + Math.random() * 3200; }
    if (now > idleTimer) {
      if (!muted && !speaking) {
        const r = Math.random();
        if (r < 0.24 && MESH.on) showPose('sleepy', 4200);
        else if (r < 0.82) { const i = pickIdx(SAY.idle.length); sayText(SAY.idle[i], IDLE[i]); }
        else playClip(idleFlip++ % 2 ? 'idle2' : 'idle1');
      }
      idleTimer = now + 15000 + Math.random() * 9000;
    }
    if (bubbleT && now > bubbleT) { $('bubble').hidden = true; bubbleT = 0; }
  }

  /* ---------- wiring ---------- */
  function errLine(t) {
    let e = document.getElementById('errline');
    if (!e) { e = document.createElement('div'); e.id = 'errline'; e.className = 'errline'; $('stage').appendChild(e); }
    e.textContent = t;
  }
  window.addEventListener('error', ev => { try { errLine('err: ' + (ev.message || '?')); } catch (x) {} }, true);

  function onTap(el, fn) {
    let t = 0;
    const h = ev => {
      const now = Date.now();
      if (now - t < 450) return;
      t = now;
      if (ev.cancelable) ev.preventDefault();
      fn(ev);
    };
    el.addEventListener('touchstart', h, { passive: false });
    el.addEventListener('pointerdown', h);
    el.addEventListener('click', h);
  }

  function bind() {
    const wrap = $('charWrap');
    let gx = 0, gy = 0, gMoved = 0, gOn = false, touchAt = 0;
    function startG(x, y) {
      gx = x; gy = y; gMoved = 0; gOn = true;
      M.drag = { x, y, bx: M.x, by: M.y };
      M.vx = M.vy = 0;
    }
    function moveG(x, y) {
      if (!gOn) return;
      const dx = x - gx, dy = y - gy;
      gMoved += Math.abs(dx) + Math.abs(dy);
      gx = x; gy = y;
      if (M.drag) {
        const lim = 90;
        M.x = Math.max(-lim, Math.min(lim, M.drag.bx + (x - M.drag.x)));
        M.y = Math.max(-lim, Math.min(lim, M.drag.by + (y - M.drag.y)));
      }
    }
    function endG(x, y) {
      if (!gOn) return;
      gOn = false;
      const wasDrag = gMoved > 26;
      if (wasDrag) { M.vx = (x - gx) * 14; M.vy = (y - gy) * 14; }
      M.drag = null;
      if (gMoved > 110) { onStroke(); return; }
      if (!wasDrag) hitAt(x, y);
    }
    function hitAt(x, y) {
      const r = $('charImg').getBoundingClientRect();
      if (!r.width) return;
      const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
      if (fx < -0.3 || fx > 1.3 || fy < -0.25 || fy > 1.2) return;
      onZone(fy < 0.24 ? 'head' : (fy < 0.60 ? 'belly' : 'feet'), x, y);
    }
    wrap.addEventListener('touchstart', e => {
      touchAt = performance.now();
      const t = e.changedTouches[0];
      if (e.cancelable) e.preventDefault();
      startG(t.clientX, t.clientY);
    }, { passive: false });
    window.addEventListener('touchmove', e => {
      if (!gOn) return;
      const t = e.changedTouches[0];
      if (e.cancelable) e.preventDefault();
      moveG(t.clientX, t.clientY);
    }, { passive: false });
    window.addEventListener('touchend', e => { const t = e.changedTouches[0]; endG(t.clientX, t.clientY); });
    window.addEventListener('touchcancel', e => { const t = e.changedTouches[0] || { clientX: gx, clientY: gy }; endG(t.clientX, t.clientY); });

    const ptrBlocked = () => performance.now() - touchAt < 900;
    wrap.addEventListener('pointerdown', e => {
      if (ptrBlocked()) return;
      if (e.cancelable) e.preventDefault();
      startG(e.clientX, e.clientY);
    }, { passive: false });
    window.addEventListener('pointermove', e => { if (!ptrBlocked()) moveG(e.clientX, e.clientY); }, { passive: true });
    const ptrEnd = e => { if (!ptrBlocked()) endG(e.clientX, e.clientY); };
    window.addEventListener('pointerup', ptrEnd);
    window.addEventListener('pointercancel', ptrEnd);

    onTap($('btnMic'), () => { toggleListen(); });
    onTap($('btnReplay'), () => playShifted());
    onTap($('btnMute'), () => {
      muted = !muted; $('btnMute').textContent = muted ? '\uD83D\uDD07' : '\uD83D\uDD0A';
      if (muted) stopVoice();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) ctx();
      else if (speaking) endUtterance();
    });
    window.addEventListener('resize', () => { layoutZones(); placeBubble(); });
    window.addEventListener('orientationchange', () => setTimeout(() => { layoutZones(); placeBubble(); }, 260));
  }

  function boot() {
    bind(); buildChips(); loadVoices();
    const img = $('charImg');
    img.onload = () => { layoutZones(); startMesh(); };
    img.src = BODY + ME.file + '.webp';
    fetch('assets/body/meta.json').then(r => r.json()).then(m => {
      MESH.meta = m;
      startMesh();
    }).catch(() => {});
    requestAnimationFrame(loop);
    layoutZones();
    idleTimer = performance.now() + 14000;
    blinkTimer = performance.now() + 2500;
    ctx(); greet();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.__hamada = {
    mood: () => ({ mood, pokes, listening, speaking, hasBuffer: !!lastBuffer, fps: fpsNow,
      mesh: MESH.on, alpha: MESH.alpha, opens: store.opens || 0 }),
    mesh: () => (MESH.api ? MESH.api.info() : null),
    sample: (u, v) => (MESH.api ? MESH.api.sample(u, v) : null),
    poke: (u, v, o) => (MESH.api ? (MESH.api.impulse(u, v, o || { ax: .8, ay: 0, r: .16 }), true) : false),
    tapUV: (u, v) => {
      const m = MESH.meta && MESH.meta[ME.file];
      const r = $('charImg').getBoundingClientRect();
      if (!m || !r.width) return null;
      const kx = r.width / m.w, ky = r.height / m.h;
      const x = r.left + (m.box[0] + u * (m.box[2] - m.box[0])) * kx;
      const y = r.top + (m.box[1] + v * (m.box[3] - m.box[1])) * ky;
      onZone(zoneOf(u, v), x, y);
      return { x: Math.round(x), y: Math.round(y) };
    },
    pose: n => (n ? showPose(n, 6000) : stopPose()),
    say: t => speak(t),
    sayId: (id, t) => { playSayAudio(id, t || '', null); return true; },
    audio: () => (curAudio ? { file: (curAudio.src || '').split('/').pop(), t: Math.round(curAudio.currentTime * 100) / 100,
      d: Math.round((curAudio.duration || 0) * 100) / 100, paused: curAudio.paused } : null),
    chip: i => CHIPS[i].fn(),
    stroke: () => onStroke(),
    quiet: () => { muted = true; idleTimer = performance.now() + 9e8; stopVoice(); return true; },
    advance: ms => { if (!MESH.api) return 0; const n = Math.round(ms / 16.7); for (let i = 0; i < n; i++) MESH.api.step(0.0167); return n; },
    listen: () => toggleListen(),
    rms: () => lastRms
  };

  ['touchstart', 'pointerdown', 'click'].forEach(ev =>
    document.addEventListener(ev, unlockAudio, { passive: true }));

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();
