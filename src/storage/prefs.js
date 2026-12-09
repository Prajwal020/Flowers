/**
 * @fileoverview Versioned local preference storage with safe corruption recovery.
 */

import { clamp } from '../math/prng.js';

export const PREFS_KEY = 'nh_prefs_v1';

export const DEFAULT_PREFS = Object.freeze({
     v: 1,
     quality: 'auto',
     ambientVol: 0.35,
     chimeVol: 0.50,
     perfOpen: false
});

/**
 * Validates and clamps an untrusted preference object.
 */
export function sanitizePrefs(parsed) {
     if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFS };
     return {
          v: 1,
          quality: ['auto', 'low', 'medium', 'ultra'].includes(parsed.quality) ? parsed.quality : DEFAULT_PREFS.quality,
          ambientVol: Number.isFinite(parsed.ambientVol) ? clamp(parsed.ambientVol, 0, 1) : DEFAULT_PREFS.ambientVol,
          chimeVol: Number.isFinite(parsed.chimeVol) ? clamp(parsed.chimeVol, 0, 1) : DEFAULT_PREFS.chimeVol,
          perfOpen: Boolean(parsed.perfOpen)
     };
}

/**
 * Loads persisted preferences from `storage` (defaults to `localStorage`), returning sanitized defaults on failure.
 */
export function loadPrefs(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return { ...DEFAULT_PREFS };
          const raw = storage.getItem(PREFS_KEY);
          if (!raw) return { ...DEFAULT_PREFS };
          return sanitizePrefs(JSON.parse(raw));
     } catch (_) {
          return { ...DEFAULT_PREFS };
     }
}

/**
 * Safely persists preference object to `storage`, ignoring quota or private-mode exceptions.
 */
export function savePrefs(prefs, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return false;
          storage.setItem(PREFS_KEY, JSON.stringify(sanitizePrefs(prefs)));
          return true;
     } catch (_) {
          return false;
     }
}
