/**
 * @fileoverview Centralized WebGL/timer/observer/URL resource tracker and bounded LRU CPU scene geometry cache.
 */

/**
 * Tracks allocated WebGL handles, timers, observers, object URLs, and disposables so scene switches
 * and teardown release every resource deterministically without dangling references.
 */
export function createResourceTracker() {
     const buffers = new Map(); // WebGLBuffer -> byteLength
     const programs = new Set();
     const shaders = new Set();
     const textures = new Set();
     const framebuffers = new Set();
     const renderbuffers = new Set();
     const timers = new Set();
     const observers = new Set();
     const objectUrls = new Set();
     const disposables = new Set();
     let totalBufferBytes = 0;

     function safeDelete(set, fn) {
          for (const handle of set) {
               try { fn(handle); } catch (_) {}
          }
          set.clear();
     }

     return {
          createBuffer(gl, data, usage = gl.STATIC_DRAW) {
               const buf = gl.createBuffer();
               gl.bindBuffer(gl.ARRAY_BUFFER, buf);
               gl.bufferData(gl.ARRAY_BUFFER, data, usage);
               const bytes = data ? (data.byteLength || 0) : 0;
               buffers.set(buf, bytes);
               totalBufferBytes += bytes;
               return buf;
          },

          deleteBuffer(gl, buf, { contextLost = false } = {}) {
               if (!buf) return;
               const bytes = buffers.get(buf) || 0;
               if (buffers.has(buf)) {
                    buffers.delete(buf);
                    totalBufferBytes = Math.max(0, totalBufferBytes - bytes);
               }
               if (gl && !contextLost) {
                    try { gl.deleteBuffer(buf); } catch (_) {}
               }
          },

          trackProgram(prog) {
               if (prog) programs.add(prog);
               return prog;
          },

          deleteProgram(gl, prog, { contextLost = false } = {}) {
               if (!prog) return;
               programs.delete(prog);
               if (gl && !contextLost) {
                    try { gl.deleteProgram(prog); } catch (_) {}
               }
          },

          trackShader(s) {
               if (s) shaders.add(s);
               return s;
          },

          trackTexture(t) {
               if (t) textures.add(t);
               return t;
          },

          trackFramebuffer(f) {
               if (f) framebuffers.add(f);
               return f;
          },

          trackRenderbuffer(r) {
               if (r) renderbuffers.add(r);
               return r;
          },

          scheduleTimeout(fn, ms) {
               const id = setTimeout(() => {
                    timers.delete(id);
                    fn();
               }, ms);
               timers.add(id);
               return id;
          },

          clearTrackedTimeout(id) {
               if (!id) return;
               clearTimeout(id);
               timers.delete(id);
          },

          trackObserver(obs) {
               if (obs) observers.add(obs);
               return obs;
          },

          createObjectUrl(blob) {
               if (typeof URL === 'undefined' || !URL.createObjectURL) return null;
               const url = URL.createObjectURL(blob);
               objectUrls.add(url);
               return url;
          },

          revokeObjectUrl(url) {
               if (!url) return;
               objectUrls.delete(url);
               if (typeof URL !== 'undefined' && URL.revokeObjectURL) {
                    try { URL.revokeObjectURL(url); } catch (_) {}
               }
          },

          addDisposable(fn) {
               if (typeof fn === 'function') disposables.add(fn);
          },

          resetGpuHandles() {
               buffers.clear();
               programs.clear();
               shaders.clear();
               textures.clear();
               framebuffers.clear();
               renderbuffers.clear();
               totalBufferBytes = 0;
          },

          disposeAll(gl, { contextLost = false } = {}) {
               for (const id of timers) clearTimeout(id);
               timers.clear();

               for (const obs of observers) {
                    try { obs.disconnect(); } catch (_) {}
               }
               observers.clear();

               for (const url of objectUrls) {
                    if (typeof URL !== 'undefined' && URL.revokeObjectURL) {
                         try { URL.revokeObjectURL(url); } catch (_) {}
                    }
               }
               objectUrls.clear();

               for (const fn of disposables) {
                    try { fn(); } catch (_) {}
               }
               disposables.clear();

               if (gl && !contextLost) {
                    for (const buf of buffers.keys()) {
                         try { gl.deleteBuffer(buf); } catch (_) {}
                    }
                    safeDelete(programs, p => gl.deleteProgram(p));
                    safeDelete(shaders, s => gl.deleteShader(s));
                    safeDelete(textures, t => gl.deleteTexture(t));
                    safeDelete(framebuffers, f => gl.deleteFramebuffer(f));
                    safeDelete(renderbuffers, r => gl.deleteRenderbuffer(r));
               }
               this.resetGpuHandles();
          },

          getStats() {
               return {
                    activeBuffers: buffers.size,
                    totalBufferBytes,
                    activePrograms: programs.size,
                    activeShaders: shaders.size,
                    activeTextures: textures.size,
                    activeFramebuffers: framebuffers.size,
                    activeRenderbuffers: renderbuffers.size,
                    activeTimers: timers.size,
                    activeObservers: observers.size,
                    activeObjectUrls: objectUrls.size,
                    totalDisposables: disposables.size
               };
          }
     };
}

/**
 * Bounded LRU cache (default max 2 entries / 12 MB CPU byte budget) for immutable static scene geometry arrays
 * so palette toggling skips expensive CPU trig generation while preventing unbounded heap retention.
 */
export function createBoundedSceneCache(maxEntries = 2, maxBytes = 12 * 1024 * 1024) {
     const cap = Math.max(1, Math.trunc(maxEntries));
     const byteCap = Math.max(1024, Math.trunc(maxBytes));
     const map = new Map();
     let totalBytes = 0;
     let hits = 0;
     let misses = 0;
     let evictions = 0;

     function evictEntry(key) {
          const entry = map.get(key);
          if (!entry) return;
          totalBytes = Math.max(0, totalBytes - entry.bytes);
          map.delete(key);
          evictions++;
     }

     return {
          maxBytes: byteCap,

          get(key) {
               if (!map.has(key)) {
                    misses++;
                    return null;
               }
               hits++;
               const entry = map.get(key);
               map.delete(key);
               map.set(key, entry);
               return entry.value;
          },

          set(key, value, byteSize = 0) {
               const sizeBytes = Math.max(0, Math.trunc(byteSize));
               if (sizeBytes > byteCap) return false;
               if (map.has(key)) evictEntry(key);
               map.set(key, { value, bytes: sizeBytes });
               totalBytes += sizeBytes;
               while (map.size > cap || totalBytes > byteCap) {
                    const oldestKey = map.keys().next().value;
                    if (oldestKey === undefined) break;
                    evictEntry(oldestKey);
               }
               return true;
          },

          invalidatePrefix(prefix) {
               for (const key of [...map.keys()]) {
                    if (key.startsWith(prefix)) evictEntry(key);
               }
          },

          clear() {
               evictions += map.size;
               totalBytes = 0;
               map.clear();
          },

          size: () => map.size,

          stats: () => ({
               size: map.size,
               maxEntries: cap,
               totalBytes,
               maxBytes: byteCap,
               hits,
               misses,
               evictions
          })
     };
}
