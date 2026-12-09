import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chromium } from '@playwright/test';
import { createStaticServer } from './dev-server.mjs';
import { runMemoryLeakHarness } from './memory-leak-check.mjs';
import { SPECIES_CATALOG } from '../src/species/registry.js';

const args = process.argv.slice(2);
const outArgIdx = args.indexOf('--out');
const OUT_FILE = outArgIdx >= 0 ? args[outArgIdx + 1] : null;
const QUICK_MODE = args.includes('--quick');
const SKIP_SCENARIOS = args.includes('--species-only');

const VIEWPORT = { width: 1280, height: 800 };

const BENCH_INIT_SCRIPT = () => {
     if (window.__nhBenchInstalled) return;
     window.__nhBenchInstalled = true;

     const st = {
          initStart: performance.now(),
          firstDrawMs: null,
          renderer: 'unavailable',
          vendor: 'unavailable',
          isSoftware: false,
          frameStats: [],
          totalDraws: 0,
          totalSubmittedVerts: 0,
          activeBuffers: 0,
          activePrograms: 0,
          activeShaders: 0,
          activeTextures: 0,
          activeFramebuffers: 0,
          activeRenderbuffers: 0,
          liveBufferBytes: 0,
          cumulativeUploadBytes: 0,
          bufferSizes: new Map(),
          perFrame: { draws: 0, ptsVerts: 0, lineVerts: 0 },
          recording: false,
          samples: []
     };
     window.__NH_BENCH = st;

     const origGetCtx = HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext = function (type, opts) {
          const ctx = origGetCtx.apply(this, arguments);
          if (!ctx || (type !== 'webgl' && type !== 'experimental-webgl') || ctx.__nhHooked) {
               return ctx;
          }
          ctx.__nhHooked = true;
          try {
               const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
               if (dbg) {
                    st.renderer = String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'unknown');
                    st.vendor = String(ctx.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || 'unknown');
                    st.isSoftware = /swiftshader|llvmpipe|software|angle.*swift/i.test(st.renderer);
               } else {
                    st.renderer = String(ctx.getParameter(ctx.RENDERER) || 'unknown');
                    st.vendor = String(ctx.getParameter(ctx.VENDOR) || 'unknown');
                    st.isSoftware = /swiftshader|llvmpipe|software/i.test(st.renderer);
               }
          } catch (_) {}

          const wrapCount = (fnName, key, delta) => {
               const orig = ctx[fnName];
               if (typeof orig !== 'function') return;
               ctx[fnName] = function (...a) {
                    const r = orig.apply(this, a);
                    if (delta > 0 ? r : a[0]) st[key] = Math.max(0, st[key] + delta);
                    if (fnName === 'deleteBuffer' && a[0]) {
                         const prev = st.bufferSizes.get(a[0]) || 0;
                         st.liveBufferBytes = Math.max(0, st.liveBufferBytes - prev);
                         st.bufferSizes.delete(a[0]);
                    }
                    return r;
               };
          };
          wrapCount('createBuffer', 'activeBuffers', 1);
          wrapCount('deleteBuffer', 'activeBuffers', -1);
          wrapCount('createProgram', 'activePrograms', 1);
          wrapCount('deleteProgram', 'activePrograms', -1);
          wrapCount('createShader', 'activeShaders', 1);
          wrapCount('deleteShader', 'activeShaders', -1);
          wrapCount('createTexture', 'activeTextures', 1);
          wrapCount('deleteTexture', 'activeTextures', -1);
          wrapCount('createFramebuffer', 'activeFramebuffers', 1);
          wrapCount('deleteFramebuffer', 'activeFramebuffers', -1);
          wrapCount('createRenderbuffer', 'activeRenderbuffers', 1);
          wrapCount('deleteRenderbuffer', 'activeRenderbuffers', -1);

          let boundBuf = null;
          const origBindBuffer = ctx.bindBuffer;
          ctx.bindBuffer = function (target, buf) {
               if (target === ctx.ARRAY_BUFFER) boundBuf = buf;
               return origBindBuffer.apply(this, arguments);
          };

          const origBufferData = ctx.bufferData;
          ctx.bufferData = function (target, dataOrSize, usage) {
               const bytes = typeof dataOrSize === 'number'
                    ? dataOrSize
                    : (dataOrSize && dataOrSize.byteLength) || 0;
               if (target === ctx.ARRAY_BUFFER && boundBuf) {
                    const prev = st.bufferSizes.get(boundBuf) || 0;
                    st.liveBufferBytes = Math.max(0, st.liveBufferBytes - prev + bytes);
                    st.bufferSizes.set(boundBuf, bytes);
                    st.cumulativeUploadBytes += bytes;
               }
               return origBufferData.apply(this, arguments);
          };

          const origDrawArrays = ctx.drawArrays;
          ctx.drawArrays = function (mode, first, count) {
               if (st.firstDrawMs === null) st.firstDrawMs = performance.now() - st.initStart;
               st.totalDraws++;
               st.totalSubmittedVerts += count;
               st.perFrame.draws++;
               if (mode === ctx.POINTS) st.perFrame.ptsVerts += count;
               else st.perFrame.lineVerts += count;
               return origDrawArrays.apply(this, arguments);
          };

          const origClear = ctx.clear;
          ctx.clear = function () {
               if (st.recording && (st.perFrame.draws > 0)) {
                    st.samples.push({ ...st.perFrame, ts: performance.now() });
               }
               st.perFrame.draws = 0;
               st.perFrame.ptsVerts = 0;
               st.perFrame.lineVerts = 0;
               return origClear.apply(this, arguments);
          };

          return ctx;
     };
};

