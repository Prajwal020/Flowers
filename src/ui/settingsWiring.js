/**
 * @fileoverview Settings popover, diagnostics telemetry export, local backup/restore,
 * and PNG/WebM Export Studio control wiring extracted from flowerEngine.
 */

import { clamp } from '../math/prng.js';
import { ATMOS_PRESETS, loadPrefs, savePrefs } from '../storage/prefs.js';
import { exportAllUserData, importAllUserData, resetUserPreferences, deleteAllLocalData } from '../storage/collections.js';
import { exportCorruptedRawBundle, hasCorruptStorage } from '../storage/recovery.js';
import { generateBenchmarkReport, generateDeviceReport } from '../performance/manager.js';
import { exportPngSnapshot, getSupportedVideoMime, startWebmRecording } from '../export/mediaExporter.js';
import { buildBinaryPlyPointCloud } from '../export/plyExporter.js';

/**
 * Binds HUD controls for quality, FPS caps, battery saver, atmospheric sliders, diagnostics exports,
 * configuration backups, and PNG/WebM media exports while registering tracked timers/URLs in `resources`.
 */
export function wireSettingsAndExportControls({
     cfg,
     ui,
     prefs,
     sound,
     resources,
     engineApi,
     sigOpt,
     getAtmoIdx,
     getCurrentPalette,
     getScheduler,
     getActiveRec,
     setActiveRec,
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
     isReducedMotion,
     resize,
     notify
}) {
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
     if (ui.camBtns && camCtrl) {
          Object.keys(ui.camBtns).forEach(cKey => {
               ui.camBtns[cKey].addEventListener('click', () => {
                    if (isReducedMotion && isReducedMotion()) {
                         notify('Camera presets disabled under reduced motion');
                         return;
                    }
                    camCtrl.applyPreset(cKey);
                    Object.keys(ui.camBtns).forEach(k => ui.camBtns[k].classList.toggle('active', k === cKey));
                    const sched = getScheduler();
                    if (sched) sched.requestDirtyFrame();
                    notify(`View: ${ui.camBtns[cKey].textContent}`);
               });
          });
     }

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
               const sched = getScheduler();
               if (sched) sched.requestDirtyFrame();
               notify(`Preset: ${p.label}`);
          });
     });

     ui.perfToggleBtn.addEventListener('click', togglePerfOverlay);

     const triggerTrackedDownload = (blob, filename) => {
          const url = resources.createObjectUrl(blob);
          if (!url) return;
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          resources.scheduleTimeout(() => resources.revokeObjectUrl(url), 4000);
     };

     const downloadDiagnostics = ext => {
          const report = generateBenchmarkReport(buildDiagnosticsSnapshot());
          const content = ext === 'csv' ? report.csv : report.json;
          const mime = ext === 'csv' ? 'text/csv' : 'application/json';
          triggerTrackedDownload(new Blob([content], { type: mime }), `nocturne-diag-${cfg.slug || 'scene'}.${ext}`);
          notify(`Exported diagnostics ${ext.toUpperCase()}`);
     };
     ui.perfExportJsonBtn.addEventListener('click', () => downloadDiagnostics('json'));
     ui.perfExportCsvBtn.addEventListener('click', () => downloadDiagnostics('csv'));

     if (ui.perfCopyDeviceBtn) {
          let copyResetTimer = null;
          const fallbackCopy = text => {
               const ta = document.createElement('textarea');
               ta.value = text;
               ta.setAttribute('readonly', '');
               ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
               document.body.appendChild(ta);
               ta.select();
               let ok = false;
               try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
               document.body.removeChild(ta);
               return ok;
          };
          ui.perfCopyDeviceBtn.addEventListener('click', () => {
               const { json } = generateDeviceReport(buildDiagnosticsSnapshot());
               const onDone = ok => {
                    ui.perfCopyDeviceBtn.textContent = ok ? 'Copied!' : 'Copy failed';
                    resources.clearTrackedTimeout(copyResetTimer);
                    copyResetTimer = resources.scheduleTimeout(() => {
                         ui.perfCopyDeviceBtn.textContent = 'Copy device report';
                    }, 1800);
                    notify(ok ? 'Copied device report JSON' : 'Clipboard blocked — export JSON instead');
               };
               if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(json).then(() => onDone(true)).catch(() => onDone(fallbackCopy(json)));
               } else {
                    onDone(fallbackCopy(json));
               }
          });
     }

     const bindSlider = (input, key, min, max, onChange) => {
          input.addEventListener('input', () => {
               prefs[key] = clamp(Number(input.value) / 100, min, max);
               savePrefs(prefs);
               if (onChange) onChange(prefs[key]);
               const sched = getScheduler();
               if (sched) sched.requestDirtyFrame();
          });
     };

     bindSlider(ui.windRange, 'windStrength', 0, 2);
     bindSlider(ui.atmoRange, 'atmoDensity', 0.2, 1, v => {
          if (getAtmoIdx() === 2) sound.setRain(v);
     });
     bindSlider(ui.glowRange, 'glowIntensity', 0.5, 1.8);
     bindSlider(ui.speedRange, 'bloomSpeed', 0.5, 2.0);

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

     let exportMode = 'theme';
     if (!getSupportedVideoMime()) {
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
          triggerTrackedDownload(
               new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
               `nocturne-herbarium-backup-${new Date().toISOString().slice(0, 10)}.json`
          );
          notify('Exported configuration backup');
     });

     if (ui.recoverRawBtn) {
          ui.recoverRawBtn.addEventListener('click', () => {
               const rawBundle = exportCorruptedRawBundle();
               triggerTrackedDownload(
                    new Blob([JSON.stringify(rawBundle, null, 2)], { type: 'application/json' }),
                    `nocturne-corrupt-raw-recovery-${new Date().toISOString().slice(0, 10)}.json`
               );
               notify(`Exported ${rawBundle.entries.length} unparsed raw storage snapshot(s)`);
          });
     }

     const syncRangeSliders = () => {
          ui.windRange.value = String(Math.round(prefs.windStrength * 100));
          ui.atmoRange.value = String(Math.round(prefs.atmoDensity * 100));
          ui.glowRange.value = String(Math.round(prefs.glowIntensity * 100));
          ui.speedRange.value = String(Math.round(prefs.bloomSpeed * 100));
          ui.ambVolRange.value = String(Math.round(prefs.ambientVol * 100));
          ui.chmVolRange.value = String(Math.round(prefs.chimeVol * 100));
     };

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
               syncRangeSliders();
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
          syncRangeSliders();
          notify('Preferences reset to defaults');
     });

     ui.clearDataBtn.addEventListener('click', () => {
          if (ui.clearDataBtn.dataset.confirm !== '1') {
               ui.clearDataBtn.dataset.confirm = '1';
               ui.clearDataBtn.textContent = 'Confirm?';
               resources.clearTrackedTimeout(clearConfirmTimer);
               clearConfirmTimer = resources.scheduleTimeout(() => {
                    ui.clearDataBtn.dataset.confirm = '';
                    ui.clearDataBtn.textContent = 'Clear';
               }, 3000);
               return;
          }
          resources.clearTrackedTimeout(clearConfirmTimer);
          clearConfirmTimer = null;
          ui.clearDataBtn.dataset.confirm = '';
          ui.clearDataBtn.textContent = 'Clear';
          deleteAllLocalData();
          if (ui.recoverRawBtn) ui.recoverRawBtn.hidden = !hasCorruptStorage();
          notify('Deleted all saved Nocturne data');
     });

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
                    filenameBase: `${cfg.slug}-${getCurrentPalette().name}`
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
          const curRec = getActiveRec();
          if (curRec) {
               curRec.cancel();
               setActiveRec(null);
               ui.recordWebmBtn.textContent = 'Record WebM (6.5s)';
               ui.exportStatus.textContent = 'Recording stopped early.';
               return;
          }
          ui.recordWebmBtn.textContent = 'Stop Recording';
          const rec = startWebmRecording({
               engine: engineApi,
               durationMs: 6500,
               filenameBase: `${cfg.slug}-${getCurrentPalette().name}`,
               onProgress: pct => {
                    ui.exportStatus.textContent = `Recording WebM loop... ${pct}%`;
               },
               onComplete: info => {
                    setActiveRec(null);
                    const sched = getScheduler();
                    if (sched) sched.requestDirtyFrame();
                    ui.recordWebmBtn.textContent = 'Record WebM (6.5s)';
                    ui.exportStatus.textContent = `Saved WebM (${info.w}×${info.h}).`;
                    notify(`Exported ${info.w}×${info.h} WebM`);
               },
               onError: err => {
                    setActiveRec(null);
                    const sched = getScheduler();
                    if (sched) sched.requestDirtyFrame();
                    ui.recordWebmBtn.textContent = 'Record WebM (6.5s)';
                    ui.exportStatus.textContent = err.message || 'WebM recording unavailable.';
                    notify('WebM recording unavailable');
               }
          });
          setActiveRec(rec);
          const sched = getScheduler();
          if (sched) sched.requestDirtyFrame();
     });

     if (ui.exportPlyBtn) {
          ui.exportPlyBtn.addEventListener('click', () => {
               ui.exportPlyBtn.disabled = true;
               ui.exportStatus.textContent = 'Building 3D PLY point cloud...';
               try {
                    const built = engineApi.exportGeometryData();
                    const { blob, vertexCount } = buildBinaryPlyPointCloud(built);
                    const pal = getCurrentPalette();
                    triggerTrackedDownload(blob, `${cfg.slug}-${pal ? pal.name : 'bloom'}.ply`);
                    ui.exportStatus.textContent = `Saved ${vertexCount.toLocaleString()} vertices (.ply unmeshed point cloud; mesh reconstruction required for printing).`;
                    notify(`Exported ${vertexCount.toLocaleString()} PLY vertices`);
               } catch (err) {
                    ui.exportStatus.textContent = (err && err.message) || 'PLY point cloud export failed.';
                    notify('PLY export failed');
               } finally {
                    ui.exportPlyBtn.disabled = false;
               }
          });
     }

     if (triggerBloom) {
          addEventListener('keydown', e => {
               const tag = document.activeElement && document.activeElement.tagName;
               if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
               const sched = getScheduler();
               if (sched) sched.noteActivity();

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
                    if (isReducedMotion()) notify('Camera presets disabled under reduced motion');
                    else {
                         camCtrl.applyPreset(k);
                         if (ui.camBtns) Object.keys(ui.camBtns).forEach(b => ui.camBtns[b].classList.toggle('active', b === k));
                         notify(`View: ${k === 'front' ? 'Front' : k === 'oblique' ? 'Side' : 'Detail'}`);
                    }
               }
          }, sigOpt || false);

          addEventListener('message', e => {
               if (e.origin !== location.origin || !e.data || e.data.type !== 'nh:tour-sync') return;
               if (typeof e.data.atmoIdx === 'number' && setAtmo) setAtmo(e.data.atmoIdx, true);
               if (typeof e.data.themeIdx === 'number' && setTheme) setTheme(e.data.themeIdx, true);
               if (e.data.action === 'rebloom') triggerBloom();
          }, sigOpt || false);
     }
}
