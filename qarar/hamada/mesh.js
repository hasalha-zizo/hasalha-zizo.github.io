/* mesh.js — the character is a deformable sprite.
   A 14x22 grid of vertices sits over the figure; each vertex is a little spring
   that gets pushed where the finger lands and pulls back on its own. The feet
   row is pinned to the floor, the chest breathes. One draw call per layer. */
window.TomMesh = (function () {
  const NX = 14, NY = 22, N = (NX + 1) * (NY + 1);
  const K = 220;        // spring back to rest
  const C = 7;          // damping (applied exactly, so slow frames cannot kill the motion)
  const KC = 140;       // pull towards the neighbours (soft body, not jelly)
  const MAXD = 0.22;    // never let a vertex run away (body-heights)

  function create(canvas) {
    let gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true })
        || canvas.getContext('experimental-webgl');
    } catch (e) { gl = null; }
    if (!gl) return null;

    const VS = 'attribute vec2 aPos; attribute vec2 aUV; uniform vec2 uRes; varying vec2 vUV;' +
      'void main(){ vUV=aUV; vec2 p=aPos/uRes; gl_Position=vec4(p.x*2.0-1.0, 1.0-p.y*2.0, 0.0, 1.0); }';
    const FS = 'precision mediump float; uniform sampler2D uTex; uniform float uAlpha; varying vec2 vUV;' +
      'void main(){ vec4 c=texture2D(uTex,vUV); gl_FragColor=vec4(c.rgb, c.a*uAlpha); }';

    function mkShader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error('shader', gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    const vs = mkShader(gl.VERTEX_SHADER, VS), fs = mkShader(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('link', gl.getProgramInfoLog(prog)); return null; }
    gl.useProgram(prog);
    const aPos = gl.getAttribLocation(prog, 'aPos'), aUV = gl.getAttribLocation(prog, 'aUV');
    const uRes = gl.getUniformLocation(prog, 'uRes'), uTex = gl.getUniformLocation(prog, 'uTex');
    const uAlpha = gl.getUniformLocation(prog, 'uAlpha');

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    /* ---------- grid ---------- */
    const gu = new Float32Array(N), gv = new Float32Array(N);
    const nbr = new Int16Array(N * 4);
    for (let j = 0, i = 0; j <= NY; j++) {
      for (let k = 0; k <= NX; k++, i++) {
        gu[i] = k / NX; gv[i] = j / NY;
        nbr[i * 4] = k > 0 ? i - 1 : -1;
        nbr[i * 4 + 1] = k < NX ? i + 1 : -1;
        nbr[i * 4 + 2] = j > 0 ? i - NX - 1 : -1;
        nbr[i * 4 + 3] = j < NY ? i + NX + 1 : -1;
      }
    }
    const idx = new Uint16Array(NX * NY * 6);
    for (let j = 0, t = 0; j < NY; j++) {
      for (let k = 0; k < NX; k++) {
        const a = j * (NX + 1) + k, b = a + 1, c = a + NX + 1, d = c + 1;
        idx[t++] = a; idx[t++] = c; idx[t++] = b;
        idx[t++] = b; idx[t++] = c; idx[t++] = d;
      }
    }
    const uvArr = new Float32Array(N * 2);
    const posArr = new Float32Array(N * 2);
    const dx = new Float32Array(N), dy = new Float32Array(N);
    const vx = new Float32Array(N), vy = new Float32Array(N);

    const bufPos = gl.createBuffer(), bufUV = gl.createBuffer(), bufIdx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufIdx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufUV);
    gl.bufferData(gl.ARRAY_BUFFER, uvArr, gl.DYNAMIC_DRAW);

    /* ---------- state ---------- */
    let CW = 1, CH = 1, box = [0, 0, 1, 1];
    let view = { x: 0, y: 0, w: 1, h: 1 };
    let cssW = 1, cssH = 1, dpr = 1;
    let clock = 0;
    const tex = { base: null, pose: null };
    const imgs = { base: null, pose: null };
    const pending = { base: 0, pose: 0 };
    let ready = false;

    function setSprite(o) {
      CW = o.imgW || 1; CH = o.imgH || 1; box = o.box || [0, 0, CW, CH];
      const bw = box[2] - box[0], bh = box[3] - box[1];
      for (let i = 0; i < N; i++) {
        uvArr[i * 2] = (box[0] + gu[i] * bw) / CW;
        uvArr[i * 2 + 1] = (box[1] + gv[i] * bh) / CH;   // texture row 0 is the top of the image
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, bufUV);
      gl.bufferData(gl.ARRAY_BUFFER, uvArr, gl.DYNAMIC_DRAW);
      reset();
    }

    function reset() {
      dx.fill(0); dy.fill(0); vx.fill(0); vy.fill(0);
    }

    function upload(key, img) {
      if (!tex[key]) tex[key] = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex[key]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (key === 'base') { ready = true; if (api.onready) api.onready(); }
    }

    /* a small texture cache: the five poses stay decoded, so a reaction is
       instant instead of waiting for a decode on first use */
    const tcache = new Map(), torder = [];
    function remember(url, t) {
      tcache.set(url, t); torder.push(url);
      while (torder.length > 4) {
        const old = torder.shift();
        const dead = tcache.get(old);
        if (!dead) continue;
        tcache.delete(old);
        for (const k in tex) if (tex[k] === dead) tex[k] = null;
        gl.deleteTexture(dead);
      }
    }

    function setImage(key, url) {
      const token = ++pending[key];
      if (!url) { imgs[key] = null; tex[key] = null; return; }
      if (tcache.has(url)) {
        tex[key] = tcache.get(url);
        if (key === 'base' && !ready) { ready = true; if (api.onready) api.onready(); }
        return;
      }
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        if (pending[key] !== token) return;
        imgs[key] = im;
        upload(key, im);
        if (tex[key]) remember(url, tex[key]);
      };
      im.onerror = () => { if (pending[key] === token && key === 'pose' && api.onposefail) api.onposefail(url); };
      im.src = url;
    }

    /* ---------- physics ---------- */
    function impulse(u, v, o) {
      const r = o.r || 0.2, r2 = r * r;
      const ax = o.ax || 0, ay = o.ay || 0, spin = o.spin || 0;
      const pu = o.pu == null ? 0.5 : o.pu, pv = o.pv == null ? 0.2 : o.pv;
      for (let i = 0; i < N; i++) {
        const du = gu[i] - u, dv = gv[i] - v;
        const d2 = du * du + dv * dv;
        if (d2 > r2) continue;
        const w = 1 - d2 / r2;
        const f = w * w;
        vx[i] += ax * f; vy[i] += ay * f;
        if (spin) {
          const rx = gu[i] - pu, ry = gv[i] - pv;
          vx[i] += -ry * spin * f; vy[i] += rx * spin * f;
        }
      }
    }

    function step(dt) {
      if (!ready) return;
      const n = Math.min(8, Math.max(1, Math.ceil(dt / (1 / 120))));
      const h = Math.min(0.06, dt) / n;
      const damp = Math.exp(-C * h);
      for (let s = 0; s < n; s++) {
        for (let i = 0; i < N; i++) {
          let sx = 0, sy = 0, cnt = 0;
          for (let q = 0; q < 4; q++) {
            const j = nbr[i * 4 + q];
            if (j >= 0) { sx += dx[j]; sy += dy[j]; cnt++; }
          }
          const mx = cnt ? sx / cnt : 0, my = cnt ? sy / cnt : 0;
          vx[i] = (vx[i] + (-K * dx[i] + KC * (mx - dx[i])) * h) * damp;
          vy[i] = (vy[i] + (-K * dy[i] + KC * (my - dy[i])) * h) * damp;
          dx[i] += vx[i] * h; dy[i] += vy[i] * h;
          if (dx[i] > MAXD) { dx[i] = MAXD; vx[i] = 0; } else if (dx[i] < -MAXD) { dx[i] = -MAXD; vx[i] = 0; }
          if (dy[i] > MAXD) { dy[i] = MAXD; vy[i] = 0; } else if (dy[i] < -MAXD) { dy[i] = -MAXD; vy[i] = 0; }
        }
      }
    }

    /* ---------- draw ---------- */
    function fit() {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      cssW = r.width || 1; cssH = r.height || 1;
    }

    function positions() {
      const bx0 = box[0], by0 = box[1];
      const bw = box[2] - box[0], bh = box[3] - box[1];
      const kx = view.w / CW, ky = view.h / CH;
      const H = bh * ky;                       // figure height in css px
      const breathe = Math.sin(clock * 1.45) * 0.0045;
      const bob = Math.sin(clock * 0.83 + 1.1) * 0.0022;
      for (let i = 0; i < N; i++) {
        const v = gv[i];
        const pin = Math.min(1, Math.max(0, (0.955 - v) / 0.055));   // feet stay on the floor
        const chest = Math.exp(-Math.pow((v - 0.30) / 0.15, 2)) * pin;
        const head = Math.exp(-Math.pow((v - 0.09) / 0.10, 2)) * pin;
        const side = (gu[i] - 0.5) * 2;
        const ddx = dx[i] * pin + side * breathe * 0.35 * chest;
        const ddy = dy[i] * pin + (breathe * chest + bob * head);
        posArr[i * 2] = view.x + (bx0 + gu[i] * bw) * kx + ddx * H;
        posArr[i * 2 + 1] = view.y + (by0 + v * bh) * ky + ddy * H;
      }
    }

    function layer(key, alpha) {
      if (!tex[key] || alpha <= 0.001) return;
      gl.disable(gl.SCISSOR_TEST);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex[key]);
      gl.uniform1i(uTex, 0);
      gl.uniform1f(uAlpha, alpha);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    }

    function draw(poseAlpha) {
      fit();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!ready) return;
      positions();
      gl.useProgram(prog);
      gl.uniform2f(uRes, cssW, cssH);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufPos);
      gl.bufferData(gl.ARRAY_BUFFER, posArr, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufUV);
      gl.enableVertexAttribArray(aUV);
      gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufIdx);
      /* exactly one layer on screen: never the neutral under a pose */
      if (poseAlpha >= 0.5 && tex.pose) layer('pose', 1);
      else layer('base', 1);
    }

    /* displacement of a point, in body-heights, for tests */
    function sample(u, v) {
      let best = 0, bd = 9;
      for (let i = 0; i < N; i++) {
        const d = Math.abs(gu[i] - u) + Math.abs(gv[i] - v);
        if (d < bd) { bd = d; best = i; }
      }
      return { u: gu[best], v: gv[best], dx: dx[best], dy: dy[best], px: dx[best] * view.h };
    }

    const api = {
      setSprite: setSprite,
      setView: v => { view = v; },
      setImage: setImage,
      impulse: impulse,
      step: function (dt) { clock += dt; step(dt); },
      draw: draw,
      sample: sample,
      reset: reset,
      tick: function (dt) { clock += dt; },
      info: function () {
        return { verts: N, tris: idx.length / 3, ready: ready, pose: !!tex.pose,
          view: { x: +view.x.toFixed(1), y: +view.y.toFixed(1), w: +view.w.toFixed(1), h: +view.h.toFixed(1) } };
      },
      onready: null, onposefail: null
    };
    return api;
  }

  return { create: create };
})();
