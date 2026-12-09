/**
 * @fileoverview Pointer, touch pinch, wheel zoom, and inertial orbit camera controller.
 */

import { clamp } from '../math/prng.js';

/**
 * Writes a 3x3 column-major rotation matrix around Y (yaw) and X (pitch) into `out` without allocating.
 * @param {number} ay
 * @param {number} ax
 * @param {Float32Array|number[]} out
 */
export function rotationMatrixInto(ay, ax, out) {
     const cy = Math.cos(ay), sy = Math.sin(ay);
     const cx = Math.cos(ax), sx = Math.sin(ax);
     out[0] = cy; out[1] = sx * sy; out[2] = -cx * sy;
     out[3] = 0; out[4] = cx; out[5] = sx;
     out[6] = sy; out[7] = -sx * cy; out[8] = cx * cy;
     return out;
}

/**
 * Computes a 3x3 column-major rotation matrix around Y (yaw) and X (pitch).
 */
export function rotationMatrix(ay, ax) {
     return rotationMatrixInto(ay, ax, new Array(9));
}

export function createCameraController({
     cv,
     getViewportSize,
     initYaw = 0,
     initPitch = 0,
     initZoom = 1.0,
     sigOpt = false,
     ac = null,
     onInteract,
     onTap,
     onReset
}) {
     const mouse = { x: 0, y: 0, tx: 0, ty: 0, ndcX: 0, ndcY: 0, vx: 0, vy: 0 };
     const orbit = { yaw: initYaw, pitch: initPitch, tYaw: initYaw, tPitch: initPitch, dragging: false, lx: 0, ly: 0, downX: 0, downY: 0 };
     const pointers = new Map();
     let pinchDist = 0;
     let wasPinching = false;
     let zoom = initZoom;
     let tZoom = initZoom;

     cv.addEventListener('pointerdown', e => {
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          try { cv.setPointerCapture(e.pointerId); } catch (_) {}
          if (pointers.size === 2) {
               const pts = [...pointers.values()];
               pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
               wasPinching = true;
               orbit.dragging = false;
          } else if (pointers.size === 1) {
               wasPinching = false;
               orbit.dragging = true;
               orbit.lx = orbit.downX = e.clientX;
               orbit.ly = orbit.downY = e.clientY;
          }
          if (onInteract) onInteract();
     }, sigOpt);

     cv.addEventListener('pointermove', e => {
          if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.size === 2) {
               const pts = [...pointers.values()];
               const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
               if (pinchDist > 4 && d > 4) tZoom = clamp(tZoom * (d / pinchDist), 0.65, 2.3);
               pinchDist = d;
               return;
          }
          const { W, H } = getViewportSize();
          const nx = (e.clientX / W) * 2 - 1;
          const ny = (e.clientY / H) * 2 - 1;
          const movedEnough = Math.abs(nx - mouse.tx) + Math.abs(ny - mouse.ty) > 0.002;
          mouse.vx = clamp(mouse.vx + (nx - mouse.tx) * 2.8, -1.6, 1.6);
          mouse.vy = clamp(mouse.vy + (ny - mouse.ty) * 2.8, -1.6, 1.6);
          mouse.tx = nx;
          mouse.ty = ny;
          mouse.ndcX = nx;
          mouse.ndcY = -ny;
          if (orbit.dragging) {
               orbit.tYaw = clamp(orbit.tYaw + (e.clientX - orbit.lx) * 0.0055, -1.6, 1.6);
               orbit.tPitch = clamp(orbit.tPitch + (e.clientY - orbit.ly) * 0.0045, -1.0, 1.0);
               orbit.lx = e.clientX;
               orbit.ly = e.clientY;
          }
          if ((orbit.dragging || movedEnough) && onInteract) onInteract();
     }, sigOpt);

     const endPointer = e => {
          pointers.delete(e.pointerId);
          if (pointers.size < 2) pinchDist = 0;
          if (!orbit.dragging) return;
          orbit.dragging = false;
          if (!wasPinching && Math.hypot(e.clientX - orbit.downX, e.clientY - orbit.downY) < 6) {
               if (onTap) onTap();
          }
     };
     cv.addEventListener('pointerup', endPointer, sigOpt);
     cv.addEventListener('pointercancel', endPointer, sigOpt);

     cv.addEventListener('wheel', e => {
          e.preventDefault();
          tZoom = clamp(tZoom * Math.exp(-e.deltaY * 0.0008), 0.65, 2.3);
          if (onInteract) onInteract();
     }, ac ? { passive: false, signal: ac.signal } : { passive: false });

     const reset = () => {
          orbit.tYaw = initYaw;
          orbit.tPitch = initPitch;
          tZoom = initZoom;
          if (onReset) onReset();
     };

     const CAM_PRESETS = {
          front: { yaw: initYaw, pitch: initPitch, zoom: initZoom },
          oblique: { yaw: initYaw + 0.58, pitch: initPitch - 0.18, zoom: clamp(initZoom * 1.04, 0.65, 2.3) },
          detail: { yaw: initYaw - 0.28, pitch: initPitch + 0.22, zoom: clamp(initZoom * 1.48, 0.65, 2.3) }
     };

     const applyPreset = (name, { reducedMotion = false } = {}) => {
          if (reducedMotion) return false;
          const p = CAM_PRESETS[name];
          if (!p) return false;
          orbit.tYaw = clamp(p.yaw, -1.6, 1.6);
          orbit.tPitch = clamp(p.pitch, -1.0, 1.0);
          tZoom = p.zoom;
          if (onInteract) onInteract();
          return true;
     };

     cv.addEventListener('dblclick', () => {
          reset();
          if (onTap) onTap();
          if (onInteract) onInteract();
     }, sigOpt);

     return {
          mouse,
          orbit,
          applyPreset,
          isSettled: () =>
               Math.abs(orbit.tYaw - orbit.yaw) +
               Math.abs(orbit.tPitch - orbit.pitch) +
               Math.abs(tZoom - zoom) +
               Math.abs(mouse.tx - mouse.x) +
               Math.abs(mouse.ty - mouse.y) +
               Math.hypot(mouse.vx, mouse.vy) < 0.0015,
          nudgeYaw: delta => { orbit.tYaw = clamp(orbit.tYaw + delta, -1.6, 1.6); if (onInteract) onInteract(); },
          nudgePitch: delta => { orbit.tPitch = clamp(orbit.tPitch + delta, -1.0, 1.0); if (onInteract) onInteract(); },
          nudgeZoom: factor => { tZoom = clamp(tZoom * factor, 0.65, 2.3); if (onInteract) onInteract(); },
          reset,
          step(dt) {
               mouse.x += (mouse.tx - mouse.x) * 0.05;
               mouse.y += (mouse.ty - mouse.y) * 0.05;
               mouse.vx *= Math.pow(0.04, dt);
               mouse.vy *= Math.pow(0.04, dt);
               orbit.yaw += (orbit.tYaw - orbit.yaw) * 0.07;
               orbit.pitch += (orbit.tPitch - orbit.pitch) * 0.07;
               zoom += (tZoom - zoom) * 0.08;
               return { zoom, windSpeed: Math.hypot(mouse.vx, mouse.vy) };
          }
     };
}
