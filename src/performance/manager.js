/**
 * @fileoverview Adaptive quality presets, battery saver scaling, percentile telemetry, and hysteresis FPS stabilization.
 */

export const QUALITY_PRESETS = Object.freeze({
     low: { label: 'Low', targetFps: 30, ptsScale: 0.34, lineScale: 0.28, atmoScale: 0.34, dprCap: 1.0 },
     medium: { label: 'Medium', targetFps: 60, ptsScale: 0.68, lineScale: 0.58, atmoScale: 0.65, dprCap: 1.5 },
     ultra: { label: 'Ultra', targetFps: 60, ptsScale: 1.00, lineScale: 1.00, atmoScale: 1.00, dprCap: 2.0 }
});

/**
 * Recommends initial quality tier from CPU cores, device memory, and viewport width.
 */
export function recommendQuality({
     cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4,
     memory = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 4,
     width = (typeof innerWidth !== 'undefined' ? innerWidth : 1280)
} = {}) {
     if (cores <= 2 || memory <= 2) return 'low';
     if (width <= 768 || cores <= 4 || memory <= 4) return 'medium';
     return 'ultra';
}

function computePercentiles(samples, count) {
     if (count <= 0) return { medianMs: 16.7, p95Ms: 16.7 };
     const copy = [];
     for (let i = 0; i < count; i++) copy.push(samples[i]);
     copy.sort((a, b) => a - b);
     const mid = Math.floor(copy.length / 2);
     const medianMs = copy.length % 2 === 1 ? copy[mid] : (copy[mid - 1] + copy[mid]) * 0.5;
     const p95Idx = Math.min(copy.length - 1, Math.floor(copy.length * 0.95));
     return { medianMs, p95Ms: copy[p95Idx] };
}

function snapRefreshRate(fps) {
     const buckets = [60, 75, 90, 120, 144, 165, 240];
     for (const hz of buckets) {
          if (fps * 0.94 <= hz) return hz;
     }
     return Math.round(fps);
}

/**
 * Tracks rolling active-frame windows and frame-time percentiles, stabilizing automatic quality transitions
 * using startup grace, pause/resume/idle immunity, cap-relative thresholds, hysteresis counts, and cooldown windows.
 */
