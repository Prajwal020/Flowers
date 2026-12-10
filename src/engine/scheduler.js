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
     let lastInteractionTs = typeof performance !== 'undefined' ? performance.now() : 0;
     let suspended = false;
     let mode = 'active';
     let lastReportedMode = 'active';
     let stateLabel = 'Active';

     const cancelRaf = () => {
          if (rafId) {
               cancelAnimationFrame(rafId);
               rafId = 0;
          }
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
          const act = getActivityState();
          mode = classifySchedulerMode(act, { now, lastInteractionTs, idleLowPowerMs });

          if (mode === 'suspended') {
               stateLabel = act.hidden ? 'Suspended (Hidden)' : 'Suspended (Off-screen)';
               dirtyRequested = false;
               lastReportedMode = mode;
               return;
          }

          if (mode === 'idle' && !dirtyRequested) {
               stateLabel = 'Idle (0 FPS)';
               lastReportedMode = mode;
               return;
          }

          const userCap = getFpsCap();
          const effCap = effectiveCapForMode(mode, userCap);
          const throttleCap = mode === 'idle-low-power' || (effCap > 0 && effCap < 500);

          if (throttleCap && effCap > 0 && lastFrameTs > 0 && !dirtyRequested) {
               const minMs = 1000 / effCap;
               if (now - lastFrameTs < minMs * 0.82) {
                    stateLabel = formatLabel(mode, userCap);
                    scheduleNext();
                    return;
               }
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
          } else if (mode === 'idle') {
               stateLabel = 'Idle (On-Demand)';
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
                    scheduleNext();
               }
          },
          requestDirtyFrame() {
               const act = getActivityState();
               if (act.hidden || act.offscreen) return;
               dirtyRequested = true;
               if (!rafId) {
                    lastFrameTs = performance.now();
                    scheduleNext();
               }
          },
          suspend() {
               cancelRaf();
               dirtyRequested = false;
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
