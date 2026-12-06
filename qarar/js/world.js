/* القرار — 3D world. Light, mobile-first: Lambert materials, no shadows, few lights.
   Characters are procedural rigs (thigh/knee, upper/forearm, neck/head) with idle, walk,
   turn and talk cycles. Portraits are dialogue art only (see game.js). */
window.WORLD = (function () {
  const T = THREE;
  let renderer, scene, camera, clock;
  let current = null, currentName = '';
  let dust = null, monitorCtx = null, monitorTex = null, stairLight = null, keyLight = null;
  const actors = {};
  let camKeys = null, camT = 1, camDur = 1, follow = null;
  let elapsed = 0;

  /* ---------- textures ---------- */
  function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, rx, ry) {
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    if (rx || ry) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); }
    t.anisotropy = 2;
    return t;
  }
  function noise(ctx, w, h, n, alpha) {
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = Math.random() * 2 + 0.4;
      ctx.fillStyle = (Math.random() < 0.5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + (alpha * Math.random()) + ')';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  }
  function floorTex() {
    const c = cnv(256, 256), x = c.getContext('2d');
    x.fillStyle = '#1b2126'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const g = 26 + Math.random() * 10;
      x.fillStyle = 'rgb(' + g + ',' + (g + 4) + ',' + (g + 7) + ')';
      x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
    x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 256); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke(); }
    noise(x, 256, 256, 260, 0.09);
    return tex(c, 2, 10);
  }
  function wallTex() {
    const c = cnv(256, 256), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#2a3238'); g.addColorStop(0.55, '#232a30'); g.addColorStop(1, '#171c21');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5; i++) {
      x.fillStyle = 'rgba(0,0,0,' + (0.05 + Math.random() * 0.08) + ')';
      x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 30 + Math.random() * 60, 20 + Math.random() * 40, Math.random() * 3, 0, 7); x.fill();
    }
    noise(x, 256, 256, 400, 0.07);
    return tex(c, 3, 1);
  }
  function concreteTex() {
    const c = cnv(256, 256), x = c.getContext('2d');
    x.fillStyle = '#262b2d'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '0,0,0') + ',' + Math.random() * 0.05 + ')';
      x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(0, 120); x.lineTo(256, 132); x.stroke();
    return tex(c, 2, 1);
  }
  function nightTex() {
    const c = cnv(128, 128), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#0a1526'); g.addColorStop(0.6, '#13233a'); g.addColorStop(1, '#1d2a33');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) {
      x.fillStyle = 'rgba(255,' + (200 + Math.random() * 55) + ',' + (150 + Math.random() * 60) + ',' + (0.25 + Math.random() * 0.5) + ')';
      x.fillRect(Math.random() * 128, 70 + Math.random() * 55, 1.6, 1.6);
    }
    return tex(c);
  }
  function drawECG(phase) {
    if (!monitorCtx) return;
    const x = monitorCtx, w = 128, h = 64;
    x.fillStyle = '#04080a'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(40,90,70,.22)'; x.lineWidth = 1;
    for (let i = 0; i < w; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    x.strokeStyle = '#39e07a'; x.lineWidth = 1.8; x.beginPath();
    for (let i = 0; i < w; i++) {
      const u = ((i + phase) % 64) / 64;
      let y = 0.5;
      if (u > 0.40 && u < 0.46) y = 0.45;
      else if (u > 0.46 && u < 0.50) y = 0.9;
      else if (u > 0.50 && u < 0.54) y = 0.1;
      else if (u > 0.54 && u < 0.60) y = 0.55;
      else if (u > 0.75 && u < 0.85) y = 0.44;
      i === 0 ? x.moveTo(i, y * h) : x.lineTo(i, y * h);
    }
    x.stroke();
    monitorTex.needsUpdate = true;
  }
  function ecgTex() {
    const c = cnv(128, 64);
    monitorCtx = c.getContext('2d');
    monitorTex = new T.CanvasTexture(c); monitorTex.encoding = T.sRGBEncoding;
    drawECG(0);
    return monitorTex;
  }
  function listTex() {
    const c = cnv(128, 96), x = c.getContext('2d');
    x.fillStyle = '#071019'; x.fillRect(0, 0, 128, 96);
    x.fillStyle = '#1b2b3a'; x.fillRect(0, 0, 128, 12);
    x.fillStyle = '#7fd0ff'; x.font = 'bold 8px sans-serif'; x.fillText('WARD  ·  NIGHT', 4, 9);
    for (let i = 0; i < 7; i++) {
      x.fillStyle = i === 3 ? 'rgba(200,32,58,.9)' : 'rgba(120,170,200,.45)';
      x.fillRect(5, 18 + i * 10, 40 + Math.random() * 50, 3);
      x.fillStyle = 'rgba(120,170,200,.3)'; x.fillRect(100, 18 + i * 10, 20, 3);
    }
    return tex(c);
  }
  function clockTex() {
    const c = cnv(64, 64), x = c.getContext('2d');
    x.fillStyle = '#dfe4e6'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill();
    x.strokeStyle = '#222'; x.lineWidth = 2; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.stroke();
    x.lineWidth = 2.5; x.beginPath(); x.moveTo(32, 32); x.lineTo(32, 14); x.stroke();
    x.beginPath(); x.moveTo(32, 32); x.lineTo(44, 36); x.stroke();
    return tex(c);
  }

  /* ---------- materials + helpers ---------- */
  function lam(color, opts) { return new T.MeshLambertMaterial(Object.assign({ color: color }, opts || {})); }
  function basic(color, opts) { return new T.MeshBasicMaterial(Object.assign({ color: color }, opts || {})); }
  function box(w, h, d, mat, x, y, z) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  }
  function plane(w, h, mat, x, y, z, rx, ry) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    return m;
  }
  function light(color, intensity, dist, x, y, z) {
    const l = new T.PointLight(color, intensity, dist, 2);
    l.position.set(x, y, z);
    return l;
  }

  /* ---------- characters ---------- */
  const LOOK = {
    zizo:    { skin: '#b07a5c', tee: '#3a121c', pants: '#0f1114', shoes: '#0a0c0f', hair: '#100c0a',
               h: 1.02, build: 1.0,  style: 'hoodie', fa: 0.90 },
    hussein: { skin: '#bd8763', tee: '#9aa1a4', pants: '#101317', shoes: '#0a0c0f', hair: '#0f0c0a',
               h: 1.0,  build: 1.02, style: 'tee', fa: 1.01 },
    askary:  { skin: '#9c6349', tee: '#41464a', pants: '#0e1114', shoes: '#0a0c0f', hair: '#0e0b09',
               h: 0.99, build: 1.05, style: 'tee', watch: 1, shortHair: 1, fa: 0.90 },
    bowla:   { skin: '#8d5c43', tee: '#787d80', pants: '#101214', shoes: '#0a0c0f', hair: '#0f0c0a',
               h: 0.95, build: 1.0,  style: 'tee', watch: 1, fa: 0.965 }
  };
  const RIM = new T.MeshBasicMaterial({ color: 0x8db6d2, side: T.BackSide, transparent: true, opacity: 0.55, depthWrite: false });
  const EYE = new T.MeshBasicMaterial({ color: 0x9fb6c6 });

  /* inverted-hull rim light: a back-facing shell around each silhouette shape */
  function addRim(root, skip) {
    const meshes = [];
    root.traverse(o => { if (o.isMesh && o.userData.rim) meshes.push(o); });
    meshes.forEach(m => {
      const hull = new T.Mesh(m.geometry, RIM);
      hull.position.copy(m.position);
      hull.rotation.copy(m.rotation);
      hull.scale.copy(m.scale).multiplyScalar(1.045);
      hull.renderOrder = -1;
      m.parent.add(hull);
    });
  }

  let poolTexture = null;
  function poolTex() {
    if (poolTexture) return poolTexture;
    const c = cnv(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 3, 64, 64, 62);
    g.addColorStop(0, 'rgba(168,205,228,0.62)');
    g.addColorStop(0.45, 'rgba(130,175,205,0.22)');
    g.addColorStop(0.85, 'rgba(90,130,160,0.05)'); g.addColorStop(1, 'rgba(90,130,160,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    poolTexture = tex(c);
    return poolTexture;
  }
  const faceTex = {};
  function faceTexture(id) {
    if (faceTex[id]) return faceTex[id];
    const t = new T.TextureLoader().load('assets/faces/' + id + '.png');
    t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    faceTex[id] = t;
    return t;
  }
  function faceCap(w, h, rad, mat) {
    const g = new T.PlaneGeometry(w, h, 10, 12);
    const pos = g.attributes.position, lim = rad * 0.985;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i);
      const d = Math.sqrt(x * x + y * y);
      if (d > lim) { x *= lim / d; y *= lim / d; }
      pos.setXY(i, x, y);
      pos.setZ(i, Math.sqrt(Math.max(0.0001, rad * rad - x * x - y * y)));
    }
    g.computeVertexNormals();
    return new T.Mesh(g, mat);
  }
  function cyl(rTop, rBot, h, mat, seg) {
    return new T.Mesh(new T.CylinderGeometry(rTop, rBot, h, seg || 8, 1), mat);
  }
  function sph(r, mat, sx, sy, sz, seg) {
    const m = new T.Mesh(new T.SphereGeometry(r, seg || 12, seg ? Math.round(seg * 0.75) : 9), mat);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    return m;
  }
  function lathe(profile, mat, seg) {
    const pts = profile.map(p => new T.Vector2(p[0], p[1]));
    return new T.Mesh(new T.LatheGeometry(pts, seg || 14), mat);
  }

  function buildCharacter(id) {
    const L = LOOK[id] || LOOK.bowla;
    const g = new T.Group();
    const B = L.build;
    const skin = lam(L.skin), teeM = lam(L.tee), pantsM = lam(L.pants),
          shoeM = lam(L.shoes), hairM = lam(L.hair);
    const darkM = lam(0x0e1114), metal = lam(0x9aa3a8);
    const lipM = lam(0x7b4239), browM = hairM;

    /* hips */
    const hips = new T.Group(); hips.position.y = 0.88; g.add(hips);
    const pelvis = lathe([[0.0, 0.0], [0.090, 0.0], [0.098, 0.05], [0.092, 0.10], [0.080, 0.13]], pantsM, 12);
    pelvis.scale.set(B, 1, 0.76); pelvis.position.y = -0.070; hips.add(pelvis);

    /* torso: hip -> chest -> shoulder, 0.585 tall */
    const torso = new T.Group(); torso.position.y = 0.02; hips.add(torso);
    const body = lathe([
      [0.114, -0.10], [0.116, 0.02], [0.114, 0.12], [0.126, 0.24], [0.138, 0.34],
      [0.146, 0.44], [0.148, 0.52], [0.138, 0.565], [0.108, 0.60], [0.080, 0.615]
    ], teeM, 16);
    body.scale.set(B, 1, 0.66); body.userData.rim = 1; torso.add(body);
    const shL = sph(0.056, teeM, 1, 0.9, 0.86); shL.position.set(-0.152 * B, 0.552, 0); torso.add(shL);
    const shR = sph(0.056, teeM, 1, 0.9, 0.86); shR.position.set(0.152 * B, 0.552, 0); torso.add(shR);

    /* neck */
    const neck = new T.Group(); neck.position.y = 0.60; torso.add(neck);
    const nk = cyl(0.046, 0.056, 0.11, skin, 10); nk.position.y = 0.045; neck.add(nk);

    /* head */
    const R = 0.120;
    const head = new T.Group(); head.position.y = 0.155; neck.add(head);
    const skull = sph(R, skin, 0.90, 1.02, 0.94, 16); head.add(skull);
    const jaw = sph(R * 0.82, skin, 0.84, 0.78, 0.86); jaw.position.set(0, -R * 0.46, 0.012); head.add(jaw);
    [-1, 1].forEach(s => {
      const e = sph(0.028, skin, 0.45, 1.0, 0.75); e.position.set(s * R * 0.90, -0.006, -0.012); head.add(e);
    });

    /* face: the portrait's face baked onto the front of the head */
    const ftx = faceTexture(id);
    const faceMat = new T.MeshLambertMaterial({
      map: ftx, transparent: true, opacity: 0.995, depthWrite: false,
      emissive: 0xffffff, emissiveMap: ftx, emissiveIntensity: 0.18
    });
    const fh = 0.176, fw = fh * (L.fa || 0.9);
    const face = faceCap(fw, fh, R * 1.10, faceMat);
    face.position.set(0, R * 0.04, 0);
    face.renderOrder = 3;
    head.add(face);

    /* hair: cap + fringe, hairline across the forehead */
    const hair = new T.Mesh(
      new T.SphereGeometry(R * 1.04, 16, 12, 0, Math.PI * 2, 0, L.shortHair ? 1.12 : 1.45), hairM);
    hair.scale.set(0.92, 1.04, 0.96); hair.position.y = 0.004; hair.userData.rim = 1; head.add(hair);
    const nape = sph(R * 0.94, hairM, 0.92, 0.62, 0.94);
    nape.position.set(0, -R * 0.18, -R * 0.10); head.add(nape);

    /* arms: shoulder -> elbow -> hand, hand ends mid-thigh */
    function arm(side) {
      const upper = new T.Group(); upper.position.set(side * 0.175 * B, 0.552, 0); torso.add(upper);
      upper.rotation.z = -side * 0.05;
      const cap = sph(0.050, teeM, 1, 0.9, 0.88); cap.position.y = -0.004; upper.add(cap);
      const ua = cyl(0.050, 0.042, 0.34, skin, 10); ua.position.y = -0.17; ua.userData.rim = 1; upper.add(ua);
      const slv = L.style === 'hoodie'
        ? cyl(0.049, 0.043, 0.30, teeM, 10)
        : cyl(0.049, 0.045, 0.155, teeM, 10);
      slv.position.y = L.style === 'hoodie' ? -0.15 : -0.077; upper.add(slv);
      const elbow = new T.Group(); elbow.position.y = -0.34; upper.add(elbow);
      const fa = cyl(0.043, 0.034, 0.30, skin, 10); fa.position.y = -0.15; elbow.add(fa);
      const hand = box(0.058, 0.125, 0.042, skin, 0, -0.365, 0.004); elbow.add(hand);
      if (L.style === 'hoodie') {
        const fs = cyl(0.045, 0.038, 0.28, teeM, 10); fs.position.y = -0.14; elbow.add(fs);
        const cuff = cyl(0.040, 0.038, 0.06, teeM, 10); cuff.position.y = -0.295; elbow.add(cuff);
      }
      if (L.watch && side === -1) {
        const band = cyl(0.040, 0.040, 0.022, darkM, 10); band.position.y = -0.285; elbow.add(band);
        const dial = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.010, 12), metal);
        dial.position.set(-0.039, -0.285, 0); dial.rotation.z = Math.PI / 2; elbow.add(dial);
      }
      return { upper, elbow };
    }
    const aL = arm(-1), aR = arm(1);

    /* legs: hip -> knee -> foot */
    function leg(side) {
      const thigh = new T.Group(); thigh.position.set(side * 0.096 * B, -0.03, -0.022); hips.add(thigh);
      const t = cyl(0.069, 0.056, 0.42, pantsM, 10); t.position.y = -0.21; t.userData.rim = 1; thigh.add(t);
      const knee = new T.Group(); knee.position.y = -0.42; thigh.add(knee);
      const s = cyl(0.056, 0.042, 0.40, pantsM, 10); s.position.y = -0.20; knee.add(s);
      knee.add(box(0.108, 0.078, 0.245, shoeM, 0, -0.415, 0.038));
      return { thigh, knee };
    }
    const lL = leg(-1), lR = leg(1);

    /* clothes */
    if (L.style === 'hoodie') {
      const hood = sph(0.125, teeM, 1.35, 0.55, 0.9);
      hood.position.set(0, 0.535, -0.092); torso.add(hood);
      const collar = new T.Mesh(new T.TorusGeometry(0.086, 0.018, 8, 18), teeM);
      collar.position.set(0, 0.585, -0.004); collar.rotation.x = Math.PI / 2 - 0.10; torso.add(collar);
      [-1, 1].forEach(s => {
        const c = cyl(0.0045, 0.0045, 0.19, lam(0xe8e2d6), 6);
        c.position.set(s * 0.032, 0.455, 0.086); torso.add(c);
        const tip = cyl(0.0065, 0.0065, 0.022, lam(0xd8d2c4), 6);
        tip.position.set(s * 0.032, 0.352, 0.086); torso.add(tip);
      });
    } else {
      const collar = new T.Mesh(new T.TorusGeometry(0.068, 0.012, 6, 14), teeM);
      collar.position.set(0, 0.600, 0.0); collar.rotation.x = Math.PI / 2; torso.add(collar);
    }

    addRim(g, m => m.material === lipM || m.material === darkM || m.material === metal);
    const pool = new T.Mesh(new T.PlaneGeometry(1.7, 1.7), new T.MeshBasicMaterial({
      map: poolTex(), transparent: true, depthWrite: false, blending: T.AdditiveBlending
    }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.012; g.add(pool);
    g.scale.setScalar(L.h);
    g.userData = { hips, torso, head, neck, armL: aL.upper, elbowL: aL.elbow, armR: aR.upper, elbowR: aR.elbow,
      legL: lL.thigh, kneeL: lL.knee, legR: lR.thigh, kneeR: lR.knee, face: null, id,
      phase: Math.random() * 6, baseY: 0.88 };
    g.visible = false;
    scene.add(g);
    return g;
  }

  /* ---------- scene builders ---------- */
  function buildCorridor() {
    const g = new T.Group();
    g.add(new T.AmbientLight(0x1b2733, 0.75));
    g.add(new T.HemisphereLight(0x40586b, 0x070a0c, 0.35));
    const ft = floorTex(), wt = wallTex();
    g.add(plane(3.7, 30, lam(0xffffff, { map: ft }), 0, 0, 0, -Math.PI / 2));
    g.add(plane(3.7, 30, lam(0x1a2026), 0, 2.92, 0, Math.PI / 2));
    g.add(plane(30, 2.92, lam(0xffffff, { map: wt }), -1.85, 1.46, 0, 0, Math.PI / 2));
    g.add(plane(30, 2.92, lam(0xffffff, { map: wt }), 1.85, 1.46, 0, 0, -Math.PI / 2));

    const panelM = basic(0xcfdae0);
    const doorM = lam(0x2e3a44), winM = basic(0x9fc0cf, { transparent: true, opacity: 0.5 });
    for (let i = 0; i < 6; i++) {
      const z = 8 - i * 4.2;
      g.add(box(1.5, 0.05, 0.5, panelM, 0, 2.9, z));
      g.add(light(0xb9cfdb, 1.15, 8.5, 0, 2.62, z));
      g.add(box(0.08, 2.1, 1.05, doorM, -1.78, 1.05, z - 1.6));
      g.add(box(0.03, 0.55, 0.5, winM, -1.82, 1.62, z - 1.6));
      g.add(box(0.05, 0.12, 0.16, basic(0xd8b45a), -1.73, 1.02, z - 1.2));
    }
    const d12 = new T.Group(); d12.position.set(-1.78, 1.05, -10.2); g.add(d12);
    d12.add(box(0.08, 2.15, 1.2, lam(0x35424d), 0, 0, 0));
    d12.add(box(0.03, 0.6, 0.55, winM, -0.05, 0.55, 0));
    const plate = cnv(64, 32), px = plate.getContext('2d');
    px.fillStyle = '#0d1418'; px.fillRect(0, 0, 64, 32);
    px.fillStyle = '#c8203a'; px.font = 'bold 20px sans-serif'; px.fillText('12', 20, 24);
    d12.add(plane(0.26, 0.13, basic(0xffffff, { map: tex(plate) }), -0.06, 1.02, 0.38, 0, -Math.PI / 2));

    g.add(box(0.7, 0.75, 1.9, lam(0x8d979d), 1.25, 0.45, 4.2));
    g.add(box(0.72, 0.1, 1.94, lam(0xdfe4e6), 1.25, 0.86, 4.2));
    g.add(box(0.5, 0.9, 0.4, lam(0x39434b), 1.5, 0.45, -4));
    g.add(box(0.05, 0.42, 0.06, lam(0x7d878d), 1.4, 1.1, -6.2));
    g.add(box(0.16, 0.24, 0.1, lam(0xdfe4e6, { transparent: true, opacity: 0.6 }), 1.4, 1.3, -6.2));
    const ex = cnv(64, 32), ec = ex.getContext('2d');
    ec.fillStyle = '#0b1a12'; ec.fillRect(0, 0, 64, 32);
    ec.fillStyle = '#3fdc84'; ec.font = 'bold 16px sans-serif'; ec.fillText('EXIT', 14, 22);
    g.add(plane(0.6, 0.3, basic(0xffffff, { map: tex(ex) }), 0, 2.45, 13.9));

    const p = [];
    for (let i = 0; i < 200; i++) p.push((Math.random() - 0.5) * 3.4, Math.random() * 2.7, (Math.random() - 0.5) * 26);
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    dust = new T.Points(pg, new T.PointsMaterial({ color: 0x9fb4c2, size: 0.022, transparent: true, opacity: 0.55, sizeAttenuation: true }));
    g.add(dust);
    scene.fog = new T.Fog(0x080b0e, 5, 26);
    return g;
  }

  function buildRoom12() {
    const g = new T.Group();
    g.add(new T.AmbientLight(0x242a30, 0.8));
    g.add(new T.HemisphereLight(0x4a5c68, 0x0b0e10, 0.3));
    const wt = wallTex();
    g.add(plane(4.6, 4.4, lam(0xffffff, { map: wt }), 0, 0, 0, -Math.PI / 2));
    g.add(plane(4.6, 2.75, lam(0x2b333a), 0, 1.37, -2.2));
    g.add(plane(4.4, 2.75, lam(0x242c33), -2.3, 1.37, 0, 0, Math.PI / 2));
    g.add(plane(4.4, 2.75, lam(0x242c33), 2.3, 1.37, 0, 0, -Math.PI / 2));
    g.add(plane(4.6, 4.4, lam(0x1c2228), 0, 2.75, 0, Math.PI / 2));
    g.add(box(0.9, 0.04, 0.5, basic(0xd8e2e6), 0, 2.72, -0.4));
    g.add(light(0xcfe0e8, 1.5, 7.0, 0, 2.5, -0.4));
    g.add(light(0x2b4a66, 0.7, 5.0, 0.6, 1.4, -1.8));
    g.add(light(0xffb877, 0.55, 3.4, -1.55, 0.95, 0.25));
    g.add(plane(1.7, 1.25, basic(0xffffff, { map: nightTex() }), 0.55, 1.62, -2.17));
    const fm = lam(0x39434b);
    g.add(box(1.8, 0.06, 0.06, fm, 0.55, 2.27, -2.15));
    g.add(box(1.8, 0.06, 0.06, fm, 0.55, 0.97, -2.15));
    g.add(box(0.06, 1.36, 0.06, fm, -0.33, 1.62, -2.15));
    g.add(box(0.06, 1.36, 0.06, fm, 1.43, 1.62, -2.15));
    g.add(box(0.04, 1.3, 0.02, fm, 0.55, 1.62, -2.14));
    g.add(plane(0.9, 1.6, lam(0x5f7078, { transparent: true, opacity: 0.85, side: T.DoubleSide }), -0.55, 1.6, -2.0));

    const bed = new T.Group(); bed.position.set(-0.35, 0, -1.15); g.add(bed);
    bed.add(box(2.0, 0.12, 0.92, lam(0x8e979c), 0, 0.62, 0));
    bed.add(box(2.0, 0.16, 0.9, lam(0xc9c7c0), 0, 0.74, 0));
    bed.add(box(2.0, 0.05, 0.9, lam(0xb4b8b7), 0, 0.84, 0));
    [[-0.95, 0.4], [0.95, 0.4], [-0.95, -0.4], [0.95, -0.4]].forEach(c => bed.add(box(0.1, 0.7, 0.1, lam(0x6f7a80), c[0], 0.32, c[1])));
    bed.add(box(0.5, 0.16, 0.7, lam(0xdfe1dc), -0.72, 0.9, 0));
    const pat = new T.Group(); pat.position.set(0.15, 0.86, 0); bed.add(pat);
    pat.add(box(1.25, 0.22, 0.62, lam(0xecebe4), 0, 0.06, 0));
    const phead = new T.Mesh(new T.SphereGeometry(0.14, 10, 8), lam(0xb08a68));
    phead.position.set(-0.75, 0.13, 0); pat.add(phead);

    const bag = new T.Group(); bag.position.set(0.35, 0.14, -1.15); g.add(bag);
    bag.add(box(0.46, 0.3, 0.2, lam(0x1d2226), 0, 0, 0));
    bag.add(box(0.05, 0.03, 0.02, basic(0x9aa3a8), 0, 0.14, 0.1));
    const phone = box(0.07, 0.015, 0.14, basic(0x123a24), 0.62, 0.03, -1.0); g.add(phone);
    g.add(box(0.22, 0.035, 0.3, lam(0x4a3a2a), -0.05, 0.05, -1.0));

    const mon = new T.Group(); mon.position.set(0.95, 1.05, -1.35); g.add(mon);
    mon.add(box(0.36, 0.28, 0.06, lam(0x2b3339), 0, 0, 0));
    mon.add(plane(0.3, 0.21, basic(0xffffff, { map: ecgTex() }), 0, 0, 0.035));
    mon.add(box(0.06, 0.55, 0.06, lam(0x3d464c), 0, -0.4, 0));
    mon.add(box(0.3, 0.04, 0.22, lam(0x3d464c), 0, -0.68, 0));

    g.add(box(0.42, 0.06, 0.42, lam(0x4a5b63), 1.55, 0.45, 0.55));
    g.add(box(0.06, 0.45, 0.42, lam(0x4a5b63), 1.78, 0.68, 0.55));
    [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]].forEach(c => g.add(box(0.04, 0.45, 0.04, lam(0x333d43), 1.55 + c[0], 0.22, 0.55 + c[1])));
    g.add(box(0.5, 0.04, 0.4, lam(0xb9b3a4), -1.7, 0.72, 0.2));
    g.add(box(0.04, 0.7, 0.04, lam(0x6f7a80), -1.9, 0.36, 0.05));
    g.add(box(0.04, 0.7, 0.04, lam(0x6f7a80), -1.5, 0.36, 0.05));
    const cup = new T.Mesh(new T.CylinderGeometry(0.045, 0.04, 0.1, 8), lam(0xdfe4e6));
    cup.position.set(-1.68, 0.79, 0.28); g.add(cup);

    scene.fog = new T.Fog(0x0a0d10, 4, 14);
    return g;
  }

  function buildStation() {
    const g = new T.Group();
    g.add(new T.AmbientLight(0x212a33, 0.8));
    g.add(new T.HemisphereLight(0x41586b, 0x080b0e, 0.32));
    const wt = wallTex();
    g.add(plane(6, 5, lam(0xffffff, { map: wt }), 0, 0, 0, -Math.PI / 2));
    g.add(plane(6, 2.9, lam(0x2a323a), 0, 1.45, -2.6));
    g.add(plane(5, 2.9, lam(0x252d34), -3, 1.45, 0, 0, Math.PI / 2));
    g.add(plane(5, 2.9, lam(0x252d34), 3, 1.45, 0, 0, -Math.PI / 2));
    g.add(plane(6, 5, lam(0x1a2026), 0, 2.9, 0, Math.PI / 2));
    g.add(plane(1.8, 2.3, basic(0x05080a), -1.6, 1.15, -2.58));
    g.add(plane(1.8, 0.1, basic(0x7d8b93), -1.6, 2.32, -2.56));
    for (let i = 0; i < 2; i++) {
      g.add(box(1.2, 0.04, 0.4, basic(0xd6e0e4), -0.9 + i * 1.9, 2.86, -0.6));
      g.add(light(0xc2d6de, 1.25, 8.5, -0.9 + i * 1.9, 2.5, -0.6));
    }
    g.add(box(3.0, 1.0, 0.62, lam(0x2f3a42), 0, 0.5, -0.75));
    g.add(box(3.1, 0.07, 0.72, lam(0x4b565e), 0, 1.02, -0.75));
    g.add(box(0.04, 1.0, 0.66, lam(0x39444c), -1.52, 0.5, -0.75));
    const lt = listTex();
    for (let i = 0; i < 2; i++) {
      const mx = -0.75 + i * 1.5;
      g.add(box(0.5, 0.34, 0.05, lam(0x1d2429), mx, 1.28, -0.92));
      g.add(plane(0.44, 0.28, basic(0xffffff, { map: lt.clone() }), mx, 1.28, -0.885));
      g.add(box(0.06, 0.2, 0.06, lam(0x39444c), mx, 1.1, -0.92));
      g.add(light(0x4f9fd0, 0.35, 2.2, mx, 1.3, -0.7));
    }
    g.add(box(0.44, 0.02, 0.15, lam(0x20272c), -0.75, 1.06, -0.55));
    g.add(box(0.2, 0.02, 0.28, lam(0xd9d5c8), 0.7, 1.06, -0.5));
    g.add(box(0.2, 0.015, 0.28, lam(0xc9c5b8), 0.72, 1.08, -0.53));
    const mug = new T.Mesh(new T.CylinderGeometry(0.05, 0.045, 0.1, 10), lam(0xe4e0d4));
    mug.position.set(1.25, 1.1, -0.62); g.add(mug);
    const lamp = new T.Group(); lamp.position.set(-1.35, 1.05, -0.9); g.add(lamp);
    lamp.add(box(0.06, 0.42, 0.06, lam(0x2a3136), 0, 0.21, 0));
    const shade = new T.Mesh(new T.ConeGeometry(0.13, 0.14, 10, 1, true), lam(0x2a3136));
    shade.position.y = 0.46; lamp.add(shade);
    lamp.add(light(0xffc98a, 0.6, 3.2, 0, 0.4, 0.15));
    g.add(box(1.2, 0.9, 0.04, lam(0x3a3129), 1.5, 1.7, -2.55));
    g.add(box(0.24, 0.3, 0.01, lam(0xd8d3c4), 1.15, 1.8, -2.52));
    g.add(box(0.2, 0.26, 0.01, lam(0xcfd8cf), 1.5, 1.6, -2.52));
    g.add(plane(0.34, 0.34, basic(0xffffff, { map: clockTex() }), -0.2, 2.3, -2.56));
    for (let i = 0; i < 2; i++) {
      const cx = -0.9 + i * 1.7;
      g.add(box(0.4, 0.06, 0.4, lam(0x44535c), cx, 0.5, 0.25));
      g.add(box(0.06, 0.5, 0.4, lam(0x44535c), cx + 0.2, 0.75, 0.25));
      g.add(box(0.05, 0.5, 0.05, lam(0x333d43), cx, 0.25, 0.25));
    }
    scene.fog = new T.Fog(0x090c0f, 5, 16);
    return g;
  }

  function buildStairs() {
    const g = new T.Group();
    g.add(new T.AmbientLight(0x1c2228, 0.7));
    const ct = concreteTex();
    g.add(plane(4, 12, lam(0xffffff, { map: ct }), 0, 0, -2, -Math.PI / 2));
    g.add(plane(4, 4, lam(0x262d31), -2, 1.6, -2, 0, Math.PI / 2));
    g.add(plane(4, 4, lam(0x262d31), 2, 1.6, -2, 0, -Math.PI / 2));
    g.add(plane(4, 10, lam(0x1a1f23), 0, 3.4, -2, Math.PI / 2));
    const stepM = lam(0x3b4247), edgeM = lam(0x2a3034);
    for (let i = 0; i < 11; i++) {
      g.add(box(2.4, 0.2, 0.34, stepM, 0, 0.1 + i * 0.2, -1.2 - i * 0.34));
      g.add(box(2.4, 0.02, 0.06, edgeM, 0, 0.21 + i * 0.2, -1.04 - i * 0.34));
    }
    g.add(box(2.4, 0.2, 2.2, stepM, 0, 2.2, -6.2));
    const railM = lam(0x6b757c);
    for (let i = 0; i < 6; i++) g.add(box(0.04, 0.9, 0.04, railM, -1.1, 0.55 + i * 0.4, -1.3 - i * 0.68));
    const rail = box(0.05, 0.05, 4.2, railM, -1.1, 1.5, -3.2);
    rail.rotation.x = -0.53; g.add(rail);
    g.add(box(1.2, 2.1, 0.1, lam(0x2c343a), 0.3, 3.25, -7.2));
    g.add(box(0.5, 0.5, 0.03, basic(0x8fb0bd, { transparent: true, opacity: 0.35 }), 0.3, 3.6, -7.14));
    g.add(box(1.3, 0.06, 0.16, basic(0xdce6ea), 0, 3.2, -1.6));
    stairLight = light(0xc9dbe4, 0.95, 7, 0, 3.0, -1.6);
    g.add(stairLight);
    g.add(box(0.02, 1.1, 1.6, lam(0x1e2427, { transparent: true, opacity: 0.55 }), -1.98, 1.3, -3.4));
    scene.fog = new T.Fog(0x080a0c, 3, 13);
    return g;
  }


  /* ---------- free-roam level: one connected hospital interior ---------- */
  let colliders = [], freeCam = false;

  function seg(x1, z1, x2, z2) { colliders.push([x1, z1, x2, z2]); }

  function bed(g, x, z, rot, matFrame, matSheet, matPillow) {
    const b = new T.Group(); b.position.set(x, 0, z); b.rotation.y = rot || 0; g.add(b);
    b.add(box(0.95, 0.09, 2.0, matFrame, 0, 0.52, 0));
    b.add(box(0.9, 0.16, 1.9, matSheet, 0, 0.64, 0));
    b.add(box(0.5, 0.1, 0.32, matPillow, 0, 0.74, -0.72));
    [[-0.42, -0.9], [0.42, -0.9], [-0.42, 0.9], [0.42, 0.9]].forEach(q => {
      b.add(box(0.06, 0.5, 0.06, matFrame, q[0], 0.25, q[1]));
    });
    b.add(box(0.95, 0.5, 0.06, matFrame, 0, 0.75, -1.0));
    b.add(box(0.95, 0.5, 0.06, matFrame, 0, 0.75, 1.0));
    return b;
  }

  function buildHospital() {
    const g = new T.Group();
    colliders = [];
    g.add(new T.AmbientLight(0x252e35, 0.95));
    g.add(new T.HemisphereLight(0x3d5468, 0x06090c, 0.45));
    const ft = floorTex(), wt = wallTex(), ct = concreteTex();
    const ceilM = lam(0x151a1f), wallM = lam(0xffffff, { map: wt });
    const doorM = lam(0x2e3a44), winM = basic(0x9fc0cf, { transparent: true, opacity: 0.45 });
    const panelM = basic(0xd2dde3);
    const metalM = lam(0x8d979d), sheetM = lam(0xc9d2d6), pillowM = lam(0xdfe6e9);
    const frameM = lam(0x4a555c);

    /* corridor: x -1.85..1.85, z -12..15 */
    g.add(plane(3.7, 27, lam(0xffffff, { map: ft }), 0, 0.002, 1.5, -Math.PI / 2));
    g.add(plane(3.7, 27, ceilM, 0, 2.9, 1.5, Math.PI / 2));
    // left wall with the room-12 doorway at z -7.6..-6.0
    g.add(plane(4.4, 2.9, wallM, -1.85, 1.45, -9.8, 0, Math.PI / 2));
    g.add(plane(21, 2.9, wallM, -1.85, 1.45, 4.5, 0, Math.PI / 2));
    seg(-1.85, -12, -1.85, -7.6); seg(-1.85, -6.0, -1.85, 15);
    // right wall with the station doorway at z 3.2..4.8
    g.add(plane(15.2, 2.9, wallM, 1.85, 1.45, -4.4, 0, -Math.PI / 2));
    g.add(plane(10.2, 2.9, wallM, 1.85, 1.45, 9.9, 0, -Math.PI / 2));
    seg(1.85, -12, 1.85, 3.2); seg(1.85, 4.8, 1.85, 15);
    // far wall behind the stairs landing
    g.add(plane(3.7, 2.9, wallM, 0, 1.45, 15, 0, Math.PI));
    seg(-1.85, 15, 1.85, 15);
    // near wall behind the player at spawn
    g.add(plane(3.7, 2.9, wallM, 0, 1.45, -12, 0, 0));
    seg(-1.85, -12, 1.85, -12);

    /* ceiling panels + lights down the corridor */
    for (let i = 0; i < 6; i++) {
      const z = 11 - i * 4.4;
      g.add(box(1.35, 0.05, 0.42, panelM, 0, 2.88, z));
      g.add(light(0xbdd2dd, 0.85, 7.5, 0, 2.6, z));
    }

    /* corridor props: doors, cart, chairs, sign */
    for (let i = 0; i < 4; i++) {
      const z = 9.5 - i * 4.6;
      g.add(box(0.09, 2.1, 1.0, doorM, 1.79, 1.05, z));
      g.add(box(0.03, 0.5, 0.44, winM, 1.83, 1.62, z));
    }
    g.add(box(0.62, 0.74, 1.5, metalM, -1.35, 0.4, 7.0));
    g.add(box(0.66, 0.08, 1.54, lam(0xdde3e5), -1.35, 0.8, 7.0));
    seg(-1.66, 6.25, -1.66, 7.75);
    g.add(box(0.55, 0.06, 0.55, lam(0x37424a), 1.3, 0.45, -2.2));
    g.add(box(0.55, 0.6, 0.06, lam(0x37424a), 1.3, 0.72, -2.45));
    seg(1.02, -2.5, 1.58, -2.5);

    /* room 12: x -7.4..-1.85, z -9.6..-3.6 */
    g.add(plane(5.55, 6, lam(0xffffff, { map: ft }), -4.6, 0.002, -6.6, -Math.PI / 2));
    g.add(plane(5.55, 6, ceilM, -4.6, 2.9, -6.6, Math.PI / 2));
    g.add(plane(6, 2.9, wallM, -7.4, 1.45, -6.6, 0, Math.PI / 2));
    g.add(plane(5.55, 2.9, wallM, -4.6, 1.45, -9.6, 0, 0));
    g.add(plane(5.55, 2.9, wallM, -4.6, 1.45, -3.6, 0, Math.PI));
    seg(-7.4, -9.6, -7.4, -3.6); seg(-7.4, -9.6, -1.85, -9.6); seg(-7.4, -3.6, -1.85, -3.6);
    // door frame
    g.add(box(0.1, 2.15, 0.1, frameM, -1.85, 1.07, -7.6));
    g.add(box(0.1, 2.15, 0.1, frameM, -1.85, 1.07, -6.0));
    g.add(box(0.1, 0.12, 1.7, frameM, -1.85, 2.16, -6.8));
    g.add(light(0xb6ccd8, 0.8, 6.5, -4.4, 2.6, -6.4));
    g.add(box(1.2, 0.04, 0.4, panelM, -4.4, 2.86, -6.4));
    bed(g, -5.9, -7.9, 0, frameM, sheetM, pillowM);
    seg(-6.5, -8.9, -5.3, -8.9);
    bed(g, -3.1, -8.4, 0.12, frameM, sheetM, pillowM);
    seg(-3.7, -9.4, -2.5, -9.4);
    // monitor on a stand
    const mon = new T.Group(); mon.position.set(-5.9, 0, -6.1); g.add(mon);
    mon.add(box(0.06, 1.1, 0.06, metalM, 0, 0.55, 0));
    mon.add(box(0.34, 0.24, 0.2, lam(0x2b343a), 0, 1.2, 0));
    mon.add(plane(0.28, 0.18, basic(0xffffff, { map: tex(ecgTex()) }), 0, 1.2, 0.101));
    seg(-6.1, -6.1, -5.7, -6.1);
    // window with the night outside
    g.add(plane(1.7, 1.25, basic(0xffffff, { map: tex(nightTex()) }), -7.36, 1.62, -6.4, 0, Math.PI / 2));
    g.add(box(0.06, 1.35, 1.8, lam(0x39434a), -7.42, 1.62, -6.4));
    // chair + the bag from the story
    g.add(box(0.5, 0.06, 0.5, lam(0x37424a), -2.6, 0.45, -4.4));
    g.add(box(0.5, 0.55, 0.06, lam(0x37424a), -2.6, 0.7, -4.65));
    seg(-2.9, -4.65, -2.3, -4.65);
    g.add(box(0.42, 0.34, 0.24, lam(0x1d2226), -5.9, 0.17, -8.9));

    /* station: x 1.85..6.4, z 1.4..8.0 */
    g.add(plane(4.55, 6.6, lam(0xffffff, { map: ct }), 4.1, 0.002, 4.7, -Math.PI / 2));
    g.add(plane(4.55, 6.6, ceilM, 4.1, 2.9, 4.7, Math.PI / 2));
    g.add(plane(6.6, 2.9, wallM, 6.4, 1.45, 4.7, 0, -Math.PI / 2));
    g.add(plane(4.55, 2.9, wallM, 4.1, 1.45, 1.4, 0, 0));
    g.add(plane(4.55, 2.9, wallM, 4.1, 1.45, 8.0, 0, Math.PI));
    seg(6.4, 1.4, 6.4, 8.0); seg(1.85, 1.4, 6.4, 1.4); seg(1.85, 8.0, 6.4, 8.0);
    g.add(box(0.1, 2.15, 0.1, frameM, 1.85, 1.07, 3.2));
    g.add(box(0.1, 2.15, 0.1, frameM, 1.85, 1.07, 4.8));
    g.add(box(0.1, 0.12, 1.7, frameM, 1.85, 2.16, 4.0));
    g.add(light(0xb9cfdb, 0.9, 7, 4.2, 2.55, 4.6));
    g.add(box(1.2, 0.04, 0.4, panelM, 4.2, 2.86, 4.6));
    // counter
    g.add(box(2.6, 0.9, 0.7, lam(0x8d979d), 4.6, 0.45, 6.9));
    g.add(box(2.7, 0.07, 0.78, lam(0xdfe4e6), 4.6, 0.93, 6.9));
    seg(3.3, 6.55, 5.9, 6.55);
    g.add(box(0.4, 0.26, 0.24, lam(0x2b343a), 4.2, 1.1, 6.9));
    g.add(plane(0.34, 0.2, basic(0xffffff, { map: tex(ecgTex()) }), 4.2, 1.1, 7.03));
    g.add(box(0.5, 0.06, 0.5, lam(0x37424a), 5.6, 0.45, 5.9));
    // noticeboard + chairs
    g.add(plane(1.5, 1.0, basic(0xffffff, { map: tex(listTex()) }), 6.36, 1.55, 4.4, 0, -Math.PI / 2));
    g.add(box(0.5, 0.06, 0.5, lam(0x37424a), 2.6, 0.45, 2.4));
    seg(2.3, 2.65, 2.9, 2.65);
    bed(g, 5.4, 2.6, 0, frameM, sheetM, pillowM);
    seg(4.9, 1.6, 5.9, 1.6);

    /* stairs landing at the far end */
    const stepM = lam(0x3b4247), edgeM = lam(0x2a3034);
    for (let i = 0; i < 7; i++) {
      g.add(box(3.2, 0.18, 0.34, stepM, 0, 0.09 + i * 0.18, 13.6 + i * 0.34));
      g.add(box(3.2, 0.02, 0.05, edgeM, 0, 0.19 + i * 0.18, 13.78 + i * 0.34));
    }
    const railM = lam(0x6b757c);
    g.add(box(0.05, 0.05, 2.4, railM, -1.4, 1.0, 14.4));
    g.add(box(0.05, 0.05, 2.4, railM, 1.4, 1.0, 14.4));

    scene.fog = new T.Fog(0x070a0d, 9, 26);
    return g;
  }

  /* ---------- roam api ---------- */
  function placeActor(id, x, z, rot, act) {
    const a = actors[id]; if (!a) return;
    a.visible = true; a.position.set(x, 0, z); a.rotation.y = rot || 0;
    const u = a.userData;
    u.t = 1; u.act = act || 'idle'; u.from = null; u.p2 = null;
    if (!u.phase) u.phase = Math.random() * 6;
  }
  function hideActorsExcept(ids) {
    for (const k in actors) actors[k].visible = ids.indexOf(k) >= 0;
  }
  function setActorPose(id, act) { const a = actors[id]; if (a && a.userData.act !== act) a.userData.act = act; }
  function freeCamera(px, py, pz, lx, ly, lz) {
    freeCam = true; follow = null; camKeys = null;
    camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz);
    camera.userData.look = null;
  }
  function collide(x, z, r) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const ax = c[0], az = c[1], bx = c[2], bz = c[3];
      const dx = bx - ax, dz = bz - az;
      const L = dx * dx + dz * dz || 1e-6;
      let t = ((x - ax) * dx + (z - az) * dz) / L;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + dx * t, cz = az + dz * t;
      let nx = x - cx, nz = z - cz;
      const d = Math.hypot(nx, nz);
      if (d < r) {
        if (d < 1e-4) { nx = 1; nz = 0; }
        const k = (r - d) / (d || 1);
        x += nx * k; z += nz * k;
      }
    }
    return [x, z];
  }
  function zoneAt(x, z) {
    if (x < -1.85) return 'room12';
    if (x > 1.85) return 'station';
    if (z > 13.4) return 'stairs';
    return 'corridor';
  }

  const BUILDERS = { corridor: buildCorridor, room12: buildRoom12, station: buildStation, stairs: buildStairs };

  /* ---------- api ---------- */
  function init(canvas) {
    renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x05070a, 1);
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(52, 1, 0.1, 60);
    camera.position.set(0, 1.6, 4);
    clock = new T.Clock();
    for (const id in LOOK) actors[id] = buildCharacter(id);
    keyLight = new T.PointLight(0xc3d6e2, 0.55, 8, 2);
    scene.add(keyLight);
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  }

  function resize() {
    if (!renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = h > w * 1.9 ? 60 : 52;
    camera.updateProjectionMatrix();
  }

  function setScene(name) {
    if (currentName === name && current) return;
    if (current) { scene.remove(current); disposeTree(current); }
    currentName = name;
    current = (BUILDERS[name] || buildCorridor)();
    scene.add(current);
    dust = null;
  }

  function disposeTree(o) {
    o.traverse(n => {
      if (n.geometry) n.geometry.dispose();
      if (n.material) {
        const ms = Array.isArray(n.material) ? n.material : [n.material];
        ms.forEach(m => { if (m.map && m.map.dispose) m.map.dispose(); m.dispose(); });
      }
    });
  }

  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function setCamera(keys, dur, followSpec) {
    follow = followSpec || null;
    if (!keys || !keys.length) return;
    keys = keys.map(k => ({ p: k.p.slice(), l: k.l.slice() }));
    camKeys = keys; camT = 0; camDur = Math.max(0.5, dur || 6);
    if (keys.length === 1) {
      camera.position.fromArray(keys[0].p);
      camera.userData.look = new T.Vector3().fromArray(keys[0].l);
      camera.lookAt(camera.userData.look);
      camT = 1;
    }
  }

  function applyActors(spec, dur, snap) {
    for (const id in actors) {
      const a = actors[id], s = spec && spec[id];
      if (!s) { a.visible = false; continue; }
      a.visible = true;
      const to = new T.Vector3(s.p[0], s.p[1] || 0, s.p[2]);
      const rot = s.r === undefined ? 0 : s.r;
      if (snap || !a.userData.inited) {
        a.position.copy(to); a.rotation.y = rot;
        a.userData.inited = true;
        a.userData.t = 1;
      } else {
        a.userData.from = a.position.clone();
        a.userData.to = to;
        a.userData.rotFrom = a.rotation.y;
        a.userData.rotTo = rot;
        a.userData.t = 0;
      }
      const dist = a.userData.from ? a.userData.from.distanceTo(to) : 0;
      a.userData.dur = (s.a === 'walk' && dist > 0.3)
        ? Math.max(0.8, Math.min(22, dist / 1.15))
        : Math.max(0.6, dur || 4);
      a.userData.act = s.a || 'idle';
      a.userData.p2 = s.p2 ? new T.Vector3(s.p2[0], s.p2[1] || 0, s.p2[2]) : null;
      a.userData.phase = 0;
      [a.userData.armL, a.userData.armR, a.userData.elbowL, a.userData.elbowR,
       a.userData.legL, a.userData.legR, a.userData.kneeL, a.userData.kneeR].forEach(o => {
        if (o) o.rotation.set(0, 0, 0);
      });
      a.userData.torso.rotation.set(0, 0, 0);
      a.userData.head.rotation.set(0, 0, 0);
    }
  }

  function animate(a, dt) {
    const u = a.userData, act = u.act;
    const walk = act === 'walk';
    u.phase += dt * (walk ? 7.4 : act === 'turn' ? 5.0 : 1.7);
    const p = u.phase, s = Math.sin(p);
    if (walk) {
      u.legL.rotation.x = s * 0.62; u.legR.rotation.x = -s * 0.62;
      u.kneeL.rotation.x = Math.max(0, -Math.sin(p + 0.55)) * 0.95;
      u.kneeR.rotation.x = Math.max(0, Math.sin(p + 0.55)) * 0.95;
      u.armL.rotation.x = -s * 0.52; u.armR.rotation.x = s * 0.52;
      u.armL.rotation.z = 0.06; u.armR.rotation.z = -0.06;
      u.elbowL.rotation.x = -0.3 - Math.max(0, -s) * 0.4;
      u.elbowR.rotation.x = -0.3 - Math.max(0, s) * 0.4;
      u.hips.position.y = u.baseY + Math.abs(s) * 0.032;
      u.torso.rotation.y = s * 0.07;
      u.torso.rotation.x = 0.04;
      u.head.rotation.y = -s * 0.04;
    } else if (act === 'turn') {
      u.legL.rotation.x = s * 0.28; u.legR.rotation.x = -s * 0.28;
      u.kneeL.rotation.x = Math.max(0, -s) * 0.5;
      u.kneeR.rotation.x = Math.max(0, s) * 0.5;
      u.armL.rotation.x = -s * 0.22; u.armR.rotation.x = s * 0.22;
      u.elbowL.rotation.x = -0.25; u.elbowR.rotation.x = -0.25;
      u.hips.position.y = u.baseY + Math.abs(s) * 0.015;
      u.torso.rotation.y = s * 0.12;
    } else if (act === 'talk') {
      u.legL.rotation.x *= 0.85; u.legR.rotation.x *= 0.85;
      u.kneeL.rotation.x *= 0.85; u.kneeR.rotation.x *= 0.85;
      u.armR.rotation.x = -0.35 + Math.sin(u.phase * 1.5) * 0.3;
      u.armR.rotation.z = -0.2 + Math.sin(u.phase * 1.1) * 0.12;
      u.elbowR.rotation.x = -0.9 - Math.sin(u.phase * 1.6) * 0.25;
      u.armL.rotation.x = 0.05; u.elbowL.rotation.x = -0.25;
      u.head.rotation.y = Math.sin(u.phase * 0.6) * 0.14;
      u.head.rotation.x = Math.sin(u.phase * 1.4) * 0.05;
      u.torso.rotation.y = Math.sin(u.phase * 0.5) * 0.05;
      u.hips.position.y = u.baseY + Math.sin(u.phase * 1.2) * 0.006;
    } else if (act === 'crouch') {
      u.hips.position.y = u.baseY * 0.66;
      u.legL.rotation.x = -1.15; u.legR.rotation.x = -1.15;
      u.kneeL.rotation.x = 1.6; u.kneeR.rotation.x = 1.6;
      u.torso.rotation.x = 0.5;
      u.armR.rotation.x = -1.0; u.armL.rotation.x = -0.6;
      u.elbowR.rotation.x = -0.5; u.elbowL.rotation.x = -0.4;
      u.head.rotation.x = -0.15;
    } else {
      // idle: breathing, weight shift, small head turns
      const br = Math.sin(u.phase);
      u.legL.rotation.x *= 0.9; u.legR.rotation.x *= 0.9;
      u.kneeL.rotation.x *= 0.9; u.kneeR.rotation.x *= 0.9;
      u.armL.rotation.x *= 0.9; u.armR.rotation.x *= 0.9;
      u.armL.rotation.z = 0.07 + br * 0.01; u.armR.rotation.z = -0.07 - br * 0.01;
      u.elbowL.rotation.x = -0.18 + br * 0.02; u.elbowR.rotation.x = -0.18 - br * 0.02;
      u.hips.position.y = u.baseY + br * 0.005;
      u.torso.rotation.x = 0.02 + br * 0.008;
      u.torso.rotation.y = Math.sin(u.phase * 0.4) * 0.03;
      u.head.rotation.y = Math.sin(u.phase * 0.33) * 0.12;
      u.head.rotation.x = Math.sin(u.phase * 0.7) * 0.02;
      u.neck.rotation.y = Math.sin(u.phase * 0.33) * 0.05;
    }
  }

  function update(dt) {
    elapsed += dt;
    // camera
    if (freeCam) { /* roam mode positions the camera itself */ }
    else if (follow && actors[follow.id] && actors[follow.id].visible) {
      const a = actors[follow.id];
      const want = new T.Vector3(follow.p[0], follow.p[1], follow.p[2]).add(a.position);
      const k = 1 - Math.exp(-dt * (follow.smooth || 3.2));
      camera.position.lerp(want, k);
      const look = new T.Vector3(follow.l[0], follow.l[1], follow.l[2]).add(a.position);
      camera.userData.look = camera.userData.look || look.clone();
      camera.userData.look.lerp(look, k);
      camera.lookAt(camera.userData.look);
    } else if (camKeys && camT < 1) {
      camT = Math.min(1, camT + dt / camDur);
      const k = easeInOut(camT);
      const segs = camKeys.length - 1;
      const f = k * segs, i = Math.min(segs - 1, Math.floor(f)), sub = f - i;
      const a = camKeys[i], b = camKeys[i + 1] || a;
      const p = new T.Vector3().fromArray(a.p).lerp(new T.Vector3().fromArray(b.p), sub);
      const l = new T.Vector3().fromArray(a.l).lerp(new T.Vector3().fromArray(b.l), sub);
      camera.position.copy(p);
      camera.userData.look = l;
      camera.lookAt(l);
    } else if (camera.userData.look) {
      const hh = 0.014;
      camera.lookAt(camera.userData.look.x + Math.sin(elapsed * 0.45) * hh,
        camera.userData.look.y + Math.cos(elapsed * 0.6) * hh, camera.userData.look.z);
    }
    // actors
    for (const id in actors) {
      const a = actors[id];
      if (!a.visible) continue;
      const u = a.userData;
      if (u.t < 1) {
        u.t = Math.min(1, u.t + dt / u.dur);
        const e = easeInOut(u.t);
        a.position.lerpVectors(u.from, u.to, e);
        a.rotation.y = u.rotFrom + (u.rotTo - u.rotFrom) * e;
        if (u.act !== 'walk' && Math.abs(u.rotTo - u.rotFrom) > 0.7) u.act = 'turn';
        if (u.p2 && u.t > 0.98) {
          u.to.copy(u.p2); u.p2 = null; u.t = 0;
          u.from.copy(a.position); u.rotFrom = a.rotation.y;
          u.dur = Math.max(0.8, Math.min(22, u.from.distanceTo(u.to) / 1.15));
        } else if (u.t >= 1 && u.act === 'walk' && !u.p2) {
          u.act = 'idle';
        }
      }
      animate(a, dt);
    }
    if (monitorCtx && currentName === 'room12') drawECG((elapsed * 70) % 64);
    if (stairLight && currentName === 'stairs') {
      const f = Math.random() < 0.06 ? 0.35 : 1;
      stairLight.intensity = 0.95 * f * (0.92 + Math.sin(elapsed * 30) * 0.03);
    }
    if (dust) dust.rotation.y = elapsed * 0.012;
    if (keyLight) {
      const fwd = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(1.6);
      keyLight.position.copy(camera.position).add(fwd);
    }
    renderer.render(scene, camera);
  }

  function pickBowla(ndcX, ndcY) {
    const a = actors.bowla;
    if (!a || !a.visible) return false;
    const ray = new T.Raycaster();
    ray.setFromCamera({ x: ndcX, y: ndcY }, camera);
    return ray.intersectObject(a, true).length > 0;
  }

  function setFace(id, texture) {
    const a = actors[id];
    if (!a || !a.userData.face) return;
    const f = a.userData.face;
    f.material.map = texture; f.material.opacity = 1; f.material.needsUpdate = true;
  }

  function setLevel(name) {
    if (current) { scene.remove(current); disposeTree(current); }
    currentName = name;
    current = buildHospital();
    scene.add(current);
    dust = null;
  }

  return { init, update, setScene, setCamera, applyActors, pickBowla, setFace,
    setLevel, placeActor, hideActorsExcept, setActorPose, freeCamera, collide, zoneAt,
    get actors() { return actors; },
    get renderer() { return renderer; }, get camera() { return camera; },
    get sceneName() { return currentName; } };
})();
