/**
 * @fileoverview Adaptive quality presets, device heuristic recommendation, and hysteresis FPS stabilization.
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

/**
 * Tracks rolling 1.2s frame windows and stabilizes automatic quality transitions using hysteresis.
 * Downgrades require 3 consecutive slow windows (<40 FPS); upgrades require 5 fast windows (>=56 FPS) plus a 4.5s cooldown.
 */
export function createPerformanceManager(prefs, { now = performance.now(), initialTier, onTierChange } = {}) {
     const autoTier = initialTier || recommendQuality();
     let activeTier = prefs.quality === 'auto' ? autoTier : prefs.quality;
     let fpsWindowFrames = 0;
     let fpsWindowStart = now;
     let currentFps = 60;
     let avgFps = 60;
     let frameMs = 16.7;
     let slowWindows = 0;
     let fastWindows = 0;
     let lastTierSwitch = now;

     const getSpec = () => QUALITY_PRESETS[activeTier] || QUALITY_PRESETS.medium;

     return {
          getActiveTier: () => activeTier,
          getSpec,
          setQualityMode(qKey) {
               prefs.quality = qKey;
               activeTier = qKey === 'auto' ? autoTier : qKey;
               slowWindows = 0;
               fastWindows = 0;
               lastTierSwitch = typeof performance !== 'undefined' ? performance.now() : lastTierSwitch;
               if (onTierChange) onTierChange(activeTier, getSpec());
          },
          getMetrics: () => ({ currentFps, avgFps, frameMs, activeTier }),
          recordFrame(curNow, { paused = false, hidden = false } = {}) {
               fpsWindowFrames++;
               const elapsed = (curNow - fpsWindowStart) / 1000;
               if (elapsed < 1.2) return false;

               currentFps = fpsWindowFrames / elapsed;
               avgFps = avgFps * 0.65 + currentFps * 0.35;
               frameMs = (elapsed / fpsWindowFrames) * 1000;
               fpsWindowFrames = 0;
               fpsWindowStart = curNow;

               if (prefs.quality === 'auto' && !paused && !hidden) {
                    if (currentFps < 40) {
                         slowWindows++;
                         fastWindows = 0;
                         if (slowWindows >= 3 && activeTier !== 'low') {
                              activeTier = activeTier === 'ultra' ? 'medium' : 'low';
                              slowWindows = 0;
                              lastTierSwitch = curNow;
                              if (onTierChange) onTierChange(activeTier, getSpec());
                         }
                    } else if (currentFps >= 56 && (curNow - lastTierSwitch) > 4500) {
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
          formatHUD(buffers, canvasW, canvasH, dpr, submittedVertsOverride = null) {
               const spec = getSpec();
               const extraN = buffers.extra ? buffers.extra.n : 0;
               const totalVerts = buffers.pts.n + buffers.hair.n + buffers.conn.n + buffers.pollen.n + extraN;
               const activeVerts = submittedVertsOverride !== null
                    ? submittedVertsOverride
                    : Math.round(
                         buffers.pts.n * spec.ptsScale +
                         (buffers.hair.n + buffers.conn.n) * spec.lineScale +
                         buffers.pollen.n * spec.ptsScale +
                         extraN
                    );
               return { currentFps, avgFps, frameMs, spec, activeVerts, totalVerts, canvasW, canvasH, dpr };
          }
     };
}
