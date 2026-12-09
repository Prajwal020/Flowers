/**
 * @fileoverview XSS-safe HUD construction, Botanical Info Card, Settings popover, Performance HUD, and WebGL fallback UI.
 */

import { ATMOS_PRESETS } from '../storage/prefs.js';
import { hasCorruptStorage } from '../storage/recovery.js';
import { SPECIES_CATALOG } from '../species/registry.js';
import { registerPWA } from '../storage/pwa.js';

export function mkEl(tag, cls, text) {
     const el = document.createElement(tag);
     if (cls) el.className = cls;
     if (text !== undefined) el.textContent = text;
     return el;
}

export function renderWebGLFallback(title) {
     const fb = mkEl('div', 'webgl-fallback');
     fb.append(
          mkEl('h1', '', `${title}`),
          mkEl('p', '', 'WebGL is unavailable or disabled in this browser. Enable hardware acceleration or open on a WebGL-capable device.'),
          Object.assign(mkEl('a', 'back-link', '← Back to Gallery'), { href: 'index.html' })
     );
     document.body.appendChild(fb);
     return fb;
}

function makeRangeRow(id, labelText, min, max, value) {
     const row = mkEl('div', 'setting-row');
     const lbl = mkEl('label', '', labelText);
     lbl.setAttribute('for', id);
     const input = mkEl('input');
     input.id = id;
     input.type = 'range';
     input.min = String(min);
     input.max = String(max);
     input.value = String(value);
     row.append(lbl, input);
     return { row, input };
}

