/**
 * @fileoverview Core botanical scene lifecycle orchestrator and unified public engine API.
 */

import { TAU, STRIDE_FLOATS, LIGHT, resetSeed, hashSeed, createRng, rand, rnd, clamp, smooth, mix3, norm, cross, makeBufBuilder } from '../math/prng.js';
import { frame, petalSurface, addStemCurve } from '../geometry/primitives.js';
import { addGossamerWeb } from '../particles/atmosphere.js';
import { loadPrefs, savePrefs, toggleFavoriteSpecies } from '../storage/prefs.js';
import { hasCorruptStorage, scanAllLocalStorageHealth } from '../storage/recovery.js';
import { QUALITY_PRESETS, createPerformanceManager, formatPerfHudText } from '../performance/manager.js';
import { createSoundEngine } from '../audio/engine.js';
import { createResourceTracker } from '../webgl/resources.js';
import { createWebGLRenderer, THEMES } from '../webgl/renderer.js';
import { createBloomController } from './bloomController.js';
import { createRenderScheduler, DEFAULT_IDLE_LOW_POWER_MS } from './scheduler.js';
import { createCameraController } from '../camera/controller.js';
import { buildHUD, renderWebGLFallback } from '../ui/hud.js';
import { createFocusTrap } from '../ui/focusTrap.js';
import { wireSettingsAndExportControls } from '../ui/settingsWiring.js';

export { TAU, STRIDE_FLOATS, LIGHT, resetSeed, hashSeed, createRng, rand, rnd, clamp, smooth, mix3, norm, cross, makeBufBuilder, frame, petalSurface, addStemCurve, addGossamerWeb };

const ATMOS = ['Still', 'Fireflies', 'Rain'];

/**
 * Initializes the interactive 3D WebGL scene, HUD, audio, performance scaler, and lifecycle handlers.
 */
