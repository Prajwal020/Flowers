/**
 * @fileoverview Demand-driven WebGL render scheduler with activity tracking,
 * idle low-power frame capping, visibility/viewport suspension, and monotonic resume.
 */

export const DEFAULT_IDLE_LOW_POWER_MS = 10_000;
export const DEFAULT_IDLE_LOW_POWER_FPS = 24;

/**
 * Computes whether continuous animation frames are required given independent scene states.
 */
export function hasActiveRenderReason({
     hidden = false,
     offscreen = false,
     paused = false,
     bloom = 0,
     speedIdx = 0,
     pulse = 0,
     cameraSettled = true,
     windStrength = 1,
     atmoIdx = 0,
     reducedMotion = false,
     recording = false,
     customActive = false
}) {
     if (hidden || offscreen) return false;
     if (recording || customActive) return true;
     if (!paused && (bloom < 0.999 || speedIdx === 2)) return true;
     if (pulse > 0.002) return true;
     if (!cameraSettled) return true;
     if (atmoIdx !== 0 && !reducedMotion) return true;
     if (windStrength > 0.01 && !reducedMotion) return true;
     return false;
}

/**
 * Classifies scheduler operating mode given scene motion state and recent user activity.
 * Returns `'suspended'`, `'idle'`, `'idle-low-power'`, or `'active'`.
 */
export function classifySchedulerMode(act, {
     now = 0,
     lastInteractionTs = 0,
     idleLowPowerMs = DEFAULT_IDLE_LOW_POWER_MS
} = {}) {
     if (act.hidden || act.offscreen) return 'suspended';
     if (!hasActiveRenderReason(act)) return 'idle';
     if (act.recording || act.pulse > 0.002 || !act.cameraSettled) return 'active';
     if (!act.paused && (act.bloom < 0.999 || act.speedIdx === 2)) return 'active';
     if (!act.reducedMotion && idleLowPowerMs >= 0 && (now - lastInteractionTs) >= idleLowPowerMs) {
          return 'idle-low-power';
     }
     return 'active';
}

/**
 * Manages frame-loop scheduling, waking for dirty frames, throttling settled wind/atmosphere
 * into an idle low-power state after inactivity, and suspending when idle/hidden/off-screen.
 */
