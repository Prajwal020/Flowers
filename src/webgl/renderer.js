/**
 * @fileoverview Encapsulated WebGL1 scene buffer uploader, attribute binder, uniform uploader, and multi-pass renderer.
 */

import { STRIDE_FLOATS, resetSeed, hashSeed, smooth } from '../math/prng.js';
import { sortBufferBySeed, computePrefixCount, zoomDistanceFactor } from '../geometry/lod.js';
import { SPECIES_LOD_MINIMUMS } from '../species/registry.js';
import { buildAtmosphere } from '../particles/atmosphere.js';
import { BASE_VS, FS_PTS, FS_LINE, createShaderProgram } from './shaders.js';
import { createBoundedSceneCache } from './resources.js';
import { rotationMatrixInto } from '../camera/controller.js';

const ZERO4 = new Float32Array(4);

export const THEMES = Object.freeze([
     { name: 'Night', key: 'night', bg: [0, 0, 0], ink: 0.0 },
     { name: 'Twilight', key: 'twilight', bg: [0.024, 0.032, 0.095], ink: 0.0 },
     { name: 'Sumi-e', key: 'sumie', bg: [0.955, 0.935, 0.890], ink: 1.0 }
]);

/**
 * Manages GPU shader programs, VBO lifecycle, LRU static geometry caching, and multi-pass WebGL draws.
 */
