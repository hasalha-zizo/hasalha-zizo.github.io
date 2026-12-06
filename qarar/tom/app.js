/* القرار — اتكلم: 2D sprite character, physics reactions, hands-free mic */
(function () {
  const $ = id => document.getElementById(id);
  const BODY = 'assets/body/';   // full-body renders drop in here; portraits are the fallback

  const CHARS = {
    zizo: { name: 'زيزو', portrait: 'assets/characters/zizo.png', body: BODY + 'zizo.webp',
      pitch: .95, rate: .98, ownVoice: 1, eyes: [[33.1, 9.6], [48.2, 9.4]], zoneX: [.18, .75], feetX: [.10, .99],
      lines: { idle: ['أنا مش نايم. أنا بفكر وأنا مغمض.', 'الشيفت لسه ما خلصش؟', 'حد يسألني حاجة عشان أهرب من الشغل.'],
        head: ['أيوه… في دماغي شغل كتير.', 'ماتخبطش على دماغي، فيها دين.'],
        belly: ['مش جعان. مش فاضي أكون جعان.', 'لو فتحت ثلاجة التمريض هتلاقي حتة جبنة.'],
        feet: ['أنا واقف من ٩ ساعات.', 'ماتلمسش الجزمة، دي بتشتغل أكتر مني.'],
        annoyed: ['كفاية بجد.', 'بقولك إيه، أنا مش مزاج.'],
        dizzy: ['الدنيا بتلف… زي الشيفت.', 'أنا مش لاحق. سيبني.'],
        happy: ['أهو ده الكلام.', 'كده أنا مبسوط. متزودش بقى.'] } },
    hussein: { name: 'محمد حسين', portrait: 'assets/characters/hussein.png', body: BODY + 'hussein.webp',
      pitch: 1.12, rate: 1.04, eyes: [[32.6, 10.2], [47.2, 10.0]], zoneX: [.12, .62], feetX: [.01, .99],
      lines: { idle: ['ماتقلقش، أنا واقف معاك.', 'الشيفت ده طويل، بس بنعديه.'],
        head: ['إيه يا عم، في حاجة؟'], belly: ['أنا كنت جعان قبل ما تشوفني.'], feet: ['أنا بجري أكتر من الدكاترة.'],
        annoyed: ['خلاص يا زيزو، بجد.'], dizzy: ['لا لا، أنا بدوخ.'], happy: ['أهو ده اللي أنا عايزه.'] } },
    askary: { name: 'مصطفى العسكري', portrait: 'assets/characters/askary.png', body: BODY + 'askary.webp',
      pitch: .72, rate: .84, eyes: [[26.7, 9.3], [41.1, 9.0]], zoneX: [.15, .62], feetX: [.04, .99],
      lines: { idle: ['الوقت بيمشي، والفلوس بتقف.', 'أنا مش بطلب كتير. بطلب اللي ليا.'],
        head: ['ماتلمسش دماغي. أنا بفكر.'], belly: ['أنا مش بضحك على الحاجات دي.'], feet: ['أنا واقف على أرض صلبة.'],
        annoyed: ['أنا صبري مش طويل.'], dizzy: ['أنا مش بدوخ. أنا بس بستنى.'], happy: ['أه، كده أنا راضي.'] } },
    bowla: { name: 'بوله', portrait: 'assets/characters/bowla.png', body: BODY + 'bowla.webp',
      pitch: 1.4, rate: 1.14, eyes: [[40.0, 10.0], [50.6, 9.8]], zoneX: [.24, .66], feetX: [.22, .99],
      lines: { idle: ['أنا كنت ماشي هنا قبل ما المستشفى تتبني.', 'محدش عارف أنا بشتغل إيه هنا. ولا أنا.'],
        head: ['فوق هنا مفيش حاجة. أنا دوّرت.'], belly: ['أنا مش جعان. أنا بحب القهوة اللي مش بشربها.'], feet: ['أنا ماشي في نفس المكان من الصبح.'],
        annoyed: ['أنا مش زعلان. أنا بس مش موجود.'], dizzy: ['المكان هو اللي لف.'], happy: ['أنا مبسوط. مش عارف ليه.'] } }
  };
  const ORDER = ['zizo', 'hussein', 'askary', 'bowla'];

  let cur = null, mood = 'idle', pokes = 0, pokeT = 0;
  let muted = false, idleTimer = 0, blinkTimer = 0, bubbleT = 0;
  let actx = null, lastBuffer = null, srcNode = null;
  let speechVoice = null, pokeFlip = 0, idleFlip = 0;

  /* ---------- deformable sprite ---------- */
  const MESH = { api: null, meta: null, on: false, pose: null, alpha: 0, target: 0, until: 0 };
  const POSE_NAMES = ['hit', 'dizzy', 'happy', 'eating', 'sleepy'];

  /* ---------- physics motion ---------- */
  /* the sprite is moved by a spring: an impulse throws it, the spring pulls it back */
  const M = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, vx: 0, vy: 0, vr: 0, vsx: 0, vsy: 0, sway: 0, swayT: 0, drag: null };
  const SPRING = 118, DAMP = 8.6;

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
      const amp = 3.4 * Math.min(1, M.swayT / 1.4);
      M.sway = Math.sin(performance.now() / 105) * amp;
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

  /* where the finger lands decides what moves: the mesh takes the hit locally,
     the whole body only drifts a little */
  function boxUV(x, y) {
    const m = MESH.meta && MESH.meta[cur];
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
    } else if (kind === 'hurt') impulse({ vx: 800 * s, vr: 240 * s });
    else if (kind === 'eat') {
      if (api) api.impulse(0.5, 0.34, { ax: 0, ay: 0.80, r: 0.24 });
      impulse({ vy: 320 * s, vsx: 0.12, vsy: -0.10 });
      showPose('eating', 1800);
    }
  }

  /* ---------- audio ---------- */
  function ctx() {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; actx = new C(); }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  const VOICE_MAP = { poke: ['poke1', 'poke2'], head: ['head'], belly: ['belly'], feet: ['belly'],
    annoyed: ['annoyed'], dizzy: ['annoyed'], happy: ['stroke'], idle: ['idle1', 'idle2'] };

  let curAudio = null, lastVoiceAt = 0, selfPlaying = false;
  function stopVoice() {
    selfPlaying = false;
    if (curAudio) { try { curAudio.pause(); curAudio.currentTime = 0; } catch (e) {} curAudio = null; }
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) {} }
  }
  function playVoice(cat) {
    const list = VOICE_MAP[cat];
    if (!list || !cur) return false;
    let role = list[0];
    if (cat === 'poke') role = list[pokeFlip++ % list.length];
    if (cat === 'idle') role = list[idleFlip++ % list.length];
    stopVoice();                                   // one voice at a time
    const a = new Audio('audio/voice/' + cur + '-' + role + '.m4a');
    a.volume = 1;
    curAudio = a;
    selfPlaying = true;                             // the mic must not hear the character
    a.onended = () => { selfPlaying = false; };
    a.onerror = () => { selfPlaying = false; };
    lastVoiceAt = performance.now();
    const p = a.play(); if (p && p.catch) p.catch(() => {});
    return true;
  }
  function tts(text, ch) {
    if (!('speechSynthesis' in window)) return;
    try {
      stopVoice();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ar-EG'; u.rate = ch.rate || 1; u.pitch = ch.pitch || 1;
      if (speechVoice) u.voice = speechVoice;
      speechSynthesis.speak(u);
      selfPlaying = true;
      u.onend = () => { selfPlaying = false; };
      lastVoiceAt = performance.now();
    } catch (e) {}
  }
  function say(cat, ch) {
    if (muted) return;
    const arr = ch.lines[cat] || [];
    if (arr.length) bubble(arr[Math.floor(Math.random() * arr.length)]);
    else $('bubble').hidden = true;
    if (playVoice(cat)) return;                    // every character has recorded lines now
    if (arr.length) tts(arr[Math.floor(Math.random() * arr.length)], ch);
  }
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    const pick = () => {
      const vs = speechSynthesis.getVoices() || [];
      speechVoice = vs.find(v => /ar[-_]EG/i.test(v.lang)) || vs.find(v => /^ar/i.test(v.lang)) || null;
    };
    pick(); speechSynthesis.onvoiceschanged = pick;
  }

  /* ---------- ui ---------- */
  function bubble(t) {
    const b = $('bubble'); b.textContent = t; b.hidden = false;
    placeBubble();
    bubbleT = performance.now() + Math.max(1900, t.length * 90);
  }
  /* keep the bubble on screen: above the head when it fits, below it when it does not */
  function placeBubble() {
    const b = $('bubble'), st = $('stage'), img = $('charImg');
    if (!b || !st || b.hidden) return;
    const S = st.getBoundingClientRect(), I = img.getBoundingClientRect();
    if (!S.width || !I.width) return;
    const M2 = 8;
    b.style.maxWidth = Math.min(330, S.width - M2 * 2) + 'px';
    const bw = b.offsetWidth, bh = b.offsetHeight;
    const cx = I.left - S.left + I.width / 2;
    let left = cx - bw / 2;
    left = Math.max(M2, Math.min(S.width - bw - M2, left));
    const headTop = I.top - S.top;
    const headLine = headTop + Math.min(I.height * 0.20, 96);
    let top, down = false;
    if (headTop - bh - 14 >= M2) top = headTop - bh - 14;
    else { down = true; top = Math.min(headLine, S.height - bh - M2 - 6); }
    top = Math.max(M2, top);
    b.style.left = left + 'px'; b.style.top = top + 'px';
    b.classList.toggle('down', down); b.classList.toggle('up', !down);
    b.style.setProperty('--tailx', Math.max(16, Math.min(bw - 16, cx - left)) + 'px');
  }
  function toast(t) {
    const el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(el._h); el._h = setTimeout(() => { el.hidden = true; }, 2800);
  }
  function blink() {
    if (MESH.alpha > 0.15) return;                 // the pose frames have their own eyes
    const e = CHARS[cur].eyes;
    [['lidL', e[0]], ['lidR', e[1]]].forEach(([id, p]) => {
      const n = $(id); if (!n) return;
      n.style.left = (p[0] - 3.25) + '%'; n.style.top = (p[1] - 1) + '%'; n.style.width = '6.5%';
      n.classList.add('on');
    });
    setTimeout(() => { $('lidL').classList.remove('on'); $('lidR').classList.remove('on'); }, 120);
  }

  /* ---------- screens ---------- */
  function buildCards() {
    const wrap = $('cards'); wrap.innerHTML = '';
    ORDER.forEach(id => {
      const c = CHARS[id], b = document.createElement('button');
      b.className = 'card';
      b.innerHTML = '<img src="' + c.portrait + '" alt=""><span>' + c.name + '</span>';
      onTap(b, () => openChar(id));
      wrap.appendChild(b);
    });
  }
  function buildSwitcher() {
    const w = $('switcher'); w.innerHTML = '';
    ORDER.forEach(id => {
      const b = document.createElement('button');
      b.className = 'face' + (id === cur ? ' on' : '');
      b.innerHTML = '<img src="' + CHARS[id].portrait + '" alt="">';
      onTap(b, () => openChar(id));
      w.appendChild(b);
    });
  }
  function layoutZones() {
    if (!cur) return;
    const img = $('charImg'), st = $('stage'), sp = $('sprite');
    if (!img || !st) return;
    const r = img.getBoundingClientRect(), s = st.getBoundingClientRect();
    if (!r.width) return;
    if (sp) { sp.style.width = r.width + 'px'; sp.style.height = r.height + 'px'; }
    if (MESH.api) MESH.api.setView({ x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height });
    const zx = CHARS[cur].zoneX || [.15, .85];
    const fx = CHARS[cur].feetX || [.08, .92];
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

  function startMesh(id) {
    const meta = MESH.meta && MESH.meta[id];
    if (!meta || !window.TomMesh) { $('sprite').classList.add('nogl'); return; }
    $('sprite').classList.remove('nogl');
    if (!MESH.api) {
      MESH.api = TomMesh.create($('gl'));
      if (!MESH.api) return;
      MESH.api.onready = () => {
        $('sprite').classList.add('gl');
        POSE_NAMES.forEach(n => { const im = new Image(); im.src = BODY + id + '-' + n + '.webp'; });
      };
    }
    $('sprite').classList.remove('gl');
    MESH.api.setSprite({ imgW: meta.w, imgH: meta.h, box: meta.box });
    MESH.api.setImage('base', CHARS[id].body);
    MESH.api.setImage('pose', null);
    MESH.on = true;
    MESH.pose = null; MESH.alpha = 0; MESH.target = 0; MESH.until = 0;
    layoutZones();
  }
  function showPose(name, ms) {
    if (!MESH.on || !MESH.api || !cur) return;
    const url = BODY + cur + '-' + name + '.webp';
    if (MESH.pose !== name) { MESH.pose = name; MESH.api.setImage('pose', url); }
    MESH.target = 1; MESH.alpha = 1;                 // hard cut in, fade back out
    MESH.until = performance.now() + (ms || 900);
  }
  function stopPose() { MESH.target = 0; MESH.until = 0; }

  function openChar(id) {
    cur = id; mood = 'idle'; pokes = 0;
    settle();
    $('select').hidden = true; $('stage').hidden = false;
    $('whoName').textContent = CHARS[id].name;
    const img = $('charImg');
    img.onerror = () => { errLine('img fail: ' + CHARS[id].body); if (img.src.indexOf('/characters/') < 0) img.src = CHARS[id].portrait; };
    img.onload = () => { layoutZones(); startMesh(id); };
    img.src = CHARS[id].body;
    stopPose(); MESH.on = false;
    $('bubble').hidden = true; $('food').hidden = true;
    idleTimer = performance.now() + 9000;
    blinkTimer = performance.now() + 2500;
    ctx(); buildSwitcher(); layoutZones(); requestAnimationFrame(layoutZones);
    setTimeout(() => say('idle', CHARS[id]), 650);
  }

  /* ---------- reactions ---------- */
  let lastHit = 0;
  function onZone(zone, px, py) {
    if (!cur) return;
    const now = performance.now();
    if (now - lastHit < 240) return;          // rapid taps do not stack
    lastHit = now;
    const ch = CHARS[cur];
    const p = boxUV(px, py) || { u: 0.5, v: zone === 'head' ? 0.10 : (zone === 'belly' ? 0.35 : 0.92) };
    const z = (px || py) ? zoneOf(p.u, p.v) : zone;
    if (now - pokeT > 2600) pokes = 0;
    pokeT = now; pokes++;
    knock(z, p);
    const voice = (z === 'head' || z === 'shoulder') ? 'head' : (z === 'belly' ? 'belly' : 'poke');
    if (pokes >= 5) {
      mood = 'dizzy'; wobble('dizzy'); say('dizzy', ch); pokes = 0;
      setTimeout(() => { if (mood === 'dizzy') mood = 'idle'; }, 3000);
    }
    else if (pokes >= 3) { mood = 'annoyed'; wobble('annoyed'); showPose('hit', 700); say('annoyed', ch); }
    else { mood = 'idle'; showPose('hit', 520); say(voice, ch); }
  }
  function onStroke() {
    if (!cur || mood === 'dizzy') return;
    wobble('happy'); say('happy', CHARS[cur]);
  }
  function eat() {
    if (!cur) return;
    $('food').hidden = true;
    wobble('eat');
    say('belly', CHARS[cur]);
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
    } catch (e) {
      toast('محتاج إذن المايك عشان أسمعك');
      return false;
    }
    const c = ctx();
    const src = c.createMediaStreamSource(micStream);
    analyser = c.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.4;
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
    if (selfPlaying || now < playingUntil) return;   // do not listen to our own playback
    if (muted) return;
    if (!speaking) {
      if (level > THRESH) startUtterance();
      return;
    }
    speakMs += 16;
    if (level > THRESH * 0.85) silenceMs = 0; else silenceMs += 16;
    if (silenceMs > SILENCE_MS || speakMs > MAX_MS) endUtterance();
  }
  async function toggleListen() {
    ctx();
    if (listening) {
      listening = false; endUtterance(); setListen(false, false);
      $('btnMic').querySelector('.mic-lbl').textContent = 'شغّل السماع';
      return;
    }
    const ok = await enableMic();
    if (!ok) return;
    listening = true;
    setListen(true, false);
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
    wobble('happy'); bubble('هههه، ده صوتك؟');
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
    if (!cur) return;
    stepMotion(dt);
    if (MESH.on && MESH.api) {
      if (MESH.until && now > MESH.until) { MESH.target = 0; MESH.until = 0; }
      MESH.alpha += (MESH.target - MESH.alpha) * Math.min(1, dt * (MESH.target ? 30 : 9));
      if (MESH.alpha < 0.01 && !MESH.target) MESH.alpha = 0;
      MESH.api.step(dt);
      MESH.api.draw(MESH.alpha);
    }
    if (now > blinkTimer) { blink(); blinkTimer = now + 2600 + Math.random() * 3200; }
    if (now > idleTimer) {
      if (!muted && !speaking) {
        if (MESH.on && Math.random() < 0.34) showPose('sleepy', 4200);
        say('idle', CHARS[cur]);
      }
      idleTimer = now + 11000 + Math.random() * 8000;
    }
    if (bubbleT && now > bubbleT) { $('bubble').hidden = true; bubbleT = 0; }
  }

  /* ---------- wiring ---------- */
  function errLine(t) {
    let e = document.getElementById('errline');
    if (!e) { e = document.createElement('div'); e.id = 'errline'; e.className = 'errline'; document.getElementById('stage').appendChild(e); }
    e.textContent = t;
  }
  window.addEventListener('error', ev => { try { errLine('err: ' + (ev.message || (ev.target && ev.target.src) || '?')); } catch (x) {} }, true);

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
    /* one tap = one reaction, a drag moves him with the finger and a long drag is a stroke */
    const wrap = $('charWrap');
    let gx = 0, gy = 0, gMoved = 0, gOn = false, touchAt = 0, foodDrag = false;
    let dStartX = 0, dStartY = 0;

    function startG(x, y) {
      gx = x; gy = y; gMoved = 0; gOn = true;
      dStartX = M.x; dStartY = M.y;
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
      if (wasDrag) { M.vx = (x - gx) * 14; M.vy = (y - gy) * 14; }   // let it fly and spring back
      M.drag = null;
      if (gMoved > 110) { onStroke(); return; }
      if (!wasDrag) hitAt(x, y);
    }
    function hitAt(x, y) {
      if (!cur) return;
      const r = $('charImg').getBoundingClientRect();
      if (!r.width) return;
      const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
      if (fx < -0.3 || fx > 1.3 || fy < -0.25 || fy > 1.2) return;
      onZone(fy < 0.24 ? 'head' : (fy < 0.60 ? 'belly' : 'feet'), x, y);
    }
    function moveFood(x, y) {
      const f = $('food'); f.style.left = (x - 22) + 'px'; f.style.top = (y - 22) + 'px';
    }
    function dropFood(x, y) {
      if (!foodDrag) return;
      foodDrag = false;
      const b = $('charBody').getBoundingClientRect();
      if (x > b.left - 30 && x < b.right + 30 && y > b.top - 30 && y < b.bottom + 20) eat();
      else $('food').hidden = true;
    }

    wrap.addEventListener('touchstart', e => {
      touchAt = performance.now();
      const t = e.changedTouches[0];
      if (e.cancelable) e.preventDefault();
      startG(t.clientX, t.clientY);
    }, { passive: false });
    window.addEventListener('touchmove', e => {
      const t = e.changedTouches[0];
      if (foodDrag) { if (e.cancelable) e.preventDefault(); moveFood(t.clientX, t.clientY); return; }
      if (!gOn) return;
      if (e.cancelable) e.preventDefault();
      moveG(t.clientX, t.clientY);
    }, { passive: false });
    window.addEventListener('touchend', e => {
      const t = e.changedTouches[0];
      if (foodDrag) { dropFood(t.clientX, t.clientY); return; }
      endG(t.clientX, t.clientY);
    });
    window.addEventListener('touchcancel', e => {
      const t = e.changedTouches[0] || { clientX: gx, clientY: gy };
      if (foodDrag) { dropFood(t.clientX, t.clientY); return; }
      endG(t.clientX, t.clientY);
    });

    const ptrBlocked = () => performance.now() - touchAt < 900;
    wrap.addEventListener('pointerdown', e => {
      if (ptrBlocked()) return;
      if (e.cancelable) e.preventDefault();
      startG(e.clientX, e.clientY);
    }, { passive: false });
    window.addEventListener('pointermove', e => {
      if (ptrBlocked()) return;
      if (foodDrag) { moveFood(e.clientX, e.clientY); return; }
      moveG(e.clientX, e.clientY);
    }, { passive: true });
    const ptrEnd = e => {
      if (ptrBlocked()) return;
      if (foodDrag) { dropFood(e.clientX, e.clientY); return; }
      endG(e.clientX, e.clientY);
    };
    window.addEventListener('pointerup', ptrEnd);
    window.addEventListener('pointercancel', ptrEnd);

    onTap($('btnFood'), e => {
      if (e.stopPropagation) e.stopPropagation();
      const f = $('food'); f.hidden = false; foodDrag = true;
      const r = $('btnFood').getBoundingClientRect();
      f.style.left = (r.left + 4) + 'px'; f.style.top = (r.top - 10) + 'px';
    });
    onTap($('btnMic'), () => { toggleListen(); });
    onTap($('btnReplay'), () => playShifted());
    onTap($('btnBack'), () => {
      listening = false; endUtterance(); setListen(false, false);
      stopVoice(); cur = null;
      $('stage').hidden = true; $('select').hidden = false;
    });
    onTap($('btnMute'), () => {
      muted = !muted; $('btnMute').textContent = muted ? '\uD83D\uDD07' : '\uD83D\uDD0A';
      if (muted) stopVoice();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) ctx();
      else { if (speaking) endUtterance(); }
    });
    window.addEventListener('resize', () => { layoutZones(); placeBubble(); });
    window.addEventListener('orientationchange', () => setTimeout(() => { layoutZones(); placeBubble(); }, 260));
  }

  function boot() {
    buildCards(); bind(); loadVoices();
    fetch('assets/body/meta.json').then(r => r.json()).then(m => {
      MESH.meta = m;
      if (cur) startMesh(cur);
    }).catch(() => {});
    requestAnimationFrame(loop);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.__tom = {
    open: id => openChar(id),
    zone: z => onZone(z, 0, 0),
    hit: (z, x, y) => onZone(z, x, y),
    stroke: () => onStroke(),
    eat: () => eat(),
    mood: () => ({ cur, mood, pokes, listening, speaking, hasBuffer: !!lastBuffer,
      bodySrc: $('charImg').src.split('/').slice(-2).join('/'),
      motion: { x: +M.x.toFixed(1), y: +M.y.toFixed(1), rot: +M.rot.toFixed(1), sway: +M.sway.toFixed(1) } }),
    play: () => playShifted(),
    pose: n => (n ? showPose(n, 6000) : stopPose()),
    poseAlpha: () => +MESH.alpha.toFixed(3),
    mesh: () => (MESH.api ? MESH.api.info() : null),
    sample: (u, v) => (MESH.api ? MESH.api.sample(u, v) : null),
    poke: (u, v, o) => (MESH.api ? (MESH.api.impulse(u, v, o || { ax: .8, ay: 0, r: .16 }), true) : false),
    quiet: () => { muted = true; idleTimer = performance.now() + 9e8; stopVoice(); return true; },
    advance: ms => { if (!MESH.api) return 0; const n = Math.round(ms / 16.7); for (let i = 0; i < n; i++) MESH.api.step(0.0167); return n; },
    fps: () => fpsNow,
    tapUV: (u, v) => {
      const m = MESH.meta && MESH.meta[cur];
      const r = $('charImg').getBoundingClientRect();
      if (!m || !r.width) return null;
      const kx = r.width / m.w, ky = r.height / m.h;
      const x = r.left + (m.box[0] + u * (m.box[2] - m.box[0])) * kx;
      const y = r.top + (m.box[1] + v * (m.box[3] - m.box[1])) * ky;
      onZone(zoneOf(u, v), x, y);
      return { x: Math.round(x), y: Math.round(y) };
    },
    bubble: t => bubble(t),
    layout: () => { layoutZones(); placeBubble(); },
    listen: () => toggleListen(),
    rms: () => lastRms
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();
