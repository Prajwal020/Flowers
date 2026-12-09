/**
 * @fileoverview Core WebGL rendering orchestrator and unified public botanical engine API.
 */

import { TAU, STRIDE_FLOATS, LIGHT, resetSeed, hashSeed, createRng, rand, rnd, clamp, smooth, mix3, norm, cross, makeBufBuilder } from '../math/prng.js';
import { frame, petalSurface, addStemCurve } from '../geometry/primitives.js';
import { sortBufferBySeed, computePrefixCount, zoomDistanceFactor } from '../geometry/lod.js';
import { SPECIES_LOD_MINIMUMS } from '../species/registry.js';
import { addGossamerWeb, buildAtmosphere } from '../particles/atmosphere.js';
import { ATMOS_PRESETS, loadPrefs, savePrefs, toggleFavoriteSpecies } from '../storage/prefs.js';
import { exportAllUserData, importAllUserData, resetUserPreferences, deleteAllLocalData } from '../storage/collections.js';
import { exportPngSnapshot, getSupportedVideoMime, startWebmRecording } from '../export/mediaExporter.js';
import { QUALITY_PRESETS, createPerformanceManager, generateBenchmarkReport } from '../performance/manager.js';
import { createSoundEngine } from '../audio/engine.js';
import { BASE_VS, FS_PTS, FS_LINE, createShaderProgram } from '../webgl/shaders.js';
import { createBloomController } from './bloomController.js';
import { createRenderScheduler } from './scheduler.js';
import { createCameraController, rotationMatrixInto } from '../camera/controller.js';
import { buildHUD, renderWebGLFallback } from '../ui/hud.js';

export { TAU, STRIDE_FLOATS, LIGHT, resetSeed, hashSeed, createRng, rand, rnd, clamp, smooth, mix3, norm, cross, makeBufBuilder, frame, petalSurface, addStemCurve, addGossamerWeb };

const THEMES = [
     { name: 'Night', key: 'night', bg: [0, 0, 0], ink: 0.0 },
     { name: 'Twilight', key: 'twilight', bg: [0.024, 0.032, 0.095], ink: 0.0 },
     { name: 'Sumi-e', key: 'sumie', bg: [0.955, 0.935, 0.890], ink: 1.0 }
];
const ATMOS = ['Still', 'Fireflies', 'Rain'];
const ZERO4 = new Float32Array(4);

/**
 * Initializes the interactive 3D WebGL scene, HUD, audio, performance scaler, and lifecycle handlers.
 */