export function createPerformanceManager(prefs, {
     now = performance.now(),
     initialTier,
     graceMs = 1500,
     nativeFps = 60,
     onTierChange
} = {}) {
     const autoTier = initialTier || recommendQuality();
     let activeTier = prefs.quality === 'auto' ? autoTier : prefs.quality;
     let nativeRefreshHz = Number.isFinite(nativeFps) && nativeFps >= 50 ? nativeFps : 60;
     let startNow = now;
     let fpsWindowFrames = 0;
     let fpsWindowStart = now;
     let lastFrameNow = now;
     let currentFps = 60;
     let avgFps = 60;
     let frameMs = 16.7;
     let medianMs = 16.7;
     let p95Ms = 16.7;
     let slowWindows = 0;
     let fastWindows = 0;
     let lastTierSwitch = now;
     let wasInactive = false;
     let lastEffectiveTarget = null;

     const RING_CAP = 60;
     const frameDeltas = new Float32Array(RING_CAP);
     let ringIdx = 0;
     let ringCount = 0;

     const getSpec = () => {
          const base = QUALITY_PRESETS[activeTier] || QUALITY_PRESETS.medium;
          const userCap = prefs.fpsCap;
          const capCeiling = (userCap === 30 || userCap === 60) ? userCap : base.targetFps;
          const baseTarget = prefs.batterySaver
               ? 30
               : (userCap === 0
                    ? 1000
                    : (prefs.quality === 'auto'
                         ? capCeiling
                         : Math.min(capCeiling, activeTier === 'low' ? 30 : capCeiling)));
          if (!prefs.batterySaver) {
               return { ...base, targetFps: baseTarget, batterySaver: false };
          }
          return {
               ...base,
               targetFps: 30,
               ptsScale: Math.min(base.ptsScale, 0.52),
               lineScale: Math.min(base.lineScale, 0.48),
               atmoScale: Math.min(base.atmoScale, 0.45),
               dprCap: Math.min(base.dprCap, 1.0),
               batterySaver: true
          };
     };

     const getEffectiveTargetFps = () => {
          if (prefs.batterySaver) return 30;
          if (prefs.fpsCap === 30) return 30;
          if (prefs.fpsCap === 60) return 60;
          if (prefs.fpsCap === 0) return nativeRefreshHz;
          const base = QUALITY_PRESETS[activeTier] || QUALITY_PRESETS.medium;
          return base.targetFps;
     };

     function resetWindow(curNow = (typeof performance !== 'undefined' ? performance.now() : lastFrameNow)) {
          fpsWindowFrames = 0;
          fpsWindowStart = curNow;
          lastFrameNow = curNow;
          wasInactive = false;
     }

     return {
          getActiveTier: () => activeTier,
          getSpec,
          getTargetFps: () => getSpec().targetFps,
          getEffectiveTargetFps,
          resetWindow,
          setQualityMode(qKey) {
               prefs.quality = qKey;
               activeTier = qKey === 'auto' ? autoTier : qKey;
               slowWindows = 0;
               fastWindows = 0;
               lastTierSwitch = typeof performance !== 'undefined' ? performance.now() : lastTierSwitch;
               if (onTierChange) onTierChange(activeTier, getSpec());
          },
          getMetrics: () => ({
               currentFps, avgFps, frameMs, medianMs, p95Ms, sampleCount: ringCount, activeTier,
               effectiveTargetFps: getEffectiveTargetFps()
          }),
          recordFrame(curNow, { paused = false, hidden = false, idle = false } = {}) {
               const dtMs = curNow - lastFrameNow;
               lastFrameNow = curNow;

               if (paused || hidden || idle) {
                    fpsWindowFrames = 0;
                    fpsWindowStart = curNow;
                    wasInactive = true;
                    return false;
               }

               if (!wasInactive && dtMs > 0.5 && dtMs <= 250) {
                    frameDeltas[ringIdx] = dtMs;
                    ringIdx = (ringIdx + 1) % RING_CAP;
                    if (ringCount < RING_CAP) ringCount++;
               }
               wasInactive = false;

               fpsWindowFrames++;
               const elapsed = (curNow - fpsWindowStart) / 1000;
               if (elapsed < 1.2) return false;

               currentFps = fpsWindowFrames / elapsed;
               avgFps = avgFps * 0.65 + currentFps * 0.35;
               frameMs = (elapsed / fpsWindowFrames) * 1000;
               const pct = computePercentiles(frameDeltas, ringCount);
               medianMs = pct.medianMs;
               p95Ms = pct.p95Ms;
               fpsWindowFrames = 0;
               fpsWindowStart = curNow;

               if (prefs.fpsCap === 0 && !prefs.batterySaver && currentFps >= 68) {
                    const estHz = snapRefreshRate(currentFps);
                    if (estHz > nativeRefreshHz) nativeRefreshHz = estHz;
               }

               const effTarget = getEffectiveTargetFps();
               if (lastEffectiveTarget !== null && lastEffectiveTarget !== effTarget) {
                    slowWindows = 0;
                    fastWindows = 0;
               }
               lastEffectiveTarget = effTarget;
               const downThreshold = 0.8 * effTarget;
               const upThreshold = 0.93 * effTarget;

               const pastGrace = (curNow - startNow) >= graceMs;
               if (prefs.quality === 'auto' && pastGrace) {
                    if (currentFps < downThreshold) {
                         slowWindows++;
                         fastWindows = 0;
                         if (slowWindows >= 3 && activeTier !== 'low') {
                              activeTier = activeTier === 'ultra' ? 'medium' : 'low';
                              slowWindows = 0;
                              lastTierSwitch = curNow;
                              if (onTierChange) onTierChange(activeTier, getSpec());
                         }
                    } else if (currentFps >= upThreshold && (curNow - lastTierSwitch) > 4500) {
                         fastWindows++;
                         slowWindows = 0;
                         if (fastWindows >= 5 && activeTier !== 'ultra') {
                              activeTier = activeTier === 'low' ? 'medium' : 'ultra';
                              fastWindows = 0;
                              lastTierSwitch = curNow;
                              if (onTierChange) onTierChange(activeTier, getSpec());
                         }
                    } else {
                         slowWindows = 0;
                         fastWindows = 0;
                    }
               }
               return true;
          },
          formatHUD(buffers, canvasW, canvasH, dpr, stats = null) {
               const spec = getSpec();
               const extraN = buffers.extra ? buffers.extra.n : 0;
               const totalVerts = buffers.pts.n + buffers.hair.n + buffers.conn.n + buffers.pollen.n + extraN;
               const submittedOverride = typeof stats === 'number'
                    ? stats
                    : (stats && typeof stats.submittedVerts === 'number' ? stats.submittedVerts : null);
               const activeVerts = submittedOverride !== null
                    ? submittedOverride
                    : Math.round(
                         buffers.pts.n * spec.ptsScale +
                         (buffers.hair.n + buffers.conn.n) * spec.lineScale +
                         buffers.pollen.n * spec.ptsScale +
                         extraN
                    );
               return {
                    currentFps, avgFps, frameMs, medianMs, p95Ms,
                    spec, activeVerts, totalVerts, canvasW, canvasH, dpr
               };
          }
     };
}

