/**
 * @fileoverview Procedural Web Audio synthesizer with dynamics compression, voice cap, and wind modulation.
 */

import { clamp } from '../math/prng.js';

const PENTATONIC_HZ = [293.66, 349.23, 440.00, 523.25, 659.25, 783.99, 880.00];

/**
 * Creates a lazily-initialized Web Audio API engine that only boots on explicit user toggle.
 */
export function createSoundEngine(prefs) {
     let ctx = null;
     let master = null;
     let windGain = null;
     let windSrc = null;
     let on = false;
     let ambientVol = prefs.ambientVol;
     let chimeVol = prefs.chimeVol;
     let activeVoices = 0;

     function ensure() {
          if (ctx) return;
          const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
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
          const freq = PENTATONIC_HZ[idx >= 0 ? idx % PENTATONIC_HZ.length : ((Math.random() * PENTATONIC_HZ.length) | 0)];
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
               if (ctx.state === 'suspended') ctx.resume().catch(() => {});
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
               master = null;
               windGain = null;
               windSrc = null;
          },
          chime,
          isOn: () => on
     };
}