export function initFlower(cfg) {
     const cv = document.getElementById('gl');
     cv.tabIndex = 0;
     cv.setAttribute('role', 'img');
     cv.setAttribute('aria-label', `${cfg.title} interactive 3D WebGL bloom canvas`);

     let gl = null;
     try {
          const glOpts = { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false };
          gl = cv.getContext('webgl', glOpts)
               || cv.getContext('experimental-webgl', glOpts);
     } catch (_) { gl = null; }

     if (!gl) {
          renderWebGLFallback(cfg.title);
          return null;
     }

     const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
     const gpuRenderer = dbgExt
          ? (gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER) || 'WebGL 1.0')
          : (gl.getParameter(gl.RENDERER) || 'WebGL 1.0');
     const timerExt = gl.getExtension('EXT_disjoint_timer_query');
     const gpuTimerStatus = timerExt
          ? 'Disabled (EXT_disjoint_timer_query present, not queried to avoid pipeline stalls)'
          : 'Unavailable (no WebGL timer ext)';

     const prefs = loadPrefs();
     const ui = buildHUD(cfg, cfg.palettes, prefs);
     const palKeys = Object.keys(cfg.palettes);
     let currentPalette = cfg.palettes[palKeys[0]];
     const sound = createSoundEngine(prefs);
     const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
     const sigOpt = ac ? { signal: ac.signal } : false;

     const reduceQuery = typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-reduced-motion: reduce)')
          : { matches: false };
     let reducedMotion = Boolean(reduceQuery.matches);
     ui.motionBadge.textContent = reducedMotion ? 'Reduced' : 'Normal';

     let toastTimer = null;
     function notify(msg, announce = true) {
          ui.toast.textContent = msg;
          ui.toast.classList.add('visible');
          clearTimeout(toastTimer);
          toastTimer = setTimeout(() => ui.toast.classList.remove('visible'), 2200);
          if (announce) ui.announcer.textContent = msg;
     }

     let progPts = null, progLine = null;
     let B = null, atmoBufs = null, dynamicState = null;
     let themeIdx = 0, atmoIdx = 0, contextLost = false, canvasOffscreen = false;
     let scheduler = null, canvasObserver = null, activeRec = null;
     const vsSource = cfg.vsSource || BASE_VS;

     let W = 1, H = 1, DPR = 1;
     let customViewport = null;
     let perfMgr = null;
     let resizeTimer = null;
     const resize = () => {
          if (customViewport) {
               cv.width = customViewport.width;
               cv.height = customViewport.height;
               DPR = Math.max(1, cv.width / Math.max(1, innerWidth));
               gl.viewport(0, 0, cv.width, cv.height);
               return;
          }
          const spec = perfMgr ? perfMgr.getSpec() : QUALITY_PRESETS.medium;
          DPR = Math.min(window.devicePixelRatio || 1, spec.dprCap);
          W = innerWidth;
          H = innerHeight;
          cv.width = Math.max(1, Math.round(W * DPR));
          cv.height = Math.max(1, Math.round(H * DPR));
          gl.viewport(0, 0, cv.width, cv.height);
     };
     const onWindowResize = () => {
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => {
               resize();
               if (scheduler) scheduler.requestDirtyFrame();
          }, 60);
     };
     perfMgr = createPerformanceManager(prefs, { onTierChange: resize });
     addEventListener('resize', onWindowResize, sigOpt);
     resize();

     function uploadBuf(builder, usage = gl.STATIC_DRAW) {
          const b = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, b);
          gl.bufferData(gl.ARRAY_BUFFER, builder.data(), usage);
          return { b, n: builder.count(), builder };
     }

     function deleteSceneBuffers() {
          if (!B) return;
          gl.deleteBuffer(B.pts.b);
          gl.deleteBuffer(B.hair.b);
          gl.deleteBuffer(B.conn.b);
          gl.deleteBuffer(B.pollen.b);
          if (B.extra) gl.deleteBuffer(B.extra.b);
          B = null;
     }

     function rebuildBuffers(nextCfgOrOverride) {
          if (nextCfgOrOverride && typeof nextCfgOrOverride === 'object') {
               Object.assign(cfg, nextCfgOrOverride);
          }
          deleteSceneBuffers();
          const palKey = currentPalette ? currentPalette.name : 'default';
          resetSeed(cfg.seed || hashSeed(`${cfg.slug}:${palKey}`));
          const built = cfg.buildScene(currentPalette);
          sortBufferBySeed(built.PTS);
          sortBufferBySeed(built.HAIR, { isLines: true });
          sortBufferBySeed(built.CONN, { isLines: true });
          sortBufferBySeed(built.POLLEN);
          B = {
               pts: uploadBuf(built.PTS),
               hair: uploadBuf(built.HAIR),
               conn: uploadBuf(built.CONN),
               pollen: uploadBuf(built.POLLEN),
               extra: built.EXTRA ? uploadBuf(built.EXTRA, gl.DYNAMIC_DRAW) : null
          };
          dynamicState = built.state || null;
          if (scheduler) scheduler.requestDirtyFrame();
     }

     let lastBoundBuf = null;
     function initGPU() {
          progPts = createShaderProgram(gl, vsSource, FS_PTS);
          progLine = createShaderProgram(gl, vsSource, FS_LINE);
          for (let i = 0; i < 7; i++) gl.enableVertexAttribArray(i);
          lastBoundBuf = null;
          const atmoBuilt = buildAtmosphere();
          atmoBufs = {
               fire: uploadBuf(atmoBuilt.FIRE),
               rain: uploadBuf(atmoBuilt.RAIN)
          };
          rebuildBuffers();
     }
     initGPU();

     function bind(o, loc) {
          if (lastBoundBuf === o.b) return;
          lastBoundBuf = o.b;
          gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
          const S = STRIDE_FLOATS * 4;
          if (loc.aPos0 >= 0) gl.vertexAttribPointer(loc.aPos0, 3, gl.FLOAT, false, S, 0);
          if (loc.aPos1 >= 0) gl.vertexAttribPointer(loc.aPos1, 3, gl.FLOAT, false, S, 12);
          if (loc.aPos2 >= 0) gl.vertexAttribPointer(loc.aPos2, 3, gl.FLOAT, false, S, 24);
          if (loc.aCol0 >= 0) gl.vertexAttribPointer(loc.aCol0, 3, gl.FLOAT, false, S, 36);
          if (loc.aCol1 >= 0) gl.vertexAttribPointer(loc.aCol1, 3, gl.FLOAT, false, S, 48);
          if (loc.aVec >= 0) gl.vertexAttribPointer(loc.aVec, 3, gl.FLOAT, false, S, 60);
          if (loc.aSF >= 0) gl.vertexAttribPointer(loc.aSF, 4, gl.FLOAT, false, S, 72);
     }

     const initParams = new URLSearchParams(location.search);
     const initAtmo = initParams.get('atmo');
     if (initAtmo === 'fireflies') atmoIdx = 1;
     else if (initAtmo === 'rain') atmoIdx = 2;
     ui.atmoBtn.textContent = ATMOS[atmoIdx];
     ui.atmoBtn.classList.toggle('on', atmoIdx !== 0);

     const initTheme = initParams.get('theme');
     const tFound = THEMES.findIndex(th => th.key === initTheme);
     if (tFound > 0) themeIdx = tFound;
     ui.themeBtn.textContent = THEMES[themeIdx].name;
     ui.themeBtn.classList.toggle('on', themeIdx !== 0);
     document.body.classList.toggle('ink-mode', THEMES[themeIdx].ink > 0.5);

     const morphDur = cfg.morphDur || 0.38;
     const yOff = cfg.yOff !== undefined ? cfg.yOff : 0.15;
     let currentZoom = cfg.initZoom || 1.0;
     let last = performance.now();

     let idleTimer = null;
     function wakeDock() {
          ui.dock.classList.add('active');
          clearTimeout(idleTimer);
          idleTimer = setTimeout(() => ui.dock.classList.remove('active'), 3800);
          if (scheduler) scheduler.requestDirtyFrame();
     }
     wakeDock();

     const bloomCtrl = createBloomController({
          bloomDuration: cfg.bloomDuration || 6.4,
          reducedMotion,
          onChime: (i, v) => sound.chime(i, v),
          onLoopReset: () => { if (cfg.onReset) cfg.onReset(dynamicState, B, gl); }
     });

     const camCtrl = createCameraController({
          cv,
          getViewportSize: () => ({ W, H }),
          initYaw: cfg.initYaw || 0,
          initPitch: cfg.initPitch || 0,
          initZoom: cfg.initZoom || 1.0,
          sigOpt,
          ac,
          onInteract: wakeDock,
          onTap: () => {
               bloomCtrl.triggerPulse();
               sound.chime(-1, 0.12);
          },
          onReset: () => notify('Camera reset')
     });

     function triggerBloom() {
          bloomCtrl.triggerBloom();
          if (cfg.onReset) cfg.onReset(dynamicState, B, gl);
          ui.pauseBtn.textContent = 'Pause';
          ui.pauseBtn.setAttribute('aria-pressed', 'false');
          wakeDock();
          notify(`Blooming ${cfg.title}`);
     }

     function cycleSpeed() {
          const { speedIdx, label } = bloomCtrl.cycleSpeed();
          ui.speedBtn.textContent = label;
          ui.speedBtn.classList.toggle('on', speedIdx !== 0);
          wakeDock();
          notify(`Speed: ${label}`);
     }

     function setAtmo(nextIdx, silent = false) {
          atmoIdx = ((nextIdx % ATMOS.length) + ATMOS.length) % ATMOS.length;
          ui.atmoBtn.textContent = ATMOS[atmoIdx];
          ui.atmoBtn.classList.toggle('on', atmoIdx !== 0);
          sound.setRain(atmoIdx === 2 ? (prefs.atmoDensity ?? 1.0) : 0);
          if (scheduler) scheduler.requestDirtyFrame();
          if (!silent) notify(`Atmosphere: ${ATMOS[atmoIdx]}`);
     }

     function cycleAtmo() {
          setAtmo(atmoIdx + 1);
          wakeDock();
     }

     function setTheme(nextIdx, silent = false) {
          themeIdx = ((nextIdx % THEMES.length) + THEMES.length) % THEMES.length;
          const th = THEMES[themeIdx];
          ui.themeBtn.textContent = th.name;
          document.body.classList.toggle('ink-mode', th.ink > 0.5);
          ui.themeBtn.classList.toggle('on', themeIdx !== 0);
          if (scheduler) scheduler.requestDirtyFrame();
          if (!silent) notify(`Theme: ${th.name}`);
     }

     function cycleTheme() {
          setTheme(themeIdx + 1);
          wakeDock();
     }

     function setQuality(qKey) {
          perfMgr.setQualityMode(qKey);
          savePrefs(prefs);
          Object.keys(ui.qualBtns).forEach(k => {
               ui.qualBtns[k].classList.toggle('active', k === qKey);
               ui.qualBtns[k].setAttribute('aria-pressed', k === qKey ? 'true' : 'false');
          });
          if (scheduler) scheduler.requestDirtyFrame();
          const spec = perfMgr.getSpec();
          notify(`Quality: ${qKey === 'auto' ? 'Auto (' + spec.label + ')' : spec.label}`);
     }

     function togglePerfOverlay() {
          prefs.perfOpen = !prefs.perfOpen;
          savePrefs(prefs);
          ui.perfOverlay.classList.toggle('open', prefs.perfOpen);
          ui.perfOverlay.setAttribute('aria-hidden', prefs.perfOpen ? 'false' : 'true');
          ui.perfToggleBtn.textContent = prefs.perfOpen ? 'On' : 'Off';
          ui.perfToggleBtn.classList.toggle('active', prefs.perfOpen);
          if (prefs.perfOpen) updatePerfHUD();
     }

     function syncCapAndBatteryUI() {
          Object.keys(ui.fpsBtns).forEach(k => {
               const active = Number(k) === Number(prefs.fpsCap ?? 60);
               ui.fpsBtns[k].classList.toggle('active', active);
               ui.fpsBtns[k].setAttribute('aria-pressed', active ? 'true' : 'false');
          });
          ui.batSaverBtn.textContent = prefs.batterySaver ? 'On' : 'Off';
          ui.batSaverBtn.classList.toggle('active', Boolean(prefs.batterySaver));
          ui.batSaverBtn.setAttribute('aria-pressed', prefs.batterySaver ? 'true' : 'false');
     }

     function setFpsCap(fKey) {
          prefs.fpsCap = [0, 30, 60].includes(Number(fKey)) ? Number(fKey) : 60;
          savePrefs(prefs);
          syncCapAndBatteryUI();
          if (scheduler) scheduler.requestDirtyFrame();
          if (prefs.perfOpen) updatePerfHUD();
          notify(`Frame cap: ${prefs.fpsCap === 0 ? 'Native' : prefs.fpsCap + ' FPS'}`);
     }

     function toggleBatterySaver() {
          prefs.batterySaver = !prefs.batterySaver;
          savePrefs(prefs);
          resize();
          syncCapAndBatteryUI();
          if (scheduler) scheduler.requestDirtyFrame();
          if (prefs.perfOpen) updatePerfHUD();
          notify(`Battery Saver: ${prefs.batterySaver ? 'On (30 FPS, 1× DPR)' : 'Off'}`);
     }

     function toggleFullscreen() {
          try {
               if (!document.fullscreenElement) {
                    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
               } else if (document.exitFullscreen) {
                    document.exitFullscreen().catch(() => {});
               }
          } catch (_) {}
     }

     ui.rebloomBtn.addEventListener('click', triggerBloom);
     ui.pauseBtn.addEventListener('click', () => {
          const paused = bloomCtrl.togglePause();
          ui.pauseBtn.textContent = paused ? 'Resume' : 'Pause';
          ui.pauseBtn.setAttribute('aria-pressed', String(paused));
          wakeDock();
          notify(paused ? 'Paused' : 'Resumed');
     });
     ui.speedBtn.addEventListener('click', cycleSpeed);
     if (ui.actionBtn && cfg.action && cfg.action.onTrigger) {
          ui.actionBtn.addEventListener('click', () => {
               const st = bloomCtrl.getState();
               cfg.action.onTrigger({
                    bloom: st.bloom, state: dynamicState, B, gl, sound, notify,
                    mouse: camCtrl.mouse, orbit: camCtrl.orbit
               });
               wakeDock();
          });
     }
     ui.atmoBtn.addEventListener('click', cycleAtmo);
     ui.themeBtn.addEventListener('click', cycleTheme);
     ui.soundBtn.addEventListener('click', () => {
          const on = sound.toggle();
          sound.setRain(on && atmoIdx === 2 ? (prefs.atmoDensity ?? 1.0) : 0);
          ui.soundBtn.classList.toggle('on', on);
          ui.soundBtn.textContent = on ? 'Sound On' : 'Sound';
          ui.soundBtn.setAttribute('aria-pressed', String(on));
          wakeDock();
          notify(on ? 'Audio enabled' : 'Audio muted');
     });

     if (ui.favBtn && ui.speciesMeta) {
          ui.favBtn.addEventListener('click', () => {
               const res = toggleFavoriteSpecies(ui.speciesMeta.id);
               prefs.favorites = res.favorites;
               ui.favBtn.textContent = res.saved ? '♥' : '♡';
               ui.favBtn.setAttribute('aria-pressed', String(res.saved));
               ui.favBtn.classList.toggle('on', res.saved);
               wakeDock();
               notify(res.saved ? `Saved ${ui.speciesMeta.name} to favorites` : `Removed ${ui.speciesMeta.name} from favorites`);
          });
     }

     const toggleInfo = (force) => {
          const open = force !== undefined ? force : !ui.infoPanel.classList.contains('open');
          if (open) { toggleSettings(false); toggleExport(false); }
          ui.infoPanel.classList.toggle('open', open);
          ui.infoBtn.setAttribute('aria-expanded', String(open));
          ui.infoBtn.classList.toggle('on', open);
     };

     const toggleSettings = (force) => {
          const open = force !== undefined ? force : !ui.settingsPanel.classList.contains('open');
          if (open) {
               if (ui.infoPanel.classList.contains('open')) toggleInfo(false);
               toggleExport(false);
          }
          ui.settingsPanel.classList.toggle('open', open);
          ui.settingsBtn.setAttribute('aria-expanded', String(open));
          ui.settingsBtn.classList.toggle('on', open);
     };

     const toggleExport = (force) => {
          const open = force !== undefined ? force : !ui.exportPanel.classList.contains('open');
          if (open) {
               if (ui.infoPanel.classList.contains('open')) toggleInfo(false);
               if (ui.settingsPanel.classList.contains('open')) toggleSettings(false);
          }
          ui.exportPanel.classList.toggle('open', open);
          ui.exportBtn.setAttribute('aria-expanded', String(open));
          ui.exportBtn.classList.toggle('on', open);
     };

     ui.infoBtn.addEventListener('click', () => toggleInfo());
     ui.closeInfoBtn.addEventListener('click', () => toggleInfo(false));
     ui.settingsBtn.addEventListener('click', () => toggleSettings());
     ui.closeSetBtn.addEventListener('click', () => toggleSettings(false));
     ui.exportBtn.addEventListener('click', () => toggleExport());
     ui.closeExportBtn.addEventListener('click', () => toggleExport(false));
     ui.fullBtn.addEventListener('click', toggleFullscreen);

     Object.keys(ui.qualBtns).forEach(k => ui.qualBtns[k].addEventListener('click', () => setQuality(k)));
     Object.keys(ui.fpsBtns).forEach(k => ui.fpsBtns[k].addEventListener('click', () => setFpsCap(Number(k))));
     ui.batSaverBtn.addEventListener('click', toggleBatterySaver);
     Object.keys(ui.presetBtns).forEach(pKey => {
          ui.presetBtns[pKey].addEventListener('click', () => {
               const p = ATMOS_PRESETS[pKey];
               prefs.windStrength = p.windStrength;
               prefs.atmoDensity = p.atmoDensity;
               prefs.glowIntensity = p.glowIntensity;
               ui.windRange.value = String(Math.round(p.windStrength * 100));
               ui.atmoRange.value = String(Math.round(p.atmoDensity * 100));
               ui.glowRange.value = String(Math.round(p.glowIntensity * 100));
               Object.keys(ui.presetBtns).forEach(k => ui.presetBtns[k].classList.toggle('active', k === pKey));
               savePrefs(prefs);
               if (scheduler) scheduler.requestDirtyFrame();
               notify(`Preset: ${p.label}`);
          });
     });

     ui.perfToggleBtn.addEventListener('click', togglePerfOverlay);
     const downloadDiagnostics = ext => {
          const report = generateBenchmarkReport(buildDiagnosticsSnapshot());
          const content = ext === 'csv' ? report.csv : report.json;
          const mime = ext === 'csv' ? 'text/csv' : 'application/json';
          const blob = new Blob([content], { type: mime });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `nocturne-diag-${cfg.slug || 'scene'}.${ext}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          notify(`Exported diagnostics ${ext.toUpperCase()}`);
     };
     ui.perfExportJsonBtn.addEventListener('click', () => downloadDiagnostics('json'));
     ui.perfExportCsvBtn.addEventListener('click', () => downloadDiagnostics('csv'));
     ui.windRange.addEventListener('input', () => {
          prefs.windStrength = clamp(Number(ui.windRange.value) / 100, 0, 2);
          savePrefs(prefs);
          if (scheduler) scheduler.requestDirtyFrame();
     });
     ui.atmoRange.addEventListener('input', () => {
          prefs.atmoDensity = clamp(Number(ui.atmoRange.value) / 100, 0.2, 1);
          if (atmoIdx === 2) sound.setRain(prefs.atmoDensity);
          savePrefs(prefs);
          if (scheduler) scheduler.requestDirtyFrame();
     });
     ui.glowRange.addEventListener('input', () => {
          prefs.glowIntensity = clamp(Number(ui.glowRange.value) / 100, 0.5, 1.8);
          savePrefs(prefs);
          if (scheduler) scheduler.requestDirtyFrame();
     });
     ui.speedRange.addEventListener('input', () => {
          prefs.bloomSpeed = clamp(Number(ui.speedRange.value) / 100, 0.5, 2.0);
          savePrefs(prefs);
          if (scheduler) scheduler.requestDirtyFrame();
     });
     ui.ambVolRange.addEventListener('input', () => {
          prefs.ambientVol = Number(ui.ambVolRange.value) / 100;
          sound.setVolumes(prefs.ambientVol, prefs.chimeVol);
          savePrefs(prefs);
     });
     ui.chmVolRange.addEventListener('input', () => {
          prefs.chimeVol = Number(ui.chmVolRange.value) / 100;
          sound.setVolumes(prefs.ambientVol, prefs.chimeVol);
          savePrefs(prefs);
     });

     ui.bloomRange.addEventListener('input', () => {
          bloomCtrl.setScrub(Number(ui.bloomRange.value) / 1000);
          wakeDock();
     });
     ui.bloomRange.addEventListener('change', () => bloomCtrl.endScrub());

     ui.dock.querySelectorAll('.swatch').forEach(btn => {
          btn.addEventListener('click', () => {
               const key = btn.dataset.pal;
               if (!cfg.palettes[key]) return;
               ui.dock.querySelectorAll('.swatch').forEach(s => {
                    s.classList.remove('active');
                    s.setAttribute('aria-pressed', 'false');
               });
               btn.classList.add('active');
               btn.setAttribute('aria-pressed', 'true');
               currentPalette = cfg.palettes[key];
               rebuildBuffers();
               triggerBloom();
               notify(`Palette: ${currentPalette.name}`);
          });
     });

     let exportMode = 'theme';
     const mimeSupported = getSupportedVideoMime();
     if (!mimeSupported) {
          ui.recordWebmBtn.disabled = true;
          ui.recordWebmBtn.textContent = 'WebM Unsupported';
          ui.exportStatus.textContent = 'WebM MediaRecorder is unavailable in this browser; high-resolution and transparent PNG exports are ready.';
     }

     Object.keys(ui.eModeBtns).forEach(k => {
          ui.eModeBtns[k].addEventListener('click', () => {
               exportMode = k;
               Object.keys(ui.eModeBtns).forEach(m => ui.eModeBtns[m].classList.toggle('active', m === k));
          });
     });

     let clearConfirmTimer = null;
     ui.backupExportBtn.addEventListener('click', () => {
          const data = exportAllUserData();
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `nocturne-herbarium-backup-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          notify('Exported configuration backup');
     });

     ui.backupImportBtn.addEventListener('click', () => ui.backupFileInput.click());
     ui.backupFileInput.addEventListener('change', async () => {
          const f = ui.backupFileInput.files && ui.backupFileInput.files[0];
          ui.backupFileInput.value = '';
          if (!f) return;
          try {
               const txt = await f.text();
               const res = importAllUserData(txt);
               if (!res.ok) {
                    notify(res.error || 'Import failed');
                    return;
               }
               Object.assign(prefs, loadPrefs());
               setQuality(prefs.quality);
               syncCapAndBatteryUI();
               sound.setVolumes(prefs.ambientVol, prefs.chimeVol);
               notify(`Restored ${res.counts.favorites} favorites, ${res.counts.customFlowers} flowers, ${res.counts.savedGardens} gardens`);
          } catch (_) {
               notify('Could not read JSON backup file');
          }
     });

     ui.resetPrefsBtn.addEventListener('click', () => {
          const resetP = resetUserPreferences();
          Object.assign(prefs, resetP);
          setQuality(prefs.quality);
          syncCapAndBatteryUI();
          resize();
          ui.windRange.value = String(Math.round(prefs.windStrength * 100));
          ui.atmoRange.value = String(Math.round(prefs.atmoDensity * 100));
          ui.glowRange.value = String(Math.round(prefs.glowIntensity * 100));
          ui.speedRange.value = String(Math.round(prefs.bloomSpeed * 100));
          ui.ambVolRange.value = String(Math.round(prefs.ambientVol * 100));
          ui.chmVolRange.value = String(Math.round(prefs.chimeVol * 100));
          notify('Preferences reset to defaults');
     });

     ui.clearDataBtn.addEventListener('click', () => {
          if (ui.clearDataBtn.dataset.confirm !== '1') {
               ui.clearDataBtn.dataset.confirm = '1';
               ui.clearDataBtn.textContent = 'Confirm?';
               clearTimeout(clearConfirmTimer);
               clearConfirmTimer = setTimeout(() => {
                    ui.clearDataBtn.dataset.confirm = '';
                    ui.clearDataBtn.textContent = 'Clear';
               }, 3000);
               return;
          }
          clearTimeout(clearConfirmTimer);
          ui.clearDataBtn.dataset.confirm = '';
          ui.clearDataBtn.textContent = 'Clear';
          deleteAllLocalData();
          notify('Deleted all saved Nocturne data');
     });

     ui.snapBtn.addEventListener('click', () => {
          try {
               // Render explicitly right before readback since preserveDrawingBuffer is false
               renderScene({ transparent: false });
               gl.finish();
               const dataUrl = cv.toDataURL('image/png');
               const a = document.createElement('a');
               a.download = `${cfg.slug}-${currentPalette.name.toLowerCase().replace(/\s+/g, '-')}.png`;
               a.href = dataUrl;
               document.body.appendChild(a);
               a.click();
               a.remove();
               notify('Snapshot saved');
          } catch (_) {
               notify('Could not export snapshot');
          }
     });

     addEventListener('keydown', e => {
          const tag = document.activeElement && document.activeElement.tagName;
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

          if (e.key === ' ') { ui.pauseBtn.click(); e.preventDefault(); }
          else if (e.key === 'r' || e.key === 'R') triggerBloom();
          else if (e.key === 'h' || e.key === 'H') ui.hud.classList.toggle('hidden');
          else if (e.key === 's' || e.key === 'S') ui.snapBtn.click();
          else if (e.key === 'a' || e.key === 'A') cycleAtmo();
          else if (e.key === 't' || e.key === 'T') cycleTheme();
          else if (e.key === 'm' || e.key === 'M') ui.soundBtn.click();
          else if (e.key === 'l' || e.key === 'L') cycleSpeed();
          else if (e.key === 'p' || e.key === 'P') togglePerfOverlay();
          else if (e.key === 'i' || e.key === 'I') toggleInfo();
          else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
          else if (e.key === 'b' || e.key === 'B') { if (ui.actionBtn) ui.actionBtn.click(); }
          else if (e.key === 'Escape') { toggleSettings(false); toggleInfo(false); toggleExport(false); }
          else if (e.key === 'ArrowLeft') { camCtrl.nudgeYaw(-0.14); e.preventDefault(); }
          else if (e.key === 'ArrowRight') { camCtrl.nudgeYaw(0.14); e.preventDefault(); }
          else if (e.key === 'ArrowUp') { camCtrl.nudgePitch(-0.12); e.preventDefault(); }
          else if (e.key === 'ArrowDown') { camCtrl.nudgePitch(0.12); e.preventDefault(); }
          else if (e.key === '+' || e.key === '=') camCtrl.nudgeZoom(1.12);
          else if (e.key === '-' || e.key === '_') camCtrl.nudgeZoom(1 / 1.12);
          else if (e.key === '0') camCtrl.reset();
     }, sigOpt);

     addEventListener('message', e => {
          if (e.origin !== location.origin || !e.data || e.data.type !== 'nh:tour-sync') return;
          if (typeof e.data.atmoIdx === 'number') setAtmo(e.data.atmoIdx, true);
          if (typeof e.data.themeIdx === 'number') setTheme(e.data.themeIdx, true);
          if (e.data.action === 'rebloom') triggerBloom();
     }, sigOpt);

     cv.addEventListener('webglcontextlost', e => {
          e.preventDefault();
          contextLost = true;
          if (scheduler) scheduler.suspend();
          notify('Graphics context paused—restoring...');
     }, sigOpt);

     cv.addEventListener('webglcontextrestored', () => {
          contextLost = false;
          initGPU();
          resize();
          perfMgr.resetWindow();
          if (scheduler) scheduler.resume();
          notify('Graphics context restored');
     }, sigOpt);

     document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
               if (scheduler) scheduler.suspend();
               sound.suspend();
          } else if (!contextLost && !canvasOffscreen) {
               perfMgr.resetWindow();
               sound.resume();
               if (scheduler) scheduler.resume();
          }
     }, sigOpt);

     if (typeof IntersectionObserver === 'function') {
          canvasObserver = new IntersectionObserver(entries => {
               const ent = entries[0];
               if (!ent) return;
               canvasOffscreen = !ent.isIntersecting;
               if (canvasOffscreen) {
                    if (scheduler) scheduler.suspend();
               } else if (!document.hidden && !contextLost) {
                    perfMgr.resetWindow();
                    if (scheduler) scheduler.resume();
               }
          }, { threshold: 0.01 });
          canvasObserver.observe(cv);
     }

     if (reduceQuery.addEventListener) {
          reduceQuery.addEventListener('change', e => {
               reducedMotion = Boolean(e.matches);
               ui.motionBadge.textContent = reducedMotion ? 'Reduced' : 'Normal';
               bloomCtrl.setReducedMotion(reducedMotion);
               if (reducedMotion) {
                    ui.speedBtn.textContent = '1×';
                    ui.speedBtn.classList.remove('on');
               }
               if (scheduler) scheduler.requestDirtyFrame();
          }, sigOpt);
     }

     function destroy() {
          clearTimeout(resizeTimer);
          clearTimeout(idleTimer);
          clearTimeout(toastTimer);
          clearTimeout(clearConfirmTimer);
          if (scheduler) scheduler.dispose();
          if (canvasObserver) { canvasObserver.disconnect(); canvasObserver = null; }
          sound.dispose();
          if (gl && !contextLost) {
               deleteSceneBuffers();
               if (atmoBufs) { gl.deleteBuffer(atmoBufs.fire.b); gl.deleteBuffer(atmoBufs.rain.b); }
               if (progPts) gl.deleteProgram(progPts.p);
               if (progLine) gl.deleteProgram(progLine.p);
          }
          if (ac) ac.abort();
     }
     addEventListener('pagehide', destroy);

     const rotMat = new Float32Array(9);
     let frameSerial = 0;

     function setUniforms(prog, R, asp, fVal, psVal, hairVal, inkVal, motionVal, t, bloom, zoom, pulse) {
          if (prog.frameTag === frameSerial) return;
          prog.frameTag = frameSerial;
          const U = prog.U;
          gl.uniformMatrix3fv(U.uR, false, R);
          gl.uniform1f(U.uT, t);
          gl.uniform1f(U.uBloom, bloom);
          gl.uniform1f(U.uAsp, asp);
          gl.uniform1f(U.uF, fVal);
          gl.uniform1f(U.uPs, psVal);
          gl.uniform1f(U.uHair, hairVal);
          gl.uniform1f(U.uZoom, zoom);
          gl.uniform1f(U.uPulse, pulse);
          gl.uniform1f(U.uDur, morphDur);
          gl.uniform1f(U.uYOff, yOff);
          gl.uniform1f(U.uInk, inkVal);
          if (U.uPtsKeep) gl.uniform1f(U.uPtsKeep, 1.0);
          if (U.uLineKeep) gl.uniform1f(U.uLineKeep, 1.0);
          if (U.uAtmoKeep) gl.uniform1f(U.uAtmoKeep, 1.0);
          if (U.uMotion) gl.uniform1f(U.uMotion, motionVal);
          if (U.uWind) gl.uniform1f(U.uWind, prefs.windStrength ?? 1.0);
          if (U.uGlow) gl.uniform1f(U.uGlow, prefs.glowIntensity ?? 1.0);
          gl.uniform2f(U.uMouseNDC, camCtrl.mouse.ndcX, camCtrl.mouse.ndcY);
          gl.uniform2f(U.uMouseVel, camCtrl.mouse.vx, camCtrl.mouse.vy);
          const cu = (dynamicState && dynamicState.custom) || ZERO4;
          if (U.uCustom) gl.uniform4f(U.uCustom, cu[0], cu[1], cu[2], cu[3]);
     }

     function renderScene({ transparent = false } = {}) {
          frameSerial++;
          lastBoundBuf = null;
          const st = bloomCtrl.getState();
          const t = st.t;
          const bloom = st.bloom;
          const pulse = st.pulse;
          const motionVal = reducedMotion ? 0.08 : 1.0;
          const windMul = prefs.windStrength ?? 1.0;
          const track = cfg.trackMouse || 0;
          const ay = Math.sin(t * 0.23) * 0.10 * motionVal * windMul + camCtrl.mouse.x * (0.22 + track) + camCtrl.orbit.yaw;
          const ax = Math.sin(t * 0.17 + 1) * 0.04 * motionVal * windMul + camCtrl.mouse.y * (0.12 + track * 0.6) + camCtrl.orbit.pitch;
          const R = rotationMatrixInto(ay, ax, rotMat);
          const asp = cv.width / Math.max(1, cv.height);
          const qSpec = perfMgr.getSpec();
          const fVal = Math.min(6 / 2.0, 6 * asp / (asp < 0.85 ? 1.32 : 1.8)) * (cfg.fovScale || 1.0);
          const psVal = Math.max(2.1 * DPR, Math.min(cv.height, cv.width * 1.45) / 900 * 2.6) * (1.0 + (1.0 - qSpec.ptsScale) * 0.35);
          const hairVal = 1.0 + 0.45 * motionVal * windMul * Math.sin(t * 0.55);

          const theme = THEMES[themeIdx];
          const inkVal = transparent ? 0.0 : theme.ink;
          const lodMin = SPECIES_LOD_MINIMUMS[cfg.slug] || SPECIES_LOD_MINIMUMS.default;
          const zFactor = zoomDistanceFactor(currentZoom, qSpec.ptsScale);
          const activePtsN = computePrefixCount(B.pts.n, qSpec.ptsScale, lodMin.pts, { zoomLod: zFactor });
          const activeConnN = computePrefixCount(B.conn.n, qSpec.lineScale, lodMin.conn, { isLines: true, zoomLod: zFactor });
          const activeHairN = computePrefixCount(B.hair.n, qSpec.lineScale, lodMin.hair, { isLines: true, zoomLod: zFactor });
          const activePollenN = computePrefixCount(B.pollen.n, qSpec.ptsScale, lodMin.pollen, { zoomLod: zFactor });
          const atmoRatio = Math.min(1.0, qSpec.atmoScale * (prefs.atmoDensity ?? 1.0));
          const activeRainN = computePrefixCount(atmoBufs.rain.n, atmoRatio, 40, { isLines: true });
          const activeFireN = computePrefixCount(atmoBufs.fire.n, atmoRatio, 30);

          let drawCalls = 0;
          let submittedVerts = 0;
          let pointsVerts = 0;
          let lineVerts = 0;

          gl.depthMask(true);
          gl.colorMask(true, true, true, true);
          if (transparent) {
               gl.clearColor(0, 0, 0, 0);
          } else {
               gl.clearColor(theme.bg[0], theme.bg[1], theme.bg[2], 1.0);
          }
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          if (!transparent) gl.colorMask(true, true, true, false);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);

          gl.useProgram(progPts.p);
          setUniforms(progPts, R, asp, fVal, psVal, hairVal, inkVal, motionVal, t, bloom, currentZoom, pulse);
          gl.disable(gl.BLEND);
          gl.depthMask(true);
          gl.uniform1f(progPts.U.uAlpha, 1.0);
          gl.uniform1f(progPts.U.uBias, 0.0);
          if (activePtsN > 0) {
               bind(B.pts, progPts.loc);
               gl.drawArrays(gl.POINTS, 0, activePtsN);
               drawCalls++;
               submittedVerts += activePtsN;
               pointsVerts += activePtsN;
          }

          gl.useProgram(progLine.p);
          setUniforms(progLine, R, asp, fVal, psVal, hairVal, inkVal, motionVal, t, bloom, currentZoom, pulse);
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          if (activeConnN > 0) {
               const baseConn = cfg.connAlpha !== undefined ? cfg.connAlpha : (0.07 + 0.14 * smooth(0.15, 0.9, bloom));
               gl.uniform1f(progLine.U.uAlpha, inkVal > 0.5 ? baseConn * 1.15 : baseConn);
               gl.uniform1f(progLine.U.uBias, 0.0);
               bind(B.conn, progLine.loc);
               gl.drawArrays(gl.LINES, 0, activeConnN);
               drawCalls++;
               submittedVerts += activeConnN;
               lineVerts += activeConnN;
          }
          if (activeHairN > 0) {
               gl.uniform1f(progLine.U.uAlpha, cfg.hairAlpha !== undefined ? cfg.hairAlpha : 0.72);
               gl.uniform1f(progLine.U.uBias, 0.004);
               bind(B.hair, progLine.loc);
               gl.drawArrays(gl.LINES, 0, activeHairN);
               drawCalls++;
               submittedVerts += activeHairN;
               lineVerts += activeHairN;
          }
          if (B.extra && B.extra.n > 0) {
               const exA = typeof cfg.extraAlpha === 'function' ? cfg.extraAlpha(bloom, dynamicState) : (cfg.extraAlpha !== undefined ? cfg.extraAlpha : 0.85);
               if (exA > 0.004) {
                    gl.uniform1f(progLine.U.uAlpha, exA);
                    gl.uniform1f(progLine.U.uBias, 0.005);
                    bind(B.extra, progLine.loc);
                    gl.drawArrays(cfg.extraMode === 'POINTS' ? gl.POINTS : gl.LINES, 0, B.extra.n);
                    drawCalls++;
                    submittedVerts += B.extra.n;
                    if (cfg.extraMode === 'POINTS') pointsVerts += B.extra.n;
                    else lineVerts += B.extra.n;
               }
          }
          if (atmoIdx === 2 && !reducedMotion && activeRainN > 0) {
               gl.uniform1f(progLine.U.uAlpha, inkVal > 0.5 ? 0.34 : 0.28);
               gl.uniform1f(progLine.U.uBias, 0.006);
               bind(atmoBufs.rain, progLine.loc);
               gl.drawArrays(gl.LINES, 0, activeRainN);
               drawCalls++;
               submittedVerts += activeRainN;
               lineVerts += activeRainN;
          }

          gl.useProgram(progPts.p);
          gl.blendFuncSeparate(gl.SRC_ALPHA, inkVal > 0.5 ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          if (activePollenN > 0) {
               gl.uniform1f(progPts.U.uAlpha, inkVal > 0.5 ? 0.72 : 0.85);
               gl.uniform1f(progPts.U.uBias, 0.006);
               bind(B.pollen, progPts.loc);
               gl.drawArrays(gl.POINTS, 0, activePollenN);
               drawCalls++;
               submittedVerts += activePollenN;
               pointsVerts += activePollenN;
          }
          if (atmoIdx === 1 && activeFireN > 0) {
               gl.uniform1f(progPts.U.uAlpha, 0.92);
               gl.uniform1f(progPts.U.uBias, 0.008);
               bind(atmoBufs.fire, progPts.loc);
               gl.drawArrays(gl.POINTS, 0, activeFireN);
               drawCalls++;
               submittedVerts += activeFireN;
               pointsVerts += activeFireN;
          }
          gl.colorMask(true, true, true, true);
          return { drawCalls, submittedVerts, pointsVerts, lineVerts };
     }

     let lastFrameStats = { drawCalls: 0, submittedVerts: 0, pointsVerts: 0, lineVerts: 0 };

     function buildDiagnosticsSnapshot() {
          const emptyBuf = { pts: { n: 0 }, hair: { n: 0 }, conn: { n: 0 }, pollen: { n: 0 }, extra: null };
          const m = perfMgr.formatHUD(B || emptyBuf, cv.width, cv.height, DPR, lastFrameStats.submittedVerts);
          const atmoVerts = atmoBufs ? atmoBufs.fire.n + atmoBufs.rain.n : 0;
          const gpuBufferBytes = (m.totalVerts + atmoVerts) * STRIDE_FLOATS * 4;
          const activeBuffers = (B ? 4 + (B.extra ? 1 : 0) : 0) + (atmoBufs ? 2 : 0);
          const activePrograms = (progPts ? 1 : 0) + (progLine ? 1 : 0);
          const mem = typeof performance !== 'undefined' && performance.memory ? performance.memory : null;
          return {
               ...m,
               species: cfg.slug || 'scene',
               renderer: gpuRenderer,
               qualityMode: prefs.quality,
               activeTier: perfMgr.getActiveTier(),
               fpsCap: prefs.fpsCap ?? 60,
               batterySaver: Boolean(prefs.batterySaver),
               pointsVerts: lastFrameStats.pointsVerts,
               lineVerts: lastFrameStats.lineVerts,
               drawCalls: lastFrameStats.drawCalls,
               gpuBufferBytes,
               activeBuffers,
               activePrograms,
               schedulerState: scheduler ? scheduler.getStateLabel() : 'none',
               jsHeapUsedMB: mem ? Number((mem.usedJSHeapSize / 1048576).toFixed(1)) : null,
               jsHeapLimitMB: mem ? Number((mem.jsHeapSizeLimit / 1048576).toFixed(0)) : null,
               gpuTimerStatus
          };
     }

     function updatePerfHUD() {
          const d = buildDiagnosticsSnapshot();
          const qualLabel = d.qualityMode === 'auto' ? `Auto (${d.spec.label})` : d.spec.label;
          const capLabel = d.fpsCap === 0 ? 'Native' : String(d.fpsCap);
          const mb = (d.gpuBufferBytes / 1048576).toFixed(2);
          const heapStr = d.jsHeapUsedMB !== null ? `${d.jsHeapUsedMB} / ${d.jsHeapLimitMB} MB` : 'Unavailable';
          ui.perfStatsBody.textContent =
               `Renderer: ${d.renderer}\n` +
               `[Measured] FPS: ${d.currentFps.toFixed(1)} (avg ${d.avgFps.toFixed(1)}) · med ${d.medianMs.toFixed(1)} ms · p95 ${d.p95Ms.toFixed(1)} ms\n` +
               `[Measured] Quality: ${qualLabel} · Cap: ${capLabel} · Battery: ${d.batterySaver ? 'On' : 'Off'} · ${d.schedulerState}\n` +
               `[Measured] Res: ${d.canvasW}×${d.canvasH} @${d.dpr.toFixed(2)}x · Draws: ${d.drawCalls}\n` +
               `[Measured] Verts: ${d.activeVerts.toLocaleString()} / ${d.totalVerts.toLocaleString()} (pts ${d.pointsVerts.toLocaleString()} · lines ${d.lineVerts.toLocaleString()})\n` +
               `[Measured] GPU Buffers: ${d.activeBuffers} (${mb} MB) · Programs: ${d.activePrograms}\n` +
               `[Estimated] JS Heap: ${heapStr}\n` +
               `[Unavailable] GPU Timer: ${d.gpuTimerStatus}`;
     }

     function runFrame(dt, now) {
          if (contextLost || document.hidden || canvasOffscreen) return;

          const { t, bloom } = bloomCtrl.step(dt * (prefs.bloomSpeed ?? 1.0));
          const st = bloomCtrl.getState();
          const { zoom, windSpeed } = camCtrl.step(dt);
          currentZoom = zoom;
          sound.updateWind(windSpeed * (prefs.windStrength ?? 1.0));

          if (!st.scrubbing) ui.bloomRange.value = Math.round(bloom * 1000);
          ui.stageLabel.textContent = `${Math.round(bloom * 100)}%`;
          ui.statusText.textContent = cfg.statusFor
               ? cfg.statusFor(bloom, currentPalette, dynamicState)
               : (bloom < 0.05 ? `${currentPalette.name} · Bud`
                    : bloom < 0.45 ? `${currentPalette.name} · Unfurling`
                         : bloom < 0.98 ? `${currentPalette.name} · Blooming`
                              : `${currentPalette.name} · Full Bloom`);

          if (cfg.onFrame) {
               const motionVal = reducedMotion ? 0.08 : 1.0;
               const windMul = prefs.windStrength ?? 1.0;
               const track = cfg.trackMouse || 0;
               const ay = Math.sin(t * 0.23) * 0.10 * motionVal * windMul + camCtrl.mouse.x * (0.22 + track) + camCtrl.orbit.yaw;
               const ax = Math.sin(t * 0.17 + 1) * 0.04 * motionVal * windMul + camCtrl.mouse.y * (0.12 + track * 0.6) + camCtrl.orbit.pitch;
               const R = rotationMatrixInto(ay, ax, rotMat);
               const asp = cv.width / Math.max(1, cv.height);
               const fVal = Math.min(6 / 2.0, 6 * asp / (asp < 0.85 ? 1.32 : 1.8)) * (cfg.fovScale || 1.0);
               cfg.onFrame({ dt, t, bloom, R, asp, fVal, zoom: currentZoom, yOff, mouse: camCtrl.mouse, state: dynamicState, B, gl, sound });
          }

          lastFrameStats = renderScene({ transparent: false });

          const winDone = perfMgr.recordFrame(now, { paused: st.paused, hidden: document.hidden });
          if (winDone && prefs.perfOpen && B) {
               updatePerfHUD();
          }
     }

     scheduler = createRenderScheduler({
          onFrame: runFrame,
          getFpsCap: () => perfMgr.getTargetFps(),
          getActivityState: () => {
               const st = bloomCtrl.getState();
               return {
                    hidden: document.hidden || contextLost,
                    offscreen: canvasOffscreen,
                    paused: st.paused,
                    bloom: st.bloom,
                    speedIdx: st.speedIdx,
                    pulse: st.pulse,
                    cameraSettled: camCtrl.isSettled(),
                    windStrength: prefs.windStrength ?? 1.0,
                    atmoIdx,
                    reducedMotion,
                    recording: Boolean(activeRec),
                    customActive: Boolean(cfg.hasActiveMotion && cfg.hasActiveMotion(dynamicState))
               };
          }
     });

     function setCustomViewportSize(width, height) {
          customViewport = { width, height };
          resize();
     }

     function renderForExport({ width, height, transparent = false }) {
          customViewport = { width, height };
          resize();
          renderScene({ transparent });
          gl.finish();
     }

     function restoreCanvasSize() {
          customViewport = null;
          resize();
          if (!contextLost) renderScene({ transparent: false });
     }

     function getMaxRenderSize() {
          if (!gl) return 2048;
          const tx = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
          const rb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096;
          const vd = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096, 4096];
          return Math.max(512, Math.min(4096, tx, rb, vd[0], vd[1]));
     }

     const engineApi = {
          destroy, bloomCtrl, camCtrl, perfMgr, sound, ui, triggerBloom, setAtmo, setTheme, setQuality,
          setFpsCap, toggleBatterySaver, buildDiagnosticsSnapshot,
          rebuildBuffers, setCustomViewportSize, renderForExport, restoreCanvasSize, getMaxRenderSize,
          getQualityMode: () => prefs.quality,
          getCanvas: () => cv,
          getSchedulerState: () => (scheduler ? scheduler.getStateLabel() : 'none'),
          requestDirtyFrame: () => { if (scheduler) scheduler.requestDirtyFrame(); }
     };

     ui.exportPngBtn.addEventListener('click', async () => {
          ui.exportPngBtn.disabled = true;
          ui.exportStatus.textContent = 'Rendering high-resolution PNG...';
          try {
               const res = await exportPngSnapshot({
                    engine: engineApi,
                    presetId: ui.eResSelect.value,
                    transparent: exportMode === 'transparent',
                    greetingCard: exportMode === 'card',
                    cardTitle: cfg.title,
                    cardSub: cfg.latin || '',
                    cardMessage: ui.eCardInput.value.trim(),
                    filenameBase: `${cfg.slug}-${currentPalette.name}`
               });
               ui.exportStatus.textContent = `Saved ${res.w}×${res.h} PNG.`;
               notify(`Exported ${res.w}×${res.h} PNG`);
          } catch (err) {
               ui.exportStatus.textContent = (err && err.message) || 'PNG export failed on this device resolution.';
               notify('Export size unsupported');
          } finally {
               ui.exportPngBtn.disabled = false;
          }
     });

     ui.recordWebmBtn.addEventListener('click', () => {
          if (activeRec) {
               activeRec.cancel();
               activeRec = null;
               ui.recordWebmBtn.textContent = 'Record WebM (6.5s)';
               ui.exportStatus.textContent = 'Recording stopped early.';
               return;
          }
          ui.recordWebmBtn.textContent = 'Stop Recording';
          activeRec = startWebmRecording({
               engine: engineApi,
               durationMs: 6500,
               filenameBase: `${cfg.slug}-${currentPalette.name}`,
               onProgress: pct => {
                    ui.exportStatus.textContent = `Recording WebM loop... ${pct}%`;
               },
               onComplete: info => {
                    activeRec = null;
                    if (scheduler) scheduler.requestDirtyFrame();
                    ui.recordWebmBtn.textContent = 'Record WebM (6.5s)';
                    ui.exportStatus.textContent = `Saved WebM (${info.w}×${info.h}).`;
                    notify(`Exported ${info.w}×${info.h} WebM`);
               },
               onError: err => {
                    activeRec = null;
                    if (scheduler) scheduler.requestDirtyFrame();
                    ui.recordWebmBtn.textContent = 'Record WebM (6.5s)';
                    ui.exportStatus.textContent = err.message || 'WebM recording unavailable.';
                    notify('WebM recording unavailable');
               }
          });
          if (scheduler) scheduler.requestDirtyFrame();
     });

     scheduler.start();
     if (prefs.perfOpen && B) updatePerfHUD();
     return engineApi;
}