/**
 * Computes ordinary least squares linear regression slope, intercept, and R^2 for { x, y } points.
 */
export function computeLinearRegression(points) {
     if (!Array.isArray(points) || points.length < 2) {
          return { slope: 0, intercept: points[0]?.y || 0, r2: 0 };
     }
     let sumX = 0, sumY = 0, sumXX = 0, sumXY = 0, sumYY = 0;
     const n = points.length;
     for (const p of points) {
          sumX += p.x;
          sumY += p.y;
          sumXX += p.x * p.x;
          sumXY += p.x * p.y;
          sumYY += p.y * p.y;
     }
     const denom = n * sumXX - sumX * sumX;
     if (Math.abs(denom) < 1e-12) {
          return { slope: 0, intercept: Number((sumY / n).toFixed(2)), r2: 0 };
     }
     const slope = (n * sumXY - sumX * sumY) / denom;
     const intercept = (sumY - slope * sumX) / n;
     const ssTot = sumYY - (sumY * sumY) / n;
     const sxy = sumXY - (sumX * sumY) / n;
     const r2 = ssTot > 1e-12 ? (slope * sxy) / ssTot : 0;
     return {
          slope: Number(slope.toFixed(3)),
          intercept: Number(intercept.toFixed(2)),
          r2: Number(r2.toFixed(4))
     };
}

/**
 * Formats the live Performance Diagnostics HUD text cleanly separating measured, estimated, and unavailable fields.
 */
export function formatPerfHudText(d) {
     const qualLabel = d.qualityMode === 'auto' ? `Auto (${d.spec.label})` : d.spec.label;
     const capLabel = d.fpsCap === 0 ? 'Native' : String(d.fpsCap);
     const mb = (d.gpuBufferBytes / 1048576).toFixed(2);
     const heapStr = d.jsHeapUsedMB !== null ? `${d.jsHeapUsedMB} / ${d.jsHeapLimitMB} MB` : 'Unavailable';
     return (
          `Renderer: ${d.renderer}\n` +
          `[Measured] FPS: ${d.currentFps.toFixed(1)} (avg ${d.avgFps.toFixed(1)}) · med ${d.medianMs.toFixed(1)} ms · p95 ${d.p95Ms.toFixed(1)} ms\n` +
          `[Measured] Quality: ${qualLabel} · Cap: ${capLabel} · Battery: ${d.batterySaver ? 'On' : 'Off'} · ${d.schedulerState}\n` +
          `[Measured] Res: ${d.canvasW}×${d.canvasH} @${d.dpr.toFixed(2)}x · Draws: ${d.drawCalls}\n` +
          `[Measured] Verts: ${d.activeVerts.toLocaleString()} / ${d.totalVerts.toLocaleString()} (pts ${d.pointsVerts.toLocaleString()} · lines ${d.lineVerts.toLocaleString()})\n` +
          `[Measured] GPU Buffers: ${d.activeBuffers} (${mb} MB) · Programs: ${d.activePrograms}\n` +
          `[Estimated] JS Heap: ${heapStr}\n` +
          `[Unavailable] GPU Timer: ${d.gpuTimerStatus}`
     );
}

/**
 * Formats structured JSON and CSV benchmark telemetry cleanly distinguishing measured vs estimated vs unavailable fields.
 */
