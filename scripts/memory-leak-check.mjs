/**
 * @fileoverview Forced-GC 50-cycle Chromium navigation & in-page rebuild memory leak verifier.
 * Launches Chromium with `--js-flags=--expose-gc`, forces CDP `HeapProfiler.collectGarbage`
 * at cycles 0, 10, 20, 30, 40, 50, records heap/DOM nodes/event listeners/WebGL handles,
 * and computes linear regression slopes cleanly.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { createStaticServer } from './dev-server.mjs';
import { computeLinearRegression } from '../src/performance/manager.js';

export { computeLinearRegression };

const BENCH_GL_SPY = () => {
     if (window.__NH_MEM_INSTALLED) return;
     window.__NH_MEM_INSTALLED = true;
     const state = window.__NH_MEM = { bufs: new Set(), progs: new Set(), renderer: 'unavailable' };
     const origCtx = HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext = function (type, attrs) {
          const gl = origCtx.call(this, type, attrs);
          if (gl && !gl.__nhMemPatched && (type === 'webgl' || type === 'experimental-webgl')) {
               gl.__nhMemPatched = true;
               const dbg = gl.getExtension('WEBGL_debug_renderer_info');
               state.renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
               const cB = gl.createBuffer.bind(gl);
               const dB = gl.deleteBuffer.bind(gl);
               const cP = gl.createProgram.bind(gl);
               const dP = gl.deleteProgram.bind(gl);
               gl.createBuffer = () => { const b = cB(); state.bufs.add(b); return b; };
               gl.deleteBuffer = b => { state.bufs.delete(b); return dB(b); };
               gl.createProgram = () => { const p = cP(); state.progs.add(p); return p; };
               gl.deleteProgram = p => { state.progs.delete(p); return dP(p); };
          }
          return gl;
     };
};

async function collectForcedGcStats(page, cdp) {
     await page.evaluate(() => {
          if (typeof window.gc === 'function') window.gc();
     });
     await cdp.send('HeapProfiler.collectGarbage');
     await page.waitForTimeout(80);
     await cdp.send('HeapProfiler.collectGarbage');
     const dom = await cdp.send('Memory.getDOMCounters');
     const heapInfo = await cdp.send('Runtime.getHeapUsage');
     const pg = await page.evaluate(() => ({
          perfHeapBytes: performance.memory ? performance.memory.usedJSHeapSize : null,
          domNodesQuery: document.getElementsByTagName('*').length,
          activeBuffers: window.__NH_MEM ? window.__NH_MEM.bufs.size : 0,
          activePrograms: window.__NH_MEM ? window.__NH_MEM.progs.size : 0,
          renderer: window.__NH_MEM ? window.__NH_MEM.renderer : 'unavailable'
     }));
     return {
          usedHeapBytes: heapInfo.usedSize,
          perfHeapBytes: pg.perfHeapBytes,
          usedHeapMB: Number((heapInfo.usedSize / 1048576).toFixed(3)),
          perfHeapMB: pg.perfHeapBytes !== null ? Number((pg.perfHeapBytes / 1048576).toFixed(3)) : null,
          domNodes: dom.nodes,
          domNodesQuery: pg.domNodesQuery,
          jsEventListeners: dom.jsEventListeners,
          documents: dom.documents,
          activeBuffers: pg.activeBuffers,
          activePrograms: pg.activePrograms,
          renderer: pg.renderer
     };
}

export async function runMemoryLeakHarness(baseUrl, existingBrowser = null) {
     const ownBrowser = !existingBrowser;
     const browser = existingBrowser || await chromium.launch({
          channel: 'chrome',
          headless: true,
          args: [
               '--use-gl=angle',
               '--use-angle=swiftshader',
               '--enable-webgl',
               '--ignore-gpu-blocklist',
               '--js-flags=--expose-gc'
          ]
     });

     const checkpoints = [0, 10, 20, 30, 40, 50];
     try {
          // Part A: 50-cycle multi-route browser navigation returning cleanly to LilyBloom.html at checkpoints
          const ctxNav = await browser.newContext({ viewport: { width: 1280, height: 800 } });
          await ctxNav.addInitScript(BENCH_GL_SPY);
          const pageNav = await ctxNav.newPage();
          const cdpNav = await ctxNav.newCDPSession(pageNav);
          await cdpNav.send('HeapProfiler.enable');

          const routes = ['LilyBloom.html', 'Rose.html', 'Lotus.html', 'Bouquet.html', 'Garden.html'];
          const navSamples = [];
          await pageNav.goto(`${baseUrl}/${routes[0]}`, { waitUntil: 'load' });
          await pageNav.waitForFunction(() => window.__NH_MEM && window.__NH_MEM.bufs.size >= 6);
          await pageNav.waitForTimeout(300);
          navSamples.push({ cycle: 0, ...(await collectForcedGcStats(pageNav, cdpNav)) });

          for (let i = 1; i <= 50; i++) {
               await pageNav.goto(`${baseUrl}/${routes[i % routes.length]}`, { waitUntil: 'load' });
               if (checkpoints.includes(i)) {
                    await pageNav.waitForFunction(() => window.__NH_MEM && window.__NH_MEM.bufs.size >= 6);
                    await pageNav.waitForTimeout(300);
                    navSamples.push({ cycle: i, ...(await collectForcedGcStats(pageNav, cdpNav)) });
               }
          }
          await ctxNav.close();

          // Part B: 50-cycle same-document palette switch / rebuild loop inside LilyBloom.html
          const ctxRebuild = await browser.newContext({ viewport: { width: 1280, height: 800 } });
          await ctxRebuild.addInitScript(BENCH_GL_SPY);
          const pageReb = await ctxRebuild.newPage();
          const cdpReb = await ctxRebuild.newCDPSession(pageReb);
          await cdpReb.send('HeapProfiler.enable');
          await pageReb.goto(`${baseUrl}/LilyBloom.html`, { waitUntil: 'load' });
          await pageReb.waitForFunction(() => window.__NH_MEM && window.__NH_MEM.bufs.size >= 6);
          await pageReb.waitForTimeout(300);
          const rebSamples = [];
          rebSamples.push({ cycle: 0, ...(await collectForcedGcStats(pageReb, cdpReb)) });

          const swatches = pageReb.locator('.swatch');
          const swatchCount = await swatches.count();
          for (let i = 1; i <= 50; i++) {
               await swatches.nth(i % swatchCount).click();
               if (checkpoints.includes(i)) {
                    await pageReb.waitForTimeout(180);
                    rebSamples.push({ cycle: i, ...(await collectForcedGcStats(pageReb, cdpReb)) });
               }
          }
          await ctxRebuild.close();

          const summarize = samples => {
               const s10 = samples.find(s => s.cycle === 10) || samples[0];
               const s50 = samples[samples.length - 1];
               const postWarm = samples.filter(s => s.cycle >= 10);
               const heapPctVs10 = Number((((s50.usedHeapBytes - s10.usedHeapBytes) / Math.max(1, s10.usedHeapBytes)) * 100).toFixed(2));
               const domPctVs10 = Number((((s50.domNodes - s10.domNodes) / Math.max(1, s10.domNodes)) * 100).toFixed(2));
               const listenerPctVs10 = Number((((s50.jsEventListeners - s10.jsEventListeners) / Math.max(1, s10.jsEventListeners)) * 100).toFixed(2));
               return {
                    renderer: s50.renderer,
                    samples,
                    regressionCycles10to50: {
                         heapBytesPerCycle: computeLinearRegression(postWarm.map(s => ({ x: s.cycle, y: s.usedHeapBytes }))),
                         domNodesPerCycle: computeLinearRegression(postWarm.map(s => ({ x: s.cycle, y: s.domNodes }))),
                         listenersPerCycle: computeLinearRegression(postWarm.map(s => ({ x: s.cycle, y: s.jsEventListeners })))
                    },
                    deltaPctCycle50vs10: {
                         heapPct: heapPctVs10,
                         domNodesPct: domPctVs10,
                         listenersPct: listenerPctVs10
                    },
                    activeBuffersStart: samples[0].activeBuffers,
                    activeBuffersEnd: s50.activeBuffers,
                    activeProgramsStart: samples[0].activePrograms,
                    activeProgramsEnd: s50.activePrograms,
                    passed: heapPctVs10 <= 10.0 &&
                         Math.abs(domPctVs10) <= 10.0 &&
                         Math.abs(listenerPctVs10) <= 10.0 &&
                         s50.activeBuffers === samples[0].activeBuffers &&
                         s50.activePrograms === samples[0].activePrograms
               };
          };

          return {
               generatedAt: new Date().toISOString(),
               flags: '--js-flags=--expose-gc + CDP HeapProfiler.collectGarbage',
               navigation50Cycles: summarize(navSamples),
               inPageRebuild50Cycles: summarize(rebSamples)
          };
     } finally {
          if (ownBrowser) await browser.close();
     }
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
     const outIdx = process.argv.indexOf('--out');
     const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : 'docs/memory-leak-evidence.json';
     const srv = createStaticServer(process.cwd());
     await new Promise(r => srv.listen(0, '127.0.0.1', r));
     const baseUrl = `http://127.0.0.1:${srv.address().port}`;
     try {
          const result = await runMemoryLeakHarness(baseUrl);
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          fs.writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf8');
          console.log(`Memory leak report written to ${outPath}`);
          console.log('NAV delta% vs c10:', result.navigation50Cycles.deltaPctCycle50vs10, 'passed:', result.navigation50Cycles.passed);
          console.log('REB delta% vs c10:', result.inPageRebuild50Cycles.deltaPctCycle50vs10, 'passed:', result.inPageRebuild50Cycles.passed);
          console.log('NAV slope:', result.navigation50Cycles.regressionCycles10to50);
          console.log('REB slope:', result.inPageRebuild50Cycles.regressionCycles10to50);
     } finally {
          srv.closeAllConnections?.();
          srv.close();
     }
}
