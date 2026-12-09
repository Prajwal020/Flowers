/**
 * @fileoverview Bounded high-resolution PNG, transparent-alpha PNG, greeting card PNG,
 * and native WebM export utilities designed for `preserveDrawingBuffer: false`.
 */

export const EXPORT_PRESETS = [
     { id: 'viewport', label: 'Current View', w: 0, h: 0 },
     { id: 'portrait', label: 'Portrait Wallpaper (1080×1920)', w: 1080, h: 1920 },
     { id: 'fhd', label: 'Full HD (1920×1080)', w: 1920, h: 1080 },
     { id: 'qhd', label: 'QHD (2560×1440)', w: 2560, h: 1440 },
     { id: 'uhd', label: '4K UHD (3840×2160)', w: 3840, h: 2160 },
     { id: 'square', label: 'Square Social (1080×1080)', w: 1080, h: 1080 }
];

export function getSupportedVideoMime() {
     if (typeof HTMLCanvasElement === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
          return null;
     }
     if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
          return null;
     }
     const candidates = [
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm'
     ];
     return candidates.find(m => MediaRecorder.isTypeSupported(m)) || null;
}

/**
 * Computes GPU-safe pixel dimensions keeping requested aspect ratio within WebGL limits.
 */
export function computeSafeExportDimensions(reqW, reqH, maxRenderSize = 4096) {
     const safeCap = Math.max(512, Math.min(4096, Math.trunc(Number(maxRenderSize) || 4096)));
     let w = Math.max(64, Math.round(Number(reqW) || 1920));
     let h = Math.max(64, Math.round(Number(reqH) || 1080));
     let clamped = false;
     const peak = Math.max(w, h);
     if (peak > safeCap) {
          const s = safeCap / peak;
          w = Math.max(64, Math.round(w * s));
          h = Math.max(64, Math.round(h * s));
          clamped = true;
     }
     return { w, h, clamped };
}

/**
 * Validates requested export resolution strictly against device WebGL caps and suggests largest supported size.
 */
export function validateExportSize(reqW, reqH, maxEdge) {
     const safeCap = Math.max(512, Math.trunc(Number(maxEdge) || 4096));
     const w = Math.max(1, Math.round(Number(reqW) || 0));
     const h = Math.max(1, Math.round(Number(reqH) || 0));
     if (!Number.isFinite(w) || !Number.isFinite(h) || w < 64 || h < 64) {
          return { ok: false, suggestedW: 1080, suggestedH: 1080, message: 'Requested export dimensions are invalid.' };
     }
     if (Math.max(w, h) > safeCap) {
          const s = safeCap / Math.max(w, h);
          const suggestedW = Math.max(64, Math.round(w * s));
          const suggestedH = Math.max(64, Math.round(h * s));
          return {
               ok: false,
               suggestedW,
               suggestedH,
               message: `Requested ${w}×${h} exceeds GPU limit (${safeCap}px). Largest supported size at this aspect is ${suggestedW}×${suggestedH}.`
          };
     }
     return { ok: true, w, h };
}

