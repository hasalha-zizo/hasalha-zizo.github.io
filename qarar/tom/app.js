/* القرار — اتكلم: 2D sprite character, reactions, food, mic repeat */
(function () {
  const $ = id => document.getElementById(id);
  const BODY = 'assets/body/';   // full-body renders drop in here; portraits are the fallback

  const CHARS = {
    zizo: { name: 'زيزو', portrait: 'assets/characters/zizo.png', body: BODY + 'zizo.png',
      pitch: .95, rate: .98, ownVoice: 1, eyes: [[33.1, 9.6], [48.2, 9.4]], zoneX: [.18, .75], feetX: [.10, .99],
      lines: { idle: ['أنا مش نايم. أنا بفكر وأنا مغمض.', 'الشيفت لسه ما خلصش؟', 'حد يسألني حاجة عشان أهرب من الشغل.'],
        head: ['أيوه… في دماغي شغل كتير.', 'ماتخبطش على دماغي، فيها دين.'],
        belly: ['مش جعان. مش فاضي أكون جعان.', 'لو فتحت ثلاجة التمريض هتلاقي حتة جبنة.'],
        feet: ['أنا واقف من ٩ ساعات.', 'ماتلمسش الجزمة، دي بتشتغل أكتر مني.'],
        annoyed: ['كفاية بجد.', 'بقولك إيه، أنا مش مزاج.'],
        dizzy: ['الدنيا بتلف… زي الشيفت.', 'أنا مش لاحق. سيبني.'],
        happy: ['أهو ده الكلام.', 'كده أنا مبسوط. متزودش بقى.'] } },
    hussein: { name: 'محمد حسين', portrait: 'assets/characters/hussein.png', body: BODY + 'hussein.png',
      pitch: 1.12, rate: 1.04, eyes: [[32.6, 10.2], [47.2, 10.0]], zoneX: [.12, .62], feetX: [.01, .99],
      lines: { idle: ['ماتقلقش، أنا واقف معاك.', 'الشيفت ده طويل، بس بنعديه.'],
        head: ['إيه يا عم، في حاجة؟'], belly: ['أنا كنت جعان قبل ما تشوفني.'], feet: ['أنا بجري أكتر من الدكاترة.'],
        annoyed: ['خلاص يا زيزو، بجد.'], dizzy: ['لا لا، أنا بدوخ.'], happy: ['أهو ده اللي أنا عايزه.'] } },
    askary: { name: 'مصطفى العسكري', portrait: 'assets/characters/askary.png', body: BODY + 'askary.png',
      pitch: .72, rate: .84, eyes: [[26.7, 9.3], [41.1, 9.0]], zoneX: [.15, .62], feetX: [.04, .99],
      lines: { idle: ['الوقت بيمشي، والفلوس بتقف.', 'أنا مش بطلب كتير. بطلب اللي ليا.'],
        head: ['ماتلمسش دماغي. أنا بفكر.'], belly: ['أنا مش بضحك على الحاجات دي.'], feet: ['أنا واقف على أرض صلبة.'],
        annoyed: ['أنا صبري مش طويل.'], dizzy: ['أنا مش بدوخ. أنا بس بستنى.'], happy: ['أه، كده أنا راضي.'] } },
    bowla: { name: 'بوله', portrait: 'assets/characters/bowla.png', body: BODY + 'bowla.png',
      pitch: 1.4, rate: 1.14, eyes: [[40.0, 10.0], [50.6, 9.8]], zoneX: [.24, .66], feetX: [.22, .99],
      lines: { idle: ['أنا كنت ماشي هنا قبل ما المستشفى تتبني.', 'محدش عارف أنا بشتغل إيه هنا. ولا أنا.'],
        head: ['فوق هنا مفيش حاجة. أنا دوّرت.'], belly: ['أنا مش جعان. أنا بحب القهوة اللي مش بشربها.'], feet: ['أنا ماشي في نفس المكان من الصبح.'],
        annoyed: ['أنا مش زعلان. أنا بس مش موجود.'], dizzy: ['المكان هو اللي لف.'], happy: ['أنا مبسوط. مش عارف ليه.'] } }
  };
  const ORDER = ['zizo', 'hussein', 'askary', 'bowla'];

  let cur = null, mood = 'idle', pokes = 0, pokeT = 0;
  let muted = false, idleTimer = 0, blinkTimer = 0, bubbleT = 0;
  let actx = null, rec = null, recChunks = [], recording = false, lastBuffer = null, srcNode = null;
  let speechVoice = null, pokeFlip = 0, idleFlip = 0;

  /* ---------- audio ---------- */
  function ctx() {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; actx = new C(); }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  const VOICE_MAP = { poke: ['poke1', 'poke2'], head: ['head'], belly: ['belly'], feet: ['belly'],
    annoyed: ['annoyed'], dizzy: ['annoyed'], happy: ['stroke'], idle: ['idle1', 'idle2'] };
  function playVoice(cat) {
    const list = VOICE_MAP[cat];
    if (!list) return false;
    let name = list[0];
    if (cat === 'poke') name = list[pokeFlip++ % list.length];
    if (cat === 'idle') name = list[idleFlip++ % list.length];
    const a = new Audio('audio/voice/' + name + '.m4a');
    a.volume = 1;
    const p = a.play(); if (p && p.catch) p.catch(() => {});
    return true;
  }
  function tts(text, ch) {
    if (!('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ar-EG'; u.rate = ch.rate || 1; u.pitch = ch.pitch || 1;
      if (speechVoice) u.voice = speechVoice;
      speechSynthesis.speak(u);
    } catch (e) {}
  }
  function say(cat, ch) {
    if (muted) return;
    const arr = ch.lines[cat] || [];
    if (arr.length) bubble(arr[Math.floor(Math.random() * arr.length)]);
    else if (ch.ownVoice) { $('bubble').hidden = true; }
    if (ch.ownVoice && playVoice(cat)) return;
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
    const M = 8;
    b.style.maxWidth = Math.min(330, S.width - M * 2) + 'px';
    const bw = b.offsetWidth, bh = b.offsetHeight;
    const cx = I.left - S.left + I.width / 2;
    let left = cx - bw / 2;
    left = Math.max(M, Math.min(S.width - bw - M, left));
    const headTop = I.top - S.top;
    const headLine = headTop + Math.min(I.height * 0.20, 96);
    let top, down = false;
    if (headTop - bh - 14 >= M) top = headTop - bh - 14;
    else { down = true; top = Math.min(headLine, S.height - bh - M - 6); }
    top = Math.max(M, top);
    b.style.left = left + 'px'; b.style.top = top + 'px';
    b.classList.toggle('down', down); b.classList.toggle('up', !down);
    b.style.setProperty('--tailx', Math.max(16, Math.min(bw - 16, cx - left)) + 'px');
  }
  function toast(t) {
    const el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(el._h); el._h = setTimeout(() => { el.hidden = true; }, 2600);
  }
  function anim(cls, ms) {
    const el = $('charBody');
    el.classList.remove('happy', 'annoyed', 'dizzy', 'hurt', 'eat');
    void el.offsetWidth; el.classList.add(cls);
    clearTimeout(el._h); el._h = setTimeout(() => el.classList.remove(cls), ms || 900);
  }
  function blink() {
    const e = CHARS[cur].eyes;
    [['lidL', e[0]], ['lidR', e[1]]].forEach(([id, p]) => {
      const n = $(id); n.style.left = (p[0] - 3.25) + '%'; n.style.top = (p[1] - 1) + '%'; n.style.width = '6.5%';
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
  function errLine(t) {
    let e = document.getElementById('errline');
    if (!e) { e = document.createElement('div'); e.id = 'errline'; e.className = 'errline'; document.getElementById('stage').appendChild(e); }
    e.textContent = t;
  }
  window.addEventListener('error', ev => { try { errLine('err: ' + (ev.message || (ev.target && ev.target.src) || '?')); } catch (x) {} }, true);

  function layoutZones() {
    if (!cur) return;
    const body = $('charBody'), img = $('charImg'), st = $('stage');
    if (!body || !img || !st) return;
    const r = img.getBoundingClientRect(), s = st.getBoundingClientRect();
    if (!r.width) return;
    const zx = CHARS[cur].zoneX || [.15, .85];
    const fx = CHARS[cur].feetX || [.08, .92];
    const bands = { head: [.015, .175, zx[0], zx[1]], belly: [.22, .47, .05, .95], feet: [.85, 1, fx[0], fx[1]] };
    const sh = $('charShadow');
    if (sh) { sh.style.left = (fx[0] * 100) + '%'; sh.style.width = ((fx[1] - fx[0]) * 100) + '%'; }
    document.querySelectorAll('#zones .zone').forEach(z => {
      const b = bands[z.dataset.zone]; if (!b) return;
      z.style.left = (r.left - s.left + b[2] * r.width) + 'px';
      z.style.top = (r.top - s.top + b[0] * r.height) + 'px';
      z.style.width = ((b[3] - b[2]) * r.width) + 'px';
      z.style.height = ((b[1] - b[0]) * r.height) + 'px';
    });
  }

  function openChar(id) {
    cur = id; mood = 'idle'; pokes = 0;
    $('select').hidden = true; $('stage').hidden = false;
    $('whoName').textContent = CHARS[id].name;
    const img = $('charImg');
    img.onerror = () => { errLine('img fail: ' + CHARS[id].body); if (img.src.indexOf('/characters/') < 0) img.src = CHARS[id].portrait; };
    img.onload = () => { layoutZones(); };
    img.src = CHARS[id].body;
    $('charBody').className = 'char-body breath';
    $('bubble').hidden = true; $('food').hidden = true;
    idleTimer = performance.now() + 9000;
    blinkTimer = performance.now() + 2500;
    ctx(); buildSwitcher(); layoutZones(); requestAnimationFrame(layoutZones);
    setTimeout(() => say('idle', CHARS[id]), 650);
  }

  /* ---------- reactions ---------- */
  function onZone(zone) {
    if (!cur) return;
    const ch = CHARS[cur], now = performance.now();
    if (now - pokeT > 2600) pokes = 0;
    pokeT = now; pokes++;
    if (pokes >= 5) { mood = 'dizzy'; anim('dizzy', 2200); say('dizzy', ch); pokes = 0; }
    else if (pokes >= 3) { mood = 'annoyed'; anim('annoyed', 800); say('annoyed', ch); }
    else { mood = 'idle'; anim(zone === 'head' ? 'hurt' : 'happy', 500); say('poke', ch); }
  }
  function onStroke() {
    if (!cur || mood === 'dizzy') return;
    anim('happy', 1400); say('happy', CHARS[cur]);
  }
  function eat() {
    if (!cur) return;
    $('food').hidden = true;
    anim('eat', 1000);
    say('belly', CHARS[cur]);
    setTimeout(() => bubble('أكل!'), 900);
  }

  /* ---------- mic ---------- */
  async function startRec() {
    if (!cur) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const types = ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm', ''];
      let mime = '';
      for (const t of types) { if (!t || (window.MediaRecorder && MediaRecorder.isTypeSupported(t))) { mime = t; break; } }
      recChunks = [];
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      rec.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(recChunks, { type: rec.mimeType || 'audio/mp4' });
        try {
          lastBuffer = await ctx().decodeAudioData(await blob.arrayBuffer());
          $('btnReplay').hidden = false;
          playShifted();
        } catch (e) { toast('مقدرتش أسمع التسجيل'); }
      };
      rec.start(); recording = true;
      $('btnMic').classList.add('rec');
      $('btnMic').querySelector('.mic-lbl').textContent = 'بتسجّل… دوس تاني';
    } catch (e) { toast('محتاج إذن المايك عشان أسمعك'); }
  }
  function stopRec() {
    if (!recording) return;
    recording = false;
    $('btnMic').classList.remove('rec');
    $('btnMic').querySelector('.mic-lbl').textContent = 'دوس واتكلم';
    try { rec.stop(); } catch (e) {}
  }
  function playShifted() {
    if (!lastBuffer) return;
    const c = ctx();
    if (srcNode) { try { srcNode.stop(); } catch (e) {} }
    const s = c.createBufferSource();
    s.buffer = lastBuffer; s.playbackRate.value = 0.78;
    const g = c.createGain(); g.gain.value = 1;
    s.connect(g).connect(c.destination);
    s.start(); srcNode = s;
    anim('happy', 700); bubble('هههه، ده صوتك؟');
  }

  /* ---------- loop ---------- */
  function loop(ts) {
    requestAnimationFrame(loop);
    const now = ts || performance.now();
    if (!cur) return;
    if (now > blinkTimer) { blink(); blinkTimer = now + 2600 + Math.random() * 3200; }
    if (now > idleTimer) { if (!muted && !recording) say('idle', CHARS[cur]); idleTimer = now + 11000 + Math.random() * 8000; }
    if (bubbleT && now > bubbleT) { $('bubble').hidden = true; bubbleT = 0; }
  }

  /* ---------- wiring ---------- */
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
    /* one tap = one reaction, a drag across him = a stroke.
       touch and pointer are both bound; a touch suppresses the pointer
       copy of the same gesture so nothing ever fires twice. */
    const wrap = $('charWrap');
    let gx = 0, gy = 0, gMoved = 0, gOn = false, touchAt = 0, foodDrag = false;

    function startG(x, y) { gx = x; gy = y; gMoved = 0; gOn = true; }
    function moveG(x, y) { if (!gOn) return; gMoved += Math.abs(x - gx) + Math.abs(y - gy); gx = x; gy = y; }
    function endG(x, y) {
      if (!gOn) return;
      gOn = false;
      if (gMoved > 110) { onStroke(); return; }
      hitAt(x, y);
    }
    function hitAt(x, y) {
      if (!cur) return;
      const r = $('charImg').getBoundingClientRect();
      if (!r.width) return;
      const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
      if (fx < -0.3 || fx > 1.3 || fy < -0.25 || fy > 1.2) return;
      onZone(fy < 0.24 ? 'head' : (fy < 0.60 ? 'belly' : 'feet'));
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
    onTap($('btnMic'), () => { ctx(); recording ? stopRec() : startRec(); });
    onTap($('btnReplay'), () => playShifted());
    onTap($('btnBack'), () => { stopRec(); cur = null; $('stage').hidden = true; $('select').hidden = false; });
    onTap($('btnMute'), () => {
      muted = !muted; $('btnMute').textContent = muted ? '\uD83D\uDD07' : '\uD83D\uDD0A';
      if (muted && 'speechSynthesis' in window) speechSynthesis.cancel();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ctx(); });
    window.addEventListener('resize', () => { layoutZones(); placeBubble(); });
    window.addEventListener('orientationchange', () => setTimeout(() => { layoutZones(); placeBubble(); }, 260));
  }

  function boot() {
    buildCards(); bind(); loadVoices();
    requestAnimationFrame(loop);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.__tom = {
    open: id => openChar(id),
    zone: z => onZone(z),
    stroke: () => onStroke(),
    eat: () => eat(),
    mood: () => ({ cur, mood, pokes, recording, hasBuffer: !!lastBuffer, bodySrc: $('charImg').src.split('/').slice(-2).join('/') }),
    play: () => playShifted(),
    layout: () => { layoutZones(); placeBubble(); },
    bubble: t => bubble(t),
    voices: () => ('speechSynthesis' in window ? (speechSynthesis.getVoices() || []).length : -1)
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();
