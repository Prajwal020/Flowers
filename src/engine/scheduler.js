/**
 * @fileoverview Demand-driven WebGL render scheduler with activity tracking,
 * visibility/viewport suspension, monotonic resume, and frame-rate pacing.
 */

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
 * Manages frame-loop scheduling, waking for dirty frames and suspending automatically when idle/hidden/off-screen.
 */
export function createRenderScheduler({
     onFrame,
     getActivityState,
     getFpsCap = () => 60
}) {
     let rafId = 0;
     let dirtyRequested = false;
     let lastFrameTs = 0;
     let suspended = false;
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

     function tick(now) {
          rafId = 0;
          const act = getActivityState();
          if (act.hidden || act.offscreen) {
               stateLabel = act.hidden ? 'Suspended (Hidden)' : 'Suspended (Off-screen)';
               dirtyRequested = false;
               return;
          }

          const active = hasActiveRenderReason(act);
          if (!active && !dirtyRequested) {
               stateLabel = 'Idle (0 FPS)';
               return;
          }

          const fpsCap = getFpsCap();
          if (fpsCap > 0 && fpsCap < 58 && lastFrameTs > 0 && !dirtyRequested) {
               const minMs = 1000 / fpsCap;
               if (now - lastFrameTs < minMs * 0.92) {
                    stateLabel = `Active (${fpsCap} FPS cap)`;
                    scheduleNext();
                    return;
               }
          }

          const rawDt = lastFrameTs > 0 ? (now - lastFrameTs) / 1000 : 0.016;
          lastFrameTs = now;
          const dt = Math.min(0.05, Math.max(0.001, rawDt));
          dirtyRequested = false;

          onFrame(dt, now);

          const postAct = getActivityState();
          if (hasActiveRenderReason(postAct)) {
               stateLabel = fpsCap > 0 && fpsCap < 58 ? `Active (${fpsCap} FPS)` : 'Active';
               scheduleNext();
          } else {
               stateLabel = 'Idle (On-Demand)';
          }
     }

     return {
          getStateLabel: () => stateLabel,
          isRunning: () => rafId !== 0,
          start() {
               suspended = false;
               lastFrameTs = performance.now();
               dirtyRequested = true;
               scheduleNext();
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
               const act = getActivityState();
               stateLabel = act.hidden ? 'Suspended (Hidden)' : 'Suspended (Off-screen)';
          },
          resume() {
               const act = getActivityState();
               if (act.hidden || act.offscreen) return;
               suspended = false;
               lastFrameTs = performance.now();
               dirtyRequested = true;
               scheduleNext();
          },
          dispose() {
               suspended = true;
               cancelRaf();
          }
     };
}
