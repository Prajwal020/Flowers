/**
 * @fileoverview Core WebGL rendering orchestrator and unified public botanical engine API.
 */

import { TAU, STRIDE_FLOATS, LIGHT, resetSeed, hashSeed, createRng, rand, rnd, clamp, smooth, mix3, norm, cross, makeBufBuilder } from '../math/prng.js';
import { frame, petalSurface, addStemCurve } from '../geometry/primitives.js';
import { sortBufferBySeed, computePrefixCount, zoomDistanceFactor } from '../geometry/lod.js';
import { SPECIES_LOD_MINIMUMS } from '../species/registry.js';
import { addGossamerWeb, buildAtmosphere } from '../particles/atmosphere.js';
import { loadPrefs, savePrefs, toggleFavoriteSpecies } from '../storage/prefs.js';
import { hasCorruptStorage, scanAllLocalStorageHealth } from '../storage/recovery.js';
import { QUALITY_PRESETS, createPerformanceManager } from '../performance/manager.js';
import { createSoundEngine } from '../audio/engine.js';
import { BASE_VS, FS_PTS, FS_LINE, createShaderProgram } from '../webgl/shaders.js';
import { createResourceTracker, createBoundedSceneCache } from '../webgl/resources.js';
import { createBloomController } from './bloomController.js';
import { createRenderScheduler, DEFAULT_IDLE_LOW_POWER_MS } from './scheduler.js';
import { createCameraController, rotationMatrixInto } from '../camera/controller.js';
import { buildHUD, renderWebGLFallback } from '../ui/hud.js';
import { createFocusTrap } from '../ui/focusTrap.js';
import { wireSettingsAndExportControls } from '../ui/settingsWiring.js';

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
     const resources = createResourceTracker();
     const sceneCache = createBoundedSceneCache(2);
     function notify(msg, announce = true) {
          ui.toast.textContent = msg;
          ui.toast.classList.add('visible');
          resources.clearTrackedTimeout(toastTimer);
          toastTimer = resources.scheduleTimeout(() => ui.toast.classList.remove('visible'), 2200);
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
          resources.clearTrackedTimeout(resizeTimer);
          resizeTimer = resources.scheduleTimeout(() => {
               resize();
               if (scheduler) scheduler.requestDirtyFrame();
          }, 60);
     };
     perfMgr = createPerformanceManager(prefs, { onTierChange: resize });
     addEventListener('resize', onWindowResize, sigOpt);
     resize();

     function uploadRawBuf(typedData, count, usage = gl.STATIC_DRAW, builderRef = null) {
          const b = resources.createBuffer(gl, typedData, usage);
          return builderRef ? { b, n: count, builder: builderRef } : { b, n: count };
     }

     function uploadBuf(builder, usage = gl.STATIC_DRAW, keepBuilder = false) {
          return uploadRawBuf(builder.data(), builder.count(), usage, keepBuilder ? builder : null);
     }

     function deleteSceneBuffers() {
          if (!B) return;
          resources.deleteBuffer(gl, B.pts.b, { contextLost });
          resources.deleteBuffer(gl, B.hair.b, { contextLost });
          resources.deleteBuffer(gl, B.conn.b, { contextLost });
          resources.deleteBuffer(gl, B.pollen.b, { contextLost });
          if (B.extra) resources.deleteBuffer(gl, B.extra.b, { contextLost });
          B = null;
     }

     function rebuildBuffers(nextCfgOrOverride) {
          const isOverride = Boolean(nextCfgOrOverride && typeof nextCfgOrOverride === 'object');
          if (isOverride) {
               Object.assign(cfg, nextCfgOrOverride);
               sceneCache.invalidatePrefix(`${cfg.slug}:`);
          }
          deleteSceneBuffers();
          const palKey = currentPalette ? currentPalette.name : 'default';
          const cacheAllowed = palKeys.length > 1 && !['bouquet', 'garden', 'custom-flower', 'ambient'].includes(cfg.slug);
          const cacheKey = `${cfg.slug || 'scene'}:${palKey}`;
          const cached = (!isOverride && !cfg.onReset && cacheAllowed) ? sceneCache.get(cacheKey) : null;
          if (cached) {
               B = {
                    pts: uploadRawBuf(cached.ptsData, cached.ptsN),
                    hair: uploadRawBuf(cached.hairData, cached.hairN),
                    conn: uploadRawBuf(cached.connData, cached.connN),
                    pollen: uploadRawBuf(cached.pollenData, cached.pollenN),
                    extra: null
               };
               dynamicState = null;
               if (scheduler) scheduler.requestDirtyFrame();
               return;
          }

          resetSeed(cfg.seed || hashSeed(`${cfg.slug}:${palKey}`));
          const built = cfg.buildScene(currentPalette);
          sortBufferBySeed(built.PTS);
          sortBufferBySeed(built.HAIR, { isLines: true });
          sortBufferBySeed(built.CONN, { isLines: true });
          sortBufferBySeed(built.POLLEN);

          if (!isOverride && !cfg.onReset && cacheAllowed && !built.EXTRA && !built.state) {
               const dPts = built.PTS.data(), dHair = built.HAIR.data();
               const dConn = built.CONN.data(), dPol = built.POLLEN.data();
               const cacheBytes = dPts.byteLength + dHair.byteLength + dConn.byteLength + dPol.byteLength;
               if (cacheBytes <= sceneCache.maxBytes) {
                    // Use trimmed exact copies so oversized power-of-2 builder buffers are reclaimed immediately
                    sceneCache.set(cacheKey, {
                         ptsData: dPts.slice(), ptsN: built.PTS.count(),
                         hairData: dHair.slice(), hairN: built.HAIR.count(),
                         connData: dConn.slice(), connN: built.CONN.count(),
                         pollenData: dPol.slice(), pollenN: built.POLLEN.count()
                    }, cacheBytes);
               }
          }

          B = {
               pts: uploadBuf(built.PTS),
               hair: uploadBuf(built.HAIR),
               conn: uploadBuf(built.CONN),
               pollen: uploadBuf(built.POLLEN),
               extra: built.EXTRA ? uploadBuf(built.EXTRA, gl.DYNAMIC_DRAW, true) : null
          };
          dynamicState = built.state || null;
          if (scheduler) scheduler.requestDirtyFrame();
     }

     let lastBoundBuf = null;
     function initGPU() {
          progPts = createShaderProgram(gl, vsSource, FS_PTS);
          progLine = createShaderProgram(gl, vsSource, FS_LINE);
          resources.trackProgram(progPts.p);
          resources.trackProgram(progLine.p);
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
          resources.clearTrackedTimeout(idleTimer);
          idleTimer = resources.scheduleTimeout(() => ui.dock.classList.remove('active'), 3800);
          if (scheduler) scheduler.noteActivity();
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
          if (scheduler) scheduler.noteActivity();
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
          if (scheduler) scheduler.noteActivity();
          if (prefs.perfOpen) updatePerfHUD();
          notify(`Frame cap: ${prefs.fpsCap === 0 ? 'Native' : prefs.fpsCap + ' FPS'}`);
     }

     function toggleBatterySaver() {
          prefs.batterySaver = !prefs.batterySaver;
          savePrefs(prefs);
          resize();
          syncCapAndBatteryUI();
          if (scheduler) scheduler.noteActivity();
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

     let infoTrap = null, settingsTrap = null, exportTrap = null;

     const toggleInfo = (force, { restoreFocus = true } = {}) => {
          const open = force !== undefined ? force : !ui.infoPanel.classList.contains('open');
          if (open) {
               if (ui.settingsPanel.classList.contains('open')) toggleSettings(false, { restoreFocus: false });
               if (ui.exportPanel.classList.contains('open')) toggleExport(false, { restoreFocus: false });
          }
          ui.infoPanel.classList.toggle('open', open);
          ui.infoBtn.setAttribute('aria-expanded', String(open));
          ui.infoBtn.classList.toggle('on', open);
          if (infoTrap) {
               if (open) infoTrap.activate(ui.infoBtn);
               else infoTrap.deactivate({ restore: restoreFocus });
          }
     };

     const toggleSettings = (force, { restoreFocus = true } = {}) => {
          const open = force !== undefined ? force : !ui.settingsPanel.classList.contains('open');
          if (open) {
               if (ui.infoPanel.classList.contains('open')) toggleInfo(false, { restoreFocus: false });
               if (ui.exportPanel.classList.contains('open')) toggleExport(false, { restoreFocus: false });
          }
          ui.settingsPanel.classList.toggle('open', open);
          ui.settingsBtn.setAttribute('aria-expanded', String(open));
          ui.settingsBtn.classList.toggle('on', open);
          if (settingsTrap) {
               if (open) settingsTrap.activate(ui.settingsBtn);
               else settingsTrap.deactivate({ restore: restoreFocus });
          }
     };

     const toggleExport = (force, { restoreFocus = true } = {}) => {
          const open = force !== undefined ? force : !ui.exportPanel.classList.contains('open');
          if (open) {
               if (ui.infoPanel.classList.contains('open')) toggleInfo(false, { restoreFocus: false });
               if (ui.settingsPanel.classList.contains('open')) toggleSettings(false, { restoreFocus: false });
          }
          ui.exportPanel.classList.toggle('open', open);
          ui.exportBtn.setAttribute('aria-expanded', String(open));
          ui.exportBtn.classList.toggle('on', open);
          if (exportTrap) {
               if (open) exportTrap.activate(ui.exportBtn);
               else exportTrap.deactivate({ restore: restoreFocus });
          }
     };

     infoTrap = createFocusTrap(ui.infoPanel, { initialFocusEl: ui.closeInfoBtn, onEscape: () => toggleInfo(false) });
     settingsTrap = createFocusTrap(ui.settingsPanel, { initialFocusEl: ui.closeSetBtn, onEscape: () => toggleSettings(false) });
     exportTrap = createFocusTrap(ui.exportPanel, { initialFocusEl: ui.closeExportBtn, onEscape: () => toggleExport(false) });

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
          if (scheduler) scheduler.noteActivity();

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
          else if (e.key === '1' || e.key === '2' || e.key === '3') {
               const k = e.key === '1' ? 'front' : (e.key === '2' ? 'oblique' : 'detail');
               if (reducedMotion) notify('Camera presets disabled under reduced motion');
               else {
                    camCtrl.applyPreset(k);
                    if (ui.camBtns) Object.keys(ui.camBtns).forEach(b => ui.camBtns[b].classList.toggle('active', b === k));
                    notify(`View: ${k === 'front' ? 'Front' : k === 'oblique' ? 'Side' : 'Detail'}`);
               }
          }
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
          B = null;
          atmoBufs = null;
          progPts = null;
          progLine = null;
          resources.resetGpuHandles();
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
          canvasObserver = resources.trackObserver(new IntersectionObserver(entries => {
               const ent = entries[0];
               if (!ent) return;
               canvasOffscreen = !ent.isIntersecting;
               if (canvasOffscreen) {
                    if (scheduler) scheduler.suspend();
               } else if (!document.hidden && !contextLost) {
                    perfMgr.resetWindow();
                    if (scheduler) scheduler.resume();
               }
          }, { threshold: 0.01 }));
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
          if (infoTrap) infoTrap.deactivate({ restore: false });
          if (settingsTrap) settingsTrap.deactivate({ restore: false });
          if (exportTrap) exportTrap.deactivate({ restore: false });
          if (activeRec) {
               try { activeRec.cancel(); } catch (_) {}
               activeRec = null;
          }
          if (scheduler) scheduler.dispose();
          canvasObserver = null;
          sound.dispose();
          sceneCache.clear();
          resources.disposeAll(gl, { contextLost });
          B = null;
          atmoBufs = null;
          progPts = null;
          progLine = null;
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
          const psVal = Math.max(2.35 * DPR, Math.min(cv.height, cv.width * 1.45) / 860 * 2.85) * (1.0 + (1.0 - qSpec.ptsScale) * 0.58);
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
          const resStats = resources.getStats();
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
               gpuBufferBytes: resStats.totalBufferBytes,
               activeBuffers: resStats.activeBuffers,
               activePrograms: resStats.activePrograms,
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

     function runFrame(dt, now, meta = {}) {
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

          const winDone = perfMgr.recordFrame(now, { paused: st.paused, hidden: document.hidden, idle: Boolean(meta && meta.lowPower) });
          if ((winDone || (meta && meta.modeChanged)) && prefs.perfOpen && B) {
               updatePerfHUD();
          }
     }

     const rawIdleMs = Number(initParams.get('idleMs'));
     const idleLowPowerMs = Number.isFinite(rawIdleMs) && rawIdleMs >= 50 && rawIdleMs <= 60000
          ? rawIdleMs
          : DEFAULT_IDLE_LOW_POWER_MS;

     scheduler = createRenderScheduler({
          onFrame: runFrame,
          getFpsCap: () => perfMgr.getTargetFps(),
          idleLowPowerMs,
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

     function exportGeometryData() {
          const pal = currentPalette || paletteList[0];
          const palKey = (pal && (pal.key || pal.name)) || 'default';
          resetSeed(cfg.seed || hashSeed(`${cfg.slug}:${palKey}`));
          return cfg.buildScene(pal);
     }

     const engineApi = {
          destroy, bloomCtrl, camCtrl, perfMgr, sound, ui, triggerBloom, setAtmo, setTheme, setQuality,
          setFpsCap, toggleBatterySaver, buildDiagnosticsSnapshot,
          rebuildBuffers, setCustomViewportSize, renderForExport, restoreCanvasSize, getMaxRenderSize,
          exportGeometryData,
          getResourceStats: () => ({ ...resources.getStats(), cache: sceneCache.stats() }),
          getQualityMode: () => prefs.quality,
          getCanvas: () => cv,
          getSchedulerState: () => (scheduler ? scheduler.getStateLabel() : 'none'),
          getSchedulerMode: () => (scheduler ? scheduler.getMode() : 'none'),
          noteActivity: () => { if (scheduler) scheduler.noteActivity(); },
          requestDirtyFrame: () => { if (scheduler) scheduler.requestDirtyFrame(); }
     };

     wireSettingsAndExportControls({
          cfg,
          ui,
          prefs,
          sound,
          resources,
          engineApi,
          getAtmoIdx: () => atmoIdx,
          getCurrentPalette: () => currentPalette,
          getScheduler: () => scheduler,
          getActiveRec: () => activeRec,
          setActiveRec: v => { activeRec = v; },
          setQuality,
          setFpsCap,
          toggleBatterySaver,
          syncCapAndBatteryUI,
          togglePerfOverlay,
          toggleFullscreen,
          toggleSettings,
          toggleInfo,
          toggleExport,
          buildDiagnosticsSnapshot,
          camCtrl,
          isReducedMotion: () => reducedMotion,
          resize,
          notify
     });

     scheduler.start();
     if (prefs.perfOpen && B) updatePerfHUD();
     if (scanAllLocalStorageHealth() || hasCorruptStorage()) {
          if (ui.recoverRawBtn) ui.recoverRawBtn.hidden = false;
          notify('Corrupted local data preserved — download Raw Recovery in Settings');
     }
     return engineApi;
}