export function createWebGLRenderer({ gl, cv, cfg, resources, palCount }) {
     const vsSource = cfg.vsSource || BASE_VS;
     const sceneCache = createBoundedSceneCache(2);
     const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
     const gpuRenderer = dbgExt
          ? (gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER) || 'WebGL 1.0')
          : (gl.getParameter(gl.RENDERER) || 'WebGL 1.0');
     const gpuVendor = dbgExt
          ? (gl.getParameter(dbgExt.UNMASKED_VENDOR_WEBGL) || gl.getParameter(gl.VENDOR) || 'Unknown')
          : (gl.getParameter(gl.VENDOR) || 'Unknown');
     const timerExt = gl.getExtension('EXT_disjoint_timer_query');
     const gpuTimerStatus = timerExt
          ? 'Disabled (EXT_disjoint_timer_query present, not queried to avoid pipeline stalls)'
          : 'Unavailable (no WebGL timer ext)';

     let progPts = null;
     let progLine = null;
     let B = null;
     let atmoBufs = null;
     let dynamicState = null;
     let lastBoundBuf = null;
     let contextLost = false;
     let frameSerial = 0;
     const rotMat = new Float32Array(9);
     let lastFrameStats = { drawCalls: 0, submittedVerts: 0, pointsVerts: 0, lineVerts: 0 };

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

     function setUniforms(prog, p) {
          if (prog.frameTag === frameSerial) return;
          prog.frameTag = frameSerial;
          const U = prog.U;
          gl.uniformMatrix3fv(U.uR, false, p.R);
          gl.uniform1f(U.uT, p.t);
          gl.uniform1f(U.uBloom, p.bloom);
          gl.uniform1f(U.uAsp, p.asp);
          gl.uniform1f(U.uF, p.fVal);
          gl.uniform1f(U.uPs, p.psVal);
          gl.uniform1f(U.uHair, p.hairVal);
          gl.uniform1f(U.uZoom, p.zoom);
          gl.uniform1f(U.uPulse, p.pulse);
          gl.uniform1f(U.uDur, p.morphDur);
          gl.uniform1f(U.uYOff, p.yOff);
          gl.uniform1f(U.uInk, p.inkVal);
          if (U.uPtsKeep) gl.uniform1f(U.uPtsKeep, 1.0);
          if (U.uLineKeep) gl.uniform1f(U.uLineKeep, 1.0);
          if (U.uAtmoKeep) gl.uniform1f(U.uAtmoKeep, 1.0);
          if (U.uMotion) gl.uniform1f(U.uMotion, p.motionVal);
          if (U.uWind) gl.uniform1f(U.uWind, p.windStrength);
          if (U.uGlow) gl.uniform1f(U.uGlow, p.glowIntensity);
          gl.uniform2f(U.uMouseNDC, p.mouse.ndcX, p.mouse.ndcY);
          gl.uniform2f(U.uMouseVel, p.mouse.vx, p.mouse.vy);
          const cu = (dynamicState && dynamicState.custom) || ZERO4;
          if (U.uCustom) gl.uniform4f(U.uCustom, cu[0], cu[1], cu[2], cu[3]);
     }

     function rebuildBuffers(palette, nextCfgOrOverride) {
          const isOverride = Boolean(nextCfgOrOverride && typeof nextCfgOrOverride === 'object');
          if (isOverride) {
               Object.assign(cfg, nextCfgOrOverride);
               sceneCache.invalidatePrefix(`${cfg.slug}:`);
          }
          deleteSceneBuffers();
          const palKey = palette ? palette.name : 'default';
          const cacheAllowed = palCount > 1 && !['bouquet', 'garden', 'custom-flower', 'ambient'].includes(cfg.slug);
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
               return;
          }

          resetSeed(cfg.seed || hashSeed(`${cfg.slug}:${palKey}`));
          const built = cfg.buildScene(palette);
          sortBufferBySeed(built.PTS);
          sortBufferBySeed(built.HAIR, { isLines: true });
          sortBufferBySeed(built.CONN, { isLines: true });
          sortBufferBySeed(built.POLLEN);

          if (!isOverride && !cfg.onReset && cacheAllowed && !built.EXTRA && !built.state) {
               const dPts = built.PTS.data(), dHair = built.HAIR.data();
               const dConn = built.CONN.data(), dPol = built.POLLEN.data();
               const cacheBytes = dPts.byteLength + dHair.byteLength + dConn.byteLength + dPol.byteLength;
               if (cacheBytes <= sceneCache.maxBytes) {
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
     }

     function initGPU(palette) {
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
          rebuildBuffers(palette);
     }

     function renderScene({
          transparent = false,
          bloomState,
          camCtrl,
          zoom,
          DPR,
          qSpec,
          prefs,
          themeIdx,
          atmoIdx,
          reducedMotion,
          morphDur,
          yOff
     }) {
          if (!B || !progPts || !progLine || contextLost) {
               return lastFrameStats;
          }
          frameSerial++;
          lastBoundBuf = null;
          const { t, bloom, pulse } = bloomState;
          const motionVal = reducedMotion ? 0.08 : 1.0;
          const windMul = prefs.windStrength ?? 1.0;
          const track = cfg.trackMouse || 0;
          const ay = Math.sin(t * 0.23) * 0.10 * motionVal * windMul + camCtrl.mouse.x * (0.22 + track) + camCtrl.orbit.yaw;
          const ax = Math.sin(t * 0.17 + 1) * 0.04 * motionVal * windMul + camCtrl.mouse.y * (0.12 + track * 0.6) + camCtrl.orbit.pitch;
          const R = rotationMatrixInto(ay, ax, rotMat);
          const asp = cv.width / Math.max(1, cv.height);
          const fVal = Math.min(6 / 2.0, 6 * asp / (asp < 0.85 ? 1.32 : 1.8)) * (cfg.fovScale || 1.0);
          const psVal = Math.max(2.35 * DPR, Math.min(cv.height, cv.width * 1.45) / 860 * 2.85) * (1.0 + (1.0 - qSpec.ptsScale) * 0.58);
          const hairVal = 1.0 + 0.45 * motionVal * windMul * Math.sin(t * 0.55);

          const theme = THEMES[themeIdx] || THEMES[0];
          const inkVal = transparent ? 0.0 : theme.ink;
          const lodMin = SPECIES_LOD_MINIMUMS[cfg.slug] || SPECIES_LOD_MINIMUMS.default;
          const zFactor = zoomDistanceFactor(zoom, qSpec.ptsScale);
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
          if (transparent) gl.clearColor(0, 0, 0, 0);
          else gl.clearColor(theme.bg[0], theme.bg[1], theme.bg[2], 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          if (!transparent) gl.colorMask(true, true, true, false);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);

          const uParams = {
               R, t, bloom, asp, fVal, psVal, hairVal, zoom, pulse, morphDur, yOff, inkVal,
               motionVal, windStrength: windMul, glowIntensity: prefs.glowIntensity ?? 1.0, mouse: camCtrl.mouse
          };

          gl.useProgram(progPts.p);
          setUniforms(progPts, uParams);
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
          setUniforms(progLine, uParams);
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
          lastFrameStats = { drawCalls, submittedVerts, pointsVerts, lineVerts };
          return lastFrameStats;
     }

     function computeFrameTransform(t, camCtrl, reducedMotion, windStrength) {
          const motionVal = reducedMotion ? 0.08 : 1.0;
          const track = cfg.trackMouse || 0;
          const ay = Math.sin(t * 0.23) * 0.10 * motionVal * windStrength + camCtrl.mouse.x * (0.22 + track) + camCtrl.orbit.yaw;
          const ax = Math.sin(t * 0.17 + 1) * 0.04 * motionVal * windStrength + camCtrl.mouse.y * (0.12 + track * 0.6) + camCtrl.orbit.pitch;
          const R = rotationMatrixInto(ay, ax, rotMat);
          const asp = cv.width / Math.max(1, cv.height);
          const fVal = Math.min(6 / 2.0, 6 * asp / (asp < 0.85 ? 1.32 : 1.8)) * (cfg.fovScale || 1.0);
          return { R, asp, fVal };
     }

     return {
          initGPU,
          rebuildBuffers,
          renderScene,
          computeFrameTransform,
          handleContextLost() {
               contextLost = true;
               B = null;
               atmoBufs = null;
               progPts = null;
               progLine = null;
               resources.resetGpuHandles();
          },
          handleContextRestored(palette) {
               contextLost = false;
               initGPU(palette);
          },
          isContextLost: () => contextLost,
          getBuffers: () => B,
          getDynamicState: () => dynamicState,
          getLastFrameStats: () => lastFrameStats,
          getCacheStats: () => sceneCache.stats(),
          getRendererInfo: () => ({ gpuRenderer, gpuVendor, gpuTimerStatus }),
          getMaxRenderSize() {
               if (!gl) return 2048;
               const tx = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
               const rb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096;
               const vd = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096, 4096];
               return Math.max(512, Math.min(4096, tx, rb, vd[0], vd[1]));
          },
          dispose() {
               sceneCache.clear();
               resources.disposeAll(gl, { contextLost });
               B = null;
               atmoBufs = null;
               progPts = null;
               progLine = null;
          }
     };
}
