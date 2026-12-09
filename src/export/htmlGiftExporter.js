/**
 * @fileoverview Self-contained offline interactive 3D HTML gift card exporter.
 * Serializes quantized bouquet bloom geometry and escaped dedication metadata into
 * a single offline HTML document with WebGL + 2D canvas fallback and zero external dependencies.
 */

import { STRIDE_FLOATS, clamp } from '../math/prng.js';

const RECORD_BYTES = 17; // p0 (6) + p2 (6) + rgb (3) + delay (1) + kind (1)

/**
 * Escapes plain text for safe insertion into HTML text nodes (`<title>` fallback).
 * @param {string} value
 * @returns {string}
 */
export function escapeHtmlText(value) {
     return String(value ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
}

/**
 * Serializes arbitrary JSON for safe inline embedding inside `<script type="application/json">`.
 * Neutralizes `<`, `>`, `&`, U+2028, and U+2029 so injected `</script>` sequences cannot execute.
 * @param {unknown} payload
 * @returns {string}
 */
export function escapeJsonForScript(payload) {
     return JSON.stringify(payload)
          .replace(/</g, '\\u003c')
          .replace(/>/g, '\\u003e')
          .replace(/&/g, '\\u0026')
          .replace(/\u2028/g, '\\u2028')
          .replace(/\u2029/g, '\\u2029');
}

function bytesToBase64(bytes) {
     const chunkSize = 8192;
     let binary = '';
     for (let i = 0; i < bytes.length; i += chunkSize) {
          const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
          binary += String.fromCharCode.apply(null, slice);
     }
     if (typeof btoa === 'function') return btoa(binary);
     if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
     throw new Error('Base64 encoding unavailable in this environment.');
}

/**
 * Samples and quantizes procedural bloom geometry (`PTS` + `POLLEN`) into compact binary records.
 * @param {{ PTS: object, POLLEN?: object }} built
 * @param {number} [maxPoints=14000]
 * @returns {{ count: number, scale: number, b64: string }}
 */
export function packCompactBloomGeometry(built, maxPoints = 14000) {
     const ptsData = built && built.PTS && typeof built.PTS.data === 'function' ? built.PTS.data() : new Float32Array(0);
     const ptsCount = built && built.PTS && typeof built.PTS.count === 'function' ? built.PTS.count() : 0;
     const polData = built && built.POLLEN && typeof built.POLLEN.data === 'function' ? built.POLLEN.data() : new Float32Array(0);
     const polCount = built && built.POLLEN && typeof built.POLLEN.count === 'function' ? built.POLLEN.count() : 0;

     if (ptsCount === 0 && polCount === 0) {
          throw new Error('Bouquet geometry is empty.');
     }

     const targetPts = Math.max(1000, Number(maxPoints) || 14000);
     const maxPol = Math.min(polCount, 420);
     const ptBudget = Math.max(500, targetPts - maxPol);
     const ptStep = ptsCount > ptBudget ? Math.ceil(ptsCount / ptBudget) : 1;
     const polStep = polCount > maxPol ? Math.ceil(polCount / maxPol) : 1;

     let sampledPts = 0;
     for (let i = 0; i < ptsCount; i += ptStep) sampledPts++;
     let sampledPol = 0;
     for (let i = 0; i < polCount; i += polStep) sampledPol++;

     let maxAbs = 2.5;
     const scanAbs = (arr, idx, base) => {
          const x = Math.abs(arr[idx + base]);
          const y = Math.abs(arr[idx + base + 1]);
          const z = Math.abs(arr[idx + base + 2]);
          if (Number.isFinite(x) && x > maxAbs) maxAbs = x;
          if (Number.isFinite(y) && y > maxAbs) maxAbs = y;
          if (Number.isFinite(z) && z > maxAbs) maxAbs = z;
     };
     for (let i = 0; i < ptsCount; i += ptStep) {
          const off = i * STRIDE_FLOATS;
          scanAbs(ptsData, off, 0);
          scanAbs(ptsData, off, 6);
     }
     for (let i = 0; i < polCount; i += polStep) {
          scanAbs(polData, i * STRIDE_FLOATS, 0);
     }
     const scale = Math.ceil(maxAbs * 100) / 100;

     const total = sampledPts + sampledPol;
     const bytes = new Uint8Array(total * RECORD_BYTES);
     const view = new DataView(bytes.buffer);
     const packCoord = v => {
          const safe = Number.isFinite(v) ? clamp(v / scale, -1, 1) : 0;
          return Math.round(safe * 32767);
     };

     let w = 0;
     for (let i = 0; i < ptsCount; i += ptStep) {
          const off = i * STRIDE_FLOATS;
          view.setInt16(w, packCoord(ptsData[off]), true);
          view.setInt16(w + 2, packCoord(ptsData[off + 1]), true);
          view.setInt16(w + 4, packCoord(ptsData[off + 2]), true);
          view.setInt16(w + 6, packCoord(ptsData[off + 6]), true);
          view.setInt16(w + 8, packCoord(ptsData[off + 7]), true);
          view.setInt16(w + 10, packCoord(ptsData[off + 8]), true);
          view.setUint8(w + 12, Math.round(clamp(ptsData[off + 12], 0, 1) * 255));
          view.setUint8(w + 13, Math.round(clamp(ptsData[off + 13], 0, 1) * 255));
          view.setUint8(w + 14, Math.round(clamp(ptsData[off + 14], 0, 1) * 255));
          view.setUint8(w + 15, Math.round(clamp(ptsData[off + 20], 0, 1) * 255));
          view.setUint8(w + 16, 0);
          w += RECORD_BYTES;
     }
     for (let i = 0; i < polCount; i += polStep) {
          const off = i * STRIDE_FLOATS;
          const x = polData[off];
          const y = polData[off + 1];
          const z = polData[off + 2];
          view.setInt16(w, packCoord(x), true);
          view.setInt16(w + 2, packCoord(y), true);
          view.setInt16(w + 4, packCoord(z), true);
          view.setInt16(w + 6, packCoord(x + polData[off + 3] * 0.25), true);
          view.setInt16(w + 8, packCoord(y + polData[off + 4] * 0.25), true);
          view.setInt16(w + 10, packCoord(z + polData[off + 5] * 0.25), true);
          view.setUint8(w + 12, Math.round(clamp(polData[off + 12], 0, 1) * 255));
          view.setUint8(w + 13, Math.round(clamp(polData[off + 13], 0, 1) * 255));
          view.setUint8(w + 14, Math.round(clamp(polData[off + 14], 0, 1) * 255));
          view.setUint8(w + 15, Math.round(clamp(polData[off + 20], 0, 1) * 255));
          view.setUint8(w + 16, polData[off + 21] <= -1.5 ? 2 : 1);
          w += RECORD_BYTES;
     }

     return { count: total, scale, b64: bytesToBase64(bytes) };
}

/**
 * Generates a complete, self-contained interactive `.html` gift card with zero external assets.
 * Uses only `.textContent` and `document.createElement` on decoded metadata so untrusted user strings cannot inject HTML.
 *
 * @param {{
 *   built: { PTS: object, POLLEN?: object },
 *   title?: string,
 *   occasionLabel?: string,
 *   toName?: string,
 *   fromName?: string,
 *   note?: string,
 *   arrangement?: string,
 *   moodName?: string,
 *   speciesNames?: string[],
 *   giftWrap?: boolean
 * }} opts
 * @returns {{ html: string, blob: Blob, pointCount: number }}
 */
export function buildStandaloneGiftHtml(opts) {
     const packed = packCompactBloomGeometry(opts.built, opts.maxPoints || 14000);
     const safeMeta = {
          title: String(opts.title || 'Nocturne Bouquet Gift').slice(0, 100),
          occasion: String(opts.occasionLabel || 'A Nocturne Herbarium Keepsake').slice(0, 100),
          to: String(opts.toName || '').slice(0, 80),
          from: String(opts.fromName || '').slice(0, 80),
          note: String(opts.note || '').slice(0, 220),
          arrangement: String(opts.arrangement || 'classic').slice(0, 40),
          mood: String(opts.moodName || 'Natural Hues').slice(0, 60),
          species: Array.isArray(opts.speciesNames) ? opts.speciesNames.map(s => String(s).slice(0, 60)).slice(0, 12) : [],
          giftWrap: opts.giftWrap !== false,
          count: packed.count,
          scale: packed.scale,
          b64: packed.b64
     };

     const titleTag = escapeHtmlText(safeMeta.to ? `Gift for ${safeMeta.to} — Nocturne Herbarium` : `${safeMeta.title} — Nocturne Herbarium`);
     const jsonPayload = escapeJsonForScript(safeMeta);

     const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none';">
<title>${titleTag}</title>
<style>
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  :root{--bg:#06060b;--panel:rgba(12,13,22,.82);--ink:#f2ecdf;--muted:rgba(242,236,223,.72);--line:rgba(242,236,223,.16);--accent:#f3c87b}
  html,body{height:100%;overflow:hidden;background:radial-gradient(ellipse at 50% 44%,#141428 0%,#090913 55%,#040407 100%);color:var(--ink);font-family:Georgia,"Times New Roman",serif;user-select:none}
  canvas{position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}
  canvas:active{cursor:grabbing}
  .card-hud{position:fixed;inset:max(14px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;z-index:10}
  .top-row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
  .brand{letter-spacing:.14em;text-transform:uppercase;font-size:11px;color:var(--accent)}
  .meta-title{font-size:clamp(22px,3.2vw,34px);font-weight:400;line-height:1.15;margin-top:4px;text-shadow:0 2px 16px rgba(0,0,0,.85)}
  .meta-sub{font-family:system-ui,-apple-system,sans-serif;font-size:12px;color:var(--muted);margin-top:5px}
  .controls{pointer-events:auto;display:flex;gap:8px;flex-wrap:wrap}
  button{font-family:system-ui,-apple-system,sans-serif;font-size:12px;letter-spacing:.05em;padding:9px 14px;min-height:36px;border-radius:999px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer;backdrop-filter:blur(10px);transition:border-color .15s,background .15s,transform .12s}
  button:hover{border-color:rgba(243,200,123,.65);background:rgba(28,30,48,.92)}
  button:active{transform:scale(.97)}
  button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .btn-primary{border-color:rgba(243,200,123,.65);color:#ffe2a6;background:rgba(42,32,16,.78)}
  .dedication{align-self:center;max-width:min(560px,92vw);text-align:center;padding:12px 18px;border-radius:16px;border:1px solid var(--line);background:var(--panel);backdrop-filter:blur(12px);opacity:0;transform:translateY(8px);transition:opacity .7s ease,transform .7s ease}
  .dedication.visible{opacity:1;transform:translateY(0)}
  .ded-note{font-style:italic;font-size:clamp(14px,1.9vw,18px);line-height:1.45;color:#fff7e4}
  .ded-sig{margin-top:6px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;color:var(--muted);letter-spacing:.04em}
  .envelope{position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 45%,rgba(22,22,42,.95),rgba(5,5,9,.98));transition:opacity .65s ease,visibility .65s ease}
  .envelope.hidden{opacity:0;visibility:hidden;pointer-events:none}
  .env-box{max-width:440px;width:100%;text-align:center;padding:28px 24px;border-radius:20px;border:1px solid rgba(243,200,123,.34);background:rgba(13,14,24,.9);box-shadow:0 24px 60px rgba(0,0,0,.65)}
  .env-seal{width:54px;height:54px;border-radius:50%;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(243,200,123,.55);color:var(--accent);font-size:22px;background:radial-gradient(circle,rgba(243,200,123,.18),transparent)}
  .env-occ{font-family:system-ui,-apple-system,sans-serif;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--accent);margin-bottom:8px}
  .env-to{font-size:clamp(24px,4vw,30px);line-height:1.2;margin-bottom:8px}
  .env-from{font-family:system-ui,-apple-system,sans-serif;font-size:13px;color:var(--muted);margin-bottom:20px}
  .offline-note{margin-top:14px;font-family:system-ui,-apple-system,sans-serif;font-size:11px;color:rgba(242,236,223,.52);line-height:1.4}
</style>
</head>
<body>
<canvas id="scene" aria-label="Interactive 3D Nocturne Herbarium gift card"></canvas>
<div class="card-hud">
  <div class="top-row">
    <div>
      <div class="brand">Nocturne Herbarium · Offline Card</div>
      <h1 class="meta-title" id="hudTitle"></h1>
      <div class="meta-sub" id="hudSub"></div>
    </div>
    <div class="controls">
      <button type="button" class="btn-primary" id="rebloomBtn">Re-bloom</button>
      <button type="button" id="pauseBtn" aria-pressed="false">Pause</button>
      <button type="button" id="resetBtn">Reset View</button>
      <button type="button" id="reopenEnvBtn" hidden>Seal Card</button>
    </div>
  </div>
  <div class="dedication" id="dedicationCard" hidden>
    <p class="ded-note" id="dedNote"></p>
    <p class="ded-sig" id="dedSig"></p>
  </div>
</div>

<div class="envelope hidden" id="envelope" role="dialog" aria-modal="true" aria-labelledby="envTo">
  <div class="env-box">
    <div class="env-seal" aria-hidden="true">✦</div>
    <p class="env-occ" id="envOcc"></p>
    <h2 class="env-to" id="envTo"></h2>
    <p class="env-from" id="envFrom"></p>
    <button type="button" class="btn-primary" id="openGiftBtn">Open Botanical Gift ✦</button>
    <p class="offline-note">Self-contained interactive 3D gift card · Works completely offline with zero network calls.</p>
  </div>
</div>

<script type="application/json" id="giftPayload">${jsonPayload}</script>
<script>
(function(){
  'use strict';
  const payload = JSON.parse(document.getElementById('giftPayload').textContent);
  const el = id => document.getElementById(id);

  el('hudTitle').textContent = payload.title || 'Bouquet Gift';
  el('hudSub').textContent = [payload.occasion, payload.mood, payload.species && payload.species.length ? payload.species.join(', ') : ''].filter(Boolean).join(' · ');

  if (payload.note || payload.to || payload.from) {
    el('dedicationCard').hidden = false;
    el('dedNote').textContent = payload.note ? ('“' + payload.note + '”') : '';
    el('dedNote').hidden = !payload.note;
    el('dedSig').textContent = [payload.to ? ('For ' + payload.to) : '', payload.from ? ('With warmth from ' + payload.from) : ''].filter(Boolean).join(' · ');
    el('dedSig').hidden = !el('dedSig').textContent;
  }

  const rawBin = atob(payload.b64);
  const rawBytes = new Uint8Array(rawBin.length);
  for (let i = 0; i < rawBin.length; i++) rawBytes[i] = rawBin.charCodeAt(i);
  const dv = new DataView(rawBytes.buffer);
  const N = payload.count | 0;
  const invScale = (payload.scale || 2.5) / 32767;
  const REC = 17;

  const packed = new Float32Array(N * 11); // p0(3), p2(3), rgb(3), delay(1), kind(1)
  for (let i = 0; i < N; i++) {
    const o = i * REC, p = i * 11;
    packed[p]     = dv.getInt16(o, true) * invScale;
    packed[p + 1] = dv.getInt16(o + 2, true) * invScale;
    packed[p + 2] = dv.getInt16(o + 4, true) * invScale;
    packed[p + 3] = dv.getInt16(o + 6, true) * invScale;
    packed[p + 4] = dv.getInt16(o + 8, true) * invScale;
    packed[p + 5] = dv.getInt16(o + 10, true) * invScale;
    packed[p + 6] = rawBytes[o + 12] / 255;
    packed[p + 7] = rawBytes[o + 13] / 255;
    packed[p + 8] = rawBytes[o + 14] / 255;
    packed[p + 9] = rawBytes[o + 15] / 255;
    packed[p + 10] = rawBytes[o + 16];
  }

  const canvas = el('scene');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw = 0.25, pitch = 0.16, dist = 4.35, paused = false;
  let bloomStart = performance.now(), bloomDur = 5600;
  let envOpen = !payload.giftWrap;
  let activeDrag = null, pinchStartDist = 0, pinchStartCam = dist;
  const pointers = new Map();

  function revealCard() {
    envOpen = true;
    el('envelope').classList.add('hidden');
    el('dedicationCard').classList.add('visible');
    el('reopenEnvBtn').hidden = false;
    bloomStart = performance.now();
  }
  function sealCard() {
    envOpen = false;
    el('envelope').classList.remove('hidden');
    el('dedicationCard').classList.remove('visible');
  }

  if (payload.giftWrap) {
    el('envOcc').textContent = payload.occasion || 'A Nocturne Herbarium Keepsake';
    el('envTo').textContent = payload.to ? ('For ' + payload.to) : 'A Bouquet Chosen For You';
    el('envFrom').textContent = payload.from ? ('From ' + payload.from) : 'Tap below to unfurl the blooms';
    el('envelope').classList.remove('hidden');
  } else {
    el('dedicationCard').classList.add('visible');
  }

  el('openGiftBtn').addEventListener('click', revealCard);
  el('reopenEnvBtn').addEventListener('click', sealCard);
  el('rebloomBtn').addEventListener('click', () => { bloomStart = performance.now(); });
  el('pauseBtn').addEventListener('click', () => {
    paused = !paused;
    el('pauseBtn').textContent = paused ? 'Resume' : 'Pause';
    el('pauseBtn').setAttribute('aria-pressed', paused ? 'true' : 'false');
  });
  el('resetBtn').addEventListener('click', () => { yaw = 0.25; pitch = 0.16; dist = 4.35; });

  window.addEventListener('keydown', e => {
    if (e.key === ' ') { e.preventDefault(); if (!envOpen) revealCard(); else el('pauseBtn').click(); }
    else if (e.key === 'r' || e.key === 'R') { el('resetBtn').click(); }
  });

  canvas.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) activeDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartCam = dist;
      activeDrag = null;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinchStartDist > 0) {
      const pts = Array.from(pointers.values());
      const cur = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      dist = Math.max(2.0, Math.min(8.5, pinchStartCam * (pinchStartDist / Math.max(20, cur))));
    } else if (activeDrag && activeDrag.id === e.pointerId) {
      yaw += (e.clientX - activeDrag.x) * 0.007;
      pitch = Math.max(-1.05, Math.min(1.15, pitch + (e.clientY - activeDrag.y) * 0.006));
      activeDrag.x = e.clientX;
      activeDrag.y = e.clientY;
    }
  });
  const endPtr = e => { pointers.delete(e.pointerId); if (activeDrag && activeDrag.id === e.pointerId) activeDrag = null; };
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    dist = Math.max(2.0, Math.min(8.5, dist * (1 + e.deltaY * 0.0011)));
  }, { passive: false });

  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'default' })
          || canvas.getContext('experimental-webgl', { alpha: true });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.floor(window.innerWidth * dpr));
    const h = Math.max(240, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (gl) gl.viewport(0, 0, w, h);
  }
  resize();
  window.addEventListener('resize', resize);

  if (gl) {
    const vsSrc = 'attribute vec3 aP0,aP2,aCol;attribute vec2 aMeta;uniform float uBloom,uTime,uAspect,uScale;uniform vec2 uRot;uniform float uDist;varying vec3 vCol;varying float vAlpha;void main(){float b=smoothstep(clamp(aMeta.x*0.58,0.0,0.8),clamp(aMeta.x*0.58+0.36,0.22,1.0),uBloom);vec3 p=mix(aP0,aP2,b);if(aMeta.y>0.5){p.y+=sin(uTime*1.3+aMeta.x*9.0)*0.05;p.x+=cos(uTime*0.9+aMeta.x*7.0)*0.03;}p.x+=sin(uTime*0.85+p.y*1.7)*0.025*max(0.0,p.y+0.5);float cy=cos(uRot.x),sy=sin(uRot.x),cp=cos(uRot.y),sp=sin(uRot.y);p.xz=mat2(cy,-sy,sy,cy)*p.xz;p.yz=mat2(cp,-sp,sp,cp)*p.yz;p.y-=0.16;float z=p.z-uDist;float persp=1.85/max(0.35,-z);gl_Position=vec4(p.x*persp/uAspect,p.y*persp,clamp((-z-0.2)/14.0,0.0,1.0)*2.0-1.0,1.0);gl_PointSize=clamp((aMeta.y>0.5?4.6:3.2)*uScale*persp*0.78,1.3,7.5);vCol=aCol;vAlpha=aMeta.y>1.5?(0.35+0.35*sin(uTime*1.4+aMeta.x*20.0)):mix(0.45,0.94,b);}';
    const fsSrc = 'precision mediump float;varying vec3 vCol;varying float vAlpha;void main(){vec2 d=gl_PointCoord-0.5;float r=dot(d,d);if(r>0.25)discard;float g=exp(-r*10.5);gl_FragColor=vec4(vCol*(0.72+0.55*g),vAlpha*g);}';
    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, packed, gl.STATIC_DRAW);
    const FS = 44;
    const bind = (n, sz, off) => { const loc = gl.getAttribLocation(prog, n); if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, FS, off); } };
    bind('aP0', 3, 0); bind('aP2', 3, 12); bind('aCol', 3, 24); bind('aMeta', 2, 36);
    const uLoc = n => gl.getUniformLocation(prog, n);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let lastT = performance.now(), simT = 0;
    function frame(now) {
      const dt = Math.min(0.05, (now - lastT) * 0.001);
      lastT = now;
      if (!paused) {
        simT += dt;
        if (!reduced && envOpen && pointers.size === 0) yaw += dt * 0.14;
      }
      const uBloom = reduced ? 1.0 : Math.min(1.0, (now - bloomStart) / bloomDur);
      gl.clearColor(0.025, 0.026, 0.045, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uLoc('uBloom'), envOpen ? uBloom : 0.05);
      gl.uniform1f(uLoc('uTime'), simT);
      gl.uniform1f(uLoc('uAspect'), canvas.width / Math.max(1, canvas.height));
      gl.uniform1f(uLoc('uScale'), Math.min(window.devicePixelRatio || 1, 2));
      gl.uniform2f(uLoc('uRot'), yaw, pitch);
      gl.uniform1f(uLoc('uDist'), dist);
      gl.drawArrays(gl.POINTS, 0, N);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  } else {
    const ctx = canvas.getContext('2d');
    const step = Math.max(1, Math.floor(N / 3200));
    let lastT = performance.now(), simT = 0;
    function frame2d(now) {
      const dt = Math.min(0.05, (now - lastT) * 0.001);
      lastT = now;
      if (!paused) {
        simT += dt;
        if (!reduced && envOpen && pointers.size === 0) yaw += dt * 0.14;
      }
      const w = canvas.width, h = canvas.height, uBloom = reduced ? 1.0 : Math.min(1.0, (now - bloomStart) / bloomDur);
      ctx.fillStyle = '#07070d';
      ctx.fillRect(0, 0, w, h);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const scalePx = Math.min(w, h) * 0.42;
      const bVal = envOpen ? uBloom : 0.05;
      for (let i = 0; i < N; i += step) {
        const p = i * 11;
        const dly = packed[p + 9] * 0.55;
        const t = Math.max(0, Math.min(1, (bVal - dly) / 0.4));
        const b = t * t * (3 - 2 * t);
        const x0 = packed[p] + (packed[p + 3] - packed[p]) * b;
        const y0 = packed[p + 1] + (packed[p + 4] - packed[p + 1]) * b - 0.16;
        const z0 = packed[p + 2] + (packed[p + 5] - packed[p + 2]) * b;
        const rx = x0 * cy - z0 * sy, rz0 = x0 * sy + z0 * cy;
        const ry = y0 * cp - rz0 * sp, rz = y0 * sp + rz0 * cp;
        const persp = 1.9 / Math.max(0.35, dist - rz);
        const sx = w * 0.5 + rx * persp * scalePx;
        const sy2 = h * 0.5 - ry * persp * scalePx;
        ctx.fillStyle = 'rgba(' + Math.round(packed[p + 6] * 255) + ',' + Math.round(packed[p + 7] * 255) + ',' + Math.round(packed[p + 8] * 255) + ',' + (0.38 + 0.52 * b).toFixed(2) + ')';
        ctx.fillRect(sx, sy2, 2.2, 2.2);
      }
      requestAnimationFrame(frame2d);
    }
    requestAnimationFrame(frame2d);
  }
})();
</script>
</body>
</html>`;

     return {
          html,
          blob: new Blob([html], { type: 'text/html;charset=utf-8' }),
          pointCount: packed.count
     };
}