export function generateBenchmarkReport(snapshot) {
     const payload = {
          schema: 'nocturne-herbarium-diagnostics',
          v: 1,
          capturedAt: new Date().toISOString(),
          species: snapshot.species || 'unknown',
          renderer: snapshot.renderer || 'WebGL',
          measured: {
               fps: Number((snapshot.currentFps || 0).toFixed(2)),
               avgFps: Number((snapshot.avgFps || 0).toFixed(2)),
               frameMs: Number((snapshot.frameMs || 0).toFixed(2)),
               medianMs: Number((snapshot.medianMs || 0).toFixed(2)),
               p95Ms: Number((snapshot.p95Ms || 0).toFixed(2)),
               qualityMode: snapshot.qualityMode || 'auto',
               activeTier: snapshot.activeTier || 'medium',
               fpsCap: snapshot.fpsCap === 0 ? 'native' : snapshot.fpsCap,
               batterySaver: Boolean(snapshot.batterySaver),
               canvasWidth: snapshot.canvasW || 0,
               canvasHeight: snapshot.canvasH || 0,
               dpr: Number((snapshot.dpr || 1).toFixed(3)),
               submittedVerts: snapshot.activeVerts || 0,
               totalVerts: snapshot.totalVerts || 0,
               pointsVerts: snapshot.pointsVerts || 0,
               lineVerts: snapshot.lineVerts || 0,
               drawCalls: snapshot.drawCalls || 0,
               gpuBufferBytes: snapshot.gpuBufferBytes || 0,
               activeBuffers: snapshot.activeBuffers || 0,
               activePrograms: snapshot.activePrograms || 0,
               schedulerState: snapshot.schedulerState || 'unknown'
          },
          estimated: {
               jsHeapUsedMB: snapshot.jsHeapUsedMB ?? null,
               jsHeapLimitMB: snapshot.jsHeapLimitMB ?? null
          },
          unavailable: {
               gpuTimerMs: null,
               reason: snapshot.gpuTimerStatus || 'EXT_disjoint_timer_query unavailable'
          }
     };
     const m = payload.measured;
     const cols = [
          'capturedAt', 'species', 'renderer', 'qualityMode', 'activeTier', 'fpsCap', 'batterySaver',
          'fps', 'avgFps', 'medianMs', 'p95Ms', 'submittedVerts', 'totalVerts',
          'pointsVerts', 'lineVerts', 'drawCalls', 'gpuBufferBytes', 'canvasWidth', 'canvasHeight', 'dpr'
     ];
     const vals = [
          payload.capturedAt, payload.species, `"${String(payload.renderer).replace(/"/g, '""')}"`,
          m.qualityMode, m.activeTier, m.fpsCap, m.batterySaver,
          m.fps, m.avgFps, m.medianMs, m.p95Ms, m.submittedVerts, m.totalVerts,
          m.pointsVerts, m.lineVerts, m.drawCalls, m.gpuBufferBytes, m.canvasWidth, m.canvasHeight, m.dpr
     ];
     return {
          json: JSON.stringify(payload, null, 2),
          csv: `${cols.join(',')}\n${vals.join(',')}\n`
     };
}

/**
 * Formats a compact, shareable real-device performance telemetry JSON payload
 * containing renderer, vendor, DPR, viewport, quality tier, frame percentiles, draw counts, scheduler state, and UA.
 */
export function generateDeviceReport(snapshot) {
     const payload = {
          schema: 'nocturne-herbarium-device-report',
          v: 1,
          capturedAt: new Date().toISOString(),
          species: snapshot.species || 'unknown',
          renderer: snapshot.renderer || 'WebGL',
          gpuVendor: snapshot.gpuVendor || 'Unknown',
          dpr: Number((snapshot.rawDpr ?? snapshot.dpr ?? 1).toFixed(3)),
          renderDpr: Number((snapshot.dpr ?? 1).toFixed(3)),
          viewport: snapshot.viewport || {
               width: snapshot.canvasW || 0,
               height: snapshot.canvasH || 0
          },
          qualityTier: {
               configured: snapshot.qualityMode || 'auto',
               active: snapshot.activeTier || 'medium',
               batterySaver: Boolean(snapshot.batterySaver),
               fpsCap: snapshot.fpsCap === 0 ? 'native' : (snapshot.fpsCap ?? 60)
          },
          medianFrameMs: Number((snapshot.medianMs || 0).toFixed(2)),
          p95FrameMs: Number((snapshot.p95Ms || 0).toFixed(2)),
          submittedVerts: snapshot.activeVerts || 0,
          drawCalls: snapshot.drawCalls || 0,
          schedulerState: snapshot.schedulerState || 'unknown',
          userAgent: snapshot.userAgent || ''
     };
     return {
          payload,
          json: JSON.stringify(payload, null, 2)
     };
}