function statsFromTimes(frameMsList) {
     if (!frameMsList.length) return { avgFps: 0, medianMs: 0, p95Ms: 0, frames: 0 };
     const sorted = [...frameMsList].sort((a, b) => a - b);
     const sum = frameMsList.reduce((a, b) => a + b, 0);
     const med = sorted[Math.floor(sorted.length * 0.5)];
     const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
     return {
          frames: frameMsList.length,
          avgFps: Number((1000 / Math.max(0.01, sum / frameMsList.length)).toFixed(1)),
          medianMs: Number(med.toFixed(2)),
          p95Ms: Number(p95.toFixed(2))
     };
}

async function measureWindow(page, url, { quality = 'ultra', warmupMs = 250, sampleMs = 600, waitBloomEnd = true } = {}) {
     await page.addInitScript((q) => {
          localStorage.setItem('nh_prefs_v1', JSON.stringify({
               v: 1, quality: q, ambientVol: 0, chimeVol: 0, perfOpen: false,
               windStrength: 1, atmoDensity: 1, glowIntensity: 1, bloomSpeed: 1, favorites: []
          }));
     }, quality);

     await page.goto(url, { waitUntil: 'load' });
     if (waitBloomEnd) {
          const hasRange = await page.locator('#bloomRange').count();
          if (hasRange) {
               await page.locator('#bloomRange').evaluate(el => {
                    el.value = '1000';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
               });
          }
     }
     await page.waitForTimeout(warmupMs);

     const res = await page.evaluate(async (ms) => {
          const st = window.__NH_BENCH;
          st.samples = [];
          st.recording = true;
          const times = [];
          let last = performance.now();
          await new Promise(resolve => {
               const endAt = last + ms;
               function tick(now) {
                    times.push(now - last);
                    last = now;
                    if (now >= endAt) resolve();
                    else requestAnimationFrame(tick);
               }
               requestAnimationFrame(tick);
          });
          st.recording = false;
          const latest = st.samples[st.samples.length - 1] || { draws: st.perFrame.draws, ptsVerts: st.perFrame.ptsVerts, lineVerts: st.perFrame.lineVerts };
          const avgDraws = st.samples.length
               ? st.samples.reduce((s, x) => s + x.draws, 0) / st.samples.length
               : latest.draws;
          const avgPts = st.samples.length
               ? Math.round(st.samples.reduce((s, x) => s + x.ptsVerts, 0) / st.samples.length)
               : latest.ptsVerts;
          const avgLines = st.samples.length
               ? Math.round(st.samples.reduce((s, x) => s + x.lineVerts, 0) / st.samples.length)
               : latest.lineVerts;
          const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1024) : null;
          return {
               renderer: st.renderer,
               vendor: st.vendor,
               isSoftware: st.isSoftware,
               firstDrawMs: st.firstDrawMs !== null ? Number(st.firstDrawMs.toFixed(1)) : null,
               liveBufferBytes: st.liveBufferBytes,
               cumulativeUploadBytes: st.cumulativeUploadBytes,
               activeBuffers: st.activeBuffers,
               activePrograms: st.activePrograms,
               activeShaders: st.activeShaders,
               drawCallsPerFrame: Number(avgDraws.toFixed(1)),
               submittedPtsPerFrame: avgPts,
               submittedLinesPerFrame: avgLines,
               submittedVertsPerFrame: avgPts + avgLines,
               jsHeapKB: mem,
               times: times.slice(1)
          };
     }, sampleMs);

     const tStats = statsFromTimes(res.times);
     delete res.times;
     return { ...res, ...tStats };
}

