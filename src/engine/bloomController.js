/**
 * @fileoverview Frame-rate-independent bloom choreography, speed modes, continuous loop, and chime timing.
 */

export const SPEEDS = ['1×', '0.5×', 'Loop'];

export function createBloomController({ bloomDuration = 6.4, reducedMotion = false, onChime, onLoopReset } = {}) {
     let t = 0;
     let bloom = reducedMotion ? 1.0 : 0.0;
     let pulse = 0;
     let paused = false;
     let scrubbing = false;
     let speedIdx = 0;
     let loopDir = 1;
     let loopHold = 0;
     let nextChime = 0.15;

     return {
          getState: () => ({ t, bloom, pulse, paused, scrubbing, speedIdx, speedLabel: SPEEDS[speedIdx] }),
          setReducedMotion(val) {
               reducedMotion = Boolean(val);
               if (reducedMotion && speedIdx === 2) speedIdx = 0;
          },
          setScrub(value) {
               scrubbing = true;
               bloom = Math.max(0, Math.min(1, value));
          },
          endScrub() {
               scrubbing = false;
          },
          triggerPulse() {
               pulse = 1.0;
          },
          triggerBloom() {
               bloom = 0;
               pulse = 0;
               nextChime = 0.15;
               loopDir = 1;
               loopHold = 0;
               paused = false;
          },
          togglePause() {
               paused = !paused;
               return paused;
          },
          cycleSpeed() {
               speedIdx = (speedIdx + 1) % SPEEDS.length;
               if (speedIdx === 2) {
                    loopDir = bloom >= 0.99 ? -1 : 1;
                    loopHold = 0;
               }
               return { speedIdx, label: SPEEDS[speedIdx] };
          },
          step(dt) {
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
                                        if (onChime) onChime(Math.floor(nextChime * 7), 0.08);
                                        nextChime += 0.24;
                                   }
                                   if (bloom >= 1.0) {
                                        loopDir = -1;
                                        loopHold = 3.2;
                                   }
                              } else {
                                   bloom = Math.max(0.0, bloom - (dt * 0.72) / bloomDuration);
                                   if (bloom <= 0.0) {
                                        loopDir = 1;
                                        loopHold = 0.8;
                                        nextChime = 0.15;
                                        if (onLoopReset) onLoopReset();
                                   }
                              }
                         } else if (bloom < 1.0) {
                              bloom = Math.min(1.0, bloom + (dt * rate) / bloomDuration);
                              if (bloom >= nextChime) {
                                   if (onChime) onChime(Math.floor(nextChime * 7), 0.08);
                                   nextChime += 0.24;
                              }
                         }
                    }
               }
               pulse = Math.max(0, pulse - dt * 1.15);
               return { t, bloom, pulse };
          }
     };
}