export function buildHUD(cfg, palettes, prefs) {
     if (location.search.includes('embed=1')) document.body.classList.add('embed-mode');
     const hud = mkEl('div', 'hud');
     hud.id = 'hud';

     const announcer = mkEl('div', 'sr-only');
     announcer.setAttribute('aria-live', 'polite');
     announcer.setAttribute('aria-atomic', 'true');

     const toast = mkEl('div', 'toast');
     toast.setAttribute('role', 'status');

     const speciesMeta = cfg.slug === 'bouquet'
          ? null
          : SPECIES_CATALOG.find(s =>
               s.id === cfg.slug ||
               s.bouquetId === cfg.slug ||
               s.file.toLowerCase() === (location.pathname.split('/').pop() || '').toLowerCase()
          );

     const topLeft = mkEl('div', 'top-left');
     const backLink = mkEl('a', 'back-link', '← Gallery');
     backLink.href = 'index.html';
     backLink.title = 'Back to Flower Gallery';

     const titleTag = mkEl('div', 'title-tag');
     const h1 = mkEl('h1', '', cfg.title);
     const statusText = mkEl('div', 'sub', cfg.latin || '');
     statusText.id = 'statusText';
     titleTag.append(h1, statusText);
     topLeft.append(backLink, titleTag);

     const hint = mkEl('div', 'hint');
     const hintLine1 = mkEl('div', '', cfg.hintLine1 || 'Drag/Arrows orbit · Scroll/Pinch zoom · 0 reset');
     const hintLine2 = mkEl('div', '', cfg.hintLine2 || 'R re-bloom · L speed/loop · I lore · A atmo · T theme · P stats');
     hint.append(hintLine1, hintLine2);

     const dock = mkEl('nav', 'dock active');
     dock.id = 'dock';
     dock.setAttribute('aria-label', 'Flower controls');

     const makeBtn = (id, text, title, cls = 'btn') => {
          const b = mkEl('button', cls, text);
          b.type = 'button';
          b.id = id;
          b.title = title;
          return b;
     };

     const rebloomBtn = makeBtn('rebloomBtn', 'Re-bloom', 'Replay bloom (R)', 'btn primary');
     const pauseBtn = makeBtn('pauseBtn', 'Pause', 'Pause or resume animation (Space)');
     pauseBtn.setAttribute('aria-pressed', 'false');
     const speedBtn = makeBtn('speedBtn', '1×', 'Cycle speed or continuous loop (L)');

     let actionBtn = null;
     if (cfg.action) {
          actionBtn = makeBtn('actionBtn', cfg.action.label, cfg.action.title || cfg.action.label);
     }

     const scrubber = mkEl('div', 'scrubber');
     const stageLabel = mkEl('label', '', '0%');
     stageLabel.id = 'stageLabel';
     stageLabel.setAttribute('for', 'bloomRange');
     const bloomRange = mkEl('input');
     bloomRange.id = 'bloomRange';
     bloomRange.type = 'range';
     bloomRange.min = '0';
     bloomRange.max = '1000';
     bloomRange.value = '0';
     bloomRange.setAttribute('aria-label', 'Bloom progress percentage');
     scrubber.append(stageLabel, bloomRange);

     const palDiv = mkEl('div', 'palettes');
     palDiv.setAttribute('role', 'group');
     palDiv.setAttribute('aria-label', 'Botanical color palettes');
     Object.keys(palettes).forEach((k, i) => {
          const p = palettes[k];
          const sw = mkEl('button', 'swatch' + (i === 0 ? ' active' : ''));
          sw.type = 'button';
          sw.dataset.pal = k;
          sw.title = p.name;
          sw.setAttribute('aria-label', `${p.name} palette`);
          sw.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
          sw.style.background = p.swatch;
          palDiv.appendChild(sw);
     });

     const atmoBtn = makeBtn('atmoBtn', 'Still', 'Cycle atmosphere: Still, Fireflies, Rain (A)');
     const themeBtn = makeBtn('themeBtn', 'Night', 'Cycle background theme: Night, Twilight, Sumi-e (T)');
     const soundBtn = makeBtn('soundBtn', 'Sound', 'Toggle generative sound (M)');
     soundBtn.setAttribute('aria-pressed', 'false');

     let favBtn = null;
     if (speciesMeta) {
          const isFav = Array.isArray(prefs.favorites) && prefs.favorites.includes(speciesMeta.id);
          favBtn = makeBtn('favBtn', isFav ? '♥' : '♡', 'Toggle favorite specimen');
          favBtn.setAttribute('aria-label', `Favorite ${speciesMeta.name}`);
          favBtn.setAttribute('aria-pressed', String(isFav));
          if (isFav) favBtn.classList.add('on');
     }

     const infoBtn = makeBtn('infoBtn', 'Info', 'Botanical notes & math card (I)');
     infoBtn.setAttribute('aria-expanded', 'false');
     const settingsBtn = makeBtn('settingsBtn', '⚙', 'Graphics, atmosphere, audio & data settings');
     settingsBtn.setAttribute('aria-expanded', 'false');
     const snapBtn = makeBtn('snapBtn', 'Save', 'Quick PNG snapshot (S)');
     const exportBtn = makeBtn('exportBtn', 'Export', 'Open Export Studio (Wallpaper, Transparent PNG, Card, WebM)');
     exportBtn.setAttribute('aria-expanded', 'false');

     const sep = () => mkEl('div', 'sep');
     dock.append(rebloomBtn, pauseBtn, speedBtn);
     if (actionBtn) dock.append(actionBtn);
     dock.append(sep(), scrubber, sep(), palDiv, sep(), atmoBtn, themeBtn, soundBtn, infoBtn);
     if (favBtn) dock.append(favBtn);
     dock.append(settingsBtn, snapBtn, exportBtn);

     // Settings popover
     const settingsPanel = mkEl('div', 'settings-panel');
     settingsPanel.setAttribute('role', 'dialog');
     settingsPanel.setAttribute('aria-modal', 'true');
     settingsPanel.setAttribute('aria-label', 'Display, atmosphere, and audio settings');

     const sHead = mkEl('div', 'settings-head');
     sHead.append(mkEl('span', '', 'Display, Atmosphere & Audio'));
     const sHeadBtns = mkEl('div', 'seg-group');
     const fullBtn = makeBtn('fullBtn', '⛶', 'Toggle fullscreen (F)', 'seg-btn');
     const closeSetBtn = makeBtn('closeSetBtn', '✕', 'Close settings', 'seg-btn');
     sHeadBtns.append(fullBtn, closeSetBtn);
     sHead.append(sHeadBtns);

     const qualRow = mkEl('div', 'setting-row');
     qualRow.append(mkEl('span', '', 'Quality'));
     const qualSeg = mkEl('div', 'seg-group');
     const qualBtns = {};
     for (const qKey of ['auto', 'low', 'medium', 'ultra']) {
          const b = mkEl('button', 'seg-btn' + (prefs.quality === qKey ? ' active' : ''), qKey[0].toUpperCase() + qKey.slice(1));
          b.type = 'button';
          b.dataset.qual = qKey;
          b.setAttribute('aria-pressed', prefs.quality === qKey ? 'true' : 'false');
          qualBtns[qKey] = b;
          qualSeg.appendChild(b);
     }
     qualRow.append(qualSeg);

     const fpsRow = mkEl('div', 'setting-row');
     fpsRow.append(mkEl('span', '', 'Frame Cap'));
     const fpsSeg = mkEl('div', 'seg-group');
     const fpsBtns = {};
     for (const [fKey, fLabel] of [[30, '30 FPS'], [60, '60 FPS'], [0, 'Native']]) {
          const active = Number(prefs.fpsCap ?? 60) === fKey;
          const b = mkEl('button', 'seg-btn' + (active ? ' active' : ''), fLabel);
          b.type = 'button';
          b.dataset.fps = String(fKey);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
          fpsBtns[fKey] = b;
          fpsSeg.appendChild(b);
     }
     fpsRow.append(fpsSeg);

     const batRow = mkEl('div', 'setting-row');
     batRow.append(mkEl('span', '', 'Battery Saver'));
     const batSaverBtn = makeBtn(
          'batSaverBtn',
          prefs.batterySaver ? 'On' : 'Off',
          'Cap frame rate at 30 FPS and scale resolution & atmosphere for battery life',
          'seg-btn' + (prefs.batterySaver ? ' active' : '')
     );
     batSaverBtn.setAttribute('aria-pressed', prefs.batterySaver ? 'true' : 'false');
     batRow.append(batSaverBtn);

     const presetRow = mkEl('div', 'setting-row');
     presetRow.append(mkEl('span', '', 'Atmosphere'));
     const presetSeg = mkEl('div', 'seg-group');
     const presetBtns = {};
     for (const pKey of Object.keys(ATMOS_PRESETS)) {
          const b = mkEl('button', 'seg-btn', ATMOS_PRESETS[pKey].label);
          b.type = 'button';
          b.dataset.preset = pKey;
          presetBtns[pKey] = b;
          presetSeg.appendChild(b);
     }
     presetRow.append(presetSeg);

     const perfRow = mkEl('div', 'setting-row');
     perfRow.append(mkEl('span', '', 'Perf HUD (P)'));
     const perfToggleBtn = makeBtn('perfToggleBtn', prefs.perfOpen ? 'On' : 'Off', 'Toggle FPS & GPU overlay', 'seg-btn' + (prefs.perfOpen ? ' active' : ''));
     perfRow.append(perfToggleBtn);

     const windCtrl = makeRangeRow('windRange', 'Wind Flow', 0, 200, Math.round((prefs.windStrength ?? 1.0) * 100));
     const atmoCtrl = makeRangeRow('atmoRange', 'Atmo Density', 20, 100, Math.round((prefs.atmoDensity ?? 1.0) * 100));
     const glowCtrl = makeRangeRow('glowRange', 'Petal Glow', 50, 180, Math.round((prefs.glowIntensity ?? 1.0) * 100));
     const spdCtrl = makeRangeRow('speedRange', 'Bloom Speed', 50, 200, Math.round((prefs.bloomSpeed ?? 1.0) * 100));
     const ambCtrl = makeRangeRow('ambVolRange', 'Wind Vol', 0, 100, Math.round(prefs.ambientVol * 100));
     const chmCtrl = makeRangeRow('chmVolRange', 'Chime Vol', 0, 100, Math.round(prefs.chimeVol * 100));

     const motionRow = mkEl('div', 'setting-row');
     motionRow.append(mkEl('span', '', 'Reduced Motion'));
     const motionBadge = mkEl('span', 'sub', 'System');
     motionRow.append(motionBadge);

     const camRow = mkEl('div', 'setting-row');
     camRow.append(mkEl('span', '', 'Camera View (1-3)'));
     const camSeg = mkEl('div', 'seg-group');
     const camBtns = {};
     for (const [cKey, cLabel] of [['front', 'Front'], ['oblique', 'Side'], ['detail', 'Detail']]) {
          const b = mkEl('button', 'seg-btn' + (cKey === 'front' ? ' active' : ''), cLabel);
          b.type = 'button';
          b.dataset.cam = cKey;
          b.title = `Smoothly frame ${cLabel.toLowerCase()} angle (disabled under reduced motion)`;
          camBtns[cKey] = b;
          camSeg.appendChild(b);
     }
     camRow.append(camSeg);

     const backupRow = mkEl('div', 'setting-row');
     backupRow.append(mkEl('span', '', 'Local Data'));
     const backupSeg = mkEl('div', 'seg-group');
     const backupExportBtn = makeBtn('backupExportBtn', 'Export JSON', 'Download preferences & collections backup', 'seg-btn');
     const backupImportBtn = makeBtn('backupImportBtn', 'Import JSON', 'Restore preferences & collections JSON', 'seg-btn');
     const resetPrefsBtn = makeBtn('resetPrefsBtn', 'Reset', 'Reset visual/audio preferences', 'seg-btn');
     const clearDataBtn = makeBtn('clearDataBtn', 'Clear', 'Delete all saved local Nocturne data', 'seg-btn danger');
     const recoverRawBtn = makeBtn('recoverRawBtn', 'Raw Recovery', 'Download raw unparseable localStorage entries without losing them', 'seg-btn');
     recoverRawBtn.hidden = !hasCorruptStorage();
     const backupFileInput = mkEl('input');
     backupFileInput.type = 'file';
     backupFileInput.accept = 'application/json,.json';
     backupFileInput.hidden = true;
     backupSeg.append(backupExportBtn, backupImportBtn, recoverRawBtn, resetPrefsBtn, clearDataBtn, backupFileInput);
     backupRow.append(backupSeg);

     settingsPanel.append(
          sHead, qualRow, fpsRow, batRow, presetRow, perfRow, camRow,
          windCtrl.row, atmoCtrl.row, glowCtrl.row, spdCtrl.row,
          ambCtrl.row, chmCtrl.row, motionRow, mkEl('div', 'panel-divider'), backupRow
     );

     // Export Studio Dialog
     const exportPanel = mkEl('div', 'export-panel');
     exportPanel.id = 'exportPanel';
     exportPanel.setAttribute('role', 'dialog');
     exportPanel.setAttribute('aria-modal', 'true');
     exportPanel.setAttribute('aria-label', 'High-resolution image and WebM video export studio');

     const eHead = mkEl('div', 'settings-head');
     eHead.append(mkEl('span', '', 'Export Studio'));
     const closeExportBtn = makeBtn('closeExportBtn', '✕', 'Close export studio', 'seg-btn');
     eHead.append(closeExportBtn);

     const eResSelect = mkEl('select', 'panel-select');
     eResSelect.id = 'exportResSelect';
     eResSelect.setAttribute('aria-label', 'Export resolution preset');
     for (const [val, label] of [
          ['viewport', 'Current View (Crisp PNG)'],
          ['portrait', 'Portrait Wallpaper (1080×1920)'],
          ['fhd', 'Full HD Landscape (1920×1080)'],
          ['qhd', 'QHD Desktop (2560×1440)'],
          ['uhd', '4K UHD (3840×2160)'],
          ['square', 'Square Social (1080×1080)']
     ]) {
          const opt = mkEl('option', '', label);
          opt.value = val;
          eResSelect.appendChild(opt);
     }

     const eModeRow = mkEl('div', 'setting-row');
     eModeRow.append(mkEl('span', '', 'PNG Style'));
     const eModeSeg = mkEl('div', 'seg-group');
     const eModeBtns = {};
     for (const [mKey, mLabel] of [['theme', 'Theme'], ['transparent', 'Transparent'], ['card', 'Greeting Card']]) {
          const b = mkEl('button', 'seg-btn' + (mKey === 'theme' ? ' active' : ''), mLabel);
          b.type = 'button';
          b.dataset.em = mKey;
          eModeBtns[mKey] = b;
          eModeSeg.appendChild(b);
     }
     eModeRow.append(eModeSeg);

     const eCardInput = mkEl('input', 'panel-input');
     eCardInput.type = 'text';
     eCardInput.id = 'exportCardCaption';
     eCardInput.maxLength = 88;
     eCardInput.placeholder = 'Optional greeting card caption...';
     eCardInput.setAttribute('aria-label', 'Greeting card caption');

     const eActions = mkEl('div', 'export-actions');
     const exportPngBtn = makeBtn('exportPngBtn', 'Download PNG', 'Render and save PNG at chosen resolution', 'btn primary');
     const recordWebmBtn = makeBtn('recordWebmBtn', 'Record WebM (6.5s)', 'Capture blooming loop as WebM video', 'btn');
     const exportPlyBtn = makeBtn('exportPlyBtn', 'Point Cloud (.ply)', 'Export 3D full-bloom vertex point cloud (PLY binary; surface meshing required for printing)', 'btn');
     eActions.append(exportPngBtn, recordWebmBtn, exportPlyBtn);

     const exportStatus = mkEl('div', 'export-status', 'High-resolution PNG/WebM exports clamp automatically to GPU limits; PLY saves an unmeshed 3D point cloud (surface reconstruction required before mesh printing).');
     exportPanel.append(eHead, eResSelect, eModeRow, eCardInput, eActions, exportStatus);

     // Botanical & Mathematical Info Drawer
     const infoPanel = mkEl('div', 'info-panel');
     infoPanel.setAttribute('role', 'dialog');
     infoPanel.setAttribute('aria-modal', 'true');
     infoPanel.setAttribute('aria-label', 'Botanical specimen details and procedural math');

     const iHead = mkEl('div', 'settings-head');
     iHead.append(mkEl('span', '', 'Botanical Field Notes'));
     const closeInfoBtn = makeBtn('closeInfoBtn', '✕', 'Close botanical info', 'seg-btn');
     iHead.append(closeInfoBtn);

     const iTitle = mkEl('h2', 'info-title', speciesMeta ? speciesMeta.name : cfg.title);
     const iLatin = mkEl('div', 'info-latin', speciesMeta ? speciesMeta.latin : (cfg.latin || ''));
     const iBody = mkEl('div', 'info-body');

     const addKV = (term, val) => {
          if (!val) return;
          const row = mkEl('div', 'info-kv');
          row.append(mkEl('div', 'info-term', term), mkEl('div', 'info-val', val));
          iBody.appendChild(row);
     };

     if (speciesMeta && speciesMeta.botany) {
          addKV('Native Origin', speciesMeta.botany.origin);
          addKV('Symbolism', speciesMeta.botany.symbolism);
          addKV('Botany & Bloom', speciesMeta.botany.flowering);
          addKV('Procedural Math', speciesMeta.botany.math);
          addKV('Artistic Study', speciesMeta.desc);
     } else if (cfg.info) {
          addKV('Composition', cfg.info.composition);
          addKV('Botanical Variety', cfg.info.variety);
          addKV('Procedural Math', cfg.info.math);
     }
     infoPanel.append(iHead, iTitle, iLatin, iBody);

     const perfOverlay = mkEl('div', 'perf-overlay' + (prefs.perfOpen ? ' open' : ''));
     perfOverlay.setAttribute('aria-hidden', prefs.perfOpen ? 'false' : 'true');
     const perfHead = mkEl('div', 'perf-head');
     perfHead.append(mkEl('span', '', 'Diagnostics (P)'));
     const perfBtns = mkEl('div', 'seg-group');
     const perfExportJsonBtn = makeBtn('perfExportJsonBtn', 'JSON', 'Download diagnostics telemetry as JSON', 'seg-btn');
     const perfExportCsvBtn = makeBtn('perfExportCsvBtn', 'CSV', 'Download diagnostics telemetry as CSV', 'seg-btn');
     const perfCopyDeviceBtn = makeBtn('perfCopyDeviceBtn', 'Copy device report', 'Copy JSON device & GPU telemetry report to clipboard', 'seg-btn');
     perfBtns.append(perfExportJsonBtn, perfExportCsvBtn, perfCopyDeviceBtn);
     perfHead.append(perfBtns);
     const perfStatsBody = mkEl('pre', 'perf-body', 'Sampling active frames...');
     perfStatsBody.id = 'perfStatsBody';
     perfOverlay.append(perfHead, perfStatsBody);

     hud.append(announcer, toast, topLeft, hint, settingsPanel, exportPanel, infoPanel, perfOverlay, dock);
     document.body.appendChild(hud);
     registerPWA();

     return {
          hud, announcer, toast, dock, bloomRange, stageLabel, statusText, speciesMeta,
          pauseBtn, speedBtn, rebloomBtn, actionBtn, atmoBtn, themeBtn, soundBtn,
          favBtn, infoBtn, closeInfoBtn, infoPanel, iBody,
          settingsBtn, closeSetBtn, fullBtn, settingsPanel, qualBtns, fpsBtns, batSaverBtn, camBtns, presetBtns, perfToggleBtn,
          windRange: windCtrl.input, atmoRange: atmoCtrl.input, glowRange: glowCtrl.input, speedRange: spdCtrl.input,
          ambVolRange: ambCtrl.input, chmVolRange: chmCtrl.input, motionBadge, perfOverlay, perfStatsBody,
          perfExportJsonBtn, perfExportCsvBtn, perfCopyDeviceBtn, snapBtn,
          exportBtn, exportPanel, closeExportBtn, eResSelect, eModeBtns, eCardInput,
          exportPngBtn, recordWebmBtn, exportPlyBtn, exportStatus,
          backupExportBtn, backupImportBtn, recoverRawBtn, backupFileInput, resetPrefsBtn, clearDataBtn
     };
}