export function createRenderScheduler({
     onFrame,
     getActivityState,
     getFpsCap = () => 60,
     idleLowPowerMs = DEFAULT_IDLE_LOW_POWER_MS,
     idleLowPowerFps = DEFAULT_IDLE_LOW_POWER_FPS
}) {
     let rafId = 0;
     let dirtyRequested = false;
     let lastFrameTs = 0;
     let lastRafTs = 0;
     let nextDue = 0;
     let lastThrottleCap = 0;
     let lastInteractionTs = typeof performance !== 'undefined' ? performance.now() : 0;
     let suspended = false;
     let mode = 'active';
     let lastReportedMode = 'active';
     let stateLabel = 'Active';

     const VSYNC_SAMPLES = 15;
     const vsyncDeltas = new Float64Array(VSYNC_SAMPLES);
     const vsyncScratch = new Float64Array(VSYNC_SAMPLES);
     let vsyncIdx = 0;
     let vsyncCount = 0;

     const recordRafDelta = now => {
          if (lastRafTs > 0) {
               const rafDt = now - lastRafTs;
               if (rafDt >= 1 && rafDt <= 100) {
                    vsyncDeltas[vsyncIdx] = rafDt;
                    vsyncIdx = (vsyncIdx + 1) % VSYNC_SAMPLES;
                    if (vsyncCount < VSYNC_SAMPLES) vsyncCount++;
               }
          }
          lastRafTs = now;
     };

     const estimateVsyncMs = () => {
          if (vsyncCount === 0) return 1000 / 60;
          for (let i = 0; i < vsyncCount; i++) vsyncScratch[i] = vsyncDeltas[i];
          for (let i = 1; i < vsyncCount; i++) {
               const x = vsyncScratch[i];
               let j = i - 1;
               while (j >= 0 && vsyncScratch[j] > x) {
                    vsyncScratch[j + 1] = vsyncScratch[j];
                    j--;
               }
               vsyncScratch[j + 1] = x;
          }
          const mid = vsyncCount >> 1;
          return (vsyncCount & 1)
               ? vsyncScratch[mid]
               : (vsyncScratch[mid - 1] + vsyncScratch[mid]) * 0.5;
     };

     const cancelRaf = () => {
          if (rafId) {
               cancelAnimationFrame(rafId);
               rafId = 0;
          }
     };

     const resetPacing = () => {
          lastRafTs = 0;
          nextDue = 0;
          lastThrottleCap = 0;
     };

     const scheduleNext = () => {
          if (rafId || suspended) return;
          rafId = requestAnimationFrame(tick);
     };

     function effectiveCapForMode(curMode, userCap) {
          if (curMode === 'idle-low-power') {
               return userCap > 0 ? Math.min(userCap, idleLowPowerFps) : idleLowPowerFps;
          }
          return userCap;
     }

     function formatLabel(curMode, userCap) {
          if (curMode === 'suspended') return 'Suspended';
          if (curMode === 'idle') return 'Idle (0 FPS)';
          if (curMode === 'idle-low-power') {
               const eff = effectiveCapForMode(curMode, userCap);
               return `Idle Low-Power (${eff} FPS)`;
          }
          return userCap > 0 && userCap < 500 ? `Active (${userCap} FPS)` : 'Active';
     }

     function tick(now) {
          rafId = 0;
          recordRafDelta(now);
          const act = getActivityState();
          mode = classifySchedulerMode(act, { now, lastInteractionTs, idleLowPowerMs });

          if (mode === 'suspended') {
               stateLabel = act.hidden ? 'Suspended (Hidden)' : 'Suspended (Off-screen)';
               dirtyRequested = false;
               resetPacing();
               lastReportedMode = mode;
               return;
          }

          if (mode === 'idle' && !dirtyRequested) {
               stateLabel = 'Idle (0 FPS)';
               resetPacing();
               lastReportedMode = mode;
               return;
          }

          const userCap = getFpsCap();
          const effCap = effectiveCapForMode(mode, userCap);
          const throttleCap = mode === 'idle-low-power' || (effCap > 0 && effCap < 500);

          if (throttleCap && effCap > 0) {
               const minMs = 1000 / effCap;
               const vsyncMs = estimateVsyncMs();
               if (effCap !== lastThrottleCap) {
                    nextDue = now;
                    lastThrottleCap = effCap;
               }
               if (!dirtyRequested && nextDue > 0 && now < nextDue - vsyncMs * 0.5) {
                    stateLabel = formatLabel(mode, userCap);
                    scheduleNext();
                    return;
               }
               if (nextDue <= 0 || (dirtyRequested && now < nextDue - vsyncMs * 0.5) || (now - nextDue) > 2 * minMs) {
                    nextDue = now;
               }
               nextDue += minMs;
          } else {
               nextDue = 0;
               lastThrottleCap = 0;
          }

          const rawDt = lastFrameTs > 0 ? (now - lastFrameTs) / 1000 : 0.016;
          lastFrameTs = now;
          const maxDt = mode === 'idle-low-power' ? 0.1 : 0.05;
          const dt = Math.min(maxDt, Math.max(0.001, rawDt));
          dirtyRequested = false;

          const modeChanged = mode !== lastReportedMode;
          lastReportedMode = mode;
          stateLabel = formatLabel(mode, userCap);

          onFrame(dt, now, {
               mode,
               lowPower: mode === 'idle-low-power',
               modeChanged
          });

          const postAct = getActivityState();
          mode = classifySchedulerMode(postAct, { now, lastInteractionTs, idleLowPowerMs });
          if (mode === 'suspended') {
               stateLabel = postAct.hidden ? 'Suspended (Hidden)' : 'Suspended (Off-screen)';
               resetPacing();
          } else if (mode === 'idle') {
               stateLabel = 'Idle (On-Demand)';
               resetPacing();
          } else {
               stateLabel = formatLabel(mode, userCap);
               scheduleNext();
          }
     }

     return {
          getStateLabel: () => stateLabel,
          getMode: () => mode,
          isIdleLowPower: () => mode === 'idle-low-power',
          isRunning: () => rafId !== 0,
          start() {
               const cur = typeof performance !== 'undefined' ? performance.now() : 0;
               suspended = false;
               lastFrameTs = cur;
               resetPacing();
               lastInteractionTs = cur;
               dirtyRequested = true;
               scheduleNext();
          },
          noteActivity(nowTs = (typeof performance !== 'undefined' ? performance.now() : 0)) {
               lastInteractionTs = nowTs;
               const act = getActivityState();
               if (act.hidden || act.offscreen) return;
               mode = 'active';
               stateLabel = formatLabel(mode, getFpsCap());
               dirtyRequested = true;
               if (!rafId) {
                    lastFrameTs = nowTs;
                    resetPacing();
                    scheduleNext();
               }
          },
          requestDirtyFrame() {
               const act = getActivityState();
               if (act.hidden || act.offscreen) return;
               dirtyRequested = true;
               if (!rafId) {
                    lastFrameTs = performance.now();
                    resetPacing();
                    scheduleNext();
               }
          },
          suspend() {
               cancelRaf();
               dirtyRequested = false;
               resetPacing();
               mode = 'suspended';
               const act = getActivityState();
               stateLabel = act.hidden ? 'Suspended (Hidden)' : 'Suspended (Off-screen)';
          },
          resume() {
               const act = getActivityState();
               if (act.hidden || act.offscreen) return;
               const cur = typeof performance !== 'undefined' ? performance.now() : 0;
               suspended = false;
               lastFrameTs = cur;
               resetPacing();
               lastInteractionTs = cur;
               dirtyRequested = true;
               scheduleNext();
          },
          dispose() {
               suspended = true;
               cancelRaf();
          }
     };
}