export function initFlower(cfg) {
     const cv = document.getElementById('gl');
     const initParams = new URLSearchParams(location.search);
     const isEmbed = initParams.get('embed') === '1';
     if (isEmbed) document.body.classList.add('embed-mode');

     const showFallback = () => {
          const extra = (typeof cfg.fallbackContext === 'function' ? cfg.fallbackContext() : cfg.fallbackContext) || {};
          const fb = renderWebGLFallback({
               slug: cfg.slug,
               title: cfg.title,
               latin: cfg.latin,
               isEmbed,
               ...extra
          });
          if (isEmbed && window.parent && window.parent !== window) {
               try {
                    window.parent.postMessage({ type: 'nh:webgl-fallback', slug: cfg.slug }, location.origin);
               } catch (_) {}
          }
          return fb;
     };

     let gl = null;
     if (cv) {
          cv.tabIndex = 0;
          cv.setAttribute('role', 'img');
          cv.setAttribute('aria-label', `${cfg.title} interactive 3D WebGL bloom canvas`);
          try {
               const glOpts = { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false };
               gl = cv.getContext('webgl', glOpts)
                    || cv.getContext('experimental-webgl', glOpts);
          } catch (_) { gl = null; }
     }

     if (!cv || !gl || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
          showFallback();
          return null;
     }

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
     function notify(msg, announce = true) {
          ui.toast.textContent = msg;
          ui.toast.classList.add('visible');
          resources.clearTrackedTimeout(toastTimer);
          toastTimer = resources.scheduleTimeout(() => ui.toast.classList.remove('visible'), 2200);
          if (announce) ui.announcer.textContent = msg;
     }

     let themeIdx = 0, atmoIdx = 0, canvasOffscreen = false;
     let scheduler = null, canvasObserver = null, activeRec = null;

     let renderer = null;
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

     try {
          renderer = createWebGLRenderer({ gl, cv, cfg, resources, palCount: palKeys.length });
          perfMgr = createPerformanceManager(prefs, { onTierChange: resize });
          addEventListener('resize', onWindowResize, sigOpt);
          resize();
          renderer.initGPU(currentPalette);
     } catch (err) {
          console.warn('WebGL renderer initialization failed:', err);
          if (ac) ac.abort();
          if (renderer) renderer.dispose();
          resources.disposeAll(gl);
          ui.hud.remove();
          showFallback();
          return null;
     }

     const { gpuRenderer, gpuVendor, gpuTimerStatus } = renderer.getRendererInfo();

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
          onLoopReset: () => { if (cfg.onReset) cfg.onReset(renderer.getDynamicState(), renderer.getBuffers(), gl); }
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
          if (cfg.onReset) cfg.onReset(renderer.getDynamicState(), renderer.getBuffers(), gl);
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
                    bloom: st.bloom, state: renderer.getDynamicState(), B: renderer.getBuffers(), gl, sound, notify,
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

     const createModalToggler = (panel, btn, trapGetter, closeOthers) => (force, { restoreFocus = true } = {}) => {
          const open = force !== undefined ? force : !panel.classList.contains('open');
          if (open) closeOthers();
          panel.classList.toggle('open', open);
          btn.setAttribute('aria-expanded', String(open));
          btn.classList.toggle('on', open);
          const trap = trapGetter();
          if (trap) {
               if (open) trap.activate(btn);
               else trap.deactivate({ restore: restoreFocus });
          }
     };

     const toggleInfo = createModalToggler(ui.infoPanel, ui.infoBtn, () => infoTrap, () => {
          if (ui.settingsPanel.classList.contains('open')) toggleSettings(false, { restoreFocus: false });
          if (ui.exportPanel.classList.contains('open')) toggleExport(false, { restoreFocus: false });
     });
     const toggleSettings = createModalToggler(ui.settingsPanel, ui.settingsBtn, () => settingsTrap, () => {
          if (ui.infoPanel.classList.contains('open')) toggleInfo(false, { restoreFocus: false });
          if (ui.exportPanel.classList.contains('open')) toggleExport(false, { restoreFocus: false });
     });
     const toggleExport = createModalToggler(ui.exportPanel, ui.exportBtn, () => exportTrap, () => {
          if (ui.infoPanel.classList.contains('open')) toggleInfo(false, { restoreFocus: false });
          if (ui.settingsPanel.classList.contains('open')) toggleSettings(false, { restoreFocus: false });
     });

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
               renderer.rebuildBuffers(currentPalette);
               if (scheduler) scheduler.requestDirtyFrame();
               triggerBloom();
               notify(`Palette: ${currentPalette.name}`);
          });
     });

     const drawCurrentFrame = (transparent = false) => renderer.renderScene({
          transparent,
          bloomState: bloomCtrl.getState(),
          camCtrl,
          zoom: currentZoom,
          DPR,
          qSpec: perfMgr.getSpec(),
          prefs,
          themeIdx,
          atmoIdx,
          reducedMotion,
          morphDur,
          yOff
     });

     ui.snapBtn.addEventListener('click', () => {
          try {
               drawCurrentFrame(false);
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

     cv.addEventListener('webglcontextlost', e => {
          e.preventDefault();
          renderer.handleContextLost();
          if (scheduler) scheduler.suspend();
          notify('Graphics context paused—restoring...');
     }, sigOpt);

     cv.addEventListener('webglcontextrestored', () => {
          renderer.handleContextRestored(currentPalette);
          resize();
          perfMgr.resetWindow();
          if (scheduler) scheduler.resume();
          notify('Graphics context restored');
     }, sigOpt);

     document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
               if (scheduler) scheduler.suspend();
               sound.suspend();
          } else if (!renderer.isContextLost() && !canvasOffscreen) {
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
               } else if (!document.hidden && !renderer.isContextLost()) {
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
          renderer.dispose();
          if (ac) ac.abort();
     }
     addEventListener('pagehide', destroy);

     function buildDiagnosticsSnapshot() {
          const emptyBuf = { pts: { n: 0 }, hair: { n: 0 }, conn: { n: 0 }, pollen: { n: 0 }, extra: null };
          const stats = renderer.getLastFrameStats();
          const m = perfMgr.formatHUD(renderer.getBuffers() || emptyBuf, cv.width, cv.height, DPR, stats.submittedVerts);
          const resStats = resources.getStats();
          const mem = typeof performance !== 'undefined' && performance.memory ? performance.memory : null;
          return {
               ...m,
               species: cfg.slug || 'scene',
               renderer: gpuRenderer,
               gpuVendor,
               viewport: { width: W, height: H, canvasWidth: cv.width, canvasHeight: cv.height },
               rawDpr: typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1,
               userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
               qualityMode: prefs.quality,
               activeTier: perfMgr.getActiveTier(),
               fpsCap: prefs.fpsCap ?? 60,
               batterySaver: Boolean(prefs.batterySaver),
               pointsVerts: stats.pointsVerts,
               lineVerts: stats.lineVerts,
               drawCalls: stats.drawCalls,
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
          ui.perfStatsBody.textContent = formatPerfHudText(buildDiagnosticsSnapshot());
     }

     function runFrame(dt, now, meta = {}) {
          if (renderer.isContextLost() || document.hidden || canvasOffscreen) return;

          const { t, bloom } = bloomCtrl.step(dt * (prefs.bloomSpeed ?? 1.0));
          const st = bloomCtrl.getState();
          const { zoom, windSpeed } = camCtrl.step(dt);
          currentZoom = zoom;
          sound.updateWind(windSpeed * (prefs.windStrength ?? 1.0));

          if (!st.scrubbing) ui.bloomRange.value = Math.round(bloom * 1000);
          ui.stageLabel.textContent = `${Math.round(bloom * 100)}%`;
          ui.statusText.textContent = cfg.statusFor
               ? cfg.statusFor(bloom, currentPalette, renderer.getDynamicState())
               : (bloom < 0.05 ? `${currentPalette.name} · Bud`
                    : bloom < 0.45 ? `${currentPalette.name} · Unfurling`
                         : bloom < 0.98 ? `${currentPalette.name} · Blooming`
                              : `${currentPalette.name} · Full Bloom`);

          if (cfg.onFrame) {
               const { R, asp, fVal } = renderer.computeFrameTransform(t, camCtrl, reducedMotion, prefs.windStrength ?? 1.0);
               cfg.onFrame({ dt, t, bloom, R, asp, fVal, zoom: currentZoom, yOff, mouse: camCtrl.mouse, state: renderer.getDynamicState(), B: renderer.getBuffers(), gl, sound });
          }

          drawCurrentFrame(false);

          const winDone = perfMgr.recordFrame(now, { paused: st.paused, hidden: document.hidden, idle: Boolean(meta && meta.lowPower) });
          if ((winDone || (meta && meta.modeChanged)) && prefs.perfOpen && renderer.getBuffers()) {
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
                    hidden: document.hidden || renderer.isContextLost(),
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
                    customActive: Boolean(cfg.hasActiveMotion && cfg.hasActiveMotion(renderer.getDynamicState()))
               };
          }
     });

     const engineApi = {
          destroy, bloomCtrl, camCtrl, perfMgr, sound, ui, triggerBloom, setAtmo, setTheme, setQuality,
          setFpsCap, toggleBatterySaver, buildDiagnosticsSnapshot,
          rebuildBuffers(nextCfgOrOverride) {
               renderer.rebuildBuffers(currentPalette, nextCfgOrOverride);
               if (scheduler) scheduler.requestDirtyFrame();
          },
          setCustomViewportSize(width, height) { customViewport = { width, height }; resize(); },
          renderForExport({ width, height, transparent = false }) {
               customViewport = { width, height };
               resize();
               drawCurrentFrame(transparent);
               gl.finish();
          },
          restoreCanvasSize() {
               customViewport = null;
               resize();
               if (!renderer.isContextLost()) drawCurrentFrame(false);
          },
          getMaxRenderSize: () => renderer.getMaxRenderSize(),
          exportGeometryData() {
               const pal = currentPalette || cfg.palettes[palKeys[0]];
               const palKey = (pal && (pal.key || pal.name)) || 'default';
               resetSeed(cfg.seed || hashSeed(`${cfg.slug}:${palKey}`));
               return cfg.buildScene(pal);
          },
          getResourceStats: () => ({ ...resources.getStats(), cache: renderer.getCacheStats() }),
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
          sigOpt,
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
          triggerBloom,
          cycleAtmo,
          cycleTheme,
          cycleSpeed,
          setAtmo,
          setTheme,
          isReducedMotion: () => reducedMotion,
          resize,
          notify
     });

     scheduler.start();
     if (prefs.perfOpen && renderer.getBuffers()) updatePerfHUD();
     if (scanAllLocalStorageHealth() || hasCorruptStorage()) {
          if (ui.recoverRawBtn) ui.recoverRawBtn.hidden = false;
          notify('Corrupted local data preserved — download Raw Recovery in Settings');
     }
     return engineApi;
}
