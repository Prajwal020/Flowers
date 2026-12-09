/**
 * @fileoverview Versioned local preference & favorites storage with safe schema migration and JSON export/import.
 */

import { clamp } from '../math/prng.js';
import { readJsonSafe } from './recovery.js';

export const PREFS_KEY = 'nh_prefs_v1';

export const ATMOS_PRESETS = Object.freeze({
     balanced: { label: 'Balanced', windStrength: 1.0, atmoDensity: 1.0, glowIntensity: 1.0 },
     calm: { label: 'Calm Mist', windStrength: 0.45, atmoDensity: 0.65, glowIntensity: 0.92 },
     breezy: { label: 'Breezy Glade', windStrength: 1.55, atmoDensity: 1.0, glowIntensity: 1.08 },
     radiant: { label: 'Radiant', windStrength: 0.85, atmoDensity: 1.0, glowIntensity: 1.45 }
});

export const DEFAULT_PREFS = Object.freeze({
     v: 1,
     quality: 'auto',
     fpsCap: 60,
     batterySaver: false,
     ambientVol: 0.35,
     chimeVol: 0.50,
     perfOpen: false,
     windStrength: 1.0,
     atmoDensity: 1.0,
     glowIntensity: 1.0,
     bloomSpeed: 1.0,
     favorites: []
});

export function sanitizeFavorites(raw) {
     if (!Array.isArray(raw)) return [];
     const out = [];
     const seen = new Set();
     for (const item of raw) {
          if (typeof item === 'string' && /^[a-z0-9-]{2,32}$/.test(item) && !seen.has(item)) {
               seen.add(item);
               out.push(item);
               if (out.length >= 24) break;
          }
     }
     return out;
}

/**
 * Validates and clamps an untrusted preference object.
 */
export function sanitizePrefs(parsed) {
     if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFS, favorites: [] };
     return {
          v: 1,
          quality: ['auto', 'low', 'medium', 'ultra'].includes(parsed.quality) ? parsed.quality : DEFAULT_PREFS.quality,
          fpsCap: [0, 30, 60].includes(Number(parsed.fpsCap)) ? Number(parsed.fpsCap) : DEFAULT_PREFS.fpsCap,
          batterySaver: Boolean(parsed.batterySaver),
          ambientVol: Number.isFinite(parsed.ambientVol) ? clamp(parsed.ambientVol, 0, 1) : DEFAULT_PREFS.ambientVol,
          chimeVol: Number.isFinite(parsed.chimeVol) ? clamp(parsed.chimeVol, 0, 1) : DEFAULT_PREFS.chimeVol,
          perfOpen: Boolean(parsed.perfOpen),
          windStrength: Number.isFinite(parsed.windStrength) ? clamp(parsed.windStrength, 0, 2) : DEFAULT_PREFS.windStrength,
          atmoDensity: Number.isFinite(parsed.atmoDensity) ? clamp(parsed.atmoDensity, 0.2, 1) : DEFAULT_PREFS.atmoDensity,
          glowIntensity: Number.isFinite(parsed.glowIntensity) ? clamp(parsed.glowIntensity, 0.5, 1.8) : DEFAULT_PREFS.glowIntensity,
          bloomSpeed: Number.isFinite(parsed.bloomSpeed) ? clamp(parsed.bloomSpeed, 0.5, 2) : DEFAULT_PREFS.bloomSpeed,
          favorites: sanitizeFavorites(parsed.favorites)
     };
}

/**
 * Loads persisted preferences from `storage` (defaults to `localStorage`), returning sanitized defaults on failure.
 */
export function loadPrefs(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return { ...DEFAULT_PREFS, favorites: [] };
          const res = readJsonSafe(PREFS_KEY, storage, 'object');
          if (!res.ok || !res.value) return { ...DEFAULT_PREFS, favorites: [] };
          return sanitizePrefs(res.value);
     } catch (_) {
          return { ...DEFAULT_PREFS, favorites: [] };
     }
}

/**
 * Safely persists preference object to `storage`, preserving any pre-existing unparseable blob in recovery before writing.
 */
export function savePrefs(prefs, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return false;
          // Preserve raw corrupt snapshot non-destructively in memory before overwriting
          readJsonSafe(PREFS_KEY, storage, 'object');
          storage.setItem(PREFS_KEY, JSON.stringify(sanitizePrefs(prefs)));
          return true;
     } catch (_) {
          return false;
     }
}

export function isFavoriteSpecies(speciesId, prefs = loadPrefs()) {
     return Array.isArray(prefs.favorites) && prefs.favorites.includes(speciesId);
}

export function toggleFavoriteSpecies(speciesId, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     const prefs = loadPrefs(storage);
     const idx = prefs.favorites.indexOf(speciesId);
     if (idx >= 0) prefs.favorites.splice(idx, 1);
     else if (/^[a-z0-9-]{2,32}$/.test(speciesId)) prefs.favorites.push(speciesId);
     savePrefs(prefs, storage);
     return { saved: idx < 0, favorites: prefs.favorites };
}
