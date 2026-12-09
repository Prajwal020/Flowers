/**
 * @fileoverview XSS-safe HUD construction, Display & Audio popover, Performance HUD, and WebGL fallback UI.
 */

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

export function buildHUD(cfg, palettes, prefs) {
     if (location.search.includes('embed=1')) document.body.classList.add('embed-mode');
     const hud = mkEl('div', 'hud');
     hud.id = 'hud';

     const announcer = mkEl('div', 'sr-only');
     announcer.setAttribute('aria-live', 'polite');
     announcer.setAttribute('aria-atomic', 'true');

     const toast = mkEl('div', 'toast');
     toast.setAttribute('role', 'status');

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
     const hintLine2 = mkEl('div', '', cfg.hintLine2 || 'R re-bloom · L speed/loop · A atmo · T theme · P stats · H UI');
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
     const settingsBtn = makeBtn('settingsBtn', '⚙', 'Graphics, audio, and performance settings');
     settingsBtn.setAttribute('aria-expanded', 'false');
     const snapBtn = makeBtn('snapBtn', 'Save', 'Save PNG snapshot (S)');

     const sep = () => mkEl('div', 'sep');
     dock.append(rebloomBtn, pauseBtn, speedBtn);
     if (actionBtn) dock.append(actionBtn);
     dock.append(sep(), scrubber, sep(), palDiv, sep(), atmoBtn, themeBtn, soundBtn, settingsBtn, snapBtn);

     const settingsPanel = mkEl('div', 'settings-panel');
     settingsPanel.setAttribute('role', 'dialog');
     settingsPanel.setAttribute('aria-label', 'Graphics and audio settings');

     const sHead = mkEl('div', 'settings-head');
     sHead.append(mkEl('span', '', 'Display & Audio'));
     const closeSetBtn = makeBtn('closeSetBtn', '✕', 'Close settings', 'seg-btn');
     sHead.append(closeSetBtn);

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

     const perfRow = mkEl('div', 'setting-row');
     perfRow.append(mkEl('span', '', 'Performance HUD (P)'));
     const perfToggleBtn = makeBtn('perfToggleBtn', prefs.perfOpen ? 'On' : 'Off', 'Toggle FPS & GPU overlay', 'seg-btn' + (prefs.perfOpen ? ' active' : ''));
     perfRow.append(perfToggleBtn);

     const ambRow = mkEl('div', 'setting-row');
     const ambLbl = mkEl('label', '', 'Wind Vol');
     ambLbl.setAttribute('for', 'ambVolRange');
     const ambVolRange = mkEl('input');
     ambVolRange.id = 'ambVolRange';
     ambVolRange.type = 'range';
     ambVolRange.min = '0';
     ambVolRange.max = '100';
     ambVolRange.value = String(Math.round(prefs.ambientVol * 100));
     ambRow.append(ambLbl, ambVolRange);

     const chmRow = mkEl('div', 'setting-row');
     const chmLbl = mkEl('label', '', 'Chime Vol');
     chmLbl.setAttribute('for', 'chmVolRange');
     const chmVolRange = mkEl('input');
     chmVolRange.id = 'chmVolRange';
     chmVolRange.type = 'range';
     chmVolRange.min = '0';
     chmVolRange.max = '100';
     chmVolRange.value = String(Math.round(prefs.chimeVol * 100));
     chmRow.append(chmLbl, chmVolRange);

     const motionRow = mkEl('div', 'setting-row');
     motionRow.append(mkEl('span', '', 'Reduced Motion'));
     const motionBadge = mkEl('span', 'sub', 'System');
     motionRow.append(motionBadge);

     settingsPanel.append(sHead, qualRow, perfRow, ambRow, chmRow, motionRow);

     const perfOverlay = mkEl('div', 'perf-overlay' + (prefs.perfOpen ? ' open' : ''));
     perfOverlay.setAttribute('aria-hidden', 'true');

     hud.append(announcer, toast, topLeft, hint, settingsPanel, perfOverlay, dock);
     document.body.appendChild(hud);

     return {
          hud, announcer, toast, dock, bloomRange, stageLabel, statusText,
          pauseBtn, speedBtn, rebloomBtn, actionBtn, atmoBtn, themeBtn, soundBtn,
          settingsBtn, closeSetBtn, settingsPanel, qualBtns, perfToggleBtn,
          ambVolRange, chmVolRange, motionBadge, perfOverlay, snapBtn
     };
}