const server = createStaticServer(process.cwd());
const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
const baseUrl = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({
     channel: process.env.CI ? undefined : 'chrome',
     headless: true,
     args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc']
});

const report = {
     generatedAt: new Date().toISOString(),
     environment: {
          os: `${os.platform()} ${os.release()}`,
          cpuCount: os.cpus().length,
          browser: `Chromium ${browser.version()}`,
          viewport: VIEWPORT,
          dpr: 1,
          note: 'Software rasterizer (SwiftShader) CPU frame times are reported for comparative diagnostics only and do NOT represent hardware GPU performance.'
     },
     speciesProfile: [],
     scenarios: {}
};

try {
     // Profile all 17 species on Ultra
     const warmup = QUICK_MODE ? 120 : 220;
     const sample = QUICK_MODE ? 350 : 650;

     for (const sp of SPECIES_CATALOG) {
          const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
          await ctx.addInitScript(BENCH_INIT_SCRIPT);
          const page = await ctx.newPage();
          const m = await measureWindow(page, `${baseUrl}/${sp.file}`, { quality: 'ultra', warmupMs: warmup, sampleMs: sample });
          report.environment.renderer = m.renderer;
          report.environment.vendor = m.vendor;
          report.environment.isSoftwareRasterizer = m.isSoftware;
          report.speciesProfile.push({
               id: sp.id,
               name: sp.name,
               file: sp.file,
               firstDrawMs: m.firstDrawMs,
               submittedVertsPerFrame: m.submittedVertsPerFrame,
               submittedPtsPerFrame: m.submittedPtsPerFrame,
               submittedLinesPerFrame: m.submittedLinesPerFrame,
               drawCallsPerFrame: m.drawCallsPerFrame,
               liveBufferBytes: m.liveBufferBytes,
               avgFpsCpu: m.avgFps,
               medianMsCpu: m.medianMs,
               p95MsCpu: m.p95Ms,
               jsHeapKB: m.jsHeapKB
          });
          await ctx.close();
     }

     report.speciesProfile.sort((a, b) => a.submittedVertsPerFrame - b.submittedVertsPerFrame);

     if (!SKIP_SCENARIOS) {
          const lightest = report.speciesProfile[0];
          const medianSp = report.speciesProfile[Math.floor(report.speciesProfile.length / 2)];
          const heaviest = report.speciesProfile[report.speciesProfile.length - 1];

          const tierTargets = [
               ['lightest_flower', lightest.file],
               ['medium_flower', medianSp.file],
               ['heaviest_flower', heaviest.file],
               ['five_flower_bouquet', 'Bouquet.html#v=2&picks=rose:0,lily:1,sakura:0,lotus:0,dahlia:0&arr=vase&mood=natural'],
               ['eight_plant_garden', 'Garden.html#v=2&gd=%7B%22n%22%3A%22Full8%22%2C%22e%22%3A%22moonlit%22%2C%22p%22%3A%5B%7B%22sp%22%3A%22lily%22%2C%22x%22%3A-1.5%2C%22z%22%3A0.2%2C%22s%22%3A1%7D%2C%7B%22sp%22%3A%22rose%22%2C%22x%22%3A-1.0%2C%22z%22%3A-0.2%2C%22s%22%3A1%7D%2C%7B%22sp%22%3A%22lotus%22%2C%22x%22%3A-0.5%2C%22z%22%3A0.3%2C%22s%22%3A1%7D%2C%7B%22sp%22%3A%22sakura%22%2C%22x%22%3A0.0%2C%22z%22%3A-0.3%2C%22s%22%3A1%7D%2C%7B%22sp%22%3A%22dahlia%22%2C%22x%22%3A0.5%2C%22z%22%3A0.2%2C%22s%22%3A1%7D%2C%7B%22sp%22%3A%22sunflower%22%2C%22x%22%3A1.0%2C%22z%22%3A-0.2%2C%22s%22%3A1%7D%2C%7B%22sp%22%3A%22fern%22%2C%22x%22%3A1.5%2C%22z%22%3A0.1%2C%22s%22%3A1%7D%2C%7B%22sp%22%3A%22queen%22%2C%22x%22%3A0.2%2C%22z%22%3A0.6%2C%22s%22%3A1%7D%5D%7D']
          ];

          for (const [key, pathUrl] of tierTargets) {
               report.scenarios[key] = {};
               for (const q of ['low', 'medium', 'ultra']) {
                    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
                    await ctx.addInitScript(BENCH_INIT_SCRIPT);
                    const page = await ctx.newPage();
                    report.scenarios[key][q] = await measureWindow(page, `${baseUrl}/${pathUrl}`, { quality: q, warmupMs: warmup, sampleMs: sample });
                    await ctx.close();
               }
          }

          // Scenario 6: Designer interaction
          {
               const ctx = await browser.newContext({ viewport: VIEWPORT });
               await ctx.addInitScript(BENCH_INIT_SCRIPT);
               const page = await ctx.newPage();
               const baseM = await measureWindow(page, `${baseUrl}/Designer.html`, { quality: 'ultra', warmupMs: warmup, sampleMs: 300 });
               const t0 = performance.now();
               await page.locator('#designerRandBtn').click();
               await page.waitForTimeout(260);
               const interactMs = Number((performance.now() - t0).toFixed(1));
               const after = await page.evaluate(() => ({ activeBuffers: window.__NH_BENCH.activeBuffers, liveBufferBytes: window.__NH_BENCH.liveBufferBytes }));
               report.scenarios.designer_interaction = { baseInit: baseM, rebuildActionMs: interactMs, ...after };
               await ctx.close();
          }

          // Scenario 7 & 8: Tour + Ambient
          for (const [k, p] of [['tour_mode', 'Tour.html'], ['ambient_mode', 'Ambient.html']]) {
               const ctx = await browser.newContext({ viewport: VIEWPORT });
               await ctx.addInitScript(BENCH_INIT_SCRIPT);
               const page = await ctx.newPage();
               report.scenarios[k] = await measureWindow(page, `${baseUrl}/${p}`, { quality: 'medium', warmupMs: warmup, sampleMs: sample, waitBloomEnd: false });
               await ctx.close();
          }

          // Scenario 9: High-resolution PNG export (1920x1080)
          {
               const ctx = await browser.newContext({ viewport: VIEWPORT });
               await ctx.addInitScript(BENCH_INIT_SCRIPT);
               const page = await ctx.newPage();
               await measureWindow(page, `${baseUrl}/LilyBloom.html`, { quality: 'medium', warmupMs: warmup, sampleMs: 250 });
               await page.locator('#exportBtn').click();
               await page.locator('#exportResSelect').selectOption('fhd');
               const t0 = performance.now();
               await Promise.all([page.waitForEvent('download'), page.locator('#exportPngBtn').click()]);
               const exportDurationMs = Number((performance.now() - t0).toFixed(1));
               const restored = await page.evaluate(() => {
                    const gl = document.getElementById('gl');
                    return { width: gl.width, height: gl.height };
               });
               report.scenarios.high_res_png_export = { exportDurationMs, restoredCanvas: restored };
               await ctx.close();
          }

          // Scenario 10: Forced-GC repeated navigation & rebuild leak verification (cycles 0, 10, 20, 30, 40, 50)
          if (!QUICK_MODE) {
               const memReport = await runMemoryLeakHarness(baseUrl, browser);
               fs.mkdirSync('docs', { recursive: true });
               fs.writeFileSync('docs/memory-leak-evidence.json', JSON.stringify(memReport, null, 2), 'utf8');
               report.scenarios.repeated_navigation = memReport;
          } else {
               const ctx = await browser.newContext({ viewport: VIEWPORT });
               await ctx.addInitScript(BENCH_INIT_SCRIPT);
               const page = await ctx.newPage();
               const cdp = await ctx.newCDPSession(page);
               await cdp.send('HeapProfiler.enable');
               const routes = ['LilyBloom.html', 'Rose.html', 'Lotus.html', 'Bouquet.html', 'Garden.html'];
               await page.goto(`${baseUrl}/${routes[0]}`);
               await cdp.send('HeapProfiler.collectGarbage');
               const before = await page.evaluate(() => ({
                    activeBuffers: window.__NH_BENCH?.activeBuffers || 0,
                    activePrograms: window.__NH_BENCH?.activePrograms || 0,
                    jsHeapKB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1024) : null
               }));
               for (let i = 1; i <= 10; i++) await page.goto(`${baseUrl}/${routes[i % routes.length]}`);
               await cdp.send('HeapProfiler.collectGarbage');
               const after = await page.evaluate(() => ({
                    activeBuffers: window.__NH_BENCH?.activeBuffers || 0,
                    activePrograms: window.__NH_BENCH?.activePrograms || 0,
                    jsHeapKB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1024) : null
               }));
               report.scenarios.repeated_navigation = { cycles: 10, before, after };
               await ctx.close();
          }

          // Scenario 11: Scheduler idle states (Active wind vs Idle Low-Power vs Wind=0 vs Hidden tab)
          {
               const ctx = await browser.newContext({ viewport: VIEWPORT });
               await ctx.addInitScript(BENCH_INIT_SCRIPT);
               const page = await ctx.newPage();

               const measureRate = async durationMs => {
                    const start = await page.evaluate(() => ({ draws: window.__NH_BENCH.totalDraws, ts: performance.now() }));
                    await page.waitForTimeout(durationMs);
                    const end = await page.evaluate(() => ({ draws: window.__NH_BENCH.totalDraws, ts: performance.now() }));
                    const sec = Math.max(0.1, (end.ts - start.ts) / 1000);
                    return {
                         draws: end.draws - start.draws,
                         drawsPerSec: Number(((end.draws - start.draws) / sec).toFixed(1))
                    };
               };

               // Fast viewport (320x240) measures un-fillrate-bound 24 FPS cap under SwiftShader; standard 1280x800 tests full hero scene
               await page.setViewportSize({ width: 320, height: 240 });
               await measureWindow(page, `${baseUrl}/Designer.html?idleMs=900&q=low`, { quality: 'low', warmupMs: warmup, sampleMs: 120 });
               await page.locator('#pauseBtn').click();
               await page.waitForTimeout(80);
               const designerActive = await measureRate(600);
               await page.waitForTimeout(1050);
               const designerLowPower = await measureRate(1000);

               await page.setViewportSize(VIEWPORT);
               await measureWindow(page, `${baseUrl}/LilyBloom.html?idleMs=900`, { quality: 'ultra', warmupMs: warmup, sampleMs: 120 });
               await page.locator('#pauseBtn').click();
               await page.waitForTimeout(80);
               const lilyActiveWind = await measureRate(600);
               await page.waitForTimeout(1050);
               const lilyLowPowerWind = await measureRate(1000);

               // Wind = 0 static idle
               await page.locator('#settingsBtn').click();
               await page.locator('#windRange').evaluate(el => {
                    el.value = '0';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
               });
               await page.locator('#closeSetBtn').click();
               await page.waitForTimeout(600);
               const windZeroStatic = await measureRate(1000);

               // Re-enable wind and test hidden tab suspension
               await page.locator('#settingsBtn').click();
               await page.locator('#windRange').evaluate(el => {
                    el.value = '100';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
               });
               await page.locator('#closeSetBtn').click();
               await page.evaluate(() => {
                    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                    document.dispatchEvent(new Event('visibilitychange'));
               });
               await page.waitForTimeout(150);
               const hiddenTab = await measureRate(1000);

               report.scenarios.static_scene_suspension = {
                    designerLow320x240: {
                         defaultWindDrawsPerSec: designerActive.drawsPerSec,
                         idleLowPowerDrawsPerSec: designerLowPower.drawsPerSec
                    },
                    lilyUltra1280x800: {
                         defaultWindDrawsPerSec: lilyActiveWind.drawsPerSec,
                         idleLowPowerDrawsPerSec: lilyLowPowerWind.drawsPerSec,
                         windZeroDrawsPerSec: windZeroStatic.drawsPerSec,
                         hiddenTabDrawsPerSec: hiddenTab.drawsPerSec
                    },
                    drawsDuringPausedWindIdle1200ms: Math.round(lilyLowPowerWind.drawsPerSec * 1.2),
                    drawsDuringStaticPausedNoWind1200ms: windZeroStatic.draws
               };
               await ctx.close();
          }

          // Scenario 12: Quality switching (Ultra -> Low)
          {
               const ctx = await browser.newContext({ viewport: VIEWPORT });
               await ctx.addInitScript(BENCH_INIT_SCRIPT);
               const page = await ctx.newPage();
               const ultraSt = await measureWindow(page, `${baseUrl}/LilyBloom.html`, { quality: 'ultra', warmupMs: warmup, sampleMs: 250 });
               await page.locator('#settingsBtn').click();
               await page.locator('[data-qual="low"]').click();
               await page.waitForTimeout(250);
               const lowDraws = await page.evaluate(async () => {
                    const st = window.__NH_BENCH;
                    st.samples = [];
                    st.recording = true;
                    await new Promise(r => setTimeout(r, 350));
                    st.recording = false;
                    const s = st.samples[st.samples.length - 1] || {};
                    return {
                         drawsPerFrame: s.draws,
                         submittedVerts: (s.ptsVerts || 0) + (s.lineVerts || 0),
                         bloomLabel: document.getElementById('stageLabel')?.textContent
                    };
               });
               report.scenarios.quality_switching = { ultraSubmittedVerts: ultraSt.submittedVertsPerFrame, lowSubmittedVerts: lowDraws.submittedVerts, lowDraws: lowDraws.drawsPerFrame, bloomLabelAfter: lowDraws.bloomLabel };
               await ctx.close();
          }
     }

     const json = JSON.stringify(report, null, 2);
     if (OUT_FILE) {
          fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
          fs.writeFileSync(OUT_FILE, json, 'utf8');
          console.log(`Benchmark report saved to ${OUT_FILE} (${report.speciesProfile.length} species, ${Object.keys(report.scenarios).length} scenarios).`);
     } else {
          console.log(json);
     }
} finally {
     await browser.close();
     server.closeAllConnections?.();
     server.close();
     process.exit(0);
}
