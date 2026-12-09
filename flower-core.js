(() => {
     const TAU = Math.PI * 2;
     const STRIDE_FLOATS = 22;
     const PREFS_KEY = 'nh_prefs_v1';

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

     const QUALITY_PRESETS = {
          low: { label: 'Low', targetFps: 30, ptsScale: 0.40, lineScale: 0.30, atmoScale: 0.35, dprCap: 1.0 },
          medium: { label: 'Medium', targetFps: 60, ptsScale: 0.70, lineScale: 0.60, atmoScale: 0.65, dprCap: 1.5 },
          ultra: { label: 'Ultra', targetFps: 60, ptsScale: 1.00, lineScale: 1.00, atmoScale: 1.00, dprCap: 2.0 }
     };

     function loadPrefs() {
          const defaults = { v: 1, quality: 'auto', ambientVol: 0.35, chimeVol: 0.50, perfOpen: false };
          try {
               const raw = localStorage.getItem(PREFS_KEY);
               if (!raw) return defaults;
               const parsed = JSON.parse(raw);
               if (!parsed || typeof parsed !== 'object') return defaults;
               return {
                    v: 1,
                    quality: ['auto', 'low', 'medium', 'ultra'].includes(parsed.quality) ? parsed.quality : 'auto',
                    ambientVol: Number.isFinite(parsed.ambientVol) ? clamp(parsed.ambientVol, 0, 1) : defaults.ambientVol,
                    chimeVol: Number.isFinite(parsed.chimeVol) ? clamp(parsed.chimeVol, 0, 1) : defaults.chimeVol,
                    perfOpen: Boolean(parsed.perfOpen)
               };
          } catch (_) {
               return defaults;
          }
     }

     function savePrefs(prefs) {
          try {
               localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
          } catch (_) { /* ignore storage quota or private mode failures */ }
     }

     function recommendQuality() {
          const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
          const mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 4;
          const mobile = typeof innerWidth !== 'undefined' && innerWidth <= 768;
          if (cores <= 2 || mem <= 2) return 'low';
          if (mobile || cores <= 4 || mem <= 4) return 'medium';
          return 'ultra';
     }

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

     /**
      * Generates a parametric 3D petal/leaf surface using longitudinal curvature
      * integration, sinusoidal width tapering, cross-sectional cupping, edge ruffles,
      * and optional cherry-blossom tip notch.
      */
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

     function buildAtmosphere() {
          const FIRE = makeBufBuilder(340);
          const RAIN = makeBufBuilder(960);
          for (let i = 0; i < 320; i++) {
               const p0 = [rnd(-2.4, 2.4), rnd(-2.0, 2.0), rnd(-1.5, 1.5)];
               const drift = [rnd(-0.4, 0.4), rnd(-0.2, 0.5), rnd(-0.3, 0.3)];
               const amp = [rnd(0.12, 0.32), rnd(0.08, 0.22), rnd(0.12, 0.32)];
               const col = mix3([1.0, 0.86, 0.34], [0.76, 1.0, 0.42], rand());
               FIRE.put(p0, drift, amp, col, col, [0, 0, 0], [rand(), 0, rand(), -4.0]);
          }
          for (let i = 0; i < 460; i++) {
               const p0 = [rnd(-2.6, 2.8), rnd(1.9, 2.6), rnd(-1.6, 1.4)];
               const len = rnd(0.16, 0.34);
               const drop = [-0.045 * len, -len, 0.0];
               const col = [0.68, 0.80, 0.96];
               const sd = rand(), ph = rand();
               RAIN.put(p0, drop, [0, 0, 0], col, col, [0, 0, 0], [sd, 0, ph, -5.0]);
               RAIN.put(p0, drop, [0, 0, 0], col, col, [0, 0, 0], [sd, 1, ph, -5.0]);
          }
          return { FIRE, RAIN };
     }

     function createSoundEngine(prefs) {
          let ctx = null, master = null, windGain = null, windSrc = null, on = false;
          let ambientVol = prefs.ambientVol, chimeVol = prefs.chimeVol;
          const notes = [293.66, 349.23, 440.00, 523.25, 659.25, 783.99, 880.00];
          let activeVoices = 0;

          function ensure() {
               if (ctx) return;
               const AC = window.AudioContext || window.webkitAudioContext;
               if (!AC) return;
               ctx = new AC();
               master = ctx.createGain();
               master.gain.value = 0.0;
               const comp = ctx.createDynamicsCompressor();
               comp.threshold.value = -14;
               comp.ratio.value = 4;
               master.connect(comp);
               comp.connect(ctx.destination);

               const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
               const ch = buf.getChannelData(0);
               let last = 0;
               for (let i = 0; i < ch.length; i++) {
                    last = (last + 0.035 * (Math.random() * 2 - 1)) / 1.035;
                    ch[i] = last * 2.8;
               }
               windSrc = ctx.createBufferSource();
               windSrc.buffer = buf;
               windSrc.loop = true;
               const flt = ctx.createBiquadFilter();
               flt.type = 'bandpass';
               flt.frequency.value = 420;
               flt.Q.value = 2.4;
               windGain = ctx.createGain();
               windGain.gain.value = 0.04 * ambientVol;
               windSrc.connect(flt);
               flt.connect(windGain);
               windGain.connect(master);
               windSrc.start();
          }

          function chime(idx = -1, vol = 0.10) {
               if (!on || !ctx || chimeVol <= 0.01 || activeVoices >= 6) return;
               const now = ctx.currentTime;
               const freq = notes[idx >= 0 ? idx % notes.length : ((Math.random() * notes.length) | 0)];
               const osc = ctx.createOscillator();
               const g = ctx.createGain();
               osc.type = 'sine';
               osc.frequency.setValueAtTime(freq, now);
               g.gain.setValueAtTime(0.0001, now);
               g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * chimeVol * 1.6), now + 0.04);
               g.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);
               osc.connect(g);
               g.connect(master);
               activeVoices++;
               osc.onended = () => { activeVoices = Math.max(0, activeVoices - 1); };
               osc.start(now);
               osc.stop(now + 2.4);
          }

          return {
               toggle() {
                    ensure();
                    if (!ctx) return false;
                    if (ctx.state === 'suspended') ctx.resume();
                    on = !on;
                    master.gain.setTargetAtTime(on ? 0.50 : 0.0, ctx.currentTime, 0.15);
                    if (on) chime(2, 0.10);
                    return on;
               },
               setVolumes(amb, chm) {
                    ambientVol = clamp(amb, 0, 1);
                    chimeVol = clamp(chm, 0, 1);
                    if (on && ctx && windGain) {
                         windGain.gain.setTargetAtTime(0.04 * ambientVol, ctx.currentTime, 0.08);
                    }
               },
               updateWind(speed) {
                    if (!on || !ctx || !windGain) return;
                    windGain.gain.setTargetAtTime((0.03 + clamp(speed, 0, 1.5) * 0.14) * ambientVol, ctx.currentTime, 0.1);
               },
               suspend() {
                    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
               },
               resume() {
                    if (on && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
               },
               dispose() {
                    on = false;
                    try { if (windSrc) windSrc.stop(); } catch (_) {}
                    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
                    ctx = null;
               },
               chime,
               isOn: () => on
          };
     }

     function mkEl(tag, cls, text) {
          const el = document.createElement(tag);
          if (cls) el.className = cls;
          if (text !== undefined) el.textContent = text;
          return el;
     }

     function buildHUD(cfg, palettes, prefs) {
          if (location.search.includes('embed=1')) document.body.classList.add('embed-mode');
          const hud = mkEl('div', 'hud');
          hud.id = 'hud';

          const announcer = mkEl('div', 'sr-only');
          announcer.setAttribute('aria-live', 'polite');
          announcer.setAttribute('aria-atomic', 'true');

          const toast = mkEl('div', 'toast');
          toast.setAttribute('role', 'status');

          const topLeft = mkEl('div', 'top-left');
          const backLink = mkEl('a', 'back-link', '← Gallery');
          backLink.href = 'index.html';
          backLink.title = 'Back to Flower Gallery';

          const titleTag = mkEl('div', 'title-tag');
          const h1 = mkEl('h1', '', cfg.title);
          const statusText = mkEl('div', 'sub', cfg.latin || '');
          statusText.id = 'statusText';
          titleTag.append(h1, statusText);
          topLeft.append(backLink, titleTag);

          const hint = mkEl('div', 'hint');
          const hintLine1 = mkEl('div', '', cfg.hintLine1 || 'Drag/Arrows orbit · Scroll/Pinch zoom · 0 reset');
          const hintLine2 = mkEl('div', '', cfg.hintLine2 || 'R re-bloom · L speed/loop · A atmo · T theme · P stats · H UI');
          hint.append(hintLine1, hintLine2);

          const dock = mkEl('nav', 'dock active');
          dock.id = 'dock';
          dock.setAttribute('aria-label', 'Flower controls');

          const makeBtn = (id, text, title, cls = 'btn') => {
               const b = mkEl('button', cls, text);
               b.type = 'button';
               b.id = id;
               b.title = title;
               return b;
          };

          const rebloomBtn = makeBtn('rebloomBtn', 'Re-bloom', 'Replay bloom (R)', 'btn primary');
          const pauseBtn = makeBtn('pauseBtn', 'Pause', 'Pause or resume animation (Space)');
          pauseBtn.setAttribute('aria-pressed', 'false');
          const speedBtn = makeBtn('speedBtn', '1×', 'Cycle speed or continuous loop (L)');

          let actionBtn = null;
          if (cfg.action) {
               actionBtn = makeBtn('actionBtn', cfg.action.label, cfg.action.title || cfg.action.label);
          }

          const scrubber = mkEl('div', 'scrubber');
          const stageLabel = mkEl('label', '', '0%');
          stageLabel.id = 'stageLabel';
          stageLabel.setAttribute('for', 'bloomRange');
          const bloomRange = mkEl('input');
          bloomRange.id = 'bloomRange';
          bloomRange.type = 'range';
          bloomRange.min = '0';
          bloomRange.max = '1000';
          bloomRange.value = '0';
          bloomRange.setAttribute('aria-label', 'Bloom progress percentage');
          scrubber.append(stageLabel, bloomRange);

          const palDiv = mkEl('div', 'palettes');
          palDiv.setAttribute('role', 'group');
          palDiv.setAttribute('aria-label', 'Botanical color palettes');
          Object.keys(palettes).forEach((k, i) => {
               const p = palettes[k];
               const sw = mkEl('button', 'swatch' + (i === 0 ? ' active' : ''));
               sw.type = 'button';
               sw.dataset.pal = k;
               sw.title = p.name;
               sw.setAttribute('aria-label', `${p.name} palette`);
               sw.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
               sw.style.background = p.swatch;
               palDiv.appendChild(sw);
          });

          const atmoBtn = makeBtn('atmoBtn', 'Still', 'Cycle atmosphere: Still, Fireflies, Rain (A)');
          const themeBtn = makeBtn('themeBtn', 'Night', 'Cycle background theme: Night, Twilight, Sumi-e (T)');
          const soundBtn = makeBtn('soundBtn', 'Sound', 'Toggle generative sound (M)');
          soundBtn.setAttribute('aria-pressed', 'false');
          const settingsBtn = makeBtn('settingsBtn', '⚙', 'Graphics, audio, and performance settings');
          settingsBtn.setAttribute('aria-expanded', 'false');
          const snapBtn = makeBtn('snapBtn', 'Save', 'Save PNG snapshot (S)');

          const sep = () => mkEl('div', 'sep');
          dock.append(rebloomBtn, pauseBtn, speedBtn);
          if (actionBtn) dock.append(actionBtn);
          dock.append(sep(), scrubber, sep(), palDiv, sep(), atmoBtn, themeBtn, soundBtn, settingsBtn, snapBtn);

          // Settings popover
          const settingsPanel = mkEl('div', 'settings-panel');
          settingsPanel.setAttribute('role', 'dialog');
          settingsPanel.setAttribute('aria-label', 'Graphics and audio settings');

          const sHead = mkEl('div', 'settings-head');
          sHead.append(mkEl('span', '', 'Display & Audio'));
          const closeSetBtn = makeBtn('closeSetBtn', '✕', 'Close settings', 'seg-btn');
          sHead.append(closeSetBtn);

          const qualRow = mkEl('div', 'setting-row');
          qualRow.append(mkEl('span', '', 'Quality'));
          const qualSeg = mkEl('div', 'seg-group');
          const qualBtns = {};
          for (const qKey of ['auto', 'low', 'medium', 'ultra']) {
               const b = mkEl('button', 'seg-btn' + (prefs.quality === qKey ? ' active' : ''), qKey[0].toUpperCase() + qKey.slice(1));
               b.type = 'button';
               b.dataset.qual = qKey;
               b.setAttribute('aria-pressed', prefs.quality === qKey ? 'true' : 'false');
               qualBtns[qKey] = b;
               qualSeg.appendChild(b);
          }
          qualRow.append(qualSeg);

          const perfRow = mkEl('div', 'setting-row');
          perfRow.append(mkEl('span', '', 'Performance HUD (P)'));
          const perfToggleBtn = makeBtn('perfToggleBtn', prefs.perfOpen ? 'On' : 'Off', 'Toggle FPS & GPU overlay', 'seg-btn' + (prefs.perfOpen ? ' active' : ''));
          perfRow.append(perfToggleBtn);

          const ambRow = mkEl('div', 'setting-row');
          const ambLbl = mkEl('label', '', 'Wind Vol');
          ambLbl.setAttribute('for', 'ambVolRange');
          const ambVolRange = mkEl('input');
          ambVolRange.id = 'ambVolRange';
          ambVolRange.type = 'range';
          ambVolRange.min = '0'; ambVolRange.max = '100';
          ambVolRange.value = String(Math.round(prefs.ambientVol * 100));
          ambRow.append(ambLbl, ambVolRange);

          const chmRow = mkEl('div', 'setting-row');
          const chmLbl = mkEl('label', '', 'Chime Vol');
          chmLbl.setAttribute('for', 'chmVolRange');
          const chmVolRange = mkEl('input');
          chmVolRange.id = 'chmVolRange';
          chmVolRange.type = 'range';
          chmVolRange.min = '0'; chmVolRange.max = '100';
          chmVolRange.value = String(Math.round(prefs.chimeVol * 100));
          chmRow.append(chmLbl, chmVolRange);

          const motionRow = mkEl('div', 'setting-row');
          motionRow.append(mkEl('span', '', 'Reduced Motion'));
          const motionBadge = mkEl('span', 'sub', 'System');
          motionRow.append(motionBadge);

          settingsPanel.append(sHead, qualRow, perfRow, ambRow, chmRow, motionRow);

          const perfOverlay = mkEl('div', 'perf-overlay' + (prefs.perfOpen ? ' open' : ''));
          perfOverlay.setAttribute('aria-hidden', 'true');

          hud.append(announcer, toast, topLeft, hint, settingsPanel, perfOverlay, dock);
          document.body.appendChild(hud);

          return {
               hud, announcer, toast, dock, bloomRange, stageLabel, statusText,
               pauseBtn, speedBtn, rebloomBtn, actionBtn, atmoBtn, themeBtn, soundBtn,
               settingsBtn, closeSetBtn, settingsPanel, qualBtns, perfToggleBtn,
               ambVolRange, chmVolRange, motionBadge, perfOverlay, snapBtn
          };
     }

     const BASE_VS = `
attribute vec3 aPos0, aPos1, aPos2, aCol0, aCol1, aVec;
attribute vec4 aSF;
uniform mat3 uR;
uniform float uT, uBloom, uF, uAsp, uPs, uAlpha, uBias, uHair, uZoom, uPulse, uDur, uYOff, uInk, uPtsKeep, uLineKeep, uMotion;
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

vec3 toInk(vec3 c) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 chroma = c - lum;
  float baseLum = mix(0.66, 0.13, smoothstep(0.05, 1.0, lum));
  return clamp(vec3(baseLum) + chroma * 0.72, 0.04, 0.78);
}

void main(){
  float s = aSF.x;
  float tip = aSF.y;
  float delay = aSF.z;
  float uCoord = aSF.w;

  // Atmosphere: Rain streaks (-5.0)
  if (uCoord < -4.5) {
    if (s > uLineKeep) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); vMode = 1.0; return; }
    float fall = fract(uT * uMotion * (0.45 + 0.35 * s) + delay);
    vec3 p = aPos0 + vec3(-0.32, -4.5, 0.0) * fall + aPos1 * tip;
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    gl_PointSize = 1.0;
    vec3 col = mix(aCol1, vec3(0.22, 0.28, 0.36), uInk);
    vC = vec4(col, uAlpha * sin(fall * 3.14159));
    vMode = 1.0;
    return;
  }

  // Atmosphere: Blinking Fireflies (-4.0) with bloom gather & cursor lantern attraction
  if (uCoord < -3.5) {
    if (s > uPtsKeep) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); vMode = 2.0; return; }
    float life = fract(uT * 0.035 * uMotion + s * 15.1);
    vec3 p = aPos0 + aPos1 * life + aPos2 * sin(life * 6.28318 + s * 20.0);
    p = mix(p, p * 0.72 + vec3(0.0, 0.22, 0.18), 0.36 * uBloom);
    p += 0.14 * uMotion * flow(p * 1.1, uT * 0.8);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
    float md = length(sp - uMouseNDC);
    vec2 lantern = (uMouseNDC - sp) * exp(-md * md * 2.6) * 0.55;
    q += vec3(lantern.x + uMouseVel.x * 0.16, lantern.y - uMouseVel.y * 0.16, 0.22) * exp(-md * md * 1.8) * uMotion;
    w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    float blink = pow(0.5 + 0.5 * sin(uT * uMotion * (1.7 + s * 2.1) + delay * 40.0), 2.5);
    gl_PointSize = uPs * (6.0 / w) * sqrt(uZoom) * (2.2 + 2.4 * blink);
    vec3 col = mix(aCol1, vec3(0.74, 0.44, 0.08), uInk);
    vC = vec4(col, uAlpha * (0.14 + 0.86 * blink) * sin(life * 3.14159));
    vMode = 2.0;
    return;
  }

  if (uCoord < -0.5) {
    if (s > uPtsKeep) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); vMode = 2.0; return; }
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
    float life = fract(uT * spd * uMotion + s * 13.7);
    vec3 p = aPos0 + aPos1 * life + aPos2 * sin(life * 6.28318 + s * 24.0);
    p += 0.08 * uMotion * flow(p * 1.3, uT * 0.9);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
    float md = length(sp - uMouseNDC);
    q += vec3(uMouseVel.x, -uMouseVel.y, 0.25) * exp(-md * md * 10.0) * (isPetal > 0.5 ? 0.45 : 0.24) * uMotion;
    w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    float fade = sin(life * 3.14159);
    float pScale = isPetal > 0.5 ? 3.2 : mix(1.4, 2.2, isAmbient);
    gl_PointSize = uPs * (6.0 / w) * sqrt(uZoom) * pScale * (0.65 + 0.55 * s);
    vec3 col = aCol1 * (1.0 + 0.35 * uPulse);
    col = mix(col, toInk(col), uInk);
    vC = vec4(col, uAlpha * vis * fade * mix(0.92, 0.48, isAmbient - isPetal * 0.4));
    vMode = isPetal > 0.5 ? 3.0 + fract(uT * 0.16 * uMotion + s * 7.3) : 2.0;
    return;
  }

  // Adaptive vertex thinning (uPtsKeep for opaque points, uLineKeep for hair/conn lines)
  if (s > uPtsKeep && uAlpha >= 0.99) {
    gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
    gl_PointSize = 0.0;
    vC = vec4(0.0);
    vMode = 1.0;
    return;
  }
  if (s > uLineKeep && uAlpha < 0.99) {
    gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
    gl_PointSize = 0.0;
    vC = vec4(0.0);
    vMode = 1.0;
    return;
  }

  if (uCoord > 1.5) {
    float ripplePhase = fract(uT * 0.22 * uMotion + (uCoord - 2.0));
    float scale = 0.65 + 0.55 * ripplePhase;
    vec3 p = vec3(aPos2.x * scale, aPos2.y, aPos2.z * scale);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    gl_PointSize = 1.0;
    vec3 col = mix(aCol1, toInk(aCol1), uInk);
    vC = vec4(col, uAlpha * sin(ripplePhase * 3.14159) * smoothstep(0.05, 0.4, uBloom));
    vMode = 1.0;
    return;
  }

  float raw = clamp((uBloom - delay) / uDur, 0.0, 1.0);
  float bS = raw * raw * (3.0 - 2.0 * raw);
  float b = mix(bS, 1.0 - pow(1.0 - raw, 2.3), 0.32);
  b += 0.014 * uMotion * sin(raw * 9.42477) * sin(raw * 3.14159);
  b = clamp(b, 0.0, 1.02);

  vec3 p = bloomPos(aPos0, aPos1, aPos2, b);
  float breathScale = (0.65 + 0.35 * b) * uMotion;
  p += 0.042 * breathScale * flow(p, uT);
  p += 0.011 * breathScale * flow(p * 3.7 + 4.0, uT * 1.9);
  p += 0.003 * uMotion * vec3(sin(uT * 2.3 + s * 90.0), cos(uT * 2.9 + s * 70.0), sin(uT * 1.7 + s * 50.0));

  float hairScale = 0.22 + 0.78 * smoothstep(0.10, 0.92, b);
  vec3 hv = aVec * uHair * hairScale * (0.7 + 0.5 * uMotion * sin(uT * 1.4 + s * 40.0));
  hv += length(aVec) * 0.38 * hairScale * uMotion * vec3(sin(uT * 2.1 + s * 61.0), cos(uT * 1.7 + s * 47.0), sin(uT * 1.3 + s * 29.0));
  p += tip * hv;

  vec3 q = uR * p;
  float w = 6.0 - q.z;
  vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
  float md = length(sp - uMouseNDC);
  float breeze = exp(-md * md * 18.0);
  q += vec3(uMouseVel.x, -uMouseVel.y, -0.35) * breeze * (0.06 + 0.14 * tip) * (0.4 + 0.6 * b) * uMotion;
  if (uPulse > 0.001) {
    float wave = sin(length(p) * 5.0 - (1.0 - uPulse) * 14.0);
    q += normalize(q + vec3(0.001)) * uPulse * 0.03 * wave * uMotion;
  }

  w = 6.0 - q.z;
  gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
  gl_PointSize = uPs * (6.0 / w) * mix(1.0, sqrt(uZoom), 0.7);

  float colReveal = smoothstep(0.08, 0.85, b);
  vec3 col = mix(aCol0, aCol1, colReveal);
  float openingGlow = sin(raw * 3.14159) * 0.22;
  float pulseGlow = uPulse * 0.25 * (0.5 + 0.5 * sin(uCoord * 6.0 + s * 10.0));
  col = min(vec3(1.0), col * (1.0 + openingGlow + pulseGlow));
  col = mix(col, toInk(col), uInk);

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
          cv.tabIndex = 0;
          cv.setAttribute('role', 'img');
          cv.setAttribute('aria-label', `${cfg.title} interactive 3D WebGL bloom canvas`);

          let gl = null;
          try {
               gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true })
                    || cv.getContext('experimental-webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
          } catch (_) { gl = null; }

          if (!gl) {
               const fb = mkEl('div', 'webgl-fallback');
               fb.append(
                    mkEl('h1', '', `${cfg.title}`),
                    mkEl('p', '', 'WebGL is unavailable or disabled in this browser. Enable hardware acceleration or open on a WebGL-capable device.'),
                    Object.assign(mkEl('a', 'back-link', '← Back to Gallery'), { href: 'index.html' })
               );
               document.body.appendChild(fb);
               return;
          }

          const prefs = loadPrefs();
          const ui = buildHUD(cfg, cfg.palettes, prefs);
          const palKeys = Object.keys(cfg.palettes);
          let currentPalette = cfg.palettes[palKeys[0]];
          const sound = createSoundEngine(prefs);
          const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const sigOpt = ac ? { signal: ac.signal } : false;

          const reduceQuery = typeof window.matchMedia === 'function'
               ? window.matchMedia('(prefers-reduced-motion: reduce)')
               : { matches: false };
          let reducedMotion = Boolean(reduceQuery.matches);
          ui.motionBadge.textContent = reducedMotion ? 'Reduced' : 'Normal';

          let toastTimer = null;
          function notify(msg, announce = true) {
               ui.toast.textContent = msg;
               ui.toast.classList.add('visible');
               clearTimeout(toastTimer);
               toastTimer = setTimeout(() => ui.toast.classList.remove('visible'), 2200);
               if (announce) ui.announcer.textContent = msg;
          }

          let autoTier = recommendQuality();
          let activeTier = prefs.quality === 'auto' ? autoTier : prefs.quality;
          let fpsWindowFrames = 0, fpsWindowStart = performance.now();
          let currentFps = 60, avgFps = 60, frameMs = 16.7;
          let slowWindows = 0, fastWindows = 0, lastTierSwitch = performance.now();

          function getQualitySpec() {
               return QUALITY_PRESETS[activeTier] || QUALITY_PRESETS.medium;
          }

          let progPts = null, progLine = null;
          let B = null, atmoBufs = null, dynamicState = null;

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
               const vs = sh(gl.VERTEX_SHADER, vsSource);
               const fs = sh(gl.FRAGMENT_SHADER, fsSrc);
               gl.attachShader(p, vs);
               gl.attachShader(p, fs);
               gl.linkProgram(p);
               gl.deleteShader(vs);
               gl.deleteShader(fs);
               if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
               const loc = {};
               for (const n of ['aPos0', 'aPos1', 'aPos2', 'aCol0', 'aCol1', 'aVec', 'aSF']) loc[n] = gl.getAttribLocation(p, n);
               const U = {};
               for (const n of ['uR', 'uT', 'uBloom', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair', 'uZoom', 'uPulse', 'uDur', 'uYOff', 'uInk', 'uPtsKeep', 'uLineKeep', 'uMotion', 'uMouseNDC', 'uMouseVel', 'uCustom']) {
                    U[n] = gl.getUniformLocation(p, n);
               }
               return { p, loc, U };
          }

          function uploadBuf(builder, usage = gl.STATIC_DRAW) {
               const b = gl.createBuffer();
               gl.bindBuffer(gl.ARRAY_BUFFER, b);
               gl.bufferData(gl.ARRAY_BUFFER, builder.data(), usage);
               return { b, n: builder.count(), builder };
          }

          function deleteSceneBuffers() {
               if (!B) return;
               gl.deleteBuffer(B.pts.b);
               gl.deleteBuffer(B.hair.b);
               gl.deleteBuffer(B.conn.b);
               gl.deleteBuffer(B.pollen.b);
               if (B.extra) gl.deleteBuffer(B.extra.b);
               B = null;
          }

          function initGPU() {
               progPts = makeProg(FS_PTS);
               progLine = makeProg(FS_LINE);
               const atmoBuilt = buildAtmosphere();
               atmoBufs = {
                    fire: uploadBuf(atmoBuilt.FIRE),
                    rain: uploadBuf(atmoBuilt.RAIN)
               };
               rebuildBuffers();
          }

          function rebuildBuffers() {
               deleteSceneBuffers();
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

          initGPU();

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
               const spec = getQualitySpec();
               DPR = Math.min(window.devicePixelRatio || 1, spec.dprCap);
               W = innerWidth; H = innerHeight;
               cv.width = Math.max(1, Math.round(W * DPR));
               cv.height = Math.max(1, Math.round(H * DPR));
               gl.viewport(0, 0, cv.width, cv.height);
          }
          addEventListener('resize', resize, sigOpt);
          resize();

          const THEMES = [
               { name: 'Night', bg: [0, 0, 0], ink: 0.0 },
               { name: 'Twilight', bg: [0.024, 0.032, 0.095], ink: 0.0 },
               { name: 'Sumi-e', bg: [0.955, 0.935, 0.890], ink: 1.0 }
          ];
          const ATMOS = ['Still', 'Fireflies', 'Rain'];
          const SPEEDS = ['1×', '0.5×', 'Loop'];
          let themeIdx = 0, atmoIdx = 0, speedIdx = 0, loopDir = 1, loopHold = 0;

          const mouse = { x: 0, y: 0, tx: 0, ty: 0, ndcX: 0, ndcY: 0, vx: 0, vy: 0 };
          const orbit = { yaw: cfg.initYaw || 0, pitch: cfg.initPitch || 0, tYaw: cfg.initYaw || 0, tPitch: cfg.initPitch || 0, dragging: false, lx: 0, ly: 0, downX: 0, downY: 0 };
          const pointers = new Map();
          let pinchDist = 0, wasPinching = false;
          let zoom = cfg.initZoom || 1.0, tZoom = cfg.initZoom || 1.0;
          let paused = false, scrubbing = false, contextLost = false, rafId = 0;
          let t = 0, bloom = reducedMotion ? 1.0 : 0.0, pulse = 0, nextChime = 0.15;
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
               nextChime = 0.15;
               loopDir = 1;
               loopHold = 0;
               if (cfg.onReset) cfg.onReset(dynamicState, B, gl);
               if (paused) {
                    paused = false;
                    ui.pauseBtn.textContent = 'Pause';
                    ui.pauseBtn.setAttribute('aria-pressed', 'false');
               }
               wakeDock();
               notify(`Blooming ${cfg.title}`);
          }

          function cycleSpeed() {
               speedIdx = (speedIdx + 1) % SPEEDS.length;
               ui.speedBtn.textContent = SPEEDS[speedIdx];
               ui.speedBtn.classList.toggle('on', speedIdx !== 0);
               if (speedIdx === 2) { loopDir = bloom >= 0.99 ? -1 : 1; loopHold = 0; }
               wakeDock();
               notify(`Speed: ${SPEEDS[speedIdx]}`);
          }

          function cycleAtmo() {
               atmoIdx = (atmoIdx + 1) % ATMOS.length;
               ui.atmoBtn.textContent = ATMOS[atmoIdx];
               ui.atmoBtn.classList.toggle('on', atmoIdx !== 0);
               wakeDock();
               notify(`Atmosphere: ${ATMOS[atmoIdx]}`);
          }

          function cycleTheme() {
               themeIdx = (themeIdx + 1) % THEMES.length;
               const th = THEMES[themeIdx];
               ui.themeBtn.textContent = th.name;
               document.body.classList.toggle('ink-mode', th.ink > 0.5);
               ui.themeBtn.classList.toggle('on', themeIdx !== 0);
               wakeDock();
               notify(`Theme: ${th.name}`);
          }

          function setQuality(qKey) {
               prefs.quality = qKey;
               activeTier = qKey === 'auto' ? autoTier : qKey;
               savePrefs(prefs);
               Object.keys(ui.qualBtns).forEach(k => {
                    ui.qualBtns[k].classList.toggle('active', k === qKey);
                    ui.qualBtns[k].setAttribute('aria-pressed', k === qKey ? 'true' : 'false');
               });
               resize();
               notify(`Quality: ${qKey === 'auto' ? 'Auto (' + QUALITY_PRESETS[activeTier].label + ')' : QUALITY_PRESETS[qKey].label}`);
          }

          function togglePerfOverlay() {
               prefs.perfOpen = !prefs.perfOpen;
               savePrefs(prefs);
               ui.perfOverlay.classList.toggle('open', prefs.perfOpen);
               ui.perfToggleBtn.textContent = prefs.perfOpen ? 'On' : 'Off';
               ui.perfToggleBtn.classList.toggle('active', prefs.perfOpen);
          }

          cv.addEventListener('pointerdown', e => {
               pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
               try { cv.setPointerCapture(e.pointerId); } catch (_) {}
               if (pointers.size === 2) {
                    const pts = [...pointers.values()];
                    pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                    wasPinching = true;
                    orbit.dragging = false;
               } else if (pointers.size === 1) {
                    wasPinching = false;
                    orbit.dragging = true;
                    orbit.lx = orbit.downX = e.clientX;
                    orbit.ly = orbit.downY = e.clientY;
               }
          }, sigOpt);

          cv.addEventListener('pointermove', e => {
               if (pointers.has(e.pointerId)) {
                    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
               }
               if (pointers.size === 2) {
                    const pts = [...pointers.values()];
                    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                    if (pinchDist > 4 && d > 4) {
                         tZoom = clamp(tZoom * (d / pinchDist), 0.65, 2.3);
                    }
                    pinchDist = d;
                    return;
               }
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
          }, sigOpt);

          const endPointer = e => {
               pointers.delete(e.pointerId);
               if (pointers.size < 2) pinchDist = 0;
               if (!orbit.dragging) return;
               orbit.dragging = false;
               if (!wasPinching && Math.hypot(e.clientX - orbit.downX, e.clientY - orbit.downY) < 6) {
                    pulse = 1.0;
                    sound.chime(-1, 0.12);
               }
          };
          cv.addEventListener('pointerup', endPointer, sigOpt);
          cv.addEventListener('pointercancel', endPointer, sigOpt);

          cv.addEventListener('wheel', e => {
               e.preventDefault();
               tZoom = clamp(tZoom * Math.exp(-e.deltaY * 0.0008), 0.65, 2.3);
               wakeDock();
          }, ac ? { passive: false, signal: ac.signal } : { passive: false });

          cv.addEventListener('dblclick', () => {
               orbit.tYaw = cfg.initYaw || 0;
               orbit.tPitch = cfg.initPitch || 0;
               tZoom = cfg.initZoom || 1.0;
               pulse = 1.0;
               wakeDock();
               notify('Camera reset');
          }, sigOpt);

          ui.rebloomBtn.addEventListener('click', triggerBloom);
          ui.pauseBtn.addEventListener('click', () => {
               paused = !paused;
               ui.pauseBtn.textContent = paused ? 'Resume' : 'Pause';
               ui.pauseBtn.setAttribute('aria-pressed', String(paused));
               wakeDock();
               notify(paused ? 'Paused' : 'Resumed');
          });
          ui.speedBtn.addEventListener('click', cycleSpeed);
          if (ui.actionBtn && cfg.action && cfg.action.onTrigger) {
               ui.actionBtn.addEventListener('click', () => {
                    cfg.action.onTrigger({ bloom, state: dynamicState, B, gl, sound, notify, mouse, orbit });
                    wakeDock();
               });
          }
          ui.atmoBtn.addEventListener('click', cycleAtmo);
          ui.themeBtn.addEventListener('click', cycleTheme);
          ui.soundBtn.addEventListener('click', () => {
               const on = sound.toggle();
               ui.soundBtn.classList.toggle('on', on);
               ui.soundBtn.textContent = on ? 'Sound On' : 'Sound';
               ui.soundBtn.setAttribute('aria-pressed', String(on));
               wakeDock();
               notify(on ? 'Audio enabled' : 'Audio muted');
          });

          const toggleSettings = (force) => {
               const open = force !== undefined ? force : !ui.settingsPanel.classList.contains('open');
               ui.settingsPanel.classList.toggle('open', open);
               ui.settingsBtn.setAttribute('aria-expanded', String(open));
               ui.settingsBtn.classList.toggle('on', open);
          };
          ui.settingsBtn.addEventListener('click', () => toggleSettings());
          ui.closeSetBtn.addEventListener('click', () => toggleSettings(false));

          Object.keys(ui.qualBtns).forEach(k => ui.qualBtns[k].addEventListener('click', () => setQuality(k)));
          ui.perfToggleBtn.addEventListener('click', togglePerfOverlay);
          ui.ambVolRange.addEventListener('input', () => {
               prefs.ambientVol = Number(ui.ambVolRange.value) / 100;
               sound.setVolumes(prefs.ambientVol, prefs.chimeVol);
               savePrefs(prefs);
          });
          ui.chmVolRange.addEventListener('input', () => {
               prefs.chimeVol = Number(ui.chmVolRange.value) / 100;
               sound.setVolumes(prefs.ambientVol, prefs.chimeVol);
               savePrefs(prefs);
          });

          ui.bloomRange.addEventListener('input', () => {
               scrubbing = true;
               bloom = Number(ui.bloomRange.value) / 1000;
               wakeDock();
          });
          ui.bloomRange.addEventListener('change', () => { scrubbing = false; });

          ui.dock.querySelectorAll('.swatch').forEach(btn => {
               btn.addEventListener('click', () => {
                    const key = btn.dataset.pal;
                    if (!cfg.palettes[key]) return;
                    ui.dock.querySelectorAll('.swatch').forEach(s => {
                         s.classList.remove('active');
                         s.setAttribute('aria-pressed', 'false');
                    });
                    btn.classList.add('active');
                    btn.setAttribute('aria-pressed', 'true');
                    currentPalette = cfg.palettes[key];
                    rebuildBuffers();
                    triggerBloom();
                    notify(`Palette: ${currentPalette.name}`);
               });
          });

          ui.snapBtn.addEventListener('click', () => {
               try {
                    const a = document.createElement('a');
                    a.download = `${cfg.slug}-${currentPalette.name.toLowerCase().replace(/\s+/g, '-')}.png`;
                    a.href = cv.toDataURL('image/png');
                    a.click();
                    notify('Snapshot saved');
               } catch (_) {
                    notify('Could not export snapshot');
               }
          });

          addEventListener('keydown', e => {
               const tag = document.activeElement && document.activeElement.tagName;
               if (tag === 'INPUT' || tag === 'TEXTAREA') return;

               if (e.key === ' ') {
                    ui.pauseBtn.click();
                    e.preventDefault();
               } else if (e.key === 'r' || e.key === 'R') {
                    triggerBloom();
               } else if (e.key === 'h' || e.key === 'H') {
                    ui.hud.classList.toggle('hidden');
               } else if (e.key === 's' || e.key === 'S') {
                    ui.snapBtn.click();
               } else if (e.key === 'a' || e.key === 'A') {
                    cycleAtmo();
               } else if (e.key === 't' || e.key === 'T') {
                    cycleTheme();
               } else if (e.key === 'm' || e.key === 'M') {
                    ui.soundBtn.click();
               } else if (e.key === 'l' || e.key === 'L') {
                    cycleSpeed();
               } else if (e.key === 'p' || e.key === 'P') {
                    togglePerfOverlay();
               } else if (e.key === 'b' || e.key === 'B') {
                    if (ui.actionBtn) ui.actionBtn.click();
               } else if (e.key === 'Escape') {
                    toggleSettings(false);
               } else if (e.key === 'ArrowLeft') {
                    orbit.tYaw = clamp(orbit.tYaw - 0.14, -1.6, 1.6); e.preventDefault();
               } else if (e.key === 'ArrowRight') {
                    orbit.tYaw = clamp(orbit.tYaw + 0.14, -1.6, 1.6); e.preventDefault();
               } else if (e.key === 'ArrowUp') {
                    orbit.tPitch = clamp(orbit.tPitch - 0.12, -1.0, 1.0); e.preventDefault();
               } else if (e.key === 'ArrowDown') {
                    orbit.tPitch = clamp(orbit.tPitch + 0.12, -1.0, 1.0); e.preventDefault();
               } else if (e.key === '+' || e.key === '=') {
                    tZoom = clamp(tZoom * 1.12, 0.65, 2.3);
               } else if (e.key === '-' || e.key === '_') {
                    tZoom = clamp(tZoom / 1.12, 0.65, 2.3);
               } else if (e.key === '0') {
                    orbit.tYaw = cfg.initYaw || 0; orbit.tPitch = cfg.initPitch || 0; tZoom = cfg.initZoom || 1.0;
                    notify('Camera reset');
               }
          }, sigOpt);

          cv.addEventListener('webglcontextlost', e => {
               e.preventDefault();
               contextLost = true;
               if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
               notify('Graphics context paused—restoring...');
          }, sigOpt);

          cv.addEventListener('webglcontextrestored', () => {
               contextLost = false;
               initGPU();
               resize();
               last = performance.now();
               rafId = requestAnimationFrame(frameLoop);
               notify('Graphics context restored');
          }, sigOpt);

          document.addEventListener('visibilitychange', () => {
               if (document.hidden) {
                    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
                    sound.suspend();
               } else if (!contextLost && !rafId) {
                    last = performance.now();
                    sound.resume();
                    rafId = requestAnimationFrame(frameLoop);
               }
          }, sigOpt);

          if (reduceQuery.addEventListener) {
               reduceQuery.addEventListener('change', e => {
                    reducedMotion = Boolean(e.matches);
                    ui.motionBadge.textContent = reducedMotion ? 'Reduced' : 'Normal';
                    if (reducedMotion && speedIdx === 2) { speedIdx = 0; ui.speedBtn.textContent = '1×'; ui.speedBtn.classList.remove('on'); }
               }, sigOpt);
          }

          function destroy() {
               if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
               sound.dispose();
               if (gl && !contextLost) {
                    deleteSceneBuffers();
                    if (atmoBufs) { gl.deleteBuffer(atmoBufs.fire.b); gl.deleteBuffer(atmoBufs.rain.b); }
                    if (progPts) gl.deleteProgram(progPts.p);
                    if (progLine) gl.deleteProgram(progLine.p);
               }
               if (ac) ac.abort();
          }
          addEventListener('pagehide', destroy, sigOpt);

          function setUniforms(U, R, asp, fVal, psVal, hairVal, inkVal, qSpec, motionVal) {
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
               gl.uniform1f(U.uInk, inkVal);
               if (U.uPtsKeep) gl.uniform1f(U.uPtsKeep, qSpec.ptsScale);
               if (U.uLineKeep) gl.uniform1f(U.uLineKeep, qSpec.lineScale);
               if (U.uMotion) gl.uniform1f(U.uMotion, motionVal);
               gl.uniform2f(U.uMouseNDC, mouse.ndcX, mouse.ndcY);
               gl.uniform2f(U.uMouseVel, mouse.vx, mouse.vy);
               const cu = (dynamicState && dynamicState.custom) || [0, 0, 0, 0];
               if (U.uCustom) gl.uniform4f(U.uCustom, cu[0], cu[1], cu[2], cu[3]);
          }

          function updatePerformanceMetrics(now, dt, drawCalls) {
               fpsWindowFrames++;
               const elapsed = (now - fpsWindowStart) / 1000;
               if (elapsed >= 1.2) {
                    currentFps = fpsWindowFrames / elapsed;
                    avgFps = avgFps * 0.65 + currentFps * 0.35;
                    frameMs = (elapsed / fpsWindowFrames) * 1000;
                    fpsWindowFrames = 0;
                    fpsWindowStart = now;

                    // Adaptive auto-quality with hysteresis to avoid rapid oscillation
                    if (prefs.quality === 'auto' && !paused && !document.hidden) {
                         if (currentFps < 40) {
                              slowWindows++;
                              fastWindows = 0;
                              if (slowWindows >= 3 && activeTier !== 'low') {
                                   activeTier = activeTier === 'ultra' ? 'medium' : 'low';
                                   slowWindows = 0;
                                   lastTierSwitch = now;
                                   resize();
                              }
                         } else if (currentFps >= 56 && (now - lastTierSwitch) > 4500) {
                              fastWindows++;
                              slowWindows = 0;
                              if (fastWindows >= 5 && activeTier !== 'ultra') {
                                   activeTier = activeTier === 'low' ? 'medium' : 'ultra';
                                   fastWindows = 0;
                                   lastTierSwitch = now;
                                   resize();
                              }
                         } else {
                              slowWindows = 0;
                              fastWindows = 0;
                         }
                    }

                    if (prefs.perfOpen && B) {
                         const spec = getQualitySpec();
                         const totalVerts = B.pts.n + B.hair.n + B.conn.n + B.pollen.n + (B.extra ? B.extra.n : 0);
                         const activeVerts = Math.round(B.pts.n * spec.ptsScale + (B.hair.n + B.conn.n) * spec.lineScale + B.pollen.n * spec.ptsScale + (B.extra ? B.extra.n : 0));
                         ui.perfOverlay.textContent =
                              `FPS: ${currentFps.toFixed(1)} (avg ${avgFps.toFixed(1)}) · ${frameMs.toFixed(1)} ms\n` +
                              `Quality: ${prefs.quality === 'auto' ? 'Auto (' + spec.label + ')' : spec.label} · ${cv.width}×${cv.height} @${DPR.toFixed(2)}x\n` +
                              `Active: ${activeVerts.toLocaleString()} / ${totalVerts.toLocaleString()} verts · Draws: ${drawCalls}`;
                    }
               }
          }

          function frameLoop(now) {
               if (contextLost || document.hidden) return;
               const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
               last = now;

               if (!paused) {
                    t += dt;
                    if (!scrubbing) {
                         const rate = speedIdx === 1 ? 0.5 : 1.0;
                         if (speedIdx === 2 && !reducedMotion) {
                              if (loopHold > 0) {
                                   loopHold -= dt;
                              } else if (loopDir === 1) {
                                   bloom = Math.min(1.0, bloom + dt / bloomDuration);
                                   if (bloom >= nextChime) {
                                        sound.chime(Math.floor(nextChime * 7), 0.08);
                                        nextChime += 0.24;
                                   }
                                   if (bloom >= 1.0) { loopDir = -1; loopHold = 3.2; }
                              } else {
                                   bloom = Math.max(0.0, bloom - (dt * 0.72) / bloomDuration);
                                   if (bloom <= 0.0) {
                                        loopDir = 1;
                                        loopHold = 0.8;
                                        nextChime = 0.15;
                                        if (cfg.onReset) cfg.onReset(dynamicState, B, gl);
                                   }
                              }
                         } else if (bloom < 1.0) {
                              bloom = Math.min(1.0, bloom + (dt * rate) / bloomDuration);
                              if (bloom >= nextChime) {
                                   sound.chime(Math.floor(nextChime * 7), 0.08);
                                   nextChime += 0.24;
                              }
                         }
                    }
               }
               pulse = Math.max(0, pulse - dt * 1.15);

               mouse.x += (mouse.tx - mouse.x) * 0.05;
               mouse.y += (mouse.ty - mouse.y) * 0.05;
               mouse.vx *= Math.pow(0.04, dt);
               mouse.vy *= Math.pow(0.04, dt);
               sound.updateWind(Math.hypot(mouse.vx, mouse.vy));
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

               const motionVal = reducedMotion ? 0.08 : 1.0;
               const track = cfg.trackMouse || 0;
               const ay = Math.sin(t * 0.23) * 0.10 * motionVal + mouse.x * (0.22 + track) + orbit.yaw;
               const ax = Math.sin(t * 0.17 + 1) * 0.04 * motionVal + mouse.y * (0.12 + track * 0.6) + orbit.pitch;
               const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
               const R = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
               const asp = cv.width / cv.height;
               const qSpec = getQualitySpec();
               const fVal = Math.min(6 / 2.0, 6 * asp / (asp < 0.85 ? 1.32 : 1.8)) * (cfg.fovScale || 1.0);
               const psVal = Math.max(2.1 * DPR, Math.min(cv.height, cv.width * 1.45) / 900 * 2.6) * (1.0 + (1.0 - qSpec.ptsScale) * 0.35);
               const hairVal = 1.0 + 0.45 * motionVal * Math.sin(t * 0.55);

               if (cfg.onFrame && !paused) {
                    cfg.onFrame({ dt, t, bloom, R, asp, fVal, zoom, yOff, mouse, state: dynamicState, B, gl, sound });
               }

               const theme = THEMES[themeIdx];
               const inkVal = theme.ink;
               let drawCalls = 0;
               gl.depthMask(true);
               gl.clearColor(theme.bg[0], theme.bg[1], theme.bg[2], 1);
               gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
               gl.enable(gl.DEPTH_TEST);
               gl.depthFunc(gl.LEQUAL);

               gl.useProgram(progPts.p);
               setUniforms(progPts.U, R, asp, fVal, psVal, hairVal, inkVal, qSpec, motionVal);
               gl.disable(gl.BLEND);
               gl.depthMask(true);
               gl.uniform1f(progPts.U.uAlpha, 1.0);
               gl.uniform1f(progPts.U.uBias, 0.0);
               if (B.pts.n > 0) {
                    bind(B.pts, progPts.loc);
                    gl.drawArrays(gl.POINTS, 0, B.pts.n);
                    drawCalls++;
               }

               gl.useProgram(progLine.p);
               setUniforms(progLine.U, R, asp, fVal, psVal, hairVal, inkVal, qSpec, motionVal);
               gl.enable(gl.BLEND);
               gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
               gl.depthMask(false);
               if (B.conn.n > 0) {
                    const baseConn = cfg.connAlpha !== undefined ? cfg.connAlpha : (0.07 + 0.14 * smooth(0.15, 0.9, bloom));
                    gl.uniform1f(progLine.U.uAlpha, inkVal > 0.5 ? baseConn * 1.15 : baseConn);
                    gl.uniform1f(progLine.U.uBias, 0.0);
                    bind(B.conn, progLine.loc);
                    gl.drawArrays(gl.LINES, 0, B.conn.n);
                    drawCalls++;
               }
               if (B.hair.n > 0) {
                    gl.uniform1f(progLine.U.uAlpha, cfg.hairAlpha !== undefined ? cfg.hairAlpha : 0.72);
                    gl.uniform1f(progLine.U.uBias, 0.004);
                    bind(B.hair, progLine.loc);
                    gl.drawArrays(gl.LINES, 0, B.hair.n);
                    drawCalls++;
               }
               if (B.extra && B.extra.n > 0) {
                    const exA = typeof cfg.extraAlpha === 'function' ? cfg.extraAlpha(bloom, dynamicState) : (cfg.extraAlpha !== undefined ? cfg.extraAlpha : 0.85);
                    if (exA > 0.004) {
                         gl.uniform1f(progLine.U.uAlpha, exA);
                         gl.uniform1f(progLine.U.uBias, 0.005);
                         bind(B.extra, progLine.loc);
                         gl.drawArrays(cfg.extraMode === 'POINTS' ? gl.POINTS : gl.LINES, 0, B.extra.n);
                         drawCalls++;
                    }
               }
               if (atmoIdx === 2 && !reducedMotion) {
                    gl.uniform1f(progLine.U.uAlpha, inkVal > 0.5 ? 0.34 : 0.28);
                    gl.uniform1f(progLine.U.uBias, 0.006);
                    bind(atmoBufs.rain, progLine.loc);
                    gl.drawArrays(gl.LINES, 0, atmoBufs.rain.n);
                    drawCalls++;
               }

               gl.useProgram(progPts.p);
               setUniforms(progPts.U, R, asp, fVal, psVal, hairVal, inkVal, qSpec, motionVal);
               gl.blendFunc(gl.SRC_ALPHA, inkVal > 0.5 ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
               if (B.pollen.n > 0) {
                    gl.uniform1f(progPts.U.uAlpha, inkVal > 0.5 ? 0.72 : 0.85);
                    gl.uniform1f(progPts.U.uBias, 0.006);
                    bind(B.pollen, progPts.loc);
                    gl.drawArrays(gl.POINTS, 0, B.pollen.n);
                    drawCalls++;
               }
               if (atmoIdx === 1) {
                    gl.uniform1f(progPts.U.uAlpha, 0.92);
                    gl.uniform1f(progPts.U.uBias, 0.008);
                    bind(atmoBufs.fire, progPts.loc);
                    gl.drawArrays(gl.POINTS, 0, atmoBufs.fire.n);
                    drawCalls++;
               }

               updatePerformanceMetrics(now, dt, drawCalls);
               rafId = requestAnimationFrame(frameLoop);
          }

          rafId = requestAnimationFrame(frameLoop);
     }

     window.FlowerEngine = {
          TAU, STRIDE_FLOATS, resetSeed, rand, rnd, clamp, smooth, mix3, norm, cross, LIGHT,
          makeBufBuilder, frame, petalSurface, addStemCurve, addGossamerWeb, initFlower
     };
})();
