(() => {
     const TAU = Math.PI * 2;
     const STRIDE_FLOATS = 22;

     let _s = 20261110;
     function resetSeed(s = 20261110) { _s = s >>> 0; }
     function rand() { _s = (_s * 1664525 + 1013904223) >>> 0; return _s / 4294967296; }
     const rnd = (a, b) => a + rand() * (b - a);
     const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
     const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
     const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
     const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
     const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
     const LIGHT = norm([-0.35, 0.55, 0.78]);

     function makeBufBuilder(cap = 16384) {
          let d = new Float32Array(cap * STRIDE_FLOATS), n = 0;
          return {
               put(p0, p1, p2, c0, c1, v, sf) {
                    if ((n + 1) * STRIDE_FLOATS > d.length) {
                         const nd = new Float32Array(d.length * 2);
                         nd.set(d);
                         d = nd;
                    }
                    const o = n * STRIDE_FLOATS;
                    d[o] = p0[0]; d[o + 1] = p0[1]; d[o + 2] = p0[2];
                    d[o + 3] = p1[0]; d[o + 4] = p1[1]; d[o + 5] = p1[2];
                    d[o + 6] = p2[0]; d[o + 7] = p2[1]; d[o + 8] = p2[2];
                    d[o + 9] = c0[0]; d[o + 10] = c0[1]; d[o + 11] = c0[2];
                    d[o + 12] = c1[0]; d[o + 13] = c1[1]; d[o + 14] = c1[2];
                    d[o + 15] = v[0]; d[o + 16] = v[1]; d[o + 17] = v[2];
                    d[o + 18] = sf[0]; d[o + 19] = sf[1]; d[o + 20] = sf[2]; d[o + 21] = sf[3];
                    n++;
               },
               data() { return d.subarray(0, n * STRIDE_FLOATS); },
               raw() { return d; },
               count() { return n; }
          };
     }

     function frame(center, axis) {
          const Z = norm(axis);
          let X = cross([0, 1, 0], Z);
          if (Math.hypot(...X) < 1e-3) X = [1, 0, 0];
          X = norm(X);
          const Y = cross(Z, X);
          return {
               pt: p => [
                    center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
                    center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
                    center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]
               ],
               dir: p => [
                    X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
                    X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
                    X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]
               ]
          };
     }

     function petalSurface(o) {
          const N = 140, R = new Float32Array(N + 1), Zt = new Float32Array(N + 1), PH = new Float32Array(N + 1), WD = new Float32Array(N + 1);
          let r = (o.r0 !== undefined ? o.r0 : 0.03) * o.L, z = 0;
          const wPowA = o.wPowA !== undefined ? o.wPowA : 0.78;
          const wPowB = o.wPowB !== undefined ? o.wPowB : 0.72;
          for (let i = 0; i <= N; i++) {
               const u = i / N, ph = o.phi0 + o.a1 * u + o.a2 * u * u * u;
               R[i] = r; Zt[i] = z; PH[i] = ph;
               WD[i] = o.W * Math.pow(Math.sin(Math.PI * Math.pow(u, wPowA)), wPowB);
               r += Math.sin(ph) * o.L / N;
               z += Math.cos(ph) * o.L / N;
          }
          const ca = Math.cos(o.az), sa = Math.sin(o.az);
          const notch = o.tipNotch || 0;
          const keel = o.keel !== undefined ? o.keel : 0.10;
          const width = u => {
               const uc = clamp(u, 0, 1), f = uc * N, i = Math.min(N - 1, f | 0);
               return WD[i] + (WD[i + 1] - WD[i]) * (f - i);
          };
          function pos(u, v) {
               const uc = clamp(u, 0, 1), f = uc * N, i = Math.min(N - 1, f | 0), t = f - i;
               let rr = R[i] + (R[i + 1] - R[i]) * t;
               let zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t;
               const ph = PH[i] + (PH[i + 1] - PH[i]) * t;
               const w = WD[i] + (WD[i + 1] - WD[i]) * t;
               if (notch > 0 && uc > 0.65) {
                    const dip = notch * o.L * smooth(0.68, 1.0, uc) * Math.exp(-(v * v) / 0.09);
                    rr -= Math.sin(ph) * dip;
                    zz -= Math.cos(ph) * dip;
               }
               const nr = -Math.cos(ph), nz = Math.sin(ph);
               const tw = o.tw * uc, ct = Math.cos(tw), st = Math.sin(tw);
               const off = w * (-o.k * v * v
                    + o.ruf * Math.sin(uc * o.fr + o.ph + v * 1.3) * v * v * smooth(0.15, 0.6, uc)
                    + o.ruf * 0.5 * Math.sin(uc * o.fr * 2.3 + o.ph * 2 - v * 2.0) * Math.abs(v) * v * v * uc
                    - keel * Math.exp(-(v * v) / 0.02));
               const sv = v * w;
               const sideAmt = sv * ct - off * st, nAmt = sv * st + off * ct;
               const rad = rr + nr * nAmt, zloc = zz + nz * nAmt, tang = sideAmt + o.bend * uc * uc * o.L;
               return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
          }
          function inner(u) {
               const i = Math.round(clamp(u, 0, 1) * N), ph = PH[i];
               return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
          }
          function normalAt(u, v) {
               const P = pos(u, v), e = 0.004;
               const Pu = pos(u + e, v), Pv = pos(u, v + e);
               let nl = norm(cross(
                    [Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]],
                    [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]
               ));
               const ni = inner(u);
               if (nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] < 0) nl = [-nl[0], -nl[1], -nl[2]];
               return [P, nl];
          }
          return { pos, width, inner, normalAt };
     }

     function addStemCurve(PTS, surfSamples, a0, a1, a2, c0, c1, c2, root, rad, nPts = 3600, colBase = [0.22, 0.42, 0.13], delay = 0.0) {
          const bez = (pA, pC, pB, t) => {
               const m = 1 - t;
               return [0, 1, 2].map(q => m * m * pA[q] + 2 * m * t * pC[q] + t * t * pB[q]);
          };
          for (let i = 0; i < nPts; i++) {
               const t = rand(), th = rnd(0, TAU);
               const q0 = bez(a0, c0, root, t), q1 = bez(a1, c1, root, t), q2 = bez(a2, c2, root, t);
               const n = [Math.cos(th), 0, Math.sin(th)];
               const p0 = [q0[0] + n[0] * rad, q0[1], q0[2] + n[2] * rad];
               const p1 = [q1[0] + n[0] * rad, q1[1], q1[2] + n[2] * rad];
               const p2 = [q2[0] + n[0] * rad, q2[1], q2[2] + n[2] * rad];
               const sh = (0.25 + 0.75 * Math.max(0, n[0] * LIGHT[0] + Math.abs(n[2]) * LIGHT[2])) * rnd(0.8, 1.15);
               const col1 = [colBase[0] * sh, colBase[1] * sh, colBase[2] * sh];
               const col0 = [col1[0] * 0.75, col1[1] * 0.78, col1[2] * 0.75];
               PTS.put(p0, p1, p2, col0, col1, [0, 0, 0], [rand(), 0, delay, 1.0 - t]);
               if (surfSamples && i % 40 === 0) surfSamples.push({ p0, p1, p2, delay, u: 1.0 - t });
          }
     }

     function addGossamerWeb(CONN, surfSamples, count = 4800, dxMin = 0.22, dxMax = 1.35) {
          if (!surfSamples.length) return;
          const bins = new Map(), bh = 0.024;
          surfSamples.forEach((s, i) => {
               const k = Math.floor(s.p2[1] / bh);
               if (!bins.has(k)) bins.set(k, []);
               bins.get(k).push(i);
          });
          let made = 0, guard = 0;
          while (made < count && guard++ < count * 35) {
               const a = surfSamples[(rand() * surfSamples.length) | 0];
               const row = bins.get(Math.floor(a.p2[1] / bh) + ((rand() * 3) | 0) - 1);
               if (!row) continue;
               const b = surfSamples[row[(rand() * row.length) | 0]];
               const dx = Math.abs(a.p2[0] - b.p2[0]);
               if (dx < dxMin || dx > dxMax) continue;
               const dz = -rnd(0.18, 0.45), g = rnd(0.3, 0.9);
               const col = [g, g * 0.95, g * 0.93];
               const col0 = [g * 0.3, g * 0.3, g * 0.3];
               const az0 = Math.min(a.p0[2], b.p0[2]) + dz;
               const az1 = Math.min(a.p1[2], b.p1[2]) + dz;
               const az2 = Math.min(a.p2[2], b.p2[2]) + dz;
               const sd = rand();
               CONN.put([a.p0[0], a.p0[1], az0], [a.p1[0], a.p1[1], az1], [a.p2[0], a.p2[1], az2], col0, col, [0, 0, 0], [sd, 0, a.delay, a.u]);
               CONN.put([b.p0[0], b.p0[1], az0], [b.p1[0], b.p1[1], az1], [b.p2[0], b.p2[1], az2], col0, col, [0, 0, 0], [sd, 0, b.delay, b.u]);
               made++;
          }
     }

     function buildHUD(cfg, palettes) {
          const hud = document.createElement('div');
          hud.className = 'hud';
          hud.id = 'hud';
          const palKeys = Object.keys(palettes);
          const swatches = palKeys.map((k, i) => {
               const p = palettes[k];
               return `<button class="swatch${i === 0 ? ' active' : ''}" data-pal="${k}" title="${p.name}" style="background:${p.swatch};"></button>`;
          }).join('');

          hud.innerHTML = `
               <div class="top-left">
                    <a class="back-link" href="index.html" title="Back to Flower Gallery">← Gallery</a>
                    <div class="title-tag">
                         <h1>${cfg.title}</h1>
                         <div class="sub" id="statusText">${cfg.latin || ''}</div>
                    </div>
               </div>
               <div class="hint">${cfg.hint || 'Drag to orbit · Scroll to zoom<br>Click for pulse · R re-bloom · H hide UI'}</div>
               <div class="dock active" id="dock">
                    <button class="btn primary" id="rebloomBtn" title="Replay bloom (R)">Re-bloom</button>
                    <button class="btn" id="pauseBtn" title="Pause / Resume (Space)">Pause</button>
                    <div class="sep"></div>
                    <div class="scrubber">
                         <label id="stageLabel">0%</label>
                         <input id="bloomRange" type="range" min="0" max="1000" value="0" aria-label="Bloom progress">
                    </div>
                    <div class="sep"></div>
                    <div class="palettes" title="Botanical variety">${swatches}</div>
                    <div class="sep"></div>
                    <button class="btn" id="snapBtn" title="Save snapshot (S)">Save</button>
               </div>
          `;
          document.body.appendChild(hud);
          return {
               hud,
               dock: document.getElementById('dock'),
               bloomRange: document.getElementById('bloomRange'),
               stageLabel: document.getElementById('stageLabel'),
               statusText: document.getElementById('statusText'),
               pauseBtn: document.getElementById('pauseBtn'),
               rebloomBtn: document.getElementById('rebloomBtn'),
               snapBtn: document.getElementById('snapBtn')
          };
     }

     const BASE_VS = `
attribute vec3 aPos0, aPos1, aPos2, aCol0, aCol1, aVec;
attribute vec4 aSF;
uniform mat3 uR;
uniform float uT, uBloom, uF, uAsp, uPs, uAlpha, uBias, uHair, uZoom, uPulse, uDur, uYOff;
uniform vec2 uMouseNDC, uMouseVel;
varying vec4 vC;
varying float vMode;

vec3 flow(vec3 p, float t){
  return vec3(
    sin(p.y * 1.9 + t * 0.55) + 0.6 * sin(p.z * 3.1 + p.x * 1.3 + t * 0.37),
    sin(p.x * 2.2 + t * 0.47 + 1.7) + 0.6 * sin(p.z * 2.7 - t * 0.41 + p.y * 0.9),
    sin(p.x * 2.9 + p.y * 1.1 + t * 0.43) + 0.6 * sin(p.y * 2.5 - t * 0.52)
  );
}

vec3 bloomPos(vec3 p0, vec3 p1, vec3 p2, float b){
  vec3 ctrl = 2.0 * p1 - 0.5 * (p0 + p2);
  float inv = 1.0 - b;
  return inv * inv * p0 + 2.0 * inv * b * ctrl + b * b * p2;
}

void main(){
  float s = aSF.x;
  float tip = aSF.y;
  float delay = aSF.z;
  float uCoord = aSF.w;

  if (uCoord < -0.5) {
    // Floating pollen / falling petals / ambient spores
    float isAmbient = step(uCoord, -1.5);
    float isPetal = step(uCoord, -2.5);
    float vis = mix(smoothstep(delay, delay + 0.18, uBloom), 1.0, isAmbient);
    if (isPetal > 0.5) vis = smoothstep(delay, delay + 0.25, uBloom);
    if (vis < 0.005) {
      gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
      gl_PointSize = 0.0;
      vC = vec4(0.0);
      vMode = 2.0;
      return;
    }
    float spd = isPetal > 0.5 ? 0.048 : mix(0.06, 0.032, isAmbient);
    float life = fract(uT * spd + s * 13.7);
    vec3 p = aPos0 + aPos1 * life + aPos2 * sin(life * 6.28318 + s * 24.0);
    p += 0.08 * flow(p * 1.3, uT * 0.9);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
    float md = length(sp - uMouseNDC);
    q += vec3(uMouseVel.x, -uMouseVel.y, 0.25) * exp(-md * md * 10.0) * (isPetal > 0.5 ? 0.45 : 0.24);
    w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    float fade = sin(life * 3.14159);
    float pScale = isPetal > 0.5 ? 3.2 : mix(1.4, 2.2, isAmbient);
    gl_PointSize = uPs * (6.0 / w) * sqrt(uZoom) * pScale * (0.65 + 0.55 * s);
    vC = vec4(aCol1 * (1.0 + 0.35 * uPulse), uAlpha * vis * fade * mix(0.92, 0.48, isAmbient - isPetal * 0.4));
    vMode = isPetal > 0.5 ? 3.0 + fract(uT * 0.16 + s * 7.3) : 2.0;
    return;
  }

  // Water ripple lines (uCoord > 1.5)
  if (uCoord > 1.5) {
    float ripplePhase = fract(uT * 0.22 + (uCoord - 2.0));
    float scale = 0.65 + 0.55 * ripplePhase;
    vec3 p = vec3(aPos2.x * scale, aPos2.y, aPos2.z * scale);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    gl_PointSize = 1.0;
    vC = vec4(aCol1, uAlpha * sin(ripplePhase * 3.14159) * smoothstep(0.05, 0.4, uBloom));
    vMode = 1.0;
    return;
  }

  float raw = clamp((uBloom - delay) / uDur, 0.0, 1.0);
  float bS = raw * raw * (3.0 - 2.0 * raw);
  float b = mix(bS, 1.0 - pow(1.0 - raw, 2.3), 0.32);
  b += 0.014 * sin(raw * 9.42477) * sin(raw * 3.14159);
  b = clamp(b, 0.0, 1.02);

  vec3 p = bloomPos(aPos0, aPos1, aPos2, b);
  float breathScale = 0.65 + 0.35 * b;
  p += 0.042 * breathScale * flow(p, uT);
  p += 0.011 * breathScale * flow(p * 3.7 + 4.0, uT * 1.9);
  p += 0.003 * vec3(sin(uT * 2.3 + s * 90.0), cos(uT * 2.9 + s * 70.0), sin(uT * 1.7 + s * 50.0));

  float hairScale = 0.22 + 0.78 * smoothstep(0.10, 0.92, b);
  vec3 hv = aVec * uHair * hairScale * (0.7 + 0.5 * sin(uT * 1.4 + s * 40.0));
  hv += length(aVec) * 0.38 * hairScale * vec3(sin(uT * 2.1 + s * 61.0), cos(uT * 1.7 + s * 47.0), sin(uT * 1.3 + s * 29.0));
  p += tip * hv;

  vec3 q = uR * p;
  float w = 6.0 - q.z;
  vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
  float md = length(sp - uMouseNDC);
  float breeze = exp(-md * md * 18.0);
  q += vec3(uMouseVel.x, -uMouseVel.y, -0.35) * breeze * (0.06 + 0.14 * tip) * (0.4 + 0.6 * b);
  if (uPulse > 0.001) {
    float wave = sin(length(p) * 5.0 - (1.0 - uPulse) * 14.0);
    q += normalize(q + vec3(0.001)) * uPulse * 0.03 * wave;
  }

  w = 6.0 - q.z;
  gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
  gl_PointSize = uPs * (6.0 / w) * mix(1.0, sqrt(uZoom), 0.7);

  float colReveal = smoothstep(0.08, 0.85, b);
  vec3 col = mix(aCol0, aCol1, colReveal);
  float openingGlow = sin(raw * 3.14159) * 0.22;
  float pulseGlow = uPulse * 0.25 * (0.5 + 0.5 * sin(uCoord * 6.0 + s * 10.0));
  col = min(vec3(1.0), col * (1.0 + openingGlow + pulseGlow));

  vC = vec4(col, uAlpha * (1.0 - 0.45 * tip));
  vMode = 1.0;
}`;

     const FS_PTS = `
precision mediump float;
varying vec4 vC;
varying float vMode;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (vMode > 2.5) {
    float ang = (vMode - 3.0) * 6.28318;
    float c = cos(ang), sn = sin(ang);
    vec2 q = vec2(uv.x * c - uv.y * sn, uv.x * sn + uv.y * c);
    float m = smoothstep(0.24, 0.10, q.x * q.x * 1.2 + q.y * q.y * 3.8);
    if (m < 0.02) discard;
    gl_FragColor = vec4(vC.rgb, vC.a * m);
  } else if (vMode > 1.5) {
    float g = exp(-r2 * 14.0) * smoothstep(0.25, 0.02, r2);
    if (g < 0.01) discard;
    gl_FragColor = vec4(vC.rgb, vC.a * g);
  } else {
    if (r2 > 0.27) discard;
    gl_FragColor = vC;
  }
}`;

     const FS_LINE = `
precision mediump float;
varying vec4 vC;
varying float vMode;
void main(){
  gl_FragColor = vC;
}`;

     function initFlower(cfg) {
          const cv = document.getElementById('gl');
          const gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
          const ui = buildHUD(cfg, cfg.palettes);
          const palKeys = Object.keys(cfg.palettes);
          let currentPalette = cfg.palettes[palKeys[0]];

          function sh(type, src) {
               const s = gl.createShader(type);
               gl.shaderSource(s, src);
               gl.compileShader(s);
               if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
               return s;
          }
          const vsSource = cfg.vsSource || BASE_VS;
          function makeProg(fsSrc) {
               const p = gl.createProgram();
               gl.attachShader(p, sh(gl.VERTEX_SHADER, vsSource));
               gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fsSrc));
               gl.linkProgram(p);
               if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
               const loc = {};
               for (const n of ['aPos0', 'aPos1', 'aPos2', 'aCol0', 'aCol1', 'aVec', 'aSF']) loc[n] = gl.getAttribLocation(p, n);
               const U = {};
               for (const n of ['uR', 'uT', 'uBloom', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair', 'uZoom', 'uPulse', 'uDur', 'uYOff', 'uMouseNDC', 'uMouseVel']) U[n] = gl.getUniformLocation(p, n);
               return { p, loc, U };
          }
          const progPts = makeProg(FS_PTS);
          const progLine = makeProg(FS_LINE);

          let B = null;
          let dynamicState = null;
          function uploadBuf(builder, usage = gl.STATIC_DRAW) {
               const b = gl.createBuffer();
               gl.bindBuffer(gl.ARRAY_BUFFER, b);
               gl.bufferData(gl.ARRAY_BUFFER, builder.data(), usage);
               return { b, n: builder.count(), builder };
          }
          function rebuildBuffers() {
               if (B) {
                    gl.deleteBuffer(B.pts.b);
                    gl.deleteBuffer(B.hair.b);
                    gl.deleteBuffer(B.conn.b);
                    gl.deleteBuffer(B.pollen.b);
                    if (B.extra) gl.deleteBuffer(B.extra.b);
               }
               resetSeed(cfg.seed || 20261110);
               const built = cfg.buildScene(currentPalette);
               B = {
                    pts: uploadBuf(built.PTS),
                    hair: uploadBuf(built.HAIR),
                    conn: uploadBuf(built.CONN),
                    pollen: uploadBuf(built.POLLEN),
                    extra: built.EXTRA ? uploadBuf(built.EXTRA, gl.DYNAMIC_DRAW) : null
               };
               dynamicState = built.state || null;
          }
          rebuildBuffers();

          function bind(o, loc) {
               gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
               const S = STRIDE_FLOATS * 4;
               const bindAttr = (name, size, off) => {
                    if (loc[name] < 0) return;
                    gl.enableVertexAttribArray(loc[name]);
                    gl.vertexAttribPointer(loc[name], size, gl.FLOAT, false, S, off);
               };
               bindAttr('aPos0', 3, 0);
               bindAttr('aPos1', 3, 12);
               bindAttr('aPos2', 3, 24);
               bindAttr('aCol0', 3, 36);
               bindAttr('aCol1', 3, 48);
               bindAttr('aVec', 3, 60);
               bindAttr('aSF', 4, 72);
          }

          let W, H, DPR;
          function resize() {
               DPR = Math.min(window.devicePixelRatio || 1, 2);
               W = innerWidth; H = innerHeight;
               cv.width = W * DPR; cv.height = H * DPR;
               gl.viewport(0, 0, cv.width, cv.height);
          }
          addEventListener('resize', resize);
          resize();

          const mouse = { x: 0, y: 0, tx: 0, ty: 0, ndcX: 0, ndcY: 0, vx: 0, vy: 0 };
          const orbit = { yaw: cfg.initYaw || 0, pitch: cfg.initPitch || 0, tYaw: cfg.initYaw || 0, tPitch: cfg.initPitch || 0, dragging: false, lx: 0, ly: 0, downX: 0, downY: 0 };
          let zoom = cfg.initZoom || 1.0, tZoom = cfg.initZoom || 1.0;
          let paused = false, scrubbing = false;
          let t = 0, bloom = 0, pulse = 0;
          const bloomDuration = cfg.bloomDuration || 6.4;
          const morphDur = cfg.morphDur || 0.38;
          const yOff = cfg.yOff !== undefined ? cfg.yOff : 0.15;
          let last = performance.now();

          let idleTimer = null;
          function wakeDock() {
               ui.dock.classList.add('active');
               clearTimeout(idleTimer);
               idleTimer = setTimeout(() => ui.dock.classList.remove('active'), 3800);
          }
          wakeDock();

          function triggerBloom() {
               bloom = 0;
               pulse = 0;
               if (cfg.onReset) cfg.onReset(dynamicState, B, gl);
               if (paused) {
                    paused = false;
                    ui.pauseBtn.textContent = 'Pause';
               }
               wakeDock();
          }

          cv.addEventListener('pointerdown', e => {
               orbit.dragging = true;
               orbit.lx = orbit.downX = e.clientX;
               orbit.ly = orbit.downY = e.clientY;
               cv.setPointerCapture(e.pointerId);
          });
          cv.addEventListener('pointermove', e => {
               const nx = (e.clientX / W) * 2 - 1;
               const ny = (e.clientY / H) * 2 - 1;
               mouse.vx = clamp(mouse.vx + (nx - mouse.tx) * 2.8, -1.6, 1.6);
               mouse.vy = clamp(mouse.vy + (ny - mouse.ty) * 2.8, -1.6, 1.6);
               mouse.tx = nx;
               mouse.ty = ny;
               mouse.ndcX = nx;
               mouse.ndcY = -ny;
               if (orbit.dragging) {
                    orbit.tYaw = clamp(orbit.tYaw + (e.clientX - orbit.lx) * 0.0055, -1.6, 1.6);
                    orbit.tPitch = clamp(orbit.tPitch + (e.clientY - orbit.ly) * 0.0045, -1.0, 1.0);
                    orbit.lx = e.clientX;
                    orbit.ly = e.clientY;
               }
          });
          cv.addEventListener('pointerup', e => {
               if (!orbit.dragging) return;
               orbit.dragging = false;
               if (Math.hypot(e.clientX - orbit.downX, e.clientY - orbit.downY) < 6) {
                    pulse = 1.0;
               }
          });
          cv.addEventListener('wheel', e => {
               e.preventDefault();
               tZoom = clamp(tZoom * Math.exp(-e.deltaY * 0.0008), 0.65, 2.3);
               wakeDock();
          }, { passive: false });
          cv.addEventListener('dblclick', () => {
               orbit.tYaw = cfg.initYaw || 0;
               orbit.tPitch = cfg.initPitch || 0;
               tZoom = cfg.initZoom || 1.0;
               pulse = 1.0;
               wakeDock();
          });

          ui.rebloomBtn.addEventListener('click', triggerBloom);
          ui.pauseBtn.addEventListener('click', () => {
               paused = !paused;
               ui.pauseBtn.textContent = paused ? 'Resume' : 'Pause';
               wakeDock();
          });
          ui.bloomRange.addEventListener('input', () => {
               scrubbing = true;
               bloom = Number(ui.bloomRange.value) / 1000;
               wakeDock();
          });
          ui.bloomRange.addEventListener('change', () => { scrubbing = false; });

          document.querySelectorAll('.swatch').forEach(btn => {
               btn.addEventListener('click', () => {
                    const key = btn.dataset.pal;
                    if (!cfg.palettes[key]) return;
                    document.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
                    btn.classList.add('active');
                    currentPalette = cfg.palettes[key];
                    rebuildBuffers();
                    triggerBloom();
               });
          });

          ui.snapBtn.addEventListener('click', () => {
               const a = document.createElement('a');
               a.download = `${cfg.slug}-${currentPalette.name.toLowerCase().replace(/\s+/g, '-')}.png`;
               a.href = cv.toDataURL('image/png');
               a.click();
          });

          addEventListener('keydown', e => {
               if (e.key === ' ') {
                    paused = !paused;
                    ui.pauseBtn.textContent = paused ? 'Resume' : 'Pause';
                    e.preventDefault();
                    wakeDock();
               } else if (e.key === 'r' || e.key === 'R') {
                    triggerBloom();
               } else if (e.key === 'h' || e.key === 'H') {
                    ui.hud.classList.toggle('hidden');
               } else if (e.key === 's' || e.key === 'S') {
                    ui.snapBtn.click();
               }
          });

          function setUniforms(U, R, asp, fVal, psVal, hairVal) {
               gl.uniformMatrix3fv(U.uR, false, R);
               gl.uniform1f(U.uT, t);
               gl.uniform1f(U.uBloom, bloom);
               gl.uniform1f(U.uAsp, asp);
               gl.uniform1f(U.uF, fVal);
               gl.uniform1f(U.uPs, psVal);
               gl.uniform1f(U.uHair, hairVal);
               gl.uniform1f(U.uZoom, zoom);
               gl.uniform1f(U.uPulse, pulse);
               gl.uniform1f(U.uDur, morphDur);
               gl.uniform1f(U.uYOff, yOff);
               gl.uniform2f(U.uMouseNDC, mouse.ndcX, mouse.ndcY);
               gl.uniform2f(U.uMouseVel, mouse.vx, mouse.vy);
          }

          function frameLoop(now) {
               const dt = Math.min(0.05, (now - last) / 1000);
               last = now;
               if (!paused) {
                    t += dt;
                    if (!scrubbing && bloom < 1.0) {
                         bloom = Math.min(1.0, bloom + dt / bloomDuration);
                    }
               }
               pulse = Math.max(0, pulse - dt * 1.15);

               mouse.x += (mouse.tx - mouse.x) * 0.05;
               mouse.y += (mouse.ty - mouse.y) * 0.05;
               mouse.vx *= Math.pow(0.04, dt);
               mouse.vy *= Math.pow(0.04, dt);
               orbit.yaw += (orbit.tYaw - orbit.yaw) * 0.07;
               orbit.pitch += (orbit.tPitch - orbit.pitch) * 0.07;
               zoom += (tZoom - zoom) * 0.08;

               if (!scrubbing) ui.bloomRange.value = Math.round(bloom * 1000);
               const pct = Math.round(bloom * 100);
               ui.stageLabel.textContent = `${pct}%`;
               ui.statusText.textContent = cfg.statusFor
                    ? cfg.statusFor(bloom, currentPalette, dynamicState)
                    : (bloom < 0.05 ? `${currentPalette.name} · Bud`
                         : bloom < 0.45 ? `${currentPalette.name} · Unfurling`
                              : bloom < 0.98 ? `${currentPalette.name} · Blooming`
                                   : `${currentPalette.name} · Full Bloom`);

               const ay = Math.sin(t * 0.23) * 0.10 + mouse.x * 0.22 + orbit.yaw;
               const ax = Math.sin(t * 0.17 + 1) * 0.04 + mouse.y * 0.12 + orbit.pitch;
               const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
               const R = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
               const asp = cv.width / cv.height;
               const fVal = Math.min(6 / 2.0, 6 * asp / 1.8) * (cfg.fovScale || 1.0);
               const psVal = Math.max(1.6, Math.min(cv.height, cv.width * 1.2) / 900 * 2.5);
               const hairVal = 1.0 + 0.45 * Math.sin(t * 0.55);

               if (cfg.onFrame && !paused) {
                    cfg.onFrame({ dt, t, bloom, R, asp, fVal, zoom, yOff, mouse, state: dynamicState, B, gl });
               }

               gl.depthMask(true);
               gl.clearColor(0, 0, 0, 1);
               gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
               gl.enable(gl.DEPTH_TEST);
               gl.depthFunc(gl.LEQUAL);

               gl.useProgram(progPts.p);
               setUniforms(progPts.U, R, asp, fVal, psVal, hairVal);
               gl.disable(gl.BLEND);
               gl.depthMask(true);
               gl.uniform1f(progPts.U.uAlpha, 1.0);
               gl.uniform1f(progPts.U.uBias, 0.0);
               if (B.pts.n > 0) {
                    bind(B.pts, progPts.loc);
                    gl.drawArrays(gl.POINTS, 0, B.pts.n);
               }

               gl.useProgram(progLine.p);
               setUniforms(progLine.U, R, asp, fVal, psVal, hairVal);
               gl.enable(gl.BLEND);
               gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
               gl.depthMask(false);
               if (B.conn.n > 0) {
                    gl.uniform1f(progLine.U.uAlpha, cfg.connAlpha !== undefined ? cfg.connAlpha : (0.07 + 0.14 * smooth(0.15, 0.9, bloom)));
                    gl.uniform1f(progLine.U.uBias, 0.0);
                    bind(B.conn, progLine.loc);
                    gl.drawArrays(gl.LINES, 0, B.conn.n);
               }
               if (B.hair.n > 0) {
                    gl.uniform1f(progLine.U.uAlpha, cfg.hairAlpha !== undefined ? cfg.hairAlpha : 0.72);
                    gl.uniform1f(progLine.U.uBias, 0.004);
                    bind(B.hair, progLine.loc);
                    gl.drawArrays(gl.LINES, 0, B.hair.n);
               }
               if (B.extra && B.extra.n > 0) {
                    const exA = typeof cfg.extraAlpha === 'function' ? cfg.extraAlpha(bloom, dynamicState) : (cfg.extraAlpha !== undefined ? cfg.extraAlpha : 0.85);
                    if (exA > 0.004) {
                         gl.uniform1f(progLine.U.uAlpha, exA);
                         gl.uniform1f(progLine.U.uBias, 0.005);
                         bind(B.extra, progLine.loc);
                         gl.drawArrays(cfg.extraMode === 'POINTS' ? gl.POINTS : gl.LINES, 0, B.extra.n);
                    }
               }

               if (B.pollen.n > 0) {
                    gl.useProgram(progPts.p);
                    setUniforms(progPts.U, R, asp, fVal, psVal, hairVal);
                    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
                    gl.uniform1f(progPts.U.uAlpha, 0.85);
                    gl.uniform1f(progPts.U.uBias, 0.006);
                    bind(B.pollen, progPts.loc);
                    gl.drawArrays(gl.POINTS, 0, B.pollen.n);
               }

               requestAnimationFrame(frameLoop);
          }
          requestAnimationFrame(frameLoop);
     }

     window.FlowerEngine = {
          TAU, STRIDE_FLOATS, resetSeed, rand, rnd, clamp, smooth, mix3, norm, cross, LIGHT,
          makeBufBuilder, frame, petalSurface, addStemCurve, addGossamerWeb, initFlower
     };
})();