function triggerBlobDownload(blob, filename) {
     const url = URL.createObjectURL(blob);
     const a = document.createElement('a');
     a.href = url;
     a.download = filename;
     document.body.appendChild(a);
     a.click();
     a.remove();
     setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function dataUrlToBlobSync(dataUrl) {
     const parts = dataUrl.split(',');
     const bin = atob(parts[1] || '');
     const bytes = new Uint8Array(bin.length);
     for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
     return new Blob([bytes], { type: 'image/png' });
}

/**
 * Synchronously captures rendered WebGL canvas cleanly (compatible with preserveDrawingBuffer: false).
 */
function captureCanvasPngBlobSync(cv) {
     const dataUrl = cv.toDataURL('image/png');
     return dataUrlToBlobSync(dataUrl);
}

/**
 * Exports a high-resolution PNG (opaque, transparent alpha, or framed greeting card),
 * rejecting oversized requests cleanly and always restoring viewport, quality, and animation state.
 */
export async function exportPngSnapshot({
     engine,
     presetId = 'viewport',
     requestedWidth = null,
     requestedHeight = null,
     transparent = false,
     greetingCard = false,
     cardTitle = '',
     cardSub = '',
     cardMessage = '',
     filenameBase = 'nocturne-herbarium'
}) {
     const preset = EXPORT_PRESETS.find(p => p.id === presetId) || EXPORT_PRESETS[0];
     const glCanvas = engine.getCanvas();
     const targetW = requestedWidth || (preset.w > 0 ? preset.w : Math.max(720, glCanvas.width));
     const targetH = requestedHeight || (preset.h > 0 ? preset.h : Math.max(720, glCanvas.height));
     const maxEdge = engine.getMaxRenderSize();

     const check = validateExportSize(targetW, targetH, maxEdge);
     if (!check.ok) {
          throw new Error(check.message);
     }
     const { w, h } = check;

     const wasPaused = engine.bloomCtrl ? engine.bloomCtrl.getState().paused : false;
     const prevQuality = engine.getQualityMode ? engine.getQualityMode() : null;
     let blob = null;

     try {
          engine.renderForExport({ width: w, height: h, transparent: transparent && !greetingCard });
          if (!greetingCard) {
               blob = captureCanvasPngBlobSync(glCanvas);
          } else {
               const outCv = document.createElement('canvas');
               outCv.width = w;
               outCv.height = h;
               const ctx = outCv.getContext('2d');
               ctx.drawImage(glCanvas, 0, 0, w, h);

               const pad = Math.round(Math.min(w, h) * 0.045);
               ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
               ctx.lineWidth = Math.max(1.5, w * 0.0014);
               ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

               const grad = ctx.createLinearGradient(0, h * 0.72, 0, h);
               grad.addColorStop(0, 'rgba(6, 6, 12, 0)');
               grad.addColorStop(1, 'rgba(6, 6, 12, 0.84)');
               ctx.fillStyle = grad;
               ctx.fillRect(0, h * 0.72, w, h * 0.28);

               const textPad = pad + Math.round(w * 0.032);
               ctx.textAlign = 'center';
               ctx.fillStyle = 'rgba(246, 240, 232, 0.96)';
               const titlePx = Math.max(18, Math.round(Math.min(w, h) * 0.032));
               ctx.font = `300 ${titlePx}px Georgia, "Times New Roman", serif`;
               ctx.fillText(cardTitle || 'Nocturne Herbarium', w * 0.5, h - textPad - Math.round(titlePx * 1.45));

               if (cardMessage || cardSub) {
                    const msgPx = Math.max(13, Math.round(titlePx * 0.56));
                    ctx.font = `italic ${msgPx}px Georgia, serif`;
                    ctx.fillStyle = 'rgba(246, 240, 232, 0.74)';
                    ctx.fillText((cardMessage || cardSub).slice(0, 88), w * 0.5, h - textPad - Math.round(titlePx * 0.45));
               }

               blob = await new Promise((resolve, reject) => {
                    if (outCv.toBlob) outCv.toBlob(b => (b ? resolve(b) : reject(new Error('Encoding failed'))), 'image/png');
                    else resolve(dataUrlToBlobSync(outCv.toDataURL('image/png')));
               });
          }
     } finally {
          engine.restoreCanvasSize();
          if (prevQuality && engine.setQuality && engine.getQualityMode?.() !== prevQuality) {
               engine.setQuality(prevQuality);
          }
          if (engine.bloomCtrl && engine.bloomCtrl.getState().paused !== wasPaused) {
               engine.bloomCtrl.togglePause();
          }
          engine.requestDirtyFrame?.();
     }

     const suffix = greetingCard ? 'card' : (transparent ? 'transparent' : preset.id);
     const safeBase = filenameBase.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
     triggerBlobDownload(blob, `${safeBase}-${suffix}-${w}x${h}.png`);
     return { w, h, clamped: false };
}

/**
 * Records a bounded WebM video clip directly from the WebGL canvas using native MediaRecorder.
 */
export function startWebmRecording({
     engine,
     durationMs = 6500,
     filenameBase = 'nocturne-herbarium',
     onProgress = () => {},
     onComplete = () => {},
     onError = () => {}
}) {
     const mime = getSupportedVideoMime();
     if (!mime) {
          onError(new Error('WebM video recording (MediaRecorder + canvas.captureStream) is unavailable in this browser. Use PNG export instead.'));
          return { cancel: () => {} };
     }

     const cv = engine.getCanvas();
     const wasPaused = engine.bloomCtrl ? engine.bloomCtrl.getState().paused : false;
     const prevQuality = engine.getQualityMode ? engine.getQualityMode() : null;
     const origAspect = cv.width / Math.max(1, cv.height);
     const recEdge = Math.min(1280, Math.max(640, Math.max(cv.width, cv.height)));
     const recW = origAspect >= 1 ? recEdge : Math.max(480, Math.round(recEdge * origAspect));
     const recH = origAspect >= 1 ? Math.max(480, Math.round(recEdge / origAspect)) : recEdge;

     engine.setCustomViewportSize(recW, recH);
     engine.triggerBloom();

     let recorder = null;
     let stream = null;
     let cancelled = false;
     let timerId = 0;
     let tickId = 0;
     const chunks = [];
     const startTs = performance.now();

     const cleanup = () => {
          clearTimeout(timerId);
          clearInterval(tickId);
          engine.restoreCanvasSize();
          if (prevQuality && engine.setQuality && engine.getQualityMode?.() !== prevQuality) {
               engine.setQuality(prevQuality);
          }
          if (engine.bloomCtrl && engine.bloomCtrl.getState().paused !== wasPaused) {
               engine.bloomCtrl.togglePause();
          }
          engine.requestDirtyFrame?.();
          if (stream) {
               stream.getTracks().forEach(t => t.stop());
               stream = null;
          }
     };

     try {
          stream = cv.captureStream(30);
          recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
     } catch (err) {
          cleanup();
          onError(err);
          return { cancel: () => {} };
     }

     recorder.ondataavailable = e => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
     };

     recorder.onerror = () => {
          cleanup();
          onError(new Error('Recording failed cleanly without corrupting scene.'));
     };

     recorder.onstop = () => {
          cleanup();
          if (cancelled || !chunks.length) return;
          const blob = new Blob(chunks, { type: mime });
          const safeBase = filenameBase.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
          triggerBlobDownload(blob, `${safeBase}-${recW}x${recH}.webm`);
          onComplete({ w: recW, h: recH, mime });
     };

     recorder.start(250);
     tickId = setInterval(() => {
          const pct = Math.min(100, Math.round(((performance.now() - startTs) / durationMs) * 100));
          onProgress(pct);
     }, 150);

     timerId = setTimeout(() => {
          if (recorder && recorder.state === 'recording') recorder.stop();
     }, durationMs);

     return {
          cancel: () => {
               cancelled = true;
               if (recorder && recorder.state === 'recording') {
                    recorder.stop();
               } else {
                    cleanup();
               }
          }
     };
}
